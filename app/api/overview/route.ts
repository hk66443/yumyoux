import { requireAdmin, requireApiActor } from "@/server/guard"
import { fail, json } from "@/server/http"
import { one, query } from "@/server/db"

export async function GET() {
  try {
    const actor = await requireApiActor()
    requireAdmin(actor)
    const [mailboxes, domains, users, queries] = await Promise.all([
      one<{ count: number }>(`SELECT count(*)::int AS count FROM mailboxes`),
      one<{ count: number }>(`SELECT count(*)::int AS count FROM domains`),
      one<{ count: number }>(`SELECT count(*)::int AS count FROM users`),
      one<{ count: number }>(`SELECT count(*)::int AS count FROM query_logs WHERE at > now() - interval '1 day'`),
    ])
    const recent = await query(`SELECT at, actor_name, action, target FROM audit_logs ORDER BY at DESC LIMIT 5`)
    return json({ mailboxes: mailboxes?.count ?? 0, domains: domains?.count ?? 0, users: users?.count ?? 0, queries: queries?.count ?? 0, recent })
  } catch (error) {
    return fail(error)
  }
}