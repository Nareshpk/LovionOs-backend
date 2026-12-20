import { Router } from "express";
import * as RoomController from "./room.controller";
import { requireAuth } from "../../middleware/auth.middleware";

const router = Router();

router.use(requireAuth);

router.post("/", RoomController.createRoom);
router.get("/", RoomController.getRooms);
router.get("/:id", RoomController.getRoomById);
router.put("/:id", RoomController.updateRoom);
router.delete("/:id", RoomController.deleteRoom);

export default router;
