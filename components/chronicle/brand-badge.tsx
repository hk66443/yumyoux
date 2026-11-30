import { cn } from "@/lib/utils"

import { MagicalMark } from "./magical-mark"

export function BrandBadge({
  name,
  avatar,
  className,
  framed = true,
}: {
  name: string
  avatar?: string
  className?: string
  framed?: boolean
}) {
  if (avatar) {
    return <img src={avatar} alt={name} className={cn("size-8 rounded-2xl object-cover", className)} />
  }
  if (!framed) return <MagicalMark className={cn("size-4", className)} />
  return (
    <span className={cn("flex aspect-square size-8 items-center justify-center rounded-2xl bg-sidebar-primary text-sidebar-primary-foreground", className)}>
      <MagicalMark className="size-4" />
    </span>
  )
}
