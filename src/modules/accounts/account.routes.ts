import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import * as controller from "./account.controller";

const router = Router();
router.use(requireAuth);

// Dashboard and chart of accounts
router.get("/summary", controller.getSummary);
router.post("/seed-defaults", controller.seedAccounts);
router.get("/accounts", controller.getAccounts);
router.post("/accounts", controller.createAccount);
router.patch("/accounts/:id", controller.updateAccount);
router.get("/accounts/:accountId/ledger", controller.getLedger);

// Double-entry journal
router.get("/journals", controller.getJournals);
router.post("/journals", controller.createJournal);
router.get("/journals/:id", controller.getJournal);

// Financial reports
router.get("/reports/trial-balance", controller.getTrialBalance);
router.get("/reports/profit-and-loss", controller.getProfitAndLoss);
router.get("/reports/balance-sheet", controller.getBalanceSheet);

export default router;
