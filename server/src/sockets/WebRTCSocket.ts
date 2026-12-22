import type { Server, Socket } from "socket.io";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SignalRequest,
  SignalCallback,
} from "../../../shared/types.js";
import { webRTCService } from "../services/WebRTCService.js";

type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents>;
type TypedServer = Server<ClientToServerEvents, ServerToClientEvents>;

export class WebRTCSocket {
  private readonly socket: TypedSocket;
  private readonly io: TypedServer;
  private readonly service = webRTCService;

  constructor(socket: TypedSocket, io: TypedServer) {
    this.socket = socket;
    this.io = io;
  }

  register(): void {
    this.socket.on("webrtc:signal", this.receiveSignal);
  }

  private receiveSignal = (data: SignalRequest, cb: SignalCallback): void => {
    if (typeof cb !== "function") return;

    let route;
    try {
      route = this.service.route(data, this.socket.id);
    } catch {
      cb({ success: false, error: "INTERNAL_ERROR" });
      return;
    }

    cb(route.response);

    if (route.response.success && route.targetId && route.notice) {
      this.io.to(route.targetId).emit("webrtc:signal", route.notice);
    }
  };
}
