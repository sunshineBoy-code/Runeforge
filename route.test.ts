import assert from 'node:assert/strict'
import {generate,validate,current,ballot,resolveVote,cleanSeed,fighting,multiplier} from './route.ts'
import {World,player} from './world.ts'
import {vote,visit,progress,available,eventCost} from './travel.ts'
import {reward,finishTick,waveCount,populate} from './chapter.ts'
import {expedition as cfg} from './balance.ts'
import {createItem,change} from './gear.ts'
let paths=0,visible=0,longest=0,small=Infinity,large=0
for(let i=0;i<10000;i++){
 const seed='CHECK-'+i,r=generate(seed),report=validate(r.nodes)
 assert.deepEqual(r.nodes,generate(seed).nodes)
 paths+=report.paths;visible+=report.visible;longest=Math.max(longest,report.longest)
 small=Math.min(small,r.nodes.length);large=Math.max(large,r.nodes.length)
 assert(report.visible>0&&report.longest<=2)
}
console.log({seeds:10000,paths,visible,longest,small,large})
assert.equal(cleanSeed('  龙  '),'龙')
assert.equal(cleanSeed('0'.repeat(40)).length,cfg.seedChars)
assert.notDeepEqual(generate('ASHA').nodes,generate('ASHB').nodes)
for(const kind of ['camp','shop'] as const){
 const r=generate('broken')
 r.nodes.find(n=>n.kind===kind)!.kind='treasure'
 assert.throws(()=>validate(r.nodes))
}
{
 const r=generate('broken')
 for(const n of r.nodes)if(n.level>=1&&n.level<=3)n.kind='elite'
 assert.throws(()=>validate(r.nodes),/elite/)
}
function branch(){
 const r=generate('alpha')
 const n=r.nodes.find(n=>n.next.length>=2)!
 r.trail=[n.id];return r
}
for(const draw of [0,.9999]){
 const r=branch(),team=['a','b','c','d'],from=current(r).id,[a,b]=current(r).next
 assert(!ballot(r,team,'stranger',from,a));assert(!ballot(r,team,'a',from+1,a));assert(!ballot(r,team,'a',from,999))
 assert(ballot(r,team,'a',from,a));assert(!ballot(r,team,'a',from,b))
 assert(ballot(r,team,'b',from,b));assert(ballot(r,team,'c',from,a))
 assert.equal(resolveVote(r,team,()=>draw),undefined)
 assert(ballot(r,team,'d',from,b))
 assert.equal(resolveVote(r,team,()=>draw)!.id,draw?b:a);assert(r.lastTie)
 assert(!ballot(r,team,'a',from,b))
}
{
 const r=branch(),team=['a','b','c','d'],from=current(r).id,[a,b]=current(r).next
 for(const id of team.slice(0,3))ballot(r,team,id,from,id==='a'?b:a)
 assert.equal(resolveVote(r,team.slice(0,3),()=>{throw Error('must not draw')})!.id,a)
}
for(const hp of [0.5,1,1.25,2,2.5,10,99,1000])for(const variant of [0,1,2])for(const i of [0,1,2]){
 const w=new World(),p=w.people.a=player('mage',0),r=w.route=generate('event')
 const n=r.nodes.find(n=>n.kind==='event')!
 n.variant=variant;r.trail=[n.id];p.hp=hp;w.stage='visit'
 if(!available(n,p,i)){assert(!visit(w,p,n.id,i));assert.equal(eventCost(hp,i),0);continue}
 assert(visit(w,p,n.id,i));assert(p.hp>0&&p.hp>=Math.min(hp,1))
 assert(!visit(w,p,n.id,i))
 if(i===2)assert.equal(p.hp,hp)
}
function run(seed:string,extra:boolean){
 const w=new World(),r=w.route=generate(seed);w.room=1;w.people.a=player('mage',0)
 let camp=0,shop=0,rooms=0
 for(let step=0;step<60;step++){
  const p=w.people.a,n=current(r),before=r.battles
  if(w.stage==='fight'){
   rooms++;assert.equal(r.battles,rooms)
   if(n.kind==='boss'){
    assert.equal(p.cards.length,4);assert.equal(rooms,extra?6:5);assert(camp&&shop)
    populate(w,[p]);const life=w.mobs[0].hp
    assert.equal(life,Math.round(cfg.bossHp*multiplier(rooms)))
    w.mobs=[];finishTick(w);assert.equal(w.stage,'won');return life
   }
   w.wave=waveCount(w);w.mobs=[];finishTick(w)
   if(n.extra)assert.equal(w.stage,'route')
   else{assert.equal(w.stage,'pick');reward(w,p,w.room,0);w.step()}
  }else if(w.stage==='route'){
   const options=n.next.map(i=>r.nodes[i])
   const pick=options.find(x=>x.extra===extra&&x.kind!=='hidden')||options.find(x=>x.kind!=='hidden')!
   assert(vote(w,'a',n.id,pick.id));progress(w)
   assert.equal(r.battles,before+Number(fighting(pick.kind)))
  }else if(w.stage==='visit'){
   if(n.kind==='shop'){
    shop++;p.coins=20;assert(visit(w,p,n.id,0));assert(!visit(w,p,n.id,0))
    assert(visit(w,p,n.id,3))
   }else if(n.kind==='camp'){
    camp++;p.hp=1;assert(visit(w,p,n.id,0));assert(p.hp>1)
   }else assert(visit(w,p,n.id,n.kind==='event'?2:0))
   progress(w);assert.equal(r.battles,before)
  }else throw Error('unexpected '+w.stage)
 }
 throw Error('dead end')
}
for(let i=0;i<100;i++)assert(run('party-'+i,false)<run('party-'+i,true))
{
 const w=new World(),r=w.route=generate('bonus'),p=w.people.a=player('mage',0)
 w.room=1;p.locker.push(createItem('mage',1,0,0))
 assert(change(w,p,'wear',1,0));w.stage='visit'
 const camp=r.nodes.find(n=>n.kind==='camp')!;r.trail=[camp.id]
 assert(visit(w,p,camp.id,1));assert.equal(p.locker[0].tier,1)
 const hidden=r.nodes.find(n=>n.kind==='hidden')!;r.trail=[hidden.id];p.ready=false
 assert(visit(w,p,hidden.id,1));assert.equal(p.coins,cfg.secretGold)
}
console.log('PASS votes, tie endpoints, events, shop, hidden, camp, 200 full route transitions, actual battle scaling')
