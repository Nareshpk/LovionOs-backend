import { Request, Response, NextFunction } from "express";

import { registerSchema, loginSchema } from "./auth.validation";

import { registerSuperAdmin, loginUser } from "./auth.service";

/* -----------------------------------------
   REGISTER FIRST SUPER ADMIN
------------------------------------------ */

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const input = registerSchema.parse(req.body);

    const result = await registerSuperAdmin(input);

    res.status(201).json({
      success: true,
      message: "Super Admin created successfully",
      ...result,
    });
  } catch (error) {
    next(error);
  }
}

/* -----------------------------------------
   LOGIN SUPER ADMIN / HOSPITAL USER
------------------------------------------ */

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const input = loginSchema.parse(req.body);

    const result = await loginUser(input);

    res.status(200).json({
      success: true,
      message: "Login successful",
      ...result,
    });
  } catch (error) {
    next(error);
  }
}
