import { parseEmail } from "./match"

export type ImportRow = {
  line: number
  email: string
  password: string
  clientId: string
  refreshToken: string
}

export type ImportIssue = { line: number; message: string }

const MAX_BYTES = 1_000_000
const MAX_LINES = 2000

export function parseImport(text: string): { rows: ImportRow[]; issues: ImportIssue[] } {
  if (Buffer.byteLength(text) > MAX_BYTES) return { rows: [], issues: [{ line: 0, message: "文件不能超过 1 MB。" }] }
  const lines = text.split(/\r?\n/)
  if (lines.filter((line) => line.trim()).length > MAX_LINES) return { rows: [], issues: [{ line: 0, message: "一次最多导入 2000 行。" }] }
  const rows: ImportRow[] = []
  const issues: ImportIssue[] = []
  lines.forEach((line, index) => {
    const value = line.trim()
    if (!value) return
    const parts = value.split("----")
    if (parts.length !== 4) {
      issues.push({ line: index + 1, message: "格式应为 账号----密码----Client ID----Refresh Token。" })
      return
    }
    const [account, password, clientId, refreshToken] = parts.map((part) => part.trim())
    const email = parseEmail(account)
    if (!email) issues.push({ line: index + 1, message: "账号不是有效邮箱。" })
    else if (!password || password.length > 200) issues.push({ line: index + 1, message: "密码不能为空，且不超过 200 个字符。" })
    else if (!clientId || clientId.length > 200) issues.push({ line: index + 1, message: "Client ID 不能为空，且不超过 200 个字符。" })
    else if (!refreshToken || refreshToken.length > 8000) issues.push({ line: index + 1, message: "Refresh Token 不能为空，且不超过 8000 个字符。" })
    else rows.push({ line: index + 1, email: email.email, password, clientId, refreshToken })
  })
  const last = new Map<string, ImportRow>()
  for (const row of rows) last.set(row.email, row)
  return { rows: [...last.values()], issues }
}