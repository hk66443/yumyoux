import type { Metadata } from "next"

import { AuthShell } from "@/features/auth/auth-shell"
import { SignInForm } from "@/features/auth/sign-in-form"

export const metadata: Metadata = { title: "登录" }

export default function Page() {
  return (
    <AuthShell>
      <SignInForm />
    </AuthShell>
  )
}