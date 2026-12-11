"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/server/auth/guards";
import { ALLOWED_IMAGE_MIMES } from "@/features/complaints/schemas";

const profileUpdateSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120),
  phone: z
    .string()
    .trim()
    .refine(
      (v) => v.length === 0 || (v.length >= 7 && v.length <= 20),
      "Phone must be 7–20 characters."
    )
    .optional(),
});

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(6, "Enter your current password."),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters.")
      .max(72),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "New passwords do not match.",
  });

export async function updateProfileAction(input: {
  fullName: string;
  phone?: string;
}) {
  const ctx = await requireAuth();
  const parsed = profileUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid profile details.",
    };
  }

  const supabase = await createClient();
  // Only non-privileged columns; RLS + trigger block role/approval_status mutations
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      phone: parsed.data.phone || null,
    })
    .eq("id", ctx.userId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/profile");
  revalidatePath(`/${ctx.profile.role}`);
  return { ok: true };
}

export async function uploadAvatarAction(formData: FormData) {
  const ctx = await requireAuth();
  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "Choose an image file to upload." };
  }

  const allowedExts = new Set(["jpg", "jpeg", "png", "webp"]);
  const parts = file.name.toLowerCase().split(".");
  const extOk = parts.length < 2 || allowedExts.has(parts[parts.length - 1] ?? "");
  if (!ALLOWED_IMAGE_MIMES.has(file.type) || !extOk) {
    return { ok: false, error: "Avatar must be JPEG, PNG, or WebP." };
  }
  if (file.size > 2 * 1024 * 1024) {
    return { ok: false, error: "Avatar image must be under 2 MB." };
  }

  const ext =
    file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${ctx.userId}/avatar-${Date.now()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const supabase = await createClient();
  const { error: uploadErr } = await supabase.storage
    .from("avatars")
    .upload(path, buffer, { contentType: file.type, upsert: true });

  if (uploadErr) {
    return { ok: false, error: uploadErr.message };
  }

  const { data: pub } = supabase.storage.from("avatars").getPublicUrl(path);

  const { error: updErr } = await supabase
    .from("profiles")
    .update({ avatar_url: pub.publicUrl })
    .eq("id", ctx.userId);

  if (updErr) {
    return { ok: false, error: updErr.message };
  }

  revalidatePath("/profile");
  revalidatePath(`/${ctx.profile.role}`);
  return { ok: true, avatarUrl: pub.publicUrl };
}

export async function changePasswordAction(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}) {
  const ctx = await requireAuth();
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check password fields.",
    };
  }

  const supabase = await createClient();
  // Verify current password first
  const { error: verifyErr } = await supabase.auth.signInWithPassword({
    email: ctx.email,
    password: parsed.data.currentPassword,
  });

  if (verifyErr) {
    return { ok: false, error: "Current password is incorrect." };
  }

  const { error: updErr } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });

  if (updErr) {
    return { ok: false, error: updErr.message };
  }

  return { ok: true };
}
