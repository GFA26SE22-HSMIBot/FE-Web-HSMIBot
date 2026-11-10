import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
const pad = read('features/camera/components/TeleopPad.tsx');
const page = read('features/mapping/pages/MappingStudioPage.tsx');
const layout = read('layouts/MainLayout/AppLayout.tsx');
const sidebar = read('layouts/MainLayout/Sidebar.tsx');
const panel = read('features/mapping/components/NavigationOpsPanel.tsx');
const quick = read('features/patrol/components/QuickNavigationMissionModal.tsx');

test('the mapping teleop pad reuses the Backend TELEOP path and the shared session queue', () => {
  assert.match(pad, /sharedTeleopQueue\(/);
  assert.match(pad, /sendTeleopCommand\(current\.houseId/);
  assert.match(pad, /getTeleopStatus\(houseId, queue\.session\.sessionId\)/);
  assert.match(pad, /onClick=\{emergencyStop\}/);
  assert.match(pad, /if \(key === ' '\) \{ event\.preventDefault\(\); emergencyStop\(\); return; \}/);
  assert.match(pad, /window\.addEventListener\('blur', releaseTeleop\)/);
  assert.match(pad, /onPointerCancel:/);
  assert.equal(pad.includes('onMouseDown'), false);
  const linear = pad.slice(pad.indexOf('id="mapping-teleop-linear-speed"'));
  assert.match(linear.slice(0, linear.indexOf('/>')), /max="0\.20"/);
  assert.equal(/fetch\(|WebSocket\(|roslib/i.test(pad), false, 'no direct robot connection');
});

test('the studio shows teleop and polls the preview only in MAPPING mode', () => {
  assert.match(page, /\{mapping && \(\s*<Card title="Điều khiển tay có giám sát"/);
  assert.match(page, /if \(!houseId \|\| !robotId \|\| !mapping\) \{\s*showPreview\(null\);/);
  assert.match(page, /imageRendering: 'pixelated'/);
  assert.match(page, /projectPreviewPose\(meta, pose\)/);
  assert.match(page, /Chưa có dữ liệu bản đồ\./);
  assert.match(page, /Active Map của House khác bản đồ Robot đang dùng: Mission, Direct Goal và Initial Pose sẽ bị từ chối ROBOT_MAP_MISMATCH/);
  assert.match(page, /href="#navigation"/);
  assert.match(page, /robot\.operation\.ack/);
  assert.match(page, /navigationApi\.getLocalizationRequest/);
});

test('Mapping Studio registers saved bundles as new House Maps and applies through House activation', () => {
  assert.match(page, /mappingStudioApi\.registerSavedMap\(houseId, robotId, current\.name\)/);
  assert.match(page, /mappingApi\.activateMap\(houseId, current\.mapId\)/);
  assert.match(page, /mappingApi\.rollbackActiveMap\(houseId\)/);
  assert.match(page, /houseMapByRobotKey\(houseMaps\.maps, name\)/);
  assert.match(page, /deriveActivationStatus\(activation, activationTarget, modeView\)/);
  assert.equal(/promote|Đồng bộ làm bản đồ/.test(page), false, 'no replace/promote flow any more');
  assert.equal(/mappingStudioApi\.(applyMap|rollbackMap)\(/.test(page), false, 'catalog Apply goes through the House activation endpoint');
});

test('Mapping Studio is a routed tab in the map group', () => {
  assert.match(layout, /'mapping_studio'/);
  assert.match(layout, /case 'mapping_studio':\s*\n\s*return <MappingStudioPage/);
  assert.match(sidebar, /onSelectTab\('mapping_studio'\)/);
  assert.match(sidebar, /currentTab === 'mapping_studio' \|\| currentTab === 'map_management'/);
});

test('navigation actions are gated by the robot mode', () => {
  assert.match(panel, /const modeBlock = navigationModeBlock\(robot\?\.mode\)/);
  assert.match(panel, /: modeBlock \? modeBlock/);
  assert.match(quick, /navigationModeBlock\(live\.status\.mode\)/);
  assert.match(quick, /\|\| !!modeBlock\}/);
});
