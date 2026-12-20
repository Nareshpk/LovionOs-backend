import mongoose, { Document, Schema, Types } from "mongoose";

export const ACCOUNT_TYPES = ["asset", "liability", "equity", "income", "expense"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];
export type AccountStatus = "active" | "inactive";

export interface IAccount extends Document {
  hospitalId: Types.ObjectId;
  code: string;
  name: string;
  type: AccountType;
  group: string;
  description?: string;
  parentAccountId?: Types.ObjectId | null;
  openingBalance: number;
  openingBalanceSide: "debit" | "credit";
  isSystem: boolean;
  status: AccountStatus;
  createdAt: Date;
  updatedAt: Date;
}

const accountSchema = new Schema<IAccount>(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    code: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ACCOUNT_TYPES, required: true },
    group: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    parentAccountId: { type: Schema.Types.ObjectId, ref: "Account", default: null },
    openingBalance: { type: Number, default: 0, min: 0 },
    openingBalanceSide: { type: String, enum: ["debit", "credit"], default: "debit" },
    isSystem: { type: Boolean, default: false },
    status: { type: String, enum: ["active", "inactive"], default: "active" },
  },
  { timestamps: true }
);

accountSchema.index({ hospitalId: 1, code: 1 }, { unique: true });
accountSchema.index({ hospitalId: 1, type: 1, status: 1 });

export default mongoose.models.Account || mongoose.model<IAccount>("Account", accountSchema);
