import { BrandLogo } from "@/components/chronicle/brand-logo"

export function AuthShell({ children, name, avatar }: { children: React.ReactNode; name?: string; avatar?: string }) {
  return (
    <div className="flex min-h-svh flex-col bg-muted/40 dark:bg-background">
      <header className="px-6 py-6"><BrandLogo name={name} avatar={avatar} /></header>
      <main className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="w-full max-w-sm rounded-2xl border bg-card p-6 shadow-(--surface-shadow) sm:p-8">{children}</div>
      </main>
    </div>
  )
}

export function AuthHeader({ title, description }: { title: string; description: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-2">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm leading-6 text-muted-foreground">{description}</p>
    </div>
  )
}