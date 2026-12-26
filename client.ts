import {entry,remember,discard,shelf,type Entry} from './resume.ts'
import {partyHud} from './party-ui.ts'
import {feel,Meter,Hits} from './feel.ts'
import {atlas,chart} from './atlas.ts'
import {cleanSeed} from './route.ts'
import {expedition} from './balance.ts'
import {armory,renderGear,openGear} from './armory.ts'
import {openStash,renderStash,setStashTip,stashDialog,type StashData} from './stash.ts'
import {qTime,evadeTime} from './gear.ts'
import {clearDrafts,updateMarket,runeLabel,bench,assemble,saved,showSpell,importKits,onKitsSaved} from './workbench.ts'
import {recipe} from './forge.ts'
import {pathOf,paths,has} from './paths.ts'
import {hud as showHud,Rewards} from './journey.ts'
import {jobs,roles,tips,type Role} from './roles.ts'
import {clearPosts,relative,toward} from './layout.ts'
import type {Dungeon} from './scene3.ts'
import {io} from './ws-client.ts'
import {type World,type Point,project,player} from './world.ts'
import type {Renderer} from './render.ts'
import {settings} from './settings.ts'
import {action,prefs,savePrefs,displayKey,applyPrefs,onPrefsSaved} from './preferences.ts'
import {theme,ambience,chime,mute,unlock} from './sound.ts'
const $=(s:string)=>document.querySelector<HTMLElement>(s)!
const seed=$('#seed') as HTMLInputElement
seed.maxLength=expedition.seedChars
seed.value=cleanSeed(new URLSearchParams(location.search).get('seed'))
import {report,hideReport} from './book.ts'
import {mountHall,sessionToken,type HallApi} from './lobby.ts'
let room=''
let hall!:HallApi
let activeRun:any=null
let stashData:StashData={items:[],worn:[0,0,0,0,0,0]}
let profileLoaded=false
let syncingProfile=false
const rewards=new Rewards()
let campaign=new URLSearchParams(location.search).get('play')==='campaign'
let chapter=new URLSearchParams(location.search).get('play')!=='endless',branch=0
const reconnect={reconnectionAttempts:10,reconnectionDelay:1000,reconnectionDelayMax:5000,randomizationFactor:0.3,timeout:10000}
const socket=io({auth:{room},autoConnect:false,...reconnect})
let memberId='',ticket=''
const storageKey='spell-seat:'+location.pathname+location.search+location.hash
try{
 if((performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)?.type==='reload'){
  const saved=JSON.parse(sessionStorage.getItem(storageKey)||'null')
  if(saved?.ticket){room=saved.room;ticket=saved.ticket}
 }
}catch{}
function forget(){
 ticket='';memberId=''
 try{sessionStorage.removeItem(storageKey)}catch{}
}
socket.on('seat',info=>{
 document.body.classList.toggle('accountFight',room.startsWith('@'))
 if(info.backup)toast('主存档校验失败 · 已从备份继续')
 else if(info.restored)toast('已恢复最近一次存档')
 else if(info.resumed)toast('已重返小队 · 原角色和本局进度已恢复')
 else if(ticket)toast('原席位已失效 · 已进入新对局')
 if(continuing||info.resumed)discard(info.id)
 pending=undefined;continuing=undefined
 memberId=info.id;ticket=info.ticket
 socket.auth={...socket.auth,ticket}
 try{sessionStorage.setItem(storageKey,JSON.stringify({room,ticket}))}catch{}
})
socket.on('occupied',()=>toast('原角色尚在线，请稍后重试'))
const connection=$('#connection')
let attempt=0,exhausted=false,interrupted=false,problem=''
function reportConnection(){
 const next=exhausted?'已停止自动重试。请检查网络连接，确认服务恢复后点击「重新连接」。':
  '自动重连 '+Math.min(attempt+1,reconnect.reconnectionAttempts)+' / '+reconnect.reconnectionAttempts
 connection.textContent=problem+'（'+location.host+'） · '+next
 connection.hidden=false
 $('#go span').textContent='重新连接'
}
function clearConnection(){
 attempt=0;exhausted=false;connection.hidden=true
}
socket.io.on('reconnect_attempt',n=>{
 attempt=n
 connection.textContent='正在连接 '+location.host+' · 第 '+n+' / '+reconnect.reconnectionAttempts+' 次'
 connection.hidden=false
})
socket.io.on('reconnect_failed',()=>{exhausted=true;reportConnection()})
socket.on('connect',()=>{
 clearConnection()

 interrupted=false
})
const menu=$('#menu'),hud=$('#hud'),dialog=document.querySelector('dialog')!
const shake=$('#shake') as HTMLInputElement
shake.checked=!matchMedia('(prefers-reduced-motion: reduce)').matches
let role:Role='mage'
const glyphs={
 mage:'M14 38 Q1 30 15 13 L16 24 Q26 13 21 3 Q39 14 34 29 L40 22 Q43 38 28 42 Q35 32 24 22 Q25 29 19 32 L17 28 Q13 32 20 42 Z',
 warrior:'M24 3 L40 9 V22 Q40 34 24 45 Q8 34 8 22 V9 Z M24 8 L15 12 V23 Q15 30 24 37 Z M28 14 L35 14 L28 26 Z',
 healer:'M24 3 L29 15 L24 22 L19 15 Z M5 12 Q15 17 20 24 L21 31 L13 28 L8 22 L16 23 Q6 20 5 12 Z M43 12 Q33 17 28 24 L27 31 L35 28 L40 22 L32 23 Q42 20 43 12 Z M24 25 L28 33 L24 45 L20 33 Z',
 control:'M24 2 L30 13 L24 22 L18 13 Z M24 46 L18 35 L24 26 L30 35 Z M4 13 L17 14 L22 23 L11 23 Z M44 13 L31 14 L26 23 L37 23 Z M4 35 L11 25 L22 25 L17 34 Z M44 35 L37 25 L26 25 L31 34 Z'
}
function emblem(id:Role){return '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="'+glyphs[id]+'"/></svg>'}
let w:World|undefined,b=0,cast=false,roll=false,walking=false,dead=false
let dest:Point|undefined,mouse={x:innerWidth*.7,y:innerHeight*.5},notice=0
const keys=new Set<string>()
const container=$('#game')
const viewport=document.createElement('canvas'), overlay=document.createElement('canvas')
const context=overlay.getContext('2d')!
const flat=new URLSearchParams(location.search).get('mode')==='2d'
let view:Renderer|Dungeon
let spatial=false
const isDungeon=(v:Renderer|Dungeon):v is Dungeon=>spatial
try{
 if(flat||!viewport.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'})){
  const {Renderer}=await import('./render.ts')
  view=new Renderer()
 }else{
  const {Dungeon}=await import('./scene3.ts')
  container.append(viewport);view=new Dungeon(viewport);spatial=true
 }
}catch{
 viewport.remove()
 const {Renderer}=await import('./render.ts')
 view=new Renderer();spatial=false
}
container.append(overlay)
function resize(){overlay.width=innerWidth;overlay.height=innerHeight}
resize();window.addEventListener('resize',resize)
const quality=$('#quality') as HTMLSelectElement, meter=$('#showFps') as HTMLInputElement
const feedback=$('#feedback') as HTMLInputElement
let hits=new Hits(),monitor=new Meter()
$('#qualityRow').hidden=!spatial
function resolution(){
 const tier=quality.value==='auto'?monitor.tier:quality.value==='full'?0:quality.value==='mid'?1:feel.scales.length-1
 const scale=spatial?feel.scales[tier]:1
 if(isDungeon(view)&&view.gl.getPixelRatio()!==scale)view.gl.setPixelRatio(scale)
 $('#fps').hidden=!meter.checked
 if(meter.checked)$('#fps').textContent=(monitor.fps||'—')+' FPS · '+Math.round(scale*100)+'%'
}
quality.onchange=()=>{prefs.quality=quality.value;savePrefs();monitor=new Meter();resolution()}
meter.onchange=()=>{prefs.fps=meter.checked;savePrefs();resolution()}
feedback.onchange=()=>{prefs.feedback=feedback.checked;savePrefs()}
settings(()=>{resetInput();if(socket.connected)socket.emit('rescue',false)},()=>{
 const sk=jobs[role].skills
 skillButtons.forEach((btn,idx)=>{
  const bEl=btn.querySelector('b')
  if(bEl)bEl.textContent=prefs.controlMode==='wasd'?String(idx+1):displayKey('Skill'+sk[idx].key)
 })
 quality.value=prefs.quality;meter.checked=prefs.fps;feedback.checked=prefs.feedback;resolution()
})
const gallery=$('#gallery'),preview=$('#preview')
const poses=['待机','行走','奔跑','施法','移动施法','闪避','受击','倒地','聚能']
let beast=false
let motion=0,since=0,startDrag:number|undefined,waitingForDeath=0
preview.hidden=!spatial
function selectPose(j:number){
 motion=j;since=performance.now()
 document.querySelectorAll('#motions button').forEach((el,i)=>el.classList.toggle('selected',j===i))
}
function showPoses(enemy:boolean){
 beast=enemy
 $('#gallery small').textContent=enemy?'SOUL DEVOURER':jobs[role].en
 $('#gallery h2').textContent=enemy?'噬魂者':jobs[role].title
 $('#switchActor').textContent=enemy?'查看'+jobs[role].title+'　›':'查看噬魂者　›'
 $('#motions').replaceChildren()
 const labels=enemy?['潜伏','追击','蓄力','挥击','受击','倒地']:role==='warrior'?poses.map((n,i)=>i===3?'挥斩':i===4?'移动挥斩':i===8?'举盾':n):poses
 labels.forEach((name,j)=>{
 const btn=document.createElement('button')
 btn.textContent=name;btn.onclick=()=>selectPose(j);$('#motions').append(btn)
})
 selectPose(0)
}
$('#switchActor').onclick=()=>showPoses(!beast)
preview.onclick=async()=>{
 if(!isDungeon(view))return
 try{await view.ready}catch{toast('模型载入失败，请刷新页面或切换二维视图');return}
 if(w&&socket.connected)return
 view.demo(true,role);menu.hidden=true;gallery.hidden=false;showPoses(false)
 overlay.getContext('2d')!.clearRect(0,0,innerWidth,innerHeight)
}
function leave(){
 if(isDungeon(view))view.demo(false)
 startDrag=undefined;menu.hidden=false;gallery.hidden=true
}
$('#return').onclick=leave
gallery.onpointerdown=e=>{
 if(!(e.target instanceof HTMLButtonElement)){startDrag=e.clientX;gallery.setPointerCapture(e.pointerId)}
}
gallery.onpointermove=e=>{
 if(startDrag!==undefined&&isDungeon(view)){view.previewYaw+=(e.clientX-startDrag)*.012;startDrag=e.clientX}
}
gallery.onpointercancel=gallery.onpointerup=()=>startDrag=undefined
gallery.onwheel=e=>{
 if(isDungeon(view))view.previewZoom=Math.max(3.4,Math.min(7,view.previewZoom+Math.sign(e.deltaY)*.32))
}
function animateDemo(time:number,dt:number){
 if(!isDungeon(view))return
 const h=player(role),s=(time-since)*.001
 if(beast){
  const cycle=s%1.6
  const charge=motion===2?Math.max(1,16-cycle*16):motion===3&&cycle<.56?Math.max(1,16-cycle*28):0
  const cool=motion===3&&cycle>=.56?Math.max(0,22-(cycle-.56)*30):0
  const hit=motion===4?Math.max(0,4-(s%1.15)*17):0
  const death=motion===5?Math.min(.94,s*.99):0
  view.inspect(h,time*.001,Math.min(.08,dt*.001),{s:motion===1?80:0,charge,cool,hit,death})
  return
 }
 h.aim=Math.PI/2;h.vy=1
 if([1,2,4].includes(motion)){h.speed=motion===1?112:246;h.stride=s*h.speed}
 if(motion===3||motion===4){h.fire=Math.max(0,10-Math.floor(s*30)%(motion===3?27:10));h.input.cast=motion===4}
 if(motion===5){h.cd=60-Math.floor(s*30)%35;h.dash=Math.max(0,h.cd-55);h.dy=1}
 if(motion===6)h.hurt=Math.max(0,9-Math.floor(s*30)%35)
 if(motion===7)h.hp=0
 if(motion===8)h.focus=true
 view.inspect(h,time*.001,Math.min(.08,dt*.001))
}
$('#mode').textContent=spatial?'3D 视图　⇄　切换至 2D':'2D 视图　⇄　切换至 3D'
$('#mode').onclick=()=>{location.search='?mode='+(spatial?'2d':'3d')+'&play='+(campaign?'campaign':chapter?'story':'endless')+'&seed='+encodeURIComponent(seed.value)}
if(!spatial&&!flat)toast('未能启用 WebGL 2，已使用二维视图')
container.addEventListener('wheel',e=>{
 if(isDungeon(view)&&!dialog.open&&menu.hidden){e.preventDefault();view.wheel(e.deltaY)}
},{passive:false})
function toast(msg:string){
 $('#notice').textContent=msg;$('#notice').hidden=false;clearTimeout(notice)
 notice=window.setTimeout(()=>$('#notice').hidden=true,2400)
}
for(let j=0;j<45;j++){
 const spark=document.createElement('i')
 spark.style.cssText='top:'+Math.random()*125+'%;left:'+Math.random()*100+'%;animation-duration:'+(4+Math.random()*7)+'s;animation-delay:-'+Math.random()*12+'s'
 $('#sparks').append(spark)
}
async function copy(){
 if(!hall?.isLoggedIn()){hall?.openAuth('请先登录账号');return}
 if(socket.connected){toast('已开战，仅原队员可重返');return}
 const waitingCode=hall.waitingRoomCode()
 if(!waitingCode){
  hall.openHall('队伍')
  toast('请先在远征大厅创建队伍，再复制联机邀请链接')
  return
 }
 const link=location.origin+location.pathname+'?join='+encodeURIComponent(waitingCode)
 try{await navigator.clipboard.writeText(link);toast('联机邀请链接已复制 · 好友登录后打开即可加入')}
 catch{prompt('复制联机邀请链接',link)}
}
$('#copy').onclick=$('#invite').onclick=copy
$('#help').onclick=$('#guide').onclick=()=>{resetInput();dialog.showModal()}
$('#full').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{toast('当前浏览器不支持全屏，可试用 F11')}
}
$('#audio').onclick=()=>{
 unlock();const m=mute()
 $('#audio').classList.toggle('off',m);$('#audio').title=m?'开启声音':'静音';if(!m)chime()
}
function choose(j:number){
 b=j
 document.querySelectorAll('#slots button').forEach((el,i)=>el.classList.toggle('selected',i===j))
 const sk=jobs[role].skills
 $('#active').textContent=jobs[role].attacks[j]+'　·　Q '+sk[0].name+' / W '+sk[1].name+' / E '+sk[2].name+' / R '+sk[3].name
 send()
}
const qwerBar=$('#qwerBar')
let skillButtons:HTMLButtonElement[]=[]
function castClassSkill(slot:number){
 if(!menu.hidden||dialog.open||!w?.people[memberId!]?.hp)return
 const p=w.people[memberId!]
 const spec=jobs[p.role].skills[slot]
 if(!spec)return
 if(p.chill){toast('冻结中');return}
 if((p.cds?.[slot]||0)>0){toast(spec.name+' 冷却中');return}
 if(p.mp<spec.mp){toast('魔力不足');return}
 const point=view.worldPoint(mouse)
 const aimPt=isDungeon(view)?view.worldPoint(mouse,1.13):{x:point.x,y:point.y+27/project}
 const a=Math.atan2(aimPt.y-p.y,aimPt.x-p.x)
 socket.emit('castSkill',slot,a,aimPt.x,aimPt.y)
}
function selectPath(){
 $('#seedBox').hidden=!chapter
 $('#story').setAttribute('aria-pressed',String(chapter&&!campaign))
 $('#campaign').setAttribute('aria-pressed',String(campaign))
 $('#endless').setAttribute('aria-pressed',String(!chapter))
 $('#branches').hidden=$('#hint').hidden=!chapter
 $('#branches').replaceChildren()
 for(let i=0;i<2;i++){
  const line=paths[pathOf(role,i)]
  const btn=document.createElement('button')
  btn.innerHTML='<strong>'+line.name+'</strong><small>'+line.focus+'</small>'
  btn.title=line.rule
  btn.setAttribute('aria-pressed',String(i===branch))
  btn.onclick=()=>{branch=i;selectPath();chime();if(!syncingProfile)hall?.saveProfile({last_branch:branch})}
  $('#branches').append(btn)
 }
 const line=paths[pathOf(role,branch)]
 $('#hint').textContent=line.tip
 $('#pathGuide').textContent=chapter?line.name+'　·　'+line.rule+
  (role==='control'||role==='healer'?' 单人第一章直击伤害提高 20%。':''):'无尽试炼不启用流派和房间奖励。'
 if(!dead){
  $('#go span').textContent=activeRun?.started?'继续当前对局':activeRun&&!activeRun.started?'返回组队大厅':ticket&&!socket.connected?'重返小队':campaign?'开启双章远征':chapter?'进入第一章':'开始试炼'
 }
}
function changeMode(flag:boolean,both=false){
 if(flag===chapter&&both===campaign)return
 campaign=both
 if(socket.active)socket.disconnect()
 clearConnection();interrupted=false
 forget();chapter=flag;selectPath()
 if(!syncingProfile)hall?.saveProfile({last_mode:campaign?'campaign':chapter?'story':'endless'})
}
$('#campaign').onclick=()=>changeMode(true,true)
$('#story').onclick=()=>changeMode(true)
$('#endless').onclick=()=>changeMode(false)
function pick(next:Role){
 role=next;selectPath()
 const job=jobs[role]
 document.documentElement.style.setProperty('--accent',job.color)
 document.body.dataset.role=role
 for(const button of document.querySelectorAll<HTMLButtonElement>('#jobs button'))button.setAttribute('aria-pressed',String(button.dataset.role===role))
 const sk=job.skills
 $('#talent strong').textContent='Q '+sk[0].name+' · W '+sk[1].name+' · E '+sk[2].name+' · R '+sk[3].name
 $('#talent span').textContent=job.detail+'（R 大招：'+sk[3].detail+'）'
 $('#jobGuide').textContent=job.title+'　·　'+job.hp+' 生命。'+sk.map(s=>s.key+' '+s.name+'（'+s.detail+'）').join('；')+'。'
 qwerBar.replaceChildren()
 skillButtons=sk.map((s,idx)=>{
  const btn=document.createElement('button')
  btn.className='skillBtn'+(idx===3?' ult':'')
  const keyLabel=prefs.controlMode==='wasd'?String(idx+1):displayKey('Skill'+s.key)
  btn.innerHTML='<i></i><b>'+keyLabel+'</b><em>'+s.name+'</em><span></span>'
  btn.title=s.key+' · '+s.name+'（冷却 '+s.cd+' 秒 · '+s.mp+' 魔力）\n'+s.detail
  btn.setAttribute('aria-label',s.name)
  btn.onclick=()=>{btn.blur();castClassSkill(idx)}
  qwerBar.append(btn)
  return btn
 })
 $('#slots').replaceChildren()
 job.attacks.forEach((n,i)=>{
 const el=document.createElement('button')
 el.title=n+' · '+tips[role][i]+' · 8 魔力';el.setAttribute('aria-label',n)
 el.innerHTML='<b>'+(i+1)+'</b>';el.style.backgroundPosition=(i%3*50)+'% '+(i<3?0:100)+'%'
 if(role!=='mage'){
  const symbols=['M24 4 L34 24 L24 44 L14 24 Z M24 13 L20 24 L24 35 L28 24 Z','M24 4 L29 19 L24 35 L19 19 Z M4 12 L16 21 L19 36 L7 27 Z M44 12 L32 21 L29 36 L41 27 Z','M24 3 L41 23 L24 43 L7 23 Z M24 10 L13 23 L24 36 L35 23 Z M24 16 L30 23 L24 30 L18 23 Z']
  el.innerHTML+='<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="'+symbols[i]+'"/></svg>'
 }
 el.onclick=()=>{el.blur();choose(i);chime()}
 $('#slots').append(el)
})
 choose(0)
 if(dead&&socket.connected)socket.emit('role',role)
}
for(const key of roles){
 const option=document.createElement('button')
 option.dataset.role=key;option.style.setProperty('--job',jobs[key].color)
 option.innerHTML=emblem(key)+'<strong>'+jobs[key].name+'</strong><small>'+jobs[key].summary+'</small>'
 option.onclick=()=>{pick(key);option.blur();unlock();chime();if(!syncingProfile)hall?.saveProfile({last_role:key})}
 $('#jobs').append(option)
}
let pending:Entry|undefined,continuing:Entry|undefined,paused=false
function refreshRuns(){
 const btn=$('#continueRun')
 if(activeRun?.started&&!socket.connected){
  const mLabel=activeRun.mode==='campaign'?'双章远征':activeRun.mode==='endless'?'无尽试炼':'第一章'
  const rLabel=jobs[activeRun.job as Role]?.name||''
  btn.hidden=false
  btn.textContent='继续对局 · '+mLabel+(rLabel?' · '+rLabel:'')
  btn.onclick=()=>{hall?.resumeActive()}
 }else{
  btn.hidden=true
 }
}
function exitToMenu(){
 forget();room=''
 selectPath();refreshRuns()
 void hall?.refreshState()
}
function saveAndLeave(){
 if(!socket.connected||!w||pending)return
 const p=w.people[memberId]
 if(!p)return
 resetInput()
 const info=entry(w,p,room,memberId,ticket)
 if(!room.startsWith("@")&&!remember(info)){alert('浏览器无法保存重返信息，本局尚未退出。');return}
 pending=info
 socket.emit('suspend')
}
for(const el of document.querySelectorAll<HTMLButtonElement>('.saveRun'))el.onclick=saveAndLeave
socket.on('suspended',last=>{
 paused=true
 if(pending&&!room.startsWith("@"))remember(pending)
 pending=undefined
 toast(last?'已保存 · 24 小时内可继续':'已离开 · 小队仍在线，席位保留 90 秒')
})
socket.on('saveError',reason=>{
 if(pending){discard(pending.id);pending=undefined}
 if(String(reason).includes('登录')){
  hall?.openAuth(String(reason))
  return
 }
 if(dialog.open||atlas.open)alert(reason)
 else toast(reason)
})
socket.on('missingSave',()=>{
 if(continuing)discard(continuing.id)
 continuing=undefined;paused=true
 toast('存档已失效或本局已结束')
})
window.addEventListener('storage',refreshRuns)
pick(role)
refreshRuns()
if(ticket)$('#go span').textContent='重返小队'
$('#atlasExit').onclick=$('#back').onclick=$('#leaveRun').onclick=()=>{
 discard(memberId)
 atlas.close();dialog.close();socket.disconnect();exitToMenu();view.reset()
 rewards.hide();selectPath()
}
function display(play:boolean){
 preview.hidden=!spatial||socket.connected
 menu.hidden=play
 $('#saveBox').hidden=!play
 $('#leaveRun').hidden=!play
 if(!play){$('#saveMessage').hidden=true;refreshRuns()}
 hud.hidden=!play
 $('#invite').hidden=$('#help').hidden=!play
}
$('#go').onclick=async()=>{
 unlock()
 if(!hall?.isLoggedIn()){hall?.openAuth('请先登录账号后再开始游戏');return}
 const label=$('#go span')
 label.textContent='准备中'
 try{await view.ready}catch{label.textContent='载入失败';toast('素材载入失败，请刷新页面重试');selectPath();return}
 resetInput()
 chime()
 if(dead&&socket.connected){socket.emit('restart',saved(role));return}
 if(socket.connected){display(true);return}
 if(activeRun?.started){
  if(hall.resumeActive())return
 }
 if(activeRun&&!activeRun.started){
  selectPath()
  hall.openHall('队伍')
  toast('你已在组队房间中，请在远征大厅开始挑战或离开队伍')
  return
 }
 if(socket.active)socket.disconnect()
 clearConnection()
 if(!room.startsWith('@')){
  const res=await hall.startSolo({
   mode:campaign?'campaign':chapter?'story':'endless',
   job:role,
   branch,
   seed:seed.value
  })
  if(!res?.ok||!res.code){
   selectPath()
   toast(res?.error||'无法创建对局，请稍后重试')
   return
  }
  room=res.code
  ticket=''
 }
 socket.auth={campaign,token:sessionToken(),room,ticket,continueOnly:!!continuing,role,chapter,branch,seed:seed.value,kit:saved(role)}
 socket.connect()
}
function atlasSend(action:string,from:number,i:number){socket.emit(action,from,i)}
function previewRoad(){
 if(!w?.route||!memberId||bench.open||dialog.open||armory.open)return
 if(atlas.open){if(!$('#atlasClose').hidden)atlas.close();return}
 resetInput();chart(w,memberId,atlasSend,true)
}
$('#previewRoad').onclick=$('#atlasOpen').onclick=previewRoad
socket.on('world',(v:World)=>{
 if((v as any).route==='__same__'&&w)v.route=w.route
 if((v as any).terrain==='__same__'&&w)v.terrain=w.terrain
 const p=v.people[memberId!]
 if(!p)return
 ambience(v,w,memberId)
 const status=v.checkpoint
 const ended=['won','lost'].includes(v.stage)||!v.room&&!Object.values(v.people).some(q=>q.hp)
 if(ended){theme('menu');discard(memberId)}
 if(ended&&room.startsWith('@')){
  w=v;resetInput();dialog.close();atlas.close();bench.close();armory.close();rewards.hide()
  report(v,p,()=>{$('#leaveRun').click();$('#account').click()})
  return
 }
 $('#saveLoot').hidden=ended
 const labelSave=status?.error?'存档写入失败，请检查 MySQL 连接':status?.saved?'最近保存 · '+new Date(status.saved).toLocaleTimeString('zh-CN'):''
 if($('#saveTime').textContent!==labelSave)$('#saveTime').textContent=labelSave
 const warning=status?.error?labelSave:status?.waiting?'等候队友重返 · '+status.waiting+' 秒':''
 const tip=$('#saveMessage')
 tip.hidden=!warning
 if(tip.textContent!==warning)tip.textContent=warning
 const start=!w||w.room!==v.room
 if(start&&p.path>=0)branch=p.path%2
 if(start||v.stage==='fight'&&w?.stage!=='fight'){view.reset();hits=new Hits();resetInput();clearDrafts();socket.auth={campaign:v.campaign,token:sessionToken(),room,ticket,role:p.role,chapter:!!v.room,branch,seed:v.route?.seed}}
 if(w&&(w.stage!==v.stage||w.room!==v.room||w.people[memberId!]?.hp&&!p.hp)){bench.close();armory.close()}
 const previous=w?.people[memberId!]
 if(v.room&&previous&&p.found>previous.found&&v.stage==='fight')toast((p.blessing!==previous.blessing?'守门人赐福 · ':'符文入袋 · ')+runeLabel(p.lastRune))
 if(previous&&v.stage==='fight'&&p.lootCount>previous.lootCount)toast('获得个人装备　·　按 C 查看')
 if(dead&&p.hp)clearDrafts()
 const transit=v.stage==='route'||v.stage==='visit'
 if(!transit&&w?.stage!==v.stage)atlas.close()
 if(v.route&&v.stage==='fight'&&w?.stage==='route'&&v.route.lastTie)toast('平票抽签 · 进入下一场战斗')
 w=v
 if(v.stage!=='fight'){
  const offline=v.offline.map(q=>(q.slot+1)+' 号离线 '+q.seconds+'s').join(' · ')
  const line=offline?offline+'　·　仅等待在线队员':''
  const note=$(transit?'#awayRoute':'#awayLoot')
  if(note.textContent!==line)note.textContent=line
 }
 $('#atlasOpen').hidden=!v.route
 if(transit){
  if(!atlas.open){resetInput();dialog.close()}
  rewards.hide();hud.hidden=menu.hidden=$('#help').hidden=$('#invite').hidden=true
  chart(v,memberId!,atlasSend);return
 }
 renderGear(v,p,gearAction)
 updateMarket(v,p,(action,i)=>socket.emit('trade',v.room,action,i,p.rerolls))
 if(v.room&&v.stage!=='fight'){
  if($('#loot').hidden){resetInput();dialog.close()}
  menu.hidden=true;hud.hidden=true
  $('#help').hidden=$('#invite').hidden=true
  rewards.update(v,p,(r,i)=>socket.emit('choice',r,i))
  return
 }
 if(!$('#loot').hidden)rewards.hide()
 const end=Object.values(v.people).every(q=>q.hp<=0)
 if(end&&!dead&&spatial){
  if(!waitingForDeath)waitingForDeath=performance.now()+875
  if(performance.now()<waitingForDeath)return
 }
 if(!end){
  waitingForDeath=0
  if(role!==p.role)pick(p.role)
  if(chapter!==!!v.room){chapter=!!v.room;selectPath()}
 }
 if(end&&!dead){
  resetInput()
  $('h1').textContent='试炼结束'
  $('#outcome').hidden=false
  $('#outcome').textContent='存活 '+Math.floor(v.ticks/30)+' 秒　·　击杀 '+p.kills+' 只噬魂者'
  $('#go span').textContent='再来一局'
 }
 if(!end&&(dead||!menu.hidden)&&!start)view.reset()
 dead=end
 display(!dead)
 if(dead)return
 partyHud(v,p,spatial,view.veil.map)
 if(previous&&!previous.hp&&p.hp)toast('已被救起 · 短暂无敌')
 if(previous&&p.rescues>previous.rescues)toast('救援成功')
 if(previous?.hp&&!p.hp)resetInput()
 $('#status').textContent='房间 '+room+'　·　'+Object.keys(v.people).length+'/'+expedition.party+' 人'
 const seconds=Math.floor(v.ticks/30)
 $('#clock').textContent=[Math.floor(seconds/60),seconds%60].map(x=>String(x).padStart(2,'0')).join(':')
 $('#jobLabel').textContent=jobs[p.role].name
 $('#score').textContent='击杀  '+p.kills
 showHud(v,p);showSpell(p)
 const jobSkills=jobs[p.role].skills
 for(let idx=0;idx<4;idx++){
  const btn=skillButtons[idx]
  if(!btn)continue
  const cd=p.cds?.[idx]||0
  const total=p.cdTotals?.[idx]||Math.round(jobSkills[idx].cd*30)
  const noMana=p.mp<jobSkills[idx].mp
  btn.querySelector<HTMLElement>('i')!.style.height=(cd&&total?(cd/total*100):0)+'%'
  btn.querySelector<HTMLElement>('span')!.textContent=cd?(cd/30).toFixed(1):''
  btn.classList.toggle('cooling',cd>0)
  btn.classList.toggle('noMana',!cd&&noMana)
  btn.setAttribute('aria-disabled',String(cd>0||noMana||!!p.chill))
 }
 for(const [el,val] of [['#health',p.hp],['#mana',p.mp]] as const){
  $(el+' div').style.height=(el==='#health'?val/p.maxHp*100:val/p.maxMp*100)+'%'
  $(el+' span').textContent=''+(el==='#health'?Math.ceil(val):Math.floor(val))
 }
 $('#evade i').style.width=(1-p.cd/(p.dashTotal||evadeTime(p)))*100+'%'
 $('#evade span').textContent=p.cd?'闪避　'+(p.cd/30).toFixed(1)+' s':displayKey('Space')+'　闪避'
 view.snapshot(v,memberId!,shake.checked)
 if(previous&&!previous.hp&&p.hp){hits=new Hits();sent=''}
 hits.read(v,memberId!,performance.now())
 const pending=[p.request?displayKey('KeyQ'):'',p.spellAim!=null?displayKey('KeyE'):''].filter(Boolean).join(' + ')
 const label=pending?pending+' 已预输入':''
 if($('#queued').textContent!==label)$('#queued').textContent=label
})
socket.on('closed',()=>{forget();toast('这支小队已经通过第一间，已为你准备返回大厅');room='';void hall?.refreshState()})
socket.on('full',()=>toast('房间已满，请选择其他房间'))
socket.on('connect_error',err=>{
 const status=(err as Error&{description?:unknown}).description
 problem=!navigator.onLine?'浏览器处于离线状态':
  err.message==='timeout'?'连接超时，请检查游戏服务是否响应':
  typeof status==='number'&&status>0?'Socket.IO 握手失败，HTTP '+status+'，请检查端口和服务版本':
  '无法连接游戏服务，请检查服务窗口和端口'
 if(!socket.active)exhausted=true
 reportConnection()
})
socket.on('disconnect',reason=>{
 if(reason==='io client disconnect'||reason==='io server disconnect'){
  clearConnection();interrupted=false;return
 }
 interrupted=true
 const mine=w?.people[memberId]
 if(!room.startsWith('@')&&mine&&w&&w.stage!=='lost'&&w.stage!=='won'&&!dead)
  remember(entry(w,mine,room,memberId,ticket))
 pending=undefined
 problem=reason==='ping timeout'?'服务心跳超时':'游戏连接中断'
 reportConnection()
})
socket.on('disconnect',()=>{theme('menu');hideReport();document.body.classList.remove('accountFight');dialog.close();atlas.close();armory.close();clearDrafts();bench.close();rewards.hide();waitingForDeath=0;resetInput();w=undefined;dead=false;display(false);$('#go span').textContent='重新连接';$('#outcome').hidden=true;$('h1').textContent='符文铸师'
 if(paused){paused=false;exitToMenu()}
 else if(continuing&&!socket.active){continuing=undefined;exitToMenu()}
 else void hall?.refreshState()
})
let sent='',sentAt=0
function resetInput(){
 keys.clear();cast=walking=roll=false;dest=undefined;sent=''
 if(socket.connected&&w?.stage==='fight')socket.emit('cancel')
 send()
}
function pointer(e:PointerEvent){mouse={x:e.clientX,y:e.clientY}}
const game=$('#game')
game.oncontextmenu=e=>e.preventDefault()
game.onpointerdown=e=>{
 if(dialog.open||!menu.hidden||!$('#loot').hidden)return
 pointer(e)
 if(e.button===0)cast=true
 if(e.button===2){walking=true;dest=view.worldPoint(mouse);if(w)clearPosts(dest,w)}
 send()
}
window.onpointermove=pointer
window.onpointerup=e=>{
 if(e.button===0)cast=false
 if(e.button===2)walking=false
 send()
}

function gearAction(action:string,uid:number,revision:number){
 socket.emit('gear',w?.room,action,uid,revision,(ok:boolean)=>{
  if(!ok)$('#gearTip').textContent='装备状态已变化，请重新选择。'
 })
}
function toggleHomeStash(){
 if(!hall?.isLoggedIn()){hall?.openAuth('请先登录账号查看装备库');return}
 if(stashDialog.open){stashDialog.close();return}
 openStash(stashData,async(act,uid)=>{
  const r=await hall.stashAction(act,uid)
  if(r.error){setStashTip(r.error);return}
  if(r.stash){stashData=r.stash;renderStash(stashData);updateStashButton()}
  if(r.xpGained)setStashTip('分解成功！获得账号经验 +'+r.xpGained+' XP')
  else if(act==='wear')setStashTip('已穿戴，进入单人或多人副本后自动生效')
  else if(act==='remove')setStashTip('已卸下，放回装备库背包')
  else if(act==='lock')setStashTip('已切换锁定状态')
 })
}
function updateStashButton(){
 const wornCount=stashData.worn.filter(u=>u&&stashData.items.some(x=>x.uid===u)).length
 $('#openStash').textContent='C　装备库'+(stashData.items.length?' ('+wornCount+'/'+stashData.items.length+')':'')
}
$('#openStash').onclick=toggleHomeStash
function toggleGear(){
 if(!menu.hidden){toggleHomeStash();return}
 if(armory.open){armory.close();return}
 const p=w?.people[memberId!]
 if(!w||!p||dialog.open||bench.open||!(w.stage==='pick'?!p.ready:w.stage==='fight'&&p.hp))return
 resetInput();openGear(w,p,gearAction)
}
$('#equipment').onclick=$('#restGear').onclick=toggleGear
function openBench(){
 if(dialog.open||!gallery.hidden)return
 if(bench.open){bench.close();return}
 const p=dead?undefined:w?.people[memberId!]
 if(p&&(w?.stage==='pick'?p.ready:w?.stage!=='fight'||!p.hp))return
 resetInput()
 assemble(role,p,chapter,(kit,ack)=>{
  if(p)socket.emit('equip',kit,ack)
  else{
   if(dead&&socket.connected)socket.emit('role',role)
   ack(true)
  }
 })
}
$('#dismiss').onclick=()=>bench.close()
$('#prepare').onclick=$('#formulaBar').onclick=$('#restForge').onclick=openBench
hall=mountHall((code,job,story,both,savedBranch=0)=>{
 if(socket.connected)return
 forget();continuing=undefined;room=code;campaign=both;chapter=story;branch=savedBranch;pick(job);selectPath()
 if(socket.active)socket.disconnect()
 clearConnection()
 socket.auth={campaign,token:sessionToken(),room,ticket:'',continueOnly:false,role:job,chapter:story,branch:savedBranch,seed:seed.value,kit:saved(job)}
 socket.connect()
},()=>seed.value,{
 getBranch:()=>branch,
 onState:r=>{
  activeRun=r.m||null
  if(r.stash){
   stashData=r.stash
   updateStashButton()
   if(stashDialog.open)renderStash(stashData)
  }
  if(!profileLoaded&&r.profile){
   profileLoaded=true
   syncingProfile=true
   try{
    if(r.profile.prefs){
     applyPrefs(r.profile.prefs)
     quality.value=prefs.quality;meter.checked=prefs.fps;feedback.checked=prefs.feedback;resolution()
    }
    if(r.profile.kits)importKits(r.profile.kits)
    if(!socket.connected){
     const pm=r.profile.last_mode
     if(pm==='endless'||pm==='campaign'||pm==='story'){
      campaign=pm==='campaign';chapter=pm!=='endless'
     }
     if(r.profile.last_branch===0||r.profile.last_branch===1)branch=r.profile.last_branch
     if(r.profile.last_role&&roles.includes(r.profile.last_role))pick(r.profile.last_role)
     else selectPath()
    }
   }finally{syncingProfile=false}
  }
  refreshRuns()
  if(!socket.connected&&!dead)selectPath()
 },
 onLogout:()=>{
  activeRun=null
  stashData={items:[],worn:[0,0,0,0,0,0]}
  updateStashButton()
  if(stashDialog.open)stashDialog.close()
  profileLoaded=false
  if(socket.connected||socket.active)socket.disconnect()
  forget();room=''
  refreshRuns();selectPath()
 }
})
onPrefsSaved(raw=>hall.saveProfile({prefs:raw}))
onKitsSaved(raw=>hall.saveProfile({kits:raw}))
window.onkeydown=e=>{
 const code=action(e.code);if(document.querySelector('#preferences[open]'))return
 if(!document.getElementById('authGate')?.hidden)return
 if(document.querySelector('#hall[open],#finalReport[open]')||e.target instanceof HTMLInputElement)return
 if(shelf.open||stashDialog.open){if(e.key==='Escape'&&stashDialog.open)stashDialog.close();return}
 if(e.target===seed)return
 if(code==='Tab'&&w?.route&&!e.repeat){e.preventDefault();previewRoad();return}
 if(atlas.open)return
 if(code==='KeyC'&&!e.repeat){toggleGear();return}
 if(armory.open)return
 if(code==='KeyB'&&!e.repeat){openBench();return}
 if(bench.open)return
 if(!gallery.hidden){if(e.key==='Escape')leave();return}
 if(dialog.open||!menu.hidden||!$('#loot').hidden)return
 if(!e.repeat&&code==='KeyG'&&w?.stage==='fight')socket.emit('signal',view.worldPoint(mouse))
 if(!e.repeat&&code==='KeyF'&&w?.stage==='fight'){
  if(w.terrain)socket.emit('interact',w.terrain.key)
  if(Object.entries(w.people).some(([pid,q])=>pid!==memberId&&q.hp<=0)){
   resetInput();socket.emit('rescue',true);return
  }
 }
 if(code==='SkillQ'&&!e.repeat){castClassSkill(0);return}
 if(code==='SkillW'&&!e.repeat){castClassSkill(1);return}
 if(code==='SkillE'&&!e.repeat){castClassSkill(2);return}
 if(code==='SkillR'&&!e.repeat){castClassSkill(3);return}
 if(code==='SpellD'&&!e.repeat){send(true);return}
 if(code==='KeyM'&&!e.repeat)view.veil.map=!view.veil.map
 if(code==='Space'){e.preventDefault();if(!e.repeat)roll=true}
 if(prefs.controlMode!=='wasd'&&/^[1-6]$/.test(e.key)&&+e.key<=jobs[role].attacks.length&&!e.repeat)choose(+e.key-1)
 keys.add(code);if(!e.repeat)send()
}
window.onkeyup=e=>{const code=action(e.code);if(code==='KeyF'&&socket.connected)socket.emit('rescue',false);keys.delete(code);send()}
window.onblur=resetInput
function send(spell=false){
 const p=w?.people[memberId!]
 if(!socket.connected||!p||dead||w?.stage!=='fight')return
 const k=(s:string)=>prefs.controlMode==='wasd'?+keys.has('Key'+s):0
 let x=k('D')-k('A'),y=k('S')-k('W')
 const point=view.worldPoint(mouse)
 if(walking){dest={...point};clearPosts(dest,w)}
 if(x||y){
  dest=undefined
  if(spatial)({x,y}=relative(x,y))
 }
 if(dest){
  const l=Math.hypot(dest.x-p.x,dest.y-p.y)
  if(l<12)dest=undefined
  else {({x,y}=toward(p,dest,w))}
 }
 const aim=isDungeon(view)?view.worldPoint(mouse,1.13):{x:point.x,y:point.y+27/project}
 const a=Math.atan2(aim.y-p.y,aim.x-p.x)
 if(spell&&p.hp){
  if(p.chill)toast('冻结中')
  else if(p.spellCD>feel.queue)toast('法术冷却中')
  else if(p.mp<recipe(p.role,p.kit,p.bag).cost)toast('魔力不足')
  else socket.emit('spell',a)
 }
 const packet={x,y,a,cast,roll,b,walk:keys.has('ShiftLeft')||keys.has('ShiftRight')}
 // Ignore subpixel camera drift while idle. Always send the original angle.
 const key=JSON.stringify(!cast&&!roll&&!x&&!y?{...packet,a:a.toFixed(4)}:packet),now=performance.now()
 if(!roll&&key===sent&&now-sentAt<feel.heartbeat)return
 sent=key;sentAt=now
 socket.emit('input',packet)
 roll=false
}
setInterval(send,50)
let previous=performance.now()
function frame(time:number){
 const delta=Math.min(100,time-previous)
 previous=time
 if(!gallery.hidden)animateDemo(time,delta)
 else if(menu.hidden&&w?.stage==='fight'&&memberId&&$('#loot').hidden){
  if(!document.hidden&&monitor.sample(delta))resolution()
  view.draw(context,time,delta,w,memberId,dest)
  if(w.act===2){
   const c=context
   c.save();c.resetTransform()
   const gradient=c.createRadialGradient(innerWidth/2,innerHeight/2,0,innerWidth/2,innerHeight/2,Math.hypot(innerWidth,innerHeight)/2)
   gradient.addColorStop(0,'#3abaff08');gradient.addColorStop(1,w.room===2?'#89d8df73':'#316ab64a')
   c.fillStyle=gradient;c.fillRect(0,0,innerWidth,innerHeight)
   c.fillStyle='#d9faffac'
   const storm=w.mobs.some(m=>m.crown===3)
   for(let i=0;i<(storm?128:54);i++){
    const x=(innerWidth+(i*193+time*(storm?.19:.032))%innerWidth+7*Math.sin(i+time*.001))%innerWidth
    const y=(i*89+time*(.04+.009*(i%6)))%innerHeight
    c.fillRect(x,y,storm?4:1.5,1+i%3)
   }
   if(w.room===1&&w.roomTime<100){
    c.textAlign='center';c.font='bold 24px serif';c.shadowBlur=7;c.shadowColor='#071829';c.fillStyle='#d6f7ff'
    c.fillText('第二章　·　霜骨深渊',innerWidth/2,innerHeight*.28)
   }
   c.restore()
  }
  if(feedback.checked&&!dead)hits.draw(context,mouse.x,mouse.y,time)
 }
 requestAnimationFrame(frame)
}
requestAnimationFrame(frame)