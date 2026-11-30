"use client"

import { ChevronDownIcon, CopyIcon, HistoryIcon, SearchIcon } from "lucide-react"
import { useEffect, useState } from "react"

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
type SearchInput = { mode: "prefix" | "address"; prefix: string; domain: string; address: string }

export function InboxPage() {
  const [domains, setDomains] = useState<Domain[]>([])
  const [mode, setMode] = useState<"prefix" | "address">("prefix")
  const [prefix, setPrefix] = useState("")
  const [domain, setDomain] = useState("")
  const [address, setAddress] = useState("")
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<string>()
  const [messages, setMessages] = useState<Message[] | null>(null)
  const [windowMinutes, setWindowMinutes] = useState<number | null>(null)
  const [messageLimit, setMessageLimit] = useState<number | null>(null)
  const [historyHours, setHistoryHours] = useState(24)
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [historyOpen, setHistoryOpen] = useState(true)
  const [selected, setSelected] = useState<Message | null>(null)

  useEffect(() => {
    api<{ domains: Domain[]; windowMinutes: number; messageLimit: number; historyKeepHours: number; history: HistoryItem[] }>("/api/inbox")
      .then((result) => {
        setDomains(result.domains)
        setDomain(result.domains[0]?.name ?? "")
        setWindowMinutes(result.windowMinutes)
        setMessageLimit(result.messageLimit)
        setHistoryHours(result.historyKeepHours)
        setHistory(result.history)
      })
      .catch(() => setNotice("域名暂时没有加载出来。"))
  }, [])

  async function search(input: SearchInput) {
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
      setHistory(result.history)
      setHistoryHours(result.historyKeepHours)
      setNotice(result.notice ?? undefined)
    } catch (error) {
      setMessages([])
      setNotice(error instanceof ClientError ? error.message : "查询失败。")
    } finally {
      setPending(false)
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (pending || (mode === "prefix" && !domain)) return
    if (mode === "prefix" && !prefix.trim()) return
    if (mode === "address" && !address.trim()) return
    void search({ mode, prefix, domain, address })
  }

  function reuse(item: HistoryItem) {
    setMode(item.mode)
    setDomain(item.domain)
    setPrefix(item.prefix)
    setAddress(item.mode === "address" ? item.address : "")
    void search({
      mode: item.mode,
      prefix: item.prefix,
      domain: item.domain,
      address: item.mode === "address" ? item.address : "",
    })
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
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 lg:flex-row lg:items-start">
      <aside className="glass rise w-full shrink-0 rounded-3xl p-3 lg:sticky lg:top-4 lg:w-72">
        <button type="button" className="flex w-full items-center gap-2 rounded-2xl px-2 py-2 text-start transition hover:bg-background/60" onClick={() => setHistoryOpen((open) => !open)}>
          <HistoryIcon className="size-4 text-primary" />
          <span className="flex-1 text-sm font-medium">最近接收</span>
          <ChevronDownIcon className={cn("size-4 text-muted-foreground transition-transform", historyOpen && "rotate-180")} />
        </button>
        {historyOpen && (
          <div className="mt-2 flex flex-col gap-2">
            <p className="px-2 text-xs leading-5 text-muted-foreground">这里保留 {historyHours} 小时内收到过邮件的地址，点一条可以重新读取。</p>
            {history.length === 0 && <p className="rounded-2xl bg-background/50 px-3 py-4 text-sm text-muted-foreground">还没有接收记录。</p>}
            {history.map((item, index) => (
              <button key={item.id} type="button" className="rise rounded-2xl border border-white/40 bg-background/55 px-3 py-3 text-start transition hover:-translate-y-0.5 hover:bg-background/80" style={{ animationDelay: `${index * 40}ms` }} onClick={() => reuse(item)}>
                <div className="truncate text-sm font-medium">{item.address}</div>
                <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="truncate">{item.domain}</span>
                  <span>{item.count} 封</span>
                </div>
                <div className="mt-2 text-xs text-primary">重新读取</div>
              </button>
            ))}
          </div>
        )}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="rise">
          <h1 className="text-2xl font-semibold tracking-tight">接码</h1>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            {windowMinutes == null || messageLimit == null
              ? "填写完整邮箱，或选择域名后写前缀。"
              : `填写完整邮箱，或选择域名后写前缀。只看最近 ${windowMinutes} 分钟里最多 ${messageLimit} 封匹配的邮件。`}
          </p>
        </div>
        <section className="glass rise rounded-3xl p-4 sm:p-6">
          <form onSubmit={submit}>
            <div className="mb-5 grid grid-cols-2 rounded-2xl bg-background/50 p-1 text-sm">
              {(
                [
                  ["address", "完整邮箱"],
                  ["prefix", "选后缀"],
                ] as const
              ).map(([value, label]) => (
                <button key={value} type="button" className={cn("h-9 rounded-xl transition", mode === value ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground")} onClick={() => setMode(value)}>
                  {label}
                </button>
              ))}
            </div>
            {mode === "prefix" ? (
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input value={prefix} onChange={(event) => setPrefix(event.target.value)} placeholder="前缀" autoComplete="off" className="h-11 rounded-2xl" />
                <div className="flex h-11 items-center rounded-2xl border bg-background/70 px-3 text-muted-foreground">@</div>
                <NativeSelect className="h-11 rounded-2xl sm:min-w-48" value={domain} onChange={(event) => setDomain(event.target.value)} disabled={domains.length === 0}>
                  {domains.length === 0 ? <NativeSelectOption value="">暂无域名</NativeSelectOption> : domains.map((item) => <NativeSelectOption key={item.id} value={item.name}>{item.name}</NativeSelectOption>)}
                </NativeSelect>
              </div>
            ) : (
              <Input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="abc@example.com" autoComplete="off" className="h-11 rounded-2xl" />
            )}
            <Button type="submit" className="mt-4 h-11 w-full rounded-2xl" disabled={pending || (mode === "prefix" && (!domain || !prefix.trim())) || (mode === "address" && !address.trim())}>
              <SearchIcon data-icon="inline-start" />
              {pending ? "正在查询" : "查询"}
            </Button>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">仅展示管理员已列入发件白名单的服务商来信。未列入白名单的邮件不会接收，也不会出现在结果中。</p>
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
      </div>
      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="glass flex max-h-[min(88vh,860px)] flex-col gap-4 overflow-hidden rounded-3xl p-5 sm:max-w-3xl">
          {selected && (
            <>
              <DialogHeader className="pe-8">
                <DialogTitle className="text-lg">{selected.subject}</DialogTitle>
                <DialogDescription>{formatTime(selected.receivedAt)}</DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-2 text-sm">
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
              {selected.contentType === "html" && selected.content ? (
                <iframe title="邮件原文" sandbox="" srcDoc={selected.content} className="min-h-80 w-full flex-1 rounded-2xl border bg-background" />
              ) : (
                <pre className="min-h-40 flex-1 overflow-auto rounded-2xl border bg-background/70 p-4 text-sm whitespace-pre-wrap">{selected.content || "这封邮件没有正文。"}</pre>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
