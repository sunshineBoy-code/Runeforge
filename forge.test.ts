import assert from 'node:assert/strict'
import {World,player} from './world.ts'
import {valid,recipe,equip,request,cast,update,evade} from './forge.ts'
import {advance} from './chapter.ts'
function setup(kit:number[]){
 const w=new World(),p=player()
 w.people.a=p;w.rollCrit=()=>false
 assert(equip(w,p,kit));assert(request(w,p,0))
 assert(!request(w,p,0));assert(!equip(w,p,[1,1,1,1]))
 cast(w,p,'a')
 return {w,p}
}
for(const bad of [null,[0,0,0],[4,0,0,0],[0,1.5,0,0],['0',0,0,0]])assert(!valid(bad))
for(let i=0;i<256;i++){
 const kit=[0,2,4,6].map(s=>(i>>s)&3)
 const {w,p}=setup(kit),s=recipe(p.role,kit)
 assert.equal(p.mp,100-s.cost);assert.equal(p.spellCD,s.cd)
 assert(!request(w,p,0))
 assert(equip(w,p,[0,0,0,0]));assert.equal(p.spellCD,s.cd)
 assert.deepEqual(w.magic.orbs[0].kit,kit)
 for(let t=0;t<61;t++)update(w)
 assert.equal(w.magic.orbs.length,0)
}
{
 const {w,p}=setup([0,0,0,0])
 const m={x:p.x+20,y:p.y,hp:500,s:0,uid:99}
 w.mobs=[m];update(w)
 assert.equal(p.procs,1);assert.equal(w.magic.burns.length,1)
 assert.equal(m.hp,500-3*Math.round(76*.46*1.08)-14)
 for(let t=0;t<36;t++)update(w)
 assert.equal(p.procs,1);assert.equal(m.hp,348)
}
{
 const {w,p}=setup([1,1,3,1])
 w.mobs=[20,90,160,230].map(x=>({x:p.x+x,y:p.y,hp:500,s:0,uid:x}))
 for(let t=0;t<20;t++)update(w)
 const d=recipe('mage',p.kit).damage
 assert.deepEqual(w.mobs.map(m=>500-m.hp),[d,d*.75,d*.75**2,0])
 assert.equal(p.procs,0);assert.equal(p.ward,16)
}
for(const trigger of [1,2,3]){
 const {w,p}=setup([0,0,3,trigger])
 w.rollCrit=()=>true
 w.mobs=[1,2,3].map(uid=>({uid,x:p.x+20,y:p.y,hp:10,s:0}))
 update(w);evade(w,p,'a');evade(w,p,'a')
 assert.equal(p.procs,1)
 advance(w)
 assert.deepEqual(w.people.a.kit,p.kit);assert.equal(w.people.a.procs,1)
 assert.equal(w.magic.orbs.length,0)
}
console.log('256 recipes, cost, cooldown, shared trigger, burn, piercing, chapter carry OK')
