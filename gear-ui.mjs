// Isolated integration fixture. Do not start this server for normal play.
import assert from 'node:assert/strict'
import {World} from './world.ts'
import {winterLoot,main,change,createItem} from './gear.ts'
import {chromium} from 'playwright'
import {io} from 'socket.io-client'
process.env.SPELL_PORT='5361'
let current
const step=World.prototype.step
World.prototype.step=function(){current=this;this.nextWave=Infinity;step.call(this)}
await import('./server.ts')
const browser=await chromium.launch({channel:'chrome'})
const p=await browser.newPage({viewport:{width:1180,height:795}})
const errors=[]
p.setDefaultTimeout(9000)
p.on('pageerror',e=>errors.push(e.message))
const url='http://127.0.0.1:5361'
let peer
try{
 await p.goto(url+'/?play=endless&mode=2d#armor')
 await p.click('#go');await p.waitForSelector('#equipment')
 peer=io(url,{auth:{room:'armor'}})
 await new Promise((resolve,reject)=>{peer.once('world',resolve);peer.once('closed',()=>reject(Error('late join')))})
 for(let i=0;i<260&&!current;i++)await p.waitForTimeout(50)
 const hero=Object.values(current.people)[0]
 for(let i=0;i<6;i++){
  const x=createItem('mage',++current.seq,3,i)
  x.mods=[...new Set([main[i],'crit','armor','cdr','move'])].slice(0,4);x.set=i<4?0:1
  hero.locker.push(x);assert(change(current,hero,'wear',x.uid,hero.revision))
 }
 hero.haste=3000
 const item=createItem('mage',++current.seq,1,0)
 hero.locker.push(item);hero.revision++
 await p.keyboard.press('c')
 await p.waitForFunction(()=>document.querySelector('[data-stat=crit] b')?.textContent==='60%')
 assert.deepEqual(await p.locator('#readout [data-stat] b').allTextContents(),['60%','35%','30%','40%'])
 await p.screenshot({path:'gear-preview.png'})
 await p.click('[data-action=wear]')
 await p.waitForSelector('#outfit [data-uid="'+item.uid+'"]')
 assert.equal(hero.worn[0],item.uid)
 await p.click('#pack button');await p.click('[data-action=sell]')
 await p.waitForFunction(()=>!document.querySelector('#pack button'))
 assert.equal(hero.coins,5)
 const frost=createItem(hero.role,++current.seq,3,1)
 winterLoot(hero,frost);hero.locker.push(frost);hero.revision++
 await p.click('#pack [data-uid="'+frost.uid+'"]')
 assert.equal(await p.locator('[data-action=sell]').count(),0)
 await p.click('#inspect button[aria-pressed=false]')
 await p.waitForSelector('#inspect button[aria-pressed=true]')
 assert.equal(hero.socketed.length,1)
 await p.screenshot({path:'ice-gear-091.png'})
 await p.keyboard.press('Escape')
 await p.keyboard.press('b')
 await p.click('#matrices section:nth-child(3) button:nth-of-type(2)')
 await p.click('#inscribe')
 await p.waitForFunction(()=>document.querySelector('#formula').textContent.includes('寒霜'))
 const snap=await new Promise(resolve=>peer.once('world',resolve))
 const other=Object.entries(snap.people).find(([id])=>id!==peer.id)[1]
 assert.deepEqual(other.gems,[]);assert.deepEqual(other.locker,[]);assert.deepEqual(other.worn,[])
 const ok=await peer.timeout(3000).emitWithAck('gear',0,'sell',item.uid,0)
 assert.equal(ok,false)
 peer.disconnect()
 await p.waitForTimeout(300)
 hero.hp=0
 await p.waitForSelector('#menu:not([hidden])');await p.click('#go')
 await p.waitForSelector('#equipment')
 await p.waitForFunction(()=>document.querySelector('#formula').textContent.includes('烈焰'))
 const fresh=Object.values(current.people)[0]
 assert.deepEqual(fresh.locker,[]);assert.deepEqual(fresh.kit,[0,0,0,0]);assert.equal(fresh.coins,0)
 assert.deepEqual(errors,[])
 console.log('PASS UI caps, compare, wear, sell, isolated peer snapshot, endless gear + rune reset')
}catch(e){console.error(e,errors);process.exitCode=1}
finally{peer?.disconnect();await browser.close();process.exit(process.exitCode||0)}
