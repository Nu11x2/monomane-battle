import type { Room } from "@monomane/shared";

export class RoomRepository {
  private rooms: Map<string, Room> = new Map();

  // 部屋を保存する
  save(room: Room): void {
    this.rooms.set(room.roomCode, room);
  }

  // 部屋コードから部屋を検索する
  find(roomCode: string): Room | undefined {
    return this.rooms.get(roomCode);
  }

  // Socket IDから参加している部屋を検索する
  findBySocketId(socketId: string): Room | undefined {
    for (const room of this.rooms.values()) {
      const playerExists = room.players.some(
        (player) => player.id === socketId
      );

      if (playerExists) {
        return room;
      }
    }

    return undefined;
  }

  // 部屋を削除する
  delete(roomCode: string): void {
    this.rooms.delete(roomCode);
  }

  // 部屋が存在するか確認する
  exists(roomCode: string): boolean {
    return this.rooms.has(roomCode);
  }

  // 現在存在する部屋数を取得する
  size(): number {
    return this.rooms.size;
  }
}

// 他のファイルから利用するインスタンス
export const roomRepository = new RoomRepository();