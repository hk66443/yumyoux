import { cookies, headers } from "next/headers"

import { cookieSecure } from "@/lib/cookie-secure"

import { randomToken, sha256 } from "./crypto"
import { one, query } from "./db"

export type Actor = {
  sessionId: string
  kind: "user" | "guest"
  userId: string | null
  username: string
  role: "admin" | "user" | "guest"
}

const COOKIE = "session"
const MAX_AGE = 60 * 60 * 12

async function secureCookie(): Promise<boolean> {
  const header = await headers()
  return cookieSecure({
    env: process.env.COOKIE_SECURE,
    forwardedProto: header.get("x-forwarded-proto"),
    cfVisitor: header.get("cf-visitor"),
  })
}

export async function createSession(input: { userId: string | null; kind: "user" | "guest" }): Promise<string> {
  const token = randomToken()
  const id = crypto.randomUUID()
  await query(
    `INSERT INTO sessions (id, user_id, kind, token_hash, expires_at) VALUES ($1, $2, $3, $4, now() + interval '12 hours')`,
    [id, input.userId, input.kind, sha256(token)]
  )
  const jar = await cookies()
  jar.set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: await secureCookie(), path: "/", maxAge: MAX_AGE })
  return token
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies()
  jar.set(COOKIE, "", { httpOnly: true, sameSite: "lax", secure: await secureCookie(), path: "/", maxAge: 0 })
}

export async function destroyCurrentSession(): Promise<Actor | null> {
  const actor = await currentActor()
  const jar = await cookies()
  const token = jar.get(COOKIE)?.value
  if (token) await query(`DELETE FROM sessions WHERE token_hash = $1`, [sha256(token)])
  await clearSessionCookie()
  return actor
}

export async function currentActor(): Promise<Actor | null> {
  const jar = await cookies()
  const token = jar.get(COOKIE)?.value
  if (!token) return null
  const row = await one<{
    id: string
    kind: "user" | "guest"
    user_id: string | null
    username: string | null
    role: "admin" | "user" | null
    status: "active" | "disabled" | null
  }>(
    `SELECT s.id, s.kind, s.user_id, u.username, u.role, u.status
     FROM sessions s LEFT JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha256(token)]
  )
  if (!row) return null
  if (row.kind === "guest") return { sessionId: row.id, kind: "guest", userId: null, username: "guest", role: "guest" }
  if (!row.user_id || !row.username || !row.role || row.status !== "active") return null
  return { sessionId: row.id, kind: "user", userId: row.user_id, username: row.username, role: row.role }
}

export async function dropUserSessions(userId: string): Promise<void> {
  await query(`DELETE FROM sessions WHERE user_id = $1`, [userId])
}

export async function dropGuestSessions(): Promise<void> {
  await query(`DELETE FROM sessions WHERE kind = 'guest'`)
}