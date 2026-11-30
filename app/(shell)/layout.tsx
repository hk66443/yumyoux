import { ChronicleShell } from "@/features/shell/chronicle-shell"
import { requirePageActor } from "@/server/guard"

export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const actor = await requirePageActor()
  return <ChronicleShell actor={{ username: actor.username, role: actor.role }}>{children}</ChronicleShell>
}