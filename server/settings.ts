import { one, query } from "./db"

export type Settings = {
  window_minutes: number
  message_limit: number
  guest_enabled: boolean
  guest_password_enc: string | null
  auth_lock_epoch: string
}

export async function getSettings(): Promise<Settings> {
  const row = await one<Settings>(
    `SELECT window_minutes, message_limit, guest_enabled, guest_password_enc, auth_lock_epoch::text FROM app_settings WHERE id = 1`
  )
  if (!row) throw new Error("设置未初始化。")
  return row
}

export async function guestDomainIds(): Promise<string[]> {
  const rows = await query<{ domain_id: string }>(`SELECT domain_id FROM guest_domains`)
  return rows.map((row) => row.domain_id)
}