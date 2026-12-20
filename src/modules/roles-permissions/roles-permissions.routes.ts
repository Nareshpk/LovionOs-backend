import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import * as controller from "./roles-permissions.controller";

const router = Router();
router.use(requireAuth);
router.get("/departments", controller.listDepartments);
router.get("/permissions", controller.permissionCatalog);
router.get("/roles", controller.listRoles);
router.get("/roles/:roleId", controller.getRole);
router.post("/roles", controller.createRole);
router.put("/roles/:roleId", controller.updateRole);
router.put("/roles/:roleId/permissions", controller.savePermissions);
router.delete("/roles/:roleId", controller.deleteRole);

export default router;
