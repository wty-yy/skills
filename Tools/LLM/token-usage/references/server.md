# 服务端部署与维护

## 组成

一个 Node.js 进程承载公开网页、按密钥分流的网关和每用户独立的 Token Monitor Hub。Hub 内部端口动态分配并只绑定 loopback。原始快照经定时合并节流（`HUB_PERSIST_INTERVAL_MS=30000`，退出前自动落盘）存入 `data/<user-id>.json`，长期每日、每月汇总存入 WAL 模式的 `data/history.sqlite`；systemd 单元默认配置 `MemoryMax=256M`。

`assets/upstream.tar.xz` 包含固定提交的 Hub 依赖闭包、许可证和 `REVISION`，由生成脚本校验 SHA-256 后解包。服务端没有 npm 运行时依赖；客户端依赖另外安装。

## 生成目录

先检查目标目录、`ss -lntp`、现有反向代理和 Node.js。以下命令在目标 Linux 主机执行，`SKILL` 为已复制到该主机的 skill 路径。

```bash
SKILL=/path/to/token-usage
ROOT=/root/token_usage

python3 "$SKILL/scripts/manage.py" server \
  --root "$ROOT" --url https://usage.example.com \
  --user user-a=yy --user user-b=wt --tls-port 9443

# 安装固定版本的 Node.js；若已有运行环境，生成时使用 --node /absolute/path/to/node
python3 "$SKILL/scripts/manage.py" node --root "$ROOT"

cd "$ROOT"
TZ=Asia/Shanghai runtime/bin/node --test tests/*.test.js
```

每个新建 Hub/token 的名称先询问用户，再传入 `--user id=名称`；`yy`、`wt` 仅为当前实例已有名称。已有 ID 的密钥和名称保持不变，新 ID 创建独立数据区。首次创建时未传名称会在交互终端询问；非交互运行会停止并要求提供名称。重命名已有 Hub 直接编辑 `config/users.json` 的 `name` 后重启，不改 ID 或密钥。服务名称默认 `token-usage`，可用 `--service` 自定义。新增用户/Hub 并验证生效后，**必须**按 [SKILL.md](../SKILL.md) 约定的标准接入提示词模板（`[用户名]: 使用https://github.com/wty-yy/skills/tree/master/Tools/LLM/token-usage skill，上传token用量到<域名>，密钥为[密钥]，设备名称为[用户填写设备名称]`）填入新用户名、实际 Hub 域名和该用户的真实密钥直接展示给用户（保留 `[用户填写设备名称]` 占位符，且不得将真实密钥写入 skill 仓库）。

`--port` 设置 loopback 网关端口，默认 `17320`；`--http-port` 默认 `80`；`--timezone` 默认 `Asia/Shanghai`。所有采集器采用相同日历时区；Hub 不重新划分设备上传的每日桶。

| 文件 | 用途 |
| --- | --- |
| `config/users.json` | 用户 ID、展示名称、随机密钥与设备别名；权限 `600` |
| `config/groups.json` | 可选，AGY/Codex 脱敏账号别名（`manage.py account-alias` 同时支持 `agy_*` 与 `codex_*`）与家庭/指定用户分组配置（热加载）；权限 `600` |
| `config/<user-id>-agent.env` | 对应用户的接入配置；权限 `600` |
| `config/deployment.json` | 公开地址和统计时区 |
| `src/`、`public/` | 可编辑后端与网页 |
| `vendor/token-monitor/` | 裁剪后的固定版本上游源码 |
| `data/` | 原始快照、SQLite（含 `history`、支持 `agy_*` 与 `codex_*` 的 `account_history` 以及 60 天保留的 `quota_windows`）与 WAL |
| `data/device-names.json` | 客户端上传的设备展示名称，按用户和设备 ID 隔离 |
| `data/client-versions.json` | 按用户与设备记录客户端经 `x-token-usage-client-version` 上报的版本哈希（权限 `600`，稳态零磁盘写，设备删除时清理） |
| `data/agy-accounts-private.json` | 仅服务端本地可见的 AGY/Codex 账号脱敏提示、`plan`/`planUpdatedAt` 单调新鲜度与活跃记录（权限 `600`，私有 `hint` 字段绝不直接公开，仅在未设别名时经脱敏校验后投影为公开 `alias`） |
| `client-release/` | 供客户端自动更新拉取的 `.cjs` 脚本与规范 `manifest.json`（目录 `755`、文件 `644`，服务端按 5 秒 stat 缓存热加载） |
| `deploy/` | 单元文件（含 `*-update.{service,timer}`）、证书重载、验证、备份、Cloudflare 推送、自动更新脚本（`auto-update.py`）与追踪前未归属 AGY 历史回填 CLI（`backfill-unattributed.js`） |
| `backups/` | 最近 30 份每日备份（包含用户密钥）与单槽自动更新回滚快照 `backups/auto-rollback/` |

服务端配置示例为 `{"users":[{"id":"alice","name":"Alice","token":"保留已有随机密钥","devices":{"laptop":"笔记本"}}]}`。不把该示例覆盖到已有配置；用户名称与设备别名可分别编辑。

## 域名与 HTTPS

直连部署把域名的 A 记录指向 VPS 公网 IPv4。使用 Cloudflare 代理且源站 HTTPS 不在 443 时，创建仅针对该主机的 Origin Rule：

```text
条件：(http.host eq "usage.example.com" and ssl)
Destination port：9443
```

`and ssl` 保证 HTTP-01 验证仍可回源 80。标准端口已空闲时可直接使用 443；已有反向代理或 Tunnel 时复用其路由，不再要求这条 Cloudflare 规则。代理或规则尚未接通不能算发布成功。

复用服务器已有的可信证书管理器。以下是已有 acme.sh 的 HTTP-01 配置；新主机先从官方来源安装并检查证书管理器。

```bash
mkdir -p "$ROOT/deploy/acme" "$ROOT/deploy/tls"

# 临时提供 HTTP-01 文件；在独立会话保持运行并记录进程，签发后只停止这个进程
python3 -m http.server 80 --bind 0.0.0.0 --directory "$ROOT/deploy/acme"
```

在另一会话签发并安装证书：

```bash
~/.acme.sh/acme.sh --issue -d usage.example.com \
  --webroot "$ROOT/deploy/acme" --server letsencrypt --keylength ec-256

~/.acme.sh/acme.sh --install-cert -d usage.example.com --ecc \
  --key-file "$ROOT/deploy/tls/key.pem" \
  --fullchain-file "$ROOT/deploy/tls/fullchain.pem" \
  --reloadcmd "$ROOT/deploy/reload-tls.sh"
```

启用续期调度并核对证书有效期。应用自己的 HTTP 监听随后接管 ACME 路径与 HTTPS 跳转。TLS 私钥不进入仓库或客户端配置。

## 启动与验证

以下按默认服务名执行；启动前证书必须就绪，临时 HTTP-01 进程已停止。

```bash
install -m 644 "$ROOT/deploy/token-usage.service" \
  "$ROOT/deploy/token-usage-backup.service" \
  "$ROOT/deploy/token-usage-backup.timer" \
  "$ROOT/deploy/token-usage-update.service" \
  "$ROOT/deploy/token-usage-update.timer" /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now token-usage.service token-usage-backup.timer token-usage-update.timer

systemctl status token-usage --no-pager
systemctl reload token-usage
systemctl start token-usage-backup
systemctl list-timers token-usage-backup.timer token-usage-update.timer
cd "$ROOT"
runtime/bin/node deploy/verify.js
```

使用已有 Node.js 时，测试和验证命令同样改用该可执行文件。服务器单元已写入生成时选择的 Node.js 路径。

`verify.js` 使用 Node fetch，通过配置的公网地址检查公开数据、每个用户的鉴权、非法上传与私有文件不可访问。它只做无效上传测试，不写入合成设备。Cloudflare 对 Python urllib 的拦截不等于 Node agent 不可用，使用真实客户端传输路径判断。

## 数据与接口

| 接口 | 行为 |
| --- | --- |
| `GET /api/public/stats` | 无需密钥，按白名单公开用量、工具、模型、设备别名、`latestClientVersion` 与设备级 `clientVersion`、公开账号列表 `{ id, alias, provider, plan }`（服务端 `ACCOUNT_KEY_RE` / `STORED_ACCOUNT_KEY_RE` 同时接纳 `agy_*` 与 `codex_*`，并按 `planUpdatedAt` 单调新鲜度裁决套餐，避免旧配额窗口覆盖最新 `auth.json` / 零窗口 OAuth 套餐；别名统一采用完整域名脱敏格式 `aa***aa@domain.tld`，前缀长度 `>=3` 均保留前 2 位：`>=6` 为 `ab***ef`、`5` 为 `ab***e`、`3–4` 为 `ab***`、`2` 为 `a***`、`1` 为 `***`，合并时防降级；优先使用 `config/groups.json` 别名，否则回退为经严格校验的脱敏提示）、家庭分组、趋势与紧凑型官方 5h/7d `quotaWindows` 投影（~4 KB gz）；生成服务默认启用 `PUBLIC_STATS_SCHEMA=2` 紧凑结构（去重用户级冗余历史，体积约降 66%，前端兼容 v1/v2），返回稳定 `ETag` 支持 304 与 gzip 压缩；`cf-push.py` 严格拦截 `alias` 与 `plan` 等任意字段中的未脱敏邮箱 |
| `GET /api/public/monthly-share` | 无需密钥，按月返回家庭组、脱敏共享 AGY/Codex 账号（同时支持 `?account=agy_*` 与 `?account=codex_*`，响应附带 `provider` 与 `plan`）或指定用户/工具的月度用量与费用占比（支持 `?group=`、`?account=`、`?users=`、`?clients=`、`?month=YYYY-MM`） |
| `GET /api/public/uploads` | 无需密钥，返回全站、用户及匿名设备的今日、本月、累计上传请求体字节 |
| `GET /api/health` | 无需密钥，兼容原生客户端的 Hub 版本探测 |
| `POST /api/ingest` | 用户密钥，全量更新该用户的一台设备快照（支持 `Content-Encoding: gzip` 并校验 2 MiB 解压上限防 zip-bomb）；解析 `x-token-usage-client-version` 记录至 `data/client-versions.json`，响应返回 `capabilities: { gzip, heartbeat, agyDelta, quotaWindows: 1, clientVersion }` 供新版客户端协商能力与版本 |
| `POST /api/ingest/delta` | 用户密钥，按 `baseRevision` 应用增量补丁并支持 `agyAccounts` 增量日、`quotaWindows` 增量窗口、`displayName` 变更与 `x-token-usage-client-version` 记录（仅向声明 `x-token-usage-agy-delta: 1` 的新版客户端或无侧车字段的原生客户端下发增量基线，保证旧版客户端无缝回退全量） |
| `POST /api/ingest/heartbeat` | 用户密钥，无数据变化时 ~78 B 心跳续期，同步记录 `x-token-usage-client-version` 并回显 `upload.revision` 与 `capabilities`（遇换日或基线失效返回 `409`，客户端自动全量恢复） |
| `GET /api/client-update` | 用户密钥，返回经 SHA-256 与规范版本校验的客户端 `.cjs` 发布包（`Cache-Control: no-store`、`ETag: W/"<version>"` 支持 304 与 gzip）；未配置有效 `client-release/` 时返回 `404` |
| `GET /api/stats`、`/api/devices`、`/api/history` | 用户密钥，仅返回该用户数据区 |
| 其他原生 Hub `/api/*` | 同一鉴权分流，包括同步设置、SSE、订阅与设备删除（未支持的写入路由返回 `404`） |

密钥通过 `Authorization: Bearer ...` 或 `X-Token-Monitor-Secret` 传递，不放进 URL。用户密钥具有其数据区完整读写权限，不是只写令牌；两个人的密钥必须不同。

`POST /api/ingest` 可携带 `displayName`，服务端保留不超过 80 个字符的展示名称。改名不改变设备 ID；未携带该字段的后续上传保留已有名称。展示优先级为管理员 `devices` 别名、客户端名称、匿名设备编号。设备删除也清除对应名称。

网页参考 Tokscale 资料页，提供 Usage（用量）/ Models（模型）/ Monthly share（月度占比，仅总览）三个页签、统一自定义 `.ui-select` 下拉菜单（覆盖全部筛选器、热力图色板色块与支持 `<optgroup>` 分类的月度占比范围选择）、时间范围、2D/3D 贡献图、单日明细、曲线与 Token mix（旧链接 `?tab=quota` 自动回退至有效页签并清理冗余查询参数）。前端同时兼容 `schemaVersion` v1/v2 公开统计数据，采用零空闲重绘设计（2D 模式下完全停止 `requestAnimationFrame` 且延迟构建 `#heat-3d` SVG，交互时按需增量 diff，结合 `content-visibility: auto` 降低空闲 CPU/GPU 占用）。SQLite `quota_windows`（60 天保留 + 抗时钟抖动单调合并）与 `public-data.js` 紧凑投影提供的 AGY / Codex 5h 与 7d 官方配额信息直接内联呈现于顶部 `.profile-card`（按 `groups.json` 优先顺序最多内联展示 3 枚配额胶囊，每枚内联胶囊统一显示 `· AGY` / `· Codex` 标识，超出项收敛至 `+N 更多` 浮层弹窗，点击可直接跳转至月度占比并自动切到该账号最近有数据的月份；趋势图与 `#chart-quota-overlay` 在同邮箱跨 AGY/Codex 重名时自动追加 `· AGY` / `· Codex` 消歧）、「用量」趋势图（支持 Codex/AGY 自动或按账号叠加）与「月度占比」视图中：包括 7 天官方重置周期色带标注、周期条/详情栏、周期/日期悬浮提示以及紧凑内联实时 `5h / 7d` 配额状态胶囊——所有剩余配额百分比统一显式标注 `剩`（中文，如 `7d 剩 78.3%`、`100%`、`0%`）/ `left`（英文，如 `7d 78.3% left`）以明确方向并按阈值区分正常/预警/告急色标。月度占比页签将快捷范围按 `AGY` / `Codex` / `其他` 分类行展示并附带套餐等级徽标（`Ultra`/`Pro`/`Pro Lite`/`Plus`/`Free`），`#share-scope` 下拉同步按 `<optgroup>` 分组，同时按所选月份动态隐藏当月 0 Token 的账号（切换历史月份时自动浮现该月有消耗的账号并回退失效范围），支持预设家庭组、脱敏 AGY/Codex 账号以及前端临时自由勾选任意成员，展示汇总卡片、堆叠占比条、成员占比明细表与一键复制月度账单；当处于 AGY 账号视图且成员该月存在启用账号追踪前的 `unattributed` 用量时，在范围栏下方展示紧凑单行说明 `#share-unattributed-note`（无未归属数据时隐藏），并在所选 7 天周期详情栏附带 `+... 未归属` / `+... unattributed` 徽标。单用户与总览趋势图在按「账号」分组时同时覆盖 AGY 与 Codex 账号并联动「工具」筛选（如筛选 `Antigravity` 或 `Codex`）。2D 贡献图在窄屏/手机端默认自动滚动至最右侧最新日期并吸顶显示左侧星期栏；3D 贡献图使用透视轨道相机，支持拖拽旋转、滚轮/双指缩放、平移与双击/按钮复位。历史中未提供的 Token 拆分标为未分类，不补造数值。Figtree 字体随附 OFL 许可证。

设备筛选默认全部设备，选择后汇总、历史图表和模型列表均限定到该设备；公开设备历史来自按用户和设备隔离的归档。设备列表 `#devices-list` 依据 `/api/public/stats` 返回的 `latestClientVersion` 与设备 `clientVersion` 展示版本状态徽标（最新为 `v<8位hex>`，落后时附带 `待更新`，未上报版本头的旧采集器标记 `旧版`）。分享链接保留筛选。趋势图 Token 坐标和提示默认用 K/M/B。页面默认选择近30天，趋势图默认显示每日用量。总览趋势图提供 `#chart-group` 分组选择器支持在「用户」与「账号」视图间切换（同时支持 AGY 与 Codex 账号、联动 `工具` 供应商筛选、本地持久化并支持图例单项切换、`全不选`/`全部显示` 一键切换，单账号视图同步联动 7 天官方重置色带）；按用户绘制独立曲线时，每条曲线的高度对应该用户用量，颜色在曲线、图例、悬浮提示和单日明细中保持一致，悬浮提示列出当天总量与各用户用量；单用户页面支持按模型、按设备、按工具或按账号（AGY/Codex）分组展示趋势曲线，并可叠加工具筛选。趋势图下方图例支持点击切换各系列（用户、账号、设备、模型或工具）的当前显示状态，隐藏系列时自动重算纵轴刻度、范围合计与悬浮提示，并提供「全部显示」一键恢复。费用模式显示对应费用。总览单日明细在「工具与模型」上方列出各用户当天的 Token 用量。手机可点按趋势图查看该日期的提示及单日明细，抬手后提示保留，点按图表外部关闭；纵向滑动仍用于页面滚动。模型表默认按 Token 降序，点击表头切换字段与升降序。

中英文首次根据浏览器语言选择，手动语言和黑白主题选择保存在浏览器本地。单日明细和模型表显示缓存命中率，口径为缓存读取 Token ÷ 总输入 Token；总输入包含未缓存输入、缓存读取和缓存写入，不含输出。拆分不完整或总输入为零时显示「—」。

原生上传上限为 2 MiB。原生客户端会删减过大的明细，核心总量仍可上传。重复上传更新同一用户、设备的快照；SQLite 以用户、设备、日期作为主键更新历史，不按上传次数相加。原生每日历史有滚动窗口，额外归档保留已经接收的旧日期；无法恢复从未上传的记录。删除设备也会删除对应归档。

网页设备表和顶部汇总展示今日、本月的上报数据量，随用户和设备筛选更新；不包含 HTTP/TLS 开销，也不等于 VPS 的总流量。重复与失败上传按收到的请求体累计；设备删除保留既有流量，未知设备的失败请求只计入用户汇总。统计从首次启用流量跟踪时开始，无法把既有全站计数追溯分摊给设备。

所有设备默认共用每天 5,000,000,000 字节的上传请求体预算（同时内置单用户每日限额隔离防止单一异常客户端拖垮全局，均按实际线路传输字节计费，gzip 上传大幅节约配额；可通过环境变量 `DAILY_UPLOAD_LIMIT_BYTES` 调整），按 Asia/Shanghai 零点换日；计数保存在 SQLite，重启保留，超额返回 429 与 `Retry-After`。服务端正常接收客户端上传，不实施每设备一小时拒收规则。这个预算不限制网卡、HTTP/TLS、网页或其他服务的流量。

网页每 10 分钟检查用量更新；流量面板在首次打开和手动刷新时查询。公开用量支持 ETag/304，版本化资源支持长期缓存，私有 API 不缓存。源站流量接口为 `no-store`；使用 [Cloudflare 定时推送](cloudflare.md) 时，Worker 返回的公开流量面板是快照，实际预算仍由源站实时判断。

成本是模型价格估算，不是账单。无法定价的用量显示未定价标记。不同设备上传同一份日志或同一个账号级导出时可能重复计数。

## 备份、恢复与更新

备份脚本使用 SQLite WAL 兼容的分块 backup API（`pages=256, sleep=0.05`）在线复制数据库而不长时间锁库，再打包原始 JSON 和用户配置，保留最近 30 份。日程使用服务器时区。

恢复前停止服务，保留一份当前数据与配置副本。在空目录检查备份内容后恢复 `config/users.json` 与 `data/`，移走当前 SQLite 的旧 `-wal`、`-shm` 文件，再启动服务。恢复凭据后重新生成对应接入文件；不要另外生成新密钥。

网页只需更新 `public/`。后端源码更新后重启服务；证书变化只需重载。重跑生成脚本前备份定制源码；它保留用户配置与数据，但会重写应用和单元文件。

### 服务端自动更新（`deploy/auto-update.py`）

- **定时与低开销探测**：`token-usage-update.timer` 默认每 6 小时触发一次（`OnCalendar=00/6:15:00`、`RandomizedDelaySec=300`、`Persistent=true`），由 `token-usage-update.service`（`Type=oneshot`、`Nice=15`、`IOSchedulingClass=idle`、`MemoryHigh=256M`、`TimeoutStartSec=300`、`UMask=0077`）执行 `deploy/auto-update.py`。脚本将上次 `etag`、`lastAppliedSha` 与 `lastFailedSha` 持久化至 `data/auto-update-state.json`（`0600`），通过 GitHub API 携带 `If-None-Match` 检查 `wty-yy/skills` 的 `Tools/LLM/token-usage/assets` 最新提交；无变更时返回 `304 Not Modified` 直接退出，不拉取代码也不重启服务。
- **沙箱门禁、差分应用与自动回滚**：发现新提交后通过 `git` 稀疏浅克隆（失败时自动回退 codeload tarball）拉取 `assets/`，在临时沙箱完成 `cf-worker.mjs` 域名替换与 `upstream.tar.xz` 校验，依次通过 `tests/*.test.js`、`tests/cf-push.test.py`、`deploy/*.py` `py_compile`、`deploy/*.js` `node --check` 及客户端语法/单测门禁后按文件 diff 应用，并严格保护 `config/`、`data/`、`deploy/{tls,acme,reload-tls.sh,*.service,*.timer}`、`runtime/`、`backups/`。若仅客户端变更，只原子更新 `client-release/` 而不重启 Hub；若服务端或 `vendor/` 变更，先写入单槽回滚备份 `backups/auto-rollback/`，应用后重启 `token-usage.service`、等待 `/api/health` 200、触发 `token-usage-cf-push.service` 并运行 `deploy/verify.js`，任一步失败即自动回滚恢复服务并记录 `lastFailedSha`。
- **运维开关与测试**：支持 `--check-only`、`--dry-run`、`--force`、`--source-dir`；环境变量 `AUTO_UPDATE_DISABLED=1` 可临时关闭自动更新。在服务端目录执行 `python3 tests/auto-update.test.py` 验证离线全流程与失败回滚。

### 追踪前未归属 AGY 历史回填（`deploy/backfill-unattributed.js`）

当某台设备在启用账号追踪前已确认仅使用单一 Antigravity 账号，且对应日期历史落在 `account_history` 的 `unattributed` 中时，管理员可在服务端使用 `deploy/backfill-unattributed.js`（由 `manage.py server` 与 `auto-update.py` 自动部署）安全归并到指定 `agy_<12位hex>` 账号：

```bash
cd "$ROOT"
# 1. 只读列出当前所有 unattributed (user, device, date) 记录及已识别 AGY 账号（无需猜测设备 ID）
runtime/bin/node deploy/backfill-unattributed.js --list

# 2. 默认 dry-run 预览（严格只读、零写入，核对日期、Token/费用合计、边界日合并与影响月份）
runtime/bin/node deploy/backfill-unattributed.js \
  --user <user-id> --device <device-id> --account agy_xxxxxxxxxxxx \
  --from 2026-12-13 --to 2026-12-14

# 3. 确认无误后加 --apply 提交（默认先以 VACUUM INTO 写入 0600 备份 backups/history-before-backfill-<YYYYMMDD-HHMMSS>.sqlite）
runtime/bin/node deploy/backfill-unattributed.js \
  --user <user-id> --device <device-id> --account agy_xxxxxxxxxxxx \
  --from 2026-12-13 --to 2026-12-14 --apply

# 4. 刷新服务端内存缓存与 Cloudflare KV 快照
systemctl restart token-usage.service && systemctl start token-usage-cf-push.service
```

- **安全与幂等**：默认 dry-run 零写入，支持 `--json`、`--data-dir <dir>` 与 `--no-backup`；严格校验 `--user`（对照 `config/users.json`）、`--account`（仅接受 `/^agy_[0-9a-f]{12}$/`，拒绝 `codex_*`）、日期合法性与 `--from <= --to`。
- **原子合并与月汇总重算**：`--apply` 在单个 `BEGIN IMMEDIATE ... COMMIT` 事务内迁移纯 `unattributed` 日记录，对追踪启用当天的边界日通过 `mergeAccountRows` 累加 Token 拆分与 `perModel` 明细，并按受影响月份从剩余日记录重算 `unattributed`（若当月已清零则删除月汇总）与目标 `agy_*` 账号的 `monthly` 汇总；重复执行为 0 行幂等 no-op。

服务端在 HTML 的脚本和样式 URL 中加入内容摘要版本号。保留该机制，避免 CDN 或浏览器混用新版 HTML 和旧版资源。

升级上游时从干净官方 checkout 运行 `scripts/pack_upstream.py /path/to/checkout`。该脚本检查工作区、收集静态相对导入、保存许可证，更新压缩包和版本摘要；若出现非字面量导入则停止并检查，不继续猜测依赖。之后在隔离目录重新生成并执行功能测试，再更新真实实例。
