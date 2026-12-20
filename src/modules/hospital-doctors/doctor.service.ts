import mongoose, { Types, type ClientSession } from "mongoose";

import { randomBytes } from "crypto";

import HospitalDepartment from "../hospital-departments/department.model";

import HospitalDoctor, { IDoctorCertificate, IHospitalDoctor } from "./doctor.model";

import HospitalUser from "../hospital-users/user.model";

import Role from "../roles-permissions/role.model";

// --------------------------------------------------

// TYPES

// --------------------------------------------------

export interface DoctorInput {
  departmentId: string;

  doctorCode: string;

  registrationNumber: string;

  firstName: string;

  lastName: string;

  gender: "MALE" | "FEMALE" | "OTHER";

  dateOfBirth?: string;

  email: string;

  phone: string;

  alternatePhone?: string;

  qualification: string[];

  specialization: string;

  experienceYears: number;

  consultationFee: number;

  licenseNumber: string;

  joiningDate?: string;

  address?: string;

  city?: string;

  state?: string;

  pincode?: string;

  status?: "ACTIVE" | "INACTIVE" | "ON_LEAVE";
}

export interface DoctorUpdateInput extends Partial<DoctorInput> {
  profileImage?: string | null;

  certificates?: IDoctorCertificate[];
}

export interface DoctorListOptions {
  page?: number;

  limit?: number;

  search?: string;

  departmentId?: string;

  status?: string;
}

export interface DoctorCredentials {
  username: string;

  password: string;

  userId: string;
}

interface DoctorListResult {
  doctors: IHospitalDoctor[];

  pagination: {
    total: number;

    page: number;

    limit: number;

    totalPages: number;
  };
}

// --------------------------------------------------

// HELPERS

// --------------------------------------------------

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const generateTemporaryPassword = (): string => `Ph@${randomBytes(12).toString("base64url")}9`;

const normalizeEmail = (email: string): string => email.trim().toLowerCase();

const validateObjectId = (id: string, fieldName: string): Types.ObjectId => {
  if (!Types.ObjectId.isValid(id)) {
    throw new Error(`Invalid ${fieldName}`);
  }

  return new Types.ObjectId(id);
};

const validateDepartment = async (
  hospitalId: Types.ObjectId,

  departmentId: string,

  session?: ClientSession,
): Promise<void> => {
  const departmentObjectId = validateObjectId(departmentId, "department ID");

  let query = HospitalDepartment.findOne({
    _id: departmentObjectId,

    hospitalId,

    status: "ACTIVE",
  });

  if (session) query = query.session(session);

  const department = await query;

  if (!department) {
    throw new Error("Department not found or inactive");
  }
};

/**

 * Automatically resolves the active custom Doctor role for the hospital.

 * Department is intentionally not part of the role lookup.

 */

const findDoctorRole = async (hospitalId: Types.ObjectId, session?: ClientSession) => {
  // Doctor RBAC role is hospital-scoped. Department is deliberately not used.
  let query = Role.findOne({
    hospitalId,
    status: "active",
    $or: [{ slug: "doctor" }, { name: /^\s*doctor\s*$/i }],
  });

  if (session) query = query.session(session);

  const role = await query;

  if (!role) {
    throw new Error(
      'Active Doctor role not found for this hospital. Create an active custom role named "Doctor".',
    );
  }

  if (!Array.isArray(role.permissions) || role.permissions.length === 0) {
    throw new Error(
      "The Doctor role has no permissions. Assign permissions before creating a doctor.",
    );
  }

  return role;
};

const getHospitalUserStatus = (doctorStatus: string): "ACTIVE" | "INACTIVE" =>
  doctorStatus === "ACTIVE" ? "ACTIVE" : "INACTIVE";

const handleDuplicateError = (error: unknown): never => {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11000
  ) {
    throw new Error("Doctor code, registration number, or email already exists in this hospital");
  }

  throw error;
};

// --------------------------------------------------

// CREATE DOCTOR

// Creates HospitalDoctor + linked HospitalUser.

// role is the account category; roleId is the custom RBAC role.

// --------------------------------------------------

export const createDoctor = async (
  hospitalIdString: string,

  input: DoctorInput,

  profileImage?: string,

  certificates: IDoctorCertificate[] = [],
): Promise<{
  doctor: IHospitalDoctor;

  credentials: DoctorCredentials;
}> => {
  const hospitalId = validateObjectId(hospitalIdString, "hospital ID");

  const session = await mongoose.startSession();

  try {
    let response: { doctor: IHospitalDoctor; credentials: DoctorCredentials } | undefined;

    await session.withTransaction(async () => {
      const email = normalizeEmail(input.email);

      await validateDepartment(hospitalId, input.departmentId, session);

      // AUTOMATIC ROLE ASSIGNMENT

      const doctorRole = await findDoctorRole(hospitalId, session);

      const existingDoctor = await HospitalDoctor.findOne({
        hospitalId,

        email,
      }).session(session);

      if (existingDoctor) {
        throw new Error("A doctor with this email already exists in this hospital");
      }

      const existingUser = await HospitalUser.findOne({
        hospitalId,

        email,
      }).session(session);

      if (existingUser) {
        throw new Error("A user with this email already exists in this hospital");
      }

      const temporaryPassword = generateTemporaryPassword();

      const departmentObjectId = new Types.ObjectId(input.departmentId);

      const doctorData = {
        ...input,

        hospitalId,

        departmentId: departmentObjectId,

        email,

        dateOfBirth: input.dateOfBirth ? new Date(input.dateOfBirth) : undefined,

        joiningDate: input.joiningDate ? new Date(input.joiningDate) : undefined,

        profileImage: profileImage || null,

        certificates,

        status: input.status || "ACTIVE",
      };

      const [doctor] = await HospitalDoctor.create([doctorData], {
        session,
      });

      const [hospitalUser] = await HospitalUser.create(
        [
          {
            hospitalId,

            firstName: input.firstName.trim(),

            lastName: input.lastName.trim(),

            email,

            phone: input.phone,

            password: temporaryPassword,

            // Account category

            role: "DOCTOR",

            // Department-specific custom RBAC role

            roleId: doctorRole._id,

            departmentId: departmentObjectId,

            linkedProfileType: "DOCTOR",

            linkedProfileId: doctor._id,

            status: getHospitalUserStatus(doctor.status),
          },
        ],

        { session },
      );

      response = {
        doctor,

        credentials: {
          username: email,

          password: temporaryPassword,

          userId: hospitalUser._id.toString(),
        },
      };
    });

    if (!response) throw new Error("Doctor creation failed");

    // Temporary password is returned only at creation time.

    return response;
  } catch (error) {
    return handleDuplicateError(error);
  } finally {
    await session.endSession();
  }
};

// --------------------------------------------------

// GET DOCTORS

// Search + pagination + filters

// --------------------------------------------------

export const getDoctors = async (
  hospitalIdString: string,

  options: DoctorListOptions = {},
): Promise<DoctorListResult> => {
  const hospitalId = validateObjectId(hospitalIdString, "hospital ID");

  const page = Math.max(1, Number(options.page) || 1);

  const limit = Math.min(100, Math.max(1, Number(options.limit) || 10));

  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = { hospitalId };

  if (options.status) filter.status = options.status;

  if (options.departmentId) {
    filter.departmentId = validateObjectId(options.departmentId, "department ID");
  }

  if (options.search?.trim()) {
    const searchRegex = new RegExp(escapeRegex(options.search.trim()), "i");

    filter.$or = [
      { firstName: searchRegex },

      { lastName: searchRegex },

      { doctorCode: searchRegex },

      { registrationNumber: searchRegex },

      { email: searchRegex },

      { phone: searchRegex },

      { specialization: searchRegex },

      { licenseNumber: searchRegex },
    ];
  }

  const [doctors, total] = await Promise.all([
    HospitalDoctor.find(filter)

      .populate("departmentId", "departmentName departmentCode")

      .sort({ createdAt: -1 })

      .skip(skip)

      .limit(limit)

      .lean(),

    HospitalDoctor.countDocuments(filter),
  ]);

  return {
    doctors: doctors as unknown as IHospitalDoctor[],

    pagination: {
      total,

      page,

      limit,

      totalPages: Math.ceil(total / limit),
    },
  };
};

// --------------------------------------------------

// GET DOCTOR BY ID

// --------------------------------------------------

export const getDoctorById = async (hospitalIdString: string, doctorIdString: string) => {
  const hospitalId = validateObjectId(hospitalIdString, "hospital ID");

  const doctorId = validateObjectId(doctorIdString, "doctor ID");

  const doctor = await HospitalDoctor.findOne({
    _id: doctorId,

    hospitalId,
  }).populate("departmentId", "departmentName departmentCode");

  if (!doctor) throw new Error("Doctor not found");

  return doctor;
};

// --------------------------------------------------

// UPDATE DOCTOR

// Updates doctor profile and linked HospitalUser.

// If department changes, automatically changes roleId.

// --------------------------------------------------

export const updateDoctor = async (
  hospitalIdString: string,

  doctorIdString: string,

  input: DoctorUpdateInput,

  profileImage?: string,
) => {
  const hospitalId = validateObjectId(hospitalIdString, "hospital ID");

  const doctorId = validateObjectId(doctorIdString, "doctor ID");

  const session = await mongoose.startSession();

  try {
    let updatedDoctor: IHospitalDoctor | null = null;

    await session.withTransaction(async () => {
      const doctor: any = await HospitalDoctor.findOne({
        _id: doctorId,

        hospitalId,
      }).session(session);

      if (!doctor) throw new Error("Doctor not found");

      const linkedUser: any = await HospitalUser.findOne({
        hospitalId,

        linkedProfileType: "DOCTOR",

        linkedProfileId: doctor._id,
      }).session(session);

      if (!linkedUser) throw new Error("Doctor login account not found");

      if (input.departmentId) {
        await validateDepartment(hospitalId, input.departmentId, session);

        // Resolve the Doctor role for the destination department.

        const doctorRole = await findDoctorRole(hospitalId, session);

        const departmentId = new Types.ObjectId(input.departmentId);

        doctor.departmentId = departmentId;

        linkedUser.departmentId = departmentId;

        // Keep account category as DOCTOR; only update the custom RBAC role.

        linkedUser.roleId = doctorRole._id;
      }

      if (input.email) {
        const email = normalizeEmail(input.email);

        const existingDoctor = await HospitalDoctor.findOne({
          hospitalId,

          email,

          _id: { $ne: doctor._id },
        }).session(session);

        if (existingDoctor) {
          throw new Error("Another doctor already uses this email");
        }

        const existingUser = await HospitalUser.findOne({
          hospitalId,

          email,

          _id: { $ne: linkedUser._id },
        }).session(session);

        if (existingUser) {
          throw new Error("Another user already uses this email");
        }

        doctor.email = email;

        linkedUser.email = email;
      }

      if (input.doctorCode !== undefined) {
        doctor.doctorCode = input.doctorCode.trim().toUpperCase();
      }

      if (input.registrationNumber !== undefined) {
        doctor.registrationNumber = input.registrationNumber.trim().toUpperCase();
      }

      if (input.firstName !== undefined) {
        doctor.firstName = input.firstName.trim();

        linkedUser.firstName = input.firstName.trim();
      }

      if (input.lastName !== undefined) {
        doctor.lastName = input.lastName.trim();

        linkedUser.lastName = input.lastName.trim();
      }

      if (input.gender !== undefined) doctor.gender = input.gender;

      if (input.dateOfBirth !== undefined) {
        doctor.dateOfBirth = input.dateOfBirth ? new Date(input.dateOfBirth) : undefined;
      }

      if (input.phone !== undefined) {
        doctor.phone = input.phone;

        linkedUser.phone = input.phone;
      }

      if (input.alternatePhone !== undefined) {
        doctor.alternatePhone = input.alternatePhone;
      }

      if (input.qualification !== undefined) {
        doctor.qualification = input.qualification;
      }

      if (input.specialization !== undefined) {
        doctor.specialization = input.specialization;
      }

      if (input.experienceYears !== undefined) {
        doctor.experienceYears = input.experienceYears;
      }

      if (input.consultationFee !== undefined) {
        doctor.consultationFee = input.consultationFee;
      }

      if (input.licenseNumber !== undefined) {
        doctor.licenseNumber = input.licenseNumber;
      }

      if (input.joiningDate !== undefined) {
        doctor.joiningDate = input.joiningDate ? new Date(input.joiningDate) : undefined;
      }

      if (input.address !== undefined) doctor.address = input.address;

      if (input.city !== undefined) doctor.city = input.city;

      if (input.state !== undefined) doctor.state = input.state;

      if (input.pincode !== undefined) doctor.pincode = input.pincode;

      if (input.status !== undefined) {
        doctor.status = input.status;

        linkedUser.status = getHospitalUserStatus(input.status);
      }

      if (profileImage) {
        doctor.profileImage = profileImage;
      } else if (input.profileImage === null) {
        doctor.profileImage = null;
      }

      if (input.certificates !== undefined) {
        doctor.certificates = input.certificates;
      }

      await doctor.save({ session });

      await linkedUser.save({ session });

      updatedDoctor = doctor;
    });

    if (!updatedDoctor) throw new Error("Doctor update failed");

    return updatedDoctor;
  } catch (error) {
    return handleDuplicateError(error);
  } finally {
    await session.endSession();
  }
};

// --------------------------------------------------

// ADD CERTIFICATES

// Appends new certificates without removing old ones.

// --------------------------------------------------

export const addDoctorCertificates = async (
  hospitalIdString: string,

  doctorIdString: string,

  certificates: IDoctorCertificate[],
) => {
  const hospitalId = validateObjectId(hospitalIdString, "hospital ID");

  const doctorId = validateObjectId(doctorIdString, "doctor ID");

  if (!certificates.length) {
    throw new Error("At least one certificate is required");
  }

  const doctor = await HospitalDoctor.findOneAndUpdate(
    { _id: doctorId, hospitalId },

    { $push: { certificates: { $each: certificates } } },

    { new: true, runValidators: true },
  );

  if (!doctor) throw new Error("Doctor not found");

  return doctor;
};

// --------------------------------------------------

// DELETE CERTIFICATE

// Removes one certificate metadata entry.

// --------------------------------------------------

export const deleteDoctorCertificate = async (
  hospitalIdString: string,

  doctorIdString: string,

  certificateIdString: string,
) => {
  const hospitalId = validateObjectId(hospitalIdString, "hospital ID");

  const doctorId = validateObjectId(doctorIdString, "doctor ID");

  const certificateId = validateObjectId(certificateIdString, "certificate ID");

  const doctor = await HospitalDoctor.findOneAndUpdate(
    {
      _id: doctorId,

      hospitalId,

      "certificates._id": certificateId,
    },

    { $pull: { certificates: { _id: certificateId } } },

    { new: true },
  );

  if (!doctor) throw new Error("Doctor or certificate not found");

  return doctor;
};

// --------------------------------------------------

// DELETE DOCTOR (SOFT DELETE)

// Deactivates doctor and linked login account.

// --------------------------------------------------

export const deleteDoctor = async (hospitalIdString: string, doctorIdString: string) => {
  const hospitalId = validateObjectId(hospitalIdString, "hospital ID");

  const doctorId = validateObjectId(doctorIdString, "doctor ID");

  const session = await mongoose.startSession();

  try {
    let deletedDoctor: IHospitalDoctor | null = null;

    await session.withTransaction(async () => {
      const doctor = await HospitalDoctor.findOne({
        _id: doctorId,

        hospitalId,
      }).session(session);

      if (!doctor) throw new Error("Doctor not found");

      doctor.status = "INACTIVE";

      await doctor.save({ session });

      await HospitalUser.updateOne(
        {
          hospitalId,

          linkedProfileType: "DOCTOR",

          linkedProfileId: doctor._id,
        },

        { $set: { status: "INACTIVE" } },

        { session },
      );

      deletedDoctor = doctor;
    });

    if (!deletedDoctor) {
      throw new Error("Doctor deactivation failed");
    }

    return {
      message: "Doctor deactivated successfully",

      doctor: deletedDoctor,
    };
  } finally {
    await session.endSession();
  }
};
