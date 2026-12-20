import { z } from "zod";

export const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(100),

    email: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((v) => v.toLowerCase()),

    phone: z
      .string()
      .trim()
      .regex(/^[0-9+() -]{8,20}$/)
      .optional(),

    password: z.string().min(6, "Password must contain at least 6 characters"),
  })
  .strict();

/* -----------------------------------------
   LOGIN VALIDATION
------------------------------------------ */

export const loginSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email("Enter a valid email address")
      .max(254)
      .transform((value) => value.toLowerCase()),

    password: z.string().min(1, "Password is required").max(72),
  })
  .strict();

/* -----------------------------------------
   TYPES
------------------------------------------ */

export type RegisterInput = z.infer<typeof registerSchema>;

export type LoginInput = z.infer<typeof loginSchema>;
