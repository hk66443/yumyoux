import { cn } from "@/lib/utils"

export function MagicalMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("size-4 shrink-0", className)}>
      <path fill="currentColor" d="M14.6 3.1a6.8 6.8 0 1 0 5.5 10.7 5.3 5.3 0 1 1-5.5-10.7Z" />
      <path fill="currentColor" d="m7.4 3.2.7 2.1 2.1.7-2.1.7-.7 2.1-.7-2.1-2.1-.7 2.1-.7Z" />
      <path fill="currentColor" d="m18.6 15.2.45 1.25 1.25.45-1.25.45-.45 1.25-.45-1.25-1.25-.45 1.25-.45Z" />
    </svg>
  )
}
