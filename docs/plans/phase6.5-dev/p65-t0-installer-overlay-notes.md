# P6.5 T0 / F-11：安装器 overlay 预留说明

> **状态**：T0 设计预留（2026-11-12）。本文只登记 F-11 的安装器约束、证据与候选处置点，**不实现** profile、安装器 declarative 块或 boot 断言的变更。
>
> **依据**：[Phase 6.5 计划书](./phase6.5-plan.md) §1.1 F-11、§2「T0 隔离探针环境」与 §4.2 的 rc.2 增量工具面；[任务清单](./phase6.5-tasks.md) §T0 第 5–7 条。

## 1. 实测事实与预留意图

0.2.2-rc.2 隔离环境的 `dsh --dump-config` 已在 base 中实测到以下默认挂载行（[完整输出](../../../.omo/evidence/p65t0/05b-dump-config-full.txt)，第 284–289 行）：

- `agent-team` → `@deepseek-ai/dsh-agent-team`（带 `maxTasks: 256` 配置）；
- `tool-agent-team` → `@deepseek-ai/dsh-tool-agent-team`。

因此，原生 Team 不是「未声明便不存在」的可选面。D18 当前仍选择自建 Team；T11 的安装器 overlay 必须**显式禁用或隔离原生模型工具面**，并断言自建 `team_*` 不被原生 `team_task_*` 遮蔽、抢占或改变解析结果。只省略某个子 preset 行，或在文档中声明不支持，都不构成这项隔离。

若后续决定采用原生 Team，必须按项目决策流程**重开 D18**，重新裁定名册路由与 Team 语义；不得借 T11 overlay 默认切换。本文不采用原生 Team，也不重开 D18。

## 2. 候选处置点（留待 T11 裁定与实现）

1. **profile overlay**：在目标 profile 对 base 的原生 `agent-team` / `tool-agent-team` 行作显式禁用，或提供可验证的隔离 overlay；需证明 overlay 作用于实际生效的 base 行，而非新增一条同名但无效的配置。
2. **安装器 declarative 块**：T11 渲染声明式安装块时携带等价的禁用/隔离配置，使 fresh-install 与仓库开发形态一致；不得依赖用户手边已有的全局 profile 状态。
3. **boot 后断言**：在 Host 外、loader 已 settle 后检查实际组合与模型工具面：自建 `team_*` 可按 D18 语义解析，原生 `team_task_*` 不得遮蔽它们；禁用方案应断言原生面缺席，隔离方案应断言边界与解析结果。静态 dump 行只能证明配置输入，不能替代这项运行时断言。

前两项是候选承载点，第三项是候选验收点；具体组合由 T1 Q-17 的行为钉测、T10 的 Team 适配结论与 T11 的安装器实现共同收口。本轮不选择实现方案、不改安装器，也不把「预留」记作「已隔离」。

## 3. 交接边界

- 本预留只处理原生 Agent Teams 与 D18 自建工具面的共存风险，不扩展 Team 能力。
- 安装器 `TESTED_MAX` 与 compat `tested` 的同步翻转仍归 T12a；F-11 overlay 的存在不表示 0.2.2-rc.2 已通过测试。
- rc.2 的任何后续验证继续使用独立 prefix/临时安装树及独立 `DSH_HOME`、profile、session store，不复用全局 0.2.0 日常环境。
