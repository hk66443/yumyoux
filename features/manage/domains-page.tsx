"use client"

import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"
import { api, ClientError } from "@/lib/client"
import { ConfirmDialog, PageHeader, Pager } from "./parts"

type Row = { id: string; name: string; enabled: boolean; mailbox_id: string | null; mailbox_email: string | null }
type Mailbox = { id: string; email: string }

export function DomainsPage() {
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [mailboxes, setMailboxes] = useState<Mailbox[]>([])
  const [open, setOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState({ name: "", mailboxId: "", enabled: true })
  const [remove, setRemove] = useState<Row | null>(null)

  function load(next = page) {
    void api<{ rows: Row[]; total: number }>(`/api/domains?page=${next}`).then((result) => { setRows(result.rows); setTotal(result.total) })
  }
  useEffect(() => { load(1); void api<{ mailboxes: Mailbox[] }>("/api/options").then((result) => setMailboxes(result.mailboxes)) }, [])

  function openCreate() {
    setEditingId(null)
    setForm({ name: "", mailboxId: mailboxes[0]?.id ?? "", enabled: true })
    setOpen(true)
  }

  function openEdit(row: Row) {
    setEditingId(row.id)
    setForm({ name: row.name, mailboxId: row.mailbox_id ?? "", enabled: row.enabled })
    setOpen(true)
  }

  async function save() {
    try {
      if (editingId) await api(`/api/domains/${editingId}`, { method: "PATCH", body: JSON.stringify(form) })
      else await api("/api/domains", { method: "POST", body: JSON.stringify(form) })
      setOpen(false)
      load(1)
    } catch (error) {
      toast.add({ type: "error", title: error instanceof ClientError ? error.message : "保存失败" })
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="域名" description="一个域名绑定一个微软邮箱。Cloudflare 的转发规则需要你在 Cloudflare 里自己配好。" action={<Button onClick={openCreate}>添加域名</Button>} />
      <div className="overflow-hidden rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b text-left text-muted-foreground"><tr><th className="px-4 py-3 font-medium">域名</th><th className="px-4 py-3 font-medium">微软邮箱</th><th className="px-4 py-3 font-medium">状态</th><th /></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b last:border-0">
                <td className="px-4 py-3">{row.name}</td>
                <td className="px-4 py-3">{row.mailbox_email || "未绑定"}</td>
                <td className="px-4 py-3"><Switch checked={row.enabled} onCheckedChange={(enabled) => { if (!row.mailbox_id) return; void api(`/api/domains/${row.id}`, { method: "PATCH", body: JSON.stringify({ name: row.name, mailboxId: row.mailbox_id, enabled }) }).then(() => load()).catch((error) => toast.add({ type: "error", title: error instanceof ClientError ? error.message : "更新失败" })) }} /></td>
                <td className="px-4 py-3 text-end"><Button variant="ghost" size="sm" onClick={() => openEdit(row)}>编辑</Button><Button variant="ghost" size="sm" onClick={() => setRemove(row)}>删除</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="px-4 py-10 text-sm text-muted-foreground">还没有域名。</p>}
      </div>
      <Pager page={page} total={total} onPage={(next) => { setPage(next); load(next) }} />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingId ? "编辑域名" : "添加域名"}</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-3">
            <Input placeholder="example.com" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            <NativeSelect value={form.mailboxId} onChange={(event) => setForm({ ...form, mailboxId: event.target.value })}>
              {mailboxes.map((item) => <NativeSelectOption key={item.id} value={item.id}>{item.email}</NativeSelectOption>)}
            </NativeSelect>
            <label className="flex items-center justify-between text-sm">启用 <Switch checked={form.enabled} onCheckedChange={(value) => setForm({ ...form, enabled: value })} /></label>
          </div>
          <DialogFooter><Button onClick={() => void save()}>保存</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={Boolean(remove)} title="删除域名" description={remove ? `删除 ${remove.name} 后，这个后缀就不能再接码。` : ""} onOpenChange={(value) => !value && setRemove(null)} onConfirm={() => { if (!remove) return; void api(`/api/domains/${remove.id}`, { method: "DELETE" }).then(() => { setRemove(null); load() }) }} />
    </div>
  )
}
