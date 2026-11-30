"use client"

import { useEffect, useState } from "react"

import { api, formatTime } from "@/lib/client"
import { PageHeader } from "./parts"

type Overview = { mailboxes: number; domains: number; users: number; queries: number; recent: { at: string; actor_name: string | null; action: string; target: string | null }[] }

export function OverviewPage() {
  const [data, setData] = useState<Overview>()
  useEffect(() => { void api<Overview>("/api/overview").then(setData) }, [])
  const cards = data ? [["微软邮箱", data.mailboxes], ["域名", data.domains], ["用户", data.users], ["近 24 小时查询", data.queries]] : []
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="总览" description="账号、域名和查询都在这里看一眼。邮件正文不会留在数据库里。" />
      <div className="grid gap-3 sm:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={String(label)} className="rounded-xl border bg-card px-4 py-5">
            <div className="text-sm text-muted-foreground">{label}</div>
            <div className="mt-2 text-2xl font-semibold tracking-tight">{value}</div>
          </div>
        ))}
      </div>
      <section className="rounded-xl border bg-card">
        <h2 className="border-b px-4 py-3 text-sm font-medium">最近审计</h2>
        <div className="divide-y">
          {(data?.recent ?? []).map((item, index) => (
            <div key={`${item.at}-${index}`} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
              <span>{item.actor_name || "—"} · {item.action}</span>
              <span className="text-muted-foreground">{formatTime(item.at)}</span>
            </div>
          ))}
          {data && data.recent.length === 0 && <p className="px-4 py-8 text-sm text-muted-foreground">还没有审计记录。</p>}
        </div>
      </section>
    </div>
  )
}