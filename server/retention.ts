import { query } from "./db"

export async function purgeRetention(input: { auditKeepDays: number; queryKeepDays: number; historyKeepHours: number }): Promise<void> {
  await query(`DELETE FROM audit_logs WHERE at < now() - ($1::int * interval '1 day')`, [bounds(input.auditKeepDays, 180)])
  await query(`DELETE FROM query_logs WHERE at < now() - ($1::int * interval '1 day')`, [bounds(input.queryKeepDays, 30)])
  await query(`DELETE FROM inbox_history WHERE created_at < now() - ($1::int * interval '1 hour')`, [bounds(input.historyKeepHours, 24)])
}

function bounds(value: number, fallback: number): number {
  return Number.isInteger(value) && value > 0 ? value : fallback
}
