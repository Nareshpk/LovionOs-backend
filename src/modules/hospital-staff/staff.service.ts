import { Types } from "mongoose";
import fs from "fs";
import path from "path";

import Staff, { StaffLoginRole } from "./staff.model";
import Hospital from "../hospitals/hospital.model";
import Department from "../hospital-departments/department.model";
import Role from "../roles-permissions/role.model";
import HospitalUser from "../hospital-users/user.model";

type HospitalUserRole =
  | "HOSPITAL_ADMIN"
  | "DOCTOR"
  | "NURSE"
  | "RECEPTIONIST"
  | "PHARMACIST"
  | "LAB_TECHNICIAN"
  | "BILLING_STAFF"
  | "HR_MANAGER"
  | "ACCOUNTANT"
  | "STAFF";

type LoginCredentials = {
  username?: string;
  email?: string;
  password?: string;
};

type StaffPayload = Record<string, any> & {
  hasLoginAccess?: boolean;
  loginRole?: StaffLoginRole;
  roleId?: string;
  credentials?: LoginCredentials;
};

const staffRoleToHospitalRole: Record<StaffLoginRole, HospitalUserRole> = {
  PHARMACY: "PHARMACIST",
  LAB_TECHNICIAN: "LAB_TECHNICIAN",
  RECEPTIONIST: "RECEPTIONIST",
  BILLING: "BILLING_STAFF",
  ACCOUNTANT: "ACCOUNTANT",
  STORE_MANAGER: "STAFF",
  HR_MANAGER: "HR_MANAGER",
  GENERAL_STAFF: "STAFF",
};

async function hospitalFor(ownerId: string): Promise<Types.ObjectId> {
  if (!Types.ObjectId.isValid(ownerId)) {
    throw new Error("Invalid authenticated user ID.");
  }

  const hospital: any = await Hospital.findOne({
    ownerId: new Types.ObjectId(ownerId),
  })
    .select("_id")
    .lean();

  if (!hospital) {
    throw new Error("Hospital not found for authenticated user.");
  }

  return hospital._id as Types.ObjectId;
}

function validId(id: string) {
  if (!Types.ObjectId.isValid(id)) {
    throw new Error("Invalid staff ID.");
  }
}

function cleanCredentials(body: StaffPayload, staffEmail?: string) {
  const username = String(body.credentials?.username || body.credentials?.email || staffEmail || "")
    .trim()
    .toLowerCase();

  const password = String(body.credentials?.password || "");

  if (!username) {
    throw new Error("Login username/email is required.");
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(username)) {
    throw new Error("Login username must be a valid email address.");
  }

  if (password && password.length < 8) {
    throw new Error("Password must be at least 8 characters.");
  }

  return { username, password };
}

function getHospitalUserRole(role?: StaffLoginRole): HospitalUserRole {
  if (!role || !staffRoleToHospitalRole[role]) {
    throw new Error("A valid staff login role is required.");
  }
  return staffRoleToHospitalRole[role];
}

async function validateDepartment(
  departmentId: string | Types.ObjectId | undefined,
  hospitalId: Types.ObjectId,
) {
  if (!departmentId) return;

  const id = String(departmentId);
  if (!Types.ObjectId.isValid(id)) {
    throw new Error("Invalid department ID.");
  }

  const department = await Department.findOne({
    _id: new Types.ObjectId(id),
    hospitalId,
  }).select("_id");

  if (!department) {
    throw new Error("Department not found in this hospital.");
  }
}

/**
 * The Role must belong to this hospital and the selected department.
 * This prevents assigning another hospital's role or a role from another department.
 */
async function validateCustomRole(
  roleId: string | Types.ObjectId | undefined,
  hospitalId: Types.ObjectId,
  departmentId?: string | Types.ObjectId,
) {
  if (!roleId) {
    throw new Error("Please select a custom role for staff login access.");
  }

  const id = String(roleId);
  if (!Types.ObjectId.isValid(id)) {
    throw new Error("Invalid custom role ID.");
  }

  const role: any = await Role.findOne({
    _id: new Types.ObjectId(id),
    hospitalId,
    status: "active",
  }).select("_id departmentId name");

  if (!role) {
    throw new Error("Selected role was not found or is inactive.");
  }

  if (role.departmentId && (!departmentId || String(role.departmentId) !== String(departmentId))) {
    throw new Error("Selected role does not belong to the staff department.");
  }

  if (departmentId && role.departmentId && String(role.departmentId) !== String(departmentId)) {
    throw new Error("Selected role does not belong to the staff department.");
  }

  return role._id as Types.ObjectId;
}

async function createLinkedHospitalUser(
  hospitalId: Types.ObjectId,
  staff: any,
  body: StaffPayload,
) {
  const credentials = cleanCredentials(body, staff.email);

  if (!credentials.password || credentials.password.length < 8) {
    throw new Error("Password is required and must be at least 8 characters.");
  }

  const role = getHospitalUserRole(staff.loginRole);
  const roleId = await validateCustomRole(
    staff.roleId || body.roleId,
    hospitalId,
    staff.departmentId,
  );

  const duplicate = await HospitalUser.findOne({
    hospitalId,
    email: credentials.username,
  }).select("_id");

  if (duplicate) {
    throw new Error("A HospitalUser account already exists with this email.");
  }

  return HospitalUser.create({
    hospitalId,
    firstName: staff.firstName,
    lastName: staff.lastName,
    email: credentials.username,
    phone: staff.phone,
    password: credentials.password,
    role,
    roleId,
    departmentId: staff.departmentId || undefined,
    linkedProfileType: "STAFF",
    linkedProfileId: staff._id,
    status: staff.status === "ACTIVE" ? "ACTIVE" : "INACTIVE",
  });
}

async function syncLinkedHospitalUser(hospitalId: Types.ObjectId, staff: any, body: StaffPayload) {
  const user = await HospitalUser.findOne({
    hospitalId,
    linkedProfileType: "STAFF",
    linkedProfileId: staff._id,
  }).select("+password");

  if (!staff.hasLoginAccess) {
    if (user) {
      user.status = "INACTIVE";
      await user.save();
    }
    return;
  }

  const role = getHospitalUserRole(staff.loginRole);
  const credentials = cleanCredentials(body, staff.email);
  const roleId = await validateCustomRole(
    staff.roleId || body.roleId,
    hospitalId,
    staff.departmentId,
  );

  if (!user) {
    await createLinkedHospitalUser(hospitalId, staff, body);
    return;
  }

  const duplicate = await HospitalUser.findOne({
    hospitalId,
    email: credentials.username,
    _id: { $ne: user._id },
  }).select("_id");

  if (duplicate) {
    throw new Error("Another HospitalUser account already uses this email.");
  }

  user.firstName = staff.firstName;
  user.lastName = staff.lastName;
  user.email = credentials.username;
  user.phone = staff.phone;
  user.role = role as any;
  user.roleId = roleId;
  user.departmentId = staff.departmentId || undefined;
  user.status = staff.status === "ACTIVE" ? "ACTIVE" : "INACTIVE";

  if (credentials.password) {
    if (credentials.password.length < 8) {
      throw new Error("Password must be at least 8 characters.");
    }
    user.password = credentials.password;
  }

  await user.save();
}

function deleteOldPhoto(url?: string) {
  if (!url) return;

  const fileName = path.basename(url);
  const diskPath = path.join(process.cwd(), "uploads", "staff", fileName);

  if (fs.existsSync(diskPath)) {
    fs.unlinkSync(diskPath);
  }
}

export async function createStaffService(ownerId: string, body: StaffPayload) {
  const hospitalId = await hospitalFor(ownerId);

  await validateDepartment(body.departmentId, hospitalId);

  let roleId: Types.ObjectId | undefined;
  if (body.hasLoginAccess) {
    getHospitalUserRole(body.loginRole);
    cleanCredentials(body, body.email);
    roleId = await validateCustomRole(body.roleId, hospitalId, body.departmentId);
  }

  const employeeId = `EMP-${Date.now()}-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;

  const staff = await Staff.create({
    ...body,
    credentials: undefined,
    hospitalId,
    employeeId,
    roleId,
    hasLoginAccess: Boolean(body.hasLoginAccess),
    loginRole: body.hasLoginAccess ? body.loginRole : undefined,
  });

  try {
    if (staff.hasLoginAccess) {
      await createLinkedHospitalUser(hospitalId, staff, body);
    }
    return staff;
  } catch (error) {
    await Staff.deleteOne({ _id: staff._id, hospitalId });
    throw error;
  }
}

export async function getStaffListService(
  ownerId: string,
  filters: Record<string, string | undefined>,
) {
  const hospitalId = await hospitalFor(ownerId);

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 10));
  const query: Record<string, any> = { hospitalId };

  for (const key of ["status", "departmentId", "employmentType", "shift", "loginRole", "roleId"]) {
    if (filters[key]) query[key] = filters[key];
  }

  if (filters.hasLoginAccess !== undefined) {
    query.hasLoginAccess = filters.hasLoginAccess === "true";
  }

  if (filters.search?.trim()) {
    const safe = filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rx = new RegExp(safe, "i");
    query.$or = [
      { firstName: rx },
      { lastName: rx },
      { employeeCode: rx },
      { phone: rx },
      { designation: rx },
      { email: rx },
    ];
  }

  const [staff, total] = await Promise.all([
    Staff.find(query)
      .populate("departmentId", "departmentName departmentCode")
      .populate("roleId", "name slug departmentId")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Staff.countDocuments(query),
  ]);

  return {
    staff,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getStaffByIdService(ownerId: string, id: string) {
  validId(id);
  const hospitalId = await hospitalFor(ownerId);

  const staff = await Staff.findOne({ _id: id, hospitalId })
    .populate("departmentId", "departmentName departmentCode")
    .populate("roleId", "name slug departmentId");

  if (!staff) throw new Error("Staff not found.");
  return staff;
}

export async function updateStaffService(ownerId: string, id: string, body: StaffPayload) {
  validId(id);
  const hospitalId = await hospitalFor(ownerId);

  const existingStaff = await Staff.findOne({ _id: id, hospitalId });
  if (!existingStaff) throw new Error("Staff not found.");

  if (body.departmentId !== undefined) {
    await validateDepartment(body.departmentId || undefined, hospitalId);
  }

  const allowed = [
    "employeeCode",
    "firstName",
    "lastName",
    "gender",
    "dateOfBirth",
    "email",
    "phone",
    "alternatePhone",
    "qualification",
    "designation",
    "departmentId",
    "roleId",
    "joiningDate",
    "employmentType",
    "shift",
    "salary",
    "address",
    "city",
    "state",
    "pincode",
    "status",
    "hasLoginAccess",
    "loginRole",
  ];

  const update: Record<string, any> = {};
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      update[key] = body[key];
    }
  }

  if (update.hasLoginAccess === false) {
    update.loginRole = undefined;
    update.roleId = undefined;
  }

  const nextHasLoginAccess =
    update.hasLoginAccess !== undefined
      ? Boolean(update.hasLoginAccess)
      : existingStaff.hasLoginAccess;

  const nextDepartmentId =
    update.departmentId !== undefined ? update.departmentId : existingStaff.departmentId;

  const nextRoleId = update.roleId !== undefined ? update.roleId : existingStaff.roleId;

  if (nextHasLoginAccess) {
    const nextLoginRole =
      update.loginRole !== undefined ? update.loginRole : existingStaff.loginRole;
    getHospitalUserRole(nextLoginRole);

    const nextEmail = update.email !== undefined ? update.email : existingStaff.email;
    cleanCredentials(body, nextEmail);

    update.roleId = await validateCustomRole(
      nextRoleId as any,
      hospitalId,
      nextDepartmentId as any,
    );
  }

  // Keep a snapshot so a failed linked-account update does not leave Staff changed.
  const previous = existingStaff.toObject();
  Object.assign(existingStaff, update);
  await existingStaff.save();

  try {
    await syncLinkedHospitalUser(hospitalId, existingStaff, body);
  } catch (error) {
    Object.assign(existingStaff, previous);
    await existingStaff.save();
    throw error;
  }

  return Staff.findById(existingStaff._id)
    .populate("departmentId", "departmentName departmentCode")
    .populate("roleId", "name slug departmentId");
}

export async function deactivateStaffService(ownerId: string, id: string) {
  validId(id);
  const hospitalId = await hospitalFor(ownerId);

  const staff = await Staff.findOneAndUpdate(
    { _id: id, hospitalId },
    { $set: { status: "INACTIVE" } },
    { new: true },
  );

  if (!staff) throw new Error("Staff not found.");

  await HospitalUser.updateOne(
    {
      hospitalId,
      linkedProfileType: "STAFF",
      linkedProfileId: staff._id,
    },
    { $set: { status: "INACTIVE" } },
  );

  return staff;
}

export async function uploadStaffPhotoService(
  ownerId: string,
  id: string,
  file: Express.Multer.File,
) {
  validId(id);
  const hospitalId = await hospitalFor(ownerId);
  const staff = await Staff.findOne({ _id: id, hospitalId });

  if (!staff) throw new Error("Staff not found.");

  deleteOldPhoto(staff.profileImage);
  staff.profileImage = `/uploads/staff/${file.filename}`;
  await staff.save();

  return staff;
}

export async function removeStaffPhotoService(ownerId: string, id: string) {
  validId(id);
  const hospitalId = await hospitalFor(ownerId);
  const staff = await Staff.findOne({ _id: id, hospitalId });

  if (!staff) throw new Error("Staff not found.");

  deleteOldPhoto(staff.profileImage);
  staff.profileImage = "";
  await staff.save();

  return staff;
}
