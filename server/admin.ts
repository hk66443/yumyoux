import { audit } from "./audit"
import { encrypt, randomPassword } from "./crypto"
import { one, pgCode, query } from "./db"
import { ApiError } from "./http"
import { parseEmail } from "./mail/match"
import { parseImport } from "./mail/import-parse"
import { hashPassword } from "./passwords"
import { dropGuestSessions, dropUserSessions, type Actor } from "./session"
import { normalizeAdminBase } from "@/lib/admin-base"
import { describeAudit, describeQuery } from "./log-text"
import { purgeRetention } from "./retention"
import { getSettings, guestDomainIds } from "./settings"

const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function uniqueViolation(error: unknown): boolean {
  return pgCode(error) === "23505"
}

async function assertDomainIds(ids: string[]): Promise<string[]> {
  const unique = [...new Set(ids)]
  if (unique.some((id) => !UUID.test(id))) throw new ApiError(400, "BAD_DOMAIN", "有域名不存在。")
  if (unique.length === 0) return unique
  const rows = await query<{ id: string }>(`SELECT id FROM domains WHERE id = ANY($1::uuid[])`, [unique])
  if (rows.length !== unique.length) throw new ApiError(400, "BAD_DOMAIN", "有域名不存在。")
  return unique
}

function randomUsername(): string {
  return `user${Math.floor(Math.random() * 1_000_000)
    .toString()
    .padStart(6, "0")}`
}

export async function listMailboxes(
  search: string,
  status: string,
  offset: number
) {
  const where = [
    `($1::text = '' OR email ILIKE '%' || $1 || '%' ESCAPE '\\')`,
    `($2::text = '' OR status = $2)`,
  ]
  const term = search.replace(/[\\%_]/g, "\\$&")
  const params = [term, status]
  const total = await one<{ count: number }>(
    `SELECT count(*)::int AS count FROM mailboxes WHERE ${where.join(" AND ")}`,
    params
  )
  const rows = await query(
    `SELECT m.id, m.email, m.client_id, m.status, m.status_detail, m.note, m.created_at,
            (SELECT count(*)::int FROM domains d WHERE d.mailbox_id = m.id) AS domain_count
     FROM mailboxes m WHERE ${where.join(" AND ")} ORDER BY m.created_at DESC LIMIT 20 OFFSET $3`,
    [...params, offset]
  )
  return { rows, total: total?.count ?? 0 }
}

async function saveMailbox(
  input: {
    email: string
    password: string
    clientId: string
    refreshToken: string
    note: string
  },
  existingId?: string
) {
  const email = parseEmail(input.email)
  if (!email) throw new ApiError(400, "BAD_EMAIL", "请输入有效的微软邮箱。")
  if (!input.clientId || input.clientId.length > 200)
    throw new ApiError(400, "BAD_CLIENT", "Client ID 不正确。")
  if (input.note.length > 200)
    throw new ApiError(400, "BAD_NOTE", "备注不能超过 200 字。")
  if (!existingId) {
    if (!input.password || !input.refreshToken)
      throw new ApiError(400, "BAD_SECRET", "密码和 Refresh Token 都不能为空。")
    const id = crypto.randomUUID()
    try {
      await query(
        `INSERT INTO mailboxes (id, email, password_enc, client_id, refresh_token_enc, note) VALUES ($1,$2,$3,$4,$5,$6)`,
        [
          id,
          email.email,
          encrypt(input.password),
          input.clientId,
          encrypt(input.refreshToken),
          input.note,
        ]
      )
    } catch (error) {
      if (uniqueViolation(error)) throw new ApiError(409, "MAILBOX_EXISTS", "这个微软邮箱已经添加过。")
      throw error
    }
    return { id, email: email.email, created: true }
  }
  const current = await one<{ id: string }>(
    `SELECT id FROM mailboxes WHERE id = $1`,
    [existingId]
  )
  if (!current) throw new ApiError(404, "NOT_FOUND", "微软邮箱不存在。")
  await query(
    `UPDATE mailboxes SET client_id = $2, note = $3,
      password_enc = CASE WHEN $4::text = '' THEN password_enc ELSE $5 END,
      refresh_token_enc = CASE WHEN $6::text = '' THEN refresh_token_enc ELSE $7 END,
      graph_access_token_enc = CASE WHEN $4::text = '' AND $6::text = '' THEN graph_access_token_enc ELSE NULL END,
      graph_access_expires_at = CASE WHEN $4::text = '' AND $6::text = '' THEN graph_access_expires_at ELSE NULL END,
      imap_access_token_enc = CASE WHEN $4::text = '' AND $6::text = '' THEN imap_access_token_enc ELSE NULL END,
      imap_access_expires_at = CASE WHEN $4::text = '' AND $6::text = '' THEN imap_access_expires_at ELSE NULL END,
      updated_at = now()
     WHERE id = $1`,
    [
      existingId,
      input.clientId,
      input.note,
      input.password,
      input.password ? encrypt(input.password) : null,
      input.refreshToken,
      input.refreshToken ? encrypt(input.refreshToken) : null,
    ]
  )
  return { id: existingId, email: email.email, created: false }
}

export async function createMailbox(
  actor: Actor,
  input: {
    email: string
    password: string
    clientId: string
    refreshToken: string
    note: string
  }
) {
  const saved = await saveMailbox(input)
  await audit({
    actorId: actor.userId,
    actorName: actor.username,
    action: "mailbox.create",
    target: saved.email,
    detail: {
      email: saved.email,
      passwordChanged: true,
      refreshTokenChanged: true,
    },
  })
  return saved
}

export async function updateMailbox(
  actor: Actor,
  id: string,
  input: {
    password: string
    clientId: string
    refreshToken: string
    note: string
  }
) {
  const saved = await saveMailbox(
    {
      ...input,
      email:
        (
          await one<{ email: string }>(
            `SELECT email FROM mailboxes WHERE id = $1`,
            [id]
          )
        )?.email || "",
    },
    id
  )
  await audit({
    actorId: actor.userId,
    actorName: actor.username,
    action: "mailbox.update",
    target: saved.email,
    detail: {
      email: saved.email,
      passwordChanged: Boolean(input.password),
      refreshTokenChanged: Boolean(input.refreshToken),
    },
  })
  return saved
}

export async function importMailboxes(actor: Actor, text: string) {
  const parsed = parseImport(text)
  if (parsed.issues.length === 1 && parsed.issues[0].line === 0)
    throw new ApiError(400, "IMPORT_REJECTED", parsed.issues[0].message)
  let created = 0
  let updated = 0
  const emails: string[] = []
  for (const row of parsed.rows) {
    try {
      const existing = await one<{ id: string; note: string }>(
        `SELECT id, note FROM mailboxes WHERE email = $1`,
        [row.email]
      )
      if (existing) {
        await saveMailbox(
          {
            email: row.email,
            password: row.password,
            clientId: row.clientId,
            refreshToken: row.refreshToken,
            note: existing.note,
          },
          existing.id
        )
        updated += 1
      } else {
        await saveMailbox({
          email: row.email,
          password: row.password,
          clientId: row.clientId,
          refreshToken: row.refreshToken,
          note: "",
        })
        created += 1
      }
      if (emails.length < 50) emails.push(row.email)
    } catch (error) {
      parsed.issues.push({ line: row.line, message: error instanceof ApiError ? error.message : "这一行没有写入。" })
    }
  }
  await audit({
    actorId: actor.userId,
    actorName: actor.username,
    action: "mailbox.import",
    target: "mailboxes",
    detail: { created, updated, failed: parsed.issues.length, emails },
  })
  return {
    created,
    updated,
    failed: parsed.issues.length,
    issues: parsed.issues.slice(0, 20),
  }
}

export async function deleteMailbox(actor: Actor, id: string) {
  const row = await one<{ email: string; domains: number }>(
    `SELECT email, (SELECT count(*)::int FROM domains WHERE mailbox_id = mailboxes.id) AS domains FROM mailboxes WHERE id = $1`,
    [id]
  )
  if (!row) throw new ApiError(404, "NOT_FOUND", "微软邮箱不存在。")
  if (row.domains > 0)
    throw new ApiError(
      409,
      "MAILBOX_IN_USE",
      "还有域名绑在这个邮箱上，不能删除。"
    )
  await query(`DELETE FROM mailboxes WHERE id = $1`, [id])
  await audit({
    actorId: actor.userId,
    actorName: actor.username,
    action: "mailbox.delete",
    target: row.email,
    detail: { email: row.email },
  })
}

export async function listDomains(search: string, offset: number) {
  const term = search.replace(/[\\%_]/g, "\\$&")
  const total = await one<{ count: number }>(
    `SELECT count(*)::int AS count FROM domains WHERE ($1::text = '' OR name ILIKE '%' || $1 || '%' ESCAPE '\\')`,
    [term]
  )
  const rows = await query(
    `SELECT d.id, d.name, d.enabled, d.mailbox_id, m.email AS mailbox_email, d.created_at
     FROM domains d LEFT JOIN mailboxes m ON m.id = d.mailbox_id
     WHERE ($1::text = '' OR d.name ILIKE '%' || $1 || '%' ESCAPE '\\')
     ORDER BY d.created_at DESC LIMIT 20 OFFSET $2`,
    [term, offset]
  )
  return { rows, total: total?.count ?? 0 }
}

export async function saveDomain(
  actor: Actor,
  input: { id?: string; name: string; mailboxId: string; enabled: boolean }
) {
  const name = input.name.trim().toLowerCase()
  if (!DOMAIN.test(name))
    throw new ApiError(400, "BAD_DOMAIN", "请输入域名本身，不要带 @ 或网址。")
  const mailbox = await one(`SELECT id FROM mailboxes WHERE id = $1`, [
    input.mailboxId,
  ])
  if (!mailbox) throw new ApiError(400, "BAD_MAILBOX", "请选择一个微软邮箱。")
  if (!input.id) {
    const id = crypto.randomUUID()
    try {
      await query(
        `INSERT INTO domains (id, name, mailbox_id, enabled) VALUES ($1,$2,$3,$4)`,
        [id, name, input.mailboxId, input.enabled]
      )
    } catch (error) {
      if (uniqueViolation(error)) throw new ApiError(409, "DOMAIN_EXISTS", "这个域名已经添加过。")
      throw error
    }
    await audit({
      actorId: actor.userId,
      actorName: actor.username,
      action: "domain.create",
      target: name,
      detail: { name, enabled: input.enabled },
    })
    return { id }
  }
  let updated: { id: string }[]
  try {
    updated = await query(
      `UPDATE domains SET name = $2, mailbox_id = $3, enabled = $4, updated_at = now() WHERE id = $1 RETURNING id`,
      [input.id, name, input.mailboxId, input.enabled]
    )
  } catch (error) {
    if (uniqueViolation(error)) throw new ApiError(409, "DOMAIN_EXISTS", "这个域名已经添加过。")
    throw error
  }
  if (updated.length === 0) throw new ApiError(404, "NOT_FOUND", "域名不存在。")
  await audit({
    actorId: actor.userId,
    actorName: actor.username,
    action: "domain.update",
    target: name,
    detail: { name, enabled: input.enabled },
  })
  return { id: input.id }
}

export async function deleteDomain(actor: Actor, id: string) {
  const row = await one<{ name: string }>(
    `SELECT name FROM domains WHERE id = $1`,
    [id]
  )
  if (!row) throw new ApiError(404, "NOT_FOUND", "域名不存在。")
  await query(`DELETE FROM domains WHERE id = $1`, [id])
  await audit({
    actorId: actor.userId,
    actorName: actor.username,
    action: "domain.delete",
    target: row.name,
    detail: { name: row.name },
  })
}

export async function listRules(offset: number) {
  const total = await one<{ count: number }>(
    `SELECT count(*)::int AS count FROM sender_rules`
  )
  const rows = await query(
    `SELECT id, value, enabled, created_at FROM sender_rules ORDER BY created_at DESC LIMIT 20 OFFSET $1`,
    [offset]
  )
  return { rows, total: total?.count ?? 0 }
}

export async function saveRule(
  actor: Actor,
  input: { id?: string; value: string; enabled: boolean }
) {
  const value = input.value.trim().toLowerCase().replace(/^@+/, "")
  if (
    !value ||
    value.length > 200 ||
    value.includes(" ") ||
    (value.includes("@") ? !parseEmail(value) : !DOMAIN.test(value))
  ) {
    throw new ApiError(
      400,
      "BAD_RULE",
      "白名单填写完整邮箱，或只填写发件域名。"
    )
  }
  if (!input.id) {
    try {
      const id = crypto.randomUUID()
      await query(
        `INSERT INTO sender_rules (id, value, enabled) VALUES ($1,$2,$3)`,
        [id, value, input.enabled]
      )
      await audit({
        actorId: actor.userId,
        actorName: actor.username,
        action: "whitelist.create",
        target: value,
        detail: { value, enabled: input.enabled },
      })
      return { id }
    } catch (error) {
      if (uniqueViolation(error)) throw new ApiError(409, "RULE_EXISTS", "这条白名单已经存在。")
      throw error
    }
  }
  let updated: { id: string }[]
  try {
    updated = await query(
      `UPDATE sender_rules SET value = $2, enabled = $3 WHERE id = $1 RETURNING id`,
      [input.id, value, input.enabled]
    )
  } catch (error) {
    if (uniqueViolation(error)) throw new ApiError(409, "RULE_EXISTS", "这条白名单已经存在。")
    throw error
  }
  if (updated.length === 0) throw new ApiError(404, "NOT_FOUND", "白名单不存在。")
  await audit({
    actorId: actor.userId,
    actorName: actor.username,
    action: "whitelist.update",
    target: value,
    detail: { value, enabled: input.enabled },
  })
  return { id: input.id }
}

export async function deleteRule(actor: Actor, id: string) {
  const row = await one<{ value: string }>(
    `SELECT value FROM sender_rules WHERE id = $1`,
    [id]
  )
  if (!row) throw new ApiError(404, "NOT_FOUND", "白名单不存在。")
  await query(`DELETE FROM sender_rules WHERE id = $1`, [id])
  await audit({
    actorId: actor.userId,
    actorName: actor.username,
    action: "whitelist.delete",
    target: row.value,
    detail: { value: row.value },
  })
}

function domainIdsOf(value: unknown): string[] {
  const parsed = typeof value === "string" ? parseJsonArray(value) : value
  return Array.isArray(parsed)
    ? parsed.filter((item): item is string => typeof item === "string")
    : []
}

function parseJsonArray(value: string): unknown {
  try {
    return JSON.parse(value) as unknown
  } catch {
    return []
  }
}

export async function listUsers(search: string, offset: number) {
  const term = search.replace(/[\\%_]/g, "\\$&")
  const total = await one<{ count: number }>(
    `SELECT count(*)::int AS count FROM users WHERE ($1::text = '' OR username ILIKE '%' || $1 || '%' ESCAPE '\\')`,
    [term]
  )
  const rows = await query(
    `SELECT u.id, u.username, u.role, u.status, u.created_at,
            coalesce((SELECT json_agg(domain_id) FROM user_domains WHERE user_id = u.id), '[]'::json) AS domain_ids
     FROM users u WHERE ($1::text = '' OR u.username ILIKE '%' || $1 || '%' ESCAPE '\\')
     ORDER BY u.created_at DESC LIMIT 20 OFFSET $2`,
    [term, offset]
  )
  return {
    rows: rows.map((row) => ({
      ...row,
      domain_ids: domainIdsOf(row.domain_ids),
    })),
    total: total?.count ?? 0,
  }
}

async function activeAdmins(): Promise<number> {
  const row = await one<{ count: number }>(
    `SELECT count(*)::int AS count FROM users WHERE role = 'admin' AND status = 'active'`
  )
  return row?.count ?? 0
}

export async function createUser(
  actor: Actor,
  input: {
    random?: boolean
    username?: string
    password?: string
    role?: string
    domainIds?: string[]
  }
) {
  const role = input.role === "admin" ? "admin" : "user"
  let username = (input.username ?? "").trim()
  let password = input.password ?? ""
  if (input.random) {
    username = randomUsername()
    for (
      let i = 0;
      i < 5 &&
      (await one(`SELECT id FROM users WHERE username = $1`, [username]));
      i += 1
    )
      username = randomUsername()
    password = randomPassword()
  }
  if (!/^[A-Za-z0-9_]{3,32}$/.test(username))
    throw new ApiError(
      400,
      "BAD_USERNAME",
      "用户名使用 3 到 32 位字母、数字或下划线。"
    )
  if (password.length < 8 || password.length > 72)
    throw new ApiError(400, "BAD_PASSWORD", "密码至少 8 位。")
  const id = crypto.randomUUID()
  try {
    await query(
      `INSERT INTO users (id, username, password_hash, role) VALUES ($1,$2,$3,$4)`,
      [id, username, await hashPassword(password), role]
    )
  } catch (error) {
    if (uniqueViolation(error)) throw new ApiError(409, "USER_EXISTS", "这个用户名已经存在。")
    throw error
  }
  await replaceDomains(id, input.domainIds ?? [])
  await audit({
    actorId: actor.userId,
    actorName: actor.username,
    action: "user.create",
    target: username,
    detail: { username, role, passwordChanged: true },
  })
  return { id, username, password, role }
}

async function replaceDomains(userId: string, domainIds: string[]) {
  const unique = await assertDomainIds(domainIds)
  await query(`DELETE FROM user_domains WHERE user_id = $1`, [userId])
  for (const domainId of unique)
    await query(
      `INSERT INTO user_domains (user_id, domain_id) VALUES ($1,$2)`,
      [userId, domainId]
    )
}

export async function updateUser(
  actor: Actor,
  id: string,
  input: {
    role?: string
    status?: string
    password?: string
    domainIds?: string[]
  }
) {
  const user = await one<{
    id: string
    username: string
    role: string
    status: string
  }>(`SELECT id, username, role, status FROM users WHERE id = $1`, [id])
  if (!user) throw new ApiError(404, "NOT_FOUND", "用户不存在。")
  const role =
    input.role === "admin" || input.role === "user" ? input.role : user.role
  const status =
    input.status === "disabled" || input.status === "active"
      ? input.status
      : user.status
  if (actor.userId === id && (role !== "admin" || status !== "active"))
    throw new ApiError(400, "SELF_LOCKOUT", "不能停用或降级自己的管理员账号。")
  if (
    user.role === "admin" &&
    user.status === "active" &&
    (role !== "admin" || status !== "active") &&
    (await activeAdmins()) <= 1
  ) {
    throw new ApiError(400, "LAST_ADMIN", "至少保留一个启用的管理员。")
  }
  const password = input.password ?? ""
  if (password && (password.length < 8 || password.length > 72))
    throw new ApiError(400, "BAD_PASSWORD", "密码至少 8 位。")
  await query(
    `UPDATE users SET role = $2, status = $3, password_hash = CASE WHEN $4::text = '' THEN password_hash ELSE $5 END, updated_at = now() WHERE id = $1`,
    [
      id,
      role,
      status,
      password,
      password ? await hashPassword(password) : user.role,
    ]
  )
  if (input.domainIds) await replaceDomains(id, input.domainIds)
  if (password || role !== user.role || status !== user.status)
    await dropUserSessions(id)
  await audit({
    actorId: actor.userId,
    actorName: actor.username,
    action: "user.update",
    target: user.username,
    detail: {
      username: user.username,
      role,
      status,
      passwordChanged: Boolean(password),
    },
  })
}

export async function readSettings() {
  const settings = await getSettings()
  return {
    windowMinutes: settings.window_minutes,
    messageLimit: settings.message_limit,
    guestEnabled: settings.guest_enabled,
    guestPasswordSet: Boolean(settings.guest_password_enc),
    guestDomainIds: await guestDomainIds(),
    adminBase: settings.admin_base,
    historyKeepHours: settings.history_keep_hours,
    auditKeepDays: settings.audit_keep_days,
    queryKeepDays: settings.query_keep_days,
    serverLogHours: settings.server_log_hours,
    siteName: settings.site_name || "魔法少女",
    siteAvatar: settings.site_avatar || "",
  }
}

function cleanSiteName(value: string): string {
  const name = value.trim().replace(/\s+/g, " ")
  if ([...name].length < 1 || [...name].length > 32) throw new ApiError(400, "BAD_SITE", "网站名称需要 1 到 32 个字。")
  if (/[\u0000-\u001f]/.test(name)) throw new ApiError(400, "BAD_SITE", "网站名称格式不正确。")
  return name
}

function cleanAvatar(value: string): string {
  const avatar = value.trim()
  if (!avatar) return ""
  if (avatar.length > 300_000) throw new ApiError(400, "BAD_AVATAR", "头像请小于 200KB。")
  if (!/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=\r\n]+$/i.test(avatar))
    throw new ApiError(400, "BAD_AVATAR", "头像只接受 PNG、JPG、WEBP 或 GIF。")
  return avatar
}

export async function updateSettings(
  actor: Actor,
  input: {
    windowMinutes: number
    messageLimit: number
    guestEnabled: boolean
    guestPassword: string
    guestDomainIds: string[]
    adminBase: string
    historyKeepHours: number
    auditKeepDays: number
    queryKeepDays: number
    serverLogHours: number
    siteName: string
    siteAvatar: string
  }
) {
  if (
    !Number.isInteger(input.windowMinutes) ||
    input.windowMinutes < 1 ||
    input.windowMinutes > 60
  )
    throw new ApiError(400, "BAD_WINDOW", "时间窗为 1 到 60 分钟。")
  if (
    !Number.isInteger(input.messageLimit) ||
    input.messageLimit < 1 ||
    input.messageLimit > 20
  )
    throw new ApiError(400, "BAD_LIMIT", "邮件数量为 1 到 20。")
  if (!Number.isInteger(input.historyKeepHours) || input.historyKeepHours < 1 || input.historyKeepHours > 168)
    throw new ApiError(400, "BAD_RETENTION", "接码历史保留 1 到 168 小时。")
  if (!Number.isInteger(input.auditKeepDays) || input.auditKeepDays < 1 || input.auditKeepDays > 3650)
    throw new ApiError(400, "BAD_RETENTION", "审计日志保留 1 到 3650 天。")
  if (!Number.isInteger(input.queryKeepDays) || input.queryKeepDays < 1 || input.queryKeepDays > 3650)
    throw new ApiError(400, "BAD_RETENTION", "查询记录保留 1 到 3650 天。")
  if (!Number.isInteger(input.serverLogHours) || input.serverLogHours < 1 || input.serverLogHours > 168)
    throw new ApiError(400, "BAD_RETENTION", "服务端日志保留 1 到 168 小时。")
  const adminBase = normalizeAdminBase(input.adminBase)
  if (!adminBase)
    throw new ApiError(400, "BAD_ADMIN_PATH", "后台路径需要 12 到 64 位小写字母、数字或短横线，且不能使用保留词。")
  const siteName = cleanSiteName(input.siteName)
  const siteAvatar = cleanAvatar(input.siteAvatar)
  const current = await getSettings()
  if (input.guestEnabled && !input.guestPassword && !current.guest_password_enc)
    throw new ApiError(400, "GUEST_PASSWORD", "开启访问密码前，请先设置密码。")
  if (input.guestPassword && (input.guestPassword.length < 8 || input.guestPassword.length > 72))
    throw new ApiError(400, "GUEST_PASSWORD", "访问密码至少 8 位。")
  const passwordChanged = Boolean(input.guestPassword)
  await query(
    `UPDATE app_settings SET window_minutes = $1, message_limit = $2, guest_enabled = $3,
      guest_password_enc = CASE WHEN $4::text = '' THEN guest_password_enc ELSE $5 END,
      auth_lock_epoch = auth_lock_epoch + $6, admin_base = $7,
      history_keep_hours = $8, audit_keep_days = $9, query_keep_days = $10, server_log_hours = $11,
      site_name = $12, site_avatar = $13,
      updated_at = now() WHERE id = 1`,
    [
      input.windowMinutes,
      input.messageLimit,
      input.guestEnabled,
      input.guestPassword,
      input.guestPassword ? encrypt(input.guestPassword) : null,
      passwordChanged || input.guestEnabled !== current.guest_enabled ? 1 : 0,
      adminBase,
      input.historyKeepHours,
      input.auditKeepDays,
      input.queryKeepDays,
      input.serverLogHours,
      siteName,
      siteAvatar,
    ]
  )
  await purgeRetention({ auditKeepDays: input.auditKeepDays, queryKeepDays: input.queryKeepDays, historyKeepHours: input.historyKeepHours })
  const guestIds = await assertDomainIds(input.guestDomainIds)
  await query(`DELETE FROM guest_domains`)
  for (const domainId of guestIds)
    await query(`INSERT INTO guest_domains (domain_id) VALUES ($1)`, [domainId])
  if (passwordChanged || !input.guestEnabled) await dropGuestSessions()
  await audit({
    actorId: actor.userId,
    actorName: actor.username,
    action: "settings.update",
    target: "app",
    detail: {
      guestEnabled: input.guestEnabled,
      accessPasswordChanged: passwordChanged,
      adminPathChanged: adminBase !== current.admin_base,
      siteNameChanged: siteName !== (current.site_name || "魔法少女"),
      avatarChanged: siteAvatar !== (current.site_avatar || ""),
    },
  })
}

export async function listAudit(offset: number) {
  const total = await one<{ count: number }>(
    `SELECT count(*)::int AS count FROM audit_logs`
  )
  const rows = await query<{ id: string; at: Date; actor_name: string | null; action: string; target: string | null; detail: unknown }>(
    `SELECT id, at, actor_name, action, target, detail FROM audit_logs ORDER BY at DESC LIMIT 20 OFFSET $1`,
    [offset]
  )
  return {
    rows: rows.map((row) => ({ ...row, summary: describeAudit({ action: row.action, actorName: row.actor_name, target: row.target, detail: row.detail }) })),
    total: total?.count ?? 0,
  }
}

export async function listQueries(offset: number) {
  const total = await one<{ count: number }>(
    `SELECT count(*)::int AS count FROM query_logs`
  )
  const rows = await query<{ id: string; at: Date; actor_name: string; address: string; outcome: string; count: number }>(
    `SELECT id, at, actor_name, address, outcome, count FROM query_logs ORDER BY at DESC LIMIT 20 OFFSET $1`,
    [offset]
  )
  return {
    rows: rows.map((row) => ({ ...row, summary: describeQuery(row.outcome, row.count) })),
    total: total?.count ?? 0,
  }
}
export async function allDomains() {
  return query<{ id: string; name: string }>(
    "SELECT id, name FROM domains ORDER BY name"
  )
}

export async function allMailboxes() {
  return query<{ id: string; email: string }>(
    "SELECT id, email FROM mailboxes ORDER BY email"
  )
}
