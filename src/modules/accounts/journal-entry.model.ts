import mongoose, { Document, Schema, Types } from "mongoose";

export interface IJournalLine {
  accountId: Types.ObjectId;
  description?: string;
  debit: number;
  credit: number;
}

export interface IJournalEntry extends Document {
  hospitalId: Types.ObjectId;
  entryNumber: string;
  date: Date;
  narration: string;
  reference?: string;
  source: "manual" | "billing" | "payment" | "refund" | "purchase" | "other";
  sourceId?: string;
  lines: IJournalLine[];
  totalDebit: number;
  totalCredit: number;
  status: "posted" | "draft";
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const lineSchema = new Schema<IJournalLine>(
  {
    accountId: { type: Schema.Types.ObjectId, ref: "Account", required: true },
    description: { type: String, trim: true, default: "" },
    debit: { type: Number, min: 0, default: 0 },
    credit: { type: Number, min: 0, default: 0 },
  },
  { _id: false }
);

const journalEntrySchema = new Schema<IJournalEntry>(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    entryNumber: { type: String, required: true, trim: true },
    date: { type: Date, required: true, default: Date.now },
    narration: { type: String, required: true, trim: true },
    reference: { type: String, trim: true, default: "" },
    source: { type: String, enum: ["manual", "billing", "payment", "refund", "purchase", "other"], default: "manual" },
    sourceId: { type: String, trim: true, default: "" },
    lines: { type: [lineSchema], required: true, validate: [(v: IJournalLine[]) => v.length >= 2, "At least two journal lines are required"] },
    totalDebit: { type: Number, required: true, min: 0 },
    totalCredit: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ["posted", "draft"], default: "posted" },
    createdBy: { type: Schema.Types.ObjectId, default: null },
  },
  { timestamps: true }
);

journalEntrySchema.index({ hospitalId: 1, entryNumber: 1 }, { unique: true });
journalEntrySchema.index({ hospitalId: 1, date: -1 });
journalEntrySchema.index({ hospitalId: 1, "lines.accountId": 1, date: -1 });

export default mongoose.models.JournalEntry || mongoose.model<IJournalEntry>("JournalEntry", journalEntrySchema);
