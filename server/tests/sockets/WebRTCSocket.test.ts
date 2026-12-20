
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  vi,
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
  SignalRequest,
  SignalNotice,
  SignalResponse,
  SignalCallback,
} from "@monomane/shared";

import { RoomSocket } from "../../src/sockets/RoomSocket.js";
import { GameSocket } from "../../src/sockets/GameSocket.js";
import { WebRTCSocket } from "../../src/sockets/WebRTCSocket.js";
import { WebRTCService } from "../../src/services/WebRTCService.js";

describe("WebRTCSocket", () => {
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
      new WebRTCSocket(socket, io).register();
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

    vi.restoreAllMocks();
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

  // 2人で部屋を作成する
  async function createTwoPlayers() {
    const clientA = await createTestClient();
    const clientB = await createTestClient();

    const roomA: CreateRoomResponse = await new Promise((resolve) => {
      clientA.emit("room:create", resolve);
    });

    if (!roomA.success) {
      throw new Error("部屋の作成に失敗しました");
    }

    const roomB: JoinRoomResponse = await new Promise((resolve) => {
      clientB.emit(
        "room:join",
        { roomCode: roomA.roomCode },
        resolve
      );
    });

    if (!roomB.success) {
      throw new Error("部屋への参加に失敗しました");
    }

    if (!roomB.peerSessionId) {
      throw new Error("peerSessionIdが生成されていません");
    }

    return {
      clientA,
      clientB,
      roomCode: roomA.roomCode,
      peerSessionId: roomB.peerSessionId,
    };
  }

  // テスト用Signalを作成する
  function createOffer(
    roomCode: string,
    peerSessionId: string
  ): SignalRequest {
    return {
      roomCode,
      peerSessionId,
      to: 2,
      signal: {
        kind: "offer",
        sdp: "test-offer-sdp",
      },
    };
  }

  // テスト1：Offerの中継
  it("プレイヤー1のOfferをプレイヤー2に中継できる", async () => {
    const {
      clientA,
      clientB,
      roomCode,
      peerSessionId,
    } = await createTwoPlayers();

    const received = new Promise<SignalNotice>((resolve) => {
      clientB.once("webrtc:signal", resolve);
    });

    const request = createOffer(roomCode, peerSessionId);

    const response: SignalResponse = await new Promise((resolve) => {
      clientA.emit("webrtc:signal", request, resolve);
    });

    expect(response).toEqual({ success: true });

    expect(await received).toEqual({
      roomCode,
      peerSessionId,
      from: 1,
      signal: {
        kind: "offer",
        sdp: "test-offer-sdp",
      },
    });
  });

  // テスト2：Answerの中継
  it("プレイヤー2のAnswerをプレイヤー1に中継できる", async () => {
    const {
      clientA,
      clientB,
      roomCode,
      peerSessionId,
    } = await createTwoPlayers();

    const received = new Promise<SignalNotice>((resolve) => {
      clientA.once("webrtc:signal", resolve);
    });

    const request: SignalRequest = {
      roomCode,
      peerSessionId,
      to: 1,
      signal: {
        kind: "answer",
        sdp: "test-answer-sdp",
      },
    };

    const response: SignalResponse = await new Promise((resolve) => {
      clientB.emit("webrtc:signal", request, resolve);
    });

    expect(response).toEqual({ success: true });

    expect(await received).toEqual({
      roomCode,
      peerSessionId,
      from: 2,
      signal: {
        kind: "answer",
        sdp: "test-answer-sdp",
      },
    });
  });

  // テスト3：ICE Candidateの中継
  it("ICE Candidateを相手に中継できる", async () => {
    const {
      clientA,
      clientB,
      roomCode,
      peerSessionId,
    } = await createTwoPlayers();

    const received = new Promise<SignalNotice>((resolve) => {
      clientB.once("webrtc:signal", resolve);
    });

    const request: SignalRequest = {
      roomCode,
      peerSessionId,
      to: 2,
      signal: {
        kind: "ice",
        candidate: "candidate:test",
        sdpMid: "0",
        sdpMLineIndex: 0,
        usernameFragment: "test",
      },
    };

    const response: SignalResponse = await new Promise((resolve) => {
      clientA.emit("webrtc:signal", request, resolve);
    });

    expect(response).toEqual({ success: true });

    expect(await received).toEqual({
      roomCode,
      peerSessionId,
      from: 1,
      signal: request.signal,
    });
  });

  // テスト4：Serviceのエラーを返す
  it("不正なSignalの場合はエラーを返す", async () => {
    const {
      clientA,
      roomCode,
      peerSessionId,
    } = await createTwoPlayers();

    const request = createOffer(roomCode, "old-session");

    const response: SignalResponse = await new Promise((resolve) => {
      clientA.emit("webrtc:signal", request, resolve);
    });

    expect(response).toEqual({
      success: false,
      error: "STALE_PEER_SESSION",
    });
  });

  // テスト5：Callbackが関数でない場合
  it("Callbackが関数でない場合は処理を行わない", async () => {
    const { clientA } = await createTwoPlayers();

    const request = createOffer("123456", "test-session");

    // Callbackを渡さずにイベントを送信する
    clientA.emit(
      "webrtc:signal",
      request,
      undefined as never
    );

    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(clientA.connected).toBe(true);
  });

  // テスト6：Serviceで例外が発生した場合
  it("Serviceで例外が発生した場合はINTERNAL_ERRORを返す", async () => {
    const {
      clientA,
      roomCode,
      peerSessionId,
    } = await createTwoPlayers();

    vi.spyOn(WebRTCService.prototype, "route")
      .mockImplementation(() => {
        throw new Error("テスト用エラー");
      });

    const request = createOffer(roomCode, peerSessionId);

    const response: SignalResponse = await new Promise((resolve) => {
      clientA.emit("webrtc:signal", request, resolve);
    });

    expect(response).toEqual({
      success: false,
      error: "INTERNAL_ERROR",
    });

    vi.restoreAllMocks();
  });
});
