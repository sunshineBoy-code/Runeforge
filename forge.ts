import {feel} from './feel.ts'
import {element,strike} from './terrain.ts'
import * as G from './gear.ts'
import {inventory,ranks} from './economy.ts'
import {distance,angle,move,type Hero,type Mob,type World,type Point} from './world.ts'
import {obstacles} from './layout.ts'
import {shield,weakest,freeze} from './runes.ts'
import type {Role} from './roles.ts'
export const groups=['核心','形态','元素','触发']
export const runes=[
 [['火球','首次命中溅射附近至多 2 个其他敌人，各 18 伤害'],['冰枪','直击减速 45%，持续 2 秒'],['旋风','宽判定风刃，直击牵引普通敌人'],['圣光','首次命中为附近最虚弱者恢复 8 点生命']],
 [['分裂','扇射 3 发，每发 46% 威力，可集中命中'],['穿透','最多贯穿 3 个不同目标，逐次衰减 25%'],['追踪','转向最近的敌人，命中 1 次'],['环绕','绕身旋转约 2 秒，至多命中 4 个不同目标']],
 [['烈焰','灼烧 3 次，每次 8 点伤害'],['寒霜','冻结 0.8 秒，首领改为霜印'],['雷电','向最近的另 2 个目标各传导 17 点伤害'],['神圣','自身获得 16 点护盾，持续 4 秒']],
 [['命中','直击命中后引爆'],['暴击','直击暴击后引爆'],['击杀','直击击杀后引爆'],['闪避','施法后 3 秒内闪避，在起点引爆']]
]
export const tints=[0xff6926,0x6adfff,0xc08aff,0xffdf75]
export const starters:Record<Role,number[]>={mage:[0,0,0,0],warrior:[2,3,2,3],healer:[3,2,3,0],control:[1,1,1,0]}
export function valid(v:unknown):v is number[]{
 return Array.isArray(v)&&v.length===4&&[0,1,2,3].every(i=>Number.isInteger(v[i])&&v[i]>=0&&v[i]<4)
}
export function recipe(role:Role,kit:number[],bag:number[]=[],cdr=0){
 const [power,speed,saving,range]=ranks(bag,kit)
 const [core,shape,element,trigger]=kit
 const affinity=starters[role][0]===core
 const damage=Math.round([76,84,72,71][core]*[.46,.86,1,.72][shape]*(affinity?1.08:1)*(1+power*.03))
 const cost=[17,16,15,18][core]+[6,5,3,6][shape]+[3,5,4,4][element]+[3,0,1,2][trigger]-saving
 const base=[132,126,120,144][core]+[18,12,0,24][shape]
 const cd=G.cooldown(base,cdr,3*speed)
 const name=runes[2][element][0]+runes[1][shape][0]+runes[0][core][0]
 return {base,radius:122+range*8,refund:power+speed+saving+range>=6,name,affinity,damage,cost,cd,pulse:[14,47,36,26][trigger]}
}
export function loadout(role:Role,story=false){
 return {...inventory(starters[role],story),echoRadius:122,echoRefund:false,activeElement:0,kit:starters[role].slice(),spellCD:0,spellAim:null as number|null,echo:0,casts:0,procs:0}
}
export function equip(w:World,p:Hero,v:unknown){
 if(!valid(v)||ranks(p.bag,v).includes(-1)||w.stage!=='fight'&&w.stage!=='pick'||p.ready||p.spellAim!==null)return false
 p.kit=v.slice();return true
}
export type Orb=Point & {uid:number,id:string,a:number,t:number,kit:number[],hit:number[],cast:{first:boolean,proc:boolean,spec:ReturnType<typeof recipe>}}
type Burn={uid:number,id:string,t:number}
export function magic(){return {orbs:[] as Orb[],burns:[] as Burn[]}}
export function request(w:World,p:Hero,a:unknown){
 if(w.stage!=='fight'||p.hp<=0||p.spellCD>feel.queue||p.spellAim!==null||p.chill||typeof a!=='number'||!Number.isFinite(a)||p.mp<recipe(p.role,p.kit,p.bag).cost)return false
 p.spellAim=a;return true
}
export function cast(w:World,p:Hero,id:string){
 if(p.spellCD>feel.queue)p.spellAim=null
 if(p.spellCD)p.spellCD--
 if(p.echo)p.echo--
 if(p.spellCD&&!p.chill&&p.hp&&w.stage==='fight')return
 const a=p.spellAim;p.spellAim=null
 if(a===null||p.spellCD||p.chill||!p.hp||w.stage!=='fight')return
 const spec=recipe(p.role,p.kit,p.bag,G.stats(p).cdr)
 if(p.mp<spec.cost||w.magic.orbs.length+(p.kit[1]===0?3:1)>12)return
 p.poseTicks=feel.ePose;p.poseAim=a;p.raising=false
 p.activeElement=p.kit[2];p.mp-=spec.cost;p.spellCD=spec.cd;p.casts++
 p.echo=p.kit[3]===3?90:0
 p.echoRadius=spec.radius;p.echoRefund=spec.refund
 const cast={first:true,proc:false,spec}
 w.effect(p,'cast',a,id)
 for(const off of p.kit[1]===0?[-.26,0,.26]:[0]){
  w.magic.orbs.push({uid:++w.seq,id,x:p.x,y:p.y,a:a+off,t:p.kit[1]===3?60:36,kit:p.kit.slice(),hit:[],cast})
 }
}
function near(w:World,p:Point,r:number){
 return w.mobs.filter(m=>m!==p&&m.hp>0&&distance(p,m)<=r).sort((a,b)=>distance(p,a)-distance(p,b))
}
function pulse(w:World,p:Hero,id:string,origin:Point,n:number,r:number,refund:boolean){
 if(refund)p.mp=Math.min(p.maxMp,p.mp+4)
 p.procs++;G.trigger(w,id,'pulse',origin,0)
 w.effect(origin,'blast',0,id,0,r).tint=tints[p.activeElement]
 for(const q of near(w,{x:origin.x,y:origin.y},r).slice(0,4))w.extra(q,n,id)
}
export function evade(w:World,p:Hero,id:string){
 if(p.echo){p.echo=0;pulse(w,p,id,p,26,p.echoRadius,p.echoRefund)}
}
function impact(w:World,p:Hero,o:Orb,m:Mob){
 const {id,kit,cast}=o,[core,shape,element,trigger]=kit
 const spec=cast.spec,crit=w.rollCrit(p)
 const damage=spec.damage*(shape===1?.75**o.hit.length:1)
 o.hit.push(m.uid!)
 const killed=w.direct(m,damage,id,o.a,crit,core===0||element===0,core===1||element===1)
 if(core===1)m.slow=61
 if(core===2&&m.kind!=='boss'&&m.kind!=='elite'&&!m.immunity){
  const a=angle(m,p),d=Math.min(28,distance(m,p))
  move(m,d*Math.cos(a),d*Math.sin(a),w)
 }
 if(cast.first){
  cast.first=false
  if(core===0)for(const q of near(w,m,104).slice(0,2))w.extra(q,18,id)
  if(core===3){const q=weakest(w,p);if(q)w.heal(q,8,id,false)}
  if(element===0&&m.hp>0)w.magic.burns.push({uid:m.uid!,id,t:36})
  if(element===1&&m.hp>0)freeze(w,m,24,id)
  if(element===2)for(const q of near(w,m,184).slice(0,2))w.extra(q,17,id)
  if(element===3)shield(p,16,120,id)
 }
 if(!cast.proc&&(trigger===0||trigger===1&&crit||trigger===2&&killed)){
  cast.proc=true;pulse(w,p,id,m,spec.pulse,spec.radius,spec.refund)
 }
}
export function update(w:World){
 w.magic.burns=w.magic.burns.filter(b=>{
  const m=w.mobs.find(q=>q.uid===b.uid&&q.hp>0)
  if(!m||!w.people[b.id])return false
  if(--b.t%12===0)w.extra(m,8,b.id,true)
  return b.t>0
 })
 w.magic.orbs=w.magic.orbs.filter(o=>{
  const p=w.people[o.id],shape=o.kit[1]
  if(!p?.hp)return false
  if(shape===3){
   o.a+=.18
   const r=88+22*Math.sin(o.t*.25)
   o.x=p.x+r*Math.cos(o.a);o.y=p.y+r*Math.sin(o.a)
  }else{
   if(shape===2){
    const q=near(w,o,500)[0]
    if(q){const d=angle(o,q)-o.a;o.a+=Math.max(-.23,Math.min(.23,Math.atan2(Math.sin(d),Math.cos(d))))}
   }
   o.x+=19*Math.cos(o.a);o.y+=19*Math.sin(o.a)
  }
  element(w,o.id,o,o.kit[2],0)
  if(strike(w,o,0)||obstacles(w.room).some(q=>distance(q,o)<q.r))return false
  for(const m of w.mobs){
   if(m.hp<=0||o.hit.includes(m.uid!)||distance(m,o)>(m.kind==='boss'?52:31)+(o.kit[0]===2?16:0))continue
   impact(w,p,o,m)
   if(o.hit.length>=[1,3,1,4][shape])return false
  }
  return --o.t>0
 })
}