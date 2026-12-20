import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { MissionView } from '../src/services/missionApi';
import { currentMission } from '../src/features/camera/useMissionStop';
import { MissionStopRow } from '../src/features/camera/components/MissionStopDialog';

const running: MissionView = {
  id: 13, robotId: 9, houseId: 3, status: 'RUNNING', name: 'Tuần tra phòng khách',
  createdAt: '2026-12-18T00:00:00Z', triggerType: 'MANUAL',
};
const lookup = (mission: MissionView | null) => currentMission({
  activeMission: mission, status: 'NEEDS_CANCELLATION_CONFIRMATION', message: '',
}, 3, 9);

test('camera only offers cancellation for a current mission on this robot in this house', () => {
  assert.equal(lookup(null), null);
  assert.equal(lookup({ ...running, robotId: 10 }), null);
  assert.equal(lookup({ ...running, houseId: 4 }), null);
  assert.equal(lookup({ ...running, id: 0 }), null);
  for (const status of ['CANCELLED', 'COMPLETED', 'FAILED'] as const) {
    assert.equal(lookup({ ...running, status }), null);
  }
  assert.equal(currentMission({ status: 'READY_FOR_TELEOP', activeMission: running, message: '' }, 3, 9), null);
  for (const status of ['RUNNING', 'QUEUED', 'PAUSED', 'RECONCILING'] as const) {
    assert.equal(lookup({ ...running, status })?.id, running.id);
  }
});

test('camera shows the task, status, localized action and keyboard shortcut', () => {
  for (const vi of [true, false]) {
    const html = renderToStaticMarkup(<MissionStopRow mission={running} vi={vi} show={() => {}} />);
    assert.ok(html.includes(running.name));
    assert.ok(html.includes(vi ? 'Hủy nhiệm vụ' : 'Cancel task'));
    assert.ok(html.includes(vi ? 'Đang chạy' : 'Running'));
    assert.ok(html.includes(vi ? 'Tạm khóa điều khiển bằng tay' : 'Manual driving is temporarily locked'));
    assert.ok(html.includes(vi ? 'chờ nhiệm vụ kết thúc' : 'wait for it to finish'));
    assert.match(html, /aria-keyshortcuts="Space"/);
    assert.match(html, /aria-haspopup="dialog"/);
  }
});

test('a cancellation in progress cannot be submitted again', () => {
  const mission = lookup({ ...running, status: 'CANCEL_REQUESTED' });
  assert.ok(mission);
  const html = renderToStaticMarkup(<MissionStopRow mission={mission} vi show={() => {}} />);
  assert.match(html, /Đang chờ robot dừng/);
  assert.match(html, /khi robot xác nhận đã dừng/);
  assert.doesNotMatch(html, /Hủy nhiệm vụ/);
  assert.doesNotMatch(html, /<button/);
});
