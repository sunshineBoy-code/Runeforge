import type {World,Mob,Hero,Point} from './world.ts'
import {foes as cfg,environment} from './balance.ts'
import type {Affix} from './chapter.ts'
export type Brain={
 secondary?:Affix,barrier?:number,restoreAt?:number,focusId?:string,lockedUntil?:number,
 swingId?:string,exposed?:number,breaks?:number,guarding?:boolean
}
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
const recent=new WeakMap<Hero,{t:number,n:number}[]>()
const drains=new WeakMap<Mob,{t:number,n:number}[]>()
// The rolling windows are server-only and must survive a checkpoint.
export function histories(heroes:Hero[],mobs:Mob[]){
 return {heroes:heroes.map(h=>[h,recent.get(h)] as const),mobs:mobs.map(m=>[m,drains.get(m)] as const)}
}
export function restoreHistories(data:ReturnType<typeof histories>){
 for(const [h,events] of data.heroes)if(events)recent.set(h,events)
 for(const [m,events] of data.mobs)if(events)drains.set(m,events)
}
export const hasTrait=(m:Mob,t:Affix)=>m.affix===t||m.secondary===t
export const raging=(m:Mob)=>hasTrait(m,'狂暴')&&m.hp<=m.maxHp!*cfg.rageAt
export function speed(m:Mob){
 const bonus=(hasTrait(m,'迅捷')?cfg.swift:0)+(raging(m)?cfg.rageSpeed:0)+(m.crown===3?cfg.bossSpeed:0)
 return m.s*(1+Math.min(cfg.move,bonus)/100)
}
export function drain(m:Mob,t:number,lost:number){
 const history=(drains.get(m)||[]).filter(h=>t-h.t<environment.hz)
 const cap=m.maxHp!*cfg.drain/100
 const n=Math.max(0,Math.min(m.maxHp!-m.hp,lost*1.5,cap-history.reduce((s,h)=>s+h.n,0)))
 if(n)history.push({t,n})
 drains.set(m,history);m.hp+=n
}
export function credit(w:World,p:Hero,n:number){
 if(n<=0)return
 const list=recent.get(p)||[]
 while(list.length&&list[0].t<=w.ticks-cfg.memory)list.shift()
 if(list.at(-1)?.t===w.ticks)list.at(-1)!.n+=n
 else list.push({t:w.ticks,n})
 recent.set(p,list)
}
export function choose(w:World,m:Mob){
 const old=m.focusId&&w.people[m.focusId]
 if(m.charge||w.ticks<(m.lockedUntil||0))return old&&old.hp?old:undefined
 let best=-Infinity,id=''
 for(const [key,p] of Object.entries(w.people)){
  if(!p.hp)continue
  const score=m.taunt&&m.target===key?Infinity:
   (recent.get(p)||[]).reduce((s,h)=>s+(w.ticks-h.t<cfg.memory?h.n:0),0)-dist(m,p)*cfg.distanceWeight
  if(score>best){best=score;id=key}
 }
 if(id&&id!==m.focusId){m.focusId=id;m.lockedUntil=w.ticks+cfg.lock}
 return w.people[id]
}
export function destination(w:World,m:Mob,p:Hero,d:number):Point{
 if(m.kind==='bulwark'&&m.shielded){
  const ally=w.mobs.find(q=>q.hp>0&&(q.kind==='hex'||q.kind==='caller')&&dist(q,m)<cfg.guardRange)
  if(ally){
   const k=Math.min(1,cfg.escort/Math.max(1,dist(ally,p)))
   m.guarding=true
   return {x:ally.x+(p.x-ally.x)*k,y:ally.y+(p.y-ally.y)*k}
  }
 }
 if(d>100&&d<360&&m.uid&&m.uid%3&&(!m.kind||['ghoul','hound'].includes(m.kind))){
  const side=m.uid%3===1?1:-1,k=side*cfg.flank/d
  return {x:p.x-(p.y-m.y)*k,y:p.y+(p.x-m.x)*k}
 }
 return p
}
export function assist(w:World,m:Mob){
 if(m.hit||m.charge||w.ticks<(m.restoreAt||0))return
 const q=w.mobs.filter(q=>q!==m&&q.hp>0&&q.hp<q.maxHp!&&q.kind!=='boss'&&dist(q,m)<=cfg.restoreRange)
  .sort((a,b)=>a.hp/a.maxHp!-b.hp/b.maxHp!)[0]
 if(!q)return
 const n=Math.min(cfg.restore,q.maxHp!-q.hp)
 q.hp+=n;m.restoreAt=w.ticks+cfg.restoreCD
 w.effect(q,'heal',0,'').amount=n
}
export function endControl(m:Mob){
 m.immunity=(m.chain||0)>=cfg.control?cfg.fullProtection:cfg.protection
 m.ice=m.hit=m.chain=0
}
export function countdown(t:number){return (Math.ceil(t*10/environment.hz)/10).toFixed(1)+'s'}
