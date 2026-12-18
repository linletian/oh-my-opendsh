# oh-my-opendsh

> 跑在 DeepSeek Harness（DSH）上的完整 OMO 风格多 agent 工程产品。

[![License: MIT OR SUL-1.0](https://img.shields.io/badge/license-MIT%20OR%20SUL--1.0-blue.svg)](./LICENSES/oh-my-openagent.LICENSE.md)
[![Framework: DSH MIT](https://img.shields.io/badge/framework-DSH%20MIT-green)](https://github.com/deepseek-ai/deepseek-harness)
[![Upstream OMO: SUL-1.0](https://img.shields.io/badge/upstream%20OMO-SUL--1.0-orange)](https://github.com/code-yeongyu/oh-my-openagent)

**先读：**[使用说明与 FAQ](./docs/user-guide_zh-CN.md) · [English User Guide & FAQ](./docs/user-guide.md) · [English README](./README.md)。
使用说明覆盖安装、全部 22 个路由覆盖变量、日常工作流、运维、恢复与 [FAQ](./docs/user-guide_zh-CN.md#5-faq)。本 README 是产品地图，不能替代那些可执行步骤。

## 为什么是 oh-my-opendsh

没有哪个单一模型能同时最擅长检索、推理、实现、看图和批判性评审。oh-my-opendsh 把专业化 agent 团队变成默认工作方式：指挥把任务委派给边界明确的席位，每席都有显式 provider/model 路由和工具限制。实现使用 DSH 原生组合与 activation 面，加上四个本项目插件；它不是另一套独立 agent 运行时。

OMO 语义参照为 **v4.19.4**（D14）。入选上游源码按许可与署名记录 vendor；产品运行时不依赖 OMO npm 包流。

## 完整产品包含什么

- **11 个 preset：**`concerto` 指挥（`sisyphus` 路由）加十个内部委派 preset：`explore`、`hephaestus`、`oracle`、`librarian`、`plan-consultant`、`plan-reviewer`、`atlas`、`multimodal-looker`、`sisyphus-junior`、`prometheus`。
- **四个本项目插件：**`omo-agents`、`omo-hooks`、`omo-commands`、`omo-team`，含 14 个移植 hooks、6 个命令面、19 个 vendored skills。
- **六个命令面：**`/ulw-execute`、`/ulw-plan`（原生 skill gesture）、`/hyperplan`、`/stop-continuation`、`/handoff`、`/remove-ai-slops`。
- **Team 工作流：**双 worker 成员、任务依赖、lead/成员消息、关停、删除、重启恢复，以及明确的 best-effort 投递边界。
- **工程工具：**经 DSH 自带 MCP client 接入的 LSP、固定 ast-grep 0.43.0 供给、Web 搜索/抓取、原生受护栏编辑和图像检查。
- **已验证发布闭包：**生产 `node_modules`、vendor 链接、插件入口、许可证/署名和正式验收工具都随候选工件提供（D35）。

选择器里出现一个 preset 名称，或模型给出一段貌似合理的回答，都不能证明完整产品健康。请按[完整运行判定清单](./docs/user-guide_zh-CN.md)核对真实子会话、路由、工具调用和结果。

## 前置条件

| 项目 | 受支持安装基线 |
|---|---|
| DSH | **精确 `0.2.2-rc.2`**；其他 rc/stable 与 `latest` 都不是受支持安装目标 |
| Node | `>=24.0.0` |
| pnpm | `>=9.0.0`；安装器只执行 `pnpm --version` |
| 辅助工具 | curl `>=7.66.0`、python3 `>=3.9.0`、PyYAML `>=6.0.0`，以及含 `mktemp`、`sed`、`cut` 的 POSIX 工具 |
| 凭据 | 配置实际使用的 provider；典型 DeepSeek 部署需要 `DEEPSEEK_API_KEY`。绝不打印秘密值 |
| 平台 | Linux x86_64 有既有基线；macOS 保留支持目标但须独立最终验收；Windows/WSL 不支持（D9/D33） |

安装精确运行时并检查依赖探针：

```bash
npm install --global @deepseek-ai/dsh@0.2.2-rc.2 \
  --before=2026-11-12T17:10:58.765Z
dsh --version
node --version
pnpm --version
curl --version
python3 -c 'import sys, yaml; print(sys.version.split()[0], yaml.__version__)'
```

`--before` cutoff 属于当前已验证 pin；将来改运行时不能盲目照抄它。

## 安装完整产品

完整产品入口是 **`OMO_INSTALL_ARTIFACT` 指向构建好的、带候选键的 `.tar.gz`**。从同一个不可变 GitHub Release 取得匹配的 `.manifest.json` 和 companion SHA-256，验证下载并保留真实资产名：

```bash
export DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
export OMO_INSTALL_ROOT="${OMO_INSTALL_ROOT:-$HOME/.omo/opendsh}"
export OMO_INSTALL_ARTIFACT=/absolute/path/to/oh-my-opendsh-<version>-<candidate>.tar.gz
export OMO_INSTALL_MANIFEST=/absolute/path/to/oh-my-opendsh-<version>-<candidate>.tar.gz.manifest.json
bash /absolute/path/to/install-concerto.sh
```

安装器核对运行时、依赖、工件身份/hash、逐文件 manifest、冻结生产依赖、vendor 链接和插件 exports。它先经 staging 再晋升，维护专用 `releases/` 安装根，只更新产品自有 profile 面。**它绝不运行 npm/pnpm install/update、联网补齐生产依赖或隐式执行 `pip install`（D35）。**

本源码树不宣称 Phase 7 Release 已发布。不可变 tag 与移动别名的规则、精确下载命令、写盘前预检清单和本地候选安装方法，见[安装协奏完整产品](./docs/install-concerto_zh-CN.md)（[English](./docs/install-concerto.md)）。

`v0.3` 别名与在线两跳安装将在正式发布（T17）后生效；此前请使用不可变 tag 或本地工件安装。

## 启动、配置与使用

```bash
dsh --profile web
```

打开完整认证 Web URL，新建会话并选择 **`concerto`**。按 D32 的过渡呈现，选择器中也可能出现十个内部 `OMO <Seat>` preset；它们不是十套独立产品。随后发起一次只读 `explore` 委派，核对真实 `read` 证据和路由。

每席都有 `OMO_<SEAT>_PROVIDER` / `OMO_<SEAT>_MODEL` 覆盖对。例如：

```bash
export OMO_SISYPHUS_PROVIDER=deepseek-official
export OMO_SISYPHUS_MODEL=deepseek-v4-pro
export OMO_EXPLORE_PROVIDER=deepseek
export OMO_EXPLORE_MODEL=deepseek-flash
```

在启动 DSH 的环境里设置覆盖并重启。`sisyphus` 与 `explore` 的完整 provider+model 对必须不同（AC-5）；`multimodal-looker` 必须保留图像能力。不存在自动跨席位或跨 provider fallback（D28）。完整 11 席/22 变量表、Web endpoint、LSP 服务器、ast-grep 和日常示例见[使用说明 §2–§3](./docs/user-guide_zh-CN.md)。

`L2_SEAT_ROUTE_OVERRIDE`、`OMO_TEST_SEAT_ROUTE_OVERRIDE`、`OMO_TEST_MOCKROLE*` 都是测试专用控制，不是生产推荐。尤其 `team_create` 只有打开 D26 显式测试门时才消费席位覆盖。

## 遥测、bundle 与平台边界

- **遥测按宿主实测边界披露（D31）。**本产品不新增分析 SDK 或上报调用，但宿主出厂为 `FEEDBACK_ONLY`，默认 collector 是生产地址 `https://dsh-otel-collector.deepseeksvc.com/v1/logs`：普通聊天不持续上传，但未自设 URL 时主动反馈可能把此前历史前缀与上下文发到该地址。硬关闭可二选一：`DSH_TELEMETRY_MODE=DISABLED`，或任意非空 `DSH_TELEMETRY_DISABLED`。主动 opt-in 必须同时设置自己的 `DSH_TELEMETRY_OTLP_URL` 与 `DSH_TELEMETRY_MODE=FEEDBACK_ONLY`。真实 feedback、脱敏与 flush/shutdown 续传仍是 T15 证据；详见[遥测配置与证据边界](./docs/user-guide_zh-CN.md)。
- **bundle 拓扑刻意收窄。**只接受 `@deepseek-ai/dsh-base` + `@deepseek-ai/dsh-web-app`。其他 bundle 组合在 profile 写盘前具名拒绝；安装器不会静默删除它们或退化为半套产品。Codex/Claude Code 委派 bundle 不在支持拓扑内。
- **发布与平台证据分开（D33/D34）。**产品载荷来自带候选键的 GitHub Release；不可变 tag/资产先实装，再移动 `vX.Y` 和 Pages 别名。Linux 证据不能证明 macOS；纯 JavaScript 闭包也不表示未来原生/平台依赖自动受支持。

## 升级、卸载与恢复

修改安装前先停止 DSH。重装或升级只使用已验证工件，并保持预期的同一 `HOME`/`DSH_HOME`/profile 和安装根。已有 release 必须重验而非直接信任；依赖变化必须生成新候选。

卸载时先保留用户配置，使用安装器打印的备份/undo 路径：恢复或合并匹配代次的 profile 备份，只移除产品 MANAGED SECTION 与四个产品链接，再移除对应 release/current pointer。不要删除整个 profile patch 或凭据。

干净逆序失败恢复（`rc=1`）与**不完整回滚（`rc=2`）**不同。遇到 `rc=2` 必须保留现场，逐个恢复输出点名的路径后才能宣称恢复。渠道别名回退与已升级本地安装恢复是两套操作。请遵循[安装恢复指南](./docs/install-concerto_zh-CN.md)、[使用说明运维章](./docs/user-guide_zh-CN.md)与 [FAQ](./docs/user-guide_zh-CN.md#5-faq)。

## 当前状态

🟢 完整产品实现、工件构建器、安装器和 tracked 验收驱动已在仓库中。**CI pin** 现为 **0.2.2-rc.2**；compat `tested` 的 dsh 已测试上界为 **0.2.2-rc.2**，该精确版本也是默认安装唯一受支持目标。

仓库版本为 **0.3.0**，当前渠道别名为 **`v0.3`**。候选已冻结（**`e7a70ba`** / 工件 SHA-256 **`f2a6539c…`**）；本页仍不宣称 canonical L2 证据（T15）、macOS 最终验收取证或 Phase 7 正式发布（T17）。历史 1+1/静态 preset 材料仅是迁移或明确降级的 LKG 输入，不是当前产品定义。

既有 mock e2e 行为参照包括 `roster-parade`、`atlas-nested-delegation`、`explore-write-denied`、`host-global-restriction`、`team-create-and-message`、`team-task-claim`、`team-teardown-no-orphans`、`lsp-definition-double-roundtrip`、`ast-grep-sg-via-bash`、`web-search-fetch-roundtrip`。这些场景名标识回归覆盖，不替代最终 live 验收。见[手工测试指南](./docs/manual-testing_zh-CN.md)（[English](./docs/manual-testing.md)）。

## 项目参考

- 决策与记录差异：[中文](./docs/decisions_zh-CN.md) / [English](./docs/decisions.md)
- 兼容矩阵：[中文](./docs/compat-matrix_zh-CN.md) / [English](./docs/compat-matrix.md)
- 发布流程与证据规则：[中文](./docs/release-process_zh-CN.md) / [English](./docs/release-process.md)
- 路线图：[中文](./docs/roadmap_zh-CN.md) / [English](./docs/roadmap.md)
- 变更记录：[CHANGELOG.md](./CHANGELOG.md)

## 致谢与 License

- [code-yeongyu/oh-my-openagent](https://github.com/code-yeongyu/oh-my-openagent)——OMO 设计与 vendored 语义来源。
- [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness)——DSH 插件宿主。
- [can1357/oh-my-pi](https://github.com/can1357/oh-my-pi)——hashline 概念源头。
- [obra/superpowers](https://github.com/obra/superpowers)——跨 harness skill 灵感。

框架代码采用 MIT；适用的 vendored OMO 源码仍属 SUL-1.0。项目以 **MIT OR SUL-1.0** 发布，保留 [OMO 许可证原文](./LICENSES/oh-my-openagent.LICENSE.md)与[第三方署名](./THIRD_PARTY_NOTICES.md)，不进行商业分发。
