import { Response, NextFunction } from "express";
import { AuthRequest } from "../../middleware/auth.middleware";
import { getOPDManagementDashboard } from "./opd-management.service";

export const getOPDManagementDashboardController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const ownerId = req.authUser?.id;

        if (!ownerId) {
            const error = new Error("Unauthorized: User ID not found") as Error & {
                statusCode: number;
            };
            error.statusCode = 401;
            throw error;
        }

        const result = await getOPDManagementDashboard(String(ownerId), {
            fromDate: req.query.fromDate as string,
            toDate: req.query.toDate as string,
            doctorId: req.query.doctorId as string,
            departmentName: req.query.departmentName as string,
        });

        return res.status(200).json({
            success: true,
            message: "OPD management dashboard fetched successfully",
            data: result,
        });
    } catch (error) {
        next(error);
    }
};
