import type { Server, Socket } from "socket.io";
import type {
  ClientToServerEvents, ServerToClientEvents, CreateRoomCallback,
  JoinRoomRequest, JoinRoomCallback, LeaveRoomCallback, RoomState,
  CreateRoomResponse, JoinRoomResponse,
} from "../../../shared/types.js";
import { roomService, type LeaveResult } from "../services/RoomService.js";

export class RoomSocket {
  private readonly service = roomService;

  constructor(
    private readonly socket: Socket<ClientToServerEvents, ServerToClientEvents>,
    private readonly io: Server<ClientToServerEvents, ServerToClientEvents>,
  ) {}

  register(): void {
    this.socket.on("room:create", this.receiveCreateRoom);
    this.socket.on("room:join", this.receiveJoinRoom);
    this.socket.on("room:leave", this.receiveLeaveRoom);
    this.socket.on("disconnect", this.receiveDisconnect);
  }

  private receiveCreateRoom = async (reply: CreateRoomCallback): Promise<void> => {
    if (typeof reply !== "function") return;
    let result: CreateRoomResponse;
    try {
      result = this.service.generateRoom(this.socket.id);
      if (result.success) await this.socket.join(result.roomCode);
    } catch {
      result = { success: false, error: "ROOM_CREATE_FAILED" };
    }
    reply(result);
  };

  private receiveJoinRoom = async (
    data: JoinRoomRequest, reply: JoinRoomCallback,
  ): Promise<void> => {
    if (typeof reply !== "function") return;
    let result: JoinRoomResponse;
    try {
      result = this.service.joinRoom(data, this.socket.id);
      if (result.success) await this.socket.join(result.roomCode);
    } catch {
      result = { success: false, error: "INTERNAL_ERROR" };
    }
    // 要求者への応答を先に送り、成功時のみ対象の部屋へ通知する。
    reply(result);
    if (result.success) {
      this.broadcastRoomUpdated({
        roomCode: result.roomCode,
        playerCount: result.playerCount,
        player1Ready: result.player1Ready,
        player2Ready: result.player2Ready,
        phase: result.phase,
        gameId: result.gameId,
        peerSessionId: result.peerSessionId,
      });
    }
  };

  private receiveLeaveRoom = async (reply: LeaveRoomCallback): Promise<void> => {
    if (typeof reply !== "function") return;
    let result: LeaveResult;
    try {
      result = this.service.leaveRoom(this.socket.id);
      if (result.roomCode !== null) await this.socket.leave(result.roomCode);
    } catch {
      reply({ success: false, error: "INTERNAL_ERROR" });
      return;
    }
    reply({ success: true });
    if (result.remaining !== null) this.broadcastRoomUpdated(result.remaining);
  };

  private receiveDisconnect = (): void => {
    // Socket.IO 側では disconnect 時に通信グループから自動退出済み。
    try {
      const result = this.service.disconnectPlayer(this.socket.id);
      if (result.remaining !== null) this.broadcastRoomUpdated(result.remaining);
    } catch (error) {
      // 切断には応答先が存在しない。
      console.error("Room cleanup failed:", error);
    }
  };

  private broadcastRoomUpdated(state: RoomState): void {
    this.io.to(state.roomCode).emit("room:updated", state);
  }
}
