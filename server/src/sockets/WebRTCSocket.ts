
import type { Server, Socket } from "socket.io";

import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SignalCallback,
} from "@monomane/shared";

import {
  webRTCService,
  WebRTCService,
} from "../services/WebRTCService.js";

export class WebRTCSocket {
  constructor(
    private readonly socket: Socket<
      ClientToServerEvents,
      ServerToClientEvents
    >,
    private readonly io: Server<
      ClientToServerEvents,
      ServerToClientEvents
    >,
    private readonly service: WebRTCService = webRTCService
  ) {}

  // イベントを登録する
  register(): void {
    this.socket.on("webrtc:signal", this.receiveSignal);
  }

  // WebRTCシグナリング情報を受信する
  private receiveSignal = (
    data: unknown,
    cb: SignalCallback
  ): void => {
    if (typeof cb !== "function") return;

    try {
      const result = this.service.route(data, this.socket.id);

      // 送信元に処理結果を返す
      cb(result.response);

      // 検証に成功した場合、相手のSocketに情報を送信する
      if (
        result.response.success &&
        result.targetSocketId !== null &&
        result.notice !== null
      ) {
        this.io
          .to(result.targetSocketId)
          .emit("webrtc:signal", result.notice);
      }
    } catch {
      cb({
        success: false,
        error: "INTERNAL_ERROR",
      });
    }
  };
}
