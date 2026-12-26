import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    channelId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Channel",
      required: true,
    },
    content: {
      type: String,
      required: function hasContentRequirement() {
        return !this.attachments?.length;
      },
      trim: true,
      maxlength: 2000,
    },
    attachments: [
      {
        kind: {
          type: String,
          enum: ["image", "sticker", "drawing", "audio", "recording", "video", "file"],
          required: true,
        },
        url: { type: String, required: true },
        name: { type: String, maxlength: 255, default: "" },
        mimeType: { type: String, maxlength: 100, default: "" },
        size: { type: Number, min: 0, max: 25 * 1024 * 1024, default: 0 },
        storageProvider: { type: String, enum: ["cloudinary"], default: undefined },
        storageKey: { type: String, maxlength: 500, select: false },
        resourceType: { type: String, enum: ["image", "video", "raw"] },
        format: { type: String, maxlength: 32 },
      },
    ],
  },
  { timestamps: true },
);

messageSchema.index({ channelId: 1, createdAt: -1 });
messageSchema.index({ sender: 1, createdAt: -1 });

export const Message = mongoose.model("Message", messageSchema);
