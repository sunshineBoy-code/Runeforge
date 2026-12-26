import assert from 'node:assert/strict'
import { MAX_LEVEL, calculateRunXp, honorTitle, levelFromXp, metaBonus, xpForNextLevel } from './progression.ts'

// Level 1 defaults have zero combat bonus
const lv1 = levelFromXp(0)
assert.equal(lv1.level, 1)
assert.equal(lv1.title, '灰烬学徒')
assert.deepEqual(lv1.bonus, { hp: 0, mp: 0, power: 0, coins: 0 })
assert.equal(lv1.need, 100)
assert.equal(lv1.maxLevel, false)

// Leveling up at exact threshold
const lv2 = levelFromXp(100)
assert.equal(lv2.level, 2)
assert.equal(lv2.into, 0)
assert.equal(lv2.need, xpForNextLevel(2))
assert.equal(lv2.bonus.hp, 1)
assert.equal(lv2.bonus.mp, 0)

// Higher tiers and caps
const b50 = metaBonus(50)
assert.deepEqual(b50, { hp: 49, mp: 24, power: 10, coins: 12 })
assert.equal(honorTitle(50), '灰烬圣尊')
assert.equal(honorTitle(10), '圣堂守望')
assert.equal(honorTitle(20), '霜骨征服者')

// Max level clamping
const maxed = levelFromXp(99999999)
assert.equal(maxed.level, MAX_LEVEL)
assert.equal(maxed.maxLevel, true)
assert.equal(maxed.progress, 1)

// Run XP calculation
assert.equal(calculateRunXp('left', 0, 5, null, 'story'), 0) // anti-farm
assert.ok(calculateRunXp('lost', 10, 60, null, 'story') >= 30)
const storyWin = calculateRunXp('won', 40, 300, { mode: 'story', act: 1, room: 4, stage: 'won', job: '灰烬法师', seed: 'abc', battles: 4, ticks: 9000, damage: 1000, healed: 0, rescues: 1, kit: [], gear: [], bag: [] })
const campaignWin = calculateRunXp('won', 80, 600, { mode: 'campaign', act: 2, room: 4, stage: 'won', job: '灰烬法师', seed: 'abc', battles: 8, ticks: 18000, damage: 2500, healed: 0, rescues: 2, kit: [], gear: [], bag: [] })
assert.ok(campaignWin > storyWin)

console.log('PASS progression curve, honors, base stat bonuses, caps, and run XP')
