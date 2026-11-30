"use client"

import { AtSignIcon, CopyIcon, MailIcon, SearchIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { toast } from "@/components/ui/toast"
import { api, ClientError, formatTime } from "@/lib/client"
import { cn } from "@/lib/utils"

import { onInboxReplay, publishInboxHistory, takeInboxReplay, type InboxReplay } from "./replay"

type Domain = { id: string; name: string }
type Message = {
  id: string
  receivedAt: string
  from: string
  fromName: string
  to: string[]
  cc: string[]
  subject: string
  codes: string[]
  contentType: "html" | "text"
  content: string
}
type HistoryItem = {
  id: string
  address: string
  domain: string
  prefix: string
  mode: "prefix" | "address"
  count: number
  at: string
}

export function InboxPage() {
  const [domains, setDomains] = useState<Domain[]>([])
  const [mode, setMode] = useState<"prefix" | "address">("address")
  const [prefix, setPrefix] = useState("")
  const [domain, setDomain] = useState("")
  const [address, setAddress] = useState("")
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<string>()
  const [messages, setMessages] = useState<Message[] | null>(null)
  const [windowMinutes, setWindowMinutes] = useState<number | null>(null)
  const [messageLimit, setMessageLimit] = useState<number | null>(null)
  const [historyHours, setHistoryHours] = useState(24)
  const [selected, setSelected] = useState<Message | null>(null)
  const searchRef = useRef<(input: InboxReplay) => Promise<void>>(async () => undefined)

  async function search(input: InboxReplay) {
    setPending(true)
    setNotice(undefined)
    setMessages(null)
    setSelected(null)
    try {
      const result = await api<{
        messages: Message[]
        notice: string | null
        windowMinutes: number
        limit: number
        history: HistoryItem[]
        historyKeepHours: number
      }>("/api/inbox", {
        method: "POST",
        body: JSON.stringify(input.mode === "prefix" ? { mode: input.mode, prefix: input.prefix, domain: input.domain } : { mode: input.mode, address: input.address }),
      })
      setMessages(result.messages)
      setWindowMinutes(result.windowMinutes)
      setMessageLimit(result.limit)
      setHistoryHours(result.historyKeepHours)
      setNotice(result.notice ?? undefined)
      publishInboxHistory({ history: result.history, hours: result.historyKeepHours })
    } catch (error) {
      setMessages([])
      setNotice(error instanceof ClientError ? error.message : "查询失败。")
    } finally {
      setPending(false)
    }
  }

  searchRef.current = search

  useEffect(() => {
    api<{ domains: Domain[]; windowMinutes: number; messageLimit: number; historyKeepHours: number; history: HistoryItem[] }>("/api/inbox")
      .then((result) => {
        setDomains(result.domains)
        setDomain((current) => current || result.domains[0]?.name || "")
        setWindowMinutes(result.windowMinutes)
        setMessageLimit(result.messageLimit)
        setHistoryHours(result.historyKeepHours)
        publishInboxHistory({ history: result.history, hours: result.historyKeepHours })
      })
      .catch(() => setNotice("域名暂时没有加载出来。"))
  }, [])

  useEffect(() => {
    function apply(replay: InboxReplay) {
      setMode(replay.mode)
      setPrefix(replay.prefix)
      setDomain(replay.domain)
      setAddress(replay.mode === "address" ? replay.address : "")
      void searchRef.current(replay)
    }
    const queued = takeInboxReplay()
    if (queued) apply(queued)
    return onInboxReplay(apply)
  }, [])

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (pending || (mode === "prefix" && !domain)) return
    if (mode === "prefix" && !prefix.trim()) return
    if (mode === "address" && !address.trim()) return
    void search({ mode, prefix, domain, address })
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      toast.add({ type: "success", title: "验证码已复制" })
    } catch {
      toast.add({ type: "error", title: "复制失败" })
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div className="rise">
        <h1 className="text-2xl font-semibold tracking-tight">接码</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          {windowMinutes == null || messageLimit == null
            ? "默认填写完整邮箱。也可以改成选择域名后写前缀。"
            : `默认填写完整邮箱。也可以改成选择域名后写前缀。只看最近 ${windowMinutes} 分钟里最多 ${messageLimit} 封匹配的邮件。`}
        </p>
      </div>
      <section className="glass rise rounded-3xl p-4 sm:p-6">
        <form onSubmit={submit}>
          <div className="grid grid-cols-2 gap-3">
            <ModeButton active={mode === "address"} title="完整邮箱" hint="直接填写收件地址" icon={MailIcon} onClick={() => setMode("address")} />
            <ModeButton active={mode === "prefix"} title="选后缀" hint="选域名，再写前缀" icon={AtSignIcon} onClick={() => setMode("prefix")} />
          </div>
          {mode === "prefix" ? (
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <Input value={prefix} onChange={(event) => setPrefix(event.target.value)} placeholder="前缀" autoComplete="off" className="h-11 rounded-2xl" />
              <div className="flex h-11 items-center rounded-2xl border bg-background/70 px-3 text-muted-foreground">@</div>
              <NativeSelect className="h-11 rounded-2xl sm:min-w-48" value={domain} onChange={(event) => setDomain(event.target.value)} disabled={domains.length === 0}>
                {domains.length === 0 ? <NativeSelectOption value="">暂无域名</NativeSelectOption> : domains.map((item) => <NativeSelectOption key={item.id} value={item.name}>{item.name}</NativeSelectOption>)}
              </NativeSelect>
            </div>
          ) : (
            <Input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="abc@example.com" autoComplete="off" className="mt-4 h-11 rounded-2xl" />
          )}
          <Button type="submit" className="mt-4 h-11 w-full rounded-2xl" disabled={pending || (mode === "prefix" && (!domain || !prefix.trim())) || (mode === "address" && !address.trim())}>
            <SearchIcon data-icon="inline-start" />
            {pending ? "正在查询" : "查询"}
          </Button>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">仅展示管理员已列入发件白名单的服务商来信。未列入白名单的邮件不会接收，也不会出现在结果中。最近接收过的地址在左侧「接码」里展开，保留 {historyHours} 小时。</p>
        </form>
        {notice && <p className="mt-4 text-sm leading-6 text-muted-foreground">{notice}</p>}
        {messages && messages.length > 0 && (
          <div className="mt-5 flex flex-col gap-3">
            {messages.map((message, index) => (
              <div key={message.id} role="button" tabIndex={0} className="rise rounded-2xl border border-white/40 bg-background/60 p-4 text-start transition hover:-translate-y-0.5 hover:bg-background/85" style={{ animationDelay: `${index * 50}ms` }} onClick={() => setSelected(message)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelected(message) } }}>
                <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                  <span>{formatTime(message.receivedAt)}</span>
                  <span className="truncate">{message.from}</span>
                </div>
                <div className="mt-2 font-medium">{message.subject}</div>
                <div className="mt-1 truncate text-sm text-muted-foreground">收件人 {message.to.join("、") || "—"}</div>
                {message.codes.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {message.codes.map((code) => (
                      <button key={code} type="button" className="rounded-xl bg-primary/10 px-3 py-1.5 font-mono text-base tracking-wider text-primary transition hover:bg-primary/15" onClick={(event) => { event.stopPropagation(); void copy(code) }}>
                        <CopyIcon className="me-1 inline size-3.5" />
                        {code}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="glass flex h-[min(90vh,920px)] w-[min(1080px,calc(100vw-1.5rem))] max-w-none flex-col gap-4 overflow-hidden rounded-3xl p-6 sm:max-w-none">
          {selected && (
            <>
              <DialogHeader className="shrink-0 pe-8">
                <DialogTitle className="text-xl">{selected.subject}</DialogTitle>
                <DialogDescription>{formatTime(selected.receivedAt)}</DialogDescription>
              </DialogHeader>
              <div className="flex shrink-0 flex-col gap-2 text-sm">
                <p>发件人 {selected.fromName ? `${selected.fromName} <${selected.from}>` : selected.from || "—"}</p>
                <p>收件人 {selected.to.join("、") || "—"}</p>
                {selected.cc.length > 0 && <p>抄送 {selected.cc.join("、")}</p>}
                {selected.codes.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {selected.codes.map((code) => (
                      <Button key={code} type="button" variant="outline" className="rounded-2xl" onClick={() => void copy(code)}>
                        <CopyIcon data-icon="inline-start" />
                        <span className="font-mono text-base">{code}</span>
                      </Button>
                    ))}
                  </div>
                )}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                {selected.contentType === "html" && selected.content ? (
                  <iframe title="邮件原文" sandbox="" srcDoc={selected.content} className="min-h-[68vh] w-full rounded-2xl border bg-white" />
                ) : (
                  <pre className="min-h-[40vh] rounded-2xl border bg-background/70 p-4 text-sm whitespace-pre-wrap">{selected.content || "这封邮件没有正文。"}</pre>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ModeButton({
  active,
  title,
  hint,
  icon: Icon,
  onClick,
}: {
  active: boolean
  title: string
  hint: string
  icon: typeof MailIcon
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "flex h-16 items-center gap-3 rounded-2xl border px-4 text-start transition",
        active ? "border-primary bg-primary text-primary-foreground shadow-md" : "border-border bg-background text-foreground hover:border-primary/50"
      )}
      onClick={onClick}
    >
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", active ? "bg-primary-foreground/15" : "bg-muted")}>
        <Icon className="size-4" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{title}</span>
        <span className={cn("block truncate text-xs", active ? "text-primary-foreground/80" : "text-muted-foreground")}>{hint}</span>
      </span>
    </button>
  )
}
