import {combined} from './party.ts'
import {expedition as cfg} from './balance.ts'
import {current,ballot,resolveVote,fighting,type Node} from './route.ts'
import type {World,Hero} from './world.ts'
import {advance} from './chapter.ts'
import {winterLoot,createItem,stats,slots} from './gear.ts'
import {grades} from './economy.ts'
import {runes} from './forge.ts'
export function beginVote(w:World){
 w.stage='route'
 for(const p of Object.values(combined(w))){p.ready=false;p.stopResult='';p.orders=[]}
}
export function vote(w:World,id:string,from:number,to:number){
 return !!w.route&&w.stage==='route'&&ballot(w.route,Object.keys(w.people),id,from,to)
}
export function progress(w:World){
 const r=w.route,team=Object.keys(w.people)
 if(!r||!team.length)return
 if(w.stage==='visit'){
  if(team.every(id=>w.people[id].ready))beginVote(w)
  return
 }
 if(w.stage!=='route')return
 const n=resolveVote(r,team,Math.random)
 if(!n)return
 if(fighting(n.kind)){advance(w,n.room);return}
 w.stage='visit'
 for(const p of Object.values(combined(w))){
  p.ready=false;p.stopResult='';p.orders=[]
  if(!p.hp)p.hp=Math.ceil(p.maxHp*cfg.revive/100)
 }
}
export const eventCost=(hp:number,i:number)=>Math.min(Math.max(0,Math.floor(hp)-cfg.healthFloor),Math.ceil(hp*cfg.sacrifice[i]/100))
export function upgradeTarget(p:Hero){
 return p.locker.filter(x=>p.worn.includes(x.uid)&&x.tier<grades.length-1).sort((a,b)=>a.tier-b.tier||a.slot-b.slot)[0]
}
export function visitOptions(n:Node,p:Hero){
 const x=upgradeTarget(p)
 switch(n.kind){
 case 'camp':return ['恢复 '+cfg.campHeal+'% 最大生命',x?'强化'+slots[x.slot]+'至'+grades[x.tier+1]:'没有可强化的已穿戴装备','离开']
 case 'shop':return ['稀有装备 · '+cfg.shopItem+' 金币','稀有符文 · '+cfg.shopRune+' 金币','恢复 '+cfg.potionHeal+' 生命 · '+cfg.shopPotion+' 金币','离开商店']
 case 'treasure':return ['领取稀有装备','领取 '+cfg.treasureGold+' 金币']
 case 'hidden':return ['领取史诗装备','领取史诗符文和 '+cfg.secretGold+' 金币']
 case 'event':if(n.variant===2)return ['收下 '+cfg.eventCoins+' 金币','收下稀有符文','安全离开']
  if(n.variant===1)return ['献祭 '+eventCost(p.hp,0)+' 生命 · 史诗符文','献祭 '+eventCost(p.hp,1)+' 生命 · '+cfg.jackpot+'% 获传说，否则史诗','安全离开']
  return ['献祭 '+eventCost(p.hp,0)+' 生命 · 史诗装备','献祭 '+eventCost(p.hp,1)+' 生命 · '+cfg.jackpot+'% 获传说，否则史诗','安全离开']
 default:return []
 }
}
export function available(n:Node,p:Hero,i:number){
 if(p.ready||!Number.isInteger(i)||!visitOptions(n,p)[i])return false
 if(n.kind==='shop'&&i<3)return p.orders.filter(k=>k===i).length<cfg.perProduct&&p.coins>=[cfg.shopItem,cfg.shopRune,cfg.shopPotion][i]&&(i!==2||p.hp<p.maxHp)
 if(n.kind==='camp'&&i===1)return !!upgradeTarget(p)
 if(n.kind==='event'&&n.variant!==2&&i!==2)return eventCost(p.hp,i)>0
 return true
}
export function visit(w:World,p:Hero,from:number,i:number){
 if(!w.route||w.stage!=='visit')return false
 const n=current(w.route)
 if(n.id!==from||!available(n,p,i))return false
 function gear(tier:number){
  const x=createItem(p.role,++w.seq,tier)
  if(w.act===2)winterLoot(p,x)
  p.locker.push(x);p.revision++;p.lootCount++
  return grades[tier]+slots[x.slot]
 }
 function rune(tier:number){
  const g=Math.floor(Math.random()*runes.length),k=Math.floor(Math.random()*runes[g].length)
  const code=16*g+4*k+tier;p.bag[code]++;p.found++;p.lastRune=code
  return grades[tier]+runes[g][k][0]
 }
 const heal=(amt:number)=>{const old=p.hp;p.hp=Math.min(p.maxHp,p.hp+amt);return '恢复 '+Math.round(p.hp-old)+' 生命'}
 let result='安全离开'
 if(n.kind==='shop'&&i<3){
  p.coins-=[cfg.shopItem,cfg.shopRune,cfg.shopPotion][i];p.orders.push(i)
  p.stopResult=i===0?gear(1):i===1?rune(1):heal(cfg.potionHeal);p.receipt=p.stopResult
  return true
 }
 if(n.kind==='camp'){
  if(i===0)result=heal(Math.ceil(p.maxHp*cfg.campHeal/100))
  if(i===1){
   const x=upgradeTarget(p)!,before=stats(p)
   x.tier++;if(x.ice&&x.tier>=2)x.locked=true;const pool=createItem(p.role,x.uid,x.tier,x.slot).mods
   x.mods.push(pool.find(k=>!x.mods.includes(k))!);p.revision++
   const after=stats(p);p.maxHp+=after.hp-before.hp;p.maxMp+=after.mana-before.mana
   p.hp=Math.min(p.hp,p.maxHp);p.mp=Math.min(p.mp,p.maxMp)
   result=slots[x.slot]+'升至'+grades[x.tier]
  }
 }
 if(n.kind==='event'&&n.variant!==2&&i!==2){
  const cost=eventCost(p.hp,i)
  p.hp=Math.max(cfg.healthFloor,p.hp-cost)
  const tier=i===1&&Math.random()*100<cfg.jackpot?3:2
  result='消耗 '+cost+' 生命，获得'+(n.variant===1?rune(tier):gear(tier))
 }
 if(n.kind==='event'&&n.variant===2&&i!==2){
  if(i===0){p.coins+=cfg.eventCoins;result='获得 '+cfg.eventCoins+' 金币'}
  else result=rune(1)
 }
 if(n.kind==='treasure'){
  if(i===0)result=gear(1)
  else{p.coins+=cfg.treasureGold;result='获得 '+cfg.treasureGold+' 金币'}
 }
 if(n.kind==='hidden'){
  if(i===0)result=gear(2)
  else{p.coins+=cfg.secretGold;result=rune(2)+'和 '+cfg.secretGold+' 金币'}
 }
 p.ready=true;p.stopResult=result;p.receipt=result
 return true
}
