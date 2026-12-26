import {graphSerialize,graphDeserialize,sha256Hex} from './graph-codec.ts'
import {checkpoint as cfg,squad,expedition} from './balance.ts'
import {World} from './world.ts'
import {combined,parked} from './party.ts'
import {histories,restoreHistories} from './tactics.ts'
import {cancel} from './feel.ts'
import {jobs} from './roles.ts'

export type Link={ticket:string,connection:string,until:number,paused?:boolean}
export type Team=Map<string,Link>
const hash=(b:Uint8Array)=>sha256Hex(b instanceof Uint8Array?b:new Uint8Array(b))
export const lifetime=cfg.retentionHours*3600000
export type Row={version:number,saved:number,body:Uint8Array,mirror:Uint8Array,digest:string}
export function complete(w:World){
 return w.stage==='won'||w.stage==='lost'||!w.room&&!Object.values(combined(w)).some(p=>p.hp>0)
}
function pack(room:string,w:World,team:Team,saved:number){
 const people=combined(w)
 const world={...w,people,offline:[]}
 // Preserve shared projectile records and history references in the same graph.
 for(const k of Object.keys(world))if(typeof Reflect.get(world,k)==='function')Reflect.deleteProperty(world,k)
 // A coordinated pause extends only the seats that explicitly saved.
 const suspended=Object.keys(w.people).length===0
 const seats=Array.from(team,([id,l])=>({id,ticket:l.ticket,until:l.connection||suspended&&l.paused?0:l.until}))
 return graphSerialize({room,version:cfg.schema,saved,world,seats,history:histories(Object.values(people),w.mobs)})
}
function unpack(room:string,row:Row,data:Uint8Array,now:number){
 const bytes=data instanceof Uint8Array?data:new Uint8Array(data)
 if(hash(bytes)!==row.digest)throw Error('校验失败')
 const snap=graphDeserialize(bytes)
 if(snap.room!==room||snap.version!==cfg.schema||row.saved!==snap.saved)throw Error('存档标识不符')
 const w=Object.assign(new World(),snap.world) as World
 const team:Team=new Map(),slots=new Set<number>()
 if(!['fight','pick','route','visit'].includes(w.stage)||!Array.isArray(w.mobs)||
  !Number.isSafeInteger(w.ticks)||snap.seats.length!==Object.keys(w.people).length||
  snap.seats.length>expedition.party||!snap.seats.length)throw Error('存档结构错误')
 for(const entry of snap.seats){
  const {id,ticket,until}=entry,p=w.people[id]
  if(!p||slots.has(p.slot)||!jobs[p.role]||typeof ticket!=='string'||!Number.isFinite(until)||
    !Array.isArray(p.bag)||!Array.isArray(p.locker)||!Number.isFinite(p.hp))throw Error('角色存档错误')
  slots.add(p.slot)
  cancel(p);p.ping=undefined
  const waiting=until===0
  team.set(id,{ticket,connection:'',until:waiting?now+squad.reserveSeconds*1000:until})
  parked(w)[id]=p
 }
 restoreHistories(snap.history)
 w.people={}
 return {w,team,saved:row.saved}
}
export function snapshot(room:string,w:World,team:Team,now:number):Row|undefined{
 if(!team.size||complete(w))return
 const body=pack(room,w,team,now)
 const mirror=new Uint8Array(body.byteLength)
 mirror.set(body)
 return {body,mirror,version:cfg.schema,digest:hash(body),saved:now}
}
export function decode(room:string,row:Row,now:number){
 if(row.version!==cfg.schema)throw Error('存档版本不兼容，保留原记录')
 if(row.saved+lifetime<=now)return
 try{return {...unpack(room,row,row.body,now),backup:false}}
 catch{
  try{return {...unpack(room,row,row.mirror,now),backup:true}}
  catch{throw Error('存档和备份均未通过校验，已保留原记录')}
 }
}
// Only injected by the simulation and unit tests, never a production fallback.
export class MemoryJournal{
 rows=new Map<string,Row>()
 save(room:string,w:World,team:Team,now=Date.now()){
  const previous=this.rows.get(room)
  if(previous&&previous.version!==cfg.schema)throw Error('禁止覆盖其他版本的存档')
  const row=snapshot(room,w,team,now)
  if(row)this.rows.set(room,row)
  else this.rows.delete(room)
  return row?.saved||0
 }
 load(room:string,now=Date.now()){
  const row=this.rows.get(room)
  if(!row)return
  const result=decode(room,row,now)
  if(!result)this.rows.delete(room)
  return result
 }
}
