import jwt from "jsonwebtoken";
import { z } from "zod";

import Staff from "../hospital-staff/staff.model";
import HospitalDoctor from "../hospital-doctors/doctor.model";
import Nurse from "../hospital-nurses/nurse.model";
import Role from "../roles-permissions/role.model";
import { ALL_PERMISSION_KEYS } from "../roles-permissions/permissions";
import { registerSchema, loginSchema } from "./auth.validation";
import SuperAdmin from "../users/user.model";
import HospitalUser from "../hospital-users/user.model";

type RegisterInput = z.infer<typeof registerSchema>;
type LoginInput = z.infer<typeof loginSchema>;

export class AuthError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

function tokenFor(payload: Record<string, unknown>): string {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must contain at least 32 characters");
  }

  return jwt.sign(payload, secret, { expiresIn: "1d" });
}

function superAdminPublicUser(admin: any) {
  return {
    id: String(admin._id),
    accountType: "SUPER_ADMIN" as const,
    name: admin.name,
    email: admin.email,
    phone: admin.phone,
    role: "SUPER_ADMIN" as const,
    permissions: ["*"],
  };
}

/**
 * Resolves permissions using roleId + hospitalId only.
 * Department matching is intentionally not performed.
 */
async function getUserPermissions(user: any): Promise<{
  roleId: string | null;
  roleName: string | null;
  permissions: string[];
}> {
  if (user.roleId) {
    const role = await Role.findOne({
      _id: user.roleId,
      hospitalId: user.hospitalId,
    }).select("_id name permissions status");

    if (!role) {
      throw new AuthError("Assigned role was not found for this hospital", 403);
    }

    if (role.status !== "active") {
      throw new AuthError("Your assigned role is inactive", 403);
    }

    const allowed = new Set<string>(ALL_PERMISSION_KEYS);

    const permissions: any = [...new Set(role.permissions || [])].filter((key: any) =>
      allowed.has(key),
    );

    return {
      roleId: String(role._id),
      roleName: role.name,
      permissions,
    };
  }

  // Backward compatibility for existing hospital-admin accounts.
  if (String(user.role).toUpperCase() === "HOSPITAL_ADMIN") {
    return {
      roleId: null,
      roleName: "Hospital Admin",
      permissions: [...ALL_PERMISSION_KEYS],
    };
  }

  return {
    roleId: null,
    roleName: null,
    permissions: [],
  };
}

async function hospitalPublicUser(user: any) {
  const assigned = await getUserPermissions(user);

  return {
    id: String(user._id),
    accountType: "HOSPITAL" as const,
    name: `${user.firstName || ""} ${user.lastName || ""}`.trim(),
    email: user.email,
    phone: user.phone,
    role: user.role,
    roleId: assigned.roleId,
    roleName: assigned.roleName,
    permissions: assigned.permissions,
    hospitalId: String(user.hospitalId),
    departmentId: user.departmentId ? String(user.departmentId) : null,
    profileType: user.linkedProfileType,
    profileId: user.linkedProfileId ? String(user.linkedProfileId) : null,
    mustChangePassword: Boolean(user.mustChangePassword),
  };
}

/* -----------------------------------------
   REGISTER FIRST SUPER ADMIN
------------------------------------------ */

export async function registerSuperAdmin(input: RegisterInput) {
  const email = input.email.toLowerCase().trim();

  const existingAdmin = await SuperAdmin.exists({});

  if (existingAdmin) {
    throw new AuthError("Super Admin registration is already closed", 403);
  }

  const existingHospitalUser = await HospitalUser.exists({ email });

  if (existingHospitalUser) {
    throw new AuthError("This email is already registered with a hospital account", 409);
  }

  try {
    const admin = await SuperAdmin.create({
      name: input.name,
      email,
      phone: input.phone,
      password: input.password,
      role: "SUPER_ADMIN",
      isActive: true,
    });

    const user = superAdminPublicUser(admin);

    return {
      accessToken: tokenFor({
        sub: user.id,
        accountType: "SUPER_ADMIN",
        role: "SUPER_ADMIN",
        permissions: user.permissions,
      }),
      user,
    };
  } catch (error: any) {
    if (error?.code === 11000) {
      throw new AuthError("Email already registered", 409);
    }

    throw error;
  }
}

/* -----------------------------------------
   VALIDATE HOSPITAL PROFILE
------------------------------------------ */

async function validateHospitalProfile(user: any): Promise<void> {
  const { linkedProfileType, linkedProfileId, hospitalId, role } = user;

  const normalizedRole = String(role || "").toUpperCase();
  const normalizedProfileType = String(linkedProfileType || "").toUpperCase();

  if (normalizedRole === "HOSPITAL_ADMIN") {
    if (normalizedProfileType !== "NONE" || linkedProfileId) {
      throw new AuthError("Invalid hospital admin profile mapping", 403);
    }

    return;
  }

  if (!linkedProfileId) {
    throw new AuthError("Login profile is not linked", 403);
  }

  if (normalizedRole === "DOCTOR") {
    if (normalizedProfileType !== "DOCTOR") {
      throw new AuthError("Invalid doctor profile mapping", 403);
    }

    const doctor = await HospitalDoctor.findOne({
      _id: linkedProfileId,
      hospitalId,
      status: "ACTIVE",
    }).select("_id");

    if (!doctor) {
      throw new AuthError("Doctor profile is inactive or unavailable", 403);
    }

    return;
  }

  if (normalizedRole === "NURSE") {
    if (normalizedProfileType !== "NURSE") {
      throw new AuthError("Invalid nurse profile mapping", 403);
    }

    const nurse = await Nurse.findOne({
      _id: linkedProfileId,
      hospitalId,
      status: "ACTIVE",
    }).select("_id");

    if (!nurse) {
      throw new AuthError("Nurse profile is inactive or unavailable", 403);
    }

    return;
  }

  const staffRoles = [
    "STAFF",
    "RECEPTIONIST",
    "PHARMACIST",
    "LAB_TECHNICIAN",
    "BILLING_STAFF",
    "HR_MANAGER",
    "ACCOUNTANT",
  ];

  if (staffRoles.includes(normalizedRole)) {
    if (normalizedProfileType !== "STAFF") {
      throw new AuthError("Invalid staff profile mapping", 403);
    }

    const staff = await Staff.findOne({
      _id: linkedProfileId,
      hospitalId,
      status: "ACTIVE",
    }).select("_id");

    if (!staff) {
      throw new AuthError("Staff profile is inactive or unavailable", 403);
    }

    return;
  }

  throw new AuthError("Unsupported hospital user role", 403);
}

/* -----------------------------------------
   LOGIN SUPER ADMIN / HOSPITAL USER
------------------------------------------ */

export async function loginUser(input: LoginInput) {
  const email = input.email.toLowerCase().trim();

  const [admin, hospitalUsers] = await Promise.all([
    SuperAdmin.findOne({ email }).select("+password"),
    HospitalUser.find({ email }).select("+password"),
  ]);

  if (admin && hospitalUsers.length > 0) {
    throw new AuthError("This email is linked to multiple account types", 409);
  }

  if (hospitalUsers.length > 1) {
    throw new AuthError(
      "This email belongs to multiple hospitals. Hospital selection is required.",
      409,
    );
  }

  // SUPER ADMIN LOGIN
  if (admin) {
    if (!admin.isActive) {
      throw new AuthError("Super Admin account is inactive", 403);
    }

    const passwordValid = await admin.comparePassword(input.password);

    if (!passwordValid) {
      throw new AuthError("Invalid email or password", 401);
    }

    admin.lastLoginAt = new Date();
    await admin.save();

    const user = superAdminPublicUser(admin);

    return {
      accessToken: tokenFor({
        sub: user.id,
        accountType: "SUPER_ADMIN",
        role: "SUPER_ADMIN",
        permissions: user.permissions,
      }),
      user,
    };
  }

  // HOSPITAL USER LOGIN
  const hospitalUser = hospitalUsers[0];

  if (!hospitalUser) {
    throw new AuthError("Invalid email or password", 401);
  }

  if (hospitalUser.status !== "ACTIVE") {
    throw new AuthError("Your account is inactive or locked", 403);
  }

  const passwordValid = await hospitalUser.comparePassword(input.password);

  if (!passwordValid) {
    throw new AuthError("Invalid email or password", 401);
  }

  await validateHospitalProfile(hospitalUser);

  // Resolve custom role and permissions.
  const user = await hospitalPublicUser(hospitalUser);

  hospitalUser.lastLoginAt = new Date();
  await hospitalUser.save();

  return {
    accessToken: tokenFor({
      sub: user.id,
      accountType: "HOSPITAL",
      role: user.role,
      roleId: user.roleId,
      hospitalId: user.hospitalId,
      departmentId: user.departmentId,
      profileType: user.profileType,
      profileId: user.profileId,
      mustChangePassword: user.mustChangePassword,
      permissions: user.permissions,
    }),
    user,
  };
}
