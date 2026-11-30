import { ImapFlow } from "imapflow"
import { simpleParser, type AddressObject } from "mailparser"

import { decrypt, encrypt } from "../crypto"
import { one, query } from "../db"
import { log } from "../log"
import { redactText } from "../redact"
import { dedupeByMessageId, emailsIn, matchesRecipient, withinWindow } from "./match"

export type RawMessage = {
  messageId: string
  graphId?: string
  receivedAt: string
  from: string
  fromName: string
  to: string[]
  cc: string[]
  subject: string
  contentType: "html" | "text"
  content: string
  headers: string[]
}

type MailboxRow = {
  id: string
  email: string
  client_id: string
  refresh_token_enc: string
  graph_access_token_enc: string | null
  graph_access_expires_at: Date | string | null
  imap_access_token_enc: string | null
  imap_access_expires_at: Date | string | null
}

const GRAPH_SCOPES = [
  "https://graph.microsoft.com/Mail.Read offline_access",
  "https://graph.microsoft.com/Mail.ReadWrite offline_access",
]
const IMAP_SCOPES = [
  "https://outlook.office.com/IMAP.AccessAsUser.All offline_access",
  "https://outlook.office.com/IMAP.AccessAsUser.All https://outlook.office.com/POP.AccessAsUser.All offline_access",
]
const FORWARD_HEADERS = new Set([
  "x-original-to",
  "x-forwarded-to",
  "x-cf-forwarded-to",
  "x-original-recipient",
  "x-forwarded-for",
  "delivered-to",
  "envelope-to",
  "x-envelope-to",
])
const locks = new Map<string, Promise<unknown>>()

class ProviderError extends Error {
  constructor(message: string, public auth: boolean) {
    super(message)
  }
}

function withLock<T>(id: string, task: () => Promise<T>): Promise<T> {
  const previous = locks.get(id) ?? Promise.resolve()
  const run = previous.then(task, task)
  locks.set(id, run)
  void run.finally(() => {
    if (locks.get(id) === run) locks.delete(id)
  })
  return run
}

async function loadMailbox(id: string): Promise<MailboxRow> {
  const row = await one<MailboxRow>(
    `SELECT id, email, client_id, refresh_token_enc, graph_access_token_enc, graph_access_expires_at, imap_access_token_enc, imap_access_expires_at
     FROM mailboxes WHERE id = $1`,
    [id]
  )
  if (!row) throw new ProviderError("微软邮箱不存在。", false)
  return row
}

async function exchange(clientId: string, refreshToken: string, scope: string): Promise<{ accessToken: string; refreshToken: string; expiresIn: number }> {
  let last: ProviderError | null = null
  for (const tenant of ["consumers", "common"]) {
    const response = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, grant_type: "refresh_token", refresh_token: refreshToken, scope }),
      signal: AbortSignal.timeout(15000),
    })
    const body = (await response.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string }
    if (response.ok && body.access_token) {
      return { accessToken: body.access_token, refreshToken: body.refresh_token || refreshToken, expiresIn: body.expires_in ?? 3600 }
    }
    const auth = body.error === "invalid_grant" || body.error === "interaction_required" || response.status === 401
    last = new ProviderError(auth ? "微软授权已失效。" : "微软令牌接口异常。", auth)
  }
  throw last ?? new ProviderError("微软令牌接口异常。", false)
}

async function exchangeAny(clientId: string, refreshToken: string, scopes: string[]): Promise<{ accessToken: string; refreshToken: string; expiresIn: number }> {
  let last: ProviderError | null = null
  for (const scope of scopes) {
    try {
      return await exchange(clientId, refreshToken, scope)
    } catch (error) {
      last = error instanceof ProviderError ? error : new ProviderError("微软令牌接口异常。", false)
    }
  }
  throw last ?? new ProviderError("微软令牌接口异常。", false)
}

async function accessToken(row: MailboxRow, kind: "graph" | "imap"): Promise<string> {
  const enc = kind === "graph" ? row.graph_access_token_enc : row.imap_access_token_enc
  const expiry = kind === "graph" ? row.graph_access_expires_at : row.imap_access_expires_at
  if (enc && expiry && new Date(expiry).getTime() > Date.now() + 60_000) return decrypt(enc)
  const current = await loadMailbox(row.id)
  const next = await exchangeAny(current.client_id, decrypt(current.refresh_token_enc), kind === "graph" ? GRAPH_SCOPES : IMAP_SCOPES)
  const expires = new Date(Date.now() + next.expiresIn * 1000)
  if (kind === "graph") {
    await query(
      `UPDATE mailboxes SET refresh_token_enc = $2, graph_access_token_enc = $3, graph_access_expires_at = $4, updated_at = now() WHERE id = $1`,
      [row.id, encrypt(next.refreshToken), encrypt(next.accessToken), expires]
    )
  } else {
    await query(
      `UPDATE mailboxes SET refresh_token_enc = $2, imap_access_token_enc = $3, imap_access_expires_at = $4, updated_at = now() WHERE id = $1`,
      [row.id, encrypt(next.refreshToken), encrypt(next.accessToken), expires]
    )
  }
  row.refresh_token_enc = encrypt(next.refreshToken)
  return next.accessToken
}

async function mark(id: string, status: "ok" | "auth_failed" | "api_error", detail: string | null): Promise<void> {
  await query(`UPDATE mailboxes SET status = $2, status_detail = $3, updated_at = now() WHERE id = $1`, [id, status, detail ? redactText(detail).slice(0, 200) : null])
}

function forwardingHeaders(headers: { name?: string; value?: string }[]): string[] {
  return headers.filter((header) => FORWARD_HEADERS.has((header.name || "").toLowerCase())).map((header) => header.value || "")
}

function graphMessage(message: {
  id?: string
  internetMessageId?: string
  receivedDateTime?: string
  subject?: string
  body?: { contentType?: string; content?: string }
  from?: { emailAddress?: { address?: string; name?: string } }
  toRecipients?: { emailAddress?: { address?: string } }[]
  ccRecipients?: { emailAddress?: { address?: string } }[]
  internetMessageHeaders?: { name?: string; value?: string }[]
}): RawMessage {
  return {
    graphId: message.id,
    messageId: message.internetMessageId || message.id || crypto.randomUUID(),
    receivedAt: message.receivedDateTime || new Date(0).toISOString(),
    from: message.from?.emailAddress?.address || "",
    fromName: message.from?.emailAddress?.name || "",
    to: (message.toRecipients ?? []).map((item) => item.emailAddress?.address || "").filter(Boolean),
    cc: (message.ccRecipients ?? []).map((item) => item.emailAddress?.address || "").filter(Boolean),
    subject: message.subject || "(无主题)",
    contentType: (message.body?.contentType || "").toLowerCase() === "text" ? "text" : "html",
    content: message.body?.content || "",
    headers: forwardingHeaders(message.internetMessageHeaders ?? []),
  }
}

type GraphMode = "filter" | "recent" | "plain"

async function graphCall(token: string, folder: string, minutes: number, mode: GraphMode): Promise<RawMessage[]> {
  const since = new Date(Date.now() - minutes * 60_000).toISOString().replace(/\.\d{3}Z$/, "Z")
  const url = new URL(`https://graph.microsoft.com/v1.0/me/mailFolders/${folder}/messages`)
  if (mode === "filter") url.searchParams.set("$filter", `receivedDateTime ge ${since}`)
  if (mode !== "plain") url.searchParams.set("$orderby", "receivedDateTime desc")
  url.searchParams.set("$top", "25")
  url.searchParams.set("$select", "id,subject,from,toRecipients,ccRecipients,receivedDateTime,body,internetMessageId")
  const response = await fetch(url, {
    headers: { authorization: `Bearer ${token}`, Prefer: 'outlook.timezone="UTC"' },
    signal: AbortSignal.timeout(20000),
  })
  if (response.status === 400 && mode === "filter") return graphCall(token, folder, minutes, "recent")
  if (response.status === 400 && mode === "recent") return graphCall(token, folder, minutes, "plain")
  if (response.status === 404 && folder !== "inbox") return []
  if (response.status === 429) throw new ProviderError("RETRY", false)
  if (!response.ok) throw new ProviderError(response.status === 401 ? "微软授权已失效。" : "微软邮件接口异常。", response.status === 401)
  const body = (await response.json()) as { value?: Parameters<typeof graphMessage>[0][] }
  return (body.value ?? []).map(graphMessage)
}

async function graphFolder(token: string, folder: string, minutes: number): Promise<RawMessage[]> {
  const load = async () => {
    const filtered = await graphCall(token, folder, minutes, "filter")
    const now = Date.now()
    if (filtered.some((message) => withinWindow(message.receivedAt, minutes, now))) return filtered
    return graphCall(token, folder, minutes, "recent")
  }
  try {
    return await load()
  } catch (error) {
    if (error instanceof ProviderError && error.message === "RETRY") {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      return load()
    }
    throw error
  }
}

async function enrichForwardingHeaders(token: string, messages: RawMessage[], target: string, mailboxEmail: string): Promise<void> {
  const pending = messages.filter((message) => message.graphId && !matchesRecipient(target, message, mailboxEmail)).slice(0, 40)
  for (let index = 0; index < pending.length; index += 20) {
    const chunk = pending.slice(index, index + 20)
    try {
      const response = await fetch("https://graph.microsoft.com/v1.0/$batch", {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({
          requests: chunk.map((message, item) => ({
            id: String(item),
            method: "GET",
            url: `/me/messages/${encodeURIComponent(message.graphId || "")}?$select=internetMessageHeaders`,
          })),
        }),
        signal: AbortSignal.timeout(20000),
      })
      if (!response.ok) continue
      const body = (await response.json()) as {
        responses?: { id?: string; status?: number; body?: { internetMessageHeaders?: { name?: string; value?: string }[] } }[]
      }
      for (const item of body.responses ?? []) {
        const message = chunk[Number(item.id)]
        if (!message || item.status !== 200) continue
        message.headers = forwardingHeaders(item.body?.internetMessageHeaders ?? [])
      }
    } catch {
      log("WARN", "转发头读取失败，改用已有收件人信息", { count: chunk.length })
    }
  }
}

function addressList(value: AddressObject | AddressObject[] | undefined): string[] {
  if (!value) return []
  const list = Array.isArray(value) ? value : [value]
  return list.flatMap((item) => item.value.map((entry) => entry.address || "")).filter(Boolean)
}

function instant(value: Date | string | undefined): Date | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value
  if (typeof value === "string") {
    const parsed = new Date(value)
    if (!Number.isNaN(parsed.getTime())) return parsed
  }
  return null
}

async function readImapFolder(client: ImapFlow, folder: string, minutes: number, required: boolean): Promise<RawMessage[]> {
  let lock: { release: () => void } | undefined
  try {
    lock = await client.getMailboxLock(folder)
  } catch (error) {
    if (required) throw error
    return []
  }
  try {
    const since = new Date(Date.now() - Math.max(minutes * 60_000, 2 * 24 * 60 * 60_000))
    const found = await client.search({ since })
    const latest = (found || []).slice(-40)
    if (latest.length === 0) return []
    const messages: RawMessage[] = []
    for await (const item of client.fetch(latest, { source: true, internalDate: true })) {
      if (!item.source) continue
      const parsed = await simpleParser(item.source)
      const headerValues = [...FORWARD_HEADERS].flatMap((name) => {
        const value = parsed.headers.get(name)
        if (!value) return []
        return (Array.isArray(value) ? value : [value]).map((entry) => String(entry))
      })
      const received = instant(item.internalDate) ?? (parsed.date ? instant(parsed.date) : null)
      if (!received) continue
      messages.push({
        messageId: parsed.messageId || String(item.uid),
        receivedAt: received.toISOString(),
        from: parsed.from?.value[0]?.address || emailsIn(parsed.from?.text ?? "")[0] || "",
        fromName: parsed.from?.value[0]?.name || "",
        to: addressList(parsed.to),
        cc: addressList(parsed.cc),
        subject: parsed.subject || "(无主题)",
        contentType: parsed.html ? "html" : "text",
        content: typeof parsed.html === "string" ? parsed.html : parsed.text || "",
        headers: headerValues,
      })
    }
    return messages
  } finally {
    lock?.release()
  }
}

async function readImap(row: MailboxRow, minutes: number): Promise<RawMessage[]> {
  const token = await accessToken(row, "imap")
  const client = new ImapFlow({
    host: "outlook.office365.com",
    port: 993,
    secure: true,
    auth: { user: row.email, accessToken: token },
    logger: false,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
  })
  try {
    await client.connect()
    const inbox = await readImapFolder(client, "INBOX", minutes, true)
    const junk = [...(await readImapFolder(client, "Junk", minutes, false)), ...(await readImapFolder(client, "Junk Email", minutes, false))]
    return [...inbox, ...junk]
  } finally {
    await client.logout().catch(() => undefined)
  }
}

async function readGraph(row: MailboxRow, minutes: number, target: string): Promise<RawMessage[]> {
  const token = await accessToken(row, "graph")
  const inbox = await graphFolder(token, "inbox", minutes)
  let junk: RawMessage[] = []
  let junkFailed = false
  try {
    junk = await graphFolder(token, "junkemail", minutes)
  } catch {
    junkFailed = true
    log("WARN", "垃圾箱暂时读不到，已继续使用收件箱", { mailbox: row.email })
  }
  const now = Date.now()
  const inWindow = dedupeByMessageId([...inbox, ...junk].filter((message) => withinWindow(message.receivedAt, minutes, now)))
  if (inWindow.length > 0) await enrichForwardingHeaders(token, inWindow, target, row.email)
  if (junkFailed && !inWindow.some((message) => matchesRecipient(target, message, row.email))) {
    throw new ProviderError("垃圾箱暂时读不到。", false)
  }
  if (inWindow.length === 0) return []
  return inWindow
}

export function loadMailboxMessages(mailboxId: string, minutes: number, target: string): Promise<RawMessage[]> {
  return withLock(mailboxId, async () => {
    const row = await loadMailbox(mailboxId)
    try {
      const graph = await readGraph(row, minutes, target)
      if (graph.length === 0 || graph.some((message) => matchesRecipient(target, message, row.email))) {
        await mark(row.id, "ok", null)
        return graph
      }
      try {
        const imap = await readImap(row, minutes)
        await mark(row.id, "ok", null)
        return dedupeByMessageId(imap.filter((message) => withinWindow(message.receivedAt, minutes, Date.now())))
      } catch {
        log("WARN", "IMAP 回退失败，已保留 Graph 的收件人核对结果", { mailbox: row.email })
        await mark(row.id, "ok", null)
        return []
      }
    } catch (graphError) {
      try {
        const imap = await readImap(row, minutes)
        await mark(row.id, "ok", null)
        return dedupeByMessageId(imap.filter((message) => withinWindow(message.receivedAt, minutes, Date.now())))
      } catch (imapError) {
        const auth = graphError instanceof ProviderError && graphError.auth
        const message = imapError instanceof Error ? imapError.message : "邮件接口异常。"
        await mark(row.id, auth ? "auth_failed" : "api_error", message)
        throw new ProviderError(auth ? "微软授权已失效，暂时读不到邮件。" : "邮件接口异常，请稍后再试。", auth)
      }
    }
  })
}
