// Isolated visual fixture for two synchronized clients.
import {World} from './world.ts'
import {tick,build,biomes} from './terrain.ts'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
process.env.SPELL_PORT='5381'
let world
const step=World.prototype.step
World.prototype.step=function(){world=this;if(!this.terrain)step.call(this)}
await import('./server.ts')
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const errors=[]
async function join(flat){
 const p=await browser.newPage({viewport:{width:1100,height:700}})
 p.setDefaultTimeout(15000)
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 await p.goto('http://127.0.0.1:5381/?seed=ENV-1'+(flat?'&mode=2d':'')+'#terrain')
 await p.click('#go');await p.waitForSelector('#hud:not([hidden])')
 assert.equal(await p.locator('#game canvas').count(),flat?1:2)
 return p
}
try{
 const p=await join(false),q=await join(true)
 const r=world.route
 for(const bio of [0,1,2,3,4,5]){
  const n=r.nodes.find(x=>bio===4?x.extra:!x.extra&&x.room===(bio===5?5:bio+1))
  r.trail=[n.id];world.room=n.room;r.battles=bio===4?3:n.room
  const a=world.terrain=build(r)
  world.mobs=[]
  for(const [i,h] of Object.values(world.people).entries()){h.x=900+i*52;h.y=650}
  a.pads[0].left=21
  await Promise.all([p,q].map(tab=>tab.waitForFunction(b=>document.querySelector('#locality').textContent.includes(b),biomes[bio])))
  await p.waitForTimeout(650)
  await p.screenshot({path:'biome-'+bio+'.png'})
  if(bio===3)await q.screenshot({path:'biome-flat.png'})
 }
 const a=world.terrain,stone=a.objects.find(o=>o.kind===6)
 for(const h of Object.values(world.people)){h.x=stone.x+51;h.y=stone.y}
 for(const tab of [p,q])await tab.waitForFunction(()=>document.querySelector('#locality').textContent.includes('符文石'))
 await q.keyboard.press('f')
 for(const tab of [p,q])await tab.waitForFunction(()=>!document.querySelector('#locality').textContent.includes('符文石'))
 assert.equal(a.objects[5].hp,0);assert.equal(stone.hp,0)
 const danger=a.pads[0]
 danger.kind=2;danger.left=36
 for(const h of Object.values(world.people)){h.x=danger.x;h.y=danger.y;h.envNext=0}
 for(const tab of [p,q])await tab.waitForFunction(()=>document.querySelector('#locality').textContent.includes('离开喷火'))
 for(let i=0;i<36;i++){world.ticks++;tick(world)}
 for(const tab of [p,q])await tab.waitForFunction(()=>document.querySelector('#health span').textContent==='90')
 assert.deepEqual(errors,[])
 console.log('PASS six biomes in WebGL and Canvas, 2D F switches 3D wall and rune, both clients warned and lose 10 HP')
}catch(e){console.error(e,errors);process.exitCode=1}
finally{await browser.close();process.exit(process.exitCode||0)}
