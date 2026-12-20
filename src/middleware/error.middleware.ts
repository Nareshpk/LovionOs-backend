import { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { AuthError } from "../modules/auth/auth.service";
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({ message: "Validation failed", errors: err.flatten().fieldErrors });
    return;
  }
  if (err instanceof AuthError) {
    res.status(err.status).json({ message: err.message });
    return;
  }
  if (err?.type === "entity.parse.failed") {
    res.status(400).json({ message: "Invalid JSON" });
    return;
  }
  console.error(err);
  res.status(500).json({ message: "Internal server error" });
};
