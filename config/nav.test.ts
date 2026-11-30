import { describe, expect, it } from "vitest"

import { navigation } from "./nav"

describe("navigation", () => {
  it("keeps the public inbox at the root", () => {
    expect(navigation("user", "secretpath001").nav[0]?.items.map((item) => item.href)).toEqual(["/"])
    expect(navigation("admin", null).secondary.some((item) => item.href.includes("settings"))).toBe(false)
  })

  it("puts every admin page under the configured base", () => {
    const links = navigation("admin", "secretpath001")
    const hrefs = [
      ...links.nav.flatMap((group) =>
        group.items.flatMap((item) => [item.href, ...(item.items ?? []).map((child) => child.href)])
      ),
      ...links.secondary.map((item) => item.href),
    ]
    expect(hrefs).toContain("/")
    expect(hrefs).toContain("/secretpath001")
    expect(hrefs).toContain("/secretpath001/mailboxes")
    expect(hrefs).toContain("/secretpath001/logs/queries")
    expect(hrefs).toContain("/secretpath001/settings")
    expect(hrefs).not.toContain("/inbox")
    expect(hrefs).not.toContain("/logs/queries")
  })
})