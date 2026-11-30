"use client"

import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"
import { api, ClientError } from "@/lib/client"
import { PageHeader, Pager } from "./parts"

type Row = { id: string; username: string; role: string; status: string; domain_ids: string[] }
type Domain = { id: string; name: string }
type Created = { username: string; password: string }

export function UsersPage() {
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [domains, setDomains] = useState<Domain[]>([])
  const [created, setCreated] = useState<Created | null>(null)
  const [editing, setEditing] = useState<Row | null>(null)
  const [selected, setSelected] = useState<string[]>([])

  function load(next = page) {
    void api<{ rows: Row[]; total: number }>(`/api/users?page=${next}`).then((result) => {
      setRows(result.rows)
      setTotal(result.total)
    })
  }
  useEffect(() => {
    load(1)
    void api<{ domains: Domain[] }>("/api/options").then((result) => setDomains(result.domains))
  }, [])

  async function saveDomains() {
    if (!editing) return
    try {
      await api(`/api/users/${editing.id}`, { method: "PATCH", body: JSON.stringify({ domainIds: selected }) })
      setEditing(null)
      load()
    } catch (error) {
      toast.add({ type: "error", title: error instanceof ClientError ? error.message : "保存失败" })
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="用户" description="普通用户只能查询分给他的域名。随机密码只显示一次。" action={<Button onClick={() => void api<Created>("/api/users", { method: "POST", body: JSON.stringify({ random: true, role: "user" }) }).then((result) => { setCreated(result); load(1) })}>生成随机用户</Button>} />
      <div className="overflow-hidden rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b text-left text-muted-foreground"><tr><th className="px-4 py-3 font-medium">用户名</th><th className="px-4 py-3 font-medium">角色</th><th className="px-4 py-3 font-medium">域名</th><th className="px-4 py-3 font-medium">状态</th><th /></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b last:border-0">
                <td className="px-4 py-3">{row.username}</td>
                <td className="px-4 py-3">{row.role === "admin" ? "管理员" : "用户"}</td>
                <td className="px-4 py-3 text-muted-foreground">{row.role === "admin" ? "全部" : `${row.domain_ids.length} 个`}</td>
                <td className="px-4 py-3">{row.status === "active" ? "启用" : "停用"}</td>
                <td className="px-4 py-3 text-end">
                  {row.role !== "admin" && <Button variant="ghost" size="sm" onClick={() => { setEditing(row); setSelected(row.domain_ids) }}>域名</Button>}
                  <Button variant="ghost" size="sm" onClick={() => void api(`/api/users/${row.id}`, { method: "PATCH", body: JSON.stringify({ status: row.status === "active" ? "disabled" : "active" }) }).then(() => load()).catch((error) => toast.add({ type: "error", title: error instanceof ClientError ? error.message : "操作失败" }))}>{row.status === "active" ? "停用" : "启用"}</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={total} onPage={(next) => { setPage(next); load(next) }} />
      <Dialog open={Boolean(created)} onOpenChange={(open) => !open && setCreated(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>请立即复制</DialogTitle><DialogDescription>关闭后不能再查看这组密码。</DialogDescription></DialogHeader>
          {created && <div className="rounded-lg bg-muted p-4 font-mono text-sm leading-7">{created.username}<br />{created.password}</div>}
          <DialogFooter><Button onClick={() => { if (!created) return; void navigator.clipboard.writeText(`${created.username}\n${created.password}`); toast.add({ type: "success", title: "已复制" }) }}>复制用户名和密码</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>可查询的域名</DialogTitle><DialogDescription>{editing?.username} 可以和别人共用同一个域名。</DialogDescription></DialogHeader>
          <div className="flex max-h-80 flex-col gap-2 overflow-auto">
            {domains.map((domain) => (
              <label key={domain.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                {domain.name}
                <Switch checked={selected.includes(domain.id)} onCheckedChange={() => setSelected((current) => current.includes(domain.id) ? current.filter((id) => id !== domain.id) : [...current, domain.id])} />
              </label>
            ))}
            {domains.length === 0 && <p className="text-sm text-muted-foreground">先添加域名。</p>}
          </div>
          <DialogFooter><Button onClick={() => void saveDomains()}>保存</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}