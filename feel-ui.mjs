import {World} from './world.ts'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
process.env.SPELL_PORT='5393'
let world,stop=false
const tick=World.prototype.step
World.prototype.step=function(){
 world=this;this.nextWave=Infinity
 if(!stop)tick.call(this)
}
await import('./server.ts')
const browser=await chromium.launch({channel:'chrome'})
try{
 for(const mode of ['2d','3d']){
  const p=await browser.newPage({viewport:{width:1100,height:700}})
  const errors=[]
  let sent=0
  p.on('pageerror',e=>errors.push(e.message))
  p.on('websocket',s=>s.on('framesent',f=>{if(String(f.payload).includes('"input"'))sent++}))
  p.setDefaultTimeout(12000)
  await p.goto('http://127.0.0.1:5393/?play=endless&mode='+mode+'#feel'+mode)
  await p.click('#go');await p.waitForSelector('#hud:not([hidden])')
  await p.click('#help');await p.check('#showFps')
  if(mode==='3d')await p.selectOption('#quality','low')
  await p.click('#close')
  await p.waitForSelector('#fps')
  const sizes=await p.locator('#game canvas').evaluateAll(a=>a.map(c=>c.width))
  assert.deepEqual(sizes,mode==='3d'?[770,1100]:[1100])
  await p.waitForTimeout(1800)
  sent=0;await p.waitForTimeout(2000)
  console.log(mode,sizes,'idle inputs/2s',sent)
  assert(sent>0&&sent<=6)
  const h=Object.values(world.people)[0]
  stop=true
  h.skill=h.spellCD=3
  await p.waitForTimeout(120)
  await p.keyboard.press('3');await p.keyboard.press('4')
  await p.waitForFunction(()=>document.querySelector('#queued').textContent.includes('3 + 4'))
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
  await p.waitForFunction(()=>!document.querySelector('#queued').textContent)
  assert(!h.request&&h.spellAim===null)
  await p.keyboard.press('4')
  await p.waitForSelector('#queued:not(:empty)')
  stop=false;await p.waitForTimeout(400)
  assert.equal(h.casts,1)
  await p.keyboard.press('3');await p.waitForTimeout(350)
  assert(h.skill>0)
  assert.deepEqual(errors,[]);await p.close()
 }
}catch(e){console.error(e);process.exitCode=1}
finally{await browser.close();process.exit(process.exitCode||0)}
