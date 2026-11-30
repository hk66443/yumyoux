import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json, readJson } from "@/server/http"
import { saveGithubRepo } from "@/server/update"

export async function PUT(request: Request) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const body = await readJson(request)
    const repo = await saveGithubRepo(actor, typeof body.repo === "string" ? body.repo : "")
    return json({ repo })
  } catch (error) {
    return fail(error)
  }
}
