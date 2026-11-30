import { describe, expect, it } from "vitest"

import { redactText, redactValue } from "../redact"
import { extractCodes } from "./codes"
import { parseImport } from "./import-parse"
import { buildAddress, classifyDomain, dedupeByMessageId, inboxAddress, matchesRecipient, parseEmail, senderAllowed, withinWindow } from "./match"
import { sanitizeHtml } from "./sanitize"

describe("addresses", () => {
  it("keeps plus tags and does not collapse them", () => {
    expect(parseEmail("A+B@XXX.com")?.email).toBe("a+b@xxx.com")
    expect(parseEmail("a+b@xxx.com")?.email).not.toBe(parseEmail("a@xxx.com")?.email)
    expect(buildAddress("abc", "XXX.com")).toBe("abc@xxx.com")
  })

  it("separates unknown, mismatch, disabled, unbound and forbidden", () => {
    expect(classifyDomain({ fullAddress: false, domain: null, allowed: true })?.code).toBe("DOMAIN_UNKNOWN")
    expect(classifyDomain({ fullAddress: true, domain: null, allowed: true })?.code).toBe("SUFFIX_MISMATCH")
    expect(classifyDomain({ fullAddress: false, domain: { name: "a.com", enabled: false, mailboxId: "1" }, allowed: true })?.code).toBe("DOMAIN_DISABLED")
    expect(classifyDomain({ fullAddress: false, domain: { name: "a.com", enabled: true, mailboxId: null }, allowed: true })?.code).toBe("DOMAIN_UNBOUND")
    expect(classifyDomain({ fullAddress: false, domain: { name: "a.com", enabled: true, mailboxId: "1" }, allowed: false })?.code).toBe("DOMAIN_FORBIDDEN")
  })
})

describe("mail filtering", () => {
  it("matches the full recipient and ignores the rest of the mailbox", () => {
    expect(matchesRecipient("a+b@xxx.com", { to: ["A@xxx.com"], cc: [], headers: ["a+b@xxx.com"] })).toBe(false)
    expect(matchesRecipient("abc@xxx.com", { to: ["ABC@xxx.com"], cc: ["other@xxx.com"], headers: [] })).toBe(true)
    expect(matchesRecipient("abc@xxx.com", { to: [], cc: [], headers: ["X-Original-To: abc@xxx.com"] })).toBe(true)
    expect(matchesRecipient("abc@xxx.com", { to: [], cc: [], headers: [] })).toBe(false)
    expect(matchesRecipient("abc@xxx.com", { to: ["user@outlook.com"], cc: [], headers: ["X-Original-To: abc@xxx.com"] }, "User@outlook.com")).toBe(true)
    expect(matchesRecipient("abc@xxx.com", { to: ["other@xxx.com"], cc: [], headers: ["X-Original-To: abc@xxx.com"] }, "user@outlook.com")).toBe(false)
    expect(matchesRecipient("a+b@xxx.com", { to: ["user@outlook.com"], cc: [], headers: ["a+b@xxx.com"] }, "user@outlook.com")).toBe(true)
    expect(matchesRecipient("a+b@xxx.com", { to: ["a@xxx.com"], cc: [], headers: ["a+b@xxx.com"] }, "user@outlook.com")).toBe(false)
  })

  it("treats an empty whitelist as closed and matches exact domains", () => {
    expect(senderAllowed("no-reply@mail.miora.design", [])).toBe(false)
    expect(senderAllowed("no-reply@mail.miora.design", [{ value: "mail.miora.design", enabled: true }])).toBe(true)
    expect(senderAllowed("no-reply@mail.miora.design", [{ value: "miora.design", enabled: true }])).toBe(false)
    expect(senderAllowed("no-reply@mail.miora.design", [{ value: "no-reply@mail.miora.design", enabled: true }])).toBe(true)
    expect(senderAllowed("no-reply@mail.miora.design", [{ value: "mail.miora.design", enabled: false }])).toBe(false)
    expect(senderAllowed("No Reply <no-reply@mail.miora.design>", [{ value: "mail.miora.design", enabled: true }])).toBe(true)
  })

  it("rejects an empty prefix without blaming the @ sign", () => {
    expect(inboxAddress({ mode: "prefix", prefix: "", domain: "xxx.com" })).toEqual({ error: "请填写前缀，并选择已经添加的域名。" })
    expect(inboxAddress({ mode: "prefix", prefix: "a@b", domain: "xxx.com" })).toEqual({ error: "前缀里不能包含 @，请只写 @ 前面的部分。" })
    expect(inboxAddress({ mode: "address", address: "abc@xxx.com" })).toEqual({ email: "abc@xxx.com", domain: "xxx.com" })
  })

  it("keeps one copy of a message id inside the window", () => {
    const now = Date.parse("2026-11-30T02:00:00Z")
    expect(withinWindow("2026-11-30T01:56:00Z", 5, now)).toBe(true)
    expect(withinWindow("2026-11-30T01:50:00Z", 5, now)).toBe(false)
    expect(dedupeByMessageId([{ messageId: "<A>" }, { messageId: "<a>" }, { messageId: "<B>" }])).toHaveLength(2)
  })
})

describe("codes and safety", () => {
  it("prefers a labeled code and otherwise uses six-digit codes", () => {
    expect(extractCodes("验证码：AB12，参考 998877")).toEqual(["AB12"])
    expect(extractCodes("code: 135790 ref 246801")).toEqual(["135790"])
    expect(extractCodes("订单 123456 已完成")).toEqual(["123456"])
    expect(extractCodes("encode 1234 later")).toEqual([])
  })

  it("removes scripts and remote images", () => {
    const clean = sanitizeHtml('<p onclick="x()">Hi</p><script>alert(1)</script><img src="https://example.com/a.png">')
    expect(clean).not.toContain("script")
    expect(clean).not.toContain("onclick")
    expect(clean).not.toContain("https://example.com")
  })

  it("parses import rows and keeps the last duplicate", () => {
    const parsed = parseImport("a@x.com----pw----client----token\na@x.com----pw2----client2----token2\nbad\n")
    expect(parsed.rows).toEqual([{ line: 2, email: "a@x.com", password: "pw2", clientId: "client2", refreshToken: "token2" }])
    expect(parsed.issues).toHaveLength(1)
  })

  it("redacts secrets from logs", () => {
    expect(redactText("Bearer abcdefghijklmnopqrstuvwxyz0123456789")).not.toContain("abcdefghijklmnopqrstuvwxyz")
    expect(redactValue({ refreshToken: "secret-value", email: "a@x.com" })).toMatchObject({ refreshToken: "[redacted]", email: "a@x.com" })
  })
})
