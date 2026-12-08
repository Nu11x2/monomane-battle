import { test, expect, type Browser, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const codeDisplay = (page: Page) => page.getByLabel('招待コード', { exact: true });
const choice = (page: Page) => page.getByRole('heading', { name: '部屋選択画面' });
const waiting = (page: Page) => page.getByRole('heading', { name: '待機画面' });
const error = (page: Page) => page.getByRole('alert');

// 各プレイヤーは独立したブラウザコンテキストで操作する。
// 初回接続の完了だけは、Viteの実際の共有VMを参照して待機する。
function connected(page: Page): Promise<boolean> {
  return page.evaluate(async () => {
    const path = '/src/viewmodels/RoomViewModel.ts';
    const { roomVM } = await import(path) as { roomVM: { isConnected: boolean } };
    return roomVM.isConnected;
  });
}
async function openPlayer(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('http://localhost:5173');
  await expect(page.getByRole('heading', { name: 'モノマネバトル' })).toBeVisible();
  await expect.poll(() => connected(page)).toBe(true);
  await button(page, '友達と遊ぶ').click();
  await expect(choice(page)).toBeVisible();
  return page;
}
async function createRoom(page: Page): Promise<string> {
  await expect(choice(page)).toBeVisible();
  await button(page, '部屋を作る').click();
  await expect(codeDisplay(page)).toHaveText(/^\d{6}$/);
  await expect(page.getByText('参加人数：1/2', { exact: true })).toBeVisible();
  return (await codeDisplay(page).innerText()).trim();
}
async function joinRoom(page: Page, code: string): Promise<void> {
  await expect(choice(page)).toBeVisible();
  await button(page, '部屋を探す').click();
  await page.getByLabel('コード入力').fill(code);
  await button(page, '参加する').click();
}
async function expectWaiting(page: Page): Promise<void> {
  await expect(waiting(page)).toBeVisible();
  await expect(page.getByText('2/2人', { exact: true })).toBeVisible();
  await expect(page.getByText('Player A', { exact: true })).toBeVisible();
  await expect(page.getByText('Player B', { exact: true })).toBeVisible();
}
async function leaveRoom(page: Page): Promise<void> {
  await button(page, '退出する').click();
  await expect(choice(page)).toBeVisible();
}
async function expectOne(page: Page, code: string): Promise<void> {
  await expect(codeDisplay(page)).toHaveText(code);
  await expect(page.getByText('参加人数：1/2', { exact: true })).toBeVisible();
}
// I10のみ、ページを再読み込みせず実際のEngine.IO接続を閉じる。
// テスト用に既存のprivateフィールドを参照する。本番コードへのテストフック追加は不要。
async function closeTransport(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const path = '/src/sockets/RoomSocket.ts';
    const { roomSocket } = await import(path) as {
      roomSocket: { socket: { io: { engine: { close(): void } } } };
    };
    roomSocket.socket.io.engine.close();
  });
}

test.describe('Sprint 1 E2E', () => {
  const pages = new Set<Page>();
  async function player(browser: Browser) {
    const page = await openPlayer(browser); pages.add(page); return page;
  }
  async function two(browser: Browser) {
    const a = await player(browser); const b = await player(browser);
    const code = await createRoom(a); await joinRoom(b, code);
    await expectWaiting(a); await expectWaiting(b); return { a, b, code };
  }
  test.afterEach(async () => {
    for (const page of pages) await page.context().close();
    pages.clear();
  });
  test('I01 Aが作成し6桁表示', async ({ browser }) => {
    const a = await player(browser);
    expect(await createRoom(a)).toMatch(/^\d{6}$/);
    await leaveRoom(a);
  });
  test('I02 Bがコード入力で参加', async ({ browser }) => {
    const a = await player(browser); const b = await player(browser);
    const code = await createRoom(a); await joinRoom(b, code);
    await expectWaiting(b); await expectWaiting(a);
  });
  test('I03 両者2人・待機画面', async ({ browser }) => {
    const { a, b } = await two(browser);
    await expectWaiting(a); await expectWaiting(b);
  });
  test('I04 存在しない部屋に参加不可', async ({ browser }) => {
    const a = await player(browser); const b = await player(browser);
    // 実際に削除されたコードを使い、ランダム生成との偶然の一致を避ける。
    const code = await createRoom(a); await leaveRoom(a);
    await joinRoom(b, code);
    await expect(error(b)).toHaveText('部屋が見つかりません');
    await expect(b.getByRole('heading', { name: '部屋参加画面' })).toBeVisible();
  });
  test('I05 Cの参加拒否', async ({ browser }) => {
    const { a, b, code } = await two(browser); const c = await player(browser);
    await joinRoom(c, code);
    await expect(error(c)).toHaveText('この部屋は満員です');
    await expectWaiting(a); await expectWaiting(b);
  });
  test('I06 A退出でBが1人、B退出で空室削除', async ({ browser }) => {
    const { a, b, code } = await two(browser);
    await leaveRoom(a); await expectOne(b, code); await leaveRoom(b);
    await joinRoom(a, code); await expect(error(a)).toHaveText('部屋が見つかりません');
  });
  test('I07 A切断後Bが1人', async ({ browser }) => {
    const { a, b, code } = await two(browser);
    await a.context().close(); pages.delete(a);
    await expectOne(b, code);
  });
  test('I08 異なる部屋の独立', async ({ browser }) => {
    const a = await player(browser); const b = await player(browser); const c = await player(browser);
    const code = await createRoom(a); const other = await createRoom(c);
    expect(other).not.toBe(code);
    await joinRoom(b, code); await expectWaiting(a); await expectWaiting(b); await expectOne(c, other);
    await leaveRoom(a); await expectOne(b, code); await expectOne(c, other);
  });
  test('I10 再接続で部屋選択・自動復帰なし', async ({ browser }) => {
    const { a, b, code } = await two(browser);
    await closeTransport(a);
    await expect(choice(a)).toBeVisible();
    await expect(error(a)).toHaveText('サーバーとの接続が切断されました');
    await expectOne(b, code);
    await expect.poll(() => connected(a)).toBe(true);
    await expect(choice(a)).toBeVisible();
    await expectOne(b, code);
    expect(await createRoom(a)).not.toBe(code);
    await expectOne(b, code);
  });
});
