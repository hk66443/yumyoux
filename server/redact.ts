const SECRET_KEY = /password|token|secret|authorization|cookie|refresh/i
const BEARER = /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi
const LONG_SECRET = /\b[A-Za-z0-9\-_]{40,}\b/g

export function redactText(value: string): string {
  return value.replace(BEARER, "Bearer [redacted]").replace(LONG_SECRET, "[redacted]")
}

export function redactValue(value: unknown): unknown {
  if (typeof value === "string") return redactText(value)
  if (Array.isArray(value)) return value.map((item) => redactValue(item))
  if (!value || typeof value !== "object") return value
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, SECRET_KEY.test(key) ? "[redacted]" : redactValue(item)])
  )
}