import { Request, Response } from "express";

import { getSettings, resetSettings, updateSettingsSection } from "./settings.service";

import { validateSettingsSection, normalizeSettingsPayload } from "./settings.validation";

import { SettingsSection } from "./settings.model";

type AuthRequest = Request & {
  authUser?: {
    id?: string;
  };
};

function getOwnerId(req: Request): string | undefined {
  return (req as AuthRequest).authUser?.id;
}

// GET SETTINGS
export async function getSettingsController(req: Request, res: Response) {
  try {
    const ownerId = getOwnerId(req);

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized.",
      });
    }

    const settings = await getSettings(ownerId);

    return res.status(200).json({
      success: true,
      message: "Settings fetched successfully.",
      data: settings,
    });
  } catch (error) {
    console.error("GET SETTINGS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : "Unable to load settings.",
    });
  }
}

// UPDATE SETTINGS SECTION
export async function updateSettingsController(req: Request, res: Response) {
  try {
    const ownerId = getOwnerId(req);

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized.",
      });
    }

    const section = String(req.params.section);

    const validationError = validateSettingsSection(section, req.body);

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError,
      });
    }

    const normalizedValues = normalizeSettingsPayload(section, req.body as Record<string, unknown>);

    const settings = await updateSettingsSection(
      ownerId,
      section as SettingsSection,
      normalizedValues,
    );

    return res.status(200).json({
      success: true,
      message: `${section} settings saved successfully.`,
      data: settings,
    });
  } catch (error) {
    console.error("UPDATE SETTINGS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : "Unable to update settings.",
    });
  }
}

// RESET SETTINGS
export async function resetSettingsController(req: Request, res: Response) {
  try {
    const ownerId = getOwnerId(req);

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized.",
      });
    }

    const settings = await resetSettings(ownerId);

    return res.status(200).json({
      success: true,
      message: "Settings reset to defaults successfully.",
      data: settings,
    });
  } catch (error) {
    console.error("RESET SETTINGS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : "Unable to reset settings.",
    });
  }
}
