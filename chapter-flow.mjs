// Isolated browser fixture. Simulate defeated waves only in this test process.
import {World} from './world.ts'
import {current as nodeAt,fighting} from './route.ts'
import {waves} from './paths.ts'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
process.env.SPELL_PORT='5186'
let current
const next=World.prototype.step
World.prototype.step=function(){current=this;next.call(this)}
await import('./server.ts')
const br=await chromium.launch({channel:'chrome',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const errors=[]
async function join(flat){
 const p=await br.newPage({viewport:{width:1320,height:820}})
 p.setDefaultTimeout(11000)
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto('http://127.0.0.1:5186/'+(flat?'?mode=2d':'')+'#team')
 await p.click('[data-role=control]')
 await p.locator('#branches button').nth(flat?0:1).click()
 await p.fill('#seed',flat?'ignored-client':'ASH-600')
 await p.click('#go')
 await p.waitForSelector('#hud:not([hidden])')
 return p
}
let ok=false
try{
 const p=await join(false),q=await join(true)
 for(let i=1;i<=4;i++){
  await p.waitForFunction(i=>document.querySelector('#objective').textContent.startsWith('第 '+i+' 战'),i)
  if(i===1){
   const member=Object.values(current.people)[0]
   member.coins=11;member.hp=51;member.bag[4]=3
  }
  if(i>=2){
   if(i===4)current.drops.push({owner:Object.keys(current.people)[0],kind:'relic',uid:++current.seq,age:0,x:1060,y:625})
   await p.waitForTimeout(600)
   await p.screenshot({path:'room-'+i+'.png'})
  }
  current.wave=waves[i-1];current.mobs=[]
  for(const page of [p,q])await page.waitForSelector('#choices button')
  assert.equal(await p.locator('#choices button').count(),i===4?2:3)
  if(i===1){
   await p.click('#tonic')
   await p.waitForFunction(()=>document.querySelector('#tonic').textContent==='本间已饮用')
   assert.equal(Object.values(current.people)[0].coins,3)
   const old=await p.locator('#choices strong').last().innerText()
   await p.click('#again')
   await p.waitForFunction(()=>document.querySelector('#again').disabled)
   assert.notEqual(await p.locator('#choices strong').last().innerText(),old)
  }
  if(i===1){
   const [a,b]=Object.values(current.people)
   await p.click('#gifts button:nth-of-type(2)')
   await p.waitForSelector('#gifts button',{state:'detached'})
   assert.equal(b.gifts.length,3)
   a.coins=20
   await p.click('#restForge')
   await p.waitForSelector('#shelf button:enabled')
   await p.click('#merges button')
   await p.waitForFunction(()=>!document.querySelector('#merges button'))
   assert.ok(a.bag[5]>=1)
   await p.click('#shelf button:first-child')
   await p.waitForFunction(()=>document.querySelector('#shelf button').textContent==='已售出')
   assert.equal(a.coins,16)
   await p.click('#reroll')
   await p.waitForFunction(()=>document.querySelector('#reroll').textContent.includes('余 1'))
   assert.equal(a.coins,14)
   await p.screenshot({path:'market.png'})
   await p.click('#inscribe')
   await p.waitForSelector('#workbench',{state:'hidden'})
   assert.equal(b.rerolls,0)
  }
  await p.locator('#choices button').nth(1).click()
  if(i===1||i===4)await p.screenshot({path:'draft-'+i+'.png'})
  await p.click('#confirm')
  await p.waitForFunction(()=>document.querySelector('#title').textContent==='准备就绪')
  assert.equal(current.stage,'pick')
  await q.locator('#choices button').first().click()
  await q.click('#confirm')
  for(let step=0;step<6;step++){
   await p.waitForFunction(()=>document.querySelector('#atlasTitle').textContent==='选择下一站'&&document.querySelector('#atlas').open)
   await q.waitForFunction(()=>document.querySelector('#atlasTitle').textContent==='选择下一站'&&document.querySelector('#atlas').open)
   const r=current.route,n=nodeAt(r)
   assert.equal(r.seed,'ASH-600')
   assert.equal(await p.innerHTML('#road'),await q.innerHTML('#road'))
   const options=n.next.map(k=>r.nodes[k])
   const dest=options.find(x=>!x.extra&&x.kind!=='elite'&&x.kind!=='hidden')
   if(i===1&&step===0)await p.screenshot({path:'atlas.png'})
   const selector='#routeChoices [data-index="'+dest.id+'"]'
   await p.click(selector)
   await p.waitForFunction(()=>document.querySelector('#routeNote').textContent.includes('等待队友'))
   assert.equal(current.stage,'route')
   await q.click(selector)
   if(fighting(dest.kind)){await p.waitForSelector('#hud:not([hidden])');break}
   for(const page of [p,q]){
    await page.waitForFunction(()=>document.querySelector('#atlasTitle').textContent!=='选择下一站')
    if(dest.kind==='shop'||dest.kind==='event')await page.locator('#routeChoices button').last().click()
    else await page.locator('#routeChoices button').first().click()
   }
   await p.waitForFunction(()=>document.querySelector('#atlasTitle').textContent==='选择下一站')
  }
  assert.equal(current.room,i+1)
 }
 await p.waitForSelector('#bossHud:not([hidden])')
 const boss=current.mobs.find(m=>m.kind==='boss')
 await p.waitForTimeout(1900)
 boss.hp=boss.maxHp*.56
 await p.waitForFunction(()=>document.querySelector('#bossHud strong').textContent.includes('冲锋'))
 await p.waitForTimeout(1100);await p.screenshot({path:'guardian.png'})
 boss.hp=boss.maxHp*.21
 await q.waitForFunction(()=>document.querySelector('#bossHud strong').textContent.includes('狂暴'))
 current.extra(boss,boss.maxHp,Object.keys(current.people)[0])
 await p.waitForSelector('#choices article')
 await p.screenshot({path:'victory.png'})
 assert.equal(current.stage,'won')
 assert.ok(Object.values(current.people).every(p=>p.prize%4===3&&p.blessing>=0))
 assert.equal(await p.locator('#choices article').count(),2)
 await p.click('#back');await q.click('#back')
 await p.waitForSelector('#menu:not([hidden])')
 await q.waitForSelector('#menu:not([hidden])')
 await q.locator('#branches button').nth(1).click()
 await p.click('#go');await q.click('#go')
 await q.waitForSelector('#hud:not([hidden])')
 assert.deepEqual(Object.values(current.people).map(p=>p.path),[7,7])
 for(const member of Object.values(current.people))member.hp=0
 await q.waitForFunction(()=>document.querySelector('#title').textContent==='小队倒下了')
 await p.waitForSelector('#choices article')
 assert.equal(current.stage,'lost')
 assert.deepEqual(errors,[])
 console.log('2D + 3D, draft, reroll, party lock, guardian, victory, same path rematch and defeat OK')
 ok=true
}finally{
 await br.close()
 if(ok)process.exit(0)
 else{console.error(errors);setTimeout(()=>process.exit(1),300)}
}