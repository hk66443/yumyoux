"use client"

import {
  BanIcon,
  FileInputIcon,
  MonitorIcon,
  MoonIcon,
  RotateCcwIcon,
  SunIcon,
} from "lucide-react"
import { useTheme } from "next-themes"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { PopoverDescription, PopoverHeader, PopoverTitle } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

import { Segmented } from "../ui-patterns/segmented"
import { SwapIcon, useCopied } from "../ui-patterns/swap-icon"
import { crossFade } from "./cross-fade"
import { useCustomizer, useKitTheme } from "./customizer-provider"
import { findPreset, parseThemeCss, themeCss } from "./presets"
import type { CustomizerSettings } from "./settings"

const RADIUS_OPTIONS = [
  { value: "0rem", label: "", icon: BanIcon, ariaLabel: "无圆角" },
  { value: "0.375rem", label: "小" },
  { value: "0.625rem", label: "中" },
  { value: "0.875rem", label: "大" },
]

/** A preset's own radius, snapped to the nearest option the panel offers. */
function nearestRadius(radius: string): string {
  const rem = radius.endsWith("px") ? parseFloat(radius) / 16 : parseFloat(radius)
  return RADIUS_OPTIONS.reduce((best, option) =>
    Math.abs(parseFloat(option.value) - rem) < Math.abs(parseFloat(best.value) - rem) ? option : best
  ).value
}

/** A theme's primary, secondary, accent and muted side by side. */
function Swatches({ colors }: { colors: readonly string[] }) {
  return (
    <span className="flex h-6 w-20 shrink-0 divide-x divide-white/60 overflow-hidden rounded-sm ring-1 ring-black/15 ring-inset dark:ring-white/20" aria-hidden>
      {colors.map((color, index) => (
        // The preset's own colours: data, not styling.
        <span key={index} className="h-full flex-1" style={{ backgroundColor: color }} />
      ))}
    </span>
  )
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </div>
  )
}

function IconAction({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button variant="ghost" size="icon-sm" aria-label={label} onClick={onClick} />}>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

export function ImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const set = useCustomizer((state) => state.set)
  const [css, setCss] = useState("")
  const [error, setError] = useState<string | null>(null)

  const apply = () => {
    const parsed = parseThemeCss(css)
    if (!parsed) {
      setError("没有找到 :root { --token: value; } 或 .dark { … } 代码块。")
      return
    }
    const radius = parsed.light.radius
    delete parsed.light.radius
    set({ custom: parsed, ...(radius ? { radius } : {}) })
    setCss("")
    setError(null)
    onOpenChange(false)
    toast.add({ title: "主题已导入", description: "各个页面都会使用粘贴的变量。", type: "success" })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>导入主题</DialogTitle>
          <DialogDescription>粘贴 shadcn/create 或 tweakcn 给出的 CSS。浅色和深色都会用上。</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field data-invalid={error ? true : undefined}>
            <FieldLabel htmlFor="theme-css" className="sr-only">
              主题 CSS
            </FieldLabel>
            <Textarea
              id="theme-css"
              rows={10}
              className="font-mono text-xs"
              placeholder={":root {\n  --primary: oklch(0.55 0.2 260);\n  --radius: 0.5rem;\n}\n\n.dark {\n  --primary: oklch(0.7 0.16 260);\n}"}
              value={css}
              aria-invalid={error ? true : undefined}
              onChange={(event) => setCss(event.target.value)}
            />
            {error ? <FieldError>{error}</FieldError> : <FieldDescription>只读取 CSS 变量，不会发送到任何地方。</FieldDescription>}
          </Field>
        </FieldGroup>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>取消</DialogClose>
          <Button disabled={!css.trim()} onClick={apply}>
            应用主题
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** The panel's controls, loaded by `CustomizerPanel` the first time it opens. */
export default function CustomizerPanelBody({ onImport }: { onImport: () => void }) {
  const settings = useCustomizer((state) => state)
  const { presets, fonts } = useKitTheme()
  const fontLabel = (id: string) => fonts.find((font) => font.id === id)?.label ?? id
  const { theme, setTheme } = useTheme()
  const set = (patch: Partial<CustomizerSettings>) => settings.set(patch)
  const presetValue = settings.custom ? "custom" : settings.preset
  const { copied, copy } = useCopied()

  const copyTheme = async () => {
    const preset = findPreset(presets, settings.preset)
    await copy(themeCss(settings.custom?.light ?? preset.light, settings.custom?.dark ?? preset.dark, settings.radius))
    toast.add({ title: "主题 CSS 已复制", description: "可以粘贴到 app/globals.css，作为默认主题。", type: "success" })
  }

  return (
    <>
    <div className="flex items-start justify-between gap-2 p-4 pb-3">
      <PopoverHeader className="gap-0.5">
        <PopoverTitle>外观</PopoverTitle>
        <PopoverDescription>只保存在这台浏览器。</PopoverDescription>
      </PopoverHeader>
      <div className="-me-1.5 -mt-1 flex items-center">
        <IconAction label="导入主题 CSS" onClick={onImport}>
          <FileInputIcon />
        </IconAction>
        <IconAction label={copied ? "主题 CSS 已复制" : "复制主题 CSS"} onClick={copyTheme}>
          <SwapIcon swapped={copied} />
        </IconAction>
        <IconAction label="恢复默认" onClick={() => settings.reset()}>
          <RotateCcwIcon />
        </IconAction>
      </div>
    </div>
    <ScrollArea className="h-[min(34rem,calc(var(--available-height)-5.5rem))]">
      <div className="flex flex-col gap-4 px-4 pb-4">
        <Section label="主题">
          <Select
            value={presetValue}
            onValueChange={(value) => {
              if (value && value !== "custom") {
                // A theme comes with the radius it was designed for; the Radius control can still change it.
                crossFade(() => set({ preset: value as string, custom: null, radius: nearestRadius(findPreset(presets, value as string).radius) }))
              }
            }}
          >
            <SelectTrigger className="w-full" aria-label="主题">
              <SelectValue>
                {(value: string) =>
                  value === "custom" ? (
                    "导入的主题"
                  ) : (
                    <span className="flex items-center gap-2">
                      <Swatches colors={findPreset(presets, value).swatches} />
                      {findPreset(presets, value).name}
                    </span>
                  )
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {presets.map((preset) => (
                  <SelectItem key={preset.id} value={preset.id}>
                    {/* The same row as the trigger's: the open list lays the selected item over it, so any difference shows as a jump. */}
                    <span className="flex items-center gap-2">
                      <Swatches colors={preset.swatches} />
                      {preset.name}
                    </span>
                  </SelectItem>
                ))}
                {settings.custom && <SelectItem value="custom">导入的主题</SelectItem>}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Section>

        <Section label="字体">
          <Select value={settings.font} onValueChange={(value) => value && set({ font: value as CustomizerSettings["font"] })}>
            <SelectTrigger className="w-full" aria-label="字体">
              <SelectValue>{(value: CustomizerSettings["font"]) => fontLabel(value)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {fonts.map((font) => (
                  <SelectItem key={font.id} value={font.id}>
                    {font.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Section>

        <Section label="颜色">
          <Segmented
            aria-label="颜色"
            value={(theme ?? "system") as "light" | "dark" | "system"}
            onChange={(mode) => crossFade(() => setTheme(mode))}
            options={[
              { value: "light", label: "浅色", icon: SunIcon },
              { value: "dark", label: "深色", icon: MoonIcon },
              { value: "system", label: "系统", icon: MonitorIcon },
            ]}
          />
        </Section>

        <Section label="圆角">
          <Segmented aria-label="圆角" value={settings.radius} onChange={(radius) => set({ radius })} options={RADIUS_OPTIONS} />
        </Section>

        <Section label="内容宽度">
          <Segmented
            aria-label="内容宽度"
            value={settings.contentWidth}
            onChange={(contentWidth) => set({ contentWidth })}
            options={[
              { value: "contained", label: "紧凑" },
              { value: "full", label: "全宽" },
            ]}
          />
        </Section>

        <Section label="比例">
          <Segmented
            aria-label="比例"
            value={settings.scale}
            onChange={(scale) => set({ scale })}
            options={[
              { value: "sm", label: "小" },
              { value: "md", label: "中" },
              { value: "lg", label: "大" },
            ]}
          />
        </Section>

        <Section label="布局">
          <Segmented
            aria-label="布局"
            value={settings.layout}
            onChange={(layout) => set({ layout })}
            options={[
              { value: "sidebar", label: "侧栏" },
              { value: "top", label: "顶栏" },
            ]}
          />
        </Section>

        {settings.layout === "sidebar" && (
          <>
            <Section label="侧栏样式">
              <Segmented
                aria-label="侧栏样式"
                value={settings.sidebarVariant}
                onChange={(sidebarVariant) => set({ sidebarVariant })}
                options={[
                  { value: "sidebar", label: "默认" },
                  { value: "inset", label: "内嵌" },
                  { value: "floating", label: "浮动" },
                ]}
              />
            </Section>
            <Section label="侧栏收起">
              <Segmented
                aria-label="侧栏收起"
                value={settings.sidebarCollapsible}
                onChange={(sidebarCollapsible) => set({ sidebarCollapsible })}
                options={[
                  { value: "icon", label: "图标" },
                  { value: "offcanvas", label: "隐藏" },
                ]}
              />
            </Section>
          </>
        )}

        <Section label="方向">
          <Segmented
            aria-label="方向"
            value={settings.direction}
            onChange={(direction) => set({ direction })}
            options={[
              { value: "ltr", label: "从左到右" },
              { value: "rtl", label: "从右到左" },
            ]}
          />
        </Section>
      </div>
    </ScrollArea>
    </>
  )
}
