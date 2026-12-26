import {capture,records} from './records.ts'
import {social} from './social.ts'
import {hall} from './hall.ts'
import {openJournal,dbError,MyJournal} from './mysql-store.ts'
import {MemoryJournal,complete,type Link} from './journal.ts'
import {fileURLToPath} from 'node:url'
import {checkpoint as cfg,squad} from './balance.ts'
import {parked,combined,rescue,stopAid,resetAid,signal} from './party.ts'
import {feel,queueQ,cancel} from './feel.ts'
import {environment as env} from './balance.ts'
import {interact} from './terrain.ts'
import {randomUUID} from 'node:crypto'
import {generate,cleanSeed} from './route.ts'
import {vote,visit} from './travel.ts'
import {expedition} from './balance.ts'
import {change,equipStarterGear} from './gear.ts'
import {trade} from './economy.ts'
import {equip,request,magic} from './forge.ts'
import {pathOf} from './paths.ts'
import {reward} from './chapter.ts'
import {roleOf,jobs} from './roles.ts'
import {createServer} from 'node:http'
import {Server} from 'socket.io'
import {createServer as createHttps} from 'node:https'
import {readFileSync,readFile} from 'node:fs'
import {World,player} from './world.ts'
import {castSkill} from './skills.ts'
const http=createServer()
const serve:import('node:http').RequestListener=(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('X-Frame-Options','SAMEORIGIN')
 res.setHeader('Referrer-Policy','strict-origin-when-cross-origin')
 res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()')
 const pathname=req.url?.split('?')[0]
 if(pathname==='/healthz'){
  res.writeHead(200,{'Cache-Control':'no-store','X-Spell-Service':'spell-assembly'}).end('ready')
  return
 }
 const path=pathname==='/'?'/index.html':pathname||''
 const webp=['/cover.webp','/arena.webp','/actors.webp','/skillsatlas.webp','/stride.webp'].includes(path)
 if(path!=='/ember.glb'&&!webp&&path!='/index.html'&&!/^\/assets\/[\w-]+\.(js|css)$/.test(path)){res.writeHead(404).end();return}
 readFile('dist'+path,(err,data)=>{
 if(err){res.writeHead(404).end();return}
 res.setHeader('Cache-Control',path.startsWith('/assets/')?'public,max-age=31536000,immutable':path==='/index.html'?'no-cache':'public,max-age=86400')
 res.setHeader('Content-Type',path==='/ember.glb'?'model/gltf-binary':webp?'image/webp':path.endsWith('.css')?'text/css':path.endsWith('.js')?'text/javascript':'text/html; charset=utf-8')
 res.end(data)
 })
}
http.on('request',serve)
const io=new Server(http,{maxHttpBufferSize:65536})
const rooms=new Map<string,World>()
// Reservation credentials are private to the connection and never part of World.
const host=process.env.SPELL_HOST||'127.0.0.1'
const port=Number(process.env.SPELL_PORT||5173)
const maxRooms=Math.max(1,Number(process.env.SPELL_MAX_ROOMS||100))
const maxConnsPerIp=Math.max(2,Number(process.env.SPELL_MAX_CONNECTIONS_PER_IP||24))
const trustProxy=['1','true'].includes((process.env.SPELL_TRUST_PROXY||'').toLowerCase())
const ipConns=new Map<string,number>()
function clientIp(s:any){
 if(trustProxy){
  const fwd=s.handshake?.headers?.['x-forwarded-for']
  if(typeof fwd==='string'&&fwd.trim())return fwd.split(',')[0].trim()
  const real=s.handshake?.headers?.['x-real-ip']
  if(typeof real==='string'&&real.trim())return real.trim()
 }
 return String(s.handshake?.address||'unknown')
}
function limitIp(s:any,next:(err?:Error)=>void){
 const ip=clientIp(s),n=ipConns.get(ip)||0
 if(n>=maxConnsPerIp)return next(Error('连接数过多，请稍后重试'))
 ipConns.set(ip,n+1)
 s.once('disconnect',()=>{const cur=(ipConns.get(ip)||1)-1;if(cur<=0)ipConns.delete(ip);else ipConns.set(ip,cur)})
 next()
}
io.use(limitIp)
io.of('/hall').use(limitIp)
const journal=process.argv[1]===fileURLToPath(import.meta.url)
 ?await openJournal(port).catch(e=>{
  const code=dbError(e)
  console.error('MySQL 初始化失败，请检查服务和 .env.local',code)
  process.exit(['ECONNREFUSED','ETIMEDOUT','ECONNRESET'].includes(code)?1:78)
 }):new MemoryJournal()
const lobby=journal instanceof MyJournal?await hall(io,journal.pool,port).catch(e=>{console.error('大厅初始化失败',dbError(e));process.exit(78)}):undefined
function finish(room:string,w:World,id:string,result:string){
 if(!room.startsWith('@')||!lobby)return
 const p=combined(w)[id]
 const extractedItems=p?p.locker.filter(x=>!x.brought).map(x=>({...x,fresh:true,brought:false})):[]
 void lobby.finish(room,id,result,p?.kills||0,Math.floor(w.ticks/records.hz),p?capture(w,p):undefined,extractedItems).catch(e=>console.error('结算失败',dbError(e)))
}
type State={saved:number,stamp:string,error:boolean,wait:number,expected:Set<string>,lastTry:number}
const states=new WeakMap<World,State>()
const state=(w:World)=>{
 let info=states.get(w)
 if(!info){info={saved:0,stamp:'',error:false,wait:0,expected:new Set(),lastTry:0};states.set(w,info)}
 return info
}
function stamp(w:World){
 return [w.stage,w.room,w.route?.trail.length,w.wave,w.route?.battles,Number(complete(w)),
 ...Object.values(w.people).flatMap(p=>[p.revision,p.coins,p.found,Number(p.rolled),p.revived,Number(!p.hp),Number(p.ready)])].join('/')
}
async function save(room:string,w:World,force=false){
 const info=state(w),now=Date.now(),key=stamp(w)
 if(!force&&info.stamp===key&&(!info.saved&&!info.error||now-info.lastTry<cfg.intervalMs))return !info.error
 info.lastTry=now;info.stamp=key
 try{
  info.saved=await journal.save(room,w,links.get(w)!,now)
  info.error=false
  return true
 }catch(e){
  if(!info.error)console.error('写入存档失败',dbError(e))
  info.error=true
  return false
 }
}
const links=new WeakMap<World,Map<string,Link>>()
function expire(w:World,room:string){
 const now=Date.now(),team=links.get(w)!
 w.offline=[]
 for(const [id,link] of team){
  if(link.connection)continue
  const p=parked(w)[id]
  if(link.until<=now){
   finish(room,w,id,'left')
   delete parked(w)[id];team.delete(id)
   if(w.route)delete w.route.votes[id]
   state(w).expected.delete(id)
   w.drops=w.drops.filter(d=>d.owner!==id)
  }else w.offline.push({slot:p.slot,role:p.role,seconds:Math.ceil((link.until-now)/1000)})
 }
}
const pending=new Map<string,Promise<void>>()
function perRoom(room:string,task:()=>Promise<void>){
 const work=(pending.get(room)||Promise.resolve()).then(task).catch(e=>console.error('房间处理失败',dbError(e)))
 pending.set(room,work)
 void work.then(()=>{if(pending.get(room)===work)pending.delete(room)})
}
io.on('connection',s=>{
 const room=String(s.handshake.auth.room||s.id).slice(0,32)
 perRoom(room,async()=>{
 if(!s.connected)return
 if(!room.startsWith('@')){s.emit('saveError','请先登录账号再开始游戏');s.disconnect();return}
 const account=await lobby?.seat(s.handshake.auth.token,room)
 if(!account){s.emit('saveError','登录状态已失效或对局不存在，请重新登录');s.disconnect();return}
 if(!s.connected)return
 Object.assign(s.handshake.auth,{role:account.job,campaign:account.mode==='campaign',chapter:account.mode!=='endless',seed:account.seed,branch:Number(account.branch||0)})
 const ticket=account?.ticket||s.handshake.auth.ticket
 let old=rooms.get(room),restored=false,backup=false
 if(!old){
  try{
   const prior=await journal.load(room)
   if(!s.connected)return
   if(prior){
    old=prior.w;links.set(old,prior.team)
    restored=true;backup=prior.backup
    const info=state(old)
    info.saved=prior.saved;info.wait=Date.now()+cfg.regroupMs
    info.expected=new Set([...prior.team.keys()])
   }
  }catch(e){s.emit('saveError',dbError(e)==='MYSQL_ERROR'?(e as Error).message:'MySQL 存档暂时无法读取，请稍后重试');s.disconnect();return}
 }
 if(old){
  expire(old,room)
  const existing=links.get(old)!
  if(!existing.size){save(room,old,true);rooms.delete(room);old=undefined;restored=false}
  else if(restored&&!account&&![...existing.values()].some(l=>l.ticket===ticket)){
   s.emit(s.handshake.auth.continueOnly?'missingSave':'closed');s.disconnect();return
  }
 }
 if(!old&&rooms.size>=maxRooms){s.emit('saveError','服务器房间已满，请稍后再试');s.disconnect();return}
 const w=old||new World()
 const team=links.get(w)||new Map<string,Link>()
 links.set(w,team)
 const saved=[...team].find(([,v])=>v.ticket===ticket)
 if(!saved&&account?.entered){finish(room,w,'u'+account.uid,'left');s.emit('missingSave');s.disconnect();return}
 if(!saved&&s.handshake.auth.continueOnly){s.emit('missingSave');s.disconnect();return}
 if(saved?.[1].connection){s.emit('occupied');s.disconnect();return}
 const id=saved?.[0]||(account?'u'+account.uid:s.id)
 if(!old&&s.handshake.auth.chapter){w.campaign=s.handshake.auth.campaign===true;w.room=1;w.route=generate(cleanSeed(s.handshake.auth.seed)||randomUUID().slice(0,10))}
 if(!saved&&!account&&w.ticks>0){s.emit("closed");s.disconnect();return}
 if(!saved&&w.room&&(w.room>1||w.stage!=='fight')){s.emit('closed');s.disconnect();return}
 if(!saved&&team.size>=expedition.party){s.emit('full');s.disconnect();return}
 if(!s.connected)return
 rooms.set(room,w);s.join(room)
 if(saved){
  w.people[id]=parked(w)[id];delete parked(w)[id]
 }else{
 const seat=Array.from({length:expedition.party},(_,i)=>i).find(slot=>Object.values(combined(w)).every(p=>p.slot!==slot))!
 const role=roleOf(s.handshake.auth.role)
 w.people[id]=player(role,w.room?pathOf(role,s.handshake.auth.branch):-1,Number(account.level||1))
 if(account.starterGear?.length)equipStarterGear(w.people[id],account.starterGear)
 if(!w.room)equip(w,w.people[id],s.handshake.auth.kit)
 w.people[id].envNext=w.ticks+env.minWarning
 w.people[id].slot=seat;w.people[id].x+= [0,52,-52,104][seat]
 }
 const link:Link={ticket:saved?.[1].ticket||account?.ticket||randomUUID(),connection:s.id,until:0}
 team.set(id,link)
 const info=state(w)
 info.expected.delete(id)
 if(!info.expected.size&&(!w.ticks?info.wait<=Date.now()||restored:true))info.wait=0
 if(!old&&!account&&s.handshake.auth.party)info.wait=Date.now()+social.guestWait
 if(account)lobby?.track(s,account.uid,true)
 const written=save(room,w,true)
 if(account)void written.then(ok=>ok&&lobby?.enter(account)).catch(e=>console.error(dbError(e)))
 s.emit('seat',{id,ticket:link.ticket,resumed:!!saved,restored,backup})
 s.use((_,next)=>{if(w.people[id])next()})
 s.on('suspend',()=>perRoom(room,async()=>{
  if(!s.connected)return
  if(complete(w)||!w.people[id]){s.emit('saveError','本局已结束');return}
  const p=w.people[id]
  cancel(p);stopAid(w,id);p.ping=undefined
  const vote=w.route?.votes[id]
  if(w.route)delete w.route.votes[id]
  parked(w)[id]=p;delete w.people[id]
  const last=!Object.keys(w.people).length
  team.set(id,{...link,connection:'',paused:true,until:Date.now()+squad.reserveSeconds*1000})
  if(!await save(room,w,true)){
   if(!s.connected){team.set(id,{...link,connection:'',until:Date.now()+squad.reserveSeconds*1000});return}
   team.set(id,link);delete parked(w)[id];w.people[id]=p
   if(w.route&&vote!==undefined)w.route.votes[id]=vote
   s.emit('saveError','未能写入存档，仍在本局，请检查 MySQL 连接后重试');return
  }
  if(last)rooms.delete(room)
  s.emit('suspended',last)
  s.disconnect()
 }))
 s.on('rescue',on=>rescue(w,w.people[id],on===true))
 s.on('signal',at=>signal(w,w.people[id],at))
 s.on('interact',key=>{resetAid(w.people[id]);if(interact(w,id,key))save(room,w,true)})
 s.on('vote',(from,to)=>{if(vote(w,id,from,to))save(room,w,true)})
 s.on('visit',(from,index)=>{if(visit(w,w.people[id],from,index))save(room,w,true)})
 s.on('gear',(index,action,uid,rev,ack)=>{
  const ok=index===w.room&&change(w,w.people[id],action,uid,rev)
  if(ok)save(room,w,true)
  if(typeof ack==='function')ack(ok)
 })
 s.on('trade',(roomIndex,action,i,rev)=>{if(trade(w,w.people[id],roomIndex,action,i,rev))save(room,w,true)})
 s.on('equip',(value,done)=>{
  const ok=equip(w,w.people[id],value)
  if(ok)save(room,w,true)
  if(typeof done==='function')done(ok)
 })
 s.on('spell',a=>{if(request(w,w.people[id],a))resetAid(w.people[id])})
 s.on('choice',(roomIndex,index)=>{reward(w,w.people[id],roomIndex,index);save(room,w)})
 s.on('skill',()=>{if(queueQ(w,w.people[id]))resetAid(w.people[id])})
 s.on('castSkill',(slot:number,aim:number,tx?:number,ty?:number)=>{if(castSkill(w,w.people[id],id,Number(slot),Number(aim),tx,ty))resetAid(w.people[id])})
 s.on('cancel',()=>cancel(w.people[id]))
 s.on('role',(value)=>{
  if(account)return
  if(!w.room&&Object.values(w.people).every(p=>!p.hp)){
   const role=roleOf(value)
   w.people[id].role=role
  }
 })
 s.on('input',i=>{
  if(w.stage!=='fight'||!i||![i.x,i.y,i.a].every(Number.isFinite))return
  const p=w.people[id]
  const b=Number.isInteger(i.b)&&i.b>=0&&i.b<jobs[p.role].attacks.length?i.b:0
  if(!p.hp)return
  if(i.cast||i.roll||i.x||i.y)resetAid(p)
  if(i.cast&&!p.input.cast)p.tap={a:i.a,b,t:feel.tap}
  p.input={x:Math.max(-1,Math.min(i.x,1)),y:Math.max(-1,Math.min(i.y,1)),a:i.a,walk:!!i.walk,cast:!!i.cast,roll:p.input.roll||!!i.roll,b}
 })
 s.on('restart',(draft)=>{
  if(account)return
  if(!w.room&&Object.values(w.people).every(p=>!p.hp)){
   for(const key in parked(w)){delete parked(w)[key];team.delete(key)}
   Object.assign(w,{magic:magic(),ticks:0,nextWave:0,mobs:[],shots:[],fx:[],fires:[],fields:[],delayed:[],drops:[],danger:[]})
   for(const id in w.people){const {slot,role}=w.people[id];w.people[id]={...player(role),slot,x:900+[0,52,-52,104][slot]}}
   equip(w,w.people[id],draft)
   save(room,w,true)
  }
 })
 s.on('disconnect',reason=>{
  const p=w.people[id]
  if(!p)return
  cancel(p);stopAid(w,id);p.ping=undefined
  if(reason==='client namespace disconnect'||reason==='server namespace disconnect'){finish(room,w,id,'left');team.delete(id)}
  else{
   parked(w)[id]=p;link.connection='';link.paused=team.size===1;link.until=Date.now()+squad.reserveSeconds*1000
  }
  delete w.people[id]
  if(w.route)delete w.route.votes[id]
  save(room,w,true)
  if(!team.size)rooms.delete(room)
 })
 })
})
const tickTimer=setInterval(()=>{for(const [room,w] of rooms){
 const before=links.get(w)!.size
 expire(w,room)
 if(links.get(w)!.size!==before)save(room,w,true)
 if(!links.get(w)!.size){rooms.delete(room);continue}
 if(!Object.keys(w.people).length)continue
 const info=state(w)
 const waiting=Math.max(0,Math.ceil((info.wait-Date.now())/1000))
 if(!waiting){
  if(info.expected.size){
   for(const id of info.expected)if(w.route)delete w.route.votes[id]
   info.expected.clear()
  }
  const ended=complete(w)
  w.step()
  if(!ended&&complete(w))for(const id in combined(w))finish(room,w,id,w.stage==='won'?'won':'lost')
  save(room,w)
 }
 for(const id in w.people){
 const people=Object.fromEntries(Object.entries(w.people).map(([key,p])=>[key,key===id?p:{...p,receipt:'',stopResult:'',orders:[],locker:[],worn:[],gems:[],socketed:[],iceTimers:{},bag:[],stock:[],gifts:[],lastRune:-1,taken:-1,prize:-1,blessing:-1}]))
 io.sockets.sockets.get(links.get(w)!.get(id)!.connection)?.volatile.emit('world',{...w,people,checkpoint:{saved:info.saved,error:info.error,waiting},drops:w.drops.filter(d=>d.owner===id)})
}}},1000/30)
let tlsServer:ReturnType<typeof createHttps>|undefined
if(lobby&&process.env.SPELL_HTTPS_HOST){
 try{
  const httpsHost=process.env.SPELL_HTTPS_HOST,securePort=Number(process.env.SPELL_HTTPS_PORT||5443)
  const tls=tlsServer=createHttps({key:readFileSync(process.env.SPELL_HTTPS_KEY!),cert:readFileSync(process.env.SPELL_HTTPS_CERT!)},serve)
  io.attach(tls)
  tls.on('error',e=>console.error('HTTPS 接入失败',dbError(e)))
  tls.listen(securePort,httpsHost,()=>console.log('HTTPS 已启用',httpsHost,securePort))
 }catch(e){console.error('HTTPS 配置错误',dbError(e))}
}
let closing=false
async function shutdown(sig:string){
 if(closing)return
 closing=true
 console.log('收到退出信号，正在保存活跃对局并关闭服务:',sig)
 clearInterval(tickTimer)
 const killer=setTimeout(()=>process.exit(1),8000)
 killer.unref()
 try{
  await Promise.allSettled([...rooms].map(([room,w])=>save(room,w,true)))
  lobby?.close()
  await new Promise<void>(resolve=>io.close(()=>resolve()))
  await new Promise<void>(resolve=>http.close(()=>resolve()))
  if(tlsServer)await new Promise<void>(resolve=>tlsServer!.close(()=>resolve()))
  if(journal instanceof MyJournal)await journal.close()
 }catch(e){console.error('关闭服务异常',dbError(e))}
 process.exit(0)
}
process.once('SIGINT',()=>void shutdown('SIGINT'))
process.once('SIGTERM',()=>void shutdown('SIGTERM'))
if(process.send)process.once('disconnect',()=>void shutdown('disconnect'))
http.listen(port,host,()=>{
 console.log('http://'+host+':'+port)
 process.send?.('ready')
})