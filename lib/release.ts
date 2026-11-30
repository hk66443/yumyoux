export type CiState = "passed" | "pending" | "failed" | "missing"

export type ReleaseNote = { version: string; date: string; notes: string[] }

export type ReleaseSeries = { id: string; label: string; releases: ReleaseNote[] }

const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/

export function parseRepo(value: string): string | null {
  const text = value
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/\/$/, "")
  if (!REPO.test(text)) return null
  const [owner, name] = text.split("/")
  if (!owner || !name || owner === "." || name === "." || name === "..") return null
  return `${owner}/${name}`
}

export function shortSha(sha: string): string {
  const text = sha.trim().toLowerCase()
  if (!/^[0-9a-f]{7,64}$/.test(text)) return ""
  return text.slice(0, 12)
}

export function fullSha(sha: string): string | null {
  const text = sha.trim().toLowerCase()
  return /^[0-9a-f]{40}$/.test(text) ? text : null
}

export function compareVersion(left: string, right: string): number {
  const a = left.split(".").map((part) => Number(part) || 0)
  const b = right.split(".").map((part) => Number(part) || 0)
  const length = Math.max(a.length, b.length)
  for (let index = 0; index < length; index += 1) {
    const gap = (a[index] ?? 0) - (b[index] ?? 0)
    if (gap !== 0) return gap
  }
  return 0
}

export function parseChangelog(markdown: string): ReleaseNote[] {
  const releases: ReleaseNote[] = []
  let current: ReleaseNote | null = null
  for (const line of markdown.split(/\r?\n/)) {
    const heading = /^##\s+v?(\d+\.\d+\.\d+)\b(?:\s*[-–—]\s*(.+))?$/.exec(line.trim())
    if (heading) {
      current = { version: heading[1], date: (heading[2] ?? "").trim(), notes: [] }
      releases.push(current)
      continue
    }
    const item = /^[-*]\s+(.+)$/.exec(line.trim())
    if (item && current) current.notes.push(item[1].trim())
  }
  return releases
}

export function groupReleases(releases: ReleaseNote[]): ReleaseSeries[] {
  const map = new Map<string, ReleaseNote[]>()
  for (const release of releases) {
    const id = release.version.split(".").slice(0, 2).join(".")
    const list = map.get(id) ?? []
    list.push(release)
    map.set(id, list)
  }
  return [...map.entries()]
    .sort((left, right) => compareVersion(right[0] + ".0", left[0] + ".0"))
    .map(([id, items]) => ({
      id,
      label: `${id} 系列`,
      releases: [...items].sort((left, right) => compareVersion(right.version, left.version)),
    }))
}

export function mergeReleases(local: ReleaseNote[], remote: ReleaseNote[]): ReleaseNote[] {
  const map = new Map<string, ReleaseNote>()
  for (const release of [...local, ...remote]) {
    const existing = map.get(release.version)
    map.set(release.version, existing && existing.notes.length >= release.notes.length ? existing : release)
  }
  return [...map.values()]
}

type StatusPayload = { state?: string; total_count?: number }
type CheckRun = { status?: string; conclusion?: string | null }

export function decideCi(input: { status?: StatusPayload | null; checkRuns?: CheckRun[] | null }): CiState {
  const runs = (input.checkRuns ?? []).filter((run) => run.status)
  if (runs.length > 0) {
    if (runs.some((run) => run.status !== "completed")) return "pending"
    if (runs.every((run) => run.conclusion === "success" || run.conclusion === "skipped" || run.conclusion === "neutral")) return "passed"
    return "failed"
  }
  const total = input.status?.total_count ?? 0
  const state = input.status?.state
  if (total <= 0) return "missing"
  if (state === "success") return "passed"
  if (state === "pending") return "pending"
  return "failed"
}

export function ciLabel(state: CiState): string {
  if (state === "passed") return "CI 全部通过"
  if (state === "pending") return "CI 仍在运行"
  if (state === "failed") return "CI 未通过"
  return "没有 CI"
}

export function updateBlocker(input: {
  helperOnline: boolean
  docker?: boolean
  workspace?: boolean
  dirty: boolean | null
  overwrite: boolean
  currentSha: string
  targetSha: string
  ci: CiState | null
  running: boolean
}): string | null {
  if (input.running) return "更新正在进行。"
  if (!input.helperOnline) return "主机助手没有响应。请用 Docker Compose 部署后再更新。"
  if (input.docker === false) return "主机助手连不上 Docker，不能更新。"
  if (input.workspace === false) return "没有挂载部署目录，不能更新。"
  if (!input.targetSha) return "请先检查更新。"
  if (input.currentSha && input.targetSha === input.currentSha) return "已经是最新提交。"
  if (input.ci === "pending") return "CI 还在运行，通过后才能更新。"
  if (input.ci === "failed") return "CI 未通过，不能更新。"
  if (input.ci !== "passed") return "这个提交没有通过 CI，不能更新。"
  if (input.dirty === null) return "还不知道部署目录有没有本地修改，请等主机助手同步。"
  if (input.dirty && !input.overwrite) return "部署目录有本地修改。确认要覆盖后才能更新。"
  return null
}
