import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json } from "@/server/http"
import { updateView } from "@/server/update"

export async function GET(request: Request) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const overwrite = new URL(request.url).searchParams.get("overwrite") === "1"
    return json(await updateView(overwrite))
  } catch (error) {
    return fail(error)
  }
}
