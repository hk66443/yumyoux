import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json } from "@/server/http"
import { describeLevel } from "@/server/log-text"
import { recentLogs } from "@/server/log"
import { getSettings } from "@/server/settings"

export async function GET() {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const settings = await getSettings()
    const rows = recentLogs(settings.server_log_hours * 60 * 60 * 1000).map((row) => ({ ...row, levelLabel: describeLevel(row.level) }))
    return json({ rows })
  } catch (error) {
    return fail(error)
  }
}
