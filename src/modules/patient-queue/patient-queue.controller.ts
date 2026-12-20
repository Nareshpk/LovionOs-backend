import { Response, NextFunction } from "express";
import { AuthRequest } from "../../middleware/auth.middleware";
import {
    createPatientQueue, getPatientQueues, getPatientQueueById,
    updatePatientQueue, deletePatientQueue, callNextPatient,
} from "./patient-queue.service";
import { validatePatientQueue, validateQueueId } from "./patient-queue.validation";

const getOwnerId = (req: AuthRequest): string => {
    const ownerId = req.authUser?.id;
    if (!ownerId) {
        const error = new Error("Unauthorized: User ID not found") as Error & { statusCode: number };
        error.statusCode = 401;
        throw error;
    }
    return String(ownerId);
};

export const createPatientQueueController = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
        const errors = validatePatientQueue(req.body);
        if (errors.length) return res.status(400).json({ success: false, message: "Validation failed", errors });
        const result = await createPatientQueue(getOwnerId(req), req.body);
        return res.status(201).json({ success: true, message: "Patient added to queue successfully", data: result });
    } catch (error) { next(error); }
};

export const getPatientQueuesController = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
        const result = await getPatientQueues(getOwnerId(req), {
            page: Number(req.query.page) || 1,
            limit: Number(req.query.limit) || 10,
            search: req.query.search as string,
            status: req.query.status as string,
            patientId: req.query.patientId as string,
            doctorId: req.query.doctorId as string,
            visitType: req.query.visitType as string,
            priority: req.query.priority as string,
            queueDate: req.query.queueDate as string,
        });
        return res.status(200).json({ success: true, message: "Patient queue fetched successfully", ...result });
    } catch (error) { next(error); }
};

export const getPatientQueueByIdController = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
        const result = await getPatientQueueById(getOwnerId(req), req.params.id);
        return res.status(200).json({ success: true, message: "Patient queue entry fetched successfully", data: result });
    } catch (error) { next(error); }
};

export const updatePatientQueueController = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
        const errors = validatePatientQueue(req.body, true);
        if (errors.length) return res.status(400).json({ success: false, message: "Validation failed", errors });
        const result = await updatePatientQueue(getOwnerId(req), req.params.id, req.body);
        return res.status(200).json({ success: true, message: "Patient queue updated successfully", data: result });
    } catch (error) { next(error); }
};

export const deletePatientQueueController = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
        const result = await deletePatientQueue(getOwnerId(req), req.params.id);
        return res.status(200).json({ success: true, ...result });
    } catch (error) { next(error); }
};

export const callNextPatientController = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
        const doctorId = req.body?.doctorId as string | undefined;
        const result = await callNextPatient(getOwnerId(req), doctorId);
        return res.status(200).json({ success: true, message: "Next patient called successfully", data: result });
    } catch (error) { next(error); }
};
