import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {setTimeout as delay} from 'node:timers/promises'
import {chromium} from 'playwright'

const conflict=createServer((req,res)=>res.end('not the game'))
conflict.listen(0,'127.0.0.1')
await once(conflict,'listening')
const port=conflict.address().port,url='http://127.0.0.1:'+port
const children=new Set()
function launch(){
 const proc=spawn(process.execPath,['launcher.mjs'],{
  env:{...process.env,SPELL_PORT:String(port)},windowsHide:true,stdio:['ignore','pipe','pipe']})
 children.add(proc)
 proc.output=''
 for(const stream of [proc.stdout,proc.stderr])stream.setEncoding('utf8').on('data',s=>{proc.output+=s})
 proc.on('exit',()=>children.delete(proc))
 return proc
}
async function ready(proc,count=1){
 for(let i=0;i<150;i++){
  const ids=[...proc.output.matchAll(/就绪 .* PID=(\d+)/g)]
  if(ids.length>=count)return Number(ids[count-1][1])
  if(proc.exitCode!==null)break
  await delay(100)
 }
 throw Error(proc.output)
}
let browser
try{
 const other=launch()
 assert.equal((await once(other,'exit'))[0],1)
 assert.match(other.output,/端口.*占用/)
 assert.equal(await (await fetch(url)).text(),'not the game')
 await new Promise(r=>conflict.close(r))
 const invalid=spawn(process.execPath,['launcher.mjs'],{env:{...process.env,SPELL_PORT:'65536'},windowsHide:true})
 assert.equal((await once(invalid,'exit'))[0],1)
 const guard=launch(),pid=await ready(guard)
 const duplicate=launch()
 assert.equal((await once(duplicate,'exit'))[0],0)
 assert.match(duplicate.output,/复用/)
 console.log('PASS port conflict, invalid port, duplicate launch')
 browser=await chromium.launch({channel:'chrome'})
 const page=await browser.newPage()
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(12000)
 await page.goto(url+'/?mode=2d&play=endless#recovery')
 await page.click('#go')
 await page.waitForSelector('#hud:not([hidden])')
 process.kill(pid,'SIGKILL')
 await page.waitForSelector('#connection:not([hidden])')
 const pid2=await ready(guard,2)
 assert.notEqual(pid,pid2)
 await page.waitForSelector('#hud:not([hidden])')
 assert(await page.isHidden('#connection'))
 process.kill(pid2,'SIGKILL')
 await ready(guard,3)
 await page.waitForSelector('#hud:not([hidden])')
 assert.match(guard.output,/2 秒后自动重启/)
 console.log('PASS two crashes, backoff and browser rejoin')
 let attempts=0
 await page.route('**/socket.io/**',r=>{attempts++;return r.fulfill({status:503,body:'offline'})})
 guard.kill()
 await page.waitForFunction(()=>document.querySelector('#connection').textContent.includes('已停止自动重试'),null,{timeout:35000})
 assert.match(await page.textContent('#connection'),/503/)
 await delay(1500)
 assert.equal(attempts,6)
 await page.unroute('**/socket.io/**')
 const second=launch()
 await ready(second)
 await page.click('#go')
 await page.waitForSelector('#hud:not([hidden])')
 assert(await page.isHidden('#connection'))
 assert.deepEqual(errors,[])
 console.log('PASS HTTP 503, six retries, manual reconnect after intentional stop')
}finally{
 if(browser)await browser.close()
 for(const proc of children)proc.kill()
 conflict.close()
}
