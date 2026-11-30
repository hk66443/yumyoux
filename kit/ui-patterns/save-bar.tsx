"use client"

import { useEffect, useState } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

import { useBasePath, useRouter } from "../framework"

/**
 * The bar every edit form shows while it has unsaved changes, plus the guard
 * that stops those changes being lost: closing the tab asks the browser to
 * confirm, and following an in-app link asks first.
 */
export function SaveBar({
  dirty,
  saving,
  onSave,
  onDiscard,
  saveLabel = "保存",
  message = "有未保存的修改",
}: {
  dirty: boolean
  saving: boolean
  onSave: () => void
  onDiscard: () => void
  saveLabel?: string
  message?: string
}) {
  const leaving = useUnsavedChangesGuard(dirty && !saving)
  return (
    <>
      {dirty && (
        <div
          role="region"
          aria-label="有未保存的修改"
          className="sticky bottom-4 z-10 mx-auto flex w-full max-w-2xl items-center justify-between gap-3 rounded-xl border bg-popover p-2 ps-4 text-popover-foreground shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2"
        >
          <p role="status" className="text-sm font-medium">
            {message}
          </p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onDiscard} disabled={saving}>
              放弃
            </Button>
            <Button onClick={onSave} disabled={saving}>
              {saving && <Spinner data-icon="inline-start" />}
              {saveLabel}
            </Button>
          </div>
        </div>
      )}
      <AlertDialog open={leaving.href !== null} onOpenChange={(open) => !open && leaving.stay()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>不保存就离开？</AlertDialogTitle>
            <AlertDialogDescription>这个页面上的修改会丢失。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>继续编辑</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={leaving.leave}>
              离开页面
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

/**
 * While `active`, warns before the page is closed and intercepts clicks on
 * in-app links. Next.js has no hook for blocking navigation, so links are
 * caught at the document before the router sees them (the same under
 * React Router, so both frameworks share this code).
 */
export function useUnsavedChangesGuard(active: boolean) {
  const router = useRouter()
  const basePath = useBasePath()
  const [href, setHref] = useState<string | null>(null)

  useEffect(() => {
    if (!active) {
      return
    }
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault()
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return
      }
      const anchor = (event.target as HTMLElement).closest("a[href]") as HTMLAnchorElement | null
      if (!anchor || anchor.target === "_blank" || anchor.origin !== window.location.origin || anchor.hasAttribute("download")) {
        return
      }
      if (anchor.pathname === window.location.pathname && anchor.search === window.location.search) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      setHref(anchor.pathname + anchor.search)
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    document.addEventListener("click", onClick, true)
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload)
      document.removeEventListener("click", onClick, true)
    }
  }, [active])

  return {
    href,
    stay: () => setHref(null),
    leave: () => {
      const target = href
      setHref(null)
      if (!target) {
        return
      }
      if (basePath && target !== basePath && !target.startsWith(`${basePath}/`) && !target.startsWith(`${basePath}?`)) {
        // Same origin but outside this app (another demo on the same host): a full page load, not the router.
        window.location.assign(target)
        return
      }
      // The router adds the base path itself.
      router.push(basePath ? target.slice(basePath.length) || "/" : target)
    },
  }
}
