import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

import { createServer } from "node:http";
import { Server } from "socket.io";
import {
  io as createClient,
  type Socket,
} from "socket.io-client";

import type {
  ClientToServerEvents,
  ServerToClientEvents,
  CreateRoomResponse,
  JoinRoomResponse,
  LeaveRoomResponse,
  RoomState,
} from "@monomane/shared";

import { RoomSocket } from "../../src/sockets/RoomSocket.js";
import { roomRepository } from "../../src/repositories/RoomRepository.js";

describe("RoomSocket", () => {
  let httpServer: ReturnType<typeof createServer>;
  let io: Server<ClientToServerEvents, ServerToClientEvents>;
  let serverAddress: string;

  const clients: Socket<
    ServerToClientEvents,
    ClientToServerEvents
  >[] = [];

  beforeAll(async () => {
    httpServer = createServer();
    io = new Server<ClientToServerEvents, ServerToClientEvents>(
      httpServer
    );

    io.on("connection", (socket) => {
      new RoomSocket(socket, io).register();
    });

    await new Promise<void>((resolve) => {
      httpServer.listen(0, "127.0.0.1", () => resolve());
    });

    const address = httpServer.address();

    if (!address || typeof address === "string") {
      throw new Error("サーバーの起動に失敗しました");
    }

    serverAddress = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    clients.forEach((client) => client.disconnect());

    await new Promise<void>((resolve) => {
      io.close(() => resolve());
    });
  });

  function createTestClient() {
    const client: Socket<
      ServerToClientEvents,
      ClientToServerEvents
    > = createClient(serverAddress);

    clients.push(client);

    return new Promise<typeof client>((resolve, reject) => {
      client.once("connect", () => resolve(client));
      client.once("connect_error", reject);
    });
  }

  // テスト1：部屋の作成・参加・満員時の拒否
  it("Aが部屋を作成し、Bが参加すると、Cは参加できない", async () => {
    const clientA = await createTestClient();
    const clientB = await createTestClient();
    const clientC = await createTestClient();

    const roomA: CreateRoomResponse = await new Promise((resolve) => {
      clientA.emit("room:create", resolve);
    });

    expect(roomA.success).toBe(true);
    if (!roomA.success) return;

    const roomB: JoinRoomResponse = await new Promise((resolve) => {
      clientB.emit(
        "room:join",
        { roomCode: roomA.roomCode },
        resolve
      );
    });

    expect(roomB).toEqual({
      success: true,
      roomCode: roomA.roomCode,
      playerCount: 2,
    });

    const roomC: JoinRoomResponse = await new Promise((resolve) => {
      clientC.emit(
        "room:join",
        { roomCode: roomA.roomCode },
        resolve
      );
    });

    expect(roomC).toEqual({
      success: false,
      error: "ROOM_FULL",
    });
  });

  // テスト2：不正な部屋コード
  it("不正な部屋コードの場合はINVALID_ROOM_CODEを返す", async () => {
    const client = await createTestClient();

    const result: JoinRoomResponse = await new Promise((resolve) => {
      client.emit(
        "room:join",
        { roomCode: "123" },
        resolve
      );
    });

    expect(result).toEqual({
      success: false,
      error: "INVALID_ROOM_CODE",
    });
  });

  // テスト3：存在しない部屋コード
  it("存在しない部屋コードの場合はROOM_NOT_FOUNDを返す", async () => {
    const client = await createTestClient();

    const result: JoinRoomResponse = await new Promise((resolve) => {
      client.emit(
        "room:join",
        { roomCode: "999999" },
        resolve
      );
    });

    expect(result).toEqual({
      success: false,
      error: "ROOM_NOT_FOUND",
    });
  });

  // テスト4：重複参加の拒否
  it("すでに別の部屋に所属しているプレイヤーは参加できない", async () => {
    const clientA = await createTestClient();
    const clientB = await createTestClient();

    const roomA: CreateRoomResponse = await new Promise((resolve) => {
      clientA.emit("room:create", resolve);
    });

    expect(roomA.success).toBe(true);
    if (!roomA.success) return;

    const roomB: CreateRoomResponse = await new Promise((resolve) => {
      clientB.emit("room:create", resolve);
    });

    expect(roomB.success).toBe(true);
    if (!roomB.success) return;

    const result: JoinRoomResponse = await new Promise((resolve) => {
      clientA.emit(
        "room:join",
        { roomCode: roomB.roomCode },
        resolve
      );
    });

    expect(result).toEqual({
      success: false,
      error: "ALREADY_IN_ROOM",
    });
  });

  // テスト5：退出時の人数更新
  it("プレイヤーが退出すると残ったプレイヤーに更新が通知される", async () => {
    const clientA = await createTestClient();
    const clientB = await createTestClient();

    const roomA: CreateRoomResponse = await new Promise((resolve) => {
      clientA.emit("room:create", resolve);
    });

    expect(roomA.success).toBe(true);
    if (!roomA.success) return;

    const joinedRoom = new Promise<RoomState>((resolve) => {
      clientA.once("room:updated", resolve);
    });

    const roomB: JoinRoomResponse = await new Promise((resolve) => {
      clientB.emit(
        "room:join",
        { roomCode: roomA.roomCode },
        resolve
      );
    });

    expect(roomB.success).toBe(true);

    expect(await joinedRoom).toEqual({
      roomCode: roomA.roomCode,
      playerCount: 2,
    });

    const updatedRoom = new Promise<RoomState>((resolve) => {
      clientA.once("room:updated", resolve);
    });

    const leaveResult: LeaveRoomResponse = await new Promise((resolve) => {
      clientB.emit("room:leave", resolve);
    });

    expect(leaveResult).toEqual({ success: true });

    expect(await updatedRoom).toEqual({
      roomCode: roomA.roomCode,
      playerCount: 1,
    });
  });

  // テスト6：通信切断時の自動退出
  it("プレイヤーが切断すると残ったプレイヤーに更新が通知される", async () => {
    const clientA = await createTestClient();
    const clientB = await createTestClient();

    const roomA: CreateRoomResponse = await new Promise((resolve) => {
      clientA.emit("room:create", resolve);
    });

    expect(roomA.success).toBe(true);
    if (!roomA.success) return;

    const joinedRoom = new Promise<RoomState>((resolve) => {
      clientA.once("room:updated", resolve);
    });

    const roomB: JoinRoomResponse = await new Promise((resolve) => {
      clientB.emit(
        "room:join",
        { roomCode: roomA.roomCode },
        resolve
      );
    });

    expect(roomB.success).toBe(true);

    expect(await joinedRoom).toEqual({
      roomCode: roomA.roomCode,
      playerCount: 2,
    });

    const disconnectedRoom = new Promise<RoomState>((resolve) => {
      clientA.once("room:updated", resolve);
    });

    clientB.disconnect();

    expect(await disconnectedRoom).toEqual({
      roomCode: roomA.roomCode,
      playerCount: 1,
    });
  });

  // B21：接続時のイベント登録が重複していない
  it("部屋作成イベントに対して応答が1回だけ返る", async () => {
    const client = await createTestClient();

    let callbackCount = 0;

    await new Promise<void>((resolve) => {
      client.emit("room:create", (result) => {
        callbackCount++;
        expect(result.success).toBe(true);
        resolve();
      });
    });

    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(callbackCount).toBe(1);
  });

  // B26・B30：別の部屋には更新通知を送らない
  it("別の部屋にいるプレイヤーには更新通知を送らない", async () => {
    const clientA = await createTestClient();
    const clientB = await createTestClient();
    const clientC = await createTestClient();

    const roomA: CreateRoomResponse = await new Promise((resolve) => {
      clientA.emit("room:create", resolve);
    });

    const roomB: CreateRoomResponse = await new Promise((resolve) => {
      clientB.emit("room:create", resolve);
    });

    expect(roomA.success).toBe(true);
    expect(roomB.success).toBe(true);

    if (!roomA.success || !roomB.success) return;

    let notificationCount = 0;

    clientB.on("room:updated", () => {
      notificationCount++;
    });

    const updatedRoom = new Promise<RoomState>((resolve) => {
      clientA.once("room:updated", resolve);
    });

    const joinResult: JoinRoomResponse = await new Promise((resolve) => {
      clientC.emit(
        "room:join",
        { roomCode: roomA.roomCode },
        resolve
      );
    });

    expect(joinResult.success).toBe(true);

    expect(await updatedRoom).toEqual({
      roomCode: roomA.roomCode,
      playerCount: 2,
    });

    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(notificationCount).toBe(0);
  });

  // B28：退出したプレイヤーには更新通知を送らない
  it("退出したプレイヤーはその部屋の更新通知を受け取らない", async () => {
    const clientA = await createTestClient();
    const clientB = await createTestClient();
    const clientC = await createTestClient();

    const roomA: CreateRoomResponse = await new Promise((resolve) => {
      clientA.emit("room:create", resolve);
    });

    expect(roomA.success).toBe(true);
    if (!roomA.success) return;

    const joined = new Promise<RoomState>((resolve) => {
      clientA.once("room:updated", resolve);
    });

    await new Promise<JoinRoomResponse>((resolve) => {
      clientB.emit(
        "room:join",
        { roomCode: roomA.roomCode },
        resolve
      );
    });

    await joined;

    // 退出時の通知を先に待ち受ける
    const leaveUpdate = new Promise<RoomState>((resolve) => {
      clientA.once("room:updated", resolve);
    });

    const leaveResult: LeaveRoomResponse = await new Promise((resolve) => {
      clientB.emit("room:leave", resolve);
    });

    expect(leaveResult).toEqual({ success: true });

    expect(await leaveUpdate).toEqual({
      roomCode: roomA.roomCode,
      playerCount: 1,
    });

    let notificationCount = 0;

    clientB.on("room:updated", () => {
      notificationCount++;
    });

    // Cが参加したときの通知を確認
    const nextUpdate = new Promise<RoomState>((resolve) => {
      clientA.once("room:updated", resolve);
    });

    const joinResult: JoinRoomResponse = await new Promise((resolve) => {
      clientC.emit(
        "room:join",
        { roomCode: roomA.roomCode },
        resolve
      );
    });

    expect(joinResult.success).toBe(true);

    expect(await nextUpdate).toEqual({
      roomCode: roomA.roomCode,
      playerCount: 2,
    });

    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(notificationCount).toBe(0);
  });

  // B29：最後のプレイヤーが切断するとRepositoryから部屋を削除
  it("最後のプレイヤーが切断するとRepositoryから部屋が削除される", async () => {
    const clientA = await createTestClient();

    const room: CreateRoomResponse = await new Promise((resolve) => {
      clientA.emit("room:create", resolve);
    });

    expect(room.success).toBe(true);
    if (!room.success) return;

    expect(roomRepository.exists(room.roomCode)).toBe(true);

    const disconnected = new Promise<void>((resolve) => {
  clientA.once("disconnect", () => resolve());
});

    clientA.disconnect();

    await disconnected;

    // サーバー側の切断処理が終わるまで確認する
    await new Promise<void>((resolve, reject) => {
      const startedAt = Date.now();

      const check = () => {
        if (!roomRepository.exists(room.roomCode)) {
          resolve();
          return;
        }

        if (Date.now() - startedAt > 2000) {
          reject(new Error("切断後も部屋がRepositoryに残っています"));
          return;
        }

        setTimeout(check, 10);
      };

      check();
    });

    expect(roomRepository.exists(room.roomCode)).toBe(false);
  });
});
