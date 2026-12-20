import { Request, Response } from "express";
import { getLiveOperations } from "./live-operations.service";

export async function liveOperationsOverview(req: Request, res: Response) {
  try {
    const ownerId = (req as any).authUser?.id;
    if (!ownerId) return res.status(401).json({ success: false, message: "Unauthorized" });
    const data = await getLiveOperations(ownerId);
    return res.json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load live operations";
    const status = message === "Hospital not found for this user" ? 404 : 400;
    return res.status(status).json({ success: false, message });
  }
}
