import { Request, Response } from "express";
import fs from "fs";
import {
  createStaffService,
  getStaffListService,
  getStaffByIdService,
  updateStaffService,
  deactivateStaffService,
  uploadStaffPhotoService,
  removeStaffPhotoService,
} from "./staff.service";
type AuthRequest = Request & { authUser?: { id?: string } };
function userId(req: AuthRequest) {
  if (!req.authUser?.id) throw new Error("Authenticated user ID missing.");
  return req.authUser.id;
}
function fail(res: Response, error: unknown, status = 400) {
  return res
    .status(status)
    .json({
      success: false,
      message: error instanceof Error ? error.message : "Something went wrong.",
    });
}
export async function createStaff(req: AuthRequest, res: Response) {
  try {
    const staff = await createStaffService(userId(req), req.body);
    return res.status(201).json({ success: true, staff });
  } catch (e) {
    return fail(res, e);
  }
}
export async function getStaff(req: AuthRequest, res: Response) {
  try {
    const filters: Record<string, string | undefined> = {};
    for (const key of [
      "page",
      "limit",
      "search",
      "status",
      "departmentId",
      "employmentType",
      "shift",
      "hasLoginAccess",
      "loginRole",
    ]) {
      const v = req.query[key];
      if (typeof v === "string") filters[key] = v;
    }
    return res.json({ success: true, ...(await getStaffListService(userId(req), filters)) });
  } catch (e) {
    return fail(res, e);
  }
}
export async function getStaffDetails(req: AuthRequest, res: Response) {
  try {
    return res.json({
      success: true,
      staff: await getStaffByIdService(userId(req), req.params.id),
    });
  } catch (e) {
    return fail(res, e, 404);
  }
}
export async function updateStaff(req: AuthRequest, res: Response) {
  try {
    return res.json({
      success: true,
      staff: await updateStaffService(userId(req), req.params.id, req.body),
    });
  } catch (e) {
    return fail(res, e);
  }
}
export async function deleteStaff(req: AuthRequest, res: Response) {
  try {
    return res.json({
      success: true,
      staff: await deactivateStaffService(userId(req), req.params.id),
    });
  } catch (e) {
    return fail(res, e);
  }
}
export async function uploadStaffProfile(req: AuthRequest, res: Response) {
  try {
    if (!req.file)
      return res.status(400).json({ success: false, message: "Select a profile image." });
    const staff = await uploadStaffPhotoService(userId(req), req.params.id, req.file);
    return res.json({ success: true, staff, message: "Profile photo uploaded." });
  } catch (e) {
    if (req.file?.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    return fail(res, e);
  }
}
export async function removeStaffProfile(req: AuthRequest, res: Response) {
  try {
    return res.json({
      success: true,
      staff: await removeStaffPhotoService(userId(req), req.params.id),
    });
  } catch (e) {
    return fail(res, e);
  }
}
