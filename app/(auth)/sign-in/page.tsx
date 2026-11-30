import type { Metadata } from "next"

import { AuthShell } from "@/features/auth/auth-shell"
import { SignInForm } from "@/features/auth/sign-in-form"
import { getBrand } from "@/server/settings"

export const metadata: Metadata = { title: "登录" }

export default async function Page() {
  const brand = await getBrand()
  return (
    <AuthShell name={brand.name} avatar={brand.avatar}>
      <SignInForm />
    </AuthShell>
  )
}
