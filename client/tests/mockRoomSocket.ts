import { vi } from "vitest";
import type {
  CreateRoomCallback, JoinRoomCallback, JoinRoomRequest, LeaveRoomCallback,
  RoomUpdatedCallback, ConnectionCallback, RoomState,
  CreateRoomResponse, JoinRoomResponse, LeaveRoomResponse,
} from "../../shared/types";

// RoomSocketの公開契約を保つ、手動通知型のテスト用モック。
export function createMockRoomSocket() {
  const updated = new Set<RoomUpdatedCallback>();
  const connection = new Set<ConnectionCallback>();
  let connected = true;
  let create: CreateRoomCallback | undefined;
  let join: JoinRoomCallback | undefined;
  let leave: LeaveRoomCallback | undefined;
  return {
    sendCreateRoom: vi.fn((cb: CreateRoomCallback) => { create = cb; }),
    sendJoinRoom: vi.fn((_data: JoinRoomRequest, cb: JoinRoomCallback) => { join = cb; }),
    sendLeaveRoom: vi.fn((cb: LeaveRoomCallback) => { leave = cb; }),
    onRoomUpdated: vi.fn((cb: RoomUpdatedCallback) => { updated.add(cb); }),
    offRoomUpdated: vi.fn((cb: RoomUpdatedCallback) => { updated.delete(cb); }),
    onConnectionChanged: vi.fn((cb: ConnectionCallback) => { connection.add(cb); cb(connected); }),
    offConnectionChanged: vi.fn((cb: ConnectionCallback) => { connection.delete(cb); }),
    replyCreate(r: CreateRoomResponse) { const cb = create; create = undefined; cb?.(r); },
    replyJoin(r: JoinRoomResponse) { const cb = join; join = undefined; cb?.(r); },
    replyLeave(r: LeaveRoomResponse) { const cb = leave; leave = undefined; cb?.(r); },
    notifyRoom(s: RoomState) { updated.forEach(cb => cb(s)); },
    notifyConnection(value: boolean) { connected = value; connection.forEach(cb => cb(value)); },
    reset() {
      connected = true; create = undefined; join = undefined; leave = undefined;
      updated.clear(); connection.clear();
    },
  };
}
