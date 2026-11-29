---
name: doublecmd-setup
description: "在 Debian/Ubuntu 等 Linux 桌面上安装并配置 Double Commander 为默认文件管理器，接管 XDG 目录关联与 D-Bus org.freedesktop.FileManager1 服务以消除与 GNOME Nautilus 同时弹窗的问题，并配置单实例新标签页、F2 仅选中主文件名、完整文件名自适应列宽、默认显示隐藏文件及拖拽默认移动（剪切）。适用于新机迁移、桌面文件管理器替换与配置维护；不适用于替换浏览器或软件的上传/另存为 FileChooser 文件选择对话框。"
---

# Double Commander Setup

通过用户级 XDG 与 D-Bus 覆盖配置 Double Commander，并对 `~/.config/doublecmd/doublecmd.xml` 执行幂等 XML 节点更新，保留目标机器原有的标签页（`tabs.xml`）、历史记录与插件配置。命令中的 `SKILL_DIR` 指本文件所在目录的实际绝对路径。

## 随附文件

- [scripts/setup_doublecmd.py](scripts/setup_doublecmd.py)：检查依赖、管理进程启停、安装用户级桌面与 D-Bus 覆盖文件、备份并增量更新 `doublecmd.xml`，支持 `--apply`、`--status` 与 `--revert`。
- [scripts/doublecmd-filemanager1.py](scripts/doublecmd-filemanager1.py)：实现会话级 `org.freedesktop.FileManager1` D-Bus 服务，将浏览器、Zotero、VS Code 等软件的「在文件夹中显示」转发给 `doublecmd -C -T`，空闲 60 秒自动退出。

## 环境与前置检查

1. 确认目标机器具备图形桌面会话，并检查 `doublecmd` 与系统 `/usr/bin/python3` 的 `gi.repository.Gio` 是否可用：

```bash
# 检查当前状态与缺失依赖
/usr/bin/python3 "$SKILL_DIR/scripts/setup_doublecmd.py" --status
```

2. 若目标机器尚未安装 Double Commander 或 `python3-gi`，在Debian/Ubuntu 上安装对应软件包（保留系统自带的 `nautilus` 软件包，不执行卸载，以免破坏 Ubuntu `ding` 桌面图标扩展依赖的 `org.gnome.Nautilus.FileOperations2`）：

```bash
# 安装 GTK 版 Double Commander 与系统 PyGObject 依赖
sudo apt update && sudo apt install -y doublecmd-gtk python3-gi xdg-utils desktop-file-utils
```

3. 边界说明：浏览器或应用的「打开所在文件夹」走 `org.freedesktop.FileManager1`，由该配置完整接管；网页「上传文件 / 另存为」弹窗走 `xdg-desktop-portal` 的 `FileChooser` 接口，Double Commander 无选择器返回模式，保持系统默认弹窗不变（日常可在 Double Commander 中按 `Ctrl+Shift+C` 复制完整路径，切到弹窗按 `Ctrl+L` 粘贴提交）。

## 应用配置

Double Commander 退出时会用内存状态覆盖磁盘上的 `doublecmd.xml`。写入配置前先确认没有正在进行的复制/移动任务：

```bash
# 若当前未运行 Double Commander，直接写入配置与 D-Bus 服务
/usr/bin/python3 "$SKILL_DIR/scripts/setup_doublecmd.py" --apply

# 若当前已打开 Double Commander，优雅关闭后写入配置并重新启动主窗口
/usr/bin/python3 "$SKILL_DIR/scripts/setup_doublecmd.py" --apply --restart
```

该脚本完成以下配置（全部位于用户目录 `~/.local/` 与 `~/.config/` 下，无需 `sudo`）：

- **桌面与 D-Bus 接管**：安装 `~/.local/bin/doublecmd-filemanager1.py`、`~/.local/bin/doublecmd-open`、`~/.local/share/dbus-1/services/org.freedesktop.FileManager1.service` 与 `~/.local/share/applications/doublecmd.desktop`（`StartupWMClass=Doublecmd`，Dock 右键菜单提供「新建窗口」），并将 `inode/directory` 默认关联设为 `doublecmd.desktop`。普通文件自动打开父目录并定位光标，压缩包文件（`.zip`、`.tar.gz`、`.deb` 等）自动打开所在父目录以避免误入压缩包内部视图。
- **单实例与新标签页**：设置 `Behaviours/OnlyOneAppInstance=True`，外部目录统一通过 `doublecmd -C -T` 在已有窗口新建标签页打开。
- **重命名与完整文件名显示**：设置 `FileOperations/RenameSelOnlyName=True`（按 `F2` 原地重命名时仅选中扩展名前的主文件名）；将 `Default` 列集合更新为「名称（`[DC().GETFILENAME{}]` 含后缀完整文件名）/ 大小 / 日期」三列，开启 `Behaviours/AutoFillColumns=True`、`Behaviours/AutoSizeColumn=0`、`Behaviours/ExtendCellWidth=True` 与 `FilesViews/ColumnsView/LongInStatus=True`。
- **默认显示隐藏文件**：设置 `Behaviours/ShowSystemFiles=True`（日常可按 `Ctrl+.` 临时切换）。
- **拖拽默认移动（剪切）**：设置 `FileOperations/DefaultDropEffect=False` 与 `FileOperations/ShowDialogOnDragDrop=False`，左键拖拽直接执行移动而非复制（按住 `Ctrl` 拖拽仍可复制）。

## 验证与回滚

```bash
# 校验全部配置项、MIME 关联与 D-Bus FileManager1 服务内省
/usr/bin/python3 "$SKILL_DIR/scripts/setup_doublecmd.py" --status
gio mime inode/directory
gdbus introspect --session --dest org.freedesktop.FileManager1 --object-path /org/freedesktop/FileManager1
```

需要移除 D-Bus 与启动器接管并恢复系统默认文件管理器时执行：

```bash
# 移除 ~/.local 下的覆盖文件并重载会话 D-Bus（原 XML 备份位于 ~/.config/doublecmd/doublecmd.xml.bak）
/usr/bin/python3 "$SKILL_DIR/scripts/setup_doublecmd.py" --revert
```
