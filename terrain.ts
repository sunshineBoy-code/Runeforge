import type {World,Hero,Point} from './world.ts'
import {obstacles} from './layout.ts'
import {environment as cfg} from './balance.ts'
import {current,type Route} from './route.ts'
import {defend} from './runes.ts'
export const biomes=['破败圣堂','地下墓穴','熔岩祭坛','寒冰地牢','废弃图书馆','深渊王座']
export const features=['残柱可破坏','墓穴会唤醒亡灵','冰霜可封住火口','冰面打滑，火焰可融冰','紫色法阵恢复魔力','首领转阶段时机关加速']
export const lead=Math.max(cfg.warning,cfg.minWarning)
export const traps=['尖刺','落石','喷火','旋转法阵']
export const colors=[0xf5bb61,0x59e8a2,0xff5421,0x67dafa,0xc09aff,0xff365a]
export const exit={x:900,y:75},vault={x:102,y:101}
export const starts=[0,52,-52,104].map(x=>({x:900+x,y:650}))
export const props=['木桶','宝箱','残柱','书架','暗墙','封墙','符文石']
export type Block=Point & {r:number,torch:boolean}
export type ObjectTile=Block & {crystal?:boolean,kind:number,hp:number,broken:number}
export type Trap=Point & {kind:number,r:number,left:number,flash:number,off:boolean}
export type Patch=Point & {type:'ice'|'water'|'mana',r:number,cool:number}
export type Terrain={winter?:number,key:string,bio:number,objects:ObjectTile[],pads:Trap[],patches:Patch[],phase:number,revived:number}
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
export const safe=(a:Point,r=0)=>starts.some(p=>dist(p,a)<=cfg.safe+r)
export function biome(r:Route){const n=current(r);return n.extra?4:n.room===5?5:n.room-1}
export function connected(blocks:Block[],targets:Point[]){
 const step=cfg.grid,cols=1800/step,rows=1300/step,visited=new Uint8Array(cols*rows)
 const at=(p:Point)=>Math.round(p.y/step)*cols+Math.round(p.x/step)
 for(const q of blocks){
  const r=q.r+cfg.avatar+step/2
  for(let j=Math.max(0,Math.floor((q.y-r)/step));j<rows&&j*step<=q.y+r;j++)
   for(let i=Math.max(0,Math.floor((q.x-r)/step));i<cols&&i*step<=q.x+r;i++)
    if((i*step-q.x)**2+(j*step-q.y)**2<=r*r)visited[j*cols+i]=1
 }
 const queue=[at(starts[0])]
 if(visited[queue[0]])return false
 visited[queue[0]]=2
 for(let h=0;h<queue.length;h++){
  for(const k of [queue[h]-1,queue[h]+1,queue[h]+cols,queue[h]-cols]){
   const x=k%cols,y=Math.floor(k/cols)
   if(x<2||y<2||x>cols-2||y>rows-2||visited[k])continue
   visited[k]=2;queue.push(k)
  }
 }
 return [...starts,exit,...targets].every(p=>visited[at(p)]===2)
}
export function build(r:Route):Terrain{
 const n=current(r),bio=biome(r),key=r.seed+'/'+n.id
 let state=2166136261
 for(let i=0;i<key.length;i++)state=Math.imul(state^key.charCodeAt(i),16777619)
 const rand=(m:number)=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*m)}
 for(let attempt=0;attempt<cfg.tries;attempt++){
  if(attempt===cfg.tries-1)state=2166136261+bio
  const objects:ObjectTile[]=[],pads:Trap[]=[],patches:Patch[]=[]
  const corners=[{x:75,y:650},{x:1725,y:650},{x:900,y:1225},{x:300,y:125}]
  const occupied=[...obstacles(n.room),...corners.map(p=>({...p,r:40})),{...exit,r:60},{...vault,r:160}]
  function add(p:Point,kind:number,size:number,hp:number){
   const tile={...p,r:size,torch:false,hp,kind,broken:0}
   objects.push(tile);occupied.push(tile)
  }
  for(const [x,y] of [[44,205],[104,205],[164,205],[210,195],[210,48]])add({x,y},5,32,1)
  add({x:210,y:121},4,32,2)
  function spot(radius:number,near=false){
   for(let i=0;i<260;i++){
    const x=100+25*rand(65),y=100+25*rand(45),p={x,y}
    if(safe(p,radius)||near&&i<180&&dist(p,starts[0])>425||occupied.some(q=>dist(q,p)<q.r+radius+53))continue
    occupied.push({...p,r:radius});return p
   }
  }
  const keySpot=spot(21,true)
  if(!keySpot)continue
  add(keySpot,6,21,1)
  for(let i=0;i<cfg.propCount;i++){
   const p=spot(24,i<2)
   if(p)add(p,i===0?[2,1,0,2,3,2][bio]:i%4,24,2)
  }
  for(let i=0;i<cfg.trapCount;i++){
   const p=spot(cfg.trapRadius,i<2)
   if(p)pads.push({...p,kind:i===0?[0,1,2,0,3,3][bio]:(bio===2&&i<3?2:(i+bio)%traps.length),r:cfg.trapRadius,left:lead+cfg.stagger*(i+1),flash:0,off:false})
  }
  const types:Patch['type'][]=bio===3?['ice','ice','ice','water']:bio===4?['mana','mana','water']:['water','ice']
  for(const type of types){
   const p=spot(77,true)
   if(p)patches.push({...p,type,r:77,cool:0})
  }
  const solid=[...obstacles(n.room),...objects]
  const goals=[...pads,...patches,...corners]
  // Verify the closed room first. Opening the optional breach must also reach the cache.
  if(pads.length===cfg.trapCount&&patches.length===types.length&&objects.length===cfg.propCount+7&&connected(solid,goals)&&connected(solid.filter(b=>b!==objects[5]),[vault]))
   return {key,bio,objects,pads,patches,phase:1,revived:0}
 }
 throw Error('No connected terrain for '+key)
}
export const sealed=(w:World,p:Point)=>!!w.terrain?.objects[5].hp&&p.x<250&&p.y<245
export function target(w:World,p:Hero){
 const a=w.terrain
 if(!a)return
 if(!a.objects[5].hp&&!p.claimed&&dist(p,vault)<=cfg.useRange)return vault
 return a.objects.filter(q=>q.hp&&q.kind!==5&&dist(p,q)<=cfg.useRange).sort((u,v)=>dist(u,p)-dist(v,p))[0]
}
function breakTile(w:World,q:ObjectTile){
 if(!q.hp)return
 q.hp=0;q.broken=cfg.fragLife
 if(q.kind===1)for(const owner in w.people)for(let i=0;i<cfg.treasure;i++)w.drops.push({x:q.x,y:q.y,uid:++w.seq,owner,kind:'gold',age:0})
 if(q.kind===6)breakTile(w,w.terrain!.objects[5])
}
export function interact(w:World,id:string,key:string){
 const p=w.people[id]
 if(!p?.hp||w.stage!=='fight'||!w.terrain||key!==w.terrain.key||p.chill)return false
 const q=target(w,p)
 if(!q)return false
 if('kind' in q)breakTile(w,q as ObjectTile)
 else{p.claimed=true;p.coins+=cfg.secret}
 return true
}
export function strike(w:World,p:Point,r:number){
 const a=w.terrain
 if(!a)return false
 const tile=a.objects.find(q=>q.hp&&dist(p,q)<q.r+r)
 if(!tile)return false
 if(tile.kind!==5&&tile.kind!==6){
  if(tile.hp===1)breakTile(w,tile)
  else tile.hp--
 }
 return true
}
export function element(w:World,id:string,p:Point,el:number,depth:number){
 const a=w.terrain
 if(!a||depth>=cfg.chain||depth!==0||!w.people[id])return
 if(el===1)for(const h of a.pads)if(h.kind===2&&!h.off&&dist(h,p)<=h.r){h.off=true;h.flash=0}
 for(const z of a.patches)if(dist(z,p)<=z.r){
  if(el===0&&z.type==='ice')z.type='water'
  else if(el===2&&z.type==='water'&&!z.cool){
   z.cool=cfg.arcCooldown
   w.effect(z,'blast',0,id,0,cfg.arcRange).tint=0x70dcff
   const victims=w.mobs.filter(m=>m.hp>0&&dist(z,m)<=cfg.arcRange).sort((a,b)=>dist(z,a)-dist(z,b))
   for(const m of victims.slice(0,cfg.arcTargets))w.extra(m,cfg.arcDamage,id)
  }
 }
}
export function onIce(w:World,p:Hero){
 return w.terrain?.patches.some(z=>z.type==='ice'&&dist(z,p)<=z.r)
}
export function hazard(w:World,p:Hero,id:string,h:Trap){
 if(!p.hp||h.off||safe(p)||p.inv||p.envNext>w.ticks||dist(p,h)>h.r)return
 const n=Math.floor(p.maxHp*Math.min(cfg.maxPercent,cfg.trapDamage[h.kind]))/100
 p.envNext=w.ticks+cfg.hitGap
 defend(w,p,id,0,n)
}
export function tick(w:World){
 const a=w.terrain
 if(!a)return
 a.phase=w.mobs.find(m=>m.kind==='boss')?.crown||1
 for(const q of a.objects)if(q.broken)q.broken--
 for(const z of a.patches){
  if(z.cool)z.cool--
  if(z.type==='mana')for(const p of Object.values(w.people))if(p.hp&&dist(p,z)<=z.r)p.mp=Math.min(p.maxMp,p.mp+cfg.manaPerSec/cfg.hz)
 }
 for(const h of a.pads){
  if(h.flash)h.flash--
  if(h.off||--h.left>0)continue
  for(const [id,p] of Object.entries(w.people))hazard(w,p,id,h)
  h.flash=cfg.flash
  h.left=Math.max(cfg.minWarning,cfg.warning,cfg.cycle-(a.phase-1)*cfg.stagger)
 }
}

