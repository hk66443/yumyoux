import { deleteDomain, saveDomain } from "@/server/admin"
import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json, readJson, text } from "@/server/http"

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const body = await readJson(request)
    const { id } = await context.params
    return json(await saveDomain(actor, { id, name: text(body.name, 253), mailboxId: text(body.mailboxId, 64), enabled: body.enabled !== false }))
  } catch (error) {
    return fail(error)
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    await deleteDomain(actor, (await context.params).id)
    return json({ ok: true })
  } catch (error) {
    return fail(error)
  }
}