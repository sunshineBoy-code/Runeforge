// Isolated server and four socket clients. Only the test process skips combat.
import {World} from './world.ts'
import {waveCount} from './chapter.ts'
import {generate,current} from './route.ts'
import {io} from 'socket.io-client'
import assert from 'node:assert/strict'
process.env.SPELL_PORT='5372'
let world
const step=World.prototype.step
World.prototype.step=function(){world=this;step.call(this)}
await import('./server.ts')
const peers=[],snaps=new Map()
const seed=Array.from({length:100},(_,i)=>'four-'+i).find(s=>generate(s).nodes[0].next.length===3)
const wait=async condition=>{
 for(let t=0;t<300;t++){
  if(condition())return
  await new Promise(resolve=>setTimeout(resolve,20))
 }
 throw Error('timed out in '+world?.stage)
}
const sync=async stage=>wait(()=>peers.every(s=>snaps.get(s)?.stage===stage))
try{
 for(let i=0;i<4;i++){
  const s=io('http://127.0.0.1:5372',{auth:{chapter:true,room:'four',seed:i?'ignored':seed}})
  peers.push(s);s.on('world',v=>snaps.set(s,v));await wait(()=>snaps.has(s))
 }
 await wait(()=>peers.every(s=>Object.keys(snaps.get(s).people).length===4))
 for(const s of peers)assert.deepEqual(snaps.get(s).route.nodes,generate(seed).nodes)
 world.wave=waveCount(world);world.mobs=[]
 await sync('pick')
 peers.forEach(s=>s.emit('choice',1,0))
 await sync('route')
 const n=current(world.route),choices=n.next.filter(i=>world.route.nodes[i].kind!=='hidden')
 peers[0].emit('vote',n.id,999);peers[0].emit('vote',n.id,choices[0]);peers[0].emit('vote',n.id,choices[1])
 peers[1].emit('vote',n.id,choices[0]);peers[2].emit('vote',n.id,choices[1])
 await wait(()=>Object.keys(world.route.votes).length===3)
 assert.equal(world.stage,'route');assert.equal(world.route.votes[peers[0].id],choices[0])
 peers[3].emit('vote',n.id,choices[1]);await sync('visit')
 const winner=current(world.route)
 assert(choices.includes(winner.id))
 for(const s of peers){
  const r=snaps.get(s).route
  assert(r.lastTie);assert.equal(current(r).id,winner.id);assert.deepEqual(r.trail,world.route.trail)
  s.emit('visit',winner.id,winner.kind==='event'?2:0)
 }
 await sync('route')
 const next=winner.next[0]
 for(const s of peers.slice(0,3))s.emit('vote',winner.id,next)
 await wait(()=>Object.keys(world.route.votes).length===3)
 assert.equal(world.stage,'route')
 peers.pop().disconnect()
 await sync('fight')
 for(const s of peers)assert.equal(current(snaps.get(s).route).id,next)
 console.log('PASS 4 clients, authoritative seed, invalid/duplicate votes, 2:2 tie, synchronized winner, disconnect re-count')
}catch(e){console.error(e);process.exitCode=1}
finally{peers.forEach(s=>s.disconnect());process.exit(process.exitCode||0)}
