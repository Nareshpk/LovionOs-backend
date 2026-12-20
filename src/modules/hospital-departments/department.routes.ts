import { Router } from "express";

import { requireAuth } from "../../middleware/auth.middleware";

import {
  createDepartment,
  getDepartments,
  getDepartmentById,
  updateDepartment,
  deleteDepartment,
} from "./department.controller";

const router = Router();

router.use(requireAuth);

// GET ALL DEPARTMENTS
router.get("/", getDepartments);

// CREATE DEPARTMENT
router.post("/", createDepartment);

// GET DEPARTMENT BY ID
router.get("/:id", getDepartmentById);

// UPDATE DEPARTMENT
router.put("/:id", updateDepartment);

// DELETE / DEACTIVATE DEPARTMENT
router.delete("/:id", deleteDepartment);

export default router;
