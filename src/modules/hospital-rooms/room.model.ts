import mongoose, { Document, Schema, Types } from "mongoose";

export type RoomStatus = "ACTIVE" | "INACTIVE";
export type RoomType = "GENERAL" | "PRIVATE" | "SEMI_PRIVATE" | "ICU" | "OTHER";

export interface IHospitalRoom extends Document {
  hospitalId: Types.ObjectId;
  wardId: Types.ObjectId;
  roomNumber: string;
  roomType: RoomType;
  floor: string;
  description?: string;
  status: RoomStatus;
  createdAt: Date;
  updatedAt: Date;
}

const roomSchema = new Schema<IHospitalRoom>(
  {
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },
    wardId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalWard",
      required: true,
      index: true,
    },
    roomNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 40,
    },
    roomType: {
      type: String,
      enum: ["GENERAL", "PRIVATE", "SEMI_PRIVATE", "ICU", "OTHER"],
      default: "GENERAL",
      required: true,
    },
    floor: {
      type: String,
      trim: true,
      default: "",
      maxlength: 40,
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1000,
    },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

roomSchema.index(
  { hospitalId: 1, wardId: 1, roomNumber: 1 },
  { unique: true, name: "unique_room_per_ward" }
);

roomSchema.index({ hospitalId: 1, status: 1, createdAt: -1 });

const HospitalRoom =
  mongoose.models.HospitalRoom ||
  mongoose.model<IHospitalRoom>("HospitalRoom", roomSchema);

export default HospitalRoom;
