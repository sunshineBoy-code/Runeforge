import assert from 'node:assert/strict'
import {World,player,type Mob} from './world.ts'
import {special,incoming,populate,finishTick} from './chapter.ts'
import {freeze} from './runes.ts'
import {speed,choose,destination,assist} from './tactics.ts'
function setup(){
 const w=new World(),p=w.people.a=player()
 w.nextWave=Infinity
 const m:Mob={uid:++w.seq,hp:500,maxHp:1000,x:950,y:650,s:0,a:Math.PI}
 w.mobs=[m]
 return {w,m,p}
}
{
 const {w,m,p}=setup()
 for(let i=0;i<7;i++)w.mobs.push({...m,uid:++w.seq})
 w.step()
 const busy=w.mobs.filter(q=>q.charge)
 assert.equal(busy.length,3)
 assert(busy.every(q=>q.charge===24))
 for(let i=0;i<23;i++)w.step()
 assert.equal(p.hp,p.maxHp);w.step();assert(p.hp<p.maxHp)
}
{
 const {w,m,p}=setup()
 const h=w.people.b=player('healer')
 h.x=1000;h.y=700
 assert.equal(choose(w,m),p)
 p.hp-=50;w.heal(p,50,'b')
 w.ticks=59;assert.equal(choose(w,m),p)
 w.ticks++;assert.equal(choose(w,m),h)
 w.extra(m,90,'a')
 w.ticks=119;assert.equal(choose(w,m),h)
 w.ticks++;assert.equal(choose(w,m),p)
 p.hp=0;assert.equal(choose(w,m),undefined)
 w.ticks+=60;assert.equal(choose(w,m),h)
}
{
 const {w,m,p}=setup()
 m.kind='elite';m.affix='吸血';m.secondary='狂暴'
 for(const t of [0,1,29,30]){
  w.ticks=t;p.inv=0;incoming(w,m,p,'a',0,15)
  assert.equal(m.hp,t===30?540:520)
 }
 m.s=100;m.hp=450;m.affix='迅捷';assert.equal(speed(m),125)
 m.barrier=20;w.extra(m,21,'a');assert.equal(m.hp,449)
 m.secondary='元素强化';special(w,m,p,50)
 assert.equal(w.danger.length,2)
 assert(w.danger.every(h=>h.t>=24))
}
{
 const {w,p}=setup();w.room=4;w.mobs=[]
 for(let i=0;i<4;i++){
  populate(w,[p])
  const e=w.mobs.find(q=>q.kind==='elite')!
  assert(e.affix&&e.affix!==e.secondary)
  assert.equal(!!e.secondary,i>0);w.mobs=[]
 }
}
{
 const {w,m,p}=setup()
 assert.notEqual(destination(w,m,p,150).y,p.y)
 const q:Mob={...m,uid:2,kind:'caller',x:1050}
 w.mobs.push(q)
 m.shielded=true;m.kind='bulwark'
 assert.equal(destination(w,m,p,50).x,992)
 assist(w,q);assist(w,q);assert.equal(m.hp,518)
 w.ticks=150;assist(w,q);assert.equal(m.hp,536)
}
{
 const {w,m}=setup()
 freeze(w,m,999,'a')
 assert.equal(m.ice,45)
 for(let i=0;i<45;i++)w.step()
 assert.equal(m.ice,0);assert.equal(m.immunity,90)
 const s=setup()
 freeze(s.w,s.m,1,'a');s.w.step()
 for(let i=0;i<60;i++){assert(!freeze(s.w,s.m,10,'a'));s.w.step()}
 assert(freeze(s.w,s.m,10,'a'))
}
{
 const {w,m,p}=setup()
 w.room=5;w.wave=1;w.roomTime=100;m.kind='boss';m.crown=2;m.throneAttack=0
 p.hp=p.maxHp=100
 incoming(w,m,p,'a',0,500);assert.equal(p.hp,65)
 p.inv=0
 special(w,m,p,50);finishTick(w)
 assert.equal(w.danger[0].t,36)
 for(let i=0;i<35;i++){w.ticks++;finishTick(w)}
 assert.equal(p.hp,65)
 w.ticks++;finishTick(w);assert.equal(p.hp,46)
 assert.equal(m.breaks,1)
 m.throneAttack=0;p.inv=0;special(w,m,p,50)
 for(let i=0;i<36;i++){w.ticks++;finishTick(w)}
 assert.equal(m.exposed,150)
 w.extra(m,100,'a');assert.equal(m.hp,375)
 w.mobs=[m];p.inv=1000
 for(let i=0;i<150;i++)w.step()
 assert.equal(m.exposed,0);w.extra(m,100,'a');assert.equal(m.hp,275)
 assert.equal(w.danger.length,0)
}
{
 const {w,m,p}=setup();w.room=5;w.roomTime=100
 m.kind='boss';m.hp=200;m.crown=3
 for(const n of [1,2,3,4]){
  if(n>1)w.people[n]=player()
  for(let i=0;i<10;i++){
   m.throneAttack=0;w.danger=[];special(w,m,p,50)
   assert(w.danger.every(h=>h.total>=36))
  }
  assert.equal(w.mobs.filter(q=>q.minion).length,n*2)
 }
 w.people[2].hp=0;w.danger=[];m.throneAttack=0;special(w,m,p,50)
 assert.equal(w.mobs.length,9)
}
console.log('PASS melee slots, threat, elite traits, support, control, boss warning, damage, break and summons')
