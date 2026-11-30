import { NextResponse } from "next/server"

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string
  ) {
    super(message)
  }
}

export function json(body: unknown, status = 200): NextResponse {
  const response = NextResponse.json(body, { status })
  response.headers.set("Cache-Control", "no-store")
  return response
}

export function fail(error: unknown): NextResponse {
  if (error instanceof ApiError) return json({ code: error.code, message: error.message }, error.status)
  console.error(error)
  return json({ code: "INTERNAL", message: "服务暂时不可用。" }, 500)
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = (await request.json()) as unknown
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("bad")
    return body as Record<string, unknown>
  } catch {
    throw new ApiError(400, "BAD_REQUEST", "请求格式不正确。")
  }
}

export function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

export function pageQuery(url: URL): { page: number; pageSize: number; offset: number } {
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1)
  return { page, pageSize: 20, offset: (page - 1) * 20 }
}