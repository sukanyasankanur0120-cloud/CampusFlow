import { z } from "zod";

export const createBookingSchema = z.object({
  resourceId: z.string().uuid("Select a valid room or lab."),
  title: z.string().trim().min(3).max(120),
  purpose: z.string().trim().max(500).default(""),
  startsAt: z.string().min(10),
  endsAt: z.string().min(10),
  repeatWeeks: z.coerce.number().int().min(1).max(12).default(1),
});

export const reviewBookingSchema = z.object({
  bookingId: z.string().uuid(),
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().trim().max(300).optional(),
});

export const importTimetableCsvSchema = z.object({
  csvText: z.string().trim().min(5).max(100_000),
});
