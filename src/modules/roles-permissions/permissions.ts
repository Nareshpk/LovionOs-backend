export type PermissionDefinition = {
  key: string;
  label: string;
  description: string;
};

export type PermissionGroup = {
  key: string;
  label: string;
  permissions: PermissionDefinition[];
};

/*
 * Permission keys are based on the supplied PharmaOS sidebar.
 * Use the same keys in backend requirePermission middleware.
 */
export const PERMISSION_GROUPS: PermissionGroup[] = [
  { key: "main-dashboard", label: "Main Dashboard", permissions: [
    { key: "dashboard.view", label: "Dashboard Overview", description: "Open dashboard overview." },
    { key: "analytics.view", label: "Hospital Analytics", description: "View hospital analytics." },
    { key: "live-operations.view", label: "Live Operations", description: "View live operations." },
  ]},
  { key: "hospital-management", label: "Hospital Management", permissions: [
    { key: "hospital-profile.view", label: "Hospital Profile", description: "View hospital profile." },
    { key: "branches.view", label: "Branch / Building", description: "View branches and buildings." },
    { key: "departments.view", label: "Departments", description: "View departments." },
    { key: "wards.view", label: "Wards & Rooms", description: "View wards and rooms." },
    { key: "beds.view", label: "Bed Management", description: "View and manage beds." },
    { key: "rooms.view", label: "Room Management", description: "View and manage rooms." },
  ]},
  { key: "people-management", label: "People Management", permissions: [
    { key: "patients.view", label: "Patients", description: "View patient records." },
    { key: "doctors.view", label: "Doctors", description: "View doctors." },
    { key: "nurses.view", label: "Nurses", description: "View nurses." },
    { key: "staff.view", label: "Staff & Employees", description: "View staff and employees." },
    { key: "users.view", label: "User Management", description: "View user accounts." },
  ]},
  { key: "clinical-management", label: "Clinical Management", permissions: [
    { key: "doctor-schedules.view", label: "Doctor Schedules", description: "View doctor schedules." },
    { key: "opd-management.view", label: "OPD Management", description: "Access OPD management." },
    { key: "opd-registration.view", label: "OPD Registration", description: "Register OPD patients." },
    { key: "patient-queue.view", label: "Patient Queue", description: "View patient queue." },
    { key: "consultations.view", label: "OPD Consultation", description: "Access consultations." },
    { key: "ipd.view", label: "IPD Management", description: "Access IPD management." },
    { key: "appointments.view", label: "Appointments", description: "View appointments." },
    { key: "emergency.view", label: "Emergency", description: "Access emergency module." },
    { key: "icu.view", label: "ICU", description: "Access ICU module." },
    { key: "operation-theatre.view", label: "Operation Theatre", description: "Access operation theatre." },
    { key: "nursing-station.view", label: "Nursing Station", description: "Access nursing station." },
    { key: "prescriptions.view", label: "Prescriptions", description: "View prescriptions." },
  ]},
  { key: "diagnostic-management", label: "Diagnostic Management", permissions: [
    { key: "laboratory.view", label: "Laboratory", description: "Access laboratory." },
    { key: "radiology.view", label: "Radiology", description: "Access radiology." },
    { key: "blood-bank.view", label: "Blood Bank", description: "Access blood bank." },
    { key: "medical-reports.view", label: "Medical Reports", description: "View medical reports." },
  ]},
  { key: "pharmacy-inventory", label: "Pharmacy & Inventory", permissions: [
    { key: "medicines.view", label: "Medicines", description: "View medicines." },
    { key: "medicines.create", label: "Create Medicines", description: "Create medicine records." },
    { key: "medicines.edit", label: "Edit Medicines", description: "Edit medicine records." },
    { key: "medicines.delete", label: "Delete Medicines", description: "Delete medicine records." },
    { key: "suppliers.view", label: "Suppliers", description: "View suppliers." },
    { key: "purchases.view", label: "Purchases", description: "View purchases." },
    { key: "purchases.create", label: "Create Purchases", description: "Create purchases." },
    { key: "inventory.view", label: "Stock", description: "View inventory stock." },
    { key: "inventory.update", label: "Update Stock", description: "Adjust inventory stock." },
    { key: "sales.view", label: "Sales & POS", description: "View sales and POS." },
    { key: "sales.create", label: "Create Sales", description: "Create sales." },
    { key: "expiry-alerts.view", label: "Expiry Alerts", description: "View expiry alerts." },
    { key: "stock-movements.view", label: "Stock Movements", description: "View stock movements." },
  ]},
  { key: "finance-management", label: "Finance Management", permissions: [
    { key: "billing.view", label: "Billing", description: "View bills." },
    { key: "billing.create", label: "Create Bills", description: "Create bills." },
    { key: "billing.edit", label: "Edit Bills", description: "Edit bills." },
    { key: "payments.view", label: "Payments", description: "View payments." },
    { key: "insurance.view", label: "Insurance & TPA", description: "View insurance and TPA." },
    { key: "refunds.view", label: "Refunds", description: "View refunds." },
    { key: "accounts.view", label: "Accounts", description: "View accounts." },
    { key: "financial-reports.view", label: "Financial Reports", description: "View financial reports." },
  ]},
  { key: "administration", label: "Administration", permissions: [
    { key: "roles.view", label: "Roles & Permissions", description: "View roles and permissions." },
    { key: "roles.manage", label: "Manage Roles", description: "Create and manage roles." },
    { key: "attendance.view", label: "Staff Attendance", description: "View attendance." },
    { key: "attendance.manage", label: "Manage Attendance", description: "Manage attendance." },
    { key: "duty-roster.view", label: "Duty Roster", description: "View duty roster." },
    { key: "duty-roster.manage", label: "Manage Duty Roster", description: "Manage duty roster." },
    { key: "payroll.view", label: "Payroll", description: "View payroll." },
    { key: "payroll.manage", label: "Manage Payroll", description: "Manage payroll." },
    { key: "notifications.view", label: "Notifications", description: "View notifications." },
    { key: "notifications.manage", label: "Manage Notifications", description: "Manage notifications." },
    { key: "audit-logs.view", label: "Audit Logs", description: "View audit logs." },
    { key: "settings.view", label: "System Settings", description: "View system settings." },
    { key: "settings.manage", label: "Manage System Settings", description: "Update system settings." },
  ]},
];

export const ALL_PERMISSION_KEYS = PERMISSION_GROUPS.flatMap(group =>
  group.permissions.map(permission => permission.key)
);
