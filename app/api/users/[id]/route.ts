import { updateUser } from "@/server/admin"
import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json, readJson, text } from "@/server/http"

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const body = await readJson(request)
    const domainIds = Array.isArray(body.domainIds) ? body.domainIds.filter((item): item is string => typeof item === "string") : undefined
    await updateUser(actor, (await context.params).id, {
      role: text(body.role, 16) || undefined,
      status: text(body.status, 16) || undefined,
      password: typeof body.password === "string" ? body.password : "",
      domainIds,
    })
    return json({ ok: true })
  } catch (error) {
    return fail(error)
  }
}