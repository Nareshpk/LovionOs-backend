import { Router } from "express";
import {
  dashboard, getSettings, updateSettings,
  createDonor, listDonors, updateDonor,
  createDonation, listDonations,
  createScreening, listScreenings,
  createUnit, listUnits,
  createRequest, listRequests, updateRequestStatus,
  createCrossmatch, listCrossmatches,
  issueBlood, listIssues, updateIssueStatus,
  inventorySummary,
} from "./blood-bank.controller";
import { requireAuth } from "../../middleware/auth.middleware";

const router = Router();
router.use(requireAuth);

router.get("/dashboard", dashboard);
router.get("/settings", getSettings);
router.put("/settings", updateSettings);

router.get("/donors", listDonors);
router.post("/donors", createDonor);
router.patch("/donors/:id", updateDonor);

router.get("/donations", listDonations);
router.post("/donations", createDonation);

router.get("/screenings", listScreenings);
router.post("/screenings", createScreening);

router.get("/inventory", listUnits);
router.get("/inventory/summary", inventorySummary);
router.post("/inventory/units", createUnit);

router.get("/requests", listRequests);
router.post("/requests", createRequest);
router.patch("/requests/:id/status", updateRequestStatus);

router.get("/crossmatches", listCrossmatches);
router.post("/crossmatches", createCrossmatch);

router.get("/issues", listIssues);
router.post("/issues", issueBlood);
router.patch("/issues/:id/status", updateIssueStatus);

export default router;
