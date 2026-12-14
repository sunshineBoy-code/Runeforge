import {expedition as cfg} from './balance.ts'
export const titles={fight:'普通战斗',elite:'精英挑战',shop:'神秘商店',event:'鲜血祭坛',treasure:'宝藏密室',hidden:'隐秘宝库',camp:'篝火营地',boss:'堕落守门人'}
export type Kind=keyof typeof titles
export type Node={id:number,level:number,kind:Kind,room:number,extra:boolean,next:number[],variant:number}
export function nodeName(n:Node){return n.kind==='event'?['鲜血祭坛','符文祭坛','旅人遗赠'][n.variant]:titles[n.kind]}
export type Route={seed:string,nodes:Node[],trail:number[],battles:number,votes:Record<string,number>,lastTie:boolean,history:{from:number,to:number,tied:boolean,counts:number[]}[]}
export const fighting=(k:Kind)=>k==='fight'||k==='elite'||k==='boss'
export function current(r:Route){return r.nodes[r.trail[r.trail.length-1]]}
export const multiplier=(ordinal:number)=>1+Math.max(0,ordinal-1)*cfg.perFight/100
export function cleanSeed(raw:unknown){return typeof raw==='string'?raw.trim().slice(0,cfg.seedChars):''}
function random(seed:string){
 let hash=2166136261
 for(let i=0;i<seed.length;i++)hash=Math.imul(hash^seed.charCodeAt(i),16777619)
 return ()=>{hash=(hash+0x6d2b79f5)|0;let v=Math.imul(hash^(hash>>>15),1|hash)
 v^=v+Math.imul(v^(v>>>7),61|v);return ((v^(v>>>14))>>>0)/4294967296}
}
export function validate(nodes:Node[]){
 if(nodes.length<cfg.minNodes||nodes.length>cfg.maxNodes||nodes[0]?.kind!=='fight')throw Error('entry/size')
 let paths=0,visible=0,longest=0
 const seen=new Set<number>()
 function walk(id:number,depth:number,elite:number,rest:number,shops:number,secret:boolean){
  const n=nodes[id]
  if(!n||n.id!==id||n.level!==depth||depth>=cfg.maxSteps)throw Error('invalid edge')
  seen.add(id)
  const streak=n.kind==='elite'?elite+1:0
  if(streak>cfg.maxElite)throw Error('elite streak')
  longest=Math.max(longest,streak)
  if(n.kind==='boss'){
   if(n.next.length||depth+1<cfg.minSteps||rest<cfg.minCamp||shops<cfg.minShop)throw Error('missing guarantee')
   paths++;if(!secret)visible++
   return
  }
  if(!n.next.some(k=>nodes[k]?.kind!=='hidden'))throw Error('forced secret or dead end')
  for(const k of n.next)walk(k,depth+1,streak,rest+Number(n.kind==='camp'),shops+Number(n.kind==='shop'),secret||n.kind==='hidden')
 }
 walk(0,0,0,0,0,false)
 if(!visible||seen.size!==nodes.length)throw Error('unreachable')
 return {paths,visible,longest}
}
export function generate(seed:string):Route{
 const rng=random(seed),nodes:Node[]=[]
 const side:Kind[]=['event','treasure','hidden']
 const choice:Kind[]= [rng()<.5?'elite':'fight',rng()<.5?'event':'treasure']
 if(rng()<.5)choice.push(choice[1]==='event'?'treasure':'event')
 const early=rng()<.5
 const plan:[number,Kind[],boolean?][]=[
  [1,['fight']],[0,early?side:['shop']],[2,['fight','elite']],[0,early?['shop']:side],
  [2,choice,true],[3,[choice[0]!=='elite'&&rng()<.5?'elite':'fight']],[4,['elite','fight']],[0,['camp']],[5,['boss']]
 ]
 let prior:Node[]=[]
 plan.forEach(([room,kinds,optional],level)=>{
  for(let i=kinds.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[kinds[i],kinds[j]]=[kinds[j],kinds[i]]}
  const layer=kinds.map(kind=>{
   const n:Node={id:nodes.length,level,room,kind,extra:!!optional&&fighting(kind),next:[],variant:Math.floor(rng()*3)}
   nodes.push(n);return n
  })
  for(const from of prior){
   let links=layer
   if(layer.length>=3&&prior.length>1){
    const candidates=layer.filter(n=>n.kind!=='hidden'&&!n.extra)
    const skip=candidates[Math.floor(rng()*candidates.length)]
    if(prior.indexOf(from)===1)links=layer.filter(n=>n!==skip)
   }
   from.next=links.map(n=>n.id)
  }
  prior=layer
 })
 validate(nodes)
 return {seed,nodes,trail:[0],battles:1,votes:{},lastTie:false,history:[]}
}
export function ballot(r:Route,team:string[],who:string,from:number,to:number){
 if(!team.includes(who)||from!==current(r).id||!current(r).next.includes(to)||Number(Object.hasOwn(r.votes,who))>=cfg.votes)return false
 r.votes[who]=to;return true
}
export function resolveVote(r:Route,team:string[],draw:()=>number){
 const from=current(r)
 if(!team.length||!team.every(id=>from.next.includes(r.votes[id])))return
 const counts=from.next.map(k=>team.filter(id=>r.votes[id]===k).length)
 const tied=from.next.filter((_,i)=>counts[i]===Math.max(...counts))
 const to=tied.length===1?tied[0]:tied[Math.floor(draw()*tied.length)]
 r.lastTie=tied.length>1
 r.history.push({from:from.id,to,tied:r.lastTie,counts})
 r.votes={};r.trail.push(to)
 const n=current(r)
 if(fighting(n.kind))r.battles++
 return n
}
