import { allDomains, allMailboxes } from "@/server/admin"
import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json } from "@/server/http"

export async function GET() {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const [domains, mailboxes] = await Promise.all([allDomains(), allMailboxes()])
    return json({ domains, mailboxes })
  } catch (error) {
    return fail(error)
  }
}