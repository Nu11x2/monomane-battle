import type {
  Signal,
  SignalNotice,
  SignalResponse,
  PlayerNumber,
  ErrorCode,
} from "../../../shared/types.js";
import { roomRepository, RoomRepository } from "../repositories/RoomRepository.js";

const MAX_SDP_LENGTH = 65536;
const MAX_CANDIDATE_LENGTH = 4096;

export type SignalRoute = {
  response: SignalResponse;
  targetId: string | null;
  notice: SignalNotice | null;
};

export class WebRTCService {
  private readonly repository: RoomRepository;

  constructor(repository: RoomRepository = roomRepository) {
    this.repository = repository;
  }

  route(data: unknown, socketId: string): SignalRoute {
    // 1. 基本構造のチェック
    if (
      typeof data !== "object" ||
      data === null ||
      Array.isArray(data) ||
      !("roomCode" in data) ||
      !("peerSessionId" in data) ||
      !("to" in data) ||
      !("signal" in data)
    ) {
      return this.fail("INVALID_SIGNAL");
    }

    const { roomCode, peerSessionId, to, signal } = data as {
      roomCode: unknown;
      peerSessionId: unknown;
      to: unknown;
      signal: unknown;
    };

    if (
      typeof roomCode !== "string" ||
      !/^\d{6}$/.test(roomCode) ||
      typeof peerSessionId !== "string" ||
      peerSessionId.length === 0 ||
      (to !== 1 && to !== 2)
    ) {
      return this.fail("INVALID_SIGNAL");
    }

    // 2. signal の中身とサイズ上限チェック（SDP: 65536 / candidate: 4096）
    if (!this.isValidSignal(signal)) {
      return this.fail("INVALID_SIGNAL");
    }

    // 3. 送信元の部屋・プレイヤー確認
    const room = this.repository.findBySocketId(socketId);
    if (!room || room.roomCode !== roomCode) {
      return this.fail("NOT_IN_ROOM");
    }

    const sender = room.players.find((p) => p.id === socketId);
    if (!sender) {
      return this.fail("NOT_IN_ROOM");
    }

    // 4. peerSessionId の一致確認（古いセッションのシグナルを弾く）
    if (!room.peerSessionId || room.peerSessionId !== peerSessionId) {
      return this.fail("STALE_PEER_SESSION");
    }

    // 5. 送信元と signal.kind の整合性チェック（offerはP1、answerはP2のみ）
    if (signal.kind === "offer" && sender.playerNumber !== 1) {
      return this.fail("INVALID_SIGNAL");
    }
    if (signal.kind === "answer" && sender.playerNumber !== 2) {
      return this.fail("INVALID_SIGNAL");
    }

    // 6. 宛先プレイヤーの特定（自分自身宛ては弾く）
    if (to === sender.playerNumber) {
      return this.fail("INVALID_SIGNAL");
    }

    const target = room.players.find((p) => p.playerNumber === (to as PlayerNumber));
    if (!target) {
      return this.fail("PEER_NOT_FOUND");
    }

    const notice: SignalNotice = {
      roomCode,
      peerSessionId,
      from: sender.playerNumber,
      signal,
    };

    return {
      response: { success: true },
      targetId: target.id,
      notice,
    };
  }

  private isValidSignal(signal: unknown): signal is Signal {
    if (typeof signal !== "object" || signal === null || Array.isArray(signal)) {
      return false;
    }
    const s = signal as Record<string, unknown>;

    if (s.kind === "offer" || s.kind === "answer") {
      return (
        typeof s.sdp === "string" &&
        s.sdp.length > 0 &&
        s.sdp.length <= MAX_SDP_LENGTH
      );
    }

    if (s.kind === "ice") {
      return (
        typeof s.candidate === "string" &&
        s.candidate.length <= MAX_CANDIDATE_LENGTH &&
        (s.sdpMid === null || typeof s.sdpMid === "string") &&
        (s.sdpMLineIndex === null || typeof s.sdpMLineIndex === "number") &&
        (s.usernameFragment === null || typeof s.usernameFragment === "string")
      );
    }

    return false;
  }

  private fail(error: ErrorCode): SignalRoute {
  return {
    response: { success: false, error },
    targetId: null,
    notice: null,
  };
}
}

export const webRTCService = new WebRTCService();