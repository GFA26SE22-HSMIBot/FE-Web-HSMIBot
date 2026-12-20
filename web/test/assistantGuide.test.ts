import test from 'node:test';
import assert from 'node:assert/strict';
import {
  available,
  catalog,
  choices,
  movement,
  sameActivity,
  selectedTarget,
  stillValid,
  type Plan,
} from '../src/features/ai/guide/assistantGuide';
import type { MissionView as Mission } from '../src/services/missionApi';
import type { ZoneView, EndpointView } from '../src/services/mappingApi';

import { isGreeting, localAssistantReply } from '../src/features/ai/utils/voiceConversation';
import { canStop, readActivity } from '../src/features/ai/guide/assistantRuntime';
import { authApi } from '../src/services/authApi';
import type { HouseDetail } from '../src/services/houseApi';

const rooms = ['Phòng khách', 'Phòng ngủ 1', 'Phòng ngủ 2', 'Sân trước'];
const zones = rooms.map((name, i) => ({
  name,
  zoneId: i + 1,
  zoneKey: 'room' + i,
  zoneType: 'FREE_SPEED',
})) as ZoneView[];
const map = catalog(1, [...zones, { zoneId: 9, name: 'Khu vực cấm', zoneType: 'KEEP_OUT' } as ZoneView], [
  ...rooms.map((name, i) => ({
    name: i ? name : 'Ghế sofa',
    endpointKey: 'EP_' + (i + 10),
    endpointId: i + 10,
    zoneId: i + 1,
    endpointType: 'WAYPOINT',
  })),
  { name: 'Không vào', endpointKey: 'EP_2', endpointId: 5, zoneId: 9, navigationBlocked: true },
  { name: 'Trạm sạc', endpointId: 2, endpointType: 'CHARGER', endpointKey: 'EP_DOCK' },
  { name: 'Cửa thoát hiểm', endpointId: 7, endpointType: 'EXIT', endpointKey: 'EP_7' },
] as EndpointView[]);
const plan: Plan = { action: 'patrol', robotId: 11, mapId: 1, places: map.zones.slice(0, 1) };

test('catalog uses homeowner labels and only exposes safe destinations and configured stations', () => {
  assert.deepEqual(
    map.zones.map((p) => p.name),
    rooms,
  );
  assert.equal(available(map, 'patrol').length, 4);
  assert.equal(available(map, 'go')[0].group, 'Phòng khách');
  assert.equal(map.points.length, 4);
  assert.equal(catalog(1, zones, []).zones.length, 0);
  assert.equal(available(map, 'dock')[0].name, 'Trạm sạc');
  assert.deepEqual(available(map, 'wait'), []);
});
test('patrol, inspect and navigation retain the requested name and handle Vietnamese prefixes', () => {
  assert.deepEqual(movement('Tuần tra tới phòng gym'), { action: 'patrol', query: 'phòng gym' });
  assert.deepEqual(movement('Tôi muốn tuần tra phòng khách nhé!'), {
    action: 'patrol',
    query: 'phòng khách',
  });
  assert.deepEqual(movement('Đi tuần tra đi'), { action: 'patrol', query: '' });
  assert.deepEqual(movement('Kiểm tra nhà bếp'), { action: 'inspect', query: 'nhà bếp' });
  assert.deepEqual(movement('Go to the study'), { action: 'go', query: 'study' });
  assert.equal(movement('Về trạm sạc')?.action, 'dock');
  assert.equal(movement('Nói qua loa tuần tra nhà bếp'), null);
  assert.equal(movement('Tôi đang ở phòng khách'), null);
});
test('exact names can be reviewed but missing, similar or ambiguous names never auto-select', () => {
  assert.equal(choices(map.zones, 'phong khach').kind, 'exact');
  assert.equal(choices(map.zones, 'phòng khachh').kind, 'suggest');
  assert.equal(choices(map.zones, 'Phòng ngủ').kind, 'many');
  assert.equal(choices(map.zones, 'Phòng ngủ số một').items[0].id, 'ZONE:2');
  assert.equal(choices(map.zones, 'phòng gym').kind, 'missing');
  assert.equal(choices(map.zones, 'phòng gym').items.length, 4);
  assert.equal(choices(map.zones, '').kind, 'all');
  assert.equal(choices([...map.zones, map.zones[0]], 'phong khach').kind, 'many');
});
test('confirmed places must be from the same map and retain name, ID and key', () => {
  assert.equal(stillValid(plan, map), true);
  assert.equal(stillValid(plan, { ...map, mapId: 7 }), false);
  assert.equal(stillValid(plan, { ...map, zones: [] }), false);
  assert.equal(stillValid(plan, { ...map, zones: [{ ...map.zones[0], name: 'Khác' }] }), false);
  assert.equal(stillValid({ ...plan, places: [map.zones[0], map.zones[0]] }, map), false);
  assert.equal(stillValid({ ...plan, action: 'go' }, map), false);
  assert.deepEqual(selectedTarget(plan), { selectedOptionId: 'ZONE:1' });
  assert.deepEqual(selectedTarget({ ...plan, places: [map.zones[2], map.zones[0]] }), {
    selectedOptionIds: ['ZONE:3', 'ZONE:1'],
  });
  assert.deepEqual(selectedTarget({ ...plan, action: 'dock', places: [map.dock!] }), {});
});
test('a switch confirmation only covers the same unfinished mission on the same robot and house', () => {
  const current = {
    id: 4,
    robotId: 11,
    houseId: 1,
    status: 'RUNNING',
    requestedByAccountId: 12,
    name: 'Sáng',
  } as Mission;
  const state = { busy: true, mission: current };
  assert.equal(sameActivity(current, state), true);
  assert.equal(sameActivity(undefined, state), false);
  assert.equal(sameActivity(undefined, { busy: true, mission: null }), false);
  assert.equal(sameActivity(undefined, { busy: false, mission: null }), true);
  for (const change of [
    { id: 10 },
    { houseId: 5 },
    { robotId: 4 },
    { status: 'CANCEL_REQUESTED' },
    { status: 'COMPLETED' },
    { requestedByAccountId: 21 },
  ]) {
    assert.equal(sameActivity(current, { busy: true, mission: { ...current, ...change } }), false);
  }
});

test('greetings and unrelated topics stay local in both languages', () => {
  for (const text of ['Xin chào!', 'Hello robot', 'HSMIBot ơi']) assert.ok(isGreeting(text));
  assert.ok(!isGreeting('Xin chào, tuần tra phòng khách'));
  assert.match(localAssistantReply('Thời tiết hôm nay', true)!, /robot trong nhà/);
  assert.match(localAssistantReply('weather forecast', false)!, /home robot/);
  assert.equal(localAssistantReply('Tuần tra sân trước', true), null);
  assert.equal(movement('Nói qua loa tuần tra phòng khách'), null);
});

test('members cannot stop other people’s missions or pending cancellations', () => {
  const home = {
    house: { houseId: 1 },
    membership: { accountId: 7, role: 'MEMBER', status: 'ACTIVE' },
  } as HouseDetail;
  const mission = {
    houseId: 1,
    requestedByAccountId: 7,
    status: 'RUNNING',
    triggerType: 'MANUAL',
  } as Mission;
  assert.equal(canStop(home, mission, true), true);
  assert.equal(canStop(home, mission, false), false);
  assert.equal(canStop(home, { ...mission, triggerType: 'VOICE_COMMAND' }, false), true);
  assert.equal(canStop(home, { ...mission, requestedByAccountId: 8 }, true), false);
  assert.equal(canStop(home, { ...mission, status: 'CANCEL_REQUESTED' }, true), false);
  assert.equal(canStop(home, { ...mission, houseId: 2 }, true), false);
});

test('activity hides mission details, rejects other robots and never falls back to history without access', async () => {
  const original = authApi.authFetch;
  try {
    let status = 200,
      robotId = 9;
    const calls: string[] = [];
    authApi.authFetch = async (path) => {
      calls.push(String(path));
      return Response.json(
        { data: { busy: true, mission: { id: 1, robotId, houseId: 3, name: 'Private' } } },
        { status },
      );
    };
    assert.deepEqual(await readActivity(3, 9, false), { busy: true, mission: null });
    robotId = 10;
    await assert.rejects(readActivity(3, 9, true));
    status = 404;
    await assert.rejects(readActivity(3, 9, false));
    status = 403;
    await assert.rejects(readActivity(3, 9, true));
    assert.deepEqual(calls, Array(4).fill('/api/houses/3/voice-commands/activity?robotId=9'));
  } finally {
    authApi.authFetch = original;
  }
});
