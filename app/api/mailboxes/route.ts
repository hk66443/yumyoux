import { createMailbox, listMailboxes } from "@/server/admin"
import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json, pageQuery, readJson, text } from "@/server/http"

export async function GET(request: Request) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const url = new URL(request.url)
    const page = pageQuery(url)
    const result = await listMailboxes(url.searchParams.get("search")?.trim() ?? "", url.searchParams.get("status")?.trim() ?? "", page.offset)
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
    return json(await createMailbox(actor, { email: text(body.email, 320), password: text(body.password, 200), clientId: text(body.clientId, 200), refreshToken: text(body.refreshToken, 8000), note: text(body.note, 200) }))
  } catch (error) {
    return fail(error)
  }
}