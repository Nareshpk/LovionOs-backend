import { Types } from "mongoose";

import Appointment, { AppointmentStatus, AppointmentType } from "./appointment.model";

import Hospital from "../hospitals/hospital.model";
import Patient from "../hospital-patients/patient.model";
import Doctor from "../hospital-doctors/doctor.model";
import Department from "../hospital-departments/department.model";
import DoctorSchedule from "../hospital-doctor-schedules/schedule.model";

// Change this path if your notification module has a different folder name.
import { notifyNewAppointment, notifyModuleEvent } from "../notifications/notification.service";

// =====================================================
// TYPES
// =====================================================

type DayOfWeek = "MONDAY" | "TUESDAY" | "WEDNESDAY" | "THURSDAY" | "FRIDAY" | "SATURDAY" | "SUNDAY";

type ScheduleBreak = {
  startTime: string;
  endTime: string;
};

type CreateAppointmentInput = {
  patientId: string;
  doctorId: string;
  departmentId: string;
  appointmentDate: string;
  startTime: string;
  appointmentType?: AppointmentType;
  reason?: string;
  notes?: string;
};

type ListAppointmentFilters = {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  doctorId?: string;
  patientId?: string;
  from?: string;
  to?: string;
};

// =====================================================
// CONSTANTS
// =====================================================

const activeStatuses = [
  AppointmentStatus.BOOKED,
  AppointmentStatus.CONFIRMED,
  AppointmentStatus.CHECKED_IN,
];

// =====================================================
// DATE HELPERS
// =====================================================

const getDayOfWeek = (date: Date): DayOfWeek => {
  const days: DayOfWeek[] = [
    "SUNDAY",
    "MONDAY",
    "TUESDAY",
    "WEDNESDAY",
    "THURSDAY",
    "FRIDAY",
    "SATURDAY",
  ];

  return days[date.getDay()];
};

const toMinutes = (time: string): number => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

const toTime = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;

  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
};

const dateOnly = (date: string): Date => {
  return new Date(`${date}T00:00:00.000Z`);
};

const dateKey = (date: Date): string => {
  return date.toISOString().slice(0, 10);
};

const overlaps = (start: number, end: number, otherStart: number, otherEnd: number) =>
  start < otherEnd && end > otherStart;

// =====================================================
// GET HOSPITAL
// =====================================================

const getHospital = async (ownerId: string) => {
  if (!Types.ObjectId.isValid(ownerId)) {
    throw new Error("Invalid hospital owner ID");
  }

  const hospital = await Hospital.findOne({
    ownerId: new Types.ObjectId(ownerId),
  });

  if (!hospital) {
    throw new Error("Hospital not found");
  }

  return hospital;
};

// =====================================================
// GET DOCTOR SCHEDULE
// =====================================================

const getDoctorSchedule = async (hospitalId: Types.ObjectId, doctorId: string, date: Date) => {
  const dayOfWeek = getDayOfWeek(date);

  return DoctorSchedule.find({
    hospitalId,
    doctorId: new Types.ObjectId(doctorId),
    dayOfWeek,
    status: "ACTIVE",
    effectiveFrom: { $lte: date },
    effectiveTo: { $gte: date },
  }).sort({ startTime: 1 });
};

// =====================================================
// GET AVAILABLE SLOTS
// =====================================================

export const getAvailableSlots = async (
  ownerId: string,
  doctorId: string,
  appointmentDate: string,
) => {
  const hospital = await getHospital(ownerId);

  if (!Types.ObjectId.isValid(doctorId)) {
    throw new Error("Invalid doctor ID");
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate)) {
    throw new Error("Invalid appointment date");
  }

  const date = dateOnly(appointmentDate);

  if (Number.isNaN(date.getTime()) || dateKey(date) !== appointmentDate) {
    throw new Error("Invalid appointment date");
  }

  const doctor = await Doctor.findOne({
    _id: doctorId,
    hospitalId: hospital._id,
    status: "ACTIVE",
  });

  if (!doctor) {
    throw new Error("Active doctor not found");
  }

  const schedules = await getDoctorSchedule(hospital._id, doctorId, date);

  if (!schedules.length) {
    return {
      doctorId,
      appointmentDate,
      slots: [],
    };
  }

  const bookedAppointments = await Appointment.find({
    hospitalId: hospital._id,
    doctorId: new Types.ObjectId(doctorId),
    appointmentDate: date,
    status: { $in: activeStatuses },
  }).select("startTime endTime");

  const slots: {
    startTime: string;
    endTime: string;
    available: boolean;
  }[] = [];

  for (const schedule of schedules) {
    const start = toMinutes(schedule.startTime);
    const end = toMinutes(schedule.endTime);
    const duration = schedule.slotDurationMinutes;

    if (!Number.isFinite(duration) || duration <= 0 || start >= end) {
      continue;
    }

    const breaks = (schedule.breaks || []) as ScheduleBreak[];

    for (let slotStart = start; slotStart + duration <= end; slotStart += duration) {
      const slotEnd = slotStart + duration;

      const isBreak = breaks.some((item) =>
        overlaps(slotStart, slotEnd, toMinutes(item.startTime), toMinutes(item.endTime)),
      );

      if (isBreak) {
        continue;
      }

      const isBooked = bookedAppointments.some((appointment) =>
        overlaps(
          slotStart,
          slotEnd,
          toMinutes(appointment.startTime),
          toMinutes(appointment.endTime),
        ),
      );

      slots.push({
        startTime: toTime(slotStart),
        endTime: toTime(slotEnd),
        available: !isBooked,
      });
    }
  }

  return {
    doctorId,
    appointmentDate,
    slots,
  };
};

// =====================================================
// CREATE APPOINTMENT
// =====================================================

export const createAppointment = async (ownerId: string, input: CreateAppointmentInput) => {
  const hospital = await getHospital(ownerId);

  const {
    patientId,
    doctorId,
    departmentId,
    appointmentDate,
    startTime,
    appointmentType,
    reason,
    notes,
  } = input;

  // Find patient, doctor and department.
  const [patient, doctor, department] = await Promise.all([
    Patient.findOne({
      _id: patientId,
      hospitalId: hospital._id,
    }),

    Doctor.findOne({
      _id: doctorId,
      hospitalId: hospital._id,
      status: "ACTIVE",
    }),

    Department.findOne({
      _id: departmentId,
      hospitalId: hospital._id,
    }),
  ]);

  if (!patient) {
    throw new Error("Patient not found");
  }

  if (!doctor) {
    throw new Error("Active doctor not found");
  }

  if (!department) {
    throw new Error("Department not found");
  }

  if (!doctor.departmentId || doctor.departmentId.toString() !== departmentId) {
    throw new Error("Selected department does not match the doctor");
  }

  // Check doctor availability.
  const availability = await getAvailableSlots(ownerId, doctorId, appointmentDate);

  const selectedSlot = availability.slots.find(
    (slot) => slot.startTime === startTime && slot.available,
  );

  if (!selectedSlot) {
    throw new Error("Selected time slot is not available");
  }

  const appointmentDateValue = dateOnly(appointmentDate);

  // Recheck immediately before creating the appointment.
  const duplicate = await Appointment.findOne({
    hospitalId: hospital._id,
    doctorId: new Types.ObjectId(doctorId),
    appointmentDate: appointmentDateValue,
    status: { $in: activeStatuses },
    startTime: selectedSlot.startTime,
  });

  if (duplicate) {
    throw new Error("This appointment slot has already been booked");
  }

  // Generate token number.
  const lastAppointment = await Appointment.findOne({
    hospitalId: hospital._id,
    doctorId: new Types.ObjectId(doctorId),
    appointmentDate: appointmentDateValue,
  }).sort({ tokenNumber: -1 });

  const tokenNumber = (lastAppointment?.tokenNumber || 0) + 1;

  // Generate appointment number.
  const appointmentNumber =
    `APT-${appointmentDate.replace(/-/g, "")}-` + `${String(tokenNumber).padStart(3, "0")}`;

  // Create appointment.
  const appointment = await Appointment.create({
    hospitalId: hospital._id,
    patientId: patient._id,
    doctorId: doctor._id,
    departmentId: department._id,
    appointmentNumber,
    tokenNumber,
    appointmentDate: appointmentDateValue,
    startTime: selectedSlot.startTime,
    endTime: selectedSlot.endTime,
    appointmentType: appointmentType || AppointmentType.NEW,
    status: AppointmentStatus.BOOKED,
    reason,
    notes,
    createdBy: new Types.ObjectId(ownerId),
  });

  // Send notifications after appointment creation.
  try {
    const patientName =
      [patient.firstName, patient.lastName].filter(Boolean).join(" ") || "Patient";

    await notifyNewAppointment({
      hospitalId: hospital._id.toString(),
      appointmentId: appointment._id.toString(),
      appointmentNumber: appointment.appointmentNumber,
      doctorId: doctor._id.toString(),
      patientName,
      appointmentDate: appointment.appointmentDate,
      startTime: appointment.startTime,
      senderId: ownerId,
    });
  } catch (error) {
    // Notification failure should not undo a successful appointment.
    console.error("New appointment notification failed:", error);
  }

  return appointment;
};

// =====================================================
// GET APPOINTMENTS
// =====================================================

export const getAppointments = async (ownerId: string, filters: ListAppointmentFilters) => {
  const hospital = await getHospital(ownerId);

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 10));

  const query: Record<string, any> = {
    hospitalId: hospital._id,
  };

  if (filters.status) {
    query.status = filters.status;
  }

  if (filters.doctorId) {
    if (!Types.ObjectId.isValid(filters.doctorId)) {
      throw new Error("Invalid doctor ID");
    }

    query.doctorId = new Types.ObjectId(filters.doctorId);
  }

  if (filters.patientId) {
    if (!Types.ObjectId.isValid(filters.patientId)) {
      throw new Error("Invalid patient ID");
    }

    query.patientId = new Types.ObjectId(filters.patientId);
  }

  if (filters.from || filters.to) {
    query.appointmentDate = {};

    if (filters.from) {
      query.appointmentDate.$gte = dateOnly(filters.from);
    }

    if (filters.to) {
      query.appointmentDate.$lte = dateOnly(filters.to);
    }
  }

  if (filters.search?.trim()) {
    const search = filters.search.trim();

    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

    const matchingPatients = await Patient.find({
      hospitalId: hospital._id,
      $or: [{ firstName: regex }, { lastName: regex }, { uhid: regex }, { phone: regex }],
    }).select("_id");

    query.$or = [
      { appointmentNumber: regex },
      {
        patientId: {
          $in: matchingPatients.map((patient) => patient._id),
        },
      },
    ];
  }

  const [appointments, totalRecords] = await Promise.all([
    Appointment.find(query)
      .populate("patientId")
      .populate("doctorId")
      .populate("departmentId")
      .sort({ appointmentDate: -1, startTime: 1 })
      .skip((page - 1) * limit)
      .limit(limit),

    Appointment.countDocuments(query),
  ]);

  return {
    appointments,
    pagination: {
      page,
      limit,
      totalRecords,
      totalPages: Math.ceil(totalRecords / limit),
    },
  };
};

// =====================================================
// GET APPOINTMENT BY ID
// =====================================================

export const getAppointmentById = async (ownerId: string, appointmentId: string) => {
  const hospital = await getHospital(ownerId);

  if (!Types.ObjectId.isValid(appointmentId)) {
    throw new Error("Invalid appointment ID");
  }

  const appointment = await Appointment.findOne({
    _id: appointmentId,
    hospitalId: hospital._id,
  })
    .populate("patientId")
    .populate("doctorId")
    .populate("departmentId");

  if (!appointment) {
    throw new Error("Appointment not found");
  }

  return appointment;
};

// =====================================================
// UPDATE APPOINTMENT STATUS
// =====================================================

export const updateAppointmentStatus = async (
  ownerId: string,
  appointmentId: string,
  status: AppointmentStatus,
  cancellationReason?: string,
) => {
  const hospital = await getHospital(ownerId);

  if (!Types.ObjectId.isValid(appointmentId)) {
    throw new Error("Invalid appointment ID");
  }

  const appointment = await Appointment.findOne({
    _id: appointmentId,
    hospitalId: hospital._id,
  });

  if (!appointment) {
    throw new Error("Appointment not found");
  }

  if (
    appointment.status === AppointmentStatus.CANCELLED ||
    appointment.status === AppointmentStatus.COMPLETED ||
    appointment.status === AppointmentStatus.NO_SHOW
  ) {
    throw new Error(`Cannot change status of a ${appointment.status.toLowerCase()} appointment`);
  }

  appointment.status = status;
  appointment.updatedBy = new Types.ObjectId(ownerId);

  if (status === AppointmentStatus.CANCELLED) {
    appointment.cancellationReason = cancellationReason;
  }

  await appointment.save();

  // Notify status change
  try {
    await notifyModuleEvent({
      hospitalId: hospital._id.toString(),
      module: "APPOINTMENTS",
      event: status === AppointmentStatus.CANCELLED ? "CANCEL" : "STATUS_CHANGE",
      recordId: appointment._id.toString(),
      recordNumber: appointment.appointmentNumber,
      senderId: ownerId,
      senderType: "HOSPITAL_USER",
      title:
        status === AppointmentStatus.CANCELLED
          ? "Appointment Cancelled"
          : "Appointment Status Updated",
      message: `Appointment ${appointment.appointmentNumber} status changed to ${status}.`,
      priority: status === AppointmentStatus.CANCELLED ? "URGENT" : "HIGH",
      actionUrl: `/dashboard/hospital/appointments/${appointment._id}`,
      assignedDoctorId: appointment.doctorId.toString(),
    });
  } catch (error) {
    console.error("Appointment status notification failed:", error);
  }

  return appointment;
};

// =====================================================
// RESCHEDULE APPOINTMENT
// =====================================================

export const rescheduleAppointment = async (
  ownerId: string,
  appointmentId: string,
  appointmentDate: string,
  startTime: string,
) => {
  const hospital = await getHospital(ownerId);

  if (!Types.ObjectId.isValid(appointmentId)) {
    throw new Error("Invalid appointment ID");
  }

  const appointment = await Appointment.findOne({
    _id: appointmentId,
    hospitalId: hospital._id,
  });

  if (!appointment) {
    throw new Error("Appointment not found");
  }

  if (
    appointment.status === AppointmentStatus.CANCELLED ||
    appointment.status === AppointmentStatus.COMPLETED ||
    appointment.status === AppointmentStatus.NO_SHOW
  ) {
    throw new Error("This appointment cannot be rescheduled");
  }

  const availability = await getAvailableSlots(
    ownerId,
    appointment.doctorId.toString(),
    appointmentDate,
  );

  const selectedSlot = availability.slots.find(
    (slot) => slot.startTime === startTime && slot.available,
  );

  if (!selectedSlot) {
    throw new Error("Selected time slot is not available");
  }

  appointment.appointmentDate = dateOnly(appointmentDate);
  appointment.startTime = selectedSlot.startTime;
  appointment.endTime = selectedSlot.endTime;
  appointment.status = AppointmentStatus.BOOKED;
  appointment.updatedBy = new Types.ObjectId(ownerId);

  await appointment.save();

  // Notify reschedule
  try {
    await notifyModuleEvent({
      hospitalId: hospital._id.toString(),
      module: "APPOINTMENTS",
      event: "UPDATE",
      recordId: appointment._id.toString(),
      recordNumber: appointment.appointmentNumber,
      senderId: ownerId,
      senderType: "HOSPITAL_USER",
      title: "Appointment Rescheduled",
      message: `Appointment ${appointment.appointmentNumber} was rescheduled to ${appointment.appointmentDate.toISOString().slice(0, 10)} at ${appointment.startTime}.`,
      priority: "HIGH",
      actionUrl: `/dashboard/hospital/appointments/${appointment._id}`,
      assignedDoctorId: appointment.doctorId.toString(),
    });
  } catch (error) {
    console.error("Appointment reschedule notification failed:", error);
  }

  return appointment;
};
