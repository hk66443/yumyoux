import { NextResponse, type NextRequest } from "next/server"

const PUBLIC_PATHS = new Set(["/sign-in", "/api/auth/login", "/api/auth/logout", "/api/auth/options", "/api/health"])

function secure(response: NextResponse) {
  response.headers.set("X-Content-Type-Options", "nosniff")
  response.headers.set("Referrer-Policy", "no-referrer")
  response.headers.set("X-Frame-Options", "DENY")
  return response
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (PUBLIC_PATHS.has(pathname) || pathname.startsWith("/_next") || pathname === "/icon.svg") return secure(NextResponse.next())
  if (!request.cookies.get("session")?.value) {
    if (pathname.startsWith("/api/")) return secure(NextResponse.json({ code: "UNAUTHENTICATED", message: "请先登录。" }, { status: 401 }))
    const url = request.nextUrl.clone()
    url.pathname = "/sign-in"
    return secure(NextResponse.redirect(url))
  }
  return secure(NextResponse.next())
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] }