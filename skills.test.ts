import assert from 'node:assert/strict'
import { World, player } from './world.ts'
import { castSkill } from './skills.ts'
import { equipStarterGear, type Item } from './gear.ts'
import { jobs, roles } from './roles.ts'

// Verify all 4 classes have 4 distinct Q/W/E/R skills
for (const r of roles) {
 assert.equal(jobs[r].skills.length, 4)
 assert.deepEqual(jobs[r].skills.map(s => s.key), ['Q', 'W', 'E', 'R'])
}
assert.equal(jobs.control.name, '射手')

// Test Marksman (control) Q/W/E/R utility skills & AA focus
const w = new World()
const p = player('control', -1, 1)
p.x = 500; p.y = 500
w.people.p1 = p
w.mobs.push({ uid: 1, x: 560, y: 500, hp: 200, maxHp: 200, s: 60 })

// Q: Gale Step (attack speed + move speed buff, no direct damage)
assert.equal(castSkill(w, p, 'p1', 0, 0), true)
assert.ok(p.rapid > 0)
assert.equal(w.mobs[0].hp, 200)

// W: Frost Vault (backstep + freeze origin)
const oldX = p.x
assert.equal(castSkill(w, p, 'p1', 1, 0), true)
assert.ok(p.x < oldX, 'Marksman W should leap backward away from aim')
assert.ok((w.mobs[0].ice || 0) > 0, 'Marksman W should freeze nearby pursuer')

// E: Hunter's Mark (+25% incoming basic attack damage)
assert.equal(castSkill(w, p, 'p1', 2, 0, w.mobs[0].x, w.mobs[0].y), true)
assert.ok((w.mobs[0].hunterMark || 0) > 0)

// R: Phantom Barrage Stance
p.mp = 100
assert.equal(castSkill(w, p, 'p1', 3, 0), true)
assert.ok(p.ult > 0)

// Test Mage R (Cataclysm Meteor) spawns zone and explodes after delay
const w2 = new World()
const m = player('mage', -1, 1)
m.x = 500; m.y = 500; m.mp = 100
w2.people.m1 = m
w2.mobs.push({ uid: 10, x: 700, y: 500, hp: 300, maxHp: 300, s: 0 })
assert.equal(castSkill(w2, m, 'm1', 3, 0, 700, 500), true)
assert.equal(w2.zones.length, 1)
for (let i = 0; i < 18; i++) w2.step()
assert.ok(w2.mobs[0].hp < 300, 'Meteor should deal damage on impact')
assert.ok(w2.fires.some(f => f.white), 'Meteor should leave white flame patches')

// Test Home Stash Starter Gear Equip
const hero = player('warrior', 2, 1)
const baseHp = hero.maxHp
const starter: Item[] = [
 { uid: 1, slot: 0, tier: 2, set: 1, mods: ['hp', 'power'] },
 { uid: 2, slot: 2, tier: 2, set: 1, mods: ['hp', 'armor'] }
]
equipStarterGear(hero, starter)
assert.equal(hero.locker.length, 2)
assert.ok(hero.locker.every(x => x.brought === true))
assert.ok(hero.maxHp > baseHp, 'Starter gear should increase maxHp on dungeon entry')

console.log('PASS QWER skills for all 4 classes, Marksman utility kit, Meteor R, and starter gear equip')
