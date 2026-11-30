import { listRules, saveRule } from "@/server/admin"
import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json, pageQuery, readJson, text } from "@/server/http"

export async function GET(request: Request) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const page = pageQuery(new URL(request.url))
    return json({ ...(await listRules(page.offset)), page: page.page, pageSize: page.pageSize })
  } catch (error) {
    return fail(error)
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const body = await readJson(request)
    return json(await saveRule(actor, { value: text(body.value, 200), enabled: body.enabled !== false }))
  } catch (error) {
    return fail(error)
  }
}