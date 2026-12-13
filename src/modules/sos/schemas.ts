import { z } from "zod";

export const triggerSosSchema = z.object({
  buildingLabel: z.string().trim().min(2).max(160).default("Campus Location"),
  lat: z.number().min(-90).max(90).optional().nullable(),
  lng: z.number().min(-180).max(180).optional().nullable(),
  message: z.string().trim().max(400).default(""),
});

export const updateSosStatusSchema = z.object({
  sosEventId: z.string().uuid(),
  status: z.enum(["acknowledged", "responding", "resolved", "cancelled", "false_alarm"]),
  note: z.string().trim().max(400).optional(),
});

export const updateSosLiveLocationSchema = z.object({
  sosEventId: z.string().uuid(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
