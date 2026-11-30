"use client"

import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { shortSha, updateBlocker, type CiState } from "@/lib/release"
import { api, ClientError } from "@/lib/client"

type Status = {
  id: string
  phase: "idle" | "running" | "success" | "failed"
  percent: number
  step: string
  startedAt: string | null
  finishedAt: string | null
  error: string | null
  logs: { at: string; message: string }[]
  targetSha: string
  targetVersion: string
}

type View = {
  repo: string
  current: { version: string; sha: string }
  latest: { version: string; sha: string; ci: CiState; label: string } | null
  helper: { online: boolean; ageMs: number | null; dirty: boolean | null; detail: string; docker?: boolean; workspace?: boolean }
  status: Status
  history: { id: string; label: string; releases: { version: string; date: string; notes: string[] }[] }[]
}

function clock(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "--:--:--"
  return new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(date)
}

function elapsed(status: Status) {
  if (!status.startedAt) return "—"
  const end = status.finishedAt ? new Date(status.finishedAt).getTime() : Date.now()
  const seconds = Math.max(0, Math.round((end - new Date(status.startedAt).getTime()) / 1000))
  if (seconds < 60) return `${seconds} 秒`
  return `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`
}

export function UpdatePanel() {
  const [view, setView] = useState<View>()
  const [repo, setRepo] = useState("")
  const [overwrite, setOverwrite] = useState(false)
  const [busy, setBusy] = useState<"save" | "check" | "run" | null>(null)
  const [error, setError] = useState("")

  async function load() {
    const next = await api<View>("/api/update")
    setView(next)
    setRepo((current) => current || next.repo)
  }

  useEffect(() => {
    void load().catch((caught) => setError(caught instanceof ClientError ? caught.message : "更新信息没有加载出来。"))
  }, [])

  useEffect(() => {
    if (!view) return
    const timer = window.setInterval(() => {
      void load().catch(() => undefined)
    }, view.status.phase === "running" ? 1000 : 5000)
    return () => window.clearInterval(timer)
  }, [view?.status.phase])

  if (!view) return <p className="text-sm text-muted-foreground">{error || "正在加载更新信息"}</p>

  const blocker = updateBlocker({
    helperOnline: view.helper.online,
    docker: view.helper.docker,
    workspace: view.helper.workspace,
    dirty: view.helper.dirty,
    overwrite,
    currentSha: view.current.sha,
    targetSha: view.latest?.sha ?? "",
    ci: view.latest?.ci ?? null,
    running: view.status.phase === "running" || busy === "run",
  })
  const same = Boolean(view.latest && view.current.sha && view.latest.sha === view.current.sha)
  const latestLine = !view.latest
    ? "main 最新版本 尚未检查"
    : `main 最新版本 ${view.latest.version} · ${shortSha(view.latest.sha) || "未知"} · ${view.latest.label}${same ? " · 已是最新提交" : view.latest.ci === "passed" ? " · 可以更新" : ""}`
  const showJob = view.status.phase !== "idle" && (view.status.logs.length > 0 || view.status.step)
  const percent = view.status.phase === "success" ? 100 : view.status.percent
  const bar = view.status.phase === "failed" ? "bg-destructive" : "bg-emerald-600"

  async function act(kind: "save" | "check" | "run", task: () => Promise<void>) {
    setBusy(kind)
    setError("")
    try {
      await task()
      await load()
    } catch (caught) {
      setError(caught instanceof ClientError ? caught.message : "操作失败")
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-xl border bg-card">
        <h2 className="border-b px-5 py-4 text-base font-medium">更新系统</h2>
        <div className="flex flex-col gap-4 px-5 py-4 text-sm">
          <div>
            <div className="mb-2 text-muted-foreground">GitHub 更新仓库</div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input value={repo} placeholder="owner/name" onChange={(event) => setRepo(event.target.value)} className="sm:max-w-xs" />
              <Button variant="outline" disabled={busy !== null} onClick={() => void act("save", () => api("/api/update/repo", { method: "PUT", body: JSON.stringify({ repo }) }))}>{busy === "save" ? "正在保存" : "保存仓库"}</Button>
              <Button variant="outline" disabled={busy !== null || !repo.trim()} onClick={() => void act("check", async () => { await api("/api/update/repo", { method: "PUT", body: JSON.stringify({ repo }) }); await api("/api/update/check", { method: "POST" }) })}>{busy === "check" && <Spinner data-icon="inline-start" />}检查更新</Button>
            </div>
          </div>
          <p>当前版本 {view.current.version} · {shortSha(view.current.sha) || "未知"}</p>
          <p>{latestLine}</p>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="size-4 accent-primary" checked={overwrite} onChange={(event) => setOverwrite(event.target.checked)} disabled={view.status.phase === "running"} />
            覆盖本地源码修改
          </label>
          <p className="leading-6 text-muted-foreground">构建期间服务继续运行，切换时会短暂中断。原账号、密钥和部署配置保留，失败自动回滚；覆盖源码也必须通过 CI。</p>
          <div>
            <Button className="bg-emerald-600 text-white hover:bg-emerald-700" disabled={Boolean(blocker) || busy !== null} onClick={() => void act("run", () => api("/api/update/run", { method: "POST", body: JSON.stringify({ overwrite }) }))}>
              {busy === "run" || view.status.phase === "running" ? "正在更新" : "更新并重启"}
            </Button>
            {blocker && view.status.phase !== "running" && <p className="mt-2 text-muted-foreground">{blocker}</p>}
            {error && <p className="mt-2 text-destructive">{error}</p>}
          </div>
          {showJob && (
            <div className="flex flex-col gap-2 border-t pt-4">
              <div className="font-medium">{view.status.phase === "success" ? "更新成功" : view.status.phase === "failed" ? "更新失败" : view.status.step} · {percent}%</div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div className={`h-full ${bar} transition-all`} style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} />
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-muted-foreground">
                <span>总耗时 {elapsed(view.status)}</span>
                <span>{view.helper.online ? `主机状态 ${Math.max(0, Math.round((view.helper.ageMs ?? 0) / 1000))} 秒前已同步` : "主机状态 未连接"}</span>
              </div>
              <p>当前步骤：{view.status.step || "等待主机助手"}</p>
              {view.status.logs.length > 0 && (
                <div>
                  <div className="mb-2">活动日志（{view.status.logs.length} 条）</div>
                  <div className="max-h-72 overflow-auto rounded-lg border bg-muted/30 p-3 font-mono text-xs leading-6">
                    {view.status.logs.map((entry, index) => (
                      <div key={`${entry.at}-${index}`}>{clock(entry.at)} {entry.message}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
      <section className="rounded-xl border bg-card">
        <h2 className="border-b px-5 py-4 text-base font-medium">版本历史</h2>
        <div className="flex flex-col gap-3 px-5 py-4 text-sm">
          <p className="leading-6 text-muted-foreground">接码更新说明，从 v0.1.0 开始收录。展开版本系列和具体版本，查看每次更新。</p>
          {view.history.length === 0 && <p className="text-muted-foreground">还没有版本记录。</p>}
          {view.history.map((series) => (
            <details key={series.id} className="group rounded-lg border">
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-2"><span className="text-muted-foreground transition-transform group-open:rotate-90">›</span>{series.label}</span>
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{series.releases.length} 个版本</span>
              </summary>
              <div className="border-t">
                {series.releases.map((release) => (
                  <details key={release.version} className="border-b last:border-0">
                    <summary className="cursor-pointer px-4 py-3">v{release.version}{release.date ? ` · ${release.date}` : ""}</summary>
                    <ul className="list-disc space-y-1 px-8 pb-3 text-muted-foreground">
                      {release.notes.map((note) => <li key={note}>{note}</li>)}
                    </ul>
                  </details>
                ))}
              </div>
            </details>
          ))}
        </div>
      </section>
    </div>
  )
}
