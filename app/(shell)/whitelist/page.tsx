import { WhitelistPage } from "@/features/manage/whitelist-page"
import { adminOnly } from "@/server/page"

export default async function Page() {
  await adminOnly()
  return <WhitelistPage />
}