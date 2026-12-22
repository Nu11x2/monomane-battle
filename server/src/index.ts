import { WebRTCSocket } from "./sockets/WebRTCSocket.js";
import { createServer } from "node:http";
import { Server } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "../../shared/types.js";
import { RoomSocket } from "./sockets/RoomSocket.js";

const port = Number(process.env.PORT ?? "3000");
const clientOrigin = process.env.CLIENT_ORIGIN ?? "http://localhost:5173";

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535");
}

const httpServer = createServer();
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: { origin: clientOrigin },
});

io.on("connection", (socket) => {
  const roomSocket = new RoomSocket(socket, io);
  roomSocket.register();

  const webRTCSocket = new WebRTCSocket(socket, io);
  webRTCSocket.register();
});

httpServer.listen(port, () => {
  console.log(`Socket.IO server listening on port ${port}`);
});
