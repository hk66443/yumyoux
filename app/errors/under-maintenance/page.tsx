import type { Metadata } from "next"
import { WrenchIcon } from "lucide-react"

import { ErrorScreen } from "../error-screen"

export const metadata: Metadata = { title: "正在维护" }

export default function Page() {
  return (
    <ErrorScreen
      code={<WrenchIcon className="size-14" aria-hidden />}
      title="正在维护"
      description="接码正在维护，马上就会恢复。已保存的数据不会丢失。"
    />
  )
}
