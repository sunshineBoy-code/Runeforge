import {World} from './world.ts'
import {waveCount,advance} from './chapter.ts'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
process.env.SPELL_PORT='58134'
let current
const step=World.prototype.step
World.prototype.step=function(){
 current=this
 for(const h of Object.values(this.people))h.inv=600
 step.call(this)
}
await import('./server.ts')
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const errors=[]
let ok=false
try{
 const pages=[]
 for(const mode of ['3d','2d']){
  const p=await browser.newPage({viewport:{width:1280,height:800}})
  pages.push(p)
  p.setDefaultTimeout(15000)
  p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
  await p.goto('http://127.0.0.1:58134/?mode='+mode+'#ice90')
  await p.click('#campaign')
  await p.fill('#seed','FROST-90')
  await p.click('#go')
  await p.waitForSelector('#hud:not([hidden])')
 }
 const [p,q]=pages
 await p.waitForFunction(()=>document.querySelector('#objective').textContent.includes('1 /'))
 assert.equal(Object.keys(current.people).length,2)
 assert(current.campaign)
 function jump(room){
  current.route.trail.push(current.route.nodes.findIndex(n=>n.room===room&&['fight','elite','boss'].includes(n.kind)&&!n.extra))
  current.route.battles++;advance(current,room)
 }
 jump(5)
 await p.waitForSelector('#bossHud:not([hidden])')
 current.mobs=[];current.wave=waveCount(current)
 for(const page of pages)await page.waitForFunction(()=>document.querySelector('#locality').textContent.includes('冰封遗迹'))
 for(let i=2;i<=5;i++){
  jump(i)
  await p.waitForFunction(i=>document.querySelector('#locality').textContent.includes(['','','霜寒森林','深渊矿井','冰晶圣殿','极寒王座'][i]),i)
  await p.waitForTimeout(600)
  if(i===4)await q.screenshot({path:'ice-temple-090.png'})
 }
 const boss=current.mobs.find(m=>m.kind==='boss')
 for(const ratio of [.65,.30]){
  boss.hp=boss.maxHp*ratio
  await p.waitForTimeout(1600)
 }
 assert.equal(boss.crown,3)
 await p.bringToFront()
 await p.waitForTimeout(500)
 await p.screenshot({path:'frost-090.png'})
 current.mobs=[]
 for(const page of pages)await page.waitForFunction(()=>document.querySelector('#title').textContent.includes('霜骨深渊已通关'))
 assert.deepEqual(errors,[]);ok=true
 console.log('PASS simulated 2D + 3D party relay, five regions, three phases, victory')
}finally{await browser.close();process.exitCode=ok?0:1;setTimeout(()=>process.exit(),200)}
