import mongoose, { Schema } from "mongoose";

const O = Schema.Types.ObjectId;

const common = {
  hospitalId: {
    type: O,
    ref: "Hospital",
    required: true,
    index: true,
  },
  createdBy: {
    type: O,
    ref: "User",
    required: true,
  },
  updatedBy: {
    type: O,
    ref: "User",
  },
};

const otRoomSchema = new Schema(
  {
    ...common,

    roomNumber: {
      type: String,
      required: true,
      trim: true,
    },

    roomName: {
      type: String,
      required: true,
      trim: true,
    },

    floor: {
      type: String,
      trim: true,
    },

    roomType: {
      type: String,
      enum: ["GENERAL", "MAJOR", "MINOR", "CARDIAC", "NEURO", "ORTHOPEDIC", "EMERGENCY"],
      default: "GENERAL",
    },

    equipment: {
      type: [String],
      default: [],
    },

    notes: {
      type: String,
      trim: true,
    },

    status: {
      type: String,
      enum: ["AVAILABLE", "OCCUPIED", "MAINTENANCE", "CLEANING"],
      default: "AVAILABLE",
      index: true,
    },

    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true },
);

otRoomSchema.index({ hospitalId: 1, roomNumber: 1 }, { unique: true });

function getModel(name: string, schema: Schema) {
  return mongoose.models[name] || mongoose.model(name, schema);
}

export const OTRoom = getModel("OTRoom", otRoomSchema);

export type OTRoomStatus = "AVAILABLE" | "OCCUPIED" | "MAINTENANCE" | "CLEANING";

export type OTRoomType =
  | "GENERAL"
  | "MAJOR"
  | "MINOR"
  | "CARDIAC"
  | "NEURO"
  | "ORTHOPEDIC"
  | "EMERGENCY";
