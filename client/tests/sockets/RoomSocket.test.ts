import { beforeEach, describe, expect, it, vi } from "vitest";
import { roomSocket } from "../../src/sockets/RoomSocket";
import type { CreateRoomCallback, JoinRoomCallback, LeaveRoomCallback } from "../../../shared/types";

const socket = vi.hoisted(() => ({
  connected: true, emit: vi.fn(), on: vi.fn(), off: vi.fn(),
}));
vi.mock("socket.io-client", () => ({ io: () => socket }));
beforeEach(() => { socket.connected = true; });

describe("Client Socket", () => {
  it("F23 イベント名と引数一致", () => {
    const create = vi.fn(); const join = vi.fn(); const leave = vi.fn();
    roomSocket.sendCreateRoom(create); roomSocket.sendJoinRoom({ roomCode: "067183" }, join); roomSocket.sendLeaveRoom(leave);
    expect(socket.emit.mock.calls).toEqual([
      ["room:create", create], ["room:join", { roomCode: "067183" }, join], ["room:leave", leave],
    ]);
  });
  it("F25 応答でコールバック1回", () => {
    const create = vi.fn(); const join = vi.fn(); const leave = vi.fn();
    roomSocket.sendCreateRoom(create); roomSocket.sendJoinRoom({ roomCode: "067183" }, join); roomSocket.sendLeaveRoom(leave);
    const c = socket.emit.mock.calls[0][1] as CreateRoomCallback;
    const j = socket.emit.mock.calls[1][2] as JoinRoomCallback;
    const l = socket.emit.mock.calls[2][1] as LeaveRoomCallback;
    c({ success: true, roomCode: "067183", playerCount: 1 });
    j({ success: true, roomCode: "067183", playerCount: 2 }); l({ success: true });
    expect(create).toHaveBeenCalledExactlyOnceWith({ success: true, roomCode: "067183", playerCount: 1 });
    expect(join).toHaveBeenCalledExactlyOnceWith({ success: true, roomCode: "067183", playerCount: 2 });
    expect(leave).toHaveBeenCalledExactlyOnceWith({ success: true });
  });
  it("F26 未接続なら送信せずDISCONNECTED", () => {
    socket.connected = false;
    const create = vi.fn(); const join = vi.fn(); const leave = vi.fn();
    roomSocket.sendCreateRoom(create); roomSocket.sendJoinRoom({ roomCode: "067183" }, join); roomSocket.sendLeaveRoom(leave);
    for (const cb of [create, join, leave]) expect(cb).toHaveBeenCalledExactlyOnceWith({ success: false, error: "DISCONNECTED" });
    expect(socket.emit).not.toHaveBeenCalled();
  });
  it("接続状態を即時通知し、同一ラッパーを解除", () => {
    const cb = vi.fn(); roomSocket.onConnectionChanged(cb);
    expect(cb).toHaveBeenCalledExactlyOnceWith(true);
    const connect = socket.on.mock.calls[0][1] as () => void;
    const disconnect = socket.on.mock.calls[1][1] as () => void;
    disconnect(); connect(); expect(cb.mock.calls).toEqual([[true], [false], [true]]);
    roomSocket.offConnectionChanged(cb);
    expect(socket.off.mock.calls).toEqual([["connect", connect], ["disconnect", disconnect]]);
  });
  it("room:updatedの購読・解除は同一関数", () => {
    const cb = vi.fn(); roomSocket.onRoomUpdated(cb); roomSocket.offRoomUpdated(cb);
    expect(socket.on).toHaveBeenCalledWith("room:updated", cb);
    expect(socket.off).toHaveBeenCalledWith("room:updated", cb);
  });
});
