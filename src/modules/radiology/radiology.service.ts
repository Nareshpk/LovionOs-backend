import { Types } from "mongoose";
import Hospital from "../hospitals/hospital.model";
import HospitalPatient from "../hospital-patients/patient.model";
import HospitalDoctor from "../hospital-doctors/doctor.model";
import Category from "./radiology-category.model";
import Test from "./radiology-test.model";
import Order from "./radiology-order.model";
import Appointment from "./radiology-appointment.model";
import Result from "./radiology-result.model";
import {
  generateRadiologyOrderNumber,
  RADIOLOGY_MODALITIES,
  RADIOLOGY_ORDER_STATUSES,
  RADIOLOGY_PRIORITIES,
} from "./radiology.model";
import { notifyModuleEventSafely } from "../notifications/notification.service";
class HttpError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}
const fail = (m: string, s = 400): never => {
  throw new HttpError(m, s);
};
function oid(id: string, label: string) {
  if (!id || !Types.ObjectId.isValid(id)) fail(`Invalid ${label}.`);
}
function rx(v: string) {
  return v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function page(q: any = {}) {
  const p = Math.max(1, Number(q.page) || 1),
    l = Math.min(100, Math.max(1, Number(q.limit) || 20));
  return { page: p, limit: l, skip: (p - 1) * l };
}
async function actor(ownerId: string, userId: string) {
  oid(ownerId, "authenticated user ID");
  const h = await Hospital.findOne({ ownerId: new Types.ObjectId(ownerId) }).select("_id");
  if (!h) fail("Hospital profile not found for this user.", 404);
  return { hospitalId: h._id as Types.ObjectId, userId: new Types.ObjectId(userId) };
}
async function patient(id: string, hid: Types.ObjectId) {
  oid(id, "patientId");
  const p = await HospitalPatient.findOne({ _id: id, hospitalId: hid }).select(
    "_id firstName lastName name patientName uhid",
  );
  if (!p) fail("Patient not found in this hospital.", 404);
  return p;
}
async function doctor(id: string | undefined, hid: Types.ObjectId) {
  if (!id) return null;
  oid(id, "doctorId");
  const d = await HospitalDoctor.findOne({ _id: id, hospitalId: hid }).select(
    "_id firstName lastName name doctorName",
  );
  if (!d) fail("Doctor not found in this hospital.", 404);
  return d;
}
const display = (x: any, f: string) =>
  [x?.firstName, x?.lastName].filter(Boolean).join(" ") ||
  x?.name ||
  x?.patientName ||
  x?.doctorName ||
  f;
async function category(id: string, hid: Types.ObjectId) {
  oid(id, "categoryId");
  const c = await Category.findOne({ _id: id, hospitalId: hid, isActive: true });
  if (!c) fail("Active radiology category not found.", 404);
  return c;
}
async function order(id: string, hid: Types.ObjectId) {
  oid(id, "orderId");
  const o = await Order.findOne({ _id: id, hospitalId: hid });
  if (!o) fail("Radiology order not found.", 404);
  return o;
}
export async function getDashboard(o: string, u: string) {
  const { hospitalId } = await actor(o, u);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const [
    totalTests,
    totalCategories,
    todayOrders,
    pendingOrders,
    completedOrders,
    todayAppointments,
    recentOrders,
  ] = await Promise.all([
    Test.countDocuments({ hospitalId, isActive: true }),
    Category.countDocuments({ hospitalId, isActive: true }),
    Order.countDocuments({ hospitalId, createdAt: { $gte: start, $lt: end } }),
    Order.countDocuments({
      hospitalId,
      status: { $in: ["ORDERED", "SCHEDULED", "ARRIVED", "IN_PROGRESS"] },
    }),
    Order.countDocuments({ hospitalId, status: "COMPLETED" }),
    Appointment.countDocuments({
      hospitalId,
      scheduledAt: { $gte: start, $lt: end },
      status: { $ne: "CANCELLED" },
    }),
    Order.find({ hospitalId }).sort({ createdAt: -1 }).limit(8).lean(),
  ]);
  return {
    summary: {
      totalTests,
      totalCategories,
      todayOrders,
      pendingOrders,
      completedOrders,
      todayAppointments,
    },
    recentOrders,
  };
}
export async function createCategory(o: string, u: string, i: any) {
  const { hospitalId, userId } = await actor(o, u);
  const name = String(i.name || "").trim();
  if (!name) fail("Category name is required.");
  if (await Category.findOne({ hospitalId, name: { $regex: `^${rx(name)}$`, $options: "i" } }))
    fail("Category already exists.", 409);
  return Category.create({
    hospitalId,
    name,
    code: String(i.code || "")
      .trim()
      .toUpperCase(),
    description: String(i.description || "").trim(),
    isActive: i.isActive !== false,
    createdBy: userId,
  });
}
export async function listCategories(o: string, u: string, q: any = {}) {
  const { hospitalId } = await actor(o, u);
  const f: any = { hospitalId };
  if (q.activeOnly === "true") f.isActive = true;
  if (q.search) {
    const r = new RegExp(rx(String(q.search).trim()), "i");
    f.$or = [{ name: r }, { code: r }, { description: r }];
  }
  return Category.find(f).sort({ name: 1 }).lean();
}
export async function updateCategory(o: string, u: string, id: string, i: any) {
  const { hospitalId } = await actor(o, u);
  oid(id, "categoryId");
  const c = await Category.findOne({ _id: id, hospitalId });
  if (!c) fail("Category not found.", 404);
  if (i.name !== undefined) {
    const n = String(i.name).trim();
    if (!n) fail("Category name cannot be empty.");
    if (
      await Category.findOne({
        _id: { $ne: id },
        hospitalId,
        name: { $regex: `^${rx(n)}$`, $options: "i" },
      })
    )
      fail("Category name already exists.", 409);
    c.name = n;
  }
  if (i.code !== undefined) c.code = String(i.code).trim().toUpperCase();
  if (i.description !== undefined) c.description = String(i.description).trim();
  if (i.isActive !== undefined) c.isActive = Boolean(i.isActive);
  await c.save();
  return c;
}
export async function createTest(o: string, u: string, i: any) {
  const { hospitalId, userId } = await actor(o, u);
  const name = String(i.name || "").trim(),
    code = String(i.code || "")
      .trim()
      .toUpperCase(),
    mod = String(i.modality || "").toUpperCase();
  if (!name || !code || !i.categoryId) fail("Name, code and category are required.");
  if (!RADIOLOGY_MODALITIES.includes(mod as any)) fail("Invalid imaging modality.");
  if (!Number.isFinite(Number(i.price)) || Number(i.price) < 0)
    fail("Valid test price is required.");
  await category(String(i.categoryId), hospitalId);
  if (await Test.findOne({ hospitalId, code })) fail("Test code already exists.", 409);
  return Test.create({
    hospitalId,
    categoryId: i.categoryId,
    name,
    code,
    modality: mod,
    bodyPart: String(i.bodyPart || ""),
    description: String(i.description || ""),
    contrastRequired: Boolean(i.contrastRequired),
    preparationInstructions: String(i.preparationInstructions || ""),
    turnaroundTimeHours: Math.max(1, Number(i.turnaroundTimeHours) || 24),
    price: Number(i.price),
    isActive: i.isActive !== false,
    createdBy: userId,
  });
}
export async function listTests(o: string, u: string, q: any = {}) {
  const { hospitalId } = await actor(o, u);
  const f: any = { hospitalId };
  if (q.categoryId) f.categoryId = q.categoryId;
  if (q.modality) f.modality = String(q.modality).toUpperCase();
  if (q.activeOnly === "true") f.isActive = true;
  if (q.search) {
    const r = new RegExp(rx(String(q.search).trim()), "i");
    f.$or = [{ name: r }, { code: r }, { bodyPart: r }, { modality: r }];
  }
  const { page: p, limit, skip } = page(q);
  const [items, total] = await Promise.all([
    Test.find(f)
      .populate("categoryId", "name code")
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Test.countDocuments(f),
  ]);
  return { items, pagination: { page: p, limit, total, totalPages: Math.ceil(total / limit) } };
}
export async function updateTest(o: string, u: string, id: string, i: any) {
  const { hospitalId } = await actor(o, u);
  oid(id, "testId");
  const t = await Test.findOne({ _id: id, hospitalId });
  if (!t) fail("Radiology test not found.", 404);
  if (i.categoryId !== undefined) {
    await category(String(i.categoryId), hospitalId);
    t.categoryId = i.categoryId;
  }
  if (i.name !== undefined) t.name = String(i.name).trim();
  if (i.code !== undefined) t.code = String(i.code).trim().toUpperCase();
  if (i.modality !== undefined) {
    const m = String(i.modality).toUpperCase();
    if (!RADIOLOGY_MODALITIES.includes(m as any)) fail("Invalid modality.");
    t.modality = m as any;
  }
  for (const k of ["bodyPart", "description", "preparationInstructions"] as const)
    if (i[k] !== undefined) (t as any)[k] = String(i[k]).trim();
  if (i.contrastRequired !== undefined) t.contrastRequired = Boolean(i.contrastRequired);
  if (i.turnaroundTimeHours !== undefined)
    t.turnaroundTimeHours = Math.max(1, Number(i.turnaroundTimeHours) || 24);
  if (i.price !== undefined) {
    if (!Number.isFinite(Number(i.price)) || Number(i.price) < 0) fail("Invalid test price.");
    t.price = Number(i.price);
  }
  if (i.isActive !== undefined) t.isActive = Boolean(i.isActive);
  await t.save();
  return t.populate("categoryId", "name code");
}
export async function createOrder(o: string, u: string, i: any) {
  const { hospitalId, userId } = await actor(o, u);
  if (!Array.isArray(i.items) || !i.items.length) fail("Select at least one radiology test.");
  const p = await patient(String(i.patientId || ""), hospitalId);
  if (!p) fail("Patient not found in this hospital.", 404);
  const d = await doctor(i.doctorId ? String(i.doctorId) : undefined, hospitalId);
  const ids = i.items.map((x: any) => String(x.testId || x));
  if (ids.some((x: string) => !Types.ObjectId.isValid(x))) fail("Invalid test ID.");
  const ts = await Test.find({ hospitalId, _id: { $in: ids }, isActive: true });
  if (ts.length !== ids.length) fail("One or more selected tests are unavailable.", 404);
  const items = ts.map((t: any) => ({
    testId: t._id,
    testName: t.name,
    testCode: t.code,
    modality: t.modality,
    price: t.price,
    status: "ORDERED",
  }));
  const pn = display(p, "Patient");
  const patientId = (p as any)._id;
  const order = await Order.create({
    hospitalId,
    orderNumber: await generateRadiologyOrderNumber(hospitalId),
    patientId,
    patientName: pn,
    patientCode: (p as any).uhid || "",
    doctorId: d?._id || null,
    doctorName: d ? display(d, "Doctor") : "",
    consultationId:
      i.consultationId && Types.ObjectId.isValid(i.consultationId) ? i.consultationId : null,
    source: ["OPD", "IPD", "EMERGENCY", "WALK_IN"].includes(i.source) ? i.source : "OPD",
    priority: RADIOLOGY_PRIORITIES.includes(i.priority) ? i.priority : "NORMAL",
    status: "ORDERED",
    clinicalIndication: String(i.clinicalIndication || ""),
    notes: String(i.notes || ""),
    items,
    totalAmount: items.reduce((s: number, x: any) => s + x.price, 0),
    createdBy: userId,
  });
  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "RADIOLOGY",
    event: "CREATE",
    recordId: String(order._id),
    recordNumber: order.orderNumber,
    senderId: String(userId),
    senderType: "HOSPITAL_USER",
    title: "New Radiology Order",
    message: `Radiology order ${order.orderNumber} was created.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/radiology/${order._id}`,
    assignedDoctorId: d?._id ? String(d._id) : undefined,
    metadata: { patientId: String(patientId), patientName: pn },
  });
  return order;
}
export async function listOrders(o: string, u: string, q: any = {}) {
  const { hospitalId } = await actor(o, u);
  const f: any = { hospitalId };
  for (const k of ["status", "priority", "patientId"] as const) if (q[k]) f[k] = q[k];
  if (q.from || q.to) {
    f.createdAt = {};
    if (q.from && !isNaN(Date.parse(q.from))) f.createdAt.$gte = new Date(q.from);
    if (q.to && !isNaN(Date.parse(q.to))) f.createdAt.$lte = new Date(q.to);
  }
  if (q.search) {
    const r = new RegExp(rx(String(q.search).trim()), "i");
    f.$or = [{ orderNumber: r }, { patientName: r }, { patientCode: r }, { doctorName: r }];
  }
  const { page: p, limit, skip } = page(q);
  const [items, total] = await Promise.all([
    Order.find(f).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Order.countDocuments(f),
  ]);
  return { items, pagination: { page: p, limit, total, totalPages: Math.ceil(total / limit) } };
}
export async function getOrderById(o: string, u: string, id: string) {
  const { hospitalId } = await actor(o, u);
  const ord = await order(id, hospitalId);
  const [appointments, results] = await Promise.all([
    Appointment.find({ hospitalId, orderId: ord._id }).sort({ scheduledAt: 1 }).lean(),
    Result.find({ hospitalId, orderId: ord._id }).sort({ createdAt: -1 }).lean(),
  ]);
  return { order: ord, appointments, results };
}
export async function updateOrderStatus(o: string, u: string, id: string, status: string) {
  const { hospitalId, userId } = await actor(o, u);
  if (!RADIOLOGY_ORDER_STATUSES.includes(status as any)) fail("Invalid order status.");
  const ord = await order(id, hospitalId);
  if (["COMPLETED", "CANCELLED"].includes(ord.status) && ord.status !== status)
    fail("Completed or cancelled orders cannot be reopened.", 409);
  ord.status = status as any;
  ord.updatedBy = userId;
  await ord.save();
  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "RADIOLOGY",
    event:
      status === "COMPLETED" ? "COMPLETE" : status === "CANCELLED" ? "CANCEL" : "STATUS_CHANGE",
    recordId: String(ord._id),
    recordNumber: ord.orderNumber,
    senderId: String(userId),
    senderType: "HOSPITAL_USER",
    title: status === "COMPLETED" ? "Radiology Order Completed" : "Radiology Order Updated",
    message: `Radiology order ${ord.orderNumber} status changed to ${status}.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/radiology/${ord._id}`,
    assignedDoctorId: ord.doctorId ? String(ord.doctorId) : undefined,
    metadata: { patientId: String(ord.patientId), status },
  });
  return ord;
}
export async function createAppointment(o: string, u: string, i: any) {
  const { hospitalId, userId } = await actor(o, u);
  const ord = await order(String(i.orderId || ""), hospitalId);
  const date = new Date(i.scheduledAt);
  if (!i.scheduledAt || isNaN(date.getTime()))
    fail("Valid appointment date and time are required.");
  if (["COMPLETED", "CANCELLED"].includes(ord.status))
    fail("Cannot schedule a completed or cancelled order.", 409);
  const suffix = new Types.ObjectId().toString().slice(-6).toUpperCase();
  const ap = await Appointment.create({
    hospitalId,
    orderId: ord._id,
    patientId: ord.patientId,
    patientName: ord.patientName,
    appointmentNumber: `RDA-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${suffix}`,
    scheduledAt: date,
    modality: i.modality || ord.items[0]?.modality || "OTHER",
    roomName: String(i.roomName || ""),
    technicianName: String(i.technicianName || ""),
    status: "SCHEDULED",
    notes: String(i.notes || ""),
    createdBy: userId,
  });
  if (ord.status === "ORDERED") {
    ord.status = "SCHEDULED";
    ord.updatedBy = userId;
    await ord.save();
  }
  return ap;
}
export async function listAppointments(o: string, u: string, q: any = {}) {
  const { hospitalId } = await actor(o, u);
  const f: any = { hospitalId };
  if (q.status) f.status = q.status;
  if (q.orderId) f.orderId = q.orderId;
  if (q.from || q.to) {
    f.scheduledAt = {};
    if (q.from && !isNaN(Date.parse(q.from))) f.scheduledAt.$gte = new Date(q.from);
    if (q.to && !isNaN(Date.parse(q.to))) f.scheduledAt.$lte = new Date(q.to);
  }
  const { page: p, limit, skip } = page(q);
  const [items, total] = await Promise.all([
    Appointment.find(f).sort({ scheduledAt: 1 }).skip(skip).limit(limit).lean(),
    Appointment.countDocuments(f),
  ]);
  return { items, pagination: { page: p, limit, total, totalPages: Math.ceil(total / limit) } };
}
export async function updateAppointment(o: string, u: string, id: string, i: any) {
  const { hospitalId, userId } = await actor(o, u);
  oid(id, "appointmentId");
  const a = await Appointment.findOne({ _id: id, hospitalId });
  if (!a) fail("Appointment not found.", 404);
  if (i.scheduledAt !== undefined) {
    const d = new Date(i.scheduledAt);
    if (isNaN(d.getTime())) fail("Invalid appointment date.");
    a.scheduledAt = d;
  }
  for (const k of ["roomName", "technicianName", "notes"] as const)
    if (i[k] !== undefined) (a as any)[k] = String(i[k]).trim();
  if (i.status !== undefined) {
    if (
      !["SCHEDULED", "ARRIVED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "NO_SHOW"].includes(
        i.status,
      )
    )
      fail("Invalid appointment status.");
    a.status = i.status;
  }
  a.updatedBy = userId;
  await a.save();
  if (a.status === "COMPLETED") {
    const ord = await order(String(a.orderId), hospitalId);
    if (ord.status !== "CANCELLED") {
      ord.status = "IN_PROGRESS";
      ord.updatedBy = userId;
      await ord.save();
    }
  }
  return a;
}
export async function createOrUpdateResult(o: string, u: string, i: any) {
  const { hospitalId, userId } = await actor(o, u);
  const ord = await order(String(i.orderId || ""), hospitalId);
  oid(String(i.orderItemId || ""), "orderItemId");
  const item: any = ord.items.id(i.orderItemId);
  if (!item) fail("Order test item not found.", 404);
  let r = await Result.findOne({ hospitalId, orderId: ord._id, orderItemId: item._id });
  if (r?.status === "FINAL") fail("Finalized result cannot be edited.", 409);
  const v = {
    testId: item.testId,
    testName: item.testName,
    patientId: ord.patientId,
    patientName: ord.patientName,
    findings: String(i.findings || ""),
    impression: String(i.impression || ""),
    reportText: String(i.reportText || ""),
    imageUrls: Array.isArray(i.imageUrls)
      ? i.imageUrls.filter((x: any) => typeof x === "string")
      : [],
    updatedBy: userId,
  };
  if (r) {
    Object.assign(r, v);
    await r.save();
    return r;
  }
  return Result.create({
    hospitalId,
    orderId: ord._id,
    orderItemId: item._id,
    ...v,
    status: "DRAFT",
    createdBy: userId,
  });
}
export async function listResults(o: string, u: string, q: any = {}) {
  const { hospitalId } = await actor(o, u);
  const f: any = { hospitalId };
  for (const k of ["orderId", "patientId", "status"] as const) if (q[k]) f[k] = q[k];
  const { page: p, limit, skip } = page(q);
  const [items, total] = await Promise.all([
    Result.find(f).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Result.countDocuments(f),
  ]);
  return { items, pagination: { page: p, limit, total, totalPages: Math.ceil(total / limit) } };
}
export async function finalizeResult(o: string, u: string, id: string) {
  const { hospitalId, userId } = await actor(o, u);
  oid(id, "resultId");
  const r = await Result.findOne({ _id: id, hospitalId });
  if (!r) fail("Radiology result not found.", 404);
  if (!r.findings && !r.impression && !r.reportText)
    fail("Enter findings or report text before finalizing.");
  if (r.status === "FINAL") fail("Result already finalized.", 409);
  r.status = "FINAL";
  r.reportedBy = userId;
  r.reportedAt = new Date();
  r.finalizedAt = new Date();
  r.updatedBy = userId;
  await r.save();
  const ord = await order(String(r.orderId), hospitalId);
  const item: any = ord.items.id(r.orderItemId);
  if (item) item.status = "COMPLETED";
  ord.status = ord.items.every((x: any) => x.status === "COMPLETED") ? "COMPLETED" : "IN_PROGRESS";
  ord.updatedBy = userId;
  await ord.save();
  return r;
}
