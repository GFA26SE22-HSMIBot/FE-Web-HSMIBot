import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  clearAllWorkflowCaches,
  getCachedActiveWorkflows,
  getCachedWorkflowDetail,
  invalidateWorkflowCache,
  prefetchActiveWorkflows,
  prefetchWorkflowDetail,
  workflowApi,
  type WorkflowDefinition,
  type WorkflowStep,
} from '../src/services/workflowApi.ts';
import { summarizeWorkflowStep } from '../src/features/patrol/components/CreateMissionModal.tsx';

const readSrc = (relPath: string) => readFileSync(new URL(relPath, import.meta.url), 'utf8');

function sampleWorkflow(id: number, withTasks = false): WorkflowDefinition {
  return {
    workflowId: id,
    houseId: 42,
    workflowKey: `wf-${id}`,
    versionNo: 2,
    name: `Tuần tra mẫu ${id}`,
    description: 'Kiểm tra phòng khách và bếp',
    workflowType: 'PATROL',
    status: 'ACTIVE',
    template: false,
    variableContract: {},
    createdAt: '2026-12-16T00:00:00Z',
    updatedAt: '2026-12-16T00:00:00Z',
    mapId: 7,
    mapName: 'Tầng 1',
    tasks: withTasks
      ? [
          {
            taskId: 100 + id,
            name: 'Lộ trình chính',
            sequenceNo: 1,
            required: true,
            status: 'ENABLED',
            steps: [
              {
                stepId: 1,
                name: 'Tới điểm 1',
                stepType: 'NAVIGATE',
                action: 'MOVE_TO_POINT',
                sequenceNo: 1,
                status: 'ENABLED',
                staticConfig: { endpointKey: 'EP_0001', maxSpeed: 0.2 },
                inputContract: {},
                outputMapping: {},
              },
            ],
          },
        ]
      : [],
  };
}

describe('CreateMissionModal & shared workflow caches', () => {
  it('deduplicates active workflow list and detail prefetches and supports invalidation', async () => {
    clearAllWorkflowCaches();
    let listCalls = 0;
    let getCalls = 0;
    const origList = workflowApi.list;
    const origGet = workflowApi.get;

    workflowApi.list = async () => {
      listCalls += 1;
      return {
        items: [sampleWorkflow(10, false), sampleWorkflow(11, false)],
        size: 100,
        totalElements: 2,
        totalPages: 1,
      };
    };

    workflowApi.get = async (_houseId: number, id: number) => {
      getCalls += 1;
      return sampleWorkflow(id, true);
    };

    try {
      const [l1, l2] = await Promise.all([
        prefetchActiveWorkflows(42),
        prefetchActiveWorkflows(42),
      ]);
      assert.equal(listCalls, 1);
      assert.equal(l1.length, 2);
      assert.equal(l2.length, 2);
      assert.equal(getCachedActiveWorkflows(42)?.length, 2);

      // Drain background detail warmups triggered by prefetchActiveWorkflows
      await Promise.all([
        prefetchWorkflowDetail(42, 10),
        prefetchWorkflowDetail(42, 11),
      ]);
      const warmedGetCalls = getCalls;
      assert.equal(getCachedWorkflowDetail(42, 10)?.tasks.length, 1);

      // Concurrent + repeat detail prefetch hits fresh LRU cache
      const [d1, d2] = await Promise.all([
        prefetchWorkflowDetail(42, 99),
        prefetchWorkflowDetail(42, 99),
      ]);
      assert.equal(d1?.workflowId, 99);
      assert.equal(d2?.workflowId, 99);
      assert.equal(getCalls, warmedGetCalls + 1);

      const cached99 = await prefetchWorkflowDetail(42, 99);
      assert.equal(cached99?.tasks.length, 1);
      assert.equal(getCalls, warmedGetCalls + 1);

      invalidateWorkflowCache(42, 99);
      assert.equal(getCachedWorkflowDetail(42, 99), null);
      assert.equal(getCachedActiveWorkflows(42), null);

      clearAllWorkflowCaches();
      assert.equal(getCachedWorkflowDetail(42, 10), null);
    } finally {
      workflowApi.list = origList;
      workflowApi.get = origGet;
      clearAllWorkflowCaches();
    }
  });

  it('summarizes workflow steps with friendly zone/endpoint names and action parameters', () => {
    const endpointNames = new Map([
      ['EP_0001', 'Cửa chính'],
      ['DOCK_1', 'Trạm sạc phòng khách'],
    ]);
    const zoneNames = new Map([['ZONE_KITCHEN', 'Phòng bếp']]);

    const moveStep: WorkflowStep = {
      stepId: 1,
      name: 'Di chuyển',
      stepType: 'NAVIGATE',
      action: 'MOVE_TO_POINT',
      sequenceNo: 1,
      status: 'ENABLED',
      staticConfig: { endpointKey: 'EP_0001', maxSpeed: 0.2 },
      inputContract: {},
      outputMapping: {},
    };
    const moveSummary = summarizeWorkflowStep(moveStep, { vi: true, endpointNameByKey: endpointNames, zoneNameByKey: zoneNames });
    assert.equal(moveSummary.actionLabel, 'Đi đến điểm');
    assert.deepEqual(moveSummary.detailChips, ['Điểm: Cửa chính', '0.2 m/s']);

    const patrolStep: WorkflowStep = {
      stepId: 2,
      name: 'Quét bếp',
      stepType: 'NAVIGATE',
      action: 'PATROL_ZONE',
      sequenceNo: 2,
      status: 'ENABLED',
      staticConfig: { zoneKey: 'ZONE_KITCHEN', dwellSeconds: 5, returnToStart: true },
      inputContract: {},
      outputMapping: {},
    };
    const patrolSummary = summarizeWorkflowStep(patrolStep, { vi: true, endpointNameByKey: endpointNames, zoneNameByKey: zoneNames });
    assert.equal(patrolSummary.actionLabel, 'Tuần tra khu vực');
    assert.deepEqual(patrolSummary.detailChips, ['Vùng: Phòng bếp', 'Dừng 5s/điểm', 'Quay về điểm đầu']);

    const waitStep: WorkflowStep = {
      stepId: 3,
      name: 'Chờ',
      stepType: 'CONDITION',
      action: 'WAIT',
      sequenceNo: 3,
      status: 'ENABLED',
      staticConfig: { durationSeconds: 120 },
      inputContract: {},
      outputMapping: {},
    };
    const waitSummary = summarizeWorkflowStep(waitStep, { vi: true });
    assert.equal(waitSummary.actionLabel, 'Chờ tại chỗ');
    assert.deepEqual(waitSummary.detailChips, ['2 phút']);
  });

  it('removes the old queue subtitle note and native workflow dropdown in CreateMissionModal', () => {
    const modalSrc = readSrc('../src/features/patrol/components/CreateMissionModal.tsx');
    const pageSrc = readSrc('../src/features/patrol/pages/MissionCoordinationPage.tsx');

    assert.doesNotMatch(modalSrc, /Nhiệm vụ sẽ được đưa vào hàng đợi để robot sẵn sàng thực hiện/);
    assert.doesNotMatch(pageSrc, /Nhiệm vụ sẽ được đưa vào hàng đợi để robot sẵn sàng thực hiện/);
    assert.doesNotMatch(modalSrc, /setForm[\s\S]*?<select[^>]*form\.workflowId/);
    assert.match(modalSrc, /role="listbox"/);
    assert.match(modalSrc, /prefetchWorkflowDetail/);
    assert.match(modalSrc, /summarizeWorkflowStep/);
    assert.match(pageSrc, /prefetchActiveWorkflows/);
  });
});
