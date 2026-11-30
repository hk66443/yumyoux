export function databaseUrl(): string {
  return process.env.DATABASE_URL || "postgresql://mail:mail@127.0.0.1:5432/mail"
}

export function redisUrl(): string | null {
  return process.env.REDIS_URL || null
}

export function appSecret(): string {
  const secret = process.env.APP_SECRET
  if (secret && secret.length >= 16) return secret
  if (process.env.NODE_ENV === "production") throw new Error("APP_SECRET 未配置。")
  return "dev-only-secret-change-me"
}

export function cookieSecure(): boolean {
  return process.env.COOKIE_SECURE === "1"
}