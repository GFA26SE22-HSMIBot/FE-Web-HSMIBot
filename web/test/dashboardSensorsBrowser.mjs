// Local-only Dashboard acceptance: every API and websocket is intercepted. No live services.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const origin = process.env.TEST_WEB_ORIGIN || 'http://127.0.0.1:4173';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
const browser = await chromium.launch({ executablePath: process.env.TEST_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
const writes = [], errors = [], reads = [];
page.on('pageerror', error => errors.push(error.message));
const token = () => `example.${btoa(JSON.stringify({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 }))}.example`;
const account = { accountId: 1, fullName: 'Example Owner', email: 'owner@example.test', status: 'ACTIVE', systemRole: 'USER', emailVerified: true };
const house = id => ({ house: { houseId: id, houseName: `Example House ${id}`, status: 'ACTIVE' }, membership: { houseMemberId: id, accountId: 1, displayName: 'Owner', role: 'OWNER', status: 'ACTIVE' } });
const robot = id => ({ robotId: id === 3 ? 9 : 10, houseId: id, robotName: `Robot ${id}`, status: 'OFFLINE', serialNumber: `EXAMPLE-${id}` });
const measuredAt = new Date().toISOString();
const mission = (id, houseId = 3) => ({ id, houseId, robotId: robot(houseId).robotId, status: id === 2 ? 'FAILED' : 'COMPLETED', name: 'Example sensor test', type: 'INSPECTION', priority: 0, triggerType: 'MANUAL',
  createdAt: id === 1 ? measuredAt : '2026-01-01T00:00:00Z', completedAt: measuredAt });
const execution = (id, value = 0) => ({ missionId: id, status: id === 2 ? 'FAILED' : 'COMPLETED', tasks: [], steps: [{
  id: id * 10, taskId: 1, sequenceNo: 1, type: 'SENSE_AND_DETECT', action: 'READ_ENVIRONMENT', status: 'COMPLETED',
  completedAt: id === 1 ? '2026-01-01T00:00:00Z' : id === 3 ? new Date(Date.parse(measuredAt) + 500).toISOString() : measuredAt.replace('Z', ''),
  outputData: JSON.stringify({ action: 'READ_ENVIRONMENT', sensors: ['SMOKE', 'TEMPERATURE', 'HUMIDITY', 'AIR_QUALITY'], sample_count: 7,
    temperature: value, humidity: 56.7, smoke: 321, air_quality_raw: 0 }),
}] });
let scenario = 'success';
let releaseOld;
await page.addInitScript(({ account, token }) => {
  localStorage.setItem('hsmibot_lang', 'vi');
  localStorage.setItem('hsmibot_user', JSON.stringify({ id: 'usr_1', name: account.fullName, email: account.email, role: 'admin', systemRole: 'USER' }));
  localStorage.setItem('hsmibot_selected_house_id', '3');
  localStorage.setItem('hsmibot_access_token', token);
}, { account, token: token() });
await page.routeWebSocket('**/ws', socket => socket.close());
await page.route('**/*', async route => {
  const request = route.request(), url = new URL(request.url()), path = url.pathname;
  if (url.origin !== origin) return route.abort();
  if (!path.startsWith('/api/')) return route.continue();
  if (request.method() !== 'GET') writes.push({ path, method: request.method() });
  const respond = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }).catch(() => {});
  if (path === '/api/accounts/me') return respond({ data: account });
  if (path === '/api/auth/refresh') return respond({ data: { accessToken: token() } });
  if (path === '/api/houses') return respond({ data: { items: [house(3), house(4)], totalElements: 2, totalPages: 1, page: 0, size: 50 } });
  if (path === '/api/houses/invitations/me') return respond({ data: { items: [], totalElements: 0, totalPages: 0 } });
  const scope = /^\/api\/houses\/(3|4)\/robots(\/status)?$/.exec(path);
  if (scope) return respond({ data: scope[2] ? [{ robotId: robot(Number(scope[1])).robotId, online: false, source: 'DATABASE', pose: null, navigation: null }] : [robot(Number(scope[1]))] });
  if (path.includes('/camera/stream')) return respond({ code: 'CAMERA_NOT_CONFIGURED', message: 'Example camera unavailable' }, 404);
  const history = /^\/api\/houses\/(3|4)\/missions$/.exec(path);
  if (history) {
    reads.push(path);
    const houseId = Number(history[1]), number = Number(url.searchParams.get('page'));
    assert.equal(url.searchParams.get('robotId'), String(robot(houseId).robotId));
    if (scenario === 'delay' && houseId === 3) await new Promise(resolve => { releaseOld = resolve; });
    if (scenario === '401' || scenario === '403' || scenario === '503') return respond({ code: 'EXAMPLE_ERROR', message: 'Example error' }, Number(scenario));
    if (scenario === 'partial') return respond({ content: [], number: 0, size: 50, totalElements: 101, totalPages: 3 });
    if (scenario === 'empty') return respond({ content: [], number: 0, size: 50, totalElements: 0, totalPages: 0 });
    if (houseId === 4) return respond({ content: [mission(4, 4)], number: 0, size: 50, totalElements: 1, totalPages: 1 });
    return respond({ content: [mission(scenario === 'event' && number === 0 ? 3 : number + 1)], number, size: 1, totalElements: 2, totalPages: 2 });
  }
  const detail = /^\/api\/missions\/(\d+)\/execution$/.exec(path);
  if (detail) return respond({ data: execution(Number(detail[1]), detail[1] === '4' ? 77 : detail[1] === '3' ? 9.5 : 0) });
  return respond({ data: [] });
});
const status = page.getByTestId('dashboard-environment-status');
const phase = value => page.waitForSelector(`[data-testid="dashboard-environment-status"][data-phase="${value}"]`);
const value = key => page.getByTestId(`sensor-${key}`).getByTestId(`value-${key}`);
const refresh = async () => {
  await page.getByRole('button', { name: 'Làm mới số đo', exact: true }).click();
  await page.getByRole('button', { name: 'Làm mới số đo', exact: true }).waitFor();
};
try {
  await page.goto(`${origin}/#dashboard`);
  await phase('ready');
  assert.equal(await value('temperature').textContent(), '0');
  assert.equal(await value('humidity').textContent(), '56.7');
  assert.equal(await value('smoke').textContent(), '321');
  assert.equal(await value('air_quality_raw').textContent(), '0');
  assert.match(await status.textContent(), /Mission #2/);
  assert.equal(await status.getAttribute('data-freshness'), 'fresh');
  assert.equal(await page.locator('[data-testid^="sensor-"]').count(), 4);
  assert.equal(await page.locator('[data-testid^="sensor-"]').filter({ hasText: /PPM|AQI|An toàn|Tối ưu/ }).count(), 0);
  scenario = 'event';
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('hsmibot:realtime', { detail: {
    houseId: 3, robotId: 9, missionId: 3, eventType: 'mission.step.completed', data: { action: 'READ_ENVIRONMENT' },
  } })));
  await page.waitForFunction(() => document.querySelector('[data-testid="sensor-temperature"] [data-testid="value-temperature"]')?.textContent === '9.5');
  assert.match(await status.textContent(), /Mission #3/);
  await page.clock.install({ time: new Date(measuredAt) });
  await page.clock.fastForward(61_001);
  await page.waitForSelector('[data-testid="dashboard-environment-status"][data-freshness="stale"]');
  const timestamp = await status.locator('time').getAttribute('datetime');
  scenario = '503'; await refresh(); await phase('error');
  assert.equal(await value('temperature').textContent(), '9.5');
  assert.equal(await status.locator('time').getAttribute('datetime'), timestamp);
  assert.equal(await status.getAttribute('data-freshness'), 'stale');
  scenario = '403'; await refresh(); await phase('forbidden');
  assert.equal(await value('temperature').textContent(), '—');
  const deniedCount = reads.length; await page.clock.fastForward(90_000);
  assert.equal(reads.length, deniedCount);
  scenario = '401'; await refresh(); await phase('unauthorized');
  assert.equal(await value('temperature').textContent(), '—');
  scenario = 'partial'; await refresh(); await phase('incomplete');
  assert.match(await status.textContent(), /Chưa xác minh kết quả mới nhất/);
  scenario = 'empty'; await refresh(); await phase('empty');
  assert.match(await status.textContent(), /Chưa có lần đo thành công/);
  assert.equal(await value('temperature').textContent(), '—');
  scenario = 'success'; await refresh(); await phase('ready');
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  const hiddenCount = reads.length; await page.clock.fastForward(90_000);
  assert.equal(reads.length, hiddenCount);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  await phase('ready');
  scenario = 'delay'; await page.getByRole('button', { name: 'Làm mới số đo', exact: true }).click();
  for (let attempt = 0; !releaseOld && attempt < 500; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
  assert.ok(releaseOld, 'Expected a delayed old-scope request within 5 seconds');
  await page.getByRole('button', { name: 'Example House 3 Chủ nhà', exact: true }).click();
  await page.getByRole('button', { name: /Example House 4.*OWNER/ }).click();
  assert.equal(await value('temperature').textContent(), '—');
  await phase('ready');
  assert.equal(await value('temperature').textContent(), '77');
  releaseOld();
  await page.clock.fastForward(1000);
  assert.equal(await value('temperature').textContent(), '77');
  assert.match(await status.textContent(), /Mission #4/);
  await page.screenshot({ path: '/private/tmp/hsmibot-dashboard-sensors.png', fullPage: true });
  assert.ok(writes.every(write => write.path === '/api/auth/refresh'), 'Dashboard never starts Missions, evaluates safety, publishes MQTT or distributes alerts');
  assert.deepEqual(errors, []);
  console.log('PASS browser: real sensor values, pagination, failed Mission, UTC timestamp, freshness, errors, visibility, House/Robot switching and no side effects');
} finally { releaseOld?.(); await browser.close(); }
