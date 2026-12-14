import assert from 'node:assert/strict'
import {World,player} from './world.ts'
import {advance} from './chapter.ts'
import {defend} from './runes.ts'
import {rescue,signal,updateAid,parked,stopAid} from './party.ts'
import {obstacles} from './layout.ts'
import {cancel} from './feel.ts'
const w=new World(),a=w.people.a=player(),b=w.people.b=player('warrior'),c=w.people.c=player('healer')
w.nextWave=Infinity;b.hp=0;b.x=1001
rescue(w,a,true);assert(!a.saving)
const post=obstacles(w)[0]
a.x=post.x-49;b.x=post.x+49;a.y=b.y=post.y
rescue(w,a,true);assert(!a.saving)
a.x=900;b.x=1000;a.y=b.y=650
rescue(w,a,true);rescue(w,c,true)
assert.equal(a.saving,'b');assert(!c.saving)
for(let i=0;i<89;i++)w.step()
assert.equal(b.hp,0);assert.equal(a.aidTicks,89)
rescue(w,a,false);assert.equal(a.aidTicks,0)
for(const abort of [()=>{a.input.x=1},()=>{a.chill=1},()=>{a.input.roll=true},()=>{a.input.cast=true},()=>{a.request=true},()=>{a.spellAim=0},()=>defend(w,a,'a',0,5),()=>stopAid(w,'b')]){
 rescue(w,a,true);updateAid(w);assert.equal(a.aidTicks,1)
 abort();updateAid(w);assert.equal(a.aidTicks,0);assert.equal(b.hp,0)
 cancel(a);a.chill=0
}
rescue(w,a,true)
for(let i=0;i<90;i++)w.step()
assert.equal(b.hp,56);assert.equal(b.inv,60);assert.equal(a.rescues,1)
defend(w,b,'b',0,80);assert.equal(b.hp,56)
b.hp=0;rescue(w,c,true);assert(!c.saving)
signal(w,a,{x:450,y:630});signal(w,a,{x:800,y:700});assert.equal(a.ping?.x,450)
w.ticks+=60;signal(w,a,{x:500,y:600});assert.equal(a.ping?.x,500)
w.ticks+=120;updateAid(w);assert.equal(a.ping,undefined)
parked(w).b=b;delete w.people.b
advance(w,2);assert.equal(parked(w).b.revived,0);assert.equal(parked(w).b.hp,64)
assert.equal(w.people.a.rescues,1)
console.log('PASS range, wall, single helper, release, interruption, 90 ticks, 35%, immunity, reset, ping')
