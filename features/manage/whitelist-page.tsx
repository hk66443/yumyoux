"use client"

import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"
import { api, ClientError } from "@/lib/client"
import { PageHeader, Pager } from "./parts"

type Row = { id: string; value: string; enabled: boolean }

export function WhitelistPage() {
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [value, setValue] = useState("")
  function load(next = page) { void api<{ rows: Row[]; total: number }>(`/api/whitelist?page=${next}`).then((result) => { setRows(result.rows); setTotal(result.total) }) }
  useEffect(() => { load(1) }, [])
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="发件人白名单" description="带 @ 时匹配完整地址，否则只精确匹配发件域名。白名单为空时，一封邮件都不会返回。" />
      <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); void api("/api/whitelist", { method: "POST", body: JSON.stringify({ value, enabled: true }) }).then(() => { setValue(""); load(1) }).catch((error) => toast.add({ type: "error", title: error instanceof ClientError ? error.message : "添加失败" })) }}>
        <Input value={value} onChange={(event) => setValue(event.target.value)} placeholder="mail.example.com 或 no-reply@mail.example.com" />
        <Button type="submit">添加</Button>
      </form>
      <div className="overflow-hidden rounded-xl border bg-card">
        {rows.map((row) => (
          <div key={row.id} className="flex items-center justify-between gap-4 border-b px-4 py-3 text-sm last:border-0">
            <span className="font-mono">{row.value}</span>
            <div className="flex items-center gap-3">
              <Switch checked={row.enabled} onCheckedChange={(enabled) => void api(`/api/whitelist/${row.id}`, { method: "PATCH", body: JSON.stringify({ value: row.value, enabled }) }).then(() => load())} />
              <Button variant="ghost" size="sm" onClick={() => void api(`/api/whitelist/${row.id}`, { method: "DELETE" }).then(() => load())}>删除</Button>
            </div>
          </div>
        ))}
        {rows.length === 0 && <p className="px-4 py-10 text-sm text-muted-foreground">还没有白名单。</p>}
      </div>
      <Pager page={page} total={total} onPage={(next) => { setPage(next); load(next) }} />
    </div>
  )
}