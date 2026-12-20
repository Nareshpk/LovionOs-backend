import { Types } from "mongoose";
import Role from "./role.model";
import Hospital from "../hospitals/hospital.model";
import { slugify } from "./roles-permissions.validation";
import HospitalDepartment from "../hospital-departments/department.model";
import { notifyRolePermissionUpdated } from "../notifications/notification.service";

type RoleInput = {
  name: string;
  departmentId: string;
  description: string;
  status: "active" | "inactive";
};

type SaveRolePermissionsResult = {
  role: any;
  permissionsChanged: boolean;
  notifiedCount: number;
  notificationError: string | null;
};

function isValidObjectId(id: string): boolean {
  return typeof id === "string" && Types.ObjectId.isValid(id);
}

function normalizePermissions(permissions: string[] = []): string[] {
  return [
    ...new Set(
      permissions
        .filter((permission): permission is string => typeof permission === "string")
        .map((permission) => permission.trim())
        .filter(Boolean),
    ),
  ].sort();
}

async function getHospital(ownerId: string) {
  if (!isValidObjectId(ownerId)) {
    throw new Error("Invalid authenticated user.");
  }

  const hospital = await Hospital.findOne({
    ownerId: new Types.ObjectId(ownerId),
  }).select("_id");

  if (!hospital) {
    throw new Error("Hospital not found for this user.");
  }

  return hospital;
}

async function getActiveDepartment(departmentId: string, hospitalId: Types.ObjectId) {
  if (!isValidObjectId(departmentId)) {
    throw new Error("Invalid department ID.");
  }

  const department = await HospitalDepartment.findOne({
    _id: new Types.ObjectId(departmentId),
    hospitalId,
  }).select("_id departmentName departmentCode departmentType status");

  if (!department) {
    throw new Error("Department not found in this hospital.");
  }

  if (department.status !== "ACTIVE") {
    throw new Error("Selected department is inactive.");
  }

  return department;
}

/**
 * List active departments belonging to the hospital.
 */
export async function listDepartments(ownerId: string) {
  const hospital = await getHospital(ownerId);

  const departments = await HospitalDepartment.find({
    hospitalId: hospital._id,
    status: "ACTIVE",
  })
    .select("_id departmentName departmentCode departmentType status")
    .sort({ departmentName: 1 })
    .lean();

  return departments.map((department: any) => ({
    _id: String(department._id),
    name: department.departmentName,
    code: department.departmentCode,
    type: department.departmentType,
    status: department.status,
  }));
}

/**
 * List roles belonging to the hospital.
 */
export async function listRoles(ownerId: string) {
  const hospital = await getHospital(ownerId);

  return Role.find({
    hospitalId: hospital._id,
  })
    .populate({
      path: "departmentId",
      model: HospitalDepartment,
      select: "departmentName departmentCode departmentType status",
    })
    .sort({ createdAt: -1 })
    .lean();
}

/**
 * Get a single role.
 */
export async function getRole(ownerId: string, roleId: string) {
  if (!isValidObjectId(roleId)) {
    throw new Error("Invalid role ID.");
  }

  const hospital = await getHospital(ownerId);

  const role = await Role.findOne({
    _id: new Types.ObjectId(roleId),
    hospitalId: hospital._id,
  })
    .populate({
      path: "departmentId",
      model: HospitalDepartment,
      select: "departmentName departmentCode departmentType status",
    })
    .lean();

  if (!role) {
    throw new Error("Role not found.");
  }

  return role;
}

/**
 * Step 1: Create a role with an empty permission list.
 */
export async function createRole(ownerId: string, input: RoleInput) {
  const hospital = await getHospital(ownerId);

  await getActiveDepartment(input.departmentId, hospital._id as Types.ObjectId);

  const roleName = input.name?.trim();

  if (!roleName) {
    throw new Error("Please enter a valid role name.");
  }

  const slug = slugify(roleName);

  if (!slug) {
    throw new Error("Please enter a valid role name.");
  }

  const duplicate = await Role.findOne({
    hospitalId: hospital._id,
    departmentId: new Types.ObjectId(input.departmentId),
    slug,
  });

  if (duplicate) {
    throw new Error("This role already exists in the selected department.");
  }

  return Role.create({
    hospitalId: hospital._id,
    ownerId: new Types.ObjectId(ownerId),
    departmentId: new Types.ObjectId(input.departmentId),
    name: roleName,
    slug,
    description: input.description?.trim() || "",
    status: input.status,
    permissions: [],
    isSystem: false,
  });
}

/**
 * Step 2: Save role permissions.
 *
 * Notifications are triggered only when permissions change.
 * The notification service is responsible for finding:
 * - Active users assigned to this custom role (including Nurses).
 * - Active Hospital Admin accounts.
 * - Active Super Admin accounts.
 *
 * The notification service should emit permissions:updated
 * to the affected role users so their Sidebars can refresh.
 */
export async function saveRolePermissions(
  ownerId: string,
  roleId: string,
  permissions: string[],
  changedBy: string = ownerId,
): Promise<SaveRolePermissionsResult> {
  if (!isValidObjectId(roleId)) {
    throw new Error("Invalid role ID.");
  }

  if (!Array.isArray(permissions)) {
    throw new Error("Permissions must be an array.");
  }

  if (!isValidObjectId(changedBy)) {
    throw new Error("Invalid authenticated user ID.");
  }

  const hospital = await getHospital(ownerId);

  const role = await Role.findOne({
    _id: new Types.ObjectId(roleId),
    hospitalId: hospital._id,
  });

  if (!role) {
    throw new Error("Role not found.");
  }

  if (role.isSystem) {
    throw new Error("System role permissions cannot be changed here.");
  }

  const oldPermissions = normalizePermissions(role.permissions || []);

  const newPermissions = normalizePermissions(permissions);

  const permissionsChanged = JSON.stringify(oldPermissions) !== JSON.stringify(newPermissions);

  if (!permissionsChanged) {
    return {
      role,
      permissionsChanged: false,
      notifiedCount: 0,
      notificationError: null,
    };
  }

  // Save permissions before sending notifications.
  role.permissions = newPermissions;
  await role.save();

  let notifiedCount = 0;
  let notificationError: string | null = null;

  try {
    const notificationResult = await notifyRolePermissionUpdated({
      hospitalId: String(hospital._id),
      roleId: String(role._id),
      roleName: role.name,
      permissions: newPermissions,
      changedBy,
      senderType: "HOSPITAL_USER",
    });

    notifiedCount = notificationResult?.notifiedCount ?? 0;
  } catch (error: unknown) {
    notificationError = error instanceof Error ? error.message : "Failed to send notifications.";

    // Permission saving should not be rolled back
    // just because notification delivery failed.
    console.error("Role permission notification error:", error);
  }

  return {
    role,
    permissionsChanged: true,
    notifiedCount,
    notificationError,
  };
}

/**
 * Update role details.
 */
export async function updateRole(ownerId: string, roleId: string, input: RoleInput) {
  if (!isValidObjectId(roleId)) {
    throw new Error("Invalid role ID.");
  }

  const hospital = await getHospital(ownerId);

  await getActiveDepartment(input.departmentId, hospital._id as Types.ObjectId);

  const role = await Role.findOne({
    _id: new Types.ObjectId(roleId),
    hospitalId: hospital._id,
  });

  if (!role) {
    throw new Error("Role not found.");
  }

  if (role.isSystem) {
    throw new Error("System roles cannot be edited.");
  }

  const roleName = input.name?.trim();

  if (!roleName) {
    throw new Error("Please enter a valid role name.");
  }

  const slug = slugify(roleName);

  if (!slug) {
    throw new Error("Please enter a valid role name.");
  }

  const departmentObjectId = new Types.ObjectId(input.departmentId);

  const duplicate = await Role.findOne({
    hospitalId: hospital._id,
    departmentId: departmentObjectId,
    slug,
    _id: { $ne: role._id },
  });

  if (duplicate) {
    throw new Error("This role already exists in the selected department.");
  }

  role.name = roleName;
  role.slug = slug;
  role.departmentId = departmentObjectId;
  role.description = input.description?.trim() || "";
  role.status = input.status;

  await role.save();

  return role;
}

/**
 * Delete a role.
 */
export async function deleteRole(ownerId: string, roleId: string) {
  if (!isValidObjectId(roleId)) {
    throw new Error("Invalid role ID.");
  }

  const hospital = await getHospital(ownerId);

  const role = await Role.findOne({
    _id: new Types.ObjectId(roleId),
    hospitalId: hospital._id,
  });

  if (!role) {
    throw new Error("Role not found.");
  }

  if (role.isSystem) {
    throw new Error("System roles cannot be deleted.");
  }

  // Check for assigned HospitalUsers before deleting.
  // Do not delete a role that is still assigned to users.
  // Add the HospitalUser lookup here once roleId is present
  // in the HospitalUser schema.

  await role.deleteOne();

  return {
    id: roleId,
  };
}
