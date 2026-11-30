import { InboxPage } from "@/features/inbox/inbox-page"
import { OverviewPage } from "@/features/manage/overview-page"
import { requirePageActor } from "@/server/guard"

export default async function Page() {
  const actor = await requirePageActor()
  if (actor.role === "admin") return <OverviewPage />
  return <InboxPage />
}