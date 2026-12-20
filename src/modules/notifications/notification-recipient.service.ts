import { Types } from "mongoose";
import HospitalUser from "../hospital-users/user.model";
import SuperAdmin from "../users/user.model";
import Role from "../roles-permissions/role.model";

export type NotificationRecipientType = "HOSPITAL_USER" | "SUPER_ADMIN";

export type NotificationModule =
  | "APPOINTMENTS"
  | "OPD_REGISTRATION"
  | "PATIENT_QUEUE"
  | "OPD_CONSULTATION"
  | "IPD_MANAGEMENT"
  | "EMERGENCY"
  | "ICU"
  | "OPERATION_THEATRE"
  | "NURSING_STATION"
  | "PRESCRIPTIONS"
  | "LABORATORY"
  | "RADIOLOGY"
  | "BLOOD_BANK"
  | "MEDICINES"
  | "PURCHASES"
  | "STOCK"
  | "EXPIRY_ALERTS"
  | "SUPPLIERS"
  | "BILLING"
  | "PAYMENTS"
  | "INSURANCE_TPA"
  | "REFUNDS"
  | "STAFF_ATTENDANCE"
  | "DUTY_ROSTER"
  | "PAYROLL";

export interface NotificationRecipient {
  recipientId: Types.ObjectId;
  recipientType: NotificationRecipientType;
}

export interface RecipientResolverInput {
  hospitalId: string;
  module: NotificationModule;
  senderId?: string;
  senderType?: NotificationRecipientType;
  assignedDoctorId?: string;
  assignedNurseId?: string;
  assignedStaffIds?: string[];
  assignedUserIds?: string[];
}

const MODULE_ROLES: Record<NotificationModule, string[]> = {
  APPOINTMENTS: ["RECEPTIONIST", "DOCTOR"],
  OPD_REGISTRATION: ["RECEPTIONIST"],
  PATIENT_QUEUE: ["NURSE", "DOCTOR"],
  OPD_CONSULTATION: ["NURSE", "DOCTOR"],
  IPD_MANAGEMENT: ["NURSE", "DOCTOR"],
  EMERGENCY: ["NURSE", "DOCTOR", "STAFF", "Emergency Staff"],
  ICU: ["NURSE", "DOCTOR", "ICU Nurse"],
  OPERATION_THEATRE: ["STAFF", "Surgeon", "OT Nurse", "Anaesthetist"],
  NURSING_STATION: ["NURSE", "Head Nurse"],
  PRESCRIPTIONS: ["PHARMACIST", "DOCTOR"],
  LABORATORY: ["LAB_TECHNICIAN", "Lab Manager"],
  RADIOLOGY: ["Radiologist", "Radiology Technician"],
  BLOOD_BANK: ["Blood Bank Staff", "STAFF"],
  MEDICINES: ["PHARMACIST"],
  PURCHASES: ["PHARMACIST", "Purchase Manager", "STAFF"],
  STOCK: ["PHARMACIST", "Inventory Manager", "STAFF"],
  EXPIRY_ALERTS: ["PHARMACIST", "Inventory Manager", "STAFF"],
  SUPPLIERS: ["Purchase Manager", "STAFF"],
  BILLING: ["BILLING_STAFF", "Billing Executive", "ACCOUNTANT"],
  PAYMENTS: ["ACCOUNTANT", "CASHIER", "Accounts", "Cashier"],
  INSURANCE_TPA: ["Insurance Executive", "STAFF", "ACCOUNTANT"],
  REFUNDS: ["ACCOUNTANT", "Cashier", "Accounts"],
  STAFF_ATTENDANCE: ["HR_MANAGER", "HR"],
  DUTY_ROSTER: ["HR_MANAGER", "HR", "STAFF", "NURSE", "DOCTOR"],
  PAYROLL: ["HR_MANAGER", "ACCOUNTANT", "Payroll Manager", "Accounts"],
};

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

function uniqueRecipients(items: NotificationRecipient[]): NotificationRecipient[] {
  const map = new Map<string, NotificationRecipient>();
  for (const item of items) {
    map.set(`${item.recipientType}:${String(item.recipientId)}`, item);
  }
  return Array.from(map.values());
}

export async function resolveModuleRecipients(
  input: RecipientResolverInput,
): Promise<NotificationRecipient[]> {
  if (!Types.ObjectId.isValid(input.hospitalId)) throw new Error("Invalid hospitalId.");

  const hospitalId = new Types.ObjectId(input.hospitalId);
  const senderId =
    input.senderId && Types.ObjectId.isValid(input.senderId)
      ? new Types.ObjectId(input.senderId)
      : undefined;
  const roleNames = MODULE_ROLES[input.module] || [];
  const systemRoles = roleNames.filter((role) => /^[A-Z_]+$/.test(role));

  const customRoles = await Role.find({
    hospitalId,
    status: "active",
  }).select("_id name slug");

  const wantedCustom = roleNames.filter((role) => !/^[A-Z_]+$/.test(role)).map(normalize);

  const matchedRoleIds = customRoles
    .filter(
      (role) =>
        wantedCustom.includes(normalize(role.name)) || wantedCustom.includes(normalize(role.slug)),
    )
    .map((role) => role._id);

  const roleQuery: any[] = [];
  if (systemRoles.length) roleQuery.push({ role: { $in: systemRoles } });
  if (matchedRoleIds.length) roleQuery.push({ roleId: { $in: matchedRoleIds } });

  const responsibleUsers = roleQuery.length
    ? await HospitalUser.find({
        hospitalId,
        status: "ACTIVE",
        $or: roleQuery,
      }).select("_id linkedProfileType linkedProfileId role roleId")
    : [];

  const assignedProfileIds = [input.assignedDoctorId, input.assignedNurseId]
    .filter((id): id is string => !!id && Types.ObjectId.isValid(id))
    .map((id) => new Types.ObjectId(id));
  const assignedStaffIds = (input.assignedStaffIds || [])
    .filter((id) => Types.ObjectId.isValid(id))
    .map((id) => new Types.ObjectId(id));
  const assignedUserIds = (input.assignedUserIds || [])
    .filter((id) => Types.ObjectId.isValid(id))
    .map((id) => new Types.ObjectId(id));

  let assignedUsers: any[] = [];
  if (assignedProfileIds.length || assignedUserIds.length || assignedStaffIds.length) {
    const or: any[] = [];
    if (assignedProfileIds.length) or.push({ linkedProfileId: { $in: assignedProfileIds } });
    if (assignedUserIds.length) or.push({ _id: { $in: assignedUserIds } });
    if (assignedStaffIds.length) or.push({ linkedProfileId: { $in: assignedStaffIds } });
    assignedUsers = await HospitalUser.find({
      hospitalId,
      status: "ACTIVE",
      $or: or,
    }).select("_id linkedProfileType linkedProfileId role roleId");
  }

  const hospitalAdmins = await HospitalUser.find({
    hospitalId,
    role: "HOSPITAL_ADMIN",
    status: "ACTIVE",
  }).select("_id");

  const superAdmins = await SuperAdmin.find({
    role: "SUPER_ADMIN",
    isActive: true,
  }).select("_id");

  const recipients: NotificationRecipient[] = [];
  const addHospital = (id: Types.ObjectId) =>
    recipients.push({ recipientId: id, recipientType: "HOSPITAL_USER" });

  // Assigned records receive only staff linked to that record, or explicitly supplied users.
  const useAssignedOnly = !!(
    input.assignedDoctorId ||
    input.assignedNurseId ||
    input.assignedStaffIds?.length ||
    input.assignedUserIds?.length
  );

  if (useAssignedOnly) {
    if (input.module === "DUTY_ROSTER") {
      responsibleUsers.forEach((user) => addHospital(user._id));
    }

    if (input.module === "APPOINTMENTS" || input.module === "OPD_REGISTRATION") {
      responsibleUsers
        .filter((user) => user.role === "RECEPTIONIST")
        .forEach((user) => addHospital(user._id));
    }

    if (input.module !== "OPD_REGISTRATION") {
      assignedUsers.forEach((user) => addHospital(user._id));
    }
  } else {
    responsibleUsers.forEach((user) => addHospital(user._id));
  }

  hospitalAdmins.forEach((user) => addHospital(user._id));
  superAdmins.forEach((admin) =>
    recipients.push({ recipientId: admin._id, recipientType: "SUPER_ADMIN" }),
  );

  let result = uniqueRecipients(recipients);
  if (input.senderType === "HOSPITAL_USER" && senderId) {
    result = result.filter(
      (recipient) =>
        !(
          recipient.recipientType === "HOSPITAL_USER" &&
          String(recipient.recipientId) === String(senderId)
        ),
    );
  }
  return result;
}
