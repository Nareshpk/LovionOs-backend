import { Router } from "express";

import * as controller from "./payroll.controller";
import { requireAuth } from "../../middleware/auth.middleware";

const router = Router();

router.use(requireAuth);

// Salary structure
router.post("/salary-structures", controller.createSalaryStructure);
router.get("/salary-structures", controller.listSalaryStructures);
router.patch("/salary-structures/:structureId", controller.updateSalaryStructure);

// Payroll generation and reports
router.post("/generate", controller.generatePayroll);
router.get("/summary", controller.payrollSummary);
router.get("/", controller.listPayroll);
router.get("/:payrollId", controller.getPayroll);

// Approval and payment workflow
router.patch("/:payrollId/submit", controller.submitPayroll);
router.patch("/:payrollId/approve", controller.approvePayroll);
router.patch("/:payrollId/reject", controller.rejectPayroll);
router.patch("/:payrollId/pay", controller.markPayrollPaid);

// Payslip
router.get("/:payrollId/payslip", controller.payslipJson);
router.get("/:payrollId/payslip/pdf", controller.downloadPayslip);

// Delete draft/rejected payroll only
router.delete("/:payrollId", controller.deletePayroll);

export default router;
