import { InboxPage } from "@/features/inbox/inbox-page"
import { requirePageActor } from "@/server/guard"

export default async function Page() {
  await requirePageActor()
  return <InboxPage />
}