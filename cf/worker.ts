import type { Env } from './env.ts'
import { RoomDO } from './room-do.ts'
import { HallDO } from './hall-do.ts'

export { RoomDO, HallDO }

function withSecurityHeaders(res: Response): Response {
 const headers = new Headers(res.headers)
 headers.set('X-Content-Type-Options', 'nosniff')
 headers.set('X-Frame-Options', 'SAMEORIGIN')
 headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
 headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
 return new Response(res.body, {
  status: res.status,
  statusText: res.statusText,
  headers
 })
}

function allowedOrigin(request: Request, url: URL): boolean {
 const origin = request.headers.get('Origin')
 if (!origin) return true
 try {
  return new URL(origin).origin === url.origin
 } catch {
  return false
 }
}

export default {
 async fetch(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)

  if (url.pathname === '/healthz') {
   return withSecurityHeaders(
    new Response('ready', {
     status: 200,
     headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Spell-Service': 'spell-assembly'
     }
    })
   )
  }

  if (url.pathname === '/ws/hall') {
   if (!allowedOrigin(request, url)) return new Response('Forbidden origin', { status: 403 })
   const stub = env.HALL_DO.getByName('global')
   return stub.fetch(request)
  }

  if (url.pathname === '/ws/room') {
   if (!allowedOrigin(request, url)) return new Response('Forbidden origin', { status: 403 })
   let room = (url.searchParams.get('room') || '').slice(0, 32)
   if (!room) {
    try {
     const raw = url.searchParams.get('auth')
     if (raw) room = String(JSON.parse(raw)?.room || '').slice(0, 32)
    } catch {}
   }
   room = room.replace(/[^@a-zA-Z0-9_-]/g, '')
   if (!room) room = crypto.randomUUID().slice(0, 8)
   const stub = env.ROOM_DO.getByName(room)
   return stub.fetch(request)
  }

  const assetRes = await env.ASSETS.fetch(request)
  return withSecurityHeaders(assetRes)
 }
} satisfies ExportedHandler<Env>
