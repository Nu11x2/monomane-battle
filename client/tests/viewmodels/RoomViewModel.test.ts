import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RoomViewModel } from "../../src/viewmodels/RoomViewModel";
import { roomSocket } from "../../src/sockets/RoomSocket";
import type { createMockRoomSocket } from "../mockRoomSocket";

vi.mock("../../src/sockets/RoomSocket", async () => {
  const { createMockRoomSocket } = await import("../mockRoomSocket");
  return { roomSocket: createMockRoomSocket() };
});
const mock = roomSocket as unknown as ReturnType<typeof createMockRoomSocket>;
let vm: RoomViewModel;
beforeEach(() => { mock.reset(); vm = new RoomViewModel(); vm.start(); });
afterEach(() => vm.dispose());
const created = () => {
  vm.createRoom(); mock.replyCreate({ success: true, roomCode: "067183", playerCount: 1 });
};

describe("ViewModel", () => {
  it("F10 作成依頼1回", () => { vm.createRoom(); expect(mock.sendCreateRoom).toHaveBeenCalledTimes(1); });
  it("F11 作成応答の値を保持", () => {
    created(); expect(vm.roomCode).toBe("067183"); expect(vm.playerCount).toBe(1);
    expect(vm.isJoined).toBe(true); expect(vm.isLoading).toBe(false);
  });
  it("F12 参加依頼に入力値を渡す", () => {
    vm.setInputRoomCode("067183"); vm.joinRoom();
    expect(mock.sendJoinRoom).toHaveBeenCalledWith({ roomCode: "067183" }, expect.any(Function));
  });
  it("F13 参加応答の値を保持", () => {
    vm.setInputRoomCode("067183"); vm.joinRoom();
    mock.replyJoin({ success: true, roomCode: "067183", playerCount: 2 });
    expect(vm.roomCode).toBe("067183"); expect(vm.playerCount).toBe(2); expect(vm.isJoined).toBe(true);
    expect(vm.isLoading).toBe(false);
  });
  it("F14 失敗コード保持", () => {
    vm.createRoom(); mock.replyCreate({ success: false, error: "ROOM_CREATE_FAILED" });
    expect(vm.error).toBe("ROOM_CREATE_FAILED"); expect(vm.isJoined).toBe(false); expect(vm.isLoading).toBe(false);
  });
  it("F15 同室更新・他室無視", () => {
    created(); mock.notifyRoom({ roomCode: "111111", playerCount: 2 }); expect(vm.playerCount).toBe(1);
    mock.notifyRoom({ roomCode: "067183", playerCount: 2 }); expect(vm.playerCount).toBe(2);
    mock.notifyRoom({ roomCode: "067183", playerCount: 1 }); expect(vm.playerCount).toBe(1);
  });
  it("F16 退出で初期化", () => {
    created(); vm.setInputRoomCode("067183"); vm.leaveRoom(); mock.replyLeave({ success: true });
    expect(vm.roomCode).toBe(""); expect(vm.inputRoomCode).toBe(""); expect(vm.playerCount).toBe(0);
    expect(vm.isJoined).toBe(false); expect(vm.isLoading).toBe(false); expect(vm.error).toBeNull();
  });
  it("F17 処理中の要求無視", () => {
    vm.createRoom(); vm.createRoom(); vm.joinRoom(); vm.leaveRoom();
    expect(mock.sendCreateRoom).toHaveBeenCalledTimes(1);
    expect(mock.sendJoinRoom).not.toHaveBeenCalled(); expect(mock.sendLeaveRoom).not.toHaveBeenCalled();
  });
  it("F20 購読と解除の関数一致", () => {
    const updated = mock.onRoomUpdated.mock.calls[0][0];
    const connection = mock.onConnectionChanged.mock.calls[0][0];
    vm.dispose(); expect(mock.offRoomUpdated).toHaveBeenCalledWith(updated);
    expect(mock.offConnectionChanged).toHaveBeenCalledWith(connection);
    mock.notifyConnection(false); expect(vm.isConnected).toBe(true);
  });
  it("未接続ならModel経由の送信なし", () => {
    mock.notifyConnection(false); vm.createRoom(); vm.joinRoom(); vm.leaveRoom();
    expect(vm.error).toBe("DISCONNECTED"); expect(vm.isLoading).toBe(false);
    expect(mock.sendCreateRoom).not.toHaveBeenCalled(); expect(mock.sendJoinRoom).not.toHaveBeenCalled();
    expect(mock.sendLeaveRoom).not.toHaveBeenCalled();
  });
});
