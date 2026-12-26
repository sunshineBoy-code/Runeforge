import { DurableObject } from 'cloudflare:workers'
import type { AccountSeat, Env, PendingResult } from './env.ts'
import { sha256Hex } from '../graph-codec.ts'
import { awards, eligible, records } from '../records.ts'
import { accept, social as cfg } from '../social.ts'
import { jobs, roles, type Role } from '../roles.ts'
import { expedition } from '../balance.ts'
import { lifetime } from '../journal.ts'
import { calculateRunXp, levelFromXp } from '../progression.ts'
import type { Item } from '../gear.ts'
const MAX_STASH = 40
const SALVAGE_XP = [15, 35, 80, 180]

const PORT_PARTITION = 443
const policy = { characters: 4, sessionDays: 7, history: records.recent, minPassword: 8, maxPassword: 128 }
const encoder = new TextEncoder()

interface WsAttachment {
 ip: string
 uid?: number
}

const hashHex = (v: string) => sha256Hex(encoder.encode(v))

function randomHex(byteCount: number): string {
 const buf = new Uint8Array(byteCount)
 crypto.getRandomValues(buf)
 return Array.from(buf, b => b.toString(16).padStart(2, '0')).join('')
}

async function deriveHex(password: string, saltHex: string): Promise<string> {
 const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
 const bits = await crypto.subtle.deriveBits(
  { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(saltHex), iterations: 100000 },
  key,
  512
 )
 return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('')
}

function timingSafeEqualStr(a: string, b: string): boolean {
 if (a.length !== b.length) return false
 let diff = 0
 for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
 return diff === 0
}

function check(ok: unknown, msg = '操作无效'): asserts ok {
 if (!ok) throw new RangeError(msg)
}

function sendEvent(ws: WebSocket, event: string, ...args: unknown[]) {
 try {
  ws.send(JSON.stringify([event, args]))
 } catch {}
}

function sendAck(ws: WebSocket, ackId: number, ...args: unknown[]) {
 try {
  ws.send(JSON.stringify(['__ack', ackId, args]))
 } catch {}
}

export class HallDO extends DurableObject<Env> {
 private tail: Promise<void> = Promise.resolve()
 private rates = new Map<number, number[]>()
 private authRates = new Map<string, number[]>()
 private hostRates = new Map<number, number[]>()
 private schemaReady = false

 constructor(ctx: DurableObjectState, env: Env) {
  super(ctx, env)
  ctx.blockConcurrencyWhile(async () => {
   this.ctx.storage.sql.exec(`
    CREATE TABLE IF NOT EXISTS hall_logs (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     code TEXT NOT NULL,
     line TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_hall_logs_code ON hall_logs (code, id);
    CREATE TABLE IF NOT EXISTS hall_invites (
     target_uid INTEGER PRIMARY KEY,
     from_uid INTEGER NOT NULL,
     name TEXT NOT NULL,
     code TEXT NOT NULL,
     until INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS hall_fighting (
     uid INTEGER PRIMARY KEY,
     code TEXT NOT NULL,
     since INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS hall_gone (
     uid INTEGER PRIMARY KEY,
     since INTEGER NOT NULL
    );
   `)
  })
  this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
 }

 private serial<T>(fn: () => Promise<T>): Promise<T> {
  const next = this.tail.then(fn)
  this.tail = next.then(() => {}, () => {})
  return next
 }

 private async ensureD1Schema() {
  if (this.schemaReady) return
  await this.env.DB.batch([
   this.env.DB.prepare('CREATE TABLE IF NOT EXISTS spell_modes (code TEXT PRIMARY KEY, mode TEXT NOT NULL)'),
   this.env.DB.prepare('CREATE TABLE IF NOT EXISTS spell_records (uid INTEGER NOT NULL, code TEXT NOT NULL, mode TEXT, ticks INTEGER, valid INTEGER, detail TEXT, PRIMARY KEY (uid, code))'),
   this.env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_records_ranking ON spell_records (mode, valid, ticks)'),
   this.env.DB.prepare('CREATE TABLE IF NOT EXISTS spell_locks (code TEXT PRIMARY KEY, title TEXT, salt TEXT, digest TEXT)'),
   this.env.DB.prepare('CREATE TABLE IF NOT EXISTS spell_users (id INTEGER PRIMARY KEY AUTOINCREMENT, login TEXT UNIQUE, nick TEXT, salt TEXT, digest TEXT)'),
   this.env.DB.prepare('CREATE TABLE IF NOT EXISTS spell_sessions (token TEXT PRIMARY KEY, uid INTEGER, expires INTEGER)'),
   this.env.DB.prepare('CREATE TABLE IF NOT EXISTS spell_characters (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER, name TEXT, job TEXT, UNIQUE (uid, name))'),
   this.env.DB.prepare('CREATE TABLE IF NOT EXISTS spell_rooms (code TEXT PRIMARY KEY, port INTEGER, host INTEGER, started INTEGER DEFAULT 0, created INTEGER, seed TEXT)'),
   this.env.DB.prepare('CREATE TABLE IF NOT EXISTS spell_members (uid INTEGER PRIMARY KEY, cid INTEGER UNIQUE, code TEXT, ready INTEGER DEFAULT 0, ticket TEXT, entered INTEGER DEFAULT 0)'),
   this.env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_members_code ON spell_members (code)'),
   this.env.DB.prepare('CREATE TABLE IF NOT EXISTS spell_history (uid INTEGER NOT NULL, code TEXT NOT NULL, hero TEXT, result TEXT, kills INTEGER, seconds INTEGER, ended INTEGER, PRIMARY KEY (uid, code))'),
   this.env.DB.prepare('CREATE TABLE IF NOT EXISTS spell_friends (sender INTEGER NOT NULL, recipient INTEGER NOT NULL, accepted INTEGER DEFAULT 0, PRIMARY KEY (sender, recipient))'),
   this.env.DB.prepare('CREATE TABLE IF NOT EXISTS spell_profiles (uid INTEGER PRIMARY KEY, last_role TEXT, last_mode TEXT, last_branch INTEGER DEFAULT 0, prefs TEXT, kits TEXT, updated INTEGER)'),
   this.env.DB.prepare('CREATE TABLE IF NOT EXISTS spell_room_meta (code TEXT PRIMARY KEY, branch INTEGER DEFAULT 0, solo INTEGER DEFAULT 0, job TEXT)'),
   this.env.DB.prepare('CREATE TABLE IF NOT EXISTS spell_progression (uid INTEGER PRIMARY KEY, xp INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL)'),
   this.env.DB.prepare('CREATE TABLE IF NOT EXISTS spell_stash (uid INTEGER PRIMARY KEY, items TEXT NOT NULL, worn TEXT NOT NULL, updated INTEGER NOT NULL)'),
   this.env.DB.prepare('DELETE FROM spell_sessions WHERE expires <= ?').bind(Date.now()),
   this.env.DB.prepare('DELETE FROM spell_members WHERE code IN (SELECT code FROM spell_rooms WHERE port = ? AND created < ?)').bind(PORT_PARTITION, Date.now() - lifetime),
   this.env.DB.prepare('DELETE FROM spell_rooms WHERE port = ? AND code NOT IN (SELECT code FROM spell_members)').bind(PORT_PARTITION),
   this.env.DB.prepare('DELETE FROM spell_room_meta WHERE code NOT IN (SELECT code FROM spell_rooms)')
  ])
  this.schemaReady = true
 }

 private async qAll<T = Record<string, any>>(sql: string, ...args: unknown[]): Promise<T[]> {
  await this.ensureD1Schema()
  const stmt = this.env.DB.prepare(sql)
  const res = await (args.length ? stmt.bind(...args) : stmt).all<T>()
  return res.results || []
 }

 private async qRun(sql: string, ...args: unknown[]) {
  await this.ensureD1Schema()
  const stmt = this.env.DB.prepare(sql)
  return (args.length ? stmt.bind(...args) : stmt).run()
 }

 private allow(bucket: Map<any, number[]>, key: any, limit: number, windowMs: number, now = Date.now()): boolean {
  const list = bucket.get(key) || []
  while (list.length && now - list[0] >= windowMs) list.shift()
  if (list.length >= limit) {
   bucket.set(key, list)
   return false
  }
  list.push(now)
  bucket.set(key, list)
  return true
 }

 private postLog(code: string, line: string) {
  this.ctx.storage.sql.exec('INSERT INTO hall_logs (code, line) VALUES (?, ?)', code, line)
  this.ctx.storage.sql.exec(
   'DELETE FROM hall_logs WHERE code = ? AND id NOT IN (SELECT id FROM hall_logs WHERE code = ? ORDER BY id DESC LIMIT ?)',
   code,
   code,
   cfg.history
  )
 }

 private getLogs(code: string): string[] {
  return this.ctx.storage.sql
   .exec<{ line: string }>('SELECT line FROM hall_logs WHERE code = ? ORDER BY id ASC', code)
   .toArray()
   .map(r => String(r.line))
 }

 private getInvite(uid: number) {
  const rows = this.ctx.storage.sql
   .exec<{ from_uid: number; name: string; code: string; until: number }>(
    'SELECT from_uid, name, code, until FROM hall_invites WHERE target_uid = ?',
    uid
   )
   .toArray()
  if (!rows.length) return undefined
  const r = rows[0]
  return { from: Number(r.from_uid), name: String(r.name), code: String(r.code), until: Number(r.until) }
 }

 private setInvite(targetUid: number, inv: { from: number; name: string; code: string; until: number }) {
  this.ctx.storage.sql.exec(
   'INSERT OR REPLACE INTO hall_invites (target_uid, from_uid, name, code, until) VALUES (?, ?, ?, ?, ?)',
   targetUid,
   inv.from,
   inv.name,
   inv.code,
   inv.until
  )
 }

 private deleteInvite(targetUid: number) {
  this.ctx.storage.sql.exec('DELETE FROM hall_invites WHERE target_uid = ?', targetUid)
 }

 private deleteInvitesBetween(a: number, b: number) {
  this.ctx.storage.sql.exec(
   'DELETE FROM hall_invites WHERE (target_uid = ? AND from_uid = ?) OR (target_uid = ? AND from_uid = ?)',
   a,
   b,
   b,
   a
  )
 }

 private statusOf(uid: number): '战斗中' | '在线' | '离线' {
  const now = Date.now()
  const fighting = this.ctx.storage.sql
   .exec<{ since: number }>('SELECT since FROM hall_fighting WHERE uid = ?', uid)
   .toArray()
  if (fighting.length && now - Number(fighting[0].since) < 6 * 3600000) return '战斗中'
  for (const ws of this.ctx.getWebSockets()) {
   const att = ws.deserializeAttachment() as WsAttachment | null
   if (att?.uid === uid) return '在线'
  }
  return '离线'
 }

 private emitToUser(uid: number, event: string, ...args: unknown[]) {
  for (const ws of this.ctx.getWebSockets()) {
   const att = ws.deserializeAttachment() as WsAttachment | null
   if (att?.uid === uid) sendEvent(ws, event, ...args)
  }
 }

 private broadcastHallUpdate(targetUids?: Iterable<number>) {
  const filter = targetUids ? new Set(targetUids) : null
  for (const ws of this.ctx.getWebSockets()) {
   const att = ws.deserializeAttachment() as WsAttachment | null
   if (!att?.uid) continue
   if (!filter || filter.has(att.uid)) sendEvent(ws, 'hallUpdate')
  }
 }

 private async notifyRoomMembers(code: string) {
  const members = await this.qAll<{ uid: number }>('SELECT uid FROM spell_members WHERE code = ?', code)
  this.broadcastHallUpdate(members.map(m => Number(m.uid)))
 }

 private trackSocket(ws: WebSocket, uid: number) {
  const att = (ws.deserializeAttachment() as WsAttachment | null) || { ip: 'unknown' }
  if (att.uid !== uid) {
   ws.serializeAttachment({ ...att, uid })
  }
  this.ctx.storage.sql.exec('DELETE FROM hall_gone WHERE uid = ?', uid)
 }

 private async markOfflineIfGone(uid: number) {
  if (this.statusOf(uid) !== '离线') return
  const now = Date.now()
  this.ctx.storage.sql.exec('INSERT OR IGNORE INTO hall_gone (uid, since) VALUES (?, ?)', uid, now)
  const currentAlarm = await this.ctx.storage.getAlarm()
  const due = now + cfg.host + 200
  if (!currentAlarm || due < currentAlarm) {
   await this.ctx.storage.setAlarm(due)
  }
 }

 private async sweepOfflineHosts() {
  const now = Date.now()
  const rooms = await this.qAll<{ code: string; host: number }>('SELECT code, host FROM spell_rooms WHERE port = ?', PORT_PARTITION)
  let hasPendingOfflineHost = false
  for (const r of rooms) {
   if (this.statusOf(r.host) !== '离线') {
    this.ctx.storage.sql.exec('DELETE FROM hall_gone WHERE uid = ?', r.host)
    continue
   }
   const goneRows = this.ctx.storage.sql.exec<{ since: number }>('SELECT since FROM hall_gone WHERE uid = ?', r.host).toArray()
   let since = now
   if (!goneRows.length) {
    this.ctx.storage.sql.exec('INSERT INTO hall_gone (uid, since) VALUES (?, ?)', r.host, now)
   } else {
    since = Number(goneRows[0].since)
   }
   if (now - since < cfg.host) {
    hasPendingOfflineHost = true
    continue
   }
   const members = await this.qAll<{ uid: number }>('SELECT uid FROM spell_members WHERE code = ? ORDER BY uid', r.code)
   const next = members.find(p => this.statusOf(p.uid) !== '离线')
   if (next) {
    await this.qRun('UPDATE spell_rooms SET host = ? WHERE code = ? AND host = ?', next.uid, r.code, r.host)
    this.postLog(r.code, '系统 · 房主离线，已自动转让')
   }
  }
  if (hasPendingOfflineHost) {
   await this.ctx.storage.setAlarm(now + 10000)
  }
 }

 async alarm(): Promise<void> {
  await this.serial(async () => {
   await this.sweepOfflineHosts()
  })
 }

 private async getUser(token: unknown): Promise<{ id: number; nick: string } | undefined> {
  if (typeof token !== 'string' || !token) return undefined
  const rows = await this.qAll<{ id: number; nick: string }>(
   'SELECT u.id AS id, u.nick AS nick FROM spell_sessions s JOIN spell_users u ON s.uid = u.id WHERE s.token = ? AND s.expires > ?',
   hashHex(token),
   Date.now()
  )
  return rows[0]
 }

 private async loadStash(uid: number): Promise<{ items: Item[]; worn: number[] }> {
  const rows = await this.qAll<{ items: string; worn: string }>('SELECT items, worn FROM spell_stash WHERE uid = ?', uid)
  if (!rows.length) return { items: [], worn: [0, 0, 0, 0, 0, 0] }
  let items: Item[] = []
  let worn: number[] = [0, 0, 0, 0, 0, 0]
  try {
   const parsed = JSON.parse(rows[0].items)
   if (Array.isArray(parsed)) items = parsed
  } catch {}
  try {
   const parsed = JSON.parse(rows[0].worn)
   if (Array.isArray(parsed) && parsed.length === 6) worn = parsed.map(Number)
  } catch {}
  return { items, worn }
 }

 private async saveStash(uid: number, items: Item[], worn: number[]) {
  await this.qRun(
   'INSERT OR REPLACE INTO spell_stash (uid, items, worn, updated) VALUES (?, ?, ?, ?)',
   uid,
   JSON.stringify(items),
   JSON.stringify(worn),
   Date.now()
  )
 }

 private mergeExtracted(stash: { items: Item[]; worn: number[] }, extracted: Item[]): number {
  if (!extracted.length) return 0
  let maxUid = stash.items.reduce((m, x) => Math.max(m, Number(x.uid || 0)), 0)
  const added: Item[] = []
  for (const raw of extracted) {
   if (!raw || !Number.isInteger(raw.slot) || raw.slot < 0 || raw.slot >= 6) continue
   added.push({
    uid: ++maxUid,
    slot: raw.slot,
    tier: Math.max(0, Math.min(3, Math.floor(Number(raw.tier || 0)))),
    set: Math.max(0, Math.floor(Number(raw.set || 0))),
    mods: Array.isArray(raw.mods) ? raw.mods : [],
    ice: !!raw.ice,
    locked: !!raw.locked,
    fresh: true
   })
  }
  const combined = [...stash.items, ...added]
  if (combined.length > MAX_STASH) {
   const wornSet = new Set(stash.worn.filter(Boolean))
   combined.sort((a, b) => {
    const aw = wornSet.has(a.uid) ? 1 : 0, bw = wornSet.has(b.uid) ? 1 : 0
    if (aw !== bw) return bw - aw
    const al = a.locked ? 1 : 0, bl = b.locked ? 1 : 0
    if (al !== bl) return bl - al
    if (a.tier !== b.tier) return b.tier - a.tier
    return b.uid - a.uid
   })
   stash.items = combined.slice(0, MAX_STASH)
  } else {
   stash.items = combined
  }
  return added.length
 }

 private async getMember(uid: number): Promise<AccountSeat | undefined> {
  const rows = await this.qAll<AccountSeat & { xp?: number }>(
   `SELECT m.uid, m.cid, m.code, m.ready, m.ticket, m.entered,
     r.host, r.started, r.seed, l.title, md.mode,
     COALESCE(rm.job, c.job) AS job, c.name,
     COALESCE(rm.branch, 0) AS branch, COALESCE(rm.solo, 0) AS solo,
     COALESCE(pr.xp, 0) AS xp
    FROM spell_members m
    JOIN spell_rooms r USING(code)
    LEFT JOIN spell_locks l USING(code)
    LEFT JOIN spell_modes md USING(code)
    LEFT JOIN spell_room_meta rm USING(code)
    LEFT JOIN spell_progression pr ON m.uid = pr.uid
    JOIN spell_characters c ON m.cid = c.id
    WHERE m.uid = ? AND r.port = ?`,
   uid,
   PORT_PARTITION
  )
  const row = rows[0]
  if (!row) return undefined
  const level = levelFromXp(Number(row.xp || 0)).level
  const stash = await this.loadStash(uid)
  const starterGear = stash.worn
   .map(u => stash.items.find(x => x.uid === u))
   .filter((x): x is Item => !!x)
  return { ...row, level, starterGear }
 }

 private async bestFor(uid: number) {
  const rows = await this.qAll<Record<string, any>>(
   `SELECT
     COUNT(CASE WHEN h.result = 'won' THEN 1 END) AS wins,
     MIN(CASE WHEN h.result = 'won' AND r.mode = 'story' THEN r.ticks END) AS story,
     MIN(CASE WHEN h.result = 'won' AND r.mode = 'campaign' THEN r.ticks END) AS campaign,
     MAX(CASE WHEN r.mode = 'endless' THEN r.ticks END) AS endless,
     MAX(h.kills) AS kills,
     MAX(CAST(json_extract(r.detail, '$.damage') AS REAL)) AS damage,
     MAX(CAST(json_extract(r.detail, '$.healed') AS REAL)) AS healed,
     MAX(CAST(json_extract(r.detail, '$.rescues') AS REAL)) AS rescues
    FROM spell_records r
    JOIN spell_history h USING(uid, code)
    WHERE r.valid = 1 AND r.uid = ?`,
   uid
  )
  return rows[0] || { wins: 0, story: null, campaign: null, endless: null, kills: 0, damage: 0, healed: 0, rescues: 0 }
 }

 private async leaveMember(m: AccountSeat | undefined) {
  if (!m) return
  await this.qRun('DELETE FROM spell_members WHERE uid = ? AND code = ?', m.uid, m.code)
  const others = await this.qAll<{ uid: number }>('SELECT uid FROM spell_members WHERE code = ? ORDER BY uid LIMIT 1', m.code)
  if (!others.length) {
   await this.env.DB.batch([
    this.env.DB.prepare('DELETE FROM spell_rooms WHERE code = ?').bind(m.code),
    this.env.DB.prepare('DELETE FROM spell_locks WHERE code = ?').bind(m.code),
    this.env.DB.prepare('DELETE FROM spell_modes WHERE code = ?').bind(m.code),
    this.env.DB.prepare('DELETE FROM spell_room_meta WHERE code = ?').bind(m.code)
   ])
   this.ctx.storage.sql.exec('DELETE FROM hall_logs WHERE code = ?', m.code)
  } else if (m.host === m.uid) {
   await this.qRun('UPDATE spell_rooms SET host = ? WHERE code = ?', others[0].uid, m.code)
  }
 }

 // --- RPC methods invoked by RoomDO ---

 async seat(token: string, code: string): Promise<AccountSeat | null> {
  const u = await this.getUser(token)
  if (!u) return null
  const m = await this.getMember(u.id)
  return m && m.started && m.code === code ? m : null
 }

 async enter(uid: number, code: string): Promise<void> {
  await this.qRun('UPDATE spell_members SET entered = 1 WHERE uid = ? AND code = ?', uid, code)
 }

 async setFighting(uid: number, code: string, active: boolean): Promise<void> {
  if (active) {
   this.ctx.storage.sql.exec('INSERT OR REPLACE INTO hall_fighting (uid, code, since) VALUES (?, ?, ?)', uid, code, Date.now())
   this.ctx.storage.sql.exec('DELETE FROM hall_gone WHERE uid = ?', uid)
  } else {
   this.ctx.storage.sql.exec('DELETE FROM hall_fighting WHERE uid = ?', uid)
   await this.markOfflineIfGone(uid)
  }
 }

 async finishResult(item: PendingResult): Promise<void> {
  await this.serial(async () => {
   const m = await this.getMember(item.uid)
   if (m && m.code === item.code) {
    const histRes = await this.qRun(
     'INSERT OR IGNORE INTO spell_history (uid, code, hero, result, kills, seconds, ended) VALUES (?, ?, ?, ?, ?, ?, ?)',
     item.uid,
     item.code,
     m.name,
     item.result,
     item.kills,
     item.seconds,
     item.ended
    )
    if (histRes.meta.changes > 0) {
     const gained = calculateRunXp(item.result, item.kills, item.seconds, item.detail, m.mode)
     if (gained > 0) {
      const curRows = await this.qAll<{ xp: number }>('SELECT xp FROM spell_progression WHERE uid = ?', item.uid)
      const oldXp = Number(curRows[0]?.xp || 0)
      const newXp = oldXp + gained
      await this.qRun(
       'INSERT OR REPLACE INTO spell_progression (uid, xp, updated) VALUES (?, ?, ?)',
       item.uid,
       newXp,
       Date.now()
      )
      const before = levelFromXp(oldXp)
      const after = levelFromXp(newXp)
      this.emitToUser(item.uid, 'xpGain', {
       gained,
       oldLevel: before.level,
       newLevel: after.level,
       progression: after
      })
     }
     if (item.extractedItems?.length) {
      const stash = await this.loadStash(item.uid)
      const count = this.mergeExtracted(stash, item.extractedItems)
      if (count > 0) {
       await this.saveStash(item.uid, stash.items, stash.worn)
       this.emitToUser(item.uid, 'lootExtracted', { count, total: stash.items.length })
      }
     }
    }
    if (item.detail) {
     const ok = eligible(item.detail, item.result, item.kills, item.seconds) && item.detail.mode === (m.mode || 'story')
     const previous = ok ? awards(await this.bestFor(item.uid)) : null
     const added = await this.qRun(
      'INSERT OR IGNORE INTO spell_records (uid, code, mode, ticks, valid, detail) VALUES (?, ?, ?, ?, ?, ?)',
      item.uid,
      item.code,
      item.detail.mode,
      Number.isSafeInteger(item.detail.ticks) ? item.detail.ticks : 0,
      Number(ok),
      JSON.stringify(item.detail)
     )
     if (previous && added.meta.changes > 0) {
      const unlocked = awards(await this.bestFor(item.uid))
       .filter(([, value, goal], i) => Number(value) >= goal && Number(previous[i][1]) < goal)
       .map(([name]) => name)
      if (unlocked.length) this.emitToUser(item.uid, 'medals', unlocked)
     }
    }
    await this.leaveMember(m)
   }
  })
 }

 // --- Hibernatable WebSocket Handlers ---

 async fetch(request: Request): Promise<Response> {
  if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
   return new Response('Expected WebSocket', { status: 426 })
  }
  const ip =
   request.headers.get('cf-connecting-ip')?.trim() ||
   request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
   'unknown'

  const pair = new WebSocketPair()
  const client = pair[0]
  const server = pair[1]
  this.ctx.acceptWebSocket(server)
  server.serializeAttachment({ ip } satisfies WsAttachment)
  return new Response(null, { status: 101, webSocket: client })
 }

 async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
  if (typeof message !== 'string' || message.length > 65536) return
  if (message === 'ping') {
   try { ws.send('pong') } catch {}
   return
  }
  let frame: unknown
  try { frame = JSON.parse(message) } catch { return }
  if (!Array.isArray(frame) || frame[0] !== 'action') return
  const args = Array.isArray(frame[1]) ? frame[1] : []
  const a = args[0]
  const ackId = typeof frame[2] === 'number' ? frame[2] : undefined
  if (ackId === undefined || !a || typeof a !== 'object') return

  const reply = (payload: unknown) => sendAck(ws, ackId, payload)
  const att = (ws.deserializeAttachment() as WsAttachment | null) || { ip: 'unknown' }

  try {
   const op = a.op
   if (op === 'login' || op === 'register') {
    check(this.allow(this.authRates, 'ip:' + att.ip, op === 'register' ? 6 : 15, 60000), '操作过于频繁，请 1 分钟后再试')
    check(typeof a.login === 'string' && /^[a-zA-Z0-9_]{3,32}$/.test(a.login), '账号需 3–32 位字母、数字或下划线')
    check(
     typeof a.password === 'string' && a.password.length >= policy.minPassword && a.password.length <= policy.maxPassword,
     '密码需 8–128 位'
    )
    check(this.allow(this.authRates, 'u:' + a.login.toLowerCase(), 10, 60000), '该账号尝试过于频繁，请稍后再试')

    const existing = await this.qAll<{ id: number; salt: string; digest: string }>(
     'SELECT id, salt, digest FROM spell_users WHERE login = ?',
     a.login
    )
    let uid: number
    if (op === 'register') {
     check(!existing.length, '账号已存在')
     check(typeof a.nick === 'string' && a.nick.trim() && a.nick.length <= 24, '请填写昵称')
     const salt = randomHex(16)
     const digest = await deriveHex(a.password, salt)
     const res = await this.qRun(
      'INSERT INTO spell_users (login, nick, salt, digest) VALUES (?, ?, ?, ?)',
      a.login,
      a.nick.trim(),
      salt,
      digest
     )
     uid = Number(res.meta.last_row_id)
    } else {
     const u = existing[0]
     const expected = u ? await deriveHex(a.password, u.salt) : ''
     check(u && timingSafeEqualStr(u.digest, expected), '账号或密码错误')
     uid = Number(u.id)
    }
    const token = randomHex(32)
    await this.qRun(
     'INSERT INTO spell_sessions (token, uid, expires) VALUES (?, ?, ?)',
     hashHex(token),
     uid,
     Date.now() + policy.sessionDays * 86400000
    )
    this.trackSocket(ws, uid)
    return reply({ token })
   }

   const u = await this.getUser(a.token)
   if (!u) return reply({ expired: true })
   const id = Number(u.id)
   this.trackSocket(ws, id)

   if (op === 'records') {
    const board = async (mode: string) => {
     const order = 'ticks ' + (mode === 'endless' ? 'DESC' : 'ASC') + ', kills DESC, ended ASC, uid ASC, code ASC'
     return this.qAll(
      `SELECT u.nick AS nick, ranked.ticks AS ticks, ranked.kills AS kills, COALESCE(pr.xp, 0) AS xp
       FROM (
        SELECT r.uid AS uid, r.code AS code, r.ticks AS ticks, h.kills AS kills, h.ended AS ended,
         ROW_NUMBER() OVER (PARTITION BY r.uid ORDER BY ${order}) AS pos
        FROM spell_records r
        JOIN spell_history h USING(uid, code)
        WHERE r.valid = 1 AND r.mode = ? AND h.result = ?
       ) ranked
       JOIN spell_users u ON ranked.uid = u.id
       LEFT JOIN spell_progression pr ON ranked.uid = pr.uid
       WHERE ranked.pos = 1
       ORDER BY ${order}
       LIMIT ${records.top}`,
      mode,
      mode === 'endless' ? 'lost' : 'won'
     )
    }
    const [best, recentRows, campaign, story, endless] = await Promise.all([
     this.bestFor(id),
     this.qAll<Record<string, any>>(
      `SELECT h.hero, h.result, h.kills, h.seconds, h.ended, r.valid, r.detail
       FROM spell_history h
       LEFT JOIN spell_records r USING(uid, code)
       WHERE h.uid = ?
       ORDER BY h.ended DESC
       LIMIT ${records.recent}`,
      id
     ),
     board('campaign'),
     board('story'),
     board('endless')
    ])
    const recent = recentRows.map(r => ({
     ...r,
     detail: typeof r.detail === 'string' ? JSON.parse(r.detail) : r.detail
    }))
    return reply({ best, recent, campaign, story, endless })
   }

   if (op === 'state') {
    await this.sweepOfflineHosts()
    const [m, chars, rooms, history, statsRows, friends, profileRows, progRows, stash] = await Promise.all([
     this.getMember(id),
     this.qAll('SELECT id, name, job FROM spell_characters WHERE uid = ?', id),
     this.qAll(
      `SELECT r.code AS code, u.nick AS nick, MAX(md.mode) AS mode, MAX(l.title) AS title,
        MAX(CASE WHEN l.digest IS NOT NULL THEN 1 ELSE 0 END) AS locked,
        COUNT(*) AS size
       FROM spell_rooms r
       LEFT JOIN spell_locks l USING(code)
       LEFT JOIN spell_modes md USING(code)
       JOIN spell_members m USING(code)
       JOIN spell_users u ON r.host = u.id
       WHERE r.port = ? AND r.started = 0
       GROUP BY r.code, u.nick`,
      PORT_PARTITION
     ),
     this.qAll(
      `SELECT hero, result, kills, seconds, ended
       FROM spell_history
       WHERE uid = ?
       ORDER BY ended DESC
       LIMIT ${policy.history}`,
      id
     ),
     this.qAll(
      `SELECT
        COALESCE(SUM(seconds), 0) AS duration,
        COALESCE(SUM(kills), 0) AS kills,
        COALESCE(SUM(CASE WHEN result = 'won' THEN 1 ELSE 0 END), 0) AS wins
       FROM spell_history
       WHERE uid = ?`,
      id
     ),
     this.qAll<Record<string, any>>(
      `SELECT u.id AS id, u.nick AS nick, u.login AS login, f.accepted AS accepted, f.sender AS sender
       FROM spell_friends f
       JOIN spell_users u ON u.id = (CASE WHEN f.sender = ? THEN f.recipient ELSE f.sender END)
       WHERE f.sender = ? OR f.recipient = ?`,
      id,
      id,
      id
     ),
     this.qAll<Record<string, any>>(
      'SELECT last_role, last_mode, last_branch, prefs, kits, updated FROM spell_profiles WHERE uid = ?',
      id
     ),
     this.qAll<{ xp: number }>('SELECT xp FROM spell_progression WHERE uid = ?', id),
     this.loadStash(id)
    ])
    const profile = profileRows[0] || null
    const progression = levelFromXp(Number(progRows[0]?.xp || 0))
    const stats = statsRows[0] || { duration: 0, kills: 0, wins: 0 }
    const team = m
     ? await this.qAll<Record<string, any>>(
        'SELECT m.uid AS uid, c.name AS name, c.job AS job, m.ready AS ready FROM spell_members m JOIN spell_characters c ON m.cid = c.id WHERE m.code = ?',
        m.code
       )
     : []
    const memberView = m ? { ...m } : undefined
    if (memberView) delete (memberView as Partial<AccountSeat>).ticket

    const onlineUids = new Set<number>()
    for (const f of [...friends, ...team]) {
     const uid = Number(f.id || f.uid)
     f.status = this.statusOf(uid)
     if (f.status === '在线') onlineUids.add(uid)
    }
    if (onlineUids.size) {
     const ids = [...onlineUids]
     const placeholders = ids.map(() => '?').join(',')
     const inRoom = await this.qAll<{ uid: number }>(
      `SELECT DISTINCT m.uid AS uid FROM spell_members m JOIN spell_rooms r USING(code) WHERE r.port = ? AND m.uid IN (${placeholders})`,
      PORT_PARTITION,
      ...ids
     )
     const busy = new Set(inRoom.map(x => Number(x.uid)))
     for (const f of [...friends, ...team]) {
      if (f.status === '在线' && busy.has(Number(f.id || f.uid))) f.status = '组队中'
     }
    }
    let inv = this.getInvite(id)
    if (inv && inv.until <= Date.now()) {
     this.postLog(inv.code, '系统 · 邀请已过期')
     this.deleteInvite(id)
     inv = undefined
    }
    return reply({
     lines: memberView ? this.getLogs(memberView.code) : [],
     inv,
     u,
     chars,
     rooms,
     team,
     m: memberView,
     history,
     stats,
     friends,
     profile,
     progression,
     stash
    })
   }

   if (op === 'stash') {
    const stash = await this.loadStash(id)
    const uidItem = Number(a.uid)
    const act = String(a.action || '')
    const item = stash.items.find(x => x.uid === uidItem)
    check(item, '未找到该装备')
    if (act === 'wear') {
     item.fresh = false
     stash.worn[item.slot] = item.uid
     await this.saveStash(id, stash.items, stash.worn)
     return reply({ ok: true, stash })
    }
    if (act === 'remove') {
     if (stash.worn[item.slot] === item.uid) stash.worn[item.slot] = 0
     await this.saveStash(id, stash.items, stash.worn)
     return reply({ ok: true, stash })
    }
    if (act === 'lock') {
     item.locked = !item.locked
     item.fresh = false
     await this.saveStash(id, stash.items, stash.worn)
     return reply({ ok: true, stash })
    }
    if (act === 'salvage') {
     check(stash.worn[item.slot] !== item.uid, '请先卸下装备再分解')
     check(!item.locked, '已锁定的装备无法分解')
     stash.items = stash.items.filter(x => x.uid !== item.uid)
     await this.saveStash(id, stash.items, stash.worn)
     const xpGained = SALVAGE_XP[item.tier] || 15
     const curRows = await this.qAll<{ xp: number }>('SELECT xp FROM spell_progression WHERE uid = ?', id)
     const oldXp = Number(curRows[0]?.xp || 0)
     const newXp = oldXp + xpGained
     await this.qRun('INSERT OR REPLACE INTO spell_progression (uid, xp, updated) VALUES (?, ?, ?)', id, newXp, Date.now())
     return reply({ ok: true, stash, xpGained, progression: levelFromXp(newXp) })
    }
    check(false, '未知装备操作')
   }

   if (op === 'saveProfile') {
    const existingRows = await this.qAll<{ last_role: string | null; last_mode: string | null; last_branch: number | null; prefs: string | null; kits: string | null }>(
     'SELECT last_role, last_mode, last_branch, prefs, kits FROM spell_profiles WHERE uid = ?',
     id
    )
    const cur = existingRows[0]
    const lastRole = typeof a.last_role === 'string' && roles.includes(a.last_role as Role) ? a.last_role : (cur?.last_role || 'mage')
    const lastMode = a.last_mode === 'endless' || a.last_mode === 'campaign' || a.last_mode === 'story' ? a.last_mode : (cur?.last_mode || 'story')
    const lastBranch = a.last_branch === 1 || a.last_branch === 0 ? a.last_branch : Number(cur?.last_branch || 0)
    const prefs = typeof a.prefs === 'string' && a.prefs.length <= 8192 ? a.prefs : (cur?.prefs ?? null)
    const kits = typeof a.kits === 'string' && a.kits.length <= 4096 ? a.kits : (cur?.kits ?? null)
    await this.qRun(
     'INSERT OR REPLACE INTO spell_profiles (uid, last_role, last_mode, last_branch, prefs, kits, updated) VALUES (?, ?, ?, ?, ?, ?, ?)',
     id,
     lastRole,
     lastMode,
     lastBranch,
     prefs,
     kits,
     Date.now()
    )
    return reply({ ok: true })
   }

   await this.serial(async () => {
    const m = await this.getMember(id)
    if (op === 'chat') {
     check(m && typeof a.text === 'string' && a.text.trim() && Array.from(a.text).length <= cfg.length, '消息需 1–100 字')
     const times = this.rates.get(id) || []
     this.rates.set(id, times)
     check(accept(times, Date.now()), '5 秒内最多 3 条')
     this.postLog(m.code, m.name + ' · ' + a.text.trim().replace(/[\r\n]/g, ' '))
     await this.notifyRoomMembers(m.code)
    }
    if (['kick', 'transfer', 'disband'].includes(op)) {
     check(m && m.host === id && !m.started, '仅等待中的房主可以操作')
     if (op === 'disband') {
      await this.qRun('DELETE FROM spell_members WHERE code = ?', m.code)
      await this.leaveMember(m)
     } else {
      const p = await this.getMember(Number(a.id))
      check(p && p.code === m.code && p.uid !== id)
      if (op === 'kick') {
       await this.leaveMember(p)
       this.postLog(m.code, '系统 · ' + p.name + ' 已被移出')
      } else {
       await this.qRun('UPDATE spell_rooms SET host = ? WHERE code = ?', p.uid, m.code)
       this.postLog(m.code, '系统 · ' + p.name + ' 成为房主')
      }
     }
     this.broadcastHallUpdate()
    }
    if (op === 'remove' || op === 'reject') {
     const target = Number(a.id)
     if (op === 'reject') {
      await this.qRun('DELETE FROM spell_friends WHERE sender = ? AND recipient = ? AND accepted = 0', target, id)
     } else {
      await this.qRun(
       'DELETE FROM spell_friends WHERE (sender = ? AND recipient = ?) OR (sender = ? AND recipient = ?)',
       id,
       target,
       target,
       id
      )
     }
     this.deleteInvitesBetween(id, target)
     this.broadcastHallUpdate([id, target])
    }
    if (op === 'logout') {
     ws.serializeAttachment({ ip: att.ip } satisfies WsAttachment)
     await this.qRun('DELETE FROM spell_sessions WHERE token = ?', hashHex(a.token))
     await this.markOfflineIfGone(id)
    }
    if (op === 'create') {
     check(typeof a.name === 'string' && a.name.trim() && a.name.length <= 24 && roles.includes(a.job), '请填写角色名并选择职业')
     check((await this.qAll('SELECT id FROM spell_characters WHERE uid = ?', id)).length < policy.characters, '最多 4 名角色')
     await this.qRun('INSERT INTO spell_characters (uid, name, job) VALUES (?, ?, ?)', id, a.name.trim(), a.job)
    }
    if (op === 'delete') {
     check(!(await this.qAll('SELECT uid FROM spell_members WHERE uid = ? AND cid = ?', id, Number(a.cid))).length, '请先离开房间')
     await this.qRun('DELETE FROM spell_characters WHERE uid = ? AND id = ?', id, Number(a.cid))
    }
    if (op === 'solo') {
     check(!m, '你还有未结束的对局或队伍，请先继续或退出')
     check(this.allow(this.hostRates, id, 10, 60000), '开局过于频繁，请稍后再试')
     const job: Role = roles.includes(a.job) ? a.job : 'mage'
     const mode = a.mode === 'endless' ? 'endless' : a.mode === 'campaign' ? 'campaign' : 'story'
     const branch = a.branch === 1 ? 1 : 0
     const seedVal = String(a.seed || '').slice(0, 32)
     const chars = await this.qAll<{ id: number; name: string; job: string }>('SELECT id, name, job FROM spell_characters WHERE uid = ? ORDER BY id ASC', id)
     let cid = chars.find(c => c.job === job)?.id
     if (!cid && chars.length < policy.characters) {
      const baseName = (u.nick + '·' + jobs[job].name).slice(0, 24)
      let name = baseName
      let suffix = 2
      while (chars.some(c => c.name === name)) {
       name = (baseName.slice(0, 22) + suffix++).slice(0, 24)
      }
      const res = await this.qRun('INSERT INTO spell_characters (uid, name, job) VALUES (?, ?, ?)', id, name, job)
      cid = Number(res.meta.last_row_id)
     } else if (!cid && chars.length > 0) {
      cid = Number(chars[0].id)
     }
     check(cid, '角色初始化失败')
     const code = '@' + crypto.randomUUID().replaceAll('-', '').slice(0, 31)
     const salt = randomHex(16)
     await this.env.DB.batch([
      this.env.DB.prepare('INSERT INTO spell_modes (code, mode) VALUES (?, ?)').bind(code, mode),
      this.env.DB.prepare('INSERT INTO spell_locks (code, title, salt, digest) VALUES (?, ?, ?, ?)').bind(code, (u.nick + ' 的单人远征').slice(0, cfg.name), salt, null),
      this.env.DB.prepare('INSERT INTO spell_rooms (code, port, host, started, created, seed) VALUES (?, ?, ?, 1, ?, ?)').bind(
       code,
       PORT_PARTITION,
       id,
       Date.now(),
       seedVal
      ),
      this.env.DB.prepare('INSERT INTO spell_room_meta (code, branch, solo, job) VALUES (?, ?, 1, ?)').bind(code, branch, job),
      this.env.DB.prepare('INSERT INTO spell_members (uid, cid, code, ready, ticket, entered) VALUES (?, ?, ?, 1, ?, 0)').bind(
       id,
       cid,
       code,
       crypto.randomUUID()
      ),
      this.env.DB.prepare(
       'INSERT INTO spell_profiles (uid, last_role, last_mode, last_branch, updated) VALUES (?, ?, ?, ?, ?) ON CONFLICT(uid) DO UPDATE SET last_role=excluded.last_role, last_mode=excluded.last_mode, last_branch=excluded.last_branch, updated=excluded.updated'
      ).bind(id, job, mode, branch, Date.now())
     ])
     this.broadcastHallUpdate([id])
     return reply({ ok: true, code, job, mode, branch })
    }
    if (op === 'abandon') {
     check(m && m.started, '当前没有进行中的对局')
     await this.leaveMember(m)
     this.broadcastHallUpdate()
     return reply({ ok: true })
    }
    if (op === 'host' || op === 'join') {
     check(!m, '请先离开当前房间')
     check((await this.qAll('SELECT id FROM spell_characters WHERE uid = ? AND id = ?', id, Number(a.cid))).length, '请选择角色')
     const code = op === 'host' ? '@' + crypto.randomUUID().replaceAll('-', '').slice(0, 31) : String(a.code)
     const pass = String(a.pass || '')
     const title = String(a.title || u.nick + ' 的队伍').slice(0, cfg.name)
     check(pass.length <= cfg.password, '密码过长')
     if (op === 'host') {
      check(this.allow(this.hostRates, id, 6, 60000), '建房过于频繁，请稍后再试')
      const salt = randomHex(16)
      const digest = pass ? await deriveHex(pass, salt) : null
      const mode = a.mode === 'endless' ? 'endless' : a.mode === 'campaign' ? 'campaign' : 'story'
      const branch = a.branch === 1 ? 1 : 0
      await this.env.DB.batch([
       this.env.DB.prepare('INSERT INTO spell_modes (code, mode) VALUES (?, ?)').bind(code, mode),
       this.env.DB.prepare('INSERT INTO spell_locks (code, title, salt, digest) VALUES (?, ?, ?, ?)').bind(code, title, salt, digest),
       this.env.DB.prepare('INSERT INTO spell_rooms (code, port, host, created, seed) VALUES (?, ?, ?, ?, ?)').bind(
        code,
        PORT_PARTITION,
        id,
        Date.now(),
        String(a.seed || '').slice(0, 32)
       ),
       this.env.DB.prepare('INSERT INTO spell_room_meta (code, branch, solo, job) VALUES (?, ?, 0, NULL)').bind(code, branch)
      ])
     } else {
      check(/^@[a-f0-9]{31}$/.test(code))
      if (a.invited) {
       const inv = this.getInvite(id)
       check(inv && inv.code === code && inv.until > Date.now(), '邀请已失效')
      }
      const locks = await this.qAll<{ salt: string; digest: string | null }>('SELECT salt, digest FROM spell_locks WHERE code = ?', code)
      const lock = locks[0]
      if (lock?.digest) {
       const expected = await deriveHex(pass, lock.salt)
       check(timingSafeEqualStr(lock.digest, expected), '房间密码错误')
      }
      const openRoom = await this.qAll('SELECT code FROM spell_rooms WHERE port = ? AND code = ? AND started = 0', PORT_PARTITION, code)
      const curMembers = await this.qAll('SELECT uid FROM spell_members WHERE code = ?', code)
      check(openRoom.length && curMembers.length < expedition.party, '已开局或已满员')
     }
     await this.qRun(
      'INSERT INTO spell_members (uid, cid, code, ready, ticket) VALUES (?, ?, ?, ?, ?)',
      id,
      Number(a.cid),
      code,
      Number(op === 'host'),
      crypto.randomUUID()
     )
     this.deleteInvite(id)
     this.postLog(code, '系统 · ' + u.nick + ' 已加入')
     this.broadcastHallUpdate()
    }
    if (op === 'leave') {
     check(!m?.entered, '请在战斗中退出本局')
     if (m) this.postLog(m.code, '系统 · ' + m.name + ' 已离开')
     await this.leaveMember(m)
     this.broadcastHallUpdate()
    }
    if (op === 'ready' && m && !m.started && id !== m.host) {
     await this.qRun('UPDATE spell_members SET ready = 1 - ready WHERE uid = ?', id)
     await this.notifyRoomMembers(m.code)
    }
    if (op === 'start') {
     const unready = m
      ? await this.qAll('SELECT uid FROM spell_members WHERE code = ? AND ready = 0 AND uid <> ?', m.code, id)
      : [{ uid: 0 }]
     check(m && m.host === id && !m.started && !unready.length, '仅房主可在全员准备后开始')
     await this.qRun('UPDATE spell_rooms SET started = 1 WHERE code = ?', m.code)
     this.broadcastHallUpdate()
    }
    if (op === 'friend') {
     const found = await this.qAll<{ id: number }>('SELECT id FROM spell_users WHERE login = ?', String(a.login))
     const f = found[0]
     check(f && Number(f.id) !== id, '未找到该玩家')
     const res = await this.qRun('UPDATE spell_friends SET accepted = 1 WHERE sender = ? AND recipient = ?', f.id, id)
     if (!res.meta.changes) {
      await this.qRun('INSERT OR IGNORE INTO spell_friends (sender, recipient) VALUES (?, ?)', id, f.id)
     }
     this.broadcastHallUpdate([id, Number(f.id)])
    }
    if (op === 'decline') {
     const inv = this.getInvite(id)
     this.deleteInvite(id)
     if (inv && inv.until > Date.now()) {
      this.postLog(inv.code, '系统 · ' + u.nick + ' 拒绝了邀请')
      await this.notifyRoomMembers(inv.code)
     }
    }
    if (op === 'invite') {
     check(m && !m.started, '请先创建等待中的队伍')
     const target = Number(a.id)
     const friends = await this.qAll<{ sender: number; recipient: number }>(
      'SELECT sender, recipient FROM spell_friends WHERE accepted = 1 AND (sender = ? OR recipient = ?)',
      id,
      id
     )
     check(friends.some(f => Number(f.sender === id ? f.recipient : f.sender) === target), '仅可邀请好友')
     check(this.statusOf(target) !== '离线', '好友离线')
     this.setInvite(target, { from: id, name: u.nick, code: m.code, until: Date.now() + cfg.invite })
     this.emitToUser(target, 'invite', { name: u.nick, code: m.code })
    }
    return reply({ ok: true })
   })
  } catch (e: unknown) {
   const msg =
    e instanceof RangeError
     ? e.message
     : String((e as { message?: string })?.message || '').includes('UNIQUE')
       ? '名称重复或已有队伍'
       : '操作失败，请稍后重试'
   reply({ error: msg })
  }
 }

 async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
  const att = ws.deserializeAttachment() as WsAttachment | null
  try { ws.close(code, reason) } catch {}
  if (att?.uid) {
   ws.serializeAttachment({ ip: att.ip } satisfies WsAttachment)
   await this.markOfflineIfGone(att.uid)
  }
 }

 async webSocketError(ws: WebSocket): Promise<void> {
  const att = ws.deserializeAttachment() as WsAttachment | null
  try { ws.close(1011, 'error') } catch {}
  if (att?.uid) {
   ws.serializeAttachment({ ip: att.ip } satisfies WsAttachment)
   await this.markOfflineIfGone(att.uid)
  }
 }
}
