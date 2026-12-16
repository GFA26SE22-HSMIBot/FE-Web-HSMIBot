import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
const management = read('features/mapping/pages/MapManagementPage.tsx');
const studio = read('features/mapping/pages/SlamStudioPage.tsx');
const panel = read('features/mapping/components/NavigationOpsPanel.tsx');
const lifecycle = read('features/mapping/components/MapLifecyclePanel.tsx');
const hook = read('features/mapping/hooks/useHouseMaps.ts');

test('workflows pick endpoints/zones of their own map and gate Start on the Active Map', () => {
  const panels = read('features/patrol/pages/WorkflowPanels.tsx');
  const editor = read('features/patrol/pages/WorkflowEditorPage.tsx');
  const quick = read('features/patrol/components/QuickNavigationMissionModal.tsx');
  const createModal = read('features/patrol/components/CreateMissionModal.tsx');
  const missions = read('features/patrol/pages/MissionCoordinationPage.tsx');
  assert.match(panels, /workflowMapId\(pageView === 'edit' \? editingWorkflow : selected, houseMaps\.activeMapId\)/);
  assert.match(panels, /pageView === 'create'\s*\n?\s*\? houseMaps\.activeMapId/);
  assert.match(panels, /mappingApi\.listEndpoints\(targetMapId\)/);
  assert.match(panels, /workflowMapBlock\(selected, houseMaps\.activeMap/);
  assert.match(editor, /\.\.\.\(mapId != null \? \{ mapId \} : \{\}\)/);
  assert.match(quick, /mappingApi\.getActiveMap\(houseId\)/);
  assert.match(quick, /buildQuickNavigationComposite\(name, rows\.map\(r => r\.item\), \{ mapId: activeMap\?\.mapId \}\)/);
  assert.match(quick, /\|\| !!mapBlock \|\| !!modeBlock\}/);
  assert.match(createModal, /Boolean\(mapBlock\)/);
  assert.match(createModal, /workflowMapBlock\(selectedWfSummary \?\? undefined, activeMap, mapsReady\)/);
  assert.match(missions, /workflowMapBlock\(selectedWf, houseMaps\.activeMap/);
});

test('Map Management lists every House map; selecting never activates', () => {
  assert.match(management, /useHouseMaps\(houseId\)/);
  assert.match(management, /deriveMapRows\(maps, activation, selectedMapId\)/);
  const select = management.slice(management.indexOf('const selectMap = '), management.indexOf('const handleExportZip'));
  assert.match(select, /storeMapId\(localStorage, houseId, mapId\)/);
  assert.equal(/activateMap|rollbackActiveMap/.test(select), false, 'View/Edit is FE state only');
  assert.match(management, /Xem\/Chỉnh sửa/);
  assert.match(management, /mappingApi\.activateMap\(houseId, current\.mapId\)/);
  assert.match(management, /mappingApi\.rollbackActiveMap\(houseId\)/);
  assert.match(management, /ACTIVATION_NOTES\.map/);
  assert.match(management, /deriveActivationStatus\(activation, activationTarget, robotMode\)/);
  assert.match(management, /deleteBlock\(map, isOwner, activation\)/);
  assert.match(management, /disabled=\{!!deleteReason\}/);
  assert.match(management, /<ImportMapModal/);
  assert.equal(/Bạn cần xóa hết Phân vùng/.test(management), false, 'never asks to clear zones/endpoints of other maps');
});

test('the activation hook only reads the Backend view and polls faster while pending', () => {
  assert.match(hook, /mappingApi\.getActivation\(houseId/);
  assert.match(hook, /pending \? PENDING_POLL_MS : IDLE_POLL_MS/);
  assert.match(hook, /robot\.operation\.ack/);
  assert.equal(/activateMap|setActiveMap/.test(hook), false);
});

test('Navigation view uses the Active Map; configure uses the selected map', () => {
  assert.match(studio, /const displayedMapId = activeViewMode === 'navigate' \? houseMaps\.activeMapId : selectedMapId;/);
  assert.match(studio, /void loadBackendMappingData\(effectiveHouseId, displayedMapId/);
  assert.match(studio, /mappingApi\.getMapById\(mapId\)/);
  assert.match(studio, /codeMessage\('ACTIVE_MAP_NOT_SET'\)/);
  assert.match(studio, /robotMapMismatch\(houseMaps\.activeMap, liveRobot\.status\?\.mode\)/);
  assert.match(studio, /selectedMapBanner\(backendMap, houseMaps\.activeMap\)/);
  assert.match(studio, /map=\{showsActiveMap \? backendMap : null\}/);
  assert.match(studio, /const livePose = showsActiveMap \? liveRobot\.status\?\.pose : null;/, 'the live pose is never drawn on another map');
  const reset = studio.slice(studio.indexOf('// Switching map'), studio.indexOf('void loadBackendMappingData(effectiveHouseId, displayedMapId'));
  for (const clear of ['setSelectedZoneId(null)', 'setSelectedEndpointId(null)', 'setDraftZonePolygon(null)', 'setDraftEndpointPosition(null)', 'setDraftPose(null)']) {
    assert.ok(reset.includes(clear), `${clear} on map switch`);
  }
  assert.match(panel, /: !map \? codeMessage\('ACTIVE_MAP_NOT_SET'\)/);
  assert.match(panel, /: mapBlockReason \? mapBlockReason/);
  assert.match(lifecycle, /const canDelete = !deleteBlockedReason &&/);
});
