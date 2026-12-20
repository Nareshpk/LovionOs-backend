import cors from "cors";
import express from "express";
import helmet from "helmet";
import path from "path";

import { AuthRequest, requireAuth } from "./middleware/auth.middleware";
import { errorHandler } from "./middleware/error.middleware";

// Authentication
import authRoutes from "./modules/auth/auth.routes";

// Existing modules
import customerRoutes from "./modules/customers/customer.routes";
import expiryAlertRoutes from "./modules/expiry-alerts/expiry-alert.routes";
import inventoryRoutes from "./modules/inventory/inventory.routes";
import medicineRoutes from "./modules/medicines/medicine.routes";
import purchaseRoutes from "./modules/purchases/purchase.routes";
import saleRoutes from "./modules/sales/sale.routes";
import stockMovementRoutes from "./modules/stock-movements/stock-movement.routes";
import supplierRoutes from "./modules/suppliers/supplier.routes";

// Hospital modules
import appointmentRoutes from "./modules/hospital-appointments/appointment.routes";
import bedRoutes from "./modules/hospital-beds/bed.routes";
import branchRoutes from "./modules/hospital-branches/branch.routes";
import hospitalConsultationRoutes from "./modules/hospital-consultations/consultation.routes";
import departmentRoutes from "./modules/hospital-departments/department.routes";
import doctorScheduleRoutes from "./modules/hospital-doctor-schedules/schedule.routes";
import doctorRoutes from "./modules/hospital-doctors/doctor.routes";
import nurseRoutes from "./modules/hospital-nurses/nurse.routes";
import patientRoutes from "./modules/hospital-patients/patient.routes";
import prescriptionRoutes from "./modules/hospital-prescriptions/prescription.routes";
import roomRoutes from "./modules/hospital-rooms/room.routes";
import staffRoutes from "./modules/hospital-staff/staff.routes";
import hospitalUserRoutes from "./modules/hospital-users/user.routes";
import wardRoutes from "./modules/hospital-wards/ward.routes";
import hospitalRoutes from "./modules/hospitals/hospital.routes";

// Other hospital modules
import ipdRoutes from "./modules/hospital-ipd/ipd.routes";
import emergencyRoutes from "./modules/hospital-emergency/emergency.routes";
import emergencyIPDRequestRoutes from "./modules/hospital-emergency-ipd-request/emergency-ipd-request.routes";
import nursingRoutes from "./modules/nursing/nursing.routes";
import icuRoutes from "./modules/icu-module/icu.routes";
import otRoutes from "./modules/operation-theatre/ot.routes";
import opdRegistrationRoutes from "./modules/opd-registrations/opd-registration.routes";
import patientQueueRoutes from "./modules/patient-queue/patient-queue.routes";
import opdManagementRoutes from "./modules/opd-management/opd-management.routes";
import laboratoryRoutes from "./modules/laboratory/laboratory.routes";
import radiologyRoutes from "./modules/radiology/radiology.routes";
import bloodBankRoutes from "./modules/blood-bank/blood-bank.routes";
import medicalReportRoutes from "./modules/medical-reports/medical-report.routes";

// Finance modules
import billingRoutes from "./modules/billing/billing.routes";
import paymentRoutes from "./modules/payments/payment.routes";
import insuranceRoutes from "./modules/insurance/insurance.routes";
import refundRoutes from "./modules/refunds/refund.routes";
import accountsRoutes from "./modules/accounts/account.routes";
import financialReportsRoutes from "./modules/financial-reports/financial-reports.routes";

// Administration modules
import rolesPermissionsRoutes from "./modules/roles-permissions/roles-permissions.routes";
import attendanceRoutes from "./modules/attendance/attendance.routes";
import dutyRosterRoutes from "./modules/duty-roster/duty-roster.routes";
import payrollRoutes from "./modules/payroll/payroll.routes";
import notificationRoutes from "./modules/notifications/notification.routes";
import auditLogRoutes from "./modules/audit-logs/audit-log.routes";
import settingsRoutes from "./modules/settings/settings.routes";

// Dashboard modules
import dashboardRoutes from "./modules/dashboard/dashboard.routes";
import hospitalAnalyticsRoutes from "./modules/hospital-analytics/analytics.routes";
import liveOperationsRoutes from "./modules/live-operations/live-operations.routes";

const app = express();

// -----------------------------------------------------
// GLOBAL CORS CONFIGURATION
// -----------------------------------------------------

const allowedOrigins = [
  process.env.FRONTEND_URL || "http://localhost:3000",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
];

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    // Allow requests without an Origin header (Postman, server-to-server).
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },

  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],

  allowedHeaders: ["Content-Type", "Authorization", "Accept", "Origin", "X-Requested-With"],

  credentials: true,
  optionsSuccessStatus: 204,
};

// -----------------------------------------------------
// SECURITY MIDDLEWARE
// -----------------------------------------------------

app.use(
  helmet({
    crossOriginResourcePolicy: {
      policy: "cross-origin",
    },
  }),
);

// Global CORS middleware.
// Handles normal requests and OPTIONS preflight requests.
app.use(cors(corsOptions));

// -----------------------------------------------------
// BODY PARSERS
// -----------------------------------------------------

app.use(express.json({ limit: "20kb" }));
app.use(express.urlencoded({ extended: true, limit: "20kb" }));

// -----------------------------------------------------
// STATIC FILES - DOCTOR PROFILE IMAGES
// -----------------------------------------------------

const doctorProfilePath = path.resolve(process.cwd(), "uploads", "doctors", "profiles");

app.use(
  "/uploads/doctors/profiles",
  express.static(doctorProfilePath, {
    setHeaders: (res) => {
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    },
  }),
);

app.use(
  "/uploads/nurses/profiles",
  express.static(path.resolve(process.cwd(), "uploads", "nurses", "profiles")),
);

app.use(
  "/uploads/staff",
  express.static(path.resolve(process.cwd(), "uploads", "staff"), {
    setHeaders: (res) => {
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    },
  }),
);
// -----------------------------------------------------
// HEALTH CHECK
// -----------------------------------------------------

app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    status: "ok",
    message: "PharmaOS API is running",
  });
});

// -----------------------------------------------------
// AUTHENTICATION
// -----------------------------------------------------

app.use("/api/auth", authRoutes);

// -----------------------------------------------------
// EXISTING MODULES
// -----------------------------------------------------
app.use("/api/hospital/notifications", notificationRoutes);
app.use("/api/medicines", medicineRoutes);
app.use("/api/inventory", inventoryRoutes);
app.use("/api/purchases", purchaseRoutes);
app.use("/api/suppliers", supplierRoutes);
app.use("/api/sales", saleRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/expiry-alerts", expiryAlertRoutes);
app.use("/api/stock-movements", stockMovementRoutes);

// -----------------------------------------------------
// HOSPITAL MANAGEMENT
// -----------------------------------------------------

app.use("/api/hospitals", hospitalRoutes);
app.use("/api/hospital/branches", branchRoutes);
app.use("/api/hospital/departments", departmentRoutes);
app.use("/api/hospital/wards", wardRoutes);
app.use("/api/hospital/beds", bedRoutes);
app.use("/api/hospital/doctors", doctorRoutes);
app.use("/api/hospital/patients", patientRoutes);
app.use("/api/hospital/nurses", nurseRoutes);
app.use("/api/hospital/staff", staffRoutes);
app.use("/api/hospital/users", hospitalUserRoutes);
app.use("/api/hospital/doctor-schedules", doctorScheduleRoutes);
app.use("/api/hospital/appointments", appointmentRoutes);
app.use("/api/hospital/consultations", hospitalConsultationRoutes);
app.use("/api/hospital/prescriptions", prescriptionRoutes);
app.use("/api/hospital/rooms", roomRoutes);
app.use("/api/hospital/ipd", ipdRoutes);
app.use("/api/hospital/emergency", emergencyRoutes);
app.use("/api/hospital/emergency-ipd-requests", emergencyIPDRequestRoutes);
app.use("/api/hospital/nursing", nursingRoutes);
app.use("/api/hospital/icu", icuRoutes);
app.use("/api/hospital/ot", otRoutes);
app.use("/api/hospital/opd/registrations", opdRegistrationRoutes);
app.use("/api/hospital/opd/queue", patientQueueRoutes);
app.use("/api/hospital/opd/management", opdManagementRoutes);
app.use("/api/hospital/laboratory", laboratoryRoutes);
app.use("/api/hospital/radiology", radiologyRoutes);
app.use("/api/hospital/blood-bank", bloodBankRoutes);
app.use("/api/hospital/medical-reports", medicalReportRoutes);

// -----------------------------------------------------
// FINANCE MODULES
// -----------------------------------------------------

app.use("/api/hospital/billing", billingRoutes);
app.use("/api/hospital/payments", paymentRoutes);
app.use("/api/hospital/insurance", insuranceRoutes);
app.use("/api/hospital/refunds", refundRoutes);
app.use("/api/hospital/accounts", accountsRoutes);
app.use("/api/hospital/financial-reports", financialReportsRoutes);

// -----------------------------------------------------
// ADMINISTRATION MODULES
// -----------------------------------------------------

app.use("/api/hospital/roles-permissions", rolesPermissionsRoutes);
app.use("/api/hospital/attendance", attendanceRoutes);
app.use("/api/hospital/duty-roster", dutyRosterRoutes);
app.use("/api/hospital/payroll", payrollRoutes);
app.use("/api/hospital/audit-logs", auditLogRoutes);
app.use("/api/hospital/settings", settingsRoutes);

// -----------------------------------------------------
// DASHBOARD AND ANALYTICS
// -----------------------------------------------------

app.use("/api/hospital/dashboard", dashboardRoutes);
app.use("/api/hospital/analytics", hospitalAnalyticsRoutes);
app.use("/api/hospital/live-operations", liveOperationsRoutes);

// -----------------------------------------------------
// AUTHENTICATED USER PROFILE
// -----------------------------------------------------

app.get("/api/users/me", requireAuth, (req: AuthRequest, res) => {
  res.status(200).json({
    success: true,
    user: req.authUser,
  });
});

// -----------------------------------------------------
// 404 HANDLER
// -----------------------------------------------------

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// -----------------------------------------------------
// GLOBAL ERROR HANDLER
// Must be last
// -----------------------------------------------------

app.use(errorHandler);

export default app;
