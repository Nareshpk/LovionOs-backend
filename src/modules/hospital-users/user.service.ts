import mongoose, { Types } from "mongoose";
import HospitalUser, { type HospitalUserRole } from "./user.model";
import Hospital from "../hospitals/hospital.model";
import HospitalDepartment from "../hospital-departments/department.model";

type UserFilters = {
  page?: number;
  limit?: number;
  search?: string;
  role?: string;
  status?: string;
  departmentId?: string;
};

const assignableRoles = [
  "HOSPITAL_ADMIN",
  "DOCTOR",
  "NURSE",
  "RECEPTIONIST",
  "PHARMACIST",
  "LAB_TECHNICIAN",
  "BILLING_STAFF",
  "HR_MANAGER",
  "ACCOUNTANT",
  "STAFF",
];

async function getHospitalId(ownerId: string) {
  if (!Types.ObjectId.isValid(ownerId)) throw new Error("Invalid authenticated user ID");
  const hospital = await Hospital.findOne({ ownerId: new Types.ObjectId(ownerId) }).select("_id");
  if (!hospital) throw new Error("Hospital not found for this user");
  return hospital._id;
}

async function validateDepartment(departmentId: string | undefined, hospitalId: Types.ObjectId) {
  if (!departmentId) return;
  if (!Types.ObjectId.isValid(departmentId)) throw new Error("Invalid departmentId");
  const department = await HospitalDepartment.findOne({
    _id: new Types.ObjectId(departmentId),
    hospitalId,
  }).select("_id");
  if (!department) throw new Error("Department not found in this hospital");
}

function validateRole(role: string) {
  if (!assignableRoles.includes(role)) throw new Error("Invalid or non-assignable hospital role");
}

export async function createHospitalUser(ownerId: string, payload: Record<string, any>) {
  const hospitalId = await getHospitalId(ownerId);
  validateRole(payload.role);
  await validateDepartment(payload.departmentId, hospitalId);

  if (payload.linkedProfileId && !Types.ObjectId.isValid(payload.linkedProfileId)) {
    throw new Error("Invalid linkedProfileId");
  }

  const user = await HospitalUser.create({
    hospitalId,
    firstName: payload.firstName,
    lastName: payload.lastName,
    email: payload.email,
    phone: payload.phone,
    password: payload.password,
    role: payload.role as HospitalUserRole,
    departmentId: payload.departmentId || undefined,
    linkedProfileType: payload.linkedProfileType || "NONE",
    linkedProfileId: payload.linkedProfileId || undefined,
    status: payload.status || "ACTIVE",
  });

  const result = await HospitalUser.findById(user._id)
    .select("-password")
    .populate("departmentId", "departmentName departmentCode");
  return result;
}

export async function getHospitalUsers(ownerId: string, filters: UserFilters) {
  const hospitalId = await getHospitalId(ownerId);
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 10));
  const query: Record<string, any> = { hospitalId };

  if (filters.role) query.role = filters.role;
  if (filters.status) query.status = filters.status;
  if (filters.departmentId) {
    if (!Types.ObjectId.isValid(filters.departmentId)) throw new Error("Invalid departmentId");
    query.departmentId = new Types.ObjectId(filters.departmentId);
  }
  if (filters.search?.trim()) {
    const escaped = filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    query.$or = [
      { firstName: { $regex: escaped, $options: "i" } },
      { lastName: { $regex: escaped, $options: "i" } },
      { email: { $regex: escaped, $options: "i" } },
      { phone: { $regex: escaped, $options: "i" } },
    ];
  }

  const [users, total] = await Promise.all([
    HospitalUser.find(query)
      .select("-password")
      .populate("departmentId", "departmentName departmentCode")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    HospitalUser.countDocuments(query),
  ]);

  return {
    users,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function getHospitalUserById(ownerId: string, userId: string) {
  if (!Types.ObjectId.isValid(userId)) throw new Error("Invalid user ID");
  const hospitalId = await getHospitalId(ownerId);
  const user = await HospitalUser.findOne({ _id: userId, hospitalId })
    .select("-password")
    .populate("departmentId", "departmentName departmentCode");
  if (!user) throw new Error("Hospital user not found");
  return user;
}

export async function updateHospitalUser(
  ownerId: string,
  userId: string,
  payload: Record<string, any>,
) {
  if (!Types.ObjectId.isValid(userId)) throw new Error("Invalid user ID");
  const hospitalId = await getHospitalId(ownerId);

  if (payload.role) validateRole(payload.role);
  if (payload.departmentId !== undefined) {
    await validateDepartment(payload.departmentId || undefined, hospitalId);
  }
  if (payload.linkedProfileId && !Types.ObjectId.isValid(payload.linkedProfileId)) {
    throw new Error("Invalid linkedProfileId");
  }

  const allowed = [
    "firstName",
    "lastName",
    "email",
    "phone",
    "role",
    "departmentId",
    "linkedProfileType",
    "linkedProfileId",
    "status",
  ];
  const update: Record<string, any> = {};
  for (const field of allowed) {
    if (payload[field] !== undefined) update[field] = payload[field];
  }

  const user = await HospitalUser.findOneAndUpdate(
    { _id: userId, hospitalId },
    { $set: update },
    { new: true, runValidators: true },
  )
    .select("-password")
    .populate("departmentId", "departmentName departmentCode");

  if (!user) throw new Error("Hospital user not found");
  return user;
}

export async function resetHospitalUserPassword(
  ownerId: string,
  userId: string,
  newPassword: string,
) {
  if (!Types.ObjectId.isValid(userId)) throw new Error("Invalid user ID");
  const hospitalId = await getHospitalId(ownerId);
  const user = await HospitalUser.findOne({ _id: userId, hospitalId }).select("+password");
  if (!user) throw new Error("Hospital user not found");

  user.password = newPassword;
  await user.save();
  return { _id: user._id, email: user.email, passwordChangedAt: user.passwordChangedAt };
}

export async function deactivateHospitalUser(ownerId: string, userId: string) {
  if (!Types.ObjectId.isValid(userId)) throw new Error("Invalid user ID");
  const hospitalId = await getHospitalId(ownerId);
  const user = await HospitalUser.findOneAndUpdate(
    { _id: userId, hospitalId },
    { $set: { status: "INACTIVE" } },
    { new: true, runValidators: true },
  ).select("-password");

  if (!user) throw new Error("Hospital user not found");
  return user;
}
