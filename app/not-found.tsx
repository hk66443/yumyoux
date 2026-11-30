import type { Metadata } from "next"

import { ErrorScreen } from "./errors/error-screen"

export const metadata: Metadata = { title: "页面不存在" }

export default function NotFound() {
  return (
    <ErrorScreen
      code="404"
      title="页面不存在"
      description="没有找到这个页面。链接可能写错了，或者页面已经移走。"
      secondary={{ label: "去登录", href: "/sign-in" }}
    />
  )
}
