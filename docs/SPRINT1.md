# Sprint 1 実装対応表（v2.0）

原本は同じフォルダのPDF。矛盾時は原本を優先する。以下は実装の対応関係であり、試験合格報告ではない。

## 責務と通信

`View → RoomViewModel → RoomModel → Client RoomSocket → Server RoomSocket → RoomService → RoomRepository`。
RoomViewModel / RoomModel / Client RoomSocket / RoomService / RoomRepository は各ファイル末尾でインスタンス生成。Server RoomSocketは接続単位。Appは画面切替と購読を管理する。状態の正本はサーバーのMap。

| イベント | 引数順序 | 応答・通知 |
|---|---|---|
| room:create | callback | 保存→join→reply |
| room:join | {roomCode}, callback | 保存→join→reply→対象室へ通知 |
| room:leave | callback | 保存/削除→leave→reply→残員へ通知 |
| room:updated | RoomState | 対象室全員、退出後は残員のみ |
| disconnect | Socket.IO標準 | 所属整理→残員へ通知 |

部屋番号は000000〜999999の文字列。クライアントはtrim後6桁検証。サーバーは入力を実行時検証。作成は既存所属なら既存室を返す。参加は不正入力→所属判定→存在判定→満員判定→保存の順。退出は未所属でも成功。0人の部屋は削除。DISCONNECTEDはクライアント側のエラー。

## UI

| 画面 | 実装 |
|---|---|
| UI01 タイトル | TitleView / MenuButton |
| UI02 部屋選択 | RoomView / RoomChoiceButtons |
| UI03 コード入力 | RoomView / RoomCodeInput |
| UI04 コード表示 | RoomView / RoomCodeDisplay |
| UI05 待機 | WaitingView / PlayerStatus |

Appのローカル画面状態はtitle/choice/input。入室中は人数1→表示、人数2→待機。退出成功・切断は部屋選択。再接続しても自動復帰しない。Noticeは固定エラー文言を表示し、応答待ち中は操作を無効化する。別室の更新通知は無視する。

## 受入試験（コード収録、未実行）

| 番号 | テストファイル | 対象数 |
|---|---|---:|
| F01–F09 | client/tests/views/App.test.tsx | 9 |
| F10–F17, F20 | client/tests/viewmodels/RoomViewModel.test.ts | 9 |
| F21–F22 | client/tests/models/RoomModel.test.ts | 2 |
| F23, F25–F26 | client/tests/sockets/RoomSocket.test.ts | 3 |
| B01–B06 | server/tests/repositories/RoomRepository.test.ts | 6 |
| B07–B20 | server/tests/services/RoomService.test.ts | 14 |
| B21–B30 | server/tests/sockets/RoomSocket.test.ts | 10 |
| I01–I08, I10 | tests/e2e/room.test.ts | 9 |
| 合計 | 補足テストを除く | 62 |

## Definition of Done

- [x] 共通型のソース作成
- [x] 通信契約のソース反映
- [x] フロント実装ソース作成
- [x] バック実装ソース作成
- [ ] 単体テスト全成功
- [ ] 結合・E2Eテスト全成功
- [ ] 依存込み型検査成功
- [ ] 全体ビルド成功
- [ ] 2ブラウザで動作確認
- [x] README・実装対応表作成（原設計書も同梱）
- [ ] main統合

上記チェック済み項目は作成状況のみ。実動作は未確認。初回に正規のlockfileを生成し、全検証後に統合すること。
