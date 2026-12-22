import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomInt } from "node:crypto";
import { roomRepository } from "../../src/repositories/RoomRepository.js";
import { roomService } from "../../src/services/RoomService.js";

// テストのみコード生成を制御し、衝突と先頭0を再現する。
vi.mock("node:crypto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:crypto")>();
  return {
    ...actual,
    randomInt: vi.fn(),
  };
});
const random = vi.mocked(randomInt as (min: number, max: number) => number);
const created = new Set<string>();

function create(id = "A"): string {
  const result = roomService.generateRoom(id);
  if (!result.success) throw new Error(result.error);
  created.add(result.roomCode);
  return result.roomCode;
}
function join(code: string, id = "B") {
  return roomService.joinRoom({ roomCode: code }, id);
}
beforeEach(() => {
  random.mockReset();
  random.mockReturnValueOnce(67183).mockReturnValueOnce(123456).mockReturnValue(654321);
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const code of created) roomRepository.delete(code);
  created.clear();
});

describe("RoomService", () => {
  it("B07 先頭0を含む6桁数字", () => {
    expect(create()).toBe("067183");
    expect(random).toHaveBeenCalledWith(0, 1000000);
  });
  it("B08 使用中コードを再生成", () => {
    random.mockReset();
    random.mockReturnValueOnce(67183).mockReturnValueOnce(67183).mockReturnValueOnce(123456);
    expect(create("A")).toBe("067183");
    expect(create("B")).toBe("123456");
    expect(random).toHaveBeenCalledTimes(3);
  });
  it("B09 作成者登録", () => {
    const roomCode = create();
    expect(roomRepository.find(roomCode)?.players).toEqual([
      { id: "A", playerNumber: 1, isReady: false },
    ]);
  });
  it("B10 正常参加で2人", () => {
    const roomCode = create();
    expect(join(roomCode)).toEqual({
      success: true,
      roomCode,
      playerCount: 2,
      playerNumber: 2,
      player1Ready: false,
      player2Ready: false,
      phase: "waiting",
      gameId: null,
      peerSessionId: expect.any(String),
    });
    expect(roomRepository.find(roomCode)?.players).toEqual([
      { id: "A", playerNumber: 1, isReady: false },
      { id: "B", playerNumber: 2, isReady: false },
    ]);
  });
  it("B11 部屋なし拒否", () => {
    expect(join("999999")).toEqual({ success: false, error: "ROOM_NOT_FOUND" });
  });
  it("B12 3人目拒否", () => {
    const roomCode = create(); join(roomCode);
    expect(join(roomCode, "C")).toEqual({ success: false, error: "ROOM_FULL" });
    expect(roomRepository.find(roomCode)?.players).toHaveLength(2);
  });
  it("B13 二重参加なし", () => {
    const roomCode = create(); join(roomCode);
    expect(join(roomCode)).toEqual({
      success: true,
      roomCode,
      playerCount: 2,
      playerNumber: 2,
      player1Ready: false,
      player2Ready: false,
      phase: "waiting",
      gameId: null,
      peerSessionId: expect.any(String),
    });
    expect(roomRepository.find(roomCode)?.players).toHaveLength(2);
  });
  it("B14 不正入力拒否（所属判定より先に検証）", () => {
    create();
    for (const data of [null, undefined, [], {}, 67183, "067183", { roomCode: 67183 },
      { roomCode: "12345" }, { roomCode: "1234567" }, { roomCode: "ABCDEF" },
      { roomCode: " 067183" }, { roomCode: "067183\n" }]) {
      expect(roomService.joinRoom(data, "A")).toEqual({ success: false, error: "INVALID_ROOM_CODE" });
    }
  });
  it("B15 退出で1人", () => {
    const roomCode = create(); join(roomCode);
    expect(roomService.leaveRoom("A")).toEqual({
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
    expect(roomRepository.find(roomCode)?.players).toEqual([
      { id: "B", playerNumber: 2, isReady: false },
    ]);
  });
  it("B16 空室削除", () => {
    const roomCode = create();
    expect(roomService.leaveRoom("A")).toEqual({ roomCode, remaining: null });
    expect(roomRepository.exists(roomCode)).toBe(false);
  });
  it("B17 再作成で既存部屋", () => {
    const roomCode = create(); join(roomCode);
    expect(roomService.generateRoom("A")).toEqual({
      success: true,
      roomCode,
      playerCount: 2,
      playerNumber: 1,
      player1Ready: false,
      player2Ready: false,
      phase: "waiting",
      gameId: null,
      peerSessionId: expect.any(String),
    });
    expect(random).toHaveBeenCalledTimes(1);
  });
  it("B18 再退出成功", () => {
    create(); roomService.leaveRoom("A");
    expect(roomService.leaveRoom("A")).toEqual({ roomCode: null, remaining: null });
  });
  it("B19 別部屋拒否（存在確認より先に判定）", () => {
    create("A"); const other = create("B");
    expect(join(other, "A")).toEqual({ success: false, error: "ALREADY_IN_ROOM" });
    expect(join("999999", "A")).toEqual({ success: false, error: "ALREADY_IN_ROOM" });
  });
  it("B20 切断整理", () => {
    const roomCode = create(); join(roomCode);
    expect(roomService.disconnectPlayer("A")).toEqual({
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
    expect(roomRepository.findBySocketId("A")).toBeUndefined();
    expect(roomService.disconnectPlayer("B")).toEqual({ roomCode, remaining: null });
  });
  it("補足: 全コード使用中なら作成失敗", () => {
    vi.spyOn(roomRepository, "size").mockReturnValue(1000000);
    expect(roomService.generateRoom("A")).toEqual({ success: false, error: "ROOM_CREATE_FAILED" });
    expect(random).not.toHaveBeenCalled();
  });
});
