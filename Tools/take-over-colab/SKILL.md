---
name: take-over-colab
description: >-
  使用“单格 Notebook 10 秒移交 + Google Drive 异步队列守护进程 + 加固 rclone 控制面”稳定接管并长期无人值守控制单卡或多账号 Google Colab GPU 服务器（L4 / A100 / H100 / G4），彻底绕过 google-colab-cli 开卡 HTTP 503 与无法 SSH attach 网页实例的限制，零公网隧道暴露。内置 Google Drive FUSE 缓存击穿（deletefile -> sleep -> copyto 新 File ID）、代理抗断流与防限流 rclone 参数（--disable-http2 / --tpslimit 1 / --drive-pacer-min-sleep 1000ms）、两阶段原子任务投递 + MD5 核验、24h 租约倒计时监控与换卡维护期本地冻结锁。适用于将本机或无头服务器接入一个或多个 Colab Pro/Pro+ GPU 开展长时训练、远程排队调度、热更新补丁与自动回收产物；不适用于绕过 Colab 验证码/风控自动刷卡或搭建通用公网 SSH 跳板。
---

# Take Over Colab

通过 **Google Drive 文件控制面 + Colab 常驻纯标准库守护进程** 稳定接管一台或多台 Google Colab GPU 运行时：用户只需在网页端抢好卡、开启 **Pro+ 后台执行**、运行唯一代码格并同意挂载 Drive（约 10 秒），之后即可关闭浏览器；环境装包、代码热更新、任务排队无缝接力、实时日志与 GPU 心跳监控、条件触发优雅止损、24h 租约前刷盘收口及产物回拉全部由控制端全自动完成。

命令中的 `SKILL_DIR` 指本文件所在目录的实际绝对路径。

## 随附文件

- [assets/colab_handoff.ipynb](assets/colab_handoff.ipynb)：单代码格极简移交 Notebook（不含装包与业务代码，仅挂载 Drive 并将 `colab_drive_agent.py` 拷至 `/tmp` 后启动）。
- [scripts/colab_drive_agent.py](scripts/colab_drive_agent.py)：Colab 端纯标准库常驻守护进程（FUSE 安全、20s 心跳与 24h 租约倒计时、`inbox/` 串行消费、`/tmp` 本地执行与 15s 日志回传、`STOP_CURRENT`/`RELOAD_CODE`/`EXIT_DAEMON` 控制响应、启动清理上任 VM 残留 `running/` 标记）。
- [scripts/colab_ctl.sh](scripts/colab_ctl.sh)：控制端加固版 CLI（多账号 `-r <remote>`、`rclone` 防代理断流与限流默认参数、FUSE 缓存击穿式控制旗标、两阶段原子投递 + MD5 校验、无头服务器 OAuth 接入、多卡总览 `fleet-status`、换卡冻结锁 `freeze/unfreeze`）。
- [scripts/colab_browser_connect.py](scripts/colab_browser_connect.py)：可选可视化 Chrome CDP 自动连卡助手（默认独立 `--user-data-dir` + 独立端口，全程采用纯 DOM JS 点击与事件派发、零 CDP 硬件键鼠注入，绝不抢主 Chrome 或系统窗口/多标签焦点，且无 `Allow remote debugging?` 弹窗；内置页内顶部悬浮抢卡工具栏 HUD，支持 `▶ 开始 / ⏸ 暂停`、全系列加速卡目标/最低门槛下拉选择、展开历史记录、`− / +` 缩放、迷你胶囊折叠、拖动定位、二次确认清空记录与分级确认断开会话——未连接时置灰、普通卡二次确认、`A100` 及以上高阶卡需输入对应卡名三次确认；支持选定 `G4`、拒绝低于 `A100` 的降级卡自动重连、`Manage sessions` 清理多余会话、无卡/跳 CPU 每 5 分钟重试，以及遇人机验证或未识别异常弹窗立即暂停提醒人工处理）。
- [scripts/test_take_over_colab.py](scripts/test_take_over_colab.py)：本地离线自测套件（零外部依赖，验证 Notebook、CLI 原子投递/FUSE 击穿顺序/冻结锁、浏览器连卡助手解析/路由逻辑及守护进程完整生命周期）。
- [references/architecture-and-pitfalls.md](references/architecture-and-pitfalls.md)：为何不用 `colab-cli` 开卡或公网 SSH 隧道，以及 4 个实战高发坑（FUSE 缓存假阴性、代理 HTTP/2 100% 挂死、rclone 共享 `client_id` 限流、Drive FUSE `EPERM`）。
- [references/multi-account-and-auth.md](references/multi-account-and-auth.md)：多账号隔离接入（`gdrive` / `gdrive2` / `gdrive3`）、自建 Google Cloud OAuth `client_id` 解除限流，以及可选只读 `google-colab-cli` 查 CU 余额与活跃卡配置。
- [references/job-patterns-and-lease.md](references/job-patterns-and-lease.md)：通用 `000_prewarm.sh` 环境初始化模板、分层大包 + `<40 KB` Overlay 热补丁、后台周期同步线程与 `COLAB_EST_24H_DEADLINE` 24h 租约前优雅收口模式。

## 人机分工与前置输入

仅向用户收集缺失项：目标 `rclone` remote 名称（默认 `gdrive`，多卡依次为 `gdrive2`、`gdrive3`）、Drive 根目录名（默认 `Colab_TakeOver`，可通过 `COLAB_DRIVE_ROOT` 定制）、是否需通过本地代理访问 Google（可选 `export COLAB_PROXY=http://127.0.0.1:<PORT>`）。

- **必须人工完成的极轻量动作**：
  1. 每个新 Google 账号首次接入时点一次 OAuth 授权链接并回传回调 URL（~30 秒，永久自动续期）。
  2. 每次抢卡、换更高配 GPU 或 24h 租约到期刷新时，在浏览器打开 `colab_handoff.ipynb` → 选 GPU → 开启 **Pro+ 后台执行** → 运行唯一代码格并允许挂载 Drive → 看到 `[agent] Online` 即可关网页（~10–30 秒）。
- **100% 自动化的部分**：环境预热、分层代码/补丁热更新、多任务零间隙排队、心跳与日志监控、优雅止损、24h 前刷盘与结果回拉校验。
- **凭证安全红线**：`rclone.conf` 独立保存于 `~/.config/rclone/rclone.conf`（目录 `700`、文件 `600`），与 `gcloud` ADC 完全隔离；严禁把 token、OAuth code、真实账号邮箱、私人代理地址或项目路径写入共享模板或版本库。

## 五阶段操作流程

### 1. 安装 `rclone` 并接入 Google Drive 账号（支持无头服务器与多账号）

确认本机已安装 `rclone`（若未安装，参考 [references/multi-account-and-auth.md](references/multi-account-and-auth.md) 安装至 `~/.local/bin/rclone`）。在无头 Linux 服务器上为新账号 `<REMOTE>`（如 `gdrive`、`gdrive2`、`gdrive3`）发起 OAuth：

```bash
# 如需走代理先声明（不硬编码具体端口）
# export COLAB_PROXY="http://127.0.0.1:<PORT>"

# 1) 启动本地 127.0.0.1:53682 OAuth 监听并直接解析出 https://accounts.google.com/... 链接
bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive auth-start

# 2) 用户在任意浏览器打开 GOOGLE_AUTH_URL 授权；浏览器跳到 127.0.0.1:53682 报无法连接属正常，
#    复制地址栏完整 URL（http://127.0.0.1:53682/?state=...&code=...）完成落盘（自动设 600 并删临时日志）
bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive auth-complete '<CALLBACK_URL>'
```

> 长期高频使用建议按 [references/multi-account-and-auth.md](references/multi-account-and-auth.md) 在 `auth-start` / `auth-complete` 传入自建 Google Cloud OAuth `client_id` 与 `client_secret`，彻底规避 `rclone` 默认共享 `client_id` 的速率限制（及 2027-04-01 起的重度限流提示）。

### 2. 初始化远端目录并生成 10 秒移交链接

为目标账号创建控制面目录树，上传 `colab_drive_agent.py`（核验 MD5）与 `colab_handoff.ipynb`（覆盖更新时保留原 Google Drive File ID），并自动打印可直接打开的 Colab 链接：

```bash
bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive init-remote
# 输出包含：[handoff-url] https://colab.research.google.com/drive/<FILE_ID>
```

### 3. 人工抢卡与 10 秒移交（支持可选独立可视化 Chrome 自动连卡）

将上一步生成的 `[handoff-url]` 发给用户，请用户在浏览器中：
1. 选择并连接目标 GPU（`G4` / `H100` / `A100` / `L4`）；
2. 在 Colab 运行时菜单开启 **后台执行（Background Execution）**（Pro+ 能力，关闭标签页不中断）；
3. 点运行唯一代码格并确认「连接到 Google 云端硬盘」；
4. 看到 `[agent] Online pid=... est_24h_deadline=...` 即可关闭网页。

**可选：桌面端独立可视化 Chrome 自动选卡/重连（不占主 Chrome 焦点、零 `Allow` 弹窗）**

若需要自动循环选 `G4`、拒绝低于 `A100` 的卡并重连、卡死超时自动刷新、`Manage sessions` 清理多余会话、无卡/跳 CPU 时每 5 分钟重试，可使用 [scripts/colab_browser_connect.py](scripts/colab_browser_connect.py)（需安装 Python `playwright` 包，无需下载浏览器二进制）：

```bash
# 1) 方式 A：先开独立可视化 Chrome 到 Colab 首页，手动登录并打开目标 .ipynb 后自动接管选卡
#    （独立目录 ~/.local/share/take-over-colab/chrome-profiles/<slot> + 端口 9223，永久免 Allow 弹窗、绝不抢主 Chrome 焦点；
#      打开 .ipynb 后可直接最小化或丢到后台）
python3 "$SKILL_DIR/scripts/colab_browser_connect.py" \
  --mode dedicated --slot colab_1 --port 9223 \
  --url "https://colab.research.google.com/" --wait-for-notebook \
  --target-gpu G4 --min-tier A100 --stuck-timeout 0 --no-gpu-wait 300

# 2) 方式 B：已登过一次后，直接指定目标 Notebook URL 自动选 G4 连卡
#    （Connecting/Allocating 期间默认 --stuck-timeout 0 静静等待右下角服务器检查与左下角提示，绝不胡乱刷新；
#      低于 A100 自动断开确认并重选 G4；自动清 Manage sessions 多余会话；无卡/跳 CPU 每 5 分钟重试；
#      遇到人机验证 CAPTCHA 或任何未识别异常弹窗立即暂停并桌面通知交由人工审理）
python3 "$SKILL_DIR/scripts/colab_browser_connect.py" \
  --mode dedicated --slot colab_1 --port 9223 \
  --account "<EMAIL_OR_NAME>" \
  --url "https://colab.research.google.com/drive/<FILE_ID>" \
  --target-gpu G4 --min-tier A100 --stuck-timeout 0 --no-gpu-wait 300
```

### 4. 远端验机、环境预热与全自动任务调度

先确认心跳上线与硬件规格，再通过 Drive 远程派发环境预热脚本与正式任务（严禁把装包写死在 Notebook 里）：

```bash
# 查看所有已接入账号的 GPU 型号、显存、状态、当前任务与 24h 剩余租约
bash "$SKILL_DIR/scripts/colab_ctl.sh" fleet-status

# 查看单卡完整 heartbeat.json + inbox / running / control / done 队列
bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive status

# 1) 推送基础环境/代码包或 <40 KB 轻量 Overlay 补丁（自动 MD5 核验）
bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive push-bundle ./bundle_01_code.tar.gz

# 2) 原子投递任务脚本（先本地 bash -n 语法检查 -> .tmp 上传 -> moveto 生效 -> MD5 核验）
bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive submit ./000_prewarm.sh
bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive submit ./001_train.sh

# 3) 查看远端任务实时日志尾部（每 15s 刷新）
bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive log 001_train.sh 100

# 4) 撤回尚未开始的排队任务 / 优雅停止当前运行任务 / 触发热更新代码包
bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive cancel-queued 002_next.sh
bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive stop-job
bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive wait-idle 180 10
bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive reload

# 5) 完赛或阶段落盘后拉回产物
bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive pull-run my_exp_001 ./downloads/my_exp_001
```

作业脚本编写规范（本地 `/content/.uv_cache` 避开 FUSE `EPERM`、路径对齐软链、`<40 KB` Overlay 热补丁、后台周期同步与 `COLAB_EST_24H_DEADLINE` 自动优雅停训）见 [references/job-patterns-and-lease.md](references/job-patterns-and-lease.md)。

### 5. 24h 租约保护与换卡冻结纪律

Colab Pro+ 后台会话通常有 **24 小时硬断连上限**，且多卡并行时最怕在用户重启换卡期间误投脚本：

1. **换卡前先上本地冻结锁**：
   ```bash
   bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive freeze "Swapping GPU / 24h lease refresh"
   ```
   冻结期间 `submit` / `stop-job` / `reload` / `exit-daemon` / `push-*` 均会被自动拒绝（除非显式 `--force`）。
2. **收口后再换卡**：确认旧任务已完赛或已 `stop-job` + `wait-idle`，必要文件已拉回本地并完成 SHA256 核验；可在网页端手动断开旧运行时并抢新卡。
3. **新卡验真后再解冻**：执行 `status` 确认 `heartbeat.json` 中出现**新的 `daemon_started_at`、目标 GPU 型号与空闲显存**后，再解冻并先派 `prewarm` 校验环境：
   ```bash
   bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive unfreeze
   bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive submit ./000_prewarm.sh
   ```

## 强制操作红线（实战踩坑沉淀）

详见 [references/architecture-and-pitfalls.md](references/architecture-and-pitfalls.md)，日常操作必须遵守：

- **控制旗标严禁原地覆盖**：发送 `STOP_CURRENT` / `RELOAD_CODE` / `EXIT_DAEMON` 一律通过 `colab_ctl.sh` 执行（内置 **`rclone deletefile` → `sleep 6` → `rclone copyto`** 生成全新 Drive File ID），避免 Google Drive FUSE 缓存导致停机指令长达 20+ 分钟不生效。
- **保留 `rclone` 抗断流与防限流参数**：`colab_ctl.sh` 默认启用 `--disable-http2 --drive-chunk-size 256M --drive-pacer-min-sleep 1000ms --tpslimit 1 --timeout 180s --contimeout 30s --low-level-retries 3 --retries 1 --no-traverse`；使用自建 OAuth `client_id` 时方可通过环境变量调高 `RCLONE_TPSLIMIT`。
- **绝不在 Google Drive FUSE 路径存放缓存或锁文件**：`UV_CACHE_DIR`、编译缓存（如 Warp / Triton / TorchInductor）、virtualenv 与高频临时文件必须落在 Colab 本地 SSD（`/content/` 或 `/tmp/`），仅把最终检查点与指标原子拷回 `SYNC_DIR`。
- **严禁在 `google-colab-cli` 上死循环重试 GPU `new`**：503 轮询容易触发 Colab `outcome: 5` 风控；也不要在自动化 Agent 内运行无参交互式 `colab ssh` / `colab repl`。

## 本地验证

修改本 skill 脚本后，运行离线自测套件（无需网络、无需真实 Colab 或 Google Drive）：

```bash
python3 "$SKILL_DIR/scripts/test_take_over_colab.py" -v
```

确认全部用例通过（覆盖 Notebook 结构校验、`colab_ctl.sh` 语法/冻结锁/原子投递/FUSE 缓存击穿顺序校验，以及 `colab_drive_agent.py` 端到端排队、热更、进程组优雅停机、残留 `running/` 清理与退出）。
