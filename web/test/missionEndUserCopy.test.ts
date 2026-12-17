import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  formatJournalDetail,
  formatJournalKind,
  formatStatusHistoryReason,
  formatStepOutputEntries,
  formatTriggerType,
} from '../src/features/patrol/missionEndUserCopy';

function readPatrolFile(relPath: string): string {
  return readFileSync(new URL(relPath, import.meta.url), 'utf8');
}

test('formatTriggerType maps VOICE_COMMAND and technical codes cleanly in VI and EN', () => {
  assert.equal(formatTriggerType('VOICE_COMMAND', true), 'Lệnh giọng nói');
  assert.equal(formatTriggerType('VOICE_COMMAND', false), 'Voice command');
  assert.equal(formatTriggerType('MANUAL', true), 'Thủ công');
  assert.equal(formatTriggerType('MANUAL', false), 'Manual');
  assert.equal(formatTriggerType('SCHEDULE', true), 'Lịch trình');
  assert.equal(formatTriggerType('SCHEDULE', false), 'Scheduled');
});

test('formatStepOutputEntries omits internal keys and preserves homeowner stop names', () => {
  const rawOutput = JSON.stringify({
    action: 'PATROL_ZONE',
    person_detected: false,
    stops: [
      { endpointName: 'Phòng khách', status: 'REACHED' },
      { endpointName: 'Phòng bếp', status: 'REACHED' },
    ],
  });

  const entriesVi = formatStepOutputEntries('PATROL_ZONE', rawOutput, true);
  assert.equal(entriesVi.some((e) => e.label.toLowerCase() === 'action'), false);
  assert.deepEqual(entriesVi, [
    { label: 'Phát hiện người', value: 'Không' },
    { label: 'Các điểm đã đi qua', value: 'Phòng khách → Phòng bếp' },
  ]);

  const entriesEn = formatStepOutputEntries('PATROL_ZONE', rawOutput, false);
  assert.equal(entriesEn.some((e) => e.label.toLowerCase() === 'action'), false);
  assert.deepEqual(entriesEn, [
    { label: 'Person detected', value: 'No' },
    { label: 'Visited points', value: 'Phòng khách → Phòng bếp' },
  ]);
});

test('formatJournalKind and formatJournalDetail remove MQTT, commandId, and raw JSON noise', () => {
  assert.equal(formatJournalKind('MQTT_DISPATCH_ACKNOWLEDGED', true), 'Robot đã xác nhận nhận lệnh');
  assert.equal(formatJournalKind('MQTT_DISPATCH_ACKNOWLEDGED', false), 'Robot acknowledged command');
  assert.equal(formatJournalKind('STEP_SUCCEEDED', true), 'Hoàn thành bước');
  assert.equal(formatJournalKind('STEP_SUCCEEDED', false), 'Step completed');

  const cmdDetailVi = formatJournalDetail('commandId=cmd-abc-123', true);
  assert.equal(cmdDetailVi.includes('commandId'), false);
  assert.equal(cmdDetailVi, 'Đã chuyển yêu cầu điều khiển tới Robot');

  const cmdDetailEn = formatJournalDetail('commandId=cmd-abc-123', false);
  assert.equal(cmdDetailEn.includes('commandId'), false);
  assert.equal(cmdDetailEn, 'Control command sent to robot');

  const stepDetailVi = formatJournalDetail(
    'NAVIGATE/PATROL_ZONE — {"action":"PATROL_ZONE","person_detected":false,"stops":[{"endpointName":"Phòng ngủ 1","status":"REACHED"}]}',
    true,
  );
  assert.equal(stepDetailVi.includes('NAVIGATE'), false);
  assert.equal(stepDetailVi.includes('PATROL_ZONE'), false);
  assert.equal(stepDetailVi.includes('{'), false);
  assert.ok(stepDetailVi.includes('Tuần tra khu vực'));
  assert.ok(stepDetailVi.includes('Phòng ngủ 1'));
});

test('formatStatusHistoryReason humanizes mission creation trigger in VI and EN', () => {
  assert.equal(formatStatusHistoryReason('Khởi tạo nhiệm vụ (VOICE_COMMAND)', 'SYSTEM', true), 'Khởi tạo nhiệm vụ (Lệnh giọng nói)');
  assert.equal(formatStatusHistoryReason('Khởi tạo nhiệm vụ (VOICE_COMMAND)', 'SYSTEM', false), 'Mission created (Voice command)');
  assert.equal(formatStatusHistoryReason('Bắt đầu điều phối thực thi tuần tự', 'EXECUTOR', false), 'Started running mission steps');
});

test('MissionRouteMap, routePlanView, and MissionCoordinationPage hide technical jargon', () => {
  const routeMapSrc = readPatrolFile('../src/features/patrol/components/MissionRouteMap.tsx');
  const routePlanViewSrc = readPatrolFile('../src/features/patrol/routePlanView.ts');
  const missionPageSrc = readPatrolFile('../src/features/patrol/pages/MissionCoordinationPage.tsx');

  assert.equal(routeMapSrc.includes('rad/s'), false);
  assert.equal(routeMapSrc.includes('live.pose.x.toFixed'), false);
  assert.equal(routePlanViewSrc.includes('rad/s'), false);
  assert.equal(routePlanViewSrc.includes('Nav2'), false);
  assert.equal(missionPageSrc.includes('Ảnh / Video'), false);
  assert.equal(missionPageSrc.includes('Lượt chạy'), false);
});

test('end-user pages do not expose raw database or request IDs', () => {
  const missionPageSrc = readPatrolFile('../src/features/patrol/pages/MissionCoordinationPage.tsx');
  const schedulePanelSrc = readPatrolFile('../src/features/patrol/pages/WorkflowSchedulesPanel.tsx');
  const workflowPanelsSrc = readPatrolFile('../src/features/patrol/pages/WorkflowPanels.tsx');
  const simPanelSrc = readPatrolFile('../src/features/patrol/pages/SimulationWorkspacePanel.tsx');
  const configSyncSrc = readPatrolFile('../src/features/mapping/components/ConfigurationSyncPanel.tsx');
  const familyPageSrc = readPatrolFile('../src/features/family/pages/FamilyMembersPage.tsx');

  assert.equal(missionPageSrc.includes('#{mission.id}'), false);
  assert.equal(missionPageSrc.includes('Robot #{mission.robotId}'), false);
  assert.equal(missionPageSrc.includes('#{event.missionId}'), false);
  assert.equal(schedulePanelSrc.includes('#{item.missionId}'), false);
  assert.equal(workflowPanelsSrc.includes('#{event.id}'), false);
  assert.equal(simPanelSrc.includes('#{item.id}'), false);
  assert.equal(configSyncSrc.includes('Mã yêu cầu:'), false);
  assert.equal(familyPageSrc.includes('Account ID:'), false);
});

test('MissionCoordinationPage filters missions cleanly using a compact status dropdown', () => {
  const missionPageSrc = readPatrolFile('../src/features/patrol/pages/MissionCoordinationPage.tsx');

  assert.equal(missionPageSrc.includes('aria-haspopup="listbox"'), true);
  assert.equal(missionPageSrc.includes('role="listbox"'), true);
  assert.equal(missionPageSrc.includes("activeSection === 'missions' && statusFilter"), true);
  assert.equal(missionPageSrc.includes('loadedCacheKey !== currentCacheKey'), true);
  assert.equal(missionPageSrc.includes("key: 'COMPLETED'"), true);
  assert.equal(missionPageSrc.includes("key: 'FAILED'"), true);
  assert.equal(missionPageSrc.includes("key: 'CANCELLED'"), true);
  assert.equal(missionPageSrc.includes("key: 'CANCEL_REQUESTED'"), true);
});
