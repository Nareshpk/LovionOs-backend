import { Types } from "mongoose";

import Hospital from "../hospitals/hospital.model";
import HospitalSettings, { SettingsSection } from "./settings.model";

import { normalizeSettingsPayload } from "./settings.validation";

async function resolveHospitalId(ownerId: string) {
  if (!Types.ObjectId.isValid(ownerId)) {
    throw new Error("Invalid authenticated user.");
  }

  const hospital = await Hospital.findOne({
    ownerId: new Types.ObjectId(ownerId),
  }).select("_id");

  if (!hospital) {
    throw new Error("Hospital not found for this account.");
  }

  return hospital._id;
}

export async function getSettings(ownerId: string) {
  const hospitalId = await resolveHospitalId(ownerId);

  let settings = await HospitalSettings.findOne({ hospitalId });

  if (!settings) {
    settings = await HospitalSettings.create({ hospitalId });
  }

  return settings;
}

export async function updateSettingsSection(
  ownerId: string,
  section: SettingsSection,
  values: Record<string, unknown>,
) {
  const hospitalId = await resolveHospitalId(ownerId);

  // Normalize legacy time values before saving.
  const normalizedValues = normalizeSettingsPayload(section, values);

  const update: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(normalizedValues)) {
    update[`${section}.${key}`] = value;
  }

  const settings = await HospitalSettings.findOneAndUpdate(
    { hospitalId },
    {
      $set: update,
      $setOnInsert: { hospitalId },
    },
    {
      new: true,
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    },
  );

  if (!settings) {
    throw new Error("Unable to update settings.");
  }

  return settings;
}

export async function resetSettings(ownerId: string) {
  const hospitalId = await resolveHospitalId(ownerId);

  await HospitalSettings.deleteOne({ hospitalId });

  return HospitalSettings.create({ hospitalId });
}
