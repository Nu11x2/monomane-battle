import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Server, type Socket } from "socket.io";
import { io as connect, type Socket as ClientSocket } from "socket.io-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ClientToServerEvents, ServerToClientEvents, RoomState,
  CreateRoomResponse, JoinRoomResponse, LeaveRoomResponse, JoinRoomRequest,
} from "../../../shared/types.js";
import { RoomSocket } from "../../src/sockets/RoomSocket.js";
import { roomRepository } from "../../src/repositories/RoomRepository.js";
import { roomService } from "../../src/services/RoomService.js";

type Client = ClientSocket<ServerToClientEvents, ClientToServerEvents>;
type Peer = Socket<ClientToServerEvents, ServerToClientEvents>;
let io: Server<ClientToServerEvents, ServerToClientEvents>;
let url: string;
let clients: Client[];

beforeEach(async () => {
  clients = [];
  const http = createServer();
  io = new Server<ClientToServerEvents, ServerToClientEvents>(http);
  io.on("connection", (socket) => new RoomSocket(socket, io).register());
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
});
afterEach(async () => {
  vi.restoreAllMocks();
  for (const client of clients) client.disconnect();
  await io.close();
  expect(roomRepository.size()).toBe(0);
});

async function openClient(): Promise<Client> {
  const client: Client = connect(url, { autoConnect: false, reconnection: false, forceNew: true });
  clients.push(client);
  await new Promise<void>((resolve, reject) => {
    client.once("connect", resolve);
    client.once("connect_error", reject);
    client.connect();
  });
  return client;
}
function peer(client: Client): Peer {
  const socket = io.sockets.sockets.get(client.id!);
  if (!socket) throw new Error("Server socket missing");
  return socket;
}
function create(client: Client): Promise<CreateRoomResponse> {
  return new Promise((resolve) => client.emit("room:create", resolve));
}
async function createCode(client: Client): Promise<string> {
  const result = await create(client);
  if (!result.success) throw new Error(result.error);
  return result.roomCode;
}
function join(client: Client, roomCode: string): Promise<JoinRoomResponse> {
  return new Promise((resolve) => client.emit("room:join", { roomCode }, resolve));
}
function leave(client: Client): Promise<LeaveRoomResponse> {
  return new Promise((resolve) => client.emit("room:leave", resolve));
}
function updated(client: Client): Promise<RoomState> {
  return new Promise((resolve) => client.once("room:updated", resolve));
}
// 各クライアントの後続ACKを待つことで、同じ接続への先行通知の有無を確認する。
// アプリ本体にタイマー、追加イベント、再試行を導入しない。

describe("RoomSocket (実際の Socket.IO 接続)", () => {
  it("B21 接続時に各イベントを1回登録", async () => {
    const a = await openClient(); const b = await openClient();
    for (const client of [a, b]) {
      const socket = peer(client);
      expect(socket.listeners("room:create")).toHaveLength(1);
      expect(socket.listeners("room:join")).toHaveLength(1);
      expect(socket.listeners("room:leave")).toHaveLength(1);
      expect(socket.listeners("disconnect")).toHaveLength(1);
    }
  });
  it("B22 作成応答の型と所属状態", async () => {
    const a = await openClient();
    const result = await create(a);
    expect(result).toEqual({
      success: true,
      roomCode: expect.stringMatching(/^\d{6}$/),
      playerCount: 1,
      playerNumber: 1,
      player1Ready: false,
      player2Ready: false,
      phase: "waiting",
      gameId: null,
      peerSessionId: null,
    });
    if (!result.success) throw new Error(result.error);
    expect(peer(a).rooms.has(result.roomCode)).toBe(true);
    expect(roomRepository.find(result.roomCode)?.players).toEqual([
      { id: a.id, playerNumber: 1, isReady: false },
    ]);
  });
  it("B23 参加応答の型・応答が通知より先", async () => {
    const a = await openClient(); const b = await openClient(); const code = await createCode(a);
    const order: string[] = [];
    const notification = new Promise<RoomState>((resolve) => b.once("room:updated", (state) => {
      order.push("updated"); resolve(state);
    }));
    const response = await new Promise<JoinRoomResponse>((resolve) => b.emit("room:join", { roomCode: code }, (r) => {
      order.push("reply"); resolve(r);
    }));
    expect(response).toEqual({
      success: true,
      roomCode: code,
      playerCount: 2,
      playerNumber: 2,
      player1Ready: false,
      player2Ready: false,
      phase: "waiting",
      gameId: null,
      peerSessionId: expect.any(String),
    });
    expect(await notification).toEqual({
      roomCode: code,
      playerCount: 2,
      player1Ready: false,
      player2Ready: false,
      phase: "waiting",
      gameId: null,
      peerSessionId: expect.any(String),
    });
    expect(order).toEqual(["reply", "updated"]);
  });
  it("B24 不正要求に規定エラー・コールバックなしは無視", async () => {
    const a = await openClient();
    const bad = await new Promise<JoinRoomResponse>((resolve) => {
      a.emit("room:join", { roomCode: 123 } as unknown as JoinRoomRequest, resolve);
    });
    expect(bad).toEqual({ success: false, error: "INVALID_ROOM_CODE" });
    // 型を迂回してACKなしの不正イベントを送信。続く正常ACKで処理順を保証。
    const createSpy = vi.spyOn(roomService, "generateRoom");
    const joinSpy = vi.spyOn(roomService, "joinRoom");
    const leaveSpy = vi.spyOn(roomService, "leaveRoom");
    const rawEmit = a.emit.bind(a) as unknown as (...args: unknown[]) => unknown;
    rawEmit("room:create"); rawEmit("room:join", { roomCode: "123456" }); rawEmit("room:leave");
    expect(await leave(a)).toEqual({ success: true });
    expect(roomRepository.size()).toBe(0);
    expect(createSpy).not.toHaveBeenCalled();
    expect(joinSpy).not.toHaveBeenCalled();
    expect(leaveSpy).toHaveBeenCalledTimes(1);
    expect(await join(a, "999999")).toEqual({ success: false, error: "ROOM_NOT_FOUND" });
  });
  it("B25 joinで対象室に所属", async () => {
    const a = await openClient(); const b = await openClient(); const code = await createCode(a);
    await join(b, code);
    expect(peer(a).rooms.has(code)).toBe(true);
    expect(peer(b).rooms.has(code)).toBe(true);
  });
  it("B26 更新通知は対象室全員のみ", async () => {
    const a = await openClient(); const b = await openClient(); const c = await openClient();
    const code = await createCode(a);
    const noticeA = updated(a); const noticeB = updated(b); const outside = vi.fn();
    c.on("room:updated", outside);
    await join(b, code);
    const expectedState = {
      roomCode: code,
      playerCount: 2,
      player1Ready: false,
      player2Ready: false,
      phase: "waiting",
      gameId: null,
      peerSessionId: expect.any(String),
    };
    expect(await noticeA).toEqual(expectedState);
    expect(await noticeB).toEqual(expectedState);
    expect(await leave(c)).toEqual({ success: true });
    expect(outside).not.toHaveBeenCalled();
    expect(await join(c, code)).toEqual({ success: false, error: "ROOM_FULL" });
    expect(outside).not.toHaveBeenCalled();
  });
  it("B27 退出成功応答（所属なしも成功）", async () => {
    const a = await openClient(); await createCode(a);
    expect(await leave(a)).toEqual({ success: true });
    expect(await leave(a)).toEqual({ success: true });
  });
  it("B28 leaveで所属解除・残員のみ通知・空室削除", async () => {
    const a = await openClient(); const b = await openClient(); const code = await createCode(a);
    const joinedA = updated(a); const joinedB = updated(b);
    await join(b, code); await joinedA; await joinedB;
    const remaining = updated(b); const leaverNotice = vi.fn(); a.on("room:updated", leaverNotice);
    expect(await leave(a)).toEqual({ success: true });
    expect(await remaining).toEqual({
      roomCode: code,
      playerCount: 1,
      player1Ready: false,
      player2Ready: false,
      phase: "waiting",
      gameId: null,
      peerSessionId: null,
    });
    expect(peer(a).rooms.has(code)).toBe(false);
    expect(await leave(a)).toEqual({ success: true });
    expect(leaverNotice).not.toHaveBeenCalled();
    await leave(b);
    expect(roomRepository.exists(code)).toBe(false);
  });
  it("B29 切断でRepository整理・残員に通知", async () => {
    const a = await openClient(); const b = await openClient(); const code = await createCode(a);
    const joinedA = updated(a); const joinedB = updated(b);
    await join(b, code); await joinedA; await joinedB;
    const id = a.id!; const remaining = updated(b);
    a.disconnect();
    expect(await remaining).toEqual({
      roomCode: code,
      playerCount: 1,
      player1Ready: false,
      player2Ready: false,
      phase: "waiting",
      gameId: null,
      peerSessionId: null,
    });
    expect(roomRepository.findBySocketId(id)).toBeUndefined();
    expect(roomRepository.find(code)?.players).toEqual([
      { id: b.id, playerNumber: 2, isReady: false },
    ]);
    const disconnected = new Promise<void>((resolve) => peer(b).once("disconnect", () => resolve()));
    b.disconnect(); await disconnected;
    expect(roomRepository.exists(code)).toBe(false);
  });
  it("B30 別室に通知しない", async () => {
    const a = await openClient(); const b = await openClient(); const c = await openClient();
    const code = await createCode(a); const other = await createCode(c);
    const outside = vi.fn(); c.on("room:updated", outside);
    const joined = updated(a); await join(b, code); await joined;
    const expectedOther = {
      success: true,
      roomCode: other,
      playerCount: 1,
      playerNumber: 1,
      player1Ready: false,
      player2Ready: false,
      phase: "waiting",
      gameId: null,
      peerSessionId: null,
    };
    expect(await create(c)).toEqual(expectedOther);
    expect(outside).not.toHaveBeenCalled();
    const remaining = updated(b); await leave(a); await remaining;
    expect(await create(c)).toEqual(expectedOther);
    expect(outside).not.toHaveBeenCalled();
  });
  it("補足: 想定外エラーを規定の応答に変換", async () => {
    const a = await openClient();
    vi.spyOn(roomService, "generateRoom").mockImplementationOnce(() => { throw new Error("test"); });
    expect(await create(a)).toEqual({ success: false, error: "ROOM_CREATE_FAILED" });
    vi.spyOn(roomService, "joinRoom").mockImplementationOnce(() => { throw new Error("test"); });
    expect(await join(a, "123456")).toEqual({ success: false, error: "INTERNAL_ERROR" });
    vi.spyOn(roomService, "leaveRoom").mockImplementationOnce(() => { throw new Error("test"); });
    expect(await leave(a)).toEqual({ success: false, error: "INTERNAL_ERROR" });
  });
});
