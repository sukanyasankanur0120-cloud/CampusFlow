import { z } from "zod";

export const createClubSchema = z.object({
  name: z.string().trim().min(3).max(80),
  category: z.string().trim().min(2).max(40).default("Technical"),
  description: z.string().trim().max(400).default(""),
});

export const createEventSchema = z.object({
  clubId: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(4).max(140),
  description: z.string().trim().max(1500).default(""),
  locationId: z.string().uuid().optional().nullable(),
  venueText: z.string().trim().max(120).default(""),
  startsAt: z.string().datetime({ offset: true }).or(z.string().min(10)),
  endsAt: z.string().datetime({ offset: true }).or(z.string().min(10)),
  capacity: z.coerce.number().int().min(1).max(5000),
  status: z.enum(["draft", "published"]).default("published"),
});

export const checkInAttendeeSchema = z.object({
  eventId: z.string().uuid(),
  qrPayload: z.string().trim().min(8, "Invalid QR code payload."),
});
