import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const br=await chromium.launch({channel:'chrome'})
const errors=[]
try{
const p=await br.newPage({viewport:{width:1360,height:830}})
p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,120))})
await p.goto('http://127.0.0.1:5173/')
await p.click('[data-role=healer]')
await p.locator('#branches button').nth(1).click()
await p.screenshot({path:'chap-menu.png'})
await p.setViewportSize({width:390,height:844})
await p.screenshot({path:'chap-small.png'})
await p.setViewportSize({width:1360,height:830})
await p.click('#go')
await p.waitForSelector('#hud:not([hidden])',{timeout:8500})
await p.waitForTimeout(1350)
await p.screenshot({path:'chap-fight.png'})
await p.keyboard.press('2');await p.mouse.move(940,340);await p.mouse.down();await p.waitForTimeout(1200);await p.mouse.up()
await p.screenshot({path:'chap-live.png'})
assert.equal(await p.innerText('#jobLabel'),'圣印裁决')
assert.deepEqual(errors,[])
}finally{await br.close()}