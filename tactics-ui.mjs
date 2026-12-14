// Two real clients, scripted room transition and deterministic simulation time.
import {World} from './world.ts'
import {advance} from './chapter.ts'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
process.env.SPELL_PORT='5397'
let w
const tick=World.prototype.step
World.prototype.step=function(){w=this;if(!this.terrain)tick.call(this)}
await import('./server.ts')
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const errors=[],pages=[]
try{
 for(const flat of [false,true]){
  const p=await browser.newPage({viewport:{width:1360,height:840}})
  p.setDefaultTimeout(12000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto('http://127.0.0.1:5397/?seed=ASH-700'+(flat?'&mode=2d':'')+'#tactics')
  await p.click('#guide')
  await p.click('#bestiary summary')
  assert.match(await p.innerText('#bestiary'),/破防/)
  await p.click('#close');await p.click('#go')
  await p.waitForSelector('#hud:not([hidden])')
  pages.push(p)
 }
 const node=w.route.nodes.find(q=>q.room===5&&!q.extra)
 w.route.trail=[node.id];w.route.battles=5
 advance(w,5);tick.call(w)
 const boss=w.mobs[0]
 boss.x=1100;boss.y=645;boss.hp=Math.floor(boss.maxHp*.6)
 w.roomTime=70
 tick.call(w)
 const check=async s=>Promise.all(pages.map(p=>p.waitForFunction(t=>document.querySelector('#bossHud small').textContent.includes(t),s)))
 await check('锁定')
 const lines=await Promise.all(pages.map(p=>p.innerText('#bossHud small')))
 assert.equal(lines.filter(s=>s.includes('锁定 你')).length,1)
 for(const p of Object.values(w.people))p.inv=1000
 for(let i=0;i<300&&!boss.exposed;i++){
  tick.call(w)
  if(w.danger.some(q=>q.owner===boss.uid&&q.t===36))await check('横移')
 }
 assert.equal(boss.exposed,150)
 await check('5.0s')
 await pages[0].waitForTimeout(480)
 await pages[0].screenshot({path:'boss-break.png'})
 for(let i=0;i<150;i++)tick.call(w)
 await check('0 / 2')
 assert.deepEqual(errors,[])
 console.log('PASS bestiary, two views share target, rush warning, break 5.0s and exit')
}catch(e){console.error(e,errors);process.exitCode=1}
finally{await browser.close();process.exit(process.exitCode||0)}
