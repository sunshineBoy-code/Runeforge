import type { Summary } from './records.ts'

export const MAX_LEVEL = 50

export interface MetaBonus {
 hp: number
 mp: number
 power: number
 coins: number
}

export interface Progression {
 level: number
 xp: number
 into: number
 need: number
 progress: number
 title: string
 bonus: MetaBonus
 maxLevel: boolean
}

const HONOR_TIERS: Array<[number, string]> = [
 [50, '灰烬圣尊'],
 [40, '永恒铸魂'],
 [30, '渊火领主'],
 [20, '霜骨征服者'],
 [15, '秘法铸师'],
 [10, '圣堂守望'],
 [5, '符文行者'],
 [1, '灰烬学徒']
]

/** XP required to advance from `level` to `level + 1`. */
export function xpForNextLevel(level: number): number {
 const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)))
 if (lv >= MAX_LEVEL) return 0
 return Math.round(100 + (lv - 1) * 60 + Math.pow(lv - 1, 2) * 15)
}

export function honorTitle(level: number): string {
 const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)))
 for (const [minLv, name] of HONOR_TIERS) {
  if (lv >= minLv) return name
 }
 return HONOR_TIERS[HONOR_TIERS.length - 1][1]
}

/** Gentle, balanced base stat bonuses from meta account level. */
export function metaBonus(level = 1): MetaBonus {
 const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number.isFinite(level) ? level : 1)))
 const gain = lv - 1
 return {
  hp: gain, // +1 max HP per level (max +49)
  mp: Math.floor(gain / 2), // +1 max MP every 2 levels (max +24)
  power: Math.min(10, Math.floor(lv / 5)), // +1% base damage every 5 levels (Lv.5..50, max +10%)
  coins: Math.min(12, Math.floor(gain / 4)) // +1 starting coin every 4 levels (max +12)
 }
}

export function levelFromXp(totalXp: number): Progression {
 const xp = Math.max(0, Math.floor(Number.isFinite(totalXp) ? totalXp : 0))
 let level = 1
 let remaining = xp
 while (level < MAX_LEVEL) {
  const need = xpForNextLevel(level)
  if (remaining < need) {
   return {
    level,
    xp,
    into: remaining,
    need,
    progress: need > 0 ? remaining / need : 1,
    title: honorTitle(level),
    bonus: metaBonus(level),
    maxLevel: false
   }
  }
  remaining -= need
  level++
 }
 return {
  level: MAX_LEVEL,
  xp,
  into: 0,
  need: 0,
  progress: 1,
  title: honorTitle(MAX_LEVEL),
  bonus: metaBonus(MAX_LEVEL),
  maxLevel: true
 }
}

export function calculateRunXp(
 result: string,
 kills: number,
 seconds: number,
 detail?: Summary | null,
 modeHint?: string | null
): number {
 const k = Math.max(0, Math.floor(Number.isFinite(kills) ? kills : 0))
 const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
 // Prevent instant-quit XP farming
 if (result === 'left' && k === 0 && s < 15) return 0

 const mode = detail?.mode || modeHint || 'story'
 const battles = Math.max(0, Math.floor(Number(detail?.battles || 0)))
 const rescues = Math.max(0, Math.floor(Number(detail?.rescues || 0)))

 let gained = 0
 gained += Math.min(300, k * 2)
 gained += Math.min(150, Math.floor(s / 6))
 gained += Math.min(200, battles * 18)
 gained += Math.min(60, rescues * 15)

 if (result === 'won') {
  gained += mode === 'campaign' ? 220 : 120
 } else if (mode === 'endless') {
  const surviveSeconds = detail?.ticks ? Math.floor(detail.ticks / 30) : s
  gained += Math.min(180, Math.floor(surviveSeconds / 10) * 6)
 }

 return Math.max(10, gained)
}

export function formatBonus(b: MetaBonus): string {
 const parts: string[] = []
 if (b.hp) parts.push('生命 +' + b.hp)
 if (b.mp) parts.push('魔力 +' + b.mp)
 if (b.power) parts.push('伤害 +' + b.power + '%')
 if (b.coins) parts.push('初始金币 +' + b.coins)
 return parts.length ? parts.join(' · ') : '暂无属性加成（升级后解锁）'
}
