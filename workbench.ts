import {stats,directFactor} from './gear.ts'
import {inventory,grades,dyes,prices,best,ranks} from './economy.ts'
import {groups,runes,recipe,starters} from './forge.ts'
import type {Role} from './roles.ts'
import type {Hero} from './world.ts'
const panel=document.querySelector<HTMLDialogElement>('#workbench')!
const el=(id:string)=>document.getElementById(id)!
const drafts=new Map<Role,number[]>()
let kitListener:((raw:string)=>void)|undefined
export function onKitsSaved(fn:(raw:string)=>void){kitListener=fn}
export function exportKits(){return JSON.stringify(Object.fromEntries(drafts))}
export function importKits(raw:string){
 try{
  const parsed=JSON.parse(raw)
  if(!parsed||typeof parsed!=='object')return
  drafts.clear()
  for(const [k,v] of Object.entries(parsed)){
   if(k in starters&&Array.isArray(v)&&v.length===4&&v.every(n=>Number.isInteger(n)&&n>=0&&n<4)){
    drafts.set(k as Role,v.slice())
   }
  }
 }catch{}
}
export function saved(role:Role){return drafts.get(role)?.slice()||starters[role].slice()}
export function clearDrafts(){drafts.clear()}
export function showSpell(p:Hero){
 const s=recipe(p.role,p.kit,p.bag)
 el('formula').textContent=s.name+' · '+runes[3][p.kit[3]][0]
 el('charge').textContent=p.spellCD?(p.spellCD/30).toFixed(1)+' 秒':p.mp<s.cost?'魔力不足':s.cost+' 魔力'
 el('charge').style.color=p.spellCD?'#bcb4a4':p.mp<s.cost?'#ff997d':'#98deff'
 el('window').textContent=p.echo?'空格引爆 '+(p.echo/30).toFixed(1)+' 秒':''
}
export const bench=panel
export function assemble(role:Role,p:Hero|undefined,story:boolean,apply:(kit:number[],ack:(ok:boolean)=>void)=>void){
 let draft=(p?.kit||(story?starters[role]:saved(role))).slice()
 let bag=p?.bag||inventory(draft,story).bag
 const buttons:HTMLButtonElement[][]=[]
 const confirm=el('inscribe') as HTMLButtonElement
 function refresh(){
  const s=recipe(role,draft,bag,p?stats(p).cdr:0)
  if(p)s.damage=Number((s.damage*directFactor(p,draft[0]===0||draft[2]===0,draft[0]===1||draft[2]===1)).toFixed(2))
  el('design').textContent=s.name
  el('values').textContent='直击 '+s.damage+(draft[1]===0?' × 3':'')+'　·　魔力 '+s.cost+'　·　冷却 '+(s.cd/30).toFixed(2)+' 秒'+(s.affinity?'　·　含职业亲和 +8%':'')
  buttons.forEach((row,i)=>{
   row.forEach((b,j)=>{
    b.setAttribute('aria-pressed',String(draft[i]===j))
    if(!story)return
    const id=i*4+j,t=best(bag,id)
    b.disabled=t<0
    b.style.color=dyes[t]||'#9d9389'
    b.innerHTML=runes[i][j][0]+(i===0&&starters[role][0]===j?' ✦':'')+'<small>'+(t<0?'未获得':grades[t]+' ×'+bag[id*4+t])+'</small>'
    b.title=runes[i][j][1]+' · '+grades.map((g,k)=>g+' ×'+bag[id*4+k]).join(' / ')
   })
   el('detail'+i).textContent=(i===2?'首次命中时，':'')+runes[i][draft[i]][1]+(i===3?'，范围伤害 '+s.pulse+'，最多 4 个目标':'')
  })
  if(story){
   const [a,b,c,d]=ranks(bag,draft)
   const bonuses=[a&&'直击 +'+a*3+'%',b&&'冷却 −'+(b*.1).toFixed(1)+' 秒',c&&'耗魔 −'+c,d&&'爆炸半径 +'+d*8].filter(Boolean)
   el('rules').textContent=p?['自动采用最高品质',...bonuses,'品质总级 '+(a+b+c+d),'满 6 级引爆回 4 魔力'+(s.refund?'（已生效）':'')].join(' · '):'第一章从职业套装开始，掉落自动入袋。无尽试炼可自由拼装。'
  }
 }
 el('matrices').replaceChildren()
 groups.forEach((name,i)=>{
  const row=document.createElement('section')
  row.innerHTML='<strong>'+name+'</strong>'
  buttons.push(runes[i].map(([label],j)=>{
   const b=document.createElement('button')
   b.textContent=label+(i===0&&starters[role][0]===j?' ✦':'')
   b.onclick=()=>{draft[i]=j;refresh()}
   row.append(b);return b
  }))
  const desc=document.createElement('small')
  desc.id='detail'+i;row.append(desc);el('matrices').append(row)
 })
 el('rules').textContent=(p?'换装保留冷却，战斗不会暂停。':'仅本局生效，重新开局重置。')+'每次施法最多引爆一次。'
 el('defaultKit').onclick=()=>{draft=starters[role].slice();refresh()}
 confirm.disabled=false
 confirm.onclick=()=>{
  confirm.disabled=true
  const kit=draft.slice()
  apply(kit,ok=>{
   confirm.disabled=false
   if(!ok){el('rules').textContent='当前无法换装，请稍后重试。';return}
   if(!story&&!p){drafts.set(role,kit);kitListener?.(exportKits())}
   panel.close()
  })
 }
 sync=(hero)=>{
  bag=hero.bag;refresh();shop(hero)
 }
 el('bazaar').hidden=true
 if(p)shop(p)
 refresh();panel.showModal();panel.scrollTop=0
}
type Send=(action:string,i:number)=>void
let send:Send,signature='',sync:(p:Hero)=>void
export function runeLabel(code:number){
 return grades[code%4]+' '+runes[Math.floor(code/16)][Math.floor(code/4)%4][0]
}
function tile(code:number,caption:string,action:string,i:number,disabled=false){
 const b=document.createElement('button')
 b.disabled=disabled
 if(code<0){b.textContent='已售出';return b}
 const g=Math.floor(code/16),id=Math.floor(code/4)%4
 b.title=runes[g][id][1]
 b.innerHTML='<strong style="color:'+dyes[code%4]+'">'+runeLabel(code)+'</strong><small>'+groups[g]+' · '+caption+'</small>'
 b.onclick=()=>send(action,i)
 return b
}
function shop(p:Hero){
 const box=el('bazaar')
 box.hidden=!p.stock.length||p.ready
 if(box.hidden)return
 box.innerHTML='<div>符文商店　◆ '+p.coins+' 金币<button id="reroll">刷新 · 2 金币（余 '+(2-p.rerolls)+' 次）</button></div><div id="shelf"></div><div id="merges"></div>'
 const roll=el('reroll') as HTMLButtonElement
 roll.disabled=p.rerolls>=2||p.coins<2
 roll.onclick=()=>send('refresh',0)
 p.stock.forEach((code,i)=>{
  const price=prices[code%4]
  el('shelf').append(tile(code,price+' 金币','buy',i,code<0||p.coins<price))
 })
 el('merges').textContent='同名同品质三合一　·　普通 0 / 稀有 1 / 史诗 2 / 传说 3'
 p.bag.forEach((n,i)=>{
  if(n>=3&&i%4<3)el('merges').append(tile(i,'合成'+grades[i%4+1],'merge',i))
 })
}
export function updateMarket(w:import('./world.ts').World,p:Hero,emit:Send){
 send=emit
 const key=[w.stage,w.room,p.ready,p.found,p.coins,p.rerolls,p.stock,p.gifts,p.bag].join('|')
 if(signature===key)return
 signature=key
 if(panel.open&&sync)sync(p)
 const gifts=el('gifts')
 gifts.hidden=w.stage!=='pick'||p.ready
 if(gifts.hidden)return
 gifts.replaceChildren()
 gifts.textContent=p.gifts.length?'免费选一枚 · 未选默认首枚':'已领取 '+runeLabel(p.taken)+'　·　按 B 查看背包'
 p.gifts.forEach((code,i)=>gifts.append(tile(code,best(p.bag,Math.floor(code/4))<0?'新符文':'领取','gift',i)))
}
