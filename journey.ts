import {regions,hints,winter} from './winter.ts'
import {displayKey} from './preferences.ts'
import {countdown} from './tactics.ts'
import {foes} from './balance.ts'
import {traps,lead,biomes,target,props,features} from './terrain.ts'
import {current,titles,multiplier} from './route.ts'
import {waveCount} from './chapter.ts'
import {environment as cfg} from './balance.ts'
import {qTime,limits} from './gear.ts'
import {runeLabel} from './workbench.ts'
import {paths,offers,rooms,phases,goals,cards,has,waves} from './paths.ts'
import type {Hero,World} from './world.ts'
import {jobs} from './roles.ts'
const el=(id:string)=>document.getElementById(id)!
const show=(id:string,value:string)=>{if(el(id).textContent!==value)el(id).textContent=value}
export function hud(w:World,p:Hero){
 const chapterName=w.act===2?'霜骨深渊':'灰烬圣堂'
 const heading=document.querySelector('#stats strong')!
 if(heading.textContent!==chapterName)heading.textContent=chapterName
 const banner=el('proclamation')
 const shield=el('barrier')
 shield.hidden=!p.ward
 if(p.ward){
  shield.querySelector('i')!.style.width=Math.min(100,p.ward/Math.floor(p.maxHp*limits.totalWard/100)*100)+'%'
  shield.querySelector('b')!.textContent='◇ 护盾  '+Math.ceil(p.ward)
 }
 if(!w.room)banner.hidden=true
 el('runHud').hidden=!w.room
 const boss=w.mobs.find(m=>m.kind==='boss')
 el('bossHud').hidden=!boss
 if(!w.room){show('jobLabel',jobs[p.role].name);return}
 const path=paths[p.path]
 show('jobLabel',path.name)
 const r=w.route
 const focus=target(w,p)
 const alarm=w.terrain?.pads.find(h=>!h.off&&h.left<=lead&&Math.hypot(p.x-h.x,p.y-h.y)<=h.r)
 el('locality').style.color=alarm?'#ffad70':'#e8d8ba'
 show('locality',w.terrain?(w.act===2?regions[w.room-1]:biomes[w.terrain.bio])+'　·　'+(alarm?'离开'+traps[alarm.kind]+'　'+(Math.ceil(alarm.left*10/cfg.hz)/10).toFixed(1)+' 秒':focus?displayKey('KeyF')+'　'+('kind' in focus?'crystal' in focus&&focus.crystal?'击碎冰墙':props[Number(focus.kind)]:'领取密室宝藏'):w.act===2?hints[w.room-1]:features[w.terrain.bio]):'')
 show('objective',(r?'第 '+r.battles+' 战 · '+(w.act===2&&boss?'霜骨君王':titles[current(r).kind])+' ×'+(multiplier(r.battles)*(w.act===2?winter.hp:1)).toFixed(2):rooms[w.room-1])+'　·　'+(boss?w.act===2?'击败霜骨君王':goals[4]:'第 '+w.wave+' / '+waveCount(w)+' 波'))
 show('talents',p.cards.map(i=>cards[i][0]).join(' · '))
 const meters=[
  '白焰 '+w.fires.filter(f=>f.white&&w.people[f.id]===p).length,
  '星火 '+p.stars+'/3'+(p.stars===3?'　左键齐射':''),
  p.counter?'反击 '+(p.counter/30).toFixed(1)+'s　按 '+displayKey('Digit2'):p.guardTime?'格挡中':'迎击蓄力',
  '动量 '+Math.floor(p.motion)+'/3',
  '溢光转盾 '+(has(p,'余辉')?80:60)+'%',
  '圣印　'+displayKey('Digit2')+' 引爆 · '+displayKey('KeyQ')+' 救援',
  p.fieldCD?'冰域 '+(p.fieldCD/30).toFixed(1)+'s':'冰域就绪　减速后左键',
  '霜晶　左键击碎'
 ]
 show('meter',meters[p.path])
 const id=Object.keys(w.people).find(key=>w.people[key]===p)!
 const marked=Math.max(0,...w.mobs.map(m=>m.marks?.[id]?.n||0))
 const value=[w.fires.filter(f=>f.white&&w.people[f.id]===p).length/3,p.stars/3,p.counter?p.counter/150:1-p.skill/(p.qTotal||qTime(p)),p.motion/3,p.ward/Math.floor(p.maxHp*limits.totalWard/100),marked/3,1-p.fieldCD/150,marked/3][p.path]
 el('gauge').querySelector('i')!.style.width=Math.min(100,value*100)+'%'
 show('buffs',[w.act===2?'❄ 寒冷 '+p.cold+'/'+winter.cold+(p.thaw?' · 免冻 '+(p.thaw/cfg.hz).toFixed(1)+'s':''):'',p.ward?'◈ 护盾 '+Math.ceil(p.ward):'',p.guard?'♜ 减伤 '+(p.guard/30).toFixed(1)+'s':'',p.haste||p.bridge?'» 疾行':'',p.chill?'❄ 冻结':''].filter(Boolean).join(' · '))
 show('tally','◆ '+p.coins+' 金币　·　伤害 '+Math.round(p.stats.damage))
 banner.hidden=!(boss&&(w.roomTime<55||boss.shift&&w.ticks-boss.shift<28))
 if(boss&&!banner.hidden){
  show('proclamation',w.act===2?(w.roomTime<55?'极寒王座 · 霜骨君王':boss.crown===2?'冰墙升起 · 全队闪避加速破防':'极寒领域 · 分散躲避突袭'):w.roomTime<55?'深渊王座　◆　守门人降临':boss.crown===2?'第二阶段　·　横移躲避冲锋':'狂暴阶段　·　分散站位')
 }
 if(boss){
  const bar=el('bossHud')
  bar.querySelector('strong')!.textContent=(w.act===2?'霜骨君王　·　':'堕落守门人　·　')+(w.act===2?['霜刃','暴风雪','极寒领域']:phases)[(boss.crown||1)-1]+'　'+Math.ceil(boss.hp)+' / '+boss.maxHp+(boss.frost?'　霜印':'')
  bar.classList.toggle('exposed',!!boss.exposed)
  const target=boss.focusId&&w.people[boss.focusId]
  const cast=w.danger.find(h=>h.owner===boss.uid)
  const status=cast?(cast.end?'横移避开冲锋':'离开红圈')+' '+countdown(cast.t):
    target&&target.hp?'锁定 '+(target===p?'你':jobs[target.role].name+' '+(target.slot+1)):'寻找目标'
  bar.querySelector('small')!.textContent=boss.exposed?'◆ 破防　承伤 +'+foes.vulnerability+'%　'+countdown(boss.exposed):
   status+'　·　破防进度 '+(boss.breaks||0)+' / '+foes.breakEvery
  bar.querySelector('i')!.style.width=100*boss.hp/boss.maxHp!+'%'
 }
}
export class Rewards{
 key=''
 selected=-1
 hide(){this.key='';el('loot').hidden=true}
 update(w:World,p:Hero,send:(room:number,index:number)=>void){
  const all=Object.values(w.people),pick=w.stage==='pick',win=w.stage==='won'
  const key=[w.stage,w.room,p.rolled,p.ready].join('-')
  el('loot').hidden=false
  el('previewRoad').hidden=!w.route
  if(pick&&p.ready)show('verdict','已确认　·　等待队友　'+all.filter(q=>q.ready).length+' / '+all.length)
  const tonic=el('tonic') as HTMLButtonElement
  el('rest').hidden=!pick||p.ready
  if(pick&&!p.ready){
   el('rest').querySelector('span')!.textContent='生命 '+Math.ceil(p.hp)+' / '+p.maxHp+'　 ·　◆ '+p.coins+' 金币'
   tonic.disabled=p.bought||p.coins<8||p.hp<=0||p.hp>=p.maxHp
   show('tonic',p.bought?'本间已饮用':p.hp<=0?'下一间复起':p.hp===p.maxHp?'生命已满':'恢复 22 生命　·　8 金币')
   tonic.onclick=()=>send(w.room,-2)
  }
  if(this.key===key)return
  this.key=key;this.selected=-1
  const path=paths[p.path],time=Math.floor(w.ticks/30)
  show('stage',(w.act===2?'第二章　 /　 '+regions[w.room-1]:'第一章　 /　 '+rooms[w.room-1])+(w.route?'　·　第 '+w.route.battles+' 战':''))
  show('title',pick?(p.ready?'准备就绪':w.room===4?'选择终阶能力':'选择一项强化'):win?w.act===2?'霜骨深渊已通关':'灰烬圣堂已通关':'小队倒下了')
  show('summary',pick?path.name+'　·　全队确认后投票选路':path.name+'　·　'+Math.floor(time/60)+' 分 '+time%60+' 秒　·　击杀 '+p.kills)
  el('choices').replaceChildren()
  const confirm=el('confirm'),again=el('again')
  confirm.hidden=again.hidden=!pick||p.ready
  if(w.room>=4)again.hidden=true
  again.toggleAttribute('disabled',p.rolled)
  show('again',p.rolled?'本局已重抽':'重抽通用牌　× 1')
  again.onclick=()=>send(w.room,-1)
  show('back',pick?'退出本局':'返回选角')
  show('collection','已拥有　'+[path.name,...p.cards.map(i=>cards[i][0])].join('　/　'))
  if(!pick){
   show('verdict',win?(w.act===2?'霜骨君王已倒下。':'守门人已倒下。')+(p.prize>=0?'通关战利品 · '+runeLabel(p.prize)+'。':'')+'符文仅限本局。':'再试一次　·　'+path.tip)
   for(const q of all){
    const div=document.createElement('article')
    div.innerHTML='<small>'+jobs[q.role].name+' · '+(q.slot+1)+'</small><strong>'+paths[q.path].name+'</strong>伤害 '+Math.round(q.stats.damage)+'<br>治疗 '+Math.round(q.stats.healed)+'　防护 '+Math.round(q.stats.blocked)+'<br>冻结与霜印 '+q.stats.freezes+' 次<br>金币 '+q.coins+'　击杀 '+q.kills+'<br>'+displayKey('KeyE')+' 施法 '+q.casts+'　触发 '+q.procs+'<br>救援队友 '+q.rescues+' 次'
    el('choices').append(div)
   }
   return
  }
  if(p.ready)return
  show('verdict',w.room===4?path.boss:'生命保留，倒地队友以 40% 生命复起。下间魔力与冷却重置。')
  confirm.toggleAttribute('disabled',true)
  confirm.onclick=()=>{if(this.selected>=0)send(w.room,this.selected)}
  offers(p,w.room).forEach((card,i)=>{
   const btn=document.createElement('button'),[name,desc]=cards[card]
   btn.innerHTML='<small>0'+(i+1)+'　'+(w.room===4?'终阶':i===2?'通用':'专属')+'</small><strong>'+name+'</strong><span>'+desc+'</span>'
   btn.dataset.index=String(i)
   btn.onclick=()=>{
    this.selected=i
    for(const child of el('choices').children)child.setAttribute('aria-pressed',String(child===btn))
    confirm.removeAttribute('disabled')
   }
   el('choices').append(btn)
  })
 }
}