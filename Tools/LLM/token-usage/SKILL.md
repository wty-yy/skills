---
name: token-usage
description: 重定向入口：AI Token 用量系统（Hub、公开网页、配额追踪与无界面采集器）已迁移至独立仓库 https://github.com/wty-yy/kata-token-usage。当通过旧链接调用本 skill 时，直接转至该仓库执行部署、接入或维护；不用于供应商账单查询。
---

# Token Usage（已迁移至独立仓库）

该 skill 已整体迁移至独立仓库 **[wty-yy/kata-token-usage](https://github.com/wty-yy/kata-token-usage)**（属于 **Kata AI Tool Stack**，统一门户见 [wty-yy/kata-portal](https://github.com/wty-yy/kata-portal)）。

完整文档、参考手册与源码现位于新仓库：

- Skill 主说明：[SKILL.md](https://github.com/wty-yy/kata-token-usage/blob/main/SKILL.md)
- 部署与运维参考：`references/server.md`、`references/client.md`、`references/cloudflare.md`
- 管理脚本与源码：`scripts/manage.py`、`src/app/`、`src/client/`、`assets/`

## AI Agent 执行指引

当收到引用旧路径（`https://github.com/wty-yy/skills/tree/master/Tools/LLM/token-usage`）的提示词时，不要在本目录查找脚本或源码，按以下步骤切换至新仓库执行：

```bash
# 克隆（或拉取更新）独立仓库
git clone https://github.com/wty-yy/kata-token-usage.git
cd kata-token-usage
```

1. 阅读新仓库根目录的 [SKILL.md](https://github.com/wty-yy/kata-token-usage/blob/main/SKILL.md) 及对应 `references/` 参考文档（服务端见 `references/server.md`，采集器见 `references/client.md`，Cloudflare 边缘发布见 `references/cloudflare.md`）。
2. 使用新仓库的 `scripts/manage.py` 执行服务端生成或客户端安装（常用参数：`--root`、`--credentials`、`--device`、`--name`、`--isolated`、`--install`），并在完成后按其说明启用后台服务与校验。
3. **已有采集器原地升级规则**：若目标机器上已存在指向同一 Hub 的采集器，必须在原目录原地升级并完整保留原有 `.env` 与 `TOKEN_MONITOR_DEVICE_ID`，不得新建重复采集器或更换设备 ID；若同机需同时上报至不同 Hub，使用独立 `--root` 并传入 `--isolated`。
4. **凭据隔离**：严禁将真实密钥、`.env`、数据库、日志或运行产物写回任何 git 仓库或公开文档。

## 新用户接入提示词模板

新增用户或 Hub 并验证生效后，转发给新用户 AI 时改用新仓库链接（填入真实用户名、Hub 域名与密钥，保留 `[用户填写设备名称]` 占位符）：

```text
[用户名]: 使用https://github.com/wty-yy/kata-token-usage skill，上传token用量到<域名>，密钥为[密钥]，设备名称为[用户填写设备名称]
```
