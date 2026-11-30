import { deleteMailbox, updateMailbox } from "@/server/admin"
import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json, readJson, text } from "@/server/http"

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const body = await readJson(request)
    const { id } = await context.params
    return json(await updateMailbox(actor, id, { password: text(body.password, 200), clientId: text(body.clientId, 200), refreshToken: text(body.refreshToken, 8000), note: text(body.note, 200) }))
  } catch (error) {
    return fail(error)
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const { id } = await context.params
    await deleteMailbox(actor, id)
    return json({ ok: true })
  } catch (error) {
    return fail(error)
  }
}