import test from 'node:test';
import assert from 'node:assert/strict';
import { authApi } from '../src/services/authApi';
import { missionApi } from '../src/services/missionApi';
import { workflowApi } from '../src/services/workflowApi';
import { alertApi } from '../src/services/alertApi';
import { RobotCameraError } from '../src/services/robotApi';

test('Mission create preserves a caller idempotency key and sends the current workflowId contract', async () => {
  const original=authApi.authFetch; const calls:Array<{ path:string; init?:RequestInit }>=[];
  authApi.authFetch=async(path,init)=>{calls.push({path:String(path),init});return Response.json({data:{id:7,status:'QUEUED'}});};
  try {
    await missionApi.create(3,{robotId:9,workflowId:12,name:'Capture',type:'INSPECTION',bindingId:99,targetX:1,targetY:2},'capture-intent-1');
    await missionApi.create(3,{robotId:9,workflowId:12,name:'Capture',type:'INSPECTION'},'capture-intent-1');
    assert.equal(calls[0].path,'/api/houses/3/missions');
    assert.equal(new Headers(calls[0].init?.headers).get('Idempotency-Key'),'capture-intent-1');
    assert.equal(new Headers(calls[1].init?.headers).get('Idempotency-Key'),'capture-intent-1');
    const body=JSON.parse(String(calls[0].init?.body));assert.equal(body.workflowId,12);assert.ok(!('bindingId' in body));assert.ok(!('targetX' in body));
    assert.ok(calls.every(c=>!c.path.includes('/start')));
  } finally {authApi.authFetch=original;}
});
test('endpoint failure points to DB Endpoint configuration and never asks for unnecessary Sync Now', async () => {
  const original=authApi.authFetch;
  authApi.authFetch=async()=>Response.json({code:'WORKFLOW_ENDPOINT_NOT_FOUND',message:'Endpoint missing'},{status:409});
  try {await assert.rejects(missionApi.start(7),error=>error instanceof Error && /điểm đến/.test(error.message) && !/(Sync Now|Cập nhật cho robot)/.test(error.message));}
  finally {authApi.authFetch=original;}
});
test('event polling uses authenticated current routes, forwards abort, and surfaces authorization failures', async () => {
  const original=authApi.authFetch; const controller=new AbortController();const paths:string[]=[];
  authApi.authFetch=async(path,init)=>{ paths.push(String(path)); assert.equal(init?.signal,controller.signal); return Response.json({content:[{id:1,missionId:7,eventType:'PATROL',description:'Done',occurredAt:'2026-11-02T00:00:00'}]}); };
  try {
    await workflowApi.streamEvents(3,controller.signal,e=>{assert.equal(e.event,'PATROL');controller.abort();});
    assert.ok(paths.some(p=>p.startsWith('/api/houses/3/mission-events')));
    assert.ok(paths.some(p=>p.startsWith('/api/houses/3/missions')));
    authApi.authFetch=async()=>Response.json({message:'HISTORY denied'},{status:403});
    await assert.rejects(workflowApi.streamEvents(3,new AbortController().signal,()=>{}),/HISTORY denied/);
  } finally {authApi.authFetch=original;}
});
test('private Media event listing and signed URL support current raw response shapes', async () => {
  const original=authApi.authFetch;
  authApi.authFetch=async path=>String(path).includes('download-url') ? Response.json({url:'https://storage.example.test/signed/capture.jpg',expiresAt:'2026-11-02T00:05:00'}) : Response.json([{id:11,mediaType:'IMAGE',uploadStatus:'AVAILABLE'}]);
  try {assert.equal((await alertApi.listMediaByEvent(7))[0].id,11);assert.match((await alertApi.getMediaDownloadUrl(11)).url,/storage.example.test/);}
  finally {authApi.authFetch=original;}
});

test('camera configuration/auth errors stop automatic reconnect while transient upstream failures can retry', () => {
  assert.equal(new RobotCameraError('Not configured',503,'CAMERA_NOT_CONFIGURED').retryable,false);
  assert.equal(new RobotCameraError('Busy',503,'CAMERA_BUSY').retryable,false);
  assert.equal(new RobotCameraError('Forbidden',403,'HOUSE_POLICY_DENIED').retryable,false);
  assert.equal(new RobotCameraError('Timeout',504,'CAMERA_TIMEOUT').retryable,true);
});
