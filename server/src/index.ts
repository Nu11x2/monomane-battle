import { createServer } from "node:http";
import { existsSync } from "node:fs";


import { Server } from "socket.io";

import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@monomane/shared";

import { RoomSocket } from "./sockets/RoomSocket.js";
import { GameSocket } from "./sockets/GameSocket.js";
import { WebRTCSocket } from "./sockets/WebRTCSocket.js";

// server/.env が存在する場合は読み込む
if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

// ポート番号
const PORT = Number(process.env.PORT ?? 3000);

// 接続を許可するクライアントのURL
const CLIENT_ORIGIN =
  process.env.CLIENT_ORIGIN ?? "http://localhost:5173";

// HTTPサーバーを作成する
const httpServer = createServer();

// Socket.IOサーバーを作成する
const io = new Server<
  ClientToServerEvents,
  ServerToClientEvents
>(httpServer, {
  cors: {
    origin: CLIENT_ORIGIN,
    methods: ["GET", "POST"],
  },
});

// GameSocketを作成する
const gameSocket = new GameSocket(io);

// クライアントが接続したときの処理
io.on("connection", (socket) => {
  console.log(`クライアントが接続しました: ${socket.id}`);

  // 接続ごとにRoomSocketを作成する
  const roomSocket = new RoomSocket(socket, io, gameSocket);
  // 通信イベントを登録する
  roomSocket.register();
  // 接続ごとにWebRTCSocketを作成する
  const webRTCSocket = new WebRTCSocket(socket, io);
  // WebRTC通信イベントを登録する
  webRTCSocket.register();

  // クライアントが切断したとき
  socket.on("disconnect", (reason) => {
    console.log(`クライアントが切断しました: ${reason}`);
  });
});

// サーバーを起動する
httpServer.listen(PORT, () => {
  console.log(`サーバーが起動しました: http://localhost:${PORT}`);
});
