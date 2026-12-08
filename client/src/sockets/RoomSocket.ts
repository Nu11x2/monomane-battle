import { io, type Socket } from "socket.io-client";
import type {
  ClientToServerEvents, ServerToClientEvents, CreateRoomCallback,
  JoinRoomRequest, JoinRoomCallback, LeaveRoomCallback,
  RoomUpdatedCallback, ConnectionCallback,
} from "../../../shared/types";

export class RoomSocket {
  private readonly socket: Socket<ServerToClientEvents, ClientToServerEvents> =
    io(import.meta.env.VITE_SOCKET_URL || "http://localhost:3000");

  private readonly connectionListeners = new Map<ConnectionCallback, {
    connect: () => void; disconnect: () => void;
  }>();

  sendCreateRoom(cb: CreateRoomCallback): void {
    if (!this.socket.connected) {
      cb({ success: false, error: "DISCONNECTED" });
      return;
    }
    this.socket.emit("room:create", cb);
  }

  sendJoinRoom(data: JoinRoomRequest, cb: JoinRoomCallback): void {
    if (!this.socket.connected) {
      cb({ success: false, error: "DISCONNECTED" });
      return;
    }
    this.socket.emit("room:join", data, cb);
  }

  sendLeaveRoom(cb: LeaveRoomCallback): void {
    if (!this.socket.connected) {
      cb({ success: false, error: "DISCONNECTED" });
      return;
    }
    this.socket.emit("room:leave", cb);
  }

  onRoomUpdated(cb: RoomUpdatedCallback): void {
    this.socket.on("room:updated", cb);
  }

  offRoomUpdated(cb: RoomUpdatedCallback): void {
    this.socket.off("room:updated", cb);
  }

  onConnectionChanged(cb: ConnectionCallback): void {
    if (this.connectionListeners.has(cb)) return;
    const connect = () => cb(true);
    const disconnect = () => cb(false);
    this.connectionListeners.set(cb, { connect, disconnect });
    this.socket.on("connect", connect);
    this.socket.on("disconnect", disconnect);
    // 購読開始時点の接続状態も通知する。
    cb(this.socket.connected);
  }

  offConnectionChanged(cb: ConnectionCallback): void {
    const listeners = this.connectionListeners.get(cb);
    if (!listeners) return;
    this.socket.off("connect", listeners.connect);
    this.socket.off("disconnect", listeners.disconnect);
    this.connectionListeners.delete(cb);
  }
}

export const roomSocket = new RoomSocket();
