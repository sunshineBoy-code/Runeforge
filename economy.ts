import type {Hero,World,Mob} from './world.ts'
export const grades=['普通','稀有','史诗','传说']
export const prices=[4,8,14,22]
export const dyes=['#e1d4b9','#80cdff','#daa0ff','#ffbe59']
// Each rune owns four consecutive inventory bins, in ascending quality.
export function inventory(kit:number[],story:boolean){
 const bag:number[]=story?Array(64).fill(0):[]
 if(story)kit.forEach((n,i)=>bag[16*i+4*n]=1)
 return {bag,stock:[] as number[],taken:-1,gifts:[] as number[],rerolls:0,found:0,lastRune:-1,prize:-1,blessing:-1}
}
export function best(bag:number[],id:number){
 if(!bag.length)return 0
 for(let t=3;t>=0;t--)if(bag[id*4+t])return t
 return -1
}
export function ranks(bag:number[],kit:number[]){
 return kit.map((v,i)=>best(bag,i*4+v))
}
const random=(n:number)=>Math.floor(Math.random()*n)
function unique(pool:number[],count:number){
 const out:number[]=[]
 while(pool.length&&out.length<count)out.push(pool.splice(random(pool.length),1)[0])
 return out
}
const ids=()=>Array.from({length:16},(_,i)=>i)
function grant(p:Hero,code:number){
 p.bag[code]++;p.lastRune=code;p.found++
}
export function lootRune(w:World,m:Mob){
 if(m.minion||!w.room)return
 const team=Object.values(w.people)
 const chance=.13*[0,1,.65,.52,.41][team.length]
 for(const p of team){
  if(!p.bag.length)continue
  if(m.kind==='boss'){
   p.prize=random(16)*4+3;grant(p,p.prize);continue
  }
  const elite=m.kind==='elite'
  if(!elite&&Math.random()>=chance)continue
  const r=Math.random()
  const tier=elite?(r<.05?3:r<.33?2:1):(r<.015?2:r<.16?1:0)
  grant(p,random(16)*4+tier)
 }
}
export function bless(p:Hero){
 if(!p.bag.length||p.blessing>=0)return
 const id=p.kit.map((v,i)=>i*4+v).sort((a,b)=>best(p.bag,a)-best(p.bag,b))[0]
 p.blessing=id*4+Math.min(3,Math.max(2,best(p.bag,id)+1))
 grant(p,p.blessing)
}
function stock(p:Hero,room:number){
 const focus=unique(ids().filter(id=>p.bag[id*4]===2||p.bag[id*4+1]===2),1)[0]
 const list=unique(ids().filter(id=>id!==focus),focus===undefined?3:2)
 p.stock=list.map((id,i)=>4*id+(i===0?0:room>=3&&Math.random()<.08?3:room>=2&&Math.random()<.26?2:1))
 if(focus!==undefined)p.stock.push(focus*4+Number(p.bag[focus*4]!==2))
}
export function market(p:Hero,room:number){
 const missing=unique(ids().filter(id=>best(p.bag,id)<0),1)
 p.gifts=[...missing,...unique(ids().filter(id=>!missing.includes(id)),3-missing.length)]
  .map((id,i)=>4*id+(room===4&&i===2?2:room>=3||i===1?1:0))
 stock(p,room)
}
export function trade(w:World,p:Hero,room:number,action:string,i:number,revision:number){
 if(!room||room!==w.room||w.stage!=='pick'||p.ready||!p.bag.length||!Number.isInteger(i)||revision!==p.rerolls)return false
 if(action==='gift'&&p.gifts[i]!==undefined){
  p.taken=p.gifts[i];grant(p,p.taken);p.gifts=[];return true
 }
 if(action==='buy'&&p.stock[i]>=0){
  const code=p.stock[i],cost=prices[code%4]
  if(p.coins<cost)return false
  p.coins-=cost;grant(p,code);p.stock[i]=-1;return true
 }
 if(action==='refresh'&&p.rerolls<2&&p.coins>=2){
  p.coins-=2;p.rerolls++;stock(p,room);return true
 }
 if(action==='merge'&&i>=0&&i<64&&i%4<3&&p.bag[i]>=3){
  p.bag[i]-=3;grant(p,i+1);return true
 }
 return false
}
