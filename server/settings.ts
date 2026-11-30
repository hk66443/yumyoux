import { createAdminBase } from "@/lib/admin-base"

import { one, query } from "./db"

export type Settings = {
  window_minutes: number
  message_limit: number
  guest_enabled: boolean
  guest_password_enc: string | null
  auth_lock_epoch: string
  admin_base: string
  history_keep_hours: number
  audit_keep_days: number
  query_keep_days: number
  server_log_hours: number
  site_name: string
  site_avatar: string
}

export async function getSettings(): Promise<Settings> {
  const row = await one<Settings>(
    `SELECT window_minutes, message_limit, guest_enabled, guest_password_enc, auth_lock_epoch::text, admin_base, history_keep_hours, audit_keep_days, query_keep_days, server_log_hours, site_name, site_avatar FROM app_settings WHERE id = 1`
  )
  if (!row) throw new Error("设置未初始化。")
  return row
}

export async function ensureAdminBase(): Promise<string> {
  const settings = await getSettings()
  if (settings.admin_base) return settings.admin_base
  const created = createAdminBase()
  await query(
    `UPDATE app_settings SET admin_base = $1, updated_at = now() WHERE id = 1 AND admin_base = ''`,
    [created]
  )
  const again = await getSettings()
  if (!again.admin_base) throw new Error("后台路径未初始化。")
  return again.admin_base
}

export async function guestDomainIds(): Promise<string[]> {
  const rows = await query<{ domain_id: string }>(`SELECT domain_id FROM guest_domains`)
  return rows.map((row) => row.domain_id)
}


export async function getBrand(): Promise<{ name: string; avatar: string }> {
  try {
    const settings = await getSettings()
    const name = settings.site_name?.trim() || "魔法少女"
    return { name, avatar: settings.site_avatar || "" }
  } catch {
    return { name: "魔法少女", avatar: "" }
  }
}
