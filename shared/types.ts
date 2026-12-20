
export type PlayerNumber = 1 | 2;

export type RoomPhase = "waiting" | "started";

export interface Player {
  id: string;
  playerNumber: PlayerNumber;
  isReady: boolean;
}

export interface Room {
  roomCode: string;
  players: Player[];
  phase: RoomPhase;
  gameId: string | null;
  peerSessionId: string | null;
}

export interface RoomState {
  roomCode: string;
  playerCount: 1 | 2;
  player1Ready: boolean;
  player2Ready: boolean;
  phase: RoomPhase;
  gameId: string | null;
  peerSessionId: string | null;
}

export interface JoinRoomRequest {
  roomCode: string;
}

export interface ReadyRequest {
  ready: boolean;
}

export interface GameStarted {
  roomCode: string;
  gameId: string;
  startsAt: number;
  poseIds: [number, number, number];
}

export type ErrorCode =
  | "INVALID_ROOM_CODE"
  | "ROOM_NOT_FOUND"
  | "ROOM_FULL"
  | "ALREADY_IN_ROOM"
  | "ROOM_CREATE_FAILED"
  | "INTERNAL_ERROR"
  | "DISCONNECTED"
  | "INVALID_READY"
  | "NOT_IN_ROOM"
  | "NOT_ENOUGH_PLAYERS"
  | "GAME_ALREADY_STARTED"
  | "GAME_CANCELLED"
  | "INVALID_SIGNAL"
  | "STALE_PEER_SESSION"
  | "PEER_NOT_FOUND"
  | "CAMERA_UNAVAILABLE"
  | "RTC_CONNECTION_FAILED";

export type Failure = {
  success: false;
  error: ErrorCode;
};

export type CreateRoomResponse =
  ({ success: true; playerNumber: PlayerNumber } & RoomState) | Failure;

export type JoinRoomResponse = CreateRoomResponse;

export type LeaveRoomResponse =
  { success: true } | Failure;

export type ReadyResponse =
  ({ success: true } & RoomState) | Failure;

export type CreateRoomCallback =
  (r: CreateRoomResponse) => void;

export type JoinRoomCallback =
  (r: JoinRoomResponse) => void;

export type LeaveRoomCallback =
  (r: LeaveRoomResponse) => void;

export type ReadyCallback =
  (r: ReadyResponse) => void;

export type RoomUpdatedCallback =
  (s: RoomState) => void;

export type ConnectionCallback =
  (connected: boolean) => void;

export type GameStartedCallback =
  (g: GameStarted) => void;

// WebRTCシグナル
export type Signal =
  | { kind: "offer"; sdp: string }
  | { kind: "answer"; sdp: string }
  | {
      kind: "ice";
      candidate: string;
      sdpMid: string | null;
      sdpMLineIndex: number | null;
      usernameFragment: string | null;
    };

export interface SignalRequest {
  roomCode: string;
  peerSessionId: string;
  to: PlayerNumber;
  signal: Signal;
}

export interface SignalNotice {
  roomCode: string;
  peerSessionId: string;
  from: PlayerNumber;
  signal: Signal;
}

export type SignalResponse = { success: true } | Failure;

export type SignalCallback = (r: SignalResponse) => void;

export type SignalNoticeCallback = (s: SignalNotice) => void;

// DataChannel画像転送
export type PoseIndex = 0 | 1 | 2;

export type ImagePurpose = "test" | "capture";

export type ImagePacket =
  | {
      type: "begin";
      transferId: string;
      purpose: ImagePurpose;
      gameId: string | null;
      poseIndex: PoseIndex | null;
      byteLength: number;
      chunks: number;
    }
  | {
      type: "chunk";
      transferId: string;
      index: number;
      base64: string;
    }
  | {
      type: "end";
      transferId: string;
    }
  | {
      type: "received";
      transferId: string;
      ok: boolean;
    };

export const IMAGE_MAX_BYTES = 512 * 1024;
export const IMAGE_CHUNK_BYTES = 8192;
export const IMAGE_RECEIVE_MS = 15000;

export interface ClientToServerEvents {
  "room:create": (reply: CreateRoomCallback) => void;
  "room:join": (
    data: JoinRoomRequest,
    reply: JoinRoomCallback
  ) => void;
  "room:leave": (reply: LeaveRoomCallback) => void;
  "player:ready": (
    data: ReadyRequest,
    reply: ReadyCallback
  ) => void;
  "webrtc:signal": (
    data: SignalRequest,
    reply: SignalCallback
  ) => void;
}

export interface ServerToClientEvents {
  "room:updated": RoomUpdatedCallback;
  "game:started": GameStartedCallback;
  "webrtc:signal": SignalNoticeCallback;
}
