export type ICUBedStatus = 'AVAILABLE' | 'OCCUPIED' | 'MAINTENANCE' | 'CLEANING';
export type ICUStatus = 'ACTIVE' | 'TRANSFERRED' | 'DISCHARGED' | 'CANCELLED';
export type ICUAcuity = 'STABLE' | 'WATCH' | 'CRITICAL';
export interface PaginationQuery { page?: string | number; limit?: string | number; from?: string; to?: string }
export interface CreateBedInput { unitName: string; bedNumber: string; floor?: string; room?: string; notes?: string }
export interface CreateAdmissionInput { patientId: string; ipdAdmissionId?: string; bedId: string; diagnosis: string; acuity?: ICUAcuity; reason?: string; admittedAt?: string }
export interface CreateObservationInput { admissionId: string; type?: 'VITALS' | 'NURSING_NOTE' | 'CLINICAL_EVENT'; note?: string; systolicBP?: number; diastolicBP?: number; pulse?: number; temperature?: number; spo2?: number; respiratoryRate?: number; bloodGlucose?: number; painScore?: number; recordedAt?: string }
export interface CreateVentilatorInput { ventilatorCode: string; brand?: string; model?: string; notes?: string }
export interface AssignVentilatorInput { admissionId: string; ventilatorId: string; mode?: string; fio2?: number; peep?: number; respiratoryRate?: number; tidalVolume?: number; notes?: string }
export interface CreateNursingRecordInput { admissionId: string; category?: string; note: string; recordedAt?: string }
export interface CreateDoctorRoundInput { admissionId: string; doctorName: string; findings: string; plan?: string; roundedAt?: string }
export interface DischargeInput { dischargeSummary: string; dischargedAt?: string; destination?: string }
