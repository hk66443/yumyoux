"use client"

import { AlertCircleIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { LabelInput } from "@/components/bencho/LabelInput"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { api, ClientError } from "@/lib/client"

import { AuthHeader } from "./auth-shell"

export function SignInForm() {
  const router = useRouter()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [guest, setGuest] = useState(false)
  const [guestEnabled, setGuestEnabled] = useState(false)
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    void api("/api/auth/logout", { method: "POST" })
      .catch(() => undefined)
      .finally(() => setReady(true))
    void api<{ guestEnabled: boolean }>("/api/auth/options").then((result) => setGuestEnabled(result.guestEnabled)).catch(() => undefined)
  }, [])

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(undefined)
    try {
      await api("/api/auth/login", { method: "POST", body: JSON.stringify(guest ? { accessPassword: password } : { username, password }) })
      router.replace("/")
      router.refresh()
    } catch (caught) {
      setError(caught instanceof ClientError ? caught.message : "登录失败。")
      setPending(false)
    }
  }

  if (!ready) return <p className="text-sm text-muted-foreground">正在准备登录</p>

  return (
    <>
      <AuthHeader title={guest ? "临时访问" : "登录"} description={guest ? "使用管理员设置的访问密码。" : "使用管理员分配的用户名和密码。"} />
      <form noValidate onSubmit={(event) => void onSubmit(event)}>
        <FieldGroup className="gap-5">
          {error && <Alert variant="destructive"><AlertCircleIcon /><AlertDescription>{error}</AlertDescription></Alert>}
          {!guest && (
            <LabelInput label="用户名" name="username" autoComplete="username" autoFocus value={username} onChange={setUsername} />
          )}
          <LabelInput label={guest ? "访问密码" : "密码"} name="password" type="password" autoComplete={guest ? "off" : "current-password"} value={password} onChange={setPassword} />
          <Button type="submit" size="lg" className="h-9 w-full" disabled={pending}>{pending && <Spinner data-icon="inline-start" />}{pending ? "正在登录" : "登录"}</Button>
        </FieldGroup>
      </form>
      {guestEnabled && (
        <button type="button" className="mt-4 text-sm text-muted-foreground underline-offset-4 hover:underline" onClick={() => { setGuest((value) => !value); setError(undefined) }}>
          {guest ? "改用账号密码" : "使用访问密码"}
        </button>
      )}
    </>
  )
}
