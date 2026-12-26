// Lightweight native WebSocket client with a Socket.IO-compatible interface
// for Cloudflare Workers + Durable Objects (/ws/room and /ws/hall).

export interface SocketOptions {
 auth?: Record<string, any>
 autoConnect?: boolean
 reconnection?: boolean
 reconnectionAttempts?: number
 reconnectionDelay?: number
 reconnectionDelayMax?: number
 randomizationFactor?: number
 timeout?: number
}

type Handler = (...args: any[]) => void

class Emitter {
 private listeners = new Map<string, Handler[]>()
 on(event: string, fn: Handler) {
  const list = this.listeners.get(event) || []
  list.push(fn)
  this.listeners.set(event, list)
  return this
 }
 emitLocal(event: string, ...args: any[]) {
  const list = this.listeners.get(event)
  if (!list) return
  for (const fn of [...list]) fn(...args)
 }
}

export class GameSocket {
 auth: Record<string, any>
 connected = false
 active = false
 io = new Emitter()

 private namespace: string
 private opts: Required<Omit<SocketOptions, 'auth'>>
 private events = new Emitter()
 private ws: WebSocket | null = null
 private attempts = 0
 private reconnectTimer: number | undefined
 private handshakeTimer: number | undefined
 private pingTimer: number | undefined
 private seq = 0
 private acks = new Map<number, { fn: Handler; withErr: boolean; timer?: number }>()
 private serverClosed = false
 private manualClose = false

 constructor(namespace: string, options: SocketOptions = {}) {
  this.namespace = namespace
  this.auth = options.auth ? { ...options.auth } : {}
  this.opts = {
   autoConnect: options.autoConnect ?? true,
   reconnection: options.reconnection ?? true,
   reconnectionAttempts: options.reconnectionAttempts ?? 10,
   reconnectionDelay: options.reconnectionDelay ?? 1000,
   reconnectionDelayMax: options.reconnectionDelayMax ?? 5000,
   randomizationFactor: options.randomizationFactor ?? 0.3,
   timeout: options.timeout ?? 10000
  }
  if (this.opts.autoConnect) this.connect()
 }

 on(event: string, fn: Handler) {
  this.events.on(event, fn)
  return this
 }

 connect() {
  this.clearTimers()
  if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
   return this
  }
  this.manualClose = false
  this.serverClosed = false
  this.active = true
  this.openSocket()
  return this
 }

 disconnect() {
  this.manualClose = true
  this.active = false
  this.clearTimers()
  this.failPendingAcks()
  const current = this.ws
  this.ws = null
  const wasConnected = this.connected
  this.connected = false
  if (current) {
   try {
    if (current.readyState === WebSocket.OPEN) {
     current.send(JSON.stringify(['__leave']))
    }
    current.close(4001, 'io client disconnect')
   } catch {}
  }
  if (wasConnected) this.events.emitLocal('disconnect', 'io client disconnect')
  return this
 }

 emit(event: string, ...args: any[]) {
  let ackFn: Handler | undefined
  if (args.length > 0 && typeof args[args.length - 1] === 'function') {
   ackFn = args.pop() as Handler
  }
  this.sendFrame(event, args, ackFn, false, 0)
  return this
 }

 timeout(ms: number) {
  return {
   emit: (event: string, ...args: any[]) => {
    let ackFn: Handler | undefined
    if (args.length > 0 && typeof args[args.length - 1] === 'function') {
     ackFn = args.pop() as Handler
    }
    this.sendFrame(event, args, ackFn, true, ms)
    return this
   }
  }
 }

 private sendFrame(event: string, args: any[], ackFn: Handler | undefined, withErr: boolean, timeoutMs: number) {
  if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
   if (ackFn && withErr) setTimeout(() => ackFn(new Error('disconnected')), 0)
   return
  }
  let ackId: number | undefined
  if (ackFn) {
   ackId = ++this.seq
   const entry: { fn: Handler; withErr: boolean; timer?: number } = { fn: ackFn, withErr }
   if (timeoutMs > 0) {
    entry.timer = window.setTimeout(() => {
     if (this.acks.delete(ackId!)) ackFn(new Error('timeout'))
    }, timeoutMs)
   }
   this.acks.set(ackId, entry)
  }
  const frame = ackId !== undefined ? [event, args, ackId] : [event, args]
  try {
   this.ws.send(JSON.stringify(frame))
  } catch {
   if (ackId !== undefined) {
    const entry = this.acks.get(ackId)
    if (entry?.timer) clearTimeout(entry.timer)
    this.acks.delete(ackId)
    if (withErr && ackFn) ackFn(new Error('send failed'))
   }
  }
 }

 private openSocket() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
  const endpoint = this.namespace === '/hall' ? '/ws/hall' : '/ws/room'
  const url = new URL(endpoint, proto + '//' + location.host)
  if (this.namespace !== '/hall') {
   const room = String(this.auth?.room || '').slice(0, 32)
   if (room) url.searchParams.set('room', room)
   url.searchParams.set('auth', JSON.stringify(this.auth || {}))
  }

  let socket: WebSocket
  try {
   socket = new WebSocket(url.toString())
  } catch (e) {
   this.handleConnectFailure(e instanceof Error ? e : new Error('WebSocket error'))
   return
  }
  this.ws = socket

  this.handshakeTimer = window.setTimeout(() => {
   if (this.ws === socket && socket.readyState !== WebSocket.OPEN) {
    try { socket.close() } catch {}
    this.handleConnectFailure(new Error('timeout'))
   }
  }, this.opts.timeout)

  socket.onopen = () => {
   if (this.ws !== socket) return
   if (this.handshakeTimer) { clearTimeout(this.handshakeTimer); this.handshakeTimer = undefined }
   this.connected = true
   this.attempts = 0
   this.startHeartbeat()
   this.events.emitLocal('connect')
  }

  socket.onmessage = (ev) => {
   if (this.ws !== socket || typeof ev.data !== 'string') return
   if (ev.data === 'pong') return
   let parsed: any
   try { parsed = JSON.parse(ev.data) } catch { return }
   if (!Array.isArray(parsed) || typeof parsed[0] !== 'string') return
   const [type, payload] = parsed
   if (type === '__ack') {
    const id = Number(payload)
    const entry = this.acks.get(id)
    if (!entry) return
    if (entry.timer) clearTimeout(entry.timer)
    this.acks.delete(id)
    const resultArgs = Array.isArray(parsed[2]) ? parsed[2] : [parsed[2]]
    if (entry.withErr) entry.fn(null, ...resultArgs)
    else entry.fn(...resultArgs)
    return
   }
   if (type === '__bye') {
    this.serverClosed = true
    this.active = false
    return
   }
   const args = Array.isArray(payload) ? payload : payload !== undefined ? [payload] : []
   this.events.emitLocal(type, ...args)
  }

  socket.onerror = () => {
   // Detailed handling happens in onclose
  }

  socket.onclose = (ev) => {
   if (this.ws !== socket) return
   this.ws = null
   if (this.handshakeTimer) { clearTimeout(this.handshakeTimer); this.handshakeTimer = undefined }
   if (this.pingTimer) { clearInterval(this.pingTimer); this.pingTimer = undefined }
   const wasConnected = this.connected
   this.connected = false
   this.failPendingAcks()

   if (this.manualClose) return

   if (this.serverClosed || ev.code === 4000) {
    this.active = false
    if (wasConnected) this.events.emitLocal('disconnect', 'io server disconnect')
    return
   }

   if (!wasConnected) {
    this.handleConnectFailure(new Error('websocket error'))
    return
   }

   const canRetry = this.opts.reconnection && this.attempts < this.opts.reconnectionAttempts
   this.active = canRetry
   this.events.emitLocal('disconnect', 'transport close')
   if (canRetry) this.scheduleReconnect()
   else this.io.emitLocal('reconnect_failed')
  }
 }

 private handleConnectFailure(err: Error) {
  const canRetry = !this.manualClose && !this.serverClosed && this.opts.reconnection && this.attempts < this.opts.reconnectionAttempts
  this.active = canRetry
  this.events.emitLocal('connect_error', err)
  if (canRetry) this.scheduleReconnect()
  else if (!this.manualClose && !this.serverClosed) this.io.emitLocal('reconnect_failed')
 }

 private scheduleReconnect() {
  if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
  this.attempts++
  const base = Math.min(this.opts.reconnectionDelayMax, this.opts.reconnectionDelay * Math.pow(1.5, this.attempts - 1))
  const jitter = 1 + (Math.random() * 2 - 1) * this.opts.randomizationFactor
  const delay = Math.max(250, Math.round(base * jitter))
  this.reconnectTimer = window.setTimeout(() => {
   if (this.manualClose || this.serverClosed) return
   this.io.emitLocal('reconnect_attempt', this.attempts)
   this.openSocket()
  }, delay)
 }

 private startHeartbeat() {
  if (this.pingTimer) clearInterval(this.pingTimer)
  // Keep Cloudflare edge WebSockets alive (auto-responded without waking hibernated HallDO)
  this.pingTimer = window.setInterval(() => {
   if (this.ws && this.ws.readyState === WebSocket.OPEN) {
    try { this.ws.send('ping') } catch {}
   }
  }, 25000)
 }

 private failPendingAcks() {
  for (const [, entry] of this.acks) {
   if (entry.timer) clearTimeout(entry.timer)
   if (entry.withErr) {
    try { entry.fn(new Error('disconnected')) } catch {}
   }
  }
  this.acks.clear()
 }

 private clearTimers() {
  if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = undefined }
  if (this.handshakeTimer) { clearTimeout(this.handshakeTimer); this.handshakeTimer = undefined }
  if (this.pingTimer) { clearInterval(this.pingTimer); this.pingTimer = undefined }
 }
}

export function io(nsOrOpts?: string | SocketOptions, maybeOpts?: SocketOptions): GameSocket {
 if (typeof nsOrOpts === 'string') return new GameSocket(nsOrOpts, maybeOpts)
 return new GameSocket('/', nsOrOpts)
}
