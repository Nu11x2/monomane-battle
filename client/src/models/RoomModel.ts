import { roomSocket } from "../sockets/RoomSocket";
import type {
  CreateRoomCallback, JoinRoomCallback, LeaveRoomCallback,
  RoomUpdatedCallback, ConnectionCallback,
} from "../../../shared/types";

export class RoomModel {
  prepareCreateRoom(cb: CreateRoomCallback): void {
    roomSocket.sendCreateRoom(cb);
  }

  prepareJoinRoom(code: string, cb: JoinRoomCallback): void {
    const roomCode = this.preprocessRoomCode(code);
    if (!this.validateRoomCode(roomCode)) {
      cb({ success: false, error: "INVALID_ROOM_CODE" });
      return;
    }
    roomSocket.sendJoinRoom({ roomCode }, cb);
  }

  prepareLeaveRoom(cb: LeaveRoomCallback): void {
    roomSocket.sendLeaveRoom(cb);
  }

  private preprocessRoomCode(code: string): string {
    return code.trim();
  }

  private validateRoomCode(code: string): boolean {
    return /^\d{6}$/.test(code);
  }

  subscribeRoomUpdated(cb: RoomUpdatedCallback): void {
    roomSocket.onRoomUpdated(cb);
  }

  unsubscribeRoomUpdated(cb: RoomUpdatedCallback): void {
    roomSocket.offRoomUpdated(cb);
  }

  subscribeConnection(cb: ConnectionCallback): void {
    roomSocket.onConnectionChanged(cb);
  }

  unsubscribeConnection(cb: ConnectionCallback): void {
    roomSocket.offConnectionChanged(cb);
  }
}

export const roomModel = new RoomModel();
