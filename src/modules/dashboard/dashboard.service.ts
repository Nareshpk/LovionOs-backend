import mongoose, { Types } from "mongoose";
import Hospital from "../hospitals/hospital.model";

const C = {
  patients: "hospitalpatients",
  appointments: "hospitalappointments",
  admissions: "ipdadmissions",
  opd: "opdregistrations",
  beds: "hospitalbeds",
  billings: "billings",
  medicines: "medicines",
};

const dayStart = (d: Date) => { const x = new Date(d); x.setHours(0,0,0,0); return x; };
const dayEnd = (d: Date) => { const x = new Date(d); x.setHours(23,59,59,999); return x; };
const n = (v: unknown) => typeof v === "number" && Number.isFinite(v) ? v : 0;
const col = (name: string) => mongoose.connection.collection(name);
const count = (name: string, filter: any) => col(name).countDocuments(filter);

export async function getDashboardOverview(ownerId: string) {
  if (!Types.ObjectId.isValid(ownerId)) throw new Error("Invalid authenticated user.");
  const hospital = await Hospital.findOne({ ownerId: new Types.ObjectId(ownerId) }).select("_id");
  if (!hospital) throw new Error("Hospital not found for this account.");

  const hospitalId = new Types.ObjectId(String(hospital._id));
  const ownerObjectId = new Types.ObjectId(ownerId);
  const now = new Date(), from = dayStart(now), to = dayEnd(now);
  const sevenDaysAgo = new Date(from); sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  const expiryLimit = new Date(now); expiryLimit.setDate(expiryLimit.getDate() + 30);
  const hf = { hospitalId };

  const [
    totalPatients, activePatients, newPatientsToday,
    appointmentsToday, booked, confirmed, checkedIn, completed, cancelled,
    admitted, admissionsToday, opdToday,
    totalBeds, availableBeds, occupiedBeds, reservedBeds, maintenanceBeds,
    invoicesToday, billingRows, pendingInvoices,
    totalMedicines, lowStock, expired, expiring,
    patientsRecent, appointmentsRecent, admissionsRecent, invoicesRecent,
    revenueRows, departmentRows,
  ] = await Promise.all([
    count(C.patients, hf),
    count(C.patients, { ...hf, status: "ACTIVE" }),
    count(C.patients, { ...hf, createdAt: { $gte: from, $lte: to } }),
    count(C.appointments, { ...hf, appointmentDate: { $gte: from, $lte: to }, status: { $ne: "CANCELLED" } }),
    count(C.appointments, { ...hf, appointmentDate: { $gte: from, $lte: to }, status: "BOOKED" }),
    count(C.appointments, { ...hf, appointmentDate: { $gte: from, $lte: to }, status: "CONFIRMED" }),
    count(C.appointments, { ...hf, appointmentDate: { $gte: from, $lte: to }, status: "CHECKED_IN" }),
    count(C.appointments, { ...hf, appointmentDate: { $gte: from, $lte: to }, status: "COMPLETED" }),
    count(C.appointments, { ...hf, appointmentDate: { $gte: from, $lte: to }, status: "CANCELLED" }),
    count(C.admissions, { ...hf, status: "ADMITTED" }),
    count(C.admissions, { ...hf, admissionDate: { $gte: from, $lte: to }, status: "ADMITTED" }),
    count(C.opd, { ...hf, registrationDate: { $gte: from, $lte: to }, status: "REGISTERED" }),
    count(C.beds, hf),
    count(C.beds, { ...hf, status: "AVAILABLE" }),
    count(C.beds, { ...hf, status: "OCCUPIED" }),
    count(C.beds, { ...hf, status: "RESERVED" }),
    count(C.beds, { ...hf, status: "MAINTENANCE" }),
    count(C.billings, { ...hf, invoiceDate: { $gte: from, $lte: to }, status: { $ne: "cancelled" } }),
    col(C.billings).aggregate([
      { $match: { ...hf, invoiceDate: { $gte: from, $lte: to }, status: { $ne: "cancelled" } } },
      { $group: { _id: null, billed: { $sum: "$totalAmount" }, collected: { $sum: "$amountPaid" }, outstanding: { $sum: "$balanceDue" } } },
    ]).toArray(),
    count(C.billings, { ...hf, status: { $ne: "cancelled" }, balanceDue: { $gt: 0 } }),
    count(C.medicines, { ownerId: ownerObjectId }),
    col(C.medicines).countDocuments({ ownerId: ownerObjectId, $expr: { $lte: ["$quantity", "$reorderLevel"] } }),
    count(C.medicines, { ownerId: ownerObjectId, expiryDate: { $lt: from } }),
    count(C.medicines, { ownerId: ownerObjectId, expiryDate: { $gte: from, $lte: expiryLimit } }),
    col(C.patients).find(hf, { projection: { firstName: 1, lastName: 1, uhid: 1, createdAt: 1 } }).sort({ createdAt: -1 }).limit(5).toArray(),
    col(C.appointments).find({ ...hf, appointmentDate: { $gte: from, $lte: to } }).sort({ createdAt: -1 }).limit(5).toArray(),
    col(C.admissions).find(hf).sort({ createdAt: -1 }).limit(5).toArray(),
    col(C.billings).find(hf, { projection: { invoiceNumber: 1, patientSnapshot: 1, totalAmount: 1, invoiceDate: 1 } }).sort({ invoiceDate: -1 }).limit(5).toArray(),
    col(C.billings).aggregate([
      { $match: { ...hf, invoiceDate: { $gte: sevenDaysAgo, $lte: to }, status: { $ne: "cancelled" } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$invoiceDate" } }, billed: { $sum: "$totalAmount" }, collected: { $sum: "$amountPaid" } } },
      { $sort: { _id: 1 } },
    ]).toArray(),
    col(C.appointments).aggregate([
      { $match: { ...hf, appointmentDate: { $gte: from, $lte: to }, status: { $ne: "CANCELLED" } } },
      { $lookup: { from: "hospitaldepartments", localField: "departmentId", foreignField: "_id", as: "department" } },
      { $unwind: { path: "$department", preserveNullAndEmptyArrays: true } },
      { $group: { _id: { $ifNull: ["$department.departmentName", "Unassigned"] }, count: { $sum: 1 } } },
      { $sort: { count: -1 } }, { $limit: 6 },
    ]).toArray(),
  ]);

  const b = billingRows[0] || {};
  const activities = [
    ...patientsRecent.map((x: any) => ({ id: String(x._id), type: "PATIENT", title: "New patient registered", description: `${x.firstName || ""} ${x.lastName || ""}`.trim() || x.uhid, date: x.createdAt })),
    ...appointmentsRecent.map((x: any) => ({ id: String(x._id), type: "APPOINTMENT", title: "Appointment record", description: `${x.appointmentNumber || "Appointment"} · ${x.status}`, date: x.createdAt || x.appointmentDate })),
    ...admissionsRecent.map((x: any) => ({ id: String(x._id), type: "ADMISSION", title: "IPD admission", description: `${x.admissionNumber || "Admission"} · ${x.status}`, date: x.createdAt || x.admissionDate })),
    ...invoicesRecent.map((x: any) => ({ id: String(x._id), type: "BILLING", title: "Invoice created", description: `${x.invoiceNumber || "Invoice"} · ${x.patientSnapshot?.name || ""}`, date: x.invoiceDate })),
  ].filter((x) => x.date).sort((a,b) => new Date(b.date).getTime()-new Date(a.date).getTime()).slice(0,10);

  const revenueByDay = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(sevenDaysAgo); d.setDate(d.getDate()+i);
    const key = d.toISOString().slice(0,10);
    const row = revenueRows.find((x: any) => x._id === key);
    return { date: key, billed: n(row?.billed), collected: n(row?.collected) };
  });

  return {
    generatedAt: now.toISOString(), currency: "INR",
    patients: { total: totalPatients, active: activePatients, newToday: newPatientsToday },
    appointments: { today: appointmentsToday, booked, confirmed, checkedIn, completed, cancelled, opdRegistrationsToday: opdToday },
    admissions: { currentlyAdmitted: admitted, today: admissionsToday },
    beds: { total: totalBeds, available: availableBeds, occupied: occupiedBeds, reserved: reservedBeds, maintenance: maintenanceBeds },
    billing: { invoicesToday, billedToday: n(b.billed), collectedToday: n(b.collected), outstandingToday: n(b.outstanding), pendingInvoices },
    pharmacy: { totalMedicines, lowStock, expired, expiringInNext30Days: expiring },
    revenueByDay,
    departmentAppointments: departmentRows.map((x: any) => ({ department: String(x._id), appointments: n(x.count) })),
    recentActivities: activities,
  };
}
