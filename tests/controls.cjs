// Desktop mouse/keyboard and mobile Chromium touch events. No development server required.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const entry=pathToFileURL(path.resolve(__dirname,'..',process.argv[2]||'index.html')).href;
async function play(browser,touch) {
  const p=await browser.newPage({isMobile:touch,hasTouch:touch,viewport:touch?{width:390,height:844}:{width:1366,height:768}});
  p.setDefaultTimeout(6000);
  const errors=[];
  p.on('pageerror',error=>errors.push(error.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  const check=async(expr,expected)=>assert.deepEqual(await p.evaluate(expr),expected,expr);
  const hit=async selector=>p.locator(selector)[touch?'tap':'click']();
  const point=async (x,y)=>p.evaluate(([x,y])=>{
    const scale=Sim.arena.radius/400;
    return board.project({x:x*scale,y:y*scale});
  },[x,y]);
  const hero=async i=>p.evaluate(i=>{
    const u=g.heroes[i], [x,y]=board.project(u);return [x,y-board.unitSize(u)*.45]
  },i);
  const tap=async pos=>touch?p.touchscreen.tap(...pos):p.mouse.click(...pos);
  const client=await p.context().newCDPSession(p);
  async function drag([x,y],[dx,dy]){
    if(touch){
      for(const [type,X,Y] of [['touchStart',x,y],['touchMove',dx,dy],['touchEnd']]){
        await client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:X,y:Y}]})
      }
    }else{
      await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(dx,dy,{steps:6});await p.mouse.up();
    }
  }
  await p.goto(entry);
  if(touch&&process.env.TRACE_TOUCH){
    p.on('console',m=>console.log(m.text()));
    await p.evaluate(()=>{
      for(const ev of ['pointerdown','pointercancel','pointerup','touchstart','touchend','click']){
        window.addEventListener(ev,e=>console.log(ev,e.target.tagName,e.target.closest('button')?.outerHTML.slice(0,80),e.clientX,e.clientY,'multi',ui.multi,'ids',ui.ids.join(','),'dragging',!!ui.drag),{passive:true});
      }
    });
  }
  await p.waitForFunction(()=>typeof g!=='undefined'&&g.heroes.length===8&&document.querySelectorAll('.hero').length===8);
  await check('Array.from(document.images).every(img=>img.naturalWidth>0)',true);
  await check('g.phase','prep');
  await hit('#pause');await check('ui.paused',true);
  await check('modal','');await check('overlay.hidden',true);
  await check('document.querySelector("#launch b").textContent','继续布防');
  const before=await p.evaluate(()=>g.heroes.map(u=>[u.x,u.y]));
  await tap(await hero(0));await check('ui.ids',['dragon']);
  const [x,y]=await point(-225,-150);
  if(touch)await tap([x,y]);else await p.mouse.click(x,y,{button:'right'});
  await check('g.heroes[0].order','move');
  await drag(await hero(1),await point(225,-220));
  await check('ui.ids',['cat']);await check('g.heroes[1].order','move');
  await hit('[data-do="multi"]');await p.waitForFunction(()=>ui.multi);await hit('.hero:nth-child(3)');await p.waitForFunction(()=>ui.ids.length===2);await check('ui.ids',['cat','saint']);
  await hit('[data-do="patrol"]');await hit('[data-do="arc"]');await hit('[data-do="assign"]');
  await check('g.heroes[1].order','patrol');
  await hit('[data-do="stop"]');await check('g.heroes[1].order','idle');
  await hit('[data-do="resume"]');await check('g.heroes[2].order','patrol');
  await hit('[data-do="cancel"]');
  await drag(await point(-307,55),await point(310,295));
  assert.ok(await p.evaluate(()=>ui.ids.length>=3));
  if(!touch){
    await p.keyboard.press('Shift+1');await p.keyboard.press('6');
    await check('ui.ids',['axe']);await p.keyboard.press('Alt+1');await check('ui.ids',await p.evaluate(()=>ui.groups[1]));
    await p.keyboard.press('Escape');
  }
  await hit('#recruit');await hit('#recruit');await hit('#army');
  await check('g.gold',10);await check('ui.ids.length',2);
  await check('g.heroes.map(u=>[u.x,u.y])',before);
  await hit('#launch');await check('ui.paused',false);await check('g.phase','prep');
  const verifySpeed=async value=>{
    await check('speed',value);
    await check(`Array.from(document.querySelectorAll('#speed [aria-pressed="true"]'),b=>+b.dataset.speed)`,[value]);
  };
  await verifySpeed(1);
  for(const value of [.5,1,2]){
    await hit(`[data-speed="${value}"]`);
    await verifySpeed(value);
  }
  if(!touch)for(const value of [.5,1,2]){
    await p.keyboard.press('f');await verifySpeed(value);
  }
  await hit('#sound');await check('sound',false);
  await hit('#launch');await check('g.phase','wave');
  await p.waitForFunction(()=>g.enemies.length>0);
  await hit('#pause');await check('modal','');await check('ui.paused',true);
  await check('overlay.hidden&&!roster.closest("footer").inert',true);
  await check('document.querySelector("#pause").getAttribute("aria-pressed")','true');
  const state=()=>[g.time,g.waveTime,g.spawned,g.core.hp,g.kills,...[...g.units,...g.enemies,...g.shots].map(u=>[u.id,u.x,u.y,u.hp,u.cool])];
  const snapshot=await p.evaluate(state),time=snapshot[0];
  const initialBean=await p.evaluate(()=>[g.registry.supply.x,g.registry.supply.y]);
  await drag(await hero(6),await point(-78,110));
  await check('g.registry.supply.order','move');
  const oldGoal=await p.evaluate(()=>g.registry.supply.goal);
  await tap(await point(78,110));
  assert.notDeepEqual(await p.evaluate(()=>g.registry.supply.goal),oldGoal);
  await hit('.hero:nth-child(6)');await hit('[data-do="patrol"]');await hit('[data-do="assign"]');
  await check('g.registry.spin.order','patrol');
  await hit('.hero:nth-child(4)');await hit('[data-do="attack"]');
  await tap(await p.evaluate(()=>{
    const e=g.enemies[0], [x,y]=board.project(e);return [x,y-board.unitSize(e)*.43];
  }));
  await check('g.registry.pool.order','focus');await check('g.registry.pool.goal===g.enemies[0]',true);
  await hit('[data-speed="0.5"]');await verifySpeed(.5);
  await hit('#battleStatus');await check('modal','report');await hit('[data-dialog="resume"]');
  await check('ui.paused',true);await hit('#menu');await check('modal','menu');
  await check('document.querySelector("[data-dialog=resume]").textContent','返回调度');
  await hit('[data-dialog="confirm"]');await hit('[data-dialog="menu"]');
  await hit('[data-dialog="resume"]');await check('ui.paused',true);
  await hit('[data-speed="2"]');await verifySpeed(2);
  assert.deepEqual(await p.evaluate(state),snapshot);
  await hit('#pause');await check('ui.paused',false);
  await verifySpeed(2);await p.waitForFunction(t=>g.time>t,time);
  assert.notDeepEqual(await p.evaluate(()=>[g.registry.supply.x,g.registry.supply.y]),initialBean);
  await hit('#menu');await check('modal','menu');
  const menuTime=await p.evaluate(()=>g.time);await p.waitForTimeout(120);
  await check('g.time',menuTime);await hit('[data-dialog="resume"]');
  await p.waitForFunction(t=>g.time>t,menuTime);
  if(!touch){
    await p.keyboard.press('Space');await check('ui.paused',true);await check('modal','');
    await p.keyboard.press('m');await check('modal','menu');
    await p.keyboard.press('Escape');await check('ui.paused',true);await check('modal','');
    await p.keyboard.press('Space');await check('ui.paused',false);await verifySpeed(2);
  }
  await hit('#battleStatus');await check('modal','report');await hit('[data-dialog="resume"]');
  await hit('#guide');await check('modal','help');await hit('[data-dialog="resume"]');
  if(touch){
    await p.setViewportSize({width:844,height:390});await p.waitForFunction(()=>board.w===844);
    await hit('.hero:nth-child(5)');await check('ui.ids',['lady']);
    await tap(await point(-233,60));await check('g.heroes[4].order','move');
    await p.setViewportSize({width:390,height:844});await p.waitForFunction(()=>board.w===390);
  }
  // Accelerate only the simulation clock, keeping UI and phase transitions live.
  await p.evaluate(()=>{const tick=g.step.bind(g);g.step=()=>tick(1.3)});
  await p.waitForFunction(()=>modal==='upgrade');
  await check('g.cards.length',3);await hit('.pick:nth-child(2)');await check('g.wave',2);
  await check('g.upgrades.length',1);
  await hit('#pause');await hit('#menu');await hit('[data-dialog="confirm"]');await hit('[data-dialog="again"]');
  await check('g.wave',1);await check('g.soldiers.length',0);await check('speed',1);await check('ui.paused',false);
  assert.deepEqual(errors,[]);
  console.log(touch?'PASS touch, drag, orientation change and combat':'PASS mouse, keyboard, selection, patrol and combat');
  await p.close();
}
async function verifyClock(browser){
  const p=await browser.newPage({viewport:{width:800,height:480}});
  await p.clock.install({time:new Date('2025-01-01T00:00:00Z')});
  await p.clock.pauseAt(new Date('2025-01-01T00:00:01Z'));
  await p.goto(entry);
  const press=s=>p.evaluate(s=>document.querySelector(s).click(),s);
  await press('#launch');
  await p.clock.runFor(48);
  for(const speed of [.5,1,2]){
    await press(`[data-speed="${speed}"]`);
    const time=await p.evaluate(()=>g.waveTime);
    // 50 frames of 16 ms each. 0.8 s maps to an exact number of 60 Hz ticks.
    await p.clock.runFor(800);
    const elapsed=await p.evaluate(()=>g.waveTime)-time;
    assert.ok(Math.abs(elapsed-.8*speed)<1e-6,`${speed}× advanced ${elapsed} seconds`);
  }
  await press('#pause');
  const frozen=await p.evaluate(()=>[g.waveTime,g.spawned,g.time]);
  await p.clock.runFor(800);
  assert.deepEqual(await p.evaluate(()=>[g.waveTime,g.spawned,g.time]),frozen);
  await press('#pause');
  await p.clock.runFor(800);
  assert.ok(Math.abs((await p.evaluate(()=>g.waveTime))-frozen[0]-1.6)<1e-6);
  console.log('PASS real-time to game-time ratios and pause continuity');
  await p.close();
}
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{await verifyClock(b);await play(b,false);await play(b,true)}
 finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
