
import { describe, expect, it } from "vitest";
import { GameRepository } from "../../src/repositories/GameRepository.js";
import type { GameStarted } from "@monomane/shared";

describe("GameRepository", () => {
  // テスト用のゲーム情報
  const createGame = (): GameStarted => ({
    roomCode: "123456",
    gameId: "game-001",
    startsAt: 10000,
    poseIds: [1, 2, 3],
  });

  // ゲーム情報を保存できる
  it("ゲーム情報を保存できる", () => {
    const repository = new GameRepository();
    const game = createGame();

    repository.save(game);

    expect(repository.find("123456")).toEqual(game);
  });

  // 保存したゲーム情報を取得できる
  it("保存したゲーム情報を取得できる", () => {
    const repository = new GameRepository();
    const game = createGame();

    repository.save(game);

    const result = repository.find("123456");

    expect(result).toEqual(game);
  });

  // 存在しないゲーム情報はundefinedになる
  it("存在しないゲーム情報を検索するとundefinedを返す", () => {
    const repository = new GameRepository();

    const result = repository.find("999999");

    expect(result).toBeUndefined();
  });

  // ゲーム情報を削除できる
  it("ゲーム情報を削除できる", () => {
    const repository = new GameRepository();
    const game = createGame();

    repository.save(game);
    repository.delete("123456");

    expect(repository.find("123456")).toBeUndefined();
  });
});
