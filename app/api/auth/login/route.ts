import { fail, json, readJson, text } from "@/server/http"
import { login } from "@/server/login"

export async function POST(request: Request) {
  try {
    const body = await readJson(request)
    await login({
      username: text(body.username, 32),
      password: typeof body.password === "string" ? body.password : "",
      accessPassword: typeof body.accessPassword === "string" ? body.accessPassword : undefined,
    })
    return json({ ok: true })
  } catch (error) {
    return fail(error)
  }
}