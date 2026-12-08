import type { ErrorCode } from "../../../../shared/types";

const messages: Record<ErrorCode, string> = {
  INVALID_ROOM_CODE: "6桁の部屋番号を入力してください",
  ROOM_NOT_FOUND: "部屋が見つかりません",
  ROOM_FULL: "この部屋は満員です",
  ALREADY_IN_ROOM: "すでに別の部屋に参加しています",
  ROOM_CREATE_FAILED: "部屋の作成に失敗しました",
  INTERNAL_ERROR: "エラーが発生しました",
  DISCONNECTED: "サーバーとの接続が切断されました",
};

export function Notice({ error, isLoading }: { error: ErrorCode | null; isLoading: boolean }) {
  return <>
    {error && <p className="notice error" role="alert">{messages[error]}</p>}
    {isLoading && <p className="notice" role="status">通信中…</p>}
  </>;
}
