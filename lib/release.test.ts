import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import { ciLabel, decideCi, fullSha, groupReleases, parseChangelog, parseRepo, shortSha, updateBlocker } from "./release"

const ready = {
  helperOnline: true,
  docker: true,
  workspace: true,
  dirty: false,
  overwrite: false,
  currentSha: "a".repeat(40),
  targetSha: "b".repeat(40),
  ci: "passed" as const,
  running: false,
}

describe("github repo", () => {
  it("accepts owner/name and a repository URL", () => {
    expect(parseRepo(" hk66443/yumyoux ")).toBe("hk66443/yumyoux")
    expect(parseRepo("https://github.com/hk66443/yumyoux.git")).toBe("hk66443/yumyoux")
    expect(parseRepo("not a repo")).toBeNull()
    expect(parseRepo("owner/name/extra")).toBeNull()
    expect(parseRepo(". /name")).toBeNull()
  })
})

describe("revisions", () => {
  it("keeps a short prefix and only accepts a full sha", () => {
    expect(shortSha("ABCDEF1234567890")).toBe("abcdef123456")
    expect(shortSha("unknown")).toBe("")
    expect(fullSha("a".repeat(40))).toHaveLength(40)
    expect(fullSha("a".repeat(12))).toBeNull()
  })
})

describe("changelog", () => {
  it("groups the product notes by minor series", () => {
    const releases = parseChangelog(readFileSync("CHANGELOG.md", "utf8"))
    expect(releases[0]).toMatchObject({ version: "0.1.5" })
    expect(releases.some((release) => release.version.startsWith("3."))).toBe(false)
    const series = groupReleases(releases)
    expect(series[0]?.label).toBe("0.1 系列")
    expect(series[0]?.releases[0]?.version).toBe("0.1.5")
    expect(series[0]?.releases.some((release) => release.version === "0.1.0")).toBe(true)
  })
})

describe("ci gate", () => {
  it("requires a completed successful check", () => {
    expect(decideCi({ checkRuns: [{ status: "completed", conclusion: "success" }] })).toBe("passed")
    expect(decideCi({ checkRuns: [{ status: "in_progress", conclusion: null }] })).toBe("pending")
    expect(decideCi({ checkRuns: [{ status: "completed", conclusion: "failure" }] })).toBe("failed")
    expect(decideCi({ status: { state: "success", total_count: 0 }, checkRuns: [] })).toBe("missing")
    expect(decideCi({ status: { state: "success", total_count: 1 }, checkRuns: [] })).toBe("passed")
    expect(ciLabel("passed")).toBe("CI 全部通过")
  })
})

describe("update blocker", () => {
  it("allows a clean, newer commit with passing CI", () => {
    expect(updateBlocker(ready)).toBeNull()
  })

  it("blocks the states that would make an update unsafe", () => {
    expect(updateBlocker({ ...ready, helperOnline: false })).toMatch(/主机助手/)
    expect(updateBlocker({ ...ready, docker: false })).toMatch(/Docker/)
    expect(updateBlocker({ ...ready, workspace: false })).toMatch(/部署目录/)
    expect(updateBlocker({ ...ready, targetSha: "" })).toMatch(/检查更新/)
    expect(updateBlocker({ ...ready, targetSha: ready.currentSha })).toMatch(/最新提交/)
    expect(updateBlocker({ ...ready, ci: "pending" })).toMatch(/CI/)
    expect(updateBlocker({ ...ready, ci: "failed" })).toMatch(/CI/)
    expect(updateBlocker({ ...ready, ci: "missing" })).toMatch(/没有通过 CI/)
    expect(updateBlocker({ ...ready, dirty: null })).toMatch(/本地修改/)
    expect(updateBlocker({ ...ready, dirty: true, overwrite: false })).toMatch(/覆盖/)
    expect(updateBlocker({ ...ready, dirty: true, overwrite: true })).toBeNull()
    expect(updateBlocker({ ...ready, running: true })).toMatch(/正在进行/)
  })
})
