import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid campus email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const signupSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(120, "Full name must be at most 120 characters."),
    email: z.string().trim().email("Enter a valid campus email address."),
    requestedRole: z.enum(["student", "faculty"], {
      message: "Choose Student or Faculty.",
    }),
    rollOrEmployeeId: z
      .string()
      .trim()
      .min(3, "Enter your roll number or employee ID.")
      .max(40, "ID is too long."),
    departmentId: z.string().trim().optional(),
    phone: z
      .string()
      .trim()
      .refine(
        (val) => val.length === 0 || (val.length >= 7 && val.length <= 20),
        "Phone number must be between 7 and 20 characters."
      )
      .optional(),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(72, "Password must be at most 72 characters."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export type SignupInput = z.infer<typeof signupSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Enter a valid campus email address."),
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "New password must be at least 8 characters.")
      .max(72, "Password must be at most 72 characters."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
