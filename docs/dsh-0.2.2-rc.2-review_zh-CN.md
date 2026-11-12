# dsh 0.2.2-rc.2 影响评估 — 对已完成 Phase 1–6 的差异分析（0.2.1-rc.5 基线复核 + 2026-11-02 R-redirect / 2026-11-12 R2-redirect）

> **性质**：静态复核 + 安装树行为探针，不是行动承诺，也不是运行时门禁证据。本文不修改 D7 pin、不修改 preset/插件、不修改 `.omo/compat.yaml`、不改 roadmap；只记录"已安装版 vs 最新发布版"的差异及其对已完成 Phase 1–6 的影响。
>
> **R2-redirect（2026-11-12，权威更新）**：业主已把 Phase 6.5 的 pin 目标从 `0.2.2-rc.1` 重定为 **`0.2.2-rc.2`**；本文档亦由 `docs/dsh-0.2.1-rc.5-review_zh-CN.md` 重命名为 `docs/dsh-0.2.2-rc.2-review_zh-CN.md`。
> - npm `latest` 仍为 `0.2.2-rc.1`，但 `next` 已为 `0.2.2-rc.2`（2026-11-12T02:16Z registry 实测）；上游 tag `dsh-v0.2.2-rc.2` = commit `ddac96760b6edf8fa0fe17cbdcf0b512f4c12b2c`（本地 tag 实测）。
> - rc.2 **不是文档补丁**：tag diff 约 4,645 个文件；rc.1 tag 只有 `v0.2.2-alpha.2/` 的 13 个指南，rc.2 tag 已有 46 个 `v0.2.2-*` 指南（alpha.2 22 + alpha.3 5 + rc.1 19）。因此下方 2026-11-02 R-redirect 中“0.2.2 无新增 subagent 指南”的结论**仅对 rc.1 成立，已被 rc.2 推翻**。
> - rc.2 对 Phase 6.5 的 P0/P1 增量已落 plan **F-11** 与 **Q-17**：`startActivation` 扁平化（删除嵌套 `request`）、`SubagentActivation.name` 与委派结果 `{kind:'activation',name}`、`send_message`/`interrupt_agent` 参数改 `agent`、`list_agents` 行改为 `{name,status,description}` 并新增 `wait_agent`、`drainChildren`/`listChildren`/`list` 删除、`dispose()` 只释放精确 activation、base 原生 `agent-team`/`tool-agent-team` 与 D18 自建面共存、`subagent/catalog` v3、自动投递指引与 runtime-context reminder。
> - Phase 6.5 计划书与任务清单已同步改为 rc.2；下方 2026-11-02 的 R-redirect 及 0.2.1-rc.5 各节保留为**历史原貌**，其中版本事实和目标版本以本 R2-redirect 为准。
>
> **R-redirect（2026-11-02，历史更新）**：业主当时把 Phase 6.5 的 pin 目标从 `0.2.1-rc.5` 重定为 **`0.2.2-rc.1`**。
> - 上游 tag `dsh-v0.2.2-rc.1` = commit `66491b05`（`git ls-remote` 实测）；npm `latest` = `0.2.2-rc.1`（registry packument 实测），`alpha` tag = `0.2.2-alpha.3`。
> - 0.2.2 线**没有**新的 subagent/agent-preset 断点：`docs/upgrade-guide/` 仅新增 `v0.2.2-alpha.2/`（13 个子项，覆盖到 rc.1）。0.2.1-rc.5 → 0.2.2-rc.1 的差异由这 13 项收口，其中与本阶段直接相关的六条是：`fs-observation-policy` 默认关、`tool-fs` 新增默认 `applyPatch:true` 的 `apply_patch`、Loader entry tree `commit(change)` + Include journal、LLM `LlmRequestPurposeMap` 声明合并、pi-ai `maxRequestImages`（默认 50）图片 offload、projection frame 多键 `changes`。
> - **本文件的 0.2.1-rc.5 分析与 `/tmp/dsh021` 行为探针结论保持为面权威历史证据**；subagent/agent-preset/workingDirectory/activation 相关结论在新 target 上仍成立（无新增该类指南）。六条 0.2.2 delta 已落 plan F-9/F-10 + Q-16、T0/T1/T3/T11/T12a 任务与 roadmap 退出 (j)。
> - 安装器上界冻结语句由"等 v0.2.2 发版"改写为"pin 搭上游 0.2.2-rc.1；OMO 自身 v0.2.2 正式发版仍按 D13 排期"。以下 0.2.1-rc.5 各节文字不动，作为 2026-11-01 复核原貌保留。
>
> - 复核日期：2026-11-01
> - 已安装运行时：`@deepseek-ai/dsh@0.2.0-rc.2`（`dsh --version`；npm 发布 2026-09-29T09:56Z）
> - 最新发布：`0.2.1-rc.5`（npm `latest` 的当时值，发布 2026-10-29T14:15Z；2026-11-02 后为 `0.2.2-rc.1`）；下一线 alpha 当时 `0.2.2-alpha.2`（2026-10-27，现为 `0.2.2-alpha.3`）
> - 本地 clone：`~/GithubRepo/deepseek-harness/`，HEAD `639ed01539` = `dsh-v0.2.0-rc.2`（2026-09-29）。已执行 `git fetch origin --tags` 补齐 tag（工作树未动）
> - 对照基线：Phase 4.5 的适配目标 `dsh-v0.2.0-rc.2`（本项目 CI pin 与所有 `tested` 行所在运行时）
> - 方法：tag 间全量 diff（1,944 commits / 8,516 files / +315,071 −74,362）+ 官方 0.2.1 升级指南 + 对包 `src/` 的 API 面逐项核对 + 在 `/tmp/dsh021` 临时安装 `0.2.1-rc.5` 做行为探针（不影响系统全局 `dsh`）

---

## 1. 结论先行（TL;DR）

1. **系统里安装的是 `0.2.0-rc.2`；npm `latest` 已经是 `0.2.1-rc.5`**（另有 `0.2.2-alpha.2` alpha 线）。本地 clone 的 HEAD (`639ed01539`) 恰好就是 `dsh-v0.2.0-rc.2`，也就是说 **clone 比最新发布落后一整条 0.2.1 线**；已 `git fetch --tags` 补上 tag（工作树未动）。
2. 0.2.1 不是“补丁级”升级：**subagent 委派模型被整体重写**（前台/Job 委派删除、`startContinuable` 删除、persona/toolFilter 从委派配置中删除、子 agent 组成改为 Agent Preset），同时删除了 `{{cwd}}` 提示变量、引入 working-directory、改造了 Remote 访问。
3. 对已完成 Phase 1–6 的判定：
   - **Phase 1：无影响**（纯 vendor，未被消费）。
   - **Phase 2：P0 硬阻断**——10 个委派行与 1+1 静态 preset 全部无法挂载。
   - **Phase 3：P1 静默退化**——3 处基于 `descriptor.persona` 的身份闸门会静默失效；background-notification 的 subagent 面消失。
   - **Phase 4：命令注册层基本不受影响，但 skill 文本仍需迁移**；`/ulw-execute` 的 atlas 身份识别会静默失效；命令模板与 active skills 里有 `run_in_background` 文案。
   - **Phase 4.5：机制仍在**（`agentPresets.register()` 契约没变），但**内容全部失效**；会话格式仍是 v4，jobs API 形状仍兼容。
   - **Phase 5：P0 硬阻断**——`startContinuable`/`drainContinuableChildren` 不存在，席位三件套（persona/toolFilter）被删除。
   - **Phase 6：总体安全**——编辑面、MCP/LSP 挂载、web 默认路径、ast-grep 均不破；但 D20 的“运行时不发行 dsh-lsp”前提仍成立，需继续观察；working-directory 要求调整 `header.cwd` 读法。
4. **最紧迫的运营风险不是“以后升不升”，而是现在**：`npm i -g @deepseek-ai/dsh` 已经装到 0.2.1-rc.5，而 `scripts/install-concerto.sh` 的版本门只拒绝 `< 0.2`，不设上界 → 新用户照装，装进去的 preset 在 0.2.1 上是坏的（挂载 broken / 首轮 prompt 抛错）。**在 0.2.1 迁移完成前，不要移动 `v0.2` 别名 / 不要发 v0.2.2，或先给安装器加“已测试上界”断言。**

---

## 2. 版本事实

| 项 | 值 | 证据 |
|---|---|---|
| 系统安装 | `0.2.0-rc.2` | `dsh --version`；发布 2026-09-29T09:56Z |
| 最新 latest | **`0.2.1-rc.5`** | `npm view @deepseek-ai/dsh dist-tags version time`；发布 2026-10-29T14:15Z |
| 下一线 alpha | `0.2.2-alpha.2`（2026-10-27） | 同上（alpha tag） |
| 0.2.1 线 | alpha.1–5（10-03→10-16）+ rc.1–5（10-17→10-29） | git tags `dsh-v0.2.1-*` |
| 本地 clone | HEAD = `639ed01539` = `dsh-v0.2.0-rc.2`（2026-09-29） | `git log -1`；已 fetch tags 至 `dsh-v0.2.2-alpha.2` |
| 版本间规模 | 1,944 commits / 8,516 files / +315,071 −74,362 | `git diff --stat dsh-v0.2.0-rc.2 dsh-v0.2.1-rc.5` |
| 重点包提交量 | subagent 109、preset 100、llm 102、api 97、session 81、fs 42 | `git log --oneline <range> -- <area>` |

> 说明：为做行为验证，把 `0.2.1-rc.5` 装到了 `/tmp/dsh021`（临时目录，不影响系统全局 `dsh`），下文“实测”均指该安装树。

---

## 3. 0.2.1 线到底改了什么（与项目相关的 6 个集群）

| # | 变更集群 | 代表事实 |
|---|---|---|
| A | **Subagent 激活模型重写** | `startContinuable`/`start` 删除 → `startActivation({provider,label,childId?,request,signal,delivery})`；`drainContinuableChildren`→`drainChildren`；`drainContinuableDescendants`→`drainDescendants`；`subagent-in-process-driver` 包删除；所有委派返回 `{kind:'activation',subagentId}`，子 agent 完成经 parent notice 送达；**前台/`run_in_background`/`job_output`/`job_kill` 管理子 agent 全部消失**；`JobKindMap` 删除 `subagent` |
| B | **子 agent 组成 = Agent Preset** | `dsh-tool-subagent` 删除 `persona`、`toolFilter`、`backgroundMode`、`enableRunInBackground`；新增 `agentPreset` / `allowedAgentPresets`；`persona`/`toolFilter` **在 apply 时显式抛错**；新 children 的 `subagent/descriptor` 不再写 persona/toolFilter（仅历史记录保留回放） |
| C | **working-directory** | 删除 `{{cwd}}` 提示变量（`agent-loop` 不再 `systemPrompt.variable('cwd', …)`）；`dsh-working-directory` 成为 required runtime context；`tool-fs`/`tool-bash`/`tool-skill`/`agent-instructions`/本地 subagent 现在都 `inject: ['workingDirectory']`；`tool-fs` 新增 `read/readImage/write/edit` 开关；bash/edit 改由该服务解析目录 |
| D | **Remote 访问 / Peer 主体** | Peer/principal 重构、方法级 access 控制、`interact` 默认 `none`（非页面客户端）；`POST /api/<ns>/<method>` + `{args}` 信封与 `dsh-auth-*` cookie 仍保留 |
| E | **模型与检索** | official 路由按 `GET /models` 列表（默认 endpoint 且未定制 models 时）；新增可选 DeepSeek 直连 Search/Fetch API（默认关闭）；Messages search 请求体新增 `thinking:{type:'disabled'}`；pi-ai adapter/catalog/provider-data 大幅调整 |
| F | **持久化与日志** | Session 格式仍 **v4**；新增 `job/registered`、`job/settled`、`working-directory/change`；`subagent/catalog` v2 增加 `external`；job id 从 `<kind>-N` 改为 `<kind>-<short-uuid>`；新增 `plugin:` 实验记录命名空间 |

官方自带的 0.2.1 升级指南与上述一一对应：`subagent-activations`、`subagent-preset-composition`、`working-directory`、`tool-presentation-mode`、`job-id-identity`。

---

## 4. 逐 Phase 影响

### Phase 1 — vendoring spike ✅ 无影响

`hashline-core` 仅 vendor、未消费；0.2.1 没有触碰该包或 license 面（`LICENSE`/`SAFETY.md` 零 diff），`verify-licenses` 不受影响。

### Phase 2 — Agent roster ❌ P0（会阻断，但能被现有 boot 探针抓到）

直接证据（concerto 模板 `patches/omo-dsh/omo-agents/concerto/agent.cordis.yml`）：

- 10 个 `dsh-tool-subagent` 行（:356–:497）全部带 `backgroundMode: continuable`、`persona: __OMO_*_PERSONA__`；8 行带 `toolFilter.deny`。
- 0.2.1 安装树实测：`tool-subagent: persona is no longer supported …` / `toolFilter is no longer supported …` **在任何 ctx 使用前就抛错**。
- 后果：`agentPresets.register()` 仍返回成功，但 `mountPreset` 失败被记为 roster 的 `broken`（安装树 `lib/index.js:517`），`omo-agents` 的 readback 会打印 `concerto preset register FAILED: …`。

**结构性影响**：Phase 2 的“一个 concerto preset + 10 行按类覆盖（persona/toolFilter/maxDepth）”模型在新 API 下不再成立。新模型只有一种表达法：

- **每个子 agent 一个独立 Agent Preset**（约 10 个），在 preset 内组合 `dsh-persona`（prefix=persona 文本）+ 该类需要的工具插件；
- 只读类用新 `tool-fs` 的 `write:false, edit:false` 表达（替代 deny 列表），multimodal-looker 用 `readImage:true` 等开关表达 allowlist；
- 委派行只保留 `provider/toolName/agentPreset/agentOptions/maxDepth`；
- `agentPreset` 省略时子 agent 会**继承父 preset**（即连 10 个委派工具一起继承），F1 加固会失效，因此每行必须显式给 preset。

**新增的工程约束（实测）**：

- **（R2 更正）** standing preset 的 `tool-subagent` 引用校验**延迟到 candidate Agent 的 scoped install**；`readDocument` 只查定义存在、不查目标健康，`apply()` 不是引用有效性的完成点。注册顺序（叶子→atlas→concerto）只保证定义可见，是确定性编排而非 API 前提。
- **（R2 更正）** `readDocument` 不检查 `broken`，`broken=absent` 也不能证明引用有效；应在 **Host 外、loader settle 后**用 `agentPresets.resolve(id)` 逐引用检查，并加 absent-id/broken-target 负例。
- preset 列表没有 hidden 字段，10 个内部子 preset 会出现在 Web preset 选择器里（UX 取舍，需要决策或换命名/描述）。

### Phase 3 — Hook 移植 ⚠️ P1（静默退化，最危险）

1. **身份面断裂（静默）**：3 个 hook 用 `subagent/descriptor.data.persona` 识别 roster 子 agent：
   - `omo-hooks/src/hooks/prometheus-md-only.ts`（`readDescriptorIdentity`，:497–:560）
   - `omo-hooks/src/hooks/ulw-execute/identity.ts`（atlas 识别）
   - `omo-hooks/src/hooks/keyword-detector/filters.ts`（席位识别/子会话过滤）

   0.2.1 的新 children descriptor **不再写 persona**，三者会读到 `found:true, persona:undefined` 并永久缓存 → prometheus md-only 闸、ulw-execute 注入、keyword 过滤都会**静默不再生效**。**（R2 更正）** 身份面不能直接用 `header.agentPreset`：0.2.0 旧 child 的 header 是父 `concerto`，席位在 descriptor。正确顺序 = 先判 child（`origin=subagent`/descriptor）→ effective `agentPreset` 投影 → 已知 child preset id → legacy descriptor persona；顶层会话选择内部 preset 不是 child。
2. **background-notification**：它只观察 `ctx.jobs`。0.2.1 中 subagent 不再是 Job → 该 hook 对委派完全失效；子 agent 的完成通知改由 subagent manager 原生投递（`delivery:'parent'`）。按 DSH-native-first，应考虑**退役该 hook 的 subagent 分支**或只保留 bash job 面，而不是硬移植。
3. **task-resume-info**：结构化值 `kind` 变成 `activation`，但文本仍是 `started subagent <id>`，所以会走文本回退继续工作；副作用是“前台控制组”不存在了，所有委派都会得到 tip，且与 **parent 委派工具 description 中的 `send_message` 指引**可能重复，需复核是否保留。`withContinuableReturnGuidance` 是 child→parent 的完成通知，接收者/用途不同，**不能**作为 parent tip 的重复判据（R4-M-1）。
4. **empty-task-response-detector**：委派结果不再是子输出 → 对委派恒不触发（无危害，语义变化）。
5. **stop-continuation-guard**：`ctx.jobs.list/kill/events.subscribe` 形状未变，**仍可用**；但新增 `job/registered`/`job/settled` 会进入会话日志，fixture/计数类断言要复核。**（R2 更正）** 其 Team 分支直接调 `drainContinuableChildren`，`omo-hooks/src/index.ts` 还以该方法存在作为 subagents face 准入；0.2.1 下会在 interrupt 前降级，必须纳入双通道迁移。
6. **目录读法**：`directory-readme-injector`、**`ulw-execute.ts`**（真正的 `readSessionCwd` 读取点；`ulw-execute/context-builder.ts` 只接收目录参数）、`prometheus-md-only` 仍用 `session.header.cwd`，在 `working_directory({cd})` 之后会读到旧目录；应改为 `ctx.workingDirectory.ensure(agent, signal)`，并处理 `ulw-execute.ts` 的 dispose 缓存键语义。

### Phase 4 — Slash commands & skills ⚠️ 部分

- `ctx.commands.register` / `ctx.skills.register` **签名未变**，`tool-skill` 仅新增 workingDirectory 注入（base 已全局挂载）。
- `/ulw-execute` 的 atlas 注入依赖 Phase 3 的身份面 → 静默失效。
- `remove-ai-slops` 模板仍写着 `run_in_background=true`（`omo-commands/src/templates/remove-ai-slops.ts:109`），模型照此调用会被新 schema 拒绝/忽略。
- `atlas-persona.md:72-73` 的 “background vs foreground” 指令不再成立（0.2.1 只有后台激活）。
- 其余命令（handoff、hyperplan、stop-continuation、ulw-plan 等）**命令注册层**无 API 依赖；但 hyperplan/ultrawork 等 skill 文本仍可能教旧 API（见 H-7/R3-H-2），不能以“命令基本安全”代替 skill 文本核验。

### Phase 4.5 — 0.2.x 适配 ⚠️ 机制存活、内容失效

- **存活**：`agentPresets.register(definition): Promise<disposer>` 契约未变；`PresetDefinition` 未变；`ctx.jobs` 的 `start/list/kill/wait/events.subscribe`、`JobSpec`/`JobView`/`settled.awaited` 未变；Session 格式仍 v4；declarative `@deepseek-ai/dsh-agent-preset` 安装器面仍在。
- **失效**：它交付的 preset 内容（persona/toolFilter/backgroundMode/`{{cwd}}`）在 0.2.1 上挂载失败；`ctx.subagents.startContinuable` 相关证据脚本（`prove-route-logging.mjs:332`）失效。
- 迁移顺序仍可沿用 4.5 的“先 jobs、再 preset、再日志、最后 pin”，但这次主体是 **Phase 2 的组成模型 + Phase 5 的 team 通道**，而不是 jobs。

### Phase 5 — Team Mode ❌ P0

`patches/omo-dsh/omo-team`：

- `team-create.ts:292` 调 `startContinuable`、`:311-312` 传 `persona`/`toolFilter`、`:329` 调 `drainContinuableChildren`；`team-delete.ts:242` 同样 → 0.2.1 上为 `TypeError`（方法不存在）或参数被忽略。
- 席位三件套（`roster-seats.ts:50-54`）必须改为 **席位 preset id + agentOptions**。
- 需要新决策：`startActivation` 的 `delivery: 'parent' | 'caller'` 选哪个——`parent` 会给 lead 原生完成通知（可能与团队自己的 relay/公告重复）；`caller` 则需要团队自己 await `activation.result` 并负责唤醒/公告。`waitForChildren()` 是新增的可用面。
- `interrupt`/`sendMessage` 签名未变，`sessionQuery.observeSession` 未变；成员冷恢复/`send_message` 仍成立（activation note 明确 cold resume 走普通会话）。
- 结论：Phase 5 的**设计结论（D18：自建 team state machine，不用实验 team 四件套）仍成立**，但其运行时接线要整体重做；`phase5-plan` 中“startContinuable 三件套逐格”的 T5 前提已废。

### Phase 6 — MCPs & editing ✅ 基本安全，3 个 watch

- **编辑面 (E-A)**：`dsh-tool-fs` edit 仍在，新增 `presentationMeta` 的 `path` 字段与 per-tool 开关；`read_image` 仍条件注册。Phase 6 的 A/B 结论不受影响，且新开关让“只读席位”表达更原生。
- **LSP (L-B)**：`dsh-mcp-client` 仅修了 resources 能力探测；安装树里 **依旧没有任何 `dsh-lsp*`**（实测 0.2.1-rc.5 仍 absent）→ **D20 仍成立**。但源码 monorepo 的 `packages/lsp/{lsp,lsp-stdio,tool-lsp}` 一直在，未来若随 bundle 发行，应触发 D20 复审。
- **ast-grep (G-A)**：provision hook 走 `session/created` + bash，事件与工具仍在；但 bash 现在经 workingDirectory 解析目录，且 bash 参数顺序变为 `description` 先于 `command`（schema 顺序），相关断言/模板需同步。
- **web**：`dsh-tool-web` 未变，默认仍是 Messages search + 本地 fetch；新增的 DeepSeek 直连 Search/Fetch 是**显式开关**（默认 off）。Messages 路径新增 `thinking:{type:'disabled'}`，e2e 的 mock 只断言 `toolTypes/query/max_uses`，**不会被这条新增字段打破**。
- **working-directory**：`tool-fs`/`tool-bash`/`tool-skill` 都改为注入该服务；base bundle 已全局挂载，sandbox profile 不受影响。但本地 subagent 在缺少该服务时会**显式抛错**，所有 sandbox 必须确认 base 组合在位。

---

## 5. 跨切面的测试/证据影响（Phase 1–6 的“完成”证据本身）

| 面 | 影响 | 量级 |
|---|---|---|
| e2e `run_in_background` | 参数被删除；调用/夹具需改为激活语义 | `tests/e2e/drive.mjs` 55 处；`smoke-real.mjs` 3；`prove-explore-maxdepth.mjs` 3 |
| e2e 身份断言 | `subagent/descriptor` persona 断言需改为 `header.agentPreset`/`agent-preset/selected` | drive.mjs 54 处、prove-route-logging 12 处、doctor-lite 2 处、verify-concerto-static 3 处 |
| 静态门 c10 / doctor-lite roster 契约 | 现断言 `toolFilter/deny/persona`；需改为“子 preset 组成 + Host global 层 + restriction + 真实 child 请求 schema”（不能只断言“委派工具物理缺席”） | `verify-concerto-static.mjs`、`doctor-lite.mjs:863-950`、`tests/omo-agents/roster-composition.test.ts` |
| `prove-route-logging` | `startContinuable` 调用改为 `startActivation`；descriptor 的 `agentProvider/agentModel` 仍在，路由证据可保留 | 1 处 API + 12 处 descriptor 断言 |
| `prove-team-runtime` / team e2e | 通道与席位模型重做 | Phase 5 全部 e2e 场景 |
| 日志新事件 | `job/registered`、`job/settled`、`working-directory/change`、`prompt/origin`（新）会出现在真实日志；现有解析器按 type 过滤，通常容忍，但计数/顺序断言需复核 | 中 |
| 模型路由 | descriptor 仍记 `agentProvider/agentModel`；official 路由 catalog 由远端列表驱动（mock baseURL 下不触网），但 pi-ai/deepseek adapter 的流式与请求序列化改动较大，e2e mock 兼容性需实跑确认 | 中 |
| installer | `dsh plugin --profile X add` 已是新顺序，无碍；版本门需加上界 | 1 处 |

---

## 6. 运营时间线风险（比迁移本身更急）

1. **现在**：用户 `npm i -g @deepseek-ai/dsh` 得到 0.2.1-rc.5；`install-concerto.sh` 只检查 `>= 0.2`（`scripts/install-concerto.sh:74-80`）→ 安装成功但 preset 在 0.2.1 上不可用。
2. **README 已承认的临时态**：`v0.2` 别名仍指向 cutover 前的安装器（写 `.agent-presets/`，对 0.2.x 是 silent no-op）。一旦按计划把 `v0.2` 移到新安装器（v0.2.2），用户拿到的就是“0.2.1 上坏掉”的 declarative preset。
3. **compat 台账缺口**：`.omo/compat.yaml` 目前没有 0.2.1 的任何 `untested` 行；周度 sentinel 尚未登记。按 `release-process §2a` 应补 `0.2.1-rc.5`（以及可选的 `0.2.2-alpha.2`）行。
4. **D7/D17 语义**：0.2.0→0.2.1 在 semver 上是 patch，但上游在 rc 线里放了破坏性 API；本项目仍应把它当“deliberate bump”，只在完整 L1+L2 证据绿后翻 pin。

---

## 7. 建议行动

### 立即（0.5–1 天，不做迁移也要做）

1. `.omo/compat.yaml` 增加 `0.2.1-rc.5` 的 `untested` 行（并渲染矩阵）。
2. `install-concerto.sh` 增加“已测试上界”断言（当前 pin 0.2.0-rc.2；可做成 `TESTED_MAX` 变量 + 明确警告/拒绝），并同步 `check-docs-consistency`。
3. README/install 文档把“dsh 版本兼容窗口”写清楚；**暂缓移动 `v0.2` 别名**。
4. 新建本文档（沿用 0.2.0 review 的结构），把本文的 P0/P1 与证据固化。

### 迁移阶段（建议新开 **Phase 6.5 — DSH 0.2.2 运行时适配**；按实际发生顺序插在已完成 Phase 6 与 Phase 7 之间，roadmap 已按此编号。R-redirect 后原"Phase 6.5 — DSH 0.2.1"改名，目标 tag 为 `dsh-v0.2.2-rc.1`）

| WP | 内容 | 估算 |
|---|---|---|
| WP-A | **仅新形**去掉 `{{cwd}}` suffix（legacy 保留到 T12b）；`header.cwd` 消费点迁到 `ctx.workingDirectory.ensure`；清理 `mode: both`（本项目未用，顺带体检） | 0.5–1 d |
| WP-B | **子 preset 拆分**：10 个 child preset（persona + 工具开关/缺省组成），atlas 保留委派行；`roster.ts` 增 `presetId`；注册顺序叶子→atlas→concerto；持有全部 disposer；断言 11 个 preset 均 `broken=absent`；Host 外 post-boot `resolve` 逐引用；插件线 per-child restriction（1+1 具名边界）；**0.2.2-rc.1 增量：child preset `tool-fs` 显式 `applyPatch:false` 并把 `apply_patch` 加入 deny/boundary** | 5–7 d |
| WP-C | 身份面迁移：`prometheus-md-only` / `ulw-execute/identity` / `keyword filters` 改用 child 判定→effective preset→已知 child id→legacy；替换对应单测与 e2e 断言 | 1–2 d |
| WP-D | 委派模型适配：e2e 55 处 `run_in_background`、AC-6a/6b、explore/parade；`background-notification` 退役或仅保留 bash；`task-resume`/`empty-task` 复核；atlas/sisyphus persona 文案；remove-ai-slops 模板 | 2–4 d |
| WP-E | Team Mode：`startActivation` + `delivery` 决策、`drainChildren`、席位→preset、完成通知去重；重跑 team e2e / prove-team-runtime | 2–3 d |
| WP-F | 门与 pin：doctor-lite 增加"removed-key apply 拒绝"检查 + 静态 absent-id；c10/roster 契约改写；post-boot probe；`bump-dsh.sh 0.2.2-rc.1`；同一 HEAD 双运行时 L1（0.2.0/0.2.2-rc.1），L2 仅目标 0.2.2-rc.1；tested 行；Q-16 覆盖 0.2.2 六条 delta | 3.5–5 d |

> 本表只列评审建议的分组，不是实施计划的完整 WP 表；历史 rc.1 估算为 19.5–28.5 人日，rc.2 当前计划以 `docs/plans/phase6.5-dev/phase6.5-plan.md` §7 为准（**21.5–31 人日**）。

### 需要拍板的决策

1. **子组成形态**：10 个独立 child preset（推荐）vs 运行时按类别动态 `register`；是否用 `!!js`/共享模块避免复制 10 份基础工具行。
2. **是否采纳 DSH 原生完成通知/return guidance**，退役 OMO 的 `background-notification` 与 `task-resume-info`（符合原则一）。
3. **Team 的 delivery 语义**：`parent` 原生通知 + 自建 relay 是否接受重复，还是 `caller` 自行收集并公告。
4. **内部 child preset 暴露在 Web preset 选择器**的接受度（当前 API 无 hidden 字段）。
5. **安装器版本策略**：拒绝 > 已测试上界，还是只警告。

---

## 8. 复现命令 / 证据位置

```bash
# 版本
dsh --version                     # 0.2.0-rc.2
npm view @deepseek-ai/dsh dist-tags version time --json

# 上游（本地 clone 已 fetch tags；HEAD 仍是 rc.2）
git -C ~/GithubRepo/deepseek-harness log -1 --format='%H %ci'
git -C ~/GithubRepo/deepseek-harness diff --stat dsh-v0.2.0-rc.2 dsh-v0.2.1-rc.5

# 建议为迁移开一个 worktree，避免污染只读 clone
git -C ~/GithubRepo/deepseek-harness worktree add ../dsh-0.2.1 dsh-v0.2.1-rc.5

# 行为实测（临时安装树 /tmp/dsh021）
node --input-type=module -e "import * as t from '@deepseek-ai/dsh-tool-subagent'; await t.apply({}, {provider:'spawn', persona:'x'})"
# → tool-subagent: persona is no longer supported …
ls /tmp/dsh021/node_modules/@deepseek-ai | grep -i lsp   # 空：D20 前提仍成立
```

关键源码/文档证据：

- `deepseek-harness@dsh-v0.2.1-rc.5`：`packages/subagent/tool-subagent/src/index.ts:146-152`（persona/toolFilter 拒绝）、`packages/subagent/subagent/src/index.ts:255`（startActivation）、`packages/core/agent-loop/src/index.ts`（`cwd` 变量删除）、`docs/upgrade-guide/v0.2.1-alpha.1/{subagent-activations,subagent-preset-composition,working-directory}/guide.md`。
- 本项目：`patches/omo-dsh/omo-agents/concerto/agent.cordis.yml:133,356-497`；`patches/omo-dsh/omo-agents-current/preset/agent.cordis.yml:95,197-282`；`patches/omo-dsh/omo-team/src/tools/team-create.ts:292-330`、`team-delete.ts:242`；`scripts/install-concerto.sh:65-80`；`tests/e2e/drive.mjs`（55 处 `run_in_background`、54 处 persona/descriptor）。
