import type {Hero,World,Mob,Point} from './world.ts'
import {has} from './paths.ts'
import {jobs,roles,type Role} from './roles.ts'
import {shield,freeze} from './runes.ts'
import {metaBonus} from './progression.ts'

import {iceCfg,iceRunes,foes,limits,baseCrit,slots,values,main,resale,sets,type Stat} from './balance.ts'
export * from './balance.ts'
export type Item={ice?:boolean,locked?:boolean,fresh?:boolean,brought?:boolean,uid:number,slot:number,tier:number,set:number,mods:Stat[]}
export function gearState(){
 return {gems:[] as number[],socketed:[] as number[],iceTimers:{} as Record<string,number>,trail:undefined as (Point&{until:number})|undefined,locker:[] as Item[],worn:Array<number>(6).fill(0),lootCount:0,gearKills:0,revision:0,
 maxMp:100,qTotal:0,dashTotal:0,qCredit:0,criticalHits:0,legendHits:0,gearDamage:0}
}
const roll=(n:number)=>Math.floor(Math.random()*n)
export function createItem(role:Role,uid:number,tier:number,slot=roll(6)):Item{
 const pool=(Object.keys(values) as Stat[]).filter(k=>k!==main[slot])
 const mods=[main[slot]]
 for(let i=0;i<tier;i++)mods.push(...pool.splice(roll(pool.length),1))
 return {uid,slot,tier,set:Math.random()<.55?roles.indexOf(role):roll(4),mods}
}
export function drop(w:World,m:Mob){
 if(m.minion||m.kind==='boss')return
 for(const p of Object.values(w.people)){
  const n=++p.gearKills,elite=m.kind==='elite'
  if(!w.room&&p.locker.length>=limits.endlessSlots)continue
  if(!elite&&n!==1&&n%14!==0)continue
  const r=Math.random()
  const tier=elite?(r<.18?3:r<.65?2:1):(r<.04?3:r<.2?2:r<.6?1:0)
  const missing=slots.map((_,i)=>i).filter(i=>!p.locker.some(x=>x.slot===i))
  const item=createItem(p.role,++w.seq,tier,missing.length?missing[roll(missing.length)]:roll(6))
  if(w.act===2)winterLoot(p,item)
  p.locker.push(item);p.lootCount++;p.revision++
 }
}
export function stats(p:Hero,people:Record<string,Hero>={},worn=p.worn){
 const s={power:0,mana:0,hp:0,crit:baseCrit,move:0,element:0,cdr:0,armor:0,attack:0,heal:0,dash:0}
 let resist=0,epic=false,icePower=0,regen=0
 const relic=slots.map(()=>false)
 const count=[0,0,0,0,0,0,0],legend=slots.map(()=>false)
 for(const uid of worn){
  if(!uid)continue
  const item=p.locker.find(x=>x.uid===uid)
  if(!item)continue
  count[item.set]++
  if(item.ice){
   resist+=5
   if(item.tier===1){icePower+=8;regen+=5}
   if(item.tier===2)epic=true
   if(item.tier===3)relic[item.slot]=true
  }else legend[item.slot]=item.tier===3
  for(const key of item.mods)s[key]+=values[key][item.tier]
 }
 if(count[1]>=2)s.hp+=20
 if(count[2]>=2)s.heal+=10
 const wind=p.ward&&has(people[p.wardBy],'祈风')?12:0
 s.move+=wind+(p.bridge?20:0)+(p.haste?(p.path===2?30:25):0)
 for(const k of ['crit','move','armor','cdr'] as const)s[k]=Math.min(limits[k],s[k])
 resist=Math.min(limits.resist,resist+(count[4]>=2?15:0)+(relic[2]?25:0))
 return {...s,count,legend,relic,resist,epic,icePower,regen:regen+(count[6]>=2?15:0)}
}
export function change(w:World,p:Hero,action:string,uid:number,rev:number){
 if(!Number.isSafeInteger(uid)||p.revision!==rev||p.ready||!(w.stage==='pick'||w.stage==='fight'&&p.hp>0))return false
 if(action==='socket'&&p.gems?.includes(uid)){
  if(p.socketed.includes(uid))p.socketed=p.socketed.filter(k=>k!==uid)
  else if(p.socketed.length<iceCfg.slots)p.socketed.push(uid)
  else return false
  p.revision++;return true
 }
 const item=p.locker.find(x=>x.uid===uid)
 if(!item)return false
 if(action==='lock'){item.locked=!item.locked;item.fresh=false;p.revision++;return true}
 const before=stats(p),on=p.worn[item.slot]===uid
 if(action==='wear'&&!on)p.worn[item.slot]=uid
 else if(action==='remove'&&on)p.worn[item.slot]=0
 else if(action==='sell'&&!on&&!item.locked){
  p.coins+=resale[item.tier];p.locker.splice(p.locker.indexOf(item),1)
 }else return false
 item.fresh=false
 const after=stats(p)
 p.maxHp+=after.hp-before.hp;p.maxMp=100+metaBonus(p.metaLevel).mp+after.mana
 p.hp=Math.min(p.hp,p.maxHp);p.mp=Math.min(p.mp,p.maxMp)
 p.ward=Math.min(p.ward,Math.floor(p.maxHp*limits.totalWard/100))
 p.revision++
 return true
}
export function equipStarterGear(p:Hero,starter:Item[]){
 if(!Array.isArray(starter)||!starter.length)return
 const before=stats(p)
 let nextUid=900000
 for(const raw of starter){
  if(!raw||!Number.isInteger(raw.slot)||raw.slot<0||raw.slot>=slots.length)continue
  if(p.worn[raw.slot])continue
  const uid=++nextUid
  const item:Item={
   uid,
   slot:raw.slot,
   tier:Math.max(0,Math.min(3,Math.floor(Number(raw.tier||0)))),
   set:Math.max(0,Math.min(sets.length-1,Math.floor(Number(raw.set||0)))),
   mods:Array.isArray(raw.mods)?raw.mods.filter(m=>m in values):[],
   ice:!!raw.ice,
   locked:true,
   fresh:false,
   brought:true
  }
  p.locker.push(item)
  p.worn[item.slot]=uid
 }
 const after=stats(p)
 p.maxHp+=after.hp-before.hp
 p.hp=p.maxHp
 p.maxMp=100+metaBonus(p.metaLevel).mp+after.mana
 p.mp=p.maxMp
 p.revision++
}
export function cooldown(base:number,percent:number,flat=0){
 return Math.max(Math.ceil(base*(100-limits.cdr)/100),Math.ceil(base*(100-percent)/100-flat))
}
export function qTime(p:Hero,s=stats(p)){
 return cooldown(jobs[p.role].cd*30,s.cdr,has(p,'余裕')?30:0)
}
export function evadeTime(p:Hero,s=stats(p)){
 return cooldown(60,s.cdr+s.dash,has(p,'轻步')?12:0)
}
export function chillCredit(p:Hero){
 const total=p.qTotal||qTime(p)
 const n=Math.min(p.skill,45,Math.max(0,total-p.qCredit-cooldown(jobs[p.role].cd*30,limits.cdr)))
 p.qCredit+=n;p.skill-=n
}
export function directFactor(p:Hero,fire:boolean,ice:boolean){
 const s=stats(p)
 return 1+(s.power+metaBonus(p.metaLevel).power+((fire||ice)?s.element:0)+(fire&&s.count[0]>=2?10:0)+(ice?s.icePower:0)+(ice&&s.count[3]>=2?10:0))/100
}
export function area(w:World,id:string,o:Point,n:number,r=110){
 w.effect(o,'blast',0,id,0,r)
 for(const m of w.mobs)if(m.hp>0&&Math.hypot(m.x-o.x,m.y-o.y)<=r)w.hit(m,n,id,0,false,false,true,limits.depth)
}
// Only root combat events dispatch. Children enter a terminal damage path.
export function trigger(w:World,id:string,event:'crit'|'q'|'dash'|'pulse',o:Point,depth:number){
 const p=w.people[id]
 if(!p?.hp||depth!==0||depth>=limits.depth)return
 const l=stats(p).legend
 const child=depth+1
 if(event==='crit'){
  const other=w.mobs.find(m=>m!==o&&m.hp>0&&Math.hypot(m.x-o.x,m.y-o.y)<=180)
  if(l[0]&&other){p.legendHits++;w.hit(other,18,id,0,false,false,true,child)}
  if(l[3]&&(o as Mob).hp>0){p.legendHits++;w.hit(o as Mob,9,id,0,false,false,true,child)}
 }
 if(event==='dash'&&stats(p).relic[4]){p.trail={x:p.x,y:p.y,until:w.ticks+iceCfg.trail};p.legendHits++}
 if(event==='q'){
  iceCast(w,p,id)
  if(l[1]){p.mp=Math.min(p.maxMp,p.mp+10);p.legendHits++}
  if(l[2]){shield(p,12,120,id);p.legendHits++}
 }
 if(event==='dash'&&l[4]){area(w,id,o,12);p.legendHits++}
 if(event==='pulse'&&l[5]){
  p.legendHits++
  w.fires.push({x:o.x,y:o.y,id,uid:++w.seq,t:60,age:0,r:86,white:false,depth:child})
 }
}
export function winterLoot(p:Hero,x:Item){
 x.ice=x.fresh=true;x.locked=x.tier>=2
 x.set=4+roll(3)
 const missing=iceRunes.map((_,i)=>i).filter(i=>!(p.gems??=[]).includes(i))
 if(missing.length)(p.gems??=[]).push(missing[roll(missing.length)])
 p.socketed??=[]
}
function ready(w:World,p:Hero,key:string,delay=iceCfg.proc as number){
 const timers=p.iceTimers??={}
 if(timers[key]>w.ticks)return false
 timers[key]=w.ticks+delay
 return true
}
export function iceShield(p:Hero,id:string,n:number){
 p.ward=Math.min(Math.floor(p.maxHp*limits.totalWard/100),p.ward+n)
 p.wardBy=id;p.wardTime=Math.max(p.wardTime,iceCfg.shieldTime)
}
export function ring(w:World,o:Point,id:string,r=Number(iceCfg.radius)){
 w.effect(o,'skill',0,id,0,r).role='control'
 for(const m of w.mobs)if(m.hp>0&&m.kind!=='boss'&&Math.hypot(m.x-o.x,m.y-o.y)<=r)m.slow=Math.max(m.slow||0,iceCfg.slow)
}
export function frozen(w:World,p:Hero,id:string){
 const s=stats(p)
 if(!ready(w,p,'freeze'))return
 if(s.relic[1])p.legendHits++
 p.mp=Math.min(p.maxMp,p.mp+(s.relic[1]?8:0)+(p.socketed?.includes(5)?5:0))
 if(s.count[4]>=4)iceShield(p,id,8)
}
export function iceTick(w:World,p:Hero,id:string){
 if(p.hp<p.maxHp*.3&&stats(p).relic[3]&&ready(w,p,'heart',iceCfg.heart)){
  iceShield(p,id,20);p.legendHits++
 }
 if(p.trail){
  if(p.trail.until<=w.ticks)p.trail=undefined
  else if(w.ticks%6===0)ring(w,p.trail,id,70)
 }
}
// All child hits are terminal. Divide a single budget among nearby targets.
function burst(w:World,id:string,o:Point,n:number,single:boolean){
 const d=(m:Mob)=>Math.hypot(m.x-o.x,m.y-o.y)
 const list=w.mobs.filter(m=>m.hp>0&&d(m)<=(single?520:iceCfg.radius)).sort((a,b)=>d(a)-d(b)).slice(0,single?1:limits.targets)
 if(!list.length)return
 if(single){
  const m=list[0]
  w.shots.push({crystal:true,x:o.x,y:o.y,uid:++w.seq,id,a:Math.atan2(m.y-o.y,m.x-o.x),t:30,d:n*limits.splash/100,mods:'追踪',b:0,role:'control',power:0,round:{i:0,targets:[],splash:[]}})
  return
 }
 w.effect(o,'blast',0,id,0,iceCfg.radius)
 for(const m of list)w.hit(m,n*limits.splash/100/list.length,id,0,false,false,true,limits.depth,false,true)
}
export function iceCast(w:World,p:Hero,id:string){
 if(p.socketed?.includes(4))iceShield(p,id,8)
 if(stats(p).count[6]>=4)burst(w,id,p,40,true)
}
export function iceStrike(w:World,p:Hero,id:string,m:Mob,n:number,fire:boolean){
 const s=stats(p),hasGem=(i:number)=>p.socketed?.includes(i)
 const frozen=!!m.ice,dead=m.hp<=0
 const explosion=(dead&&(s.relic[5]||hasGem(6)))||(frozen&&s.count[5]>=4)||(fire&&p.role==='mage'&&s.epic&&(frozen||m.slow||m.frost))
 if((explosion||hasGem(2))&&ready(w,p,'impact')){
  if(dead&&s.relic[5])p.legendHits++
  if(frozen&&s.count[5]>=4){m.ice=0;m.immunity=foes.protection}
  burst(w,id,explosion?m:p,n,!explosion)
 }
 if(hasGem(3)&&ready(w,p,'ring'))ring(w,m,id)
 if(m.hp>0&&hasGem(0)&&m.kind!=='boss'&&!m.ice&&!m.immunity){
  m.slow=iceCfg.slow
  const marks=m.iceMarks??={}
  const old=marks[id]
  marks[id]={n:(old&&old.t>w.ticks?old.n:0)+1,t:w.ticks+90}
  if(marks[id].n>=iceCfg.chillHits){delete marks[id];freeze(w,m,18,id)}
 }
}
