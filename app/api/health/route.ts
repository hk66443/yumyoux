import { getPool } from "@/server/db"
import { json } from "@/server/http"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    await getPool().query("SELECT 1")
    return json({ ok: true, redis: "optional" })
  } catch {
    return json({ ok: false, code: "DATABASE", message: "数据库不可用。" }, 503)
  }
}
