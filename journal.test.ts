import assert from 'node:assert/strict'
import {MemoryJournal,lifetime,type Team} from './journal.ts'
import {World,player,type Mob} from './world.ts'
import {generate} from './route.ts'
import {parked} from './party.ts'
import {drain,credit,choose} from './tactics.ts'
import {createItem} from './gear.ts'
const j=new MemoryJournal()
const t=Date.now()
const w=new World()
w.room=1;w.route=generate('RESTORE-72')
const a=w.people.a=player('mage',1),b=w.people.b=player('healer',4)
b.slot=1;b.x+=70
w.step()
a.hp=53;a.coins=27;a.bag[6]=2;a.locker.push(createItem('mage',++w.seq,2,2))
a.worn[2]=a.locker[0].uid;a.revived=1;a.rescues=2;a.skill=90
a.saving='b';a.aidTicks=24;a.input.cast=true;a.input.x=1;a.spellAim=1
w.attack(a,'a',0,1)
w.drops.push({owner:'b',uid:++w.seq,x:20,y:40,kind:'gold',age:1})
const mob:Mob={x:900,y:650,hp:400,maxHp:1000,s:0,uid:++w.seq}
w.mobs.push(mob)
credit(w,b,100);drain(mob,w.ticks,25)
const team:Team=new Map([['a',{ticket:'first',connection:'a',until:0}],['b',{ticket:'second',connection:'b',until:0}]])
j.save('party',w,team,t)
const decoded=j.load('party',t+100)!,loaded=decoded.w
assert(!decoded.backup);assert.deepEqual(loaded.route,w.route)
assert.deepEqual(loaded.terrain,w.terrain);assert.deepEqual(loaded.drops,w.drops)
assert.equal(loaded.shots[0].round,loaded.shots[1].round)
assert.equal(loaded.ticks,w.ticks);assert.equal(typeof loaded.step,'function')
const p=parked(loaded).a
assert.deepEqual([p.hp,p.coins,p.bag[6],p.revived,p.rescues,p.skill],[53,27,2,1,2,90])
assert.deepEqual(p.locker,a.locker);assert.deepEqual(p.worn,a.worn)
assert(!p.input.cast&&!p.saving&&!p.aidTicks&&!p.input.x&&p.spellAim===null)
loaded.people={...parked(loaded)}
const m=loaded.mobs.at(-1)!
assert.equal(choose(loaded,m),loaded.people.b)
drain(m,loaded.ticks,25);assert.equal(m.hp,420)
loaded.step()
for(const stage of ['pick','route','visit'] as const){
 w.stage=stage;a.ready=true;w.route.votes.a=1
 j.save('party',w,team,t);const r=j.load('party',t+1)!.w
 assert.equal(r.stage,stage);assert(parked(r).a.ready);assert.equal(r.route?.votes.a,1)
}
j.rows.get('party')!.body=Buffer.from([0])
assert(j.load('party',t+1)?.backup)
j.rows.get('party')!.mirror=Buffer.from([1])
assert.throws(()=>j.load('party',t+1),/校验/)
j.rows.get('party')!.version=999
assert.throws(()=>j.load('party',t+1),/不兼容/)
assert.throws(()=>j.save('party',w,team,t),/禁止覆盖/)
j.rows.clear()
j.save('party',w,team,t);assert(j.load('party',t+lifetime-1))
assert(!j.load('party',t+lifetime))
for(const stage of ['lost','won'] as const){
 w.stage='fight';j.save('party',w,team,t)
 w.stage=stage;j.save('party',w,team,t);assert(!j.load('party'))
}
w.stage='fight';w.room=0;j.save('endless',w,team,t);a.hp=b.hp=0
j.save('endless',w,team,t);assert(!j.load('endless'))
j.rows.clear()
console.log('PASS snapshots: world, inventory, threat, rolling caps, shared shots, stages, backup, version, expiry and terminal cleanup')
