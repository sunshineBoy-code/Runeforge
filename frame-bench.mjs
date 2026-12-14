// Fixed local fixture. Compare the same scene at the same viewport.
import {World} from './world.ts'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
process.env.SPELL_PORT='5392'
const tick=World.prototype.step
World.prototype.step=function(){
 this.nextWave=Infinity;this.rollCrit=()=>false
 if(!this.ticks){
  for(let i=0;i<18;i++){
   const a=i*Math.PI/9
   this.mobs.push({x:900+235*Math.cos(a),y:650+235*Math.sin(a),uid:++this.seq,hp:1e6,maxHp:1e6,a:a+Math.PI,s:0})
  }
 }
 tick.call(this)
}
await import('./server.ts')
const browser=await chromium.launch({channel:'chrome'})
try{
 for(const mode of ['2d','3d']){
  const page=await browser.newPage({viewport:{width:1100,height:700}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('http://127.0.0.1:5392/?play=endless&mode='+mode+'#perf'+mode)
  await page.click('#go');await page.waitForSelector('#hud:not([hidden])')
  assert.equal(await page.locator('#game canvas').count(),mode==='3d'?2:1)
  await page.mouse.move(784,350);await page.mouse.down()
  await page.waitForTimeout(2800)
  const results=await page.evaluate(async()=>{
   const t=()=>new Promise(r=>requestAnimationFrame(r)),start=await t(),dt=[]
   let prev=start
   while(prev-start<6000){const now=await t();dt.push(now-prev);prev=now}
   dt.sort((a,b)=>a-b)
   return {fps:+(dt.length*1000/(prev-start)).toFixed(1),p95:+dt[Math.floor(dt.length*.95)].toFixed(1),scale:document.querySelector('#game canvas').width/innerWidth}
  })
  console.log(mode,results);assert.deepEqual(errors,[]);await page.close()
 }
}catch(e){console.error(e);process.exitCode=1}
finally{await browser.close();process.exit(process.exitCode||0)}
