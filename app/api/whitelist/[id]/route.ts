import { deleteRule, saveRule } from "@/server/admin"
import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json, readJson, text } from "@/server/http"

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const body = await readJson(request)
    return json(await saveRule(actor, { id: (await context.params).id, value: text(body.value, 200), enabled: body.enabled !== false }))
  } catch (error) {
    return fail(error)
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    await deleteRule(actor, (await context.params).id)
    return json({ ok: true })
  } catch (error) {
    return fail(error)
  }
}