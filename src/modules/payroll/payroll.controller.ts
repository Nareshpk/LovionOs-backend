import { Request, Response } from "express";
import PDFDocument from "pdfkit";
import * as service from "./payroll.service";
import { validateGeneratePayroll, validatePayrollFilters, validateSalaryStructure } from "./payroll.validation";

type AuthRequest = Request & { authUser?: { id: string } };

function actor(req: AuthRequest) {
  const id = req.authUser?.id;
  if (!id) throw new Error("Unauthorized: authenticated user was not found.");
  return id;
}

function sendError(res: Response, error: any) {
  const message = error?.message || "Something went wrong.";
  const status =
    message.includes("not found") ? 404 :
    message.includes("already exists") || message.includes("Only ") ? 409 :
    message.includes("Unauthorized") ? 401 : 400;
  return res.status(status).json({ success: false, message });
}

export async function createSalaryStructure(req: AuthRequest, res: Response) {
  try {
    const errors = validateSalaryStructure(req.body);
    if (errors.length) return res.status(422).json({ success: false, message: errors.join(" ") });
    const result = await service.createSalaryStructure(actor(req), actor(req), req.body);
    return res.status(201).json({ success: true, message: "Salary structure created.", data: result });
  } catch (error) { return sendError(res, error); }
}

export async function listSalaryStructures(req: AuthRequest, res: Response) {
  try {
    const data = await service.listSalaryStructures(actor(req), req.query);
    return res.json({ success: true, data });
  } catch (error) { return sendError(res, error); }
}

export async function updateSalaryStructure(req: AuthRequest, res: Response) {
  try {
    const errors = validateSalaryStructure({ ...req.body, staffId: req.body.staffId || "000000000000000000000000", effectiveFrom: req.body.effectiveFrom || "2000-01-01" });
    if (errors.some(e => !e.startsWith("Valid staffId") && !e.startsWith("effectiveFrom"))) return res.status(422).json({ success: false, message: errors.join(" ") });
    const data = await service.updateSalaryStructure(actor(req), actor(req), req.params.structureId, req.body);
    return res.json({ success: true, message: "Salary structure updated.", data });
  } catch (error) { return sendError(res, error); }
}

export async function generatePayroll(req: AuthRequest, res: Response) {
  try {
    const errors = validateGeneratePayroll(req.body);
    if (errors.length) return res.status(422).json({ success: false, message: errors.join(" ") });
    const result = await service.generatePayroll(actor(req), actor(req), req.body);
    return res.status(201).json({ success: true, message: "Payroll generation completed.", data: result });
  } catch (error) { return sendError(res, error); }
}

export async function listPayroll(req: AuthRequest, res: Response) {
  try {
    const errors = validatePayrollFilters(req.query);
    if (errors.length) return res.status(422).json({ success: false, message: errors.join(" ") });
    const data = await service.listPayroll(actor(req), req.query);
    return res.json({ success: true, ...data });
  } catch (error) { return sendError(res, error); }
}

export async function getPayroll(req: AuthRequest, res: Response) {
  try {
    const data = await service.getPayroll(actor(req), req.params.payrollId);
    return res.json({ success: true, data });
  } catch (error) { return sendError(res, error); }
}

export async function submitPayroll(req: AuthRequest, res: Response) {
  try {
    const data = await service.submitPayroll(actor(req), actor(req), req.params.payrollId);
    return res.json({ success: true, message: "Payroll submitted for approval.", data });
  } catch (error) { return sendError(res, error); }
}

export async function approvePayroll(req: AuthRequest, res: Response) {
  try {
    const data = await service.approvePayroll(actor(req), actor(req), req.params.payrollId);
    return res.json({ success: true, message: "Payroll approved.", data });
  } catch (error) { return sendError(res, error); }
}

export async function rejectPayroll(req: AuthRequest, res: Response) {
  try {
    const data = await service.rejectPayroll(actor(req), actor(req), req.params.payrollId, req.body.reason);
    return res.json({ success: true, message: "Payroll rejected.", data });
  } catch (error) { return sendError(res, error); }
}

export async function markPayrollPaid(req: AuthRequest, res: Response) {
  try {
    const data = await service.markPayrollPaid(actor(req), actor(req), req.params.payrollId, req.body);
    return res.json({ success: true, message: "Payroll marked as paid.", data });
  } catch (error) { return sendError(res, error); }
}

export async function payrollSummary(req: AuthRequest, res: Response) {
  try {
    const month = Number(req.query.month), year = Number(req.query.year);
    if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 2000) {
      return res.status(422).json({ success: false, message: "Valid month and year are required." });
    }
    const data = await service.getPayrollSummary(actor(req), month, year);
    return res.json({ success: true, data });
  } catch (error) { return sendError(res, error); }
}

export async function payslipJson(req: AuthRequest, res: Response) {
  try {
    const data = await service.getPayslip(actor(req), req.params.payrollId);
    return res.json({ success: true, data });
  } catch (error) { return sendError(res, error); }
}

export async function downloadPayslip(req: AuthRequest, res: Response) {
  try {
    const data: any = await service.getPayslip(actor(req), req.params.payrollId);
    const doc = new PDFDocument({ size: "A4", margin: 48 });
    const filename = `${data.payslipNumber}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    doc.pipe(res);

    doc.fontSize(20).fillColor("#047857").text("PAYSLIP", { align: "center" });
    doc.moveDown(0.3).fontSize(10).fillColor("#64748b").text(`Payslip No: ${data.payslipNumber}`, { align: "center" });
    doc.text(`Salary Period: ${data.period}`, { align: "center" });
    doc.moveDown();

    doc.fillColor("#0f172a").fontSize(12).text("EMPLOYEE DETAILS");
    doc.moveDown(0.4).fontSize(10);
    doc.text(`Employee: ${data.employee.name}`);
    doc.text(`Employee ID: ${data.employee.employeeCode || "-"}`);
    doc.text(`Designation: ${data.employee.designation || "-"}`);
    doc.text(`Department: ${data.employee.department || "-"}`);
    doc.moveDown();

    doc.fontSize(12).text("ATTENDANCE");
    doc.moveDown(0.4).fontSize(10);
    doc.text(`Working days: ${data.attendance.workingDays}    Payable days: ${data.attendance.payableDays}`);
    doc.text(`Present: ${data.attendance.presentDays}    Late: ${data.attendance.lateDays}    Half days: ${data.attendance.halfDays}`);
    doc.text(`Absent: ${data.attendance.absentDays}    Paid leave: ${data.attendance.paidLeaveDays}    Week off: ${data.attendance.weekOffDays}`);
    doc.moveDown();

    const money = (amount: number) => `Rs. ${Number(amount || 0).toFixed(2)}`;
    doc.fontSize(12).text("EARNINGS");
    doc.moveDown(0.4).fontSize(10);
    doc.text(`Basic salary: ${money(data.basicSalary)}`);
    (data.allowances || []).forEach((item: any) => doc.text(`${item.name}: ${money(item.amount)}`));
    doc.font("Helvetica-Bold").text(`Gross earnings: ${money(data.grossEarnings)}`).font("Helvetica");
    doc.moveDown();
    doc.fontSize(12).text("DEDUCTIONS");
    doc.moveDown(0.4).fontSize(10);
    (data.deductions || []).forEach((item: any) => doc.text(`${item.name}: ${money(item.amount)}`));
    doc.font("Helvetica-Bold").text(`Total deductions: ${money(data.totalDeductions)}`).font("Helvetica");
    doc.moveDown(0.8);
    doc.roundedRect(48, doc.y, 499, 48, 8).fill("#ecfdf5");
    const netY = doc.y + 14;
    doc.fillColor("#065f46").font("Helvetica-Bold").fontSize(14).text(`NET PAY: ${money(data.netSalary)}`, 62, netY);
    doc.moveDown(4);
    doc.fillColor("#64748b").font("Helvetica").fontSize(9).text(`Payroll status: ${data.status}`, { align: "left" });
    if (data.paymentReference) doc.text(`Payment reference: ${data.paymentReference}`);
    doc.moveDown(2).text("This is a system-generated payslip.", { align: "center" });
    doc.end();
  } catch (error) { return sendError(res, error); }
}

export async function deletePayroll(req: AuthRequest, res: Response) {
  try {
    const data = await service.deletePayroll(actor(req), req.params.payrollId);
    return res.json({ success: true, ...data });
  } catch (error) { return sendError(res, error); }
}
