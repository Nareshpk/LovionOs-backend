import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import {
  balanceSheetReport,
  cashFlowReport,
  financialReportSummary,
  generalLedgerReport,
  profitAndLossReport,
  trialBalanceReport,
} from "./financial-reports.controller";
import { validateLedgerAccountId, validateReportDates } from "./financial-reports.validation";

const router = Router();

router.use(requireAuth);
router.use(validateReportDates);

router.get("/summary", financialReportSummary);
router.get("/trial-balance", trialBalanceReport);
router.get("/profit-and-loss", profitAndLossReport);
router.get("/balance-sheet", balanceSheetReport);
router.get("/cash-flow", cashFlowReport);
router.get("/general-ledger/:accountId", validateLedgerAccountId, generalLedgerReport);

export default router;
