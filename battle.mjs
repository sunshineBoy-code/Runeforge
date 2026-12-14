import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {io} from 'socket.io-client'
const url='http://127.0.0.1:5173/',room='ash'+Date.now()
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const errors=[]
const page=await browser.newPage({viewport:{width:1360,height:840}})
page.setDefaultTimeout(9000)
page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,170))})
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,220))})
let observer
try{
 await page.goto(url+'?play=endless#'+room)
 await page.click('#preview')
 await page.click('#switchActor')
 const motions=page.locator('#motions button')
 assert.equal(await motions.count(),6)
 for(let i of [0,1,2,3,4,5]){
  await motions.nth(i).click()
  await page.waitForTimeout([400,200,845,490,60,400][i])
  await page.screenshot({path:'beast-'+i+'.png'})
 }
 await page.click('#switchActor')
 assert.equal(await motions.count(),9)
 await page.keyboard.press('Escape')
 await page.click('#go')
 await page.waitForSelector('#hud:not([hidden])')
 await page.keyboard.press('m')
 await page.waitForTimeout(440)
 await page.screenshot({path:'dungeon.png'})
 observer=io(url,{auth:{room}})
 let w,fire=false,peak=0
 observer.on('world',v=>{w=v;peak=Math.max(peak,v.fires.length);if(v.fires.length)fire=true})
 await page.keyboard.press('6')
 await page.mouse.move(1100,400)
 await page.mouse.down()
 for(let i=0;i<50&&!fire;i++)await page.waitForTimeout(110)
 await page.waitForTimeout(240)
 await page.screenshot({path:'flames.png'})
 await page.keyboard.press('m')
 await page.mouse.move(370,410)
 await page.waitForTimeout(700)
 await page.screenshot({path:'sweep.png'})
 await page.mouse.up()
 assert.ok(fire)
 console.log('six previews, two-way actor toggle, fire patches',peak)
 // Wait for the server to acknowledge release and resolve every projectile.
 const until=async(pred,label)=>{
  for(let i=0;i<160;i++){if(pred())return;await page.waitForTimeout(50)}
  throw Error(label+' at tick '+w.ticks+', shots '+w.shots.length+', fires '+JSON.stringify(w.fires))
 }
 await until(()=>!Object.values(w.people).some(h=>h.input.cast||h.tap)&&!w.shots.length,'release')
 const limit=w.ticks+Math.max(0,...w.fires.map(f=>f.t))
 await until(()=>w.ticks>=limit,'fire expiration')
 assert.equal(w.fires.length,0)
 console.log('all fire expired after the last projectile')
 assert.deepEqual(errors,[])
}finally{observer?.close();await browser.close()}