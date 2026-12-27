// QA screenshots. Usage: node tests/views.cjs, with Playwright and Chrome installed.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
 const out=process.argv[2]||path.join(require('node:os').tmpdir(),'ring-views');
 fs.mkdirSync(out,{recursive:true});console.log(out);
 const p=await b.newPage();
 const issues=[];
 p.on('pageerror',e=>issues.push(e.message));
 await p.goto(pathToFileURL(path.join(__dirname,'../index.html')).href);
 await p.waitForFunction(()=>typeof board!=="undefined"&&board.heroes.every(img=>img.naturalWidth),{},{timeout:5000});
 const sizes=[[1440,900],[390,844],[844,390],[360,640],[768,1024],[1280,720],[1920,1080],[1024,768],
   [667,375],[320,568],[568,320],[412,915],[812,375],[1024,600],[1366,768],[960,720],[1000,900],[1536,864]];
 for(const [width,height] of sizes){
   await p.setViewportSize({width,height});
   await p.waitForFunction(()=>board.w===innerWidth&&board.h===innerHeight);
   const errors=await p.evaluate(()=>{
     const found=[];
     const wavePlate=document.querySelector('#waveplate').getBoundingClientRect();
     if(document.querySelector('#hp').getBoundingClientRect().right>wavePlate.right-2||
        document.querySelector('.life').getBoundingClientRect().bottom>wavePlate.bottom)found.push('wave readout clipped');
     const selectors=['.economy','#waveplate','#controls','#meters','#context','#roster','.services','#launch'];
     const rects=selectors.map(s=>document.querySelector(s).getBoundingClientRect());
     for(const [i,r] of rects.entries()){
       if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)found.push('outside '+selectors[i]);
       for(let j=0;j<i;j++){
         const v=rects[j];
         if(r.right>v.left&&v.right>r.left&&r.bottom>v.top&&v.bottom>r.top)found.push(selectors[i]+' overlaps '+selectors[j]);
       }
     }
     for(const el of document.querySelectorAll('#hud button,footer button')){
       const r=el.getBoundingClientRect();
       if(!r.width||!r.height)continue;
       if(!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))found.push('blocked button '+(el.id||el.textContent));
     }
     for(const h of g.heroes){
       const [x,y]=board.project(h),cy=y-board.unitSize(h)*.45;
       if(document.elementFromPoint(x,cy)!==field||board.hit(g.units,x,cy,true)!==h)found.push('cannot select '+h.id);
     }
     const radius=Sim.arena.radius;
     if(board.cx-board.sx*radius<0||board.cx+board.sx*radius>innerWidth||board.cy-board.sy*radius<0||board.cy+board.sy*radius>innerHeight)found.push('arena cropped');
     return found;
   });
   issues.push(...errors.map(e=>width+'×'+height+' '+e));
   await p.screenshot({path:path.join(out,(width===1024&&height===600?'1024x600':width)+'.png')});
 }
 await p.setViewportSize({width:1440,height:900});await p.keyboard.press('1');
 await p.waitForFunction(()=>board.w===1440&&roster.children[0].classList.contains('selected'));
 await p.screenshot({path:path.join(out,'sel.png')});await p.keyboard.press('p');
 await p.screenshot({path:path.join(out,'patrol.png')});await p.keyboard.press('Escape');
 await p.keyboard.press('Escape');await p.locator('#launch').click();await p.evaluate(()=>g.step(6));
 await p.waitForFunction(()=>document.getElementById('kills').textContent===String(g.kills));
 await p.screenshot({path:path.join(out,'wave.png')});
 await p.locator('#pause').click();
 await p.keyboard.press('6');await p.keyboard.press('p');await p.keyboard.press('p');
 for(const [key,x,y] of [['7',90,150],['1',-315,-248]]){
   await p.keyboard.press(key);
   const [px,py]=await p.evaluate(([x,y])=>board.project({x,y}),[x,y]);
   await p.mouse.click(px,py,{button:'right'});
 }
 await p.mouse.move(1,1);await p.waitForTimeout(600);
 const frozen=await p.evaluate(()=>g.time);
 for(const [width,height] of [[1440,900],[390,844],[844,390],[320,568]]){
   await p.setViewportSize({width,height});
   await p.waitForFunction(()=>board.w===innerWidth&&board.h===innerHeight);
   assert.ok(await p.evaluate(()=>ui.paused&&!modal&&g.heroes[0].order==='move'&&g.registry.spin.order==='patrol'));
   await p.screenshot({path:path.join(out,'paused-'+width+'.png')});
   await p.locator('#menu').click();
   await p.screenshot({path:path.join(out,'menu-'+width+'.png')});
   await p.locator('[data-dialog="resume"]').click();
   assert.equal(await p.evaluate(()=>g.time),frozen);
 }
 assert.deepEqual(issues,[]);
 console.log('PASS control visibility, tap targets and map bounds at '+sizes.length+' viewport sizes');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
