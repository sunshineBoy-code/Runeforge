import {chromium} from 'playwright'
import {io} from 'socket.io-client'
import assert from 'node:assert/strict'
const url='http://127.0.0.1:'+(process.env.SPELL_PORT||5173)
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
try{
 for(const mode of ['?mode=2d&play=endless','?play=endless']){
  const room='forge'+Date.now()
  const page=await browser.newPage({viewport:{width:1050,height:680}})
  page.on('pageerror',err=>{errors.push(err.message);console.log(err.message)})
  page.setDefaultTimeout(9000)
  await page.goto(url+'/'+mode+'#'+room)
  await page.click('#prepare')
  await page.click('#matrices section:nth-child(3) button:nth-of-type(2)')
  await page.click('#inscribe')
  await page.click('#go')
  await page.waitForSelector('#formulaBar')
  assert.match(await page.innerText('#formula'),/寒霜/)
  await page.keyboard.press('e')
  await page.waitForFunction(()=>document.querySelector('#charge').textContent.includes('秒'))
  await page.keyboard.press('b')
  await page.click('#defaultKit')
  await page.click('#inscribe')
  await page.waitForFunction(()=>document.querySelector('#formula').textContent.includes('烈焰'))
  assert.match(await page.innerText('#charge'),/秒/)
  console.log(mode,await page.locator('#game canvas').count(),'canvas, cast and cooldown OK')
  await page.close()
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
const room='four'+Date.now()
const peers=['mage','control','healer','warrior'].map(role=>io(url,{auth:{role,room,kit:[0,0,0,0]}}))
try{
 await Promise.all(peers.map(s=>new Promise((resolve,reject)=>{
  let sent=false
  const timer=setTimeout(()=>reject(Error('sync timeout')),7000)
  s.on('world',w=>{
   const team=Object.values(w.people)
   if(team.length!==4)return
   if(!sent){sent=true;s.emit('spell',0)}
   if(team.every(p=>p.casts===1)&&w.magic.orbs.length===12){
    clearTimeout(timer);resolve()
   }
  })
 })))
 console.log('4 players, 12 synchronized projectiles OK')
}finally{peers.forEach(s=>s.disconnect())}
