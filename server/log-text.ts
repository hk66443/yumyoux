export function describeLevel(level: string): string {
  if (level === "ERROR") return "错误"
  if (level === "WARN") return "警告"
  return "信息"
}

export function describeQuery(outcome: string, count: number): string {
  if (outcome === "ok") return count > 0 ? `查到 ${count} 封邮件` : "没有查到邮件"
  if (outcome === "empty") return "这个时间窗里没有匹配的邮件"
  if (outcome === "whitelist") return "发件白名单是空的，邮件没有放行"
  if (outcome === "error") return "读取邮箱时失败了"
  if (outcome === "DOMAIN_UNKNOWN") return "域名还没有添加"
  if (outcome === "SUFFIX_MISMATCH") return "邮箱后缀对不上已添加的域名"
  if (outcome === "DOMAIN_DISABLED") return "域名已停用"
  if (outcome === "DOMAIN_UNBOUND") return "域名还没有绑定微软邮箱"
  if (outcome === "DOMAIN_FORBIDDEN") return "这个账号不能查询该域名"
  return "查询没有完成"
}

export function describeAudit(input: {
  action: string
  actorName?: string | null
  target?: string | null
  detail?: unknown
}): string {
  const actor = input.actorName?.trim() || "有人"
  const target = input.target?.trim() || ""
  const detail = detailOf(input.detail)
  const reason = typeof detail.reason === "string" ? detail.reason : ""
  switch (input.action) {
    case "auth.login":
      return `${actor} 登录成功`
    case "auth.logout":
      return `${actor} 退出了登录`
    case "auth.login_failed":
      if (reason === "disabled") return `${actor} 尝试登录，但账号已停用`
      if (reason === "locked") return `${actor} 尝试登录，但已被临时锁定`
      return `${actor} 尝试登录失败`
    case "settings.update": {
      const extra = [
        detail.adminPathChanged ? "更换了后台地址" : "",
        detail.accessPasswordChanged ? "更新了访问密码" : "",
        detail.siteNameChanged ? "更换了网站名称" : "",
        detail.avatarChanged ? "更换了网站头像" : "",
      ].filter(Boolean)
      return extra.length ? `${actor} 修改了系统设置，并${extra.join("，")}` : `${actor} 修改了系统设置`
    }
    case "whitelist.create":
      return `${actor} 添加了发件白名单 ${target}`
    case "whitelist.update":
      return `${actor} 修改了发件白名单 ${target}`
    case "whitelist.delete":
      return `${actor} 删除了发件白名单 ${target}`
    case "domain.create":
      return `${actor} 添加了域名 ${target}`
    case "domain.update":
      return `${actor} 修改了域名 ${target}`
    case "domain.delete":
      return `${actor} 删除了域名 ${target}`
    case "mailbox.create":
      return `${actor} 添加了微软邮箱 ${target}`
    case "mailbox.update":
      return `${actor} 修改了微软邮箱 ${target}`
    case "mailbox.delete":
      return `${actor} 删除了微软邮箱 ${target}`
    case "mailbox.import":
      return `${actor} 批量导入了微软邮箱，新增 ${numberOf(detail.created)} 个，更新 ${numberOf(detail.updated)} 个`
    case "user.create":
      return `${actor} 添加了用户 ${target}`
    case "user.update":
      return `${actor} 修改了用户 ${target}`
    case "user.password_reset":
      return "系统重置了管理员密码"
    case "user.admin_path_reset":
      return "系统重置了管理员后台地址"
    case "update.repo":
      return target && target !== "cleared" ? `${actor} 把更新仓库改成了 ${target}` : `${actor} 清空了更新仓库`
    case "update.check":
      return `${actor} 检查了是否有新版本`
    case "update.start":
      return `${actor} 开始在线更新`
    default:
      return target ? `${actor} 执行了操作 ${input.action}，对象是 ${target}` : `${actor} 执行了操作 ${input.action}`
  }
}

function detailOf(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>
  return {}
}

function numberOf(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0
}
