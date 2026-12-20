import { Request, Response } from "express";
import * as service from "./ot.service";

type AuthReq = Request & {
  authUser?: { id?: string; _id?: string };
  user?: { id?: string; _id?: string };
};

const getUserId = (req: AuthReq) =>
  req.authUser?.id || req.authUser?._id || req.user?.id || req.user?._id;

async function execute(req: AuthReq, res: Response, action: (actor: any) => Promise<any>) {
  try {
    const id = getUserId(req);

    if (!id) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const actor = await service.getOTActor(id);
    const data = await action(actor);

    return res.json({
      success: true,
      data,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Something went wrong";

    const status = /not found/i.test(message)
      ? 404
      : /already|not available|cannot|occupied/i.test(message)
        ? 409
        : /unauthorized/i.test(message)
          ? 401
          : 400;

    return res.status(status).json({
      success: false,
      message,
    });
  }
}

export const createRoom = (req: AuthReq, res: Response) =>
  execute(req, res, (actor) => service.createRoom(actor, req.body));

export const listRooms = (req: AuthReq, res: Response) =>
  execute(req, res, (actor) => service.listRooms(actor, req.query));

export const getRoom = (req: AuthReq, res: Response) =>
  execute(req, res, (actor) => service.getRoom(actor, req.params.roomId));

export const updateRoom = (req: AuthReq, res: Response) =>
  execute(req, res, (actor) => service.updateRoom(actor, req.params.roomId, req.body));

export const updateRoomStatus = (req: AuthReq, res: Response) =>
  execute(req, res, (actor) => service.updateRoomStatus(actor, req.params.roomId, req.body.status));

export const deactivateRoom = (req: AuthReq, res: Response) =>
  execute(req, res, (actor) => service.deactivateRoom(actor, req.params.roomId));
