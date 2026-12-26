import { jobs } from './roles.ts'
import { feel } from './feel.ts'
import * as G from './gear.ts'
import * as R from './runes.ts'
import { angle, distance, move, type Hero, type Mob, type Point, type World } from './world.ts'

export interface SkillZone {
 id: string
 uid: number
 kind: 'meteor' | 'oath' | 'dawn'
 x: number
 y: number
 r: number
 t: number
 maxT: number
}

export function skillState() {
 return {
  cds: [0, 0, 0, 0] as [number, number, number, number],
  cdTotals: [0, 0, 0, 0] as [number, number, number, number],
  spin: 0,
  rapid: 0,
  ult: 0,
  immortal: 0,
  focusStacks: 0,
  focusTimer: 0,
  shotCount: 0
 }
}

function clampTarget(origin: Point, tx: number | undefined, ty: number | undefined, aim: number, maxRange: number): Point {
 if (Number.isFinite(tx) && Number.isFinite(ty)) {
  const dx = tx! - origin.x
  const dy = ty! - origin.y
  const d = Math.hypot(dx, dy)
  if (d <= maxRange) return { x: Math.max(45, Math.min(1755, tx!)), y: Math.max(45, Math.min(1255, ty!)) }
  const s = maxRange / d
  return { x: Math.max(45, Math.min(1755, origin.x + dx * s)), y: Math.max(45, Math.min(1255, origin.y + dy * s)) }
 }
 const d = maxRange * 0.72
 return {
  x: Math.max(45, Math.min(1755, origin.x + Math.cos(aim) * d)),
  y: Math.max(45, Math.min(1255, origin.y + Math.sin(aim) * d))
 }
}

export function castSkill(w: World, p: Hero, id: string, slot: number, aim: number, tx?: number, ty?: number): boolean {
 if (!Number.isInteger(slot) || slot < 0 || slot > 3) return false
 if (p.hp <= 0 || p.chill || w.stage !== 'fight') return false
 const spec = jobs[p.role].skills[slot]
 if (!spec) return false
 if (p.cds[slot] > 0 || p.mp < spec.mp) return false

 const s = G.stats(p, w.people)
 const cdTicks = G.cooldown(Math.round(spec.cd * 30), s.cdr)
 p.mp -= spec.mp
 p.cds[slot] = p.cdTotals[slot] = cdTicks
 p.aim = Number.isFinite(aim) ? aim : p.aim
 p.poseTicks = feel.qPose
 p.poseAim = p.aim
 p.raising = true

 if (p.role === 'mage') {
  if (slot === 0) {
   // Q: Explosive Fireball
   const round = { i: ++p.round, targets: [] as number[], splash: [] as number[] }
   w.effect(p, 'cast', p.aim, id)
   w.shots.push({
    uid: ++w.seq, x: p.x, y: p.y, a: p.aim, id, mods: '爆炸', b: 3, t: 36, d: 44, role: 'mage', power: 0, round
   })
  } else if (slot === 1) {
   // W: Flame Nova (signature)
   w.activate(p, id)
  } else if (slot === 2) {
   // E: Flame Blink + Detonate nearby burning foes
   w.effect(p, 'dash', p.aim, id)
   w.ignite({ x: p.x, y: p.y, id })
   for (let step = 0; step < 5; step++) move(p, Math.cos(p.aim) * 35, Math.sin(p.aim) * 35, w)
   p.inv = Math.max(p.inv, 10)
   w.effect(p, 'blast', p.aim, id, 0, 150)
   for (const m of w.mobs) {
    if (m.hp <= 0 || distance(p, m) > 165) continue
    const nearFire = w.fires.some(f => f.id === id && distance(f, m) <= f.r + 30)
    w.direct(m, nearFire ? 56 : 34, id, angle(p, m), w.rollCrit(p), true, false)
    w.ignite({ x: m.x, y: m.y, id })
   }
  } else if (slot === 3) {
   // R: Cataclysm Meteor
   const pt = clampTarget(p, tx, ty, p.aim, 460)
   w.zones.push({ id, uid: ++w.seq, kind: 'meteor', x: pt.x, y: pt.y, r: 175, t: 16, maxT: 16 })
   w.effect(pt, 'skill', p.aim, id, 0, 175).role = 'mage'
  }
  return true
 }

 if (p.role === 'warrior') {
  if (slot === 0) {
   // Q: Shield Charge
   let hitHeavy = false
   const hitIds = new Set<number>()
   w.effect(p, 'dash', p.aim, id)
   for (let step = 0; step < 6; step++) {
    move(p, Math.cos(p.aim) * 34, Math.sin(p.aim) * 34, w)
    for (const m of w.mobs) {
     if (m.hp <= 0 || hitIds.has(m.uid!) || distance(p, m) > 78) continue
     hitIds.add(m.uid!)
     if (m.kind === 'elite' || m.kind === 'boss') hitHeavy = true
     w.direct(m, 48, id, p.aim, w.rollCrit(p), false, false)
     if (m.kind !== 'boss') R.interrupt(m, 8)
    }
   }
   w.effect(p, 'slash', p.aim, id, 0, 115)
   if (hitHeavy) p.cds[0] = Math.floor(p.cds[0] * 0.7)
  } else if (slot === 1) {
   // W: Whirlwind (2s)
   p.spin = 60
   w.effect(p, 'swipe', p.aim, id, 0, 125)
  } else if (slot === 2) {
   // E: Guardian Warcry (signature + shield)
   w.activate(p, id)
   R.shield(p, 28, 150, id)
  } else if (slot === 3) {
   // R: Oathbreaker Leap + Sanctuary Zone
   const pt = clampTarget(p, tx, ty, p.aim, 320)
   const steps = 6
   const dx = (pt.x - p.x) / steps, dy = (pt.y - p.y) / steps
   for (let i = 0; i < steps; i++) move(p, dx, dy, w)
   p.inv = Math.max(p.inv, 12)
   w.effect(p, 'blast', p.aim, id, 0, 175)
   w.effect(p, 'skill', p.aim, id, 0, 200).role = 'warrior'
   for (const m of w.mobs) {
    if (m.hp <= 0 || distance(p, m) > 175) continue
    w.direct(m, 110, id, angle(p, m), w.rollCrit(p), false, false)
    if (m.kind !== 'boss') R.freeze(w, m, 45, id)
   }
   w.zones.push({ id, uid: ++w.seq, kind: 'oath', x: p.x, y: p.y, r: 200, t: 180, maxT: 180 })
   R.shield(p, 35, 180, id)
  }
  return true
 }

 if (p.role === 'healer') {
  if (slot === 0) {
   // Q: Piercing Radiant Spear (marks enemies + heals allies in line)
   const len = 440
   const ux = Math.cos(p.aim), uy = Math.sin(p.aim)
   w.effect(p, 'cast', p.aim, id, 0, len)
   w.effect({ x: p.x + ux * 180, y: p.y + uy * 180 }, 'blast', p.aim, id, 0, 72)
   for (const m of w.mobs) {
    if (m.hp <= 0) continue
    const rx = m.x - p.x, ry = m.y - p.y
    const proj = rx * ux + ry * uy
    if (proj < 0 || proj > len) continue
    const perp = Math.abs(rx * -uy + ry * ux)
    if (perp <= (m.kind === 'boss' ? 54 : 38)) {
     w.direct(m, 34, id, p.aim, w.rollCrit(p), false, false)
     R.mark(m, id, 1)
    }
   }
   for (const [aid, ally] of Object.entries(w.people)) {
    if (aid === id || ally.hp <= 0) continue
    const rx = ally.x - p.x, ry = ally.y - p.y
    const proj = rx * ux + ry * uy
    if (proj < 0 || proj > len) continue
    if (Math.abs(rx * -uy + ry * ux) <= 44) w.heal(ally, 18, id)
   }
  } else if (slot === 1) {
   // W: Radiant Prayer (signature)
   w.activate(p, id)
  } else if (slot === 2) {
   // E: Dawn Haste Field
   const pt = clampTarget(p, tx, ty, p.aim, 380)
   w.zones.push({ id, uid: ++w.seq, kind: 'dawn', x: pt.x, y: pt.y, r: 165, t: 120, maxT: 120 })
   w.effect(pt, 'skill', p.aim, id, 0, 165).role = 'healer'
   for (const ally of Object.values(w.people)) {
    if (ally.hp > 0 && distance(pt, ally) <= 165) R.shield(ally, 20, 120, id)
   }
  } else if (slot === 3) {
   // R: Dawn's Descent (3s mobile aura + cleanse + death defiance)
   p.ult = 90
   w.effect(p, 'skill', p.aim, id, 0, 360).role = 'healer'
   for (const ally of Object.values(w.people)) {
    if (ally.hp <= 0 || distance(p, ally) > 360) continue
    ally.chill = 0
    ally.cold = 0
    ally.immortal = Math.max(ally.immortal, 90)
    w.heal(ally, 28, id)
   }
  }
  return true
 }

 // Marksman (control): All 4 skills are pure utility/buffs/kiting for Basic Attacks!
 if (slot === 0) {
  // Q: Gale Step (3.5s attack speed +45%, move speed +25%, instant AA reset)
  p.rapid = 105
  p.fire = 0
  w.effect(p, 'dash', p.aim, id)
 } else if (slot === 1) {
  // W: Frost Vault (backstep away from aim + freeze ring at origin)
  const origin = { x: p.x, y: p.y }
  const back = p.aim + Math.PI
  w.effect(origin, 'skill', p.aim, id, 0, 160).role = 'control'
  for (let step = 0; step < 5; step++) move(p, Math.cos(back) * 34, Math.sin(back) * 34, w)
  p.inv = Math.max(p.inv, 10)
  for (const m of w.mobs) {
   if (m.hp <= 0 || distance(origin, m) > 165) continue
   R.freeze(w, m, 36, id)
   m.slow = Math.max(m.slow || 0, 90)
  }
 } else if (slot === 2) {
  // E: Hunter's Mark (slow + 25% incoming basic-attack vulnerability)
  const pt = clampTarget(p, tx, ty, p.aim, 460)
  w.effect(pt, 'skill', p.aim, id, 0, 155).role = 'control'
  for (const m of w.mobs) {
   if (m.hp <= 0 || distance(pt, m) > 155) continue
   m.slow = Math.max(m.slow || 0, 150)
   m.hunterMark = 150
  }
 } else if (slot === 3) {
  // R: Phantom Barrage Stance (6s supercharged basic attacks)
  p.ult = 180
  p.fire = 0
  w.effect(p, 'skill', p.aim, id, 0, 220).role = 'control'
 }
 return true
}

export function tickSkills(w: World) {
 for (const [id, p] of Object.entries(w.people)) {
  if (p.hp <= 0) continue
  for (let k = 0; k < 4; k++) if (p.cds[k] > 0) p.cds[k]--
  if (p.rapid > 0) p.rapid--
  if (p.ult > 0) {
   p.ult--
   if (p.role === 'healer' && p.ult % 15 === 0) {
    w.effect(p, 'skill', p.aim, id, 0, 340).role = 'healer'
    for (const ally of Object.values(w.people)) {
     if (ally.hp > 0 && distance(p, ally) <= 360) w.heal(ally, 22, id)
    }
   }
  }
  if (p.immortal > 0) p.immortal--
  if (p.focusTimer > 0) {
   p.focusTimer--
   if (p.focusTimer === 0) p.focusStacks = 0
  }
  if (p.spin > 0) {
   p.spin--
   if (p.spin % 10 === 0) {
    w.effect(p, 'swipe', (w.ticks * 0.6) % (Math.PI * 2), id, 0, 125)
    for (const m of w.mobs) {
     if (m.hp > 0 && distance(p, m) <= 130) {
      w.direct(m, 26, id, angle(p, m), w.rollCrit(p), false, false)
     }
    }
   }
  }
 }

 for (const m of w.mobs) {
  if (m.hunterMark && m.hunterMark > 0) m.hunterMark--
 }

 for (const z of w.zones) {
  z.t--
  const owner = w.people[z.id]
  if (z.kind === 'meteor' && z.t === 0 && owner) {
   w.effect(z, 'blast', 0, z.id, 0, z.r)
   for (const m of w.mobs) {
    if (m.hp <= 0 || distance(z, m) > z.r) continue
    w.direct(m, 135, z.id, angle(z, m), w.rollCrit(owner), true, false)
    if (m.kind === 'boss') m.exposed = Math.max(m.exposed || 0, 45)
    else R.freeze(w, m, 36, z.id)
   }
   for (let k = 0; k < 5; k++) {
    const a = (Math.PI * 2 * k) / 5
    const fx = z.x + Math.cos(a) * 65, fy = z.y + Math.sin(a) * 65
    w.fires.push({ x: fx, y: fy, id: z.id, uid: ++w.seq, t: 150, age: 40, r: 95, white: true })
   }
  } else if (z.kind === 'oath' && z.t % 30 === 0) {
   w.effect(z, 'skill', 0, z.id, 0, z.r).role = 'warrior'
   for (const ally of Object.values(w.people)) {
    if (ally.hp > 0 && distance(z, ally) <= z.r) R.shield(ally, 8, 90, z.id)
   }
  } else if (z.kind === 'dawn') {
   for (const ally of Object.values(w.people)) {
    if (ally.hp > 0 && distance(z, ally) <= z.r) {
     ally.haste = Math.max(ally.haste, 12)
     if (z.t % 15 === 0) ally.mp = Math.min(ally.maxMp, ally.mp + 3)
    }
   }
   for (const m of w.mobs) {
    if (m.hp > 0 && distance(z, m) <= z.r) m.zoneSlow = Math.max(m.zoneSlow || 0, 0.3)
   }
  }
 }
 w.zones = w.zones.filter(z => z.t > 0)
}

export function inOathZone(w: World, p: Hero): boolean {
 return w.zones.some(z => z.kind === 'oath' && distance(z, p) <= z.r)
}

export function marksmanBonusAttackSpeed(p: Hero): number {
 if (p.role !== 'control') return 0
 return p.focusStacks * 7 + (p.rapid > 0 ? 45 : 0) + (p.ult > 0 ? 65 : 0)
}

export function marksmanBonusCrit(p: Hero): number {
 return p.role === 'control' && p.ult > 0 ? 20 : 0
}

export function skillMoveBonus(p: Hero): number {
 let pct = 0
 if (p.role === 'warrior' && p.spin > 0) pct += 15
 if (p.role === 'control' && p.rapid > 0) pct += 25
 return pct
}

export function onMarksmanHit(w: World, p: Hero | undefined, m: Mob) {
 if (!p || p.role !== 'control') return
 p.focusStacks = Math.min(5, p.focusStacks + 1)
 p.focusTimer = 90
 if (p.ult > 0 && p.hp > 0) {
  p.hp = Math.min(p.maxHp, p.hp + 3)
  p.mp = Math.min(p.maxMp, p.mp + 3)
 }
 if (m.hunterMark && m.hunterMark > 0) {
  // Hunter's mark bonus is applied inside direct()
 }
}
