
import { randomInt, randomUUID } from "node:crypto";

import {
  gameRepository,
  GameRepository,
} from "../repositories/GameRepository.js";

import type { GameStarted } from "@monomane/shared";

export class GameService {
  constructor(
    private readonly repository: GameRepository = gameRepository
  ) {}

  // ゲームを開始する
  startGame(roomCode: string): GameStarted {
    // すでにゲームが存在する場合は既存の情報を返す
    const existingGame = this.repository.find(roomCode);

    if (existingGame) {
      return existingGame;
    }

    const game: GameStarted = {
      roomCode,
      gameId: randomUUID(),
      startsAt: Date.now() + 3000,
      poseIds: this.selectPoseIds(),
    };

    this.repository.save(game);

    return game;
  }

  // ゲームをキャンセルする
  cancelGame(roomCode: string): void {
    this.repository.delete(roomCode);
  }

  // 重複しないポーズIDを3つ選択する
  private selectPoseIds(): [number, number, number] {
    const ids = new Set<number>();

    while (ids.size < 3) {
      ids.add(randomInt(1, 11));
    }

    return Array.from(ids) as [number, number, number];
  }
}

// 他のファイルから利用する共有インスタンス
export const gameService = new GameService();
