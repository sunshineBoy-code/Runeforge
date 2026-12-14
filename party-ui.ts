import {displayKey} from './preferences.ts'
import type {World,Hero,Point} from './world.ts'
import {squad as cfg,environment} from './balance.ts'
import {closest} from './party.ts'
import {jobs} from './roles.ts'
const box=document.getElementById('party')!,help=document.getElementById('fallen')!
let last=''
const progress=(p:Hero)=>Math.floor(p.aidTicks*100/cfg.rescueTicks)
export function partyHud(w:World,me:Hero,spatial:boolean,map:boolean){
 const team=Object.values(w.people),away=w.offline||[]
 box.hidden=team.length+away.length<2
 help.hidden=true
 if(box.hidden)return
 box.classList.toggle('with-map',map)
 function bearing(q:Point){
  const x=q.x-me.x,y=q.y-me.y,a=spatial?Math.atan2(x+y,x-y):Math.atan2(y,x)
  return '→↘↓↙←↖↑↗'[(Math.round(a*4/Math.PI)+8)%8]
 }
 const rows=Object.entries(w.people).sort(([,a],[,b])=>a.slot-b.slot).map(([id,p])=>{
  const saver=team.find(q=>q.saving===id)
  const down=!p.hp
  const state=down?(saver?'获救中 '+progress(saver)+'%':p.revived>=cfg.revives?'救援已用':'待救 '+bearing(p)):
   p.saving?'施救 '+progress(p)+'%':p.chill?'冻结':p.ping?'集合 '+bearing(p.ping):
   p.inv?'保护':p.skill?displayKey('KeyQ')+' '+Math.ceil(p.skill/environment.hz)+'s':displayKey('KeyQ')+' 就绪'
  const hp=Math.ceil(p.hp),job=jobs[p.role]
  return '<div class="'+(down?'down':'')+'"><b style="color:'+job.color+'">'+(p.slot+1)+' '+job.name+(p===me?' · 我':'')+'</b><span>'+state+'</span><i><em style="width:'+p.hp/p.maxHp*100+'%"></em></i><small>'+hp+' / '+p.maxHp+(p.ward?'　盾 '+Math.ceil(p.ward):'')+'　救援 '+p.rescues+'</small></div>'
 })
 for(const p of away)rows.push('<div class="away">'+(p.slot+1)+' '+jobs[p.role].name+'　离线 '+p.seconds+'s</div>')
 const html='<header>小队　'+team.length+' 在线　·　G 集合</header>'+rows.join('')
 if(last!==html){box.innerHTML=html;last=html}
 const saver=team.find(q=>w.people[q.saving]===me)
 const target=me.hp?closest(w,me):null
 const hint=!me.hp?(saver?'队友施救中　'+progress(saver)+'%':me.revived>=cfg.revives?'已倒地 · 本房救援次数已用完':'已倒地 · 等待队友靠近并按住 R'):
  me.saving?'保持按住 R　·　救援 '+progress(me)+'%':target?'按住 R 救援　'+jobs[target[1].role].name:''
 const note=hint.replace('按住 R','按住 '+displayKey('KeyR'))
 help.hidden=!note
 const channel=me.saving?me:saver
 help.classList.toggle('channel',!!channel)
 if(channel)help.style.setProperty('--aid',progress(channel)+'%')
 if(help.textContent!==note)help.textContent=note
}
