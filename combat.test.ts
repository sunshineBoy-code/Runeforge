import assert from 'node:assert/strict'
import {World,player,distance,type Mob} from './world.ts'
import {clearPosts,obstacles} from './layout.ts'
import {incoming,fallen,finishTick,populate,reward,special} from './chapter.ts'
import {fieldTick} from './runes.ts'
function arena(){
 const w=new World(),p=player('mage',1)
 w.people.p=p;w.room=4;w.wave=4;w.nextWave=Infinity
 const m:Mob={x:942,y:650,uid:1,hp:120,maxHp:220,s:0,kind:'elite',a:Math.PI}
 w.mobs=[m];w.seq=1
 return {w,p,m}
}
{
 const layouts=new Set()
 for(let i=1;i<=5;i++){
  layouts.add(JSON.stringify(obstacles(i)))
  for(const post of obstacles(i)){
   const loc={...post};clearPosts(loc,i)
   assert.ok(distance(loc,post)>=post.r+14)
  }
 }
 assert.equal(layouts.size,5)
 const {w,p}=arena()
 w.wave=0
 const traits=new Set<string>()
 for(let i=0;i<4;i++){
  w.mobs=[];populate(w,[p])
  traits.add(w.mobs.find(m=>m.kind==='elite')!.affix!)
  assert.ok(w.mobs.every(m=>obstacles(4).every(q=>distance(q,m)>=q.r+13.99)))
 }
 assert.equal(traits.size,4)
}
{
 const {w,m,p}=arena()
 const ally=player('control',7);w.people.q=ally;ally.x=1340
 p.hp=64;p.mp=49
 for(const kind of ['gold','red','blue','relic'] as const)w.drops.push({owner:'p',x:p.x,y:p.y,kind,uid:++w.seq,age:8})
 finishTick(w)
 assert.equal(p.hp,73);assert.equal(p.mp,69);assert.equal(ally.ward,0);assert.equal(p.ward,18)
 assert.equal(w.drops.length,0);assert.equal(p.coins,4);assert.equal(ally.coins,0)
 p.coins=13;reward(w,p,4,-2);assert.equal(p.coins,13)
 m.hp=0;w.mobs=[];finishTick(w)
 reward(w,p,3,-2);assert.equal(p.coins,13)
 reward(w,p,4,-2);reward(w,p,4,-2)
 assert.equal(p.hp,95);assert.equal(p.coins,5);assert.equal(ally.coins,0)
 reward(w,p,4,0);reward(w,ally,4,1);w.step()
 assert.equal(w.people.p.coins,5);assert.ok(!w.people.p.bought);assert.equal(w.people.p.ward,0)
}
{
 const {w,p,m}=arena()
 m.affix='吸血';incoming(w,m,p,'p',0,12);assert.equal(m.hp,124.4)
 p.inv=0;p.guard=12;incoming(w,m,p,'p',0,12);assert.equal(m.hp,124.4)
 p.inv=0;m.affix='冰冻';incoming(w,m,p,'p',0,12)
 p.input.x=1;p.input.cast=true
 for(let i=0;i<12;i++)w.step()
 assert.equal(p.x,900);assert.equal(p.fire,0)
 incoming(w,m,p,'p',0,12);assert.equal(p.chill,0)
 w.step();assert.ok(p.x>900)
}
{
 const {w,p,m}=arena()
 m.affix='死亡爆炸';w.extra(m,999,'p');w.step()
 assert.equal(w.stage,'fight');assert.equal(w.danger.length,1)
 for(let i=0;i<39;i++)w.step()
 assert.equal(w.danger[0].t,1);w.step()
 assert.equal(w.stage,'pick');assert.equal(p.hp,98)
}
{
 const {w,m}=arena()
 m.affix='分裂';w.extra(m,999,'p');w.step()
 assert.equal(w.mobs.length,2);assert.ok(w.mobs.every(q=>q.minion))
 const count=w.drops.length;fallen(w,w.mobs[0]);assert.equal(w.drops.length,count)
}
{
 const {w,p,m}=arena()
 m.kind='bulwark';m.shielded=true;w.direct(m,50,'p',0,false)
 assert.equal(m.hp,96);w.direct(m,50,'p',Math.PI,false);assert.equal(m.hp,46)
 m.kind='caller';m.hit=0;special(w,m,p,220)
 assert.ok(w.mobs[1].minion);m.cool=0;special(w,m,p,220);m.cool=0;special(w,m,p,220)
 assert.equal(w.mobs.length,3)
 m.kind='hound';m.x=1100;special(w,m,p,200)
 assert.ok(w.danger[0].end)
 m.ice=23;finishTick(w);assert.equal(w.danger.length,0)
}
{
 const {w,p,m}=arena()
 m.kind='boss'
 const frost=player('control',6);w.people={frost}
 const field=()=>({id:'frost',x:m.x,y:m.y,age:44,t:50,r:100,used:false,stay:{1:44}})
 w.fields=[field()];fieldTick(w)
 assert.equal(m.frost,30);assert.equal(frost.ward,8)
 w.people.p=p;frost.ward=0;w.fields=[field()];fieldTick(w)
 assert.equal(frost.ward,0)
}
for(const card of [false,true]){
 const {w,p}=arena();p.stars=3;p.cards=card?[10]:[]
 w.attack(p,'p',Math.PI,0)
 for(let i=0;i<48;i++)w.step()
 assert.equal(p.stars,card?2:1)
}
console.log('0.2.1 layouts, elite traits, summons, marked dash, personal loot, tonic, solo frost and missed shots OK')