import mongoose, { Types } from "mongoose";
import Attendance from "../attendance/attendance.model";
import SalaryStructure from "./salary-structure.model";
import Payroll from "./payroll.model";
import Hospital from "../hospitals/hospital.model";
import Staff from "../hospital-staff/staff.model";
import HospitalDepartment from "../hospital-departments/department.model";
import { notifyModuleEventSafely } from "../notifications/notification.service";

type Actor = string;
type Component = { name: string; type: "FIXED" | "PERCENTAGE"; value: number };
const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const periodOf = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;

async function getHospitalId(ownerId: Actor) {
  const hospital = await Hospital.findOne({ ownerId: new Types.ObjectId(ownerId) }).select("_id");
  if (!hospital) throw new Error("Hospital not found for this user.");
  return hospital._id;
}

function componentAmount(component: Component, base: number) {
  return component.type === "PERCENTAGE" ? (base * component.value) / 100 : component.value;
}

async function ensureStaffInHospital(staffId: string, hospitalId: Types.ObjectId) {
  const staff: any = await Staff.findOne({ _id: staffId, hospitalId }).select(
    "_id departmentId status",
  );
  if (!staff) throw new Error("Staff member not found in this hospital.");
  if (staff.status && String(staff.status).toUpperCase() !== "ACTIVE")
    throw new Error("Only active staff can be processed for payroll.");
  return staff;
}

async function calculateAttendance(
  staffId: Types.ObjectId,
  hospitalId: Types.ObjectId,
  year: number,
  month: number,
  paidLeaveEnabled: boolean,
) {
  const period = periodOf(year, month);
  const rows: any[] = await Attendance.find({
    hospitalId,
    staffId,
    attendanceDate: {
      $gte: `${period}-01`,
      $lte: `${period}-${String(new Date(year, month, 0).getDate()).padStart(2, "0")}`,
    },
  }).select("status attendanceDate");

  if (!rows.length)
    throw new Error(
      `No attendance records found for ${period}. Create attendance records before generating payroll.`,
    );

  const result = {
    presentDays: 0,
    lateDays: 0,
    halfDays: 0,
    absentDays: 0,
    paidLeaveDays: 0,
    unpaidLeaveDays: 0,
    weekOffDays: 0,
    payableDays: 0,
    workingDays: 0,
  };

  for (const row of rows) {
    const status = String(row.status || "").toUpperCase();
    switch (status) {
      case "PRESENT":
        result.presentDays += 1;
        result.workingDays += 1;
        result.payableDays += 1;
        break;
      case "LATE":
        result.lateDays += 1;
        result.workingDays += 1;
        result.payableDays += 1;
        break;
      case "HALF_DAY":
        result.halfDays += 1;
        result.workingDays += 1;
        result.payableDays += 0.5;
        break;
      case "ABSENT":
        result.absentDays += 1;
        result.workingDays += 1;
        break;
      case "ON_LEAVE":
        if (paidLeaveEnabled) {
          result.paidLeaveDays += 1;
          result.payableDays += 1;
        } else {
          result.unpaidLeaveDays += 1;
        }
        result.workingDays += 1;
        break;
      case "WEEK_OFF":
        result.weekOffDays += 1;
        break;
      default:
        // Unknown attendance states are ignored instead of silently counted as payable.
        break;
    }
  }
  if (result.workingDays <= 0)
    throw new Error(`No working-day attendance records found for ${period}.`);
  result.payableDays = Math.min(result.payableDays, result.workingDays);
  return result;
}

async function getActiveSalaryStructure(
  staffId: Types.ObjectId,
  hospitalId: Types.ObjectId,
  period: string,
) {
  const structure = await SalaryStructure.findOne({
    hospitalId,
    staffId,
    status: "ACTIVE",
    effectiveFrom: { $lte: `${period}-31` },
  }).sort({ effectiveFrom: -1 });
  if (!structure)
    throw new Error(`Active salary structure not found for staff ${staffId.toString()}.`);
  return structure;
}

async function buildPayroll(
  staff: any,
  hospitalId: Types.ObjectId,
  year: number,
  month: number,
  actorId: string,
) {
  const period = periodOf(year, month);
  const existing = await Payroll.findOne({ hospitalId, staffId: staff._id, year, month });
  if (existing) throw new Error(`Payroll already exists for this staff member for ${period}.`);

  const structure: any = await getActiveSalaryStructure(staff._id, hospitalId, period);
  const attendance = await calculateAttendance(
    staff._id,
    hospitalId,
    year,
    month,
    structure.paidLeaveEnabled !== false,
  );
  const factor = attendance.payableDays / attendance.workingDays;

  const basicSalary = round2(Number(structure.basicSalary) * factor);
  const monthlyBasic = Number(structure.basicSalary);
  const allowanceItems = (structure.allowances || []).map((item: any) => ({
    name: item.name,
    category: "ALLOWANCE" as const,
    amount: round2(componentAmount(item, monthlyBasic) * factor),
  }));
  const grossEarnings = round2(
    basicSalary + allowanceItems.reduce((sum: number, item: any) => sum + item.amount, 0),
  );

  const deductionItems = (structure.deductions || []).map((item: any) => ({
    name: item.name,
    category: "DEDUCTION" as const,
    amount: round2(componentAmount(item, monthlyBasic) * factor),
  }));
  if (structure.pfEnabled) {
    deductionItems.push({
      name: "Provident Fund (PF)",
      category: "STATUTORY" as const,
      amount: round2((basicSalary * Number(structure.pfPercentage || 0)) / 100),
    });
  }
  if (structure.esiEnabled) {
    deductionItems.push({
      name: "Employee State Insurance (ESI)",
      category: "STATUTORY" as const,
      amount: round2((grossEarnings * Number(structure.esiPercentage || 0)) / 100),
    });
  }
  const totalDeductions = round2(
    deductionItems.reduce((sum: number, item: any) => sum + item.amount, 0),
  );
  const netSalary = round2(Math.max(0, grossEarnings - totalDeductions));

  const payroll = await Payroll.create({
    hospitalId,
    staffId: staff._id,
    departmentId: staff.departmentId || structure.departmentId,
    salaryStructureId: structure._id,
    month,
    year,
    period,
    attendance,
    basicSalary,
    grossEarnings,
    totalDeductions,
    netSalary,
    allowances: allowanceItems,
    deductions: deductionItems,
    status: "DRAFT",
    createdBy: new Types.ObjectId(actorId),
  });
  return payroll;
}

export async function createSalaryStructure(ownerId: string, actorId: string, input: any) {
  const hospitalId = await getHospitalId(ownerId);
  const staff: any = await ensureStaffInHospital(input.staffId, hospitalId);
  if (input.departmentId) {
    const department = await HospitalDepartment.findOne({
      _id: input.departmentId,
      hospitalId,
    }).select("_id");
    if (!department) throw new Error("Department not found in this hospital.");
  }
  await SalaryStructure.updateMany(
    { hospitalId, staffId: staff._id, status: "ACTIVE" },
    { $set: { status: "INACTIVE", updatedBy: new Types.ObjectId(actorId) } },
  );
  return SalaryStructure.create({
    hospitalId,
    staffId: staff._id,
    departmentId: input.departmentId || staff.departmentId,
    basicSalary: Number(input.basicSalary),
    allowances: input.allowances || [],
    deductions: input.deductions || [],
    pfEnabled: Boolean(input.pfEnabled),
    pfPercentage: Number(input.pfPercentage ?? 12),
    esiEnabled: Boolean(input.esiEnabled),
    esiPercentage: Number(input.esiPercentage ?? 0.75),
    paidLeaveEnabled: input.paidLeaveEnabled !== false,
    currency: input.currency || "INR",
    effectiveFrom: input.effectiveFrom,
    status: "ACTIVE",
    createdBy: new Types.ObjectId(actorId),
  });
}

export async function listSalaryStructures(ownerId: string, filters: any = {}) {
  const hospitalId = await getHospitalId(ownerId);
  const query: any = { hospitalId };
  if (filters.staffId) query.staffId = filters.staffId;
  if (filters.status) query.status = filters.status;
  return SalaryStructure.find(query)
    .populate({
      path: "staffId",
      model: Staff,
      select: "firstName lastName employeeId employeeCode designation",
    })
    .populate({
      path: "departmentId",
      model: HospitalDepartment,
      select: "departmentName departmentCode",
    })
    .sort({ updatedAt: -1 });
}

export async function updateSalaryStructure(
  ownerId: string,
  actorId: string,
  id: string,
  input: any,
) {
  const hospitalId = await getHospitalId(ownerId);
  const structure: any = await SalaryStructure.findOne({ _id: id, hospitalId });
  if (!structure) throw new Error("Salary structure not found.");
  if (structure.status !== "ACTIVE")
    throw new Error("Only the active salary structure can be updated.");
  const allowed = [
    "basicSalary",
    "allowances",
    "deductions",
    "pfEnabled",
    "pfPercentage",
    "esiEnabled",
    "esiPercentage",
    "paidLeaveEnabled",
    "currency",
    "effectiveFrom",
    "departmentId",
  ];
  for (const key of allowed) if (input[key] !== undefined) structure[key] = input[key];
  structure.updatedBy = new Types.ObjectId(actorId);
  await structure.save();
  return structure;
}

export async function generatePayroll(ownerId: string, actorId: string, input: any) {
  const hospitalId = await getHospitalId(ownerId);
  const year = Number(input.year),
    month = Number(input.month);
  if (input.staffId) {
    const staff = await ensureStaffInHospital(input.staffId, hospitalId);
    return { generated: [await buildPayroll(staff, hospitalId, year, month, actorId)], failed: [] };
  }

  const staffList: any[] = await Staff.find({ hospitalId, status: "ACTIVE" }).select(
    "_id departmentId status",
  );
  const generated: any[] = [];
  const failed: { staffId: string; message: string }[] = [];
  for (const staff of staffList) {
    try {
      generated.push(await buildPayroll(staff, hospitalId, year, month, actorId));
    } catch (error: any) {
      failed.push({
        staffId: staff._id.toString(),
        message: error.message || "Unable to generate payroll.",
      });
    }
  }
  return { generated, failed };
}

export async function listPayroll(ownerId: string, filters: any = {}) {
  const hospitalId = await getHospitalId(ownerId);
  const query: any = { hospitalId };
  if (filters.month) query.month = Number(filters.month);
  if (filters.year) query.year = Number(filters.year);
  if (filters.staffId) query.staffId = filters.staffId;
  if (filters.departmentId) query.departmentId = filters.departmentId;
  if (filters.status) query.status = filters.status;
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const [items, total] = await Promise.all([
    Payroll.find(query)
      .populate({
        path: "staffId",
        model: Staff,
        select: "firstName lastName employeeId employeeCode designation",
      })
      .populate({
        path: "departmentId",
        model: HospitalDepartment,
        select: "departmentName departmentCode",
      })
      .sort({ year: -1, month: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Payroll.countDocuments(query),
  ]);
  return { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

export async function getPayroll(ownerId: string, id: string) {
  const hospitalId = await getHospitalId(ownerId);
  const payroll = await Payroll.findOne({ _id: id, hospitalId })
    .populate({
      path: "staffId",
      model: Staff,
      select: "firstName lastName employeeId employeeCode designation phone email",
    })
    .populate({
      path: "departmentId",
      model: HospitalDepartment,
      select: "departmentName departmentCode",
    })
    .populate({ path: "salaryStructureId", model: SalaryStructure });
  if (!payroll) throw new Error("Payroll record not found.");
  return payroll;
}

export async function submitPayroll(ownerId: string, actorId: string, id: string) {
  const hospitalId = await getHospitalId(ownerId);
  const payroll: any = await Payroll.findOne({ _id: id, hospitalId });
  if (!payroll) throw new Error("Payroll record not found.");
  if (!["DRAFT", "REJECTED"].includes(payroll.status))
    throw new Error("Only draft or rejected payroll can be submitted.");
  payroll.status = "SUBMITTED";
  payroll.submittedAt = new Date();
  payroll.rejectionReason = undefined;
  payroll.updatedBy = new Types.ObjectId(actorId);
  await payroll.save();

  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "PAYROLL",
    event: "STATUS_CHANGE",
    recordId: String(payroll._id),
    senderId: actorId,
    senderType: "HOSPITAL_USER",
    title: "Payroll Submitted",
    message: `Payroll ${String(payroll._id)} was submitted.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/payroll/${payroll._id}`,
    assignedStaffIds: [String(payroll.staffId)],
    metadata: { staffId: String(payroll.staffId), status: payroll.status },
  });

  return payroll;
}

export async function approvePayroll(ownerId: string, actorId: string, id: string) {
  const hospitalId = await getHospitalId(ownerId);
  const payroll: any = await Payroll.findOne({ _id: id, hospitalId });
  if (!payroll) throw new Error("Payroll record not found.");
  if (payroll.status !== "SUBMITTED") throw new Error("Only submitted payroll can be approved.");
  payroll.status = "APPROVED";
  payroll.approvedAt = new Date();
  payroll.approvedBy = new Types.ObjectId(actorId);
  payroll.updatedBy = new Types.ObjectId(actorId);
  await payroll.save();

  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "PAYROLL",
    event: "APPROVE",
    recordId: String(payroll._id),
    senderId: actorId,
    senderType: "HOSPITAL_USER",
    title: "Payroll Approved",
    message: `Payroll ${String(payroll._id)} was approved.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/payroll/${payroll._id}`,
    assignedStaffIds: [String(payroll.staffId)],
    metadata: { staffId: String(payroll.staffId), status: payroll.status },
  });

  return payroll;
}

export async function rejectPayroll(ownerId: string, actorId: string, id: string, reason: string) {
  const hospitalId = await getHospitalId(ownerId);
  const payroll: any = await Payroll.findOne({ _id: id, hospitalId });
  if (!payroll) throw new Error("Payroll record not found.");
  if (payroll.status !== "SUBMITTED") throw new Error("Only submitted payroll can be rejected.");
  if (!reason?.trim()) throw new Error("Rejection reason is required.");
  payroll.status = "REJECTED";
  payroll.rejectedAt = new Date();
  payroll.rejectedBy = new Types.ObjectId(actorId);
  payroll.rejectionReason = reason.trim();
  payroll.updatedBy = new Types.ObjectId(actorId);
  await payroll.save();

  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "PAYROLL",
    event: "REJECT",
    recordId: String(payroll._id),
    senderId: actorId,
    senderType: "HOSPITAL_USER",
    title: "Payroll Rejected",
    message: `Payroll ${String(payroll._id)} was rejected: ${payroll.rejectionReason}.`,
    priority: "URGENT",
    actionUrl: `/dashboard/hospital/payroll/${payroll._id}`,
    assignedStaffIds: [String(payroll.staffId)],
    metadata: {
      staffId: String(payroll.staffId),
      status: payroll.status,
      rejectionReason: payroll.rejectionReason,
    },
  });

  return payroll;
}

export async function markPayrollPaid(ownerId: string, actorId: string, id: string, input: any) {
  const hospitalId = await getHospitalId(ownerId);
  const payroll: any = await Payroll.findOne({ _id: id, hospitalId });
  if (!payroll) throw new Error("Payroll record not found.");
  if (payroll.status !== "APPROVED")
    throw new Error("Only approved payroll can be marked as paid.");
  payroll.status = "PAID";
  payroll.paidAt = input.paidAt ? new Date(input.paidAt) : new Date();
  payroll.paidBy = new Types.ObjectId(actorId);
  payroll.paymentMode = input.paymentMode;
  payroll.paymentReference = input.paymentReference;
  payroll.updatedBy = new Types.ObjectId(actorId);
  await payroll.save();

  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "PAYROLL",
    event: "COMPLETE",
    recordId: String(payroll._id),
    senderId: actorId,
    senderType: "HOSPITAL_USER",
    title: "Payroll Paid",
    message: `Payroll ${String(payroll._id)} was marked paid.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/payroll/${payroll._id}`,
    assignedStaffIds: [String(payroll.staffId)],
    metadata: {
      staffId: String(payroll.staffId),
      status: payroll.status,
      paymentMode: payroll.paymentMode,
    },
  });

  return payroll;
}

export async function getPayrollSummary(ownerId: string, month: number, year: number) {
  const hospitalId = await getHospitalId(ownerId);
  const match = { hospitalId, month: Number(month), year: Number(year) };
  const [totals, statusCounts] = await Promise.all([
    Payroll.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          employees: { $sum: 1 },
          gross: { $sum: "$grossEarnings" },
          deductions: { $sum: "$totalDeductions" },
          net: { $sum: "$netSalary" },
        },
      },
    ]),
    Payroll.aggregate([{ $match: match }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
  ]);
  const statuses: Record<string, number> = {};
  statusCounts.forEach((item: any) => {
    statuses[item._id] = item.count;
  });
  return {
    month: Number(month),
    year: Number(year),
    employees: totals[0]?.employees || 0,
    grossEarnings: round2(totals[0]?.gross || 0),
    totalDeductions: round2(totals[0]?.deductions || 0),
    netSalary: round2(totals[0]?.net || 0),
    statuses,
  };
}

export async function getPayslip(ownerId: string, id: string) {
  const payroll: any = await getPayroll(ownerId, id);
  const staff: any = payroll.staffId;
  const department: any = payroll.departmentId;
  return {
    payrollId: payroll._id.toString(),
    payslipNumber: `PAY-${payroll.period}-${payroll._id.toString().slice(-6).toUpperCase()}`,
    period: payroll.period,
    generatedAt: new Date().toISOString(),
    hospital: { name: "Hospital" },
    employee: {
      name: [staff?.firstName, staff?.lastName].filter(Boolean).join(" ") || "Staff",
      employeeCode: staff?.employeeCode || staff?.employeeId || "",
      designation: staff?.designation || "",
      department: department?.departmentName || "",
    },
    attendance: payroll.attendance,
    basicSalary: payroll.basicSalary,
    allowances: payroll.allowances,
    grossEarnings: payroll.grossEarnings,
    deductions: payroll.deductions,
    totalDeductions: payroll.totalDeductions,
    netSalary: payroll.netSalary,
    status: payroll.status,
    paymentMode: payroll.paymentMode,
    paymentReference: payroll.paymentReference,
    paidAt: payroll.paidAt,
    currency: "INR",
  };
}

export async function deletePayroll(ownerId: string, id: string) {
  const hospitalId = await getHospitalId(ownerId);
  const payroll: any = await Payroll.findOne({ _id: id, hospitalId });
  if (!payroll) throw new Error("Payroll record not found.");
  if (!["DRAFT", "REJECTED"].includes(payroll.status))
    throw new Error("Only draft or rejected payroll can be deleted.");
  await payroll.deleteOne();

  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "PAYROLL",
    event: "DELETE",
    recordId: String(payroll._id),
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "Payroll Deleted",
    message: "A payroll record was deleted.",
    priority: "MEDIUM",
    actionUrl: "/dashboard/hospital/payroll",
    assignedStaffIds: [String(payroll.staffId)],
    metadata: { staffId: String(payroll.staffId) },
  });

  return { message: "Payroll deleted successfully." };
}
