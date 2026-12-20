import { Types } from "mongoose";
import DutyRoster, { DutyRosterStatus, DutyShift } from "./duty-roster.model";
import {
  CreateDutyRosterInput,
  DutyRosterListQuery,
  UpdateDutyRosterInput,
} from "./duty-roster.validation";
import Hospital from "../hospitals/hospital.model";
import Staff from "../hospital-staff/staff.model";
import HospitalDepartment from "../hospital-departments/department.model";
import { notifyModuleEventSafely } from "../notifications/notification.service";

class DutyRosterService {
  private async getHospital(ownerId: string) {
    if (!Types.ObjectId.isValid(ownerId)) {
      throw new Error("Invalid authenticated user.");
    }

    const hospital = await Hospital.findOne({
      ownerId: new Types.ObjectId(ownerId),
    }).select("_id");

    if (!hospital) throw new Error("Hospital not found for this user.");
    return hospital;
  }

  private getDefaultTimes(shift: DutyShift) {
    const times: Record<DutyShift, { startTime: string; endTime: string }> = {
      GENERAL: { startTime: "09:00", endTime: "17:00" },
      MORNING: { startTime: "06:00", endTime: "14:00" },
      EVENING: { startTime: "14:00", endTime: "22:00" },
      NIGHT: { startTime: "22:00", endTime: "06:00" },
    };
    return times[shift];
  }

  private async validateStaff(staffId: string, hospitalId: Types.ObjectId) {
    const staff = await Staff.findOne({
      _id: new Types.ObjectId(staffId),
      hospitalId,
    }).select("_id departmentId status");

    if (!staff) throw new Error("Staff member not found in this hospital.");
    if (staff.status && staff.status !== "ACTIVE") {
      throw new Error("Only active staff members can be assigned to a duty roster.");
    }
    return staff;
  }

  private async validateDepartment(departmentId: string | undefined, hospitalId: Types.ObjectId) {
    if (!departmentId) return undefined;

    const department = await HospitalDepartment.findOne({
      _id: new Types.ObjectId(departmentId),
      hospitalId,
    }).select("_id");

    if (!department) throw new Error("Department not found in this hospital.");
    return department._id;
  }

  async create(ownerId: string, input: CreateDutyRosterInput) {
    const hospital = await this.getHospital(ownerId);
    const staff = await this.validateStaff(input.staffId, hospital._id);
    const departmentId =
      input.departmentId || (staff.departmentId ? String(staff.departmentId) : undefined);
    const validDepartmentId = await this.validateDepartment(departmentId, hospital._id);
    const defaults = this.getDefaultTimes(input.shift);

    const payload = {
      hospitalId: hospital._id,
      staffId: new Types.ObjectId(input.staffId),
      departmentId: validDepartmentId,
      dutyDate: input.dutyDate,
      shift: input.shift,
      startTime: input.startTime || defaults.startTime,
      endTime: input.endTime || defaults.endTime,
      status: input.status || "SCHEDULED",
      notes: input.notes || "",
      createdBy: new Types.ObjectId(ownerId),
    };

    try {
      const record = await DutyRoster.create(payload);
      await notifyModuleEventSafely({
        hospitalId: String(hospital._id),
        module: "DUTY_ROSTER",
        event: "DUTY_ROSTER_CHANGE",
        recordId: String(record._id),
        senderId: ownerId,
        senderType: "HOSPITAL_USER",
        title: "New Duty Roster Assignment",
        message: `Duty roster assigned for ${record.dutyDate} (${record.shift}).`,
        priority: "HIGH",
        actionUrl: `/dashboard/hospital/duty-roster/${record._id}`,
        assignedStaffIds: [String(record.staffId)],
        metadata: {
          staffId: String(record.staffId),
          dutyDate: record.dutyDate,
          shift: record.shift,
        },
      });
      return this.getById(ownerId, String(record._id));
    } catch (error: any) {
      if (error?.code === 11000) {
        throw new Error("This staff member already has this shift assigned on the selected date.");
      }
      throw error;
    }
  }

  async list(ownerId: string, filters: DutyRosterListQuery) {
    const hospital = await this.getHospital(ownerId);
    const query: Record<string, any> = { hospitalId: hospital._id };

    if (filters.date) query.dutyDate = filters.date;
    else if (filters.fromDate || filters.toDate) {
      query.dutyDate = {};
      if (filters.fromDate) query.dutyDate.$gte = filters.fromDate;
      if (filters.toDate) query.dutyDate.$lte = filters.toDate;
    }

    if (filters.staffId) query.staffId = new Types.ObjectId(filters.staffId);
    if (filters.departmentId) query.departmentId = new Types.ObjectId(filters.departmentId);
    if (filters.shift) query.shift = filters.shift;
    if (filters.status) query.status = filters.status;

    const skip = (filters.page - 1) * filters.limit;
    const [items, total] = await Promise.all([
      DutyRoster.find(query)
        .populate({
          path: "staffId",
          model: Staff,
          select: "firstName lastName employeeCode employeeId designation phone",
        })
        .populate({
          path: "departmentId",
          model: HospitalDepartment,
          select: "departmentName departmentCode",
        })
        .sort({ dutyDate: 1, startTime: 1, createdAt: -1 })
        .skip(skip)
        .limit(filters.limit)
        .lean(),
      DutyRoster.countDocuments(query),
    ]);

    return {
      items,
      pagination: {
        total,
        page: filters.page,
        limit: filters.limit,
        totalPages: Math.max(1, Math.ceil(total / filters.limit)),
      },
    };
  }

  async getById(ownerId: string, rosterId: string) {
    const hospital = await this.getHospital(ownerId);
    const record = await DutyRoster.findOne({
      _id: new Types.ObjectId(rosterId),
      hospitalId: hospital._id,
    })
      .populate({
        path: "staffId",
        model: Staff,
        select: "firstName lastName employeeCode employeeId designation phone",
      })
      .populate({
        path: "departmentId",
        model: HospitalDepartment,
        select: "departmentName departmentCode",
      });

    if (!record) throw new Error("Duty roster record not found.");
    return record;
  }

  async update(ownerId: string, rosterId: string, input: UpdateDutyRosterInput) {
    const hospital = await this.getHospital(ownerId);
    const current = await DutyRoster.findOne({
      _id: new Types.ObjectId(rosterId),
      hospitalId: hospital._id,
    });

    if (!current) throw new Error("Duty roster record not found.");

    const nextStaffId = input.staffId || String(current.staffId);
    const staff = await this.validateStaff(nextStaffId, hospital._id);
    const nextShift = input.shift || current.shift;
    const nextDate = input.dutyDate || current.dutyDate;
    const departmentId =
      input.departmentId !== undefined
        ? input.departmentId
        : input.staffId
          ? staff.departmentId
            ? String(staff.departmentId)
            : undefined
          : current.departmentId
            ? String(current.departmentId)
            : undefined;
    const validDepartmentId = await this.validateDepartment(departmentId, hospital._id);
    const defaults = this.getDefaultTimes(nextShift);

    const updateData: Record<string, any> = {
      updatedBy: new Types.ObjectId(ownerId),
    };
    if (input.staffId !== undefined) updateData.staffId = new Types.ObjectId(input.staffId);
    if (input.departmentId !== undefined || input.staffId !== undefined) {
      updateData.departmentId = validDepartmentId;
    }
    if (input.dutyDate !== undefined) updateData.dutyDate = nextDate;
    if (input.shift !== undefined) updateData.shift = nextShift;
    if (input.startTime !== undefined) updateData.startTime = input.startTime;
    else if (input.shift !== undefined) updateData.startTime = defaults.startTime;
    if (input.endTime !== undefined) updateData.endTime = input.endTime;
    else if (input.shift !== undefined) updateData.endTime = defaults.endTime;
    if (input.status !== undefined) updateData.status = input.status as DutyRosterStatus;
    if (input.notes !== undefined) updateData.notes = input.notes;

    try {
      await DutyRoster.updateOne(
        { _id: current._id, hospitalId: hospital._id },
        { $set: updateData },
        { runValidators: true },
      );
      await notifyModuleEventSafely({
        hospitalId: String(hospital._id),
        module: "DUTY_ROSTER",
        event: "UPDATE",
        recordId: rosterId,
        senderId: ownerId,
        senderType: "HOSPITAL_USER",
        title: "Duty Roster Updated",
        message: "A duty roster assignment was updated.",
        priority: "MEDIUM",
        actionUrl: `/dashboard/hospital/duty-roster/${rosterId}`,
        assignedStaffIds: [nextStaffId],
        metadata: { staffId: nextStaffId, dutyDate: String(nextDate), shift: nextShift },
      });
    } catch (error: any) {
      if (error?.code === 11000) {
        throw new Error("This staff member already has this shift assigned on the selected date.");
      }
      throw error;
    }

    return this.getById(ownerId, rosterId);
  }

  async remove(ownerId: string, rosterId: string) {
    const hospital = await this.getHospital(ownerId);
    const deleted = await DutyRoster.findOneAndDelete({
      _id: new Types.ObjectId(rosterId),
      hospitalId: hospital._id,
    });

    if (!deleted) throw new Error("Duty roster record not found.");
    await notifyModuleEventSafely({
      hospitalId: String(hospital._id),
      module: "DUTY_ROSTER",
      event: "DELETE",
      recordId: rosterId,
      senderId: ownerId,
      senderType: "HOSPITAL_USER",
      title: "Duty Roster Deleted",
      message: "A duty roster assignment was deleted.",
      priority: "MEDIUM",
      actionUrl: `/dashboard/hospital/duty-roster`,
      assignedStaffIds: [String(deleted.staffId)],
      metadata: {
        staffId: String(deleted.staffId),
        dutyDate: deleted.dutyDate,
        shift: deleted.shift,
      },
    });
    await notifyModuleEventSafely({
      hospitalId: String(hospital._id),
      module: "DUTY_ROSTER",
      event: "DELETE",
      recordId: String(deleted._id),
      senderId: ownerId,
      senderType: "HOSPITAL_USER",
      title: "Duty Roster Deleted",
      message: "A duty roster assignment was deleted.",
      priority: "MEDIUM",
      actionUrl: "/dashboard/hospital/duty-roster",
      assignedStaffIds: [String(deleted.staffId)],
      metadata: { staffId: String(deleted.staffId) },
    });
    return { deletedId: String(deleted._id) };
  }

  async summary(ownerId: string, date?: string, fromDate?: string, toDate?: string) {
    const hospital = await this.getHospital(ownerId);
    const match: Record<string, any> = { hospitalId: hospital._id };

    if (date) match.dutyDate = date;
    else if (fromDate || toDate) {
      match.dutyDate = {};
      if (fromDate) match.dutyDate.$gte = fromDate;
      if (toDate) match.dutyDate.$lte = toDate;
    }

    const [total, grouped] = await Promise.all([
      DutyRoster.countDocuments(match),
      DutyRoster.aggregate([{ $match: match }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    ]);

    const counts: Record<string, number> = {
      SCHEDULED: 0,
      COMPLETED: 0,
      CANCELLED: 0,
      ABSENT: 0,
    };
    for (const item of grouped) counts[item._id] = item.count;

    return { total, ...counts };
  }
}

export default new DutyRosterService();
