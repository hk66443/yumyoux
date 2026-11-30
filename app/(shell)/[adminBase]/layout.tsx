import { requireAdminBase } from "@/server/admin-path"

export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ adminBase: string }>
}) {
  const { adminBase } = await params
  await requireAdminBase(adminBase)
  return children
}