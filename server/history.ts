import { query } from "./db"
import type { Actor } from "./session"
import { getSettings } from "./settings"

export type HistoryItem = {
  id: string
  address: string
  domain: string
  prefix: string
  mode: "prefix" | "address"
  count: number
  at: string
}

function ownerKey(actor: Actor): string {
  return actor.userId ?? `session:${actor.sessionId}`
}

export async function purgeInboxHistory(hours: number): Promise<void> {
  const safe = Number.isInteger(hours) && hours > 0 ? hours : 24
  await query(`DELETE FROM inbox_history WHERE created_at < now() - ($1::int * interval '1 hour')`, [safe])
}

export async function rememberInbox(
  actor: Actor,
  input: { address: string; domain: string; prefix: string; mode: string; count: number }
): Promise<void> {
  if (input.count < 1) return
  const settings = await getSettings()
  await purgeInboxHistory(settings.history_keep_hours)
  const owner = ownerKey(actor)
  const mode = input.mode === "address" ? "address" : "prefix"
  await query(`DELETE FROM inbox_history WHERE owner_key = $1 AND lower(address) = lower($2)`, [owner, input.address])
  await query(
    `INSERT INTO inbox_history (id, owner_key, address, domain_name, prefix, mode, count) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [crypto.randomUUID(), owner, input.address, input.domain, input.prefix.trim(), mode, input.count]
  )
}

export async function listInboxHistory(actor: Actor): Promise<HistoryItem[]> {
  const settings = await getSettings()
  await purgeInboxHistory(settings.history_keep_hours)
  const rows = await query<{
    id: string
    address: string
    domain_name: string
    prefix: string
    mode: string
    count: number
    created_at: Date | string
  }>(
    `SELECT DISTINCT ON (lower(address)) id, address, domain_name, prefix, mode, count, created_at
     FROM inbox_history
     WHERE owner_key = $1 AND created_at >= now() - ($2::int * interval '1 hour')
     ORDER BY lower(address), created_at DESC`,
    [ownerKey(actor), settings.history_keep_hours]
  )
  return rows
    .map((row) => ({
      id: row.id,
      address: row.address,
      domain: row.domain_name,
      prefix: row.prefix,
      mode: row.mode === "address" ? ("address" as const) : ("prefix" as const),
      count: row.count,
      at: new Date(row.created_at).toISOString(),
    }))
    .sort((left, right) => Date.parse(right.at) - Date.parse(left.at))
}
