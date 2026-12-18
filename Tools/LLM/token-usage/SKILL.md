---
name: token-usage
description: 部署和维护多用户、多设备的 AI Token 用量系统，包括 Token Monitor Hub、公开网页、历史存储、HTTPS 和 npm 无界面采集器。适用于复现整套部署、接入设备或排查上传与统计；不用于供应商账单查询。
---

# Token Usage

使用随附网页和服务端源码部署独立用户数据区，优先通过 npm 安装无界面客户端。运行依赖不存入 skill；Hub 的固定版本源码闭包已包含在压缩包中。

## 选择任务

- 新建或维护服务端：读 [references/server.md](references/server.md)。
- 安装或维护采集器：读 [references/client.md](references/client.md)。
- 维护当前已有部署：先读 [references/current-instance.md](references/current-instance.md)，再检查实际文件与服务状态。
- 只改网页：编辑部署目录的 `public/`，或在用户要求更新可复用模板时编辑 `assets/app/public/`。不为网页修改重建用户配置。
- 网页由 Cloudflare 提供、源站定时推送公开快照：读 [references/cloudflare.md](references/cloudflare.md)。生成器会准备 Worker、推送脚本和每 10 分钟运行的定时器，实际启用按该参考执行。

## 工作约定

1. 复用已确认的服务器、域名、用户归属与目录。为每个计划新建的 Hub/token 询问名称，以 `--user id=名称` 传入；用户已提供时直接复用，不默认使用「用户 A/B」。安装客户端时询问设备展示名称，以 `--name` 传入。缺少客户端归属时先确认对应用户，不默认把多个人的数据汇入第一个账户。
2. 在工作目录或服务器输出目录运行脚本，避免把凭据、数据库、日志、Node.js 或 `node_modules` 写回 skill。源码更新和实际部署分别处理。
3. `manage.py server` 生成应用、配置、systemd 单元（默认开启 `PUBLIC_STATS_SCHEMA=2` 并生成 6 小时自动更新定时器）和接入文件；保留已有密钥和数据，`--user` 中的新 ID 创建独立 Hub。它会覆盖应用源码，更新前备份本地定制。`client` 保留已有 `.env`，`--name` 可更新展示名称；换账户或设备 ID 时按客户端参考执行迁移。**已有采集器原地升级规则**：当目标机器上已经存在指向同一 Hub 的采集器时，**必须**在原目录原地升级并完整保留原有 `.env` 与 `TOKEN_MONITOR_DEVICE_ID`（严禁新建重复采集器或更换设备 ID）；升级到新版后，后续客户端脚本更新将通过自动更新机制自动送达，无需重新执行本 skill。客户端配置完成后默认启用后台自动上传和自启动，不再询问是否开启；未指定频率时保留已有频率，新安装默认每小时上传一次（`TOKEN_MONITOR_INTERVAL_MS=3600000`）、关闭实时文件监听（`TOKEN_MONITOR_WATCH=0`）并关闭供应商额度采集（`TOKEN_MONITOR_LIMITS_ENABLED=0`），通过单进程 `run.cjs`、gzip 增量上传（`/api/ingest/delta`）与空闲心跳（`/api/ingest/heartbeat`）降低 CPU、内存与流量开销。用户明确要求手动上传或指定频率时按其要求执行。
4. **低开销双端自动更新**：服务端通过 `token-usage-update.timer` 每 6 小时运行 `deploy/auto-update.py`，携带 `If-None-Match` 轮询 `Tools/LLM/token-usage/assets`（无变更时 GitHub 返回 `304 Not Modified` 零重启）；有新提交时先在临时沙箱执行服务端/推送/客户端测试门禁，按文件 diff 更新（仅客户端变动时原子更新 `client-release/` 且不重启 Hub；服务端变动时保留单槽 `backups/auto-rollback`，重启并校验 `/api/health`、`cf-push` 与 `verify.js`，失败自动回滚）。客户端内置 `updater.cjs`，直接从上传/心跳 ACK 的 `capabilities.clientVersion` 感知版本（已最新时 **0 额外请求**）；版本变化时鉴权拉取 `GET /api/client-update`（gzip + SHA-256 与规范版本校验），沙箱运行 `--check` 与单元测试通过后原子替换 `.cjs` 文件并按平台安全重启，连续 2 次启动未完成健康上报则自动回滚并冷却 6 小时。可通过环境变量 `AUTO_UPDATE_DISABLED=1`（服务端）或 `TOKEN_MONITOR_AUTO_UPDATE=0`（客户端）关闭自动更新。
5. 安装前检查监听端口。已被其他服务占用的 443 不直接替换；使用独立 HTTPS 端口配合已有反向代理或 Cloudflare Origin Rule。不要改整个域名区域的 SSL 策略来解决单个站点问题。
6. 公共网页只读取 `/api/public/stats`（默认启用 `PUBLIC_STATS_SCHEMA=2` 紧凑协议，含约 ~4 KB gz 的官方 5h/7d 配额窗口投影、公开账号元数据 `{ id, alias, provider, plan }`、`latestClientVersion` 与设备级 `clientVersion`，前端兼容 v1/v2 且空闲零重绘）、`/api/public/monthly-share`（同时支持 `agy_*` 与 `codex_*` 账号）、`/api/public/uploads` 的字段白名单，分别展示用量（含顶部 `.profile-card` 最多 3 枚统一带 `· AGY`/`· Codex` 标识的内联 5h/7d 配额胶囊 + `+N 更多` 浮层、统一自定义 `.ui-select` 下拉菜单、总览趋势图 `#chart-group` 按`用户`/`账号`切换且同时支持 AGY 与 Codex 并联动`工具`筛选、7 天官方重置周期色带——所有剩余配额百分比统一显式标注 `剩`（中文）/ `left`（英文），重名账号在趋势图与 `#chart-quota-overlay` 自动追加 `AGY`/`Codex` 消歧——及 `#devices-list` 的 `v<8位hex>`/`待更新`/`旧版` 客户端版本徽标）、月度占比/家庭组统计（按 `AGY` / `Codex` / `其他` 分类行展示并带套餐等级徽标、`#share-scope` 分组 `<optgroup>`、按所选月份隐藏 0 Token 账号；AGY 账号视图下若成员当月存在启用账号追踪前的 `unattributed` 用量，显示单行内联说明 `#share-unattributed-note` 并在 7 天周期详情附带未归属徽标）和上传请求体流量。完整 Hub API 继续按用户密钥鉴权；公开账号统一支持完整域名脱敏格式（`aa***aa@domain.tld`：前缀长度 `>=6` 为 `ab***ef`，长度 `5` 为 `ab***e`，长度 `3–4` 为 `ab***`，长度 `2` 为 `a***`，长度 `1` 为 `***`，合并时保留更多前缀/可见字符防降级）并受 `cf-push.py` 严格未脱敏邮箱拦截守卫保护；密钥、原始邮箱、私有 `hint` 字段、会话文本、项目路径、OAuth 令牌和原始主机名绝不进入公开输出。
7. 同一用户的设备共享用户密钥，设备 ID 各自唯一。同一份日志不能被两个采集器重复上报到**同一个** Hub（会导致该 Hub 内总量翻倍）；若同一台电脑需要同时上报到**两个不同的 Token Hub**（例如同时接入 `idea.draftbench.uk` 与 `token.wty-yy.top`），为第二个 Hub 使用独立 `--root` 目录并传入 `--isolated` 参数，自动隔离 `TOKEN_MONITOR_SHARED_DIR`、`TOKSCALE_CONFIG_DIR`、随机启动错峰（`TOKEN_MONITOR_STARTUP_JITTER_MS`）与后台服务名，两套采集器只读本地日志、互不抢锁且不干扰原有 Hub。对于 Antigravity（CLI 单号切号、同机 `agy`/`agy2` 多配置目录并跑，以及 Linux/macOS/Windows IDE `state.vscdb` 与 Antigravity 2.0 `app_storage.json` 的 `agy.onboarding.lastLoginUsername` 跨平台切号）与 Codex，新版客户端内置 `agy-accounts.cjs`（无损 v2 增量缓存 + 内存缓存，并聚合 Codex 按账号每日 Token/费用归因）与 `quota-windows.cjs`（Codex 本地 JSONL `CODEX_CACHE_VERSION=3` 一次性历史回填 + 增量扫描、跨账号续写线程重归因、`~/.codex/auth.json` 最新 `plan` + `planUpdatedAt` 同步，以及 AGY 多号 Tier 1 内存 OAuth / Tier 2 本地 RPC 含 IDE 状态邮箱回退与无窗口时 `accountPlan` (`Pro`/`Free`/`Ultra`) 持久化 / `log429` 历史锚点 + 池级用量/费用归因，无额外定时器且保留空闲心跳，可用 `TOKEN_MONITOR_QUOTA_WINDOWS_ENABLED=0` 关闭），并在上传与心跳请求头携带 `x-token-usage-client-version` 供服务端 `data/client-versions.json` 跟踪版本。账号仅以确定性哈希 ID（`agy_<12位sha256>` / `codex_<12位sha256>`）上报；服务端放宽 `ACCOUNT_KEY_RE` / `STORED_ACCOUNT_KEY_RE` 同时接纳 `agy_*` 与 `codex_*` 并按 `planUpdatedAt` 单调新鲜度裁决套餐；网页端在用量趋势与 `#share-view` 的 7 天官方重置周期色带、分类账号行及配额胶囊中仅展示管理员在 `config/groups.json` 配置的别名，或完整域名脱敏邮箱（`aa***aa@domain.tld`，缺省回退 `AGY 账号 #1` / `Codex 账号 #1`）。Windows 下通过 `assets/client/.gitattributes` 与 `manage.py` 强制客户端 `.cjs` 纯 LF 换行，确保与服务端 `client-release` 哈希一致。
8. 固定版本见 `assets/versions.json`。npm 上同名的 `token-monitor` 不是 Javis603 项目；客户端使用官方 GitHub 依赖。升级时查看上游兼容性，再用 `scripts/pack_upstream.py` 从干净的官方 checkout 重建闭包。
9. 每次新增用户/Hub 并验证生效后，**必须**在回复中直接输出可直接转发给新用户 AI 的接入提示词：按以下固定模板填入新用户名、实际 Hub 域名（当前实例为 `token.wty-yy.top`）及从实例 `config/<用户名>-agent.env` 读取的该用户真实密钥，并保留 `[用户填写设备名称]` 占位符供对方填写；真实密钥**不得**写回 skill 仓库或任何文档：

   ```text
   [用户名]: 使用https://github.com/wty-yy/skills/tree/master/Tools/LLM/token-usage skill，上传token用量到<域名>，密钥为[密钥]，设备名称为[用户填写设备名称]
   ```

## 脚本

```bash
# 先取得每个新 Hub/token 的名称；此处 yy/wt 是当前实例已有名称
python3 <skill>/scripts/manage.py server --root <output> --url https://<domain> --user user-a=yy --user user-b=wt

# 下载并校验 Linux Node.js；已有兼容运行环境时可通过 server --node 指定
python3 <skill>/scripts/manage.py node --root <output>

# 为对应用户生成采集器，并通过 npm 安装运行依赖（若本机已有其他 Token Hub 采集器，加 --isolated 并换独立 --root 即可无冲突双开）
python3 <skill>/scripts/manage.py client --root <client-dir> --credentials <user-agent.env> --device <unique-id> --name "用户提供的设备名称" --install
python3 <skill>/scripts/manage.py client --root ~/token-usage-second-hub --credentials <user-agent.env> --device <unique-id> --name "用户提供的设备名称" --isolated --install

# 查看本机已识别的脱敏 AGY 账号（不暴露完整邮箱）
cd <client-dir> && npm run accounts

# 在服务端查看已上报的 AGY/Codex 账号提示、设置脱敏别名或创建家庭/用户组（热加载，无需重启）
python3 <skill>/scripts/manage.py list-accounts --root <output>
python3 <skill>/scripts/manage.py account-alias --root <output> --id agy_xxxxxxxxxxxx --alias "家庭主号 A"
python3 <skill>/scripts/manage.py account-alias --root <output> --id codex_xxxxxxxxxxxx --alias "Codex 主号"
python3 <skill>/scripts/manage.py group --root <output> --id family-a --name "家庭组 A" --accounts agy_xxxxxxxxxxxx,agy_yyyyyyyyyyyy
python3 <skill>/scripts/manage.py group --root <output> --id lab-agy --name "指定成员 AGY" --users user-a,user-b --clients antigravity,gemini

# 在服务端排查并安全回填已确认单号的追踪前 unattributed AGY 历史（默认只读 dry-run；--apply 自动创建 0600 备份并原子合并边界日与月汇总）
cd <output> && runtime/bin/node deploy/backfill-unattributed.js --list
cd <output> && runtime/bin/node deploy/backfill-unattributed.js --user <user-id> --device <device-id> --account agy_xxxxxxxxxxxx --from YYYY-MM-DD --to YYYY-MM-DD
cd <output> && runtime/bin/node deploy/backfill-unattributed.js --user <user-id> --device <device-id> --account agy_xxxxxxxxxxxx --from YYYY-MM-DD --to YYYY-MM-DD --apply
```

Node.js 要求至少 22.22.0。生成脚本不启动系统服务、不配置 DNS、不签发证书，也不上传用量；这些步骤按对应参考在实际任务的授权范围内完成。

## 验收

- 在生成目录运行 `TZ=Asia/Shanghai node --test tests/*.test.js`、`python3 tests/cf-push.test.py` 与 `python3 tests/auto-update.test.py`，验证用户隔离、快照替换、公开字段、历史恢复、设备删除、上传限制、Cloudflare 推送及自动更新/回滚逻辑。
- 客户端目录另可运行 `npm test`（覆盖 `name.test.cjs`、`agy-accounts.test.cjs`、`updater.test.cjs` 与 `quota-windows.test.cjs`，在 Linux/macOS/Windows 下均以隔离 `HOME`/`USERPROFILE`/`APPDATA` 执行）。
- 验证公网 HTTPS、`deploy/verify.js`、服务自启、证书重载与一次实际备份。使用隔离目录做合成数据测试，不把测试记录混入真实用户。
- 使用 Cloudflare 推送时，另运行 `python3 tests/cf-push.test.py`，验证公开快照、资源增量发布和失败时保留状态；公网确认 `X-Hub-Source`、缓存命中、304 和真实客户端上传，不能只检查推送脚本退出码。
- 客户端先 `npm run preview`，再按客户端参考启用后台服务；确认服务运行和自启动、对应用户设备出现、设备 ID 未重复、日志含成功上传记录。除用户明确要求外，不以仅生成配置、一次上传或前台运行作为安装完成。
- 页面变化检查桌面和手机布局、用户/周期筛选和空数据状态；趋势图同时检查桌面悬浮、手机点按定位、抬手保留提示与外部点按关闭。只部署新采集器时，接口结果和设备状态足以验证，无需重做网页。
- 网页保留浏览器语言自动选择、中英文按钮、黑白主题切换，以及单日/模型缓存命中率。命中率口径见服务端参考；缺少拆分时不猜测比例。
- 每次新增用户/Hub 后，确认已在回复中直接展示填好新用户名、实际 Hub 域名与该用户密钥的标准接入提示词（保留 `[用户填写设备名称]` 占位符），且未把任何真实密钥写回 skill 仓库。
