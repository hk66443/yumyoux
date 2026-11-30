import { spawn } from "node:child_process"
import { mkdirSync, readFileSync, existsSync, copyFileSync, statSync, writeFileSync, createWriteStream } from "node:fs"
import { rename, writeFile } from "node:fs/promises"
import http from "node:http"
import path from "node:path"

const stateDir = process.env.UPDATE_STATE_DIR || "/update-state"
const workspace = process.env.WORKSPACE_DIR || "/workspace"
const project = process.env.COMPOSE_PROJECT_NAME || "mail-inbox"
mkdirSync(stateDir, { recursive: true })

function safeText(message) {
  return String(message || "")
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/\bgithub_pat_[A-Za-z0-9_]+\b/g, "[redacted]")
    .replace(/\bghp_[A-Za-z0-9]+\b/g, "[redacted]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 500)
}

function readJson(name) {
  try {
    return JSON.parse(readFileSync(path.join(stateDir, name), "utf8"))
  } catch {
    return null
  }
}

async function writeJson(name, value) {
  const tmp = path.join(stateDir, `.${name}.${process.pid}.tmp`)
  await writeFile(tmp, JSON.stringify(value))
  await rename(tmp, path.join(stateDir, name))
}

function decideCi(input) {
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

function run(command, args, options = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } })
    let stdout = ""
    let stderr = ""
    const keep = (current, chunk) => {
      const next = current + chunk.toString()
      return next.length > 24000 ? next.slice(-24000) : next
    }
    child.stdout.on("data", (chunk) => {
      stdout = keep(stdout, chunk)
      options.stdout?.write(chunk)
    })
    child.stderr.on("data", (chunk) => {
      stderr = keep(stderr, chunk)
    })
    let waitTimer
    let killTimer
    let done = false
    const finish = (code, error) => {
      if (done) return
      done = true
      if (waitTimer) clearInterval(waitTimer)
      if (killTimer) clearTimeout(killTimer)
      if (error) stderr = keep(stderr, error.message)
      resolve({ code: code ?? 1, out: stdout, err: stderr })
    }
    if (options.onWait) {
      const started = Date.now()
      waitTimer = setInterval(() => {
        void Promise.resolve(options.onWait(Math.round((Date.now() - started) / 1000))).catch(() => undefined)
      }, 15000)
    }
    if (options.timeout) killTimer = setTimeout(() => child.kill(), options.timeout)
    child.on("close", (code) => finish(code ?? 1))
    child.on("error", (error) => finish(1, error))
  })
}

function dockerApi(method, apiPath, body) {
  return new Promise((resolve, reject) => {
    const request = http.request(
      { socketPath: "/var/run/docker.sock", path: apiPath, method, headers: body ? { "content-type": "application/json" } : undefined },
      (response) => {
        const chunks = []
        response.on("data", (chunk) => chunks.push(chunk))
        response.on("end", () => resolve({ status: response.statusCode ?? 500, body: Buffer.concat(chunks).toString("utf8") }))
      }
    )
    request.setTimeout(120000, () => request.destroy(new Error("Docker 请求超时。")))
    request.on("error", reject)
    request.end(body ? JSON.stringify(body) : undefined)
  })
}

async function dockerJson(method, apiPath, body) {
  const response = await dockerApi(method, apiPath, body)
  if (response.status >= 300) throw new Error(safeText(response.body) || `Docker 返回 ${response.status}`)
  return response.body ? JSON.parse(response.body) : {}
}

function filters(labels) {
  return encodeURIComponent(JSON.stringify({ label: labels }))
}

function preferContainer(listed) {
  const named = listed.filter((item) => {
    const name = String(item.Names?.[0] || "").replace(/^\//, "")
    return !name.endsWith("-rollback") && !name.endsWith("-next")
  })
  const pool = named.length ? named : listed
  return pool.find((item) => item.State === "running") ?? pool[0]
}

async function findService(service) {
  const listed = await dockerJson("GET", `/containers/json?all=1&filters=${filters([`com.docker.compose.service=${service}`, `com.docker.compose.project=${project}`])}`)
  return preferContainer(listed)?.Id ?? ""
}

let status = readJson("status.json") ?? {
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

async function publish() {
  status.logs = (status.logs ?? []).slice(-200)
  await writeJson("status.json", status)
}

async function log(message, percent, step = message) {
  status.percent = percent
  status.step = step
  status.logs = [...(status.logs ?? []), { at: new Date().toISOString(), message: safeText(message) }]
  await publish()
}

function replaceEnv(env, updates) {
  const next = (env ?? []).filter((item) => !Object.keys(updates).some((key) => item.startsWith(`${key}=`)))
  for (const [key, value] of Object.entries(updates)) next.push(`${key}=${value}`)
  return next
}

function upsertEnv(file, updates) {
  if (!existsSync(file)) return
  let text = readFileSync(file, "utf8")
  for (const [key, value] of Object.entries(updates)) {
    if (!/^[A-Z0-9_]+$/.test(key) || /[\r\n]/.test(String(value))) continue
    const line = `${key}=${value}`
    const pattern = new RegExp(`^${key}=.*$`, "m")
    text = pattern.test(text) ? text.replace(pattern, line) : `${text.replace(/\s*$/, "")}\n${line}\n`
  }
  writeFileSync(file, text)
}

async function dockerReachable() {
  try {
    const response = await dockerApi("GET", "/_ping")
    return response.status === 200
  } catch {
    return false
  }
}

async function heartbeat() {
  let dirty = null
  let head = ""
  let detail = "已同步"
  const workspaceReady = existsSync(workspace)
  const dockerOk = await dockerReachable()
  if (!workspaceReady) detail = "没有挂载部署目录"
  else {
    const git = await run("git", ["-C", workspace, "status", "--porcelain"], { timeout: 4000 })
    if (git.code !== 0) {
      dirty = null
      detail = "部署目录还不是可用的 Git 仓库"
    } else {
      dirty = git.out.trim().length > 0
      const rev = await run("git", ["-C", workspace, "rev-parse", "HEAD"], { timeout: 4000 })
      head = rev.code === 0 ? rev.out.trim() : ""
      detail = dirty ? "部署目录有本地修改" : "已同步"
    }
  }
  if (!dockerOk) detail = "连不上 Docker"
  await writeJson("heartbeat.json", { at: new Date().toISOString(), dirty, head, detail, docker: dockerOk, workspace: workspaceReady })
}

async function github(repo, suffix) {
  const headers = { accept: "application/vnd.github+json", "user-agent": "yumyoux", "x-github-api-version": "2022-11-28" }
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  const response = await fetch(`https://api.github.com/repos/${repo}${suffix}`, { headers, signal: AbortSignal.timeout(20000) })
  if (!response.ok) throw new Error(`GitHub 返回 ${response.status}`)
  return response.json()
}

async function removeIfStopped(name) {
  const response = await dockerApi("GET", `/containers/${encodeURIComponent(name)}/json`)
  if (response.status === 404) return
  if (response.status >= 300) throw new Error(`无法查看容器 ${name}。`)
  const info = JSON.parse(response.body)
  if (info.State?.Running) throw new Error(`容器 ${name} 正在运行，已取消更新，以免停掉正在服务的容器。`)
  const removed = await dockerApi("DELETE", `/containers/${encodeURIComponent(name)}?force=1`)
  if (removed.status >= 300 && removed.status !== 404) throw new Error(`无法清理容器 ${name}。`)
}

function loopbackHost(ip) {
  const value = String(ip || "").trim()
  if (!value || value === "0.0.0.0" || value === "::" || value === "[::]") return "127.0.0.1"
  return value
}

function portBindings(info) {
  const bindings = {}
  for (const [port, maps] of Object.entries(info.NetworkSettings?.Ports ?? {})) {
    if (!Array.isArray(maps)) continue
    const next = maps.filter((item) => item?.HostPort).map((item) => ({ HostIp: loopbackHost(item.HostIp), HostPort: String(item.HostPort) }))
    if (next.length) bindings[port] = next
  }
  return bindings
}

function hostConfigFor(info) {
  const host = { ...info.HostConfig }
  for (const key of ["Mounts", "ConsoleSize", "Links", "VolumesFrom"]) delete host[key]
  const bindings = portBindings(info)
  if (Object.keys(bindings).length === 0) throw new Error("旧容器没有发布端口，不能保持原来的访问地址。")
  host.PortBindings = bindings
  const binds = Array.isArray(host.Binds) ? host.Binds.filter(Boolean) : []
  if (binds.length > 0) {
    host.Binds = binds
  } else {
    const mounts = []
    for (const mount of info.Mounts ?? []) {
      if (mount.Type === "volume" && mount.Name && mount.Destination) {
        mounts.push({ Type: "volume", Source: mount.Name, Target: mount.Destination, ReadOnly: mount.RW === false })
      } else if (mount.Type === "bind" && mount.Source && mount.Destination) {
        mounts.push({ Type: "bind", Source: mount.Source, Target: mount.Destination, ReadOnly: mount.RW === false })
      }
    }
    if (mounts.length === 0) throw new Error("旧容器没有挂载更新状态卷，不能安全替换。")
    delete host.Binds
    host.Mounts = mounts
  }
  return host
}

function endpointConfig(info, name, nextName, rollbackName) {
  const endpoints = {}
  for (const [network, value] of Object.entries(info.NetworkSettings?.Networks ?? {})) {
    if (!network || network === "host") continue
    const aliases = (value?.Aliases ?? []).filter((alias) => alias && alias !== name && alias !== nextName && alias !== rollbackName)
    endpoints[network] = aliases.length ? { Aliases: aliases } : {}
  }
  return endpoints
}

async function recreate(oldId, image, sha, version) {
  const info = await dockerJson("GET", `/containers/${oldId}/json`)
  const name = info.Name.replace(/^\//, "")
  const rollbackName = `${name}-rollback`
  const nextName = `${name}-next`
  await removeIfStopped(nextName)
  await removeIfStopped(rollbackName)
  const host = hostConfigFor(info)
  const endpoints = endpointConfig(info, name, nextName, rollbackName)
  const networks = Object.keys(endpoints)
  if (networks.length === 0) throw new Error("旧容器没有接入可用的 Docker 网络，不能安全替换。")
  host.NetworkMode = networks[0]
  const body = {
    Image: image,
    Env: replaceEnv(info.Config?.Env, { GIT_SHA: sha, APP_VERSION: version }),
    Cmd: info.Config?.Cmd,
    Entrypoint: info.Config?.Entrypoint,
    WorkingDir: info.Config?.WorkingDir,
    User: info.Config?.User,
    Labels: info.Config?.Labels,
    ExposedPorts: info.Config?.ExposedPorts,
    HostConfig: host,
  }
  let created
  try {
    created = await dockerJson("POST", `/containers/create?name=${encodeURIComponent(nextName)}`, {
      ...body,
      NetworkingConfig: { EndpointsConfig: endpoints },
    })
  } catch (error) {
    await removeIfStopped(nextName)
    try {
      created = await dockerJson("POST", `/containers/create?name=${encodeURIComponent(nextName)}`, body)
    } catch (fallback) {
      throw new Error(`${error instanceof Error ? error.message : "创建容器失败。"}；改走原网络也失败了：${fallback instanceof Error ? fallback.message : "创建失败。"}`)
    }
  }
  if (!created?.Id) throw new Error("Docker 没有返回新容器。")
  return { newId: created.Id, oldId, name, rollbackName }
}

async function switchOver(plan) {
  await dockerJson("POST", `/containers/${plan.oldId}/stop?t=20`)
  await dockerJson("POST", `/containers/${plan.oldId}/rename?name=${encodeURIComponent(plan.rollbackName)}`)
  await dockerJson("POST", `/containers/${plan.newId}/rename?name=${encodeURIComponent(plan.name)}`)
  await dockerJson("POST", `/containers/${plan.newId}/start`)
}

async function restoreDatabase(postgres) {
  const target = path.join(stateDir, "backup.sql")
  if (!existsSync(target)) return
  await run("docker", ["exec", postgres, "psql", "-U", "mail", "-d", "postgres", "-c", "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'mail' AND pid <> pg_backend_pid();"])
  const file = readFileSync(target)
  const child = spawn("docker", ["exec", "-i", postgres, "psql", "-U", "mail", "-d", "mail", "-v", "ON_ERROR_STOP=1", "-1"], { stdio: ["pipe", "pipe", "pipe"] })
  await new Promise((resolve, reject) => {
    let err = ""
    child.stderr.on("data", (chunk) => {
      err += chunk.toString()
    })
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(safeText(err) || "数据库回滚失败。"))))
    child.on("error", reject)
    child.stdin.on("error", reject)
    child.stdin.end(file)
  })
}

async function rollback(plan, postgres, previousSha) {
  await log("更新失败，正在回滚到切换前的版本", Math.min(status.percent || 80, 90), "正在回滚")
  if (plan?.newId) {
    await dockerApi("POST", `/containers/${plan.newId}/stop?t=10`)
    await dockerApi("DELETE", `/containers/${plan.newId}?force=1`)
  }
  if (plan?.oldId && plan?.name) {
    const info = await dockerJson("GET", `/containers/${plan.oldId}/json`).catch(() => null)
    if (info) {
      const currentName = info.Name.replace(/^\//, "")
      const moved = currentName !== plan.name || !info.State?.Running
      if (info.State?.Running && currentName !== plan.name) await dockerApi("POST", `/containers/${plan.oldId}/stop?t=20`)
      if (moved && postgres) {
        try {
          await restoreDatabase(postgres)
        } catch (error) {
          await log(`数据库回滚没有完成：${error instanceof Error ? error.message : "未知错误"}`, status.percent)
        }
      }
      if (currentName !== plan.name) await dockerJson("POST", `/containers/${plan.oldId}/rename?name=${encodeURIComponent(plan.name)}`)
      const again = await dockerJson("GET", `/containers/${plan.oldId}/json`)
      if (!again.State?.Running) await dockerJson("POST", `/containers/${plan.oldId}/start`)
    }
  }
  if (previousSha && /^[0-9a-f]{40}$/.test(previousSha)) await run("git", ["-C", workspace, "reset", "--hard", previousSha])
  const envBackup = path.join(stateDir, "env.backup")
  if (existsSync(envBackup) && !existsSync(path.join(workspace, ".env"))) copyFileSync(envBackup, path.join(workspace, ".env"))
}

async function waitHealthy(containerId) {
  const started = Date.now()
  let marked = 0
  while (Date.now() - started < 120000) {
    const info = await dockerJson("GET", `/containers/${containerId}/json`)
    if (!info.State?.Running) throw new Error(info.State?.Error || "新服务启动后退出了。")
    const probe = await run("docker", ["exec", containerId, "node", "-e", "fetch('http://127.0.0.1:3000/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"])
    if (probe.code === 0) return
    const seconds = Math.round((Date.now() - started) / 1000)
    if (seconds >= marked + 5) {
      marked = seconds
      await log(`等待健康检查，已持续 ${seconds} 秒；主机助手仍在响应`, 92, "正在等待健康检查")
    }
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  throw new Error("新服务健康检查超时。")
}

async function imageId(tag) {
  const inspected = await run("docker", ["image", "inspect", tag, "--format", "{{.Id}}"])
  const id = inspected.out.trim()
  if (inspected.code !== 0 || !id) return ""
  return id
}

async function prepareImage(repo, sha, version) {
  const remote = `ghcr.io/${repo.toLowerCase()}:${sha}`
  if (process.env.GITHUB_TOKEN) {
    const login = spawn("docker", ["login", "ghcr.io", "-u", repo.split("/")[0], "--password-stdin"], { stdio: ["pipe", "pipe", "pipe"] })
    let loginErr = ""
    login.stderr.on("data", (chunk) => {
      loginErr += chunk.toString()
    })
    login.stdin.end(process.env.GITHUB_TOKEN)
    const loginCode = await new Promise((resolve) => login.on("close", resolve))
    if (loginCode !== 0) await log(`仓库登录没有成功，改为检查本地构建。${safeText(loginErr)}`, 42)
  }
  await log("正在拉取与本次提交对应的镜像", 45, "正在拉取镜像")
  const pulled = await run("docker", ["pull", remote], {
    onWait: (seconds) => log(`仍在拉取镜像，已持续 ${seconds} 秒，旧服务继续运行`, 48, "正在拉取镜像"),
  })
  if (pulled.code === 0) {
    const label = await run("docker", ["image", "inspect", remote, "--format", "{{ index .Config.Labels \"org.opencontainers.image.revision\" }}"])
    if (label.out.trim() === sha) {
      const tagged = await run("docker", ["tag", remote, "mail-inbox-app:next"])
      if (tagged.code === 0) {
        await log("镜像提交已核对，跳过本机构建", 70)
        return
      }
    }
    await log("镜像没有通过提交核对，改为本机构建", 50)
  } else {
    await log("没有可用的预构建镜像，正在本机构建，旧服务继续运行", 50, "正在构建镜像")
  }
  const built = await run(
    "docker",
    ["build", "-f", path.join(workspace, "Dockerfile"), "-t", "mail-inbox-app:next", "--build-arg", `GIT_SHA=${sha}`, "--build-arg", `APP_VERSION=${version}`, workspace],
    { onWait: (seconds) => log(`仍在构建镜像，已持续 ${seconds} 秒，旧服务继续运行`, 62, "正在构建镜像") }
  )
  if (built.code !== 0) throw new Error(`镜像构建失败。${safeText(built.err || built.out)}`)
  await log("构建完成", 75)
}

async function dumpDatabase() {
  const postgres = await findService("postgres")
  if (!postgres) throw new Error("没有找到数据库容器，已取消更新。")
  const target = path.join(stateDir, "backup.sql")
  const file = createWriteStream(target)
  let streamError = null
  file.on("error", (error) => {
    streamError = error
  })
  const result = await run("docker", ["exec", postgres, "pg_dump", "-U", "mail", "-d", "mail", "--clean", "--if-exists", "--no-owner", "--no-acl"], { stdout: file })
  await new Promise((resolve, reject) => file.end((error) => (error ? reject(error) : resolve())))
  if (streamError) throw streamError
  const text = readFileSync(target, "utf8")
  if (result.code !== 0 || !text.includes("PostgreSQL database dump") || statSync(target).size < 200) throw new Error("数据库备份校验失败，已取消切换。")
  return postgres
}

async function configureGit() {
  await run("git", ["config", "--global", "safe.directory", "*"])
  await run("git", ["config", "--global", "core.autocrlf", "false"])
  await run("git", ["config", "--global", "core.filemode", "false"])
}

async function syncSource(repo, sha, overwrite) {
  if (!existsSync(workspace)) throw new Error("没有挂载部署目录，不能更新源码。")
  const existing = await run("git", ["-C", workspace, "rev-parse", "--is-inside-work-tree"])
  if (existing.code !== 0) {
    if (!overwrite) throw new Error("部署目录还不是 Git 仓库。勾选覆盖本地源码修改后再更新。")
    const init = await run("git", ["-C", workspace, "init"])
    if (init.code !== 0) throw new Error("无法初始化部署目录的 Git 仓库。")
  }
  const dirty = await run("git", ["-C", workspace, "status", "--porcelain"])
  if (dirty.code !== 0) throw new Error("读不到部署目录的 Git 状态。")
  if (dirty.out.trim() && !overwrite) throw new Error("部署目录有本地修改。勾选覆盖后才能更新。")
  const previous = await run("git", ["-C", workspace, "rev-parse", "HEAD"])
  const previousSha = previous.code === 0 ? previous.out.trim() : ""
  await log("正在连接 GitHub 并获取源码", 15)
  const args = ["-C", workspace]
  if (process.env.GITHUB_TOKEN) args.push("-c", `http.extraheader=AUTHORIZATION: bearer ${process.env.GITHUB_TOKEN}`)
  args.push("fetch", `https://github.com/${repo}.git`, "main")
  const fetched = await run("git", args, {
    onWait: (seconds) => log(`仍在获取源码，已持续 ${seconds} 秒，旧服务继续运行`, 18, "正在获取源码"),
  })
  if (fetched.code !== 0) throw new Error("拉取 GitHub 源码失败。仓库需要公开，或在环境变量里配置 GITHUB_TOKEN。")
  const head = await run("git", ["-C", workspace, "rev-parse", "FETCH_HEAD"])
  if (head.out.trim() !== sha) throw new Error("远端 main 已经变化，请重新检查更新。")
  await log("正在获取本次更新的固定提交", 25)
  await writeJson("checkpoint.json", { id: status.id, stage: "building", previousSha })
  const reset = await run("git", ["-C", workspace, "reset", "--hard", sha])
  if (reset.code !== 0) throw new Error("切换源码失败。")
  if (overwrite) await run("git", ["-C", workspace, "clean", "-fd", "-e", ".env", "-e", "update-state"])
  const envBackup = path.join(stateDir, "env.backup")
  if (existsSync(envBackup) && !existsSync(path.join(workspace, ".env"))) copyFileSync(envBackup, path.join(workspace, ".env"))
  await log("提交校验通过，正在准备构建", 32)
  return previousSha
}

function treeVersion() {
  try {
    const file = JSON.parse(readFileSync(path.join(workspace, "package.json"), "utf8"))
    return /^\d+\.\d+\.\d+$/.test(file.version || "") ? file.version : ""
  } catch {
    return ""
  }
}

async function confirmCi(repo, sha) {
  const [commitStatus, checks] = await Promise.all([github(repo, `/commits/${sha}/status`), github(repo, `/commits/${sha}/check-runs`)])
  const ci = decideCi({ status: commitStatus, checkRuns: checks.check_runs ?? [] })
  if (ci !== "passed") throw new Error(ci === "pending" ? "CI 还在运行，不能更新。" : "这个提交没有通过 CI，不能更新。")
  await log("CI 已通过，正在准备构建", 40)
}

async function perform(request) {
  const repo = String(request.repo || "")
  const sha = String(request.sha || "")
  const version = String(request.version || "")
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !/^[0-9a-f]{40}$/.test(sha) || !/^\d+\.\d+\.\d+$/.test(version)) throw new Error("更新请求不完整。")
  const disk = readJson("status.json")
  const prior = disk?.id === request.id ? disk : null
  status = {
    id: request.id,
    phase: "running",
    percent: prior?.percent || 5,
    step: prior?.step || "正在等待主机助手",
    startedAt: prior?.startedAt || new Date().toISOString(),
    finishedAt: null,
    error: null,
    logs: Array.isArray(prior?.logs) ? prior.logs : [],
    targetSha: sha,
    targetVersion: version,
  }
  await log("正在获取固定提交并构建镜像，旧服务继续运行", 10)
  const envFile = path.join(workspace, ".env")
  if (existsSync(envFile)) copyFileSync(envFile, path.join(stateDir, "env.backup"))
  await confirmCi(repo, sha)
  const previousSha = await syncSource(repo, sha, request.overwrite === true)
  const sourceVersion = treeVersion()
  if (sourceVersion && sourceVersion !== version) throw new Error("源码版本和检查结果不一致，请重新检查更新。")
  await prepareImage(repo, sha, sourceVersion || version)
  const builtId = await imageId("mail-inbox-app:next")
  if (!builtId) throw new Error("没有找到刚准备好的镜像。")
  const appId = await findService("app")
  if (!appId) throw new Error("没有找到应用容器。请先用 Docker Compose 部署。")
  await log("正在备份并校验数据库、密钥与部署配置", 80)
  const postgres = await dumpDatabase()
  const plan = await recreate(appId, builtId, sha, sourceVersion || version)
  await writeJson("checkpoint.json", { id: request.id, stage: "switched", ...plan, previousSha, postgres })
  await log("备份校验通过，正在停止旧服务并等待在途请求排空", 85)
  await switchOver(plan)
  await log("正在启动新服务并等待健康检查", 90, "正在等待健康检查")
  await waitHealthy(plan.newId)
  const tagged = await run("docker", ["tag", builtId, "mail-inbox-app:current"])
  if (tagged.code !== 0) await log("镜像标签没有更新，当前容器已经在使用新镜像", 98)
  try {
    upsertEnv(envFile, { GIT_SHA: sha, APP_VERSION: sourceVersion || version })
  } catch {
    await log("部署目录里的环境文件没有写上提交号，当前服务已经是新版本", 98)
  }
  const removed = await dockerApi("DELETE", `/containers/${plan.oldId}?force=1`)
  if (removed.status >= 300 && removed.status !== 404) await log("旧容器没有删掉，新服务已经在运行", 99)
  await writeJson("checkpoint.json", { id: request.id, stage: "done" })
  status.phase = "success"
  status.error = null
  status.finishedAt = new Date().toISOString()
  await log("更新成功，账号、密钥和部署配置已保留", 100, "更新成功，账号、密钥和部署配置已保留")
  return true
}

async function markFailed(message) {
  status.phase = "failed"
  status.error = safeText(message)
  status.finishedAt = new Date().toISOString()
  await log(status.error, status.percent || 100, "更新失败")
  if (status.id) await writeJson("handled.json", { id: status.id })
}

async function fail(error) {
  const message = error instanceof Error ? error.message : "更新失败。"
  const checkpoint = readJson("checkpoint.json")
  try {
    if (checkpoint?.id === status.id && checkpoint.stage === "switched") await rollback(checkpoint, checkpoint.postgres, checkpoint.previousSha)
    else if (checkpoint?.id === status.id && checkpoint.stage === "building" && /^[0-9a-f]{40}$/.test(checkpoint.previousSha || "")) {
      await run("git", ["-C", workspace, "reset", "--hard", checkpoint.previousSha])
      const envBackup = path.join(stateDir, "env.backup")
      if (existsSync(envBackup) && !existsSync(path.join(workspace, ".env"))) copyFileSync(envBackup, path.join(workspace, ".env"))
    }
    await writeJson("checkpoint.json", { id: status.id, stage: "done" })
  } catch (rollbackError) {
    await writeJson("checkpoint.json", { id: status.id, stage: "rollback-failed", error: safeText(rollbackError instanceof Error ? rollbackError.message : "回滚失败。") })
    await log(`回滚没有完成：${rollbackError instanceof Error ? rollbackError.message : "未知错误"}`, status.percent || 100)
  }
  await markFailed(message)
}

async function recover() {
  const checkpoint = readJson("checkpoint.json")
  if (!checkpoint || checkpoint.stage === "done" || checkpoint.stage === "rollback-failed") {
    if (status.phase === "running" && checkpoint?.stage !== "switched") {
      await markFailed("更新助手重启了，这次更新已中止。旧服务如果还没被切换，会继续运行。")
      await writeJson("checkpoint.json", { stage: "done" })
    }
    return
  }
  status.phase = "running"
  status.id = status.id || checkpoint.id || "recover"
  try {
    if (checkpoint.stage === "switched") {
      await rollback(checkpoint, checkpoint.postgres, checkpoint.previousSha)
      await markFailed("更新助手在切换过程中中断，已尝试回滚。")
    } else if (checkpoint.stage === "building" && /^[0-9a-f]{40}$/.test(checkpoint.previousSha || "")) {
      await run("git", ["-C", workspace, "reset", "--hard", checkpoint.previousSha])
      if (status.phase === "running") await markFailed("更新助手重启了，这次更新已中止。旧服务继续运行。")
    }
    await writeJson("checkpoint.json", { stage: "done" })
  } catch (error) {
    await writeJson("checkpoint.json", { stage: "rollback-failed", error: safeText(error instanceof Error ? error.message : "回滚失败。") })
    await markFailed(error instanceof Error ? error.message : "回滚失败。")
  }
}

let busy = false
let reload = false
async function tick() {
  if (busy || reload) return
  const request = readJson("request.json")
  const handled = readJson("handled.json")
  if (!request?.id || request.id === handled?.id) return
  busy = true
  try {
    reload = await perform(request)
  } catch (error) {
    await fail(error)
  } finally {
    if (request?.id) await writeJson("handled.json", { id: request.id })
    busy = false
  }
  if (reload) setTimeout(() => process.exit(0), 800)
}

let heartbeating = false
async function heartbeatSafe() {
  if (heartbeating) return
  heartbeating = true
  try {
    await heartbeat()
  } catch {
    // Keep the previous beat. The next interval tries again.
  } finally {
    heartbeating = false
  }
}

await configureGit()
await recover()
setInterval(() => {
  void heartbeatSafe()
}, 3000)
setInterval(() => {
  void tick().catch((error) => {
    console.error(safeText(error instanceof Error ? error.message : "tick failed"))
  })
}, 2000)
void heartbeatSafe()
