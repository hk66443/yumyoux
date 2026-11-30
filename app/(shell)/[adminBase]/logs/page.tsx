import { redirect } from "next/navigation"

export default async function Page({ params }: { params: Promise<{ adminBase: string }> }) {
  const { adminBase } = await params
  redirect(`/${adminBase}/logs/queries`)
}