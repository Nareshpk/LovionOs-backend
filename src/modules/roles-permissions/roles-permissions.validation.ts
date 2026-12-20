import { Types } from "mongoose";
import { ALL_PERMISSION_KEYS } from "./permissions";

export function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function validateCreateRole(body: unknown) {
  const value = (body && typeof body === "object" ? body : {}) as Record<
    string,
    unknown
  >;

  const name = typeof value.name === "string" ? value.name.trim() : "";
  const departmentId =
    typeof value.departmentId === "string" ? value.departmentId.trim() : "";
  const description =
    typeof value.description === "string" ? value.description.trim() : "";

  const errors: string[] = [];

  if (!name) errors.push("Role name is required.");
  if (name.length > 80) errors.push("Role name cannot exceed 80 characters.");
  if (!departmentId || !Types.ObjectId.isValid(departmentId)) {
    errors.push("Please select a valid department.");
  }
  if (description.length > 250) {
    errors.push("Description cannot exceed 250 characters.");
  }

  return {
    errors,
    value: {
      name,
      departmentId,
      description,
      status: value.status === "inactive" ? ("inactive" as const) : ("active" as const),
    },
  };
}

export function validatePermissions(body: unknown) {
  const value = (body && typeof body === "object" ? body : {}) as Record<
    string,
    unknown
  >;
  const permissions = Array.isArray(value.permissions)
    ? value.permissions
    : null;

  const errors: string[] = [];

  if (!permissions) {
    errors.push("Permissions must be an array.");
    return { errors, permissions: [] as string[] };
  }

  if (permissions.some((item) => typeof item !== "string")) {
    errors.push("Every permission must be a string.");
  }

  const validStrings = permissions.filter(
    (item): item is string => typeof item === "string",
  );
  const invalid = validStrings.filter(
    (key) => !ALL_PERMISSION_KEYS.includes(key),
  );

  if (invalid.length) {
    errors.push(`Unknown permission keys: ${invalid.join(", ")}`);
  }

  return {
    errors,
    permissions: [...new Set(validStrings)],
  };
}
