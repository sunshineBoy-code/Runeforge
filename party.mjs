import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const br=await chromium.launch({channel:'chrome',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const url='http://127.0.0.1:5173/#party'+Date.now()
const roles=['mage','warrior','healer','control'],hp=[100,160,110,105],errors=[]
async function open(){
 const p=await br.newPage({viewport:{width:1280,height:800}})
 p.setDefaultTimeout(15000)
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,160))})
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,140))})
 await p.goto(url)
 return p
}
try{
 const first=await open()
 for(const role of roles){
  await first.click('#jobs [data-role='+role+']')
  await first.click('#preview')
  await first.waitForSelector('#gallery:not([hidden])')
  await first.waitForTimeout(480)
  await first.screenshot({path:'hero-'+role+'.png'})
  await first.keyboard.press('Escape')
 }
 await first.screenshot({path:'choose-job.png'})
 await first.setViewportSize({width:390,height:844})
 await first.screenshot({path:'choose-mobile.png'})
 await first.setViewportSize({width:1280,height:800})
 const pages=[first,...await Promise.all(roles.slice(1).map(()=>open()))]
 await Promise.all(pages.map(async(p,i)=>{
  await p.click('#jobs [data-role='+roles[i]+']')
  await p.click('#go')
  await p.waitForSelector('#hud:not([hidden])')
  assert.equal(await p.locator('#slots button').count(),i===0?6:3)
  assert.equal(Number(await p.textContent('#health span')),hp[i])
  await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('4/4'))
 }))
 console.log('all four roles joined with correct health and attacks')
 await Promise.all(pages.map(async(p,i)=>{
  await p.keyboard.press('2')
  if(i===1)await p.click('#power')
  else await p.keyboard.press('q')
  await p.waitForSelector('#power.cooling')
  await p.mouse.move(900,400)
  await p.mouse.down()
  await p.waitForTimeout(810)
  await p.mouse.up()
  assert.ok(Number(await p.textContent('#mana span'))<100)
 }))
 await first.screenshot({path:'party.png'})
 await first.click('#help')
 await first.click('#leaveRun')
 await first.waitForSelector('#menu:not([hidden])')
 await first.click('#jobs [data-role=warrior]')
 await first.click('#go')
 await first.waitForSelector('#hud:not([hidden])')
 assert.equal(await first.locator('#slots button').count(),3)
 console.log('Q key, skill click, attacks, return and reselect OK')
 assert.deepEqual(errors,[])
}finally{await br.close()}