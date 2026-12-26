import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

const workspaceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    inviteToken: {
      type: String,
      required: true,
      unique: true,
      default: randomUUID,
    },
  },
  { timestamps: true },
);

workspaceSchema.index({ owner: 1 });
workspaceSchema.index({ members: 1 });

export const Workspace = mongoose.model("Workspace", workspaceSchema);
