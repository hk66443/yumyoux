import { MailboxesPage } from "@/features/manage/mailboxes-page"
import { adminOnly } from "@/server/page"

export default async function Page() {
  await adminOnly()
  return <MailboxesPage />
}