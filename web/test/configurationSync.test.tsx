import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ConfigurationTracker, SyncView } from '../src/features/mapping/configurationTracker';
import { ConfigurationSyncDetails } from '../src/features/mapping/components/ConfigurationSyncPanel';
import { configurationSyncApi, ConfigurationStatus } from '../src/services/configurationSyncApi';
import { mappingApi } from '../src/services/mappingApi';
import { authApi } from '../src/services/authApi';
const fixture = JSON.parse(readFileSync(new URL('../../docs/contracts/config-sync-v1/status.json', import.meta.url), 'utf8')).data as ConfigurationStatus;
const pause = (ms=15) => new Promise(resolve => setTimeout(resolve, ms));
function setup(status: ConfigurationStatus = { ...fixture, pendingRequestId: null }) {
  const reads: any[] = [], posts: any[] = [], views: SyncView[] = [];
  const api = { status: async (...args: any[]) => { reads.push(args); return status; }, sync: async (...args: any[]) => { posts.push(args); return fixture; } };
  const tracker = new ConfigurationTracker(3,9,api,view=>views.push(view),5);
  return {tracker,api,reads,posts,views};
}
test('initial status and Save refresh never initiate sync or poll arbitrary latest versions', async () => {
  const s=setup();await s.tracker.refresh();await s.tracker.refresh();await pause();
  assert.equal(s.reads.length,2);assert.equal(s.posts.length,0);s.tracker.close();
});
test('Sync Now creates real request and stays pending until Robot ACK', async () => {
  const s=setup();await s.tracker.sync();assert.equal(s.posts.length,1);
  assert.equal(s.views.at(-1)?.status?.status,'ROBOT_OFFLINE');
  assert.ok(s.views.every(v=>v.status?.status!=='APPLIED'));s.tracker.close();
});
test('request polling stops at ACK terminal and reports actual versions', async () => {
  const applied={...fixture,status:'APPLIED' as const,requestStatus:'APPLIED' as const,pendingRequestId:null,appliedVersion:8};
  const s=setup(applied);await s.tracker.sync();await pause();
  assert.equal(s.views.at(-1)?.status?.appliedVersion,8);assert.equal(s.views.at(-1)?.status?.desiredVersion,8);
  const count=s.reads.length;await pause();assert.equal(s.reads.length,count);s.tracker.close();
});
for (const phase of ['SYNC_FAILED','MAP_MISMATCH'] as const) test(`displays ${phase} and stops polling`,async()=>{
  const s=setup({...fixture,status:phase,requestStatus:phase,pendingRequestId:null,lastSyncError:'CONFIG_INVALID'});
  await s.tracker.sync();await pause();assert.equal(s.views.at(-1)?.status?.status,phase);
  const count=s.reads.length;await pause();assert.equal(s.reads.length,count);s.tracker.close();
});
test('close or House switch aborts pending HTTP and prevents delayed updates',async()=>{
  const s=setup();let finish: ((value: ConfigurationStatus)=>void)|undefined;let signal:AbortSignal|undefined;
  s.api.status=async (...args:any[])=>{signal=args[2];return new Promise(resolve=>{finish=resolve;});};
  const load=s.tracker.refresh();s.tracker.close();assert.equal(signal?.aborted,true);finish?.(fixture);await load;assert.equal(s.views.length,0);
});
test('backend/auth failure never produces success and preserves retry control',async()=>{
  const s=setup();s.api.sync=async()=>{throw new Error('Unauthorized');};await s.tracker.sync();
  assert.equal(s.views.at(-1)?.error,'Unauthorized');assert.equal(s.views.at(-1)?.submitting,false);assert.equal(s.views.at(-1)?.status,null);s.tracker.close();
});
test('timeout leaves durable request pending and ends active polling',async()=>{
  const views:SyncView[]=[];let reads=0;
  const tracker=new ConfigurationTracker(3,9,{status:async()=>{reads++;return fixture;},sync:async()=>fixture},v=>views.push(v),2,1);
  await tracker.sync();await pause();const count=reads;await pause();assert.equal(reads,count);assert.match(views.at(-1)?.error||'',/Yêu cầu vẫn được lưu/);tracker.close();
});
test('status panel renders real versions, offline, error, OWNER button and no fake APPLIED',()=>{
  const render=(owner:boolean)=>renderToStaticMarkup(<ConfigurationSyncDetails view={{status:fixture,error:null,submitting:false}} owner={owner} sync={()=>{}} refresh={()=>{}}/>);
  const markup=render(true);assert.match(markup,/Hệ thống: 8/);assert.match(markup,/Robot: 7/);assert.match(markup,/Robot ngoại tuyến/);assert.match(markup,/Cập nhật cho robot/);assert.doesNotMatch(markup,/Đã đồng bộ/);
  assert.doesNotMatch(render(false),/Cập nhật cho robot<\/button>/);
});
test('real CRUD and Sync services use scoped routes; Save never sends config sync',async()=>{
  const original=authApi.authFetch;const calls:Array<{url:string;method?:string}>=[];
  authApi.authFetch=async (url:any,init:any={})=>{calls.push({url:String(url),method:init.method});return new Response(JSON.stringify({data:fixture}),{status:init.method==='DELETE'?200:200,headers:{'Content-Type':'application/json'}});};
  try {
    await mappingApi.createZone(3,{name:'Zone',zoneType:'SPEED',polygon:[{x:0,y:0},{x:1,y:0},{x:1,y:1}]});
    await mappingApi.updateEndpoint(3,21,{name:'Waypoint',endpointType:'WAYPOINT',x:1,y:1,yaw:0});
    await mappingApi.deleteZone(3,11);
    assert.ok(calls.every(c=>!c.url.includes('/configuration/')));
    const signal=new AbortController().signal;await configurationSyncApi.status(3,9,signal);await configurationSyncApi.sync(3,9,signal);
    assert.deepEqual(calls.at(-1),{url:'/api/houses/3/robots/9/configuration/sync',method:'POST'});
    assert.deepEqual(calls.at(-2),{url:'/api/houses/3/robots/9/configuration/status',method:'GET'});
  } finally {authApi.authFetch=original;}
});
test('refresh while Sync POST is in flight cannot overwrite request tracking with old status',async()=>{
  const s=setup();let finish:((v:ConfigurationStatus)=>void)|undefined;
  s.api.sync=async()=>new Promise(resolve=>{finish=resolve;});
  const submit=s.tracker.sync();await s.tracker.refresh();assert.equal(s.reads.length,0);
  finish?.(fixture);await submit;assert.equal(s.views.at(-1)?.status?.pendingRequestId,fixture.requestId);s.tracker.close();
});
