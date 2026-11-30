import {
  GlobeIcon,
  InboxIcon,
  LayoutDashboardIcon,
  MailIcon,
  ScrollTextIcon,
  SettingsIcon,
  ShieldCheckIcon,
  UserIcon,
  UsersIcon,
} from "lucide-react"

import type { NavGroup, NavLink } from "@/kit/shell/types"

const account: NavLink = { title: "账号", href: "/account", icon: UserIcon }

export function navigation(
  role: "admin" | "user" | "guest",
  adminBase?: string | null
): { nav: NavGroup[]; secondary: NavLink[] } {
  const inbox: NavLink = { title: "接码", href: "/", icon: InboxIcon, shortcut: "i" }
  if (role !== "admin" || !adminBase) return { nav: [{ items: [inbox] }], secondary: [account] }
  const root = `/${adminBase}`
  return {
    nav: [
      {
        items: [
          inbox,
          { title: "总览", href: root, icon: LayoutDashboardIcon, shortcut: "o" },
        ],
      },
      {
        label: "管理",
        items: [
          { title: "微软账号", href: `${root}/mailboxes`, icon: MailIcon, shortcut: "m" },
          { title: "域名", href: `${root}/domains`, icon: GlobeIcon, shortcut: "d" },
          { title: "白名单", href: `${root}/whitelist`, icon: ShieldCheckIcon, shortcut: "w" },
          { title: "用户", href: `${root}/users`, icon: UsersIcon, shortcut: "u" },
        ],
      },
      {
        items: [
          {
            title: "日志",
            href: `${root}/logs`,
            icon: ScrollTextIcon,
            expandOnly: true,
            items: [
              { title: "查询记录", href: `${root}/logs/queries`, shortcut: "q" },
              { title: "审计日志", href: `${root}/logs/audit` },
              { title: "服务端日志", href: `${root}/logs/server` },
            ],
          },
        ],
      },
    ],
    secondary: [
      account,
      { title: "设置", href: `${root}/settings`, icon: SettingsIcon, shortcut: "s" },
    ],
  }
}