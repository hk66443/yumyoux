"use client"

import { ClockIcon, GlobeIcon, InboxIcon, RefreshCwIcon, ShieldIcon, SparklesIcon } from "lucide-react"
import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"
import { api, ClientError } from "@/lib/client"
import { cn } from "@/lib/utils"
import { BrandBadge } from "@/components/chronicle/brand-badge"
import { UpdatePanel } from "./update-panel"

type Tab = "site" | "inbox" | "access" | "path" | "logs" | "update"
type Settings = {
  windowMinutes: number
  messageLimit: number
  guestEnabled: boolean
  guestPasswordSet: boolean
  guestDomainIds: string[]
  adminBase: string
  historyKeepHours: number
  auditKeepDays: number
  queryKeepDays: number
  serverLogHours: number
  siteName: string
  siteAvatar: string
}
type Domain = { id: string; name: string }

const TABS: { id: Tab; label: string; icon: typeof InboxIcon }[] = [
  { id: "site", label: "站点", icon: SparklesIcon },
  { id: "inbox", label: "接码规则", icon: InboxIcon },
  { id: "access", label: "访问控制", icon: ShieldIcon },
  { id: "path", label: "后台地址", icon: GlobeIcon },
  { id: "logs", label: "日志保留", icon: ClockIcon },
  { id: "update", label: "在线更新", icon: RefreshCwIcon },
]

export function SettingsPage() {
  const [tab, setTab] = useState<Tab>("site")
  const [form, setForm] = useState<(Settings & { guestPassword: string }) | undefined>()
  const [savedBase, setSavedBase] = useState("")
  const [domains, setDomains] = useState<Domain[]>([])
  useEffect(() => {
    void Promise.all([api<Settings>("/api/settings"), api<{ domains: Domain[] }>("/api/options")]).then(([settings, options]) => {
      setForm({ ...settings, guestPassword: "" })
      setSavedBase(settings.adminBase)
      setDomains(options.domains)
    })
  }, [])
  if (!form) return <p className="text-sm text-muted-foreground">正在加载</p>

  function toggle(id: string) {
    setForm((current) => current && { ...current, guestDomainIds: current.guestDomainIds.includes(id) ? current.guestDomainIds.filter((item) => item !== id) : [...current.guestDomainIds, id] })
  }

  async function save() {
    try {
      const settings = await api<Settings>("/api/settings", { method: "PUT", body: JSON.stringify(form) })
      if (settings.adminBase !== savedBase) {
        window.location.assign(`/${settings.adminBase}/settings`)
        return
      }
      setForm({ ...settings, guestPassword: "" })
      setSavedBase(settings.adminBase)
      toast.add({ type: "success", title: "已保存" })
    } catch (error) {
      toast.add({ type: "error", title: error instanceof ClientError ? error.message : "保存失败" })
    }
  }

  async function copyPath() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/${savedBase}`)
      toast.add({ type: "success", title: "已复制后台地址" })
    } catch {
      toast.add({ type: "error", title: "复制失败" })
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">设置</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">网站名称和头像、接码规则、访问控制、日志保留和在线更新。选择上方分类查看对应设置。</p>
      </div>
      <div className="glass flex flex-wrap gap-2 rounded-3xl p-3">
        {TABS.map((item) => {
          const Icon = item.icon
          const active = tab === item.id
          return (
            <button key={item.id} type="button" className={cn("flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm transition", active ? "border-primary/30 bg-primary/10 text-primary shadow-sm" : "border-transparent text-muted-foreground hover:bg-background/70 hover:text-foreground")} onClick={() => setTab(item.id)}>
              <Icon className="size-4" />
              {item.label}
            </button>
          )
        })}
      </div>
      {tab === "update" ? (
        <UpdatePanel />
      ) : (
        <section className="glass rise flex flex-col gap-5 rounded-3xl p-5 sm:p-6">
          {tab === "site" && (
            <>
              <SectionTitle title="站点外观" description="左上角只显示头像和网站名称，点击回到接码首页。名称和头像保存在这台服务上。" />
              <label className="flex flex-col gap-2 text-sm">
                网站名称
                <Input className="h-11 rounded-2xl" value={form.siteName} maxLength={32} onChange={(event) => setForm({ ...form, siteName: event.target.value })} />
              </label>
              <div className="flex items-center gap-4 rounded-2xl bg-background/60 px-4 py-3">
                <BrandBadge name={form.siteName || "魔法少女"} avatar={form.siteAvatar} className="size-12 rounded-2xl" />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <p className="text-sm text-muted-foreground">头像使用 PNG、JPG、WEBP 或 GIF，不超过 200KB。留空则用默认月亮标记。</p>
                  <div className="flex flex-wrap gap-2">
                    <Input className="h-10 max-w-xs rounded-2xl" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => void readAvatar(event.target.files?.[0], (siteAvatar) => setForm({ ...form, siteAvatar }))} />
                    {form.siteAvatar && (
                      <Button type="button" variant="outline" className="rounded-2xl" onClick={() => setForm({ ...form, siteAvatar: "" })}>恢复默认</Button>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
          {tab === "inbox" && (
            <>
              <SectionTitle title="接码规则" description="控制前台一次能看到多久以内、多少封邮件。" />
              <NumberField label="最近几分钟" min={1} max={60} value={form.windowMinutes} onChange={(windowMinutes) => setForm({ ...form, windowMinutes })} />
              <NumberField label="最多显示几封" min={1} max={20} value={form.messageLimit} onChange={(messageLimit) => setForm({ ...form, messageLimit })} />
              <p className="rounded-2xl bg-background/60 px-4 py-3 text-sm leading-6 text-muted-foreground">前台会提示：只展示已列入发件白名单的服务商来信，其余邮件不会接收。</p>
            </>
          )}
          {tab === "access" && (
            <>
              <SectionTitle title="访问控制" description="临时访问密码默认关闭。普通用户即使登录，也不能进入管理员后台。" />
              <label className="flex items-center justify-between gap-4 rounded-2xl bg-background/60 px-4 py-3 text-sm">
                允许访问密码登录
                <Switch checked={form.guestEnabled} onCheckedChange={(guestEnabled) => setForm({ ...form, guestEnabled })} />
              </label>
              <Input className="h-11 rounded-2xl" type="password" placeholder={form.guestPasswordSet ? "留空则不修改访问密码" : "设置访问密码"} value={form.guestPassword} onChange={(event) => setForm({ ...form, guestPassword: event.target.value })} />
              <div className="flex flex-col gap-2">
                <p className="text-sm text-muted-foreground">临时用户可以查询的域名</p>
                {domains.map((domain) => (
                  <label key={domain.id} className="flex items-center justify-between rounded-2xl border bg-background/50 px-3 py-2 text-sm">
                    {domain.name}
                    <Switch checked={form.guestDomainIds.includes(domain.id)} onCheckedChange={() => toggle(domain.id)} />
                  </label>
                ))}
                {domains.length === 0 && <p className="text-sm text-muted-foreground">还没有域名。</p>}
              </div>
            </>
          )}
          {tab === "path" && (
            <>
              <SectionTitle title="后台地址" description="只有知道这个地址、并且使用管理员账号登录，才能进入后台。普通用户打开它会看到不存在。" />
              <div className="flex flex-wrap items-center gap-2">
                <code className="rounded-2xl bg-background/70 px-3 py-2 text-sm">{savedBase ? `/${savedBase}` : "—"}</code>
                <Button type="button" variant="outline" className="rounded-2xl" onClick={() => void copyPath()} disabled={!savedBase}>复制</Button>
              </div>
              <label className="flex flex-col gap-2 text-sm">
                新的后台路径
                <Input className="h-11 rounded-2xl" value={form.adminBase} spellCheck={false} autoComplete="off" onChange={(event) => setForm({ ...form, adminBase: event.target.value.trim().toLowerCase() })} />
              </label>
              <p className="text-sm leading-6 text-muted-foreground">12 到 64 位小写字母、数字或短横线。不要使用 admin、inbox、api 这类好猜的词。服务器上也可以用 Docker 命令重置这条路径和管理员密码。</p>
            </>
          )}
          {tab === "logs" && (
            <>
              <SectionTitle title="日志保留" description="到期后自动删除。接码历史默认 24 小时清理一次。" />
              <NumberField label="接码历史保留小时" min={1} max={168} value={form.historyKeepHours} onChange={(historyKeepHours) => setForm({ ...form, historyKeepHours })} />
              <NumberField label="审计日志保留天数" min={1} max={3650} value={form.auditKeepDays} onChange={(auditKeepDays) => setForm({ ...form, auditKeepDays })} />
              <NumberField label="查询记录保留天数" min={1} max={3650} value={form.queryKeepDays} onChange={(queryKeepDays) => setForm({ ...form, queryKeepDays })} />
              <NumberField label="服务端日志保留小时" min={1} max={168} value={form.serverLogHours} onChange={(serverLogHours) => setForm({ ...form, serverLogHours })} />
            </>
          )}
          <Button className="rounded-2xl" onClick={() => void save()}>保存</Button>
        </section>
      )}
    </div>
  )
}

function readAvatar(file: File | undefined, onLoad: (value: string) => void) {
  if (!file) return
  if (file.size > 200 * 1024) {
    toast.add({ type: "error", title: "头像请小于 200KB" })
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    const value = typeof reader.result === "string" ? reader.result : ""
    if (!value.startsWith("data:image/")) {
      toast.add({ type: "error", title: "头像格式不正确" })
      return
    }
    onLoad(value)
  }
  reader.readAsDataURL(file)
}

function SectionTitle({ title, description }: { title: string; description: string }) {
  return (
    <div>
      <h2 className="text-base font-medium">{title}</h2>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>
    </div>
  )
}

function NumberField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 rounded-2xl bg-background/60 px-4 py-3 text-sm">
      {label}
      <Input className="h-10 w-28 rounded-2xl" type="number" min={min} max={max} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  )
}
