import assert from 'node:assert/strict'
import {Server} from 'socket.io'
import {hall} from './hall.ts'
import {randomUUID} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {social} from './social.ts'
const code='@'+randomUUID().slice(0,30)
let active=true,attempts=0
const fake={async execute(sql){
 if(sql.startsWith('SELECT m.*'))return [active?[{code,name:'test',uid:1}]:[]]
 if(sql.startsWith('INSERT IGNORE INTO spell_history')&&++attempts===1)throw Error('offline')
 if(sql.startsWith('DELETE FROM spell_members WHERE'))active=false
 return [[]]
}}
const h=await hall(new Server(),fake,59998)
await assert.rejects(h.finish(code,'u1','won',21,120))
await delay(social.retry+400)
assert.equal(attempts,2)
assert.equal(active,false)
await h.finish(code,'u1','won',21,120)
assert.equal(attempts,2)
console.log('PASS simulated failure, replay, duplicate suppression')
