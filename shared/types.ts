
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
}

export interface RoomState {
  roomCode: string;
  playerCount: 1 | 2;
  player1Ready: boolean;
  player2Ready: boolean;
  phase: RoomPhase;
  gameId: string | null;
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
  | "GAME_CANCELLED";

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
}

export interface ServerToClientEvents {
  "room:updated": RoomUpdatedCallback;
  "game:started": GameStartedCallback;
}
