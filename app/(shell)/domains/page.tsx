import { DomainsPage } from "@/features/manage/domains-page"
import { adminOnly } from "@/server/page"

export default async function Page() {
  await adminOnly()
  return <DomainsPage />
}