import test from 'node:test';
import assert from 'node:assert/strict';
import { captureOnlyMode, normalizeStepCatalog, stepWrite, validateStepWrite, visionConfig } from '../src/features/patrol/workflowContract';
import { personEvidenceSample } from '../src/features/patrol/workflowSamples';
import { abortableDelay, missionEvent, pollWorkflowEvents } from '../src/services/missionEventStream';
import type { WorkflowDefinition } from '../src/services/workflowApi';
import type { MissionEventView } from '../src/services/missionApi';

const draft = { visionMode: 'PERSON_DETECTION', minConfidence: 0, maxAgeSeconds: 3, evidenceEnabled: true, evidenceDurationSeconds: 4, evidenceMaxImages: 3 };
for (const mode of ['PERSON_DETECTION','FACE_DETECTION','FACE_RECOGNITION','MOTION']) {
  test(`${mode} writes only the mode-specific confidence/evidence fields accepted by Backend`, () => {
    const c = visionConfig({ ...draft, visionMode: mode, originalStaticConfig: { mode: 'PERSON_DETECTION', minConfidence: 0.9, onDetect: { captureMode: 'BEST_SHOT' } } });
    assert.equal('minConfidence' in c, ['PERSON_DETECTION','FACE_DETECTION'].includes(mode));
    assert.equal('onDetect' in c, mode === 'PERSON_DETECTION');
    if ('minConfidence' in c) assert.equal(c.minConfidence, 0); // zero is valid, not a default fallback
    assert.deepEqual(validateStepWrite(stepWrite('ANALYZE_VISION','SENSE_AND_DETECT','Vision',c,15)), []);
  });
}
test('editing vision retains explicit evidence settings and other config instead of silently discarding them', () => {
  const c = visionConfig({ ...draft, evidenceDurationSeconds: 7, evidenceMaxImages: 2, originalStaticConfig: { schemaVersion: 1, mode: 'PERSON_DETECTION', maxAgeSeconds: 3, onDetect: { captureEvidence: true, captureMode: 'BEST_SHOT', durationSeconds: 7, maxImages: 2, upload: true } } });
  assert.deepEqual(c.onDetect, { captureEvidence: true, captureMode: 'BEST_SHOT', durationSeconds: 7, maxImages: 2, upload: true });
  assert.ok(!('onDetect' in visionConfig({ ...draft, evidenceEnabled: false, originalStaticConfig: c })));
});
test('invalid evidence counts/windows and non-finite confidence fail before a request', () => {
  for (const evidenceMaxImages of [0,4,1.5,NaN]) assert.throws(() => visionConfig({ ...draft, evidenceMaxImages }));
  for (const evidenceDurationSeconds of [0,11,1.5,NaN]) assert.throws(() => visionConfig({ ...draft, evidenceDurationSeconds }));
  assert.throws(() => visionConfig({ ...draft, minConfidence: NaN }));
});
test('legacy catalog aliases become public staticConfig names and cannot widen the speed ceiling', () => {
  const catalog = normalizeStepCatalog([{ stepType: 'NAVIGATE', displayName: 'Navigation', actions: [{ action: 'MOVE_TO_POINT', owner: 'ROBOT', executable: false, description: '', fields: [
    { name: 'endpoint_id', type: 'string', required: true, allowedValues: [] }, { name: 'max_speed', type: 'number', required: false, allowedValues: [], maximum: 2 },
  ] }] }]);
  assert.equal(catalog[0].actions[0].executable, false);
  assert.deepEqual(catalog[0].actions[0].fields.map(f => f.name), ['endpointKey','maxSpeed']);
  assert.equal(catalog[0].actions[0].fields[1].maximum, 0.2);
});
for (const vi of [true,false]) test(`patrol sample (${vi ? 'vi' : 'en'}) uses real outputs and valid forward branch names`, () => {
  const sample = personEvidenceSample('CHECKPOINT_A', vi);
  assert.deepEqual(sample.definition.variableContract, {});
  const steps = sample.tasks.flatMap(t => t.steps);
  for (const s of steps) assert.deepEqual(validateStepWrite(s), [], s.name);
  const branchIndex = steps.findIndex(s => s.action === 'CHECK_IF');
  const branch = steps[branchIndex].staticConfig;
  assert.equal(branch.leftOperand, 'recognition_status');
  assert.equal(branch.rightOperand, 'UNKNOWN');
  assert.ok(steps.slice(branchIndex+1).some(s => s.name === branch.onFalse));
  assert.ok(steps.find(s => s.action === 'ANALYZE_VISION')?.staticConfig.onDetect);
  assert.ok(steps.every(s => s.retryCount === 0 && s.retryDelaySeconds === 0));
  assert.doesNotMatch(JSON.stringify(sample), /fireDetected|ppm|Capture fire evidence|Check unknown person/);
});
test('sample requires a real endpoint selection', () => assert.throws(() => personEvidenceSample('', true)));
test('unsupported retry, mappings, fractional sampling and unsafe speed are refused', () => {
  const base = stepWrite('MOVE_TO_POINT','NAVIGATE','Move',{ endpointKey:'A', maxSpeed:0.15 },90);
  for (const invalid of [{ ...base, retryCount:1 }, { ...base, inputContract:{ p:1 } }, { ...base, staticConfig:{ endpointKey:'A', maxSpeed:0.3 } }]) assert.ok(validateStepWrite(invalid).length);
  assert.ok(validateStepWrite(stepWrite('READ_ENVIRONMENT','SENSE_AND_DETECT','Read',{ sensors:['SMOKE'], durationSeconds:1.5, sampleIntervalMs:500 })).length);
});

const workflow = (steps: ReturnType<typeof stepWrite>[], status='ACTIVE') => ({ status, tasks:[{ status:'ENABLED', sequenceNo:1, steps:steps.map((s,i)=>({ ...s, stepId:i+1, sequenceNo:i+1 })) }] }) as WorkflowDefinition;
test('camera only admits a single capture workflow, never a patrol or additional side effect', () => {
  const capture = stepWrite('CAPTURE_MEDIA','EXECUTE_ACTION','Capture',{ mode:'SNAPSHOT' });
  assert.equal(captureOnlyMode(workflow([capture])), 'SNAPSHOT');
  assert.equal(captureOnlyMode(workflow([{ ...capture, staticConfig:{ mode:'VIDEO', durationSeconds:5 } }])), 'VIDEO');
  assert.equal(captureOnlyMode(workflow([capture], 'DRAFT')), null);
  assert.equal(captureOnlyMode(workflow([capture,stepWrite('MOVE_TO_POINT','NAVIGATE','Move',{ endpointKey:'A', maxSpeed:0.1 })])), null);
  assert.equal(captureOnlyMode(workflow([capture,capture])), null);
});

const event = (id: number): MissionEventView => ({ id, missionId:4, eventType:'PERSON_EVIDENCE_CAPTURED', severity:'INFO', description:`Evidence ${id}`, occurredAt:'2026-11-02T00:00:00', idempotencyKey:`event-${id}` });
test('event mapping uses actual id/eventType/description, even for simultaneous events', () => {
  assert.notEqual(missionEvent(event(1)).id, missionEvent(event(2)).id);
  assert.equal(missionEvent(event(1)).event, 'PERSON_EVIDENCE_CAPTURED');
  assert.equal(JSON.parse(missionEvent(event(1)).data).details, 'Evidence 1');
});
test('poller deduplicates by real identity and stops immediately when the House is closed', async () => {
  const controller = new AbortController(); const delivered: string[]=[]; let reads=0, opened=0;
  await pollWorkflowEvents({ signal:controller.signal, intervalMs:0, read:async()=>{ reads++; return [[event(1),event(reads === 1 ? 2 : 3)],[]]; }, onOpen:()=>opened++, onEvent:e=>{ delivered.push(e.id!); if(delivered.length===3) controller.abort(); } });
  assert.equal(opened,1); assert.equal(reads,2);
  assert.equal(new Set(delivered).size,3);
});
test('polling failure reaches the UI and does not announce a connected state', async () => {
  let opened=false;
  await assert.rejects(pollWorkflowEvents({ signal:new AbortController().signal, read:async()=>{throw new Error('Forbidden');}, onOpen:()=>{opened=true;}, onEvent:()=>{} }), /Forbidden/);
  assert.equal(opened,false);
});
test('abort interrupts the polling interval without waiting for its timeout', async () => {
  const c=new AbortController(); const wait=abortableDelay(60000,c.signal); c.abort(); await wait;
});

test('PATROL_ZONE follows ordered Endpoint contract and refuses legacy planner params', () => {
  const step=stepWrite('PATROL_ZONE','NAVIGATE','Patrol Zone',{zoneKey:'ZONE_A',maxSpeed:0.15,sensors:['SMOKE','TEMPERATURE']},90);
  assert.deepEqual(validateStepWrite(step),[]);
  assert.ok(validateStepWrite({...step,staticConfig:{...step.staticConfig,pathPattern:'ZIGZAG'}}).length);
});
