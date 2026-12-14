import assert from 'node:assert/strict'
import {player,World,type Mob,type Hero} from './world.ts'
import {advance,finishTick} from './chapter.ts'
import {shield,defend,freeze} from './runes.ts'
import {recipe,request,cast,update} from './forge.ts'
import {cards} from './paths.ts'
import {directFactor,stats,limits,change,drop,main,qTime,evadeTime,cooldown,chillCredit,trigger,createItem,type Stat} from './gear.ts'
function arena(){
 const w=new World(),p=player('mage',0)
 w.people.a=p;w.nextWave=Infinity
 return {w,p}
}
function load(p:Hero,keys:Stat[],set=-1){
 p.locker=[];p.worn.fill(0)
 main.forEach((k,i)=>{
  const uid=i+1
  p.worn[i]=uid;p.locker.push({uid,slot:i,set:set<0?i%4:set,tier:3,mods:[k,...keys.filter(x=>x!==k).slice(0,3)]})
 })
}
const mob=(uid:number,hp=500):Mob=>({uid,hp,x:930+uid,y:650,s:0})
assert.deepEqual([limits.crit,limits.cdr,limits.move,limits.armor,limits.depth],[60,35,30,40,1])
for(let tier=0;tier<4;tier++)for(let i=0;i<100;i++){
 const item=createItem('control',i,tier)
 assert.equal(item.mods.length,tier+1);assert.equal(new Set(item.mods).size,item.mods.length)
}
{
 const {w,p}=arena()
 assert.equal(stats(p).crit,18)
 load(p,['crit','cdr','armor'])
 assert.equal(stats(p).crit,60)
 const rng=Math.random
 try{Math.random=()=>.599999;assert(w.rollCrit(p));Math.random=()=>.6;assert(!w.rollCrit(p))}finally{Math.random=rng}
 console.log('1 PASS crit 18 + 60 -> 60%, threshold tested')
 p.cards=['轻步','余裕'].map(n=>cards.findIndex(c=>c[0]===n))
 assert.equal(stats(p).cdr,35);assert.equal(qTime(p),156);assert.equal(evadeTime(p),39)
 w.activate(p,'a');chillCredit(p);assert.equal(p.skill,156)
 p.bag[19]=1
 assert(request(w,p,0));cast(w,p,'a')
 assert.equal(p.spellCD,98);assert.equal(recipe(p.role,p.kit,p.bag,35).cd,98)
 p.qTotal=p.skill=240;p.qCredit=0
 p.skill-=20;chillCredit(p);chillCredit(p);chillCredit(p);assert.equal(p.skill,136)
 for(let n=1;n<=400;n++)assert(cooldown(n,80,90)*100>=65*n)
 console.log('2 PASS Q 156/240, E 98/150, dash 39/60, repeated credit capped')
}
{
 const {w,p}=arena()
 load(p,['move']);assert.equal(stats(p).move,30)
 p.locker.splice(1);p.worn.fill(0,1);p.bridge=30;p.haste=60
 p.cards=[cards.findIndex(c=>c[0]==='祈风')];shield(p,9,120,'a')
 assert.equal(stats(p,w.people).move,30)
 p.input.x=1
 for(let i=0;i<6;i++)w.step()
 assert(Math.abs(p.speed-246*1.3)<1e-6)
 console.log('3 PASS additive movement capped at 319.8 units/s')
}
{
 const {p,w}=arena()
 load(p,['armor']);assert.equal(stats(p).armor,40)
 defend(w,p,'a',0,100);assert.equal(p.hp,40)
 p.hp=100;p.guard=50;p.inv=0
 defend(w,p,'a',0,100);assert.equal(p.hp,85)
 console.log('4 PASS equipment 48 -> 40%, independent guard reduces 100 to 15')
}
{
 const {w,p}=arena()
 load(p,['crit'],0)
 const a=mob(1),b=mob(2)
 w.mobs=[a,b]
 w.direct(a,10,'a',0,true)
 assert.equal(p.legendHits,2);assert.equal(p.gearDamage,27)
 for(const e of ['crit','pulse','q','dash'] as const)trigger(w,'a',e,a,1)
 assert.equal(p.legendHits,2);assert.equal(w.fires.length,0)
 trigger(w,'a','q',p,0);trigger(w,'a','dash',p,0);trigger(w,'a','pulse',a,0)
 assert.equal(p.legendHits,6);assert.equal(w.fires[0].depth,1)
 a.hp=4;const start=b.hp
 for(let i=0;i<60;i++)w.updateFire()
 assert.equal(p.legendHits,6);assert.equal(w.fires.length,0);assert.equal(start-b.hp,20)
 load(p,['crit'],3);freeze(w,b,10,'a');assert.equal(p.legendHits,6)
 console.log('5 PASS all six legendary effects, delayed ticks and secondary dispatch blocked')
}
{
 const {w,p}=arena()
 load(p,['crit','armor','cdr'])
 p.kit=[0,2,0,2];w.rollCrit=()=>true
 const dmg=recipe(p.role,p.kit).damage*1.75*directFactor(p,true,false)
 const target=mob(1,dmg+4)
 w.mobs=[target];assert(request(w,p,0));cast(w,p,'a');update(w)
 assert(target.hp<=0);assert.equal(p.legendHits,1);assert.equal(p.procs,0);assert.equal(w.fires.length,0)
 p.spellCD=0;target.hp=dmg-1;assert(request(w,p,0));cast(w,p,'a');update(w)
 assert.equal(p.procs,1);assert.equal(w.fires[0].depth,1)
 console.log('5 PASS legendary last hit cannot satisfy direct kill trigger or invoke legendary fire')
}
{
 const {w,p}=arena();w.room=1
 const q=w.people.b=player('warrior',2)
 drop(w,mob(1));assert.equal(p.locker.length,1);assert.equal(q.locker.length,1)
 const uid=p.locker[0].uid
 assert(!change(w,q,'wear',uid,q.revision));assert(!change(w,q,'sell',uid,q.revision))
 assert(!change(w,p,'trade',uid,p.revision))
 assert(change(w,p,'wear',uid,p.revision));assert(!change(w,p,'sell',uid,p.revision))
 assert(change(w,p,'remove',uid,p.revision))
 const rev=p.revision
 assert(change(w,p,'sell',uid,rev));assert(!change(w,p,'sell',uid,rev))
 p.x=500;q.x=900
 w.drops.push({owner:'a',uid:99,kind:'gold',x:q.x,y:q.y,age:10})
 finishTick(w);assert.equal(q.coins,0);assert.equal(w.drops.length,1)
 p.x=q.x;finishTick(w);assert.equal(q.coins,0);assert.equal(w.drops.length,0)
 console.log('6 PASS private pickup, foreign wear/sale, trade and duplicate sale rejected')
 p.bag[3]=1;advance(w)
 assert.equal(w.people.b.locker.length,1);assert.equal(w.people.a.bag[3],1)
 const fresh=player('mage',0)
 assert.equal(fresh.locker.length,0);assert.equal(fresh.bag[3],0);assert.equal(fresh.coins,0)
 console.log('7 PASS carried between rooms, discarded on new run')
}
