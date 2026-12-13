import "server-only";

import crypto from "node:crypto";
import type { GatePassTokenPayload } from "../types";

function getSigningSecret(): string {
  const secret = process.env.APP_SECRET?.trim();
  if (secret && secret.length >= 16) return secret;
  const fallback = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "campusflow-dev-fallback-secret";
  return crypto.createHash("sha256").update(`gatepass:${fallback}`).digest("hex");
}

function hmacSign(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function signGatePassToken(params: {
  requestId: string;
  userId: string;
  startsAtIso: string;
  endsAtIso: string;
}): string {
  const payload: GatePassTokenPayload = {
    rid: params.requestId,
    uid: params.userId,
    nbf: Math.floor(new Date(params.startsAtIso).getTime() / 1000),
    exp: Math.floor(new Date(params.endsAtIso).getTime() / 1000),
    v: 1,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = hmacSign(payloadB64);
  return `cfgp1.${payloadB64}.${sig}`;
}

export function verifyGatePassToken(
  token: string,
  nowMs: number = Date.now()
):
  | { valid: true; payload: GatePassTokenPayload }
  | { valid: false; reason: string } {
  const parts = token.trim().split(".");
  if (parts.length !== 3 || parts[0] !== "cfgp1") {
    return { valid: false, reason: "Unrecognized gate pass QR format." };
  }
  const [, payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) {
    return { valid: false, reason: "Malformed gate pass token." };
  }

  const expectedSig = hmacSign(payloadB64);
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: "Invalid gate pass signature." };
  }

  let parsed: GatePassTokenPayload;
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as GatePassTokenPayload;
  } catch {
    return { valid: false, reason: "Corrupted gate pass payload." };
  }

  const nowSec = Math.floor(nowMs / 1000);
  if (nowSec < parsed.nbf) {
    return { valid: false, reason: "Gate pass is not active yet (before approved start time)." };
  }
  if (nowSec > parsed.exp) {
    return { valid: false, reason: "Gate pass has expired (past approved return window)." };
  }

  return { valid: true, payload: parsed };
}
