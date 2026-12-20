import { Types } from "mongoose";

const VISIT_TYPES = ["WALK_IN", "APPOINTMENT"] as const;
const REGISTRATION_STATUSES = ["REGISTERED", "CANCELLED"] as const;
const PRIORITIES = ["NORMAL", "URGENT"] as const;

export interface CreateOPDRegistrationInput {
    patientId: string;
    doctorId: string;
    registrationDate?: string;
    visitType?: (typeof VISIT_TYPES)[number];
    departmentName?: string;
    chiefComplaint?: string;
    priority?: (typeof PRIORITIES)[number];
    notes?: string;
}

export const isValidObjectId = (value: unknown): value is string => {
    return (
        typeof value === "string" &&
        Types.ObjectId.isValid(value) &&
        new Types.ObjectId(value).toString() === value.toLowerCase()
    );
};

const isValidDate = (value: string): boolean => {
    return !Number.isNaN(new Date(value).getTime());
};

export const validateOPDRegistration = (
    body: any,
    isUpdate = false
): string[] => {
    const errors: string[] = [];

    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return ["Request body must be a valid object"];
    }

    if (!isUpdate || body.patientId !== undefined) {
        if (!isValidObjectId(body.patientId)) {
            errors.push("Valid patientId is required");
        }
    }

    if (!isUpdate || body.doctorId !== undefined) {
        if (!isValidObjectId(body.doctorId)) {
            errors.push("Valid doctorId is required");
        }
    }

    if (
        body.registrationDate !== undefined &&
        (typeof body.registrationDate !== "string" ||
            !isValidDate(body.registrationDate))
    ) {
        errors.push("Invalid registrationDate");
    }

    if (
        body.visitType !== undefined &&
        !VISIT_TYPES.includes(body.visitType)
    ) {
        errors.push("Invalid visitType");
    }

    if (
        body.priority !== undefined &&
        !PRIORITIES.includes(body.priority)
    ) {
        errors.push("Invalid priority");
    }

    if (
        body.status !== undefined &&
        !REGISTRATION_STATUSES.includes(body.status)
    ) {
        errors.push("Invalid registration status");
    }

    for (const field of ["departmentName", "chiefComplaint", "notes"]) {
        if (
            body[field] !== undefined &&
            body[field] !== null &&
            typeof body[field] !== "string"
        ) {
            errors.push(`${field} must be a string`);
        }
    }

    return errors;
};
