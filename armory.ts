import {iceCfg,iceJobs,iceRunes,frostNames,frostLegend,labels,legends,limits,perks,resale,sets,slots,stats,values,qTime,evadeTime,type Item,type Stat} from './gear.ts'
import {dyes,grades} from './economy.ts'
import {recipe} from './forge.ts'
import {jobs} from './roles.ts'
import type {Hero,World} from './world.ts'
const el=(id:string)=>document.getElementById(id)!
export const armory=el('armory') as HTMLDialogElement
el('gearClose').onclick=()=>armory.close()
let selected=0,last='',focusItem:(id:number)=>void
type Send=(action:string,uid:number,revision:number)=>void
const unit=(k:Stat)=>k==='hp'||k==='mana'?'':'%'
const title=(x:Item)=>x.ice?frostNames[x.tier][x.slot]:x.tier===3?legends[x.slot][0]:sets[x.set]
function line(x:Item){
 return (x.ice?'寒冷抵抗 +5% · '+(x.tier===1?'冰伤 +8% · 回蓝 +5% · ':x.tier===2?'职业强化 · ':''):'')+x.mods.map(k=>labels[k]+' +'+values[k][x.tier]+unit(k)).join(' · ')
}
function entry(x:Item){
 const b=document.createElement('button')
 b.dataset.uid=String(x.uid)
 b.setAttribute('aria-pressed',String(x.uid===selected))
 b.style.setProperty('--rarity',dyes[x.tier])
 b.innerHTML='<small>'+(x.fresh?'新 · ':'')+(x.locked?'锁 · ':'')+slots[x.slot]+'　'+grades[x.tier]+'</small><strong>'+title(x)+'</strong>'
 b.title=line(x)
 b.onclick=()=>focusItem(x.uid)
 return b
}
function text(id:string,msg:string){if(el(id).textContent!==msg)el(id).textContent=msg}
export function openGear(w:World,p:Hero,send:Send){
 last='';selected=p.locker.at(-1)?.uid||0
 armory.showModal();armory.scrollTop=0
 renderGear(w,p,send)
}
export function renderGear(w:World,p:Hero,send:Send){
 text('equipment','C　装备与属性　'+p.locker.length)
 if(!armory.open)return
 const s=stats(p,w.people)
 text('purse','◆ '+p.coins+' 金币　·　本局装备 '+p.locker.length)
 const e=recipe(p.role,p.kit,p.bag,s.cdr)
 const time=(base:number,n:number)=>(n/30).toFixed(2)+' 秒（−'+(Math.round((base-n)*1000/base)/10)+'%）'
 text('timings','下次施放　Q '+time(jobs[p.role].cd*30,qTime(p,s))+'　E '+time(e.base,e.cd)+'　闪避 '+time(60,evadeTime(p,s))+(p.skill?'　当前 Q 剩余 '+(p.skill/30).toFixed(1)+' 秒':''))
 text('record','总伤害 '+Math.round(p.stats.damage)+'　其中装备追加 '+Math.round(p.gearDamage)+'　暴击 '+p.criticalHits+' 次　传说触发 '+p.legendHits+' 次　治疗 '+Math.round(p.stats.healed)+'　防护 '+Math.round(p.stats.blocked)+'　击杀 '+p.kills)
 text('gearTip',(w.stage==='fight'?'战斗继续中，按 C 或 Esc 关闭。':'确认强化前可调整装备。')+'仅本人可用，重开清空。出售不可撤销。'+(!w.room?' 无尽模式持有 '+limits.endlessSlots+' 件后暂停掉落。':''))
 text('purse','◆ '+p.coins+' 金币　·　寒冷抵抗 '+s.resist+'% / '+limits.resist+'%　护盾 '+Math.ceil(p.ward)+' / '+Math.floor(p.maxHp*limits.totalWard/100))
 const key=[p.revision,selected,s.move,p.maxHp,p.maxMp,p.coins,p.ready,p.cards].join('/')
 if(last===key)return
 last=key
 focusItem=id=>{selected=id;renderGear(w,p,send)}
 const capped=['crit','cdr','move','armor'] as const
 el('readout').innerHTML=capped.map(k=>'<div data-stat="'+k+'"><small>'+(k==='cdr'?'通用冷却缩减':labels[k])+'</small><b>'+s[k]+'%</b><small>上限 '+limits[k]+'%</small></div>').join('')+
 '<div><small>最大生命 / 魔力</small><b>'+p.maxHp+' / '+p.maxMp+'</b><small>直击 +'+s.power+'% · 治疗 +'+s.heal+'%</small></div>'
 const equipped=el('outfit'),pack=el('pack')
 equipped.replaceChildren();pack.replaceChildren()
 const free=p.locker.filter(x=>!p.worn.includes(x.uid)).reverse()
 text('bagTitle','个人背包　'+free.length)
 slots.forEach((name,i)=>{
  const x=p.locker.find(x=>x.uid===p.worn[i])
  if(x)equipped.append(entry(x))
  else{const div=document.createElement('div');div.textContent=name+' · 空';equipped.append(div)}
 })
 for(const x of free)pack.append(entry(x))
 if(!free.length)pack.textContent='暂无备用装备'
 const x=p.locker.find(x=>x.uid===selected)||free[0]||p.locker[0]
 if(x)selected=x.uid
 const card=el('inspect')
 card.replaceChildren()
 if(!x)card.textContent='击败第一名非召唤普通敌人即可获得个人装备。'
 else{
  const on=p.worn[x.slot]===x.uid,old=p.locker.find(y=>y.uid===p.worn[x.slot])
  const next=p.worn.slice();next[x.slot]=on?0:x.uid
  const after=stats(p,w.people,next)
  const diffs=(Object.keys(labels) as Stat[]).filter(k=>after[k]!==s[k]).map(k=>{
   const d=after[k]-s[k];return labels[k]+' '+(d>0?'+':'')+d+unit(k)
  })
  for(const k of ['resist','regen','icePower'] as const)if(after[k]!==s[k])diffs.push(({resist:'寒冷抵抗',regen:'回蓝',icePower:'冰伤'})[k]+' '+s[k]+'% → '+after[k]+'%')
  sets.forEach((v,i)=>{if(s.count[i]!==after.count[i])diffs.push(v+' '+s.count[i]+' → '+after.count[i]+' 件')})
  if(s.epic!==after.epic)diffs.push((after.epic?'激活 ':'失去 ')+iceJobs[p.role])
  card.innerHTML='<small>'+grades[x.tier]+' · '+slots[x.slot]+' · '+sets[x.set]+'</small><h3 style="color:'+dyes[x.tier]+'">'+title(x)+'</h3><div>物品词条　'+line(x)+'</div>'+
   (x.tier===3?'<p>✦ '+(x.ice?frostLegend[x.slot]:legends[x.slot][1])+'</p>':'')+
   (old&&!on?'<p>当前　'+title(old)+' · '+line(old)+'</p>':'')+
   '<p>'+(on?'卸下':'穿戴')+'后变化　'+(diffs.join(' / ')||'数值不变')+'</p>'
  function button(action:string,name:string){
   const b=document.createElement('button')
   b.dataset.action=action;b.textContent=name
   b.onclick=()=>{b.disabled=true;send(action,x!.uid,p.revision)}
   card.append(b)
  }
  button(on?'remove':'wear',on?'卸下':old?'替换':'穿戴')
  button('lock',x.locked?'解锁':'锁定')
  if(!on&&!x.locked)button('sell','出售 · '+resale[x.tier]+' 金币')
 }
 if(p.gems?.length){
  const summary=document.createElement('p')
  summary.textContent='冰霜构筑　冰伤 +'+s.icePower+'% · 回蓝 +'+s.regen+'% '+(s.epic?iceJobs[p.role]:'')+' '+frostLegend.filter((_,i)=>s.relic[i]).join(' · ')+'　副符文 '+p.socketed.length+'/'+iceCfg.slots
  card.append(summary)
  for(const i of p.gems){
   const b=document.createElement('button'),on=p.socketed.includes(i)
   b.textContent=(on?'✓ ':'')+iceRunes[i];b.disabled=!on&&p.socketed.length>=iceCfg.slots
   b.setAttribute('aria-pressed',String(on));b.onclick=()=>send('socket',i,p.revision)
   card.append(b)
  }
 }
 el('sets').innerHTML=sets.map((name,i)=>'<div><strong>'+name+'　'+s.count[i]+' 件</strong>'+perks[i].map((v,j)=>'<small class="'+(s.count[i]>=2+j*2?'lit':'')+'">'+(j?4:2)+' 件　'+v+'</small>').join('')+'</div>').join('')
}
