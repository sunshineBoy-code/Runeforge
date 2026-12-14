import {winter,regions} from './winter.ts'
import {biomes} from './terrain.ts'
import type {World} from './world.ts'
import {nodeName,current,multiplier,fighting,type Route,type Node} from './route.ts'
import {visitOptions,available} from './travel.ts'
import {expedition as cfg} from './balance.ts'
const el=(k:string)=>document.getElementById(k)!
export const atlas=el('atlas') as HTMLDialogElement
const glyph={fight:'Ⅰ',elite:'Ⅱ',shop:'金',event:'祭',treasure:'宝',hidden:'◇',camp:'火',boss:'王'}
const note={fight:'击败敌人，收集战利品',elite:'迎战墓卫，必掉装备和高阶符文',shop:'个人商店，每项限购一次',event:'可献祭生命，也可安全离开',treasure:'稀有装备或金币',hidden:'史诗装备或符文与金币',camp:'免费恢复或强化已穿戴装备',boss:'击败守门人，完成本局'}
function map(r:Route,ice:boolean){
 const active=current(r),nodes=r.nodes,last=nodes.at(-1)!.level
 function pos(n:Node){
  const layer=nodes.filter(k=>k.level===n.level)
  return [50+800*n.level/last,117+(layer.indexOf(n)-(layer.length-1)/2)*78]
 }
 let edges='',dots=''
 for(const node of nodes){
  const [x,y]=pos(node)
  const next=active.next.includes(node.id),past=r.trail.includes(node.id)
  for(const id of node.next){
   const [a,b]=pos(nodes[id])
   edges+='<path class="'+(past&&r.trail.includes(id)?'passed':node===active?'ahead':'')+'" d="M'+x+' '+y+' C'+(x+47)+' '+y+' '+(a-47)+' '+b+' '+a+' '+b+'"/>'
  }
  const hidden=node.kind==='hidden'&&!next&&!past
  dots+='<g transform="translate('+x+','+y+')" class="'+(node===active?'here':past?'passed':next?'ahead':node.level<active.level?'missed':'future')+'"><circle r="19"/><text y="5">'+(hidden?'?':glyph[node.kind])+'</text><text y="37">'+(hidden?'未知':ice&&node.kind==='boss'?'霜骨君王':nodeName(node))+'</text></g>'
 }
 el('road').innerHTML='<svg viewBox="0 0 900 242" role="img" aria-label="地牢路线，金色为已走路线，蓝色为下一步">'+edges+dots+'</svg>'
}
let key=''
export function chart(w:World,id:string,emit:(action:string,from:number,i:number)=>void,preview=false){
 const r=w.route
 if(!r)return
 const p=w.people[id],team=Object.keys(w.people),n=current(r),choosing=w.stage==='route'
 const signature=[r.seed,n.id,w.stage,team,JSON.stringify(r.votes),p.orders,p.coins,p.revision,p.ready,p.stopResult,team.map(k=>w.people[k].ready)].join('|')
 if(!atlas.open){key='';atlas.showModal();atlas.scrollTop=0}
 if(key===signature)return
 key=signature
 el('atlasClose').hidden=!preview
 el('atlasExit').hidden=preview
 atlas.querySelector('header span')!.textContent=(w.act===2?'霜骨深渊':'灰烬圣堂')+'　/　远征路线'
 el('seedValue').textContent=w.firstSeed||r.seed
 el('atlasTitle').textContent=preview?w.act===2?'霜骨深渊':'灰烬圣堂':choosing?'选择下一站':nodeName(n)
 el('progress').textContent='第 '+r.trail.length+' / '+(r.nodes.at(-1)!.level+1)+' 站　·　已进入 '+r.battles+' 场战斗　·　怪物生命 ×'+(multiplier(r.battles)*(w.act===2?winter.hp:1)).toFixed(2)
 map(r,w.act===2)
 const group=el('routeChoices');group.replaceChildren()
 const button=(name:string,detail:string,index:number,disabled:boolean,selected=false)=>{
  const b=document.createElement('button')
  b.innerHTML='<strong></strong><small></small>'
  b.firstElementChild!.textContent=name;b.lastElementChild!.textContent=detail
  b.disabled=disabled;b.dataset.index=''+index;b.setAttribute('aria-pressed',String(selected))
  b.onclick=()=>emit(choosing?'vote':'visit',n.id,index)
  group.append(b)
 }
 const status=el('routeNote')
 if(preview)status.textContent='金色标记当前路线，蓝色标记下一站。战斗不会暂停。'
 else if(choosing){
  const voted=team.filter(k=>r.votes[k]!==undefined).length
  status.textContent=(r.votes[id]===undefined?'每人 '+cfg.votes+' 票，平票由服务端随机决定。':'已投票，等待队友。')+'　'+voted+' / '+team.length+(p.receipt?'　·　上站 '+p.receipt:'')
  for(const i of n.next){
   const q=r.nodes[i],count=team.filter(k=>r.votes[k]===i).length
   button((fighting(q.kind)?(w.act===2?regions[q.room-1]:biomes[q.extra?4:q.room===5?5:q.room-1])+' · ':'')+(w.act===2&&q.kind==='boss'?'霜骨君王':nodeName(q))+'　'+count+' 票',(q.kind==='event'&&q.variant===2?'无偿领取旅人遗赠':q.kind==='boss'&&w.campaign?w.act===2?'击败霜骨君王，完成双章远征':'击败守门人，携带构筑进入霜骨深渊':note[q.kind])+(fighting(q.kind)?' · ×'+(multiplier(r.battles+1)*(w.act===2?winter.hp:1)).toFixed(2):'')+(q.extra?' · 额外战，无选牌':''),i,r.votes[id]!==undefined,r.votes[id]===i)
  }
 }else{
  status.textContent='生命 '+Math.ceil(p.hp)+' / '+p.maxHp+'　·　'+p.coins+' 金币　·　'+(p.stopResult||(n.kind==='event'&&n.variant===2?'任选一项遗赠':note[n.kind]))+(p.ready?'　等待队友 '+team.filter(k=>w.people[k].ready).length+'/'+team.length:'')
  if(!p.ready)visitOptions(n,p).forEach((label,i)=>button(label,p.orders.includes(i)?'已购买':available(n,p,i)?'点击确认':'当前不可用',i,!available(n,p,i)))
 }
 el('tieNote').textContent=r.lastTie?'上次平票抽签选中「'+nodeName(n)+'」':''
}
atlas.oncancel=e=>{if(el('atlasClose').hidden)e.preventDefault()}
el('atlasClose').onclick=()=>atlas.close()
el('seedValue').onclick=async()=>{
 try{await navigator.clipboard.writeText(el('seedValue').textContent||'');el('tieNote').textContent='已复制地图种子'}catch{el('tieNote').textContent='请手动复制上方种子'}
}
