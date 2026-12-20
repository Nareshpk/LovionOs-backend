import { Types } from "mongoose";

const objectId = (value: unknown) => typeof value === "string" && Types.ObjectId.isValid(value);
const validMonthYear = (month: unknown, year: unknown) =>
  Number.isInteger(Number(month)) && Number(month) >= 1 && Number(month) <= 12 &&
  Number.isInteger(Number(year)) && Number(year) >= 2000 && Number(year) <= 2100;

const componentListValid = (items: any) =>
  items === undefined || (Array.isArray(items) && items.every((item) =>
    item && typeof item.name === "string" && item.name.trim() &&
    ["FIXED", "PERCENTAGE"].includes(item.type || "FIXED") &&
    Number.isFinite(Number(item.value)) && Number(item.value) >= 0 &&
    (item.type !== "PERCENTAGE" || Number(item.value) <= 100)
  ));

export function validateSalaryStructure(body: any) {
  const errors: string[] = [];
  if (!objectId(body.staffId)) errors.push("Valid staffId is required.");
  if (!Number.isFinite(Number(body.basicSalary)) || Number(body.basicSalary) < 0) errors.push("basicSalary must be a non-negative number.");
  if (typeof body.effectiveFrom !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.effectiveFrom)) errors.push("effectiveFrom must use YYYY-MM-DD.");
  if (!componentListValid(body.allowances)) errors.push("Invalid allowances list.");
  if (!componentListValid(body.deductions)) errors.push("Invalid deductions list.");
  for (const key of ["pfPercentage", "esiPercentage"]) {
    if (body[key] !== undefined && (!Number.isFinite(Number(body[key])) || Number(body[key]) < 0 || Number(body[key]) > 100)) errors.push(`${key} must be between 0 and 100.`);
  }
  return errors;
}

export function validateGeneratePayroll(body: any) {
  const errors: string[] = [];
  if (!validMonthYear(body.month, body.year)) errors.push("Valid month (1-12) and year are required.");
  if (body.staffId !== undefined && !objectId(body.staffId)) errors.push("staffId must be a valid ObjectId.");
  return errors;
}

export function validatePayrollFilters(query: any) {
  const errors: string[] = [];
  if (query.month !== undefined && (!Number.isInteger(Number(query.month)) || Number(query.month) < 1 || Number(query.month) > 12)) errors.push("month must be between 1 and 12.");
  if (query.year !== undefined && (!Number.isInteger(Number(query.year)) || Number(query.year) < 2000 || Number(query.year) > 2100)) errors.push("year is invalid.");
  if (query.staffId !== undefined && !objectId(query.staffId)) errors.push("staffId is invalid.");
  if (query.departmentId !== undefined && !objectId(query.departmentId)) errors.push("departmentId is invalid.");
  return errors;
}
