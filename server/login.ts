import { decrypt } from "./crypto"
import { one } from "./db"
import { ApiError } from "./http"
import { audit } from "./audit"
import { lockAfter } from "./auth-rate"
import { checkPassword } from "./passwords"
import { cacheDelete, cacheGet, cacheSet, clearAuthMemory, counterHit, readEpoch, writeEpoch } from "./redis"
import { createSession } from "./session"
import { getSettings } from "./settings"
import { timingSafeEqual } from "node:crypto"

async function syncEpoch(): Promise<void> {
  const settings = await getSettings()
  const seen = await readEpoch()
  if (seen !== settings.auth_lock_epoch) {
    clearAuthMemory()
    await writeEpoch(settings.auth_lock_epoch)
  }
}

async function tooMany(name: string): Promise<void> {
  if (await cacheGet(`auth:lock:user:${name}`)) throw new ApiError(429, "LOCKED", "尝试次数过多，请 15 分钟后再试。")
}

async function failed(name: string, reason: string): Promise<never> {
  const count = await counterHit(`auth:fail:user:${name}`, 15 * 60)
  if (lockAfter(count)) await cacheSet(`auth:lock:user:${name}`, "1", 15 * 60)
  await audit({ actorName: name, action: "auth.login_failed", target: name, detail: { username: name, reason } })
  throw new ApiError(reason === "locked" ? 429 : 401, reason === "locked" ? "LOCKED" : "INVALID_LOGIN", reason === "disabled" ? "账号已停用。" : "用户名或密码不正确。")
}

function same(left: string, right: string): boolean {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export async function login(input: { username?: string; password?: string; accessPassword?: string }): Promise<void> {
  await syncEpoch()
  if (typeof input.accessPassword === "string") {
    await tooMany("guest")
    const settings = await getSettings()
    if (!settings.guest_enabled || !settings.guest_password_enc) {
      await audit({ actorName: "guest", action: "auth.login_failed", target: "guest", detail: { username: "guest", reason: "disabled" } })
      throw new ApiError(403, "GUEST_DISABLED", "访问密码登录未开启。")
    }
    if (!same(input.accessPassword, decrypt(settings.guest_password_enc))) await failed("guest", "invalid")
    await cacheDelete([`auth:fail:user:guest`, `auth:lock:user:guest`])
    await createSession({ userId: null, kind: "guest" })
    await audit({ actorName: "guest", action: "auth.login", target: "guest", detail: { username: "guest" } })
    return
  }
  const username = (input.username ?? "").trim()
  const password = input.password ?? ""
  if (!username || !password) throw new ApiError(400, "BAD_REQUEST", "请输入用户名和密码。")
  await tooMany(username.toLowerCase())
  const user = await one<{ id: string; password_hash: string; status: string }>(`SELECT id, password_hash, status FROM users WHERE username = $1`, [username])
  if (!user || !(await checkPassword(password, user.password_hash))) await failed(username.toLowerCase(), "invalid")
  if (user && user.status !== "active") await failed(username.toLowerCase(), "disabled")
  await cacheDelete([`auth:fail:user:${username.toLowerCase()}`, `auth:lock:user:${username.toLowerCase()}`])
  await createSession({ userId: user!.id, kind: "user" })
  await audit({ actorId: user!.id, actorName: username, action: "auth.login", target: username, detail: { username } })
}