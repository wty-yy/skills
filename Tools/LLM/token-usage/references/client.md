# 无界面客户端

## 安装

在实际使用 AI 工具的系统用户下安装。Node.js 至少 22.22.0，需要 npm 和 git；不要在 VPS 的 root 账号采集另一台电脑的数据。

先确定用户归属并询问设备展示名称，从管理员取得该用户的 `<user-id>-agent.env`，不要把整个 `users.json` 交给其他用户。Hub URL 和密钥复用已有服务端配置；新建 Hub 时另外询问 Hub/token 名称，不与设备名称混为一项。

```bash
SKILL=/path/to/token-usage
CLIENT="$HOME/token-monitor-agent"

python3 "$SKILL/scripts/manage.py" client \
  --root "$CLIENT" \
  --credentials /path/to/user-a-agent.env \
  --device unique-device-id --name "用户提供的设备名称" --install

cd "$CLIENT"
npm run preview
# 随后按下方「后台运行」启用自动上传与自启动
```

`preview` 不上传，`once` 上传一次，`start` 监视文件变化并持续上传。首次启动检查固定的 Tokscale 原生二进制并按需下载、校验；Hub 本身不需要这一步。

配置完成后默认继续安装并启用后台服务，不询问是否自动上传或上传频率。未指定频率时，已有安装保留 `.env` 中的设置，新安装默认使用 1 小时周期（`TOKEN_MONITOR_INTERVAL_MS=3600000`）并关闭实时文件监听（`TOKEN_MONITOR_WATCH=0`），通过本地历史与会话归档保留两次上传之间的完整记录，避免实时文件监听高频重传 ~1 MB 快照耗尽服务端每日上传预算与网卡流量。用户指定频率时设置 `.env` 中的 `TOKEN_MONITOR_INTERVAL_MS`（毫秒）并重启服务；用户明确要求手动上传时才只使用 `npm run once`，不启用后台服务。

安装从官方 GitHub 提交解析 `token-monitor` 依赖，并固定其兼容的 Tokscale 基础版本。`--omit=dev` 不安装 Electron。生成的 `package-lock.json` 留在客户端目录，不放入 skill。

生成目录中的 `run.cjs` 以**单进程模式**运行：加载同目录 `.env`（缺省回退 `TOKEN_MONITOR_WATCH=0`、`TOKEN_MONITOR_INTERVAL_MS=3600000`、`TOKEN_MONITOR_LIMITS_ENABLED=0`、`RAYON_NUM_THREADS=2`）并在进程内直接挂载官方 `agent.js`（不再常驻额外包装父进程，减少约 45 MiB RSS），同时在 `agent.js` 加载前注入 5 项运行时轻量补丁（无本地 Cursor 数据时静默跳过避免轮询风暴、定价目录按 `mtime/size` 跳过冗余重写、关闭未使用的原生范围扫描、`opencode.db` WAL 感知缓存，以及拦截 `syncPayload` 在增量上传时保留 `history.daily` 费用基准）。网络传输通过首次全量 `POST /api/ingest`（携带 `x-token-usage-agy-delta: 1` 与本地规范版本头 `x-token-usage-client-version`）的 200 ACK 动态协商服务端 `capabilities`（`gzip` / `heartbeat` / `agyDelta` / `quotaWindows` / `clientVersion`）：后续变更走 gzip 压缩（`>= 1 KiB`）的 `POST /api/ingest/delta`（仅附带变更日的 `agyAccounts`、未确认变更的 `quotaWindows` 与变更时的 `displayName`），无数据变化时自动降级为 ~78 B 的 `POST /api/ingest/heartbeat`（所有三类上传/心跳请求均附带 `x-token-usage-client-version` 供服务端追踪设备客户端版本）；上传后按需触发异步空闲堆回收。默认开启历史与删除会话归档，关闭项目、会话标题和旧版供应商额度采集（官方 5h/7d 配额窗口由内置 `quota-windows.cjs` 独立负责，默认开启）。用户需要这些附加功能时再单独配置。

### 客户端自动更新（`updater.cjs`）与原地升级

- **零额外请求探测与版本上报**：客户端随 `run.cjs` 内置 `updater.cjs`，启动时按本地全部受管 `.cjs` 文件计算规范版本哈希，并在 `/api/ingest`、`/api/ingest/delta`、`/api/ingest/heartbeat` 请求头中上报 `x-token-usage-client-version`；同时与 ACK 返回的 `capabilities.clientVersion` 比对，版本一致时 **0 额外网络请求**。
- **校验、沙箱测试与原子替换**：检测到 Hub 发布新版本时，常驻模式附带随机错峰抖动（默认 `TOKEN_MONITOR_UPDATE_JITTER_MS=15000`，`--once` 模式为 `0`），携带用户密钥与 `If-None-Match` 向 `GET /api/client-update` 拉取 gzip 包；严格校验每个 `.cjs` 文件的 SHA-256、规范版本哈希及 `minNodeMajor`，写入临时目录执行 `node --check` 与 `node --test *.test.cjs`（剥离 `TOKEN_MONITOR_*` 环境变量并复用本地 `node_modules`）。通过后备份旧文件至 `state/update-backup/`、写入 `state/update-state.json`（`pendingVerify: true`）再原子替换。
- **跨平台重启与自动回滚**：Linux systemd / macOS launchd 由服务管理器接管重启（`exit(0)`），Windows/独立常驻进程延迟 2 秒 `detached` 重启新实例，`--once` 定时任务自然退出并在下次调度生效；新版本首次成功上传或心跳即清除 `pendingVerify`，若连续超过 2 次启动未能完成健康上报则自动还原 `state/update-backup/` 并对该版本冷却 6 小时。
- **开关、换行规范与测试**：可在 `.env` 中设置 `TOKEN_MONITOR_AUTO_UPDATE=0` 关闭自动更新（`--dry-run` 与 `--accounts` 模式自动跳过）。仓库通过 `assets/client/.gitattributes`（`*.cjs text eol=lf`）与 `manage.py` 二进制写入统一标准化 `.cjs` 为纯 LF，避免 Windows `autocrlf` 导致与服务端 `client-release` 规范哈希不一致。在客户端目录运行 `npm test`（执行 `node --test name.test.cjs agy-accounts.test.cjs updater.test.cjs quota-windows.test.cjs`，在 Windows 下完整隔离 `USERPROFILE`/`APPDATA`/`LOCALAPPDATA`）可验证全套客户端逻辑。
- **已有机器原地升级**：若本机已存在指向目标 Hub 的采集器，**必须**在原目录原地升级并保留原有 `.env` 与 `TOKEN_MONITOR_DEVICE_ID`（不要新建第二个采集器或更换设备 ID）；升级到含 `updater.cjs` 的版本后，后续客户端脚本升级将自动完成，无需再手动跑 skill。

### 多 Antigravity（AGY）与 Codex 账号自动识别（支持切号与同机双开）

客户端内置 `agy-accounts.cjs`（与 `quota-windows.cjs` 联动），随 `run.cjs` 自动启用（无需手动切号命令；如需关闭可在 `.env` 设置 `TOKEN_MONITOR_AGY_ACCOUNTS_ENABLED=0`）：
- **AGY CLI 单号切换与同机多开（如 `agy` + `agy2`）**：自动读取主目录 `~/.gemini/antigravity-cli/log/cli-*.log`、自动发现 `~/.agy*-home/.gemini/antigravity-cli/log/`（亦可通过 `--agy-homes` 或 `.env` 中 `TOKEN_MONITOR_AGY_HOMES=路径1,路径2` 指定自定义多配置目录），结合对话 `.db` 中 `gen_metadata`、`steps.metadata` 时间戳与 `root_cascade_id`（子 Agent / Swarm 自动继承父会话归属），即使同一会话在不同时间切换不同 Gmail 也能按每次生成精准拆分。
- **AGY IDE 跨平台切号（兼容 Antigravity 2.0）**：自动每 30 秒轻量检测 `state.vscdb`（含 `-wal`）及 Antigravity 2.0 `app_storage.json`（提取 `agy.onboarding.lastLoginUsername`，跨平台覆盖 Linux `~/.config/Antigravity/...`、macOS `~/Library/Application Support/Antigravity/...`、Windows `%APPDATA%\Antigravity\...`）修改时间，按最新来源原子更新本地切号时间线（`state/agy-auth-timeline.json`），将后续 IDE 会话自动归属到对应账号；启用追踪前的历史 IDE 会话诚实计入 `unattributed`，不误归当前账号。
- **Codex 按账号每日 Token / 费用归因与跨账号续写重归因**：基于 `quota-windows.cjs` 的 `CODEX_CACHE_VERSION=3` 一次性历史回填 + 增量 JSONL 扫描，产出 `codex_<12位sha256>` 账号级每日 Token 与估算费用，并与 `agy_*` 共同写入 `agyAccounts` 随增量协议上传；当同一 Codex 线程在不同日期切换账号续写时，结合 7d 重置归属与切号时间线自动将续写日期的用量及 7d 重置重归因至实际续写账号，避免误归原会话创建账号。
- **低开销与隐私脱敏**：本地在 `state/agy-account-cache.json` 使用**无损 v2 增量缓存**（模型索引表 + 提升 `rootCascadeId` + 秒级时间戳 + 内存态缓存 + WAL 感知 SQLite 校验与读取失败不投毒），缓存体积减半且热扫描低于 20 ms；上传时仅携带确定性哈希 ID（`agy_<12位sha256>` / `codex_<12位sha256>`，同一邮箱在不同用户/不同电脑上生成相同 ID，便于服务端自动汇总共享号）和完整域名脱敏提示（统一 `aa***aa@domain.tld`：前缀长度 `>=6` 为 `ab***ef@domain.tld`，长度 `5` 为 `ab***e@domain.tld`，长度 `3–4` 为 `ab***@domain.tld`，长度 `2` 为 `a***@domain.tld`，长度 `1` 为 `***@domain.tld`；合并时优先于旧版 `@d***` 及更短前缀提示、不降级，原始邮箱绝不上报）。可运行 `npm run accounts` 查看本机识别到的脱敏账号 ID。

### 官方 5h / 7d 配额重置窗口与套餐等级采集（`quota-windows.cjs`）

客户端内置 `quota-windows.cjs`，与上传周期同步执行（**零额外常驻定时器**，无窗口变化时自动省略字段并完整保留 ~78 B 空闲心跳；如需关闭可在 `.env` 设置 `TOKEN_MONITOR_QUOTA_WINDOWS_ENABLED=0`）：
- **Codex 本地增量 JSONL 扫描与 `auth.json` 套餐同步（零网络请求）**：升级至 `CODEX_CACHE_VERSION=3`（首次自动一次性回填历史按账号每日用量与 `rate_limits`，后续按 `mtime/size` 增量扫描，热扫描 `< 5 ms`），支持跨账号续写线程重归因；同时读取 `~/.codex/auth.json` 同步最新订阅等级（`plan`）及修改时间戳（`planUpdatedAt`），即使本机无新增 Codex 会话也能将退订/升降级后的最新套餐刷新至服务端而不污染 `lastSeen`；账号仅以确定性哈希 `codex_<12位sha256>` 上报，不外传原始会话、账号 UUID 或邮箱。
- **Antigravity 多账号分级探测、代理穿透、零窗口套餐持久化与历史锚点**：
  - **Tier 1 直连 OAuth（3 级安全代理回退与路径记忆）**：读取主目录与多配置目录（支持无头服务器与 `switch-agy` 切号账号）的本地凭证，仅在内存中刷新访问令牌（绝不改写磁盘 OAuth 文件），查询各模型池官方剩余配额、重置时刻与订阅等级（`Pro`/`Free`/`Ultra`）。内置零依赖 HTTP/CONNECT 代理通道，按「显式 `.env`/环境变量 `HTTPS_PROXY`/`HTTP_PROXY` → 直连（死代理自动回退直连，无代理/TUN 主机直达零开销）→ 仅前两者均失败时安全读取当前用户系统/Shell 静态代理配置（Windows `HKCU\...\Internet Settings`、macOS `scutil --proxy`、Linux `~/.config/environment.d/*.conf`、`~/.bashrc`/`~/.zshrc`/fish 及一级家目录 `source` 的静态变量展开如 `$MIXED_PORT`、以及当前用户 `~/.config/{mihomo,clash,clash-verge}/config.yaml` 的 `mixed-port`/`port`，绝不执行脚本或盲扫未知端口）」自动切换，并在进程内存中缓存成功路径（可在 `.env` 设 `TOKEN_MONITOR_AUTO_PROXY=0` 关闭自动发现）；默认放行 `127.0.0.1`/`localhost`/`::1` 与 `NO_PROXY`。新安装时 `manage.py client` 还会把当前 shell 的 HTTP/HTTPS 代理快照写入首次生成的 `.env`，并在 systemd 单元中写入 `Environment="NODE_USE_ENV_PROXY=1"`。
  - **Tier 2 本地 RPC（POSIX UID 隔离 + Antigravity 2.0 归因回退）**：无直连 OAuth 凭证时回退查询本机运行的 Antigravity RPC；在 Linux/macOS 多用户宿主机上自动将进程发现收窄为当前 UID（`ps -x -U <uid>`），避免误扫其他系统用户的 Antigravity 进程；若 RPC 响应省略邮箱，自动按最新修改时间回退读取 `app_storage.json` / `state.vscdb` 中的登录邮箱完成账号归属。
  - **Tier 3 可选 CLI 回退**：默认关闭；在需要时可在 `.env` 中显式设置 `TOKEN_MONITOR_QUOTA_CLI_FALLBACK=1`，当 Tier 1/Tier 2 未覆盖该账号时（同时兼容桌面 IDE 与纯 CLI 宿主机），回退调用本地 `agy` CLI 读取配额。
  - **零窗口 `accountPlan` 持久化**：当 OAuth 或 RPC 返回账号订阅等级（`Pro`/`Free`/`Ultra`）但暂无可用 `resetTime` 窗口（零窗口）时，仍独立上报 `accountPlan`（含 `planUpdatedAt`），确保服务端与页面持久展示准确套餐徽标；
  - **`log429` 历史锚点与池级归因**：结合本地日志中的 429 限流时间戳重建历史耗尽锚点，并关联每次配额窗口内的分模型池 Token / 估算费用消耗。
- **按窗口哈希增量上报**：本地记录服务端已确认的窗口与套餐摘要（`ackedWindowHashes`），仅在服务端声明 `capabilities.quotaWindows: 1` 且窗口或套餐元数据发生变化时随 `/api/ingest` 或 `/api/ingest/delta` 附带 `quotaWindows`，避免重复上传与打破空闲心跳。

首次安装未指定名称时，脚本在交互终端询问；非交互运行缺少名称时会停止，由 agent 询问用户后以 `--name` 重试。名称保存在 `.env` 的 `TOKEN_MONITOR_DEVICE_NAME`，上传时作为 `displayName` 附加到原生协议。

重复运行生成脚本保留已有 `.env`，`--credentials` 与 `--device` 用于首次配置，`--name` 可更新展示名称。修改展示名称后重启采集服务即可，不修改设备 ID。切换账户、域名或设备 ID 前先停止采集器，按迁移说明处理。

## 后台运行

Linux 生成用户级 systemd 单元，使用生成时找到的 Node.js 绝对路径，不依赖交互式 shell 或 nvm 初始化。

```bash
mkdir -p ~/.config/systemd/user
install -m 644 "$CLIENT/token-usage-agent.service" ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now token-usage-agent

systemctl --user status token-usage-agent --no-pager
journalctl --user -u token-usage-agent -n 50 --no-pager
systemctl --user stop token-usage-agent
systemctl --user start token-usage-agent
```

如果需要退出登录后继续运行，检查 `loginctl show-user "$USER" -p Linger`，按本次任务需要启用该用户的 linger。服务使用 `Restart=always`，因为官方 agent 在 SIGTERM/SIGHUP 后正常退出，`on-failure` 不会重新启动它。

生成的用户级 systemd 单元默认写入温和的后台资源限制与代理兼容变量：`Environment="RAYON_NUM_THREADS=2"`、`Environment="NODE_USE_ENV_PROXY=1"`、`Nice=15`、`IOSchedulingClass=idle`、`IOWeight=10`、`CPUQuota=50%`、`MemoryHigh=512M`（确保无旧 `limits.conf` drop-in 覆盖为 `25%`），且刻意**不设置**硬上限 `MemoryMax=`——因为 Tokscale 扫描大量历史日志时峰值常驻内存会短暂超过 `512M`，硬限制会触发 OOM 杀死采集器，而 `MemoryHigh` 仅做温和限速与回收。升级后的上游已复用 `source-message-cache-v2`（含 Antigravity CLI/IDE）并单次 `--window` 读取全周期，保持 `TOKEN_MONITOR_INTERVAL_MS=3600000`、`TOKEN_MONITOR_WATCH=0` 与 `TOKEN_MONITOR_LIMITS_ENABLED=0` 即可大幅降低磁盘写入；超大日志集可按需设置可选环境变量 `TOKEN_MONITOR_ALL_TIME_TIMEOUT_MS`（默认 `300000`），WSL 扫描 `TOKEN_MONITOR_WSL_SCAN` 默认已关闭（`0`）。

macOS/Windows 使用相同 npm 客户端与 `.env`，持续运行交给 launchd 或 Task Scheduler；生成的 systemd 单元只用于 Linux。Windows/macOS 后台配置二选一，严禁混用或无间隔循环：
- **单常驻进程**：运行单个不带 `--once` 的 `node run.cjs`（依赖内置 `intervalMs` 定时上传）；若配置守护重启，重启退避延迟必须 `>= 60` 秒。
- **系统定时单次任务**：由 Task Scheduler / launchd **每 1 小时触发一次** `node run.cjs --once`（Task Scheduler 设为「如果任务已在运行则请勿启动新实例」），脚本内部严禁包裹 `while` 循环或报错后 0 延迟重试。

Node.js 路径变化后重新生成单元或调整 `ExecStart` 和 `PATH`。

安装完成前确认后台服务正在运行、已设置自启动，启动日志含 `intervalMs=3600000 watch=false projects=off history=on sessionArchive=on limits=off`（未出现每几秒重复请求），并通过成功上传日志及 Hub 中的设备记录验证；不要只给用户留下待执行命令。

### 同机双 Hub 共存（`--isolated` 无冲突模式）

如果本机已经运行了另一个 Token Hub 的采集器（例如同时向另一个看板如 `idea.draftbench.uk` 上报，或已装有 `token-usage-agent.service` / `gemini-usage`），**不要停止或覆盖原采集器**，而是为第二个 Hub 使用独立的 `--root` 目录并加上 `--isolated`：

```bash
python3 "$SKILL/scripts/manage.py" client \
  --root "$HOME/token-usage-wty-agent" \
  --credentials /path/to/user-agent.env \
  --device unique-device-id --name "用户提供的设备名称" \
  --isolated --install
```

`--isolated` 会自动完成四项隔离，确保两个 Hub 采集器完全互不干扰：
1. 在 `.env` 中写入独立的 `TOKEN_MONITOR_SHARED_DIR=<root>/tm-shared`（隔离 `agent.pid`、会话归档与锚点，避免两进程互相判定冲突或踩踏状态）；
2. 在 `.env` 中写入独立的 `TOKSCALE_CONFIG_DIR=<root>/tokscale-cfg`（隔离 Tokscale 缓存与文件锁，同时 `agy-accounts.cjs` 优先使用该自定义目录避免重复扫描默认 IDE 缓存）；
3. 写入 `TOKEN_MONITOR_STARTUP_JITTER_MS=60000` 错开同机多采集器重启时的并发 Tokscale 扫描峰值；
4. 若未显式传入 `--service`，自动按目标 Hub 域名生成独立服务名（如 `token-usage-agent-token-wty-yy-top.service`），不会覆盖原有的 `token-usage-agent.service`；macOS launchd / Windows Task Scheduler 也对应使用独立标签或任务名。

两套采集器对本地 AI 日志目录（Antigravity / Codex / Claude 等）均只读，互不串数据；注意**不要**把两个采集器指向**同一个** Hub，否则会在同一 Hub 中重复计数。

## 从桌面客户端迁移

- 停止桌面客户端及其自动启动项，再启动 agent。不要同时运行两个采集器。
- 同一用户继续采集同一台设备时，复用原设备 ID，避免 Hub 把同一份历史作为另一台设备相加。
- 默认状态目录为 Linux `~/.config/Token Monitor/`、macOS `~/Library/Application Support/Token Monitor/`、Windows `%APPDATA%\Token Monitor\`，可用 `TOKEN_MONITOR_SHARED_DIR` 指定。保留已有状态与归档。
- 如果旧连接同步过会话标题，在旧 Hub、旧密钥、旧设备 ID 和旧状态目录仍可用时，执行一次 `--sync-session-titles=false` 的旧连接上传，确认清理后迁移。不要只删除本地状态。
- 改变设备 ID 后，确认旧采集器不会重新创建旧设备，再用对应用户的鉴权设备删除 API 清除旧快照。删除也会移除该设备的归档，不能把它当成普通隐藏开关。

## 检查与排查

成功日志形如 `posted <device-id>: today=... month=... allTime=...`。从公开统计确认正确用户下出现设备，历史与总量符合本地 preview。传输故障查看实际 agent 日志，不把仅健康检查成功当成上传成功。

| 现象 | 检查 |
| --- | --- |
| 401 | 对应用户的 Hub 密钥与 URL，不使用供应商 API key |
| 429 `daily_upload_limit` | 服务端每日上传请求体预算已满；先排查是否有客户端漏关 `TOKEN_MONITOR_WATCH=0` 或外部脚本每几秒死循环调用 `--once`，止血后可在服务端通过 `DAILY_UPLOAD_LIMIT_BYTES` 临时放宽当日余量或等待零点重置 |
| 设备互相覆盖 | 同一用户下的设备 ID 必须唯一 |
| 总量翻倍 | 双采集器、WSL 重叠、复制日志或重复的账号级导出 |
| 缺少某工具 | 检查默认数据目录、当前系统用户（及 `HOME`/`XDG_*` 未被重定向到隔离目录）、`TOKEN_MONITOR_CLIENTS` 与自定义扫描路径；Antigravity CLI 读取 `~/.gemini/antigravity-cli/conversations/*.db`，Antigravity IDE 读取桌面 RPC 与 `~/.gemini/antigravity`。若辅助配置目录（如 `~/.agy2-home/.gemini/antigravity-cli/conversations`）已软链到默认目录，无需再通过 `TOKSCALE_EXTRA_DIRS` 重复添加 |
| AGY 配额缺失/停滞（日志见 `[quota-windows] agy oauth probe failed`） | 受限网络或代理环境下在客户端 `.env` 添加 `HTTPS_PROXY=http://127.0.0.1:<端口>`（与可选 `HTTP_PROXY` / `NO_PROXY=127.0.0.1,localhost,::1`）并重启采集服务；`quota-windows.cjs` 原生走 HTTP CONNECT 隧道无需改动旧 systemd 单元。仅 CLI 且无法直连 OAuth 时可按需设置 `TOKEN_MONITOR_QUOTA_CLI_FALLBACK=1` |
| 缺少 `node:sqlite` | Node.js 版本或服务实际使用的可执行文件 |
| npm 安装包来源不符 | `package.json` 的依赖应为固定的官方 GitHub 提交，不是 registry 同名包 |
| 原生二进制版本不符 | 检查 `assets/versions.json`、生成包中的 overrides 和上游 vendor manifest |

停止后台服务后再执行写入状态的一次性采集或更新依赖，完成后恢复服务。保留 `.env`、状态与生成的 lockfile；不要卸载仍被其他工具使用的系统 Tokscale。

官方协议与平台细节：[headless agent](https://github.com/Javis603/token-monitor/blob/main/docs/headless-agent.md)、[配置](https://github.com/Javis603/token-monitor/blob/main/docs/configuration.md)。
