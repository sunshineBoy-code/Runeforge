// Full transport interruption, with genuine wall-clock expiry on a dedicated port.
import {io} from 'socket.io-client'
import assert from 'node:assert/strict'
import {World} from './world.ts'
import {current} from './route.ts'
import {advance,waveCount} from './chapter.ts'
import {parked} from './party.ts'
import {createItem} from './gear.ts'
process.env.SPELL_PORT='5402'
let w
const step=World.prototype.step
World.prototype.step=function(){w=this;if(!this.terrain||!this.mobs.length||this.stage!=='fight')step.call(this)}
await import('./server.ts')
const wait=async (f,ms=6000)=>{
 const start=Date.now()
 while(!f()){if(Date.now()-start>ms)throw Error('timeout '+f);await new Promise(r=>setTimeout(r,25))}
}
function connect(ticket,room='bridge'){
 const s=io('http://127.0.0.1:5402',{auth:{room,ticket,chapter:true},reconnection:false,forceNew:true})
 const info={s}
 s.on('seat',o=>Object.assign(info,o));s.on('world',v=>info.v=v)
 for(const key of ['full','closed','occupied'])s.on(key,()=>info.rejected=key)
 return info
}
try{
 const a=connect();await wait(()=>a.v)
 const b=connect();await wait(()=>b.v)
 const c=connect(),d=connect();await wait(()=>c.v&&d.v)
 const original=w.people[b.id]
 original.coins=22;original.locker.push(createItem(original.role,++w.seq,2,2));original.bag[4]=2
 const twin=connect(b.ticket);await wait(()=>twin.rejected==='occupied')
 b.s.io.engine.close();await wait(()=>a.v.offline.length===1)
 assert(!JSON.stringify(a.v).includes(b.ticket))
 const guest=connect();await wait(()=>guest.rejected==='full')
 w.wave=waveCount(w);w.mobs=[]
 await wait(()=>a.v.stage==='pick')
 for(const p of [a,c,d])p.s.emit('choice',1,0)
 await wait(()=>a.v.stage==='route')
 const n=current(w.route)
 for(const p of [a,c,d])p.s.emit('vote',n.id,n.next[0])
 await wait(()=>a.v.stage!=='route')
 advance(w,2)
 const back=connect(b.ticket);await wait(()=>back.v)
 assert.equal(back.id,b.id);assert(back.resumed)
 const restored=back.v.people[b.id]
 assert.equal(restored.coins,22);assert.equal(restored.slot,original.slot)
 assert.equal(restored.locker.length,1);assert.equal(restored.bag[4],2)
 assert.equal(a.v.people[b.id]?.locker.length??0,0)
 assert.equal(back.v.room,2)
 console.log('PASS reserved slot, duplicate blocked, private state, pick, vote and cross-room rejoin')
 c.s.disconnect();d.s.disconnect()
 await wait(()=>Object.keys(w.people).length===2)
 back.s.io.engine.close();await wait(()=>parked(w)[b.id])
 const since=Date.now()
 a.s.io.engine.close();await wait(()=>parked(w)[a.id])
 const before=w.ticks
 await new Promise(r=>setTimeout(r,500))
 assert.equal(before,w.ticks)
 const leader=connect(a.ticket);await wait(()=>leader.v)
 assert(leader.resumed)
 await wait(()=>leader.v.offline.length===0,94000)
 assert(Date.now()-since>=89500)
 const expired=connect(back.ticket)
 await wait(()=>expired.rejected==='closed')
 console.log('PASS all away, real 90 second expiry, locked room rejects expired return')
 process.exit(0)
}catch(e){console.error(e);process.exit(1)}
