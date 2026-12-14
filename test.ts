import assert from 'node:assert/strict'
import {World,player,builds,windup} from './world.ts'
for(const [b,mods] of builds.entries()){
 const w=new World(),p=player()
 w.people.a=p;w.ticks=1;p.input.cast=true;p.input.b=b
 w.step()
 assert.equal(w.shots.length,[1,4,5].includes(b)?3:1)
 assert.equal(p.mp,92)
 p.input.cast=false
 w.mobs.push({x:934,y:650,hp:200,s:0},{x:934,y:700,hp:200,s:0})
 w.step()
 assert.ok(w.mobs[0].hp<200)
 assert.equal(w.mobs[1].hp<200,[3,5].includes(b))
 console.log(mods,'OK')
}
const w=new World(),p=player()
w.people.a=p;p.input.roll=true
for(let i=0;i<6;i++)w.step()
assert.equal(p.x,1020)
p.input.roll=true;w.step();assert.equal(p.x,1020)
function encounter(){
 const world=new World(),hero=player()
 world.people.main=hero
 world.nextWave=Infinity
 world.mobs=[{x:hero.x-49,y:hero.y,hp:40,s:0}]
 world.step()
 assert.equal(world.mobs[0].charge,windup)
 for(let t=1;t<windup;t++)world.step()
 assert.equal(hero.hp,100)
 return {hero,world}
}
const one=encounter()
one.world.step()
assert.equal(one.hero.hp,88)
for(let t=0;t<400;t++)one.world.step()
assert.equal(one.hero.hp,0)
const two=encounter()
two.hero.input.roll=true
two.world.step()
assert.equal(two.hero.hp,100)
assert.ok(two.hero.inv>0)
const three=encounter()
three.hero.x-=105
three.world.step()
assert.equal(three.hero.hp,100)
const four=encounter()
four.hero.x+=60
four.world.step()
assert.equal(four.hero.hp,100)
console.log('dash, cooldown, windup, hit, death, evade, direction and range OK')
const tap=encounter()
tap.hero.tap={a:Math.PI,b:1,t:4}
tap.world.step()
assert.equal(tap.hero.mp,92)
assert.equal(tap.hero.aim,Math.PI)
assert.equal(tap.hero.tap,undefined)
for(let t=0;t<11;t++)tap.world.step()
assert.equal(tap.hero.fire,0)
console.log('single click latch OK')
import {posts,toward,relative} from './layout.ts'
import {distance} from './world.ts'
const around=new World(),walker=player()
around.nextWave=Infinity
around.people.p=walker
const post=posts[0]
walker.x=post.x+90;walker.y=post.y
walker.input.roll=true;walker.input.x=-1
for(let i=0;i<10;i++){
 around.step()
 assert.ok(distance(walker,post)>=post.r+14-.001)
}
walker.input.x=0
walker.input.a=Math.PI;walker.input.cast=true
around.step()
assert.equal(around.shots.length,0)
assert.ok(around.fx.some(f=>f.kind==='blast'))
walker.input.cast=false
const goal={x:post.x-140,y:post.y}
for(let j=0;j<80&&distance(walker,goal)>10;j++){
 const heading=toward(walker,goal)
 Object.assign(walker.input,heading)
 around.step()
 assert.ok(distance(walker,post)>=post.r+14-.001)
}
assert.ok(distance(walker,goal)<=10)
assert.equal(relative(0,-1).x,relative(0,-1).y)
console.log('post collision, projectile blocking, steering, camera axes OK')
const training=new World(),mage=player()
training.nextWave=Infinity
training.people.m=mage
mage.input.x=1
const speedAfterTick=()=>{training.step();return Math.round(mage.speed)}
assert.deepEqual(Array.from({length:3},speedAfterTick),[86,172,246])
mage.input.walk=true
training.step()
assert.equal(speedAfterTick(),112)
mage.input.x=0
assert.equal(speedAfterTick(),0)
mage.input.walk=false
mage.input.x=1;mage.input.y=1
training.step();training.step()
assert.equal(speedAfterTick(),246)
mage.input.x=0;mage.input.y=0
assert.deepEqual([speedAfterTick(),speedAfterTick()],[122,0])
mage.cd=4;mage.input.roll=true
for(let i=0;i<3;i++)training.step()
assert.equal(mage.cd,1)
mage.tap={a:1,b:1,t:4}
mage.input.cast=true
const before=mage.x
for(let i=0;i<6;i++)training.step()
assert.ok(Math.abs(mage.x-before-120)<1e-8)
assert.equal(mage.tap,undefined)
assert.equal(mage.mp,100)
assert.equal(training.shots.length,0)
training.step()
assert.equal(mage.mp,92)
assert.equal(training.shots.length,1)
console.log('acceleration, walking, diagonal speed, braking, queued dash and casting after dash OK')
import {fireLife,fireDamage,firePeriod,critScale} from './world.ts'
function trial(crit:boolean,b:number){
 const area=new World(),caster=player()
 area.people.p=caster;area.nextWave=Infinity
 area.rollCrit=()=>crit
 const enemy={x:944,y:650,hp:210,s:0,charge:windup,a:Math.PI}
 area.mobs.push(enemy)
 caster.input.cast=true;caster.input.b=b
 area.step();caster.input.cast=false
 return {area,enemy,caster}
}
const heavy=trial(true,0)
assert.equal(heavy.enemy.hp,210-25*critScale)
assert.equal(heavy.enemy.charge,0)
assert.ok(heavy.area.fx.find(e=>e.crit&&e.kind==='strike'))
assert.equal(heavy.area.fires.length,0)
for(let j=0;j<5;j++)heavy.area.step()
assert.ok(heavy.enemy.x>984)
const flames=trial(false,3)
assert.equal(flames.enemy.charge,windup-1)
assert.equal(flames.area.fires.length,1)
const patch=flames.area.fires[0],baseHP=flames.enemy.hp
flames.area.fires.push({...patch,uid:999})
flames.caster.x=700
const victim={x:patch.x+35,y:patch.y,hp:4,s:0}
flames.area.mobs.push(victim)
for(let i=1;i<=fireLife;i++){
 flames.area.step()
 assert.equal(flames.enemy.hp,baseHP-fireDamage*Math.floor(i/firePeriod))
}
assert.equal(flames.area.fires.length,0)
assert.equal(flames.caster.kills,1)
assert.equal(flames.caster.hp,100)
assert.ok(!flames.area.mobs.includes(victim))
console.log('critical hit, interrupt, knockback, burn duration, overlap, expiry and kill credit OK')
import {Sight} from './sight.ts'
const renew=new World()
const foe={x:700,y:600,hp:100,s:0}
renew.mobs.push(foe)
const spark={...foe,id:'hero'}
for(let i=0;i<60;i++){
 if(i%10===0)renew.ignite(spark)
 renew.updateFire()
}
assert.equal(renew.fires.length,1)
assert.equal(foe.hp,100-5*fireDamage)
assert.equal(renew.fires[0].t,fireLife-10)
const sight=new Sight(),team=new World()
team.people.a={...player(),x:100,y:100}
team.people.b={...player(),x:1660,y:1240}
sight.update(team)
assert.ok(sight.visible({x:1680,y:1250})&&sight.visible({x:250,y:300}))
assert.ok(!sight.visible({x:900,y:650}))
team.people.b.hp=0
sight.update(team)
assert.ok(!sight.visible(team.people.b)&&sight.explored(1660,1240))
assert.ok(!sight.explored(900,650))
sight.reset()
assert.ok(!sight.explored(1660,1240))
console.log('fire refresh, shared sight, fallen teammate, exploration memory and reset OK')
import {jobs,roleOf,roles} from './roles.ts'
import type {Mob} from './world.ts'
assert.equal(roleOf('unknown'),'mage')
for(const role of roles){
 const sim=new World(),h=player(role)
 sim.nextWave=Infinity;sim.people.a=h
 assert.equal(h.hp,jobs[role].hp)
 h.request=true;sim.step()
 assert.equal(h.skill,jobs[role].cd*30)
 h.request=true;sim.step()
 assert.equal(h.skill,jobs[role].cd*30-1)
 assert.equal(sim.fx.filter(f=>f.kind==='skill').length,1)
 for(let i=0;i<jobs[role].cd*30-1;i++)sim.step()
 assert.equal(h.skill,0)
}
function arena(){
 const sim=new World()
 sim.rollCrit=()=>false;sim.nextWave=Infinity
 return sim
}
const dummy=(x:number):Mob=>({x,y:650,hp:150,s:0})
const guard=arena(),tank=player('warrior'),ally=player()
guard.people={tank,ally}
ally.x=1065
const beast=dummy(1050)
guard.mobs.push(beast)
tank.request=true;guard.step()
assert.equal(beast.target,'tank')
assert.equal(beast.a,Math.PI)
beast.x=955;beast.charge=1;guard.step()
assert.equal(tank.hp,157)
assert.equal(ally.hp,100)
guard.mobs=[dummy(981),dummy(818)]
tank.input.cast=true;guard.step()
assert.equal(guard.shots.length,0)
assert.equal(guard.mobs[0].hp,111)
assert.equal(guard.mobs[1].hp,150)
tank.fire=0;tank.input.b=1;guard.step()
assert.equal(guard.mobs[1].hp,124)
const shrine=arena(),medic=player('healer'),friend=player('warrior')
shrine.people={medic,friend,fallen:{...player(),hp:0},away:{...player(),x:1490,hp:60}}
medic.hp=86;friend.hp=62;medic.request=true;shrine.step()
assert.deepEqual(Object.values(shrine.people).map(p=>p.hp),[110,100,0,60])
medic.input.cast=true;medic.input.b=1
shrine.mobs=[dummy(944)];shrine.step()
assert.equal(friend.hp,105)
assert.ok(shrine.mobs[0].hp<150)
medic.hp=58;medic.aid=0;medic.fire=0
shrine.mobs=[dummy(944)];shrine.step()
assert.equal(medic.hp,63)
const ice=arena(),frost=player('control'),foe2=dummy(944)
ice.people.f=frost;ice.mobs.push(foe2)
foe2.a=Math.PI;foe2.charge=1;frost.request=true
ice.step()
assert.equal(foe2.charge,0)
assert.equal(frost.hp,105)
ice.hit(foe2,20,'f')
assert.equal(foe2.hp,125)
for(let i=0;i<74;i++)ice.step()
assert.equal(foe2.ice,0)
assert.equal(foe2.x,944)
frost.input.cast=true;ice.step()
assert.ok(foe2.slow)
const nova=arena()
nova.people.p=player('mage');nova.people.p.request=true
nova.mobs=[dummy(1020),dummy(1200)];nova.step()
assert.equal(nova.mobs[0].hp,114);assert.equal(nova.mobs[1].hp,150)
assert.equal(nova.fires.length,1)
console.log('four classes, cooldown, taunt, guard, melee arcs, healing, freeze, vulnerability, slow and nova OK')