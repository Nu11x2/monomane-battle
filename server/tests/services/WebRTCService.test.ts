
import { describe, expect, it } from "vitest";

import { WebRTCService } from "../../src/services/WebRTCService.js";
import { RoomRepository } from "../../src/repositories/RoomRepository.js";

import type { Room } from "@monomane/shared";

describe("WebRTCService", () => {
  // テスト用の部屋を作成する
  const createRoom = (): Room => ({
    roomCode: "123456",
    players: [
      {
        id: "player_A",
        playerNumber: 1,
        isReady: false,
      },
      {
        id: "player_B",
        playerNumber: 2,
        isReady: false,
      },
    ],
    phase: "waiting",
    gameId: null,
    peerSessionId: "test-session-123",
  });

  // テスト用のServiceを作成する
  const createService = () => {
    const repository = new RoomRepository();
    repository.save(createRoom());

    return new WebRTCService(repository);
  };

  // Offerを正常に中継できる
  it("プレイヤー1からのOfferを中継できる", () => {
    const service = createService();

    const result = service.route(
      {
        roomCode: "123456",
        peerSessionId: "test-session-123",
        to: 2,
        signal: {
          kind: "offer",
          sdp: "test-offer-sdp",
        },
      },
      "player_A"
    );

    expect(result.response).toEqual({ success: true });
    expect(result.targetSocketId).toBe("player_B");
    expect(result.notice?.from).toBe(1);
    expect(result.notice?.signal.kind).toBe("offer");
  });

  // Answerを正常に中継できる
  it("プレイヤー2からのAnswerを中継できる", () => {
    const service = createService();

    const result = service.route(
      {
        roomCode: "123456",
        peerSessionId: "test-session-123",
        to: 1,
        signal: {
          kind: "answer",
          sdp: "test-answer-sdp",
        },
      },
      "player_B"
    );

    expect(result.response).toEqual({ success: true });
    expect(result.targetSocketId).toBe("player_A");
    expect(result.notice?.from).toBe(2);
    expect(result.notice?.signal.kind).toBe("answer");
  });

  // ICE Candidateを正常に中継できる
  it("ICE Candidateを中継できる", () => {
    const service = createService();

    const result = service.route(
      {
        roomCode: "123456",
        peerSessionId: "test-session-123",
        to: 2,
        signal: {
          kind: "ice",
          candidate: "candidate:test",
          sdpMid: "0",
          sdpMLineIndex: 0,
          usernameFragment: "test",
        },
      },
      "player_A"
    );

    expect(result.response).toEqual({ success: true });
    expect(result.targetSocketId).toBe("player_B");
    expect(result.notice?.signal.kind).toBe("ice");
  });

  // 部屋に所属していない場合
  it("部屋に所属していない場合はNOT_IN_ROOMを返す", () => {
    const service = createService();

    const result = service.route(
      {
        roomCode: "123456",
        peerSessionId: "test-session-123",
        to: 2,
        signal: {
          kind: "offer",
          sdp: "test-offer-sdp",
        },
      },
      "unknown_player"
    );

    expect(result.response).toEqual({
      success: false,
      error: "NOT_IN_ROOM",
    });
  });

  // 不正なSignalの場合
  it("不正なSignalの場合はINVALID_SIGNALを返す", () => {
    const service = createService();

    const result = service.route(
      {
        roomCode: "123456",
        peerSessionId: "test-session-123",
        to: 2,
        signal: {
          kind: "unknown",
        },
      },
      "player_A"
    );

    expect(result.response).toEqual({
      success: false,
      error: "INVALID_SIGNAL",
    });
  });

  // 不正な部屋コードの場合
  it("部屋コードが一致しない場合はINVALID_SIGNALを返す", () => {
    const service = createService();

    const result = service.route(
      {
        roomCode: "999999",
        peerSessionId: "test-session-123",
        to: 2,
        signal: {
          kind: "offer",
          sdp: "test-offer-sdp",
        },
      },
      "player_A"
    );

    expect(result.response).toEqual({
      success: false,
      error: "INVALID_SIGNAL",
    });
  });

  // 古いPeerSessionの場合
  it("peerSessionIdが一致しない場合はSTALE_PEER_SESSIONを返す", () => {
    const service = createService();

    const result = service.route(
      {
        roomCode: "123456",
        peerSessionId: "old-session",
        to: 2,
        signal: {
          kind: "offer",
          sdp: "test-offer-sdp",
        },
      },
      "player_A"
    );

    expect(result.response).toEqual({
      success: false,
      error: "STALE_PEER_SESSION",
    });
  });

  // 送信先が存在しない場合
  it("送信先が存在しない場合はPEER_NOT_FOUNDを返す", () => {
    const service = createService();

    const result = service.route(
      {
        roomCode: "123456",
        peerSessionId: "test-session-123",
        to: 1,
        signal: {
          kind: "offer",
          sdp: "test-offer-sdp",
        },
      },
      "player_A"
    );

    expect(result.response).toEqual({
      success: false,
      error: "PEER_NOT_FOUND",
    });
  });

  // プレイヤー2がOfferを送信した場合
  it("プレイヤー2からのOfferはINVALID_SIGNALを返す", () => {
    const service = createService();

    const result = service.route(
      {
        roomCode: "123456",
        peerSessionId: "test-session-123",
        to: 1,
        signal: {
          kind: "offer",
          sdp: "test-offer-sdp",
        },
      },
      "player_B"
    );

    expect(result.response).toEqual({
      success: false,
      error: "INVALID_SIGNAL",
    });
  });

  // プレイヤー1がAnswerを送信した場合
  it("プレイヤー1からのAnswerはINVALID_SIGNALを返す", () => {
    const service = createService();

    const result = service.route(
      {
        roomCode: "123456",
        peerSessionId: "test-session-123",
        to: 2,
        signal: {
          kind: "answer",
          sdp: "test-answer-sdp",
        },
      },
      "player_A"
    );

    expect(result.response).toEqual({
      success: false,
      error: "INVALID_SIGNAL",
    });
  });
});
