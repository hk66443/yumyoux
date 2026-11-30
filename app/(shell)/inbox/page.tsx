import { InboxPage } from "@/features/inbox/inbox-page"
import { requirePageActor } from "@/server/guard"
import { redirect } from "next/navigation"

export default async function Page() {
  const actor = await requirePageActor()
  if (actor.role !== "admin") redirect("/")
  return <InboxPage />
}