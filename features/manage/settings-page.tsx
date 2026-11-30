"use client"

import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"
import { api, ClientError } from "@/lib/client"
import { PageHeader } from "./parts"
import { UpdatePanel } from "./update-panel"

type Settings = { windowMinutes: number; messageLimit: number; guestEnabled: boolean; guestPasswordSet: boolean; guestDomainIds: string[] }
type Domain = { id: string; name: string }

export function SettingsPage() {
  const [form, setForm] = useState<Settings & { guestPassword: string }>()
  const [domains, setDomains] = useState<Domain[]>([])
  useEffect(() => {
    void Promise.all([api<Settings>("/api/settings"), api<{ domains: Domain[] }>("/api/options")]).then(([settings, options]) => {
      setForm({ ...settings, guestPassword: "" })
      setDomains(options.domains)
    })
  }, [])
  if (!form) return <p className="text-sm text-muted-foreground">正在加载</p>
  function toggle(id: string) {
    setForm((current) => current && { ...current, guestDomainIds: current.guestDomainIds.includes(id) ? current.guestDomainIds.filter((item) => item !== id) : [...current.guestDomainIds, id] })
  }
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader title="设置" description="查询窗口、访问密码、临时用户域名和在线更新。" />
      <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <label className="flex items-center justify-between gap-4 text-sm">最近几分钟 <Input className="w-24" type="number" min={1} max={60} value={form.windowMinutes} onChange={(event) => setForm({ ...form, windowMinutes: Number(event.target.value) })} /></label>
        <label className="flex items-center justify-between gap-4 text-sm">显示几封 <Input className="w-24" type="number" min={1} max={20} value={form.messageLimit} onChange={(event) => setForm({ ...form, messageLimit: Number(event.target.value) })} /></label>
        <label className="flex items-center justify-between gap-4 text-sm">允许访问密码登录 <Switch checked={form.guestEnabled} onCheckedChange={(guestEnabled) => setForm({ ...form, guestEnabled })} /></label>
        <Input type="password" placeholder={form.guestPasswordSet ? "留空则不修改访问密码" : "设置访问密码"} value={form.guestPassword} onChange={(event) => setForm({ ...form, guestPassword: event.target.value })} />
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">临时用户可以查询的域名</p>
          {domains.map((domain) => (
            <label key={domain.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
              {domain.name}
              <Switch checked={form.guestDomainIds.includes(domain.id)} onCheckedChange={() => toggle(domain.id)} />
            </label>
          ))}
        </div>
        <Button onClick={() => void api<Settings>("/api/settings", { method: "PUT", body: JSON.stringify(form) }).then((settings) => { setForm({ ...settings, guestPassword: "" }); toast.add({ type: "success", title: "已保存" }) }).catch((error) => toast.add({ type: "error", title: error instanceof ClientError ? error.message : "保存失败" }))}>保存</Button>
      </section>
      <UpdatePanel />
    </div>
  )
}
