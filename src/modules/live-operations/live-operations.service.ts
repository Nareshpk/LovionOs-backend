import mongoose, { Types } from "mongoose";
import Hospital from "../hospitals/hospital.model";

const db = () => mongoose.connection;
const n = (v: any) => Number(v || 0);

function todayBounds() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

async function getHospitalId(ownerId: string): Promise<Types.ObjectId> {
  if (!Types.ObjectId.isValid(ownerId)) throw new Error("Invalid user");
  const hospital = await Hospital.findOne({ ownerId: new Types.ObjectId(ownerId) }).select("_id");
  if (!hospital) throw new Error("Hospital not found for this user");
  return hospital._id as Types.ObjectId;
}

async function safeFind(
  collectionName: string,
  filter: Record<string, unknown>,
  projection: Record<string, 0 | 1> = {},
  sort: Record<string, 1 | -1> = {},
  limit = 10
) {
  return db().collection(collectionName).find(filter, { projection }).sort(sort).limit(limit).toArray();
}

export async function getLiveOperations(ownerId: string) {
  const hospitalId = await getHospitalId(ownerId);
  const { start, end } = todayBounds();

  const [
    opdTotal, opdStatusRows, opdQueue,
    appointmentsTotal, appointmentStatusRows, upcomingAppointments,
    admittedPatients, recentAdmissions, bedStatusRows,
    recentPatients, recentOpd, recentAppointments, recentDischarges
  ] = await Promise.all([
    db().collection("opdregistrations").countDocuments({
      hospitalId, registrationDate: { $gte: start, $lte: end }
    }),
    db().collection("opdregistrations").aggregate([
      { $match: { hospitalId, registrationDate: { $gte: start, $lte: end } } },
      { $group: { _id: { $toUpper: { $ifNull: ["$status", "UNKNOWN"] } }, count: { $sum: 1 } } }
    ]).toArray(),
    safeFind("opdregistrations",
      { hospitalId, registrationDate: { $gte: start, $lte: end }, status: { $nin: ["COMPLETED", "CANCELLED", "DISCHARGED"] } },
      { patientId: 1, doctorId: 1, departmentName: 1, registrationDate: 1, status: 1, tokenNumber: 1, createdAt: 1 },
      { registrationDate: 1 }, 12
    ),
    db().collection("hospitalappointments").countDocuments({
      hospitalId, appointmentDate: { $gte: start, $lte: end }
    }),
    db().collection("hospitalappointments").aggregate([
      { $match: { hospitalId, appointmentDate: { $gte: start, $lte: end } } },
      { $group: { _id: { $toUpper: { $ifNull: ["$status", "UNKNOWN"] } }, count: { $sum: 1 } } }
    ]).toArray(),
    safeFind("hospitalappointments",
      { hospitalId, appointmentDate: { $gte: new Date(), $lte: end }, status: { $nin: ["COMPLETED", "CANCELLED"] } },
      { patientId: 1, doctorId: 1, departmentId: 1, appointmentDate: 1, status: 1, createdAt: 1 },
      { appointmentDate: 1 }, 10
    ),
    db().collection("ipdadmissions").countDocuments({ hospitalId, status: "ADMITTED" }),
    safeFind("ipdadmissions", { hospitalId, status: "ADMITTED" },
      { patientId: 1, admissionDate: 1, admissionType: 1, bedId: 1, status: 1, createdAt: 1 },
      { admissionDate: -1 }, 8
    ),
    db().collection("hospitalbeds").aggregate([
      { $match: { hospitalId } },
      { $group: { _id: { $toUpper: { $ifNull: ["$status", "UNKNOWN"] } }, count: { $sum: 1 } } }
    ]).toArray(),
    safeFind("hospitalpatients", { hospitalId }, { firstName: 1, lastName: 1, uhid: 1, createdAt: 1, status: 1 }, { createdAt: -1 }, 5),
    safeFind("opdregistrations", { hospitalId }, { patientId: 1, registrationDate: 1, status: 1, departmentName: 1, createdAt: 1 }, { createdAt: -1 }, 5),
    safeFind("hospitalappointments", { hospitalId }, { patientId: 1, appointmentDate: 1, status: 1, createdAt: 1 }, { createdAt: -1 }, 5),
    safeFind("ipdadmissions", { hospitalId, status: "DISCHARGED" }, { patientId: 1, dischargeDate: 1, status: 1, createdAt: 1 }, { dischargeDate: -1 }, 5)
  ]);

  const opdStatuses = Object.fromEntries(opdStatusRows.map((x: any) => [String(x._id), n(x.count)]));
  const appointmentStatuses = Object.fromEntries(appointmentStatusRows.map((x: any) => [String(x._id), n(x.count)]));
  const beds = Object.fromEntries(bedStatusRows.map((x: any) => [String(x._id), n(x.count)]));
  const totalBeds = Object.values(beds).reduce((sum: number, value: any) => sum + value, 0);
  const occupiedBeds = n(beds.OCCUPIED);

  const activities = [
    ...recentPatients.map((x: any) => ({
      id: String(x._id), type: "PATIENT_REGISTERED",
      title: "New patient registered",
      detail: [x.firstName, x.lastName].filter(Boolean).join(" ") || x.uhid || "Patient",
      at: x.createdAt || null
    })),
    ...recentOpd.map((x: any) => ({
      id: String(x._id), type: "OPD_REGISTERED",
      title: "OPD registration",
      detail: x.departmentName || "Outpatient department",
      at: x.createdAt || x.registrationDate || null
    })),
    ...recentAppointments.map((x: any) => ({
      id: String(x._id), type: "APPOINTMENT_UPDATED",
      title: "Appointment activity",
      detail: String(x.status || "Scheduled"),
      at: x.createdAt || x.appointmentDate || null
    })),
    ...recentDischarges.map((x: any) => ({
      id: String(x._id), type: "IPD_DISCHARGED",
      title: "IPD discharge recorded",
      detail: "Inpatient department",
      at: x.dischargeDate || x.createdAt || null
    }))
  ].sort((a, b) => new Date(b.at || 0).getTime() - new Date(a.at || 0).getTime()).slice(0, 12);

  return {
    generatedAt: new Date().toISOString(),
    today: { from: start.toISOString(), to: end.toISOString() },
    summary: {
      opdToday: n(opdTotal),
      opdWaiting: n(opdStatuses.WAITING) + n(opdStatuses.PENDING) + n(opdStatuses.CHECKED_IN),
      opdInProgress: n(opdStatuses.IN_PROGRESS) + n(opdStatuses.CONSULTING),
      opdCompleted: n(opdStatuses.COMPLETED),
      appointmentsToday: n(appointmentsTotal),
      appointmentsUpcoming: upcomingAppointments.length,
      ipdAdmitted: n(admittedPatients),
      bedsTotal: totalBeds,
      bedsOccupied: occupiedBeds,
      bedsAvailable: n(beds.AVAILABLE),
      bedsReserved: n(beds.RESERVED),
      bedsMaintenance: n(beds.MAINTENANCE),
      bedOccupancyRate: totalBeds ? Number((occupiedBeds / totalBeds * 100).toFixed(1)) : 0
    },
    opdStatuses: Object.entries(opdStatuses).map(([status, count]) => ({ status, count })),
    appointmentStatuses: Object.entries(appointmentStatuses).map(([status, count]) => ({ status, count })),
    bedStatuses: Object.entries(beds).map(([status, count]) => ({ status, count })),
    opdQueue: opdQueue.map((x: any) => ({
      id: String(x._id), patientId: x.patientId ? String(x.patientId) : null,
      doctorId: x.doctorId ? String(x.doctorId) : null,
      department: x.departmentName || "Unassigned",
      tokenNumber: x.tokenNumber || null, status: x.status || "UNKNOWN",
      registeredAt: x.registrationDate || x.createdAt || null
    })),
    upcomingAppointments: upcomingAppointments.map((x: any) => ({
      id: String(x._id), patientId: x.patientId ? String(x.patientId) : null,
      doctorId: x.doctorId ? String(x.doctorId) : null,
      departmentId: x.departmentId ? String(x.departmentId) : null,
      appointmentAt: x.appointmentDate || null, status: x.status || "UNKNOWN"
    })),
    currentAdmissions: recentAdmissions.map((x: any) => ({
      id: String(x._id), patientId: x.patientId ? String(x.patientId) : null,
      bedId: x.bedId ? String(x.bedId) : null,
      admissionDate: x.admissionDate || null, admissionType: x.admissionType || "—"
    })),
    activities
  };
}
