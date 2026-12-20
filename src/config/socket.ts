import { Server as HttpServer } from "http";
import { Server, Socket } from "socket.io";
import jwt from "jsonwebtoken";

import SuperAdmin from "../modules/users/user.model";
import HospitalUser from "../modules/hospital-users/user.model";

interface SocketTokenPayload extends jwt.JwtPayload {
  sub: string;
  accountType: "SUPER_ADMIN" | "HOSPITAL";
  role: string;
  hospitalId?: string;
}

let io: Server | null = null;

/**
 * Initialize Socket.IO server.
 */
export function initializeSocket(server: HttpServer): Server {
  io = new Server(server, {
    cors: {
      origin: process.env.FRONTEND_URL || "http://localhost:3000",
      methods: ["GET", "POST", "PATCH"],
      credentials: true,
    },
  });

  /**
   * Socket authentication middleware.
   * Validate JWT and verify that the account is active.
   */
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;

      if (!token || typeof token !== "string") {
        return next(new Error("Authentication token missing."));
      }

      const secret = process.env.JWT_SECRET;

      if (!secret || secret.length < 32) {
        return next(new Error("Invalid JWT configuration."));
      }

      const decoded = jwt.verify(token, secret);

      if (typeof decoded === "string") {
        return next(new Error("Invalid authentication token."));
      }

      const payload = decoded as SocketTokenPayload;

      if (
        typeof payload.sub !== "string" ||
        typeof payload.role !== "string" ||
        !["SUPER_ADMIN", "HOSPITAL"].includes(payload.accountType)
      ) {
        return next(new Error("Invalid socket authentication payload."));
      }

      /**
       * SUPER ADMIN AUTHENTICATION
       */
      if (payload.accountType === "SUPER_ADMIN") {
        if (payload.role !== "SUPER_ADMIN") {
          return next(new Error("Invalid Super Admin token."));
        }

        const admin = await SuperAdmin.findById(payload.sub).select("_id role isActive");

        if (!admin || !admin.isActive || admin.role !== "SUPER_ADMIN") {
          return next(new Error("Super Admin not found or inactive."));
        }

        socket.data.userId = String(admin._id);
        socket.data.accountType = "SUPER_ADMIN";

        return next();
      }

      /**
       * HOSPITAL USER AUTHENTICATION
       */
      if (!payload.hospitalId || typeof payload.hospitalId !== "string") {
        return next(new Error("Hospital ID missing in token."));
      }

      const user = await HospitalUser.findOne({
        _id: payload.sub,
        hospitalId: payload.hospitalId,
      }).select("_id role hospitalId status");

      if (!user || user.status !== "ACTIVE") {
        return next(new Error("Hospital user not found or inactive."));
      }

      // Make sure the role in the token is still valid.
      if (user.role !== payload.role) {
        return next(new Error("User role has changed. Please log in again."));
      }

      socket.data.userId = String(user._id);
      socket.data.accountType = "HOSPITAL";
      socket.data.hospitalId = String(user.hospitalId);

      return next();
    } catch (error) {
      console.error("Socket authentication error:", error);

      return next(new Error("Socket authentication failed."));
    }
  });

  /**
   * Socket connection.
   * Join the correct notification room.
   */
  io.on("connection", (socket: Socket) => {
    const userId = socket.data.userId as string;
    const accountType = socket.data.accountType as string;

    const roomName =
      accountType === "SUPER_ADMIN" ? `SUPER_ADMIN:${userId}` : `HOSPITAL_USER:${userId}`;

    socket.join(roomName);

    console.log(`${accountType} socket connected:`, userId, "Room:", roomName);

    /**
     * Disconnect event.
     */
    socket.on("disconnect", (reason) => {
      console.log(`${accountType} socket disconnected:`, userId, "Reason:", reason);
    });
  });

  return io;
}

/**
 * Get initialized Socket.IO instance.
 */
export function getIO(): Server {
  if (!io) {
    throw new Error("Socket.IO is not initialized. Call initializeSocket(server) first.");
  }

  return io;
}
