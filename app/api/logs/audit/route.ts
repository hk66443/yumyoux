import { listAudit } from "@/server/admin"
import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json, pageQuery } from "@/server/http"

export async function GET(request: Request) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const page = pageQuery(new URL(request.url))
    return json({ ...(await listAudit(page.offset)), page: page.page, pageSize: page.pageSize })
  } catch (error) {
    return fail(error)
  }
}