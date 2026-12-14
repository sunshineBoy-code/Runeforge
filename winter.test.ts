import assert from 'node:assert/strict'
import {World,player} from './world.ts'
import {generate,fighting,current} from './route.ts'
import {advance,finishTick,populate,special,incoming,waveCount} from './chapter.ts'
import {winter,cold,wall} from './winter.ts'
import {connected,interact} from './terrain.ts'
import {obstacles} from './layout.ts'
import {MemoryJournal} from './journal.ts'
import {parked} from './party.ts'
import {createItem} from './gear.ts'
const w=new World(),p=w.people.a=player('mage',0)
w.campaign=true;w.route=generate('TEST-090');w.room=5;w.wave=1;w.route.battles=6
p.locker.push(createItem('mage',100,2,1));p.worn[1]=100;p.bag[3]=4;p.coins=56;p.cards.push(1)
finishTick(w)
assert.equal(w.act,2);assert.equal(w.stage,'fight');assert.equal(w.route.battles,7)
assert.deepEqual(w.route.nodes,generate('TEST-090-ICE').nodes)
const hero=w.people.a
assert.equal(hero.coins,56);assert.equal(hero.bag[3],4);assert.equal(hero.worn[1],100);assert.equal(hero.cards[0],1)
const j=new MemoryJournal()
j.save('f',w,new Map([['a',{ticket:'test',connection:'a',until:0}]]))
const restored=j.load('f')!.w
assert.equal(restored.act,2);assert.equal(parked(restored).a.coins,56)
cold(hero,150);assert.equal(hero.chill,30)
hero.inv=200
for(let i=0;i<30;i++)w.step()
assert.equal(hero.thaw,90);assert.equal(hero.chill,0)
cold(hero,100);assert.equal(hero.chill,0)
const types=new Set(),maps=new Set()
let count=0
for(let i=0;i<65;i++){
 const r=generate('WINTER-'+i)
 for(const node of r.nodes)if(fighting(node.kind)){
  r.trail=[node.id];r.battles=6+node.room
  const z=new World();z.route=r;z.act=2;z.room=node.room
  const h=z.people.a=player('mage',0)
  populate(z,[h])
  maps.add(z.terrain!.winter)
  if(z.room===3)assert(z.terrain!.pads.every(q=>q.kind===1))
  wall(z,h)
  assert(connected(obstacles(z),[h,...z.terrain!.pads,...z.terrain!.patches]))
  for(const m of z.mobs)types.add(m.species)
  const tile=z.terrain!.objects.find(q=>q.crystal&&q.hp)
  if(tile){h.x=tile.x;h.y=tile.y;assert(interact(z,'a',z.terrain!.key));assert.equal(tile.hp,0)}
  if(z.room!==5){
   z.roomTime=10000;z.mobs=[];populate(z,[h])
   for(const m of z.mobs)types.add(m.species)
  }
  count++
 }
}
const duel=new World(),fighter=duel.people.a=player('mage',0)
duel.act=2;duel.room=1
const guard:import('./world.ts').Mob={uid:900,x:800,y:650,hp:500,maxHp:500,kind:'elite',species:7,barrier:1,s:80}
duel.mobs.push(guard)
duel.hit(guard,2,'a',0,false,false,true,1)
assert(!guard.riposte)
guard.barrier=1
duel.hit(guard,2,'a')
assert(guard.riposte)
special(duel,guard,fighter,100)
assert.equal(duel.danger[0].x,fighter.x)
fighter.inv=0
const hp=fighter.hp
incoming(duel,guard,fighter,'a',0,10)
assert.equal(hp-fighter.hp,11.5)
console.log(count,maps,types)
assert.equal(types.size,10)
w.route.trail=[w.route.nodes.find(n=>n.kind==='boss')!.id];advance(w,5)
const h=w.people.a
populate(w,[h]);const m=w.mobs[0]
for(const ratio of [1,.7,.35]){
 m.hp=m.maxHp!*ratio;w.danger=[];special(w,m,h,200)
 assert.equal(m.crown,ratio===1?1:ratio===.7?2:3)
 w.ticks+=200;w.roomTime=300;special(w,m,h,200)
 assert(w.danger.length&&w.danger.every(d=>d.total>=24))
 assert(w.mobs.filter(x=>x.minion).length<=8)
}
h.inv=0;h.ward=0;h.hp=h.maxHp
incoming(w,m,h,'a',0,999)
assert(h.hp>=h.maxHp*.65)
w.mobs=[];w.danger=[];finishTick(w);assert.equal(w.stage,'won')
console.log('PASS carry, checkpoint, immunity, wall routes, variants, phases, limits, final victory')
