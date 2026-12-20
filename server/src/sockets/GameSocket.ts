
import type { Server } from "socket.io";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  GameStarted,
} from "@monomane/shared";

export class GameSocket {
  constructor(
    private readonly io: Server<
      ClientToServerEvents,
      ServerToClientEvents
    >
  ) {}

  // ゲーム開始を部屋全体に通知する
  broadcastGameStarted(game: GameStarted): void {
    this.io.to(game.roomCode).emit("game:started", game);
  }
}
