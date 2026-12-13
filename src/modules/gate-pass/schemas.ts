import { z } from "zod";

export const submitPermissionRequestSchema = z.object({
  requestTypeId: z.string().uuid("Choose a valid request type."),
  reason: z.string().trim().min(5, "Provide a clear reason (min 5 characters).").max(800),
  startsAt: z.string().min(10),
  endsAt: z.string().min(10),
});

export const actOnStepSchema = z.object({
  requestId: z.string().uuid(),
  decision: z.enum(["approved", "rejected"]),
  comment: z.string().trim().max(400).optional(),
});

export const scanGateSchema = z.object({
  qrPayload: z.string().trim().min(10, "Invalid QR code."),
  direction: z.enum(["exit", "entry"]),
});
