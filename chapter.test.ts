import {World,player,type Mob} from './world.ts'
import {reward,finishTick} from './chapter.ts'
import {roles} from './roles.ts'
import {cards,paths,offers,waves} from './paths.ts'
import {shield,defend,freeze,mark,onDash,momentum} from './runes.ts'
import assert from 'node:assert/strict'
const enemy=(x=940,hp=500,uid=1):Mob=>({x,y:650,s:0,hp,maxHp:hp,uid,a:Math.PI})
function arena(path:number,list:number[]=[]){
 const w=new World(),p=player(roles[path>>1],path),m=enemy()
 w.nextWave=Infinity;w.rollCrit=()=>false;w.people.p=p;p.cards=list
 w.mobs=[m]
 return {w,p,m}
}
assert.equal(paths.length,8)
assert.equal(new Set(cards.map(c=>c[0])).size,70)
const obtained=new Set<number>()
for(let route=0;route<8;route++){
 for(let i=0;i<2;i++){
  let {w,p}=arena(route)
  w.room=1
  w.mobs=[]
  for(let room=1;room<=4;room++){
   w.wave=waves[room-1];finishTick(w)
   assert.equal(w.stage,'pick')
   const list=offers(p,room)
   assert.equal(list.length,room===4?2:3)
   reward(w,p,room,99);assert.ok(!p.ready)
   reward(w,p,room,i);reward(w,p,room,1-i)
   obtained.add(p.cards.at(-1)!)
   assert.equal(p.cards.length,room)
   assert.equal(p.cards.at(-1),list[i])
   w.step()
   assert.equal(w.room,room+1)
   assert.equal(w.people.p.mp,100)
   // Use the new hero object created by the transition.
   p=w.people.p
  }
  w.step()
  const boss=w.mobs[0]
  assert.equal(boss.kind,'boss')
  for(const [ratio,phase] of [[1,1],[.55,2],[.24,3]]){
   boss.hp=boss.maxHp!*ratio;w.step();assert.equal(boss.crown,phase)
  }
  w.extra(boss,20000,'p');w.step();assert.equal(w.stage,'won')
 }
}
assert.equal(obtained.size,64)
{
 const {w,p}=arena(4)
 w.room=1;w.stage='pick';w.people.b=player('healer',4)
 const old=p.pool[0];reward(w,p,1,-1);const rolled=p.pool[0]
 assert.notEqual(old,rolled);reward(w,p,1,-1);assert.equal(rolled,p.pool[0])
 assert.equal(new Set(p.pool.slice(0,3)).size,3)
 reward(w,p,1,0);w.step();assert.equal(w.stage,'pick')
 w.people.b.hp=0;reward(w,w.people.b,1,1);w.step()
 assert.equal(w.people.b.hp,44);assert.notEqual(w.people.p.cards[0],w.people.b.cards[0])
 w.people.p.hp=w.people.b.hp=0;w.step();assert.equal(w.stage,'lost')
}
{
 const {w,p,m}=arena(4,[32,36,39])
 w.heal(p,100,'p');assert.equal(p.ward,33)
 shield(p,6,120,'p');assert.equal(p.ward,33)
 defend(w,p,'p',0,38);assert.equal(p.hp,105);assert.equal(m.hp,476)
 w.step();assert.equal(m.hp,446)
 assert.equal(p.stats.blocked,33)
 const t=player('warrior',2);w.people.t=t;t.cards=[22];t.guard=70
 p.guard=60;p.inv=0;defend(w,p,'p',0,100)
 assert.equal(p.hp,85)
}
{
 const {w,m,p}=arena(7)
 w.people.b=player('control',7)
 mark(m,'b',2);mark(m,'p',1);assert.equal(m.marks?.b.n,2)
 for(let i=0;i<45;i++){freeze(w,m,75,'p');w.step()}
 assert.equal(m.ice,0);assert.equal(m.immunity,90)
 assert.equal(freeze(w,m,75,'b'),false)
 for(let i=0;i<90;i++)w.step()
 assert.ok(freeze(w,m,30,'p'))
 const boss=enemy(960,900,77);boss.kind='boss';w.mobs=[boss]
 w.activate(p,'p');assert.ok(!boss.ice&&boss.frost===75)
 w.extra(boss,100,'p');assert.equal(boss.hp,775)
 w.extra(boss,10,'p',true);assert.equal(boss.hp,765)
 w.activate(player('warrior',2),'t');assert.ok(!boss.taunt)
}
{
 const {w,p,m}=arena(0,[0,5,7])
 w.ignite({...m,id:'p'})
 for(let i=0;i<36;i++)w.step()
 assert.ok(w.fires[0].white);assert.equal(m.hp,485)
 w.activate(p,'p');assert.equal(m.hp,407);assert.equal(w.fires.length,1)
}
{
 const {w,p,m}=arena(1,[8,13,14])
 for(const b of [1,2]){w.attack(p,'p',0,b);w.step()}
 assert.equal(p.stars,3)
 m.x=940;const health=m.hp;w.attack(p,'p',0,0);w.step()
 assert.equal(m.hp,health-25-66);assert.equal(p.stars,0)
 for(let i=0;i<11;i++)w.step()
 assert.equal(m.hp,health-25-66-36)
}
{
 const {w,p,m}=arena(2,[16,23])
 w.activate(p,'p');defend(w,p,'p',0,19)
 assert.equal(p.hp,160);assert.equal(p.counter,150)
 w.attack(p,'p',0,2);assert.equal(m.hp,500-54-78);assert.equal(p.counter,0)
 onDash(w,p,'p');defend(w,p,'p',0,12);assert.equal(p.counter,150)
}
{
 const {w,p,m}=arena(3,[24,28,31])
 momentum(p,180);assert.equal(p.motion,3)
 w.attack(p,'p',0,1);assert.equal(p.ward,12);assert.equal(p.motion,0)
 for(let i=0;i<19;i++)w.step()
 assert.equal(m.hp,500-44-28)
}
{
 const {w,p,m}=arena(5,[40,44,47])
 w.attack(p,'p',0,0);w.step();assert.equal(m.marks?.p.n,2)
 m.x=940;p.hp=68;p.aid=20
 w.attack(p,'p',0,2);w.step()
 assert.equal(m.marks?.p.n,1);assert.equal(p.hp,76)
 w.activate(p,'p');assert.equal(p.hp,110);assert.ok(!m.marks?.p)
}
{
 const {w,p,m}=arena(6,[49,53,55])
 m.slow=35;p.skill=150
 w.attack(p,'p',0,0);for(let i=0;i<25;i++)w.step()
 assert.ok(m.ice);assert.equal(m.hp,500-23-35)
 assert.equal(p.skill,80)
}
{
 const {w,p,m}=arena(7,[60,62])
 const near=enemy(990,500,2)
 w.mobs.push(near);mark(m,'p',3);mark(near,'p',2)
 w.attack(p,'p',0,0);w.step()
 assert.equal(near.marks?.p.n,3);assert.equal(near.hp,457)
 assert.equal(w.fx.filter(f=>f.n>0).length,4)
}
{
 const {w,p,m}=arena(2)
 m.charge=1;p.request=true;w.step()
 assert.equal(p.hp,160);assert.equal(p.counter,150);assert.equal(p.stats.blocked,12)
}
{
 const {w,p,m}=arena(0,[64,65,67,68])
 p.mp=20
 for(let i=0;i<4;i++)w.attack(p,'p',0,0)
 assert.equal(p.mp,28)
 m.hp=100;w.direct(m,20,'p',0,false);assert.equal(m.hp,76)
 p.request=true;p.input.roll=true;w.step()
 assert.equal(p.cd,48);assert.equal(p.skill,210)
}
{
 const {w,p}=arena(0)
 p.pool=[66,69,68,65,67,64];w.room=1;w.stage='pick'
 reward(w,p,1,2);w.step()
 assert.equal(w.people.p.hp,116);assert.equal(w.people.p.maxHp,116)
 w.stage='pick';reward(w,w.people.p,2,2);w.step()
 assert.equal(w.people.p.ward,18);assert.equal(w.people.p.wardTime,300)
}
{
 const {w,p}=arena(6)
 w.room=1;w.attack(p,'p',0,0)
 assert.equal(w.shots[0].d,28*1.2)
 w.people.b=player('warrior',2);w.people.b.hp=0
 w.attack(p,'p',0,0);assert.equal(w.shots[1].d,28)
}
{
 const {w,m}=arena(6)
 w.room=1;w.wave=1;w.nextWave=Infinity
 for(let i=0;i<15;i++){w.direct(m,1,'p',0,false);w.step()}
 freeze(w,m,75,'p')
 for(let i=0;i<30;i++)w.step()
 assert.equal(m.immunity,90);assert.equal(m.ice,0)
}
console.log('70 cards, 8 paths, independent draft, caps, non-recursion, CC, 3 phases and outcomes OK')