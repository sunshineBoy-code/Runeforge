import {strike} from './terrain.ts'
import * as G from './gear.ts'
import {has} from './paths.ts'
import {distance,move,angle,type Point,type Hero,type Mob,type Bolt,type World} from './world.ts'
const {max,min,floor}=Math
export type Field=Point & {t:number,age:number,r:number,id:string,used:boolean,stay:Record<number,number>}
export type Delay=Point & {id:string,t:number,r:number,uid?:number}
const nearest=(w:World,m:Mob,r:number)=>w.mobs.filter(q=>q!==m&&q.hp>0&&distance(q,m)<=r).sort((a,b)=>distance(m,a)-distance(m,b))
const mana=(p:Hero,n:number)=>p.mp=min(p.maxMp,p.mp+n)
export function weakest(w:World,p:Hero,r=320,full=false){
 return Object.values(w.people).filter(q=>q.hp>0&&distance(q,p)<=r&&(full||q.hp<q.maxHp))
  .sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||a.ward-b.ward)[0]
}
export function shield(q:Hero,n:number,t:number,id:string){
 if(q.hp<=0||n<=0)return
 n=min(floor(q.maxHp*G.limits.ward/100),floor(n))
 if(n>=q.ward){q.wardBy=id;q.ward=n}
 q.wardTime=max(q.wardTime,t)
}
export function heroTick(w:World,p:Hero,id:string){
 for(const key of ['wardCD','beamCD','guardTime','perfect','counter','haste','pull','fieldCD','bridge'] as const)if(p[key])p[key]--
 if(p.wardTime&&!--p.wardTime){p.ward=0;p.wardBy=''}
 if(p.path===2&&has(p,'铁律')&&++p.counterWait>=180){p.counter=150;p.counterWait=0}
 if(has(p,'热流')&&w.fires.some(f=>!f.depth&&f.id===id&&distance(f,p)<f.r))mana(p,5/30)
 if(has(p,'凝霜')&&w.fields.some(f=>f.id===id&&distance(f,p)<f.r))mana(p,4/30)
 if(p.absorbed>=12&&!p.beamCD&&has(p,'曙光裁决')){
  const m=w.mobs.filter(m=>m.hp>0).sort((a,b)=>distance(p,a)-distance(p,b))[0]
  if(m){p.absorbed-=12;p.beamCD=G.cooldown(30,G.stats(p).cdr);w.extra(m,30,id)}
 }
}
export function onDash(w:World,p:Hero,id:string){
 if(has(p,'炭路'))w.ignite({...p,id})
 if(p.refund&&has(p,'掠光')){mana(p,12);p.refund=false}
 if(p.path===2)p.perfect=8
 if(has(p,'滑步'))p.freeSpin=true
 if(has(p,'晨行')&&p.ward)p.wardTime=max(p.wardTime,180)
 if(has(p,'猎步'))p.bonusIce=true
}
export function momentum(p:Hero,d:number){
 if(p.path!==3)return
 if(d>.01){p.still=0;p.motion=min(3,p.motion+d/(has(p,'快步')?60:80))}
 else if(++p.still>=60&&(p.still-60)%30===0)p.motion=max(0,p.motion-1)
}
export function defend(w:World,q:Hero,id:string,a:number,base:number){
 if(q.hp<=0)return
 const block=q.path===2&&q.guardTime>0&&!q.inv
 if(block||q.perfect){
  q.counter=150;q.counterWait=0;q.perfect=0
  if(has(q,'换位'))q.haste=60
  if(block){
   if(q.role==='warrior'&&G.stats(q).epic)G.ring(w,q,id)
   if(G.stats(q).count[1]>=4)shield(q,12,120,id)
   q.guardTime=0;q.stats.blocked+=base
   if(has(q,'不破城墙'))w.heal(q,10,id,false)
  }
  return
 }
 if(q.inv)return
 const aura=Object.values(w.people).some(p=>p!==q&&p.hp>0&&p.guard&&has(p,'不破城墙')&&distance(p,q)<=240)
 const cut=min(G.limits.guard/100,(q.guard?.75:0)+(aura?.30:0))
 const dmg=Math.round(base*(1-G.stats(q).armor/100)*(1-cut)*100)/100,soak=min(dmg,q.ward)
 q.stats.blocked+=base-dmg
 q.ward=max(0,q.ward-soak);q.inv=12
 q.hp=max(0,Math.round((q.hp-(dmg-soak))*100)/100)
 if(dmg>soak){q.saving='';q.aidTicks=0;q.hurt=9;w.effect(q,'hurt',a,id)}
 if(soak>0){
  const giver=w.people[q.wardBy]
  if(giver){
   giver.absorbed+=soak;giver.stats.blocked+=soak
   if(!q.ward&&!q.wardCD){
    if(has(giver,'破晓')){
     q.wardCD=G.cooldown(90,G.stats(giver).cdr)
     w.effect(q,'skill',0,q.wardBy,0,120).role='healer'
     for(const m of w.mobs)if(distance(m,q)<=120)w.extra(m,24,q.wardBy)
    }
    if(has(giver,'回光')){q.wardCD=G.cooldown(120,G.stats(giver).cdr);w.heal(q,8,q.wardBy,false)}
   }
  }
 }
}
export function warrior(w:World,p:Hero,id:string,a:number,b:number,moveSet:{r:number,half:number,damage:number}){
 const spin=b===1&&p.path===3
 const stacks=spin?floor(p.motion):0
 const r=moveSet.r+14*stacks
 for(const tile of w.terrain?.objects||[])if(tile.hp&&distance(tile,p)<r&&Math.cos(angle(p,tile)-a)>=Math.cos(moveSet.half))strike(w,tile,0)
 if(spin){
  p.motion-=stacks
  if(p.freeSpin){mana(p,8);p.freeSpin=false}
  if(has(p,'风墙'))shield(p,4*stacks,90,id)
  if(stacks===3){
   p.stats.bursts++
   if(has(p,'乘风'))p.haste=60
   if(has(p,'回马风'))w.delayed.push({id,x:p.x,y:p.y,t:19,r})
   if(has(p,'风眼')&&!p.pull){
    p.pull=G.cooldown(60,G.stats(p).cdr)
    for(const m of w.mobs){
     const d=distance(m,p)
     if(d>200||!d||m.kind==='boss'||m.kind==='elite')continue
     const k=min(d,60)/d
     move(m,(p.x-m.x)*k,(p.y-m.y)*k,w)
    }
   }
  }
 }
 const targets=w.mobs.filter(m=>m.hp>0&&distance(m,p)<=r&&Math.cos(angle(p,m)-a)>=Math.cos(moveSet.half))
 const riposte=b===2&&p.counter>0&&targets.length>0
 w.effect(p,'slash',a,id,0,r).variant=b
 if(riposte){
  p.counter=0;p.stats.bursts++
  if(has(p,'回防'))shield(p,12,120,id)
  if(has(p,'守誓'))shield(weakest(w,p,240,true)!,18,150,id)
 }
 if(b===0&&targets.length&&has(p,'开路'))p.motion=min(3,p.motion+1)
 for(const m of targets){
  const crit=w.rollCrit(p)
  w.direct(m,moveSet.damage*(w.room?(b===2?.62:.76):1)+6*stacks,id,angle(p,m),crit)
  if(riposte){
   if(has(p,'审判重击'))interrupt(m,12)
   w.extra(m,has(p,'审判重击')?78:42,id)
  }
  if(stacks===3&&targets.length===1&&has(p,'追刃'))w.extra(m,22,id)
 }
 if(riposte&&has(p,'盾震'))for(const m of nearest(w,targets[0],120))if(!targets.includes(m))w.extra(m,22,id)
}
export function interrupt(m:Mob,delay:number){
 if(m.kind==='boss'||m.immunity)return
 m.charge=0;m.cool=max(delay,m.cool||0)
}
import {foes} from './balance.ts'
export function freeze(w:World,m:Mob,t:number,id:string){
 if(m.hp<=0)return false
 const caster=w.people[id],fresh=!m.ice
 if(caster&&m.kind!=='boss'){
  if(caster.role==='control'&&G.stats(caster).epic)t+=6
  if(m.kind!=='elite'&&caster.socketed?.includes(7))t+=9
 }
 if(m.kind==='boss'){m.frost=max(t,m.frost||0)}
 else{
  if(m.immunity)return false
  interrupt(m,9);m.hit=0
  m.ice=min(foes.control-(m.chain||0),max(m.ice||0,t))
 }
 if(w.people[id]){
  if(fresh&&m.ice)G.frozen(w,w.people[id],id)
  w.people[id].stats.freezes++
  if(G.stats(w.people[id]).count[3]>=4)G.area(w,id,m,14)
 }
 return true
}
export function fieldTick(w:World){
 for(const f of w.fields){
  const p=w.people[f.id];if(!p){f.t=0;continue}
  f.t--;f.age++
  if(has(p,'冰桥'))for(const q of Object.values(w.people))if(distance(q,f)<=f.r)q.bridge=30
  for(const m of w.mobs){
   const k=m.uid!
   if(distance(m,f)>f.r){if(f.stay[k]!==-1)delete f.stay[k];continue}
   m.zoneSlow=.55
   if(has(p,'霜蚀')&&f.age%30===0&&(m.erode||0)<=w.ticks){
    m.erode=w.ticks+30;w.extra(m,7,f.id)
   }
   if(f.stay[k]===-1)continue
   f.stay[k]=(f.stay[k]||0)+1
   if(f.stay[k]<(has(p,'急冻')?24:45)||!freeze(w,m,30,f.id))continue
   f.stay[k]=-1
   if(m.kind==='boss'&&Object.keys(w.people).length===1)shield(p,8,120,f.id)
   if(has(p,'寒潮')&&!f.used){G.chillCredit(p);f.used=true}
   if(has(p,'冰封王座'))w.extra(m,28,f.id)
  }
 }
 w.fields=w.fields.filter(f=>f.t>0)
 for(const d of w.delayed)if(!--d.t){
  if(!w.people[d.id])continue
  if(d.uid===undefined)w.effect(d,'slash',0,d.id,0,d.r).variant=1
  for(const m of w.mobs)if(d.uid!==undefined?m.uid===d.uid:distance(m,d)<=d.r)w.extra(m,d.uid!==undefined?36:28,d.id)
 }
 w.delayed=w.delayed.filter(d=>d.t>0)
}
export function mark(m:Mob,id:string,n:number){
 const map=m.marks??={}
 const value=min(3,(map[id]?.n||0)+n)
 if(value>0)map[id]={n:value,t:150}
 else delete map[id]
}
export function transfer(w:World,m:Mob){
 for(const [id,s] of Object.entries(m.marks||{})){
  if(!has(w.people[id],'传灯'))continue
  const next=nearest(w,m,200)[0]
  if(next)mark(next,id,s.n)
 }
}
export function useQ(w:World,p:Hero,id:string){
 if(p.path===2)p.guardTime=has(p,'识破')?45:30
 if(has(p,'焚城')){
  const white=w.fires.filter(f=>f.id===id&&f.white)
  for(const m of w.mobs)if(white.some(f=>distance(f,m)<=f.r))w.extra(m,42,id)
  for(const f of white)w.effect(f,'blast',0,id,0,f.r)
  w.fires=w.fires.filter(f=>!white.includes(f))
 }
 if(p.path===5){
  let left=3
  const points=(m:Mob)=>m.marks?.[id]?.n||0
  const enemies=w.mobs.filter(m=>m.hp>0&&distance(p,m)<=320&&points(m)).sort((a,b)=>points(b)-points(a))
  for(const m of enemies){
   const n=min(left,points(m))
   mark(m,id,-n);left-=n
   if(!left)break
  }
  const target=weakest(w,p)
  if(target&&left<3)w.heal(target,(3-left)*(has(p,'悯恤')?7:4),id,false)
 }
}
export function empower(p:Hero,b:number,now:number){
 if(p.path!==1||b!==0||p.stars<3)return 0
 p.stars=0;p.refund=false
 return has(p,'定心')&&now-p.fullAt<=30?66:48
}
export function laysField(p:Hero|undefined,m:Mob,key:number){
 return p?.path===6&&key===0&&!!(m.slow||m.zoneSlow)&&!p.fieldCD
}
export function onImpact(w:World,m:Mob,b:Bolt){
 const {id,b:key,round}=b,p=w.people[id]
 if(!p||p.hp<=0)return
 const first=!round.targets.length
 if(round.targets.includes(m.uid!))return
 round.targets.push(m.uid!)
 const count=m.marks?.[id]?.n||0
 if(p.path===1){
  if(key!==0&&first){
   const extra=has(p,'引星')&&p.lastHit===round.i-1&&p.lastHit>0&&p.lastSlot!==key
   const before=p.stars
   p.stars=min(3,p.stars+(extra?2:1))
   if(before<3&&p.stars===3){p.fullAt=w.ticks;p.refund=true}
   p.lastHit=round.i;p.lastSlot=key
  }else if(b.power){
   p.stats.bursts++
   w.extra(m,b.power,id)
   if(has(p,'星屑'))for(const target of nearest(w,m,120).slice(0,2))w.extra(target,16,id)
   if(has(p,'流星雨'))for(const target of w.mobs)if(distance(m,target)<=120)w.extra(target,24,id)
   if(has(p,'双子星'))w.delayed.push({id,x:m.x,y:m.y,uid:m.uid,t:11,r:0})
   if(has(p,'贯星')){b.pass=m.uid;b.t=max(1,b.t)}
  }
 }
 if(p.path===5){
  if(key<2&&(first||key===1&&has(p,'布道')))mark(m,id,key===0&&!count&&has(p,'落印')?2:1)
  if(key===2&&count){
   p.stats.bursts++
   mark(m,id,-count+(has(p,'残响')?1:0))
   w.extra(m,count*16,id)
   if(count===3&&has(p,'赦免'))mana(p,10)
   if(count===3&&has(p,'圣裁'))for(const q of w.mobs)if(distance(q,m)<=120)w.extra(q,32,id)
   const target=weakest(w,p)
   if(target&&has(p,'共鸣'))w.heal(target,4*count,id,false)
  }
 }
 if(laysField(p,m,key)){
  const owned=w.fields.filter(f=>f.id===id)
  const long=has(p,'极夜')
  if(owned.length>=(long?2:1))w.fields.splice(w.fields.indexOf(owned[0]),1)
  w.fields.push({x:m.x,y:m.y,id,r:has(p,'冰原')?132:100,t:long?210:120,age:0,used:false,stay:{}})
  p.fieldCD=G.cooldown(150,G.stats(p).cdr)
 }
 if(p.path===7){
  if(key>0)mark(m,id,key===2&&!count&&has(p,'凝核')?2:1)
  else{
   const n=min(3,count+Number(p.bonusIce))
   p.bonusIce=false
   if(!n)return
   p.stats.bursts++
   mark(m,id,-count)
   if(n>=2&&has(p,'凛息'))mana(p,6)
   w.extra(m,14*n,id)
   if(n===3){
    const near=nearest(w,m,has(p,'余波')?160:100)
    for(const q of near){
     w.extra(q,22,id)
     if(q.hp>0&&has(p,'共振'))mark(q,id,1)
    }
    if(!near.length&&has(p,'冰锥'))w.extra(m,24,id)
    if(has(p,'雪崩')){
     const targets=nearest(w,m,240).slice(0,3)
     for(const target of targets.length?targets:[m])w.extra(target,21,id)
    }
    if(has(p,'冰心')){
     mark(m,id,1)
     if(m.ice||m.frost)w.extra(m,20,id)
    }
   }
  }
 }
}