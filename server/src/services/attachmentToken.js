import { createHmac, timingSafeEqual } from "node:crypto";

const ATTACHMENT_TOKEN_TTL_MS = 15 * 60 * 1000;

export function signAttachmentToken(claims, secret, now = Date.now()) {
  if (!secret) throw new Error("Attachment signing secret is required");
  const encodedPayload = Buffer.from(JSON.stringify({
    ...claims,
    purpose: "cloudinary-attachment",
    expiresAt: now + ATTACHMENT_TOKEN_TTL_MS,
  })).toString("base64url");
  const signature = createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");
  return `${encodedPayload}.${signature}`;
}

export function verifyAttachmentToken(token, expectedClaims, secret, now = Date.now()) {
  if (typeof token !== "string" || token.length > 4096 || !secret) return null;
  const [encodedPayload, suppliedSignature, extra] = token.split(".");
  if (!encodedPayload || !suppliedSignature || extra !== undefined) return null;

  const expectedSignature = Buffer.from(
    createHmac("sha256", secret).update(encodedPayload).digest("base64url"),
    "base64url",
  );
  const actualSignature = Buffer.from(suppliedSignature, "base64url");
  if (
    expectedSignature.length !== actualSignature.length ||
    !timingSafeEqual(expectedSignature, actualSignature)
  ) {
    return null;
  }

  try {
    const claims = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
    if (
      claims.purpose !== "cloudinary-attachment" ||
      !Number.isFinite(claims.expiresAt) ||
      claims.expiresAt <= now ||
      !Object.entries(expectedClaims).every(([key, value]) => claims[key] === value)
    ) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}
