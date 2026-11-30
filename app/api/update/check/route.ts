import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json } from "@/server/http"
import { checkGithub, updateView } from "@/server/update"

export async function POST() {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    await checkGithub(actor)
    return json(await updateView(false))
  } catch (error) {
    return fail(error)
  }
}
