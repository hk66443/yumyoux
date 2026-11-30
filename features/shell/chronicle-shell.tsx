"use client"

import { KeyboardIcon, MoonIcon } from "lucide-react"
import { useTheme } from "next-themes"
import { useMemo } from "react"

import { navigation } from "@/config/nav"
import { siteFor } from "@/config/site"
import { CommandMenuProvider, type CommandAction } from "@/kit/command/command-menu"
import { AppShell } from "@/kit/shell/app-shell"
import { ShortcutsProvider, useShortcutsHelp } from "@/kit/shortcuts/shortcuts"

export function ChronicleShell({
  actor,
  adminBase,
  brand,
  children,
}: {
  actor: { username: string; role: "admin" | "user" | "guest" }
  adminBase: string | null
  brand: { name: string; avatar: string }
  children: React.ReactNode
}) {
  const site = siteFor(actor, adminBase, brand)
  const groups = navigation(actor.role, adminBase)
  const links = [...groups.nav.flatMap((group) => group.items), ...groups.secondary]
  return (
    <ShortcutsProvider
      links={links}
      extra={[
        { keys: ["⌘", "K"], label: "搜索和操作" },
        { keys: ["D"], label: "切换深色" },
        { keys: ["?"], label: "快捷键" },
      ]}
    >
      <Commands links={links}>
        <AppShell config={site} badges={{}}>
          {children}
        </AppShell>
      </Commands>
    </ShortcutsProvider>
  )
}

function Commands({
  links,
  children,
}: {
  links: ReturnType<typeof navigation>["nav"][number]["items"]
  children: React.ReactNode
}) {
  const { resolvedTheme, setTheme } = useTheme()
  const help = useShortcutsHelp()
  const actions = useMemo<CommandAction[]>(
    () => [
      {
        id: "theme",
        title: resolvedTheme === "dark" ? "切换到浅色" : "切换到深色",
        icon: MoonIcon,
        shortcut: "D",
        group: "偏好",
        run: () => setTheme(resolvedTheme === "dark" ? "light" : "dark"),
      },
      {
        id: "shortcuts",
        title: "键盘快捷键",
        icon: KeyboardIcon,
        shortcut: "?",
        group: "偏好",
        run: () => help?.openHelp(),
      },
    ],
    [help, resolvedTheme, setTheme]
  )
  return (
    <CommandMenuProvider links={links} actions={actions} description="跳转到页面，或切换显示。">
      {children}
    </CommandMenuProvider>
  )
}