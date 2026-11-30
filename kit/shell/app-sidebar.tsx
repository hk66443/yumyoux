"use client"

import { BrandBadge } from "@/components/chronicle/brand-badge"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar"
import { InboxHistoryNav } from "@/features/inbox/history-nav"

import { Link } from "../framework"
import { useCustomizer } from "../customizer/customizer-provider"
import { NavMain } from "./nav-main"
import { NavUser } from "./nav-user"
import type { NavGroup, ShellConfig } from "./types"

function withoutInbox(groups: NavGroup[]): NavGroup[] {
  return groups
    .map((group) => ({ ...group, items: group.items.filter((item) => item.href !== "/") }))
    .filter((group) => group.items.length > 0)
}

export function AppSidebar({ config, badges }: { config: ShellConfig; badges: Record<string, number> }) {
  const variant = useCustomizer((state) => state.sidebarVariant)
  const collapsible = useCustomizer((state) => state.sidebarCollapsible)
  const direction = useCustomizer((state) => state.direction)
  const { setOpenMobile } = useSidebar()

  return (
    <Sidebar variant={variant} collapsible={collapsible} side={direction === "rtl" ? "right" : "left"}>
      <SidebarHeader>
        <SidebarMenu className="gap-0.5">
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip={config.brand.name} render={<Link href="/" onClick={() => setOpenMobile(false)} />}>
              <BrandBadge name={config.brand.name} avatar={config.brand.avatar} />
              <span className="truncate text-sm font-medium">{config.brand.name}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="主导航" className="flex min-h-0 flex-1 flex-col">
          <InboxHistoryNav />
          <NavMain groups={withoutInbox(config.nav)} badges={badges} />
        </nav>
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={config.user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
