"use client"

import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { api } from "@/lib/client"
import { PageHeader } from "./parts"

const ROLE = { admin: "管理员", user: "用户", guest: "临时访问" }

export function AccountPage({ username, role }: { username: string; role: "admin" | "user" | "guest" }) {
  const router = useRouter()
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6">
      <PageHeader title="账号" description="当前登录身份。" />
      <section className="rounded-xl border bg-card p-5 text-sm">
        <p>用户名 {username}</p>
        <p className="mt-2 text-muted-foreground">角色 {ROLE[role]}</p>
        <Button className="mt-5" variant="outline" onClick={() => void api("/api/auth/logout", { method: "POST" }).then(() => router.replace("/sign-in"))}>退出登录</Button>
      </section>
    </div>
  )
}