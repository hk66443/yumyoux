import { execFileSync } from "node:child_process"
import { mkdirSync, readFileSync } from "node:fs"
import { readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"

import { audit } from "./audit"
import { one, query } from "./db"
import type { Actor } from "./session"
import { ApiError } from "./http"
import { ciLabel, decideCi, fullSha, mergeReleases, parseChangelog, parseRepo, groupReleases, shortSha, updateBlocker, type CiState, type ReleaseNote } from "@/lib/release"

export type UpdateStatus = {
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

export type Heartbeat = { at: string; dirty: boolean | null; head: string; detail: string; docker?: boolean; workspace?: boolean }

export type RemoteRelease = {
  checkedAt: string
  repo: string
  version: string
  sha: string
  ci: CiState
  label: string
  releases: ReleaseNote[]
}

const EMPTY_STATUS: UpdateStatus = {
  id: "",
  phase: "idle",
  percent: 0,
  step: "",
  startedAt: null,
  finishedAt: null,
  error: null,
  logs: [],
  targetSha: "",
  targetVersion: "",
}

export function updateStateDir(): string {
  const dir = process.env.UPDATE_STATE_DIR || path.join(process.cwd(), "update-state")
  mkdirSync(dir, { recursive: true })
  return dir
}

function statePath(name: string): string {
  if (!/^[A-Za-z0-9._-]+$/.test(name)) throw new Error("bad state name")
  return path.join(/*turbopackIgnore: true*/ updateStateDir(), name)
}

async function readJson<T>(name: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(/*turbopackIgnore: true*/ statePath(name), "utf8")) as T
  } catch {
    return null
  }
}

async function writeJson(name: string, value: unknown): Promise<void> {
  const tmp = statePath(`.${name}.${process.pid}.tmp`)
  await writeFile(/*turbopackIgnore: true*/ tmp, JSON.stringify(value))
  await rename(/*turbopackIgnore: true*/ tmp, statePath(name))
}

function packageVersion(): string {
  try {
    const file = JSON.parse(readFileSync(path.join(process.cwd(), "package.json"), "utf8")) as { version?: string }
    return file.version || "0.1.0"
  } catch {
    return "0.1.0"
  }
}

export function currentRevision(): { version: string; sha: string } {
  const version = process.env.APP_VERSION || packageVersion()
  let sha = process.env.GIT_SHA && process.env.GIT_SHA !== "unknown" ? process.env.GIT_SHA : ""
  if (!sha) {
    try {
      sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim()
    } catch {
      sha = ""
    }
  }
  return { version, sha: fullSha(sha) ?? "" }
}

export async function readGithubRepo(): Promise<string> {
  const row = await one<{ github_repo: string | null }>(`SELECT github_repo FROM app_settings WHERE id = 1`)
  return (row?.github_repo || process.env.GITHUB_REPO || "").trim()
}

export async function saveGithubRepo(actor: Actor, value: string): Promise<string> {
  const text = value.trim()
  const repo = text ? parseRepo(text) : ""
  if (text && !repo) throw new ApiError(400, "BAD_REPO", "仓库格式应为 owner/name。")
  await query(`UPDATE app_settings SET github_repo = $1, updated_at = now() WHERE id = 1`, [repo])
  await audit({ actorId: actor.userId, actorName: actor.username, action: "update.repo", target: repo || "cleared" })
  return repo ?? ""
}

async function github(repo: string, suffix: string): Promise<unknown> {
  const headers: Record<string, string> = {
    accept: "application/vnd.github+json",
    "user-agent": "yumyoux",
    "x-github-api-version": "2022-11-28",
  }
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  const response = await fetch(`https://api.github.com/repos/${repo}${suffix}`, { headers, cache: "no-store", signal: AbortSignal.timeout(20000) })
  if (response.status === 404) throw new ApiError(404, "REPO_NOT_FOUND", "找不到这个 GitHub 仓库，或没有权限读取。")
  if (response.status === 401 || response.status === 403) throw new ApiError(502, "GITHUB", "GitHub 拒绝访问。公开仓库可以直接检查，私有仓库需要配置 GITHUB_TOKEN。")
  if (!response.ok) throw new ApiError(502, "GITHUB", "GitHub 暂时没有响应。")
  return response.json()
}

function decodeContent(payload: { content?: string; encoding?: string }): string {
  if (!payload.content) return ""
  if (payload.encoding === "base64") return Buffer.from(payload.content.replace(/\n/g, ""), "base64").toString("utf8")
  return payload.content
}

export async function checkGithub(actor: Actor): Promise<RemoteRelease> {
  const repo = parseRepo(await readGithubRepo())
  if (!repo) throw new ApiError(400, "BAD_REPO", "请先保存 GitHub 仓库，格式为 owner/name。")
  const commit = (await github(repo, "/commits/main")) as { sha?: string }
  const sha = fullSha(commit.sha ?? "")
  if (!sha) throw new ApiError(502, "GITHUB", "没有读到 main 的提交。")
  const [status, checks, manifest, changelog] = await Promise.all([
    github(repo, `/commits/${sha}/status`) as Promise<{ state?: string; total_count?: number }>,
    github(repo, `/commits/${sha}/check-runs`) as Promise<{ check_runs?: { status?: string; conclusion?: string | null }[] }>,
    github(repo, `/contents/package.json?ref=${sha}`) as Promise<{ content?: string; encoding?: string }>,
    github(repo, `/contents/CHANGELOG.md?ref=${sha}`).catch(() => null) as Promise<{ content?: string; encoding?: string } | null>,
  ])
  let version = ""
  try {
    version = String((JSON.parse(decodeContent(manifest)) as { version?: string }).version ?? "")
  } catch {
    version = ""
  }
  if (!/^\d+\.\d+\.\d+$/.test(version)) version = currentRevision().version
  const ci = decideCi({ status, checkRuns: checks.check_runs ?? [] })
  const remote: RemoteRelease = {
    checkedAt: new Date().toISOString(),
    repo,
    version,
    sha,
    ci,
    label: ciLabel(ci),
    releases: parseChangelog(changelog ? decodeContent(changelog) : ""),
  }
  await writeJson("remote.json", remote)
  await audit({ actorId: actor.userId, actorName: actor.username, action: "update.check", target: repo, detail: { sha: shortSha(sha), version, ci } })
  return remote
}

function localHistory(): ReleaseNote[] {
  try {
    return parseChangelog(readFileSync(path.join(process.cwd(), "CHANGELOG.md"), "utf8"))
  } catch {
    return []
  }
}

function helperView(heartbeat: Heartbeat | null): { online: boolean; ageMs: number | null; dirty: boolean | null; detail: string; docker: boolean; workspace: boolean } {
  if (!heartbeat?.at) return { online: false, ageMs: null, dirty: null, detail: "主机助手未连接", docker: false, workspace: false }
  const ageMs = Date.now() - new Date(heartbeat.at).getTime()
  const online = Number.isFinite(ageMs) && ageMs >= -5000 && ageMs < 15000
  return {
    online,
    ageMs: online ? Math.max(0, ageMs) : ageMs,
    dirty: online ? heartbeat.dirty : null,
    detail: online ? heartbeat.detail || "已同步" : "主机助手未响应",
    docker: online ? heartbeat.docker !== false : false,
    workspace: online ? heartbeat.workspace !== false : false,
  }
}

export async function updateView(overwrite = false) {
  const [repo, remote, heartbeat, status] = await Promise.all([
    readGithubRepo(),
    readJson<RemoteRelease>("remote.json"),
    readJson<Heartbeat>("heartbeat.json"),
    readJson<UpdateStatus>("status.json"),
  ])
  const current = currentRevision()
  const helper = helperView(heartbeat)
  const latest = remote && parseRepo(repo) === remote.repo ? remote : null
  const running = status?.phase === "running"
  return {
    repo,
    current: { version: current.version, sha: current.sha },
    latest: latest ? { version: latest.version, sha: latest.sha, ci: latest.ci, label: latest.label, checkedAt: latest.checkedAt } : null,
    helper,
    status: status ?? EMPTY_STATUS,
    history: groupReleases(mergeReleases(localHistory(), latest?.releases ?? [])),
    blocker: updateBlocker({
      helperOnline: helper.online,
      docker: helper.docker,
      workspace: helper.workspace,
      dirty: helper.dirty,
      overwrite,
      currentSha: current.sha,
      targetSha: latest?.sha ?? "",
      ci: latest?.ci ?? null,
      running,
    }),
  }
}

export async function requestUpdate(actor: Actor, overwrite: boolean): Promise<UpdateStatus> {
  const view = await updateView(overwrite)
  if (!view.latest) throw new ApiError(400, "UPDATE_STALE", "请先检查更新。")
  if (view.blocker) throw new ApiError(400, "UPDATE_BLOCKED", view.blocker)
  const fresh = await checkGithub(actor)
  const blocker = updateBlocker({
    helperOnline: view.helper.online,
    docker: view.helper.docker,
    workspace: view.helper.workspace,
    dirty: view.helper.dirty,
    overwrite,
    currentSha: view.current.sha,
    targetSha: fresh.sha,
    ci: fresh.ci,
    running: false,
  })
  if (blocker) throw new ApiError(400, "UPDATE_BLOCKED", blocker)
  const status: UpdateStatus = {
    id: crypto.randomUUID(),
    phase: "running",
    percent: 5,
    step: "已提交更新，正在等待主机助手",
    startedAt: new Date().toISOString(),
    finishedAt: null,
    error: null,
    logs: [{ at: new Date().toISOString(), message: "已接受更新请求，旧服务继续运行" }],
    targetSha: fresh.sha,
    targetVersion: fresh.version,
  }
  await writeJson("status.json", status)
  await writeJson("request.json", { id: status.id, repo: fresh.repo, sha: fresh.sha, version: fresh.version, overwrite, at: status.startedAt })
  await audit({
    actorId: actor.userId,
    actorName: actor.username,
    action: "update.start",
    target: fresh.repo,
    detail: { sha: shortSha(fresh.sha), version: fresh.version, overwrite },
  })
  return status
}
