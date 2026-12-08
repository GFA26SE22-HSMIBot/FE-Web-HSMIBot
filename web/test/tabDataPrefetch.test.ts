import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  ALERTS_CACHE_MAX_AGE_MS,
  clearAllHouseDataCaches,
  getCachedFamilyMembers,
  getCachedFireSensors,
  getCachedHouseAccessPolicy,
  getCachedHouseMaps,
  getCachedHouseRobotsSettings,
  getCachedHouseVisitors,
  getCachedIncidentsSeed,
  getCachedMissionExecution,
  getCachedMissionFirstPage,
  invalidateCachedMissionExecution,
  prefetchActiveMapOverlayData,
  prefetchFamilyMembersData,
  prefetchFireSensorsData,
  prefetchHouseAccessPolicyData,
  prefetchHouseMissionsData,
  prefetchHouseRobotsSettingsData,
  prefetchHouseVisitorsData,
  prefetchMissionExecution,
  prefetchTopMissionExecutions,
  readCachedAlertsForHouse,
  seedIncidentsFromAlertList,
  setCachedFamilyMembers,
  setCachedFireSensors,
  setCachedHouseAccessPolicy,
  setCachedHouseMaps,
  setCachedHouseRobotsSettings,
  setCachedHouseVisitors,
  setCachedMissionExecution,
  setCachedMissionFirstPage,
} from '../src/services/houseDataCaches.ts';
import type { AlertResponse } from '../src/services/alertApi.ts';
import { houseApi } from '../src/services/houseApi.ts';
import { liveRecognitionApi } from '../src/services/liveRecognitionApi.ts';
import { mappingApi } from '../src/services/mappingApi.ts';
import { mapBlueprintApi } from '../src/services/mapBlueprintApi.ts';
import { missionApi } from '../src/services/missionApi.ts';
import { personDetectionApi } from '../src/services/personDetectionApi.ts';
import { robotApi } from '../src/services/robotApi.ts';

const readSrc = (relPath: string) => readFileSync(new URL(relPath, import.meta.url), 'utf8');

describe('Tab SWR data caches, prefetchers & 3D split', () => {
  it('stores and clears house-scoped SWR entries cleanly', () => {
    clearAllHouseDataCaches();
    setCachedFamilyMembers(10, { members: [], invitations: [], cachedAt: Date.now() });
    setCachedFireSensors(10, { metrics: {}, thresholds: [], cachedAt: Date.now() });
    setCachedHouseMaps(10, { maps: [], activation: null, cachedAt: Date.now() });
    setCachedMissionFirstPage('10_missions_0_____', {
      data: { content: [], totalElements: 0, totalPages: 1, number: 0, size: 20 } as any,
      fetchedAt: Date.now(),
    });

    assert.ok(getCachedFamilyMembers(10));
    assert.ok(getCachedFireSensors(10));
    assert.ok(getCachedHouseMaps(10));
    assert.ok(getCachedMissionFirstPage('10_missions_0_____'));

    clearAllHouseDataCaches();
    assert.equal(getCachedFamilyMembers(10), undefined);
    assert.equal(getCachedFireSensors(10), undefined);
    assert.equal(getCachedHouseMaps(10), undefined);
    assert.equal(getCachedMissionFirstPage('10_missions_0_____'), undefined);
  });

  it('deduplicates concurrent family and fire prefetches and serves fresh cache without refetching', async () => {
    clearAllHouseDataCaches();
    let memberCalls = 0;
    let invCalls = 0;
    let metricsCalls = 0;
    let thresholdCalls = 0;

    const origMembers = houseApi.listHouseMembers;
    const origInv = houseApi.listHouseInvitations;
    const origMetrics = houseApi.getSensorMetrics;
    const origThresh = houseApi.getSensorThresholds;

    houseApi.listHouseMembers = async () => {
      memberCalls += 1;
      return { items: [{ houseMemberId: 1, displayName: 'Minh', status: 'ACTIVE' } as any], totalElements: 1 };
    };
    houseApi.listHouseInvitations = async () => {
      invCalls += 1;
      return { items: [], totalElements: 0 };
    };
    houseApi.getSensorMetrics = async () => {
      metricsCalls += 1;
      return { TEMPERATURE: { metricType: 'TEMPERATURE', unit: 'CELSIUS' } as any };
    };
    houseApi.getSensorThresholds = async () => {
      thresholdCalls += 1;
      return [];
    };

    try {
      await Promise.all([
        prefetchFamilyMembersData(77, true),
        prefetchFamilyMembersData(77, true),
        prefetchFireSensorsData(77),
        prefetchFireSensorsData(77),
      ]);
      assert.equal(memberCalls, 1);
      assert.equal(invCalls, 1);
      assert.equal(metricsCalls, 1);
      assert.equal(thresholdCalls, 1);

      // Fresh cache hit skips another fetch
      await prefetchFamilyMembersData(77, true);
      await prefetchFireSensorsData(77);
      assert.equal(memberCalls, 1);
      assert.equal(metricsCalls, 1);
    } finally {
      houseApi.listHouseMembers = origMembers;
      houseApi.listHouseInvitations = origInv;
      houseApi.getSensorMetrics = origMetrics;
      houseApi.getSensorThresholds = origThresh;
      clearAllHouseDataCaches();
    }
  });

  it('seedIncidentsFromAlertList slices first 12 alerts and computes totalPages accurately', () => {
    clearAllHouseDataCaches();
    const list: AlertResponse[] = Array.from({ length: 18 }, (_, i) => ({
      id: i + 1,
      type: 'UNKNOWN_PERSON',
      severity: 'HIGH',
      title: `Alert ${i + 1}`,
      message: 'msg',
      source: 'ROBOT',
      status: 'OPEN',
      createdAt: '2026-12-07T08:00:00Z',
      readAt: null,
      evidence: [],
    }));
    const entry = seedIncidentsFromAlertList(9, list, 26, 12);
    assert.equal(entry.content.length, 12);
    assert.equal(entry.totalElements, 26);
    assert.equal(entry.totalPages, 3);
    assert.equal(getCachedIncidentsSeed(9)?.content[0].id, 1);
    clearAllHouseDataCaches();
  });

  it('keeps houseDataCaches UI-free and splits SimulationWorkspacePanel lazily in MissionCoordinationPage', () => {
    const cachesSrc = readSrc('../src/services/houseDataCaches.ts');
    const missionPageSrc = readSrc('../src/features/patrol/pages/MissionCoordinationPage.tsx');
    const firePageSrc = readSrc('../src/features/fire/pages/FireMatrixPage.tsx');
    const layoutSrc = readSrc('../src/layouts/MainLayout/AppLayout.tsx');

    assert.equal(/from '\.\.\/features\/|from "react"/.test(cachesSrc), false, 'cache layer must stay UI-free');
    assert.match(missionPageSrc, /React\.lazy\(\(\) => preloadSimulationWorkspaceChunk\(\)\)/);
    assert.match(firePageSrc, /getCachedFireSensors/);
    assert.match(layoutSrc, /handlePrefetchTab/);
    assert.match(layoutSrc, /seedIncidentsFromAlertList/);
    assert.match(layoutSrc, /prefetchHouseRobotsSettingsData/);
  });

  it('stores, clears, and deduplicates Tier-2 sub-tab SWR prefetchers cleanly', async () => {
    clearAllHouseDataCaches();
    setCachedHouseVisitors(10, { visitors: [], cachedAt: Date.now() });
    setCachedHouseAccessPolicy(10, {
      policy: {
        memberLiveViewEnabled: true,
        memberHistoryEnabled: true,
        memberMediaEnabled: true,
        revision: 1,
      },
      cachedAt: Date.now(),
    });
    setCachedHouseRobotsSettings(10, {
      robots: [],
      statuses: [],
      personConfig: null,
      cachedAt: Date.now(),
    });

    assert.ok(getCachedHouseVisitors(10));
    assert.ok(getCachedHouseAccessPolicy(10));
    assert.ok(getCachedHouseRobotsSettings(10));

    clearAllHouseDataCaches();
    assert.equal(getCachedHouseVisitors(10), undefined);
    assert.equal(getCachedHouseAccessPolicy(10), undefined);
    assert.equal(getCachedHouseRobotsSettings(10), undefined);

    let visitorCalls = 0;
    let policyCalls = 0;
    let robotCalls = 0;
    let statusCalls = 0;
    let personCalls = 0;
    let mapDetailCalls = 0;
    let mapImageCalls = 0;
    let mapDepsCalls = 0;
    let zoneCalls = 0;
    let endpointCalls = 0;
    let blueprintCalls = 0;

    const origVisitors = liveRecognitionApi.listVisitors;
    const origPolicy = houseApi.getAccessPolicy;
    const origRobots = robotApi.listHouseRobots;
    const origStatuses = robotApi.listHouseRobotStatus;
    const origPerson = personDetectionApi.get;
    const origMapById = mappingApi.getMapById;
    const origMapImage = mappingApi.getMapImageBlobUrl;
    const origMapDeps = mappingApi.getMapDependencies;
    const origZones = mappingApi.listZones;
    const origEndpoints = mappingApi.listEndpoints;
    const origBlueprint = mapBlueprintApi.getAppliedBlueprintCached;

    liveRecognitionApi.listVisitors = async () => {
      visitorCalls += 1;
      return [{ faceVisitorId: 1, houseId: 88, displayName: 'Khách', status: 'ACTIVE', createdAt: '2026-12-07T08:00:00Z' }];
    };
    houseApi.getAccessPolicy = async () => {
      policyCalls += 1;
      return { memberLiveViewEnabled: true, memberHistoryEnabled: false, memberMediaEnabled: true, revision: 2 };
    };
    robotApi.listHouseRobots = async () => {
      robotCalls += 1;
      return [{ robotId: 5, name: 'Bot 5' } as any];
    };
    robotApi.listHouseRobotStatus = async () => {
      statusCalls += 1;
      return [{ robotId: 5, online: true } as any];
    };
    personDetectionApi.get = async () => {
      personCalls += 1;
      return { houseId: 88, robotId: 5, version: 1, enabled: true, sourceMode: 'AUTO', samplingFps: 2 };
    };
    mappingApi.getMapById = async () => {
      mapDetailCalls += 1;
      return { mapId: 33, houseId: 88 } as any;
    };
    mappingApi.getMapImageBlobUrl = async () => {
      mapImageCalls += 1;
      return 'blob:map-33';
    };
    mappingApi.getMapDependencies = async () => {
      mapDepsCalls += 1;
      return null;
    };
    mappingApi.listZones = async () => {
      zoneCalls += 1;
      return [];
    };
    mappingApi.listEndpoints = async () => {
      endpointCalls += 1;
      return [];
    };
    mapBlueprintApi.getAppliedBlueprintCached = async () => {
      blueprintCalls += 1;
      return null;
    };

    try {
      await Promise.all([
        prefetchHouseVisitorsData(88),
        prefetchHouseVisitorsData(88),
        prefetchHouseAccessPolicyData(88),
        prefetchHouseAccessPolicyData(88),
        prefetchHouseRobotsSettingsData(88),
        prefetchHouseRobotsSettingsData(88),
        prefetchActiveMapOverlayData(88, 33),
        prefetchActiveMapOverlayData(88, 33),
      ]);

      assert.equal(visitorCalls, 1);
      assert.equal(policyCalls, 1);
      assert.equal(robotCalls, 1);
      assert.equal(statusCalls, 1);
      assert.equal(personCalls, 1);
      assert.equal(mapDetailCalls, 1);
      assert.equal(mapImageCalls, 1);
      assert.equal(mapDepsCalls, 1);
      assert.equal(zoneCalls, 1);
      assert.equal(endpointCalls, 1);
      assert.equal(blueprintCalls, 1);

      // Fresh TTL cache hits avoid extra fetches
      await prefetchHouseVisitorsData(88);
      await prefetchHouseAccessPolicyData(88);
      await prefetchHouseRobotsSettingsData(88);
      assert.equal(visitorCalls, 1);
      assert.equal(policyCalls, 1);
      assert.equal(robotCalls, 1);
    } finally {
      liveRecognitionApi.listVisitors = origVisitors;
      houseApi.getAccessPolicy = origPolicy;
      robotApi.listHouseRobots = origRobots;
      robotApi.listHouseRobotStatus = origStatuses;
      personDetectionApi.get = origPerson;
      mappingApi.getMapById = origMapById;
      mappingApi.getMapImageBlobUrl = origMapImage;
      mappingApi.getMapDependencies = origMapDeps;
      mappingApi.listZones = origZones;
      mappingApi.listEndpoints = origEndpoints;
      mapBlueprintApi.getAppliedBlueprintCached = origBlueprint;
      clearAllHouseDataCaches();
    }
  });

  it('keeps Tier-2 sub-tab warmup wired while never preloading 3D simulation inside useEffect', () => {
    const missionPageSrc = readSrc('../src/features/patrol/pages/MissionCoordinationPage.tsx');
    const familyPageSrc = readSrc('../src/features/family/pages/FamilyMembersPage.tsx');
    const settingsPageSrc = readSrc('../src/features/settings/pages/SettingsPage.tsx');

    assert.match(missionPageSrc, /prefetchWorkflowDefinitions\(houseId\)/);
    assert.match(missionPageSrc, /prefetchWorkflowSchedules\(houseId\)/);
    assert.match(missionPageSrc, /onMouseEnter=\{\(\) => \{ void preloadSimulationWorkspaceChunk\(\); \}\}/);

    // Ensure preloadSimulationWorkspaceChunk is NOT called inside any useEffect
    const effectMatches = missionPageSrc.match(/useEffect\([\s\S]*?\n  \}, \[/g) || [];
    for (const block of effectMatches) {
      assert.equal(block.includes('preloadSimulationWorkspaceChunk'), false, '3D simulation chunk must not be preloaded inside useEffect');
    }

    assert.match(familyPageSrc, /prefetchHouseVisitorsData\(houseId\)/);
    assert.match(familyPageSrc, /prefetchHouseAccessPolicyData\(houseId\)/);
    assert.match(settingsPageSrc, /getCachedHouseRobotsSettings/);
    assert.match(settingsPageSrc, /getCachedFireSensors/);
    assert.match(settingsPageSrc, /getCachedFamilyMembers/);
  });

  it('enforces 60s TTL on readCachedAlertsForHouse and resets alert caches cleanly', () => {
    clearAllHouseDataCaches();
    seedIncidentsFromAlertList(55, [], 0, 12);
    assert.deepEqual(readCachedAlertsForHouse(55, ALERTS_CACHE_MAX_AGE_MS), []);
    assert.equal(readCachedAlertsForHouse(55, -1), null, 'expired alert cache must be rejected');
    clearAllHouseDataCaches();
    assert.equal(readCachedAlertsForHouse(55), null);
  });

  it('switches tabs synchronously with immediate shimmer and warms all 5 spatial map sub-tabs safely', () => {
    const appLayoutSrc = readSrc('../src/layouts/MainLayout/AppLayout.tsx');
    const slamSrc = readSrc('../src/features/mapping/pages/SlamStudioPage.tsx');
    const mapMgmtSrc = readSrc('../src/features/mapping/pages/MapManagementPage.tsx');
    const map2dSrc = readSrc('../src/features/mapping/pages/Map2DEditorPage.tsx');
    const mappingApiSrc = readSrc('../src/services/mappingApi.ts');

    assert.match(appLayoutSrc, /'mapping_studio'/);
    assert.doesNotMatch(appLayoutSrc, /useTransition/);
    assert.doesNotMatch(appLayoutSrc, /window\.setTimeout\(\(\) => setVisible\(true\), 200\)/);

    assert.match(slamSrc, /getCachedMapById/);
    assert.match(slamSrc, /getCachedMapImageBlobUrl/);
    assert.match(mapMgmtSrc, /getCachedMapDependencies/);
    assert.match(mapMgmtSrc, /getCachedMapImageBlobUrl/);
    assert.match(map2dSrc, /getCachedBlueprintView/);
    assert.match(map2dSrc, /getCachedMapImageBlobUrl/);
    assert.doesNotMatch(map2dSrc, /if \(activeBlob\) URL\.revokeObjectURL\(activeBlob\)/);

    assert.equal(mappingApi.getCachedMapById(999), null);
    assert.equal(mappingApi.getCachedMapImageBlobUrl(999), null);
    assert.equal(mappingApi.getCachedZones(999), null);
    assert.equal(mappingApi.getCachedEndpoints(999), null);
    assert.equal(mappingApi.getCachedMapDependencies(999), undefined);
    assert.equal(mapBlueprintApi.getCachedAppliedBlueprint(999), undefined);
    assert.equal(mapBlueprintApi.getCachedBlueprintView(999), null);
    assert.match(mappingApiSrc, /CACHE_TTL_MS = 300_000/);
  });

  it('deduplicates mission execution prefetch, shares first-page list with history, and wires hover warmup', async () => {
    clearAllHouseDataCaches();
    let listCalls = 0;
    let execCalls = 0;
    const origList = missionApi.list;
    const origExec = missionApi.execution;

    missionApi.list = async () => {
      listCalls += 1;
      return {
        content: [
          {
            id: 501,
            houseId: 99,
            robotId: 1,
            name: 'Patrol A',
            status: 'COMPLETED',
            triggerType: 'MANUAL',
            createdAt: '2026-12-08T08:00:00Z',
          },
          {
            id: 502,
            houseId: 99,
            robotId: 1,
            name: 'Patrol B',
            status: 'RUNNING',
            triggerType: 'MANUAL',
            createdAt: '2026-12-08T08:10:00Z',
          },
        ],
        totalElements: 2,
        totalPages: 1,
        size: 20,
        number: 0,
      };
    };
    missionApi.execution = async (missionId: number) => {
      execCalls += 1;
      return {
        missionId,
        status: missionId === 502 ? 'RUNNING' : 'COMPLETED',
        tasks: [],
        steps: [],
        dispatches: [],
      };
    };

    try {
      await prefetchHouseMissionsData(99);
      assert.equal(listCalls, 1);
      assert.ok(getCachedMissionFirstPage('99_missions_0_____'));
      assert.ok(getCachedMissionFirstPage('99_history_0_____'));

      // Wait briefly for non-blocking top-mission warmup
      await prefetchTopMissionExecutions([
        {
          id: 501,
          houseId: 99,
          robotId: 1,
          name: 'Patrol A',
          status: 'COMPLETED',
          triggerType: 'MANUAL',
          createdAt: '2026-12-08T08:00:00Z',
        },
        {
          id: 502,
          houseId: 99,
          robotId: 1,
          name: 'Patrol B',
          status: 'RUNNING',
          triggerType: 'MANUAL',
          createdAt: '2026-12-08T08:10:00Z',
        },
      ]);

      const beforeReHit = execCalls;
      // Concurrent & repeated prefetch for COMPLETED mission 501 must hit cache cleanly
      const [e1, e2] = await Promise.all([
        prefetchMissionExecution(501, 'COMPLETED'),
        prefetchMissionExecution(501, 'COMPLETED'),
      ]);
      assert.equal(e1?.missionId, 501);
      assert.equal(e2?.missionId, 501);
      assert.equal(execCalls, beforeReHit);
      assert.equal(getCachedMissionExecution(501)?.execution.missionId, 501);

      invalidateCachedMissionExecution(501);
      assert.equal(getCachedMissionExecution(501), undefined);

      setCachedMissionExecution(601, {
        missionId: 601,
        status: 'COMPLETED',
        tasks: [],
        steps: [],
        dispatches: [],
      });
      assert.equal(getCachedMissionExecution(601)?.status, 'COMPLETED');

      const missionPageSrc = readSrc('../src/features/patrol/pages/MissionCoordinationPage.tsx');
      assert.match(missionPageSrc, /onMouseEnter=\{\(\) => \{ void prefetchMissionExecution\(mission\.id, mission\.status\); \}\}/);
      assert.match(missionPageSrc, /prefetchTopMissionExecutions/);
      assert.match(missionPageSrc, /getCachedMissionExecution/);
    } finally {
      missionApi.list = origList;
      missionApi.execution = origExec;
      clearAllHouseDataCaches();
    }
  });
});
