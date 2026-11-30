import Redis from "ioredis"

import { redisUrl } from "./env"
import { warnRedisOnce } from "./log"

type Entry = { value: string; expires: number }
const memory = new Map<string, Entry>()

let client: Redis | null = null

function redis(): Redis | null {
  const url = redisUrl()
  if (!url) return null
  if (!client) {
    client = new Redis(url, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      lazyConnect: true,
      retryStrategy: (times) => (times > 20 ? null : Math.min(times * 200, 2000)),
    })
    client.on("error", () => {})
  }
  return client
}

function live(key: string): string | null {
  const entry = memory.get(key)
  if (!entry) return null
  if (entry.expires <= Date.now()) {
    memory.delete(key)
    return null
  }
  return entry.value
}

export async function cacheGet(key: string): Promise<string | null> {
  const store = redis()
  if (store) {
    try {
      return await store.get(key)
    } catch {
      warnRedisOnce()
    }
  }
  return live(key)
}

export async function cacheSet(key: string, value: string, seconds: number): Promise<void> {
  const store = redis()
  if (store) {
    try {
      await store.set(key, value, "EX", seconds)
      return
    } catch {
      warnRedisOnce()
    }
  }
  memory.set(key, { value, expires: Date.now() + seconds * 1000 })
}

export async function counterHit(key: string, seconds: number): Promise<number> {
  const store = redis()
  if (store) {
    try {
      const count = await store.incr(key)
      if (count === 1) {
        try {
          await store.expire(key, seconds)
        } catch {
          warnRedisOnce()
        }
      }
      return count
    } catch {
      warnRedisOnce()
    }
  }
  const existing = memory.get(key)
  const fresh = Boolean(existing && existing.expires > Date.now())
  const current = (fresh ? Number(existing?.value ?? "0") : 0) + 1
  memory.set(key, { value: String(current), expires: fresh && existing ? existing.expires : Date.now() + seconds * 1000 })
  return current
}

export async function cacheDelete(keys: string[]): Promise<void> {
  for (const key of keys) memory.delete(key)
  const store = redis()
  if (!store || keys.length === 0) return
  try {
    await store.del(...keys)
  } catch {
    warnRedisOnce()
  }
}

export async function readEpoch(): Promise<string | null> {
  return cacheGet("auth:epoch")
}

export async function writeEpoch(epoch: string): Promise<void> {
  await cacheSet("auth:epoch", epoch, 60 * 60 * 24 * 365)
}
export function clearAuthMemory(): void {
  for (const key of [...memory.keys()]) {
    if (key.startsWith("auth:")) memory.delete(key)
  }
}
