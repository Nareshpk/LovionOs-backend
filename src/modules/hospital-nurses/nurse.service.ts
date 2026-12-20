import { randomBytes } from "crypto";
import mongoose, { Types } from "mongoose";

import Hospital from "../hospitals/hospital.model";
import Department from "../hospital-departments/department.model";
import Ward from "../hospital-wards/ward.model";
import HospitalNurse from "./nurse.model";
import HospitalUser from "../hospital-users/user.model";

import type { NurseInput } from "./nurse.validation";
import type { NurseCertificateType, NurseStatus } from "./nurse.model";
import Role from "../roles-permissions/role.model";

class HttpError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export interface NurseFilters {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  gender?: string;
  departmentId?: string;
  wardId?: string;
  shift?: string;
}

export interface NurseCertificateUpload {
  certificateName: string;
  certificateType: NurseCertificateType;
  file: Express.Multer.File;
}

export interface NurseUploadOptions {
  profileImage?: Express.Multer.File | null;
  certificates?: NurseCertificateUpload[];
}

function generateTemporaryPassword() {
  return `Nu@${randomBytes(12).toString("base64url")}9`;
}

function escapeRegex(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function validateAssignments(hospitalId: Types.ObjectId, input: Partial<NurseInput>) {
  if (input.departmentId) {
    const department = await Department.findOne({
      _id: input.departmentId,
      hospitalId,
    }).select("_id");

    if (!department) {
      throw new HttpError("Department not found in this hospital.", 400);
    }
  }

  if (input.wardId) {
    const ward = await Ward.findOne({
      _id: input.wardId,
      hospitalId,
    }).select("_id departmentId");

    if (!ward) {
      throw new HttpError("Ward not found in this hospital.", 400);
    }

    if (
      input.departmentId &&
      ward.departmentId &&
      ward.departmentId.toString() !== input.departmentId
    ) {
      throw new HttpError("Selected ward does not belong to the selected department.", 400);
    }
  }
}

async function generateNurseId(hospitalId: Types.ObjectId) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, "");

    const nurseId = `NUR-${datePart}-${randomBytes(3).toString("hex").toUpperCase()}`;

    const exists = await HospitalNurse.exists({
      hospitalId,
      nurseId,
    });

    if (!exists) return nurseId;
  }

  throw new HttpError("Unable to generate a unique Nurse ID. Please try again.", 500);
}

function getCertificateDocuments(certificates: NurseCertificateUpload[] = []) {
  return certificates.map(({ certificateName, certificateType, file }) => ({
    certificateName,
    certificateType,
    fileName: file.originalname,
    filePath: `/${file.path
      .split("\\")
      .join("/")
      .replace(/^.*?(uploads\/)/, "uploads/")}`,
    mimeType: file.mimetype,
    fileSize: file.size,
    uploadedAt: new Date(),
  }));
}

function getHospitalUserStatus(status: NurseStatus) {
  return status === "ACTIVE" ? "ACTIVE" : "INACTIVE";
}

/**
 * Get the active custom Nurse role for a hospital department.
 *
 * Nurse system role:
 * NURSE
 *
 * Nurse custom role:
 * roleId
 */
async function getNurseRoleId(
  hospitalId: Types.ObjectId,
  departmentId: Types.ObjectId | null | undefined,
): Promise<Types.ObjectId> {
  if (!departmentId) {
    throw new HttpError("Department is required to assign the Nurse role.", 400);
  }

  const nurseRole = await Role.findOne({
    hospitalId,
    departmentId,
    status: "active",
    $or: [{ slug: "nurse" }, { name: /^NURSE$/i }],
  }).select("_id");

  if (!nurseRole) {
    throw new HttpError(
      "Active Nurse role not found for the selected department. Please create the Nurse role in Roles & Permissions first.",
      404,
    );
  }

  return nurseRole._id;
}

/**
 * Create Nurse and linked HospitalUser account.
 */
export async function createNurse(
  hospitalIdValue: string,
  input: NurseInput,
  uploads: NurseUploadOptions = {},
) {
  if (!Types.ObjectId.isValid(hospitalIdValue)) {
    throw new HttpError("Invalid hospital ID.", 400);
  }

  const hospitalId = new Types.ObjectId(hospitalIdValue);

  if (!input.email?.trim()) {
    throw new HttpError("Email is required to create the nurse login account.", 400);
  }

  await validateAssignments(hospitalId, input);

  const departmentId = input.departmentId ? new Types.ObjectId(input.departmentId) : null;

  // Automatically find the department-specific Nurse role.
  const nurseRoleId = await getNurseRoleId(hospitalId, departmentId);

  const email = input.email.trim().toLowerCase();

  const existingNurse = await HospitalNurse.findOne({
    hospitalId,
    email,
  }).select("_id");

  if (existingNurse) {
    throw new HttpError("A nurse with this email already exists.", 409);
  }

  const existingUser = await HospitalUser.findOne({
    hospitalId,
    email,
  }).select("_id");

  if (existingUser) {
    throw new HttpError("A login account with this email already exists in this hospital.", 409);
  }

  const nurseId = await generateNurseId(hospitalId);
  const temporaryPassword = generateTemporaryPassword();

  const session = await mongoose.startSession();

  try {
    let response:
      | {
          nurse: unknown;
          credentials: {
            username: string;
            password: string;
            userId: string;
          };
        }
      | undefined;

    await session.withTransaction(async () => {
      const [nurse] = await HospitalNurse.create(
        [
          {
            ...input,
            hospitalId,
            nurseId,
            email,
            registrationNumber: input.registrationNumber.trim().toUpperCase(),
            departmentId,
            wardId: input.wardId ? new Types.ObjectId(input.wardId) : null,
            status: input.status || "ACTIVE",
            shift: input.shift || "ROTATIONAL",
            employmentType: input.employmentType || "FULL_TIME",
            experienceYears: input.experienceYears ?? 0,
            profileImage: uploads.profileImage
              ? `/${uploads.profileImage.path
                  .split("\\")
                  .join("/")
                  .replace(/^.*?(uploads\/)/, "uploads/")}`
              : null,
            certificates: getCertificateDocuments(uploads.certificates),
          },
        ],
        { session },
      );

      // Create linked HospitalUser with custom roleId.
      const [hospitalUser] = await HospitalUser.create(
        [
          {
            hospitalId,
            firstName: nurse.firstName,
            lastName: nurse.lastName,
            email,
            phone: nurse.phone,
            password: temporaryPassword,

            // System role
            role: "NURSE",

            // Custom role
            roleId: nurseRoleId,

            departmentId: nurse.departmentId,

            linkedProfileType: "NURSE",
            linkedProfileId: nurse._id,

            status: getHospitalUserStatus(nurse.status),
            mustChangePassword: true,
          },
        ],
        { session },
      );

      response = {
        nurse,
        credentials: {
          username: email,
          password: temporaryPassword,
          userId: hospitalUser._id.toString(),
        },
      };
    });

    if (!response) {
      throw new HttpError("Unable to create nurse.", 500);
    }

    return response;
  } finally {
    await session.endSession();
  }
}

/**
 * Get Nurses with pagination and filters.
 */
export async function getNurses(hospitalIdValue: string, filters: NurseFilters = {}) {
  const hospitalId = new Types.ObjectId(hospitalIdValue);

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 10));

  const query: Record<string, unknown> = { hospitalId };

  if (filters.status) query.status = filters.status;
  if (filters.gender) query.gender = filters.gender;
  if (filters.shift) query.shift = filters.shift;

  if (filters.departmentId) {
    if (!Types.ObjectId.isValid(filters.departmentId)) {
      throw new HttpError("Invalid department ID.");
    }

    query.departmentId = new Types.ObjectId(filters.departmentId);
  }

  if (filters.wardId) {
    if (!Types.ObjectId.isValid(filters.wardId)) {
      throw new HttpError("Invalid ward ID.");
    }

    query.wardId = new Types.ObjectId(filters.wardId);
  }

  if (filters.search?.trim()) {
    const regex = new RegExp(escapeRegex(filters.search.trim()), "i");

    query.$or = [
      { nurseId: regex },
      { registrationNumber: regex },
      { firstName: regex },
      { lastName: regex },
      { phone: regex },
      { email: regex },
    ];
  }

  const [nurses, total] = await Promise.all([
    HospitalNurse.find(query)
      .populate("departmentId", "departmentName departmentCode")
      .populate("wardId", "wardName wardCode")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    HospitalNurse.countDocuments(query),
  ]);

  return {
    nurses,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Get Nurse by ID.
 */
export async function getNurseById(hospitalIdValue: string, nurseRecordId: string) {
  if (!Types.ObjectId.isValid(nurseRecordId)) {
    throw new HttpError("Invalid nurse record ID.");
  }

  const nurse = await HospitalNurse.findOne({
    _id: nurseRecordId,
    hospitalId: new Types.ObjectId(hospitalIdValue),
  })
    .populate("departmentId", "departmentName departmentCode")
    .populate("wardId", "wardName wardCode")
    .lean();

  if (!nurse) {
    throw new HttpError("Nurse not found.", 404);
  }

  return nurse;
}

/**
 * Update Nurse and linked HospitalUser account.
 */
export async function updateNurse(
  hospitalIdValue: string,
  nurseRecordId: string,
  input: Partial<NurseInput>,
  uploads: NurseUploadOptions = {},
) {
  if (!Types.ObjectId.isValid(nurseRecordId)) {
    throw new HttpError("Invalid nurse record ID.");
  }

  const hospitalId = new Types.ObjectId(hospitalIdValue);

  const nurse = await HospitalNurse.findOne({
    _id: nurseRecordId,
    hospitalId,
  });

  if (!nurse) {
    throw new HttpError("Nurse not found.", 404);
  }

  const assignmentInput: Partial<NurseInput> = {
    departmentId:
      input.departmentId !== undefined ? input.departmentId : nurse.departmentId?.toString(),
    wardId: input.wardId !== undefined ? input.wardId : nurse.wardId?.toString(),
  };

  await validateAssignments(hospitalId, assignmentInput);

  // Resolve the department after applying the update.
  const updatedDepartmentId =
    input.departmentId !== undefined
      ? input.departmentId
        ? new Types.ObjectId(input.departmentId)
        : null
      : nurse.departmentId;

  // Find the correct custom Nurse role.
  const nurseRoleId = await getNurseRoleId(hospitalId, updatedDepartmentId);

  if (input.registrationNumber) {
    nurse.registrationNumber = input.registrationNumber.trim().toUpperCase();
  }

  const fields = [
    "firstName",
    "lastName",
    "gender",
    "dateOfBirth",
    "qualification",
    "specialization",
    "experienceYears",
    "phone",
    "alternatePhone",
    "address",
    "city",
    "state",
    "pincode",
    "joiningDate",
    "shift",
    "employmentType",
    "status",
  ] as const;

  for (const field of fields) {
    if (input[field] !== undefined) {
      (nurse as unknown as Record<string, unknown>)[field] = input[field];
    }
  }

  if (input.email !== undefined) {
    const email = input.email.trim().toLowerCase();

    if (!email) {
      throw new HttpError("Email cannot be empty because it is used for nurse login.");
    }

    const duplicate = await HospitalNurse.findOne({
      hospitalId,
      email,
      _id: { $ne: nurse._id },
    }).select("_id");

    if (duplicate) {
      throw new HttpError("Another nurse already uses this email.", 409);
    }

    const duplicateUser = await HospitalUser.findOne({
      hospitalId,
      email,
      linkedProfileId: { $ne: nurse._id },
    }).select("_id");

    if (duplicateUser) {
      throw new HttpError("Another hospital user already uses this email.", 409);
    }

    nurse.email = email;
  }

  if (input.departmentId !== undefined) {
    nurse.departmentId = input.departmentId ? new Types.ObjectId(input.departmentId) : null;
  }

  if (input.wardId !== undefined) {
    nurse.wardId = input.wardId ? new Types.ObjectId(input.wardId) : null;
  }

  if (uploads.profileImage) {
    nurse.profileImage = `/${uploads.profileImage.path
      .split("\\")
      .join("/")
      .replace(/^.*?(uploads\/)/, "uploads/")}`;
  }

  if (uploads.certificates?.length) {
    nurse.certificates.push(...getCertificateDocuments(uploads.certificates));
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      await nurse.save({ session });

      const linkedUser: any = await HospitalUser.findOne({
        hospitalId,
        linkedProfileType: "NURSE",
        linkedProfileId: nurse._id,
      }).session(session);

      if (!linkedUser) {
        throw new HttpError("Nurse login account was not found.", 404);
      }

      linkedUser.firstName = nurse.firstName;
      linkedUser.lastName = nurse.lastName;
      linkedUser.email = nurse.email || "";
      linkedUser.phone = nurse.phone;
      linkedUser.departmentId = nurse.departmentId;

      // Keep the linked login account's custom role in sync.
      linkedUser.role = "NURSE";
      linkedUser.roleId = nurseRoleId;

      linkedUser.status = getHospitalUserStatus(nurse.status);

      await linkedUser.save({ session });
    });
  } finally {
    await session.endSession();
  }

  return nurse;
}

/**
 * Deactivate Nurse and linked HospitalUser account.
 */
export async function deactivateNurse(hospitalIdValue: string, nurseRecordId: string) {
  if (!Types.ObjectId.isValid(nurseRecordId)) {
    throw new HttpError("Invalid nurse record ID.");
  }

  const hospitalId = new Types.ObjectId(hospitalIdValue);

  const nurse = await HospitalNurse.findOne({
    _id: nurseRecordId,
    hospitalId,
  });

  if (!nurse) {
    throw new HttpError("Nurse not found.", 404);
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      nurse.status = "INACTIVE";

      await nurse.save({ session });

      await HospitalUser.updateOne(
        {
          hospitalId,
          linkedProfileType: "NURSE",
          linkedProfileId: nurse._id,
        },
        {
          $set: {
            status: "INACTIVE",
          },
        },
        { session },
      );
    });
  } finally {
    await session.endSession();
  }

  return {
    message: "Nurse and login account deactivated successfully.",
  };
}
