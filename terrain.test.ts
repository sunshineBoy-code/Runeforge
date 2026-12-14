import assert from 'node:assert/strict'
import {World,player,move,type Mob} from './world.ts'
import {environment as cfg} from './balance.ts'
import {obstacles} from './layout.ts'
import {generate,fighting} from './route.ts'
import {build,connected,safe,vault,tick,interact,element,onIce,hazard,strike,starts} from './terrain.ts'
import {advance,fallen} from './chapter.ts'
assert(cfg.warning>=cfg.hz&&cfg.minWarning>=cfg.hz&&cfg.hitGap>=cfg.hz&&cfg.maxPercent<=10&&cfg.chain===1)
const total=new Set<number>()
let count=0
for(let i=0;i<1000;i++){
 const r=generate('ENV-'+i)
 for(const n of r.nodes)if(fighting(n.kind)){
  r.trail=[n.id]
  const a=build(r)
  assert.deepEqual(a,build(r));total.add(a.bio);count++
  const blocks=obstacles({room:n.room,terrain:a})
  assert(connected(blocks,a.pads))
  assert(!connected(blocks,[vault]))
  assert(connected(blocks.filter(b=>b!==a.objects[5]),[vault]))
  for(const q of [...a.pads,...a.patches,...a.objects])assert(!safe(q,q.r))
 }
}
assert.equal(total.size,6)
console.log(count,'seeded layouts, all six scenes, protected party spawn, reachable exit, optional sealed vault PASS')
function setup(room=1){
 const w=new World(),r=w.route=generate('proof')
 const n=r.nodes.find(n=>n.room===room&&!n.extra)!
 r.trail=[n.id];w.room=room
 const p=w.people.a=player('mage',0),a=w.terrain=build(r)
 return {w,p,a}
}
{
 const {w,p,a}=setup()
 const h=a.pads[0]
 p.x=h.x;p.y=h.y
 h.left=cfg.warning;h.kind=2
 for(let i=1;i<=cfg.warning;i++){
  w.ticks=i;tick(w)
  if(i<cfg.warning)assert.equal(p.hp,100)
 }
 assert.equal(p.hp,90)
 p.inv=0
 const other={...h,kind:1}
 for(let i=1;i<30;i++){w.ticks++;hazard(w,p,'a',other);assert.equal(p.hp,90)}
 w.ticks++;hazard(w,p,'a',other);assert.equal(p.hp,81)
 for(const start of starts){
  Object.assign(p,start,{inv:0,envNext:0})
  hazard(w,p,'a',{...h,...start});assert.equal(p.hp,81)
 }
 const next=p.envNext=999;advance(w,2);assert.equal(w.people.a.envNext,next)
 console.log('warning, 10% cap, cross-trap lock, spawn immunity and room transition PASS')
}
{
 const {a,w,p}=setup(3)
 const ice=a.patches.find(z=>z.type==='ice')!
 p.x=ice.x;p.y=ice.y
 assert(onIce(w,p));element(w,'a',ice,0,0);assert(!onIce(w,p))
 const vent=a.pads[0]
 element(w,'a',vent,1,0);assert(vent.off)
 w.mobs=Array.from({length:5},(_,uid)=>({x:ice.x+uid,y:ice.y,hp:100,s:0,uid}))
 element(w,'a',ice,2,1);assert(w.mobs.every(m=>m.hp===100))
 element(w,'a',ice,2,0);element(w,'a',ice,2,0)
 assert.deepEqual(w.mobs.map(m=>m.hp),[84,84,84,100,100])
 assert.equal(p.legendHits,0)
 console.log('fire, ice, one-hop electricity, target cap and cooldown PASS')
}
{
 const {w,a,p}=setup()
 const q=w.people.b=player('warrior',2)
 const key=a.objects.find(o=>o.kind===6)!
 const wall=a.objects[5]
 assert(!interact(w,'a',a.key));assert(!interact(w,'a','stale'))
 p.x=wall.x;p.y=wall.y;move(p,0,0,w);assert(Math.abs(p.x-wall.x)>=wall.r+cfg.avatar)
 p.x=key.x+42;p.y=key.y;assert(interact(w,'a',a.key));assert.equal(wall.hp,0)
 p.x=wall.x;p.y=wall.y;move(p,0,0,w);assert.equal(p.x,wall.x)
 for(const [id,person] of Object.entries(w.people)){
  Object.assign(person,vault)
  assert(interact(w,id,a.key));assert(!interact(w,id,a.key))
  assert.equal(person.coins,cfg.secret)
 }
 const chest=a.objects.find(o=>o.kind===1)!
 strike(w,chest,0);strike(w,chest,0);assert.equal(chest.hp,0)
 assert.equal(w.drops.filter(d=>d.owner==='a').length,cfg.treasure)
 assert.equal(w.drops.filter(d=>d.owner==='b').length,cfg.treasure)
 const b=setup()
 strike(b.w,b.a.objects[5],0);strike(b.w,b.a.objects[5],0);assert.equal(b.a.objects[5].hp,0)
 console.log('collision, two vault entrances, personal drops and one-time claims PASS')
}
{
 const {w,a}=setup(2)
 const m:Mob={kind:'ghoul',x:850,y:530,hp:0,s:0}
 for(let i=0;i<6;i++)fallen(w,m)
 assert.equal(a.revived,cfg.revivals);assert(w.mobs.every(m=>m.minion))
 const lord=setup(5)
 lord.w.mobs=[{...m,kind:'boss',crown:3,hp:90}]
 lord.a.pads[0].left=1;tick(lord.w)
 assert.equal(lord.a.pads[0].left,cfg.cycle-2*cfg.stagger)
 const lib=setup()
 lib.w.route!.trail=[lib.w.route!.nodes.find(n=>n.extra)!.id]
 lib.w.terrain=build(lib.w.route!)
 const point=lib.w.terrain.patches.find(z=>z.type==='mana')!
 lib.p.x=point.x;lib.p.y=point.y;lib.p.mp=0
 for(let i=0;i<30;i++)tick(lib.w)
 assert(Math.abs(lib.p.mp-cfg.manaPerSec)<.001)
 console.log('crypt revival cap, throne timing and library mana PASS')
}
