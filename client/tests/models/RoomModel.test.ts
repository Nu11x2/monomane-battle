import { describe, expect, it, vi } from "vitest";
import { roomModel } from "../../src/models/RoomModel";
import { roomSocket } from "../../src/sockets/RoomSocket";

vi.mock("../../src/sockets/RoomSocket", async () => {
  const { createMockRoomSocket } = await import("../mockRoomSocket");
  return { roomSocket: createMockRoomSocket() };
});

describe("Model", () => {
  it("F21 空白除去と先頭0保持", () => {
    const cb = vi.fn(); roomModel.prepareJoinRoom("  067183 \n", cb);
    expect(roomSocket.sendJoinRoom).toHaveBeenCalledWith({ roomCode: "067183" }, cb);
  });
  it("F22 不正コードは送信しない", () => {
    for (const code of ["", "12345", "1234567", "123a56", "１２３４５６", "123 456"]) {
      const cb = vi.fn(); roomModel.prepareJoinRoom(code, cb);
      expect(cb).toHaveBeenCalledExactlyOnceWith({ success: false, error: "INVALID_ROOM_CODE" });
    }
    expect(roomSocket.sendJoinRoom).not.toHaveBeenCalled();
  });
});
