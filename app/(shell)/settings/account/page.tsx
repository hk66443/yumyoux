import { AccountPage } from "@/features/manage/account-page"
import { requirePageActor } from "@/server/guard"

export default async function Page() {
  const actor = await requirePageActor()
  return <AccountPage username={actor.username} role={actor.role} />
}