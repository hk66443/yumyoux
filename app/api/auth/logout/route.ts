import { audit } from "@/server/audit"
import { json } from "@/server/http"
import { destroyCurrentSession } from "@/server/session"

export async function POST() {
  const actor = await destroyCurrentSession()
  if (actor) await audit({ actorId: actor.userId, actorName: actor.username, action: "auth.logout", target: actor.username })
  return json({ ok: true })
}