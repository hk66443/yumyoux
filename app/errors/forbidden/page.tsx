import type { Metadata } from "next"

import { ErrorScreen } from "../error-screen"

export const metadata: Metadata = { title: "没有权限" }

export default function Page() {
  return (
    <ErrorScreen
      code="403"
      title="没有权限"
      description="当前身份不能打开这个页面。"
      secondary={{ label: "换个账号", href: "/sign-in" }}
    />
  )
}
