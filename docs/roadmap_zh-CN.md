# oh-my-opendsh ROADMAP

> 中文翻译；主文档（英文）见 [Roadmap (English)](./roadmap.md)。
>
> 2026-09-11 与决策 **D14**（OMO 基线冻结）同时采纳。本 ROADMAP 指导**冻结 OMO v4.19.4 基线下**的开发方向；它把 D14 落到操作层面，凡与 MVP PRD §6 的 follow-up 拆分冲突处，以本文为准。

## 1. 使命（不变）

把 OMO 的 harness 能力体系接到 DSH 框架上，让**"不赌单一模型"成为 DSH 上的默认工作方式**——编排优先（协奏姿态），合适的模型做合适的事。

本使命是向 DSH 的**一次性语义移植**，不是对 OMO 发布流的持续依赖。这正是 D14 形式化、本 ROADMAP 执行的前提。

## 2. 上游版本政策（D14 操作化）

| 规则 | 内容 |
|---|---|
| 冻结基线 | OMO 语义与代码基线 = **v4.19.4**（v4 线最后一个 release，2026-08-01）。所有已验证知识（persona、hook 映射、协奏设计）保持锚定 |
| 不追 beta | v5.0 beta 线（33 天 53 个 tag）**不予跟踪**。不为 OMO 增设每周哨兵（现有 `compat-probe` 哨兵**只盯 DSH**，不变） |
| 代码引进 = git vendor | 19 个 core 包全是 `private: true`，从未上 npm（可行性报告 §16.2）。任何阶段需要 OMO 源码时，**从 git tag vendor**：届时若 v5.0.0 正式版已发布则用它，否则用 v4.19.4——目标核心包在两版间几乎相同，选择低赌注 |
| 定向搬运 | 凡有具体需求的上游修复/能力，可随时从新 tag 按文件 cherry-pick（带署名）——是定点搬运，不是版本升级 |
| 认知惯例 | 在本项目每个 release 节点（`scripts/release.sh` 运行时）读一次上游 CHANGELOG；凡推翻 §16 勘误假设者记入 `docs/decisions.md` |
| 命名锚点 | 用 v5 名字：`plan-consultant` / `plan-reviewer`、`/ulw-execute`；**codegraph 排除**（上游已删）；memory / DAG / model-profiles = "DSH 原生优先"的候选能力域 |

## 3. 不可协商约束

每个阶段都受 README 两条原则（DSH 原生优先；尊重 OMO 设计与 License）外加以下 License 护栏约束，三者同等效力：

1. **每个 vendor 文件的 SUL-1.0 合规**：`LICENSES/oh-my-openagent.LICENSE.md` 原文随包；每个 vendor 文件/目录在 `THIRD_PARTY_NOTICES.md` 逐一署名；框架保持 MIT OR SUL-1.0 双许可。
2. **非商业**（D8）：不销售、不做商业服务/SaaS。
3. **不给 OMO 提 PR**（D5）；永不移除署名。
4. `scripts/verify-licenses.sh` 必须常绿；上游 License 变更触发 fail 时**不得绕过**（README 原则边界）。
5. 移植语义优先取自 OMO 的 **harness-neutral core 层**（team-core / delegate-core / hashline-core / rules-engine / …），而非其 opencode 适配层（v5 勘误，可行性报告 §16.2）。

## 4. 阶段

### Phase 0 —— 协奏 MVP 骨架 ✅（2026-09-10 结项，v0.2 线）

已交付：`concerto` 运行模式（持久 preset）、omo-sisyphus 指挥人格 + omo-explore 子代理绑定、双模型路由（deepseek-official + pi-ai）、Hard-Blocks 注入 listener、doctor-lite + mock e2e、发布流程（D13）。踩坑 P-1～P-21 记录于 `docs/mvp-pitfalls.md`。

### Phase 1 —— core 源码 vendor 验证（修正后的 O1）✅（2026-09-11 结项）

已交付：`hashline-core`（`@oh-my-opencode/hashline-core` @ v4.19.4，commit `b072d279…`）vendor 进 `patches/omo-dsh/vendor/`，并接入 pnpm workspace 与 vitest（6 文件 78 测试绿）；`THIRD_PARTY_NOTICES.md` **逐文件**署名 29 行（D15）；`verify-licenses` 常绿（D15 补 `license` 字段 + D16 名称门扩展，`checked` 51→52）；`docs/plans/phase1-dev/vendoring-playbook.md` 实录稿。**已 vendor、未消费**（preset 尚未接线）。

- **目标**：在最小有用面上端到端打通 git-vendor 引进路径。
- **范围**：选一个 core 包（候选：`hashline-core`——自包含、无 harness 依赖），从选定 tag vendor 进 `patches/omo-dsh/vendor/`；在本项目工具链下构建 + 单测全绿；署名与 License 条目落地。
- **退出标准**：(a) vendor 包能构建、其测试在本项目 CI 里跑通；(b) `verify-licenses` 绿；(c) `THIRD_PARTY_NOTICES.md` 列出该 vendor 包；(d) 一份简短的 "vendoring playbook" 记录操作要点（怎么复制、需要什么 shim），让后续阶段低成本重复。
- **不在范围**：preset 尚未消费 vendor 代码（由需要它的阶段接入）。

### Phase 2 —— agent 花名册扩展（1+1 → 完整团队）

- **目标**：协奏从 sisyphus+explore 扩到 OMO 完整名册，落在 DSH agent preset 上、每 agent 独立 `{provider, model}` 路由。
- **范围**：hephaestus、oracle、librarian、**plan-consultant**（metis）、**plan-reviewer**（momus）、atlas、multimodal-looker、sisyphus-junior、prometheus；persona 文本取自冻结基线的 prompt（按 §16 用 v5 角色名）；工具限制镜像 OMO 语义（如 plan-reviewer 只读）；agent 间的委派绑定。
- **关键约束**：模型链留在配置而非硬编码；DeepSeek 系路由优先（R1 分期策略）。
- **退出标准**：每个 agent 可经指挥调用、其路由在会话日志可观测（AC-5 模式推广）；名册快照测试常绿。

### Phase 3 —— hook listener 移植

- **目标**：经 listener 翻译模式（MVP 已验证为 V3）把 OMO 的 hook 语义移植到 DSH 事件。
- **范围**：按 §1.2 映射表移植约 30 个 hook 模块，去掉 `codegraph-bootstrap`（已死），`start-work` 内容按其 v5 名 `ulw-execute` 读取；优先级：文件护栏（write-existing-file-guard、bash-file-read-guard）→ todo/goal 执行器 → compaction 辅助 → 会话通知 → 其余。
- **关键约束**：凡 DSH 原生覆盖的 hook（`ctx.goals`、`ctx.compaction`、`ctx.todo`），直接用 DSH——不翻译 OMO 实现（README 原则一）。
- **退出标准**：每个移植的 hook 有 mock-LLM e2e 展示 DSH 事件 → OMO 语义效果；一份 hook 覆盖清单文档跟踪"已移植/跳过（含理由）"。

### Phase 4 —— slash 命令与 skills

- **目标**：OMO 命令面落到 DSH `ctx.commands`：ultrawork 关键词模式、`/ulw-execute`、`/ulw-plan`、`/goal`（已由 `dsh-goal` 原生覆盖）、`/hyperplan`、stop-continuation、handoff、remove-ai-slops。
- **范围**：命令注册 + shared-skills 内容（17 个 skill，裸名——无 `shared/` 前缀，按 §16）。
- **退出标准**：每条命令在脚本化场景中驱动预期 agent 行为；skill 加载原样复用 `dsh-skill`。

### Phase 4.5 —— DSH 0.2.x 运行时适配

> 2026-10-02 插入，位于 Team Mode 之前。刻意编号 4.5：给 Phase 5–7 重排号会让每一处既有引用（README 状态、计划目录、README 的 R-8 注记——`docs/plans/phase2-dev/phase2-plan.md` §6）无谓翻动，语义收益为零。范围与证据见 [`dsh-0.2.0-rc.2-review_zh-CN.md`](./dsh-0.2.0-rc.2-review_zh-CN.md)（静态源码实证；尚未跑运行时门）。

- **目标**：让 overlay——协奏 preset、hooks、commands——在已发布的 dsh 0.2.x 线上（按 `0.2.0-rc.2` 复核）完整可用、全门转绿，然后翻 D7 pin。~~本阶段结项前，CI pin 保持 `0.1.5-rc.1`，0.2.x 是矩阵里已登记的 `untested` 行，不是受支持的运行时。~~ **已于 2026-10-06 结项**：pin 随 D17 切换（P4.5-T12b，提交 `2323658`；CI run 37476903377——8/8 门全绿）翻到 `0.2.0-rc.2`，矩阵行已在 T13 从 `untested` 迁入 `tested`；同一裁决放弃 0.1.x 兼容性——「结项前」的条件已满足，本句不再描述现在。
- **为何是现在**：上游交付的三次重写正中本项目的承重层，且**三者全部静默失效**——其中两次打断**运行时**：agent-preset 重架构删掉了 `syncConcertoPreset` 所物化的 `$DSH_HOME/.agent-presets/` 文件发现（协奏模式干脆不注册——已发布的 curl 安装器写的静态 preset 也落在同一条被删路径上），`ctx.jobs` 重写让三个 jobs 触点无一抛出地失效；第三次打断**测试基础设施**：会话日志格式 v4 重构了 e2e 驱动伪造与解析的 `tool/result` 信封。Team Mode（Phase 5）直接建在 `ctx.jobs` + `ctx.subagents` 之上，所以先适配不是可选的排序偏好，而是依赖关系。
- **范围**（按复核推导的强制顺序——先修功能所站立的面，再修功能，pin 最后）：
  1. **`ctx.jobs` 适配**（小、孤立）：`background-notification.ts` → `jobs.events.subscribe({owners:'scope'})` 并以 `settled.awaited` 去重；`stop-continuation-guard.ts` → `SessionId` caller + `JobView.owner`；`ulw-execute/live-state.ts` → 新 `JobSpec`（`owner?: SessionId`、`run(job: JobHandle)`、`result`）。
  2. **协奏 preset 注册**（核心功能）：sentinel 渲染管线保留，写文件出口替换为 `ctx.agentPresets.register({id:'concerto', …, plugins})`——并**持有返回的 disposer** 以供 HMR/卸载；roster 词汇去掉 `trust`；探针与 e2e 断言改指 registry roster 与已组合 agent 树。
  3. **安装器交付线**（已发布的那条）：`scripts/install-concerto.sh` 把静态 1+1 preset 写进同一条被删的发现路径，而 `agentPresets.register()` 承载不了 curl 拉取的静态产物（进程内、disposer 持有）。该线改写为**声明式**路径——在 profile 自己的 `cordis.patch.yml`（或某个 bundle 层）写一行 `@deepseek-ai/dsh-agent-preset`（`PresetDefinition`），由安装器落笔——或刻意重定范围并记录理由（复核 §2.4）。
  4. **会话日志 v4 观测通道**：沙箱 profile 维持 `compression: none`（本即是设计）；驱动伪造条目与日志解析器迁到 v4 `tool/result` 形状（`role:'tool'` + 顶层 `toolCallId`/`isError`）。
  5. **延后对齐项**：`source:{kind:'plugin'}` → 声明式专属 source kind（插件源码内 13 处——10 处代码、3 处注释，无运行时过滤器需迁移；已废弃惯用法，非活断裂）。
  6. **pin 机器，刻意最后**：ci.yml `DSH_VERSION` + `--before` 截止（走 `scripts/bump-dsh.sh`）、doctor-lite 的 D7 semver 断言、兼容矩阵行——仅在下面这条证据链于 0.2.x 全绿之后。
- **退出标准**：(a) L1 全链在 pin 的 0.2.x 运行时上转绿——单测、doctor-lite（含名册语义闸）、`verify-concerto-static`、`check-docs-consistency`、e2e 驱动、`run-proofs.sh`；(b) L2 真机验证在 0.2.x 重跑并产新证据文件，0.2.x 矩阵行以 `tested` 登记；(c) roster 重新出现 `concerto`，且一次脚本化委派往返真实落在它上面；(d) `/stop-continuation` 级联 e2e 证明 job 确实被取消（静默跳过的金丝雀）；(e) 安装器线的 0.2.x 状态有了结——全新安装能注册出 `concerto`，或该线被重定范围并记录理由；(f) D7 pin 的翻转与绿色证据同一次变更交付。
- **明确不在范围**：新的 OMO 能力移植（Phase 5–7 的事）；采用超出适配所需的 0.2.x *新特性*（每个候选日后单独过"DSH 原生优先"检查）；任何 OMO 侧变动（D14 不动）。
- **观察**：0.2.0 是 rc 线——适配以执行时当前的 0.2.x rc 为 pin，复核报告的 tag 级引用对它的再验证列为第一阶段任务。

### Phase 5 —— Team Mode（v5 模型，DSH 原生）

- **目标**：DSH 上的并行多 agent 协作——**当前会话即 lead**，成员 = category worker（按 category 模型/技能开新 subagent 会话）与用户自定义 agent；mailbox 式协调。
- **设计依据**：v5 team-mode 模型（可行性报告 §16.2）——**不是** v4 的声明式 lead 模型；v5 模型与 `ctx.subagents` + `ctx.jobs` 一一对应。**Phase 4.5 结项后的锚点（2026-10-08）**：运行时已是 0.2.x 单运行时（D17——无双模探针、无 0.1.5 证据腿，0.1.x 死路径已在 T13 删毕）；消费的 `ctx.jobs` 形状是 0.2.x 重写后的——`JobSpec{owner?: SessionId, run(job)}`、`jobs.events.subscribe({owners})` + `settled.awaited`、`JobView.owner`——不是旧资料引用的重写前 API（`onJobDone`、`ownerSession`、`caller: Agent`）。v5 调查的定向搬运清单——成员复活 TTL、fallback-wake（#5317）、member-task 关联——**须先对照原生 continuable-subagent 面重筛**（`SubagentInbox` 的 queue/steer 投递 + `sendWaking`、durable 子会话 cold resume 与 residency epoch、`dsh-tool-subagent-control` 的 `send_message`/`interrupt_agent` 工具，架在 `ctx.subagents.sendMessage()/interrupt()` 上）：计划期裁定（P5-T1 终态化）= fallback-wake、成员复活、**以及** member-task 关联均大概率原生覆盖，清单预计收窄到关停握手级语义加 team 级状态。**Phase 5 T1 fork 裁定后的锚点（2026-10-09，D18）**：v5 模型的落地形态 = **omo-team 在 `startContinuable` + 原生 inbox/sendMessage 上自建 team 状态机**（team-core harness-neutral 子集 vendor）；DSH 0.2.x 自带的 experimental team 四包**不采用**——钉测实证其 `spawnTeammate` 通道结构性无法携带名册路由三件套（`agentOptions`/`persona`/`toolFilter`），而「成员 = category worker（按 category 模型/技能）」要求逐成员路由（验收不变量，两形态不可让渡）。搬运清单重筛终态：fallback-wake（#5317）病灶形态在原生投递面结构性不存在（原生覆盖）；成员复活 TTL 随 vendored state-store + 原生 settlement 组合成立；member-task 关联随 vendored tasklist 成立；残余 = 关停握手级语义（语义移植）+ team 级状态机（vendor + 自建）。
- **关键约束（0.2.x 新增）**：注入成员会话的 team 协调消息是**新的消息生产者**——会话日志 v4 准入对 `kind:'plugin'` 抛 `SessionFormatError`（P4.5-T9 已迁移全部既有生产者），team 的每个生产者必须第一天就声明专属 source kind。
- **可视化**：D4——web ChatNode via `ConversationNodeDefinition`；**不用外部 tmux**。
- **退出标准**：一个 3 成员团队（lead + 2 个 category worker）在脚本化并行任务中完成协作，消息交换在 web UI 可见；嵌套 `team_create` 被拒；拆除后无孤儿会话。
- **观察**：上游 mass-ulw DAG 拓扑为 senpi 独占且与 `dsh-workflow` 重叠；只有当具体需求挺过"DSH 原生优先"检查时才重议。

### Phase 6 —— MCP 与编辑 ✅（2026-10-26 结项）

- **目标**：LSP（**经 dsh 自带 `@deepseek-ai/dsh-mcp-client` 挂载 vendored `lsp-core` 引擎**——`dsh-lsp` 经 P6-T1/T4 实测在安装树不存在，原生优先检查留痕；fork L = (L-B)，D20）、ast-grep（上游的活方向 = MCP 形态 selective lift 的**可选性**——P6-T1 F-2 实测在册：v4.19.4 冻结基线内 `packages/` 下无 ast-grep MCP 包，故该形态是**可选而非必须**；**已裁 = (G-A) 语义移植钩 + provisioning 层，D21**；(G-B)（MCP 面叠加）记「未来考虑」差异条目，举证责任在叠加面）、web 搜索/抓取（DSH 内建），以及编辑模型决策：hashline（`hashline-core`，Phase 1 已 vendor）vs DSH 编辑面——按原则一以 A/B 证据记录裁定（**已裁 = (E-A) 原生面，D19**；`str-replace-editor` 经 P6-T1 实测在树未挂载，比对基线 = 实际挂载的 `dsh-tool-fs` edit）。
- **明确排除**：codegraph（上游已删，§16.2）。
- **退出标准**：每个入选能力在脚本化场景中被 agent 真实使用。

### Phase 6.5 —— DSH 0.2.2-rc.2 运行时适配（subagent 组成重写）✅（2026-12-14 合并，PR #24）

> 2026-11-01 插入，位于 Phase 6 结项（2026-10-26）之后、Phase 7 之前。刻意编号 6.5：给周边阶段重排号会让每一处既有引用无谓翻动，语义收益为零。**2026-11-12 业主把 pin 重定到 `0.2.2-rc.2`**（上游 tag `dsh-v0.2.2-rc.2` = commit `ddac96760b6edf8fa0fe17cbdcf0b512f4c12b2c`；`0.2.1-rc.5` 复核与 2026-11-02 的 `0.2.2-rc.1` target 保留为历史证据）。npm 的 `latest` 仍为 `0.2.2-rc.1`，`0.2.2-rc.2` 走 `next`。范围与证据见 [`dsh-0.2.2-rc.2-review_zh-CN.md`](./dsh-0.2.2-rc.2-review_zh-CN.md)（静态复核 + 安装树行为探针；含 2026-11-12 R2-redirect）与实施计划 [`docs/plans/phase6.5-dev/`](./plans/phase6.5-dev/)。**历史（翻转前）：本阶段结项前 CI pin 保持 `0.2.0-rc.2`、`0.2.2-rc.2` 只作 `untested` 矩阵行。该前置条件已满足——T12b 激活翻转把 CI pin `0.2.2-rc.2` 与 `tested` 行同批落地；自 DP-1'（ARB-4 D1-A，2026-12-10）起 `0.2.2-rc.2` 也是安装器唯一受支持的精确版本，`0.2.0-rc.2` 行已按 broken/dropped 历史口径迁入矩阵注记。**

- **目标**：让 Phase 2–6 的既有面——协奏 preset、名册、hooks、commands、Team Mode 与 Phase 6 四腿——在 dsh `0.2.2-rc.2` 上重新完整可用、全门转绿，然后在同一变更里按 D7 翻 pin。这是**适配阶段，不是能力阶段**：Phase 2–6 的语义与 D18–D21 结论全部保留，只换承载方式。
- **为何是现在**：npm `latest` 仍为 `0.2.2-rc.1`，但 `next` 已是 `0.2.2-rc.2`（2026-11-12 registry 实测），而本项目仍 pin `0.2.0-rc.2`。0.2.1 线重写了 subagent 委派模型（`startContinuable`/`start` 删除，所有委派改为受管 activation，前台/Job 委派消失），把子 agent 的 persona/工具组成移入逐子 Agent Preset（`dsh-tool-subagent` 直接拒绝 `persona`/`toolFilter`），并删除了协奏 persona 后缀仍在使用的 `{{cwd}}` 提示变量。0.2.2 又在 0.2.1-rc.5 基础上加了六条增量：`fs-observation-policy` 默认关闭、`tool-fs` 新增默认开的无条件 `apply_patch`、Loader entry tree 改 `commit(change)`、LLM 辅助 purpose 改声明合并、pi-ai 新增 `maxRequestImages` 图片 offload、projection frame 改多键 `changes`。两个仍是硬 P0（preset 挂不上，或首轮 prompt 组装不了），三个是静默 P1（descriptor persona 身份、subagent Job 通知、前台委派结果）。rc.2 tag 又进一步收紧了 subagent 面：`startActivation` 删除嵌套 `request`，activation 与委派结果暴露必需 `name`，`send_message`/`interrupt_agent` 改用 `agent`，`list_agents` 行结构改变并新增 `wait_agent`，`drainChildren`/`listChildren`/`list` 删除，`dispose()` 只释放精确 activation，base 挂载原生 Agent Teams 工具，`subagent/catalog` 写 v3。今天安装 DSH 的新用户拿到的就是本项目跑不动的运行时，而安装器的版本门没有已测试上界。
- **范围**（强制顺序——先守卫、再解阻、再修静默面）：
  1. **先守卫**：登记 `0.2.2-rc.2` 的 `untested` 行（主行；`0.2.1-rc.5`、`0.2.2-rc.1` 与 `0.2.2-alpha.3` 作辅助行）；给 `scripts/install-concerto.sh` 加已测试上界；在本阶段结项前冻结 `v0.2` 别名（OMO 项目自身的 v0.2.2 发版仍按 D13 排期）；建立 tag 固定的 `dsh-v0.2.2-rc.2` worktree 与一次性安装树供钉测。
  2. **P0 解阻**：**只在新形（0.2.1+）**删除协奏与 1+1 静态 preset 的 `{{cwd}}` persona 后缀（改由 required working-directory runtime context 提供）；0.2.0 旧形保留该后缀到 T12b（删除它是真实的 legacy prompt 变化）。把 `session.header.cwd` 消费点迁到 `ctx.workingDirectory.ensure()`，并保留“未解析 `{{cwd}}` 仍抛错”的负向金丝雀。
  3. **子组成**：由 `roster.ts` 单一来源为每个席位生成一个 child Agent Preset（persona + 按类工具组成；read-only/worker 不挂委派行，atlas 保留，multimodal-looker 只保留 `read`/`read_image`；0.2.2-rc.2 上每个 child preset 的 `tool-fs` config 统一 `applyPatch:false`，因为 `apply_patch` 默认上线）；委派行改为 `agentPreset` + `agentOptions` + `maxDepth`；按叶子→atlas→协奏顺序注册并持有全部 disposer；断言 11 个 preset 的 `broken` 全部缺席。省略 `agentPreset` 会让子 agent 继承父协奏名册，因此 F1 加固必须从组合后的 agent 树重新证明。**Host global 工具不会因省略子 preset 行而消失**（base 的 `tool-*`、`send_message`/`list_agents`/`wait_agent`、条件性原生 `team_task_*` 与 bundle 注册的委派工具仍可能可见），因此**插件线必须**加 per-child `ctx.tools.restrict` 限制层；具名支持边界只允许用在 1+1 安装器线。D18 自建 Team 期间，原生 `agent-team`/`tool-agent-team` 行必须禁用或隔离；若要改用原生 Team，必须显式重开 D18。**翻 pin 前**，渲染器在一次性显式 shape 参数下同时保留 0.2.0 旧形与 0.2.1+ child preset 新形，让 CI 在当前 pin 上保持绿；旧形在 flip 后删除（D17(c)）。
  4. **身份面**：先判 child（`origin=subagent`/descriptor），再读 effective `agentPreset` 投影；只有已知的逐席 child preset id 才作为新身份，0.2.0 旧 child（header 仍写 `concerto`）回退 descriptor persona；顶层会话选择内部 preset 不算 child。金丝雀按 `prometheus-md-only`/`ulw-execute`/`keyword-detector` 三个消费者拆分。
  5. **委派与 Team**：e2e 夹具与 proofs 迁到 rc.2 activation 结果形状（`{kind:'activation', name}` + parent 完成通知，无 `run_in_background`、无 subagent Job；控制工具改用 `send_message(agent=...)`/`interrupt_agent(agent=...)`，`list_agents` 行为 `{name,status,description}`）；按原生覆盖重定或退役 `background-notification`/`task-resume-info`/`empty-task-response`；改写 atlas/sisyphus 的前台-后台文案、`remove-ai-slops` 模板，并在**消费边界**（skill 注册 + `read` 结果 + keyword 消息构造，不改 vendor）适配仍教旧 API 的 active shared skills，使两形都得到正确指引；`omo-team`（含 `stop-continuation-guard` 的成员级联）改接扁平 `startActivation` + 精确 activation dispose/`drainDescendants` 与席位 preset，裁定 `delivery: 'parent' | 'caller'`，证明通知既不重复也不丢失，并证明原生 `team_task_*` 不与自建 Team 工具冲突。
  6. **安装器、门与 pin**：declarative 安装器线只携带 **1+1 的 explore child preset + 协奏**（10 席全量下推是 Phase 7 的发布节奏决定；1+1 无 restriction owner，登记 host-global 具名边界，并把 bundle 委派工具与 `apply_patch` 写为具名不支持组合），用**精确运行时版本**选形态；doctor-lite 做 removed-key + **静态** absent-id 检查，`resolve`/broken 健康交给 Host 外 post-boot probe；c10/roster/probe 改读组合后的子工具面 + Host global 层；在**同一 HEAD** 上对 0.2.0 与 0.2.2-rc.2 各跑完整 8 门 L1，L2 只在目标 0.2.2-rc.2 上跑；Q-16 覆盖 0.2.2-rc.2 六条基础增量（fs-observation 关、`apply_patch`、Loader entry tree、LLM purpose、pi-ai 图片 offload、projection frame），Q-17 覆盖 rc.2 委派/Team/原生 Team/catalog v3 增量，并让双运行时使用隔离 session store；compat 行迁 `tested`；翻 D7 pin；最后删旧形并在最终 HEAD 重跑受影响 L2（T12a/T12b）。
- **退出标准**：(a) `{{cwd}}` P0 在真实 boot 上关闭，未解析变量的负向金丝雀仍抛错；(b) 11 个 preset 注册且 `broken` 全部缺席，每个 `agentPreset` 引用 `resolve` 无 `broken`，委派行只含 `provider`/`toolName`/`agentPreset`/`agentOptions`/`maxDepth`；(c) 插件线每个子 agent 的组合工具面符合类——read-only/worker 无委派工具（`apply_patch` 也不出现，`tool-fs.applyPatch=false`）、atlas 有、multimodal-looker 仅 `read`/`read_image`（对 Host global 工具也成立），bundle-enabled 场景覆盖；1+1 线登记 host-global 具名边界（write/edit 与 `apply_patch` 隐藏；`working_directory` 与 bundle 委派工具可见；bundle 组合为具名不支持/警告，bundle 关闭时断言缺席）；(d) 身份闸在新 child 上触发、反例不触发、仍识别 6.5 之前 `header=concerto + descriptor.persona` 的旧 child、不误判顶层内部 preset 会话；(e) activation 语义成立（rc.2 `{kind:'activation', name}` + parent 通知、无 subagent Job、模型面 `send_message`/`interrupt_agent`/`list_agents` 使用 name 契约、`/stop-continuation` 仍取消 bash job 且 team 级联 interrupt+精确 dispose/`drainDescendants` 无降级 NOTE/无 orphan、background-notification 处置有正/负证据）；(f) 3 成员 Team Mode 在 0.2.2-rc.2 完成，消息交换可见、无孤儿、嵌套 `team_create` 被拒、完成通知不重复，且原生 `team_task_*` 缺席或被明确隔离；(g) Phase 6 四腿（LSP/ast-grep/web/edit）既有 e2e 与门原样通过，D20 的“安装树无 `dsh-lsp*`”重新实测而非假设；(h) 真实 fresh-install 驱动脚本调用 `install-concerto.sh`，在 0.2.2-rc.2 注册 `concerto`（含 1+1 的 explore child preset）并完成首轮 prompt + 真实委派，越界版本被具名拒绝或警告，L1+L2 证据链全绿，compat 行 `tested`，D7 pin 与安装器上界同一次变更翻转；(i) 过渡期双形态不回归——flip 前同一 HEAD 在 0.2.0 与 0.2.2-rc.2 上各 8/8 L1 绿（L2 仅目标 0.2.2-rc.2；两运行时因 catalog v3 使用隔离 session store），flip 后旧分支删除，且最终 HEAD 有自己的 L1+L2 证据（T12b）；(j) 0.2.2-rc.2 六条基础增量（fs-observation 关、`apply_patch`、Loader entry tree、LLM purpose、pi-ai 图片 offload、projection frame）与 rc.2 委派/Team/原生 Team/catalog v3 增量均由 Q-16/Q-17 探针证据收口且未破 preset/plugin 面（若有破坏，具名登记为 0.2.2-rc.2 差异）。
- **明确不在范围**：新的 OMO 能力移植（Phase 7+ 的事）；重开 D18/D19/D20/D21；对 0.2.1 做超出已完成复核的分析；在固定 tag 之外追更新的 rc/alpha（如 `0.2.2-rc.3`/`0.2.3-*`）而不重做复核；Windows；任何 OMO 侧变动；新增 vendor。
- **观察**：pin 已落在上游下一个小版本的 rc 线——固定 `dsh-v0.2.2-rc.2` tag（commit `ddac96760b6edf8fa0fe17cbdcf0b512f4c12b2c`），执行前按复核方法重验 tag 级引用，不自动跟随 `0.2.2-rc.3`/`0.2.3-*`。10 个内部 child preset 会出现在 Web preset 选择器（定义类型无 hidden 字段）；若不可接受，记为差异而非改上游。安装器的已测试上界必须单一来源，防止未来 bump 绕过。

### Phase 7 —— 完整交付、硬化与发布（最终阶段）🚧 实施中，未结项

> 2026-12-14 起草并完成计划评审：[开发计划](./plans/phase7-dev/phase7-plan.md) · [任务清单](./plans/phase7-dev/phase7-tasks.md) · [评审报告](./plans/phase7-dev/phase7-review.md)。8 项评审发现均已确认并回填计划。本阶段是当前路线图的最后一个阶段；结项后，用户从发布渠道全新安装即可运行完整核心能力，不依赖后续阶段。
>
> **2026-12-17 状态**：T1–T13 已完成，T14 部分完成，T15–T17 未完成。单产品构建/安装、硬化、fallback/S-30 裁定、历史对账和 tracked 验收驱动已落地；T14 记录的全量 mock 为 60/79（19 个有归属占位），fresh-install 基线为 237/237。T16 本批登记 D28–D35、同步矩阵/发布文档，但不冒称最终候选已冻结、canonical L2 已新鲜、macOS 已取证或 Release 已发布。只有 T17 可在不可变候选与别名实装、两类回滚及全部结项门通过后添加 Phase 7 完成标记。

- **目标**：把 Phase 0–6.5 的开发树能力交付为可独立安装的单产品工件。默认安装完整 11-agent 名册、四个本项目插件、14 个 ported hooks、6 个 ported 命令、19 个 vendored skills、自建 Team、LSP、ast-grep、web 搜索/抓取与原生编辑面；1+1 仅作为历史升级输入，生产能力不得由验收驱动从仓库外接补齐。
- **范围**：6 个工作包、17 项任务，逐项估算合计 **29–44.5 人日**——基线与产品/托管/安装依赖决策；c24、MU-1、Team 消息投递 OPEN 与 SSRF 硬化；完整包装、安装器、LSP/ast-grep 安装根与工件隔离 fresh-install；fallback、S-30、prompt 成本、历史 deferred 和 vendor/监控候选终态；tracked 全能力验收驱动及 L0/L1/L2/UI 验收；中英双语《使用说明与 FAQ》（实际依赖、配置、使用、运维、故障排查）；发布候选准备、D13 发布、别名实装、两类回滚与结项。
- **退出标准**：发布工件不依赖仓库检出即可完整运行；完整名册和各能力域均有端到端证据；T16 先冻结发布候选提交和唯一工件，T15 在该同一 HEAD/工件上取得连续两次真实模型全绿，证据绑定 commit、SHA-256、工件清单和 dsh 精确版本；八门、完整 fresh-install、全能力 mock、真实 Web、UI、安全与 release-check 全绿；O3/O5 正式关闭，Team 消息合同与全部历史 deferred 均有正式终态或明示归属，P8 时钟风险按 D-C=KEEP 保留为公开残余而不得伪称已缓解；最新矩阵行为 `tested` 且 L2 新鲜；不可变 tag/工件先完成真实安装，再移动别名并复装验证；《使用说明与 FAQ》的快速开始与排障步骤经实测；渠道回退与已升级安装恢复分别验证；无已知红、豁免、未归属阻断项或留给后续阶段的核心缺口。
- **发布纪律**：按 D13 发布，每个 release 节点执行 §2 的认知惯例；最终 live 后不得再修改会进入工件的 tracked 内容，结项维护提交不重建工件；Windows 维持范围外（D9）；macOS 支持宣称按 D33 保留，但发布必须取得对应证据；真实 tag/push 须经业主授权。

## 5. 明确非目标（沿用，不变）

不给 OMO 或 DSH 上游提 PR（D5）；不做商业用途（D8）；不支持 Windows/WSL（D9）；不取代 OMO——本项目是 OMO 能力体系的 DSH adapter（可行性报告 Summary 3）。

## 6. 观察项（认知，非跟踪）

| 项 | 为何观察 | 行动触发条件 |
|---|---|---|
| v5.0.0 正式版发布 | vendor tag 选择（D14 规则 3） | Phase 1 启动时，或某条 §16 假设被打破时 |
| memory-core / mass-ulw DAG / model_profiles | 候选能力域 | 仅当具体需求未通过"DSH 原生优先"检查 |
| 上游 License 变更 | SUL-1.0 合规 | `verify-licenses` fail，或 release 节点读 changelog 发现 |
| v4 线存档分支 | 基线完整性 | 无——v4.19.4 是冻结知识，不是依赖 |

## 7. 估算

§10 的工量数字（含全量移植约 16 周的粗估，R3：无 buffer、非承诺）仍为参照。v5 调查带来两处修正：Team Mode（Phase 5）**下调**（v5 模型天然是 DSH 形状）；vendor 验证（Phase 1）是**新增但很小**的一步，为后续每个阶段去风险。0.2.x 复核（2026-10-02）带来第三处修正：Phase 4.5 体量**小到中**（两个小项、两个中项、一个可延后的对齐项——§4 Phase 4.5 范围）但**闸住其后一切**，因为它的面全部静默失效，只有完整证据链能证明修复。0.2.1 复核（2026-11-01）并在 2026-11-02 重定 0.2.2-rc.1、2026-11-12 再重定 0.2.2-rc.2 带来第四处修正：Phase 6.5 体量**小到中**（评审轮次前约 21.5–31 人日）但同样**闸住 Phase 7**，因为 0.2.1/0.2.2 的 subagent 重写加上 0.2.2 的 tool/loader/面增量正落在 Phase 2/3/5 的承重面上，`0.2.2-rc.2` 已是 npm `next`（rc.1 仍是 `latest`），且过渡期双形态与 rc.2 的委派/Team 增量本身有成本。
