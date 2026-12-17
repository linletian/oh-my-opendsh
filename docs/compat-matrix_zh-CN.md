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
| unreleased | 0.2.2-rc.2 | 4.19.4 | 2026-12-06 | `.omo/evidence/p7-l2/canonical.md` |
| 0.2.1 | 0.1.5-rc.1 | 4.19.4 | 2026-09-10 | `.omo/evidence/concerto-verify-dsh-0.1.5-rc.1.md` |
| 0.2.0 | 0.1.5-rc.1 | 4.19.4 | 2026-09-10 | `.omo/evidence/concerto-verify-dsh-0.1.5-rc.1.md` |
| 0.1.1 | 0.1.0-rc.6 | 4.19.4 | 2026-09-04 | `.omo/evidence/concerto-current-dsh-verify.md` |
| 0.1.0 | 0.1.0-rc.6 | 4.19.4 (architecture reference) | 2026-09-04 | `.omo/evidence/concerto-current-dsh-verify.md` |

> unreleased — phase 6.5 目标运行时——在 T12b 激活翻转点转为已测试；自 DP-1'（ARB-4 D1-A，2026-12-10）起本行同时是安装器的精确支持 pin：单形 child-preset 世界里，这是默认路径唯一可安装的版本，其余版本在任何写盘前被具名拒绝（并打印升级命令），dev override（OMO_ALLOW_UNTESTED_DSH=1）只放行不高于 TESTED_MAX 上界（上界即本 pin）的版本且打印响亮警告。静态复核报告：docs/dsh-0.2.2-rc.2-review_zh-CN.md；T0 的隔离安装树 / DSH_HOME 证据：.omo/evidence/p65t0/；证据列是 Phase 7 预定 canonical 路径，不是新鲜 PASS 宣称：T15/T17 必须生成它并绑定冻结候选后才可发布；被取代的 2026-12-06 Phase 6.5 记录为 .omo/evidence/p65t12b/l2-flip/l2-rc2.md。全局 dsh 自本翻转起为 0.2.2-rc.2（npm i -g，`dsh --version` 亲验）。npm next/latest（2026-12-07 实测）为 0.2.2-rc.5——在 pin 之上，即使带 override 也被具名拒绝；安装本行受支持目标须显式指定 @deepseek-ai/dsh@0.2.2-rc.2。dist-tag 漂移由周哨兵 check-compat-probes 登记；下方辅助行默认即被拒绝安装，由同一哨兵盯梢
> 0.2.1 — 发布 v0.2（release.sh 自动登记）
> 0.2.0 — 发布 0.2.0（v0.2 线；release.sh 由 develop 行原地升级）——L2 真机手工验证（自原始会话日志逐条复核 17/17）+ L1 全绿（104 单测 / doctor-lite 4-4 且 16 行经 schema 校验 / static 10-10 / docs 7-7 / e2e 4-4）——2026-09-10 升级。在已发布的安装器路径上验证（静态 preset 落在 $DSH_HOME/.agent-presets，无插件）。注：toolFilter/maxDepth 是工具层护栏而非能力边界——S3/S4 经 explore 子 agent 自带的 bash 绕过，按 R5 威胁模型接受（mvp-pitfalls §8 P-21）
> 0.1.1 — 发布 v0.1（release.sh 自动登记）
> 0.1.0 — 当前 DSH 运行时重验证：concerto_verify 22/22 PASS

## 未测试（已登记，待探测）

| dsh | omo | 登记于 | 说明 |
|---|---|---|---|
| 0.2.0-rc.2 | 4.19.4 | 2026-12-10 | dropped/broken 历史口径——由 F4 自 `tested:` 迁出（ARB-R1-2/D1-A）。它在提交 2323658 上确曾 tested（CI run 37476903377，8/8 门全绿——该记录只对当时那份代码为真，不对单形 child-preset 的当前 HEAD 为真）：当前 HEAD 上该运行时自 T12b 起 single-form 不兼容（宿主只认 startActivation，旧渲染路径已删除），安装器在任何写盘前把它具名拒绝——请改装 dsh 0.2.2-rc.2（`npm i -g @deepseek-ai/dsh@0.2.2-rc.2`）。原 tested 行字段（our: unreleased、date: 2026-10-06、证据：CI run 37476903377 / .omo/evidence/p45t13/T13-cleanup.md）在本行文字中保留，旧证据继续指向它当时所证明的提交 |
| 0.1.2-rc.1 | 4.19.4 | 2026-09-05 | 静态复核已完成（docs/archived/dsh-0.1.2-review_zh-CN）；运行时探测待 scripts/compat-probe.sh；D7 的 CI pin 翻转以此行为门（PRD §12）——已被 0.1.5-rc.1 取代，保留为历史记录 |
| 0.2.2-rc.1 | 4.19.4 | 2026-11-12 | T0 时的 npm latest——隐式 latest 安装会落到本行而非 rc.2 目标（计划书 §T0 第 1 条）；仅登记感知，不做适配探针（T0 纪律：只在隔离 rc.2 树上探测）。历史限定：现在时的「落到本行」在 T0（2026-11-12）为真；自 2026-11-18（0.2.2-rc.5 发布于 2026-11-18T13:17:23.604Z）起 latest = next = 0.2.2-rc.5，在已测试上界之上，隐式 latest 安装被守卫具名拒绝（rc=1，零写盘）、不落任何行；npm 原始件见 .omo/evidence/p65t12b/flip-fix2/fix2-npm-disttags.raw |
| 0.2.2-alpha.3 | 4.19.4 | 2026-11-12 | T0 时的 npm alpha dist-tag——rc.1 以下的 0.2.2 同族版本；仅登记感知，不做适配探针 |
| 0.2.1-rc.5 | 4.19.4 | 2026-11-12 | 历史 /tmp/dsh021 安装树——仅供复核回放，不做适配探针（计划书 §T0 第 3 条） |

## 如何更新

1. 编辑 `.omo/compat.yaml`（探测通过 → 加 `tested` 行；上游发新版本 → 加 `untested` 行；每周工作流会提醒你）。
2. 运行 `node scripts/render-compat-matrix.mjs`。
3. 完整流程： [发布流程](./release-process_zh-CN.md) / [release process](./release-process.md)
