import type { Server, Socket } from "socket.io";

import type {
  ClientToServerEvents,
  ServerToClientEvents,
  CreateRoomCallback,
  JoinRoomCallback,
  LeaveRoomCallback,
  JoinRoomRequest,
  RoomState,
} from "@monomane/shared";

import { roomService, RoomService } from "../services/RoomService.js";

export class RoomSocket {
  constructor(
    private readonly socket: Socket<
      ClientToServerEvents,
      ServerToClientEvents
    >,
    private readonly io: Server<
      ClientToServerEvents,
      ServerToClientEvents
    >,
    private readonly service: RoomService = roomService
  ) {}

  // イベントを登録する
  register(): void {
    this.socket.on("room:create", this.receiveCreateRoom);
    this.socket.on("room:join", this.receiveJoinRoom);
    this.socket.on("room:leave", this.receiveLeaveRoom);
    this.socket.on("disconnect", this.receiveDisconnect);
  }

  // 部屋作成イベント
  private receiveCreateRoom = async (
    cb: CreateRoomCallback
  ): Promise<void> => {
    if (typeof cb !== "function") return;

    try {
      const result = this.service.generateRoom(this.socket.id);

      if (result.success) {
        await this.socket.join(result.roomCode);
      }

      cb(result);
    } catch {
      cb({
        success: false,
        error: "ROOM_CREATE_FAILED",
      });
    }
  };

  // 部屋参加イベント
  private receiveJoinRoom = async (
    data: JoinRoomRequest,
    cb: JoinRoomCallback
  ): Promise<void> => {
    if (typeof cb !== "function") return;

    try {
      const result = this.service.joinRoom(data, this.socket.id);

      if (!result.success) {
        cb(result);
        return;
      }

      await this.socket.join(result.roomCode);

      cb(result);

      this.broadcastRoomUpdated({
        roomCode: result.roomCode,
        playerCount: result.playerCount,
      });
    } catch {
      cb({
        success: false,
        error: "INTERNAL_ERROR",
      });
    }
  };

  // 部屋退出イベント
  private receiveLeaveRoom = async (
    cb: LeaveRoomCallback
  ): Promise<void> => {
    if (typeof cb !== "function") return;

    try {
      const result = this.service.leaveRoom(this.socket.id);

      if (result.roomCode !== null) {
        await this.socket.leave(result.roomCode);
      }

      cb({ success: true });

      if (result.remaining !== null) {
        this.broadcastRoomUpdated(result.remaining);
      }
    } catch {
      cb({
        success: false,
        error: "INTERNAL_ERROR",
      });
    }
  };

  // 切断イベント
  private receiveDisconnect = (): void => {
    const result = this.service.disconnectPlayer(this.socket.id);

    if (result.remaining !== null) {
      this.broadcastRoomUpdated(result.remaining);
    }
  };

  // 部屋の参加人数変更を通知する
  private broadcastRoomUpdated(state: RoomState): void {
    this.io.to(state.roomCode).emit("room:updated", state);
  }
}
