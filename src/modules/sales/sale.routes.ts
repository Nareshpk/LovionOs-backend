import { Router } from "express";

import {
  createSale,
  getSales,
  getSaleById,
  updateSale,
  cancelSale,
  deleteSale,
} from "./sale.controller";

import { requireAuth } from "../../middleware/auth.middleware";

const router = Router();

router.use(requireAuth);

router.post("/", createSale);

router.get("/", getSales);

router.get("/:id", getSaleById);

router.put("/:id", updateSale);

router.patch("/:id/cancel", cancelSale);

router.delete("/:id", deleteSale);

export default router;
