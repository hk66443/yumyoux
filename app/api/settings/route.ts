import { readSettings, updateSettings } from "@/server/admin"
import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json, readJson } from "@/server/http"

export async function GET() {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    return json(await readSettings())
  } catch (error) {
    return fail(error)
  }
}

export async function PUT(request: Request) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const body = await readJson(request)
    const guestDomainIds = Array.isArray(body.guestDomainIds) ? body.guestDomainIds.filter((item): item is string => typeof item === "string") : []
    await updateSettings(actor, {
      windowMinutes: Number(body.windowMinutes),
      messageLimit: Number(body.messageLimit),
      guestEnabled: body.guestEnabled === true,
      guestPassword: typeof body.guestPassword === "string" ? body.guestPassword : "",
      guestDomainIds,
      adminBase: typeof body.adminBase === "string" ? body.adminBase : "",
      historyKeepHours: Number(body.historyKeepHours),
      auditKeepDays: Number(body.auditKeepDays),
      queryKeepDays: Number(body.queryKeepDays),
      serverLogHours: Number(body.serverLogHours),
      siteName: typeof body.siteName === "string" ? body.siteName : "",
      siteAvatar: typeof body.siteAvatar === "string" ? body.siteAvatar : "",
    })
    return json(await readSettings())
  } catch (error) {
    return fail(error)
  }
}
