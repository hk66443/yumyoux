export type DomainRecord = {
  name: string
  enabled: boolean
  mailboxId: string | null
}

export type DomainProblem = {
  code: "DOMAIN_UNKNOWN" | "SUFFIX_MISMATCH" | "DOMAIN_DISABLED" | "DOMAIN_UNBOUND" | "DOMAIN_FORBIDDEN"
  message: string
}

const EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase().replace(/^<|>$/g, "")
}

export function parseEmail(value: string): { local: string; domain: string; email: string } | null {
  const email = normalizeEmail(value)
  if (!EMAIL.test(email)) return null
  const at = email.lastIndexOf("@")
  const local = email.slice(0, at)
  const domain = email.slice(at + 1)
  if (!local || local.length > 64 || domain.length > 253) return null
  return { local, domain, email }
}

export function emailsIn(value: string): string[] {
  const found = value.match(/[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) ?? []
  return [...new Set(found.map((item) => normalizeEmail(item)).filter((item) => parseEmail(item)))]
}

export function classifyDomain(input: {
  fullAddress: boolean
  domain: DomainRecord | null
  allowed: boolean
}): DomainProblem | null {
  if (!input.domain) {
    return input.fullAddress
      ? { code: "SUFFIX_MISMATCH", message: "这个邮箱的后缀没有对应域名。" }
      : { code: "DOMAIN_UNKNOWN", message: "这个域名还没有添加。" }
  }
  if (!input.domain.enabled) return { code: "DOMAIN_DISABLED", message: "这个域名已停用。" }
  if (!input.domain.mailboxId) return { code: "DOMAIN_UNBOUND", message: "这个域名还没有绑定微软邮箱。" }
  if (!input.allowed) return { code: "DOMAIN_FORBIDDEN", message: "你不能查询这个域名。" }
  return null
}

export function senderAllowed(from: string, rules: { value: string; enabled: boolean }[]): boolean {
  const email = emailsIn(from)[0] ?? parseEmail(from)?.email
  if (!email) return false
  const domain = email.slice(email.lastIndexOf("@") + 1)
  const active = rules.filter((rule) => rule.enabled).map((rule) => rule.value.trim().toLowerCase())
  if (active.length === 0) return false
  return active.some((rule) => (rule.includes("@") ? rule === email : rule === domain))
}

export function matchesRecipient(
  target: string,
  input: { to: string[]; cc: string[]; headers: string[] },
  mailboxEmail?: string
): boolean {
  const wanted = parseEmail(target)?.email
  if (!wanted) return false
  const direct = [...input.to, ...input.cc].flatMap((value) => emailsIn(value))
  if (direct.includes(wanted)) return true
  const forwarded = input.headers.flatMap((value) => emailsIn(value))
  if (!forwarded.includes(wanted)) return false
  if (direct.length === 0) return true
  const mailbox = mailboxEmail ? parseEmail(mailboxEmail)?.email : undefined
  return Boolean(mailbox && direct.every((address) => address === mailbox))
}

export function withinWindow(iso: string, minutes: number, now: number): boolean {
  const time = Date.parse(iso)
  if (Number.isNaN(time)) return false
  return time >= now - minutes * 60_000 && time <= now + 60_000
}

export function dedupeByMessageId<T extends { messageId: string }>(items: T[]): T[] {
  const seen = new Set<string>()
  const result: T[] = []
  for (const item of items) {
    const key = item.messageId.trim().toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    result.push(item)
  }
  return result
}

export function buildAddress(prefix: string, domain: string): string {
  return `${prefix.trim()}@${domain.trim()}`.toLowerCase()
}

export function inboxAddress(input: {
  mode: string
  prefix?: string
  domain?: string
  address?: string
}): { email: string; domain: string } | { error: string } {
  const fullAddress = input.mode === "address"
  const prefix = input.prefix ?? ""
  if (!fullAddress && prefix.includes("@")) {
    return { error: "前缀里不能包含 @，请只写 @ 前面的部分。" }
  }
  const parsed = parseEmail(fullAddress ? (input.address ?? "") : `${prefix}@${input.domain ?? ""}`)
  if (!parsed) {
    return { error: fullAddress ? "请输入完整邮箱。" : "请填写前缀，并选择已经添加的域名。" }
  }
  return { email: parsed.email, domain: parsed.domain }
}
