import { Pool, type QueryResultRow } from "pg"

import { databaseUrl } from "./env"

let pool: Pool | undefined

export function getPool(): Pool {
  pool ??= new Pool({ connectionString: databaseUrl(), max: 10 })
  return pool
}

export async function query<T extends QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  const result = await getPool().query<T>(text, params)
  return result.rows
}

export async function one<T extends QueryResultRow>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(text, params)
  return rows[0] ?? null
}

export function pgCode(error: unknown): string | undefined {
  if (typeof error === "object" && error && "code" in error) {
    const code = (error as { code?: unknown }).code
    return typeof code === "string" ? code : undefined
  }
  return undefined
}
