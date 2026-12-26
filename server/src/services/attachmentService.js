import { env } from "../config/env.js";
import { verifyAttachmentToken } from "./attachmentToken.js";
import { httpError } from "../utils/httpError.js";

const allowedKinds = new Set([
  "image",
  "sticker",
  "drawing",
  "audio",
  "recording",
  "video",
  "file",
]);
const maxAttachmentSize = 25 * 1024 * 1024;

export async function normalizeAttachments(
  attachments,
  { userId, channelId, secret = env.jwtSecret },
) {
  if (attachments == null) return [];
  if (!Array.isArray(attachments) || attachments.length > 5) {
    throw httpError(400, "INVALID_ATTACHMENTS", "A message can contain up to 5 attachments");
  }

  return attachments.map((attachment) => {
    if (
      !attachment ||
      typeof attachment.url !== "string" ||
      !allowedKinds.has(attachment.kind)
    ) {
      throw httpError(400, "INVALID_ATTACHMENT", "The attachment is invalid");
    }

    if (attachment.kind === "sticker" && attachment.url.startsWith("emoji://")) {
      return {
        kind: "sticker",
        url: attachment.url.slice(0, 100),
        name: "Sticker",
        mimeType: "text/sticker",
        size: 0,
      };
    }

    const prefix = "/api/uploads/";
    if (
      !/^\/api\/uploads\/[a-zA-Z0-9._-]{1,200}$/.test(attachment.url) ||
      attachment.url.length > 500
    ) {
      throw httpError(400, "INVALID_ATTACHMENT", "The attachment URL is invalid");
    }
    const name = typeof attachment.name === "string" ? attachment.name.slice(0, 255) : "";
    const mimeType = typeof attachment.mimeType === "string"
      ? attachment.mimeType.slice(0, 100)
      : "";
    const size = attachment.size;
    if (!Number.isSafeInteger(size) || size < 0 || size > maxAttachmentSize) {
      throw httpError(400, "INVALID_ATTACHMENT", "The attachment size is invalid");
    }

    const hasCloudinaryFields = Boolean(
      attachment.storageProvider ||
      attachment.storageKey ||
      attachment.storageToken,
    );
    const normalized = {
      kind: attachment.kind,
      url: attachment.url,
      name,
      mimeType,
      size,
    };
    if (!hasCloudinaryFields) return normalized;

    const attachmentId = attachment.url.slice(prefix.length);
    const claims = verifyAttachmentToken(
      attachment.storageToken,
      {
        userId: String(userId),
        channelId: String(channelId),
        attachmentId,
        kind: attachment.kind,
        mimeType,
        size,
      },
      secret,
    );
    if (!claims || attachment.storageProvider !== "cloudinary") {
      throw httpError(400, "INVALID_ATTACHMENT_TOKEN", "The uploaded attachment could not be verified");
    }

    return {
      ...normalized,
      storageProvider: "cloudinary",
      storageKey: claims.storageKey,
      resourceType: claims.resourceType,
      format: claims.format,
    };
  });
}

export function publicAttachments(attachments = []) {
  return attachments.map(({ kind, url, name, mimeType, size }) => ({
    kind,
    url,
    name,
    mimeType,
    size,
  }));
}
