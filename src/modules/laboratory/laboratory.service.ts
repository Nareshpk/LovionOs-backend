import { Types } from "mongoose";
import Hospital from "../hospitals/hospital.model";
import { LabOrder, LabTest, LabTestCategory } from "./laboratory.model";
import { notifyModuleEventSafely } from "../notifications/notification.service";

const oid = (id: string) => new Types.ObjectId(id);

export async function getHospitalId(ownerId: string) {
  const hospital = await Hospital.findOne({ ownerId: oid(ownerId) }).select("_id");
  if (!hospital) throw new Error("Hospital profile not found");
  return hospital._id;
}

export async function getDashboard(hospitalId: Types.ObjectId) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const [
    totalTests,
    activeTests,
    totalCategories,
    todayOrders,
    pendingOrders,
    processingOrders,
    completedOrders,
    urgentOrders,
    recentOrders,
  ] = await Promise.all([
    LabTest.countDocuments({ hospitalId }),
    LabTest.countDocuments({ hospitalId, isActive: true }),
    LabTestCategory.countDocuments({ hospitalId }),
    LabOrder.countDocuments({ hospitalId, createdAt: { $gte: start } }),
    LabOrder.countDocuments({ hospitalId, status: { $in: ["ORDERED", "SAMPLE_COLLECTED"] } }),
    LabOrder.countDocuments({ hospitalId, status: "PROCESSING" }),
    LabOrder.countDocuments({ hospitalId, status: "COMPLETED" }),
    LabOrder.countDocuments({
      hospitalId,
      priority: { $in: ["URGENT", "STAT"] },
      status: { $nin: ["COMPLETED", "CANCELLED"] },
    }),
    LabOrder.find({ hospitalId }).sort({ createdAt: -1 }).limit(8).lean(),
  ]);
  return {
    summary: {
      totalTests,
      activeTests,
      totalCategories,
      todayOrders,
      pendingOrders,
      processingOrders,
      completedOrders,
      urgentOrders,
    },
    recentOrders,
  };
}

export async function createCategory(hospitalId: Types.ObjectId, input: any) {
  return LabTestCategory.create({
    hospitalId,
    name: input.name,
    description: input.description || "",
  });
}
export async function updateCategory(hospitalId: Types.ObjectId, id: string, input: any) {
  return LabTestCategory.findOneAndUpdate(
    { _id: id, hospitalId },
    { $set: { name: input.name, description: input.description, isActive: input.isActive } },
    { new: true, runValidators: true },
  );
}
export async function createTest(hospitalId: Types.ObjectId, input: any) {
  const category = await LabTestCategory.findOne({ _id: input.categoryId, hospitalId });
  if (!category) throw new Error("Invalid laboratory category");
  return LabTest.create({ hospitalId, ...input });
}
export async function updateTest(hospitalId: Types.ObjectId, id: string, input: any) {
  if (input.categoryId) {
    const category = await LabTestCategory.findOne({ _id: input.categoryId, hospitalId });
    if (!category) throw new Error("Invalid laboratory category");
  }
  return LabTest.findOneAndUpdate(
    { _id: id, hospitalId },
    { $set: input },
    { new: true, runValidators: true },
  );
}
export async function createOrder(hospitalId: Types.ObjectId, ownerId: string, input: any) {
  const testIds = input.testIds.map((id: string) => oid(id));
  const tests = await LabTest.find({ _id: { $in: testIds }, hospitalId, isActive: true });
  if (tests.length !== testIds.length)
    throw new Error("One or more selected tests are invalid or inactive");
  const items = tests.map((test) => ({
    testId: test._id,
    testName: test.name,
    testCode: test.code,
    price: test.price,
    unit: test.unit,
    referenceRange: test.referenceRange,
  }));
  const subtotal = items.reduce((sum, item) => sum + item.price, 0);
  const discount = Math.max(0, Number(input.discount || 0));
  if (discount > subtotal) throw new Error("Discount cannot exceed subtotal");
  const orderNumber = `LAB-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
  const order = await LabOrder.create({
    hospitalId,
    orderNumber,
    patientId: input.patientId,
    consultationId: input.consultationId || null,
    patientName: input.patientName,
    patientCode: input.patientCode || "",
    doctorId: input.doctorId || null,
    doctorName: input.doctorName || "",
    source: input.source || "OPD",
    priority: input.priority || "NORMAL",
    sampleType: input.sampleType || "",
    items,
    subtotal,
    discount,
    totalAmount: subtotal - discount,
    notes: input.notes || "",
    createdBy: oid(ownerId),
  });
  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "LABORATORY",
    event: "CREATE",
    recordId: String(order._id),
    recordNumber: order.orderNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "New Laboratory Order",
    message: `Laboratory order ${order.orderNumber} was created.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/laboratory/${order._id}`,
    assignedDoctorId: order.doctorId ? String(order.doctorId) : undefined,
    metadata: { patientId: String(order.patientId), patientName: order.patientName },
  });
  return order;
}
export async function updateOrderStatus(hospitalId: Types.ObjectId, id: string, input: any) {
  const order = await LabOrder.findOne({ _id: id, hospitalId });
  if (!order) return null;
  if (order.status === "COMPLETED" || order.status === "CANCELLED")
    throw new Error("Completed or cancelled orders cannot be changed");
  if (input.status === "SAMPLE_COLLECTED") {
    order.sampleCollectedAt = new Date();
    order.sampleCollectedBy = input.sampleCollectedBy || "";
  }
  if (input.status === "PROCESSING") order.processedAt = new Date();
  if (input.status === "COMPLETED") order.completedAt = new Date();
  order.status = input.status;
  await order.save();
  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "LABORATORY",
    event: order.status === "COMPLETED" ? "COMPLETE" : "STATUS_CHANGE",
    recordId: String(order._id),
    recordNumber: order.orderNumber,
    senderId: input.updatedBy ? String(input.updatedBy) : String(order.createdBy),
    senderType: "HOSPITAL_USER",
    title: order.status === "COMPLETED" ? "Laboratory Order Completed" : "Laboratory Order Updated",
    message: `Laboratory order ${order.orderNumber} is ${order.status.toLowerCase()}.`,
    priority: order.status === "COMPLETED" ? "HIGH" : "MEDIUM",
    actionUrl: `/dashboard/hospital/laboratory/${order._id}`,
    assignedDoctorId: order.doctorId ? String(order.doctorId) : undefined,
    metadata: { patientId: String(order.patientId), status: order.status },
  });
  if (input.status === "CANCELLED") {
    await notifyModuleEventSafely({
      hospitalId: String(hospitalId),
      module: "LABORATORY",
      event: "CANCEL",
      recordId: String(order._id),
      recordNumber: order.orderNumber,
      senderId: String(order.createdBy),
      senderType: "HOSPITAL_USER",
      title: "Laboratory Order Cancelled",
      message: `Laboratory order ${order.orderNumber} was cancelled.`,
      priority: "HIGH",
      actionUrl: `/dashboard/hospital/laboratory/${order._id}`,
      assignedDoctorId: order.doctorId ? String(order.doctorId) : undefined,
      metadata: { patientId: String(order.patientId), status: "CANCELLED" },
    });
  }
  return order;
}
export async function saveResults(hospitalId: Types.ObjectId, id: string, input: any) {
  const order = await LabOrder.findOne({ _id: id, hospitalId });
  if (!order) return null;
  if (order.status === "CANCELLED") throw new Error("Cancelled order cannot receive results");
  for (const result of input.results || []) {
    const item = order.items.id(result.itemId);
    if (!item) continue;
    item.result = result.result ?? item.result;
    item.unit = result.unit ?? item.unit;
    item.interpretation = result.interpretation ?? item.interpretation;
    item.resultStatus = result.resultStatus ?? item.resultStatus;
    item.remarks = result.remarks ?? item.remarks;
  }
  if (
    order.items.length &&
    order.items.every((item: any) => String(item.result || "").trim().length > 0)
  ) {
    order.status = "COMPLETED";
    order.completedAt = new Date();
  } else if (order.status === "ORDERED" || order.status === "SAMPLE_COLLECTED")
    order.status = "PROCESSING";
  await order.save();
  return order;
}
