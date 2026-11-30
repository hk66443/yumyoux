import { query } from "./db"
import { redactValue } from "./redact"

export async function audit(input: {
  actorId?: string | null
  actorName?: string | null
  action: string
  target?: string | null
  detail?: unknown
}): Promise<void> {
  await query(
    `INSERT INTO audit_logs (actor_id, actor_name, ip, action, target, detail)
     VALUES ($1, $2, NULL, $3, $4, $5::jsonb)`,
    [input.actorId ?? null, input.actorName ?? null, input.action, input.target ?? null, JSON.stringify(redactValue(input.detail ?? {}))]
  )
  await query(`DELETE FROM audit_logs WHERE at < now() - interval '180 days'`)
}

export async function recordQuery(input: {
  actorId?: string | null
  actorName: string
  address: string
  outcome: string
  count: number
}): Promise<void> {
  await query(
    `INSERT INTO query_logs (actor_id, actor_name, ip, address, outcome, count) VALUES ($1, $2, NULL, $3, $4, $5)`,
    [input.actorId ?? null, input.actorName, input.address, input.outcome, input.count]
  )
}