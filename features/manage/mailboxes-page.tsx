"use client"

import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import { api, ClientError } from "@/lib/client"
import { ConfirmDialog, PageHeader, Pager } from "./parts"

type Row = { id: string; email: string; client_id: string; status: string; status_detail: string | null; note: string; domain_count: number }
const STATUS: Record<string, string> = { untested: "未测试", ok: "正常", auth_failed: "授权失效", api_error: "接口异常" }

export function MailboxesPage() {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [rows, setRows] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [open, setOpen] = useState<"add" | "import" | "edit" | null>(null)
  const [editing, setEditing] = useState<Row | null>(null)
  const [form, setForm] = useState({ email: "", password: "", clientId: "", refreshToken: "", note: "" })
  const [bulk, setBulk] = useState("")
  const [remove, setRemove] = useState<Row | null>(null)

  function load(next = page) {
    void api<{ rows: Row[]; total: number }>(`/api/mailboxes?page=${next}&search=${encodeURIComponent(search)}`).then((result) => {
      setRows(result.rows)
      setTotal(result.total)
    })
  }
  useEffect(() => { load(1) }, [search])

  async function create() {
    try {
      await api("/api/mailboxes", { method: "POST", body: JSON.stringify(form) })
      toast.add({ type: "success", title: "邮箱已添加" })
      setOpen(null)
      load(1)
    } catch (error) {
      toast.add({ type: "error", title: error instanceof ClientError ? error.message : "添加失败" })
    }
  }

  function openEdit(row: Row) {
    setEditing(row)
    setForm({ email: row.email, password: "", clientId: row.client_id, refreshToken: "", note: row.note })
    setOpen("edit")
  }

  async function saveEdit() {
    if (!editing) return
    try {
      await api(`/api/mailboxes/${editing.id}`, { method: "PATCH", body: JSON.stringify({ password: form.password, clientId: form.clientId, refreshToken: form.refreshToken, note: form.note }) })
      toast.add({ type: "success", title: "邮箱已更新" })
      setOpen(null)
      load()
    } catch (error) {
      toast.add({ type: "error", title: error instanceof ClientError ? error.message : "更新失败" })
    }
  }

  async function importRows() {
    try {
      const result = await api<{ created: number; updated: number; failed: number; issues?: { line: number; message: string }[] }>("/api/mailboxes/import", { method: "POST", body: JSON.stringify({ text: bulk }) })
      toast.add({ type: result.failed ? "error" : "success", title: `新增 ${result.created}，更新 ${result.updated}，失败 ${result.failed}${result.issues?.[0] ? `。${result.issues[0].message}` : ""}` })
      setOpen(null)
      setBulk("")
      load(1)
    } catch (error) {
      toast.add({ type: "error", title: error instanceof ClientError ? error.message : "导入失败" })
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="微软账号" description="批量导入最常用。一行四个字段，用四个短横线分开。" action={<div className="flex gap-2"><Button variant="outline" onClick={() => setOpen("import")}>批量导入</Button><Button onClick={() => setOpen("add")}>单独添加</Button></div>} />
      <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="搜索邮箱" className="max-w-xs" />
      <div className="overflow-hidden rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b text-left text-muted-foreground"><tr><th className="px-4 py-3 font-medium">邮箱</th><th className="px-4 py-3 font-medium">状态</th><th className="px-4 py-3 font-medium">域名</th><th className="px-4 py-3 font-medium">备注</th><th /></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b last:border-0">
                <td className="px-4 py-3">{row.email}</td>
                <td className="px-4 py-3">{STATUS[row.status] ?? row.status}{row.status_detail ? <span className="mt-1 block text-xs text-muted-foreground">{row.status_detail}</span> : null}</td>
                <td className="px-4 py-3">{row.domain_count}</td>
                <td className="px-4 py-3 text-muted-foreground">{row.note || "—"}</td>
                <td className="px-4 py-3 text-end"><Button variant="ghost" size="sm" onClick={() => openEdit(row)}>编辑</Button><Button variant="ghost" size="sm" onClick={() => setRemove(row)}>删除</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="px-4 py-10 text-sm text-muted-foreground">还没有微软邮箱。</p>}
      </div>
      <Pager page={page} total={total} onPage={(next) => { setPage(next); load(next) }} />
      <Dialog open={open === "add"} onOpenChange={(value) => !value && setOpen(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>添加微软邮箱</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-3">
            <Input placeholder="邮箱" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
            <Input placeholder="密码" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
            <Input placeholder="Client ID" value={form.clientId} onChange={(event) => setForm({ ...form, clientId: event.target.value })} />
            <Textarea placeholder="Refresh Token" value={form.refreshToken} onChange={(event) => setForm({ ...form, refreshToken: event.target.value })} />
            <Input placeholder="备注，最多 200 字" value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} />
          </div>
          <DialogFooter><Button onClick={() => void create()}>保存</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={open === "edit"} onOpenChange={(value) => !value && setOpen(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>编辑 {editing?.email}</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-3">
            <Input placeholder="Client ID" value={form.clientId} onChange={(event) => setForm({ ...form, clientId: event.target.value })} />
            <Input placeholder="新密码，留空则不改" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
            <Textarea placeholder="新的 Refresh Token，留空则不改" value={form.refreshToken} onChange={(event) => setForm({ ...form, refreshToken: event.target.value })} />
            <Input placeholder="备注，最多 200 字" value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} />
          </div>
          <DialogFooter><Button onClick={() => void saveEdit()}>保存</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={open === "import"} onOpenChange={(value) => !value && setOpen(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>批量导入</DialogTitle></DialogHeader>
          <Textarea className="min-h-48 font-mono text-xs" placeholder={"账号----密码----Client ID----Refresh Token"} value={bulk} onChange={(event) => setBulk(event.target.value)} />
          <DialogFooter><Button onClick={() => void importRows()}>导入</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={Boolean(remove)} title="删除微软邮箱" description={remove ? `${remove.email} 删除后不能恢复。已绑定域名时会拒绝删除。` : ""} onOpenChange={(value) => !value && setRemove(null)} onConfirm={() => { if (!remove) return; void api(`/api/mailboxes/${remove.id}`, { method: "DELETE" }).then(() => { setRemove(null); load() }).catch((error) => toast.add({ type: "error", title: error instanceof ClientError ? error.message : "删除失败" })) }} />
    </div>
  )
}
