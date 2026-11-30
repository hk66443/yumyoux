export function cookieSecure(input: {
  env?: string | null
  forwardedProto?: string | null
  cfVisitor?: string | null
}): boolean {
  const flag = String(input.env ?? "").trim().toLowerCase()
  if (flag === "1" || flag === "true") return true
  if (flag === "0" || flag === "false") return false
  const proto = String(input.forwardedProto ?? "").split(",")[0]?.trim().toLowerCase()
  if (proto === "https") return true
  const raw = String(input.cfVisitor ?? "").trim()
  if (!raw) return false
  try {
    const parsed = JSON.parse(raw) as { scheme?: unknown }
    return typeof parsed.scheme === "string" && parsed.scheme.toLowerCase() === "https"
  } catch {
    return false
  }
}
