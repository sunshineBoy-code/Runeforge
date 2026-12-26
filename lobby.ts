import {medal} from './sound.ts'
import {book} from './book.ts'
import {social as cfg} from './social.ts'
import {io} from './ws-client.ts'
import {jobs,roles,type Role} from './roles.ts'
import {formatBonus,type Progression} from './progression.ts'
import './lobby.css'

const key='spell-session'
export const sessionToken=()=>localStorage.getItem(key)||''
const esc=(v:any)=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const title=(r:Role)=>jobs[r].title

export interface HallProfile{
 last_role?:Role
 last_mode?:'story'|'campaign'|'endless'
 last_branch?:number
 prefs?:string|null
 kits?:string|null
}

export interface HallCallbacks{
 onState?:(state:any)=>void
 onLogout?:()=>void
 getBranch?:()=>number
}

export interface HallApi{
 isLoggedIn:()=>boolean
 openAuth:(msg?:string)=>void
 openHall:(targetTab?:string)=>void
 startSolo:(opts:{mode:'story'|'campaign'|'endless',job:Role,branch:number,seed:string})=>Promise<any>
 resumeActive:()=>boolean
 abandonActive:()=>Promise<boolean>
 saveProfile:(patch:Partial<HallProfile>)=>void
 refreshState:()=>Promise<void>
 waitingRoomCode:()=>string
 stashAction:(action:'wear'|'remove'|'lock'|'salvage',uid:number)=>Promise<any>
}

export function mountHall(
 play:(code:string,job:Role,story:boolean,campaign:boolean,branch?:number)=>void,
 seed:()=>string,
 callbacks:HallCallbacks={}
):HallApi{
 const socket=io('/hall',{autoConnect:false})
 const box=document.createElement('dialog')
 box.id='hall'
 document.body.append(box)

 const userBadge=document.createElement('div')
 userBadge.id='userBadge'
 document.getElementById('menu')?.append(userBadge)

 // Mandatory Login / Register Gate
 const gate=document.createElement('div')
 gate.id='authGate'
 gate.hidden=true
 gate.innerHTML=`<div class="gateCard">
  <svg class="crest"><use href="#crest"/></svg>
  <h2>符文铸师</h2>
  <p class="gateSub">请先登录账号 · 单人与多人进度均将自动云端保存</p>
  <div class="gateTabs" role="tablist">
   <button type="button" id="tabLogin" aria-pressed="true">登录账号</button>
   <button type="button" id="tabRegister" aria-pressed="false">注册新账号</button>
  </div>
  <form id="gateForm" autocomplete="on">
   <input id="gateLogin" name="username" autocomplete="username" placeholder="账号 · 3–32 位字母、数字或下划线" maxlength="32" required>
   <input id="gatePass" name="password" type="password" autocomplete="current-password" placeholder="密码 · 8–128 位" maxlength="128" required>
   <input id="gateNick" name="nickname" placeholder="昵称 · 1–24 字（注册时填写）" maxlength="24" hidden>
   <button type="submit" class="gateSubmit" id="gateSubmit">登录进入圣堂</button>
  </form>
  <p id="gateMsg" role="alert"></p>
 </div>`
 document.body.append(gate)

 let gateMode:'login'|'register'='login'
 const tabLogin=gate.querySelector<HTMLButtonElement>('#tabLogin')!
 const tabRegister=gate.querySelector<HTMLButtonElement>('#tabRegister')!
 const gateForm=gate.querySelector<HTMLFormElement>('#gateForm')!
 const gateLogin=gate.querySelector<HTMLInputElement>('#gateLogin')!
 const gatePass=gate.querySelector<HTMLInputElement>('#gatePass')!
 const gateNick=gate.querySelector<HTMLInputElement>('#gateNick')!
 const gateSubmit=gate.querySelector<HTMLButtonElement>('#gateSubmit')!
 const gateMsg=gate.querySelector<HTMLElement>('#gateMsg')!

 function setGateMode(next:'login'|'register'){
  gateMode=next
  tabLogin.setAttribute('aria-pressed',String(next==='login'))
  tabRegister.setAttribute('aria-pressed',String(next==='register'))
  gateNick.hidden=next!=='register'
  gateNick.required=next==='register'
  gatePass.autocomplete=next==='register'?'new-password':'current-password'
  gateSubmit.textContent=next==='register'?'注册并进入圣堂':'登录进入圣堂'
  gateMsg.textContent=''
 }
 tabLogin.onclick=()=>setGateMode('login')
 tabRegister.onclick=()=>setGateMode('register')

 function showGate(msg=''){
  gateMsg.textContent=msg
  gate.hidden=false
  if(!socket.connected)socket.connect()
  setTimeout(()=>gateLogin.focus(),50)
 }
 function hideGate(){
  gate.hidden=true
  gateMsg.textContent=''
 }

 const field=(name:string)=>box.querySelector<HTMLInputElement>('#h'+name)?.value||''
 let reportData:any,mode='story'
 let data:any,tab='队伍',chosen='',notice='',last='',invite='',waiting=false
 let authed=false
 let pendingJoinCode=new URLSearchParams(location.search).get('join')||''
 if(!/^@[a-f0-9]{31}$/.test(pendingJoinCode))pendingJoinCode=''

 const dock=document.createElement('details')
 dock.id='partyTalk'
 dock.innerHTML='<summary>队伍消息</summary><div></div><input maxlength="100" placeholder="输入消息后按回车">'
 document.body.append(dock)
 const talk=dock.querySelector('input')!
 talk.onkeydown=async e=>{
  if(e.key!=='Enter'||e.isComposing)return
  const r=await call('chat',{text:talk.value})
  if(r.error)dock.querySelector('summary')!.textContent=r.error
  else{talk.value='';dock.querySelector('summary')!.textContent='队伍消息'}
 }

 function ensureConnected():Promise<boolean>{
  if(socket.connected)return Promise.resolve(true)
  return new Promise(resolve=>{
   let done=false
   const finish=(ok:boolean)=>{if(!done){done=true;clearTimeout(timer);resolve(ok)}}
   const timer=window.setTimeout(()=>finish(false),6000)
   socket.on('connect',()=>finish(true))
   socket.connect()
  })
 }

 async function call(op:string,extra:any={}):Promise<any>{
  if(!socket.connected){
   const ok=await ensureConnected()
   if(!ok)return {error:'无法连接游戏服务，请稍后重试'}
  }
  return new Promise(resolve=>socket.timeout(6000).emit('action',{op,token:sessionToken(),...extra},(e:any,r:any)=>resolve(e?{error:'服务连接超时'}:r)))
 }

 function updateAccountHeader(r:any){
  if(!r?.u){
   document.getElementById('account')!.textContent='◆　请先登录'
   userBadge.innerHTML=''
   userBadge.title=''
   return
  }
  const prog:Progression|undefined=r.progression
  const lvTag=prog?'Lv.'+prog.level+' ':''
  const count=(r.inv?1:0)+r.friends.filter((f:any)=>!f.accepted&&f.sender!==r.u.id).length
  document.getElementById('account')!.textContent='◆　'+lvTag+r.u.nick+' · 账号与组队'+(count?' • '+count:'')
  const wins=Number(r.stats?.wins||0),kills=Number(r.stats?.kills||0)
  if(prog){
   const pct=Math.round(prog.progress*100)
   userBadge.innerHTML='<b>Lv.'+prog.level+' · '+esc(prog.title)+'</b><span class="xpBar"><i style="width:'+pct+'%"></i></span><span>通关 '+wins+' · 击杀 '+kills+(r.m?.started?' · 有未完成对局':'')+'</span>'
   userBadge.title='局外加成：'+formatBonus(prog.bonus)+(prog.maxLevel?'（已满级）':' · 距升级还差 '+(prog.need-prog.into)+' 经验')
  }else{
   userBadge.textContent='通关 '+wins+'　·　击杀 '+kills+(r.m?.started?'　·　有未完成对局':'')
  }
 }

 function draw(){
  const focused=document.activeElement as HTMLElement
  const savedFields=Array.from(box.querySelectorAll('input')).filter(i=>['htext','hpass','htitle','hfriend'].includes(i.id)).map(i=>[i.id,i.value])

  const d=data,m=d?.m
  const heroes=d?.chars.map((c:any)=>'<option value="'+c.id+'" '+(chosen==c.id?'selected':'')+'>'+esc(c.name)+' · '+title(c.job)+'</option>').join('')
  const select='<select id="hcid">'+(heroes||'<option value="">请先创建角色</option>')+'</select>'
  const btn=(op:string,label:string,val:any='')=>'<button data-op="'+op+'" data-value="'+esc(val)+'">'+label+'</button>'
  const line=(a:string,b:string)=>'<div class="hrow"><span>'+a+'</span>'+b+'</div>'
  let body=''
  if(!d)body='<h2>登录圣堂</h2><input id="hlogin" placeholder="账号 · 字母、数字或下划线" maxlength="32"><input type="password" id="hpassword" placeholder="密码 · 至少 8 位" maxlength="128"><input id="hnick" placeholder="昵称 · 注册时填写" maxlength="24">'+btn('login','登录')+btn('register','注册新账号')
  else{
   const prog:Progression|undefined=d.progression
   const lvCard=prog
    ?'<section class="levelCard"><div class="hrow"><strong>Lv.'+prog.level+' · '+esc(prog.title)+'</strong><small>'+(prog.maxLevel?'已达满级 · 总经验 '+prog.xp:'经验 '+prog.into+' / '+prog.need)+'</small></div><div class="xpBar large"><i style="width:'+Math.round(prog.progress*100)+'%"></i></div><small class="bonusLine">局外属性加成：'+esc(formatBonus(prog.bonus))+'</small></section>'
    :''
   body=line('<strong>'+esc(d.u.nick)+'</strong>',btn('logout','退出登录'))+lvCard+'<nav>'+['队伍','角色','好友','消息','战绩','成就','排行'].map(t=>btn('tab',t===tab?'◆ '+t:t,t)).join('')+'</nav>'
   if(tab==='角色')body+='<h3>我的角色　'+d.chars.length+' / 4</h3>'+d.chars.map((c:any)=>line(esc(c.name)+' · '+title(c.job),btn('delete','删除',c.id))).join('')+'<input id="hname" placeholder="新角色姓名" maxlength="24"><select id="hjob">'+roles.map(r=>'<option value="'+r+'">'+title(r)+'</option>').join('')+'</select>'+btn('create','创建角色')
   if(tab==='队伍'){
    if(m){
     body+='<h3>'+(m.mode==='campaign'?'双章 · ':m.mode==='endless'?'无尽 · ':'第一章 · ')+esc(m.title||'灰烬圣堂')+'　·　'+(m.started?'对局中':'等待出发')+'</h3>'+d.team.map((p:any)=>line(esc(p.name)+' · '+title(p.job)+' · '+p.status,(p.uid===m.host?'房主':p.ready?'已准备':'未准备')+(!m.started&&d.u.id===m.host&&p.uid!==d.u.id?btn('transfer','转让',p.uid)+btn('kick','移出',p.uid):''))).join('')
     body+=m.started?btn('play',m.entered?'重返对局':'进入战斗')+btn('abandon','放弃本局'):m.host===d.u.id?btn('start','开始挑战'):btn('ready',m.ready?'取消准备':'准备')
     if(!m.started&&d.u.id===m.host)body+=btn('copyRoom','复制邀请链接')+btn('disband','解散队伍')
     body+='<section class="talk">'+d.lines.map(esc).join('<br>')+'</section><input id="htext" maxlength="100" placeholder="队伍消息 · 回车发送">'+btn('chat','发送')
     if(!m.entered&&!m.started)body+=btn('leave','离开队伍')
    }else if(!heroes)body+='<p>创建你的第一名角色以加入或创建多人队伍，或直接返回主界面点击开始进行单人试炼。</p>'+btn('tab','前往创建角色','角色')
    else body+='<h3>选择远征</h3><select id="hmode"><option value="story">第一章 · 灰烬圣堂</option><option value="campaign">双章远征 · 霜骨深渊</option><option value="endless">无尽试炼</option></select>'+select+'<input id="htitle" maxlength="24" placeholder="房间名"><input id="hpass" type="password" maxlength="32" placeholder="建房或加入密码 · 留空创建公开房">'+btn('host','创建房间')+(invite?btn('accept','接受邀请',invite):'')+(pendingJoinCode?btn('join','加入链接队伍',pendingJoinCode):'')+'<h3>可加入的队伍</h3>'+(d.rooms.map((r:any)=>line((r.locked?'🔒 ':'')+(r.mode==='campaign'?'双章 · ':r.mode==='endless'?'无尽 · ':'第一章 · ')+esc(r.title||r.nick)+' · '+r.size+' 人',btn('join','加入',r.code))).join('')||'<p>暂无队伍。可以创建房间邀请好友，或返回主界面单人出发。</p>')
   }
   if(tab==='好友')body+='<input id="hfriend" placeholder="好友账号">'+btn('friend','发送申请')+d.friends.map((f:any)=>line(esc(f.nick)+' · '+f.status,f.accepted?(m&&!m.started?btn('invite','邀请',f.id):'')+btn('remove','删除',f.id):f.sender===d.u.id?'已申请':btn('friend','接受',f.login)+btn('reject','拒绝',f.id))).join('')
   if(tab==='消息'){
    const pending=d.friends.filter((f:any)=>!f.accepted&&f.sender!==d.u.id)
    body+=pending.map((f:any)=>line(esc(f.nick)+' 申请好友',btn('friend','接受',f.login)+btn('reject','拒绝',f.id))).join('')
    if(d.inv)body+=line(esc(d.inv.name)+' 邀请你组队',btn('tab','查看邀请','队伍')+btn('decline','拒绝邀请'))
    if(!pending.length&&!d.inv)body+='<p>暂无待处理消息</p>'
   }
   if(tab==='战绩')body+='<h3>通关 '+(+d.stats.wins)+'　击杀 '+(+d.stats.kills)+'　战斗 '+(+d.stats.duration)+' 秒</h3>'
  }
  if(['成就','战绩','排行'].includes(tab)){
   body+=book(tab,reportData)
  }
  box.innerHTML=line('<small>ASH SANCTUM　 /　远征大厅</small>',btn('close','关闭'))+'<p id="hmsg">'+esc(notice)+'</p>'+body
  box.querySelector('[data-op="tab"][data-value="'+tab+'"]')?.setAttribute('aria-current','page')
  const picker=box.querySelector<HTMLSelectElement>('#hmode');if(picker)picker.value=mode
  for(const [id,val] of savedFields){const el=box.querySelector<HTMLInputElement>('#'+id);if(el){el.value=val;if(focused.id===id)el.focus()}}
  const log=box.querySelector('.talk');if(log)log.scrollTop=log.scrollHeight
 }

 async function syncState(force=false){
  if(waiting)return
  if(!sessionToken()){
   authed=false;data=null;updateAccountHeader(null)
   if(box.open)box.close()
   showGate()
   return
  }
  waiting=true
  const r=await call('state')
  waiting=false
  if(r.error){
   if(box.open){notice=r.error;draw()}
   else if(!authed)showGate(r.error)
   return
  }
  if(r.expired){
   localStorage.removeItem(key)
   authed=false;data=null;last=''
   updateAccountHeader(null)
   if(box.open)box.close()
   callbacks.onLogout?.()
   showGate('登录状态已过期，请重新登录')
   return
  }
  const wasAuthed=authed
  authed=true
  hideGate()
  invite=r.inv?.code||''
  updateAccountHeader(r)
  const next=JSON.stringify(r)
  if(force||next!==last){
   last=next;data=r
   if(box.open)draw()
  }
  callbacks.onState?.(r)
  if(!wasAuthed&&pendingJoinCode&&!r.m){
   tab='队伍';notice='收到联机房间邀请，请选择角色加入';box.showModal();draw()
  }
 }

 gateForm.onsubmit=async e=>{
  e.preventDefault()
  gateSubmit.disabled=true
  gateMsg.textContent='正在连接圣堂…'
  const r=await call(gateMode,{
   login:gateLogin.value.trim(),
   password:gatePass.value,
   nick:gateNick.value.trim()
  })
  gateSubmit.disabled=false
  if(r.error){gateMsg.textContent=r.error;return}
  if(r.token){
   localStorage.setItem(key,r.token)
   gatePass.value=''
   last=''
   await syncState(true)
  }
 }

 box.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&(e.target as Element).id==='htext')box.querySelector<HTMLButtonElement>('[data-op=chat]')?.click()}
 box.onchange=()=>{chosen=field('cid');mode=field('mode')||mode}
 box.onclick=async e=>{
  const b=(e.target as Element).closest('button')
  if(!b)return
  const op=b.dataset.op!,v=b.dataset.value!
  if(op==='close'){box.close();return}
  if(op==='copyRoom'){
   if(data?.m?.code){
    const link=location.origin+location.pathname+'?join='+encodeURIComponent(data.m.code)
    try{await navigator.clipboard.writeText(link);notice='联机邀请链接已复制，好友登录后即可加入'}
    catch{prompt('复制联机邀请链接',link)}
    draw()
   }
   return
  }
  if(op==='tab'){
   tab=v;reportData=null;draw()
   if(['成就','战绩','排行'].includes(tab)){
    const r=await call('records')
    if(tab!==v||!box.open)return
    if(!r.best){notice=r.error||'请重新登录';tab='队伍'}else reportData=r
    draw()
   }
   return
  }
  if(op==='play'){
   box.close()
   play(data.m.code,data.m.job,data.m.mode!=='endless',data.m.mode==='campaign',Number(data.m.branch||0))
   return
  }
  if(op==='abandon'&&!confirm('确认放弃当前未结束的对局？放弃后进度将无法恢复。'))return
  if(op==='delete'&&!confirm('确认永久删除这个角色？'))return
  if(['kick','transfer','disband','remove'].includes(op)&&!confirm('确认'+b.textContent+'？'))return
  b.disabled=true
  const r=await call(op==='accept'?'join':op,{
   mode,
   branch:callbacks.getBranch?.()||0,
   invited:op==='accept',
   pass:field('pass'),
   title:field('title'),
   text:field('text'),
   login:v&&op==='friend'?v:field(op==='friend'?'friend':'login'),
   password:field('password'),
   nick:field('nick'),
   job:field('job'),
   name:field('name'),
   cid:op==='delete'?v:field('cid'),
   seed:seed(),
   code:v,
   id:Number(v)
  })
  b.disabled=false
  if(r.error){box.querySelector('#hmsg')!.textContent=r.error;return}
  notice=op==='invite'?'邀请已发送':op==='abandon'?'已放弃该对局':''
  if(op==='logout'||r.expired){
   localStorage.removeItem(key)
   authed=false;data=null;last='';tab='队伍'
   updateAccountHeader(null)
   box.close()
   socket.disconnect();socket.connect()
   callbacks.onLogout?.()
   showGate('已退出登录')
   return
  }
  if(r.token)localStorage.setItem(key,r.token)
  if(op==='create'){chosen='';tab='队伍'}
  if(op==='chat'){const i=box.querySelector<HTMLInputElement>('#htext');if(i)i.value=''}
  if(op==='join'||op==='accept'||op==='decline'){invite='';pendingJoinCode=''}
  await syncState(true)
 }

 socket.on('medals',(names:string[])=>{
  medal()
  notice='成就解锁 · '+names.join('、')
  const panel=document.querySelector('#finalReport[open]')
  if(panel){const msg=document.createElement('p');msg.textContent=notice;panel.querySelector('h2')?.after(msg)}
 })
 socket.on('xpGain',(info:{gained:number,oldLevel:number,newLevel:number,progression:Progression})=>{
  const up=info.newLevel>info.oldLevel
  if(up)medal()
  const text=up
   ?'经验 +'+info.gained+' · 等级提升！Lv.'+info.oldLevel+' → Lv.'+info.newLevel+'「'+info.progression.title+'」'
   :'本局获得经验 +'+info.gained+'（Lv.'+info.progression.level+' · '+info.progression.into+'/'+info.progression.need+'）'
  notice=text
  if(data){data.progression=info.progression;updateAccountHeader(data);if(box.open)draw()}
  const panel=document.querySelector('#finalReport[open]')
  if(panel){
   const msg=document.createElement('p')
   msg.className='xpNotice'+(up?' levelUp':'')
   msg.textContent=text
   panel.querySelector('h2')?.after(msg)
  }
 })
 socket.on('lootExtracted',(info:{count:number,total:number})=>{
  const text='成功带出副本装备 ×'+info.count+'，已存入首页装备库（当前 '+info.total+' / 40）'
  notice=text
  const panel=document.querySelector('#finalReport[open]')
  if(panel){
   const msg=document.createElement('p')
   msg.className='xpNotice'
   msg.textContent=text
   panel.querySelector('h2')?.after(msg)
  }
  void syncState(true)
 })
 socket.on('invite',a=>{invite=a.code;notice=a.name+' 邀请你组队';tab='队伍';if(box.open)draw()})
 let seen=''
 async function syncBackground(){
  if(!sessionToken()||document.hidden||!socket.connected)return
  if(box.open){if(data&&['好友','队伍','消息'].includes(tab))void syncState();return}
  const r=await call('state')
  if(r.expired){void syncState(true);return}
  if(!r.u)return
  data=r
  updateAccountHeader(r)
  callbacks.onState?.(r)
  const lines=r.lines.join('\n')
  if(lines!==seen){
   seen=lines
   const out=dock.querySelector('div')!
   out.textContent=lines;out.scrollTop=out.scrollHeight
   if(!dock.open)dock.querySelector('summary')!.textContent='队伍消息 •'
  }
 }
 socket.on('hallUpdate',()=>{void syncBackground()})
 socket.on('connect',()=>{if(sessionToken())void syncState(true)})

 document.getElementById('account')!.onclick=()=>{
  if(!sessionToken()||!authed){showGate('请先登录账号');return}
  socket.connect();last='';draw();box.showModal();void syncState(true)
 }

 if(sessionToken())socket.connect()
 else showGate()

 setInterval(()=>{
  if(!sessionToken()||document.hidden)return
  if(!socket.connected){socket.connect();return}
  if(box.open||data?.m)void syncBackground()
 },cfg.poll)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&sessionToken())void syncState()})
 dock.ontoggle=()=>{if(dock.open)dock.querySelector('summary')!.textContent='队伍消息'}

 let profileTimer:number|undefined
 let pendingProfile:Partial<HallProfile>={}
 function saveProfile(patch:Partial<HallProfile>){
  if(!authed||!sessionToken())return
  Object.assign(pendingProfile,patch)
  clearTimeout(profileTimer)
  profileTimer=window.setTimeout(()=>{
   const payload={...pendingProfile}
   pendingProfile={}
   void call('saveProfile',payload)
  },700)
 }

 return {
  isLoggedIn:()=>authed&&!!sessionToken(),
  openAuth:(msg?:string)=>showGate(msg||''),
  openHall:(targetTab='队伍')=>{
   if(!authed||!sessionToken()){showGate('请先登录账号');return}
   tab=targetTab;last='';draw();box.showModal();void syncState(true)
  },
  startSolo:async opts=>{
   if(!authed||!sessionToken()){showGate('请先登录账号');return {error:'请先登录账号'}}
   const r=await call('solo',opts)
   if(r.expired){void syncState(true);return {error:'登录状态已过期，请重新登录'}}
   if(r.ok)await syncState(true)
   return r
  },
  resumeActive:()=>{
   const m=data?.m
   if(!m||!m.started)return false
   play(m.code,m.job,m.mode!=='endless',m.mode==='campaign',Number(m.branch||0))
   return true
  },
  abandonActive:async()=>{
   const r=await call('abandon')
   if(r.ok){await syncState(true);return true}
   return false
  },
  saveProfile,
  refreshState:()=>syncState(true),
  waitingRoomCode:()=>data?.m&&!data.m.started?String(data.m.code):'',
  stashAction:async(action,uid)=>{
   if(!authed||!sessionToken()){showGate('请先登录账号');return {error:'请先登录账号'}}
   const r=await call('stash',{action,uid})
   if(r.ok&&data){
    if(r.stash)data.stash=r.stash
    if(r.progression){data.progression=r.progression;updateAccountHeader(data)}
    callbacks.onState?.(data)
   }
   return r
  }
 }
}
