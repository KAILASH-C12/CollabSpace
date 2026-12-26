import fs from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Router } from "express";
import multer from "multer";
import { requireAuth } from "../middleware/auth.js";
import { Message } from "../models/Message.js";
import { User } from "../models/User.js";
import { Workspace } from "../models/Workspace.js";
import { env, isCloudinaryConfigured } from "../config/env.js";
import { signAttachmentToken } from "../services/attachmentToken.js";
import {
  cloudinaryUploadFailure,
  cloudinaryResourceType,
  streamCloudinaryAsset,
  uploadToCloudinary,
} from "../services/cloudinaryService.js";
import { requireChannel } from "../services/workspaceService.js";

export const uploadRoutes = Router();

const serverDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const uploadDir = path.join(serverDir, "uploads");
const legacyUploadDir = path.join(serverDir, "src", "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadDir),
  filename: (_req, file, callback) => {
    const safeName = file.originalname
      .normalize("NFKC")
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 120);
    callback(null, `${Date.now()}-${randomUUID()}-${safeName}`);
  },
});

const allowedTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "audio/webm",
  "audio/ogg",
  "audio/mpeg",
  "audio/mp4",
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "application/pdf",
]);

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!allowedTypes.has(file.mimetype)) {
      callback(new Error("Unsupported file type"));
      return;
    }
    callback(null, true);
  },
});

function handleUpload(req, res, next) {
  upload.single("file")(req, res, (error) => {
    if (!error) {
      next();
      return;
    }

    const statusCode =
      error.code === "LIMIT_FILE_SIZE"
        ? 413
        : error.message === "Unsupported file type"
          ? 415
          : 400;
    res.status(statusCode).json({
      success: false,
      error: {
        code: error.code || "UPLOAD_REJECTED",
        message: error.code === "LIMIT_FILE_SIZE"
          ? "Files cannot exceed 25 MB"
          : error.message,
      },
    });
  });
}

function respondToCloudinaryUploadFailure(error, res) {
  if (!isCloudinaryConfigured) return false;
  const cloudinaryError = cloudinaryUploadFailure(error);
  if (!cloudinaryError) return false;
  console.error(`Cloudinary rejected a media upload (HTTP ${error.http_code}; ${cloudinaryError.code}).`);
  res.status(502).json({
    success: false,
    error: cloudinaryError,
  });
  return true;
}

uploadRoutes.use(requireAuth);
uploadRoutes.post("/avatar", handleUpload, async (req, res, next) => {
  try {
    if (!req.file || !req.file.mimetype.startsWith("image/")) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(415).json({
        success: false,
        error: { code: "INVALID_AVATAR", message: "Choose an image for your avatar" },
      });
    }

    const avatarId = randomUUID();
    let avatar;
    const avatarStorage = {};
    if (isCloudinaryConfigured) {
      const asset = await uploadToCloudinary(req.file.path, {
        folder: `collabspace/avatars/${req.user._id}`,
        mimeType: req.file.mimetype,
        resourceType: "image",
      });
      avatar = `/api/uploads/avatar/${avatarId}`;
      Object.assign(avatarStorage, {
        avatarStorageProvider: "cloudinary",
        avatarStorageKey: asset.storageKey,
        avatarResourceType: asset.resourceType,
        avatarFormat: asset.format,
      });
      await fs.promises.unlink(req.file.path);
    } else {
      avatar = `/api/uploads/avatar/${req.file.filename}`;
    }
    const update = { $set: { avatar, ...avatarStorage } };
    if (!isCloudinaryConfigured) {
      update.$unset = {
        avatarStorageProvider: "",
        avatarStorageKey: "",
        avatarResourceType: "",
        avatarFormat: "",
      };
    }
    await User.updateOne({ _id: req.user._id }, update);
    req.user.avatar = avatar;
    res.json({
      success: true,
      data: {
        user: {
          id: req.user._id,
          name: req.user.name,
          email: req.user.email,
          avatar,
          createdAt: req.user.createdAt,
        },
      },
    });
  } catch (error) {
    if (req.file) fs.unlink(req.file.path, () => {});
    if (respondToCloudinaryUploadFailure(error, res)) return;
    next(error);
  }
});

uploadRoutes.get("/avatar/:filename", async (req, res, next) => {
  try {
    const { filename } = req.params;
    if (!/^[a-zA-Z0-9._-]{1,200}$/.test(filename)) {
      return res.status(400).json({
        success: false,
        error: { code: "INVALID_FILE", message: "Invalid avatar file name" },
      });
    }

    const avatarUrl = `/api/uploads/avatar/${filename}`;
    const avatarOwner = await User.findOne({ avatar: avatarUrl }).select(
      "+avatarStorageKey +avatarFormat",
    );
    if (!avatarOwner) {
      return res.status(404).json({
        success: false,
        error: { code: "AVATAR_NOT_FOUND", message: "Avatar not found" },
      });
    }
    if (
      !avatarOwner._id.equals(req.user._id) &&
      !(await Workspace.exists({
        members: { $all: [avatarOwner._id, req.user._id] },
      }))
    ) {
      return res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "You cannot access this avatar" },
      });
    }

    res.set("Cache-Control", "private, max-age=300");
    if (avatarOwner.avatarStorageProvider === "cloudinary") {
      return await streamCloudinaryAsset(
        res,
        {
          storageKey: avatarOwner.avatarStorageKey,
          resourceType: avatarOwner.avatarResourceType,
          format: avatarOwner.avatarFormat,
        },
        { transformation: [{ width: 256, height: 256, crop: "fill", gravity: "auto", quality: "auto", fetch_format: "auto" }] },
      );
    }
    res.sendFile(path.join(uploadDir, filename));
  } catch (error) {
    next(error);
  }
});

uploadRoutes.post("/", handleUpload, async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: { code: "NO_FILE", message: "Choose a file to upload" },
      });
    }
    await requireChannel(req.body.channelId, req.user._id);
    const kind = req.body.kind || (
      req.file.mimetype.startsWith("image/")
        ? "image"
        : req.file.mimetype.startsWith("audio/")
          ? "recording"
          : req.file.mimetype.startsWith("video/")
            ? "video"
          : "file"
    );
    const kindMatchesMimeType =
      (["image", "drawing"].includes(kind) && req.file.mimetype.startsWith("image/")) ||
      (["audio", "recording"].includes(kind) && req.file.mimetype.startsWith("audio/")) ||
      (kind === "video" && req.file.mimetype.startsWith("video/")) ||
      (kind === "file" && (
        req.file.mimetype === "application/pdf" ||
        req.file.mimetype.startsWith("image/")
      ));
    if (!kindMatchesMimeType) {
      await fs.promises.unlink(req.file.path);
      return res.status(415).json({
        success: false,
        error: { code: "INVALID_ATTACHMENT_TYPE", message: "The selected file does not match its attachment type" },
      });
    }

    if (isCloudinaryConfigured) {
      const attachmentId = randomUUID();
      const asset = await uploadToCloudinary(req.file.path, {
        folder: `collabspace/channels/${req.body.channelId}`,
        mimeType: req.file.mimetype,
        resourceType: cloudinaryResourceType(req.file.mimetype),
      });
      const claims = {
        userId: String(req.user._id),
        channelId: String(req.body.channelId),
        attachmentId,
        kind,
        mimeType: req.file.mimetype,
        size: req.file.size,
        storageKey: asset.storageKey,
        resourceType: asset.resourceType,
        format: asset.format,
      };
      const storageToken = signAttachmentToken(claims, env.jwtSecret);
      await fs.promises.unlink(req.file.path);
      return res.status(201).json({
        success: true,
        data: {
          attachment: {
            kind,
            url: `/api/uploads/${attachmentId}`,
            name: req.file.originalname,
            mimeType: req.file.mimetype,
            size: req.file.size,
            storageProvider: "cloudinary",
            storageToken,
          },
        },
      });
    }

    res.status(201).json({
      success: true,
      data: {
        attachment: {
          kind,
          url: `/api/uploads/${req.file.filename}`,
          name: req.file.originalname,
          mimeType: req.file.mimetype,
          size: req.file.size,
        },
      },
    });
  } catch (error) {
    if (req.file) fs.unlink(req.file.path, () => {});
    if (respondToCloudinaryUploadFailure(error, res)) return;
    next(error);
  }
});

uploadRoutes.get("/:filename", async (req, res, next) => {
  try {
    const { filename } = req.params;
    if (!/^[a-zA-Z0-9._-]{1,200}$/.test(filename)) {
      return res.status(400).json({
        success: false,
        error: { code: "INVALID_FILE", message: "Invalid file name" },
      });
    }

    const urls = [`/api/uploads/${filename}`, `/uploads/${filename}`];
    const message = await Message.findOne({
      "attachments.url": { $in: urls },
    }).select("+attachments.storageKey");
    if (!message) {
      return res.status(404).json({
        success: false,
        error: { code: "FILE_NOT_FOUND", message: "File not found" },
      });
    }

    await requireChannel(message.channelId, req.user._id);
    const attachment = message.attachments.find((item) => urls.includes(item.url));
    if (!attachment) {
      return res.status(404).json({
        success: false,
        error: { code: "FILE_NOT_FOUND", message: "File not found" },
      });
    }
    res.set("Cache-Control", "private, no-store");
    if (attachment.storageProvider === "cloudinary") {
      return await streamCloudinaryAsset(res, {
        storageKey: attachment.storageKey,
        resourceType: attachment.resourceType,
        format: attachment.format,
      });
    }
    const filePath = [uploadDir, legacyUploadDir]
      .map((directory) => path.join(directory, filename))
      .find((candidate) => fs.existsSync(candidate));
    if (!filePath) {
      return res.status(404).json({
        success: false,
        error: { code: "FILE_NOT_FOUND", message: "File not found" },
      });
    }
    const sendOptions = {};
    if (attachment && allowedTypes.has(attachment.mimeType)) {
      sendOptions.headers = { "Content-Type": attachment.mimeType };
    }
    res.sendFile(filePath, sendOptions);
  } catch (error) {
    next(error);
  }
});
