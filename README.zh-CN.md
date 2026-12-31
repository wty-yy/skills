# SKILLS

用于编程、写作和日常任务的个人 skills。

[English](README.md) | 简体中文

## Skills

类别采用 `<category>/<skill>/SKILL.md` 结构，安装器自动发现。

<table>
  <thead>
    <tr>
      <th align="left">类别</th>
      <th align="left" colspan="2">Skills（29）</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong><a href="Coding/">Coding</a></strong>&nbsp;<sup>5</sup></td>
      <td colspan="2">
        <a href="Coding/code-simplifier/"><kbd>code-simplifier</kbd></a>
        <a href="Coding/coding-project-standards/"><kbd>coding-project-standards</kbd></a>
        <a href="Coding/git-version-workflow/"><kbd>git-version-workflow</kbd></a>
        <a href="Coding/polish-ui/"><kbd>polish-ui</kbd></a>
        <a href="Coding/python-docstring-standard/"><kbd>python-docstring-standard</kbd></a>
      </td>
    </tr>
    <tr>
      <td><strong><a href="Daily/">Daily</a></strong>&nbsp;<sup>1</sup></td>
      <td colspan="2">
        <a href="Daily/invoice-manager/"><kbd>invoice-manager</kbd></a>
      </td>
    </tr>
    <tr>
      <td><strong><a href="Writing/">Writing</a></strong>&nbsp;<sup>5</sup></td>
      <td colspan="2">
        <a href="Writing/no-ai-slop/"><kbd>no-ai-slop</kbd></a>
        <a href="Writing/ppt-design/"><kbd>ppt-design</kbd></a>
        <a href="Writing/write-paper/"><kbd>write-paper</kbd></a>
        <a href="Writing/writing-a-project-proposal/"><kbd>writing-a-project-proposal</kbd></a>
        <a href="Writing/wty-markdown-standards/"><kbd>wty-markdown-standards</kbd></a>
      </td>
    </tr>
    <tr>
      <td rowspan="4"><strong><a href="Tools/">Tools</a></strong>&nbsp;<sup>18</sup></td>
      <td><em><a href="Tools/">直属</a></em>&nbsp;<sup>7</sup></td>
      <td>
        <a href="Tools/build-vps/"><kbd>build-vps</kbd></a>
        <a href="Tools/data-collection/"><kbd>data-collection</kbd></a>
        <a href="Tools/intranet-traversal/"><kbd>intranet-traversal</kbd></a>
        <a href="Tools/linux-vnc-remote-control/"><kbd>linux-vnc-remote-control</kbd></a>
        <a href="Tools/sshd-ip-config/"><kbd>sshd-ip-config</kbd></a>
        <a href="Tools/take-over-colab/"><kbd>take-over-colab</kbd></a>
        <a href="Tools/yuketang-background/"><kbd>yuketang-background</kbd></a>
      </td>
    </tr>
    <tr>
      <td><a href="Tools/Downloader/">Downloader</a>&nbsp;<sup>4</sup></td>
      <td>
        <a href="Tools/Downloader/cloud189-download/"><kbd>cloud189-download</kbd></a>
        <a href="Tools/Downloader/get-wandb-data-from-chrome-cookie/"><kbd>get-wandb-data-from-chrome-cookie</kbd></a>
        <a href="Tools/Downloader/wechat-get-data/"><kbd>wechat-get-data</kbd></a>
        <a href="Tools/Downloader/youtube-download/"><kbd>youtube-download</kbd></a>
      </td>
    </tr>
    <tr>
      <td><a href="Tools/Linux/">Linux</a>&nbsp;<sup>2</sup></td>
      <td>
        <a href="Tools/Linux/doublecmd-setup/"><kbd>doublecmd-setup</kbd></a>
        <a href="Tools/Linux/server-space-sniffer/"><kbd>server-space-sniffer</kbd></a>
      </td>
    </tr>
    <tr>
      <td><a href="Tools/LLM/">LLM</a>&nbsp;<sup>5</sup></td>
      <td>
        <a href="Tools/LLM/commandcode-tools/"><kbd>commandcode-tools</kbd></a>
        <a href="Tools/LLM/dsh-tools/"><kbd>dsh-tools</kbd></a>
        <a href="Tools/LLM/opencode-tools/"><kbd>opencode-tools</kbd></a>
        <a href="Tools/LLM/switch-agy/"><kbd>switch-agy</kbd></a>
        <a href="Tools/LLM/token-usage/"><kbd>token-usage</kbd></a>
      </td>
    </tr>
  </tbody>
</table>

### Coding

- [code-simplifier](Coding/code-simplifier/)：保持行为不变，简化代码。
- [coding-project-standards](Coding/coding-project-standards/)：在项目级 `AGENTS.md` 中维护 AI 实验与大文件存储规范。
- [git-version-workflow](Coding/git-version-workflow/)：应用版本号提交、squash、rebase、校验与推送规范。
- [polish-ui](Coding/polish-ui/)：在不破坏现有功能的前提下优化和去 AI 味处理高信息密度 Web 控制台、仪表盘与开发者工具界面。
- [python-docstring-standard](Coding/python-docstring-standard/)：规范 Python 脚本头、类与函数文档字符串。

### Daily

- [invoice-manager](Daily/invoice-manager/)：采集、核验并归档电子发票，原地维护物品/运单报销 Excel 台账并按状态排序与精确对账，同时通过本地私有配置隔离个人信息并规避 Linux 版 WPS 云盘原地同步坑。

### Tools

- [build-vps](Tools/build-vps/)：配置 VPS 访问、代理节点及 Clash Verge 订阅，支持流量用量和自动更新规则。
- [cloud189-download](Tools/Downloader/cloud189-download/)：下载天翼云盘文件夹，支持断点续传和 MD5 校验。
- [data-collection](Tools/data-collection/)：部署为指定用户预留 GPU 显存的 Docker 服务。
- [doublecmd-setup](Tools/Linux/doublecmd-setup/)：将 Double Commander 配置为 Linux 默认文件管理器，接管 D-Bus `FileManager1` 并统一单实例标签页、完整文件名列宽、隐藏文件显示与拖拽剪切。
- [get-wandb-data-from-chrome-cookie](Tools/Downloader/get-wandb-data-from-chrome-cookie/)：下载 W&B 运行数据。
- [intranet-traversal](Tools/intranet-traversal/)：部署与维护 EasyTier 组网、内核级零公网出站 Xray Reality 内网跳板、原生 RustDesk `hbbs`/`hbbr`、SSOT 白名单同步及独立个人 Clash 内网订阅覆盖。
- [linux-vnc-remote-control](Tools/linux-vnc-remote-control/)：为 Debian/Ubuntu 配置 SSH 和 X11 多屏桌面共享，支持 TigerVNC、noVNC 及可选 ZeroTier 配置引导。
- [server-space-sniffer](Tools/Linux/server-space-sniffer/)：使用 `~/.local/bin/dust` 统计 Linux 用户目录与 Docker 存储占用，生成容器、镜像、日志和卷明细。
- [sshd-ip-config](Tools/sshd-ip-config/)：部署带来源 IP 白名单的独立 SSH 服务，保留现有 SSH 入口。
- [take-over-colab](Tools/take-over-colab/)：通过单格 Notebook 10 秒移交、Google Drive 异步队列守护进程、加固 `rclone` 控制面（含 FUSE 缓存击穿与 24h 租约保护）及可选独立可视化 Chrome 自动选卡助手，稳定接管单卡或多账号 Google Colab GPU。
- [wechat-get-data](Tools/Downloader/wechat-get-data/)：读取 Linux 本地微信记录并恢复表情。
- [youtube-download](Tools/Downloader/youtube-download/)：下载视频、音频和双语字幕。
- [yuketang-background](Tools/yuketang-background/)：管理雨课堂课程任务。

#### LLM

- [commandcode-tools](Tools/LLM/commandcode-tools/)：查询 Command Code 用量并配置服务提供商。
- [dsh-tools](Tools/LLM/dsh-tools/)：检查 DSH 依赖，为 Web 和 TUI 配置 API 接入。
- [opencode-tools](Tools/LLM/opencode-tools/)：查询 OpenCode 用量和费用。
- [switch-agy](Tools/LLM/switch-agy/)：在 Linux 桌面上配置 Antigravity CLI（`agy`/`agy2..N`）与 Desktop App 多账号隔离切换，通过独立 `HOME` 与 `xdg-dbus-proxy` 过滤 GNOME Keyring。
- [token-usage](Tools/LLM/token-usage/)：[kata-token-usage](https://github.com/wty-yy/kata-token-usage) 的重定向入口（Token 用量网页与采集器已迁移至独立仓库）。

### Writing

- [no-ai-slop](Writing/no-ai-slop/)：润色中英文稿件，去除 AI 腔并保留个人语气。
- [ppt-design](Writing/ppt-design/)：从粗思路或框架直接构思并绘制高品味 16:9 中文项目申报与立项答辩 PPT（零依赖 HTML+SVG 矢量稿或可编辑 `.pptx`）。
- [write-paper](Writing/write-paper/)：在保持科学原意与证据边界的前提下撰写、润色、翻译和去除学术论文中的 AI 腔。
- [writing-a-project-proposal](Writing/writing-a-project-proposal/)：撰写中文项目申报材料。
- [wty-markdown-standards](Writing/wty-markdown-standards/)：规范简洁的 Markdown 文档、双语 README 和更新日志。

## 使用

克隆并保留仓库目录，安装后的 skills 会链接到该目录。

```bash
git clone https://github.com/wty-yy/skills.git
cd skills
```

### Linux / macOS

需要 Bash 3.2+，兼容 macOS 自带的 Bash。

```bash
# 先选择 AI 工具，再选择 skills
./install.sh -i

# 在工具选择界面默认勾选 Codex
./install.sh -i codex

# 为 DSH 选择 skills
./install.sh -i dsh

# 为全部 agent 安装所有 skills
./install.sh -i all --yes

# 安装全部 Codex skills，并以符号链接替换其全局指令文件
./install.sh -i codex --yes --global-instructions

# 选择要卸载的 AI 工具和 skills
./install.sh -r

# 跳过选择界面，卸载全部本仓库链接
./install.sh -r all --yes
```

使用 `-i` / `--install` 安装，`-r` / `--remove` 卸载。先勾选 AI 工具，再逐个选择对应的 skills。方向键移动，空格勾选，Enter 进入下一步或应用，q 取消。卸载界面只列出本仓库已安装的链接，默认不勾选，仅卸载勾选项。

### Windows

需要 PowerShell 5.1+，以及支持目录联接的本地文件系统。全局指令文件的符号链接还需要开发者模式或管理员终端。在 CMD 或 PowerShell 中运行：

```powershell
# 先选择 AI 工具，再选择 skills
.\install.cmd install

# 在工具选择界面默认勾选 Codex
.\install.cmd install codex

# 为全部 agent 安装所有 skills
.\install.cmd install all -Yes

# 安装全部 Codex skills，并以符号链接替换其全局指令文件
.\install.cmd install codex -Yes -GlobalInstructions

# 选择要卸载的 AI 工具和 skills
.\install.cmd uninstall
```

输入编号切换 AI 工具、skill 或类别的勾选状态，Enter 进入下一步或应用，q 取消。

### 选项

可选择 `claude`、`codex`、`opencode`、`dsh`、`agy` 或 `all`。指定的工具会在第一级界面默认勾选。`--yes` / `-Yes` 跳过两级选择；未指定工具时选择全部五个。

| Agent | 默认 skills 目录 | 全局指令文件 | 配置覆盖变量 |
| --- | --- | --- | --- |
| Claude Code | `~/.claude/skills` | `~/.claude/CLAUDE.md` | `CLAUDE_CONFIG_DIR` |
| Codex | `~/.codex/skills` | `~/.codex/AGENTS.md` | `CODEX_HOME` |
| OpenCode | `~/.config/opencode/skills` | `~/.config/opencode/AGENTS.md` | `XDG_CONFIG_HOME` |
| DSH | `~/.dsh/skills` | `~/.dsh/AGENTS.md` | `DSH_HOME` |
| Antigravity (`agy`) | `~/.gemini/config/skills` | `~/.gemini/config/AGENTS.md` | `AGY_CONFIG_DIR` |

Windows 中的 `~` 表示 `%USERPROFILE%`。设置 `SKILLS_INSTALL_HOME` 可修改默认用户目录。

技能选择界面首项为独立的 **AGENTS.md** 选项，将 agent 的全局指令文件链接到本仓库的 [AGENTS.md](AGENTS.md)。文件包含 [andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills) 的四项英文原则：Think Before Coding、Simplicity First、Surgical Changes、Goal-Driven Execution。选中后直接替换现有文件，不备份；仓库更新通过链接生效。

使用 `--global-instructions`（PowerShell：`-GlobalInstructions`）预选该项，配合 `--yes` / `-Yes` 可跳过选择界面直接安装。安装时单独使用 `--yes` / `-Yes` 不修改全局指令文件。已有的本仓库指令链接默认选中；取消选择或卸载会移除该链接，不恢复原文件。

安装会覆盖同名项。取消选择或卸载只移除本仓库的链接。更新时运行 `git pull`，新增或移动 skill 后重新运行安装器。

安装 `opencode-tools`、`token-usage` 或 `wechat-get-data` 时，会清理本仓库对应的旧名称 `check-opencode-usage`、`token_usage` 或 `wechat_get_data` 链接。已有旧名称安装会默认勾选对应新名称；其他文件、目录和链接保持不变。
