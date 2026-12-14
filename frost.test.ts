import assert from 'node:assert/strict'
import {World,player,type Mob} from './world.ts'
import {winterLoot,createItem,stats,change,iceShield,iceTick,iceCast} from './gear.ts'
import {defend,freeze} from './runes.ts'
import {advance} from './chapter.ts'
import {cold} from './winter.ts'
const w=new World(),p=player('mage',0),q=player('control',0)
w.people={p,q};w.stage='fight';w.act=2
for(let i=0;i<24;i++){
 const x=createItem(p.role,++w.seq,Math.floor(i/6),i%6)
 winterLoot(p,x);x.set=4;p.locker.push(x)
 assert.equal(x.locked,i>=12)
 assert.ok(!change(w,q,'wear',x.uid,q.revision))
 if(i>=18)assert.ok(change(w,p,'wear',x.uid,p.revision))
}
assert.equal(p.gems.length,8)
for(const i of [0,7,4])assert.equal(change(w,p,'socket',i,p.revision),i!==4)
assert.equal(stats(p).resist,50);cold(p,40);assert.equal(p.cold,20)
iceShield(p,'p',500);assert.equal(p.ward,Math.floor(p.maxHp*.8))
p.hp=1;p.ward=0;iceTick(w,p,'p');iceTick(w,p,'p');assert.equal(p.ward,20)
const mob=():Mob=>({x:1,y:1,hp:500,s:0})
const m=mob();p.mp=0
freeze(w,m,18,'p');freeze(w,m,18,'p')
assert.equal(m.ice,27);assert.equal(p.mp,8);assert.equal(p.ward,28)
const boss:Mob={...mob(),kind:'boss'};freeze(w,boss,45,'p');assert.ok(!boss.ice)
w.mobs=Array.from({length:6},()=>({...mob(),exposed:10,ice:10}))
const dead={...mob(),hp:1}
w.direct(dead,100,'p',0,false)
assert.equal(w.mobs.filter(m=>m.hp<500).length,3)
assert.ok(Math.abs(w.mobs.reduce((v,m)=>v+500-m.hp,0)-35)<1e-8)
for(const x of p.locker)x.set=6
assert.equal(stats(p).regen,15)
p.x=p.y=10
p.socketed=[4];iceCast(w,p,'p');assert.equal(p.ward,36)
assert.equal(w.shots[0].crystal,true)
assert.equal(w.shots[0].d,14)
advance(w,2)
assert.deepEqual(w.people.p.socketed,[4])
assert.equal(w.people.p.gems.length,8)
const uid=p.worn[0]
assert.ok(change(w,p,'remove',uid,p.revision))
assert.ok(!change(w,p,'sell',uid,p.revision))
assert.ok(change(w,p,'lock',uid,p.revision))
assert.ok(change(w,p,'sell',uid,p.revision))
assert.deepEqual(player('mage',0).socketed,[])
for(const role of ['mage','warrior','healer','control'] as const){
 const a=new World(),h=player(role,role==='warrior'?2:0)
 a.people.h=h;h.x=h.y=0
 const x=createItem(role,1,2,0);winterLoot(h,x);h.locker.push(x);h.worn[0]=1
 const enemy=mob();a.mobs=[enemy]
 if(role==='warrior'){h.guardTime=10;defend(a,h,'h',0,10);assert.equal(enemy.slow,36)}
 if(role==='healer'){h.hp-=10;a.heal(h,5,'h');assert.equal(h.ward,6)}
 if(role==='control'){freeze(a,enemy,18,'h');assert.equal(enemy.ice,24)}
 if(role==='mage'){
  enemy.slow=5
  const adjacent=mob();a.mobs.push(adjacent)
  a.direct(enemy,100,'h',0,false,true)
  assert.equal(adjacent.hp,482.5)
 }
}
const test=new World(),hero=player('mage',0)
test.people.h=hero;hero.socketed=[0,3]
const target=mob();test.mobs=[target]
for(let i=0;i<3;i++)test.direct(target,1,'h',0,false)
assert.equal(target.ice,18)
hero.socketed=[1,6]
for(let i=0;i<4;i++){
 const x=createItem(hero.role,i+1,0,i);winterLoot(hero,x);x.set=5
 hero.locker.push(x);hero.worn[i]=x.uid
}
test.direct(target,10,'h',0,false)
assert.equal(target.ice,0);assert.ok(target.immunity)
console.log('frost 0.9.1 OK')
