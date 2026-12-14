// Test world only: suspend spawns so rescue can be timed without enemy interference.
import {World} from './world.ts'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {createItem} from './gear.ts'
process.env.SPELL_PORT='5401'
const step=World.prototype.step
let w
World.prototype.step=function(){w=this;this.nextWave=Infinity;step.call(this)}
await import('./server.ts')
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const errors=[]
async function join(mode,role){
 const p=await browser.newPage({viewport:{width:1320,height:820}})
 p.setDefaultTimeout(13000)
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto('http://127.0.0.1:5401/?play=endless&mode='+mode+'#squad')
 await p.click('[data-role='+role+']');await p.click('#go')
 await p.waitForSelector('#hud:not([hidden])')
 return p
}
const status=(p,word)=>p.waitForFunction(s=>document.querySelector('#party').textContent.includes(s),word)
try{
 const a=await join('3d','healer'),b=await join('2d','warrior')
 await status(a,'2 在线')
 const [one,two]=Object.keys(w.people),p=w.people[one],q=w.people[two]
 q.hp=0
 await a.waitForSelector('#fallen:not([hidden])')
 await a.mouse.move(785,450)
 await a.keyboard.press('g')
 await b.waitForFunction(()=>document.querySelector('#party span').textContent.includes('集合'))
 await a.keyboard.down('r')
 await status(b,'获救中')
 await a.waitForTimeout(800)
 await a.screenshot({path:'party-rescue.png'})
 await a.keyboard.up('r')
 await status(b,'待救')
 assert.equal(q.hp,0)
 await a.keyboard.down('r')
 await status(b,'保护')
 await a.keyboard.up('r')
 assert.equal(q.hp,56);assert.equal(p.rescues,1)
 q.coins=17;q.locker.push(createItem(q.role,++w.seq,2,1));q.bag[3]=5
 await b.reload()
 await status(a,'离线')
 await b.waitForFunction(()=>document.querySelector('#go span').textContent==='重返小队')
 await b.click('#go');await b.waitForSelector('#hud:not([hidden])')
 await status(a,'2 在线')
 assert.equal(w.people[two],q);assert.equal(q.slot,1);assert.equal(q.coins,17)
 assert.equal(q.hp,56);assert.equal(q.locker.length,1);assert.equal(q.bag[3],5)
 await b.keyboard.down('d');await b.waitForTimeout(350);await b.keyboard.up('d')
 assert(q.x>960)
 await b.click('#help');await b.click('#leaveRun')
 await a.waitForSelector('#party',{state:'hidden'})
 assert.deepEqual(errors,[])
 console.log('PASS two views: ping, release, rescue, reload, return, inventory, input, leave')
}catch(e){console.error(e,errors);process.exitCode=1}
finally{await browser.close();process.exit(process.exitCode||0)}
