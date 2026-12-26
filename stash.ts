import { frostLegend, frostNames, labels, legends, limits, perks, sets, slots, values, type Item, type Stat } from './gear.ts'
import { dyes, grades } from './economy.ts'

export interface StashData {
 items: Item[]
 worn: number[]
}

const SALVAGE_XP = [15, 35, 80, 180]
const el = (id: string) => document.getElementById(id)!
export const stashDialog = el('stashDialog') as HTMLDialogElement
el('stashClose').onclick = () => stashDialog.close()

const unit = (k: Stat) => (k === 'hp' || k === 'mana' ? '' : '%')
const itemTitle = (x: Item) => (x.ice ? frostNames[x.tier][x.slot] : x.tier === 3 ? legends[x.slot][0] : sets[x.set])
const itemLine = (x: Item) =>
 (x.ice ? '寒冷抵抗 +5% · ' + (x.tier === 1 ? '冰伤 +8% · 回蓝 +5% · ' : '') : '') +
 x.mods.map(k => labels[k] + ' +' + values[k][x.tier] + unit(k)).join(' · ')

let selected = 0
let currentData: StashData = { items: [], worn: [0, 0, 0, 0, 0, 0] }
let currentAction: ((action: 'wear' | 'remove' | 'lock' | 'salvage', uid: number) => Promise<void>) | undefined

function computeWornStats(data: StashData) {
 const s: Record<Stat, number> = { power: 0, mana: 0, hp: 0, crit: 0, move: 0, element: 0, cdr: 0, armor: 0, attack: 0, heal: 0, dash: 0 }
 const count = [0, 0, 0, 0, 0, 0, 0]
 for (const uid of data.worn) {
  if (!uid) continue
  const item = data.items.find(x => x.uid === uid)
  if (!item) continue
  count[item.set] = (count[item.set] || 0) + 1
  for (const mod of item.mods) s[mod] += values[mod][item.tier]
 }
 if (count[1] >= 2) s.hp += 20
 if (count[2] >= 2) s.heal += 10
 return { s, count }
}

function makeTile(x: Item): HTMLButtonElement {
 const b = document.createElement('button')
 b.type = 'button'
 b.dataset.uid = String(x.uid)
 b.setAttribute('aria-pressed', String(x.uid === selected))
 b.style.setProperty('--rarity', dyes[x.tier])
 b.innerHTML =
  '<small>' + (x.fresh ? '新 · ' : '') + (x.locked ? '🔒 ' : '') + slots[x.slot] + ' · ' + grades[x.tier] + '</small>' +
  '<strong>' + itemTitle(x) + '</strong>'
 b.title = itemLine(x)
 b.onclick = () => {
  selected = x.uid
  renderStash(currentData)
 }
 return b
}

export function setStashTip(msg: string) {
 el('stashTip').textContent = msg
}

export function renderStash(data: StashData) {
 currentData = data
 const wornCount = data.worn.filter(u => u && data.items.some(x => x.uid === u)).length
 el('stashSummary').textContent = '已穿戴 ' + wornCount + ' / 6　·　装备库 ' + data.items.length + ' / 40'

 const { s, count } = computeWornStats(data)
 el('stashStats').innerHTML =
  '<div><small>装备生命 / 魔力</small><b>+' + s.hp + ' / +' + s.mana + '</b></div>' +
  '<div><small>直击 / 攻速</small><b>+' + s.power + '% / +' + s.attack + '%</b></div>' +
  '<div><small>暴击 / 冷却缩减</small><b>+' + Math.min(limits.crit, s.crit) + '% / +' + Math.min(limits.cdr, s.cdr) + '%</b></div>' +
  '<div><small>护甲 / 移速</small><b>+' + Math.min(limits.armor, s.armor) + '% / +' + Math.min(limits.move, s.move) + '%</b></div>'

 const wornBox = el('stashWorn')
 const packBox = el('stashPack')
 wornBox.replaceChildren()
 packBox.replaceChildren()

 slots.forEach((name, i) => {
  const x = data.items.find(it => it.uid === data.worn[i])
  if (x) wornBox.append(makeTile(x))
  else {
   const d = document.createElement('div')
   d.textContent = name + ' · 空'
   wornBox.append(d)
  }
 })

 const free = data.items.filter(x => !data.worn.includes(x.uid)).slice().reverse()
 el('stashBagTitle').textContent = '副本带出背包　' + free.length
 for (const x of free) packBox.append(makeTile(x))
 if (!free.length) {
  const empty = document.createElement('div')
  empty.style.cssText = 'grid-column:1/-1;color:#9f8c74;font-size:13px;padding:10px 0'
  empty.textContent = '暂无备用装备。进入副本击败敌人刷取装备，结算后将自动带回这里！'
  packBox.append(empty)
 }

 const x = data.items.find(it => it.uid === selected) || free[0] || data.items[0]
 if (x) selected = x.uid
 const inspect = el('stashInspect')
 inspect.replaceChildren()
 if (!x) {
  inspect.textContent = '通关或结束副本后，局内获得的新装备会自动存入首页装备库。穿戴后进入任意副本自动生效！'
 } else {
  const on = data.worn[x.slot] === x.uid
  const old = data.items.find(y => y.uid === data.worn[x.slot])
  inspect.innerHTML =
   '<small>' + grades[x.tier] + ' · ' + slots[x.slot] + ' · ' + sets[x.set] + '</small>' +
   '<h3 style="margin:6px 0;color:' + dyes[x.tier] + '">' + itemTitle(x) + '</h3>' +
   '<div style="font-size:13px;line-height:1.6">' + itemLine(x) + '</div>' +
   (x.tier === 3 ? '<p style="color:#ffd88e;font-size:12px">✦ ' + (x.ice ? frostLegend[x.slot] : legends[x.slot][1]) + '</p>' : '') +
   (old && !on ? '<p style="font-size:12px;color:#bca688">当前穿戴：' + itemTitle(old) + ' · ' + itemLine(old) + '</p>' : '')

  const addBtn = (act: 'wear' | 'remove' | 'lock' | 'salvage', label: string) => {
   const b = document.createElement('button')
   b.type = 'button'
   b.textContent = label
   b.onclick = async () => {
    if (!currentAction) return
    b.disabled = true
    await currentAction(act, x.uid)
    b.disabled = false
   }
   inspect.append(b)
  }
  addBtn(on ? 'remove' : 'wear', on ? '卸下' : old ? '替换穿戴' : '穿戴')
  addBtn('lock', x.locked ? '解锁' : '锁定')
  if (!on && !x.locked) addBtn('salvage', '分解换经验 (+' + (SALVAGE_XP[x.tier] || 15) + ' XP)')
 }

 el('stashSets').innerHTML = sets
  .map(
   (name, i) =>
    '<div><strong>' +
    name +
    ' · ' +
    (count[i] || 0) +
    ' 件</strong>' +
    perks[i].map((v, j) => '<small class="' + ((count[i] || 0) >= 2 + j * 2 ? 'lit' : '') + '">' + (j ? 4 : 2) + ' 件：' + v + '</small>').join('') +
    '</div>'
  )
  .join('')
}

export function openStash(
 data: StashData,
 onAction: (action: 'wear' | 'remove' | 'lock' | 'salvage', uid: number) => Promise<void>
) {
 currentAction = onAction
 selected = data.items.at(-1)?.uid || 0
 setStashTip('提示：穿戴的装备将在进入单人或多人副本时自动携带生效；多余装备可分解为账号经验。')
 renderStash(data)
 if (!stashDialog.open) stashDialog.showModal()
 stashDialog.scrollTop = 0
}
