import { UsersPage } from "@/features/manage/users-page"
import { adminOnly } from "@/server/page"

export default async function Page() {
  await adminOnly()
  return <UsersPage />
}