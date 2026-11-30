import type { Metadata } from "next"

import { ErrorScreen } from "../error-screen"

export const metadata: Metadata = { title: "请先登录" }

export default function Page() {
  return (
    <ErrorScreen
      code="401"
      title="请先登录"
      description="登录状态已经结束，或还没有登录。"
      secondary={{ label: "登录", href: "/sign-in" }}
    />
  )
}
