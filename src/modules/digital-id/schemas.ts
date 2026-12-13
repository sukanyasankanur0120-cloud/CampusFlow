import { z } from "zod";

export const verifyCampusIdSchema = z.object({
  token: z
    .string()
    .trim()
    .min(20, "Invalid Campus ID token.")
    .max(600, "Token is too long."),
});
