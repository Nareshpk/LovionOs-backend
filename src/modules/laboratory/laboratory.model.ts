import mongoose, { Schema, Types } from 'mongoose';

const O = Schema.Types.ObjectId;

const labTestCategorySchema = new Schema({
  hospitalId: { type: O, ref: 'Hospital', required: true, index: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, trim: true, default: '' },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });
labTestCategorySchema.index({ hospitalId: 1, name: 1 }, { unique: true });

const labTestSchema = new Schema({
  hospitalId: { type: O, ref: 'Hospital', required: true, index: true },
  categoryId: { type: O, ref: 'LabTestCategory', required: true },
  name: { type: String, required: true, trim: true },
  code: { type: String, required: true, trim: true, uppercase: true },
  description: { type: String, trim: true, default: '' },
  specimen: { type: String, trim: true, default: 'Blood' },
  turnaroundTimeHours: { type: Number, min: 0, default: 24 },
  price: { type: Number, min: 0, required: true },
  unit: { type: String, trim: true, default: '' },
  referenceRange: { type: String, trim: true, default: '' },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });
labTestSchema.index({ hospitalId: 1, code: 1 }, { unique: true });

const labOrderItemSchema = new Schema({
  testId: { type: O, ref: 'LabTest', required: true },
  testName: { type: String, required: true },
  testCode: { type: String, required: true },
  price: { type: Number, required: true, min: 0 },
  result: { type: String, default: '' },
  unit: { type: String, default: '' },
  referenceRange: { type: String, default: '' },
  interpretation: { type: String, default: '' },
  resultStatus: { type: String, enum: ['PENDING', 'NORMAL', 'ABNORMAL', 'CRITICAL'], default: 'PENDING' },
  remarks: { type: String, default: '' },
}, { _id: true });

const labOrderSchema = new Schema({
  hospitalId: { type: O, ref: 'Hospital', required: true, index: true },
  orderNumber: { type: String, required: true, unique: true },
  patientId: { type: O, ref: 'HospitalPatient', required: true, index: true },
  consultationId: { type: O, ref: 'OPDConsultation', default: null, index: true },
  doctorId: { type: O, ref: 'HospitalDoctor', default: null },
  patientName: { type: String, required: true },
  patientCode: { type: String, default: '' },
  doctorName: { type: String, default: '' },
  source: { type: String, enum: ['OPD', 'IPD', 'EMERGENCY', 'WALK_IN'], default: 'OPD' },
  priority: { type: String, enum: ['NORMAL', 'URGENT', 'STAT'], default: 'NORMAL' },
  status: { type: String, enum: ['ORDERED', 'SAMPLE_COLLECTED', 'PROCESSING', 'COMPLETED', 'CANCELLED'], default: 'ORDERED', index: true },
  sampleType: { type: String, default: '' },
  sampleCollectedAt: { type: Date, default: null },
  sampleCollectedBy: { type: String, default: '' },
  processedAt: { type: Date, default: null },
  completedAt: { type: Date, default: null },
  items: { type: [labOrderItemSchema], validate: (v: unknown[]) => v.length > 0 },
  subtotal: { type: Number, required: true, min: 0 },
  discount: { type: Number, default: 0, min: 0 },
  totalAmount: { type: Number, required: true, min: 0 },
  notes: { type: String, default: '' },
  createdBy: { type: O, default: null },
}, { timestamps: true });
labOrderSchema.index({ hospitalId: 1, createdAt: -1 });

export const LabTestCategory = mongoose.models.LabTestCategory || mongoose.model('LabTestCategory', labTestCategorySchema);
export const LabTest = mongoose.models.LabTest || mongoose.model('LabTest', labTestSchema);
export const LabOrder = mongoose.models.LabOrder || mongoose.model('LabOrder', labOrderSchema);
