import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage({viewport:{width:1280,height:800}})
 const errors=[]
 const inputs=[]
 p.on('websocket',ws=>ws.on('framesent',({payload})=>{
  const s=String(payload)
  if(s.startsWith('42["input",'))inputs.push(JSON.parse(s.slice(2))[1])
 }))
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 p.setDefaultTimeout(5000)
 await p.addInitScript(()=>{
  window.nodes=[]
  const create=AudioContext.prototype.createGain
  AudioContext.prototype.createGain=function(){const g=create.call(this);window.nodes.push(g);return g}
 })
 const base=process.env.SETTINGS_URL||'http://127.0.0.1:5173/'
 await p.goto(base+'?mode=2d')
 await p.click('#settings')
 await p.locator('#preferences').screenshot({path:'saves/settings-preview.png'})
 await p.fill('#volmusic','0')
 await p.fill('#voleffects','65')
 await p.fill('#volmaster','45')
 await p.selectOption('#pquality','mid')
 await p.selectOption('#particles','2')
 await p.click('[data-bind=KeyQ]');await p.keyboard.press('e')
 await p.waitForTimeout(350)
 const gains=await p.evaluate(()=>window.nodes.slice(0,3).map(g=>g.gain.value))
 console.log(gains)
 assert(Math.abs(gains[0]-.279)<.01&&Math.abs(gains[1]-.65)<.01&&gains[2]<.01)
 await p.click('#prefClose')
 await p.reload()
 await p.click('#settings')
 assert.equal(await p.inputValue('#volmusic'),'0')
 assert.equal(await p.inputValue('#particles'),'2')
 assert.equal(await p.inputValue('#pquality'),'mid')
 assert.equal(await p.innerText('[data-bind=KeyE] b'),'Q')
 assert.equal(await p.innerText('#power b').catch(()=>''),'E')
 for(const width of [390,320,1440]){
  await p.setViewportSize({width,height:720})
  assert(await p.locator('#preferences').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 }
 await p.click('#prefReset')
 await p.click('#prefClose')
 await p.click('#audio')
 await p.reload()
 await p.click('#settings')
 assert(await p.isChecked('#pmute'))
 await p.click('#prefReset')
 assert.equal(await p.innerText('[data-bind=KeyQ] b'),'Q')
 await p.click('[data-bind=KeyD]');await p.keyboard.press('j')
 await p.click('#prefClose')
 await p.click('#go')
 await p.waitForSelector('#hud:not([hidden])')
 await p.keyboard.down('j');await p.waitForTimeout(400);await p.keyboard.up('j')
 assert(inputs.some(i=>i.x===1))
 await p.click('#settings')
 await p.click('#prefReset')
 await p.click('#prefClose')
 await p.click('#help');await p.click('#leaveRun')
 await p.goto(base+'?mode=3d')
 await p.click('#settings')
 await p.selectOption('#pquality','mid')
 await p.check('#pfps')
 const fps=await p.textContent('#fps')
 console.log('3D scale:',fps)
 assert.match(fps,/85%/)
 await p.click('#prefReset')
 assert.deepEqual(errors,[])
 console.log('PASS mixer, hotkey swap, restore, mute, reset, responsive dialog')
}finally{await b.close()}
