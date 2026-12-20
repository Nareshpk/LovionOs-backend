import { Router } from "express";

import * as c from "./ot.controller";

import { validateBody, validateObjectIdParams, validateRoomStatus } from "./ot.validation";

import { requireAuth } from "../../middleware/auth.middleware";

const router = Router();

router.use(requireAuth);

// OT Rooms
router.post("/rooms", validateBody(["roomNumber", "roomName"]), c.createRoom);

router.get("/rooms", c.listRooms);

router.get("/rooms/:roomId", validateObjectIdParams("roomId"), c.getRoom);

router.patch("/rooms/:roomId", validateObjectIdParams("roomId"), c.updateRoom);

router.patch(
  "/rooms/:roomId/status",
  validateObjectIdParams("roomId"),
  validateRoomStatus,
  c.updateRoomStatus,
);

router.delete("/rooms/:roomId", validateObjectIdParams("roomId"), c.deactivateRoom);

export default router;
