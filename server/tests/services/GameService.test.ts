
import { describe, expect, it, vi, afterEach } from "vitest";
import { GameService } from "../../src/services/GameService.js";
import { GameRepository } from "../../src/repositories/GameRepository.js";

describe("GameService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ゲーム開始情報を生成できる
  it("ゲーム開始情報を生成できる", () => {
    const repository = new GameRepository();
    const service = new GameService(repository);

    const game = service.startGame("123456");

    expect(game.roomCode).toBe("123456");
    expect(game.gameId).toBeTruthy();
    expect(repository.find("123456")).toEqual(game);
  });

  // ゲームIDがUUID形式になっている
  it("ゲームIDがUUID形式になっている", () => {
    const service = new GameService(new GameRepository());

    const game = service.startGame("123456");

    expect(game.gameId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    );
  });

  // 開始時刻が現在時刻から3秒後
  it("開始時刻を現在時刻から3秒後に設定する", () => {
    vi.spyOn(Date, "now").mockReturnValue(10000);

    const service = new GameService(new GameRepository());

    const game = service.startGame("123456");

    expect(game.startsAt).toBe(13000);
  });

  // ポーズIDが3つ選ばれる
  it("重複しない3つのポーズIDを生成する", () => {
    const service = new GameService(new GameRepository());

    const game = service.startGame("123456");

    expect(game.poseIds).toHaveLength(3);
    expect(new Set(game.poseIds).size).toBe(3);

    game.poseIds.forEach((id) => {
      expect(id).toBeGreaterThanOrEqual(1);
      expect(id).toBeLessThanOrEqual(10);
    });
  });

  // 同じ部屋で再度開始しても既存情報を返す
  it("同じ部屋で再度開始しても既存のゲーム情報を返す", () => {
    const repository = new GameRepository();
    const service = new GameService(repository);

    const first = service.startGame("123456");
    const second = service.startGame("123456");

    expect(second).toBe(first);
    expect(repository.find("123456")).toBe(first);
  });

  // ゲームをキャンセルできる
  it("ゲームをキャンセルするとゲーム情報を削除する", () => {
    const repository = new GameRepository();
    const service = new GameService(repository);

    service.startGame("123456");
    service.cancelGame("123456");

    expect(repository.find("123456")).toBeUndefined();
  });
});
