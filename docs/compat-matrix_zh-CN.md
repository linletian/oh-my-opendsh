# 兼容矩阵

> 机器渲染自 [`.omo/compat.yaml`](../.omo/compat.yaml)——单一事实来源。请勿手改本文件：改 YAML 后运行 `node scripts/render-compat-matrix.mjs`；docs 一致性门与 `scripts/release.sh`会自动重渲染。

## 三方

| 参与方 | 角色 | 版本来源 | 探测方式 |
|---|---|---|---|
| **our** — `oh-my-opendsh` | 我们发什么 | git tag：不可变的 `vX.Y.Z` + 移动别名 `vX.Y` （安装器锁定的就是它） | 每次发布 = 新增一行 ✅ |
| **dsh** — `@deepseek-ai/dsh` | 我们跑在哪 | npm 仓库 / git tag `dsh-v*` | 本地 `scripts/compat-probe.sh`＋每周 `compat-probe` 工作流自动开 issue |
| **omo** — `oh-my-openagent` | 架构蓝本（指挥/explore 语义） | npm 仓库 | 仅感知：每周工作流标记新版本待复核（无运行时耦合） |

状态图例： ✅ 已测试 · 🔬 未测试 · ❌ 不兼容 · 🪦 已弃用。
**发布门：发布所依据的行必须是 ✅。**

## 已测试组合

| 我们 | dsh | omo | 日期 | 证据（本地文件） |
|---|---|---|---|---|
| unreleased | 0.2.2-rc.2 | 4.19.4 | 2026-12-06 | `.omo/evidence/p65t12b/l2-flip/l2-rc2.md` |
| unreleased | 0.2.0-rc.2 | 4.19.4 | 2026-10-06 | `CI run 37476903377 — commit 2323658 — 8/8 gates green on dsh 0.2.0-rc.2 (D7-pin install with frozen transitive tree / typecheck / unit tests / mock-LLM e2e / doctor-lite / license / concerto-static / docs-consistency / session-free proofs — per-gate sub-counts live in that run's own log, NOT here: they rot the moment a check is added — docs-consistency gained d10 in PR #12, and this string's 'docs 9-9' went stale the same day; task book 四之二十二); local T13 re-run: .omo/evidence/p45t13/T13-cleanup.md` |
| 0.2.1 | 0.1.5-rc.1 | 4.19.4 | 2026-09-10 | `.omo/evidence/concerto-verify-dsh-0.1.5-rc.1.md` |
| 0.2.0 | 0.1.5-rc.1 | 4.19.4 | 2026-09-10 | `.omo/evidence/concerto-verify-dsh-0.1.5-rc.1.md` |
| 0.1.1 | 0.1.0-rc.6 | 4.19.4 | 2026-09-04 | `.omo/evidence/concerto-current-dsh-verify.md` |
| 0.1.0 | 0.1.0-rc.6 | 4.19.4 (architecture reference) | 2026-09-04 | `.omo/evidence/concerto-current-dsh-verify.md` |

> unreleased — phase 6.5 目标运行时——在 T12b 激活翻转点转为已测试。静态复核报告：docs/dsh-0.2.2-rc.2-review_zh-CN.md；T0 的隔离安装树 / DSH_HOME 证据：.omo/evidence/p65t0/；本行的新鲜 L2 见证据列。全局 dsh 自本翻转起为 0.2.2-rc.2（npm i -g，`dsh --version` 亲验），安装器的 TESTED_MAX 在同一 commit 翻到 0.2.2-rc.2。npm next/latest（2026-12-07 实测）为 0.2.2-rc.5——在本上界之上，隐式 latest 安装会被守卫具名拒绝；安装本行已测试目标须显式指定 @deepseek-ai/dsh@0.2.2-rc.2。dist-tag 漂移由周哨兵 check-compat-probes 登记；下方 0.2.2-rc.1 行按设计保持 untested，由同一哨兵盯梢
> unreleased — P4.5 切换组合，已在 develop 线上验证：register() 出口 + 声明式安装器面取代了被删的 .agent-presets 文件发现（docs/dsh-0.2.0-rc.2-review_zh-CN.md 的静态复核已被运行时证据取代），ctx.jobs 迁至 events.subscribe，会话日志 v4 信封由 e2e 驱动解析。0.1.x 兼容性已放弃（裁决 D17，提交 2323658）——本行是记录在案的非回归信号：0.2.0-rc.2 上的 CI 绿取代 0.1.5-rc.1 上的 CI 绿
> 0.2.1 — 发布 v0.2（release.sh 自动登记）
> 0.2.0 — 发布 0.2.0（v0.2 线；release.sh 由 develop 行原地升级）——L2 真机手工验证（自原始会话日志逐条复核 17/17）+ L1 全绿（104 单测 / doctor-lite 4-4 且 16 行经 schema 校验 / static 10-10 / docs 7-7 / e2e 4-4）——2026-09-10 升级。在已发布的安装器路径上验证（静态 preset 落在 $DSH_HOME/.agent-presets，无插件）。注：toolFilter/maxDepth 是工具层护栏而非能力边界——S3/S4 经 explore 子 agent 自带的 bash 绕过，按 R5 威胁模型接受（mvp-pitfalls §8 P-21）
> 0.1.1 — 发布 v0.1（release.sh 自动登记）
> 0.1.0 — 当前 DSH 运行时重验证：concerto_verify 22/22 PASS

## 未测试（已登记，待探测）

| dsh | omo | 登记于 | 说明 |
|---|---|---|---|
| 0.1.2-rc.1 | 4.19.4 | 2026-09-05 | 静态复核已完成（docs/archived/dsh-0.1.2-review_zh-CN）；运行时探测待 scripts/compat-probe.sh；D7 的 CI pin 翻转以此行为门（PRD §12）——已被 0.1.5-rc.1 取代，保留为历史记录 |
| 0.2.2-rc.1 | 4.19.4 | 2026-11-12 | T0 时的 npm latest——隐式 latest 安装会落到本行而非 rc.2 目标（计划书 §T0 第 1 条）；仅登记感知，不做适配探针（T0 纪律：只在隔离 rc.2 树上探测）。历史限定：现在时的「落到本行」在 T0（2026-11-12）为真；自 2026-11-18（0.2.2-rc.5 发布于 2026-11-18T13:17:23.604Z）起 latest = next = 0.2.2-rc.5，在已测试上界之上，隐式 latest 安装被守卫具名拒绝（rc=1，零写盘）、不落任何行；npm 原始件见 .omo/evidence/p65t12b/flip-fix2/fix2-npm-disttags.raw |
| 0.2.2-alpha.3 | 4.19.4 | 2026-11-12 | T0 时的 npm alpha dist-tag——rc.1 以下的 0.2.2 同族版本；仅登记感知，不做适配探针 |
| 0.2.1-rc.5 | 4.19.4 | 2026-11-12 | 历史 /tmp/dsh021 安装树——仅供复核回放，不做适配探针（计划书 §T0 第 3 条） |

## 如何更新

1. 编辑 `.omo/compat.yaml`（探测通过 → 加 `tested` 行；上游发新版本 → 加 `untested` 行；每周工作流会提醒你）。
2. 运行 `node scripts/render-compat-matrix.mjs`。
3. 完整流程： [发布流程](./release-process_zh-CN.md) / [release process](./release-process.md)
