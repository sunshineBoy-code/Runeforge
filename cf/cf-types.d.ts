// Minimal accurate Cloudflare Workers runtime declarations for strict type-checking in cf/
declare module 'cloudflare:workers' {
 export abstract class DurableObject<Env = unknown> {
  protected ctx: DurableObjectState
  protected env: Env
  constructor(ctx: DurableObjectState, env: Env)
  fetch?(request: Request): Response | Promise<Response>
  alarm?(): void | Promise<void>
  webSocketMessage?(ws: WebSocket, message: string | ArrayBuffer): void | Promise<void>
  webSocketClose?(ws: WebSocket, code: number, reason: string, wasClean: boolean): void | Promise<void>
  webSocketError?(ws: WebSocket, error: unknown): void | Promise<void>
 }
}

interface SqlStorageCursor<T extends Record<string, unknown> = Record<string, unknown>> extends Iterable<T> {
 toArray(): T[]
 one(): T
 readonly rowsRead: number
 readonly rowsWritten: number
}

interface SqlStorage {
 exec<T extends Record<string, unknown> = Record<string, unknown>>(query: string, ...bindings: unknown[]): SqlStorageCursor<T>
}

interface DurableObjectStorage {
 readonly sql: SqlStorage
 setAlarm(scheduledTime: number | Date): Promise<void>
 getAlarm(): Promise<number | null>
 deleteAlarm(): Promise<void>
}

interface WebSocketRequestResponsePair {
 readonly request: string
 readonly response: string
}

declare const WebSocketRequestResponsePair: {
 new (request: string, response: string): WebSocketRequestResponsePair
}

interface DurableObjectState {
 readonly id: DurableObjectId
 readonly storage: DurableObjectStorage
 blockConcurrencyWhile<T>(callback: () => Promise<T>): Promise<T>
 waitUntil(promise: Promise<unknown>): void
 acceptWebSocket(ws: WebSocket, tags?: string[]): void
 getWebSockets(tag?: string): WebSocket[]
 setWebSocketAutoResponse(maybeReqResp?: WebSocketRequestResponsePair): void
}

interface DurableObjectId {
 toString(): string
 equals(other: DurableObjectId): boolean
 readonly name?: string
}

type RpcStub<T> = {
 [K in keyof T]: T[K] extends (...args: infer A) => infer R
  ? (...args: A) => Promise<Awaited<R>>
  : never
} & {
 fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>
}

interface DurableObjectNamespace<T = unknown> {
 idFromName(name: string): DurableObjectId
 idFromString(id: string): DurableObjectId
 newUniqueId(): DurableObjectId
 get(id: DurableObjectId): RpcStub<T>
 getByName(name: string): RpcStub<T>
}

interface D1Result<T = Record<string, unknown>> {
 results: T[]
 success: boolean
 meta: {
  duration: number
  changes: number
  last_row_id: number
  rows_read: number
  rows_written: number
 }
}

interface D1PreparedStatement {
 bind(...values: unknown[]): D1PreparedStatement
 first<T = Record<string, unknown>>(colName?: string): Promise<T | null>
 run<T = Record<string, unknown>>(): Promise<D1Result<T>>
 all<T = Record<string, unknown>>(): Promise<D1Result<T>>
}

interface D1Database {
 prepare(query: string): D1PreparedStatement
 batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>
 exec(query: string): Promise<{ count: number; duration: number }>
}

interface Fetcher {
 fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>
}

interface ExecutionContext {
 waitUntil(promise: Promise<unknown>): void
 passThroughOnException(): void
}

interface ExportedHandler<Env = unknown> {
 fetch?(request: Request, env: Env, ctx: ExecutionContext): Response | Promise<Response>
}

declare class WebSocketPair {
 0: WebSocket
 1: WebSocket
}

interface ResponseInit {
 webSocket?: WebSocket | null
}

interface WebSocket {
 accept(): void
 serializeAttachment(attachment: unknown): void
 deserializeAttachment(): unknown
}
