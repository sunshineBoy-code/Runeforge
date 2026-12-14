import type {World,Hero} from './world.ts'
import {checkpoint} from './balance.ts'
import {jobs} from './roles.ts'
export type Entry={room:string,id:string,ticket:string,at:number,role:Hero['role'],stage:string,slot:number}
const prefix='spell-run:'
const get=(id:string)=>document.getElementById(id)!
export const shelf=get('shelfRuns') as HTMLDialogElement
export function entry(w:World,p:Hero,room:string,id:string,ticket:string):Entry{
 const stage=!w.room?'无尽试炼':'第一章 · 第 '+(w.route?.battles||w.room)+' 战'
 return {room,id,ticket,at:Date.now(),role:p.role,stage,slot:p.slot}
}
export function remember(e:Entry){
 try{localStorage.setItem(prefix+e.id,JSON.stringify(e));return true}catch{return false}
}
export function discard(id:string){
 try{localStorage.removeItem(prefix+id)}catch{}
}
function available(){
 const items:Entry[]=[]
 try{
  for(const key of Object.keys(localStorage)){
   if(!key.startsWith(prefix))continue
   try{
    const e=JSON.parse(localStorage.getItem(key)!)
    if(!e||typeof e.ticket!=='string'||!jobs[e.role as Hero['role']]||e.at+checkpoint.retentionHours*3600000<=Date.now())localStorage.removeItem(key)
    else items.push(e)
   }catch{}
  }
 }catch{}
 return items.sort((a,b)=>b.at-a.at)
}
export function list(open:(e:Entry)=>void){
 const btn=get('continueRun'),entries=available()
 btn.hidden=!entries.length
 btn.textContent='继续对局　'+entries.length
 btn.onclick=()=>{
  const pane=get('runList');pane.replaceChildren()
  for(const e of available()){
   const b=document.createElement('button'),hint=document.createElement('small')
   b.type='button';b.textContent=e.stage+'　·　'+jobs[e.role].name+' '+(e.slot+1)
   hint.textContent='房间 '+e.room+'　·　'+new Date(e.at).toLocaleString('zh-CN')
   b.append(hint);b.onclick=()=>{shelf.close();open(e)}
   pane.append(b)
  }
  if(pane.childElementCount)shelf.showModal()
  else btn.hidden=true
 }
}
