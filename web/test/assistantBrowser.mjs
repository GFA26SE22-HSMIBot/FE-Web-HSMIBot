// Optional smoke test. Set TEST_WEB_ORIGIN to a local Vite server and TEST_CHROME to Chrome.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const origin = process.env.TEST_WEB_ORIGIN ?? 'http://127.0.0.1:4189';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
const browser = await chromium.launch({ headless: true, executablePath: process.env.TEST_CHROME });
const page = await browser.newPage({ viewport: { width: 1440, height: 930 } });
page.setDefaultTimeout(8500);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const now = new Date().toISOString();
const house = {
  house: { houseId: 3, houseName: 'Nhà của An', status: 'ACTIVE' },
  membership: { houseMemberId: 1, accountId: 1, displayName: 'An', role: 'OWNER', status: 'ACTIVE' },
};
const account = {
  accountId: 1,
  email: 'owner@example.test',
  fullName: 'An',
  status: 'ACTIVE',
  systemRole: 'USER',
  emailVerified: true,
  hasPassword: true,
};
const robot = { robotId: 9, houseId: 3, robotName: 'HSMIBot', status: 'ONLINE', serialNumber: 'TEST' };
const zones = ['Phòng khách', 'Phòng ngủ 1', 'Phòng ngủ 2', 'Sân trước'].map((name, i) => ({
  name,
  zoneId: i + 1,
  zoneKey: 'area' + i,
  zoneType: 'SPEED',
}));
const points = zones.map((z, i) => ({
  name: ['Ghế sofa', 'Bàn học', 'Cửa sổ', 'Cổng chính'][i],
  endpointType: 'WAYPOINT',
  zoneId: z.zoneId,
  endpointId: i + 1,
  endpointKey: 'p' + i,
}));
points.push({ name: 'Trạm sạc', endpointType: 'CHARGER', endpointId: 5, endpointKey: 'EP_DOCK' });
let mission = null,
  last = null,
  online = true,
  count = 0,
  map = 4,
  chatId = 0;
const commands = [],
  cancellations = [];
await page.addInitScript(() => {
  localStorage.setItem('hsmibot_lang', 'vi');
  localStorage.setItem(
    'hsmibot_user',
    JSON.stringify({
      id: 'usr_1',
      name: 'An',
      email: 'owner@example.test',
      role: 'admin',
      systemRole: 'USER',
    }),
  );
  localStorage.setItem('hsmibot_selected_house_id', '3');
  localStorage.setItem(
    'hsmibot_access_token',
    'example.' + btoa(JSON.stringify({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 })) + '.example',
  );
});
await page.routeWebSocket('**/*', (ws) => ws.close());
await page.route('**/*', async (route) => {
  const r = route.request(),
    url = new URL(r.url()),
    p = url.pathname;
  if (url.origin !== origin) return route.abort();
  if (!p.startsWith('/api/')) return route.continue();
  const send = (data) => route.fulfill({ json: { data } });
  const req = r.postData() ? r.postDataJSON() : {};
  if (p === '/api/accounts/me') return send(account);
  if (p === '/api/houses')
    return send({ items: [house], totalElements: 1, totalPages: 1, page: 0, size: 50 });
  if (p.endsWith('/invitations/me')) return send({ items: [], totalElements: 0, totalPages: 0 });
  if (p.endsWith('/map')) return send({ mapId: map, houseId: 3, status: 'READY' });
  if (p.endsWith('/zones')) return send(zones);
  if (p.endsWith('/endpoints')) return send(points);
  if (p.endsWith('/robots')) return send([robot]);
  if (p.endsWith('/robots/status'))
    return send([
      { robotId: 9, online, source: 'DATABASE', pose: null, batteryLevel: null, navigation: null },
    ]);
  if (p.endsWith('/ai-conversations/bootstrap')) return send({ conversations: [], activeConversation: null });
  if (p.endsWith('/ai-conversations') || p.endsWith('/messages')) {
    const append = p.endsWith('/messages');
    if (!append) chatId++;
    return send({
      id: chatId,
      title: 'Tuần tra nhà',
      createdAt: now,
      updatedAt: now,
      messages: append ? [{ ...req, createdAt: now, id: ++count }] : [],
    });
  }
  if (p.endsWith('/voice-commands/activity')) return send({ busy: !!mission, mission });
  if (p.endsWith('/voice-commands')) {
    commands.push(req);
    const base = { intent: 'PATROL_LOCATION', robotId: 9, options: [], message: 'Yêu cầu tuần tra' };
    if (req.cancelConfirmed && mission) {
      last = { ...mission, status: 'CANCELLED' };
      mission = null;
      return send({
        ...base,
        status: 'CANCELLATION_PENDING',
        executionState: 'NOT_DISPATCHED',
        missionId: last.id,
      });
    }
    if (req.prepareOnly)
      return send({ ...base, status: 'READY_FOR_LOCALIZATION', executionState: 'NOT_DISPATCHED' });
    mission = {
      id: 100 + commands.length,
      houseId: 3,
      robotId: 9,
      triggerType: 'VOICE_COMMAND',
      requestedByAccountId: 1,
      requestedByName: 'An',
      status: 'RUNNING',
      name: 'Tuần tra ' + (req.selectedOptionId === 'ZONE:1' ? 'phòng khách' : 'phòng ngủ'),
      startedAt: now,
    };
    return send({
      ...base,
      status: 'ACCEPTED',
      missionId: mission.id,
      executionState: 'RUNNING',
      stage: 'EXECUTING',
    });
  }
  if (p.includes('/localization/'))
    return send({
      requestId: 'req',
      status: 'ACCEPTED',
      code: p.endsWith('/auto') ? 'AUTO_LOCALIZE_PUBLISHED' : 'LOCALIZATION_CONFIRMED',
    });
  if (p.endsWith('/cancel')) {
    cancellations.push(p);
    last = { ...mission, status: 'CANCELLED' };
    mission = null;
    return send(last);
  }
  if (p.endsWith('/missions/' + last?.id)) return send(last);
  if (p.endsWith('/missions') || p.endsWith('/mission-events'))
    return route.fulfill({ json: { content: [], size: 30, totalPages: 0, totalElements: 0 } });
  return send([]);
});
const main = page.getByTestId('ai-assistant-page');
const btn = (name) => main.getByRole('button', { name, exact: true });
const dialog = main.getByRole('dialog');
const type = async (text) => {
  const input = main.locator('form textarea');
  await input.fill(text);
  await input.press('Enter');
};
const shot = async (name) => {
  if (process.env.TEST_SCREEN_DIR)
    await page.screenshot({
      path: process.env.TEST_SCREEN_DIR + '/' + name + '.png',
      animations: 'disabled',
    });
};
try {
  await page.goto(origin + '/#robot_commands');
  await main.getByText('Sẵn sàng', { exact: true }).waitFor({ timeout: 20000 });
  await type('Xin chào');
  await btn('Phòng khách').waitFor();
  await shot('01-greeting');
  await type('Tuần tra phòng gym');
  await main
    .getByText(/Mình không tìm thấy/)
    .last()
    .waitFor();
  await btn('Phòng khách').click();
  await dialog.waitFor();
  await shot('02-confirm');
  assert.equal(commands.length, 0);
  map = 5;
  await btn('Bắt đầu').click();
  await main
    .getByText(/Bản đồ đã thay đổi/)
    .first()
    .waitFor();
  assert.equal(commands.length, 0);
  map = 4;
  await type('Tuần tra phòng khách');
  await btn('Bắt đầu').click();
  await btn('Hủy nhiệm vụ').waitFor();
  assert.deepEqual(
    commands.map((c) => [c.prepareOnly, c.selectedOptionId]),
    [
      [true, 'ZONE:1'],
      [false, 'ZONE:1'],
    ],
  );
  await type('Xin chào');
  await btn('Tiếp tục nhiệm vụ').waitFor();
  await shot('03-busy');
  await btn('Tiếp tục nhiệm vụ').click();
  await type('Tuần tra phòng ngủ');
  await btn('Chọn nhiều khu vực').click();
  await btn('Phòng ngủ 2').click();
  await btn('Phòng ngủ 1').click();
  await btn('Tiếp tục (2)').click();
  await dialog.waitFor();
  await shot('04-switch');
  assert.equal(commands.length, 2);
  await btn('Hủy và bắt đầu').click();
  await main.getByText('Tuần tra phòng ngủ', { exact: true }).last().waitFor();
  await page.waitForFunction(() => !document.querySelector('form textarea:disabled'));
  assert.deepEqual(commands.at(-1).selectedOptionIds, ['ZONE:3', 'ZONE:2']);
  assert.equal(commands.at(-1).prepareOnly, false);
  assert.equal(commands[2].cancelMissionId, 102);
  assert.equal(commands[2].cancelConfirmed, true);
  assert.equal(commands.length, 5);
  await btn('Hủy nhiệm vụ').click();
  await dialog.waitFor();
  await shot('05-stop');
  await page.keyboard.press('Escape');
  assert.equal(cancellations.length, 0);
  await btn('Hủy nhiệm vụ').click();
  mission.id++;
  await btn('Xác nhận hủy').click();
  await dialog.getByText(/đã thay đổi/).waitFor();
  assert.equal(cancellations.length, 0);
  await page.keyboard.press('Escape');
  await type('Xin chào');
  await btn('Tiếp tục nhiệm vụ').waitFor();
  await btn('Hủy nhiệm vụ').click();
  await btn('Xác nhận hủy').click();
  await main
    .getByText(/Mình đã dừng nhiệm vụ/)
    .last()
    .waitFor();
  assert.equal(cancellations.length, 1);
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'dark';
  });
  await btn('Đi đến vị trí').click();
  await btn('Ghế sofa').waitFor();
  await shot('06-go-dark');
  await btn('Ghế sofa').click();
  await dialog.waitFor();
  await shot('07-review-dark');
  await page.keyboard.press('Escape');
  online = false;
  await btn('Về trạm sạc').click();
  await dialog.waitFor();
  assert.ok(await btn('Bắt đầu').isDisabled());
  await shot('08-offline-dark');
  assert.equal(commands.length, 5);
  await page.keyboard.press('Escape');
  online = true;
  await page.evaluate(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => ({ getTracks: () => [] }),
    });
    window.SpeechRecognition = class {
      start() {
        window.recognition = this;
      }
      stop() {
        this.onend?.();
      }
    };
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        speak: (u) => {
          window.spoken = u.text;
          u.onend?.();
        },
        cancel: () => {},
      },
    });
  });
  await main.locator('button[title="Nhấn để nói"]').click();
  await page.waitForFunction(() => !!window.recognition);
  await page.evaluate(() =>
    window.recognition.onresult({ results: [[{ transcript: 'Tình cha phòng khách' }]] }),
  );
  await dialog.waitFor();
  assert.match(await dialog.innerText(), /Phòng khách/);
  assert.equal(commands.length, 5);
  await page.keyboard.press('Escape');
  await btn('Tạo Mới').click();
  await type('Thời tiết hôm nay');
  await main
    .getByText(/Mình chỉ hỗ trợ/)
    .last()
    .waitFor();
  assert.equal(commands.length, 5);
  await page.getByRole('button', { name: /🇺🇸 EN/ }).click();
  await btn('Patrol an area').click();
  await btn('Phòng khách').click();
  await dialog.getByText('Start now?').waitFor();
  await shot('09-review-en');
  assert.equal(commands.length, 5);
  assert.deepEqual(errors, []);
  console.log('Assistant browser smoke passed');
} catch (error) {
  console.log(errors, (await page.locator('body').innerText()).slice(-1350));
  await shot('error');
  throw error;
} finally {
  await browser.close();
}
