import { importMailboxes } from "@/server/admin"
import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json, readJson } from "@/server/http"
import { ApiError } from "@/server/http"

export async function POST(request: Request) {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const body = await readJson(request)
    if (typeof body.text !== "string") throw new ApiError(400, "BAD_REQUEST", "请粘贴导入内容。")
    return json(await importMailboxes(actor, body.text))
  } catch (error) {
    return fail(error)
  }
}