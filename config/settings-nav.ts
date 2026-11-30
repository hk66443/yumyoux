import { BellIcon, CreditCardIcon, KeyRoundIcon, PaletteIcon, PlugIcon, ShieldCheckIcon, UserIcon, UsersIcon } from "lucide-react"

import type { SettingsGroup } from "@/kit/settings/settings-layout"

/** The settings sections, in menu order. Each one is its own page under /settings. */
export const SETTINGS_NAV: SettingsGroup[] = [
  {
    label: "我的",
    items: [
      { title: "资料", href: "/settings/profile", icon: UserIcon },
      {
        title: "账号和安全",
        href: "/settings/account",
        icon: ShieldCheckIcon,
      },
    ],
  },
  {
    label: "偏好",
    items: [
      { title: "外观", href: "/settings/appearance", icon: PaletteIcon },
      {
        title: "通知",
        href: "/settings/notifications",
        icon: BellIcon,
      },
    ],
  },
  {
    label: "工作区",
    items: [{ title: "连接", href: "/settings/connections", icon: PlugIcon }],
  },
  // The public demo only: previews of screens the paid templates ship (features/demo). Your build never lists them.
  ...(process.env.NEXT_PUBLIC_DEMO === "1"
    ? [
        {
          label: "付费模板",
          items: [
            { title: "团队和角色", href: "/settings/team", icon: UsersIcon },
            { title: "账单和方案", href: "/settings/billing", icon: CreditCardIcon },
            { title: "API 密钥", href: "/settings/api-keys", icon: KeyRoundIcon },
          ],
        },
      ]
    : []),
]
