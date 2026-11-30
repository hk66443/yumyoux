"use client"

import { CopyIcon, SearchIcon } from "lucide-react"
import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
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
  const [selected, setSelected] = useState<Message | null>(null)

  useEffect(() => {
    api<{ domains: Domain[]; windowMinutes: number; messageLimit: number }>(
      "/api/inbox"
    )
      .then((result) => {
        setDomains(result.domains)
        setDomain(result.domains[0]?.name ?? "")
        setWindowMinutes(result.windowMinutes)
        setMessageLimit(result.messageLimit)
      })
      .catch(() => setNotice("域名暂时没有加载出来。"))
  }, [])

  async function search() {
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
      }>("/api/inbox", {
        method: "POST",
        body: JSON.stringify(
          mode === "prefix" ? { mode, prefix, domain } : { mode, address }
        ),
      })
      setMessages(result.messages)
      setWindowMinutes(result.windowMinutes)
      setMessageLimit(result.limit)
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
    void search()
  }

  async function copy(value: string) {
    await navigator.clipboard.writeText(value)
    toast.add({ type: "success", title: "已复制" })
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">接码</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          {windowMinutes == null || messageLimit == null
            ? "选择域名并填写前缀，或直接输入完整邮箱。"
            : `选择域名并填写前缀，只看最近 ${windowMinutes} 分钟里最多 ${messageLimit} 封匹配的邮件。`}
        </p>
      </div>
      <section className="rounded-2xl border bg-card p-4 shadow-(--surface-shadow) sm:p-6">
        <form onSubmit={submit}>
          <div className="mb-5 grid grid-cols-2 rounded-lg bg-muted p-1 text-sm">
            {(
              [
                ["prefix", "选后缀"],
                ["address", "完整邮箱"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={cn(
                  "h-8 rounded-md",
                  mode === value
                    ? "bg-background font-medium shadow-sm"
                    : "text-muted-foreground"
                )}
                onClick={() => setMode(value)}
              >
                {label}
              </button>
            ))}
          </div>
          {mode === "prefix" ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={prefix}
                onChange={(event) => setPrefix(event.target.value)}
                placeholder="前缀"
                autoComplete="off"
                className="h-10"
              />
              <div className="flex h-10 items-center rounded-lg border bg-background px-3 text-muted-foreground">
                @
              </div>
              <NativeSelect
                className="sm:min-w-48"
                value={domain}
                onChange={(event) => setDomain(event.target.value)}
                disabled={domains.length === 0}
              >
                {domains.length === 0 ? (
                  <NativeSelectOption value="">暂无域名</NativeSelectOption>
                ) : (
                  domains.map((item) => (
                    <NativeSelectOption key={item.id} value={item.name}>
                      {item.name}
                    </NativeSelectOption>
                  ))
                )}
              </NativeSelect>
            </div>
          ) : (
            <Input
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="abc@example.com"
              autoComplete="off"
              className="h-10"
            />
          )}
          <Button
            type="submit"
            className="mt-4 h-10 w-full"
            disabled={
              pending ||
              (mode === "prefix" && (!domain || !prefix.trim())) ||
              (mode === "address" && !address.trim())
            }
          >
            <SearchIcon data-icon="inline-start" />
            {pending ? "正在查询" : "查询"}
          </Button>
        </form>
        {notice && (
          <p className="mt-4 text-sm leading-6 text-muted-foreground">
            {notice}
          </p>
        )}
        {messages && messages.length > 0 && (
          <div className="mt-5 flex flex-col gap-3">
            {messages.map((message) => (
              <button
                key={message.id}
                type="button"
                className="rounded-xl border bg-background p-4 text-start transition-colors hover:bg-muted/50"
                onClick={() => setSelected(message)}
              >
                <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                  <span>{formatTime(message.receivedAt)}</span>
                  <span className="truncate">{message.from}</span>
                </div>
                <div className="mt-2 font-medium">{message.subject}</div>
                <div className="mt-1 truncate text-sm text-muted-foreground">
                  收件人 {message.to.join("、") || "—"}
                </div>
                {message.codes.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {message.codes.map((code) => (
                      <span
                        key={code}
                        className="rounded-md bg-muted px-2 py-1 font-mono text-base tracking-wider"
                      >
                        {code}
                      </span>
                    ))}
                  </div>
                )}
              </button>
            ))}
          </div>
        )}
      </section>
      <Sheet
        open={Boolean(selected)}
        onOpenChange={(open) => !open && setSelected(null)}
      >
        <SheetContent className="w-full sm:max-w-2xl">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle>{selected.subject}</SheetTitle>
                <SheetDescription>
                  {formatTime(selected.receivedAt)}
                </SheetDescription>
              </SheetHeader>
              <div className="flex flex-col gap-3 px-4 text-sm">
                <p>
                  发件人{" "}
                  {selected.fromName
                    ? `${selected.fromName} <${selected.from}>`
                    : selected.from || "—"}
                </p>
                <p>收件人 {selected.to.join("、") || "—"}</p>
                {selected.cc.length > 0 && <p>抄送 {selected.cc.join("、")}</p>}
                {selected.codes.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {selected.codes.map((code) => (
                      <Button
                        key={code}
                        variant="outline"
                        onClick={() => void copy(code)}
                      >
                        <CopyIcon data-icon="inline-start" />
                        <span className="font-mono text-base">{code}</span>
                      </Button>
                    ))}
                  </div>
                )}
              </div>
              {selected.contentType === "html" && selected.content ? (
                <iframe
                  title="邮件原文"
                  sandbox=""
                  srcDoc={selected.content}
                  className="mx-4 mb-4 min-h-96 flex-1 rounded-lg border bg-background"
                />
              ) : (
                <pre className="mx-4 mb-4 overflow-auto rounded-lg border bg-muted/40 p-4 text-sm whitespace-pre-wrap">
                  {selected.content || "这封邮件没有正文。"}
                </pre>
              )}
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}
