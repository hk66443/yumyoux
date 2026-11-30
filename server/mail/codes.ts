const LABELED = /(?:验证码|校验码|(?:^|[^a-z])(?:code|otp))[^a-z0-9]{0,16}([a-z0-9]{4,8})(?![a-z0-9])/gi
const SIX = /(?<![0-9])([0-9]{6})(?![0-9])/g

export function extractCodes(text: string): string[] {
  const codes: string[] = []
  const push = (value: string) => {
    if (!codes.includes(value) && codes.length < 3) codes.push(value)
  }
  for (const match of text.matchAll(LABELED)) push(match[1])
  if (codes.length === 0) {
    for (const match of text.matchAll(SIX)) push(match[1])
  }
  return codes
}

export function htmlToText(value: string): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/\s+/g, " ")
    .trim()
}