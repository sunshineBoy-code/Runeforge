import type {Hero,Point,World} from './world.ts'
import {squad as cfg} from './balance.ts'
import {cancel} from './feel.ts'
import {obstacles} from './layout.ts'

export type Absent=Pick<Hero,'slot'|'role'> & {seconds:number}
const stored=new WeakMap<World,Record<string,Hero>>()
export function parked(w:World){
 let team=stored.get(w)
 if(!team){team={};stored.set(w,team)}
 return team
}
export function combined(w:World){return {...parked(w),...w.people}}
export function resetAid(p:Hero){
 p.saving='';p.aidTicks=0
}
export function stopAid(w:World,id:string){
 for(const [key,p] of Object.entries(w.people))if(key===id||p.saving===id)resetAid(p)
}
export function available(w:World,p:Hero,q:Hero){
 if(!p.hp||p.chill||p.dash||q.hp||q.revived>=cfg.revives||w.stage!=='fight')return false
 const x=q.x-p.x,y=q.y-p.y,d=x*x+y*y
 if(d>cfg.rescueRange**2)return false
 return !obstacles(w).some(o=>{
  const t=Math.min(1,Math.max(0,((o.x-p.x)*x+(o.y-p.y)*y)/(d||1)))
  return Math.hypot(p.x+t*x-o.x,p.y+t*y-o.y)<o.r
 })
}
export function closest(w:World,p:Hero){
 return Object.entries(w.people).filter(([id,q])=>available(w,p,q)&&
  !Object.values(w.people).some(h=>h!==p&&h.saving===id))
 .sort(([,a],[,b])=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0]
}
export function rescue(w:World,p:Hero,on:boolean){
 if(!on){resetAid(p);return}
 if(p.saving||busy(p))return
 const pair=closest(w,p)
 if(!pair)return
 p.saving=pair[0];p.aidTicks=0;p.aidHp=p.hp
 p.vx=p.vy=p.speed=0
}
function busy(p:Hero){
 const i=p.input
 return !!(i.x||i.y||i.cast||i.roll||p.tap||p.buffer||p.request||p.spellAim!==null)
}
export function signal(w:World,p:Hero,at:Point){
 if(!p.hp||w.stage!=='fight'||w.ticks<p.nextPing||!Number.isFinite(at?.x)||!Number.isFinite(at?.y))return
 p.ping={x:Math.max(35,Math.min(1765,at.x)),y:Math.max(35,Math.min(1265,at.y)),until:w.ticks+cfg.signalTicks}
 p.nextPing=w.ticks+cfg.signalCooldown
}
export function updateAid(w:World){
 for(const p of Object.values(w.people)){
  if(p.ping&&p.ping.until<=w.ticks)p.ping=undefined
  if(!p.hp){cancel(p);resetAid(p);continue}
  if(!p.saving)continue
  const q=w.people[p.saving]
  if(!q||busy(p)||p.hp<p.aidHp||!available(w,p,q)){resetAid(p);continue}
  p.aidHp=p.hp
  if(++p.aidTicks<cfg.rescueTicks)continue
  cancel(q);q.revived++;p.rescues++
  q.hp=Math.ceil(q.maxHp*cfg.lifePercent/100)
  q.inv=Math.max(q.inv,cfg.invincible)
  q.chill=q.hurt=q.dash=q.speed=q.vx=q.vy=0
  w.effect(q,'heal',0,p.saving).amount=q.hp
  resetAid(p)
 }
}
