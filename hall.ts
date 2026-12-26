import {awards,records,eligible,type Summary} from './records.ts'
import {social as cfg,accept} from './social.ts'
import {mkdirSync,writeFileSync,renameSync,readdirSync,readFileSync,unlinkSync} from 'node:fs'
import {randomBytes,randomUUID,scrypt,timingSafeEqual,createHash} from 'node:crypto'
import {promisify} from 'node:util'
import type {Pool} from 'mysql2/promise'
import type {Server} from 'socket.io'
import {jobs,roles,type Role} from './roles.ts'
import {expedition} from './balance.ts'
import {lifetime} from './journal.ts'
import {calculateRunXp,levelFromXp} from './progression.ts'
import type {Item} from './gear.ts'
const MAX_STASH=40,SALVAGE_XP=[15,35,80,180]
const derive=promisify(scrypt)
const hash=(v:string)=>createHash('sha256').update(v).digest('hex')
const policy={characters:4,sessionDays:7,history:records.recent,minPassword:8,maxPassword:128}
const trustProxy=['1','true'].includes((process.env.SPELL_TRUST_PROXY||'').toLowerCase())
function clientIp(s:any){
 if(trustProxy){
  const fwd=s.handshake?.headers?.['x-forwarded-for']
  if(typeof fwd==='string'&&fwd.trim())return fwd.split(',')[0].trim()
  const real=s.handshake?.headers?.['x-real-ip']
  if(typeof real==='string'&&real.trim())return real.trim()
 }
 return String(s.handshake?.address||'unknown')
}
function check(ok:unknown,msg='操作无效'){if(!ok)throw new RangeError(msg)}
export async function hall(io:Server,pool:Pool,port:number){
 const query=async(sql:string,...args:any[]):Promise<any>=>(await pool.execute(sql,args))[0]
 for(const schema of [
 'modes(code CHAR(32) PRIMARY KEY,mode VARCHAR(12) NOT NULL)',
 'records(uid INT,code CHAR(32),mode VARCHAR(12),ticks BIGINT,valid TINYINT,detail JSON,PRIMARY KEY(uid,code),KEY ranking(mode,valid,ticks))',
 'locks(code CHAR(32) PRIMARY KEY,title VARCHAR(24),salt CHAR(32),digest BINARY(64))',
 'users(id INT AUTO_INCREMENT PRIMARY KEY, login VARCHAR(32) UNIQUE,nick VARCHAR(24),salt CHAR(32),digest BINARY(64))',
 'sessions(token CHAR(64) PRIMARY KEY,uid INT,expires BIGINT)',
 'characters(id INT AUTO_INCREMENT PRIMARY KEY,uid INT,name VARCHAR(24),job VARCHAR(16), UNIQUE(uid,name))',
 'rooms(code CHAR(32) PRIMARY KEY,port INT,host INT,started INT DEFAULT 0,created BIGINT,seed VARCHAR(32))',
 'members(uid INT PRIMARY KEY,cid INT UNIQUE,code CHAR(32),ready INT DEFAULT 0,ticket CHAR(36),entered INT DEFAULT 0,KEY(code))',
 'history(uid INT,code CHAR(32),hero VARCHAR(24),result VARCHAR(12),kills INT,seconds INT,ended BIGINT,PRIMARY KEY(uid,code))',
 'friends(sender INT,recipient INT,accepted INT DEFAULT 0,PRIMARY KEY(sender,recipient))',
 'profiles(uid INT PRIMARY KEY,last_role VARCHAR(16),last_mode VARCHAR(12),last_branch INT DEFAULT 0,prefs MEDIUMTEXT,kits TEXT,updated BIGINT)',
 'room_meta(code CHAR(32) PRIMARY KEY,branch INT DEFAULT 0,solo INT DEFAULT 0,job VARCHAR(16))',
 'progression(uid INT PRIMARY KEY,xp BIGINT NOT NULL DEFAULT 0,updated BIGINT NOT NULL)',
 'stash(uid INT PRIMARY KEY,items MEDIUMTEXT NOT NULL,worn VARCHAR(128) NOT NULL,updated BIGINT NOT NULL)'
 ])await query('CREATE TABLE IF NOT EXISTS spell_'+schema+' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4')
 const user=async(token:string)=>typeof token==='string'&&(await query('SELECT id,nick FROM spell_sessions JOIN spell_users ON uid=id WHERE token=? AND expires>?',hash(token),Date.now()))[0]
const base=' FROM spell_records r JOIN spell_history h USING(uid,code) '
 async function bestFor(id:number){
     const [best]=await query(`SELECT COUNT(IF(result='won',1,NULL)) wins,
      MIN(IF(result='won' AND mode='story',ticks,NULL)) story,MIN(IF(result='won' AND mode='campaign',ticks,NULL)) campaign,MAX(IF(mode='endless',ticks,NULL)) endless,
      MAX(kills) kills,MAX(detail->>'$.damage'+0) damage,MAX(detail->>'$.healed'+0) healed,MAX(detail->>'$.rescues'+0) rescues`+base+' WHERE valid=1 AND uid=?',id)
  return best
 }
 async function loadStash(uid:number):Promise<{items:Item[],worn:number[]}>{
  const [r]=await query('SELECT items,worn FROM spell_stash WHERE uid=?',uid)
  if(!r)return {items:[],worn:[0,0,0,0,0,0]}
  let items:Item[]=[],worn=[0,0,0,0,0,0]
  try{const p=JSON.parse(r.items);if(Array.isArray(p))items=p}catch{}
  try{const p=JSON.parse(r.worn);if(Array.isArray(p)&&p.length===6)worn=p.map(Number)}catch{}
  return {items,worn}
 }
 const saveStash=(uid:number,items:Item[],worn:number[])=>query('REPLACE INTO spell_stash(uid,items,worn,updated) VALUES(?,?,?,?)',uid,JSON.stringify(items),JSON.stringify(worn),Date.now())
 function mergeExtracted(stash:{items:Item[],worn:number[]},extracted:Item[]){
  if(!extracted?.length)return 0
  let maxUid=stash.items.reduce((m,x)=>Math.max(m,Number(x.uid||0)),0)
  const added:Item[]=[]
  for(const raw of extracted){
   if(!raw||!Number.isInteger(raw.slot)||raw.slot<0||raw.slot>=6)continue
   added.push({uid:++maxUid,slot:raw.slot,tier:Math.max(0,Math.min(3,Math.floor(Number(raw.tier||0)))),set:Math.max(0,Math.floor(Number(raw.set||0))),mods:Array.isArray(raw.mods)?raw.mods:[],ice:!!raw.ice,locked:!!raw.locked,fresh:true})
  }
  const all=[...stash.items,...added]
  if(all.length>MAX_STASH){
   const ws=new Set(stash.worn.filter(Boolean))
   all.sort((a,b)=>(ws.has(b.uid)?1:0)-(ws.has(a.uid)?1:0)||(b.locked?1:0)-(a.locked?1:0)||b.tier-a.tier||b.uid-a.uid)
   stash.items=all.slice(0,MAX_STASH)
  }else stash.items=all
  return added.length
 }
 const member=async(uid:number)=>{
  const row=(await query('SELECT m.*,r.host,r.started,r.seed,l.title,md.mode,COALESCE(rm.job,c.job) job,c.name,COALESCE(rm.branch,0) branch,COALESCE(rm.solo,0) solo,COALESCE(pr.xp,0) xp FROM spell_members m JOIN spell_rooms r USING(code) LEFT JOIN spell_locks l USING(code) LEFT JOIN spell_modes md USING(code) LEFT JOIN spell_room_meta rm USING(code) LEFT JOIN spell_progression pr ON m.uid=pr.uid JOIN spell_characters c ON cid=c.id WHERE m.uid=? AND r.port=?',uid,port))[0]
  if(!row)return undefined
  const stash=await loadStash(uid)
  const starterGear=stash.worn.map(u=>stash.items.find(x=>x.uid===u)).filter((x):x is Item=>!!x)
  return {...row,level:levelFromXp(Number(row.xp||0)).level,starterGear}
 }
 let tail=Promise.resolve()
 function serial<T>(fn:()=>Promise<T>){const next=tail.then(fn);tail=next.then(()=>{},()=>{});return next}
 async function leave(m:any){
  if(!m)return
  await query('DELETE FROM spell_members WHERE uid=? AND code=?',m.uid,m.code)
  const [other]=await query('SELECT uid FROM spell_members WHERE code=? ORDER BY uid LIMIT 1',m.code)
  if(!other){await query('DELETE FROM spell_rooms WHERE code=?',m.code);await query('DELETE FROM spell_locks WHERE code=?',m.code);await query('DELETE FROM spell_modes WHERE code=?',m.code);await query('DELETE FROM spell_room_meta WHERE code=?',m.code);logs.delete(m.code)}
  else if(m.host===m.uid)await query('UPDATE spell_rooms SET host=? WHERE code=?',other.uid,m.code)
 }
 await query('DELETE FROM spell_sessions WHERE expires<=?',Date.now())
 await query('DELETE m FROM spell_members m JOIN spell_rooms r USING(code) LEFT JOIN spell_runs s ON s.room=CAST(r.code AS BINARY) AND s.server_port=r.port WHERE r.port=? AND r.created<? AND s.room IS NULL',port,Date.now()-lifetime)
 await query('DELETE FROM spell_rooms WHERE port=? AND code NOT IN (SELECT code FROM spell_members)',port)
 const live=new Map<any,number>(),fight=new Set<any>(),gone=new Map<number,number>()
 const logs=new Map<string,string[]>(),rates=new Map<number,number[]>()
 const authRates=new Map<string,number[]>(),hostRates=new Map<number,number[]>()
 function allow(bucket:Map<any,number[]>,key:any,limit:number,windowMs:number,now=Date.now()){
  const list=bucket.get(key)||[]
  while(list.length&&now-list[0]>=windowMs)list.shift()
  if(list.length>=limit){bucket.set(key,list);return false}
  list.push(now);bucket.set(key,list);return true
 }
 const invites=new Map<number,{code:string,name:string,from:number,until:number}>()
 const status=(id:number)=>{let state='离线';for(const [s,u] of live)if(u===id){if(fight.has(s))return '战斗中';state='在线'}return state}
 function track(s:any,id:number,battle=false){
  if(!s.connected)return
  if(!live.has(s))s.once('disconnect',()=>{
   const uid=live.get(s)!;live.delete(s);fight.delete(s)
   if(uid&&status(uid)==='离线')gone.set(uid,Date.now())
  })
  live.set(s,id);gone.delete(id);if(battle)fight.add(s)
 }
 function post(code:string,line:string){
  const lines=logs.get(code)||[]
  lines.push(line);logs.set(code,lines.slice(-cfg.history))
 }
 const hostTimer=setInterval(()=>void serial(async()=>{
  const now=Date.now()
  for(const [k,v] of authRates)if(!v.length||now-v[v.length-1]>=60000)authRates.delete(k)
  for(const [k,v] of hostRates)if(!v.length||now-v[v.length-1]>=60000)hostRates.delete(k)
  for(const [k,v] of rates)if(!v.length||now-v[v.length-1]>=cfg.window)rates.delete(k)
  for(const r of await query('SELECT code,host FROM spell_rooms WHERE port=?',port)){
   if(status(r.host)!=='离线')continue
   if(!gone.has(r.host))gone.set(r.host,now)
   if(now-gone.get(r.host)!<cfg.host)continue
   const next=(await query('SELECT uid FROM spell_members WHERE code=? ORDER BY uid',r.code)).find((p:any)=>status(p.uid)!=='离线')
   if(next){await query('UPDATE spell_rooms SET host=? WHERE code=? AND host=?',next.uid,r.code,r.host);post(r.code,'系统 · 房主离线，已自动转让')}
  }
 }).catch(()=>{}),1000).unref()
 io.of('/hall').on('connection',s=>s.on('action',async(a,reply)=>{
  if(typeof reply!=='function'||!a||typeof a!=='object')return
  try{
   const op=a.op
   if(op==='login'||op==='register'){
    const ip=clientIp(s)
    check(allow(authRates,'ip:'+ip,op==='register'?6:15,60000),'操作过于频繁，请 1 分钟后再试')
    check(typeof a.login==='string'&&/^[a-zA-Z0-9_]{3,32}$/.test(a.login),'账号需 3–32 位字母、数字或下划线')
    check(typeof a.password==='string'&&a.password.length>=policy.minPassword&&a.password.length<=policy.maxPassword,'密码需 8–128 位')
    check(allow(authRates,'u:'+a.login.toLowerCase(),10,60000),'该账号尝试过于频繁，请稍后再试')
    let [u]=await query('SELECT * FROM spell_users WHERE login=?',a.login)
    if(op==='register'){
     check(!u,'账号已存在')
     check(typeof a.nick==='string'&&a.nick.trim()&&a.nick.length<=24,'请填写昵称')
     const salt=randomBytes(16).toString('hex')
     const res=await query('INSERT INTO spell_users(login,nick,salt,digest) VALUES(?,?,?,?)',a.login,a.nick.trim(),salt,await derive(a.password,salt,64))
     u={id:res.insertId}
    }else check(u&&timingSafeEqual(u.digest,await derive(a.password,u.salt,64) as Buffer),'账号或密码错误')
    const token=randomBytes(32).toString('hex')
    await query('INSERT INTO spell_sessions VALUES(?,?,?)',hash(token),u.id,Date.now()+policy.sessionDays*86400000)
    return reply({token})
   }
   const u=await user(a.token)
   if(!u)return reply({expired:true})
   const id=u.id
   track(s,id)
   if(op==='records'){
    const board=async(mode:string)=>{
     const order='ticks '+(mode==='endless'?'DESC':'ASC')+',kills DESC,ended ASC,uid ASC,code ASC'
     return query("SELECT nick,ticks,kills,COALESCE(pr.xp,0) xp FROM (SELECT uid,code,ticks,kills,ended,ROW_NUMBER() OVER(PARTITION BY uid ORDER BY "+order+") pos"+base+"WHERE valid=1 AND mode=? AND result=?) ranked JOIN spell_users ON uid=id LEFT JOIN spell_progression pr ON ranked.uid=pr.uid WHERE pos=1 ORDER BY "+order+" LIMIT "+records.top,mode,mode==='endless'?'lost':'won')
    }
    const [best,recent,campaign,story,endless]=await Promise.all([
     bestFor(id),
     query('SELECT hero,result,kills,seconds,ended,valid,detail FROM spell_history LEFT JOIN spell_records USING(uid,code) WHERE uid=? ORDER BY ended DESC LIMIT '+records.recent,id),
     board('campaign'),board('story'),board('endless')
    ])
    return reply({best,recent,campaign,story,endless})
   }
   if(op==='state'){
    s.join('friend'+id)
    const [m,chars,rooms,history,statsRows,friends,profileRows,progRows,stash]=await Promise.all([
     member(id),
     query('SELECT id,name,job FROM spell_characters WHERE uid=?',id),
     query('SELECT code,nick,MAX(md.mode) mode,MAX(title) title,MAX(spell_locks.digest IS NOT NULL) locked,COUNT(*) AS size FROM spell_rooms LEFT JOIN spell_locks USING(code) LEFT JOIN spell_modes md USING(code) JOIN spell_members USING(code) JOIN spell_users ON host=id WHERE port=? AND started=0 GROUP BY code,nick',port),
     query('SELECT hero,result,kills,seconds,ended FROM spell_history WHERE uid=? ORDER BY ended DESC LIMIT '+policy.history,id),
     query("SELECT SUM(seconds) AS duration,SUM(kills) AS kills,SUM(result='won') AS wins FROM spell_history WHERE uid=?",id),
     query('SELECT id,nick,login,accepted,sender FROM spell_friends JOIN spell_users ON id=IF(sender=?,recipient,sender) WHERE sender=? OR recipient=?',id,id,id),
     query('SELECT last_role,last_mode,last_branch,prefs,kits,updated FROM spell_profiles WHERE uid=?',id),
     query('SELECT xp FROM spell_progression WHERE uid=?',id),
     loadStash(id)
    ])
    const [stats]=statsRows,profile=profileRows[0]||null,progression=levelFromXp(Number(progRows[0]?.xp||0))
    const team=m?await query('SELECT m.uid,name,job,ready FROM spell_members m JOIN spell_characters ON cid=id WHERE code=?',m.code):[]
    if(m)delete m.ticket
    const onlineUids=new Set<number>()
    for(const f of [...friends,...team]){
     const uid=f.id||f.uid
     f.status=status(uid)
     if(f.status==='在线')onlineUids.add(uid)
    }
    if(onlineUids.size){
     const ids=[...onlineUids]
     const inRoom=await query('SELECT DISTINCT m.uid FROM spell_members m JOIN spell_rooms r USING(code) WHERE r.port=? AND m.uid IN ('+ids.map(()=>'?').join(',')+')',port,...ids)
     const busy=new Set(inRoom.map((x:any)=>x.uid))
     for(const f of [...friends,...team])if(f.status==='在线'&&busy.has(f.id||f.uid))f.status='组队中'
    }
    const inv=invites.get(id)
    if(inv&&inv.until<=Date.now()){post(inv.code,'系统 · 邀请已过期');invites.delete(id)}
    return reply({lines:m?logs.get(m.code)||[]:[],inv:invites.get(id),u,chars,rooms,team,m,history,stats,friends,profile,progression,stash})
   }
   if(op==='stash'){
    const stash=await loadStash(id),uidItem=Number(a.uid),act=String(a.action||'')
    const item=stash.items.find(x=>x.uid===uidItem)
    if(!item)return reply({error:'未找到该装备'})
    if(act==='wear'){item.fresh=false;stash.worn[item.slot]=item.uid;await saveStash(id,stash.items,stash.worn);return reply({ok:true,stash})}
    if(act==='remove'){if(stash.worn[item.slot]===item.uid)stash.worn[item.slot]=0;await saveStash(id,stash.items,stash.worn);return reply({ok:true,stash})}
    if(act==='lock'){item.locked=!item.locked;item.fresh=false;await saveStash(id,stash.items,stash.worn);return reply({ok:true,stash})}
    if(act==='salvage'){
     check(stash.worn[item.slot]!==item.uid,'请先卸下装备再分解')
     check(!item.locked,'已锁定的装备无法分解')
     stash.items=stash.items.filter(x=>x.uid!==item.uid)
     await saveStash(id,stash.items,stash.worn)
     const xpGained=SALVAGE_XP[item.tier]||15
     const [cur]=await query('SELECT xp FROM spell_progression WHERE uid=?',id)
     const newXp=Number(cur?.xp||0)+xpGained
     await query('REPLACE INTO spell_progression(uid,xp,updated) VALUES(?,?,?)',id,newXp,Date.now())
     return reply({ok:true,stash,xpGained,progression:levelFromXp(newXp)})
    }
    check(false,'未知装备操作')
   }
   if(op==='saveProfile'){
    const [cur]=await query('SELECT last_role,last_mode,last_branch,prefs,kits FROM spell_profiles WHERE uid=?',id)
    const lastRole=typeof a.last_role==='string'&&roles.includes(a.last_role as Role)?a.last_role:(cur?.last_role||'mage')
    const lastMode=a.last_mode==='endless'||a.last_mode==='campaign'||a.last_mode==='story'?a.last_mode:(cur?.last_mode||'story')
    const lastBranch=a.last_branch===1||a.last_branch===0?a.last_branch:Number(cur?.last_branch||0)
    const prefs=typeof a.prefs==='string'&&a.prefs.length<=8192?a.prefs:(cur?.prefs??null)
    const kits=typeof a.kits==='string'&&a.kits.length<=4096?a.kits:(cur?.kits??null)
    await query('REPLACE INTO spell_profiles(uid,last_role,last_mode,last_branch,prefs,kits,updated) VALUES(?,?,?,?,?,?,?)',id,lastRole,lastMode,lastBranch,prefs,kits,Date.now())
    return reply({ok:true})
   }
   await serial(async()=>{
    const m=await member(id)
    if(op==='chat'){
     check(m&&typeof a.text==='string'&&a.text.trim()&&Array.from(a.text).length<=cfg.length,'消息需 1–100 字')
     const times=rates.get(id)||[];rates.set(id,times)
     check(accept(times,Date.now()),'5 秒内最多 3 条')
     post(m.code,m.name+' · '+a.text.trim().replace(/[\r\n]/g,' '))
    }
    if(['kick','transfer','disband'].includes(op)){
     check(m&&m.host===id&&!m.started,'仅等待中的房主可以操作')
     if(op==='disband'){
      await query('DELETE FROM spell_members WHERE code=?',m.code);await leave(m)
     }else{
      const p=await member(Number(a.id))
      check(p&&p.code===m.code&&p.uid!==id)
      if(op==='kick'){await leave(p);post(m.code,'系统 · '+p.name+' 已被移出')}
      else{await query('UPDATE spell_rooms SET host=? WHERE code=?',p.uid,m.code);post(m.code,'系统 · '+p.name+' 成为房主')}
     }
    }
    if(op==='remove'||op==='reject'){
     const target=Number(a.id)
     if(op==='reject')await query('DELETE FROM spell_friends WHERE sender=? AND recipient=? AND accepted=0',target,id)
     else await query('DELETE FROM spell_friends WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)',id,target,target,id)
     if(invites.get(id)?.from===target)invites.delete(id)
     if(invites.get(target)?.from===id)invites.delete(target)
    }
    if(op==='logout'){live.delete(s);s.leave('friend'+id);await query('DELETE FROM spell_sessions WHERE token=?',hash(a.token))}
    if(op==='create'){
     check(typeof a.name==='string'&&a.name.trim()&&a.name.length<=24&&roles.includes(a.job),'请填写角色名并选择职业')
     check((await query('SELECT id FROM spell_characters WHERE uid=?',id)).length<policy.characters,'最多 4 名角色')
     await query('INSERT INTO spell_characters(uid,name,job) VALUES(?,?,?)',id,a.name.trim(),a.job)
    }
    if(op==='delete'){
     check(!(await query("SELECT uid FROM spell_members WHERE uid=? AND cid=?",id,Number(a.cid))).length,'请先离开房间')
     await query('DELETE FROM spell_characters WHERE uid=? AND id=?',id,Number(a.cid))
    }
    if(op==='solo'){
     check(!m,'你还有未结束的对局或队伍，请先继续或退出')
     check(allow(hostRates,id,10,60000),'开局过于频繁，请稍后再试')
     const job:Role=roles.includes(a.job)?a.job:'mage'
     const mode=a.mode==='endless'?'endless':a.mode==='campaign'?'campaign':'story'
     const branch=a.branch===1?1:0
     const seedVal=String(a.seed||'').slice(0,32)
     const chars=await query('SELECT id,name,job FROM spell_characters WHERE uid=? ORDER BY id ASC',id)
     let cid=chars.find((c:any)=>c.job===job)?.id
     if(!cid&&chars.length<policy.characters){
      const baseName=(u.nick+'·'+jobs[job].name).slice(0,24)
      let name=baseName,suffix=2
      while(chars.some((c:any)=>c.name===name))name=(baseName.slice(0,22)+suffix++).slice(0,24)
      const res=await query('INSERT INTO spell_characters(uid,name,job) VALUES(?,?,?)',id,name,job)
      cid=res.insertId
     }else if(!cid&&chars.length>0)cid=chars[0].id
     check(cid,'角色初始化失败')
     const code='@'+randomUUID().replaceAll('-','').slice(0,31)
     const salt=randomBytes(16).toString('hex')
     await query('INSERT INTO spell_modes VALUES(?,?)',code,mode)
     await query('INSERT INTO spell_locks VALUES(?,?,?,?)',code,(u.nick+' 的单人远征').slice(0,cfg.name),salt,null)
     await query('INSERT INTO spell_rooms(code,port,host,started,created,seed) VALUES(?,?,?,1,?,?)',code,port,id,Date.now(),seedVal)
     await query('INSERT INTO spell_room_meta(code,branch,solo,job) VALUES(?,?,1,?)',code,branch,job)
     await query('INSERT INTO spell_members(uid,cid,code,ready,ticket,entered) VALUES(?,?,?,1,?,0)',id,cid,code,randomUUID())
     await query('INSERT INTO spell_profiles(uid,last_role,last_mode,last_branch,updated) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE last_role=VALUES(last_role),last_mode=VALUES(last_mode),last_branch=VALUES(last_branch),updated=VALUES(updated)',id,job,mode,branch,Date.now())
     return reply({ok:true,code,job,mode,branch})
    }
    if(op==='abandon'){
     check(m&&m.started,'当前没有进行中的对局')
     await leave(m)
     return reply({ok:true})
    }
    if(op==='host'||op==='join'){
     check(!m,'请先离开当前房间')
     check((await query('SELECT id FROM spell_characters WHERE uid=? AND id=?',id,Number(a.cid))).length,'请选择角色')
     const code=op==='host'?'@'+randomUUID().replaceAll('-','').slice(0,31):String(a.code)
     const pass=String(a.pass||''),title=String(a.title||u.nick+' 的队伍').slice(0,cfg.name)
     check(pass.length<=cfg.password,'密码过长')
     if(op==='host'){
      check(allow(hostRates,id,6,60000),'建房过于频繁，请稍后再试')
      const salt=randomBytes(16).toString('hex')
      await query('INSERT INTO spell_modes VALUES(?,?)',code,a.mode==='endless'?'endless':a.mode==='campaign'?'campaign':'story')
      await query('INSERT INTO spell_locks VALUES(?,?,?,?)',code,title,salt,pass?await derive(pass,salt,64):null)
      await query('INSERT INTO spell_rooms(code,port,host,created,seed) VALUES(?,?,?,?,?)',code,port,id,Date.now(),String(a.seed||'').slice(0,32))
      await query('INSERT INTO spell_room_meta(code,branch,solo,job) VALUES(?,?,0,NULL)',code,a.branch===1?1:0)
     }else{
      check(/^@[a-f0-9]{31}$/.test(code))
      if(a.invited){const inv=invites.get(id);check(inv&&inv.code===code&&inv.until>Date.now(),'邀请已失效')}
      const [lock]=await query('SELECT salt,digest FROM spell_locks WHERE code=?',code)
      if(lock?.digest)check(timingSafeEqual(lock.digest,await derive(pass,lock.salt,64) as Buffer),'房间密码错误')
      check((await query('SELECT code FROM spell_rooms WHERE port=? AND code=? AND started=0',port,code)).length&&(await query('SELECT uid FROM spell_members WHERE code=?',code)).length<expedition.party,'已开局或已满员')
     }
     await query('INSERT INTO spell_members(uid,cid,code,ready,ticket) VALUES(?,?,?,?,?)',id,Number(a.cid),code,Number(op==='host'),randomUUID())
    }
    if(op==='host'||op==='join'){invites.delete(id);post((await member(id)).code,'系统 · '+u.nick+' 已加入')}
    if(op==='leave'){check(!m?.entered,'请在战斗中退出本局');if(m)post(m.code,'系统 · '+m.name+' 已离开');await leave(m)}
    if(op==='ready'&&m&&!m.started&&id!==m.host)await query('UPDATE spell_members SET ready=1-ready WHERE uid=?',id)
    if(op==='start'){
     check(m&&m.host===id&&!m.started&&!(await query('SELECT uid FROM spell_members WHERE code=? AND ready=0 AND uid<>?',m.code,id)).length,'仅房主可在全员准备后开始')
     await query('UPDATE spell_rooms SET started=1 WHERE code=?',m.code)
    }
    if(op==='friend'){
     const [f]=await query('SELECT id FROM spell_users WHERE login=?',String(a.login))
     check(f&&f.id!==id,'未找到该玩家')
     const res=await query('UPDATE spell_friends SET accepted=1 WHERE sender=? AND recipient=?',f.id,id)
     if(!res.affectedRows)await query('INSERT IGNORE INTO spell_friends(sender,recipient) VALUES(?,?)',id,f.id)
    }
    if(op==='decline'){
     const inv=invites.get(id);invites.delete(id)
     if(inv&&inv.until>Date.now())post(inv.code,'系统 · '+u.nick+' 拒绝了邀请')
    }
    if(op==='invite'){
     check(m&&!m.started,'请先创建等待中的队伍')
     check((await query('SELECT sender,recipient FROM spell_friends WHERE accepted=1 AND (sender=? OR recipient=?)',id,id)).some((f:any)=>(f.sender===id?f.recipient:f.sender)===Number(a.id)),'仅可邀请好友')
     const target=Number(a.id)
     check(status(target)!=='离线','好友离线')
     invites.set(target,{from:id,name:u.nick,code:m.code,until:Date.now()+cfg.invite})
     io.of('/hall').to('friend'+target).emit('invite',{name:u.nick,code:m.code})
    }
    return reply({ok:true})
   })
  }catch(e:any){reply({error:e instanceof RangeError?e.message:e.code==='ER_DUP_ENTRY'?'名称重复或已有队伍':'操作失败，请稍后重试'})}
 }))
 const dir='saves/results-'+port
 mkdirSync(dir,{recursive:true})
 async function flush(file:string){
  const {uid,code,result,kills,seconds,ended,detail,extractedItems}=JSON.parse(readFileSync(file,'utf8'))
  const m=await member(uid)
  if(m&&m.code===code){
   const histRes=await query('INSERT IGNORE INTO spell_history VALUES(?,?,?,?,?,?,?)',uid,code,m.name,result,kills,seconds,ended)
   if(histRes.affectedRows){
    const gained=calculateRunXp(result,kills,seconds,detail,m.mode)
    if(gained>0){
     const [cur]=await query('SELECT xp FROM spell_progression WHERE uid=?',uid)
     const oldXp=Number(cur?.xp||0),newXp=oldXp+gained
     await query('REPLACE INTO spell_progression(uid,xp,updated) VALUES(?,?,?)',uid,newXp,Date.now())
     const before=levelFromXp(oldXp),after=levelFromXp(newXp)
     io.of('/hall').to('friend'+uid).emit('xpGain',{gained,oldLevel:before.level,newLevel:after.level,progression:after})
    }
    if(extractedItems?.length){
     const stash=await loadStash(uid)
     const count=mergeExtracted(stash,extractedItems)
     if(count>0){
      await saveStash(uid,stash.items,stash.worn)
      io.of('/hall').to('friend'+uid).emit('lootExtracted',{count,total:stash.items.length})
     }
    }
   }
   if(detail){
    const ok=eligible(detail,result,kills,seconds)&&detail.mode===(m.mode||'story')
    const previous=ok?awards(await bestFor(uid)):null
    const added=await query('INSERT IGNORE INTO spell_records VALUES(?,?,?,?,?,?)',uid,code,detail.mode,Number.isSafeInteger(detail.ticks)?detail.ticks:0,Number(ok),JSON.stringify(detail))
    if(previous&&added.affectedRows){
     const unlocked=awards(await bestFor(uid)).filter(([,value,goal],i)=>value>=goal&&previous[i][1]<goal).map(([name])=>name)
     if(unlocked.length)io.of('/hall').to('friend'+uid).emit('medals',unlocked)
    }
   }
   await leave(m)
  }
  unlinkSync(file)
 }
 function retry(){return serial(async()=>{
  for(const name of readdirSync(dir))if(name.endsWith('.json'))await flush(dir+'/'+name)
 })}
 await retry()
 const retryTimer=setInterval(()=>void retry().catch(()=>console.error('战绩待重试')),cfg.retry).unref()
 return {
  track,
  close(){clearInterval(hostTimer);clearInterval(retryTimer)},
  async seat(token:string,code:string){
   const u=await user(token),m=u&&await member(u.id)
   return m?.started&&m.code===code?m:null
  },
  enter:(m:any)=>query('UPDATE spell_members SET entered=1 WHERE uid=? AND code=?',m.uid,m.code),
  finish:(code:string,id:string,result:string,kills:number,seconds:number,detail?:Summary,extractedItems?:Item[])=>serial(async()=>{
   const uid=Number(id.slice(1)),file=dir+'/'+hash(code+id)+'.json'
   if(!readdirSync(dir).includes(file.split('/').pop()!)){
    writeFileSync(file+'.tmp',JSON.stringify({uid,code,result,kills,seconds,detail,extractedItems,ended:Date.now()}))
    renameSync(file+'.tmp',file)
   }
   await flush(file)
  })
 }
}
