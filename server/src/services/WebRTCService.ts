
import {
  roomRepository,
  RoomRepository,
} from "../repositories/RoomRepository.js";

import type {
  PlayerNumber,
  Signal,
  SignalRequest,
  SignalNotice,
  SignalResponse,
} from "@monomane/shared";

export class WebRTCService {
  constructor(
    private readonly repository: RoomRepository = roomRepository
  ) {}

  // WebRTCシグナルを検証して中継先を決定する
  route(
    data: unknown,
    socketId: string
  ): {
    response: SignalResponse;
    targetSocketId: string | null;
    notice: SignalNotice | null;
  } {
    // 1. 送信者が部屋に所属しているか確認
    const room = this.repository.findBySocketId(socketId);

    if (!room) {
      return this.failure("NOT_IN_ROOM");
    }

    // 2. 受信データの基本形式を確認
    if (
      typeof data !== "object" ||
      data === null ||
      Array.isArray(data)
    ) {
      return this.failure("INVALID_SIGNAL");
    }

    const request = data as Partial<SignalRequest>;

    if (
      typeof request.roomCode !== "string" ||
      typeof request.peerSessionId !== "string" ||
      (request.to !== 1 && request.to !== 2) ||
      !this.isValidSignal(request.signal)
    ) {
      return this.failure("INVALID_SIGNAL");
    }

    // 3. 部屋コードを確認
    if (request.roomCode !== room.roomCode) {
      return this.failure("INVALID_SIGNAL");
    }

    // 4. 接続セッションIDを確認
    if (
      !room.peerSessionId ||
      request.peerSessionId !== room.peerSessionId
    ) {
      return this.failure("STALE_PEER_SESSION");
    }

    // 5. 送信者を特定
    const sender = room.players.find(
      (player) => player.id === socketId
    );

    if (!sender) {
      return this.failure("NOT_IN_ROOM");
    }

    // 6. 送信先を特定
    const target = room.players.find(
      (player) => player.playerNumber === request.to
    );

    if (
      !target ||
      target.id === socketId ||
      room.players.length !== 2
    ) {
      return this.failure("PEER_NOT_FOUND");
    }

    // 7. OfferとAnswerの送信者を確認
    if (
      request.signal.kind === "offer" &&
      sender.playerNumber !== 1
    ) {
      return this.failure("INVALID_SIGNAL");
    }

    if (
      request.signal.kind === "answer" &&
      sender.playerNumber !== 2
    ) {
      return this.failure("INVALID_SIGNAL");
    }

    // 8. 中継通知を作成
    const notice: SignalNotice = {
      roomCode: room.roomCode,
      peerSessionId: room.peerSessionId,
      from: sender.playerNumber,
      signal: request.signal,
    };

    return {
      response: { success: true },
      targetSocketId: target.id,
      notice,
    };
  }

  // シグナルの内容を検証
  private isValidSignal(value: unknown): value is Signal {
    if (
      typeof value !== "object" ||
      value === null ||
      Array.isArray(value) ||
      !("kind" in value)
    ) {
      return false;
    }

    if (value.kind === "offer" || value.kind === "answer") {
      return (
        "sdp" in value &&
        typeof value.sdp === "string" &&
        value.sdp.length > 0 &&
        value.sdp.length <= 65536
      );
    }

    if (value.kind === "ice") {
      return (
        "candidate" in value &&
        typeof value.candidate === "string" &&
        value.candidate.length <= 4096 &&
        "sdpMid" in value &&
        (typeof value.sdpMid === "string" || value.sdpMid === null) &&
        "sdpMLineIndex" in value &&
        (
          typeof value.sdpMLineIndex === "number" ||
          value.sdpMLineIndex === null
        ) &&
        "usernameFragment" in value &&
        (
          typeof value.usernameFragment === "string" ||
          value.usernameFragment === null
        )
      );
    }

    return false;
  }

  // エラー時の共通処理
  private failure(
    error: "NOT_IN_ROOM" | "INVALID_SIGNAL" |
      "STALE_PEER_SESSION" | "PEER_NOT_FOUND"
  ): {
    response: SignalResponse;
    targetSocketId: null;
    notice: null;
  } {
    return {
      response: {
        success: false,
        error,
      },
      targetSocketId: null,
      notice: null,
    };
  }
}

// サーバー内で共有するインスタンス
export const webRTCService = new WebRTCService();
