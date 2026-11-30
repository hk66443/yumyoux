import { randomBytes } from "node:crypto"

const RESERVED = new Set([
  "account",
  "admin",
  "api",
  "auth",
  "dashboard",
  "domains",
  "errors",
  "favicon.ico",
  "health",
  "icon.svg",
  "inbox",
  "login",
  "logout",
  "logs",
  "mailboxes",
  "notifications",
  "settings",
  "sign-in",
  "signin",
  "static",
  "users",
  "whitelist",
])

export function normalizeAdminBase(input: string): string | null {
  const value = input.trim().toLowerCase()
  if (!/^[a-z0-9][a-z0-9-]{10,62}[a-z0-9]$/.test(value)) return null
  if (value.includes("--") || RESERVED.has(value)) return null
  return value
}

export function createAdminBase(): string {
  let out = ""
  while (out.length < 24) {
    out += randomBytes(24).toString("base64url").toLowerCase().replace(/[^a-z0-9]/g, "")
  }
  return out.slice(0, 24)
}