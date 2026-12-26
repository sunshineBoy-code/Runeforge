import type { Summary } from '../records.ts'
import type { Item } from '../gear.ts'
import type { RoomDO } from './room-do.ts'
import type { HallDO } from './hall-do.ts'

export interface AccountSeat {
 uid: number
 cid: number
 code: string
 ready: number
 ticket: string
 entered: number
 host: number
 started: number
 seed: string
 title: string | null
 mode: string | null
 job: string
 name: string
 branch?: number
 solo?: number
 level?: number
 starterGear?: Item[]
}

export interface PendingResult {
 id: string
 uid: number
 code: string
 result: string
 kills: number
 seconds: number
 detail: Summary | null
 extractedItems?: Item[]
 ended: number
}

export interface Env {
 ASSETS: Fetcher
 DB: D1Database
 ROOM_DO: DurableObjectNamespace<RoomDO>
 HALL_DO: DurableObjectNamespace<HallDO>
}
