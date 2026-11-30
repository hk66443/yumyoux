import { randomBytes } from "node:crypto"
import pg from "pg"

function createAdminBase() {
  let out = ""
  while (out.length < 24) out += randomBytes(24).toString("base64url").toLowerCase().replace(/[^a-z0-9]/g, "")
  return out.slice(0, 24)
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
try {
  const adminBase = createAdminBase()
  const updated = await pool.query("UPDATE app_settings SET admin_base = $1, updated_at = now() WHERE id = 1", [adminBase])
  if (!updated.rowCount) throw new Error("还没有设置记录，请先启动一次应用。")
  await pool.query(
    "INSERT INTO audit_logs (actor_name, action, target, detail) VALUES ('system', 'user.admin_path_reset', 'admin', '{}'::jsonb)"
  )
  console.log(`管理员后台路径已重置：/${adminBase}`)
} catch (error) {
  console.error(error instanceof Error ? error.message : "重置失败。")
  process.exitCode = 1
} finally {
  await pool.end()
}
