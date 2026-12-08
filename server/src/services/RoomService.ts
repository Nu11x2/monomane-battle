import { randomInt } from "node:crypto";
import type {
  Room, RoomState, CreateRoomResponse, JoinRoomResponse,
} from "../../../shared/types.js";
import { roomRepository } from "../repositories/RoomRepository.js";

// サーバー内部でのみ使用する退出結果。
export type LeaveResult = {
  roomCode: string | null;
  remaining: RoomState | null;
};

export class RoomService {
  private readonly repository = roomRepository;

  generateRoom(socketId: string): CreateRoomResponse {
    const existing = this.repository.findBySocketId(socketId);
    if (existing) {
      return { success: true, ...this.getRoomState(existing) };
    }

    try {
      const roomCode = this.generateRoomCode();
      const room: Room = { roomCode, players: [{ id: socketId }] };
      this.repository.save(room);
      return { success: true, ...this.getRoomState(room) };
    } catch {
      return { success: false, error: "ROOM_CREATE_FAILED" };
    }
  }

  private generateRoomCode(): string {
    if (this.repository.size() >= 1000000) {
      throw new Error("ROOM_CREATE_FAILED");
    }
    let code: string;
    do {
      code = randomInt(0, 1000000).toString().padStart(6, "0");
    } while (this.repository.exists(code));
    return code;
  }

  joinRoom(data: unknown, socketId: string): JoinRoomResponse {
    // 型定義だけでは実際の通信データを保証できないため、実行時に検証する。
    if (typeof data !== "object" || data === null || Array.isArray(data)
      || !("roomCode" in data) || typeof data.roomCode !== "string"
      || !/^\d{6}$/.test(data.roomCode)) {
      return { success: false, error: "INVALID_ROOM_CODE" };
    }
    const roomCode = data.roomCode;

    const existing = this.repository.findBySocketId(socketId);
    if (existing) {
      if (existing.roomCode !== roomCode) {
        return { success: false, error: "ALREADY_IN_ROOM" };
      }
      return { success: true, ...this.getRoomState(existing) };
    }

    const room = this.repository.find(roomCode);
    if (!room) return { success: false, error: "ROOM_NOT_FOUND" };
    if (room.players.length >= 2) return { success: false, error: "ROOM_FULL" };

    room.players.push({ id: socketId });
    this.repository.save(room);
    return { success: true, ...this.getRoomState(room) };
  }

  leaveRoom(socketId: string): LeaveResult {
    const room = this.repository.findBySocketId(socketId);
    if (!room) return { roomCode: null, remaining: null };

    room.players = room.players.filter((player) => player.id !== socketId);
    if (room.players.length === 0) {
      this.repository.delete(room.roomCode);
      return { roomCode: room.roomCode, remaining: null };
    }

    this.repository.save(room);
    return { roomCode: room.roomCode, remaining: this.getRoomState(room) };
  }

  disconnectPlayer(socketId: string): LeaveResult {
    return this.leaveRoom(socketId);
  }

  getRoomState(room: Room): RoomState {
    const playerCount = room.players.length;
    if (playerCount !== 1 && playerCount !== 2) {
      throw new Error("Invalid room player count");
    }
    // Player.id をクライアントに送らない。
    return { roomCode: room.roomCode, playerCount };
  }
}

export const roomService = new RoomService();
