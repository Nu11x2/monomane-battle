import { randomUUID } from "node:crypto";
import {
  roomRepository,
  RoomRepository,
} from "../repositories/RoomRepository.js";

import {
  gameService,
  GameService,
} from "./GameService.js";

import type {
  Room,
  RoomState,
  PlayerNumber,
  CreateRoomResponse,
  JoinRoomResponse,
  ReadyResponse,
  GameStarted,
} from "@monomane/shared";

import type { ReadyRequest } from "@monomane/shared";

// 退出処理の結果（サーバー内部でのみ使用）
export type LeaveResult = {
  roomCode: string | null;
  remaining: RoomState | null;
};

// 準備完了処理の結果（サーバー内部でのみ使用）
export type ReadyResult = {
  response: ReadyResponse;
  started: GameStarted | null;
};

export class RoomService {
  constructor(
    private readonly repository: RoomRepository = roomRepository,
    private readonly games: GameService = gameService
  ) {}

  // 部屋を作成する
  generateRoom(socketId: string): CreateRoomResponse {
    const existingRoom = this.repository.findBySocketId(socketId);

    // すでに所属している場合は現在の部屋を返す
    if (existingRoom) {
      const player = existingRoom.players.find(
        (p) => p.id === socketId
      );

      if (!player) {
        return { success: false, error: "INTERNAL_ERROR" };
      }

      return {
        success: true,
        playerNumber: player.playerNumber,
        ...this.getRoomState(existingRoom),
      };
    }

    try {
      const roomCode = this.generateRoomCode();

      const room: Room = {
        roomCode,
        players: [
          {
            id: socketId,
            playerNumber: 1,
            isReady: false,
          },
        ],
        phase: "waiting",
        gameId: null,
        peerSessionId: null,
      };

      this.repository.save(room);

      return {
        success: true,
        playerNumber: 1,
        ...this.getRoomState(room),
      };
    } catch {
      return {
        success: false,
        error: "ROOM_CREATE_FAILED",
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
      code = Math.floor(Math.random() * 1000000)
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
      Array.isArray(data) ||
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

    // 2. すでに別の部屋に所属していないか確認する
    const currentRoom = this.repository.findBySocketId(socketId);

    if (currentRoom) {
      if (currentRoom.roomCode !== roomCode) {
        return {
          success: false,
          error: "ALREADY_IN_ROOM",
        };
      }

      const player = currentRoom.players.find(
        (p) => p.id === socketId
      );

      if (!player) {
        return {
          success: false,
          error: "INTERNAL_ERROR",
        };
      }

      return {
        success: true,
        playerNumber: player.playerNumber,
        ...this.getRoomState(currentRoom),
      };
    }

    // 3. 参加先の部屋を探す
    const targetRoom = this.repository.find(roomCode);

    if (!targetRoom) {
      return {
        success: false,
        error: "ROOM_NOT_FOUND",
      };
    }

    // 4. すでに2人いる場合は参加を拒否する
    if (targetRoom.players.length >= 2) {
      return {
        success: false,
        error: "ROOM_FULL",
      };
    }

    // 5. 参加するプレイヤー番号を決める
    const playerNumber: PlayerNumber =
      targetRoom.players.some((p) => p.playerNumber === 1)
        ? 2
        : 1;

    // 6. プレイヤーを部屋に追加する
    targetRoom.players.push({
      id: socketId,
      playerNumber,
      isReady: false,
    });

    // 7. 2人そろったら接続セッションIDを発行する
    if (targetRoom.players.length === 2) {
      targetRoom.peerSessionId = randomUUID();
    }

    // 8. 更新した部屋を保存する
    this.repository.save(targetRoom);

    // 9. 参加結果を返す
    return {
      success: true,
      playerNumber,
      ...this.getRoomState(targetRoom),
    };
  }

  // 準備完了状態を変更する
  setReady(data: unknown, socketId: string): ReadyResult {
    // 1. 受信データを検証する
    if (
      typeof data !== "object" ||
      data === null ||
      Array.isArray(data) ||
      !("ready" in data) ||
      typeof data.ready !== "boolean"
    ) {
      return {
        response: {
          success: false,
          error: "INVALID_READY",
        },
        started: null,
      };
    }

    const ready = data.ready;

    // 2. プレイヤーが所属する部屋を探す
    const room = this.repository.findBySocketId(socketId);

    if (!room) {
      return {
        response: {
          success: false,
          error: "NOT_IN_ROOM",
        },
        started: null,
      };
    }

    // 3. ゲーム開始済みか確認する
    if (room.phase === "started") {
      return {
        response: {
          success: false,
          error: "GAME_ALREADY_STARTED",
        },
        started: null,
      };
    }

    // 4. 2人そろっているか確認する
    if (room.players.length !== 2) {
      return {
        response: {
          success: false,
          error: "NOT_ENOUGH_PLAYERS",
        },
        started: null,
      };
    }

    const player = room.players.find(
      (p) => p.id === socketId
    );

    if (!player) {
      return {
        response: {
          success: false,
          error: "NOT_IN_ROOM",
        },
        started: null,
      };
    }

    const previousReady = player.isReady;
    let started: GameStarted | null = null;

    try {
      // 自分の準備状態だけ変更する
      player.isReady = ready;

      // 2人とも準備完了ならゲームを開始する
      const bothReady = room.players.every(
        (p) => p.isReady
      );

      if (bothReady) {
        started = this.games.startGame(room.roomCode);
        room.phase = "started";
        room.gameId = started.gameId;
      }

      this.repository.save(room);

      return {
        response: {
          success: true,
          ...this.getRoomState(room),
        },
        started,
      };
    } catch {
      // エラー時は変更前の状態に戻す
      player.isReady = previousReady;
      room.phase = "waiting";
      room.gameId = null;
      this.games.cancelGame(room.roomCode);

      return {
        response: {
          success: false,
          error: "INTERNAL_ERROR",
        },
        started: null,
      };
    }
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

    if (!room) {
      return {
        roomCode: null,
        remaining: null,
      };
    }

    // ゲーム情報をキャンセルする
    this.games.cancelGame(room.roomCode);

    room.players = room.players.filter(
      (player) => player.id !== socketId
    );

    if (room.players.length === 1) {
      // 残ったプレイヤーの状態をリセットする
      room.players[0].isReady = false;
      room.phase = "waiting";
      room.gameId = null;
      room.peerSessionId = null;

      this.repository.save(room);

      return {
        roomCode: room.roomCode,
        remaining: this.getRoomState(room),
      };
    }

    // 誰も残っていなければ部屋を削除する
    this.repository.delete(room.roomCode);

    return {
      roomCode: room.roomCode,
      remaining: null,
    };
  }

  // クライアントに通知する部屋の状態を作る
  getRoomState(room: Room): RoomState {
    const player1 = room.players.find(
      (p) => p.playerNumber === 1
    );

    const player2 = room.players.find(
      (p) => p.playerNumber === 2
    );

    return {
      roomCode: room.roomCode,
      playerCount: room.players.length as 1 | 2,
      player1Ready: player1?.isReady ?? false,
      player2Ready: player2?.isReady ?? false,
      phase: room.phase,
      gameId: room.gameId,
      peerSessionId: room.peerSessionId,
    };
  }
}

// サーバー内で共有するインスタンス
export const roomService = new RoomService();
