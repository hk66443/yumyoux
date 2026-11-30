import { readFileSync } from "node:fs"
import { join } from "node:path"

import { hashPassword } from "./passwords"
import { one, query, getPool } from "./db"
import { log } from "./log"
import { purgeRetention } from "./retention"
import { ensureAdminBase, getSettings } from "./settings"

export async function bootstrap(): Promise<void> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      await getPool().query("SELECT 1")
      break
    } catch (error) {
      if (attempt === 19) throw error
      await new Promise((resolve) => setTimeout(resolve, 1500))
    }
  }
  await getPool().query(readFileSync(join(process.cwd(), "server/schema.sql"), "utf8"))
  const admin = await one(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`)
  if (!admin) {
    await query(`INSERT INTO users (id, username, password_hash, role) VALUES ($1, 'admin', $2, 'admin')`, [crypto.randomUUID(), await hashPassword("admin")])
    log("INFO", "已创建初始管理员")
  }
  const adminBase = await ensureAdminBase()
  log("INFO", `后台路径 /${adminBase}`)
  const settings = await getSettings()
  await purgeRetention({ auditKeepDays: settings.audit_keep_days, queryKeepDays: settings.query_keep_days, historyKeepHours: settings.history_keep_hours })
  log("INFO", "服务已启动")
}
