import { Types } from "mongoose";

import Notification from "./notification.model";
import HospitalUser from "../hospital-users/user.model";
import SuperAdmin from "../users/user.model";
import HospitalPatient from "../hospital-patients/patient.model";
import HospitalDoctor from "../hospital-doctors/doctor.model";

import { getIO } from "../../config/socket";

// =====================================================
// TYPES
// =====================================================

export type NotificationRecipientType = "HOSPITAL_USER" | "SUPER_ADMIN";

interface NotifyRolePermissionInput {
  hospitalId: string;
  roleId: string;
  roleName: string;
  permissions: string[];
  changedBy: string;
  senderType: NotificationRecipientType;
}

interface NotificationPayload {
  _id: string;
  title: string;
  message: string;
  type: string;
  priority?: string;
  isRead: boolean;
  createdAt: Date;
  metadata?: Record<string, unknown>;
}

interface NotificationRecipient {
  recipientId: Types.ObjectId;
  recipientType: NotificationRecipientType;
}

export interface NotificationQueryFilters {
  isRead?: boolean;
  type?: string;
  priority?: string;
  status?: string;
}

// =====================================================
// COMMON HELPERS
// =====================================================

function validateObjectIds(...ids: string[]): boolean {
  return ids.every((id) => typeof id === "string" && Types.ObjectId.isValid(id));
}

function getRecipientRoom(recipientId: string, recipientType: NotificationRecipientType): string {
  return recipientType === "SUPER_ADMIN"
    ? `SUPER_ADMIN:${recipientId}`
    : `HOSPITAL_USER:${recipientId}`;
}

function emitNotification(
  recipientId: string,
  recipientType: NotificationRecipientType,
  notification: NotificationPayload,
): void {
  const roomName = getRecipientRoom(recipientId, recipientType);

  getIO().to(roomName).emit("notification:new", notification);

  console.log("Notification emitted:", {
    recipientId,
    recipientType,
    roomName,
    notificationId: notification._id,
  });
}

// =====================================================
// ROLE PERMISSION UPDATE NOTIFICATION
// =====================================================

export async function notifyRolePermissionUpdated(input: NotifyRolePermissionInput) {
  const { hospitalId, roleId, roleName, permissions, changedBy, senderType } = input;

  if (!validateObjectIds(hospitalId, roleId, changedBy)) {
    throw new Error("Invalid notification reference ID.");
  }

  const hospitalObjectId = new Types.ObjectId(hospitalId);
  const roleObjectId = new Types.ObjectId(roleId);
  const senderObjectId = new Types.ObjectId(changedBy);

  const excludeSender = senderType === "HOSPITAL_USER" ? { _id: { $ne: senderObjectId } } : {};

  const roleUsers = await HospitalUser.find({
    hospitalId: hospitalObjectId,
    roleId: roleObjectId,
    status: "ACTIVE",
    ...excludeSender,
  }).select("_id role roleId linkedProfileType linkedProfileId");

  const hospitalAdmins = await HospitalUser.find({
    hospitalId: hospitalObjectId,
    role: "HOSPITAL_ADMIN",
    status: "ACTIVE",
    ...excludeSender,
  }).select("_id role");

  const superAdmins = await SuperAdmin.find({
    isActive: true,
    role: "SUPER_ADMIN",
  }).select("_id");

  const recipientMap = new Map<string, NotificationRecipient>();

  const addRecipient = (recipientId: Types.ObjectId, recipientType: NotificationRecipientType) => {
    const key = `${recipientType}:${String(recipientId)}`;

    if (!recipientMap.has(key)) {
      recipientMap.set(key, {
        recipientId,
        recipientType,
      });
    }
  };

  roleUsers.forEach((user) => {
    addRecipient(user._id, "HOSPITAL_USER");
  });

  hospitalAdmins.forEach((admin) => {
    addRecipient(admin._id, "HOSPITAL_USER");
  });

  superAdmins.forEach((admin) => {
    addRecipient(admin._id, "SUPER_ADMIN");
  });

  const recipients = Array.from(recipientMap.values());

  if (recipients.length === 0) {
    return {
      success: true,
      notifiedCount: 0,
      hospitalUserCount: roleUsers.length,
      hospitalAdminCount: hospitalAdmins.length,
      superAdminCount: superAdmins.length,
      permissionUpdatedCount: 0,
    };
  }

  const title = "Permissions Updated";

  const message = `Permissions for the ${roleName} role in the hospital have been updated.`;

  const documents = recipients.map((recipient) => ({
    hospitalId: hospitalObjectId,
    recipientId: recipient.recipientId,
    recipientType: recipient.recipientType,
    senderId: senderObjectId,
    senderType,
    roleId: roleObjectId,
    title,
    message,
    type: "PERMISSION_UPDATE",
    priority: "HIGH",
    isRead: false,
    status: "ACTIVE",
    metadata: {
      roleName,
      permissions,
    },
  }));

  const savedNotifications = await Notification.insertMany(documents);

  for (const notification of savedNotifications) {
    const recipientId = String(notification.recipientId);

    const recipientType = notification.recipientType as NotificationRecipientType;

    const payload: NotificationPayload = {
      _id: String(notification._id),
      title: notification.title,
      message: notification.message,
      type: notification.type,
      priority: notification.priority,
      isRead: notification.isRead,
      createdAt: notification.createdAt,
      metadata: notification.metadata as Record<string, unknown>,
    };

    try {
      emitNotification(recipientId, recipientType, payload);
    } catch (error) {
      console.error("Permission notification emit failed:", error);
    }
  }

  const io = getIO();

  let permissionUpdatedCount = 0;

  for (const user of roleUsers) {
    const userId = String(user._id);
    const roomName = getRecipientRoom(userId, "HOSPITAL_USER");

    io.to(roomName).emit("permissions:updated", {
      roleId: String(roleObjectId),
      roleName,
      permissions,
    });

    permissionUpdatedCount++;
  }

  return {
    success: true,
    notifiedCount: savedNotifications.length,
    hospitalUserCount: roleUsers.length,
    hospitalAdminCount: hospitalAdmins.length,
    superAdminCount: superAdmins.length,
    permissionUpdatedCount,
  };
}

// =====================================================
// NEW APPOINTMENT NOTIFICATION
// =====================================================

interface NotifyNewAppointmentInput {
  hospitalId: string;
  appointmentId: string;
  appointmentNumber: string;
  doctorId: string;
  patientName: string;
  appointmentDate: Date;
  startTime: string;
  senderId: string;
}

export async function notifyNewAppointment(input: NotifyNewAppointmentInput) {
  const {
    hospitalId,
    appointmentId,
    appointmentNumber,
    doctorId,
    patientName,
    appointmentDate,
    startTime,
    senderId,
  } = input;

  if (!validateObjectIds(hospitalId, appointmentId, doctorId, senderId)) {
    throw new Error("Invalid appointment notification reference ID.");
  }

  const hospitalObjectId = new Types.ObjectId(hospitalId);
  const doctorObjectId = new Types.ObjectId(doctorId);
  const senderObjectId = new Types.ObjectId(senderId);

  const [doctorUsers, receptionists, hospitalAdmins, superAdmins] = await Promise.all([
    HospitalUser.find({
      hospitalId: hospitalObjectId,
      linkedProfileType: "DOCTOR",
      linkedProfileId: doctorObjectId,
      status: "ACTIVE",
    }).select("_id"),

    HospitalUser.find({
      hospitalId: hospitalObjectId,
      role: "RECEPTIONIST",
      status: "ACTIVE",
    }).select("_id"),

    HospitalUser.find({
      hospitalId: hospitalObjectId,
      role: "HOSPITAL_ADMIN",
      status: "ACTIVE",
    }).select("_id"),

    SuperAdmin.find({
      isActive: true,
      role: "SUPER_ADMIN",
    }).select("_id"),
  ]);

  const recipientMap = new Map<string, NotificationRecipient>();

  const addRecipient = (recipientId: Types.ObjectId, recipientType: NotificationRecipientType) => {
    const key = `${recipientType}:${String(recipientId)}`;

    if (!recipientMap.has(key)) {
      recipientMap.set(key, {
        recipientId,
        recipientType,
      });
    }
  };

  doctorUsers.forEach((user) => {
    addRecipient(user._id, "HOSPITAL_USER");
  });

  receptionists.forEach((user) => {
    addRecipient(user._id, "HOSPITAL_USER");
  });

  hospitalAdmins.forEach((user) => {
    addRecipient(user._id, "HOSPITAL_USER");
  });

  superAdmins.forEach((admin) => {
    addRecipient(admin._id, "SUPER_ADMIN");
  });

  const recipients = Array.from(recipientMap.values());

  if (recipients.length === 0) {
    return {
      success: true,
      notifiedCount: 0,
      doctorCount: doctorUsers.length,
      receptionistCount: receptionists.length,
      hospitalAdminCount: hospitalAdmins.length,
      superAdminCount: superAdmins.length,
    };
  }

  const title = "New Appointment Booked";

  const message =
    `Appointment ${appointmentNumber} has been booked for ` +
    `${patientName} on ${appointmentDate.toISOString().slice(0, 10)} ` +
    `at ${startTime}.`;

  const documents = recipients.map((recipient) => ({
    hospitalId: hospitalObjectId,
    recipientId: recipient.recipientId,
    recipientType: recipient.recipientType,
    senderId: senderObjectId,
    senderType: "HOSPITAL_USER" as NotificationRecipientType,
    title,
    message,
    type: "APPOINTMENT",
    priority: "HIGH",
    isRead: false,
    status: "ACTIVE",
    actionUrl: `/dashboard/hospital/appointments/${appointmentId}`,
    metadata: {
      event: "NEW_APPOINTMENT",
      appointmentId,
      appointmentNumber,
      doctorId,
      patientName,
      appointmentDate,
      startTime,
    },
  }));

  const savedNotifications = await Notification.insertMany(documents);

  for (const notification of savedNotifications) {
    const recipientId = String(notification.recipientId);

    const recipientType = notification.recipientType as NotificationRecipientType;

    const payload: NotificationPayload = {
      _id: String(notification._id),
      title: notification.title,
      message: notification.message,
      type: notification.type,
      priority: notification.priority,
      isRead: notification.isRead,
      createdAt: notification.createdAt,
      metadata: notification.metadata as Record<string, unknown>,
    };

    try {
      emitNotification(recipientId, recipientType, payload);
    } catch (error) {
      console.error("Appointment notification emit failed:", error);
    }
  }

  console.log("========== APPOINTMENT NOTIFICATION SUMMARY ==========");
  console.log("Appointment:", appointmentNumber);
  console.log("Doctor users:", doctorUsers.length);
  console.log("Receptionists:", receptionists.length);
  console.log("Hospital admins:", hospitalAdmins.length);
  console.log("Super admins:", superAdmins.length);
  console.log("Total notifications:", savedNotifications.length);
  console.log("======================================================");

  return {
    success: true,
    notifiedCount: savedNotifications.length,
    doctorCount: doctorUsers.length,
    receptionistCount: receptionists.length,
    hospitalAdminCount: hospitalAdmins.length,
    superAdminCount: superAdmins.length,
  };
}

// =====================================================
// OPD REGISTRATION NOTIFICATION
// =====================================================

type OPDNotificationEvent = "CREATED" | "UPDATED" | "CANCELLED";

interface NotifyOPDRegistrationInput {
  hospitalId: string;
  registrationId: string;
  registrationNumber: string;
  patientId: string;
  doctorId: string;
  senderId: string;
  event: OPDNotificationEvent;
}

export async function notifyOPDRegistrationChanged(input: NotifyOPDRegistrationInput) {
  const { hospitalId, registrationId, registrationNumber, patientId, doctorId, senderId, event } =
    input;

  if (!validateObjectIds(hospitalId, registrationId, patientId, doctorId, senderId)) {
    throw new Error("Invalid OPD notification reference ID.");
  }

  const hospitalObjectId = new Types.ObjectId(hospitalId);
  const patientObjectId = new Types.ObjectId(patientId);
  const doctorObjectId = new Types.ObjectId(doctorId);
  const senderObjectId = new Types.ObjectId(senderId);

  const [patient, doctor, doctorUsers, hospitalAdmins, superAdmins] = await Promise.all([
    HospitalPatient.findOne({
      _id: patientObjectId,
      hospitalId: hospitalObjectId,
    }).select("firstName lastName"),

    HospitalDoctor.findOne({
      _id: doctorObjectId,
      hospitalId: hospitalObjectId,
    }).select("firstName lastName"),

    // HospitalUser account linked to the assigned doctor profile.
    HospitalUser.find({
      hospitalId: hospitalObjectId,
      linkedProfileType: "DOCTOR",
      linkedProfileId: doctorObjectId,
      status: "ACTIVE",
    }).select("_id"),

    // Active Hospital Admins.
    HospitalUser.find({
      hospitalId: hospitalObjectId,
      role: "HOSPITAL_ADMIN",
      status: "ACTIVE",
    }).select("_id"),

    // Active Super Admins.
    SuperAdmin.find({
      isActive: true,
      role: "SUPER_ADMIN",
    }).select("_id"),
  ]);

  const patientName = patient ? `${patient.firstName} ${patient.lastName || ""}`.trim() : "Patient";

  const doctorName = doctor ? `${doctor.firstName} ${doctor.lastName || ""}`.trim() : "Doctor";

  // Prepare unique recipients.
  const recipientMap = new Map<string, NotificationRecipient>();

  const addRecipient = (recipientId: Types.ObjectId, recipientType: NotificationRecipientType) => {
    const key = `${recipientType}:${String(recipientId)}`;

    if (!recipientMap.has(key)) {
      recipientMap.set(key, {
        recipientId,
        recipientType,
      });
    }
  };

  doctorUsers.forEach((user) => {
    addRecipient(user._id, "HOSPITAL_USER");
  });

  hospitalAdmins.forEach((admin) => {
    addRecipient(admin._id, "HOSPITAL_USER");
  });

  superAdmins.forEach((admin) => {
    addRecipient(admin._id, "SUPER_ADMIN");
  });

  const recipients = Array.from(recipientMap.values());

  if (recipients.length === 0) {
    return {
      success: true,
      notifiedCount: 0,
      doctorCount: doctorUsers.length,
      hospitalAdminCount: hospitalAdmins.length,
      superAdminCount: superAdmins.length,
    };
  }

  const notificationDetails = {
    CREATED: {
      title: "New OPD Registration Created",
      message:
        `OPD registration ${registrationNumber} has been created ` +
        `for ${patientName}. Assigned Doctor: ${doctorName}.`,
    },

    UPDATED: {
      title: "OPD Registration Updated",
      message:
        `OPD registration ${registrationNumber} for ${patientName} ` +
        `has been updated. Assigned Doctor: ${doctorName}.`,
    },

    CANCELLED: {
      title: "OPD Registration Cancelled",
      message: `OPD registration ${registrationNumber} for ${patientName} ` + "has been cancelled.",
    },
  }[event];

  const documents = recipients.map((recipient) => ({
    hospitalId: hospitalObjectId,
    recipientId: recipient.recipientId,
    recipientType: recipient.recipientType,
    senderId: senderObjectId,
    senderType: "HOSPITAL_USER" as NotificationRecipientType,
    title: notificationDetails.title,
    message: notificationDetails.message,
    type: "OPD_REGISTRATION",
    priority: "HIGH",
    isRead: false,
    status: "ACTIVE",
    actionUrl: "/dashboard/hospital/opd-registration",
    metadata: {
      event: `OPD_REGISTRATION_${event}`,
      registrationId,
      registrationNumber,
      patientId,
      patientName,
      doctorId,
      doctorName,
    },
  }));

  // Save notifications in MongoDB.
  const savedNotifications = await Notification.insertMany(documents);

  // Emit real-time notifications.
  for (const notification of savedNotifications) {
    const recipientId = String(notification.recipientId);

    const recipientType = notification.recipientType as NotificationRecipientType;

    const payload: NotificationPayload = {
      _id: String(notification._id),
      title: notification.title,
      message: notification.message,
      type: notification.type,
      priority: notification.priority,
      isRead: notification.isRead,
      createdAt: notification.createdAt,
      metadata: notification.metadata as Record<string, unknown>,
    };

    try {
      emitNotification(recipientId, recipientType, payload);
    } catch (error) {
      console.error(`OPD notification emit failed for ${recipientId}:`, error);
    }
  }

  console.log("========== OPD NOTIFICATION SUMMARY ==========");
  console.log("Event:", event);
  console.log("Registration:", registrationNumber);
  console.log("Doctor users:", doctorUsers.length);
  console.log("Hospital admins:", hospitalAdmins.length);
  console.log("Super admins:", superAdmins.length);
  console.log("Total notifications:", savedNotifications.length);
  console.log("==============================================");

  return {
    success: true,
    notifiedCount: savedNotifications.length,
    doctorCount: doctorUsers.length,
    hospitalAdminCount: hospitalAdmins.length,
    superAdminCount: superAdmins.length,
  };
}

// =====================================================
// CENTRALIZED MODULE NOTIFICATION API
// =====================================================

import {
  resolveModuleRecipients,
  type NotificationModule,
  type NotificationRecipient as ResolvedNotificationRecipient,
} from "./notification-recipient.service";

export interface ModuleNotificationInput {
  hospitalId: string;
  module: NotificationModule;
  event:
    | "CREATE"
    | "UPDATE"
    | "DELETE"
    | "CANCEL"
    | "STATUS_CHANGE"
    | "ASSIGN"
    | "REASSIGN"
    | "APPROVE"
    | "REJECT"
    | "COMPLETE"
    | "PAYMENT"
    | "REFUND"
    | "LOW_STOCK"
    | "EXPIRY_ALERT"
    | "ATTENDANCE"
    | "DUTY_ROSTER_CHANGE";
  recordId: string;
  recordNumber?: string;
  senderId: string;
  senderType?: NotificationRecipientType;
  title: string;
  message: string;
  priority?: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  actionUrl?: string;
  metadata?: Record<string, unknown>;
  assignedDoctorId?: string;
  assignedNurseId?: string;
  assignedStaffIds?: string[];
  assignedUserIds?: string[];
}

export async function resolveModuleNotificationRecipients(input: {
  hospitalId: string;
  module: NotificationModule;
  senderId?: string;
  senderType?: NotificationRecipientType;
  assignedDoctorId?: string;
  assignedNurseId?: string;
  assignedStaffIds?: string[];
  assignedUserIds?: string[];
}): Promise<ResolvedNotificationRecipient[]> {
  return resolveModuleRecipients(input);
}

export async function createAndEmitNotifications(input: {
  hospitalId: string;
  senderId: string;
  senderType: NotificationRecipientType;
  recipients: ResolvedNotificationRecipient[];
  title: string;
  message: string;
  type: string;
  priority?: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  actionUrl?: string;
  metadata?: Record<string, unknown>;
}) {
  if (!validateObjectIds(input.hospitalId, input.senderId)) {
    throw new Error("Invalid notification reference ID.");
  }

  const hospitalObjectId = new Types.ObjectId(input.hospitalId);
  const senderObjectId = new Types.ObjectId(input.senderId);
  const recipientMap = new Map<string, ResolvedNotificationRecipient>();

  for (const recipient of input.recipients) {
    if (!recipient.recipientId || !Types.ObjectId.isValid(recipient.recipientId)) continue;
    recipientMap.set(`${recipient.recipientType}:${String(recipient.recipientId)}`, recipient);
  }

  const recipients = Array.from(recipientMap.values()).filter(
    (recipient) =>
      !(
        input.senderType === "HOSPITAL_USER" &&
        recipient.recipientType === "HOSPITAL_USER" &&
        String(recipient.recipientId) === String(senderObjectId)
      ),
  );

  if (!recipients.length) return { success: true, notifiedCount: 0 };

  const documents = recipients.map((recipient) => ({
    hospitalId: hospitalObjectId,
    recipientId: recipient.recipientId,
    recipientType: recipient.recipientType,
    senderId: senderObjectId,
    senderType: input.senderType,
    title: input.title,
    message: input.message,
    type: input.type,
    priority: input.priority || "MEDIUM",
    isRead: false,
    status: "ACTIVE" as const,
    actionUrl: input.actionUrl || "",
    metadata: input.metadata || {},
  }));

  const savedNotifications = await Notification.insertMany(documents);

  for (const notification of savedNotifications) {
    try {
      const recipientId = String(notification.recipientId);
      const recipientType = notification.recipientType as NotificationRecipientType;
      const payload: NotificationPayload = {
        _id: String(notification._id),
        title: notification.title,
        message: notification.message,
        type: notification.type,
        priority: notification.priority,
        isRead: notification.isRead,
        createdAt: notification.createdAt,
        metadata: notification.metadata as Record<string, unknown>,
      };
      emitNotification(recipientId, recipientType, payload);

      const unreadCount = await getUnreadNotificationCount(recipientId, recipientType);
      getIO()
        .to(getRecipientRoom(recipientId, recipientType))
        .emit("notification:count", { unreadCount });
    } catch (error) {
      console.error("Module notification socket delivery failed:", error);
    }
  }

  return { success: true, notifiedCount: savedNotifications.length };
}

export async function notifyModuleEventSafely(input: ModuleNotificationInput): Promise<void> {
  try {
    await notifyModuleEvent(input);
  } catch (error) {
    console.error(`Notification delivery failed for ${input.module}:${input.event}:`, error);
  }
}

export async function notifyModuleEvent(input: ModuleNotificationInput) {
  if (!validateObjectIds(input.hospitalId, input.recordId, input.senderId)) {
    throw new Error("Invalid module notification reference ID.");
  }

  const recipients = await resolveModuleRecipients({
    hospitalId: input.hospitalId,
    module: input.module,
    senderId: input.senderId,
    senderType: input.senderType || "HOSPITAL_USER",
    assignedDoctorId: input.assignedDoctorId,
    assignedNurseId: input.assignedNurseId,
    assignedStaffIds: input.assignedStaffIds,
    assignedUserIds: input.assignedUserIds,
  });

  const type =
    input.module === "APPOINTMENTS"
      ? "APPOINTMENT"
      : input.module === "OPD_REGISTRATION"
        ? "OPD_REGISTRATION"
        : input.module === "PATIENT_QUEUE"
          ? "PATIENT_QUEUE"
          : input.module === "OPD_CONSULTATION"
            ? "OPD_CONSULTATION"
            : input.module === "IPD_MANAGEMENT"
              ? "IPD_MANAGEMENT"
              : input.module === "OPERATION_THEATRE"
                ? "OPERATION_THEATRE"
                : input.module === "NURSING_STATION"
                  ? "NURSING_STATION"
                  : input.module === "PRESCRIPTIONS"
                    ? "PRESCRIPTION"
                    : input.module === "EXPIRY_ALERTS"
                      ? "EXPIRY_ALERT"
                      : input.module;

  return createAndEmitNotifications({
    hospitalId: input.hospitalId,
    senderId: input.senderId,
    senderType: input.senderType || "HOSPITAL_USER",
    recipients,
    title: input.title,
    message: input.message,
    type,
    priority: input.priority,
    actionUrl: input.actionUrl,
    metadata: {
      module: input.module,
      event: input.event,
      recordId: input.recordId,
      ...(input.recordNumber ? { recordNumber: input.recordNumber } : {}),
      ...(input.assignedDoctorId ? { doctorId: input.assignedDoctorId } : {}),
      ...(input.assignedNurseId ? { nurseId: input.assignedNurseId } : {}),
      ...(input.assignedStaffIds?.length ? { assignedStaffIds: input.assignedStaffIds } : {}),
      ...(input.assignedUserIds?.length
        ? { assignedUserId: input.assignedUserIds[0], assignedUserIds: input.assignedUserIds }
        : {}),
      ...(input.metadata || {}),
    },
  });
}

// =====================================================
// NOTIFICATION QUERY
// =====================================================

function buildNotificationQuery(
  userId: string,
  recipientType: NotificationRecipientType,
  filters: NotificationQueryFilters = {},
) {
  if (!Types.ObjectId.isValid(userId)) {
    throw new Error("Invalid user ID.");
  }

  const query: Record<string, unknown> = {
    recipientId: new Types.ObjectId(userId),
    recipientType,
  };

  if (filters.status === "ARCHIVED") {
    query.status = "ARCHIVED";
  } else {
    query.status = { $ne: "ARCHIVED" };
  }

  if (filters.isRead !== undefined) {
    query.isRead = filters.isRead;
  }

  if (filters.type) {
    query.type = filters.type;
  }

  if (filters.priority) {
    query.priority = filters.priority;
  }

  return query;
}

// =====================================================
// GET MY NOTIFICATIONS
// =====================================================

export async function getMyNotifications(
  userId: string,
  recipientType: NotificationRecipientType,
  filters: NotificationQueryFilters = {},
  page = 1,
  limit = 50,
) {
  const query = buildNotificationQuery(userId, recipientType, filters);

  const safePage = Math.max(1, page);
  const safeLimit = Math.min(100, Math.max(1, limit));

  return Notification.find(query)
    .sort({ createdAt: -1 })
    .skip((safePage - 1) * safeLimit)
    .limit(safeLimit)
    .lean();
}

// =====================================================
// GET NOTIFICATIONS COUNT
// =====================================================

export async function getMyNotificationsCount(
  userId: string,
  recipientType: NotificationRecipientType,
  filters: NotificationQueryFilters = {},
) {
  const query = buildNotificationQuery(userId, recipientType, filters);

  return Notification.countDocuments(query);
}

// =====================================================
// GET UNREAD NOTIFICATION COUNT
// =====================================================

export async function getUnreadNotificationCount(
  userId: string,
  recipientType: NotificationRecipientType,
) {
  if (!Types.ObjectId.isValid(userId)) {
    throw new Error("Invalid user ID.");
  }

  return Notification.countDocuments({
    recipientId: new Types.ObjectId(userId),
    recipientType,
    isRead: false,
    status: { $ne: "ARCHIVED" },
  });
}

// =====================================================
// MARK ONE NOTIFICATION AS READ
// =====================================================

export async function markNotificationAsRead(
  userId: string,
  notificationId: string,
  recipientType: NotificationRecipientType,
) {
  if (!validateObjectIds(userId, notificationId)) {
    throw new Error("Invalid notification ID.");
  }

  return Notification.findOneAndUpdate(
    {
      _id: new Types.ObjectId(notificationId),
      recipientId: new Types.ObjectId(userId),
      recipientType,
      isRead: false,
      status: { $ne: "ARCHIVED" },
    },
    {
      $set: {
        isRead: true,
        readAt: new Date(),
      },
    },
    {
      new: true,
    },
  );
}

// =====================================================
// MARK ALL NOTIFICATIONS AS READ
// =====================================================

export async function markAllNotificationsAsRead(
  userId: string,
  recipientType: NotificationRecipientType,
) {
  if (!Types.ObjectId.isValid(userId)) {
    throw new Error("Invalid user ID.");
  }

  const result = await Notification.updateMany(
    {
      recipientId: new Types.ObjectId(userId),
      recipientType,
      isRead: false,
      status: { $ne: "ARCHIVED" },
    },
    {
      $set: {
        isRead: true,
        readAt: new Date(),
      },
    },
  );

  return {
    success: true,
    modifiedCount: result.modifiedCount,
  };
}

// =====================================================
// ARCHIVE ONE NOTIFICATION
// =====================================================

export async function archiveNotification(
  userId: string,
  notificationId: string,
  recipientType: NotificationRecipientType,
) {
  if (!validateObjectIds(userId, notificationId)) {
    throw new Error("Invalid notification ID.");
  }

  return Notification.findOneAndUpdate(
    {
      _id: new Types.ObjectId(notificationId),
      recipientId: new Types.ObjectId(userId),
      recipientType,
      status: { $ne: "ARCHIVED" },
    },
    {
      $set: {
        status: "ARCHIVED",
      },
    },
    {
      new: true,
    },
  );
}

// =====================================================
// ARCHIVE ALL NOTIFICATIONS
// =====================================================

export async function archiveAllNotifications(
  userId: string,
  recipientType: NotificationRecipientType,
) {
  if (!Types.ObjectId.isValid(userId)) {
    throw new Error("Invalid user ID.");
  }

  const result = await Notification.updateMany(
    {
      recipientId: new Types.ObjectId(userId),
      recipientType,
      status: { $ne: "ARCHIVED" },
    },
    {
      $set: {
        status: "ARCHIVED",
      },
    },
  );

  return {
    success: true,
    modifiedCount: result.modifiedCount,
  };
}
