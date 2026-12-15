
export interface Player {
  id: string;
}

export interface Room {
  roomCode: string;
  players: Player[];
}

export interface RoomState {
  roomCode: string;
  playerCount: 1 | 2;
}

export interface JoinRoomRequest {
  roomCode: string;
}

export type ErrorCode =
  | "INVALID_ROOM_CODE"
  | "ROOM_NOT_FOUND"
  | "ROOM_FULL"
  | "ALREADY_IN_ROOM"
  | "ROOM_CREATE_FAILED"
  | "INTERNAL_ERROR"
  | "DISCONNECTED";

export type Failure = {
  success: false;
  error: ErrorCode;
};

export type CreateRoomResponse =
  ({ success: true } & RoomState) | Failure;

export type JoinRoomResponse = CreateRoomResponse;

export type LeaveRoomResponse =
  { success: true } | Failure;

export type CreateRoomCallback =
  (r: CreateRoomResponse) => void;

export type JoinRoomCallback =
  (r: JoinRoomResponse) => void;

export type LeaveRoomCallback =
  (r: LeaveRoomResponse) => void;

export type RoomUpdatedCallback =
  (s: RoomState) => void;

export type ConnectionCallback =
  (connected: boolean) => void;

export interface ClientToServerEvents {
  "room:create": (reply: CreateRoomCallback) => void;
  "room:join": (
    data: JoinRoomRequest,
    reply: JoinRoomCallback
  ) => void;
  "room:leave": (reply: LeaveRoomCallback) => void;
}

export interface ServerToClientEvents {
  "room:updated": RoomUpdatedCallback;
}

