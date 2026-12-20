import { Router } from "express";

import { requireAuth } from "../../middleware/auth.middleware";

import {
  createBranch,
  getBranches,
  getBranchById,
  updateBranch,
  deleteBranch,
} from "./branch.controller";

const router = Router();

router.use(requireAuth);

// GET ALL BRANCHES
router.get("/", getBranches);

// CREATE BRANCH
router.post("/", createBranch);

// GET SINGLE BRANCH
router.get("/:id", getBranchById);

// UPDATE BRANCH
router.put("/:id", updateBranch);

// DELETE BRANCH
router.delete("/:id", deleteBranch);

export default router;
