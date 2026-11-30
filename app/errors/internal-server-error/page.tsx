import type { Metadata } from "next"

import { ErrorScreen } from "../error-screen"

export const metadata: Metadata = { title: "出错了" }

export default function Page() {
  return (
    <ErrorScreen
      code="500"
      title="出错了"
      description="页面没有加载出来。请稍后再试。"
    />
  )
}
