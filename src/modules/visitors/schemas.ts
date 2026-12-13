import { z } from "zod";

export const registerVisitorSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(7).max(20),
  purpose: z.string().trim().min(3).max(240),
  hostId: z.string().uuid().optional(),
  vehicleNumber: z.string().trim().max(24).optional(),
  expectedStart: z.string().min(10),
  expectedEnd: z.string().min(10),
  passType: z.enum(["pre_registered", "walk_in"]).default("pre_registered"),
});

export const toggleBlacklistSchema = z.object({
  visitorId: z.string().uuid(),
  blacklisted: z.boolean(),
  reason: z.string().trim().max(300).optional(),
});
