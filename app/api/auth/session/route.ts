import { json } from "@/server/http"
import { currentActor } from "@/server/session"

export async function GET() {
  const actor = await currentActor()
  if (!actor) return json({ actor: null }, 401)
  return json({ actor: { username: actor.username, role: actor.role, kind: actor.kind } })
}