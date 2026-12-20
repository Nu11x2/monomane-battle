
import type { GameStarted } from "@monomane/shared";

export class GameRepository {
  private readonly games = new Map<string, GameStarted>();

  // ゲーム情報を保存する
  save(game: GameStarted): void {
    this.games.set(game.roomCode, game);
  }

  // 部屋コードからゲーム情報を検索する
  find(roomCode: string): GameStarted | undefined {
    return this.games.get(roomCode);
  }

  // ゲーム情報を削除する
  delete(roomCode: string): void {
    this.games.delete(roomCode);
  }
}

// 他のファイルから利用する共有インスタンス
export const gameRepository = new GameRepository();
