import { describe, expect, it } from "vitest"

import { cookieSecure } from "./cookie-secure"

describe("secure cookie behind a tunnel", () => {
  it("follows an explicit switch before proxy headers", () => {
    expect(cookieSecure({ env: "1", forwardedProto: "http" })).toBe(true)
    expect(cookieSecure({ env: "0", forwardedProto: "https", cfVisitor: "{\"scheme\":\"https\"}" })).toBe(false)
  })

  it("trusts the first forwarded protocol or Cloudflare visitor scheme", () => {
    expect(cookieSecure({ forwardedProto: "https,http" })).toBe(true)
    expect(cookieSecure({ forwardedProto: "http", cfVisitor: "{\"scheme\":\"https\"}" })).toBe(true)
    expect(cookieSecure({ cfVisitor: "{\"scheme\":\"http\"}" })).toBe(false)
    expect(cookieSecure({ cfVisitor: "not-json" })).toBe(false)
    expect(cookieSecure({})).toBe(false)
  })
})
