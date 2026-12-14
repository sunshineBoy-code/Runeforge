import type {World,Hero} from './world.ts'
import {frostNames,slots,sets,labels} from './balance.ts'
import {runes} from './forge.ts'
import {jobs} from './roles.ts'
export const records={maxKillsPerTick:100,top:20,recent:10,hz:30,kill:50,damage:10000,heal:500,rescue:1,survive:180}
export function capture(w:World,p:Hero){
 return {act:w.act,room:w.room,stage:w.stage,mode:w.campaign?'campaign':w.room?'story':'endless',ticks:w.ticks,job:jobs[p.role].title,seed:w.firstSeed||w.route?.seed||'',battles:w.route?.battles||0,
 damage:Math.round(p.stats.damage),healed:Math.round(p.stats.healed),rescues:p.rescues,
 gear:p.worn.map((uid,i)=>{
  const item=p.locker.find(x=>x.uid===uid)
  return slots[i]+' · '+(item?(item.ice?frostNames[item.tier][item.slot]+' · ':'')+sets[item.set]+' T'+(item.tier+1)+' '+item.mods.map(k=>labels[k]).join('/'):'空')
 }),kit:p.kit.map((n,i)=>runes[i][n][0]+(p.bag.length?' T'+p.bag.slice(16*i+4*n,16*i+4*n+4).reduce((rank,x,k)=>x?k+1:rank,0):'')),bag:p.bag.slice()}
}
export type Summary=ReturnType<typeof capture>
export function eligible(r:Summary,result:string,kills:number,seconds:number){
 return !!r&&['story','campaign','endless'].includes(r.mode)&&['won','lost'].includes(result)&&
 (result!=='won'||(r.mode==='story'||r.mode==='campaign'&&r.act===2)&&r.battles>0&&r.room===5&&r.stage==='won')&&r.ticks>0&&Math.floor(r.ticks/records.hz)===seconds&&
 [r.ticks,kills,r.damage,r.healed,r.rescues,r.battles].every(x=>Number.isSafeInteger(x)&&x>=0)&&
 kills<=r.ticks*records.maxKillsPerTick&&r.rescues<=r.ticks&&Array.isArray(r.kit)&&r.kit.length===4&&Array.isArray(r.gear)&&r.gear.length===6
}
export function awards(b:any){
 return [['初破圣堂',b.wins,1],['百战之锋',b.kills,records.kill],['烈焰风暴',b.damage,records.damage],['生命之泉',b.healed,records.heal],['守望相助',b.rescues,records.rescue],['无尽行者',Math.floor(b.endless/records.hz),records.survive]] as const
}
