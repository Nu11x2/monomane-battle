# monomane-battle — Sprint 1

ブラウザ上で動作する1対1のポーズ対戦ゲーム。Sprint 1では6桁の招待コードを使った部屋作成・参加・待機・退出・切断までを実装する。

基準: `docs/monomane_sprint1_view_components.pdf` (2026-12-08 / Sprint 1 v2.0)。既存の [Nu11x2/monomane-battle](https://github.com/Nu11x2/monomane-battle) のnpm Workspaces、起動コマンド、ESLint、`.npmrc`の考え方を維持しつつ、設計書に合わせて依存関係・構造を更新した独立したソース一式。GitHubの内容を直接更新するものではない。

## 技術・構成

- Node.js 24 / npm 11 / TypeScript 5.9 / ESM / strict
- React 19 + Vite 7 + MobX 6 + mobx-react-lite 4
- Node.js HTTP + Socket.IO 4.8 (Express・DBなし)
- Vitest 4 + React Testing Library 16 + Playwright 1
- npm Workspaces: `client`, `server`, `shared`
- 既存のESLintはTypeScript 5.9 / Vite 7に合わせて系列を調整

```text
monomane-battle/
├── package.json
├── package-lock.json           # 初回 npm install で生成（配布には未同梱）
├── .nvmrc / .npmrc / .gitignore
├── tsconfig.json               # ルート/E2Eの型検査
├── playwright.config.ts
├── client/
│   ├── package.json / index.html / tsconfig.json
│   ├── vite.config.ts / vitest.config.ts / eslint.config.js / .env.example
│   ├── src/
│   │   ├── main.tsx / App.tsx
│   │   ├── views/ / components/ / ui/
│   │   ├── viewmodels/RoomViewModel.ts
│   │   ├── models/RoomModel.ts
│   │   └── sockets/RoomSocket.ts
│   └── tests/
├── server/
│   ├── package.json / tsconfig.json / tsconfig.build.json
│   ├── vitest.config.ts / .env.example
│   ├── src/
│   │   ├── index.ts
│   │   ├── sockets/RoomSocket.ts
│   │   ├── services/RoomService.ts
│   │   └── repositories/RoomRepository.ts
│   └── tests/
├── shared/
│   ├── package.json
│   └── types.ts
├── tests/e2e/room.test.ts
└── docs/
```

## 環境構築（macOS / zsh）

ZIPを展開し、ルートで実行する。既存リポジトリに反映する場合は作業ブランチで差分を確認し、既存の `.git` を保持する。旧版の `package-lock.json` は新しい依存関係と一致しないため流用しない。

```bash
cd monomane-battle
nvm install
nvm use
node -v
npm -v
cp client/.env.example client/.env
cp server/.env.example server/.env
npm install
npx playwright install chromium
```

初回のみ `npm install` でルートの `package-lock.json` を生成し、チームで確認の上コミットする。以降は全員が同じNode.js 24系のパッチ版とnpm 11系を使用し、`npm ci` を実行する。必要なら初回環境構築時に `.nvmrc` と engines を合意したパッチへ固定する。LinuxのPlaywright実行環境では必要に応じ `npx playwright install --with-deps chromium` を使用する。

## 開発サーバー

```bash
npm run dev
```

または別のターミナルで `npm run dev:server` と `npm run dev:client` を実行する。ブラウザで http://localhost:5173 を開く。サーバーは http://localhost:3000 で待機する。2つのブラウザウィンドウで一方が部屋を作り、他方が表示コードで参加する。

`client/.env`:

```dotenv
VITE_SOCKET_URL=http://localhost:3000
```

`server/.env`:

```dotenv
PORT=3000
CLIENT_ORIGIN=http://localhost:5173
NODE_ENV=development
```

学内サーバーなどに公開する場合はクライアントのURLと許可するOriginを実際のものへ変更し、HTTPSの終端・プロキシなどは別途設定する。今回の提供物はローカル開発用。

## コマンド

| コマンド | 内容 |
|---|---|
| `npm run dev` | client / server を同時起動 |
| `npm run dev:client` / `npm run dev:server` | 個別起動 |
| `npm run lint` | クライアントのESLint |
| `npm run typecheck` | client / server / E2E の型検査 |
| `npm run build` | client / server のビルド |
| `npm run start:server` | ビルドしたサーバーを起動 |
| `npm run test:client` | フロントの単体テスト |
| `npm run test:server` | バックの単体・Socket通信テスト |
| `npm run test:e2e` | Playwrightの実ブラウザテスト |
| `npm test` | 上記3種類のテストを順番に実行 |
| `npm run deps:list` / `deps:check` | 依存一覧 / 更新の確認 |
| `npm run deps:update` | 依存更新（変更をレビューする） |
| `npm run deps:audit` / `deps:fix` | npm audit / audit fix（差分をレビューする） |

E2Eは専用サーバーを自動起動する。事前に3000・5173番ポートで動作する他のサーバーを停止する。Chromiumの独立コンテキストでA/B/Cを再現する。I10では既存のSocket.IO transportを閉じて実際の再接続を起こす。テストの待機処理はアプリ本体のタイムアウト／再試行機能ではない。

## 分業・Git運用

設計書に従い、共通設定と `shared/types.ts` を先に develop へ統合し、`feature/sprint1-frontend` / `feature/sprint1-backend` からPRする。共通契約の変更は双方合意。統合前に `npm run typecheck`、`npm run build`、`npm test`、2ブラウザでの手動確認を行う。既存のGitHubにpush・main統合する操作は本配布物では行っていない。

## 実装範囲・検証状況

- UI01〜05、6桁コード、最大2人、固定エラー文言、退出・切断、再接続時の自動復帰なしを実装。
- 通信契約・メソッドシグネチャはPDFのv2.0を優先。状態の正本はサーバー。
- F01〜F26の対象23件、B01〜B30の30件、I01〜I10の対象9件（計62項目）に対応するテストコードを収録。F18/F19/F24/I09は対象外。補足単体テストあり。
- アプリ側のタイムアウト、応答期限、再試行、同時要求の競合対策・排他制御、MediaPipe・WebRTC等のゲーム処理は対象外。
- 作成環境では依存レジストリに接続できず、lockfile生成、依存込み型検査、全テスト、ビルド、ブラウザ実行は未完了。架空のlockfileは付属させていない。既存GitHubはWeb閲覧で確認した範囲を参考にしており、git cloneは未実施（DNS失敗）。
- 受入試験と完了条件は `docs/SPRINT1.md` を参照。
