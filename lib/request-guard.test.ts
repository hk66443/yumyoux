import { describe, expect, it } from "vitest"

import { isCrossSiteWrite } from "./request-guard"

describe("cross-site writes", () => {
  it("allows same-origin and read requests", () => {
    expect(isCrossSiteWrite({ method: "GET", secFetchSite: "cross-site", origin: "https://evil.test", host: "email.aavw.tech" })).toBe(false)
    expect(isCrossSiteWrite({ method: "POST", secFetchSite: "same-origin", origin: "https://email.aavw.tech", host: "email.aavw.tech" })).toBe(false)
    expect(isCrossSiteWrite({ method: "POST", secFetchSite: "none", origin: null, host: "email.aavw.tech" })).toBe(false)
  })

  it("rejects another site posting a login or inbox query", () => {
    expect(isCrossSiteWrite({ method: "POST", secFetchSite: "cross-site", origin: "https://evil.test", host: "email.aavw.tech" })).toBe(true)
    expect(isCrossSiteWrite({ method: "POST", secFetchSite: null, origin: "https://evil.test", host: "email.aavw.tech" })).toBe(true)
    expect(isCrossSiteWrite({ method: "DELETE", secFetchSite: null, origin: "not a url", host: "email.aavw.tech" })).toBe(true)
  })
})
