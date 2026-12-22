import { makeAutoObservable } from "mobx";
import { roomModel } from "../models/RoomModel";
import type {
  ErrorCode, CreateRoomCallback, JoinRoomCallback, LeaveRoomCallback,
  RoomUpdatedCallback, ConnectionCallback,
} from "../../../shared/types";

export class RoomViewModel {
  roomCode: string = "";
  inputRoomCode: string = "";
  playerName: string = ""; // ← 追加：入力したプレイヤー名を保持
  playerCount: 0 | 1 | 2 = 0;
  isJoined: boolean = false;
  isLoading: boolean = false;
  isConnected: boolean = false;
  error: ErrorCode | null = null;
  private readonly model = roomModel;

  constructor() {
    makeAutoObservable<this, "model">(this, { model: false });
  }

  setInputRoomCode(value: string): void {
    this.inputRoomCode = value;
  }

  // ← 追加：入力欄から名前を更新するメソッド
  setPlayerName(value: string): void {
    this.playerName = value;
  }

  createRoom(): void {
    if (this.isLoading) return;
    this.error = null;
    if (!this.isConnected) { this.error = "DISCONNECTED"; return; }
    this.isLoading = true;
    this.model.prepareCreateRoom(this.createRoomCallback);
  }

  joinRoom(): void {
    if (this.isLoading) return;
    this.error = null;
    if (!this.isConnected) { this.error = "DISCONNECTED"; return; }
    this.isLoading = true;
    this.model.prepareJoinRoom(this.inputRoomCode, this.joinRoomCallback);
  }

  leaveRoom(): void {
    if (this.isLoading) return;
    this.error = null;
    if (!this.isConnected) { this.error = "DISCONNECTED"; return; }
    this.isLoading = true;
    this.model.prepareLeaveRoom(this.leaveRoomCallback);
  }

  start(): void {
    this.model.subscribeRoomUpdated(this.updateRoomCallback);
    this.model.subscribeConnection(this.connectionCallback);
  }

  dispose(): void {
    this.model.unsubscribeRoomUpdated(this.updateRoomCallback);
    this.model.unsubscribeConnection(this.connectionCallback);
  }

  private resetRoom(): void {
    this.roomCode = "";
    this.inputRoomCode = "";
    this.playerCount = 0;
    this.isJoined = false;
    this.isLoading = false;
    // playerName はリセットせず保持する（退出しても打ち直さなくてOK）
  }

  private createRoomCallback: CreateRoomCallback = (r) => {
    if (r.success) {
      this.roomCode = r.roomCode;
      this.playerCount = r.playerCount;
      this.isJoined = true;
      this.error = null;
    } else {
      this.error = r.error;
    }
    this.isLoading = false;
  };

  private joinRoomCallback: JoinRoomCallback = (r) => {
    if (r.success) {
      this.roomCode = r.roomCode;
      this.playerCount = r.playerCount;
      this.isJoined = true;
      this.error = null;
    } else {
      this.error = r.error;
    }
    this.isLoading = false;
  };

  private leaveRoomCallback: LeaveRoomCallback = (r) => {
    if (r.success) {
      this.resetRoom();
      this.error = null;
    } else {
      this.error = r.error;
    }
    this.isLoading = false;
  };

  private updateRoomCallback: RoomUpdatedCallback = (state) => {
    if (!this.isJoined || this.roomCode !== state.roomCode) return;
    this.playerCount = state.playerCount;
  };

  private connectionCallback: ConnectionCallback = (connected) => {
    // 初回購読時の未接続は、実際の切断とは区別する。
    const wasConnected = this.isConnected;
    this.isConnected = connected;
    if (!connected && (wasConnected || this.isJoined || this.isLoading)) {
      this.resetRoom();
      this.error = "DISCONNECTED";
    }
  };
}

export const roomVM = new RoomViewModel();