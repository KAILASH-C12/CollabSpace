import bcrypt from "bcryptjs";
import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    avatar: {
      type: String,
      default: "",
      maxlength: 500,
    },
    avatarStorageProvider: {
      type: String,
      enum: ["cloudinary"],
      default: undefined,
    },
    avatarStorageKey: {
      type: String,
      maxlength: 500,
      select: false,
    },
    avatarResourceType: {
      type: String,
      enum: ["image"],
      default: undefined,
    },
    avatarFormat: {
      type: String,
      maxlength: 32,
      select: false,
    },
  },
  { timestamps: true },
);

userSchema.methods.verifyPassword = function verifyPassword(password) {
  return bcrypt.compare(password, this.passwordHash);
};

userSchema.statics.hashPassword = function hashPassword(password) {
  return bcrypt.hash(password, 12);
};

export const User = mongoose.model("User", userSchema);
