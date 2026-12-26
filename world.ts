import {winter,weather} from './winter.ts'
import {updateAid,type Absent} from './party.ts'
import * as AI from './tactics.ts'
import {foes} from './balance.ts'
import {feel} from './feel.ts'
import {beginVote,progress} from './travel.ts'
import type {Route} from './route.ts'
import * as terrain from './terrain.ts'
import {environment as cfg} from './balance.ts'
import {baseCrit} from './balance.ts'
import * as G from './gear.ts'
import * as Forge from './forge.ts'
import {growth,has} from './paths.ts'
import * as R from './runes.ts'
import * as C from './chapter.ts'
import {jobs,slash,type Role} from './roles.ts'
import {metaBonus} from './progression.ts'
import {skillState,tickSkills,marksmanBonusAttackSpeed,marksmanBonusCrit,skillMoveBonus,onMarksmanHit,type SkillZone} from './skills.ts'
import {clearPosts,obstacles,toward} from './layout.ts'
export type Point={x:number,y:number}
export const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
export const builds=['火球','三重','追踪','爆炸','三重 追踪','三重 追踪 爆炸']
export const critChance=baseCrit/100, critScale=1.75
export const fireLife=72, firePeriod=12, fireRadius=86, fireDamage=4
export type Fire=Point & {id:string,uid:number,t:number,age:number,r:number,white:boolean,depth?:number}
export const dt=1/30
export const project=.76, reach=97, swingAngle=.96, windup=foes.warning
export const dashSteps=[32,29,23,17,12,7]
export function player(role:Role="mage",path=-1,metaLevel=1){
 const mb=metaBonus(metaLevel)
 const g=growth(path)
 const gs=G.gearState()
 const maxHp=jobs[role].hp+mb.hp
 const maxMp=100+mb.mp
 return {cold:0,revived:0,rescues:0,saving:'',aidTicks:0,aidHp:0,nextPing:0,ping:undefined as (Point&{until:number})|undefined,envNext:0,claimed:false,receipt:'',stopResult:'',orders:[] as number[],...gs,maxMp,...g,coins:g.coins+(path>=0?mb.coins:0),...Forge.loadout(role,path>=0),...skillState(),metaLevel,x:900,y:650,slot:0,speed:0,vx:0,vy:0,focus:false,role,hp:maxHp,maxHp,skill:0,guard:0,aid:0,request:false,mp:maxMp,cd:0,inv:0,dash:0,dx:0,dy:0,fire:0,fireTotal:10,poseTicks:0,poseAim:0,raising:false,kills:0,stride:0,tap:undefined as {a:number,b:number,t:number}|undefined,hurt:0,aim:0,buffer:0,
 input:{x:0,y:0,a:0,cast:false,roll:false,walk:false,b:0}}
}
export type Hero=ReturnType<typeof player>
export type Bolt=Point & {crystal?:boolean,uid:number,id:string,a:number,t:number,d:number,mods:string,b:number,role:Role,power:number,round:{i:number,targets:number[],splash:number[]},pass?:number}
export type Mob=Point & AI.Brain & {hunterMark?:number,iceMarks?:Record<string,{n:number,t:number}>,riposte?:Point,squadMiss?:boolean,species?:number,shift?:number,flash?:number,affix?:C.Affix,called?:number,shielded?:boolean,minion?:boolean,kind?:'bulwark'|'caller'|'hound'|'elite'|'boss'|'hex'|'ghoul',maxHp?:number,chain?:number,immunity?:number,frost?:number,zoneSlow?:number,erode?:number,throneAttack?:number,combo?:number,crown?:number,throne?:number,marks?:Record<string,{n:number,t:number}>,hp:number,s:number,uid?:number,a?:number,charge?:number,cool?:number,hit?:number,kx?:number,ky?:number,burnCD?:number,stagger?:boolean,slow?:number,ice?:number,target?:string,taunt?:number}
export type Effect=Point & {n:number,t:number,r:number,direct?:boolean,crit?:boolean,burn?:boolean,facing?:number,role?:Role,amount?:number,variant?:number,kind:'skill'|'heal'|'slash'|'strike'|'kill'|'blast'|'swipe'|'dash'|'cast'|'hurt',a:number,uid:number,id:string,tint?:number,deadKind?:Mob['kind']}
export const angle=(a:Point,b:Point)=>Math.atan2(b.y-a.y,b.x-a.x)
const bound=(x:number,max:number)=>Math.max(35,Math.min(max-35,x))
export function move(p:Point,x:number,y:number,room:import('./layout.ts').Arena=0){p.x=bound(p.x+x,1800);p.y=bound(p.y+y,1300);clearPosts(p,room)}
export class World{
 declare checkpoint?:{saved:number,error:boolean,waiting:number}
 offline:Absent[]=[]
 drops:C.Drop[]=[]
 affixes:C.Affix[]=[]
 magic=Forge.magic()
 campaign=false
 act=1
 firstSeed=""
 room=0
 terrain?:terrain.Terrain
 route?:Route
 stage:'route'|'visit'|'fight'|'pick'|'won'|'lost'='fight'
 wave=0
 roomTime=0
 danger:C.Hazard[]=[]
 fields:R.Field[]=[]
 zones:SkillZone[]=[]
 delayed:R.Delay[]=[]
 people:Record<string,ReturnType<typeof player>>={}
 mobs:Mob[]=[]
 shots:Bolt[]=[]
 fires:Fire[]=[]
 fx:Effect[]=[]
 rollCrit(p?:Hero){return Math.random()<(p?(G.stats(p).crit+marksmanBonusCrit(p))/100:critChance)}
 ticks=0
 seq=0
 nextWave=0
 effect(p:Point,kind:Effect['kind'],a=0,id='',n=0,r=0){
  const event:Effect={x:p.x,y:p.y,n,t:18,r,kind,a,uid:++this.seq,id}
  this.fx.push(event)
  return event
 }
 direct(m:Mob,n:number,id:string,a:number,crit:boolean,fire=false,ice=false,field=false){
  const p=this.people[id]
  const bonus=has(this.people[id],'猎手')&&m.hp<(m.maxHp||40)*.3
  const build=p&&m.ice?G.stats(p):undefined
  if(build?.relic[0])p.legendHits++
  const bonusIce=build?((build.relic[0]?20:0)+(build.count[5]>=2?10:0)+(p.socketed?.includes(1)?10:0)):0
  const hunterBonus=p?.role==='control'&&m.hunterMark&&m.hunterMark>0?1.25:1
  const strike=this.hit(m,n*(1+bonusIce/100)*(crit?critScale:1)*(bonus?1.2:1)*hunterBonus*(p?G.directFactor(p,fire,ice):1),id,a,crit,false,false,0,field)
  if(strike&&strike.n>0)strike.direct=true
  const killedByDirect=m.hp<=0
  if(p&&strike&&strike.n>0)G.iceStrike(this,p,id,m,n,fire)
  if(p&&crit){p.criticalHits++;G.trigger(this,id,'crit',m,0)}
  return killedByDirect
 }
 extra(m:Mob,n:number,id:string,burn=false){this.hit(m,n,id,0,false,burn,true)}
 hit(m:Mob,n:number,id:string,a=0,crit=false,burn=false,derived=false,depth=0,field=false,terminal=false){
  if(m.hp<=0)return
  if(this.room&&m.kind==='bulwark'&&m.shielded&&!m.ice&&!derived&&!burn&&Math.cos(a-(m.a||0))<-.42)n*=.48
  if(!burn)m.flash=3
  const source=this.people[id]
  const fiery=burn&&!depth&&source&&G.stats(source).count[0]
  if(fiery&&fiery>=2)n*=1.1
  if(!terminal&&(m.ice||m.frost)&&!burn)n*=1.25
  if(!terminal&&m.exposed)n*=1+foes.vulnerability/100
  if(m.barrier){
   const soaked=Math.min(n,m.barrier)
   m.barrier-=soaked;n-=soaked
   if(m.species===7&&!m.barrier&&source&&!derived&&!depth&&!field&&!burn)m.riposte={x:source.x,y:source.y}
  }
  if(source)AI.credit(this,source,Math.min(m.hp,n))
  if(depth&&source)source.gearDamage+=Math.min(m.hp,n)
  if(source)source.stats.damage+=Math.min(m.hp,n)
  m.hp-=n
  if(!field&&!derived&&!burn&&!m.immunity&&m.kind!=='boss'&&(!m.charge||crit)){
   if(crit){m.charge=0;m.cool=Math.max(10,m.cool||0)}
   if(!m.hit||!m.stagger||crit){
    m.hit=crit?6:4;m.stagger=crit
    m.kx=Math.cos(a)*(crit?14:7);m.ky=Math.sin(a)*(crit?14:7)
   }
  }
  const event=this.effect(m,m.hp<=0?'kill':'strike',a,id,n)
  if(crit)event.crit=true
  if(burn)event.burn=true
  if(m.hp<=0){
   event.facing=m.a??a+Math.PI;event.deadKind=m.kind
   if(this.people[id])this.people[id].kills++
   if(fiery&&fiery>=4)G.area(this,id,m,18)
  }
  return event
 }
 ignite(b:Point & {id:string}){
  // One patch per cluster from the same caster. Overlap never multiplies tick damage.
  const f=this.fires.find(f=>!f.depth&&f.id===b.id&&distance(f,b)<fireRadius*.65)
  const p=this.people[b.id],life=fireLife+(has(p,'续燃')?36:0),r=fireRadius*(has(p,'封路')?1.25:1)
  if(f){f.t=life;return}
  this.fires.push({x:b.x,y:b.y,id:b.id,uid:++this.seq,t:life,age:0,r,white:false})
 }
 updateFire(){
  for(const f of this.fires){
   f.t--;f.age++
   if(f.depth){
    if(f.age%15===0&&this.people[f.id])for(const m of this.mobs)if(distance(f,m)<=f.r)this.hit(m,5,f.id,0,false,true,true,f.depth)
    continue
   }
   const p=this.people[f.id]
   if(p?.path===0&&f.age>=(has(p,'瞬燃')?12:36))f.white=true
  }
  for(const m of this.mobs){
   if(m.burnCD)m.burnCD--
   const active=this.fires.filter(f=>!f.depth&&distance(m,f)<=f.r)
   if(active.some(f=>has(this.people[f.id],'困兽')))m.zoneSlow=.35
   const throne=active.find(f=>f.white&&has(this.people[f.id],'焦土王座'))
   if(throne&&(m.throne||0)<=this.ticks){m.throne=this.ticks+30;this.extra(m,9,throne.id,true)}
   if(m.burnCD||!active.some(f=>f.age%firePeriod===0))continue
   const f=active.find(f=>f.white)??active[0]
   m.burnCD=firePeriod
   this.extra(m,f.white?7:fireDamage,f.id,true)
  }
  this.fires=this.fires.filter(f=>f.t>0)
 }
 heal(q:Hero,n:number,id:string,convert=true){
  if(q.hp<=0)return
  const giver=this.people[id],gear=giver&&G.stats(giver)
  if(gear)n*=1+gear.heal/100
  const amount=Math.min(n,q.maxHp-q.hp)
  if(gear&&gear.count[2]>=4)R.shield(q,(n-amount)*.4,180,id)
  if(giver){giver.stats.healed+=amount;AI.credit(this,giver,amount*foes.healWeight)}
  if(convert&&giver?.path===4)R.shield(q,(n-amount)*(has(giver,'余辉')?.8:.6),180,id)
  if(amount<=0)return
  if(giver?.role==='healer'&&gear?.epic&&convert)G.iceShield(q,id,6)
  q.hp+=amount
  this.effect(q,'heal',0,id).amount=amount
 }
 activate(p:Hero,id:string){
  const job=jobs[p.role]
  p.poseTicks=feel.qPose;p.poseAim=p.aim;p.raising=true
  p.skill=p.qTotal=G.qTime(p);p.qCredit=0
  G.trigger(this,id,'q',p,0)
  const range=has(p,'明灯')?440:job.range
  this.effect(p,'skill',p.aim,id,0,range).role=p.role
  R.useQ(this,p,id)
  if(p.role==='healer'){
   for(const ally of Object.values(this.people))if(distance(p,ally)<=range){
    this.heal(ally,38,id)
    if(has(p,'守夜'))R.shield(ally,15,180,id)
   }
   return
  }
  if(p.role==='warrior')p.guard=120
  for(const m of this.mobs){
   if(m.hp<=0||distance(p,m)>job.range)continue
   if(p.role==='warrior'){
    if(m.kind==='boss')continue
    if(p.path!==2||!m.charge)R.interrupt(m,8)
    m.taunt=120;m.target=id;m.cool=8
   }else if(p.role==='control'){
    R.freeze(this,m,75,id)
    if(p.path===7)R.mark(m,id,3)
   }else{
    R.interrupt(m,0)
    this.hit(m,36,id,angle(p,m))
    this.ignite({x:m.x,y:m.y,id})
   }
  }
 }
 attack(p:Hero,id:string,a:number,b:number){
  const round={i:++p.round,targets:[] as number[],splash:[] as number[]}
  if(p.round%4===0&&has(p,'回流'))p.mp=Math.min(p.maxMp,p.mp+8)
  if(p.role==='warrior'){R.warrior(this,p,id,a,b,slash[b]);return}
  const power=R.empower(p,b,this.ticks)
  this.effect(p,'cast',a,id)
  const mods=builds[b],multi=mods.includes('三重')
  // Only a solo roster qualifies. Downed teammates still count.
  const soloSupport=this.room&&(p.role==='control'||p.role==='healer')&&Object.keys(this.people).length===1
  const base=p.role==='mage'?25:p.role==='control'?(this.room&&p.path===6?28:23):(this.room&&p.path===4?25:21)
  const dmg=base*(soloSupport?1.2:1)
  p.shotCount=(p.shotCount||0)+1
  const fourthPiercing=p.role==='control'&&p.shotCount%4===0
  for(const offset of multi?[-.28,0,.28]:[0])
   this.shots.push({uid:++this.seq,x:p.x,y:p.y,a:a+offset,id,mods,b,t:42,d:(multi?dmg*(this.room&&b===5?.42:.65):dmg)*(fourthPiercing?1.35:1),role:p.role,power,round})
  if(p.role==='control'&&p.ult>0){
   for(const off of [-0.22,0.22]){
    this.shots.push({uid:++this.seq,x:p.x,y:p.y,a:a+off,id,mods:'追踪',b:2,t:36,d:dmg*0.6,role:'control',power:0,round})
   }
  }
 }
 spawn(living:Hero[]){
  const wave=this.ticks===0?4:Math.min(4,2+Math.floor(this.ticks/1500))
  for(const p of living){
   const start=Math.random()*Math.PI*2
   for(let j=0;j<wave&&this.mobs.length<75;j++){
    const a=start+Math.PI*2*j/wave, d=310+Math.random()*90
    const m={x:p.x,y:p.y,hp:40,s:65+Math.random()*30,uid:++this.seq,a:a+Math.PI}
    move(m,d*Math.cos(a),d*Math.sin(a))
    if(living.every(q=>distance(q,m)>222)&&this.mobs.every(q=>distance(q,m)>41))this.mobs.push(m)
   }
  }
  this.nextWave=this.ticks+Math.max(25,55-Math.floor(this.ticks/150))
 }
 step(){
  if(this.room&&this.stage!=='fight'){
   if(this.stage==='pick'&&Object.values(this.people).every(p=>p.ready)&&Object.keys(this.people).length){if(this.route)beginVote(this);else C.advance(this)}
   else if(this.route)progress(this)
   return
  }
  const living=Object.values(this.people).filter(p=>p.hp>0)
  if(!living.length){if(this.room)this.stage="lost";return}
  if(this.room)C.populate(this,living)
  else if(this.ticks===this.nextWave)this.spawn(living)
  this.ticks++
  this.fx=this.fx.filter(f=>--f.t>0)
  for(const [id,p] of Object.entries(this.people)){
   if(p.hp<=0)continue
   R.heroTick(this,p,id);G.iceTick(this,p,id)
   if(p.poseTicks)p.poseTicks--
   Forge.cast(this,p,id)
   const start={x:p.x,y:p.y}
   const i=p.input,l=Math.hypot(i.x,i.y)
   p.mp=Math.min(p.maxMp,p.mp+15*dt*(1+G.stats(p).regen/100))
   p.inv=Math.max(0,p.inv-1);p.cd=Math.max(0,p.cd-1);p.fire=Math.max(0,p.fire-1)
   if(p.skill>feel.queue)p.request=false
   if(p.skill)p.skill--
   if(p.guard)p.guard--
   weather(this,p)
   if(p.thaw)p.thaw--
   if(p.aid)p.aid--
   if(p.chill){
    p.chill=Math.min(p.chill,this.act===2?winter.freeze:foes.control)-1;if(!p.chill)p.thaw=Math.max(p.thaw,this.act===2?winter.immune:foes.protection);p.hurt=0;p.speed=p.vx=p.vy=0
    p.request=i.roll=false;p.tap=undefined;p.buffer=0
    continue
   }
   if(p.request&&!p.skill){this.activate(p,id);p.request=false}
   p.hurt=Math.max(0,p.hurt-1)
   if(i.roll&&p.cd<=feel.queue)p.buffer=feel.queue+1
   i.roll=false
   if(p.buffer>0&&!p.cd){
    p.dx=l?i.x/l:Math.cos(i.a);p.dy=l?i.y/l:Math.sin(i.a)
    p.tap=undefined;p.vx=0;p.vy=0;p.speed=0
    R.onDash(this,p,id);Forge.evade(this,p,id)
    G.trigger(this,id,'dash',p,0)
    p.cd=p.dashTotal=G.evadeTime(p);p.dash=dashSteps.length;p.inv=Math.max(p.inv,8);p.buffer=0
    this.effect(p,'dash',Math.atan2(p.dy,p.dx),id)
   }
   if(p.buffer)p.buffer--
   if(p.dash){
    const d=dashSteps[dashSteps.length-p.dash]
    move(p,p.dx*d,p.dy*d,this);p.dash--
    if(p.trail&&p.trail.until-this.ticks>G.iceCfg.trail-10)G.ring(this,p,id,60)
   }else{
    const bonus=(G.stats(p,this.people).move+skillMoveBonus(p))/100
    const speed=(i.walk?112:246)*Math.max(1-winter.slow,(p.fire>7?.8:1)*(1-(p.cold||0)*winter.slow/winter.cold))*(1+bonus)
    const gx=l?speed*i.x/l:0,gy=l?speed*i.y/l:0
    const ax=gx-p.vx,ay=gy-p.vy
    const icy=terrain.onIce(this,p)
    const k=Math.min(1,(icy?(l?cfg.iceAccel:cfg.iceBrake):(l?86:124))/Math.max(.001,Math.hypot(ax,ay)))
    p.vx+=ax*k;p.vy+=ay*k
    const ox=p.x,oy=p.y
    move(p,p.vx*dt,p.vy*dt,this)
    const travel=Math.hypot(p.x-ox,p.y-oy)
    p.speed=travel/dt;p.stride+=travel
   }
   R.momentum(p,distance(p,start))
   if(p.tap&&--p.tap.t<0)p.tap=undefined
   p.aim=p.fire>5?p.aim:i.cast?i.a:l?Math.atan2(i.y,i.x):i.a
   if((i.cast||p.tap)&&!p.fire&&p.mp>=8&&!p.dash&&p.cd<=Math.max(0,p.dashTotal-dashSteps.length)){
    const {a,b}=p.tap??i
    const totalAtkSpeed=G.stats(p).attack+marksmanBonusAttackSpeed(p)
    p.fire=p.fireTotal=G.cooldown(10,100-10000/(100+totalAtkSpeed));p.mp-=8;p.tap=undefined;p.aim=a
    this.attack(p,id,a,b)
   }
  }
  tickSkills(this)
  for(const m of this.mobs){
   m.zoneSlow=0
   for(const [id,mark] of Object.entries(m.marks||{}))if(!--mark.t)delete m.marks![id]
  }
  this.updateFire()
  R.fieldTick(this)
  Forge.update(this)
  for(const b of this.shots){
   if(b.mods.includes('追踪')){
    let nearest=460
    let target:Mob|undefined
    let marked=false
    for(const m of this.mobs){
     const priority=this.people[b.id]?.path===5&&!!m.marks?.[b.id]
     const d=distance(m,b)
     if(m.hp<=0||d>=460||(!priority&&marked))continue
     if(d<nearest||priority&&!marked){target=m;nearest=d;marked=priority}
    }
    if(target){
     const delta=Math.atan2(target.y-b.y,target.x-b.x)-b.a
     b.a+=Math.max(-.19,Math.min(.19,Math.atan2(Math.sin(delta),Math.cos(delta))))
    }
   }
   b.x+=22*Math.cos(b.a);b.y+=22*Math.sin(b.a);b.t--
   if(b.crystal){
    const target=this.mobs.find(m=>m.hp>0&&distance(m,b)<(m.kind==='boss'?48:27))
    if(obstacles(this.room).some(q=>distance(q,b)<q.r))b.t=0
    else if(target){this.hit(target,b.d,b.id,b.a,false,false,true,G.limits.depth,false,true);b.t=0}
    continue
   }
   if(b.role==='mage'||b.role==='control')terrain.element(this,b.id,b,b.role==='mage'?0:1,0)
   if(terrain.strike(this,b,0)||obstacles(this.room).some(q=>distance(q,b)<q.r)){
    b.t=0;this.effect(b,'blast',b.a,b.id,0,30);continue
   }
   const m=this.mobs.find(m=>m.hp>0&&(b.pass===undefined||m.uid!==b.pass)&&distance(m,b)<(m.kind==='boss'?48:27))
   if(m){
    if(b.pass!==undefined){this.extra(m,32,b.id);b.t=0;continue}
    const remaining=b.t;b.t=0
    this.direct(m,b.d,b.id,b.a,this.rollCrit(this.people[b.id]),b.role==='mage',b.role==='control',R.laysField(this.people[b.id],m,b.b))
    R.onImpact(this,m,b)
    if(b.pass!==undefined)b.t=remaining
    if(b.role==='control'){m.slow=54;onMarksmanHit(this,this.people[b.id],m)}
    const caster=this.people[b.id]
    if(b.role==='healer'&&caster?.hp&&!caster.aid){
     const target=R.weakest(this,caster,has(caster,'明灯')?440:320,caster.path===4)
     if(target){this.heal(target,5,b.id);caster.aid=G.cooldown(20,G.stats(caster).cdr)}
    }
    if(b.mods.includes('爆炸')){
     this.ignite(b)
     this.effect(b,'blast',b.a,b.id,0,96)
     for(const q of this.mobs)if(distance(q,b)<96){
      if(this.room){
       if(q===m||b.round.splash.includes(q.uid!))continue
       b.round.splash.push(q.uid!)
       this.extra(q,b.d*.55,b.id)
      }else this.hit(q,b.d*.7,b.id,q===m?b.a:angle(b,q))
     }
    }
   }
  }
  for(const b of this.shots)if(!b.t&&b.power&&!b.round.targets.length&&this.people[b.id]?.path===1){
   const p=this.people[b.id];p.stars=Math.min(3,p.stars+(has(p,'归轨')?2:1))
  }
  for(const m of this.mobs)if(m.hp<=0){G.drop(this,m);R.transfer(this,m);if(this.room)C.fallen(this,m)}
  this.shots=this.shots.filter(b=>b.t>0)
  this.mobs=this.mobs.filter(m=>m.hp>0)
  const strikes=new Map<Hero,number>()
  for(const m of this.mobs){
   if(m.hp<=0)continue
   if(m.flash)m.flash--
   if(m.slow)m.slow--
   if(m.frost)m.frost--
   m.guarding=false
   if(m.immunity)m.immunity--
   if(m.exposed){m.exposed--;continue}
   if(m.taunt)m.taunt--
   if(m.ice||m.hit&&!m.charge){
    m.chain=(m.chain||0)+1
    if(m.ice){
     if(!--m.ice||m.chain>=foes.control)AI.endControl(m)
     continue
    }
    if(m.chain>=foes.control){AI.endControl(m);continue}
   }
   const target=AI.choose(this,m)
   const p=target||living[0]
   if(!target&&!m.charge&&!m.hit)continue
   const l=Math.max(1,distance(p,m))
   if(m.cool)m.cool--
   if(this.room&&!m.hit&&C.special(this,m,p,l))continue
   if(m.charge){
    if(--m.charge===0){
     this.effect(m,'swipe',m.a!)
     for(const [id,q] of Object.entries(this.people)){
      if((strikes.get(q)||0)<foes.melee&&q.hp>0&&distance(m,q)<=reach&&Math.cos(angle(m,q)-m.a!)>=Math.cos(swingAngle)){
       strikes.set(q,(strikes.get(q)||0)+1)
       C.incoming(this,m,q,id,m.a!,m.kind==='elite'?18:m.kind==='hound'?8:m.kind==='boss'?20:12)
      }
     }
     m.cool=22
    }
    continue
   }
   m.a=angle(m,p)
   if(m.hit){
    m.hit--;move(m,m.kx||0,m.ky||0,this)
    m.kx=(m.kx||0)*.77;m.ky=(m.ky||0)*.77
    if(!m.hit)AI.endControl(m)
   }else if(l<=67&&!m.cool){
    if((strikes.get(p)||0)+this.mobs.filter(q=>q.charge&&q.swingId===m.focusId).length<foes.melee){
     m.swingId=m.focusId;m.charge=m.kind==='boss'?foes.bossWarning:windup
    }
   }else if(l>48&&(m.cool||0)<15){
    const goal=AI.destination(this,m,p,l)
    const dir=toward(m,goal,this)
    const speed=Math.min(distance(m,goal),AI.speed(m)*dt*(m.kind==='boss'?1:1-Math.max(m.zoneSlow||0,m.slow?.45:0)))
    move(m,dir.x*speed,dir.y*speed,this)
   }
   for(const q of this.mobs)if(q!==m){
    const d=distance(q,m)
    if(d<46&&d>0)move(m,(m.x-q.x)*.2*(46-d)/d,(m.y-q.y)*.2*(46-d)/d,this)
   }
  }
  if(this.room){terrain.tick(this);C.finishTick(this)}
  updateAid(this)
 }
}