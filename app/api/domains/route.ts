import { listDomains, saveDomain } from "@/server/admin"
import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json, pageQuery, readJson, text } from "@/server/http"

export async function GET(request: Request) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const url = new URL(request.url)
    const page = pageQuery(url)
    const result = await listDomains(url.searchParams.get("search")?.trim() ?? "", page.offset)
    return json({ ...result, page: page.page, pageSize: page.pageSize })
  } catch (error) {
    return fail(error)
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const body = await readJson(request)
    return json(await saveDomain(actor, { name: text(body.name, 253), mailboxId: text(body.mailboxId, 64), enabled: body.enabled !== false }))
  } catch (error) {
    return fail(error)
  }
}