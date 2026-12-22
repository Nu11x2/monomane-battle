import { randomInt, randomUUID } from "node:crypto";
import type {
  Room,
  RoomState,
  PlayerNumber,
  CreateRoomResponse,
  JoinRoomResponse,
  ReadyResponse,
  GameStarted,
} from "../../../shared/types.js";
import { roomRepository } from "../repositories/RoomRepository.js";

// サーバー内部でのみ使用する退出結果。
export type LeaveResult = {
  roomCode: string | null;
  remaining: RoomState | null;
};

// サーバー内部でのみ使用する準備完了結果。
export type ReadyResult = {
  response: ReadyResponse;
  started: GameStarted | null;
};

export class RoomService {
  private readonly repository = roomRepository;

  generateRoom(socketId: string): CreateRoomResponse {
    const existing = this.repository.findBySocketId(socketId);
    if (existing) {
      const player = existing.players.find((p) => p.id === socketId);
      const playerNumber: PlayerNumber = player ? player.playerNumber : 1;
      return { success: true, playerNumber, ...this.getRoomState(existing) };
    }

    try {
      const roomCode = this.generateRoomCode();
      const room: Room = {
        roomCode,
        players: [{ id: socketId, playerNumber: 1, isReady: false }],
        phase: "waiting",
        gameId: null,
        peerSessionId: null,
      };
      this.repository.save(room);
      return { success: true, playerNumber: 1, ...this.getRoomState(room) };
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
    if (
      typeof data !== "object" ||
      data === null ||
      Array.isArray(data) ||
      !("roomCode" in data) ||
      typeof data.roomCode !== "string" ||
      !/^\d{6}$/.test(data.roomCode)
    ) {
      return { success: false, error: "INVALID_ROOM_CODE" };
    }
    const roomCode = data.roomCode;

    const existing = this.repository.findBySocketId(socketId);
    if (existing) {
      if (existing.roomCode !== roomCode) {
        return { success: false, error: "ALREADY_IN_ROOM" };
      }
      const player = existing.players.find((p) => p.id === socketId);
      const playerNumber: PlayerNumber = player ? player.playerNumber : 1;
      return { success: true, playerNumber, ...this.getRoomState(existing) };
    }

    const room = this.repository.find(roomCode);
    if (!room) return { success: false, error: "ROOM_NOT_FOUND" };
    if (room.players.length >= 2) return { success: false, error: "ROOM_FULL" };

    // 空いているプレイヤー番号（1 or 2）を割り当てる
    const hasPlayer1 = room.players.some((p) => p.playerNumber === 1);
    const playerNumber: PlayerNumber = hasPlayer1 ? 2 : 1;

    room.players.push({ id: socketId, playerNumber, isReady: false });

    // 2人揃ったら WebRTC 用の peerSessionId を新規発行
    if (room.players.length === 2) {
      room.peerSessionId = randomUUID();
    }

    this.repository.save(room);
    return { success: true, playerNumber, ...this.getRoomState(room) };
  }

  leaveRoom(socketId: string): LeaveResult {
    const room = this.repository.findBySocketId(socketId);
    if (!room) return { roomCode: null, remaining: null };

    room.players = room.players.filter((player) => player.id !== socketId);
    if (room.players.length === 0) {
      this.repository.delete(room.roomCode);
      return { roomCode: room.roomCode, remaining: null };
    }

    // 1人になったら待機状態に戻し、peerSessionId もリセット
    room.players[0].isReady = false;
    room.phase = "waiting";
    room.gameId = null;
    room.peerSessionId = null;

    this.repository.save(room);
    return { roomCode: room.roomCode, remaining: this.getRoomState(room) };
  }

  disconnectPlayer(socketId: string): LeaveResult {
    return this.leaveRoom(socketId);
  }

  setReady(data: unknown, socketId: string): ReadyResult {
    if (
      typeof data !== "object" ||
      data === null ||
      Array.isArray(data) ||
      !("ready" in data) ||
      typeof data.ready !== "boolean"
    ) {
      return { response: { success: false, error: "INVALID_READY" }, started: null };
    }

    const room = this.repository.findBySocketId(socketId);
    if (!room) {
      return { response: { success: false, error: "NOT_IN_ROOM" }, started: null };
    }
    if (room.phase === "started") {
      return { response: { success: false, error: "GAME_ALREADY_STARTED" }, started: null };
    }
    if (room.players.length < 2) {
      return { response: { success: false, error: "NOT_ENOUGH_PLAYERS" }, started: null };
    }

    const player = room.players.find((p) => p.id === socketId);
    if (!player) {
      return { response: { success: false, error: "NOT_IN_ROOM" }, started: null };
    }

    player.isReady = data.ready;
    this.repository.save(room);

    return {
      response: { success: true, ...this.getRoomState(room) },
      started: null,
    };
  }

  getRoomState(room: Room): RoomState {
    const playerCount = room.players.length;
    if (playerCount !== 1 && playerCount !== 2) {
      throw new Error("Invalid room player count");
    }

    const player1 = room.players.find((p) => p.playerNumber === 1);
    const player2 = room.players.find((p) => p.playerNumber === 2);

    // Player.id をクライアントに送らない。
    return {
      roomCode: room.roomCode,
      playerCount,
      player1Ready: player1 ? player1.isReady : false,
      player2Ready: player2 ? player2.isReady : false,
      phase: room.phase,
      gameId: room.gameId,
      peerSessionId: room.peerSessionId,
    };
  }
}

export const roomService = new RoomService();