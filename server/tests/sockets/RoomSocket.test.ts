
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
  ReadyResponse,
  RoomState,
  GameStarted,
} from "@monomane/shared";

import { RoomSocket } from "../../src/sockets/RoomSocket.js";
import { GameSocket } from "../../src/sockets/GameSocket.js";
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

    const gameSocket = new GameSocket(io);

    io.on("connection", (socket) => {
      new RoomSocket(socket, io, gameSocket).register();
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

  // 共通のRoomStateを作成
  function expectedRoomState(
    roomCode: string,
    playerCount: 1 | 2
  ): RoomState {
    return {
      roomCode,
      playerCount,
      player1Ready: false,
      player2Ready: false,
      phase: "waiting",
      gameId: null,
      peerSessionId:
        playerCount === 2 ? expect.any(String) : null,
    };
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
      playerNumber: 2,
      ...expectedRoomState(roomA.roomCode, 2),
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
      success: true,
      playerNumber: 2,
      ...expectedRoomState(roomA.roomCode, 2),
    });

    const updatedRoom = new Promise<RoomState>((resolve) => {
      clientA.once("room:updated", resolve);
    });

    const leaveResult: LeaveRoomResponse = await new Promise((resolve) => {
      clientB.emit("room:leave", resolve);
    });

    expect(leaveResult).toEqual({ success: true });

    expect(await updatedRoom).toEqual(
      expectedRoomState(roomA.roomCode, 1)
    );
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
      success: true,
      playerNumber: 2,
      ...expectedRoomState(roomA.roomCode, 2),
    });

    const disconnectedRoom = new Promise<RoomState>((resolve) => {
      clientA.once("room:updated", resolve);
    });

    clientB.disconnect();

    expect(await disconnectedRoom).toEqual(
      expectedRoomState(roomA.roomCode, 1)
    );
  });

  // テスト7：イベント登録の重複確認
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

  // テスト8：別の部屋には更新通知を送らない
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
      success: true,
      playerNumber: 2,
      ...expectedRoomState(roomA.roomCode, 2),
    });

    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(notificationCount).toBe(0);
  });

  // テスト9：退出したプレイヤーには更新通知を送らない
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

    const leaveUpdate = new Promise<RoomState>((resolve) => {
      clientA.once("room:updated", resolve);
    });

    const leaveResult: LeaveRoomResponse = await new Promise((resolve) => {
      clientB.emit("room:leave", resolve);
    });

    expect(leaveResult).toEqual({ success: true });

    expect(await leaveUpdate).toEqual(
      expectedRoomState(roomA.roomCode, 1)
    );

    let notificationCount = 0;

    clientB.on("room:updated", () => {
      notificationCount++;
    });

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
      success: true,
      playerNumber: 2,
      ...expectedRoomState(roomA.roomCode, 2),
    });

    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(notificationCount).toBe(0);
  });

  // テスト10：最後のプレイヤーが切断すると部屋を削除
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

  // テスト11：1人目の準備完了
  it("1人目が準備完了になるとwaiting状態のまま更新される", async () => {
    const clientA = await createTestClient();
    const clientB = await createTestClient();

    const roomA: CreateRoomResponse = await new Promise((resolve) => {
      clientA.emit("room:create", resolve);
    });

    expect(roomA.success).toBe(true);
    if (!roomA.success) return;

    const update = new Promise<RoomState>((resolve) => {
      clientB.once("room:updated", resolve);
    });

    const joinResult: JoinRoomResponse = await new Promise((resolve) => {
      clientB.emit(
        "room:join",
        { roomCode: roomA.roomCode },
        resolve
      );
    });

    expect(joinResult.success).toBe(true);

    // 参加時のroom:updated通知を受け取る
    await update;

    // 準備完了時の通知を改めて待つ
    const readyUpdate = new Promise<RoomState>((resolve) => {
      clientB.once("room:updated", resolve);
    });

    const result: ReadyResponse = await new Promise((resolve) => {
      clientA.emit("player:ready", { ready: true }, resolve);
    });

    expect(result.success).toBe(true);

    expect(await readyUpdate).toEqual({
      success: true,
      ...expectedRoomState(roomA.roomCode, 2),
      player1Ready: true,
    });
  });

  // テスト12：両プレイヤー準備完了でゲーム開始
  it("両プレイヤーが準備完了になるとゲーム開始通知を両者に送る", async () => {
    const clientA = await createTestClient();
    const clientB = await createTestClient();

    const roomA: CreateRoomResponse = await new Promise((resolve) => {
      clientA.emit("room:create", resolve);
    });

    expect(roomA.success).toBe(true);
    if (!roomA.success) return;

    await new Promise<JoinRoomResponse>((resolve) => {
      clientB.emit(
        "room:join",
        { roomCode: roomA.roomCode },
        resolve
      );
    });

    const startedA = new Promise<GameStarted>((resolve) => {
      clientA.once("game:started", resolve);
    });

    const startedB = new Promise<GameStarted>((resolve) => {
      clientB.once("game:started", resolve);
    });

    const readyA: ReadyResponse = await new Promise((resolve) => {
      clientA.emit("player:ready", { ready: true }, resolve);
    });

    expect(readyA.success).toBe(true);

    const readyB: ReadyResponse = await new Promise((resolve) => {
      clientB.emit("player:ready", { ready: true }, resolve);
    });

    expect(readyB.success).toBe(true);

    const [gameA, gameB] = await Promise.all([startedA, startedB]);

    expect(gameA).toEqual(gameB);
    expect(gameA.roomCode).toBe(roomA.roomCode);
    expect(gameA.gameId).toBeTruthy();
    expect(gameA.startsAt).toBeGreaterThan(Date.now());
    expect(gameA.poseIds).toHaveLength(3);
    expect(new Set(gameA.poseIds).size).toBe(3);

    if (readyB.success) {
      expect(readyB.phase).toBe("started");
      expect(readyB.gameId).toBe(gameA.gameId);
      expect(readyB.player1Ready).toBe(true);
      expect(readyB.player2Ready).toBe(true);
    }
  });
});
