import { redactText, redactValue } from "./redact"

export type LogLevel = "INFO" | "WARN" | "ERROR"

export type LogEntry = {
  at: string
  level: LogLevel
  message: string
  fields?: unknown
}

const buffer: LogEntry[] = []
let lastRedisWarn = 0

export function log(level: LogLevel, message: string, fields?: unknown): void {
  const entry: LogEntry = {
    at: new Date().toISOString(),
    level,
    message: redactText(message),
    ...(fields === undefined ? {} : { fields: redactValue(fields) }),
  }
  buffer.push(entry)
  if (buffer.length > 500) buffer.shift()
  const line = JSON.stringify(entry)
  if (level === "ERROR") console.error(line)
  else if (level === "WARN") console.warn(line)
  else console.info(line)
}

export function warnRedisOnce(): void {
  if (Date.now() - lastRedisWarn < 60_000) return
  lastRedisWarn = Date.now()
  log("WARN", "Redis 不可用，本次操作已降级到进程内存")
}

export function recentLogs(maxAgeMs = 24 * 60 * 60 * 1000): LogEntry[] {
  const cutoff = Date.now() - maxAgeMs
  return [...buffer].filter((entry) => Date.parse(entry.at) >= cutoff).reverse()
}
