import {createPool} from 'mysql2/promise'
import {settings,ddl,dbError} from './mysql-store.ts'
import {randomUUID} from 'node:crypto'
let pool,c
try{
 const options=settings()
 pool=createPool(options)
 c=await pool.getConnection()
 try{await c.query(ddl)}catch(e){if(dbError(e)!=='ER_TABLEACCESS_DENIED_ERROR')throw e}
 await c.beginTransaction()
 const key=Buffer.from(randomUUID())
 await c.execute("INSERT INTO spell_runs VALUES (0,?,1,0,REPEAT('0',64),?,?)",[key,key,key])
 await c.execute('UPDATE spell_runs SET saved=1 WHERE server_port=0 AND room=?',[key])
 const [rows]=await c.execute('SELECT saved FROM spell_runs WHERE server_port=0 AND room=?',[key])
 if(rows[0]?.saved!==1)throw Error()
 await c.execute('DELETE FROM spell_runs WHERE server_port=0 AND room=?',[key])
 console.log('MySQL 读写检查通过',options.host,options.port,options.database,'spell_runs')
}catch(e){console.error('检查失败',dbError(e));process.exitCode=1}
finally{if(c){await c.rollback();c.release()}await pool?.end()}
