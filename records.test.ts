import assert from 'node:assert/strict'
import {World,player} from './world.ts'
import {awards,capture,eligible,records} from './records.ts'
const w=new World(),p=player('mage',0)
w.ticks=records.hz*180
const r=capture(w,p)
assert(eligible(r,'lost',3,180))
assert(!eligible(r,'won',3,180))
assert(!eligible(r,'left',3,180))
assert(!eligible(r,'lost',3,10))
assert(!eligible(r,'lost',-1,180))
assert(!eligible({...r,damage:Infinity},'lost',3,180))
assert(!eligible({...r,healed:-1},'lost',3,180))
assert(!eligible({...r,gear:[]},'lost',3,180))
assert(!eligible({...r,rescues:1e6},'lost',3,180))
assert(awards({wins:1,kills:50,damage:10000,healed:500,rescues:1,endless:w.ticks}).every(([,n,t])=>n===t))
console.log('PASS record validation and six achievement thresholds')
