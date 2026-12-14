import {settings,dbError} from './mysql-store.ts'
import {readFileSync} from 'node:fs'
import {createConnection} from 'mysql2/promise'
let c
try{
 const config=settings()
 const name='`'+config.database+'`'
 const {host,user,port,password}=config
 c=await createConnection({host,user,port,password})
 try{await c.query('USE '+name)}catch(e){
  if(e.code!=='ER_BAD_DB_ERROR')throw e
  await c.query('CREATE DATABASE '+name+' CHARACTER SET utf8mb4')
  await c.query('USE '+name)
 }
 const sql=readFileSync('anhei-0.8.2.sql','utf8').replace(/^--.*$/gm,'')
 for(const s of sql.split(';').map(x=>x.trim()).filter(Boolean))await c.query(s)
 console.log('Schema ready:',config.database)
}catch(e){console.error('Restore failed:',dbError(e));process.exitCode=1}
finally{await c?.end()}

