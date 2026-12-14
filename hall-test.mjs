import {World,player} from './world.ts'
import {generate} from './route.ts'
import {waveCount} from './chapter.ts'
import {readFileSync} from 'node:fs'
import {io} from 'socket.io-client'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {MyJournal} from './mysql-store.ts'
import {chromium} from 'playwright'
const url='http://127.0.0.1:58123',db=new MyJournal(58123)
const logins=[],sockets=[]
function open(path='',opts={}){const s=io(url+path,{...opts,reconnection:false,forceNew:true});sockets.push(s);return s}
let browser
const next=()=>{const name='qa_'+randomUUID().slice(0,8);logins.push(name);return name}
async function account(job){
 const s=open('/hall'),login=next(),password=randomUUID()
 let token=''
 async function call(op,args={},fail=false){
 const r=await s.timeout(4000).emitWithAck('action',{op,token,...args})
 if(fail)assert(r.error)
 else assert(!r.error&&!r.expired,JSON.stringify(r.error))
 return r
 }
 token=(await call('register',{login,nick:login,password})).token
 await call('create',{name:job,job})
 const cid=(await call('state')).chars[0].id
 return {call,s,login,password,token,cid}
}
const timer=setTimeout(()=>{console.log('timeout');for(const s of sockets)s.disconnect();process.exit(1)},105000)
try{
 const a=await account('mage'),b=await account('healer')
 await a.call('friend',{login:b.login});await b.call('friend',{login:a.login})
 await a.call('host',{cid:a.cid,title:'测试',pass:'room-test'})
 const locked=(await a.call('state')).m.code
 await b.call('join',{cid:b.cid,code:locked,pass:'wrong'},true)
 await b.call('join',{cid:b.cid,code:locked,pass:'room-test'})
 const uid=(await b.call('state')).u.id,aid=(await a.call('state')).u.id
 await b.call('kick',{id:aid},true)
 await a.call('transfer',{id:uid});await b.call('transfer',{id:aid})
 await a.call('kick',{id:uid})
 assert(!((await b.call('state')).m))
 await a.call('disband')
 await a.call('host',{cid:a.cid})
 const {m,friends}=await a.call('state')
 const inv=once(b.s,'invite')
 await a.call('invite',{id:friends[0].id});assert.equal((await inv)[0].code,m.code)
 assert((await b.call('state')).rooms.some(r=>r.code===m.code))
 await b.call('join',{cid:b.cid,code:m.code})
 await a.call('chat',{text:'x'.repeat(101)},true)
 for(let i=0;i<3;i++)await a.call('chat',{text:'<script>'+i})
 await a.call('chat',{text:'four'},true)
 assert((await b.call('state')).lines.some(l=>l.endsWith('<script>2')))
 console.log('PASS password, host permissions, chat limits')
 if(process.env.TIMED){
  const c=await account('control')
  await c.call('friend',{login:a.login});await a.call('friend',{login:c.login})

  await a.call('invite',{id:(await c.call('state')).u.id})
  a.s.disconnect()
  await new Promise(r=>setTimeout(r,32000))
  assert.equal((await b.call('state')).m.host,uid)
  a.s.connect();await once(a.s,'connect');await a.call('state')
  await b.call('transfer',{id:aid})
  await new Promise(r=>setTimeout(r,29000))
  await c.call('join',{code:m.code,cid:c.cid,invited:true},true)
  console.log('PASS 30s transfer and 60s expiry')
 }
 await a.call('start',{},true);await b.call('start',{},true);await b.call('ready');await a.call('start')
 await a.call('kick',{id:uid},true)
 console.log('PASS lobby')
 const game=token=>open('',{auth:{room:m.code,token}})
 const x=game(a.token),y=game(b.token)
 const [[seat]]=await Promise.all([once(x,'seat'),once(y,'seat')])
 const [world]=await once(x,'world')
 assert.equal(Object.keys(world.people).length,2)
 await once(game(a.token),'occupied')
 const pause=async s=>{const ack=once(s,'suspended');s.emit('suspend');await ack}
 await pause(x);await pause(y)
 const token=(await a.call('login',{login:a.login,password:a.password})).token
 const z=process.env.TEST_HALL_TLS?io('https://127.0.0.1:58443',{ca:readFileSync(process.env.TEST_HALL_TLS),auth:{room:m.code,token}}):game(token)
 sockets.push(z)
 assert.equal((await once(z,'seat'))[0].id,seat.id)
 const second=game(b.token);await once(second,'seat');second.disconnect()
 z.disconnect();await new Promise(r=>setTimeout(r,300))
 assert.equal((await a.call('state')).history.length,1)
 const book=await a.call('records')
 assert.equal(book.recent[0].valid,0)
 assert.equal(book.recent[0].detail.kit.length,4)
 console.log('PASS two seats, duplicate blocked, suspend, independent login and resume, history')
 if(process.env.BOOK){
  const notices=[]
  a.s.on('medals',names=>notices.push(...names))
  for(const t of [3600,2700,6900]){
   await a.call('host',{cid:a.cid,mode:t===6900?'campaign':'story'})
   await a.call('start')
   const code=(await a.call('state')).m.code
   const [[{ticket}]]=await db.pool.execute('SELECT ticket FROM spell_members WHERE code=? AND uid=?',[code,aid])
   const w=new World()
   if(t===6900){w.campaign=true;w.act=2}
   w.room=5;w.ticks=t;w.route=generate('BOOK82')
   w.route.battles=5;w.route.trail.push(w.route.nodes.findIndex(n=>n.kind==='boss'))
   w.wave=waveCount(w)
   const id='u'+aid,p=w.people[id]=player('mage',0)
   p.stats.damage=14500;p.stats.healed=550;p.rescues=2;p.kills=72
   await db.save(code,w,new Map([[id,{ticket,connection:id,until:0}]]))
   const client=open('',{auth:{room:code,token:a.token}})
   const [snap]=await once(client,'world')
   assert.equal(snap.stage,'won')
   await new Promise(r=>setTimeout(r,300))
   client.disconnect()
  }
  const result=await a.call('records')
  assert.equal(notices.filter(s=>s==='初破圣堂').length,1)
  assert.equal(result.best.story,2701)
  assert.equal(result.best.wins,3);assert.equal(result.best.campaign,6901);assert(result.campaign.some(r=>r.nick===a.login))
  assert.equal(result.best.damage,14500)
  assert.equal(result.story.filter(r=>r.nick===a.login).length,1)
  console.log('PASS simulated final room, two wins, personal best, deduplicated leaderboard')
 }
 browser=await chromium.launch({channel:'chrome'})
 const page=await browser.newPage()
 page.setDefaultTimeout(6000)
 page.on('pageerror',e=>console.log(e.message))
 await page.goto(url+'/?mode=2d')
 await page.click('#account')
 await page.fill('#hlogin',next());await page.fill('#hpassword',randomUUID());await page.fill('#hnick','测试')
 await page.click('[data-op=register]')
 await page.click('[data-value="角色"]')
 await page.fill('#hname','星辰')
 await page.click('[data-op=create]')
 if(process.env.BOOK)await page.selectOption('#hmode','endless')
 for(const op of ['host','start'])await page.click('[data-op='+op+']')
 await page.waitForSelector('[data-op=play]')
 for(const width of [1440,600,390,320]){
  await page.setViewportSize({width,height:width>600?900:720})
  for(const name of ['角色','好友','消息','战绩','成就','排行','队伍']){
   await page.click('#hall nav [data-value="'+name+'"]')
   await page.waitForSelector('#hall nav [aria-current=page][data-value="'+name+'"]')
   if(['战绩','成就','排行'].includes(name))await page.waitForFunction(()=>!document.querySelector('#hall').innerText.includes('正在读取'))
   const m=await page.locator('#hall').evaluate(h=>[h.scrollWidth-h.clientWidth,h.querySelector('nav').getBoundingClientRect().top-h.querySelector('[data-op=logout]').getBoundingClientRect().bottom])
   console.assert(m[0]<=1&&m[1]>=0,width,name,m)
   assert(m[0]<=1&&m[1]>=0)
  }
  if(width===1440)await page.locator('#hall').screenshot({path:'saves/check-hall.png'})
  await page.click('#hall [data-op=close]')
  await page.click('#account')
  await page.waitForSelector('[data-op=play]')
 }
 console.log('PASS responsive navigation')
 await page.setViewportSize({width:1280,height:800})
 await page.click('[data-op=play]')
 await page.waitForSelector('#hud:not([hidden])')
 if(process.env.BOOK){
  await page.waitForSelector('#finalReport[open]',{timeout:65000})
  assert.match(await page.innerText('#finalReport'),/无尽试炼/)
  await page.click('#finalReport button')
  await page.click('[data-value="战绩"]')
  await page.click('.runCard summary')
  await page.waitForSelector('.runCard .gearList')
  await page.click('[data-value="成就"]')
  await page.waitForSelector('#hall .metrics')
  await page.click('[data-value="排行"]')
  await page.getByText('无尽 · 最久生存',{exact:false}).waitFor()
  assert.match(await page.innerText('#hall'),/测试.*秒/s)
  console.log('PASS endless report, records, awards, ranking')
 }
 console.log('PASS browser')
}finally{
 clearTimeout(timer)
 await browser?.close()
 for(const s of sockets)s.disconnect()
 await new Promise(r=>setTimeout(r,350))
 for(const login of logins){
 const [[u]]=await db.pool.execute('SELECT id FROM spell_users WHERE login=?',[login])
 if(!u)continue
 const id=u.id
 const [rooms]=await db.pool.execute('SELECT code FROM spell_rooms WHERE port=58123 AND host=?',[id])
 for(const {code} of rooms){
 await db.pool.execute('DELETE FROM spell_runs WHERE server_port=58123 AND room=?',[Buffer.from(code)])
 await db.pool.execute('DELETE FROM spell_modes WHERE code=?',[code])
 await db.pool.execute('DELETE FROM spell_locks WHERE code=?',[code])
 await db.pool.execute('DELETE FROM spell_rooms WHERE port=58123 AND code=?',[code])
 }
 await db.pool.execute('DELETE FROM spell_friends WHERE sender=? OR recipient=?',[id,id])
 for(const t of ['records','members','history','characters','sessions'])await db.pool.execute('DELETE FROM spell_'+t+' WHERE uid=?',[id])
 await db.pool.execute('DELETE FROM spell_users WHERE id=?',[id])
 }
 await db.close()
}
