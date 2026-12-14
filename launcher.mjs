import {fork,spawn} from 'node:child_process'
import {createServer} from 'node:net'
import {appendFileSync,existsSync,renameSync,statSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const port=Number(process.env.SPELL_PORT??5173),host='127.0.0.1'
const url='http://'+host+':'+port
const policy={stable:30000,first:1000,max:15000,probe:2000,startup:15000}
let child,timer,stopping=false,failures=0,opened=false
function log(message){
 const line=new Date().toISOString()+' '+message
 console.log(line)
 try{
  if(existsSync('server.log')&&statSync('server.log').size>1024*1024)
   renameSync('server.log','server.previous.log')
  appendFileSync('server.log',line+'\n')
 }catch(err){console.error('无法写入 server.log',err.message)}
}
function openGame(){
 if(opened||!process.argv.includes('--open'))return
 opened=true
 spawn('explorer.exe',[url+'/'],{stdio:'ignore',windowsHide:true})
  .on('error',()=>log('请手动打开 '+url)).unref()
}
async function available(){
 const probe=createServer()
 try{
  await new Promise((resolve,reject)=>{
   probe.once('error',reject)
   probe.listen({host,port,exclusive:true},resolve)
  })
  await new Promise(resolve=>probe.close(resolve))
  return true
 }catch(e){
  if(e.code!=='EADDRINUSE')throw e
  let match=false
  try{
   const r=await fetch(url+'/healthz',{signal:AbortSignal.timeout(policy.probe),redirect:'error'})
   match=r.ok&&r.headers.get('x-spell-service')==='spell-assembly'&&(await r.text())==='ready'
  }catch{}
  if(!match)throw Error('端口 '+port+' 已被其他程序占用或旧服务未响应。请检查原服务，或设置 SPELL_PORT 后重新启动。未关闭占用进程。')
  log('游戏服务已运行，复用 '+url)
  openGame()
  return false
 }
}
function stop(){
 stopping=true
 clearTimeout(timer)
 if(child)child.kill()
}
process.on('SIGINT',stop)
process.on('SIGTERM',stop)
function restart(){
 if(stopping)return
 const wait=Math.min(policy.max,policy.first*2**failures++)
 log('服务异常退出，'+wait/1000+' 秒后自动重启')
 timer=setTimeout(start,wait)
}
async function start(){
 try{
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('SPELL_PORT 必须是 1 到 65535 的整数')
  if(!existsSync('dist/index.html'))throw Error('缺少 dist/index.html，请先运行 npm run build')
  if(!existsSync('node_modules/socket.io')||!existsSync('node_modules/mysql2'))throw Error('缺少依赖，请先运行 npm ci')
  if(!await available()||stopping)return
  const worker=child=fork('./server.ts',[],{execArgv:['--experimental-strip-types'],silent:true,windowsHide:true})
  const started=Date.now()
  const deadline=setTimeout(()=>{log('服务启动超时');worker.kill()},policy.startup)
  worker.stdout.pipe(process.stdout,{end:false})
  worker.stderr.on('data',s=>log(s.toString().trimEnd()))
  worker.on('error',e=>log('启动错误 '+e.message))
  worker.once('message',msg=>{
   if(msg!=='ready'||stopping)return
   clearTimeout(deadline)
   log('游戏服务就绪 '+url+' PID='+worker.pid)
   openGame()
  })
  worker.once('close',(code,signal)=>{
   clearTimeout(deadline)
   child=undefined
   log('服务结束 PID='+worker.pid+' code='+code+' signal='+signal)
   if(code===78){log('请修正 MySQL 配置后重新启动');process.exitCode=1;return}
   if(Date.now()-started>=policy.stable)failures=0
   restart()
  })
 }catch(e){
  log('启动失败 · '+e.message)
  process.exitCode=1
 }
}
start()
