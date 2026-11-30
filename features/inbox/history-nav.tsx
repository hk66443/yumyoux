"use client"

import { ChevronRightIcon, InboxIcon } from "lucide-react"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { api } from "@/lib/client"
import { Link } from "@/kit/framework"

import { requestInboxReplay, type InboxHistoryItem } from "./replay"

export function InboxHistoryNav() {
  const pathname = usePathname()
  const router = useRouter()
  const { setOpenMobile, state, isMobile } = useSidebar()
  const [open, setOpen] = useState(true)
  const [hours, setHours] = useState(24)
  const [history, setHistory] = useState<InboxHistoryItem[]>([])
  const collapsed = !isMobile && state === "collapsed"

  useEffect(() => {
    let alive = true
    api<{ history: InboxHistoryItem[]; historyKeepHours: number }>("/api/inbox")
      .then((result) => {
        if (!alive) return
        setHistory(result.history)
        setHours(result.historyKeepHours)
      })
      .catch(() => undefined)
    function onHistory(event: Event) {
      const detail = (event as CustomEvent<{ history: InboxHistoryItem[]; hours: number }>).detail
      if (!detail) return
      setHistory(detail.history)
      setHours(detail.hours)
    }
    window.addEventListener("inbox-history", onHistory)
    return () => {
      alive = false
      window.removeEventListener("inbox-history", onHistory)
    }
  }, [])

  function reuse(item: InboxHistoryItem) {
    requestInboxReplay({
      mode: item.mode,
      prefix: item.prefix,
      domain: item.domain,
      address: item.mode === "address" ? item.address : "",
    })
    if (pathname !== "/") router.push("/")
    setOpenMobile(false)
    setOpen(true)
  }

  return (
    <SidebarGroup>
      <SidebarMenu className="gap-0.5">
        <Collapsible open={open} onOpenChange={setOpen} render={<SidebarMenuItem />}>
          <SidebarMenuButton tooltip="接码" isActive={pathname === "/"} render={<Link href="/" onClick={() => setOpenMobile(false)} />}>
            <InboxIcon />
            <span>接码</span>
          </SidebarMenuButton>
          {!collapsed && (
            <CollapsibleTrigger render={<SidebarMenuAction className="transition-transform duration-250 ease-smooth-out data-panel-open:rotate-90" aria-label="展开最近接收" />}>
              <ChevronRightIcon className="rtl:rotate-180" />
            </CollapsibleTrigger>
          )}
          <CollapsibleContent>
            <SidebarMenuSub>
              <SidebarMenuSubItem>
                <p className="px-2 py-1 text-xs leading-5 text-muted-foreground">最近接收，保留 {hours} 小时。点一条重新读取。</p>
              </SidebarMenuSubItem>
              {history.length === 0 && (
                <SidebarMenuSubItem>
                  <p className="px-2 py-1 text-xs text-muted-foreground">还没有接收记录。</p>
                </SidebarMenuSubItem>
              )}
              {history.map((item) => (
                <SidebarMenuSubItem key={item.id}>
                  <SidebarMenuSubButton className="h-auto items-start py-1.5" render={<button type="button" title={item.address} onClick={() => reuse(item)} />}>
                    <span className="flex min-w-0 flex-col items-start">
                      <span className="w-full truncate">{item.address}</span>
                      <span className="text-xs text-muted-foreground">{item.count} 封 · 重新读取</span>
                    </span>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              ))}
            </SidebarMenuSub>
          </CollapsibleContent>
        </Collapsible>
      </SidebarMenu>
    </SidebarGroup>
  )
}
