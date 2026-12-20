import "dotenv/config";
import http from "http";

import app from "./app";
import { connectDB } from "./config/db";
import { initializeSocket } from "./config/socket";

async function startServer() {
  try {
    await connectDB();

    const server = http.createServer(app);

    initializeSocket(server);

    const PORT = Number(process.env.PORT || 5000);

    server.listen(PORT, () => {
      console.log(`Backend running on http://localhost:${PORT}`);
      console.log(`Socket.IO running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Server startup error:", error);
    process.exit(1);
  }
}

startServer();
