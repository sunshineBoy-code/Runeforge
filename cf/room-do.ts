import { DurableObject } from 'cloudflare:workers'
import type { AccountSeat, Env, PendingResult } from './env.ts'
import { sha256Hex } from '../graph-codec.ts'
import { capture, records } from '../records.ts'
import { social } from '../social.ts'
import { complete, decode, lifetime, snapshot, type Link, type Row } from '../journal.ts'
import { checkpoint as cfg, environment as envCfg, expedition, squad } from '../balance.ts'
import { combined, parked, rescue, resetAid, signal, stopAid } from '../party.ts'
import { cancel, feel, queueQ } from '../feel.ts'
import { interact } from '../terrain.ts'
import { cleanSeed, generate } from '../route.ts'
import { visit, vote } from '../travel.ts'
import { change, equipStarterGear } from '../gear.ts'
import { trade } from '../economy.ts'
import { equip, magic, request as requestSpell } from '../forge.ts'
import { pathOf } from '../paths.ts'
import { reward } from '../chapter.ts'
import { jobs, roleOf } from '../roles.ts'
import { player, World } from '../world.ts'
import { castSkill } from '../skills.ts'

const IDLE_TIMEOUT_MS = 5 * 60 * 1000

interface ConnSession {
 connId: string
 ws: WebSocket
 playerId: string
 account: AccountSeat | null
 leftExplicitly: boolean
 lastRouteKey: string
 lastTerrainKey: string
 lastAim: number
}

interface RoomState {
 saved: number
 stamp: string
 error: boolean
 wait: number
 expected: Set<string>
 lastTry: number
}

const encoder = new TextEncoder()

function sendEvent(ws: WebSocket, event: string, ...args: unknown[]) {
 try {
  ws.send(JSON.stringify([event, args]))
 } catch {}
}

function sendWorld(ws: WebSocket, worldPayload: unknown) {
 try {
  ws.send(
   JSON.stringify(['world', [worldPayload]], (_, val) =>
    typeof val === 'number' && !Number.isInteger(val) ? Math.round(val * 100) / 100 : val
   )
  )
 } catch {}
}

function sendAck(ws: WebSocket, ackId: number, ...args: unknown[]) {
 try {
  ws.send(JSON.stringify(['__ack', ackId, args]))
 } catch {}
}

function serverDisconnect(ws: WebSocket) {
 try {
  ws.send(JSON.stringify(['__bye']))
  ws.close(4000, 'io server disconnect')
 } catch {}
}

function worldStamp(w: World): string {
 return [
  w.stage, w.room, w.route?.trail.length, w.wave, w.route?.battles, Number(complete(w)),
  ...Object.values(w.people).flatMap(p => [p.revision, p.coins, p.found, Number(p.rolled), p.revived, Number(!p.hp), Number(p.ready)])
 ].join('/')
}

export class RoomDO extends DurableObject<Env> {
 private roomName = ''
 private w: World | undefined
 private team = new Map<string, Link>()
 private info: RoomState = { saved: 0, stamp: '', error: false, wait: 0, expected: new Set(), lastTry: 0 }
 private conns = new Map<string, ConnSession>()
 private bySocket = new Map<WebSocket, ConnSession>()
 private tickTimer: ReturnType<typeof setInterval> | undefined
 private queueTail: Promise<void> = Promise.resolve()
 private lastActivity = Date.now()

 constructor(ctx: DurableObjectState, env: Env) {
  super(ctx, env)
  ctx.blockConcurrencyWhile(async () => {
   this.ctx.storage.sql.exec(`
    CREATE TABLE IF NOT EXISTS room_snapshot (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     room TEXT NOT NULL,
     version INTEGER NOT NULL,
     saved INTEGER NOT NULL,
     digest TEXT NOT NULL,
     body BLOB NOT NULL,
     mirror BLOB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS pending_results (
     id TEXT PRIMARY KEY,
     uid INTEGER NOT NULL,
     code TEXT NOT NULL,
     result TEXT NOT NULL,
     kills INTEGER NOT NULL,
     seconds INTEGER NOT NULL,
     detail TEXT,
     extracted TEXT,
     ended INTEGER NOT NULL
    );
   `)
   try {
    this.ctx.storage.sql.exec('ALTER TABLE pending_results ADD COLUMN extracted TEXT')
   } catch {}
  })
 }

 private serial<T>(fn: () => Promise<T>): Promise<T> {
  const next = this.queueTail.then(fn)
  this.queueTail = next.then(() => {}, () => {})
  return next
 }

 private hallStub() {
  return this.env.HALL_DO.getByName('global')
 }

 private saveSnapshot(force = false): boolean {
  if (!this.w || !this.roomName) return true
  const now = Date.now()
  const key = worldStamp(this.w)
  if (!force && this.info.stamp === key && ((!this.info.saved && !this.info.error) || now - this.info.lastTry < cfg.intervalMs)) {
   return !this.info.error
  }
  this.info.lastTry = now
  this.info.stamp = key
  try {
   const row = snapshot(this.roomName, this.w, this.team, now)
   if (!row) {
    this.ctx.storage.sql.exec('DELETE FROM room_snapshot WHERE room = ? AND version = ?', this.roomName, cfg.schema)
    this.info.saved = 0
    this.info.error = false
    return true
   }
   const found = this.ctx.storage.sql.exec<{ version: number }>(
    'SELECT version FROM room_snapshot WHERE id = 1 AND room = ?',
    this.roomName
   ).toArray()
   if (found.length && Number(found[0].version) !== cfg.schema) {
    throw Error('禁止覆盖其他版本的存档')
   }
   this.ctx.storage.sql.exec(
    'INSERT OR REPLACE INTO room_snapshot (id, room, version, saved, digest, body, mirror) VALUES (1, ?, ?, ?, ?, ?, ?)',
    this.roomName,
    row.version,
    row.saved,
    row.digest,
    row.body,
    row.mirror
   )
   this.info.saved = now
   this.info.error = false
   return true
  } catch (e) {
   if (!this.info.error) console.error(JSON.stringify({ msg: '写入存档失败', room: this.roomName, err: String(e) }))
   this.info.error = true
   return false
  }
 }

 private loadSnapshot(room: string, now = Date.now()) {
  const rows = this.ctx.storage.sql.exec<{
   room: string
   version: number
   saved: number
   digest: string
   body: ArrayBuffer | Uint8Array
   mirror: ArrayBuffer | Uint8Array
  }>('SELECT room, version, saved, digest, body, mirror FROM room_snapshot WHERE id = 1').toArray()
  if (!rows.length) return undefined
  const r = rows[0]
  if (r.room !== room) {
   if (Number(r.saved) + lifetime <= now) {
    this.ctx.storage.sql.exec('DELETE FROM room_snapshot WHERE id = 1')
   }
   return undefined
  }
  const row: Row = {
   version: Number(r.version),
   saved: Number(r.saved),
   digest: String(r.digest),
   body: r.body instanceof Uint8Array ? r.body : new Uint8Array(r.body),
   mirror: r.mirror instanceof Uint8Array ? r.mirror : new Uint8Array(r.mirror)
  }
  const result = decode(room, row, now)
  if (!result) {
   this.ctx.storage.sql.exec('DELETE FROM room_snapshot WHERE id = 1 AND version = ? AND saved = ?', row.version, row.saved)
  }
  return result
 }

 private enqueueFinish(room: string, w: World, id: string, result: string) {
  if (!room.startsWith('@') || !id.startsWith('u')) return
  const uid = Number(id.slice(1))
  if (!Number.isInteger(uid) || uid <= 0) return
  const p = combined(w)[id]
  const detail = p ? capture(w, p) : null
  const extractedItems = p ? p.locker.filter(x => !x.brought).map(x => ({ ...x, fresh: true, brought: false })) : []
  const key = sha256Hex(encoder.encode(room + id))
  const existing = this.ctx.storage.sql.exec<{ id: string }>('SELECT id FROM pending_results WHERE id = ?', key).toArray()
  if (!existing.length) {
   this.ctx.storage.sql.exec(
    'INSERT INTO pending_results (id, uid, code, result, kills, seconds, detail, extracted, ended) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    key,
    uid,
    room,
    result,
    p?.kills || 0,
    Math.floor(w.ticks / records.hz),
    detail ? JSON.stringify(detail) : null,
    extractedItems.length ? JSON.stringify(extractedItems) : null,
    Date.now()
   )
  }
  this.ctx.waitUntil(this.flushPendingResults())
 }

 private async flushPendingResults(): Promise<void> {
  const rows = this.ctx.storage.sql.exec<{
   id: string
   uid: number
   code: string
   result: string
   kills: number
   seconds: number
   detail: string | null
   extracted: string | null
   ended: number
  }>('SELECT id, uid, code, result, kills, seconds, detail, extracted, ended FROM pending_results').toArray()
  if (!rows.length) return
  const hall = this.hallStub()
  let failed = false
  for (const r of rows) {
   try {
    const item: PendingResult = {
     id: String(r.id),
     uid: Number(r.uid),
     code: String(r.code),
     result: String(r.result),
     kills: Number(r.kills),
     seconds: Number(r.seconds),
     detail: r.detail ? JSON.parse(String(r.detail)) : null,
     extractedItems: r.extracted ? JSON.parse(String(r.extracted)) : [],
     ended: Number(r.ended)
    }
    await hall.finishResult(item)
    this.ctx.storage.sql.exec('DELETE FROM pending_results WHERE id = ?', r.id)
   } catch (e) {
    failed = true
    console.error(JSON.stringify({ msg: '战绩结算待重试', room: r.code, err: String(e) }))
   }
  }
  if (failed) await this.syncAlarm()
 }

 private expire(w: World, room: string) {
  const now = Date.now()
  w.offline = []
  for (const [id, link] of this.team) {
   if (link.connection) continue
   const p = parked(w)[id]
   if (!p || link.until <= now) {
    this.enqueueFinish(room, w, id, 'left')
    delete parked(w)[id]
    this.team.delete(id)
    if (w.route) delete w.route.votes[id]
    this.info.expected.delete(id)
    w.drops = w.drops.filter(d => d.owner !== id)
   } else {
    w.offline.push({ slot: p.slot, role: p.role, seconds: Math.ceil((link.until - now) / 1000) })
   }
  }
 }

 private ensureLoop() {
  if (this.tickTimer !== undefined) return
  this.tickTimer = setInterval(() => this.tick(), 1000 / 30)
 }

 private stopLoopIfIdle() {
  if (this.conns.size > 0) return
  if (this.tickTimer !== undefined) {
   clearInterval(this.tickTimer)
   this.tickTimer = undefined
  }
  this.ctx.waitUntil(this.syncAlarm())
 }

 private async syncAlarm() {
  const candidates: number[] = []
  const pendingCount = this.ctx.storage.sql.exec<{ c: number }>('SELECT COUNT(*) AS c FROM pending_results').one().c
  if (Number(pendingCount) > 0) candidates.push(Date.now() + social.retry)
  if (this.w && this.conns.size === 0) {
   for (const link of this.team.values()) {
    if (!link.connection && !link.paused && link.until > 0) candidates.push(link.until + 150)
   }
  }
  if (candidates.length > 0) {
   await this.ctx.storage.setAlarm(Math.max(Date.now() + 200, Math.min(...candidates)))
  }
 }

 async alarm(): Promise<void> {
  await this.serial(async () => {
   await this.flushPendingResults()
   if (this.conns.size === 0) {
    if (!this.w) {
     const head = this.ctx.storage.sql.exec<{ room: string }>('SELECT room FROM room_snapshot WHERE id = 1').toArray()
     if (head.length) {
      this.roomName = String(head[0].room)
      try {
       const prior = this.loadSnapshot(this.roomName)
       if (prior) {
        this.w = prior.w
        this.team = prior.team
       }
      } catch {}
     }
    }
    if (this.w && this.roomName) {
     // Only expire seats that had an explicit disconnect deadline (not a 24h coordinated pause)
     let changed = false
     const now = Date.now()
     for (const [id, link] of [...this.team.entries()]) {
      if (!link.connection && !link.paused && link.until > 0 && link.until <= now) {
       this.enqueueFinish(this.roomName, this.w, id, 'left')
       delete parked(this.w)[id]
       this.team.delete(id)
       if (this.w.route) delete this.w.route.votes[id]
       this.w.drops = this.w.drops.filter(d => d.owner !== id)
       changed = true
      }
     }
     if (changed) this.saveSnapshot(true)
     if (!this.team.size) this.w = undefined
    }
   }
   await this.syncAlarm()
  })
 }

 private autoSuspendIdle() {
  const w = this.w
  const room = this.roomName
  if (!w || !room) return
  for (const [id, p] of Object.entries(w.people)) {
   cancel(p)
   stopAid(w, id)
   p.ping = undefined
   if (w.route) delete w.route.votes[id]
   parked(w)[id] = p
   delete w.people[id]
   const prevLink = this.team.get(id)
   if (prevLink) {
    this.team.set(id, { ...prevLink, connection: '', paused: true, until: Date.now() + squad.reserveSeconds * 1000 })
   }
  }
  this.saveSnapshot(true)
  const sessions = [...this.conns.values()]
  this.conns.clear()
  this.bySocket.clear()
  this.w = undefined
  for (const sess of sessions) {
   if (sess.account) {
    this.ctx.waitUntil(this.hallStub().setFighting(sess.account.uid, room, false).catch(() => {}))
   }
   sendEvent(sess.ws, 'saveError', '长时间未操作，已自动保存进度并休眠，24 小时内可继续')
   sendEvent(sess.ws, 'suspended', true)
   serverDisconnect(sess.ws)
  }
  this.stopLoopIfIdle()
 }

 private tick() {
  const w = this.w
  const room = this.roomName
  if (!w || !room) {
   this.stopLoopIfIdle()
   return
  }
  if (this.conns.size > 0 && Date.now() - this.lastActivity >= IDLE_TIMEOUT_MS) {
   this.autoSuspendIdle()
   return
  }
  const before = this.team.size
  this.expire(w, room)
  if (this.team.size !== before) this.saveSnapshot(true)
  if (!this.team.size) {
   this.w = undefined
   this.stopLoopIfIdle()
   return
  }
  if (!Object.keys(w.people).length) {
   this.stopLoopIfIdle()
   return
  }
  const waiting = Math.max(0, Math.ceil((this.info.wait - Date.now()) / 1000))
  if (!waiting) {
   if (this.info.expected.size) {
    for (const id of this.info.expected) if (w.route) delete w.route.votes[id]
    this.info.expected.clear()
   }
   const ended = complete(w)
   w.step()
   if (!ended && complete(w)) {
    for (const id in combined(w)) this.enqueueFinish(room, w, id, w.stage === 'won' ? 'won' : 'lost')
   }
   this.saveSnapshot(false)
  }
  const entries = Object.entries(w.people)
  const routeKey = w.route ? JSON.stringify(w.route) : ''
  const terrainKey = w.terrain ? JSON.stringify(w.terrain) : ''
  for (const [id] of entries) {
   const connId = this.team.get(id)?.connection
   const sess = connId ? this.conns.get(connId) : undefined
   if (!sess) continue
   const people = Object.fromEntries(
    entries.map(([key, p]) => [
     key,
     key === id
      ? p
      : {
         ...p,
         receipt: '',
         stopResult: '',
         orders: [],
         locker: [],
         worn: [],
         gems: [],
         socketed: [],
         iceTimers: {},
         bag: [],
         stock: [],
         gifts: [],
         lastRune: -1,
         taken: -1,
         prize: -1,
         blessing: -1
        }
    ])
   )
   const routeSame = routeKey !== '' && sess.lastRouteKey === routeKey
   const terrainSame = terrainKey !== '' && sess.lastTerrainKey === terrainKey
   sess.lastRouteKey = routeKey
   sess.lastTerrainKey = terrainKey
   sendWorld(sess.ws, {
    ...w,
    route: routeSame ? '__same__' : w.route,
    terrain: terrainSame ? '__same__' : w.terrain,
    people,
    checkpoint: { saved: this.info.saved, error: this.info.error, waiting },
    drops: w.drops.filter(d => d.owner === id)
   })
  }
 }

 async fetch(request: Request): Promise<Response> {
  if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
   return new Response('Expected WebSocket', { status: 426 })
  }
  const url = new URL(request.url)
  let auth: Record<string, any> = {}
  try {
   const raw = url.searchParams.get('auth')
   if (raw) auth = JSON.parse(raw)
  } catch {}
  const connId = crypto.randomUUID()
  const room = String(url.searchParams.get('room') || auth.room || connId).slice(0, 32)

  const pair = new WebSocketPair()
  const client = pair[0]
  const server = pair[1]
  server.accept()

  let closedEarly = false
  const preQueue: string[] = []
  let readySession: ConnSession | undefined

  server.addEventListener('message', (ev) => {
   if (typeof ev.data !== 'string') return
   if (ev.data === 'ping') {
    try { server.send('pong') } catch {}
    return
   }
   if (!readySession) {
    if (preQueue.length < 32) preQueue.push(ev.data)
    return
   }
   this.handleMessage(readySession, ev.data)
  })

  server.addEventListener('close', (ev) => {
   closedEarly = true
   if (readySession) {
    if (ev.code === 4001) readySession.leftExplicitly = true
    this.handleClose(readySession)
   }
  })

  server.addEventListener('error', () => {
   closedEarly = true
   if (readySession) this.handleClose(readySession)
  })

  this.ctx.waitUntil(
   this.serial(async () => {
    if (closedEarly) return
    this.roomName = room
    if (!room.startsWith('@')) {
     sendEvent(server, 'saveError', '请先登录账号再开始游戏')
     serverDisconnect(server)
     return
    }
    const account = await this.hallStub().seat(String(auth.token || ''), room)
    if (!account) {
     sendEvent(server, 'saveError', '登录状态已失效或对局不存在，请重新登录')
     serverDisconnect(server)
     return
    }
    if (closedEarly) return
    Object.assign(auth, {
     role: account.job,
     campaign: account.mode === 'campaign',
     chapter: account.mode !== 'endless',
     seed: account.seed,
     branch: Number(account.branch || 0)
    })
    const ticket = account?.ticket || auth.ticket
    let old = this.w
    let restored = false
    let backup = false

    if (!old) {
     try {
      const prior = this.loadSnapshot(room)
      if (closedEarly) return
      if (prior) {
       old = prior.w
       this.team = prior.team
       restored = true
       backup = prior.backup
       this.info = {
        saved: prior.saved,
        stamp: '',
        error: false,
        wait: Date.now() + cfg.regroupMs,
        expected: new Set([...prior.team.keys()]),
        lastTry: 0
       }
      }
     } catch (e) {
      sendEvent(server, 'saveError', e instanceof Error ? e.message : '存档暂时无法读取，请稍后重试')
      serverDisconnect(server)
      return
     }
    }

    if (old) {
     this.expire(old, room)
     if (!this.team.size) {
      this.w = old
      this.saveSnapshot(true)
      this.w = undefined
      old = undefined
      restored = false
     } else if (restored && !account && ![...this.team.values()].some(l => l.ticket === ticket)) {
      this.w = old
      sendEvent(server, auth.continueOnly ? 'missingSave' : 'closed')
      serverDisconnect(server)
      return
     }
    }

    const w = old || new World()
    if (!old) {
     this.team = new Map<string, Link>()
     this.info = { saved: 0, stamp: '', error: false, wait: 0, expected: new Set(), lastTry: 0 }
    }

    const saved = [...this.team].find(([, v]) => v.ticket === ticket)
    if (!saved && account?.entered) {
     this.enqueueFinish(room, w, 'u' + account.uid, 'left')
     sendEvent(server, 'missingSave')
     serverDisconnect(server)
     return
    }
    if (!saved && auth.continueOnly) {
     sendEvent(server, 'missingSave')
     serverDisconnect(server)
     return
    }
    if (saved?.[1].connection && this.conns.has(saved[1].connection)) {
     sendEvent(server, 'occupied')
     serverDisconnect(server)
     return
    }
    const id = saved?.[0] || (account ? 'u' + account.uid : connId)
    if (!old && auth.chapter) {
     w.campaign = auth.campaign === true
     w.room = 1
     w.route = generate(cleanSeed(auth.seed) || crypto.randomUUID().slice(0, 10))
    }
    if (!saved && !account && w.ticks > 0) {
     sendEvent(server, 'closed')
     serverDisconnect(server)
     return
    }
    if (!saved && w.room && (w.room > 1 || w.stage !== 'fight')) {
     sendEvent(server, 'closed')
     serverDisconnect(server)
     return
    }
    if (!saved && this.team.size >= expedition.party) {
     sendEvent(server, 'full')
     serverDisconnect(server)
     return
    }
    if (closedEarly) return

    this.w = w
    if (saved) {
     w.people[id] = parked(w)[id]
     delete parked(w)[id]
    } else {
     const seat = Array.from({ length: expedition.party }, (_, i) => i).find(slot =>
      Object.values(combined(w)).every(p => p.slot !== slot)
     )!
     const role = roleOf(auth.role)
     w.people[id] = player(role, w.room ? pathOf(role, auth.branch) : -1, Number(account.level || 1))
     if (account.starterGear?.length) equipStarterGear(w.people[id], account.starterGear)
     if (!w.room) equip(w, w.people[id], auth.kit)
     w.people[id].envNext = w.ticks + envCfg.minWarning
     w.people[id].slot = seat
     w.people[id].x += [0, 52, -52, 104][seat]
    }

    const link: Link = {
     ticket: saved?.[1].ticket || account?.ticket || crypto.randomUUID(),
     connection: connId,
     until: 0
    }
    this.team.set(id, link)
    this.info.expected.delete(id)
    if (!this.info.expected.size && (!w.ticks ? this.info.wait <= Date.now() || restored : true)) {
     this.info.wait = 0
    }
    if (!old && !account && auth.party) {
     this.info.wait = Date.now() + social.guestWait
    }

    const session: ConnSession = {
     connId,
     ws: server,
     playerId: id,
     account,
     leftExplicitly: false,
     lastRouteKey: '',
     lastTerrainKey: '',
     lastAim: NaN
    }
    this.lastActivity = Date.now()
    this.conns.set(connId, session)
    this.bySocket.set(server, session)
    readySession = session

    const ok = this.saveSnapshot(true)
    if (account) {
     this.ctx.waitUntil(
      Promise.all([
       this.hallStub().setFighting(account.uid, room, true),
       ok ? this.hallStub().enter(account.uid, account.code) : Promise.resolve()
      ]).catch(e => console.error(JSON.stringify({ msg: '大厅入场同步失败', err: String(e) })))
     )
    }

    sendEvent(server, 'seat', { id, ticket: link.ticket, resumed: !!saved, restored, backup })
    this.ensureLoop()

    for (const queued of preQueue.splice(0)) {
     this.handleMessage(session, queued)
    }
   })
  )

  return new Response(null, { status: 101, webSocket: client })
 }

 private handleMessage(sess: ConnSession, raw: string) {
  if (raw.length > 65536) return
  let frame: unknown
  try { frame = JSON.parse(raw) } catch { return }
  if (!Array.isArray(frame) || typeof frame[0] !== 'string') return
  const event = frame[0]
  if (event === '__leave') {
   sess.leftExplicitly = true
   return
  }
  const args: any[] = Array.isArray(frame[1]) ? frame[1] : []
  const ackId = typeof frame[2] === 'number' ? frame[2] : undefined

  const w = this.w
  const id = sess.playerId
  const room = this.roomName
  if (!w || !w.people[id]) return
  if (event !== 'input') this.lastActivity = Date.now()

  if (event === 'suspend') {
   this.ctx.waitUntil(
    this.serial(async () => {
     if (!this.conns.has(sess.connId) || !this.w) return
     const world = this.w
     if (complete(world) || !world.people[id]) {
      sendEvent(sess.ws, 'saveError', '本局已结束')
      return
     }
     const p = world.people[id]
     const prevLink = this.team.get(id)!
     cancel(p)
     stopAid(world, id)
     p.ping = undefined
     const priorVote = world.route?.votes[id]
     if (world.route) delete world.route.votes[id]
     parked(world)[id] = p
     delete world.people[id]
     const last = !Object.keys(world.people).length
     this.team.set(id, {
      ...prevLink,
      connection: '',
      paused: true,
      until: Date.now() + squad.reserveSeconds * 1000
     })
     if (!this.saveSnapshot(true)) {
      if (!this.conns.has(sess.connId)) return
      this.team.set(id, prevLink)
      delete parked(world)[id]
      world.people[id] = p
      if (world.route && priorVote !== undefined) world.route.votes[id] = priorVote
      sendEvent(sess.ws, 'saveError', '未能写入存档，仍在本局，请稍后重试')
      return
     }
     this.conns.delete(sess.connId)
     this.bySocket.delete(sess.ws)
     if (sess.account) {
      this.ctx.waitUntil(this.hallStub().setFighting(sess.account.uid, room, false).catch(() => {}))
     }
     if (last) this.w = undefined
     sendEvent(sess.ws, 'suspended', last)
     serverDisconnect(sess.ws)
     this.stopLoopIfIdle()
    })
   )
   return
  }

  switch (event) {
   case 'rescue':
    rescue(w, w.people[id], args[0] === true)
    break
   case 'signal':
    signal(w, w.people[id], args[0])
    break
   case 'interact':
    resetAid(w.people[id])
    if (interact(w, id, args[0])) this.saveSnapshot(true)
    break
   case 'vote':
    if (vote(w, id, args[0], args[1])) this.saveSnapshot(true)
    break
   case 'visit':
    if (visit(w, w.people[id], args[0], args[1])) this.saveSnapshot(true)
    break
   case 'gear': {
    const ok = args[0] === w.room && change(w, w.people[id], args[1], args[2], args[3])
    if (ok) this.saveSnapshot(true)
    if (ackId !== undefined) sendAck(sess.ws, ackId, ok)
    break
   }
   case 'trade':
    if (trade(w, w.people[id], args[0], args[1], args[2], args[3])) this.saveSnapshot(true)
    break
   case 'equip': {
    const ok = equip(w, w.people[id], args[0])
    if (ok) this.saveSnapshot(true)
    if (ackId !== undefined) sendAck(sess.ws, ackId, ok)
    break
   }
   case 'spell':
    if (requestSpell(w, w.people[id], args[0])) resetAid(w.people[id])
    break
   case 'choice':
    reward(w, w.people[id], args[0], args[1])
    this.saveSnapshot(false)
    break
   case 'skill':
    if (queueQ(w, w.people[id])) resetAid(w.people[id])
    break
   case 'castSkill':
    if (castSkill(w, w.people[id], id, Number(args[0]), Number(args[1]), Number(args[2]), Number(args[3]))) {
     resetAid(w.people[id])
    }
    break
   case 'cancel':
    cancel(w.people[id])
    break
   case 'role':
    if (!sess.account && !w.room && Object.values(w.people).every(p => !p.hp)) {
     w.people[id].role = roleOf(args[0])
    }
    break
   case 'input': {
    const i = args[0]
    if (w.stage !== 'fight' || !i || ![i.x, i.y, i.a].every(Number.isFinite)) break
    if (i.x || i.y || i.cast || i.roll || !Number.isFinite(sess.lastAim) || Math.abs(i.a - sess.lastAim) > 0.02) {
     this.lastActivity = Date.now()
     sess.lastAim = i.a
    }
    const p = w.people[id]
    const b = Number.isInteger(i.b) && i.b >= 0 && i.b < jobs[p.role].attacks.length ? i.b : 0
    if (!p.hp) break
    if (i.cast || i.roll || i.x || i.y) resetAid(p)
    if (i.cast && !p.input.cast) p.tap = { a: i.a, b, t: feel.tap }
    p.input = {
     x: Math.max(-1, Math.min(i.x, 1)),
     y: Math.max(-1, Math.min(i.y, 1)),
     a: i.a,
     walk: !!i.walk,
     cast: !!i.cast,
     roll: p.input.roll || !!i.roll,
     b
    }
    break
   }
   case 'restart':
    if (!sess.account && !w.room && Object.values(w.people).every(p => !p.hp)) {
     for (const key in parked(w)) {
      delete parked(w)[key]
      this.team.delete(key)
     }
     Object.assign(w, {
      magic: magic(),
      ticks: 0,
      nextWave: 0,
      mobs: [],
      shots: [],
      fx: [],
      fires: [],
      fields: [],
      delayed: [],
      drops: [],
      danger: []
     })
     for (const pid in w.people) {
      const { slot, role } = w.people[pid]
      w.people[pid] = { ...player(role), slot, x: 900 + [0, 52, -52, 104][slot] }
     }
     equip(w, w.people[id], args[0])
     this.saveSnapshot(true)
    }
    break
  }
 }

 private handleClose(sess: ConnSession) {
  if (!this.conns.has(sess.connId)) return
  this.conns.delete(sess.connId)
  this.bySocket.delete(sess.ws)
  if (sess.account && this.roomName) {
   this.ctx.waitUntil(this.hallStub().setFighting(sess.account.uid, this.roomName, false).catch(() => {}))
  }

  this.ctx.waitUntil(
   this.serial(async () => {
    const w = this.w
    const id = sess.playerId
    if (!w) {
     this.stopLoopIfIdle()
     return
    }
    const p = w.people[id]
    if (!p) {
     this.stopLoopIfIdle()
     return
    }
    cancel(p)
    stopAid(w, id)
    p.ping = undefined
    const link = this.team.get(id)
    if (sess.leftExplicitly) {
     this.enqueueFinish(this.roomName, w, id, 'left')
     this.team.delete(id)
    } else if (link) {
     parked(w)[id] = p
     link.connection = ''
     // For solo runs, preserve progress as paused (24h) even on accidental tab close.
     link.paused = this.team.size === 1
     link.until = Date.now() + squad.reserveSeconds * 1000
    }
    delete w.people[id]
    if (w.route) delete w.route.votes[id]
    this.saveSnapshot(true)
    if (!this.team.size) this.w = undefined
    this.stopLoopIfIdle()
   })
  )
 }
}
