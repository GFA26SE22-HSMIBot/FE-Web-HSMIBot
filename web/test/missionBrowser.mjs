// Optional browser smoke: install playwright without changing the production lockfile, then run against local Vite.
// All API, websocket and evidence requests are intercepted. No real Backend/Robot is contacted.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const origin=process.env.TEST_WEB_ORIGIN || 'http://127.0.0.1:4173';
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname), 'Browser smoke must use localhost');
const browser=await chromium.launch({executablePath:process.env.TEST_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const writes=[];const pageErrors=[];
const endpoint={endpointId:7,endpointKey:'CHECKPOINT_A',name:'Checkpoint A',endpointType:'WAYPOINT',frameId:'map',x:1,y:1,yaw:0,zoneId:8,zoneSequenceNo:1};
const zone={zoneId:8,zoneKey:'ZONE_A',name:'Zone A',zoneType:'SPEED',frameId:'map',wallFollowingEnabled:false,polygon:[{x:0,y:0},{x:1,y:0},{x:1,y:1}]};
const vision={stepId:31,name:'Watch people',stepType:'SENSE_AND_DETECT',action:'ANALYZE_VISION',sequenceNo:1,status:'ENABLED',timeoutSeconds:15,retryCount:0,retryDelaySeconds:0,inputContract:{},outputMapping:{},staticConfig:{schemaVersion:1,mode:'PERSON_DETECTION',minConfidence:0.6,maxAgeSeconds:3,onDetect:{captureEvidence:true,captureMode:'BEST_SHOT',durationSeconds:7,maxImages:2,upload:true}}};
const draft={workflowId:12,houseId:3,name:'Fictitious person patrol',workflowType:'PATROL',workflowKey:'example',versionNo:1,status:'DRAFT',variableContract:{},tasks:[{taskId:21,name:'Checkpoint task',required:true,status:'ENABLED',sequenceNo:1,steps:[vision]}]};
const capture={...draft,workflowId:13,name:'Fictitious snapshot',status:'ACTIVE',tasks:[{...draft.tasks[0],steps:[{...vision,action:'CAPTURE_MEDIA',stepType:'EXECUTE_ACTION',staticConfig:{schemaVersion:1,mode:'SNAPSHOT'}}]}]};
const types=[['NAVIGATE',['MOVE_TO_POINT','PATROL_ZONE','DOCK']],['SENSE_AND_DETECT',['ANALYZE_VISION','READ_ENVIRONMENT']],['EXECUTE_ACTION',['CAPTURE_MEDIA','PLAY_AUDIO']],['CONDITION',['WAIT','CHECK_IF']],['NOTIFY',['LOG_EVENT','PUSH_ALERT']]].map(([stepType,actions])=>({stepType,displayName:stepType,actions:actions.map(action=>({action,owner:['CHECK_IF','LOG_EVENT','PUSH_ALERT'].includes(action)?'BACKEND':'ROBOT',executable:action!=='DOCK',description:'Example contract',fields:action==='MOVE_TO_POINT'?[{name:'endpoint_id',type:'string',required:true,allowedValues:[]},{name:'max_speed',type:'number',required:false,allowedValues:[],maximum:2}]:[]}))}));
const account={accountId:1,email:'owner@example.test',fullName:'Example Owner',status:'ACTIVE',systemRole:'USER',emailVerified:true,hasPassword:true};
const house={house:{houseId:3,houseName:'Example House',status:'ACTIVE'},membership:{houseMemberId:1,accountId:1,displayName:'Example Owner',role:'OWNER',status:'ACTIVE'}};
const robot={robotId:9,houseId:3,robotName:'Example Robot',status:'OFFLINE',serialNumber:'EXAMPLE-9'};
const page=await browser.newPage({viewport:{width:1440,height:1100}});
page.on('pageerror',e=>pageErrors.push(e.message));
await page.addInitScript(()=>{localStorage.setItem('hsmibot_lang','vi');localStorage.setItem('hsmibot_user',JSON.stringify({id:'usr_1',name:'Example Owner',email:'owner@example.test',role:'admin',systemRole:'USER'}));localStorage.setItem('hsmibot_selected_house_id','3');localStorage.setItem('hsmibot_access_token',`example.${btoa(JSON.stringify({sub:'1',exp:Math.floor(Date.now()/1000)+3600}))}.example`);});
await page.routeWebSocket('**/ws',ws=>ws.close());
await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),p=url.pathname;
  if(url.origin!==origin) return route.abort();
  if(!p.startsWith('/api/')) return route.continue();
  const respond=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
  const method=request.method();if(method!=='GET') writes.push({path:p,method,body:request.postDataJSON(),headers:request.headers()});
  if(p==='/api/accounts/me') return respond({data:account});
  if(p==='/api/houses') return respond({data:{items:[house],totalElements:1,totalPages:1,page:0,size:50}});
  if(p==='/api/houses/invitations/me') return respond({data:{items:[],totalElements:0,totalPages:0}});
  if(p==='/api/workflow-capabilities') return respond({data:{navigate:{maxSpeedMps:0.2,pathPatterns:[]},actions:types.flatMap(t=>t.actions.map(a=>({type:t.stepType,...a})))}});
  if(p==='/api/step-types') return respond({data:types});
  if(p.startsWith('/api/step-types/')) return respond({data:types.find(t=>t.stepType===p.split('/').at(-1))});
  if(p==='/api/houses/3/map') return respond({data:{mapId:4,houseId:3,status:'READY',frameId:'map',mapName:'Example map',width:100,height:100,resolution:0.05,originX:0,originY:0,originYaw:0}});
  if(p==='/api/maps/4/endpoints') return respond({data:[endpoint]});
  if(p==='/api/maps/4/zones') return respond({data:[zone]});
  if(p==='/api/maps/4/zones/8/endpoints') return respond({data:[endpoint]});
  if(p==='/api/houses/3/workflows') return respond({data:{items:url.searchParams.get('status')==='ACTIVE'?[capture]:[draft],totalElements:1,totalPages:1,size:100}});
  if(p==='/api/houses/3/workflows/12/tasks/21/steps/31' && method==='PUT') {Object.assign(vision,request.postDataJSON());return respond({data:vision});}
  if(p==='/api/houses/3/workflows/12') return respond({data:draft});
  if(p==='/api/houses/3/workflows/13') return respond({data:capture});
  if(p==='/api/houses/3/robots') return respond({data:[robot]});
  if(p==='/api/houses/3/robots/status') return respond({data:[{robotId:9,online:false,source:'DATABASE',pose:null,batteryLevel:null,navigation:null}]});
  if(p==='/api/robots/9/camera/stream') return respond({code:'CAMERA_NOT_CONFIGURED',message:'Example camera unavailable'},503);
  if(p==='/api/houses/3/missions' || p==='/api/houses/3/mission-events') return respond({content:[],number:0,size:30,totalPages:0,totalElements:0});
  return respond({data:[]});
});
try {
  await page.goto(`${origin}/#mission-coordination/workflows`);
  await page.getByRole('button',{name:'Sửa',exact:true}).click();
  const dialog=page.getByRole('dialog');
  assert.equal(await dialog.getByRole('checkbox',{name:/Chụp và upload/}).isChecked(),true);
  assert.equal(await dialog.getByLabel(/Cửa sổ chụp/).inputValue(),'7');
  await dialog.getByLabel(/Tuổi mẫu tối đa/).fill('4');
  await dialog.getByRole('button',{name:'Lưu bước',exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector('[aria-labelledby="step-editor-title"]'));
  let saved=writes.filter(w=>w.path.endsWith('/steps/31')).at(-1).body;
  assert.equal(saved.staticConfig.onDetect.durationSeconds,7);assert.equal(saved.staticConfig.maxAgeSeconds,4);
  await page.getByRole('button',{name:'Sửa',exact:true}).click();
  await page.getByRole('dialog').getByLabel(/Chế độ phân tích AI/).selectOption('FACE_RECOGNITION');
  assert.equal(await page.getByRole('dialog').getByLabel(/Độ tin cậy tối thiểu/).count(),0);
  await page.getByRole('dialog').getByRole('button',{name:'Lưu bước',exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector('[aria-labelledby="step-editor-title"]'));
  saved=writes.filter(w=>w.path.endsWith('/steps/31')).at(-1).body;
  assert.ok(!('minConfidence' in saved.staticConfig));assert.ok(!('onDetect' in saved.staticConfig));
  console.log('PASS browser: evidence editing and FACE_RECOGNITION payload');
  await page.getByRole('button',{name:'Sửa',exact:true}).click();
  await page.getByRole('dialog').getByLabel(/Nhóm bước/).selectOption('NAVIGATE');
  await page.getByRole('dialog').getByLabel(/Thao tác hành động/).selectOption('PATROL_ZONE');
  await page.getByRole('dialog').getByLabel(/Khu vực tuần tra/).selectOption('ZONE_A');
  await page.getByRole('button',{name:'Lưu thứ tự Endpoint',exact:true}).click();
  await page.getByText('Đã lưu thứ tự Endpoint.',{exact:true}).waitFor();
  await page.getByRole('dialog').getByRole('button',{name:'Lưu bước',exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector('[aria-labelledby="step-editor-title"]'));
  saved=writes.filter(w=>w.path.endsWith('/steps/31')).at(-1).body;
  assert.equal(saved.staticConfig.zoneKey,'ZONE_A');assert.ok(!('pathPattern' in saved.staticConfig));assert.ok(!('coverageRequired' in saved.staticConfig));
  assert.deepEqual(writes.find(w=>w.method==='PUT'&&w.path.endsWith('/zones/8/endpoints')).body,{endpointIds:[7]});
  console.log('PASS browser: capability-gated PATROL_ZONE and Zone endpoint order');
  await page.goto(`${origin}/#camera`);
  await page.getByRole('group',{name:'Teleop D-Pad'}).waitFor();
  const chat=page.getByRole('complementary',{name:'Trung Tâm Lệnh & Hội Thoại AI'});
  const camera=page.getByRole('region',{name:'Camera trực tiếp'});
  const cameraBox=await camera.boundingBox(),chatBox=await chat.boundingBox();
  assert.ok(chatBox.x>cameraBox.x+cameraBox.width,'Desktop keeps chat next to the camera');
  assert.equal(await page.getByText('Chụp ảnh / Quay video bằng Mission',{exact:true}).count(),0);
  const writesBeforeControls=writes.length;
  const poseBefore=await page.getByTestId('camera-pose').textContent();
  for(const label of ['Tiến (W)','Rẽ trái (A)','Lùi (S)','Rẽ phải (D)','Xoay 360 độ','Quay camera trái','Quay camera phải','Hạ camera','Nâng camera','DỪNG KHẨN CẤP (SPACE)','Chụp ảnh','Quay video','Âm thanh hai chiều','Hồng ngoại','Lệnh giọng nói']) {
    await page.getByRole('button',{name:label,exact:true}).click();
    await page.getByText('Chưa kết nối kênh điều khiển. Lệnh chưa được gửi tới Robot.',{exact:true}).waitFor();
  }
  assert.equal(await page.getByTestId('camera-pose').textContent(),poseBefore,'Controls do not invent odometry');
  for(const [id,maximum] of [['teleop-linear-speed',0.2],['teleop-angular-speed',0.5]]) {
    const slider=page.locator(`#${id}`);
    await slider.focus();await slider.press('End');
    assert.equal(Number(await slider.inputValue()),maximum);
  }
  await page.getByRole('button',{name:'Thu phóng hiển thị',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Thu phóng hiển thị',exact:true}).textContent(),'1.5x');
  await page.getByRole('button',{name:'Toàn màn hình',exact:true}).click();
  await page.waitForFunction(()=>document.fullscreenElement!==null);
  assert.ok(await page.getByRole('button',{name:'Toàn màn hình',exact:true}).isVisible());
  await page.getByRole('button',{name:'Toàn màn hình',exact:true}).click();
  await page.waitForFunction(()=>document.fullscreenElement===null);
  console.log('PASS browser: restored camera/teleop/chat layout, bounded speed and no fabricated control results');

  await page.getByRole('button',{name:'Kiểm tra bếp ga',exact:true}).click();
  const composer=page.getByRole('textbox',{name:'Nhập lệnh cho Robot'});
  assert.equal(await composer.inputValue(),'Kiểm tra bếp ga và chụp ảnh.');
  await composer.fill('wasd arrows and spaces stay in chat');
  await composer.press('Space');
  assert.equal(await composer.inputValue(),'wasd arrows and spaces stay in chat ');
  await composer.press('Shift+Enter');
  assert.ok((await composer.inputValue()).includes('\n'),'Shift+Enter inserts a new line');
  await composer.press('Enter');
  await chat.getByText('Chưa gửi · AI chưa kết nối. Robot chưa nhận lệnh.',{exact:true}).waitFor();
  assert.equal(await composer.inputValue(),'');
  assert.equal(writes.length,writesBeforeControls,'Control and chat interactions must not issue API writes');
  assert.equal(await chat.locator('img').count(),0,'No stock photos pretending to be Robot evidence');
  await page.getByRole('button',{name:'Đoạn chat mới',exact:true}).click();
  assert.equal(await chat.getByText('Chưa gửi · AI chưa kết nối. Robot chưa nhận lệnh.',{exact:true}).count(),0);
  console.log('PASS browser: chat drafts, quick commands and keyboard focus do not dispatch Robot commands');
  await page.setViewportSize({width:1440,height:1250});
  await page.getByTestId('camera-workspace').scrollIntoViewIfNeeded();
  await page.screenshot({path:'/private/tmp/hsmibot-camera-desktop.png'});

  for(const width of [1024,768,390]) {
    if(width<640) {
      await page.getByTitle('Thu gọn thanh bên',{exact:true}).click();
      await page.waitForFunction(()=>document.querySelector('aside')?.getBoundingClientRect().width<=71);
    }
    await page.setViewportSize({width,height:1000});
    await page.getByTestId('camera-workspace').scrollIntoViewIfNeeded();
    assert.ok(await page.getByTestId('camera-workspace').evaluate(element=>element.scrollWidth<=element.clientWidth+1),`No horizontal overflow at ${width}px`);
    const narrowCamera=await camera.boundingBox(),narrowChat=await chat.boundingBox();
    assert.ok(narrowChat.y>narrowCamera.y+narrowCamera.height,'Narrow screens stack chat below controls');
  }
  await page.screenshot({path:'/private/tmp/hsmibot-camera-mobile.png'});
  await chat.scrollIntoViewIfNeeded();
  assert.ok(await composer.isVisible(),'Chat composer remains reachable on a phone');
  await page.screenshot({path:'/private/tmp/hsmibot-camera-mobile-chat.png'});
  await page.setViewportSize({width:1440,height:1100});
  await page.getByTitle('Mở thanh bên',{exact:true}).click();
  console.log('PASS browser: Camera layout stacks without horizontal overflow at 1024/768/390px (sidebar collapsed on phone)');
  await page.getByRole('button',{name:/EN$/}).click();
  await page.getByRole('heading',{name:'AI Command & Conversation Center',exact:true}).waitFor();
  await page.getByRole('button',{name:'Forward (W)',exact:true}).click();
  await page.getByText('The control channel is not connected. No command was sent to the Robot.',{exact:true}).waitFor();
  await page.getByRole('button',{name:/VI$/}).click();
  console.log('PASS browser: Vietnamese/English Camera labels and control feedback');
  await page.goto(`${origin}/#dashboard`);
  assert.equal(await page.getByRole('button',{name:'Dừng khẩn cấp chưa khả dụng',exact:true}).isDisabled(),true);
  assert.equal(await page.getByRole('button',{name:'Về trạm chưa khả dụng',exact:true}).isDisabled(),true);
  await page.getByRole('button',{name:'Mở điều phối nhiệm vụ',exact:true}).click();
  await page.waitForURL(/mission-coordination/);
  console.log('PASS browser: Dashboard does not simulate E-stop/docking or dispatch');
  assert.deepEqual(pageErrors,[]);
  console.log('PASS browser: no uncaught application errors');
} catch(error) { console.error('Browser page errors:',pageErrors); await page.screenshot({path:'/private/tmp/hsmibot-browser-failure.png',fullPage:true}); throw error; } finally {await browser.close();}
