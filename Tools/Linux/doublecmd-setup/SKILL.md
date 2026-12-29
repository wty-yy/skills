---
name: doublecmd-setup
description: "在 Debian/Ubuntu 等 Linux 桌面上安装并配置 Qt5 版 Double Commander（doublecmd-qt 1.2.11 + adwaita-dark）为默认文件管理器，接管 XDG 目录关联、D-Bus org.freedesktop.FileManager1 服务与 nautilus --select 转发（覆盖微信等硬编码调用 nautilus --select 的应用并消除与 GNOME Nautilus 同时弹窗的问题），自动部署 QT_X11_NO_MITSHM=1 暗色启动包装脚本、Qt5 输入法多字上屏修复库（libdoublecmd-imfix.so 解决 Lazarus TUTF8Char 7 字节截断导致连续输入仅剩前两字的问题）、操作面板进度显示（ProgressKind=2 防 X11/NVIDIA 弹窗黑屏）、Fcitx5 中文重命名防 F1 误触修补（shortcuts.scf）与按应用禁用行内预编辑（FCITX_NO_PREEDIT_APPS），并配置单实例新标签页、F2 仅选中主文件名、完整文件名自适应列宽、默认显示隐藏文件及拖拽默认移动（剪切）。适用于新机迁移、桌面文件管理器替换与配置维护；不适用于替换浏览器或软件的上传/另存为 FileChooser 文件选择对话框。"
---

# Double Commander Setup

通过用户级 Qt5 启动包装脚本、XDG 与 D-Bus 覆盖配置 Double Commander，并对 `~/.config/doublecmd/doublecmd.xml` 与 `shortcuts.scf` 执行幂等 XML 更新，保留目标机器原有的标签页（`tabs.xml`）、历史记录与插件配置。命令中的 `SKILL_DIR` 指本文件所在目录的实际绝对路径。

## 随附文件

- [scripts/setup_doublecmd.py](scripts/setup_doublecmd.py)：检查依赖、管理进程启停、编译安装 Qt5 输入法多字上屏修复库（`~/.local/lib/libdoublecmd-imfix.so`）、安装用户级 Qt5 暗色包装脚本（`~/.local/bin/doublecmd`）、`~/.local/bin/nautilus` `--select` 转发垫片与桌面/D-Bus 覆盖文件、备份并增量更新 `doublecmd.xml` 与 `shortcuts.scf`，支持 `--apply`、`--status` 与 `--revert`。
- [scripts/doublecmd-filemanager1.py](scripts/doublecmd-filemanager1.py)：实现会话级 `org.freedesktop.FileManager1` D-Bus 服务及 `--show-items` CLI 模式，优先通过 `~/.local/bin/doublecmd` 将浏览器、微信、Zotero、VS Code 等软件的「在文件夹中显示」转发给 `doublecmd -C -T`，空闲 60 秒自动退出。
- [scripts/doublecmd_imfix.cpp](scripts/doublecmd_imfix.cpp) 与 [scripts/doublecmd_imfix.ver](scripts/doublecmd_imfix.ver)：用户级 `LD_PRELOAD` 共享库源码与 `Qt_5` 符号版本脚本，拦截 `QCoreApplication::sendEvent` 中的长 `QInputMethodEvent`（UTF-8 超过 7 字节时按 Unicode 码点拆分为单字符顺序派发），并在 constructor 中立即剥离自身 `LD_PRELOAD` 以防子进程继承。

## 环境与前置检查

1. 确认目标机器具备图形桌面会话，并检查 `doublecmd` 与系统 `/usr/bin/python3` 的 `gi.repository.Gio` 是否可用：

```bash
# 检查当前状态与缺失依赖
/usr/bin/python3 "$SKILL_DIR/scripts/setup_doublecmd.py" --status
```

2. 若目标机器尚未安装 Double Commander 或 `adwaita-qt` / `python3-gi`，在 Ubuntu 24.04（`amd64`）上优先安装 **Qt5 版 `doublecmd-qt 1.2.11`**（避免老旧 `doublecmd-gtk` 在 X11 下从视频播放器切回或关标签页触发 `BadDrawable` 无弹窗闪退；同时保留系统自带的 `nautilus` 软件包，不执行卸载，以免破坏 Ubuntu `ding` 桌面图标扩展依赖的 `org.gnome.Nautilus.FileOperations2`）：

```bash
# 1. 安装基础依赖、Qt5 暗色样式包 adwaita-qt 与编译 libdoublecmd-imfix.so 所需的工具链/头文件
sudo apt update && sudo apt install -y adwaita-qt python3-gi xdg-utils desktop-file-utils g++ qtbase5-dev

# 2. 从官方 OBS 仓库安装最新 Double Commander 1.2.11 Qt5 版及配套 libqt5pas1
#    （若之前装过 doublecmd-gtk，apt 会自动替换移除；其他发行版见 https://download.opensuse.org/repositories/home:/Alexx2000/）
BASE_URL="https://download.opensuse.org/repositories/home:/Alexx2000/xUbuntu_24.04/amd64"
curl -fL --retry 3 -o /tmp/libqt5pas1_4.2_amd64.deb "$BASE_URL/libqt5pas1_4.2_amd64.deb"
curl -fL --retry 3 -o /tmp/doublecmd-qt_1.2.11-0_amd64.deb "$BASE_URL/doublecmd-qt_1.2.11-0_amd64.deb"
sudo apt install -y /tmp/libqt5pas1_4.2_amd64.deb /tmp/doublecmd-qt_1.2.11-0_amd64.deb
rm -f /tmp/libqt5pas1_4.2_amd64.deb /tmp/doublecmd-qt_1.2.11-0_amd64.deb

# 备选：也可直接从系统源安装（版本号略旧，同样为 Qt5 版）
# sudo apt install -y doublecmd-qt adwaita-qt
```

3. 边界说明：浏览器或应用的「打开所在文件夹」走 `org.freedesktop.FileManager1`，由该配置完整接管；网页「上传文件 / 另存为」弹窗走 `xdg-desktop-portal` 的 `FileChooser` 接口，Double Commander 无选择器返回模式，保持系统默认弹窗不变（日常可在 Double Commander 中按 `Ctrl+Shift+C` 复制完整路径，切到弹窗按 `Ctrl+L` 粘贴提交）。

## 应用配置

Double Commander 退出时会用内存状态覆盖磁盘上的 `doublecmd.xml` 与 `shortcuts.scf`。写入配置前先确认没有正在进行的复制/移动任务：

```bash
# 若当前未运行 Double Commander，直接写入配置与 D-Bus 服务
/usr/bin/python3 "$SKILL_DIR/scripts/setup_doublecmd.py" --apply

# 若当前已打开 Double Commander，优雅关闭后写入配置并重新启动主窗口
/usr/bin/python3 "$SKILL_DIR/scripts/setup_doublecmd.py" --apply --restart
```

该脚本完成以下配置（全部位于用户目录 `~/.local/` 与 `~/.config/` 下，无需 `sudo`）：

- **Qt5 暗色主题、X11 重绘加固与输入法多字上屏修复**：编译安装 `~/.local/lib/libdoublecmd-imfix.so` 并部署 `~/.local/bin/doublecmd` 启动包装脚本，仅为 Double Commander 注入 `QT_STYLE_OVERRIDE=adwaita-dark`、`QT_X11_NO_MITSHM=1` 与 `LD_PRELOAD=~/.local/lib/libdoublecmd-imfix.so`。其中 `libdoublecmd-imfix.so` 修复了 Lazarus LCL Qt5（`TQtWidget.SlotInputMethod` → `SlotKey`）将 `QInputMethodEvent::commitString` 写入 `TUTF8Char`（`string[7]`，上限 7 字节）导致输入 ≥3 个汉字时被截断为前两个字且吞掉原事件的上游 Bug，并在库初始化 constructor 中自动从 `LD_PRELOAD` 移除自身，确保 Double Commander 启动的子进程完全不受影响。
- **桌面、D-Bus 与 `nautilus --select` 接管**：安装 `~/.local/bin/doublecmd-filemanager1.py`、`~/.local/bin/doublecmd-open`、`~/.local/bin/nautilus`、`~/.local/share/dbus-1/services/org.freedesktop.FileManager1.service` 与 `~/.local/share/applications/doublecmd.desktop`（`StartupWMClass=Doublecmd`，Dock 右键菜单提供「新建窗口」），全部指向 `~/.local/bin/doublecmd` 并将 `inode/directory` 默认关联设为 `doublecmd.desktop`。普通文件自动打开父目录并定位光标，压缩包文件（`.zip`、`.tar.gz`、`.deb` 等）自动打开所在父目录以避免误入压缩包内部视图。`~/.local/bin/nautilus` 仅拦截 `--select` / `-s` 参数（解决 Linux 微信等硬编码执行 `which nautilus` + `nautilus --select` 而绕过 `org.freedesktop.FileManager1` 的问题，并清理捆绑应用的 `LD_LIBRARY_PATH` / `QT_PLUGIN_PATH`），其他所有调用（如 GNOME 桌面图标使用的 `--gapplication-service`、直接运行 `nautilus` 等）均零开销透传给 `/usr/bin/nautilus`（可设 `DOUBLECMD_NAUTILUS_BYPASS=1` 临时跳过）。
- **操作面板内嵌进度（防压缩/复制弹独立小窗黑屏）**：设置 `FileOperations/ProgressKind=2`（`fopkOperationsPanel`），将压缩、复制、移动进度条直接嵌入主窗口底部操作面板，避免 GNOME X11（Mutter）+ NVIDIA 下独立进度小窗 `TfrmFileOp` 切换瞬间触发 `MetaWindowActorX11 has been already disposed` 残留黑框。
- **Fcitx5 中文重命名防 `F1` 误触帮助网页**：修补 `~/.config/doublecmd/shortcuts.scf`（自动备份至 `shortcuts.scf.bak`），移除 `Main` 窗体的 `F1`（`cm_HelpIndex`）并将 `F2`～`F9` 限定在 `<Control>Files Panel</Control>` 作用域，规避 Lazarus Qt5/Qt6 后端处理 Fcitx5 上屏事件时将字符低字节误派发为功能键（如“数” `U+6570` / “买” `U+4E70` 碰撞 `F1`）的上游 Bug。
- **Fcitx5 按应用禁用行内预编辑（防重命名框蓝底虚线拼音错位残留）**：由于 `doublecmd-qt`（Lazarus `libQt5Pas`）仅接管 `QInputMethodEvent_commitString` 而不完整同步行内预编辑（`preeditString`）锚点，在 Fcitx5 + Rime/Pinyin 开启应用内预编辑时容易出现拼音串残留在已上屏汉字前方的错位现象。脚本检测到 Fcitx5 时，会自动向 `~/.config/environment.d/fcitx5-preedit.conf`、`~/.config/autostart/org.fcitx.Fcitx5.desktop` 与 `~/.xprofile` 写入 `FCITX_NO_PREEDIT_APPS="gvim.*,wps.*,wpp.*,et.*,doublecmd.*"` 并按需热重启 `fcitx5 -r -d`（保留官方默认列表，仅对 `doublecmd.*` 关闭行内预编辑，拼音只在悬浮候选框显示、选词后干净上屏，不影响浏览器/VS Code/微信等其他软件）。
- **单实例与新标签页**：设置 `Behaviours/OnlyOneAppInstance=True`，外部目录统一通过 `doublecmd -C -T` 在已有窗口新建标签页打开。
- **重命名与完整文件名显示**：设置 `FileOperations/RenameSelOnlyName=True`（按 `F2` 原地重命名时仅选中扩展名前的主文件名）；将 `Default` 列集合更新为「名称（`[DC().GETFILENAME{}]` 含后缀完整文件名）/ 大小 / 日期」三列，开启 `Behaviours/AutoFillColumns=True`、`Behaviours/AutoSizeColumn=0`、`Behaviours/ExtendCellWidth=True` 与 `FilesViews/ColumnsView/LongInStatus=True`。
- **默认显示隐藏文件**：设置 `Behaviours/ShowSystemFiles=True`（日常可按 `Ctrl+.` 临时切换）。
- **拖拽默认移动（剪切）**：设置 `FileOperations/DefaultDropEffect=False` 与 `FileOperations/ShowDialogOnDragDrop=False`，左键拖拽直接执行移动而非复制（按住 `Ctrl` 拖拽仍可复制）。

## 验证与回滚

```bash
# 校验全部配置项（含 Qt5 包装脚本、libdoublecmd-imfix.so、nautilus --select 转发、ProgressKind=2、shortcuts.scf、Fcitx5 preedit 屏蔽、MIME 关联与 D-Bus FileManager1）
/usr/bin/python3 "$SKILL_DIR/scripts/setup_doublecmd.py" --status
gio mime inode/directory
which nautilus && nautilus --version
gdbus introspect --session --dest org.freedesktop.FileManager1 --object-path /org/freedesktop/FileManager1
dbus-send --print-reply=literal --dest=org.fcitx.Fcitx5 /controller org.fcitx.Fcitx.Controller1.DebugInfo | grep -i doublecmd
```

需要移除包装脚本、D-Bus 与启动器接管并恢复系统默认文件管理器时执行：

```bash
# 移除 ~/.local 下的覆盖文件并重载会话 D-Bus（原 XML/SCF 备份位于 ~/.config/doublecmd/*.bak）
/usr/bin/python3 "$SKILL_DIR/scripts/setup_doublecmd.py" --revert
```
