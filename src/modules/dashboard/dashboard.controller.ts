import type { Request, Response } from "express";
import { getDashboardOverview } from "./dashboard.service";

export async function getDashboardOverviewController(req: Request, res: Response) {
  try {
    const ownerId = (req as any).authUser?.id;
    if (!ownerId) return res.status(401).json({ success: false, message: "Authentication required." });
    const data = await getDashboardOverview(String(ownerId));
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load dashboard overview.";
    return res.status(message.includes("Hospital not found") ? 404 : 500).json({ success: false, message });
  }
}
