import { ChronicleShell } from "@/features/shell/chronicle-shell"
import { requirePageActor } from "@/server/guard"
import { ensureAdminBase } from "@/server/settings"

export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const actor = await requirePageActor()
  const adminBase = actor.role === "admin" ? await ensureAdminBase() : null
  return (
    <ChronicleShell actor={{ username: actor.username, role: actor.role }} adminBase={adminBase}>
      {children}
    </ChronicleShell>
  )
}