
import { describe, expect, it } from "vitest";
import { RoomRepository } from "../../src/repositories/RoomRepository.js";
import { GameRepository } from "../../src/repositories/GameRepository.js";
import { GameService } from "../../src/services/GameService.js";
import { RoomService } from "../../src/services/RoomService.js";

describe("RoomService", () => {
  const createService = () => {
    const repository = new RoomRepository();
    const gameRepository = new GameRepository();
    const gameService = new GameService(gameRepository);
    const service = new RoomService(repository, gameService);

    return { repository, service };
  };

  // テスト用の部屋を作成し、部屋コードを返す
  const createRoom = (service: RoomService, socketId: string): string => {
    const result = service.generateRoom(socketId);

    if (!result.success) {
      throw new Error("テスト用の部屋を作成できませんでした");
    }

    return result.roomCode;
  };

  // B07：6桁の部屋コードを生成
  it("6桁の数字の部屋コードを生成できる", () => {
    const { service } = createService();

    const result = service.generateRoom("player_A");

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.roomCode).toMatch(/^\d{6}$/);
      expect(result.playerCount).toBe(1);
    }
  });

  // B08：複数の部屋に異なるコードを割り当てる
  it("複数の部屋に異なる部屋コードを割り当てる", () => {
    const { service } = createService();

    const codeA = createRoom(service, "player_A");
    const codeB = createRoom(service, "player_B");

    expect(codeA).not.toBe(codeB);
  });

  // B09：部屋を作成したプレイヤーを登録
  it("部屋を作成したプレイヤーを登録する", () => {
    const { repository, service } = createService();

    const result = service.generateRoom("player_A");

    expect(result.success).toBe(true);

    if (result.success) {
      const room = repository.find(result.roomCode);

      expect(room?.players).toEqual([
        {
          id: "player_A",
          playerNumber: 1,
          isReady: false,
        },
      ]);
    }
  });

  // B10：2人目のプレイヤーが参加
  it("既存の部屋に2人目のプレイヤーが参加できる", () => {
    const { repository, service } = createService();

    const roomCode = createRoom(service, "player_A");
    const result = service.joinRoom({ roomCode }, "player_B");

    expect(result).toEqual({
      success: true,
      playerNumber: 2,
      roomCode,
      playerCount: 2,
      player1Ready: false,
      player2Ready: false,
      phase: "waiting",
      gameId: null,
      peerSessionId: expect.any(String),
    });

    expect(repository.find(roomCode)?.players).toHaveLength(2);
  });

  // B11：存在しない部屋への参加
  it("存在しない部屋には参加できない", () => {
    const { service } = createService();

    const result = service.joinRoom(
      { roomCode: "999999" },
      "player_A"
    );

    expect(result).toEqual({
      success: false,
      error: "ROOM_NOT_FOUND",
    });
  });

  // B12：満員の部屋への参加
  it("2人いる部屋には3人目が参加できない", () => {
    const { service } = createService();

    const roomCode = createRoom(service, "player_A");
    service.joinRoom({ roomCode }, "player_B");

    const result = service.joinRoom({ roomCode }, "player_C");

    expect(result).toEqual({
      success: false,
      error: "ROOM_FULL",
    });
  });

  // B13：同じ部屋への再参加
  it("同じプレイヤーが同じ部屋に再参加しても重複登録されない", () => {
    const { repository, service } = createService();

    const roomCode = createRoom(service, "player_A");
    service.joinRoom({ roomCode }, "player_B");

    const result = service.joinRoom({ roomCode }, "player_B");

    expect(result.success).toBe(true);
    expect(repository.find(roomCode)?.players).toHaveLength(2);
  });

  // B14：不正な部屋コード
  it.each([
    "",
    "12345",
    "1234567",
    "abcdef",
    123456,
    null,
    undefined,
  ])("不正な部屋コードを拒否する（%s）", (roomCode) => {
    const { service } = createService();

    const result = service.joinRoom({ roomCode }, "player_A");

    expect(result).toEqual({
      success: false,
      error: "INVALID_ROOM_CODE",
    });
  });

  // B15：別の部屋に所属しているプレイヤーの参加
  it("別の部屋に所属しているプレイヤーは参加できない", () => {
    const { service } = createService();

    const roomCodeA = createRoom(service, "player_A");
    const roomCodeB = createRoom(service, "player_B");

    const result = service.joinRoom(
      { roomCode: roomCodeB },
      "player_A"
    );

    expect(result).toEqual({
      success: false,
      error: "ALREADY_IN_ROOM",
    });
  });

  // B16：部屋を作成済みのプレイヤーが再度作成
  it("同じプレイヤーが再度部屋を作成しても既存の部屋を返す", () => {
    const { repository, service } = createService();

    const first = service.generateRoom("player_A");
    const second = service.generateRoom("player_A");

    expect(first.success).toBe(true);
    expect(second).toEqual(first);
    expect(repository.size()).toBe(1);
  });

  // B17：1人が退出した場合
  it("1人が退出すると残ったプレイヤー1人の部屋になる", () => {
    const { repository, service } = createService();

    const roomCode = createRoom(service, "player_A");
    service.joinRoom({ roomCode }, "player_B");

    const result = service.leaveRoom("player_B");

    expect(result.roomCode).toBe(roomCode);
    expect(result.remaining).toEqual({
      roomCode,
      playerCount: 1,
      player1Ready: false,
      player2Ready: false,
      phase: "waiting",
      gameId: null,
      peerSessionId: null,
    });

    expect(repository.find(roomCode)?.players).toEqual([
      {
        id: "player_A",
        playerNumber: 1,
        isReady: false,
      },
    ]);
  });

  // B18：最後のプレイヤーが退出した場合
  it("最後のプレイヤーが退出すると部屋を削除する", () => {
    const { repository, service } = createService();

    const roomCode = createRoom(service, "player_A");

    const result = service.leaveRoom("player_A");

    expect(result.roomCode).toBe(roomCode);
    expect(result.remaining).toBeNull();
    expect(repository.exists(roomCode)).toBe(false);
  });

  // B19：所属していないプレイヤーの退出
  it("部屋に所属していないプレイヤーが退出しても状態は変わらない", () => {
    const { repository, service } = createService();

    const roomCode = createRoom(service, "player_A");

    const result = service.leaveRoom("player_B");

    expect(result).toEqual({
      roomCode: null,
      remaining: null,
    });

    expect(repository.exists(roomCode)).toBe(true);
  });

  // B20：切断したプレイヤーの後処理
  it("プレイヤーが切断すると部屋から退出する", () => {
    const { repository, service } = createService();

    const roomCode = createRoom(service, "player_A");
    service.joinRoom({ roomCode }, "player_B");

    const result = service.disconnectPlayer("player_B");

    expect(result).toEqual({
      roomCode,
      remaining: {
        roomCode,
        playerCount: 1,
        player1Ready: false,
        player2Ready: false,
        phase: "waiting",
        gameId: null,
        peerSessionId: null,
      },
    });

    expect(repository.find(roomCode)?.players).toEqual([
      {
        id: "player_A",
        playerNumber: 1,
        isReady: false,
      },
    ]);
  });

  // Sprint 2：準備完了機能のテスト

  // 1人しかいない部屋では準備完了にできない
  it("1人しかいない部屋では準備完了にできない", () => {
    const { service } = createService();

    createRoom(service, "player_A");

    const result = service.setReady(
      { ready: true },
      "player_A"
    );

    expect(result).toEqual({
      response: {
        success: false,
        error: "NOT_ENOUGH_PLAYERS",
      },
      started: null,
    });
  });

  // 不正な準備データを拒否する
  it.each([
    null,
    undefined,
    {},
    { ready: "true" },
    { ready: 1 },
    { ready: null },
  ])("不正な準備データを拒否する（%s）", (data) => {
    const { service } = createService();

    const result = service.setReady(data, "player_A");

    expect(result).toEqual({
      response: {
        success: false,
        error: "INVALID_READY",
      },
      started: null,
    });
  });

  // 部屋に所属していないプレイヤーは準備完了にできない
  it("部屋に所属していないプレイヤーを拒否する", () => {
    const { service } = createService();

    const result = service.setReady(
      { ready: true },
      "player_A"
    );

    expect(result).toEqual({
      response: {
        success: false,
        error: "NOT_IN_ROOM",
      },
      started: null,
    });
  });

  // 1人目だけ準備完了にする
  it("1人目だけ準備完了にできる", () => {
    const { repository, service } = createService();

    const roomCode = createRoom(service, "player_A");
    service.joinRoom({ roomCode }, "player_B");

    const result = service.setReady(
      { ready: true },
      "player_A"
    );

    expect(result.response).toEqual({
      success: true,
      roomCode,
      playerCount: 2,
      player1Ready: true,
      player2Ready: false,
      phase: "waiting",
      gameId: null,
      peerSessionId: expect.any(String),
    });

    expect(result.started).toBeNull();

    expect(repository.find(roomCode)?.players[0].isReady).toBe(true);
    expect(repository.find(roomCode)?.players[1].isReady).toBe(false);
  });

  // 2人とも準備完了になるとゲームを開始する
  it("2人とも準備完了になるとゲームを開始する", () => {
    const { service } = createService();

    const roomCode = createRoom(service, "player_A");
    service.joinRoom({ roomCode }, "player_B");

    service.setReady({ ready: true }, "player_A");

    const result = service.setReady(
      { ready: true },
      "player_B"
    );

    expect(result.response.success).toBe(true);

    if (result.response.success) {
      expect(result.response.phase).toBe("started");
      expect(result.response.gameId).toBeTruthy();
      expect(result.response.player1Ready).toBe(true);
      expect(result.response.player2Ready).toBe(true);
    }

    expect(result.started).not.toBeNull();
    expect(result.started?.roomCode).toBe(roomCode);
    expect(result.started?.gameId).toBe(
      result.response.success ? result.response.gameId : null
    );
  });

  // 準備完了を解除できる
  it("準備完了を解除できる", () => {
    const { repository, service } = createService();

    const roomCode = createRoom(service, "player_A");
    service.joinRoom({ roomCode }, "player_B");

    service.setReady({ ready: true }, "player_A");

    const result = service.setReady(
      { ready: false },
      "player_A"
    );

    expect(result.response.success).toBe(true);

    if (result.response.success) {
      expect(result.response.player1Ready).toBe(false);
      expect(result.response.player2Ready).toBe(false);
      expect(result.response.phase).toBe("waiting");
    }

    expect(result.started).toBeNull();
    expect(repository.find(roomCode)?.players[0].isReady).toBe(false);
  });
});
