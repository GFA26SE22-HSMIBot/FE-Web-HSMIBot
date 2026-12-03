import test from 'node:test';
import assert from 'node:assert/strict';
import { autoZoneEndpoints, insidePolygon, zoneEndpointCandidates, ZONE_MAX_ENDPOINTS } from '../src/features/patrol/zoneEndpointCandidates';
import type { EndpointView } from '../src/services/mappingApi';

// The KIT zone of map 16 and the points around it, as stored on 2026-11-13.
const kit = [{ x: -1.077, y: 2.899 }, { x: 0.844, y: 2.899 }, { x: 0.844, y: 4.733 }, { x: -1.077, y: 4.733 }];
const ep = (endpointId: number, name: string, endpointType: EndpointView['endpointType'], x: number, y: number, zoneId: number | null = null): EndpointView =>
  ({ endpointId, endpointKey: `EP_${endpointId}`, name, endpointType, frameId: 'map', x, y, yaw: 0, zoneId });
const endpoints = [
  ep(5, 'EP_KIT_01', 'WAYPOINT', -0.853, 3.161),
  ep(8, 'EP_KIT_03', 'WAYPOINT', 0.324, 3.967),
  ep(9, 'EP_KIT_02', 'WAYPOINT', 0.665, 3.158, 21),
  ep(1, 'EP_PN2_01', 'WAYPOINT', -1.703, 3.806, 19),
  ep(4, 'EP_PN2_04', 'WAYPOINT', -1.504, 3.166),
  ep(12, 'EP_WAIT_01', 'PARK', -0.985, 2.599),
  ep(13, 'EP_DOCK_01', 'CHARGER', 0.554, 3.5),
  ep(14, 'EDGE', 'WAYPOINT', 0.87, 3.5),
];

test('only waypoints inside the Zone outline, free or already of this Zone, are offered', () => {
  const names = zoneEndpointCandidates(endpoints, 21, [], kit).map(e => e.name);
  assert.deepEqual(names, ['EP_KIT_01', 'EP_KIT_03', 'EP_KIT_02', 'EDGE']);
});

test('docks and stop points are never offered, even inside the Zone', () => {
  const names = zoneEndpointCandidates(endpoints, 21, [], kit).map(e => e.name);
  assert.ok(!names.includes('EP_DOCK_01'));
  assert.ok(!names.includes('EP_WAIT_01'));
});

test('a waypoint of another Zone is hidden, and a listed one is not offered twice', () => {
  const names = zoneEndpointCandidates(endpoints, 30, [endpoints[0]], kit).map(e => e.name);
  assert.deepEqual(names, ['EP_KIT_03', 'EDGE']);
});

test('without an outline the free waypoints of the map are offered', () => {
  const names = zoneEndpointCandidates(endpoints, 21, []).map(e => e.name);
  assert.deepEqual(names, ['EP_KIT_01', 'EP_KIT_03', 'EP_KIT_02', 'EP_PN2_04', 'EDGE']);
});

test('point in polygon counts the outline within 5 cm as inside', () => {
  assert.equal(insidePolygon(kit, 0, 3.5), true);
  assert.equal(insidePolygon(kit, 0.88, 3.5), true);
  assert.equal(insidePolygon(kit, 0.9, 3.5), false);
  assert.equal(insidePolygon(kit, -0.985, 2.599), false);
  assert.equal(insidePolygon([{ x: 0, y: 0 }, { x: 1, y: 1 }], 0.5, 0.5), false);
});

test('saving a SPEED Zone assigns every free waypoint inside it, keeping the existing order first', () => {
  const fresh = autoZoneEndpoints(endpoints, null, 'SPEED', kit, []).map(e => e.name);
  assert.deepEqual(fresh.sort(), ['EDGE', 'EP_KIT_01', 'EP_KIT_03'], 'a new Zone takes only unassigned waypoints');
  const edited = autoZoneEndpoints(endpoints, 21, 'SPEED', kit, [9, 5]).map(e => e.name);
  assert.deepEqual(edited.slice(0, 2), ['EP_KIT_02', 'EP_KIT_01'], 'previous order kept');
  assert.deepEqual(edited.slice(2), ['EP_KIT_03', 'EDGE'], 'the rest follow by nearest neighbour');
  assert.deepEqual(autoZoneEndpoints(endpoints, 21, 'SPEED', kit, [1, 9]).map(e => e.name)[0], 'EP_KIT_02', 'an Endpoint now outside the Zone is dropped');
});

test('KEEP_OUT gets no patrol Endpoints; FREE_SPEED is patrolable like SPEED; at most 16 are assigned', () => {
  assert.deepEqual(autoZoneEndpoints(endpoints, 21, 'KEEP_OUT', kit, [9]), []);
  assert.deepEqual(
    autoZoneEndpoints(endpoints, 21, 'FREE_SPEED', kit, [9]).map(e => e.name),
    autoZoneEndpoints(endpoints, 21, 'SPEED', kit, [9]).map(e => e.name),
  );
  const many = Array.from({ length: 20 }, (_, i) => ep(100 + i, `P${i}`, 'WAYPOINT', -1 + i * 0.09, 3.5));
  assert.equal(autoZoneEndpoints(many, null, 'SPEED', kit, []).length, ZONE_MAX_ENDPOINTS);
});

test('EXIT and KEEP_OUT-blocked waypoints are never patrol candidates', () => {
  const withExit = [...endpoints, ep(99, 'EXIT_1', 'EXIT', 0, 3.5)];
  assert.ok(!zoneEndpointCandidates(withExit, 21, [], kit).some(e => e.endpointType === 'EXIT'));
  const blocked = [{ ...endpoints[0], navigationBlocked: true }];
  assert.deepEqual(zoneEndpointCandidates(blocked, 21, [], kit), []);
});
