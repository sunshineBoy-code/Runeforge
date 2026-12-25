import {medal} from './sound.ts'
import {book} from './book.ts'
import {social as cfg} from './social.ts'
import {io} from 'socket.io-client'
import {jobs,roles,type Role} from './roles.ts'
import './lobby.css'
const key='spell-session'
export const sessionToken=()=>localStorage.getItem(key)||''
const esc=(v:any)=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const title=(r:Role)=>jobs[r].title
export function mountHall(play:(code:string,job:Role,story:boolean,campaign:boolean)=>void,seed:()=>string){
 const socket=io('/hall',{autoConnect:false})
 const box=document.createElement('dialog')
 box.id='hall'
 document.body.append(box)
 const field=(name:string)=>box.querySelector<HTMLInputElement>('#h'+name)?.value||''
 let reportData:any,mode='story'
 let data:any,tab='队伍',chosen='',notice='',last='',invite='',waiting=false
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
 body=line('<strong>'+esc(d.u.nick)+'</strong>',btn('logout','退出登录'))+'<nav>'+['队伍','角色','好友','消息','战绩','成就','排行'].map(t=>btn('tab',t===tab?'◆ '+t:t,t)).join('')+'</nav>'
 if(tab==='角色')body+='<h3>我的角色　'+d.chars.length+' / 4</h3>'+d.chars.map((c:any)=>line(esc(c.name)+' · '+title(c.job),btn('delete','删除',c.id))).join('')+'<input id="hname" placeholder="新角色姓名" maxlength="24"><select id="hjob">'+roles.map(r=>'<option value="'+r+'">'+title(r)+'</option>').join('')+'</select>'+btn('create','创建角色')
 if(tab==='队伍'){
  if(m){
   body+='<h3>'+(m.mode==='campaign'?'双章 · ':m.mode==='endless'?'无尽 · ':'第一章 · ')+esc(m.title||'灰烬圣堂')+'　·　'+(m.started?'对局中':'等待出发')+'</h3>'+d.team.map((p:any)=>line(esc(p.name)+' · '+title(p.job)+' · '+p.status,(p.uid===m.host?'房主':p.ready?'已准备':'未准备')+(!m.started&&d.u.id===m.host&&p.uid!==d.u.id?btn('transfer','转让',p.uid)+btn('kick','移出',p.uid):''))).join('')
   body+=m.started?btn('play',m.entered?'重返对局':'进入战斗'):m.host===d.u.id?btn('start','开始挑战'):btn('ready',m.ready?'取消准备':'准备')
   if(!m.started&&d.u.id===m.host)body+=btn('disband','解散队伍')
   body+='<section class="talk">'+d.lines.map(esc).join('<br>')+'</section><input id="htext" maxlength="100" placeholder="队伍消息 · 回车发送">'+btn('chat','发送')
   if(!m.entered)body+=btn('leave','离开队伍')
  }else if(!heroes)body+='<p>创建你的第一名角色，开启第一章。</p>'+btn('tab','前往创建角色','角色')
  else body+='<h3>选择远征</h3><select id="hmode"><option value="story">第一章 · 灰烬圣堂</option><option value="campaign">双章远征 · 霜骨深渊</option><option value="endless">无尽试炼</option></select>'+select+'<input id="htitle" maxlength="24" placeholder="房间名"><input id="hpass" type="password" maxlength="32" placeholder="建房或加入密码 · 留空创建公开房">'+btn('host','创建房间')+(invite?btn('accept','接受邀请',invite):'')+'<h3>可加入的队伍</h3>'+(d.rooms.map((r:any)=>line((r.locked?'🔒 ':'')+(r.mode==='campaign'?'双章 · ':r.mode==='endless'?'无尽 · ':'第一章 · ')+esc(r.title||r.nick)+' · '+r.size+' 人',btn('join','加入',r.code))).join('')||'<p>暂无队伍。可以创建房间单人出发。</p>')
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
 function call(op:string,extra:any={}):Promise<any>{
 return new Promise(resolve=>socket.timeout(6000).emit('action',{op,token:sessionToken(),...extra},(e:any,r:any)=>resolve(e?{error:'服务连接超时'}:r)))
 }
 async function refresh(force=false){
 if(waiting||!box.open)return
 if(!sessionToken()){data=null;draw();return}
 waiting=true
 const r=await call('state')
 waiting=false
 if(r.error){notice=r.error;draw();return}
 if(r.expired){localStorage.removeItem(key);data=null;draw();return}
 invite=r.inv?.code||''
 const badge=(invite?1:0)+r.friends.filter((f:any)=>!f.accepted&&f.sender!==r.u.id).length
 document.getElementById('account')!.textContent='◆　账号与组队'+(badge?' • '+badge:'')
 const next=JSON.stringify(r)
 if(force||next!==last){
 last=next;data=r;draw()
 }
 }
 box.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&(e.target as Element).id==='htext')box.querySelector<HTMLButtonElement>('[data-op=chat]')?.click()}
 box.onchange=()=>{chosen=field('cid');mode=field('mode')||mode}
 box.onclick=async e=>{
 const b=(e.target as Element).closest('button')
 if(!b)return
 const op=b.dataset.op!,v=b.dataset.value!
 if(op==='close'){box.close();return}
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
 if(op==='play'){box.close();play(data.m.code,data.m.job,data.m.mode!=='endless',data.m.mode==='campaign');return}
 if(op==='delete'&&!confirm('确认永久删除这个角色？'))return
 if(['kick','transfer','disband','remove'].includes(op)&&!confirm('确认'+b.textContent+'？'))return
 b.disabled=true
 const r=await call(op==='accept'?'join':op,{mode,invited:op==='accept',pass:field('pass'),title:field('title'),text:field('text'),login:v&&op==='friend'?v:field(op==='friend'?'friend':'login'),password:field('password'),nick:field('nick'),job:field('job'),name:field('name'),cid:op==='delete'?v:field('cid'),seed:seed(),code:v,id:Number(v)})
 b.disabled=false
 if(r.error){box.querySelector('#hmsg')!.textContent=r.error;return}
 notice=op==='invite'?'邀请已发送':''
 if(op==='logout'||r.expired){localStorage.removeItem(key);socket.disconnect();socket.connect();last='';tab='队伍'}
 if(r.token)localStorage.setItem(key,r.token)
 if(op==='create'){chosen='';tab='队伍'}
 if(op==='chat'){const i=box.querySelector<HTMLInputElement>('#htext');if(i)i.value=''}
 if(op==='join'||op==='accept'||op==='decline')invite=''
 await refresh(true)
 }
 socket.on('medals',(names:string[])=>{
  medal()
  notice='成就解锁 · '+names.join('、')
  const panel=document.querySelector('#finalReport[open]')
  if(panel){const msg=document.createElement('p');msg.textContent=notice;panel.querySelector('h2')?.after(msg)}
 })
 socket.on('invite',a=>{invite=a.code;notice=a.name+' 邀请你组队';tab='队伍';draw()})
 box.onclose=()=>{if(!sessionToken())socket.disconnect()}
 document.getElementById('account')!.onclick=()=>{socket.connect();data=null;last='';draw();box.showModal();void refresh(true)}
 let seen=''
 setInterval(async()=>{
  if(!sessionToken()||document.hidden)return
  if(!socket.connected){socket.connect();return}
  if(box.open){if(data&&['好友','队伍','消息'].includes(tab))void refresh();return}
  const r=await call('state')
  if(!r.u)return
  const count=(r.inv?1:0)+r.friends.filter((f:any)=>!f.accepted&&f.sender!==r.u.id).length
  document.getElementById('account')!.textContent='◆　账号与组队'+(count?' • '+count:'')
  const lines=r.lines.join('\n')
  if(lines!==seen){
   seen=lines
   const out=dock.querySelector('div')!
   out.textContent=lines;out.scrollTop=out.scrollHeight
   if(!dock.open)dock.querySelector('summary')!.textContent='队伍消息 •'
  }
 },cfg.poll)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&box.open&&sessionToken())void refresh()})
 dock.ontoggle=()=>{if(dock.open)dock.querySelector('summary')!.textContent='队伍消息'}
}
