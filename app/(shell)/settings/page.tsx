import { SettingsPage } from "@/features/manage/settings-page"
import { adminOnly } from "@/server/page"

export default async function Page() {
  await adminOnly()
  return <SettingsPage />
}