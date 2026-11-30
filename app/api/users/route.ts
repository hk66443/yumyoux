import { createUser, listUsers } from "@/server/admin"
import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json, pageQuery, readJson, text } from "@/server/http"

export async function GET(request: Request) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const url = new URL(request.url)
    const page = pageQuery(url)
    return json({ ...(await listUsers(url.searchParams.get("search")?.trim() ?? "", page.offset)), page: page.page, pageSize: page.pageSize })
  } catch (error) {
    return fail(error)
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const body = await readJson(request)
    const domainIds = Array.isArray(body.domainIds) ? body.domainIds.filter((item): item is string => typeof item === "string") : []
    return json(await createUser(actor, { random: body.random === true, username: text(body.username, 32), password: typeof body.password === "string" ? body.password : "", role: text(body.role, 16), domainIds }))
  } catch (error) {
    return fail(error)
  }
}