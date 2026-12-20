
import { describe, expect, it } from "vitest";
import { RoomRepository } from "../../src/repositories/RoomRepository.js";
import type { Room } from "@monomane/shared";

describe("RoomRepository", () => {
  // 各テストで新しいRepositoryを使用する
  const createRepository = () => new RoomRepository();

  // テスト用の部屋を作成
  const createRoom = (roomCode: string): Room => ({
    roomCode,
    players: [
      {
        id: "player_A",
        playerNumber: 1,
        isReady: false,
      },
    ],
    phase: "waiting",
    gameId: null,
    peerSessionId: null,
  });

  // B01：部屋の保存
  it("部屋を保存できる", () => {
    const repository = createRepository();
    const room = createRoom("067183");

    repository.save(room);

    expect(repository.find("067183")).toEqual(room);
  });

  // B02：部屋の取得
  it("保存した部屋を取得できる", () => {
    const repository = createRepository();
    const room = createRoom("067183");

    repository.save(room);

    expect(repository.find("067183")).toEqual(room);
  });

  // B03：部屋の更新
  it("同じ部屋コードで保存すると部屋の情報が更新される", () => {
    const repository = createRepository();
    const room = createRoom("067183");

    repository.save(room);

    room.players.push({
      id: "player_B",
      playerNumber: 2,
      isReady: false,
    });

    repository.save(room);

    expect(repository.find("067183")?.players).toHaveLength(2);
  });

  // B04：部屋の削除
  it("部屋を削除できる", () => {
    const repository = createRepository();
    const room = createRoom("067183");

    repository.save(room);
    repository.delete("067183");

    expect(repository.find("067183")).toBeUndefined();
  });

  // B05：部屋の存在確認
  it("部屋が存在するか確認できる", () => {
    const repository = createRepository();

    repository.save(createRoom("067183"));

    expect(repository.exists("067183")).toBe(true);
    expect(repository.exists("999999")).toBe(false);
  });

  // B06：Socket IDから所属部屋を検索
  it("Socket IDから所属している部屋を取得できる", () => {
    const repository = createRepository();
    const room = createRoom("067183");

    repository.save(room);

    expect(repository.findBySocketId("player_A")).toEqual(room);
    expect(repository.findBySocketId("player_B")).toBeUndefined();
  });

  // 部屋数の確認
  it("保存されている部屋の数を取得できる", () => {
    const repository = createRepository();

    repository.save(createRoom("067183"));
    repository.save(createRoom("123456"));

    expect(repository.size()).toBe(2);
  });
});
