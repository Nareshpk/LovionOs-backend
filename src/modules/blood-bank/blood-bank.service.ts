import mongoose, { Types } from "mongoose";
import BloodBank from "./blood-bank.model";
import BloodDonor from "./blood-donor.model";
import BloodDonation from "./blood-donation.model";
import BloodScreening from "./blood-screening.model";
import BloodUnit, { BLOOD_COMPONENTS, BLOOD_GROUPS } from "./blood-unit.model";
import BloodRequest from "./blood-request.model";
import BloodCrossmatch from "./blood-crossmatch.model";
import BloodIssue from "./blood-issue.model";
import { notifyModuleEventSafely } from "../notifications/notification.service";
import Hospital from "../hospitals/hospital.model";

type AnyRecord = Record<string, any>;
const objectId = (value: string) => {
  if (!Types.ObjectId.isValid(value)) throw new Error("Invalid ID.");
  return new Types.ObjectId(value);
};
const cleanText = (value: unknown) => String(value ?? "").trim();
const dateValue = (value: unknown, field: string) => {
  const date = new Date(String(value));
  if (!value || Number.isNaN(date.getTime())) throw new Error(`${field} must be a valid date.`);
  return date;
};
const makeCode = (prefix: string) =>
  `${prefix}-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

async function pageQuery(model: any, filter: AnyRecord, query: AnyRecord = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const [items, total] = await Promise.all([
    model
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    model.countDocuments(filter),
  ]);
  return { items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

export class BloodBankService {
  static async dashboard(hospitalId: string) {
    const hid = objectId(hospitalId);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const [
      donors,
      donations,
      availableUnits,
      expiringUnits,
      pendingRequests,
      issuedUnits,
      byGroup,
      byComponent,
    ] = await Promise.all([
      BloodDonor.countDocuments({ hospitalId: hid, status: "ACTIVE" }),
      BloodDonation.countDocuments({ hospitalId: hid, donationDate: { $gte: today } }),
      BloodUnit.countDocuments({
        hospitalId: hid,
        status: "AVAILABLE",
        screeningStatus: "NON_REACTIVE",
        expiryDate: { $gt: new Date() },
      }),
      BloodUnit.countDocuments({
        hospitalId: hid,
        status: "AVAILABLE",
        expiryDate: { $gte: new Date(), $lte: new Date(Date.now() + 7 * 86400000) },
      }),
      BloodRequest.countDocuments({
        hospitalId: hid,
        status: { $in: ["PENDING", "APPROVED", "CROSSMATCH_PENDING", "READY"] },
      }),
      BloodIssue.countDocuments({ hospitalId: hid, issuedAt: { $gte: today } }),
      BloodUnit.aggregate([
        {
          $match: {
            hospitalId: hid,
            status: "AVAILABLE",
            screeningStatus: "NON_REACTIVE",
            expiryDate: { $gt: new Date() },
          },
        },
        { $group: { _id: "$bloodGroup", units: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      BloodUnit.aggregate([
        {
          $match: {
            hospitalId: hid,
            status: "AVAILABLE",
            screeningStatus: "NON_REACTIVE",
            expiryDate: { $gt: new Date() },
          },
        },
        { $group: { _id: "$component", units: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
    ]);
    return {
      donors,
      donationsToday: donations,
      availableUnits,
      expiringWithin7Days: expiringUnits,
      pendingRequests,
      issuedToday: issuedUnits,
      stockByBloodGroup: byGroup,
      stockByComponent: byComponent,
    };
  }

  static async getSettings(hospitalId: string) {
    return BloodBank.findOneAndUpdate(
      { hospitalId: objectId(hospitalId) },
      { $setOnInsert: { bankName: "Hospital Blood Bank", status: "ACTIVE" } },
      { new: true, upsert: true },
    );
  }

  static async updateSettings(hospitalId: string, input: AnyRecord) {
    const allowed = ["bankName", "licenseNumber", "contactNumber", "address", "status"];
    const update: AnyRecord = {};
    for (const key of allowed) if (input[key] !== undefined) update[key] = input[key];
    return BloodBank.findOneAndUpdate(
      { hospitalId: objectId(hospitalId) },
      { $set: update, $setOnInsert: { hospitalId: objectId(hospitalId) } },
      { new: true, upsert: true, runValidators: true },
    );
  }

  static async createDonor(hospitalId: string, input: AnyRecord) {
    const required = ["firstName", "dateOfBirth", "gender", "bloodGroup", "phone"];
    for (const key of required) if (!input[key]) throw new Error(`${key} is required.`);
    if (!BLOOD_GROUPS.includes(input.bloodGroup)) throw new Error("Invalid blood group.");
    return BloodDonor.create({
      hospitalId: objectId(hospitalId),
      donorCode: cleanText(input.donorCode) || makeCode("DON"),
      firstName: cleanText(input.firstName),
      lastName: cleanText(input.lastName),
      dateOfBirth: dateValue(input.dateOfBirth, "dateOfBirth"),
      gender: input.gender,
      bloodGroup: input.bloodGroup,
      phone: cleanText(input.phone),
      email: cleanText(input.email),
      address: cleanText(input.address),
      city: cleanText(input.city),
      status: input.status || "ACTIVE",
      deferralReason: cleanText(input.deferralReason),
      notes: cleanText(input.notes),
    });
  }

  static listDonors(hospitalId: string, query: AnyRecord) {
    const filter: AnyRecord = { hospitalId: objectId(hospitalId) };
    if (query.status) filter.status = query.status;
    if (query.bloodGroup) filter.bloodGroup = query.bloodGroup;
    if (query.search)
      filter.$or = ["firstName", "lastName", "donorCode", "phone"].map((k) => ({
        [k]: { $regex: cleanText(query.search), $options: "i" },
      }));
    return pageQuery(BloodDonor, filter, query);
  }

  static async updateDonor(hospitalId: string, id: string, input: AnyRecord) {
    const allowed = [
      "firstName",
      "lastName",
      "dateOfBirth",
      "gender",
      "bloodGroup",
      "phone",
      "email",
      "address",
      "city",
      "status",
      "deferralReason",
      "notes",
    ];
    const update: AnyRecord = {};
    for (const key of allowed)
      if (input[key] !== undefined)
        update[key] = key === "dateOfBirth" ? dateValue(input[key], key) : input[key];
    const donor = await BloodDonor.findOneAndUpdate(
      { _id: objectId(id), hospitalId: objectId(hospitalId) },
      { $set: update },
      { new: true, runValidators: true },
    );
    if (!donor) throw new Error("Donor not found.");
    return donor;
  }

  static async createDonation(hospitalId: string, input: AnyRecord) {
    if (!input.donorId || !input.volumeMl) throw new Error("donorId and volumeMl are required.");
    const donor = await BloodDonor.findOne({
      _id: objectId(input.donorId),
      hospitalId: objectId(hospitalId),
      status: "ACTIVE",
    });
    if (!donor) throw new Error("Active donor not found.");
    const donation = await BloodDonation.create({
      hospitalId: objectId(hospitalId),
      donorId: donor._id,
      donationCode: cleanText(input.donationCode) || makeCode("DONATION"),
      donationDate: input.donationDate ? dateValue(input.donationDate, "donationDate") : new Date(),
      donationType: input.donationType || "WHOLE_BLOOD",
      volumeMl: Number(input.volumeMl),
      collectedBy: cleanText(input.collectedBy),
      notes: cleanText(input.notes),
      status: "COLLECTED",
    });
    await BloodDonor.updateOne(
      { _id: donor._id },
      { $set: { lastDonationDate: donation.donationDate } },
    );
    return donation;
  }

  static listDonations(hospitalId: string, query: AnyRecord) {
    const filter: AnyRecord = { hospitalId: objectId(hospitalId) };
    if (query.status) filter.status = query.status;
    if (query.donorId) filter.donorId = objectId(query.donorId);
    return pageQuery(BloodDonation, filter, query);
  }

  static async createScreening(hospitalId: string, input: AnyRecord) {
    if (!input.donationId || !Array.isArray(input.results) || input.results.length === 0)
      throw new Error("donationId and screening results are required.");
    const donation = await BloodDonation.findOne({
      _id: objectId(input.donationId),
      hospitalId: objectId(hospitalId),
    });
    if (!donation) throw new Error("Donation not found.");
    const allowedTests = ["HIV_1_2", "HBSAG", "HCV", "MALARIA", "SYPHILIS"];
    for (const result of input.results) {
      if (
        !allowedTests.includes(result.testName) ||
        !["NON_REACTIVE", "REACTIVE", "INDETERMINATE", "NOT_DONE"].includes(result.result)
      ) {
        throw new Error("Invalid screening test or result.");
      }
    }
    const allDone = input.results.every((r: AnyRecord) => r.result !== "NOT_DONE");
    const hasReactive = input.results.some((r: AnyRecord) => r.result === "REACTIVE");
    const hasIndeterminate = input.results.some((r: AnyRecord) => r.result === "INDETERMINATE");
    const overallStatus = !allDone
      ? "PENDING"
      : hasReactive
        ? "REACTIVE"
        : hasIndeterminate
          ? "INDETERMINATE"
          : "NON_REACTIVE";
    const screening = await BloodScreening.create({
      hospitalId: objectId(hospitalId),
      donationId: donation._id,
      results: input.results,
      overallStatus,
      testedBy: cleanText(input.testedBy),
      testedAt: new Date(),
      remarks: cleanText(input.remarks),
    });
    await BloodDonation.updateOne(
      { _id: donation._id },
      {
        $set: {
          status:
            overallStatus === "NON_REACTIVE"
              ? "APPROVED"
              : overallStatus === "PENDING"
                ? "SCREENING"
                : "REJECTED",
        },
      },
    );
    await BloodUnit.updateMany(
      { hospitalId: objectId(hospitalId), donationId: donation._id },
      {
        $set: {
          screeningStatus: overallStatus,
          status: overallStatus === "NON_REACTIVE" ? "AVAILABLE" : "QUARANTINED",
        },
      },
    );
    return screening;
  }

  static listScreenings(hospitalId: string, query: AnyRecord) {
    return pageQuery(BloodScreening, { hospitalId: objectId(hospitalId) }, query);
  }

  static async createUnit(hospitalId: string, input: AnyRecord) {
    const required = [
      "donationId",
      "bloodGroup",
      "component",
      "volumeMl",
      "collectionDate",
      "expiryDate",
    ];
    for (const key of required) if (!input[key]) throw new Error(`${key} is required.`);
    if (!BLOOD_GROUPS.includes(input.bloodGroup) || !BLOOD_COMPONENTS.includes(input.component))
      throw new Error("Invalid blood group or component.");
    const donation = await BloodDonation.findOne({
      _id: objectId(input.donationId),
      hospitalId: objectId(hospitalId),
    });
    if (!donation) throw new Error("Donation not found.");
    const donor = await BloodDonor.findOne({
      _id: donation.donorId,
      hospitalId: objectId(hospitalId),
    });
    if (!donor) throw new Error("Donor not found for this donation.");
    const expiryDate = dateValue(input.expiryDate, "expiryDate");
    const collectionDate = dateValue(input.collectionDate, "collectionDate");
    if (expiryDate <= collectionDate) throw new Error("expiryDate must be after collectionDate.");
    const screening = await BloodScreening.findOne({
      hospitalId: objectId(hospitalId),
      donationId: donation._id,
    }).sort({ createdAt: -1 });
    const screeningStatus = screening?.overallStatus || "PENDING";
    return BloodUnit.create({
      hospitalId: objectId(hospitalId),
      donationId: donation._id,
      donorId: donor._id,
      unitNumber: cleanText(input.unitNumber) || makeCode("UNIT"),
      bloodGroup: input.bloodGroup,
      component: input.component,
      volumeMl: Number(input.volumeMl),
      collectionDate,
      expiryDate,
      screeningStatus,
      status: screeningStatus === "NON_REACTIVE" ? "AVAILABLE" : "QUARANTINED",
      storageLocation: cleanText(input.storageLocation),
      notes: cleanText(input.notes),
    });
  }

  static async listUnits(hospitalId: string, query: AnyRecord) {
    await BloodUnit.updateMany(
      { hospitalId: objectId(hospitalId), status: "AVAILABLE", expiryDate: { $lte: new Date() } },
      { $set: { status: "EXPIRED" } },
    );
    const filter: AnyRecord = { hospitalId: objectId(hospitalId) };
    for (const key of ["bloodGroup", "component", "status", "screeningStatus"])
      if (query[key]) filter[key] = query[key];
    if (query.search) filter.unitNumber = { $regex: cleanText(query.search), $options: "i" };
    return pageQuery(BloodUnit, filter, query);
  }

  static async createRequest(hospitalId: string, input: AnyRecord) {
    const required = ["patientName", "bloodGroup", "component", "unitsRequired", "indication"];
    for (const key of required) if (!input[key]) throw new Error(`${key} is required.`);
    if (!BLOOD_GROUPS.includes(input.bloodGroup) || !BLOOD_COMPONENTS.includes(input.component))
      throw new Error("Invalid blood group or component.");
    const request = await BloodRequest.create({
      hospitalId: objectId(hospitalId),
      requestNumber: cleanText(input.requestNumber) || makeCode("BREQ"),
      patientId: input.patientId ? objectId(input.patientId) : null,
      patientName: cleanText(input.patientName),
      patientUhid: cleanText(input.patientUhid),
      patientAge:
        input.patientAge === "" || input.patientAge == null ? null : Number(input.patientAge),
      patientGender: input.patientGender || "",
      wardOrDepartment: cleanText(input.wardOrDepartment),
      doctorId: input.doctorId ? objectId(input.doctorId) : null,
      doctorName: cleanText(input.doctorName),
      bloodGroup: input.bloodGroup,
      component: input.component,
      unitsRequired: Number(input.unitsRequired),
      priority: input.priority || "ROUTINE",
      indication: cleanText(input.indication),
      requiredBy: input.requiredBy ? dateValue(input.requiredBy, "requiredBy") : null,
      requestedBy: cleanText(input.requestedBy),
      remarks: cleanText(input.remarks),
    });
    await notifyModuleEventSafely({
      hospitalId: String(hospitalId),
      module: "BLOOD_BANK",
      event: "CREATE",
      recordId: String(request._id),
      recordNumber: request.requestNumber,
      senderId: "",
      senderType: "HOSPITAL_USER",
      title: "New Blood Bank Request",
      message: `Blood request ${request.requestNumber} was created.`,
      priority: "HIGH",
      actionUrl: `/dashboard/hospital/blood-bank/${request._id}`,
      metadata: { status: request.status },
    });
    return request;
  }

  static async listRequests(hospitalId: string, query: AnyRecord) {
    const filter: AnyRecord = { hospitalId: await resolveHospitalId(hospitalId) };
    for (const key of ["status", "bloodGroup", "component", "priority"])
      if (query[key]) filter[key] = query[key];
    if (query.patientName)
      filter.patientName = { $regex: cleanText(query.patientName), $options: "i" };
    return pageQuery(BloodRequest, filter, query);
  }

  static async updateRequestStatus(
    hospitalId: string,
    id: string,
    status: string,
    approvedBy = "",
  ) {
    const hid = await resolveHospitalId(hospitalId);
    const allowed = [
      "PENDING",
      "APPROVED",
      "CROSSMATCH_PENDING",
      "READY",
      "PARTIALLY_ISSUED",
      "ISSUED",
      "REJECTED",
      "CANCELLED",
    ];
    if (!allowed.includes(status)) throw new Error("Invalid blood request status.");
    const request = await BloodRequest.findOneAndUpdate(
      { _id: objectId(id), hospitalId: hid },
      { $set: { status, approvedBy: cleanText(approvedBy) } },
      { new: true, runValidators: true },
    );
    if (!request) throw new Error("Blood request not found.");
    await notifyModuleEventSafely({
      hospitalId: String(hid),
      module: "BLOOD_BANK",
      event:
        status === "ISSUED"
          ? "COMPLETE"
          : status === "CANCELLED"
            ? "CANCEL"
            : status === "APPROVED"
              ? "APPROVE"
              : status === "REJECTED"
                ? "REJECT"
                : "STATUS_CHANGE",
      recordId: String(request._id),
      recordNumber: request.requestNumber,
      senderId: String(hospitalId),
      senderType: "HOSPITAL_USER",
      title: "Blood Request Status Updated",
      message: `Blood request ${request.requestNumber} status changed to ${status}.`,
      priority: status === "REJECTED" || status === "CANCELLED" ? "HIGH" : "MEDIUM",
      actionUrl: `/dashboard/hospital/blood-bank/${request._id}`,
      metadata: { status, patientName: request.patientName },
    });
    return request;
  }

  static async createCrossmatch(hospitalId: string, input: AnyRecord) {
    const hid = await resolveHospitalId(hospitalId);
    if (!input.requestId || !input.unitId || !input.result)
      throw new Error("requestId, unitId and result are required.");
    const crossmatch = await BloodCrossmatch.create({
      hospitalId: hid,
      requestId: objectId(input.requestId),
      unitId: objectId(input.unitId),
      result: input.result,
      method: cleanText(input.method),
      performedBy: cleanText(input.performedBy),
      performedAt: input.performedAt ? dateValue(input.performedAt, "performedAt") : new Date(),
      remarks: cleanText(input.remarks),
    });
    await BloodRequest.updateOne(
      { _id: crossmatch.requestId, hospitalId: hid },
      { $set: { status: input.result === "COMPATIBLE" ? "READY" : "CROSSMATCH_PENDING" } },
    );
    await notifyModuleEventSafely({
      hospitalId: String(hid),
      module: "BLOOD_BANK",
      event: "STATUS_CHANGE",
      recordId: String(crossmatch._id),
      senderId: String(hospitalId),
      senderType: "HOSPITAL_USER",
      title: "Blood Crossmatch Completed",
      message: `Blood crossmatch result: ${input.result}.`,
      priority: "HIGH",
      actionUrl: "/dashboard/hospital/blood-bank",
      metadata: { result: input.result },
    });
    return crossmatch;
  }

  static async listCrossmatches(hospitalId: string, query: AnyRecord) {
    return pageQuery(BloodCrossmatch, { hospitalId: await resolveHospitalId(hospitalId) }, query);
  }

  static async issueBlood(hospitalId: string, input: AnyRecord) {
    const hid = await resolveHospitalId(hospitalId);
    if (!input.requestId || !input.unitId || !input.patientName || !input.issuedBy)
      throw new Error("requestId, unitId, patientName and issuedBy are required.");
    const unit = await BloodUnit.findOne({
      _id: objectId(input.unitId),
      hospitalId: hid,
      status: "AVAILABLE",
      screeningStatus: "NON_REACTIVE",
      expiryDate: { $gt: new Date() },
    });
    if (!unit) throw new Error("Eligible blood unit not found.");
    const request = await BloodRequest.findOne({ _id: objectId(input.requestId), hospitalId: hid });
    if (!request) throw new Error("Blood request not found.");
    const issue = await BloodIssue.create({
      hospitalId: hid,
      issueNumber: cleanText(input.issueNumber) || makeCode("ISSUE"),
      requestId: request._id,
      unitId: unit._id,
      patientId: input.patientId ? objectId(input.patientId) : null,
      patientName: cleanText(input.patientName),
      bloodGroup: unit.bloodGroup,
      component: unit.component,
      issuedBy: cleanText(input.issuedBy),
      issuedAt: input.issuedAt ? dateValue(input.issuedAt, "issuedAt") : new Date(),
      status: "ISSUED",
      receivedBy: cleanText(input.receivedBy),
      notes: cleanText(input.notes),
    });
    await BloodUnit.updateOne({ _id: unit._id, hospitalId: hid }, { $set: { status: "ISSUED" } });
    await BloodRequest.updateOne(
      { _id: request._id, hospitalId: hid },
      { $set: { status: "ISSUED" } },
    );
    await notifyModuleEventSafely({
      hospitalId: String(hid),
      module: "BLOOD_BANK",
      event: "COMPLETE",
      recordId: String(issue._id),
      recordNumber: issue.issueNumber,
      senderId: String(hospitalId),
      senderType: "HOSPITAL_USER",
      title: "Blood Unit Issued",
      message: `Blood issue ${issue.issueNumber} was completed.`,
      priority: "URGENT",
      actionUrl: `/dashboard/hospital/blood-bank/${issue._id}`,
      metadata: {
        patientId: issue.patientId ? String(issue.patientId) : undefined,
        patientName: issue.patientName,
      },
    });
    return issue;
  }

  static async listIssues(hospitalId: string, query: AnyRecord) {
    return pageQuery(BloodIssue, { hospitalId: await resolveHospitalId(hospitalId) }, query);
  }

  static async updateIssueStatus(
    hospitalId: string,
    id: string,
    status: string,
    returnReason = "",
  ) {
    const hid = await resolveHospitalId(hospitalId);
    const allowed = ["ISSUED", "RETURNED", "TRANSFUSED", "DISCARDED"];
    if (!allowed.includes(status)) throw new Error("Invalid blood issue status.");
    const issue = await BloodIssue.findOneAndUpdate(
      { _id: objectId(id), hospitalId: hid },
      { $set: { status, returnReason: cleanText(returnReason) } },
      { new: true, runValidators: true },
    );
    if (!issue) throw new Error("Blood issue not found.");
    await notifyModuleEventSafely({
      hospitalId: String(hid),
      module: "BLOOD_BANK",
      event:
        status === "TRANSFUSED"
          ? "COMPLETE"
          : status === "RETURNED" || status === "DISCARDED"
            ? "STATUS_CHANGE"
            : "STATUS_CHANGE",
      recordId: String(issue._id),
      recordNumber: issue.issueNumber,
      senderId: String(hospitalId),
      senderType: "HOSPITAL_USER",
      title: "Blood Issue Status Updated",
      message: `Blood issue ${issue.issueNumber} status changed to ${status}.`,
      priority: "HIGH",
      actionUrl: `/dashboard/hospital/blood-bank/${issue._id}`,
      metadata: { status, patientName: issue.patientName },
    });
    return issue;
  }

  static async getInventorySummary(hospitalId: string) {
    const hid = await resolveHospitalId(hospitalId);
    return pageQuery(BloodUnit, { hospitalId: hid }, { page: 1, limit: 100 });
  }
}

async function resolveHospitalId(ownerId: string) {
  if (!Types.ObjectId.isValid(ownerId)) throw new Error("Invalid authenticated user.");
  const hospital = await Hospital.findOne({ ownerId: new Types.ObjectId(ownerId) }).select("_id");
  if (!hospital) throw new Error("Hospital not found for this user.");
  return hospital._id as Types.ObjectId;
}
