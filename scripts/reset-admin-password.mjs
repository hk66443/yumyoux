import { randomUUID } from "node:crypto"
import pg from "pg"
import bcrypt from "bcryptjs"
import Redis from "ioredis"

const passwordFlag = process.argv.indexOf("--password")
const password = passwordFlag >= 0 ? process.argv[passwordFlag + 1] : "admin"
if (!password || password.startsWith("--")) {
  console.error("密码不能为空。")
  process.exit(1)
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
let reset = false

try {
  const hash = await bcrypt.hash(password, 10)
  const existing = await pool.query("SELECT id FROM users WHERE username = 'admin'")
  let userId = existing.rows[0]?.id
  if (userId) {
    await pool.query(
      "UPDATE users SET password_hash = $2, role = 'admin', status = 'active', updated_at = now() WHERE id = $1",
      [userId, hash]
    )
  } else {
    userId = randomUUID()
    await pool.query(
      "INSERT INTO users (id, username, password_hash, role, status) VALUES ($1, 'admin', $2, 'admin', 'active')",
      [userId, hash]
    )
  }
  await pool.query("DELETE FROM sessions WHERE user_id = $1", [userId])
  await pool.query("UPDATE app_settings SET auth_lock_epoch = auth_lock_epoch + 1, updated_at = now() WHERE id = 1")
  await pool.query(
    "INSERT INTO audit_logs (actor_name, action, target, detail) VALUES ('system', 'user.password_reset', 'admin', $1::jsonb)",
    [JSON.stringify({ username: "admin", passwordChanged: true })]
  )
  reset = true
  console.log("管理员 admin 的密码已重置。")
} catch (error) {
  console.error(error instanceof Error ? error.message : "重置失败。")
  process.exitCode = 1
} finally {
  await pool.end()
}

if (reset && process.env.REDIS_URL) {
  let redis
  try {
    redis = new Redis(process.env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    })
    redis.on("error", () => {})
    await redis.del("auth:fail:user:admin", "auth:lock:user:admin")
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Redis 清理失败。")
  } finally {
    redis?.disconnect()
  }
}
