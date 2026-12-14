// Real process restarts on an isolated port. Only this fixture starts with protected heroes.
import {spawn} from 'node:child_process'
import {createServer} from 'node:net'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {io} from 'socket.io-client'
import {chromium} from 'playwright'
import {World,player} from './world.ts'
import {openJournal} from './mysql-store.ts'
import {generate} from './route.ts'
import {parked} from './party.ts'
import {createItem} from './gear.ts'
const probe=createServer()
probe.listen(0,'127.0.0.1');await once(probe,'listening')
const port=probe.address().port,url='http://127.0.0.1:'+port
await new Promise(r=>probe.close(r))

process.env.SPELL_PORT=String(port)
let proc
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
async function launch(){
 proc=spawn(process.execPath,['--experimental-strip-types','server.ts'],{stdio:['ignore','pipe','inherit'],windowsHide:true})
 await once(proc.stdout,'data')
}
async function crash(){const done=once(proc,'exit');proc.kill('SIGKILL');await done}
async function wait(check){for(let i=0;i<300;i++){if(await check())return;await delay(40)}throw Error(String(check))}
const room=randomUUID().slice(0,32)
const db=await openJournal(port)
try{
 const w=new World();w.room=1;w.route=generate('MEMORY-72')
 const a=w.people.a=player('mage',0),b=w.people.b=player('healer',4)
 b.slot=1;b.x+=52
 w.step()
 a.coins=64;b.coins=12;a.hp=71;a.inv=b.inv=5000
 a.locker.push(createItem('mage',++w.seq,2,1));a.bag[5]=7
 w.drops.push({owner:'b',uid:++w.seq,age:0,x:100,y:100,kind:'gold'})
 await db.save(room,w,new Map(['a','b'].map(id=>[id,{ticket:id+'-fixture',connection:id,until:0}])))
 await launch()
 const clients=['a','b'].map(id=>{
  const s=io(url,{forceNew:true,auth:{room,ticket:id+'-fixture'},reconnectionDelay:400})
  const x={s,count:0}
  s.on('seat',msg=>{assert(msg.resumed);x.count++})
  s.on('world',v=>x.v=v)
  return x
 })
 await wait(()=>clients.every(c=>c.v?.ticks>2))
 const first=clients[0].v.checkpoint.saved
 await wait(()=>clients[0].v.checkpoint.saved>first)
 const saved=await db.load(room)
 assert(saved.w.ticks>100)
 await crash()
 await launch()
 await wait(()=>clients.every(c=>c.count===2&&c.v?.ticks>=saved.w.ticks))
 await wait(()=>clients.every(c=>c.v?.ticks>saved.w.ticks+5))
 const v=clients[0].v
 assert.equal(v.people.a.coins,64);assert.equal(v.people.a.bag[5],7);assert.equal(v.people.a.hp,71)
 assert.equal(v.people.a.locker.length,1);assert.equal(clients[1].v.people.a.locker.length,0)
 assert.equal(v.route.seed,'MEMORY-72');assert.equal(v.drops.length,0);assert.equal(clients[1].v.drops.length,1)
 assert.equal(v.people.b.slot,1)
 console.log('PASS MySQL checkpoint and two clients rejoined after kill at tick',saved.w.ticks)
 for(const c of clients){const ack=once(c.s,'suspended');c.s.emit('suspend');await ack}
 assert.equal(parked((await db.load(room)).w).a.coins,64)
 const ctx=await browser.newContext({viewport:{width:1280,height:800}})
 const open=async()=>{
  const p=await ctx.newPage();p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message))
  await p.goto(url+'/?play=endless&mode=2d');return p
 }
 let page=await open()
 await page.click('#go');await page.waitForSelector('#hud:not([hidden])')
 await page.click('#help');await page.click('#saveRun')
 await page.waitForSelector('#continueRun')
 await page.click('#continueRun')
 const name=await page.innerText('#runList small')
 const key=name.split(' ')[1].split('　')[0]
 await page.screenshot({path:'continue-072.png'})
 assert(await db.load(key))
 await page.close();await crash()
 await db.pool.execute("UPDATE spell_runs SET body=x'00' WHERE server_port=? AND room=?",[port,Buffer.from(key)])
 await launch()
 page=await open()
 await page.click('#continueRun');await page.click('#runList button')
 await page.waitForSelector('#hud:not([hidden])')
 assert.match(await page.innerText('#notice'),/备份/)
 await wait(async()=>(await db.load(key))?.backup===false)
 await page.click('#help');await page.click('#leaveRun')
 await wait(async()=>!await db.load(key))
 assert.deepEqual(errors,[])
 console.log('PASS suspend, close page, kill process, damage primary, resume backup, repair, discard')
}finally{
 await browser.close()
 if(proc?.exitCode===null&&!proc.killed)await crash()
 await db.pool.execute('DELETE FROM spell_runs WHERE server_port=? AND room=?',[port,Buffer.from(room)])
 await db.close()
}
