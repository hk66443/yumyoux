import { GlobeIcon, InboxIcon, LayoutDashboardIcon, ScrollTextIcon, SettingsIcon, ShieldCheckIcon, UsersIcon, MailIcon } from "lucide-react"

import type { NavGroup, NavLink } from "@/kit/shell/types"

export function navigation(role: "admin" | "user" | "guest"): { nav: NavGroup[]; secondary: NavLink[] } {
  if (role !== "admin") return { nav: [{ items: [{ title: "接码", href: "/", icon: InboxIcon, shortcut: "i" }] }], secondary: [] }
  return {
    nav: [
      { items: [{ title: "总览", href: "/", icon: LayoutDashboardIcon, shortcut: "o" }, { title: "接码", href: "/inbox", icon: InboxIcon, shortcut: "i" }] },
      {
        label: "管理",
        items: [
          { title: "微软账号", href: "/mailboxes", icon: MailIcon, shortcut: "m" },
          { title: "域名", href: "/domains", icon: GlobeIcon, shortcut: "d" },
          { title: "白名单", href: "/whitelist", icon: ShieldCheckIcon, shortcut: "w" },
          { title: "用户", href: "/users", icon: UsersIcon, shortcut: "u" },
        ],
      },
      {
        label: "日志",
        items: [
          { title: "查询记录", href: "/logs/queries", icon: ScrollTextIcon, shortcut: "q" },
          { title: "审计日志", href: "/logs/audit", icon: ScrollTextIcon },
          { title: "服务端日志", href: "/logs/server", icon: ScrollTextIcon },
        ],
      },
    ],
    secondary: [{ title: "设置", href: "/settings", icon: SettingsIcon, shortcut: "s" }],
  }
}