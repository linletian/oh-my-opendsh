# Phase 6.5 任务清单

> **上游依据**：[开发计划书](./phase6.5-plan.md) · [dsh 0.2.1-rc.5 影响评估](../../dsh-0.2.1-rc.5-review_zh-CN.md)（面权威）· [ROADMAP Phase 6.5](../../roadmap_zh-CN.md) · [决策 D7](../../decisions_zh-CN.md) · [D17](../../decisions_zh-CN.md) · [D18–D21](../../decisions_zh-CN.md)
>
> **用法**：这是**唯一**记录 Phase 6.5 进度的地方。每完成一项，勾选并把"证据"栏填上实测输出（命令 + 关键行）。计划书描述"为什么这么做"，影响评估给出"每个面断在哪"，本文描述"做什么、怎么判定做完了"。
>
> **状态**：🚧 未开工（`[ ]` = 未开始 · `[~]` = 进行中 · `[x]` = 完成（证据已填）· ~~删除线~~ = 仲裁取消）
>
> **运行时**：开工时 `dsh --version` 必须显示 `0.2.0-rc.2`（当前 pin），**所有 0.2.1 适配证据**跑在 `0.2.1-rc.5` 的临时安装树/worktree 上；T12 才翻 pin。
>
> **修订记录**：
>
> - **2026-11-01 立项稿**——按计划书 §4 的 WP-0…WP-6 展开。T1 是阻断项（Q-1…Q-15 钉测），未闭环前 WP-2/WP-5 不得开工。所有任务遵守计划书 §2 的十一条约束。
>
> - **2026-11-01 计划期第一轮评审修复（H-1…L-1，15 项全部采纳）**——任务级变化：T1 纳入 Q-2/Q-4/Q-13/Q-14 且全部 Q 闭环才放行；T2 改指 `ulw-execute.ts` 并补 1+1 首轮 prompt；T3/T4/T5 增加 per-child `tools.restrict` 层、Host global 工具断言、显式 shape 参数与 `resolve` 引用验证；T6 身份算法改为 child→effective preset→已知 child id→legacy，并拆分三消费者金丝雀；T7 增加 bundle-enabled/global 断言；T8 增加 active skills/references 全量盘点与 deviation；T9 纳入 `run-proofs` 注册表、guardrail proof 与 workingDirectory；T10 纳入 `stop-continuation-guard` 的 team drain；T11 解决上界条件环与 1+1 首轮 prompt；T12 拆为 T12a（双形证据 + flip）与 T12b（删旧形 + 最终 HEAD L2）。
>
> - **2026-11-01 计划期第二轮评审修复（R2-H-1…R2-L-2，13 项全部采纳）**——T2 拆 T2a/T2b；`resolve`/broken 健康检查移到 Host 外 post-boot probe；restriction 层补 1+1 具名边界/reentrancy；新增 `omoRuntimeShape` 服务契约；T9 增依赖 T6 并补 guardrail 服务；skills 改为消费侧改写（不改 vendor）；legacy 保留 `{{cwd}}` suffix；T10←T2a、task-resume 处置归 T8、installer 改动归 T11；T12a 在同一 HEAD 跑 0.2.0+0.2.1 双完整 L1；估算统一为 19.5–28.5 人日；正式文档不再引用本地临时台账。

---

## 1. 进度总表

| # | 任务 | WP | 依赖 | 估算 | 状态 |
|---|---|---|---|---|---|
| T0 | 基线与守卫（compat 行 / 安装器上界 / worktree） | WP-0 | — | 0.5–1 d | [ ] |
| T1 | 钉测 Q-1…Q-15（逐 Q 独立交付，全部闭环才放行） | WP-0 | T0 | 1 d | [ ] |
| T2a | `{{cwd}}` 新形删除 + workingDirectory 代码 + 纯夹具负例 | WP-1 | T0, Q-9 | 0.5–1 d | [ ] |
| T2b | 运行时首轮 prompt 证据（concerto + 1+1） | WP-1 | T2a, T4, T7, T11 | 0.5–1 d | [ ] |
| T3 | roster builder + 10 个 child preset + restriction 元数据 | WP-2 | T1 Q-1/Q-3/Q-13 | 1.5–2 d | [ ] |
| T4 | 委派行改造 + 显式 shape + 注册编排 + post-boot 引用验证 | WP-2 | T3, Q-1/Q-2/Q-4/Q-15 | 2–2.5 d | [ ] |
| T5 | 静态门 / doctor-lite / probe 改读子 preset + global + restriction | WP-2 | T4 | 1.5–2.5 d | [ ] |
| T6 | 身份面迁移（3 个消费者 + 拆分金丝雀 + legacy/反例） | WP-3 | T4, Q-4 | 1–2 d | [ ] |
| T7 | e2e 通用委派夹具与 AC-6a/6b/explore/parade + global/bundle 断言 | WP-4 | T2a, T4, T5, T6 | 2–3 d | [ ] |
| T8 | hook 处置 + active skills/references 盘点与适配 | WP-4 | T1 Q-7/Q-14, T4, T7 | 1.5–2 d | [ ] |
| T9 | proofs（route logging / maxdepth / guardrail / run-proofs）迁移 | WP-4 | T2a, T4, T6, Q-12 | 1–1.5 d | [ ] |
| T10 | Team 双通道 + stop-continuation 级联 + team e2e/L2 | WP-5 | Q-5/Q-6, T2a, T4 | 3–4 d | [ ] |
| T11 | 安装器 1+1 child preset + 上界/dev 覆盖 + 真实 fresh install 驱动 | WP-6 | Q-8, T2a, T5, T10 | 1.5–2 d | [ ] |
| T12a | 同一 HEAD 的 0.2.0+0.2.1 双完整 L1 + L2 + compat `tested` + pin 翻转 | WP-6 | T2b–T11 | 1.5–2 d | [ ] |
| T12b | 删旧形 + 最终 HEAD 全链/L2 + 关项 | WP-6 | T12a | 0.5–1 d | [ ] |

---

## 2. 任务详情

### T0 — 基线与守卫

**做什么**

1. 确认运行时：`dsh --version` = `0.2.0-rc.2`；在 `~/GithubRepo/deepseek-harness` 建 `dsh-v0.2.1-rc.5` worktree（`git worktree add ../dsh-0.2.1 dsh-v0.2.1-rc.5`），不要污染只读 clone；记录 0.2.1 安装树的无 `dsh-lsp*` 探针（D20 复探）。
2. 在 `/tmp` 安装一份 `@deepseek-ai/dsh@0.2.1-rc.5`（或等价临时 prefix），供 T1 行为探针使用；记录安装来源/tag。
3. `.omo/compat.yaml` 增加 `untested` 行：`dsh: 0.2.1-rc.5`、`omo: 4.19.4`、`since: 2026-11-01`、`note` 指向复核报告（可一并登记 `0.2.2-alpha.2`）；`node scripts/render-compat-matrix.mjs`。
4. `scripts/install-concerto.sh` 增加"已测试上界"守卫（初始 `TESTED_MAX=0.2.0-rc.2`；T12a 改 0.2.1-rc.5）；**默认警告**，或提供与 `compat=tested` 分离的 dev-only 覆盖（如 `OMO_ALLOW_UNTESTED_DSH=1`），避免 T11 被自己的守卫阻断（M-1）；并补一条断言到 `check-docs-consistency` 或安装器自测。
5. 在 README/install 指南记录"0.2.1 未验证、v0.2 别名不动"，措辞与 F-8 一致。

**完成判定**

- `dsh --version`、worktree、临时安装树三处证据在案；
- `node scripts/render-compat-matrix.mjs --check` 绿；
- 安装器守卫有负例（0.2.1 被拒/警告）与正例（0.2.0 通过）。

**证据栏**：待填。

---

### T1 — 钉测 Q-1…Q-15（阻断）

**做什么**：按计划书 §6.2 逐 Q 做最小实测，每个 Q 独立记录命令、关键输出、结论。**不得只读代码不跑**；涉及 runtime 的 Q 用 `/tmp` 的 0.2.1-rc.5 安装树 + 真实 boot。**全部 Q 闭环才放行**（评审 M-3）；阻断 Q（Q-1…Q-6、Q-8、Q-9、Q-12、Q-13、Q-15）任一为"不可行"时，停止对应 WP 并回报业主；**Q-13 为硬阻断**，不得用具名边界替代插件线退出标准。

**完成判定**

- Q-1（shape 探测点/注册顺序/broken/disposer）、Q-2（reference 校验/route）、Q-3（child preset 独立挂载）、Q-4（身份三源真实数据）、Q-5（delivery）、Q-6（drainChildren）、Q-7（task-resume 与同接收者 parent tool description 的重复度）、Q-8（安装器顺序/上界）、Q-9（workingDirectory）、Q-10（mock 兼容）、Q-11（preset picker）、Q-12（残留 API）、Q-13（Host global/restriction，硬阻断）、Q-14（skills 清单）、Q-15（shape/Post-boot resolve）全部有结论；
- 任一阻断 Q 结论为"不可行"时，停止 WP-2/WP-5 并回报业主，不自行改设计。

**证据栏**：待填（建议落 `.omo/evidence/p65t1/`）。

---

### T2a — `{{cwd}}` 新形删除 + workingDirectory 代码 + 纯夹具

**做什么**

- **仅新形**删除 `patches/omo-dsh/omo-agents/concerto/agent.cordis.yml` 的 `suffix: Your working directory is {{cwd}}.`；1+1 静态模板的 legacy 形保留 suffix 到 T12b（R2-M-6）。
- 迁移 `prometheus-md-only.ts`、`ulw-execute.ts`（真正读取 `readSessionCwd` 的文件；`context-builder.ts` 只接收目录参数）、`directory-readme-injector.ts` 的工作区根读取到 `ctx.workingDirectory.ensure(agent, signal)`；保留 `header.cwd` 仅作原始项目身份；明确 `ulw-execute.ts` dispose 缓存键（按工作区根丢弃记忆）是迁到 effective cwd 还是保留 header.cwd，并加测试；
- 检查**新形**无残留 `{{`；**旧形仅允许指定的 `{{cwd}}` suffix**，其他变量仍拒绝（R3-M-4）；保留 `system-prompt.ts` 的 `{{` 拒绝守卫；
- 负例：夹具 preset 带 `{{cwd}}` 时组装必须抛错。

**完成判定**

- 纯夹具证明新形无 `{{cwd}}`、旧形保留 suffix；负例抛出 `unknown prompt variable`；
- 三个目录消费点的单测/纯夹具覆盖 `working_directory({cd})` 前后读值。

> 真实 boot 的首轮 prompt 证据移到 T2b（需 T4/T7/T11 完成）。

---

### T2b — 运行时首轮 prompt 证据

**做什么**

- 在 0.2.1 上真实 boot concerto session，完成首轮 prompt；
- 在 1+1 fresh install（T11 产物）上创建 session，完成首轮 prompt；
- 不以 Web readiness 代替。

**完成判定**

- concerto 与 1+1 各有首轮 prompt 的真实日志证据；
- 旧形（0.2.0）保留 suffix，新形（0.2.1）无 suffix，二者各有断言。

**证据栏**：待填。

---

### T3 — roster builder + 10 个 child preset 定义

**做什么**

- `roster.ts` 增 `presetId`；新增纯函数 `buildChildPresetDefinitions()`，按类生成 10 个 `PresetDefinition`：
  - read-only：`tool-fs` read/readImage 开、write/edit 关；无委派行；
  - worker：read/write/edit 全开；无委派行；
  - atlas：全开 + 委派行（引用叶子 preset）；
  - multimodal-looker：只挂 read/readImage，并生成 `allow:['read','read_image']` 的 restriction 元数据；
- **per-child restriction layer**（H-3/R2-H-3）：builder 同时导出每类 allow/deny；`omo-agents` 在 child Agent 的 `agent.ctx` 上调用仍公开的 `ctx.tools.restrict`（0.2.1 未删除），按 effective preset/roster 类施加；deny 取"当前已知 global 工具 ∩ 要禁名单"并在 `tools/change` 重算。实现必须含 **per-agent disposer**（替换旧规则前 dispose 旧层）、**同步重入 guard**（dispose→restrict 触发的 `tools/change` 不得递归）、`agent/disposed` 清理、失败 loud marker/fail-closed。Q-13 不可行即停止并回报，不允许用具名边界替代插件线。1+1 线无 owner，另记具名边界（T11）。
- persona 文本由 `buildAgentPersona()` 注入子 preset 的 `dsh-persona.prefix`；
- 单测：10 个定义快照、类映射、restriction 元数据、persona 字节与源文件一致、无 `{{` 残留。

**完成判定**

- builder 纯函数单测绿；
- 生成结果中每个 preset 的插件行符合类表；
- 哨兵/计数由 builder 推导，不手写常数。

**证据栏**：待填。

---

### T4 — 委派行改造 + 双形态渲染 + 注册编排 + post-boot 引用验证

**做什么**

- `concerto/agent.cordis.yml` 的 10 个 `dsh-tool-subagent` 行：**新形**删除 `backgroundMode/persona/toolFilter`，加 `agentPreset: <id>`；保留 `provider/toolName/agentOptions/maxDepth`；不启用 `allowedAgentPresets`。**旧形**行保持现状（`persona`/`toolFilter`/`backgroundMode`），供 0.2.0 CI 使用。
- **双形态渲染与 shape 服务（H-1/R2-H-4）**：`omo-agents` 在 `apply()` 一次性解析 shape，提供 `omoRuntimeShape` 服务（`{shape, source}`），并作为**显式参数**传给 `renderConcertoComposition`/`syncConcertoPreset`/注册编排；`omo-hooks`/`omo-commands`/`omo-team` 注入消费，不可注入时用显式 `runtimeShape` 配置并 fail loud；安装器按**精确版本**（0.2.0-rc.2/0.2.1-rc.5）判别；skills 注册/读取按 shape 选文本变体。禁止在无 ctx 纯函数或 inject 回调里各自探测。保留 `runtimeShape: 'auto'|'legacy'|'child-preset'` 兜底；探测不可得时必须显式配置。输出 0.2.0 旧形（`persona`/`toolFilter`/`backgroundMode` + `{{cwd}}` suffix）与 0.2.1 新形（`agentPreset`，无 suffix）；两形共用 `roster.ts` 单一来源；打 boot marker；`doctor-lite`/`verify-concerto-static`/`run-proofs`/prove 从各自安装树独立算 shape 并显式传入。
- `concerto-preset.ts`：新形按叶子 → atlas → concerto 注册；持有 11 个 disposer；注册阶段只打印 roster readback marker，**不调用 `resolve`**（diagnostic 可能等待 loader，且不得在 Host row activation 内调用，R2-H-2）；引用健康由 Host 外 post-boot probe 承担。旧形不注册 child preset，但保留现有 1+1/名册行为。
- **安装器模板改动不在 T4**：全部归 T11（T4 只提供可复用的 builder/render API）；T4 不依赖 installer/Q-8。
- 断言：省略 `agentPreset` 的委派行必须在静态门红（F1 旁路守卫）。

**完成判定**

- 0.2.1 上 11 个 preset `broken` 全部缺席；post-boot probe 对每个 `agentPreset` 引用 `resolve` 无 `broken`；absent-id/broken-target 负例红；
- 0.2.0 上旧形仍通过现有门（CI 绿）；0.2.1 下旧形负例红、0.2.0 下新形负例红（错误形态必须红）；
- 双形 boot marker 可见，且两形的 roster/seat 数据逐项一致（parity 单测）；
- 注销后 roster 回到基线（无残留）。

**证据栏**：待填。

---

### T5 — 静态门 / doctor-lite / probe 改读子 preset 组合

**做什么**

- `verify-concerto-static.mjs` c10 族：从"行内 deny 列表"改为"子 preset 组合树 + Host global 工具层 + restriction 元数据"（Host global 层读 base bundle 的 root 工具行或运行时 dump，不能只看 concerto 模板）；断言 read-only/worker 无委派工具、atlas 有、looker 仅 read/read_image（global `working_directory` 也不得出现）；保留 c01–c09。**T12a 前**两形都接受（旧形读行内 persona/toolFilter，新形读 child preset），T12b 后只认新形。
- `doctor-lite.mjs`/`doctor-lite-core.ts`：新增 removed-key apply 检查（新形下 `persona`/`toolFilter` 必须红）；roster 契约按形态分派；**静态**校验每个 `agentPreset` 引用 id 在声明集合内（absent id 红；`resolve`/broken 是运行时检查，由 T4 定义的 Host 外 post-boot probe 承担）；保留 26 行 Config schema 校验。
- `doctor-lite`/`verify-concerto-static` 自身调用 `syncConcertoPreset`/render 时也显式传 shape（与 T4 的签名一致，不得各自探测）。
- `scripts/concerto-mode-probe.sh`：FACE B 按形态分派（旧形读 concerto 单文档；新形读 concerto + 10 子 preset）；roster 词汇去 `toolFilter`（新形）；保留 `isDefault/broken` 断言。
- 单测 `tests/omo-agents/roster-composition.test.ts` 同步；新增两形 parity 测试（同一 roster 生成的两形数据逐项一致）。

**完成判定**

- 门 4/6 在 0.2.0（旧形）与 0.2.1（新形）上都绿；
- 新形下把 `persona` 加回委派行 → 门 4 红（负例）；
- 把某个子 preset 的委派工具行加回 → 门 6 红（负例）；
- parity 测试证明两形无数据漂移。

**证据栏**：待填。

---

### T6 — 身份面迁移

**做什么**

- 新增 `readChildIdentity(session)`（或等价）：**先判 child**（`origin==='subagent'` 或 descriptor）→ **effective preset**（`sessionProjections.stateOf`，覆盖 header）→ **已知 child preset id** → legacy descriptor persona（H-2：0.2.0 旧 child 的 header 是父 `concerto`，不能短路；顶层会话选择内部 preset 不是 child）。
- `prometheus-md-only.ts`、`ulw-execute/identity.ts`、`keyword-detector/filters.ts` 改用新身份源；缓存值改 preset + legacy persona。
- 单测/e2e 按消费者拆分：prometheus→md-only、atlas→ulw、seat→keyword 各自正/反例；legacy 用**真实形状** `header='concerto' + descriptor.persona='omo-prometheus'`；另加 selected 覆盖 header、顶层选择内部 preset 两个反例。
- 更新 phase3 覆盖基线中这三行的身份说明。

**完成判定**

- 三面金丝雀全绿；
- 历史子会话夹具不回归；
- 不再有代码把 `descriptor.persona` 当新 child 的唯一身份源。

**证据栏**：待填。

---

### T7 — e2e 委派夹具迁移

**做什么**

- `tests/e2e/drive.mjs`：55 处 `run_in_background`、54 处 persona/descriptor 断言在新形改为 activation + preset；旧形保留 `foreground` 对照到 T12b；更新 AC-6a/6b、explore/demo、roster parade。**T12a 前**夹具按显式 shape 分派；T12b 后删旧分支。**task-resume/empty-task 不在 T7 范围内**：由 T8 先裁定保留/退役，T8 承接这两类夹具并重跑受影响门 3（R3-M-1）。
- 新增 Host global/bundle 断言：looker 在 base global 工具存在时仍只有 `read`/`read_image`；bundle 选中时 global 委派工具被 shadow/restrict（插件线不得具名放行；1+1 线另记具名边界）。
- `smoke-real.mjs` 3 处、`prove-explore-maxdepth.mjs` 3 处同步。
- 至少每条 P0/P1 保留一条真实 boot 场景；负例：新形下伪造 `foreground` 结果必须红。

**完成判定**

- 门 3 在 0.2.0（旧形）与 0.2.1（新形）上**通用场景**全绿；task-resume/empty-task 的最终门 3 由 T8 收口；
- 负例注入 `foreground` 结果时断言红；
- 委派工具面断言读组合树，不读行配置。

**证据栏**：待填。

---

### T8 — hook 处置与文案

**做什么**

- `background-notification`：**新形退役 subagent 分支**，只保留 bash job；旧形保留 legacy subagent 分支到 T12b；phase3 覆盖基线登记两种形态；单测保留 bash 分支。
- `task-resume-info`/`empty-task-response-detector`：**T8 先裁定**保留/退役，**T8 承接**这两类夹具（T7 不覆盖）并重跑受影响门 3，使 T7 的 DoD 不再在完成后被重开；保留则新形识别 `activation`、旧形保留 `foreground`/`continuable` 识别；退役则从 manifest/覆盖基线删除并记录理由（R2-M-3）。
- `atlas-persona.md` 的前台/后台指令改写；`remove-ai-slops.ts` 删除 `run_in_background`；检查 sisyphus/delegation-roster。
- **active skills/references 全量盘点（H-7/R2-M-5：保持 OMO 零变动）**：`ultrawork`、`ulw-research`、`review-work`、`visual-qa`、`remove-ai-slops`、`init-deep`、`refactor`、`hyperplan`、`debugging/references/*` 等仍含 `run_in_background`/`background_output`/前台等待语义。**不改 vendor 文件**：在 `omo-commands` 的 skill content 注册侧按 shape 改写 SKILL.md，在 `read` 工具 post-execute 侧对 vendor skills/references 路径按 shape 改写读取结果（仅匹配已知旧 API 短语）；**keyword loader 直接 `readFileSync` 加载 ultrawork/hyperplan/team 的路径也要在消息构造处按 shape 改写**（R3-H-2）；旧形保留 legacy 文案。验收覆盖 catalog/body/references/keyword 全部模型可见路径，至少一条 skill 文本驱动 activation 场景；`verify-licenses` 计数不变。
- 更新 phase3/4 覆盖基线。

**完成判定**

- 每条处置有正/负断言；
- 0.2.1（新形）上会话日志无 subagent Job、completion notice 正常；0.2.0（旧形）不回归；
- **新形模型可见内容**（SKILL.md 注册结果 + references 读取结果 + keyword 最终注入）无旧 API 残留（转换后样本/注入文本负例，不是 `rg` 源文件——源文件按 OMO 零变动保留旧文案）；keyword 直通路径必须被负例覆盖；旧形保留 legacy 文案到 T12b；
- **task-resume/empty-task 夹具与受影响门 3 在 T8 收口**（T7 不再重开，R3-M-1）。

**证据栏**：待填。

---

### T9 — proofs 迁移

**做什么**

- `prove-route-logging.mjs`：按形态分派——0.2.0 `startContinuable`，0.2.1 `startActivation({delivery:'caller'})`；保留 descriptor 的 `agentProvider/agentModel` 路由证据；子会话清理用 `dispose()`（新形）；**自建栈补 0.2.1 local subagents 必需的 `workingDirectory` 服务**（H-6）。
- `prove-explore-maxdepth.mjs`：0.2.0 保留前台/continuable 双路径；0.2.1 改为 activation 单路径 + 深度拒绝。
- `prove-explore-toolfilter.mjs` 保留**语义**（工具面缺席），改用组合树 + restriction 断言。
- **guardrail 自建栈（R2-H-5）**：补 `sessionProjections` + `workingDirectory`；新形用 effective-preset 夹具，legacy descriptor 单独保留对照；保留 relaxed-filter、非 Prometheus、R-9 与 identity-read fail-open 控制；不得只走 legacy 回退假绿。
- `scripts/run-proofs.sh` 的 `syncConcertoPreset` 渲染调用改为显式 shape（不能只渲染一份默认产物）；注册表纳入：`prove-guardrail-deny-path.mjs` 仍读旧 `toolFilter`/`applyChildComposition`，新形改为 child preset + restriction 层；保留 relaxed-filter、非 Prometheus、R-9 等原有正负控制；不得删除/放宽证据（H-6）。

**完成判定**

- 门 8 在 0.2.0 与 0.2.1 上都绿；
- 新形下旧 API 调用零残留（`rg startContinuable|subagents.start` 除 legacy 分派与历史文档外为空）。

**证据栏**：待填。

---

### T10 — Team Mode 通道迁移

**做什么**

- `team-create.ts`：`startActivation` + `delivery`（T1 Q-5 裁定）；`request` 去 `persona/toolFilter`，加 `agentPreset`；`drainChildren`；保留预留 childId 与返回 childId 相等的断言。**双通道**：`TeamContinuableChannel` 适配层注入 `omoRuntimeShape`（或显式配置），按 shape 分派，0.2.0 旧 API、0.2.1 新 API；T12b 后删旧分支。
- **stop-continuation 级联（H-5）**：`omo-hooks/src/services/stop-continuation-guard.ts` 直接调 `drainContinuableChildren`，`omo-hooks/src/index.ts` 以该方法存在作为 subagents face 准入；纳入同一双通道适配（新形 `drainChildren`），准入探测按形态分派。
- `team-delete.ts`：`drainChildren`（旧形 `drainContinuableChildren`）。
- `roster-seats.ts`：席位 = `{agentPreset, agentOptions}`（新形）；旧形保留 `persona/toolFilter` 分支；persona 文本迁入席位的 child preset；deny 列表在新形删除。
- `team-state.ts`/manifest 注释更新；删除 `drainContinuableChildren` 相关分支（T12b 后）。
- 通知去重：按 T1 结论实现（parent 或 caller），断言"只处理一次 + 不丢唤醒"。
- 重跑 team e2e（41/41 基线）与 L2 3 成员真机，**两种形态各跑一遍**（0.2.0 旧形 / 0.2.1 新形）；`/stop-continuation` team 级联真实断言 interrupt + drain + 无降级 NOTE + 无 orphan（只验证 bash job 取消不算通过）。

**完成判定**

- 0.2.1 上 team_create/delete/shutdown/send/task 全绿；0.2.0 旧形不回归；
- 3 成员 L2 完成，消息可见，无孤儿，嵌套拒绝；
- 通知条数/来源断言在案。

**证据栏**：待填。

---

### T11 — 安装器 1+1 child preset 行 + 上界守卫

**做什么**

- `install-concerto.sh` 的 declarative 块：**1+1 线**改为 explore child preset 行 + concerto 行（不扩到 10 席——完整名册下推是 Phase 7 的发布节奏决定）；**T12a 前**按**精确版本**（0.2.0-rc.2/0.2.1-rc.5）写旧形（当前 1+1 行，**保留 `{{cwd}}` suffix**）或新形（explore child preset + concerto，无 suffix）；T12b 后只写新形。顺序 child → concerto；若宿主不支持多行顺序，按 T1 Q-8 的结论改为单行 bundle 或分文件。**上界守卫与条件环（M-1）**：默认警告或 dev-only 覆盖，不能阻断 T11 的 0.2.1 fresh install；上界更新归 T12a。**1+1 无 restriction owner（R2-H-3/R3-H-1）**：Host global `working_directory` 与 bundle global 委派工具（`subagent_codex`/`subagent_claude_code`）可见；write/edit 由 child preset 隐藏；**bundle 组合登记为具名不支持/警告，bundle 关闭时断言委派工具缺席**。
- 1+1 静态模板：**新形**去 `{{cwd}}`/persona/toolFilter（或整体切到 child preset 模型，与 T4 决定一致）；**旧形保留 `{{cwd}}`/persona/toolFilter 到 T12b**（R2-M-6）；旧形仅允许指定 `{{cwd}}`，其他变量仍拒绝（R3-M-4）。
- 上界守卫从 0.2.0 改为 0.2.1（T12a，与 pin/证据同 commit）。
- `verify-concerto-static` 对安装器产物做静态比对；**新增/改造 fresh-install 驱动脚本**调用 `install-concerto.sh`（`cold-start.sh` 只做 `dsh plugin add`，不能替代），创建 concerto session、完成首轮 prompt（1+1 也要）、实际委派 explore；0.2.0 与 0.2.1 各一次（R2-M-4）。

**完成判定**

- 0.2.1 fresh install 后 `concerto` 与 1+1 的 explore child preset 均注册且 `broken` 缺席；**创建 concerto session、完成首轮 prompt（1+1 也要）、实际委派 explore 成功**；post-boot probe 逐引用 `resolve` 无 broken；1+1 真实 explore 工具 schema 覆盖 bundle 关闭（委派工具缺席）与 bundle 打开（具名不支持/警告）两态；
- 0.2.0 fresh install 仍产出旧形且工作；
- 越界版本被具名拒绝/警告。

**证据栏**：待填。

---

### T12a — 双形态全链 + L2 + compat + pin

**做什么**

- **同一 HEAD** 上分别以 0.2.0-rc.2 与 0.2.1-rc.5 跑完整 8 门链（`scripts/ci-local.sh`），逐门归档；重跑 D20 安装树探针（无 `dsh-lsp*`）；flip 前两套 L1 必须都绿（R2-M-4）。
- 产 L2 真机证据文件（复用 Phase 5/6 的 L2 形态；**仅目标 0.2.1**，不要求双 L2，R3-M-3）；归档 T11 的真实 fresh-install 日志（R2-M-4）。
- `.omo/compat.yaml`：0.2.1 行 `untested`→`tested`；补 `our/date/evidence`；渲染矩阵。
- `scripts/bump-dsh.sh 0.2.1-rc.5`（含 `--before` 截止计算与真实 lockfile-only 复验）；doctor-lite 的 `PINNED_MINOR`/夹具/文案同步；安装器上界更新到 0.2.1（M-1）。
- README/CHANGELOG 按 release-process 更新；**v0.2 别名移动与否由业主显式裁决**（F-8）。
- 同一 commit 交付：pin + 证据 + 矩阵行 + 文档。

**完成判定**

- 同一 HEAD 的 0.2.0 与 0.2.1 各 8/8 门绿；
- L2 证据文件在册；
- `dsh --version` 与 pin 一致；compat `tested` 行可被 `bump-dsh.sh` 门 1 接受；
- 回滚路径记录（pin 回 0.2.0-rc.2 的 commit）。

---

### T12b — 删旧形 + 最终 HEAD 证据

**做什么**

- 删除 0.2.0 旧分支（composition legacy 形、team 旧通道、proofs/e2e 旧分派、installer 旧块），按 D17(c) 单独提交或紧随 flip。
- 删后 grep 残留；在**最终 HEAD** 上重跑完整 L1 + 受影响的 Team/委派/installer L2，并归档最终 HEAD 证据（M-4）。

**完成判定**

- 旧形删除后无残留死分支（grep 证据）；
- 最终 HEAD 的 8 门绿 + L2 证据在册（与 T12a 的 L2 区分）；
- Phase 6.5 可关项。

**证据栏**：待填。

---

## 3. 与评审的关系

- T1 结论先于 WP-2/WP-5 编码；若 Q-1/Q-3/Q-5 任一结论推翻计划书 §4.3/§4.6 的前提，先改计划书再开工（DoD-d：实测更正留痕）。
- T5/T11 完成后各做一轮双评审（沿用 Phase 4.5/5/6 惯例）；评审发现的结构性问题回到对应 WP，不在门里打补丁。
- 任何"为了让门绿"而降低断言强度的改动一律拒绝；宁可保留红并登记。
