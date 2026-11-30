import { describe, expect, it } from "vitest"

import { lockAfter } from "./auth-rate"

describe("login lock", () => {
  it("locks on the fifth failure", () => {
    expect(lockAfter(4)).toBe(false)
    expect(lockAfter(5)).toBe(true)
  })
})