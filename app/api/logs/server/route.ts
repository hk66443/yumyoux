import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json } from "@/server/http"
import { recentLogs } from "@/server/log"

export async function GET() {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    return json({ rows: recentLogs() })
  } catch (error) {
    return fail(error)
  }
}