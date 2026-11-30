export function isCrossSiteWrite(input: {
  method: string
  secFetchSite: string | null
  origin: string | null
  host: string | null
}): boolean {
  const method = input.method.toUpperCase()
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return false
  if (input.secFetchSite && input.secFetchSite !== "same-origin" && input.secFetchSite !== "none") return true
  if (!input.origin) return false
  try {
    return new URL(input.origin).host !== (input.host ?? "")
  } catch {
    return true
  }
}

export const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy": "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-src 'blob:'",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "Cross-Origin-Opener-Policy": "same-origin",
}
