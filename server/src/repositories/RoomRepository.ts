import type { Room } from "../../../shared/types.js";

export class RoomRepository {
  private readonly rooms = new Map<string, Room>();

  save(room: Room): void {
    this.rooms.set(room.roomCode, room);
  }

  find(roomCode: string): Room | undefined {
    return this.rooms.get(roomCode);
  }

  findBySocketId(socketId: string): Room | undefined {
    for (const room of this.rooms.values()) {
      if (room.players.some((player) => player.id === socketId)) {
        return room;
      }
    }
    return undefined;
  }

  delete(roomCode: string): void {
    this.rooms.delete(roomCode);
  }

  exists(roomCode: string): boolean {
    return this.rooms.has(roomCode);
  }

  size(): number {
    return this.rooms.size;
  }
}

export const roomRepository = new RoomRepository();
