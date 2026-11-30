import { listInboxHistory } from "@/server/history"
import { inboxDomains, searchInbox } from "@/server/inbox"
import { requireApiActor } from "@/server/guard"
import { fail, json, readJson, text } from "@/server/http"
import { getSettings } from "@/server/settings"

export async function GET() {
  try {
    const actor = await requireApiActor()
    const settings = await getSettings()
    return json({
      domains: await inboxDomains(actor),
      windowMinutes: settings.window_minutes,
      messageLimit: settings.message_limit,
      historyKeepHours: settings.history_keep_hours,
      history: await listInboxHistory(actor),
    })
  } catch (error) {
    return fail(error)
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireApiActor()
    const body = await readJson(request)
    const result = await searchInbox(actor, {
      mode: text(body.mode, 16),
      prefix: text(body.prefix, 64),
      domain: text(body.domain, 253).toLowerCase(),
      address: text(body.address, 320),
    })
    const settings = await getSettings()
    return json({ ...result, historyKeepHours: settings.history_keep_hours, history: await listInboxHistory(actor) })
  } catch (error) {
    return fail(error)
  }
}
