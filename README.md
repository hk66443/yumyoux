# 接码

域名邮箱验证码查询。微软邮箱负责收信，Cloudflare 只负责把域名邮箱转进来。界面基于 Chronicle（MIT）。

正文不会写入数据库。审计日志不记录密码、令牌或邮件正文。

## 部署

需要 Docker 和 Docker Compose。

```powershell
powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1
```

Linux 或 macOS：

```sh
sh scripts/deploy.sh
```

脚本会生成 `.env`（不提交），构建应用、PostgreSQL 和 Redis，并打印访问地址。只有应用端口映射到宿主机，默认随机。初始账号是 `admin` / `admin`，登录后请马上修改。

`.env` 里可以改这些值：

| 变量 | 作用 |
|---|---|
| `APP_SECRET` | 加密刷新令牌和访问密码，至少 16 位。改了之后，旧的加密数据无法解密。 |
| `POSTGRES_PASSWORD` | 数据库密码。 |
| `APP_PORT` | 宿主机端口。留空则随机。 |

`runtime-endpoint.txt` 只保存本机 URL，不要提交。

## 第一次配置

1. 用 `admin` / `admin` 登录。
2. 打开「微软账号」。批量导入最常用，一行一条：

```text
账号----密码----Client ID----Refresh Token
```

也可以单独添加。重复的账号会更新凭证并清掉旧的访问令牌，备注保留。一次最多 1 MB、2000 行。已经绑了域名的邮箱不能删除，要先改域名绑定。

3. 打开「域名」，添加后缀并选择微软邮箱。一个启用域名只绑一个邮箱，一个邮箱可以绑多个域名。这里不调用 Cloudflare API，转发要在 Cloudflare 里自己配好。
4. 打开「白名单」。不填的话，一封邮件都不会返回。
   - `mail.example.com` 或 `@mail.example.com` 只精确匹配这个发件域名。
   - `no-reply@mail.example.com` 只精确匹配这个完整地址。
5. 打开「设置」。默认看最近 5 分钟里最新的 2 封，可改成 1–60 分钟、1–20 封。

## 前台接码

管理员在「接码」里查。普通用户登录后直接进入接码页，只能查分给自己的域名。

- 选后缀，再写前缀，例如前缀 `abc`、后缀 `xxx.com`，查的是 `abc@xxx.com`。
- 也可以直接写完整邮箱。后缀对不上会提示，不会拿别的域名去查。
- 支持 `name+tag@domain`，按完整地址精确匹配。
- 输入框按回车即可查询。只手动刷新，不会自动轮询。
- 列表只显示时间窗内最新的几封。点开可以看收件人、发件人、主题和原文。
- 收件人按完整地址精确匹配，`name+tag` 不会并进不带 tag 的地址。
- To / Cc 里有这个地址就收。两项都空，或者只写着绑定的微软邮箱时，再看 `X-Original-To`、`X-Forwarded-To`、`X-CF-Forwarded-To` 这些转发头。对不上就不会放出来。

读信先用 Microsoft Graph，收件箱和垃圾箱都看。时间窗里有信但收件人不符，或授权失败，才会再用 IMAP 试一次。两边的时间窗都是空的，不会去打 IMAP。不用邮箱密码登录微软。

## 用户

- 默认只有账号密码登录。
- 「用户」里可以生成随机用户，密码只显示一次，可以复制。普通用户要分配域名。
- 「设置」里可以打开访问密码，给临时用户用。访问密码至少 8 位，并勾选允许查询的域名。关掉之后，临时会话会退出。

## 重置管理员密码

在项目目录执行。不带参数会重置为 `admin`。

```sh
docker compose exec app node scripts/reset-admin-password.mjs
docker compose exec app node scripts/reset-admin-password.mjs --password 新密码
```

数据库写入成功后，即使 Redis 清理失败，命令也不会因此失败。

## 日志

- 审计日志：登录、失败登录、账号和凭证变更。保留 180 天。失败登录记的是「谁在何时试了哪个账号」，不含密码。
- 查询记录：查过哪个地址、结果和数量。
- 服务端日志：当前进程最近 500 条。

## 在线更新

管理员打开「设置」，在「更新系统」里保存仓库，格式是 `owner/name`，然后点「检查更新」。

更新由旁边的 `updater` 容器执行。正在服务的进程不会自己覆盖自己。

- 只跟踪 `main`。目标提交必须已有 CI，并且全部通过。没有 CI、还在运行或失败时，不能更新。
- 构建新镜像时旧服务继续运行。能核对上提交号的 `ghcr.io` 镜像会直接使用，否则在服务器上构建。
- 切换前会备份数据库并检查备份内容。账号、`.env`、数据库卷和容器里的配置都会保留。
- 新容器沿用原来的端口和 Docker 网络。健康检查通过后才删除旧容器。
- 健康检查失败会恢复这份备份，并重新启动切换前的容器。
- 部署目录有本地修改时，要勾选「覆盖本地源码修改」。这会把目录重置成远端提交，但不会删除 `.env`。
- 先 `git clone`，再在仓库目录里部署。`updater` 会挂载 Docker 套接字和这个目录。
- 私有仓库把 `GITHUB_TOKEN` 写进 `.env`。公开仓库可以留空。令牌不会进入审计日志。

第一次部署用上面的脚本即可。之后也可以在项目目录执行 `docker compose up -d --build`。更新成功后，原来的访问地址保持不变。助手没在运行时，更新按钮会停用。

## 本地开发

需要 PostgreSQL。不配 Redis 时，限流和缓存会退回进程内存，重启后清空。

```sh
# 例：postgresql://mail:mail@127.0.0.1:5432/mail
pnpm install
pnpm dev
```

也可以用 `pnpm test`、`pnpm typecheck`、`pnpm lint` 和 `pnpm build`。

`docs/` 里是界面套件的说明，业务用法以本文为准。
