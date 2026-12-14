import assert from 'node:assert/strict'
import {World,player} from './world.ts'
import {best,market,trade,lootRune,bless,prices} from './economy.ts'
import {equip,recipe,request,cast,evade} from './forge.ts'
import {advance,reward} from './chapter.ts'
const w=new World(),p=player('mage',0),q=player('control',6)
w.room=1;w.people={p,q}
assert.equal(p.bag.filter(Boolean).length,4)
assert(!equip(w,p,[1,0,0,0]))
assert(equip(w,p,[0,0,0,0]))
const m={hp:0,x:0,y:0,s:0,kind:'elite' as const}
lootRune(w,{...m,minion:true});assert.equal(p.found,0)
lootRune(w,m)
assert.equal(p.found,1);assert.equal(q.found,1)
assert(p.lastRune%4>0&&q.lastRune%4>0)
assert.notEqual(p.bag,q.bag)
market(p,1);market(q,1)
const act=(a:string,i=0,r=p.rerolls)=>trade(w,p,1,a,i,r)
assert(!act('gift'));w.stage='pick'
assert.equal(new Set(p.gifts.map(x=>x>>2)).size,3)
assert(!trade(w,p,2,'gift',0,0));assert(!act('gift',3))
assert(act('gift',1));assert(!act('gift'));assert.equal(q.gifts.length,3)
assert(!act('buy'));assert(!act('refresh'))
p.coins=50
const cost=prices[p.stock[0]%4]
assert(act('buy'));assert(!act('buy'));assert.equal(p.coins,50-cost)
assert(act('refresh'));assert(!act('buy',0,0));assert(act('refresh'));assert(!act('refresh'))
assert.equal(p.coins,46-cost)
p.bag.fill(0);p.bag[0]=27
for(let i=0;i<3;i++)while(p.bag[i]>=3)assert(act('merge',i))
assert.equal(p.bag[3],1);assert(!act('merge',3));assert.equal(best(p.bag,0),3)
p.bag[19]=p.bag[35]=p.bag[63]=1
assert(equip(w,p,[0,0,0,3]))
const s=recipe(p.role,p.kit,p.bag),base=recipe(p.role,p.kit)
assert.equal(s.cd,base.cd-9);assert.equal(s.cost,base.cost-3);assert.equal(s.radius,146)
assert(s.refund&&s.damage>base.damage)
reward(w,p,1,0);assert(!act('buy'));reward(w,q,1,0);assert.equal(q.gifts.length,0)
advance(w)
const next=w.people.p
assert.deepEqual(next.bag,p.bag);assert.equal(next.rerolls,0)
assert(request(w,next,0));cast(w,next,'p');evade(w,next,'p');evade(w,next,'p')
assert.equal(next.mp,104-s.cost);assert.equal(next.procs,1)
const n=next.found
bless(next);bless(next);assert.equal(next.found,n+1)
assert.equal(player('mage',0).bag[3],0)
assert(equip(new World(),player(),[3,3,3,3]))
console.log('Personal loot, inventory, market, fusion, quality limits, reset and endless OK')
