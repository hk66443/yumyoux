import { createHash } from "node:crypto"

import { recordQuery } from "./audit"
import { rememberInbox } from "./history"
import { one, query } from "./db"
import { ApiError } from "./http"
import { extractCodes, htmlToText } from "./mail/codes"
import { classifyDomain, dedupeByMessageId, emailsIn, inboxAddress, matchesRecipient, parseEmail, senderAllowed } from "./mail/match"
import { loadMailboxMessages, type RawMessage } from "./mail/provider"
import { sanitizeHtml } from "./mail/sanitize"
import { cacheGet, cacheSet, counterHit } from "./redis"
import { type Actor } from "./session"
import { getSettings } from "./settings"

type DomainRow = { id: string; name: string; enabled: boolean; mailbox_id: string | null }

async function domainAllowed(actor: Actor, domainId: string): Promise<boolean> {
  if (actor.role === "admin") return true
  if (actor.role === "guest") return Boolean(await one(`SELECT domain_id FROM guest_domains WHERE domain_id = $1`, [domainId]))
  return Boolean(await one(`SELECT domain_id FROM user_domains WHERE user_id = $1 AND domain_id = $2`, [actor.userId, domainId]))
}

export async function inboxDomains(actor: Actor): Promise<{ id: string; name: string }[]> {
  if (actor.role === "admin") return query(`SELECT id, name FROM domains WHERE enabled = true AND mailbox_id IS NOT NULL ORDER BY name`)
  if (actor.role === "guest") {
    return query(
      `SELECT d.id, d.name FROM domains d JOIN guest_domains g ON g.domain_id = d.id
       WHERE d.enabled = true AND d.mailbox_id IS NOT NULL ORDER BY d.name`
    )
  }
  return query(
    `SELECT d.id, d.name FROM domains d JOIN user_domains u ON u.domain_id = d.id
     WHERE u.user_id = $1 AND d.enabled = true AND d.mailbox_id IS NOT NULL ORDER BY d.name`,
    [actor.userId]
  )
}

function present(message: RawMessage, target: string) {
  const text = message.contentType === "html" ? htmlToText(message.content) : message.content
  const wanted = parseEmail(target)?.email
  const direct = [...message.to, ...message.cc].flatMap((value) => emailsIn(value))
  const to = wanted && !direct.includes(wanted) ? [wanted, ...message.to] : message.to
  return {
    id: message.messageId,
    receivedAt: message.receivedAt,
    from: message.from,
    fromName: message.fromName,
    to,
    cc: message.cc,
    subject: message.subject,
    codes: extractCodes(`${message.subject}\n${text}`),
    contentType: message.contentType,
    content: message.contentType === "html" ? sanitizeHtml(message.content) : message.content,
  }
}

export async function searchInbox(actor: Actor, input: { mode: string; prefix?: string; domain?: string; address?: string }) {
  const resolved = inboxAddress(input)
  if ("error" in resolved) throw new ApiError(400, "BAD_ADDRESS", resolved.error)
  const fullAddress = input.mode === "address"

  const domain = await one<DomainRow>(`SELECT id, name, enabled, mailbox_id FROM domains WHERE name = $1`, [resolved.domain])
  const allowed = domain ? await domainAllowed(actor, domain.id) : false
  const problem = classifyDomain({
    fullAddress,
    domain: domain ? { name: domain.name, enabled: domain.enabled, mailboxId: domain.mailbox_id } : null,
    allowed,
  })
  if (problem || !domain?.mailbox_id) {
    await recordQuery({ actorId: actor.userId, actorName: actor.username, address: resolved.email, outcome: problem?.code ?? "DOMAIN_UNBOUND", count: 0 })
    throw new ApiError(400, problem?.code ?? "DOMAIN_UNBOUND", problem?.message ?? "这个域名还没有绑定微软邮箱。")
  }

  const settings = await getSettings()
  const rules = await query<{ value: string; enabled: boolean }>(`SELECT value, enabled FROM sender_rules ORDER BY value`)
  if (!rules.some((rule) => rule.enabled)) {
    await recordQuery({ actorId: actor.userId, actorName: actor.username, address: resolved.email, outcome: "whitelist", count: 0 })
    return { address: resolved.email, windowMinutes: settings.window_minutes, limit: settings.message_limit, notice: "发件人白名单为空，没有邮件会通过。", messages: [] }
  }

  const fingerprint = createHash("sha256").update(JSON.stringify(rules)).digest("hex").slice(0, 12)
  const cacheKey = `inbox:${actor.userId ?? actor.sessionId}:${resolved.email}:${settings.window_minutes}:${settings.message_limit}:${fingerprint}`
  const cached = await cacheGet(cacheKey)
  let cachedPayload: ReturnType<typeof payloadOf> | null = null
  if (cached) {
    try {
      cachedPayload = JSON.parse(cached) as ReturnType<typeof payloadOf>
    } catch {
      cachedPayload = null
    }
  }
  if (cachedPayload) {
    await rememberInbox(actor, { address: resolved.email, domain: resolved.domain, prefix: input.prefix ?? "", mode: input.mode, count: cachedPayload.messages.length })
    return cachedPayload
  }

  const hits = await counterHit(`quota:${actor.userId ?? actor.sessionId}`, 300)
  if (hits > 60) throw new ApiError(429, "RATE_LIMIT", "查询过于频繁，请稍后再试。")

  const mailbox = await one<{ email: string }>(`SELECT email FROM mailboxes WHERE id = $1`, [domain.mailbox_id])
  if (!mailbox) {
    await recordQuery({ actorId: actor.userId, actorName: actor.username, address: resolved.email, outcome: "DOMAIN_UNBOUND", count: 0 })
    throw new ApiError(400, "DOMAIN_UNBOUND", "这个域名还没有绑定微软邮箱。")
  }

  let raw: RawMessage[]
  try {
    raw = await loadMailboxMessages(domain.mailbox_id, settings.window_minutes, resolved.email)
  } catch (error) {
    await recordQuery({ actorId: actor.userId, actorName: actor.username, address: resolved.email, outcome: "error", count: 0 })
    throw error instanceof ApiError ? error : new ApiError(502, "MAIL_PROVIDER", error instanceof Error ? error.message : "邮件接口异常。")
  }

  const messages = dedupeByMessageId(raw)
    .filter((message) => matchesRecipient(resolved.email, message, mailbox.email) && senderAllowed(message.from, rules))
    .sort((left, right) => Date.parse(right.receivedAt) - Date.parse(left.receivedAt))
    .slice(0, settings.message_limit)
    .map((message) => present(message, resolved.email))
  const payload = payloadOf(resolved.email, settings.window_minutes, settings.message_limit, messages)
  await cacheSet(cacheKey, JSON.stringify(payload), messages.length === 0 ? 2 : 3)
  await recordQuery({ actorId: actor.userId, actorName: actor.username, address: resolved.email, outcome: messages.length ? "ok" : "empty", count: messages.length })
  await rememberInbox(actor, { address: resolved.email, domain: resolved.domain, prefix: input.prefix ?? "", mode: input.mode, count: messages.length })
  return payload
}

function payloadOf(address: string, windowMinutes: number, limit: number, messages: ReturnType<typeof present>[]) {
  return { address, windowMinutes, limit, notice: messages.length === 0 ? "这个时间窗内没有匹配的邮件。" : null, messages }
}
