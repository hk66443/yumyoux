import { BRAND } from "@/config/brand"
import { navigation } from "@/config/nav"
import type { ShellConfig } from "@/kit/shell/types"

const ROLE = { admin: "管理员", user: "用户", guest: "临时访问" }

export function siteFor(
  actor: { username: string; role: "admin" | "user" | "guest" },
  adminBase: string | null,
  brand: { name: string; avatar: string }
): ShellConfig {
  const links = navigation(actor.role, adminBase)
  return {
    brand: { name: brand.name || BRAND.name, logo: BRAND.mark, avatar: brand.avatar },
    nav: links.nav,
    secondary: links.secondary,
    workspaces: [{ id: "main", name: brand.name || BRAND.name, description: BRAND.tagline, logo: BRAND.mark }],
    workspaceLabels: { group: "工作区", add: "固定工作区" },
    user: {
      name: actor.username,
      email: ROLE[actor.role],
      settingsHref: actor.role === "admin" && adminBase ? `/${adminBase}/settings` : null,
    },
  }
}
