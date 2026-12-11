import { z } from "zod";

export const COMPLAINT_CATEGORY_VALUES = [
  "electrical",
  "plumbing",
  "it_network",
  "cleanliness",
  "furniture",
  "hvac",
  "safety_security",
  "hostel",
  "academic_infra",
  "other",
] as const;

export const COMPLAINT_PRIORITY_VALUES = [
  "low",
  "medium",
  "high",
  "critical",
] as const;

export const COMPLAINT_STATUS_VALUES = [
  "submitted",
  "under_review",
  "assigned",
  "accepted",
  "in_progress",
  "resolved",
  "verified",
  "closed",
  "rejected",
  "reopened",
] as const;

export const createComplaintSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, "Title must be at least 5 characters.")
    .max(200, "Title must be at most 200 characters."),
  description: z
    .string()
    .trim()
    .min(10, "Please provide at least 10 characters of detail.")
    .max(5000, "Description cannot exceed 5,000 characters."),
  category: z.enum(COMPLAINT_CATEGORY_VALUES, {
    message: "Select a valid complaint category.",
  }),
  priority: z.enum(COMPLAINT_PRIORITY_VALUES, {
    message: "Select a valid priority.",
  }),
  locationId: z.string().uuid("Select a valid campus location."),
});

export const addCommentSchema = z.object({
  complaintId: z.string().uuid(),
  body: z
    .string()
    .trim()
    .min(1, "Comment cannot be empty.")
    .max(3000, "Comment cannot exceed 3,000 characters."),
  isInternal: z.boolean().default(false),
});

export const reopenComplaintSchema = z.object({
  complaintId: z.string().uuid(),
  reason: z
    .string()
    .trim()
    .min(10, "Please explain why this complaint needs to be reopened (min 10 chars).")
    .max(1000),
});

export const feedbackSchema = z.object({
  complaintId: z.string().uuid(),
  rating: z.coerce
    .number()
    .int()
    .min(1, "Rating must be between 1 and 5.")
    .max(5, "Rating must be between 1 and 5."),
  comment: z
    .string()
    .trim()
    .max(2000, "Comment must be under 2,000 characters.")
    .optional(),
});

export const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const MAX_COMPLAINT_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_COMPLAINT_IMAGES = 4;
