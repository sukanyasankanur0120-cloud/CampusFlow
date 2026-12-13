import crypto from "node:crypto";
import type { CampusIdTokenPayload } from "@/modules/digital-id/types";
import type { UserRole } from "@/types/domain";

export const CAMPUS_ID_TTL_SECONDS = 300; // 5-minute short-lived verifiable token

function resolveSigningSecret(explicitSecret?: string): string {
  if (explicitSecret && explicitSecret.length >= 16) return explicitSecret;
  const envSecret = process.env.APP_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) return envSecret;

  // Safe deterministic dev fallback derived from server-only key if APP_SECRET is not yet configured
  const fallbackSeed = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "campusflow-dev-fallback-secret-change-me";
  return crypto.createHash("sha256").update(`campusflow-id:${fallbackSeed}`).digest("hex");
}

export function signCampusIdToken(
  input: { userId: string; role: UserRole; ttlSeconds?: number; nowMs?: number },
  explicitSecret?: string
): { token: string; expiresAt: string } {
  const nowSec = Math.floor((input.nowMs ?? Date.now()) / 1000);
  const ttl = input.ttlSeconds ?? CAMPUS_ID_TTL_SECONDS;
  const payload: CampusIdTokenPayload = {
    uid: input.userId,
    role: input.role,
    iat: nowSec,
    exp: nowSec + ttl,
    v: 1,
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const secret = resolveSigningSecret(explicitSecret);
  const sig = crypto
    .createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");

  return {
    token: `cfid1.${encodedPayload}.${sig}`,
    expiresAt: new Date(payload.exp * 1000).toISOString(),
  };
}

export function verifyCampusIdToken(
  rawToken: string,
  options?: { nowMs?: number; explicitSecret?: string }
):
  | { valid: true; payload: CampusIdTokenPayload }
  | { valid: false; reason: string } {
  const trimmed = rawToken.trim();
  const parts = trimmed.split(".");
  if (parts.length !== 3 || parts[0] !== "cfid1") {
    return { valid: false, reason: "Unrecognized Digital Campus ID token format." };
  }

  const encodedPayload = parts[1] ?? "";
  const providedSig = parts[2] ?? "";
  if (!encodedPayload || !providedSig) {
    return { valid: false, reason: "Malformed Digital Campus ID token." };
  }

  const secret = resolveSigningSecret(options?.explicitSecret);
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");

  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return { valid: false, reason: "Invalid Digital Campus ID signature." };
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as Partial<CampusIdTokenPayload>;

    if (
      parsed.v !== 1 ||
      typeof parsed.uid !== "string" ||
      typeof parsed.role !== "string" ||
      typeof parsed.exp !== "number" ||
      typeof parsed.iat !== "number"
    ) {
      return { valid: false, reason: "Corrupted Digital Campus ID payload." };
    }

    const nowSec = Math.floor((options?.nowMs ?? Date.now()) / 1000);
    if (nowSec > parsed.exp) {
      return {
        valid: false,
        reason: "Digital Campus ID QR has expired. Ask the holder to refresh their ID.",
      };
    }

    return { valid: true, payload: parsed as CampusIdTokenPayload };
  } catch {
    return { valid: false, reason: "Could not decode Digital Campus ID payload." };
  }
}
