import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json, readJson } from "@/server/http"
import { requestUpdate } from "@/server/update"

export async function POST(request: Request) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const body = await readJson(request)
    const status = await requestUpdate(actor, body.overwrite === true)
    return json({ status })
  } catch (error) {
    return fail(error)
  }
}
