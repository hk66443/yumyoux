export interface AuthResult {
  needsCode: boolean
}

async function post(path: string, body: unknown): Promise<void> {
  const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
  const payload = (await response.json().catch(() => ({}))) as { message?: string }
  if (!response.ok) throw new Error(payload.message || "登录失败。")
}

export const authClient = {
  async signIn(username: string, password: string): Promise<AuthResult> {
    await post("/api/auth/login", { username, password })
    return { needsCode: false }
  },
  async signInWith(): Promise<AuthResult> {
    throw new Error("不支持第三方登录。")
  },
  async signUp(): Promise<void> {
    throw new Error("不支持自行注册。")
  },
  async requestPasswordReset(): Promise<void> {
    throw new Error("请联系管理员重置密码。")
  },
  async verifyCode(): Promise<void> {
    throw new Error("不需要验证码。")
  },
  async resetPassword(): Promise<void> {
    throw new Error("请联系管理员重置密码。")
  },
}