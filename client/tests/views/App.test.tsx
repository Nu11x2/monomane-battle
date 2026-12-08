import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runInAction } from "mobx";
import App from "../../src/App";
import { roomVM } from "../../src/viewmodels/RoomViewModel";
import { roomSocket } from "../../src/sockets/RoomSocket";
import type { createMockRoomSocket } from "../mockRoomSocket";
import type { ErrorCode } from "../../../shared/types";

vi.mock("../../src/sockets/RoomSocket", async () => {
  const { createMockRoomSocket } = await import("../mockRoomSocket");
  return { roomSocket: createMockRoomSocket() };
});
const mock = roomSocket as unknown as ReturnType<typeof createMockRoomSocket>;
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const choice = () => fireEvent.click(button("友達と遊ぶ"));
const input = () => { choice(); fireEvent.click(button("部屋を探す")); };
const create = () => {
  choice(); fireEvent.click(button("部屋を作る"));
  act(() => mock.replyCreate({ success: true, roomCode: "067183", playerCount: 1 }));
};

beforeEach(() => {
  mock.reset();
  runInAction(() => Object.assign(roomVM, {
    roomCode: "", inputRoomCode: "", playerCount: 0, isJoined: false,
    isLoading: false, isConnected: false, error: null,
  }));
  render(<App />);
});
afterEach(cleanup);

describe("View", () => {
  it("F01 タイトル表示", () => expect(screen.getByRole("heading", { name: "モノマネバトル" })).toBeTruthy());
  it("F02 部屋選択へ遷移", () => { choice(); expect(button("部屋を作る")).toBeTruthy(); });
  it("F03 コード入力へ遷移", () => { input(); expect(screen.getByLabelText("コード入力")).toBeTruthy(); });
  it("F04 入力値保持", () => {
    input(); const field = screen.getByLabelText("コード入力") as HTMLInputElement;
    fireEvent.change(field, { target: { value: "067183" } });
    expect(field.value).toBe("067183"); expect(roomVM.inputRoomCode).toBe("067183");
  });
  it("F05 6桁表示", () => { create(); expect(screen.getByLabelText("招待コード").textContent).toBe("067183"); });
  it("F06 2人で待機画面", () => {
    create(); act(() => mock.notifyRoom({ roomCode: "067183", playerCount: 2 }));
    expect(screen.getByRole("heading", { name: "待機画面" })).toBeTruthy();
    expect(screen.getByText("2/2人")).toBeTruthy();
    expect(screen.getByText("Player A")).toBeTruthy(); expect(screen.getByText("Player B")).toBeTruthy();
  });
  it("F07 全エラー文言一致", () => {
    choice();
    const messages: [ErrorCode, string][] = [
      ["INVALID_ROOM_CODE", "6桁の部屋番号を入力してください"],
      ["ROOM_NOT_FOUND", "部屋が見つかりません"], ["ROOM_FULL", "この部屋は満員です"],
      ["ALREADY_IN_ROOM", "すでに別の部屋に参加しています"],
      ["ROOM_CREATE_FAILED", "部屋の作成に失敗しました"],
      ["INTERNAL_ERROR", "エラーが発生しました"], ["DISCONNECTED", "サーバーとの接続が切断されました"],
    ];
    for (const [error, message] of messages) {
      act(() => runInAction(() => { roomVM.error = error; }));
      expect(screen.getByRole("alert").textContent).toBe(message);
    }
  });
  it("F08 退出で部屋選択（参加画面経由）", () => {
    input(); fireEvent.change(screen.getByLabelText("コード入力"), { target: { value: "067183" } });
    fireEvent.click(button("参加する"));
    act(() => mock.replyJoin({ success: true, roomCode: "067183", playerCount: 2 }));
    fireEvent.click(button("退出する")); act(() => mock.replyLeave({ success: true }));
    expect(button("部屋を作る")).toBeTruthy();
  });
  it("F09 処理中ボタン無効", () => {
    choice(); fireEvent.click(button("部屋を作る"));
    expect(button("部屋を作る").disabled).toBe(true);
    expect(button("部屋を探す").disabled).toBe(true);
    expect(button("戻る").disabled).toBe(true);
  });
  it("切断・再接続で部屋選択、自動復帰なし", () => {
    create(); act(() => mock.notifyConnection(false));
    expect(button("部屋を作る")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe("サーバーとの接続が切断されました");
    act(() => mock.notifyConnection(true)); expect(button("部屋を作る")).toBeTruthy();
    expect(roomVM.isJoined).toBe(false);
  });
  it("参加失敗時はコード入力画面を維持", () => {
    input(); fireEvent.change(screen.getByLabelText("コード入力"), { target: { value: "067183" } });
    fireEvent.click(button("参加する")); act(() => mock.replyJoin({ success: false, error: "ROOM_NOT_FOUND" }));
    expect(screen.getByLabelText("コード入力")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe("部屋が見つかりません");
  });
});
