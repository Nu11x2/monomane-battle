import { beforeEach, describe, expect, it } from "vitest";
import { RoomRepository } from "../../src/repositories/RoomRepository.js";
import type { Room } from "../../../shared/types.js";

let repository: RoomRepository;
const sample = (): Room => ({
  roomCode: "067183",
  players: [{ id: "A", playerNumber: 1, isReady: false }],
  phase: "waiting",
  gameId: null,
  peerSessionId: null,
});
beforeEach(() => { repository = new RoomRepository(); });

describe("RoomRepository", () => {
  it("B01 保存", () => {
    repository.save(sample());
    expect(repository.size()).toBe(1);
  });
  it("B02 取得", () => {
    const room = sample(); repository.save(room);
    expect(repository.find(room.roomCode)).toEqual(room);
    expect(repository.find("999999")).toBeUndefined();
  });
  it("B03 更新", () => {
    repository.save(sample());
    repository.save({
      roomCode: "067183",
      players: [
        { id: "A", playerNumber: 1, isReady: false },
        { id: "B", playerNumber: 2, isReady: false },
      ],
      phase: "waiting",
      gameId: null,
      peerSessionId: null,
    });
    expect(repository.size()).toBe(1);
    expect(repository.find("067183")?.players).toEqual([
      { id: "A", playerNumber: 1, isReady: false },
      { id: "B", playerNumber: 2, isReady: false },
    ]);
  });
  it("B04 削除", () => {
    repository.save(sample()); repository.delete("067183");
    expect(repository.size()).toBe(0);
    expect(repository.find("067183")).toBeUndefined();
  });
  it("B05 存在確認", () => {
    expect(repository.exists("067183")).toBe(false);
    repository.save(sample());
    expect(repository.exists("067183")).toBe(true);
  });
  it("B06 接続ID検索", () => {
    const room = sample(); repository.save(room);
    expect(repository.findBySocketId("A")).toEqual(room);
    expect(repository.findBySocketId("B")).toBeUndefined();
  });
});
