import assert from 'node:assert/strict'
import {World,player} from './world.ts'
import {request} from './forge.ts'
import {feel,Hits,Meter,queueQ,pose,cancel} from './feel.ts'
assert.equal(feel.queue,3)
for(const cd of [4,3,2,1,0]){
 const w=new World(),p=w.people.a=player()
 w.nextWave=Infinity
 p.skill=p.spellCD=cd
 assert.equal(queueQ(w,p),cd<=3)
 assert.equal(request(w,p,1.2),cd<=3)
 assert.equal(queueQ(w,p),false)
 assert.equal(request(w,p,2),false)
 for(let i=1;i<cd;i++){
  w.step();assert.equal(p.skill,cd-i);assert.equal(p.casts,0)
  if(cd<=3)assert.equal(p.spellAim,1.2)
 }
 w.step()
 assert.equal(p.casts,cd<=3?1:0)
 assert.equal(p.skill>0,cd<=3)
 assert.equal(p.spellAim,null);assert.equal(p.request,false)
 if(cd<=3){assert(pose(p).raise);assert.equal(pose(p).progress,0)}
 w.step();assert.equal(p.casts,cd<=3?1:0)
}
for(const reason of ['blur','chill','mana']){
 const w=new World(),p=w.people.a=player();w.nextWave=Infinity
 p.skill=p.spellCD=3;queueQ(w,p);request(w,p,2)
 if(reason==='blur')cancel(p)
 if(reason==='chill')p.chill=2
 if(reason==='mana')p.mp=0
 for(let i=0;i<5;i++)w.step()
 assert.equal(p.casts,0);assert.equal(p.spellAim,null)
 if(reason!=='mana')assert.equal(p.skill,0)
}
{
 const w=new World(),p=w.people.a=player();w.nextWave=Infinity
 request(w,p,2);w.step()
 assert.equal(pose(p).aim,2);assert.equal(pose(p).raise,false)
 p.dash=2;assert(!pose(p).active)
 p.dash=p.poseTicks=0;p.fire=3;p.fireTotal=6
 assert.equal(pose(p).progress,.5)
 const h=new Hits(),m={hp:1000,x:30,y:30,s:0}
 w.direct(m,10,'a',0,true);w.extra(m,8,'a',true);w.extra(m,8,'a');w.direct(m,10,'b',0,false)
 w.hit(m,9,'a',0,false,false,true,1)
 h.read(w,'a',10);h.read(w,'a',20)
 assert.equal(h.total,1);assert(h.crit)
 w.direct(m,10,'a',0,false);h.read(w,'a',50);assert.equal(h.total,2)
 w.direct(m,2000,'a',0,false);h.read(w,'a',50+feel.combo);assert.equal(h.total,1);assert(h.kill)
}
const meter=new Meter()
function sample(n:number,ms:number){for(let i=0;i<n;i++)meter.sample(ms)}
sample(25,40);assert.equal(meter.tier,0)
sample(25,40);assert.equal(meter.tier,1)
sample(150,40);assert.equal(meter.tier,2)
sample(300,10);assert.equal(meter.tier,2)
sample(100,10);assert.equal(meter.tier,1)
sample(500,10);assert.equal(meter.tier,0)
console.log('PASS input windows, cancellation, pose, hit attribution, quality hysteresis')
