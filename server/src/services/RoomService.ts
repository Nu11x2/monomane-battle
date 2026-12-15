import { randomInt } from "node:crypto";

import {
  roomRepository,
  RoomRepository,
} from "../repositories/RoomRepository.js";

import type {
  Room,
  RoomState,
  CreateRoomResponse,
  JoinRoomResponse,
} from "@monomane/shared";

// 退出処理の結果（サーバー内部でのみ使用）
type LeaveResult = {
  roomCode: string | null;
  remaining: RoomState | null;
};

export class RoomService {
  constructor(
    private readonly repository: RoomRepository = roomRepository
  ) {}

  // 部屋を作成する
  generateRoom(socketId: string): CreateRoomResponse {
    // すでに部屋に所属している場合は、その部屋を返す
    const existingRoom = this.repository.findBySocketId(socketId);

    if (existingRoom) {
      return {
        success: true,
        ...this.getRoomState(existingRoom),
      };
    }

    try {
      const roomCode = this.generateRoomCode();

      const room: Room = {
        roomCode,
        players: [{ id: socketId }],
      };

      this.repository.save(room);

      return {
        success: true,
        ...this.getRoomState(room),
      };
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === "ROOM_CREATE_FAILED"
      ) {
        return {
          success: false,
          error: "ROOM_CREATE_FAILED",
        };
      }

      return {
        success: false,
        error: "INTERNAL_ERROR",
      };
    }
  }

  // 6桁のランダムな部屋コードを生成する
  private generateRoomCode(): string {
    if (this.repository.size() >= 1000000) {
      throw new Error("ROOM_CREATE_FAILED");
    }

    let code: string;

    do {
      code = randomInt(0, 1000000)
        .toString()
        .padStart(6, "0");
    } while (this.repository.exists(code));

    return code;
  }

  // 部屋に参加する
  joinRoom(data: unknown, socketId: string): JoinRoomResponse {
    // 1. 受信データを検証する
    if (
      typeof data !== "object" ||
      data === null ||
      !("roomCode" in data) ||
      typeof data.roomCode !== "string" ||
      !/^\d{6}$/.test(data.roomCode)
    ) {
      return {
        success: false,
        error: "INVALID_ROOM_CODE",
      };
    }

    const roomCode = data.roomCode;

    // 2. 現在所属している部屋を確認する
    const currentRoom = this.repository.findBySocketId(socketId);

    if (currentRoom) {
      // 別の部屋に所属している場合
      if (currentRoom.roomCode !== roomCode) {
        return {
          success: false,
          error: "ALREADY_IN_ROOM",
        };
      }

      // 同じ部屋なら現在の状態を返す
      return {
        success: true,
        ...this.getRoomState(currentRoom),
      };
    }

    // 3. 参加先の部屋を検索する
    const targetRoom = this.repository.find(roomCode);

    if (!targetRoom) {
      return {
        success: false,
        error: "ROOM_NOT_FOUND",
      };
    }

    // 4. すでに2人いる場合
    if (targetRoom.players.length >= 2) {
      return {
        success: false,
        error: "ROOM_FULL",
      };
    }

    // 5. プレイヤーを追加して保存する
    targetRoom.players.push({ id: socketId });
    this.repository.save(targetRoom);

    return {
      success: true,
      ...this.getRoomState(targetRoom),
    };
  }

  // 部屋から退出する
  leaveRoom(socketId: string): LeaveResult {
    return this.removePlayer(socketId);
  }

  // 切断されたプレイヤーを削除する
  disconnectPlayer(socketId: string): LeaveResult {
    return this.removePlayer(socketId);
  }

  // プレイヤーを部屋から削除する共通処理
  private removePlayer(socketId: string): LeaveResult {
    const room = this.repository.findBySocketId(socketId);

    // 所属している部屋がない場合
    if (!room) {
      return {
        roomCode: null,
        remaining: null,
      };
    }

    // 対象プレイヤーを削除する
    room.players = room.players.filter(
      (player) => player.id !== socketId
    );

    // 残り1人なら部屋を保存する
    if (room.players.length === 1) {
      this.repository.save(room);

      return {
        roomCode: room.roomCode,
        remaining: this.getRoomState(room),
      };
    }

    // 0人なら部屋を削除する
    this.repository.delete(room.roomCode);

    return {
      roomCode: room.roomCode,
      remaining: null,
    };
  }

  // クライアントに通知する部屋の状態を作る
  getRoomState(room: Room): RoomState {
    return {
      roomCode: room.roomCode,
      playerCount: room.players.length as 1 | 2,
    };
  }
}

// サーバー内で共有するインスタンス
export const roomService = new RoomService();
