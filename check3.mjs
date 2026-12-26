import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {io} from 'socket.io-client'
const room='proof'+Date.now(),url='http://127.0.0.1:5173/'
const br=await chromium.launch({channel:'chrome',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const errors=[]
const spectator=io(url,{auth:{room}})
let w
spectator.on('world',s=>w=s)
try{
 const p=await br.newPage({viewport:{width:1280,height:800}})
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await p.goto(url+'#'+room)
 assert.match(await p.innerText('#mode'),/^3D/)
 await p.click('#go');await p.waitForSelector('#hud:not([hidden])')
 assert.equal(await p.locator('#game canvas').count(),2)
 const player=()=>Object.entries(w.people).find(([id])=>id!==spectator.id)[1]
 await p.mouse.move(1000,400)
 await p.mouse.wheel(0,-500)
 await p.waitForTimeout(550)
 await p.screenshot({path:'zoom-test.png'})
 await p.mouse.click(1000,400)
 await p.waitForTimeout(120)
 const a=player().input.a
 console.log('aim after zoom',a)
 assert.ok(Math.abs(a+Math.PI/4)<.065)
 const start=player()
 await p.keyboard.down('w');await p.waitForTimeout(385);await p.keyboard.up('w')
 assert.ok(player().x<start.x-25&&player().y<start.y-25)
 console.log('screen-relative W',player().x,player().y)
 await p.keyboard.down('ShiftLeft');await p.keyboard.down('s')
 await p.waitForTimeout(385)
 assert.ok(player().input.walk&&Math.round(player().speed)===112)
 await p.keyboard.up('ShiftLeft');await p.waitForTimeout(220)
 assert.ok(!player().input.walk&&Math.round(player().speed)===246)
 await p.keyboard.up('s')
 console.log('walk and release Shift OK')
 const prev=player()
 await p.mouse.click(1160,400,{button:'right'})
 await p.waitForTimeout(220)
 assert.equal(player().x,prev.x);assert.equal(player().y,prev.y)
 await p.keyboard.down('d');await p.waitForTimeout(385);await p.keyboard.up('d')
 assert.ok(player().x>prev.x&&player().y<prev.y)
 console.log('WASD-only movement (right-click disabled) OK')
 await p.keyboard.press('Space');await p.waitForTimeout(125)
 assert.ok(player().cd>0)
 for(const [key,expected] of [['1',4],['2',3]]){
  await p.keyboard.down(key);await p.waitForTimeout(115)
  assert.equal(player().input.b,expected);assert.equal(player().input.cast,true)
  await p.keyboard.up(key)
 }
 await p.mouse.down();await p.waitForTimeout(700);await p.mouse.up()
 await p.screenshot({path:'live-test.png'})
 const flat=await br.newPage()
 await flat.goto(url+'?mode=2d#'+room)
 await flat.click('#go');await flat.waitForSelector('#hud:not([hidden])')
 assert.equal(await flat.locator('#game canvas').count(),1)
 await flat.waitForFunction(()=>document.querySelector('#status').textContent.includes('3/4'))
 console.log('mixed views OK')
 assert.deepEqual(errors,[])
}finally{spectator.close();await br.close()}