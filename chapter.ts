import {winter,cold,wall,species} from './winter.ts'
import {generate} from './route.ts'
import {parked,combined} from './party.ts'
import {assist,hasTrait,drain,raging} from './tactics.ts'
import {foes as ai} from './balance.ts'
import {cancel} from './feel.ts'
import {build,sealed} from './terrain.ts'
import {environment as env,expedition as cfg} from './balance.ts'
import {current,multiplier} from './route.ts'
import {beginVote} from './travel.ts'
import {trade,market,lootRune,bless} from './economy.ts'
import {player,angle,distance,move,type World,type Hero,type Point,type Mob} from './world.ts'
import {waves,offers,has} from './paths.ts'
import {defend,shield} from './runes.ts'
import {inOathZone} from './skills.ts'
import {obstacles} from './layout.ts'
export const traits=['吸血','迅捷','分裂','冰冻','死亡爆炸','狂暴','护盾','元素强化'] as const
export type Affix=typeof traits[number]
export const names={boss:'堕落守门人',elite:'墓卫',hound:'猎犬',bulwark:'盾卫',caller:'唤魂者',hex:'咒术师',ghoul:''}
export function caption(m:Mob){if(m.species!==undefined)return species[m.species]+(m.affix?" · "+m.affix:"");return m.affix?[m.affix,m.secondary].filter(Boolean).join(' · ')+(m.barrier?' ◈'+Math.ceil(m.barrier):raging(m)?' ↑':''):m.kind==='bulwark'&&m.shielded&&!m.ice?m.guarding?'掩护 · 正面防御':'正面防御':names[m.kind||'ghoul']}
export type Drop=Point & {owner:string,uid:number,kind:'gold'|'red'|'blue'|'relic',age:number}
export const colors={gold:0xffbe40,red:0xff394d,blue:0x3895ff,relic:0xe192ff}
export type Hazard=Point & {born?:number,finish?:boolean,after?:boolean,owner:number,r:number,t:number,total:number,n:number,end?:Point}
export function reward(w:World,p:Hero,room:number,index:number){
 if(w.stage!=='pick'||room!==w.room||p.ready||p.path<0||!Number.isInteger(index))return
 if(index===-2){
  if(p.hp>0&&p.hp<p.maxHp&&p.coins>=8&&!p.bought){
   p.bought=true;p.coins-=8;p.hp=Math.min(p.maxHp,p.hp+22)
  }
  return
 }
 if(index===-1&&room<=3&&!p.rolled){
  p.pool[room-1]=p.pool[3];p.rolled=true;return
 }
 if(index<0||index>(room===4?1:2))return
 if(p.gifts.length)trade(w,p,room,'gift',0,p.rerolls)
 const card=offers(p,room)[index]
 p.cards.push(card)
 if(card===66){p.maxHp+=16;if(p.hp)p.hp+=16}
 p.ready=true
}
function clear(w:World){
 for(const p of Object.values(w.people))cancel(p)
 w.terrain=undefined;w.magic={orbs:[],burns:[]};w.drops=[];w.mobs=[];w.shots=[];w.fields=[];w.zones=[];w.delayed=[];w.fires=[];w.fx=[];w.danger=[]
}
export function advance(w:World,target=w.room+1){
 clear(w);w.room=target;w.roomTime=0;w.wave=0;w.nextWave=0;w.stage='fight'
 for(const [id,p] of Object.entries(combined(w))){
  const {role,path,slot,maxHp,hp,kills,cards,stats,pool,rolled}=p
  const next=player(role,path,p.metaLevel)
  Object.assign(next,{slot,rescues:p.rescues,envNext:p.envNext,receipt:p.receipt,gems:p.gems??[],socketed:p.socketed??[],iceTimers:p.iceTimers??{},locker:p.locker,worn:p.worn,maxMp:p.maxMp,mp:p.maxMp,revision:p.revision+1,lootCount:p.lootCount,gearDamage:p.gearDamage,criticalHits:p.criticalHits,legendHits:p.legendHits,bag:p.bag,found:p.found,lastRune:p.lastRune,kit:p.kit,casts:p.casts,procs:p.procs,coins:p.coins,maxHp,hp:hp||Math.ceil(maxHp*cfg.revive/100),kills,cards,stats,pool,rolled,x:900+[0,52,-52,104][slot]})
  next.input.b=p.input.b
  if(has(next,'护身'))shield(next,18,300,id)
  if(w.people[id])w.people[id]=next
  else parked(w)[id]=next
 }
}
function spawn(w:World,kind:Mob['kind'],origin:Point,hp:number,s:number){
 const d='uid' in origin?109:kind==='boss'?320:300+Math.random()*120
 const a=Math.random()*2*Math.PI
 hp=Math.round(hp*(w.act===2?winter.hp:1)*(w.route?multiplier(w.route.battles):1))
 const m:Mob={uid:++w.seq,x:0,y:0,s,hp,maxHp:hp,kind,a:a+Math.PI}
 if(w.act===2)m.species=kind==='boss'?9:kind==='elite'?6:kind==='hound'?2:kind==='hex'?3:kind==='bulwark'?4:kind==='caller'?5:0
 for(let i=0;i<30;i++){
  const h=a+i*2.4
  m.x=origin.x+d*Math.cos(h);m.y=origin.y+d*Math.sin(h)
  if(sealed(w,m)||m.x<50||m.x>1750||m.y<50||m.y>1250)continue
  if(obstacles(w).some(q=>distance(m,q)<q.r+32)||w.mobs.some(q=>distance(m,q)<48))continue
  if(Object.values(w.people).every(q=>!q.hp||distance(q,m)>('uid' in origin?80:195)))break
 }
 if(sealed(w,m)){m.x=900;m.y=400}
 move(m,0,0,w);w.mobs.push(m)
 return m
}
export function waveCount(w:World){
 return w.route&&current(w.route).extra?cfg.bonusWaves:waves[w.room-1]
}
export function populate(w:World,living:Hero[]){
 if(w.route&&!w.terrain){
  const a=w.terrain=build(w.route)
  if(w.act===2){
   a.winter=w.room
   if(w.room===1||w.room===4)for(const z of a.patches)z.type='ice'
   if(w.room===3)for(const t of a.pads)t.kind=1
   for(const o of a.objects)if(o.kind===2)o.crystal=true
   if(w.room===4)for(let i=0;i<4;i++)wall(w,living[0])
  }
 }
 w.roomTime++
 if(w.wave>=waveCount(w)||w.mobs.length&&w.roomTime<w.nextWave)return
 if(w.mobs.length>living.length*3)return
 w.wave++
 const num=living.length,r=w.room,node=w.route&&current(w.route)
 const rank=w.route?w.route.battles:r
 const elite=node?node.kind==='elite':r===4
 w.nextWave=w.roomTime+540
 if(r===5){
  spawn(w,'boss',living[0],cfg.bossHp*(1+cfg.partyBoss/100*(num-1)),87);return
 }
 const size=cfg.packs[Math.min(rank,cfg.packs.length)-1]+Math.round((num-1)*cfg.packPerAlly)
 for(let i=0;i<size;i++){
  const roster=['ghoul','hex','hound','hex','bulwark','caller'] as const
  const kind=w.act===2&&!(elite&&i===0)?roster[(i+w.wave-1)%roster.length]:elite&&i===0?'elite':rank>=3&&i===2&&w.wave%2===0?'caller':rank>=2&&i===3?'bulwark':rank>=3&&i%4===1?'hex':rank>=2&&i%2===0?'hound':'ghoul'
  const base=kind==='elite'?580:kind==='caller'?117:kind==='bulwark'?122:kind==='hex'?134:kind==='hound'?88:92+(w.route?1:r)*21
  const m=spawn(w,kind,living[i%num],base*cfg.enemyBase*(1+(num-1)*(kind==='elite'?cfg.partyElite:cfg.partyMob)/100),kind==='hound'?138:kind==='hex'?80:68+Math.random()*24)
  if(w.act===2){
   if(kind==='elite')m.species=6+((w.wave-1+(node?.variant||0))%3)
   if(kind==='hex'&&(i+w.wave-1)%roster.length===1)m.species=1
  }
  if(kind==='hex'||kind==='caller')m.cool=30+i*3
  if(kind==='elite'){
   if(!w.affixes.length)w.affixes=[...traits]
   m.affix=node?traits[(node.variant+w.wave-1)%traits.length]:w.affixes.splice(Math.floor(Math.random()*w.affixes.length),1)[0]
   if(ai.traits>1&&w.wave>1)m.secondary=traits[(traits.indexOf(m.affix)+w.wave-1)%traits.length]
   if(hasTrait(m,'护盾'))m.barrier=m.maxHp!*ai.barrier/100
  }
 }
}
function telegraph(w:World,owner:Mob,pos:Point,r:number,total:number,n:number,end?:Point){
 total=Math.max(total,owner.kind==='boss'?ai.bossWarning:ai.warning)
 w.danger.push({born:w.ticks,owner:owner.uid!,x:pos.x,y:pos.y,r,t:total,total,n,end})
}
function guards(w:World,m:Mob,count:number){
 const left=winter.summons-w.mobs.filter(q=>q.hp>0&&q.minion).length
 for(let i=0;i<Math.min(count,left);i++)spawn(w,i%2?'hound':'ghoul',m,84,110).minion=true
}
function king(w:World,m:Mob,p:Hero,d:number){
 const ratio=m.hp/m.maxHp!,phase=ratio>winter.phase2?1:ratio>winter.phase3?2:3
 if(m.crown!==phase){
  m.crown=phase;m.shift=w.ticks;m.combo=0;m.charge=0
  m.throneAttack=w.ticks+(phase===1?66:35)
  if(phase>1){
   for(const hero of Object.values(w.people))bless(hero)
   guards(w,m,phase)
   w.effect(m,'skill',0,'',0,170).role='control'
  }
 }
 m.a=angle(m,p)
 if(w.danger.some(h=>h.owner===m.uid))return true
 if(w.ticks<m.throneAttack!)return d<145||w.roomTime<55
 m.squadMiss=Object.values(w.people).filter(h=>h.hp).length>1
 const i=m.combo||0
 m.combo=i+1
 const cast=(pos:Point,r:number,t:number,n:number,end?:Point)=>telegraph(w,m,pos,r,Math.max(t,winter.warning),n,end)
 if(phase===1){
  if(i%2===0)cast({x:m.x+Math.cos(m.a)*95,y:m.y+Math.sin(m.a)*95},150,39,19)
  else for(const a of [-.46,0,.46])cast({x:m.x+d*Math.cos(m.a+a),y:m.y+d*Math.sin(m.a+a)},68,40,14)
 }else if(phase===2){
  if(i%2===0){wall(w,p);wall(w,p);guards(w,m,2)}
  for(const hero of Object.values(w.people))if(hero.hp)cast(hero,107,43,16)
  cast(m,153,49,17)
 }else if(i%3!==2){
  cast(m,51,36,21,{x:p.x,y:p.y})
 }else{
  for(let j=0;j<6;j++)cast({x:p.x+157*Math.cos(j*Math.PI/3),y:p.y+157*Math.sin(j*Math.PI/3)},69,40,17)
  cast(p,83,53,22)
 }
 w.danger.at(-1)!.finish=true
 m.throneAttack=w.ticks+winter.period[phase]
 return true
}
export function special(w:World,m:Mob,p:Hero,d:number){
 if(w.act===2&&m.species!==undefined){
  if(m.species===9)return king(w,m,p,d)
  if(w.danger.some(h=>h.owner===m.uid))return true
  if(m.riposte){telegraph(w,m,m.riposte,92,36,13);m.riposte=undefined;return true}
  if(!m.cool&&!m.charge&&d<490){
   if(m.species===1){
    m.cool=80
    telegraph(w,m,{x:p.x+p.vx*.42,y:p.y+p.vy*.42},53,30,9)
    return true
   }
   if(m.species===3){
    m.cool=124;telegraph(w,m,p,102,40,12);return true
   }
   if(m.species===4&&d<175){m.cool=135;telegraph(w,m,m,151,43,19);return true}
   if(m.species===6){
    const rush=(m.combo||0)%3!==2
    m.combo=(m.combo||0)+1;m.cool=55
    telegraph(w,m,m,rush?42:182,32,16,rush?{x:p.x,y:p.y}:undefined)
    return true
   }
   if(m.species===7){
    m.cool=150;m.barrier=Math.max(m.barrier||0,m.maxHp!*.08)
    wall(w,p);telegraph(w,m,m,178,38,17);return true
   }
   if(m.species===8){
    m.cool=155;guards(w,m,2);telegraph(w,m,p,125,42,14);return true
   }
  }
  if(m.species===1||m.species===3)return d>100&&d<430
  if(m.kind==='elite')return false
 }
 if(m.kind==='hound'&&!m.charge){
  if(w.danger.some(h=>h.owner===m.uid&&h.end))return true
  if(!m.cool&&d>110&&d<252&&!m.minion){
   const a=angle(m,p),end={x:m.x,y:m.y}
   move(end,(d+14)*Math.cos(a),(d+14)*Math.sin(a),w)
   m.a=a;m.cool=120
   telegraph(w,m,m,32,26,7,end);return true
  }
 }
 if(m.kind==='bulwark')m.shielded=!m.charge&&!m.hit&&!m.cool&&(w.ticks+m.uid!)%132<84
 if(m.kind==='caller')assist(w,m)
 if(m.kind==='caller'&&d<480&&!m.charge&&(m.called||0)<ai.callLimit){
  if(!m.cool&&!m.hit&&w.mobs.length<ai.packLimit){
   const add=spawn(w,'ghoul',m,63,108)
   add.minion=true;m.called=(m.called||0)+1;m.cool=156
   w.effect(m,'skill',0,'',0,68).role='control'
  }
  if(d>110&&!m.hit)return true
 }
 if(m.kind==='hex'&&d<445&&!m.charge){
  if(!m.cool){m.cool=108;telegraph(w,m,p,75,36,10)}
  if(d>116&&!m.hit)return true
 }
 if(m.kind==='elite'&&!m.cool&&d<230&&!m.charge){
  m.cool=hasTrait(m,'迅捷')?66:83
  telegraph(w,m,m,162,34,17)
  if(hasTrait(m,'元素强化'))telegraph(w,m,p,72,42,ai.element)
  return true
 }
 if(m.kind!=='boss')return false
 const ratio=m.hp/m.maxHp!,phase=ratio>ai.phase2?1:ratio>ai.phase3?2:3
 if(phase>=2&&m.crown!==phase)for(const hero of Object.values(w.people))bless(hero)
 if(m.crown!==phase){m.crown=phase;m.shift=w.ticks;m.throneAttack=w.ticks+(phase===1?72:28);m.s=ai.bossBase}
 if(w.roomTime<55){m.a=angle(m,p);return true}
 if(w.danger.some(q=>q.owner===m.uid))return true
 if((m.throneAttack||0)<=w.ticks&&!m.charge&&!w.danger.some(q=>q.owner===m.uid)){
  m.throneAttack=w.ticks+ai.period[phase]
  const alive=Object.values(w.people).filter(q=>q.hp).length
  const budget=Math.min(ai.summons,alive*ai.minionsPerHero)
  if(w.mobs.filter(q=>q.hp>0&&q.minion).length<budget)spawn(w,'hound',p,70,126).minion=true
  if(phase===1){
   telegraph(w,m,p,86,42,14)
  }else if(phase===2||((m.combo||0)%2===0)){
   const a=angle(m,p),dist=Math.min(d+42,360)
   const end={x:m.x,y:m.y}
   move(end,dist*Math.cos(a),dist*Math.sin(a),w)
   telegraph(w,m,m,53,ai.bossWarning,19,end)
   m.charge=0;m.a=a
  }else{
   telegraph(w,m,m,189,32,19)
   for(const h of Object.values(w.people))if(h.hp)telegraph(w,m,h,71,41,12)
  }
  w.danger.at(-1)!.finish=true
  m.combo=(m.combo||0)+1
 }
 return w.danger.some(q=>q.owner===m.uid)
}
export function incoming(w:World,m:Mob|undefined,p:Hero,id:string,a:number,n:number){
 const hp=p.hp
 if(w.act===2)n*=winter.damage
 if(m&&raging(m))n*=ai.rageDamage
 if(inOathZone(w,p))n*=0.75
 if(m?.kind==='boss')n=Math.min(n,Math.floor(p.maxHp*winter.bossCap)/100)
 defend(w,p,id,a,n)
 if(p.hp<=0&&p.immortal>0){p.hp=1;p.immortal=0;shield(p,35,120,id)}
 if(!m||hp<=p.hp||!p.hp)return
 if(m.species===9)m.squadMiss=false
 if(w.act===2)cold(p,winter.hit)
 if(hasTrait(m,'冰冻')&&!p.thaw&&!p.chill){p.chill=Math.min(ai.control,ai.freeze);p.thaw=w.act===2?0:ai.thaw}
 if(hasTrait(m,'吸血')&&m.hp>0)drain(m,w.ticks,hp-p.hp)
}
export function fallen(w:World,m:Mob){
 lootRune(w,m)
 if(w.terrain?.bio===1&&!m.minion&&m.kind==='ghoul'&&w.terrain.revived<env.revivals){
  w.terrain.revived++;const shade=spawn(w,'ghoul',m,55,80);shade.minion=true;shade.hit=20
 }
 if(hasTrait(m,'分裂')){
  for(let i=0;i<2;i++){
   const small=spawn(w,'hound',m,76,128);small.minion=true
  }
 }
 if(hasTrait(m,'死亡爆炸')){
  telegraph(w,m,m,138,40,20)
  w.danger.at(-1)!.after=true
 }
 if(m.minion||m.kind==='boss')return
 for(const owner in w.people){
 const roll=Math.random()
 const kind=m.kind==='elite'?'relic':roll<.075?'red':roll<.185?'blue':roll<.58?'gold':null
 if(kind)w.drops.push({owner,x:m.x,y:m.y,kind,age:0,uid:++w.seq})
 }
}
function collect(w:World,clear=false){
 w.drops=w.drops.filter(d=>{
  d.age++
  const near=w.people[d.owner]||parked(w)[d.owner]
  if(!near)return false
  const treasure=d.kind==='relic'||d.kind==='gold'
  const eligible=!!w.people[d.owner]&&near.hp>0&&(treasure||(d.kind==='red'?near.hp<near.maxHp:near.mp<near.maxMp))
  if(!(clear&&treasure)&&(!eligible||distance(near,d)>(treasure?103:75)))return d.age<450||treasure
  if(!clear&&d.age<9)return true
  if(treasure){
   near.coins+=d.kind==='gold'?1:3
   if(d.kind==='relic'&&near.hp)shield(near,18,210,'')
  }else if(d.kind==='red')w.heal(near,9,'',false)
  else near.mp=Math.min(near.maxMp,near.mp+20)
  return false
 })
}
function resolve(w:World){
 w.danger=w.danger.filter(q=>{
  const m=w.mobs.find(m=>m.uid===q.owner&&m.hp>0)
  if(!q.after&&(!m||m.ice||m.kind!=='boss'&&m.stagger&&m.hit))return false
  if(q.born===w.ticks||--q.t>0)return true
  const end=q.end||q,dx=end.x-q.x,dy=end.y-q.y
  for(const [id,p] of Object.entries(w.people)){
   const k=Math.max(0,Math.min(1,((p.x-q.x)*dx+(p.y-q.y)*dy)/(dx*dx+dy*dy||1)))
   if(distance(p,{x:q.x+dx*k,y:q.y+dy*k})<=q.r)incoming(w,m,p,id,angle(q,p),q.n)
  }
  if(q.end&&m){m.x=end.x;m.y=end.y;m.cool=m.kind==='hound'?84:21}
  if(q.finish&&m?.kind==='boss'){
   m.breaks=(m.breaks||0)+(m.species===9&&m.squadMiss?ai.breakEvery:1)
   if(m.breaks>=ai.breakEvery){
    m.breaks=0;m.exposed=ai.exposure;m.charge=m.cool=0
    m.throneAttack=w.ticks+ai.exposure+ai.bossWarning
    w.effect(m,'skill',0,'',0,100).role='control'
   }
  }
  w.effect(end,'blast',0,'',0,q.r)
  return false
 })
}
export function finishTick(w:World){
 resolve(w)
 collect(w)
 if(!Object.values(w.people).some(p=>p.hp)){w.stage='lost';return}
 if(!w.wave)return
 if(w.room===5&&!w.mobs.some(m=>m.kind==='boss'&&m.hp>0)){
  if(w.campaign&&w.act===1&&w.route){
   const battles=w.route.battles
   w.firstSeed=w.route.seed;w.act=2
   w.route=generate(w.firstSeed+'-ICE');w.route.battles+=battles
   advance(w,1)
   return
  }
  clear(w);w.stage='won'
 }else if(w.room<5&&!w.mobs.length&&!w.danger.length&&w.wave===waveCount(w)){
  collect(w,true);clear(w)
  if(w.route&&current(w.route).extra){beginVote(w);return}
  w.stage='pick'
  for(const p of Object.values(combined(w))){
   market(p,w.room)
   p.ready=false
  }
 }
}