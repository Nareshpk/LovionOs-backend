import { Router } from "express";
import * as c from "./icu.controller";
import { validateBody, validateObjectIdParams, validateNumericFields } from "./icu.validation";
import { requireAuth } from "../../middleware/auth.middleware";
const router = Router();
// Mount behind your existing authentication middleware.
router.use(requireAuth);
router.get("/dashboard", c.getDashboard);
router.post("/beds", validateBody(["unitName", "bedNumber"]), c.createBed);
router.get("/beds", c.listBeds);
router.patch("/beds/:bedId", validateObjectIdParams("bedId"), c.updateBed);
router.delete("/beds/:bedId", validateObjectIdParams("bedId"), c.deactivateBed);
router.patch("/beds/:bedId/mark-available", validateObjectIdParams("bedId"), c.markBedAvailable);
router.post("/admissions", validateBody(["patientId", "bedId", "diagnosis"]), c.createAdmission);
router.get("/admissions", c.listAdmissions);
router.get("/admissions/:admissionId", validateObjectIdParams("admissionId"), c.getAdmission);
router.patch(
  "/admissions/:admissionId/acuity",
  validateObjectIdParams("admissionId"),
  validateBody(["acuity"]),
  c.updateAcuity,
);
router.post(
  "/admissions/:admissionId/discharge",
  validateObjectIdParams("admissionId"),
  validateBody(["dischargeSummary"]),
  c.dischargeAdmission,
);
router.post(
  "/observations",
  validateBody(["admissionId"]),
  validateNumericFields([
    "systolicBP",
    "diastolicBP",
    "pulse",
    "temperature",
    "spo2",
    "respiratoryRate",
    "bloodGlucose",
    "painScore",
  ]),
  c.createObservation,
);
router.get(
  "/admissions/:admissionId/observations",
  validateObjectIdParams("admissionId"),
  c.listObservations,
);
router.post("/ventilators", validateBody(["ventilatorCode"]), c.createVentilator);
router.get("/ventilators", c.listVentilators);
router.post(
  "/ventilators/assign",
  validateBody(["admissionId", "ventilatorId"]),
  validateNumericFields(["fio2", "peep", "respiratoryRate", "tidalVolume"]),
  c.assignVentilator,
);
router.get(
  "/admissions/:admissionId/ventilators",
  validateObjectIdParams("admissionId"),
  c.listVentilatorAssignments,
);
router.patch(
  "/ventilator-assignments/:assignmentId/release",
  validateObjectIdParams("assignmentId"),
  c.releaseVentilator,
);
router.post("/nursing-records", validateBody(["admissionId", "note"]), c.createNursingRecord);
router.get(
  "/admissions/:admissionId/nursing-records",
  validateObjectIdParams("admissionId"),
  c.listNursingRecords,
);
router.post(
  "/doctor-rounds",
  validateBody(["admissionId", "doctorName", "findings"]),
  c.createDoctorRound,
);
router.get(
  "/admissions/:admissionId/doctor-rounds",
  validateObjectIdParams("admissionId"),
  c.listDoctorRounds,
);
export default router;
