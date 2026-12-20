import { Request, Response } from "express";
import * as service from "./roles-permissions.service";
import { validateCreateRole, validatePermissions } from "./roles-permissions.validation";
import { PERMISSION_GROUPS } from "./permissions";

type AuthRequest = Request & {
  authUser?: {
    id?: string;
    userId?: string;
    _id?: string;
  };
};

const ownerId = (req: AuthRequest): string =>
  req.authUser?.id || req.authUser?.userId || req.authUser?._id || "";

const changedBy = (req: AuthRequest): string =>
  req.authUser?.userId || req.authUser?._id || req.authUser?.id || "";

function handleError(res: Response, error: unknown) {
  const err = error as {
    message?: string;
    code?: number;
  };

  const message = err?.message || "Something went wrong.";

  const status =
    err?.code === 11000 || /already exists/i.test(message)
      ? 409
      : /not found/i.test(message)
        ? 404
        : /cannot be changed|inactive|cannot be edited|cannot be deleted/i.test(message)
          ? 403
          : /invalid|required|select|exceed|must be/i.test(message)
            ? 400
            : 500;

  return res.status(status).json({
    success: false,
    message,
  });
}

/**
 * List active hospital departments.
 */
export async function listDepartments(req: AuthRequest, res: Response) {
  try {
    const data = await service.listDepartments(ownerId(req));

    return res.json({
      success: true,
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

/**
 * List hospital roles.
 */
export async function listRoles(req: AuthRequest, res: Response) {
  try {
    const data = await service.listRoles(ownerId(req));

    return res.json({
      success: true,
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

/**
 * Get one role.
 */
export async function getRole(req: AuthRequest, res: Response) {
  try {
    const data = await service.getRole(ownerId(req), req.params.roleId);

    return res.json({
      success: true,
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

/**
 * Create a role.
 */
export async function createRole(req: AuthRequest, res: Response) {
  const parsed = validateCreateRole(req.body);

  if (parsed.errors.length) {
    return res.status(400).json({
      success: false,
      message: parsed.errors.join(" "),
      errors: parsed.errors,
    });
  }

  try {
    const data = await service.createRole(ownerId(req), parsed.value);

    return res.status(201).json({
      success: true,
      message: "Role saved. Now assign permissions.",
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

/**
 * Update role details.
 */
export async function updateRole(req: AuthRequest, res: Response) {
  const parsed = validateCreateRole(req.body);

  if (parsed.errors.length) {
    return res.status(400).json({
      success: false,
      message: parsed.errors.join(" "),
      errors: parsed.errors,
    });
  }

  try {
    const data = await service.updateRole(ownerId(req), req.params.roleId, parsed.value);

    return res.json({
      success: true,
      message: "Role updated successfully.",
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

/**
 * Save or update role permissions.
 */
export async function savePermissions(req: AuthRequest, res: Response) {
  const parsed = validatePermissions(req.body);

  if (parsed.errors.length) {
    return res.status(400).json({
      success: false,
      message: parsed.errors.join(" "),
      errors: parsed.errors,
    });
  }

  try {
    const result = await service.saveRolePermissions(
      ownerId(req),
      req.params.roleId,
      parsed.permissions,
      changedBy(req),
    );

    return res.json({
      success: true,
      message: result.permissionsChanged
        ? "Permissions saved successfully."
        : "No permission changes detected.",
      data: result.role,
      permissionsChanged: result.permissionsChanged,
      notifiedCount: result.notifiedCount,
      notificationError: result.notificationError,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

/**
 * Delete a role.
 */
export async function deleteRole(req: AuthRequest, res: Response) {
  try {
    const data = await service.deleteRole(ownerId(req), req.params.roleId);

    return res.json({
      success: true,
      message: "Role deleted successfully.",
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

/**
 * Get permission catalog.
 */
export function permissionCatalog(_req: Request, res: Response) {
  return res.json({
    success: true,
    data: PERMISSION_GROUPS,
  });
}
