import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {io} from 'socket.io-client'
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const errors=[],room='multi'+Date.now(),url='http://127.0.0.1:5173/'
try{
const pages=await Promise.all([1,2,3,4].map(async()=>{
 const p=await browser.newPage({viewport:{width:960,height:640}})
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(18000)
 await p.goto(url+'#'+room)
 await p.click('#go')
 await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('4/4'))
 assert.equal(await p.locator('#game canvas').count(),2)
 return p
}))
console.log('4 WebGL players joined')
const extra=io(url,{auth:{room}})
try{
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('missing room cap')),6000)
  extra.once('full',()=>{clearTimeout(timer);resolve()})
 })
}finally{extra.close()}
console.log('fifth rejected')
await Promise.all(pages.map(async p=>{
 await p.keyboard.press('6');await p.mouse.move(765,345);await p.mouse.down();await p.waitForTimeout(1800);await p.mouse.up()
 console.log(await p.textContent('#status'),await p.textContent('#score'),await p.textContent('#mana span'))
 assert.ok(+await p.textContent('#mana span')<100)
}))
assert.deepEqual(errors,[])
}finally{await browser.close()}