import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { v2 as cloudinary } from "cloudinary";
import { env, isCloudinaryConfigured } from "../config/env.js";

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: env.cloudinaryCloudName,
    api_key: env.cloudinaryApiKey,
    api_secret: env.cloudinaryApiSecret,
    secure: true,
  });
}

const extensionByMimeType = {
  "application/pdf": "pdf",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/webm": "webm",
};

export function cloudinaryResourceType(mimeType) {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("audio/") || mimeType.startsWith("video/")) return "video";
  return "raw";
}

export function cloudinaryUploadFailure(error) {
  if (error?.http_code === 401) {
    return {
      code: "CLOUDINARY_AUTH_FAILED",
      message: "Media storage rejected its server credentials. Ask the administrator to verify Cloudinary settings.",
    };
  }
  if (error?.http_code === 403) {
    return {
      code: "CLOUDINARY_PERMISSION_DENIED",
      message: "Cloudinary denied this upload. Enable Create permission for the server API key.",
    };
  }
  return null;
}

export async function uploadToCloudinary(filePath, {
  folder,
  mimeType,
  resourceType = cloudinaryResourceType(mimeType),
}) {
  if (!isCloudinaryConfigured) {
    throw new Error("Cloudinary storage is not configured");
  }
  const id = randomUUID();
  const extension = extensionByMimeType[mimeType] || mimeType.split("/")[1];
  const publicId = resourceType === "raw" ? `${id}.${extension}` : id;
  const result = await cloudinary.uploader.upload(filePath, {
    folder,
    public_id: publicId,
    resource_type: resourceType,
    type: "authenticated",
    overwrite: false,
    unique_filename: false,
    use_filename: false,
  });
  return {
    storageKey: result.public_id,
    resourceType: result.resource_type,
    format: result.format || "",
  };
}

export async function streamCloudinaryAsset(res, asset, { transformation } = {}) {
  if (!isCloudinaryConfigured) {
    throw new Error("Cloudinary storage is not configured");
  }
  const url = cloudinary.url(asset.storageKey, {
    secure: true,
    sign_url: true,
    resource_type: asset.resourceType,
    type: "authenticated",
    ...(asset.resourceType !== "raw" && asset.format
      ? { format: asset.format }
      : {}),
    ...(transformation ? { transformation } : {}),
  });
  const response = await fetch(url, { redirect: "error" });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error(`Cloudinary media delivery failed with status ${response.status}`);
  }

  res.set("Content-Type", response.headers.get("content-type") || "application/octet-stream");
  res.set("X-Content-Type-Options", "nosniff");
  await pipeline(Readable.fromWeb(response.body), res);
}
