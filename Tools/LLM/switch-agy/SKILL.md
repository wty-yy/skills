---
name: switch-agy
description: "在 Linux 桌面上配置 Antigravity CLI（agy/agy2..agyN）与 Antigravity Desktop App 的多账号并行隔离与切换（基于独立 HOME 隔离 + xdg-dbus-proxy 屏蔽 GNOME Keyring 并保留 Fcitx5/IBus 与桌面 Portal）。Configure multi-account Antigravity CLI (agy/agy2..agyN) and Desktop App switching on Linux via isolated HOME profiles and filtered xdg-dbus-proxy. 适用于多账号并行登录、额度切换、新机部署与排障；不适用于修改单账号配额、绕过认证机制，或 macOS/Windows 环境。"
---

# Switch AGY

在 Linux 桌面上实现多套 Antigravity 账号（默认 `agy1` + 隔离账号 `agy2..agyN`）的 CLI 并行运行与 Desktop App 无痛切换，同时共享会话历史、技能配置与常见开发环境变量。命令中的 `SKILL_DIR` 指本文件所在目录的实际绝对路径。

## 随附文件

- [scripts/setup_switch_agy.sh](scripts/setup_switch_agy.sh)：幂等安装、状态检查与卸载脚本，支持 `--accounts`、`--profile`、`--app-bin`、`--agy-bin`、`--icon`、`--label-agy1`、`--label-agy2`、`--label`、`--status`、`--dry-run` 与 `--uninstall`。
- [scripts/agy-profile](scripts/agy-profile)：CLI 隔离启动器（安装至 `~/.local/bin/agy-profile`），由 `~/.local/bin/agy2..agyN` 包装调用。
- [scripts/antigravity-launcher](scripts/antigravity-launcher)：Desktop App 启动器（安装至 `~/.local/bin/antigravity-launcher`），按账号选择原生会话 D-Bus（`agy1`）或过滤后的 `xdg-dbus-proxy`（`agy2..agyN`）。
- [scripts/antigravity-switch](scripts/antigravity-switch)：Desktop App 默认账号切换 CLI（安装至 `~/.local/bin/antigravity-switch`）。
- [references/architecture.md](references/architecture.md)：GNOME Keyring 隔离原理、完整 D-Bus 过滤白名单、符号链接共享/隔离矩阵及 N 账号扩展说明。

## 核心架构概要

- **为什么必须隔离 Keyring 与 D-Bus**：Antigravity CLI 与 Desktop App 默认通过会话 D-Bus 的 `org.freedesktop.secrets`（GNOME Keyring）读写 OAuth 凭据，直接修改 `HOME` 仍会命中同一个 Keyring 条目导致多账号互相覆盖。
- **CLI 隔离策略（`agy2..agyN`）**：为每个隔离账号创建 `0700` 根目录 `~/.agy<N>-home`，通过 `DBUS_SESSION_BUS_ADDRESS="unix:path=$PROFILE_HOME/.no-dbus"` 禁用 Keyring，使 `agy` 退回独立文件凭据 `~/.agy<N>-home/.gemini/antigravity-cli/antigravity-oauth-token`（`0600`），并同时以符号链接共享 `conversations`、`brain`、`annotations`、`skills`、`AGENTS.md`、`mcp_config.json`、`plugins` 及常用开发配置。
- **Desktop App 隔离策略（`antigravity-launcher`）**：完全断开 D-Bus 会导致 Electron 桌面端无法调用 Fcitx5/IBus 输入法与文件选择器。隔离模式将 `~/.gemini/jetski-standalone-oauth-token` 软链到目标账号的独立 token 文件，并通过 `xdg-dbus-proxy --filter` 仅放行输入法、Portal、通知、文件管理器、无障碍与锁屏等服务，拦截 `org.freedesktop.secrets`，从而既隔离登录态又不破坏桌面交互。详细白名单与共享矩阵见 [references/architecture.md](references/architecture.md)。

## 前置检查与安装

1. 检查现有二进制路径、`xdg-dbus-proxy` 依赖与安装状态（只读）：

```bash
# 查看当前环境状态与缺失依赖
"$SKILL_DIR/scripts/setup_switch_agy.sh" --status
```

2. 若目标机器使用 Antigravity Desktop App 且缺少 `xdg-dbus-proxy`，先安装该系统包（仅用 CLI 时可跳过）：

```bash
# Debian/Ubuntu
sudo apt update && sudo apt install -y xdg-dbus-proxy desktop-file-utils
```

3. 预览变更并执行幂等安装（全部写入 `~/.local/` 与 `~/.config/antigravity/`，无需 `sudo`；账号展示标签仅存本地 `~/.config/antigravity/account-labels.env`，绝不写入仓库）：

```bash
# 预览双账号安装计划（不修改任何文件）
"$SKILL_DIR/scripts/setup_switch_agy.sh" --accounts 2 --dry-run

# 安装双账号（agy1 + agy2），可选指定 Desktop App 路径与本地展示标签
"$SKILL_DIR/scripts/setup_switch_agy.sh" --accounts 2 \
  --label-agy1 personal \
  --label-agy2 work

# 如 Desktop App 不在默认路径，可显式传入 --app-bin；如需扩展到 3 个账号可传 --accounts 3 或 --profile agy3
"$SKILL_DIR/scripts/setup_switch_agy.sh" --accounts 3 --app-bin "$HOME/Programs/Antigravity/antigravity"
```

4. 确保 `~/.local/bin` 位于 shell `PATH` 中，使 `agy2`、`antigravity-switch` 等命令可直接调用。

## 首次登录与日常切换

1. 主账号继续使用原生 `agy`（凭据存于 GNOME Keyring）。
2. 为第二个账号首次登录（在终端运行 `agy2` 并完成 OAuth 授权，生成 `~/.agy2-home/.gemini/antigravity-cli/antigravity-oauth-token`）：

```bash
# 首次运行 agy2 将初始化 ~/.agy2-home 并引导登录第二个账号
agy2
```

3. 多账号 CLI 可在同一台机器的不同终端/tmux 窗格中并行运行（`agy` 与 `agy2` 互不覆盖凭据，且共享历史会话与 skills）。
4. 切换 Antigravity Desktop App 默认账号（或在桌面 Dock 右键点击「Antigravity Desktop」图标直接选择 `Launch with agy1` / `Launch with agy2`）：

```bash
# 查看当前 Desktop App 默认账号与 token 软链状态
antigravity-switch status

# 切换 Desktop App 默认账号为 agy2（完全退出并重新打开 Desktop App 后生效）
antigravity-switch agy2

# 切回默认主账号 agy1（移除 fallback 软链，恢复 GNOME Keyring）
antigravity-switch agy1

# 临时单次以指定账号启动 Desktop App（不改默认配置）
antigravity-launcher --account=agy2
```

## 验证清单

```bash
# 1. 校验脚本、依赖、Desktop Entry 与各账号 token 状态
"$SKILL_DIR/scripts/setup_switch_agy.sh" --status

# 2. 校验 .desktop 文件格式合法性
desktop-file-validate "$HOME/.local/share/applications/antigravity-desktop.desktop"

# 3. 确认 agy2 进程确实使用隔离 HOME 且与主账号互不干扰
antigravity-switch status
ls -ld "$HOME/.agy2-home" "$HOME/.config/antigravity"   # 权限应为 drwx------ (700)
```

验证通过标准：主终端运行 `agy` 与隔离终端运行 `agy2` 各自保持对应账号登录态；`antigravity-switch agy2` 后重启 Desktop App 登录为第二个账号且 Fcitx5/IBus 中文输入与文件打开均正常；切回 `agy1` 后恢复主账号。

## 排障

| 现象 | 原因与处理 |
| --- | --- |
| `Error: agy2 token not found ... Run 'agy2' first to sign in.` | 尚未完成隔离账号 CLI 授权；先在终端运行 `agy2` 完成登录，确认 `~/.agy2-home/.gemini/antigravity-cli/antigravity-oauth-token` 已生成后再启动 Desktop App。 |
| `Error: xdg-dbus-proxy not found.` | 系统未安装 `xdg-dbus-proxy`；Debian/Ubuntu 执行 `sudo apt install -y xdg-dbus-proxy`（Arch: `pacman -S xdg-dbus-proxy`，Fedora: `dnf install xdg-dbus-proxy`）。 |
| Desktop App 中无法切换 Fcitx5 / IBus 中文输入法 | 检查代理进程是否包含 IME 白名单（见 [references/architecture.md](references/architecture.md)），并确认桌面会话已正确导出 `GTK_IM_MODULE` / `QT_IM_MODULE` / `XMODIFIERS`。 |
| Desktop App 启动卡顿或提示 `timed out waiting for xdg-dbus-proxy socket` | 存在残留的旧代理套接字或僵死进程；清理 `${XDG_RUNTIME_DIR:-/run/user/$(id -u)}/antigravity-filtered-dbus.{sock,pid}` 后重试。 |
| Desktop App 切换账号后仍停留在旧账号 | Electron 单实例进程未完全退出；需彻底退出所有 Antigravity Desktop 窗口（确认无残留 `antigravity` 主进程）后再通过新入口启动。 |
| 隔离账号 token 过期需重新登录 | 直接在终端运行对应命令（如 `agy2`）触发重新登录，或删除 `~/.agy2-home/.gemini/antigravity-cli/antigravity-oauth-token` 后重新执行 `agy2`。 |

## 回滚与卸载

```bash
# 移除受管脚本、Desktop Entry、token 软链与运行配置（保留 ~/.agy*-home 数据与账号标签）
"$SKILL_DIR/scripts/setup_switch_agy.sh" --uninstall
```

卸载脚本不会删除 `~/.agy*-home` 隔离目录、OAuth 凭据或共享的 `~/.gemini/antigravity-cli/{conversations,brain}` 会话数据。如确认不再保留隔离账号凭据，再手动删除对应目录（例如 `rm -rf "$HOME/.agy2-home"`，因 `conversations`/`brain` 为符号链接，仅删除链接本身而不影响主目录原始数据）。
