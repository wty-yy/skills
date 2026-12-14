# 当前实例

以下为已有部署的定位信息。维护时先检查实际状态，不将这些值作为新部署的默认值。凭据与实时统计不存入 skill。

| 项目 | 位置或配置 |
| --- | --- |
| 公共网页 | `https://token.wty-yy.top` |
| SSH 别名 / 公网 IPv4 | `racknerd_188` / `192.255.132.188` |
| 服务端目录 | `/root/token_usage` |
| 服务端用户配置 | `/root/token_usage/config/users.json` |
| 用户接入文件 | `/root/token_usage/config/wty-agent.env`、`wt-agent.env`、`yjs-agent.env`、`zms-agent.env`、`xfy-agent.env`、`sxy-agent.env`、`yjw-agent.env`、`zbc-agent.env`、`zh-agent.env`、`xzj-agent.env`、`ghw-agent.env` |
| 服务 / 定时器 | `token-usage.service`（`MemoryMax=256M`、`HUB_PERSIST_INTERVAL_MS=30000`、`PUBLIC_STATS_SCHEMA=2`、SQLite WAL） / `token-usage-backup.timer` / `token-usage-update.timer`（每 6 小时 `00/6:15:00` 运行 `deploy/auto-update.py`） |
| 客户端自动更新包 | `/root/token_usage/client-release/`（目录 `755`、`.cjs` + `manifest.json` `644`，经 `GET /api/client-update` 鉴权分发） |
| HTTPS / HTTP / loopback | `9443` / `80` / `17320` |
| Cloudflare 条件 | `(http.host eq "token.wty-yy.top" and ssl)` |
| Cloudflare Destination port | `9443` |
| Cloudflare Worker / 路由 | `token-usage` / `token.wty-yy.top/*`，失败时自动关闭 |
| Cloudflare KV / 绑定 | `token-usage-public` / `HUB_PUBLIC` |
| 公开快照推送 | `token-usage-cf-push.timer`，188 每 10 分钟运行 `deploy/cf-push.py` |
| 证书 / 续期 | `/root/token_usage/deploy/tls/` / `/root/.acme.sh` |
| 既有服务占用 | x-ui `443`、`2096`；Xray `8443`、`2053`、`2083` |
| 本机工作目录 | `/home/yy/Documents/ai_search/token_usage` |
| 本机 agent 目录 | `/home/yy/Documents/ai_search/token_usage/agent` |
| 本机归属 / 设备 ID | `wty` / `yy-x570-ud` |
| 本机设备展示名称 | `yy-X570-UD` |
| 本机 agent 配置 | 上述 agent 目录的 `.env`，权限 `600` |
| 本机用户服务 | `~/.config/systemd/user/token-usage-agent.service`（单进程 `run.cjs`，`RAYON_NUM_THREADS=2`、`Nice=15`、`IOSchedulingClass=idle`、`IOWeight=10`、`CPUQuota=50%`、`MemoryHigh=512M`，无硬 `MemoryMax=`；无 `limits.conf` 覆盖） |
| 本机 Node.js | `/home/yy/.nvm/versions/node/v22.22.2/bin/node` |
| 完整实例操作说明 | 本机及服务器的 `deploy/operations.md` |

当前十一个 Hub/token 名称及用户 ID 均为 `wty`、`wt`、`yjs`、`zms`、`xfy`、`sxy`、`yjw`、`zbc`、`zh`、`xzj`、`ghw`。前四位密钥于 2026-10-25 重新生成，`xfy` 于 2026-10-27、`sxy` 于 2026-11-10、`yjw` 于 2026-11-27、`zbc` 于 2026-12-03、`zh`、`xzj` 与 `ghw` 于 2026-12-11 新增独立密钥。实际密钥仅从实例配置读取，新增 Hub 时逐个询问名称。本机、`ssh 4090`、`ssh 4090_133`、`ssh hongjun` 的现有采集器均归属 `wty`，设备 ID 和展示名称保留；均已设为每小时上传（`TOKEN_MONITOR_INTERVAL_MS=3600000`、`TOKEN_MONITOR_WATCH=0`）。2026-12-08 已将 `racknerd_188` Hub 与上述 4 台 `wty` 采集器升级至上游 `fcd8d5c2`（`tokscale 4.25.0`），温和资源限额已固化写入 `token-usage-agent.service` 且临时 drop-in 已清理。2026-12-11 已升级 `racknerd_188` Hub、公开网页与上述 4 台 `wty` 采集器支持自动多 AGY 账号识别（`agy-accounts.cjs` + SQLite `account_history` + `config/groups.json` 热加载）及「月度占比 / 单用户 AGY 账号趋势」视图，并随后完成全栈性能优化上线：服务端启用 `PUBLIC_STATS_SCHEMA=2`、`HUB_PERSIST_INTERVAL_MS=30000`、`MemoryMax=256M`、SQLite WAL 与增量/gzip/心跳协议（`/api/ingest/delta`、`/api/ingest/heartbeat`、`capabilities` 协商）；前端升级为零空闲重绘（2D 停止 rAF、延迟构建 3D SVG）并双兼容 v1/v2；4 台 `wty` 采集器全部切换为单进程 `run.cjs`（5 项预加载补丁 + 无损 v2 `agy-account-cache.json` + `RAYON_NUM_THREADS=2` + `CPUQuota=50%` + `TOKEN_MONITOR_LIMITS_ENABLED=0`）；服务端 `config/groups.json`（权限 `0600`）已配置 3 个独立共享 AGY 账号的脱敏别名且保留空家庭组（`groups: []`）。同日上线双端低开销自动更新：`racknerd_188` 启用 `token-usage-update.timer`（每 6 小时通过 `deploy/auto-update.py` 以 GitHub ETag/304 检查 `Tools/LLM/token-usage/assets`，沙箱测试通过后差分应用并原子维护 `client-release/`，服务端失败自动回滚）及 `GET /api/client-update`（随上传/心跳 ACK 下发 `capabilities.clientVersion`）；4 台 `wty` 采集器同步原地升级部署 `updater.cjs`（已最新时零额外请求，支持校验、沙箱单测、原子替换、跨平台重启与连续崩溃自动回滚）。随后上线「官方 5h / 7d 配额重置窗口（AGY + Codex）」与 Windows LF/测试隔离兼容修复，并将网页界面精简收敛为三页签（`用量` / `模型` / `月度占比`）：服务端通过 `auto-update.py` 维护 SQLite `quota_windows`（60 天保留 + 抗抖动单调合并）、`capabilities.quotaWindows: 1` 与 `/api/public/stats` 紧凑 `quotaWindows` 投影；网页移除独立的第 4 个配额页签，直接在「用量」趋势图与「月度占比」视图中叠加 7 天官方 AGY/Codex 重置周期色带并内联紧凑实时 `5h / 7d` 配额状态胶囊（支持旧 `?tab=quota` 链接安全回退、0 空闲重绘）；4 台 `wty` 采集器升级至 8 文件纯 LF 客户端包（新增 `quota-windows.cjs` / `quota-windows.test.cjs`，涵盖 Codex 增量 JSONL `rate_limits` 扫描与 AGY Tier 1 内存 OAuth / Tier 2 本地 RPC / `log429` 历史锚点，保留空闲心跳且无额外定时器）。2026-12-14 批量上线五项升级（客户端包哈希 `ba7df2cd88306696`）：公开账号别名支持完整域名脱敏邮箱显示（统一 `aa***aa@domain.tld`：前缀长度 `>=3` 均保留前 2 位，即 `>=6` 为 `ab***ef`、`5` 为 `ab***e`、`3–4` 为 `ab***`、`2` 为 `a***`、`1` 为 `***`，客户端与服务端合并防降级）并强化 `cf-push.py` 未脱敏邮箱拦截守卫；采集器新增 Antigravity 2.0 `app_storage.json`（`agy.onboarding.lastLoginUsername`）跨平台归因与 Tier 2 本地 RPC 邮箱回退；网页端顶部 `.profile-card` 配额胶囊上限设为 3 枚并新增 `+N 更多` 浮层（同邮箱跨 AGY/Codex 重名时在内联胶囊与 `#chart-quota-overlay` 自动追加 `AGY`/`Codex` 消歧）、全部下拉控件统一为自定义 `.ui-select`、总览趋势图新增 `#chart-group`（`用户`/`账号`）切换；全链路新增客户端版本追踪（采集器发送 `x-token-usage-client-version`、服务端持久化 `data/client-versions.json`、`/api/public/stats` 输出 `latestClientVersion` 与设备级 `clientVersion`、`#devices-list` 展示 `v<8位hex>`/`待更新`/`旧版` 徽标），`racknerd_188` 经 `auto-update.py` 更新且 4 台 Linux `wty` 节点均已同步升级。同日继续上线 Codex 按账号月度占比、供应商分类与套餐等级体系（客户端包哈希 `31aae77193263f43`）：客户端 `quota-windows.cjs` 与 `agy-accounts.cjs` 升级 `CODEX_CACHE_VERSION=3`（一次性历史回填 + 增量扫描、跨账号续写 Codex 线程重归因、`~/.codex/auth.json` 最新 `plan` + `planUpdatedAt` 同步，以及 AGY OAuth/RPC 无窗口时 `accountPlan` `Pro`/`Free`/`Ultra` 持久化），将 `codex_*` 每日 Token/费用与 `agy_*` 统一纳入账号归因；服务端放宽 `ACCOUNT_KEY_RE`/`STORED_ACCOUNT_KEY_RE` 同时接纳 `agy_*` 与 `codex_*`，在 `/api/public/stats` 账号中输出 `{ id, alias, provider, plan }` 并按 `planUpdatedAt` 单调新鲜度裁决套餐；网页端「月度占比」支持 `AGY`/`Codex`/`其他` 分类行、`#share-scope` `<optgroup>` 分组、套餐等级徽标及按所选月份隐藏 0 Token 账号，「用量」趋势图 `分组: 账号` 支持 AGY 与 Codex 并联动 `工具` 筛选；同步清理历史中个别跨号误归因的旧 Codex `Plus` 配额窗口，4 台 Linux `wty` 节点均升级至 `31aae77193263f43` 并经 Cloudflare KV 推送上线。原始邮箱、账号 UUID、OAuth 令牌与私有提示均不进入公开接口或 skill 仓库。不要再启动桌面客户端重复上传。

### 新增用户标准接入提示词模板

新增用户并完成配置后，按以下固定模板输出给用户（实际密钥仅从本机或服务器实例的 `config/<用户名>-agent.env` 读取，**不得**写入 skill 或任何文档）：

```text
[用户名]: 使用https://github.com/wty-yy/skills/tree/master/Tools/LLM/token-usage skill，上传token用量到token.wty-yy.top，密钥为[密钥]，设备名称为[用户填写设备名称]
```

```bash
# 服务器状态
ssh racknerd_188 'systemctl status token-usage --no-pager; systemctl list-timers token-usage-backup.timer token-usage-update.timer --no-pager'

# 本机状态
systemctl --user status token-usage-agent --no-pager
journalctl --user -u token-usage-agent -n 30 --no-pager
```

这是部署定位参考，不是备份。恢复需要实例的 `backups/`、凭据和数据；不从 skill 创建新令牌替代工作中的旧令牌。


2026-10-25 迁移：原 `racknerd_184` 因月流量超额暂停，其完整备份尚未取回。188 当前数据来自上述四台设备重新上传；其余用户和设备需更新新密钥后补传。已验证的 188 异地备份为本机工作目录 `backups/188-usage-20261025T114805Z.tar.gz`，包含四个用户配置、四台 wty 设备快照和完整当前历史 SQLite；该备份不是 184 的完整历史副本。

Hub 所有设备合计的上传请求体预算默认为 5 GB/天（Asia/Shanghai 零点换日，支持通过 `DAILY_UPLOAD_LIMIT_BYTES` 环境变量临时放宽），计数在 `history.sqlite/upload_usage`，重启保留，超额返回 429。2026-10-25 起网页资源、公开统计、上传流量面板和客户端 health 响应由 Cloudflare KV 提供；188 每 10 分钟主动推送，公开请求不回源，边缘缓存 60 秒并使用 ETag/304。推送失败保留旧快照；私有 API 及设备上传仍鉴权回源且不缓存。凭据只在本机及服务器实例的 `config/cloudflare.env`，不写入 skill。Worker 源码、推送脚本、回滚方式见实例 `deploy/operations.md`。这不限制 VPS 上其他服务的流量。

同账号的 `opencode-usage`、`commandcode-usage` 网站也每 10 分钟发布；源码位于本机相邻的 `opencode_usage/`、`commandcode_usage/`，操作说明见各目录 `AGENTS.md`。2026-10-25 已改为将 HTML 与元信息合并到一个 KV 键，每次发布只写一次；Worker 一次读取 HTML 与元信息，使用 60 秒实例内短缓存和 Last-Modified/304，保留原有访问保护。三个网站的常规定时 KV 写入合计约 432 次/天，不含部署、人工推送和重试。
