"use server";

import QRCode from "qrcode";
import { requireAuth } from "@/server/auth/guards";
import { signCampusIdToken } from "@/modules/digital-id/lib/token";

export async function refreshDigitalIdAction() {
  const ctx = await requireAuth();
  if (!ctx.profile.is_active || ctx.profile.approval_status !== "approved") {
    return { ok: false as const, error: "Only active approved accounts have a live Digital Campus ID." };
  }

  const { token, expiresAt } = signCampusIdToken({
    userId: ctx.userId,
    role: ctx.profile.role,
  });

  const qrDataUrl = await QRCode.toDataURL(token, {
    width: 280,
    margin: 2,
    color: { dark: "#101828", light: "#FFFFFF" },
  });

  return {
    ok: true as const,
    token,
    expiresAt,
    qrDataUrl,
  };
}
