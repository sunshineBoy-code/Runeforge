import {createPool,type Pool,type RowDataPacket,type PoolOptions} from 'mysql2/promise'
import {existsSync} from 'node:fs'
import {checkpoint as cfg} from './balance.ts'
import {decode,lifetime,snapshot,type Row,type Team} from './journal.ts'
import type {World} from './world.ts'

export const ddl=`CREATE TABLE IF NOT EXISTS spell_runs (
 server_port SMALLINT UNSIGNED NOT NULL,
 room VARBINARY(128) NOT NULL,
 version INT UNSIGNED NOT NULL,
 saved BIGINT UNSIGNED NOT NULL,
 digest CHAR(64) CHARACTER SET ascii NOT NULL,
 body LONGBLOB NOT NULL,
 mirror LONGBLOB NOT NULL,
 PRIMARY KEY(server_port,room),
 KEY expire_index(server_port,version,saved)
) ENGINE=InnoDB`
export function dbError(error:unknown){
 const code=(error as {code?:string})?.code
 return code&&/^[A-Z0-9_]+$/.test(code)?code:'MYSQL_ERROR'
}
export function settings():PoolOptions{
 if(existsSync('.env.local'))process.loadEnvFile('.env.local')
 const {MYSQL_USER:user,MYSQL_PASSWORD:password,MYSQL_HOST:host='127.0.0.1',MYSQL_DATABASE:database='spell_assembly'}=process.env
 const port=Number(process.env.MYSQL_PORT||3306)
 const connectionLimit=Math.min(64,Math.max(4,Number(process.env.MYSQL_POOL_SIZE||16)))
 if(!user||!Number.isInteger(port)||port<1||port>65535||!database||!/^[a-zA-Z0-9_]+$/.test(database))
  throw Object.assign(Error('MySQL 配置无效'),{code:'INVALID_MYSQL_CONFIG'})
 return {user,password,host,port,database,connectTimeout:4000,connectionLimit,queueLimit:128,enableKeepAlive:true}
}
export class MyJournal{
 pool:Pool
 port:number
 tails=new Map<string,Promise<void>>()
 constructor(port:number,options=settings()){
  this.port=port
  this.pool=createPool(options)
 }
 async init(){
  try{
   await this.pool.query(ddl)
  }catch(error){
   // A pre-provisioned account may have only DML rights.
   if(dbError(error)!=='ER_TABLEACCESS_DENIED_ERROR')throw error
   await this.pool.query('SELECT server_port,room,version,saved,digest,body,mirror FROM spell_runs LIMIT 0')
  }
  await this.pool.execute('DELETE FROM spell_runs WHERE server_port=? AND version=? AND saved<=?',[this.port,cfg.schema,Date.now()-lifetime])
 }
 private queue<T>(room:string,task:()=>Promise<T>){
  const next=(this.tails.get(room)||Promise.resolve()).then(task)
  const tail=next.then(()=>{},()=>{})
  this.tails.set(room,tail)
  void tail.then(()=>{if(this.tails.get(room)===tail)this.tails.delete(room)})
  return next
 }
 async close(){await Promise.all(this.tails.values());await this.pool.end()}
 save(room:string,w:World,team:Team,now=Date.now()){
  // Capture before yielding: room objects are mutated at 30Hz.
  const row=snapshot(room,w,team,now)
  return this.queue(room,async()=>{
   const key=[this.port,Buffer.from(room)]
   if(!row){
    await this.pool.execute('DELETE FROM spell_runs WHERE server_port=? AND room=? AND version=?',[...key,cfg.schema])
    return 0
   }
   const c=await this.pool.getConnection()
   try{
    await c.beginTransaction()
    const [found]=await c.execute<RowDataPacket[]>('SELECT version FROM spell_runs WHERE server_port=? AND room=? FOR UPDATE',key)
    const data=[row.saved,row.digest,row.body,row.mirror]
    if(found.length){
     if(found[0].version!==cfg.schema)throw Error('禁止覆盖其他版本的存档')
     await c.execute('UPDATE spell_runs SET saved=?,digest=?,body=?,mirror=? WHERE server_port=? AND room=?',[...data,...key])
    }else await c.execute('INSERT INTO spell_runs (server_port,room,version,saved,digest,body,mirror) VALUES (?,?,?,?,?,?,?)',[...key,row.version,...data])
    await c.commit()
    return now
   }catch(e){await c.rollback().catch(()=>{});throw e}
   finally{c.release()}
  })
 }
 load(room:string,now=Date.now()){
  return this.queue(room,async()=>{
   const key=[this.port,Buffer.from(room)]
   const [rows]=await this.pool.execute<RowDataPacket[]>('SELECT version,saved,digest,body,mirror FROM spell_runs WHERE server_port=? AND room=?',key)
   if(!rows.length)return
   const row=rows[0] as Row
   const result=decode(room,row,now)
   if(!result)await this.pool.execute('DELETE FROM spell_runs WHERE server_port=? AND room=? AND version=? AND saved=?',[...key,row.version,row.saved])
   return result
  })
 }
}
export async function openJournal(port:number){
 const options=settings()
 let db=new MyJournal(port,options)
 try{
  await db.init()
 }catch(e){
  await db.close()
  if(dbError(e)!=='ER_BAD_DB_ERROR')throw e
  const pool=createPool({...options,database:undefined})
  try{await pool.query('CREATE DATABASE IF NOT EXISTS `'+options.database+'` CHARACTER SET utf8mb4')}
  finally{await pool.end()}
  db=new MyJournal(port,options)
  try{await db.init()}catch(error){await db.close();throw error}
 }
 return db
}
