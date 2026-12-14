import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome'})
const p=await browser.newPage({viewport:{width:1360,height:820}})
p.setDefaultTimeout(5500)
let errors=[]
p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,200))})
p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log(m.text().slice(0,120))})
try{
 await p.goto('http://127.0.0.1:'+(process.env.SPELL_PORT||5173)+'/')
 await p.click('#preview')
 await p.waitForSelector('#gallery:not([hidden])')
 const motions=p.locator('#motions button')
 assert.equal(await motions.count(),9)
 for(let i=0;i<9;i++){
  await motions.nth(i).click()
  await p.waitForTimeout(i===7?1000:i===5||i===6?80:350)
  await p.screenshot({path:'pose-'+i+'.png'})
 }
 await motions.first().click()
 await p.mouse.move(830,350);await p.mouse.down();await p.mouse.move(1060,350,{steps:5});await p.mouse.up()
 await p.waitForTimeout(500);await p.screenshot({path:'pose-back.png'})
 await p.click('#return');await p.click('#go')
 await p.waitForSelector('#hud:not([hidden])')
 await p.waitForTimeout(550)
 await p.screenshot({path:'gameplay.png'})
 assert.deepEqual(errors,[])
}finally{await browser.close()}