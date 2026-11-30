import { describe, expect, it } from "vitest"

import { createAdminBase, normalizeAdminBase } from "./admin-base"

describe("admin base path", () => {
  it("accepts a long random path and lowercase input", () => {
    expect(normalizeAdminBase("  Abcd1234efgh  ")).toBe("abcd1234efgh")
    expect(normalizeAdminBase("mail-gate-884422")).toBe("mail-gate-884422")
  })

  it("rejects short, reserved, nested, or guessable paths", () => {
    expect(normalizeAdminBase("admin")).toBeNull()
    expect(normalizeAdminBase("inbox")).toBeNull()
    expect(normalizeAdminBase("sign-in")).toBeNull()
    expect(normalizeAdminBase("notifications")).toBeNull()
    expect(normalizeAdminBase("abcdefghi")).toBeNull()
    expect(normalizeAdminBase("abc/defghijkl")).toBeNull()
    expect(normalizeAdminBase("abc--defghijk")).toBeNull()
    expect(normalizeAdminBase("../abcdefghijk")).toBeNull()
  })

  it("creates a url-safe path", () => {
    const value = createAdminBase()
    expect(value).toHaveLength(24)
    expect(normalizeAdminBase(value)).toBe(value)
  })
})