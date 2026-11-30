import { describe, expect, it } from "vitest"

import { describeAudit, describeLevel, describeQuery } from "./log-text"

describe("plain log text", () => {
  it("says what a person did", () => {
    expect(describeAudit({ action: "auth.login", actorName: "admin" })).toBe("admin 登录成功")
    expect(describeAudit({ action: "auth.login_failed", actorName: "guest", detail: { reason: "disabled" } })).toBe("guest 尝试登录，但账号已停用")
    expect(describeAudit({ action: "domain.create", actorName: "admin", target: "mexta.vip" })).toBe("admin 添加了域名 mexta.vip")
    expect(describeAudit({ action: "mailbox.import", actorName: "admin", detail: { created: 2, updated: 1 } })).toBe("admin 批量导入了微软邮箱，新增 2 个，更新 1 个")
    expect(describeAudit({ action: "user.password_reset", actorName: "system" })).toBe("系统重置了管理员密码")
  })

  it("describes query results and log levels", () => {
    expect(describeQuery("ok", 2)).toBe("查到 2 封邮件")
    expect(describeQuery("whitelist", 0)).toBe("发件白名单是空的，邮件没有放行")
    expect(describeQuery("DOMAIN_FORBIDDEN", 0)).toBe("这个账号不能查询该域名")
    expect(describeLevel("WARN")).toBe("警告")
    expect(describeLevel("ERROR")).toBe("错误")
  })
})
