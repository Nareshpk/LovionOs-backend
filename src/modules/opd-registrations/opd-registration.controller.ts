import { Response, NextFunction } from "express";
import { AuthRequest } from "../../middleware/auth.middleware";

import {
    createOPDRegistration,
    getOPDRegistrations,
    getOPDRegistrationById,
    updateOPDRegistration,
    cancelOPDRegistration,
} from "./opd-registration.service";

import { validateOPDRegistration } from "./opd-registration.validation";

const getOwnerId = (req: AuthRequest): string => {
    const ownerId = req.authUser?.id;

    if (!ownerId) {
        throw new Error("Unauthorized: User ID not found");
    }

    return String(ownerId);
};

// =====================================================
// CREATE OPD REGISTRATION
// =====================================================

export const createOPDRegistrationController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const errors = validateOPDRegistration(req.body);

        if (errors.length) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors,
            });
        }

        const result = await createOPDRegistration(getOwnerId(req), req.body);

        return res.status(201).json({
            success: true,
            message: "OPD registration created successfully",
            data: result,
        });
    } catch (error) {
        next(error);
    }
};

// =====================================================
// GET ALL OPD REGISTRATIONS
// =====================================================

export const getOPDRegistrationsController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const result = await getOPDRegistrations(getOwnerId(req), {
            page: Number(req.query.page) || 1,
            limit: Number(req.query.limit) || 10,
            search: req.query.search as string,
            status: req.query.status as string,
            patientId: req.query.patientId as string,
            doctorId: req.query.doctorId as string,
            visitType: req.query.visitType as string,
            priority: req.query.priority as string,
            fromDate: req.query.fromDate as string,
            toDate: req.query.toDate as string,
        });

        return res.status(200).json({
            success: true,
            message: "OPD registrations fetched successfully",
            ...result,
        });
    } catch (error) {
        next(error);
    }
};

// =====================================================
// GET OPD REGISTRATION BY ID
// =====================================================

export const getOPDRegistrationByIdController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const result = await getOPDRegistrationById(
            getOwnerId(req),
            req.params.id
        );

        return res.status(200).json({
            success: true,
            message: "OPD registration fetched successfully",
            data: result,
        });
    } catch (error) {
        next(error);
    }
};

// =====================================================
// UPDATE OPD REGISTRATION
// =====================================================

export const updateOPDRegistrationController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const errors = validateOPDRegistration(req.body, true);

        if (errors.length) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors,
            });
        }

        const result = await updateOPDRegistration(
            getOwnerId(req),
            req.params.id,
            req.body
        );

        return res.status(200).json({
            success: true,
            message: "OPD registration updated successfully",
            data: result,
        });
    } catch (error) {
        next(error);
    }
};

// =====================================================
// CANCEL OPD REGISTRATION
// =====================================================

export const cancelOPDRegistrationController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const result = await cancelOPDRegistration(
            getOwnerId(req),
            req.params.id
        );

        return res.status(200).json({
            success: true,
            ...result,
        });
    } catch (error) {
        next(error);
    }
};
