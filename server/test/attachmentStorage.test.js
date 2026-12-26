import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAttachments, publicAttachments } from "../src/services/attachmentService.js";
import {
  signAttachmentToken,
  verifyAttachmentToken,
} from "../src/services/attachmentToken.js";
import {
  cloudinaryResourceType,
  cloudinaryUploadFailure,
} from "../src/services/cloudinaryService.js";

const secret = "test-only-attachment-signing-secret";
const claims = {
  userId: "user-1",
  channelId: "channel-1",
  attachmentId: "9b65a551-f8af-487a-8e7e-3b8df0f8e051",
  kind: "image",
  mimeType: "image/png",
  size: 256,
  storageKey: "collabspace/channels/channel-1/image",
  resourceType: "image",
  format: "png",
};

function cloudAttachment(storageToken = signAttachmentToken(claims, secret)) {
  return {
    kind: claims.kind,
    url: `/api/uploads/${claims.attachmentId}`,
    name: "drawing.png",
    mimeType: claims.mimeType,
    size: claims.size,
    storageProvider: "cloudinary",
    storageToken,
  };
}

test("attachment tokens are bound to their claims and expire", () => {
  const token = signAttachmentToken(claims, secret, 1000);
  assert.ok(verifyAttachmentToken(token, { channelId: claims.channelId }, secret, 1001));
  assert.equal(verifyAttachmentToken(token, { channelId: "other-channel" }, secret, 1001), null);
  assert.equal(verifyAttachmentToken(token, {}, secret, 901_001), null);
  assert.equal(verifyAttachmentToken(`${token}x`, {}, secret, 1001), null);
});

test("local attachments remain valid and media types map to Cloudinary resource types", async () => {
  const attachment = {
    kind: "image",
    url: "/api/uploads/123-image.png",
    name: "image.png",
    mimeType: "image/png",
    size: 64,
  };
  assert.deepEqual(
    await normalizeAttachments([attachment], {
      userId: claims.userId,
      channelId: claims.channelId,
      secret,
    }),
    [attachment],
  );
  assert.equal(cloudinaryResourceType("image/png"), "image");
  assert.equal(cloudinaryResourceType("audio/webm"), "video");
  assert.equal(cloudinaryResourceType("video/mp4"), "video");
  assert.equal(cloudinaryResourceType("application/pdf"), "raw");
});

test("Cloudinary upload failures return actionable authentication and permission errors", () => {
  assert.deepEqual(cloudinaryUploadFailure({ http_code: 401 }), {
    code: "CLOUDINARY_AUTH_FAILED",
    message: "Media storage rejected its server credentials. Ask the administrator to verify Cloudinary settings.",
  });
  assert.deepEqual(cloudinaryUploadFailure({ http_code: 403 }), {
    code: "CLOUDINARY_PERMISSION_DENIED",
    message: "Cloudinary denied this upload. Enable Create permission for the server API key.",
  });
  assert.equal(cloudinaryUploadFailure({ http_code: 500 }), null);
});

test("Cloudinary attachment normalization persists only signed storage metadata", async () => {
  const [attachment] = await normalizeAttachments([cloudAttachment()], {
    userId: claims.userId,
    channelId: claims.channelId,
    secret,
  });

  assert.equal(attachment.storageProvider, "cloudinary");
  assert.equal(attachment.storageKey, claims.storageKey);
  assert.equal(attachment.resourceType, claims.resourceType);
  assert.equal("storageToken" in attachment, false);
  assert.deepEqual(publicAttachments([attachment]), [{
    kind: "image",
    url: `/api/uploads/${claims.attachmentId}`,
    name: "drawing.png",
    mimeType: "image/png",
    size: 256,
  }]);
});

test("Cloudinary attachment tokens cannot be replayed by another user or channel", async () => {
  await assert.rejects(
    normalizeAttachments([cloudAttachment()], {
      userId: claims.userId,
      channelId: "other-channel",
      secret,
    }),
    { code: "INVALID_ATTACHMENT_TOKEN" },
  );
  await assert.rejects(
    normalizeAttachments([cloudAttachment()], {
      userId: "other-user",
      channelId: claims.channelId,
      secret,
    }),
    { code: "INVALID_ATTACHMENT_TOKEN" },
  );
});
