import { Response, NextFunction } from "express";
import { AuthRequest } from "../../middleware/auth.middleware";
import * as insuranceService from "./insurance.service";

const actorFrom = (req: AuthRequest) => {
  const ownerId = req.authUser?.id;
  if (!ownerId) throw new Error("Unauthorized");
  return { ownerId };
};

const run = (handler: (req: AuthRequest) => Promise<unknown>) =>
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const data = await handler(req);
      return res.status(200).json({ success: true, ...(data as object) });
    } catch (error) {
      next(error);
    }
  };

export const getInsuranceSummary = run(async (req) => ({
  data: await insuranceService.getInsuranceSummary(actorFrom(req)),
}));

export const listProviders = run(async (req) => ({
  ...(await insuranceService.listProviders(actorFrom(req), req.query as Record<string, unknown>)),
}));

export const createProvider = run(async (req) => ({
  message: "Insurance provider created successfully",
  data: await insuranceService.createProvider(actorFrom(req), req.body),
}));

export const getProvider = run(async (req) => ({
  data: await insuranceService.getProvider(actorFrom(req), req.params.id),
}));

export const updateProvider = run(async (req) => ({
  message: "Insurance provider updated successfully",
  data: await insuranceService.updateProvider(actorFrom(req), req.params.id, req.body),
}));

export const deleteProvider = run(async (req) => ({
  message: "Insurance provider deleted successfully",
  data: await insuranceService.deleteProvider(actorFrom(req), req.params.id),
}));

export const listPolicies = run(async (req) => ({
  ...(await insuranceService.listPolicies(actorFrom(req), req.query as Record<string, unknown>)),
}));

export const createPolicy = run(async (req) => ({
  message: "Patient insurance policy created successfully",
  data: await insuranceService.createPolicy(actorFrom(req), req.body),
}));

export const getPolicy = run(async (req) => ({
  data: await insuranceService.getPolicy(actorFrom(req), req.params.id),
}));

export const updatePolicy = run(async (req) => ({
  message: "Patient insurance policy updated successfully",
  data: await insuranceService.updatePolicy(actorFrom(req), req.params.id, req.body),
}));

export const deletePolicy = run(async (req) => ({
  message: "Patient insurance policy deleted successfully",
  data: await insuranceService.deletePolicy(actorFrom(req), req.params.id),
}));

export const listClaims = run(async (req) => ({
  ...(await insuranceService.listClaims(actorFrom(req), req.query as Record<string, unknown>)),
}));

export const createClaim = run(async (req) => ({
  message: "Insurance claim created successfully",
  data: await insuranceService.createClaim(actorFrom(req), req.body),
}));

export const getClaim = run(async (req) => ({
  data: await insuranceService.getClaim(actorFrom(req), req.params.id),
}));

export const updateClaimStatus = run(async (req) => ({
  message: "Insurance claim status updated successfully",
  data: await insuranceService.updateClaimStatus(actorFrom(req), req.params.id, req.body),
}));
