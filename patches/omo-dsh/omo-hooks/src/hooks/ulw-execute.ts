// ulw-execute.ts — P3-T17 listener (task book WP-6 批 D, the largest single
// module of Phase 3; plan §4.3 P5 row, manifest H-32, plan §4.5 boundary).
//
// WHAT THIS IS. OMO 的 start-work hook 语义（激活检测 / 计划发现 / 上下文构建 /
// 脚手架）在 DSH 上的重生，形态 = **一个 `agent/pre-step` waterfall listener**
// （模式 A）：在**被显式委派出来的 atlas 子会话**的 pre-step 上，检测「工作计划
// 意图」，构建计划上下文文档，并在首次激活时用 `agent.inject()` 把上下文 +
// 计划发现的落地事实送进该子会话的下一步。
//
// Upstream: packages/omo-opencode/src/hooks/start-work/ @ v4.19.4（冻结基线 tag，
//   commit b072d279110bdda2c6ac2525d0d24dc54d16148a；PRE-1）。
//   命名锚点 = v5 名 `ulw-execute`（ROADMAP §2 规则 6）。⚠️ **该名在 v4.19.4 里
//   零命中**（P3-T1 裁定 C：`git grep -ln "ulw-execute" v4.19.4` 无输出），
//   所有 `start-work` 字面量都是人写改写点（逐处清单见 P3-T1 §4）。
//   语义移植（非逐字复制）：计划发现/进度/文案照搬，交付面（事件、注入、存储）
//   是 DSH 的。无上游代码 vendor。
//
// ═══════════ 上游 20 文件的逐文件处置（计划书 §4.9 逐文件署名要求） ═══════════
// P3-T1 startwork-split 的 20:0 划分（20 文件全部属 Phase 3 侧，命令面 0 件）
// 在本移植里的落地，逐文件一行（实现 13 + 测试 7）：
//
// 本目录（ulw-execute/）承载 7 个文件、本文件承载 listener 与 registrar：
//   ulw-execute/constants.ts       — 激活契约（marker / 意图表 / notepad / 文案常量）
//   ulw-execute/identity.ts        — 身份面（descriptor.persona 的 omo-atlas 锚点）
//   ulw-execute/parse-request.ts   — 上游 parse-user-request.ts 逐字
//   ulw-execute/plan-discovery.ts  — 上游 plan-selection / plan-discovery-context /
//                                    boulder-state plan-checklist 的纯判定
//   ulw-execute/context-builder.ts — 上游 context-info-builder 判定树 + 文案半
//   ulw-execute/live-state.ts      — 计划清单读面 / notepad 脚手架 / ctx.jobs 存储面
//   ulw-execute/worktree.ts        — 上游 worktree-block.ts 逐字
//
//   IMPLEMENTATION (13)
//   index.ts                    — PORTED (barrel：上列 7 个模块就是它的展开)
//   start-work-hook.ts (256)    — PORTED (激活检测 + 上下文注入 + 幂等守卫；
//                                 激活信号与交付面重定，见下)
//   parse-user-request.ts (49)  — PORTED 逐字 (parse-request.ts)
//   context-info-builder.ts(169)— PORTED (context-builder.ts 的整棵判定树)
//   context-info-formatters.ts  — PORTED (文案半逐字；落盘半 → ctx.jobs)
//   explicit-plan-context.ts    — PARTIAL PORT (context-builder.ts 的
//                                 buildExplicitPlanContext：②③④ 逐条落地；
//                                 ①级（活动 work 注册表）为分支级跳过段 S-4)
//   plan-discovery-context.ts   — PORTED (plan-discovery.ts 的四条分支 + 三条
//                                 should*；`findPrometheusPlans` 换内存清单)
//   plan-selection.ts (82)      — PORTED 逐字 (plan-discovery.ts；mtime 格式差异
//                                 登记在 formatIncompletePlanList)
//   session-plan-affinity.ts    — 跳过段 (见下 S-1)
//   work-initializer.ts (58)    — PORTED (副作用半 → live-state.ts 的
//                                 startWorkJob / scaffoldNotepad)
//   notepad-scaffold.ts (73)    — PORTED 逐字 (live-state.ts；仅命名锚点改写)
//   worktree-block.ts (32)      — PORTED 逐字 (worktree.ts)
//   worktree-detector.ts(109)   — 跳过段 (见下 S-2)
//
//   TEST SEEDS (7) — 计划书 §4.7 L1「上游有测试文件的移植其用例」：
//   context-info-builder.test.ts(520, 15)  — PORTED (本模块单测的判定树组)
//   index.test.ts (1247, 38)               — PARTIAL PORT (计划发现/格式化/
//                                            explicit-plan 主路径；集成组依赖
//                                            atlas hook 与命令模板形状的输入，
//                                            见 S-3)
//   notepad-scaffold.test.ts (159, 4)      — PORTED (脚手架组，含幂等)
//   parse-user-request.test.ts (122, 16)   — PORTED (解析组)
//   session-plan-affinity.test.ts (73, 2)  — 跳过段 (S-1)
//   start-work-hook.test.ts (201, 7)       — PARTIAL PORT (激活检测组；上游其中
//                                            1 例断言 Phase 4 模板头，剔除——见
//                                            P3-T1 §3 C-4)
//   worktree-detector.test.ts (200, 12)    — 跳过段 (S-2)
//
// ═══════════ S — 跳过段（逐条理由，不允许静默吞掉） ═══════════
//
// S-1 `session-plan-affinity.ts`（129 行）——**依赖 boulder-state 的会话历史面，
//     注册为跳过段**。上游语义：回扫**会话历史消息**找最近被引用的 `.omo/plans/
//     *.md` 路径，作为「用户最可能想继续的计划」。依赖面逐字：
//     `session-plan-affinity.ts:87` `input.client.session?.messages`、`:99`
//     `await input.client.session.messages({ path: { id: input.sessionID } })`
//     ——**opencode SDK 的会话消息 RPC**。DSH 侧没有等价的「按会话 id 拉全量消息
//     目录」的同步读面：会话日志的等价物是 `session.ownEvents()`（内存、且只含
//     **本会话自己的**事件，不是「本会话引用过的计划路径」的索引）。用
//     `ownEvents()` 复刻等于把每个历史事件文本过一遍正则，在一棵**每步都跑**的
//     pre-step listener 上是 O(历史) 的热路径开销，且**语义不等价**（上游扫的是
//     经过压缩/裁剪后的消息视图，DSH 的 ownEvents 是未裁剪的原始日志）。
//     处置：本移植的 `preferredPlanPath` 恒为 `null`（即「无偏好计划」），
//     判定树因此走「自动选中唯一未完成计划 / 多计划询问」两条主干——这正是
//     本阶段要求的计划发现语义；`pickPreferredIncompletePlan` 与
//     `shouldResumeSingleWorkOption` 的偏好分支保留并单测覆盖（Phase 4/5 若有
//     了会话历史读面，接上即生效，零改动）。
//
// S-2 `worktree-detector.ts`（109 行）——**git worktree 探测，DSH 工作区模型不同，
//     按语义等价改写为「不做探测」**。上游语义 = 两条 `execFileSync("git", …)`
//     （`:79` `git worktree list --porcelain`、`:96` `git rev-parse --show-toplevel`）
//     + 一个 porcelain 解析器 + 路径归一化（realpath）。处置：`--worktree <path>`
//     的**校验**改为「非空即接受」（DSH 的工作区由会话 header 的 cwd 决定，
//     沙箱化的工作区模型下「该 path 是不是一个 git worktree」不是本 hook 该
//     关心的事——写文件工具的沙箱策略才是权威）。因此 `parseWorktreeListPorcelain`
//     / `listWorktrees` / `detectWorktreePath` **不移植**；`worktree-block.ts` 的
//     文案（用户可见语义）**照搬**（worktree.ts）。「needs setup」提示块保留
//     （它的条件是「显式给了一个校验不过的路径」，在本移植里即空串/空白串）。
//
// S-3 `index.test.ts` 的**集成组**（上游 38 例中的 chat.message / retry-path /
//     command.execute.before 群）——**不逐例移植**：它们的输入是
//     `createStartWorkPrompt(...)` 构造的**命令模板形状**（`<command-instruction>`
//     + `<session-context>` + `<user-request>`），而 Phase 3 不交付命令模板
//     （Phase 4）。本移植的单测覆盖同一批纯语义（判定树 / 格式化 / 计划选择 /
//     脚手架幂等），集成面留给 Phase 4 模板落地后的对接测试。见 P3-T1 §3 C-1/C-4。
//
// S-4 `explicit-plan-context.ts` 的**①级**（`getWorkByPlanName`：`plan_name ===
//     explicitPlanName` 全等命中**活动 work 注册表** → 已完成 / 续接）——**分支级
//     跳过段**（同一文件 ②③④ 级照常移植）。这一级的读面是 boulder-state 的活动
//     work 列表；本移植的 `BoulderView` 投影恒为 `EMPTY_BOULDER_VIEW`（无已知活动
//     work，见 context-builder.ts 的接口与 ulw-execute.ts 的 `readBoulderView`），
//     既无 work 列表也无 `plan_name` 索引，故该分支**当前不可达**（无实际行为差）。
//     ⚠️ **接上非空 boulder 投影时必须先补此项**，否则「显式计划名命中活动 work」
//     会错误走「新建」而非「续接」。详见 context-builder.ts 的
//     `buildExplicitPlanContext` 注释（P3-T17 评审 F-2）。
//
// ═══════════ 激活信号（DSH 原生形态；计划书 §4.5 更正口径） ═══════════
//
// 上游的激活检测**只认命令模板产物**（P3-T1 裁定 B，逐字 start-work-hook.ts:170-175）：
//     if (!promptText.includes("<session-context>")
//         || !promptText.includes(START_WORK_TEMPLATE_MARKER)) return
// 两个 marker 都只能由 Phase 4 的 `features/builtin-commands/templates/start-work.ts`
// 产生；`hooks/start-work/` 目录内**没有任何自由文本激活路径**。故 Phase 3 必须
// 自定等价信号（计划书 §4.5；本任务书）。本移植的信号 = **两个合取条件**：
//
//   ① 身份：该 pre-step 属于一个 `omo-atlas` 子会话（descriptor.persona 锚点；
//      T16 先例）。上游的「激活目标 = atlas」在 DSH 上就是「这个子会话是 atlas」。
//   ② 意图：该子会话收到的**任务文本**命中 WORK_INTENT_MARKERS（constants.ts，
//      含 Phase 4 模板的 marker 语义 + 上游模板的措辞 + `ultrawork|ulw` 关键词）。
//
// ═══ P4-T10：上面的「只能有 Phase 4 模板产生」这句**已经兑现** ═══
//
// `omo-commands` 的 `/ulw-execute` 模板落地了（src/templates/ulw-execute.ts 的
// ULW_EXECUTE_COMMAND_TEMPLATE），并逐字带上 R-10 的两个 marker：
// wrapper 的 `<session-context>` 开标签 + 模板本体首行
// `You are starting an Atlas work session.`。于是激活检测有**两条**轨，
// 在 `decideUlwExecuteActivation` 里合流（双轨一见的详细论证见该函数注释）：
//
//   轨 A（本节描述的原生路径）：atlas 子会话 + 任务文本命中 WORK_INTENT_MARKERS；
//   轨 B（命令路径，P4-T10）：   atlas 子会话 + 任务文本命中两个 R-10 marker 的
//                              **合取**（`hasCommandTemplateMarker`，上游
//                              start-work-hook.ts:170-175 的逐字口径）。
//
// **两条轨只差在第 ④ 条意图门，身份门是共享前提**（语义更正，2026-10）。轨 B 的
// 判定面是 **atlas 子会话的委派任务文本**：命令模板经 `agent.followup` 进入
// 指挥者会话，指挥者按模板行动并**委派 atlas**，marker 作为该委派的任务文本
// 抵达 atlas 子会话（其首条 user 消息即委派任务）。
//
// **指挥者会话本身不是 H-32 的注入面** —— `runUlwExecuteStep` 在
// `!identity.found` 处早退（无 descriptor），与上游「没有命令 marker 时不激活」
// 同形，属**设计如此**。所以轨 B 不是「绕过身份」，也不该被写成一个绕过身份门的
// 特例：那样写既与监听器结构矛盾（无 descriptor 时根本到不了判定函数），也会
// 把一个纯函数用例抬成生产可达性的假证据。
//
// 两条轨**共享同一个幂等键**，且 `alreadyInjected` 在判定树里的位置没有移动 ——
// 见该函数注释末段。生产可达性由「穿过 createUlwExecuteListener」的集成用例
// 钉住（指挥者形态 = 零注入且由设计，atlas 子会话形态 = 恰好一次注入）。
//
// 跨包逐字一致性由 tests/omo-commands/ulw-execute.test.ts 的相等断言钉住
// （同时 import 两个包的模块比较常量值），与 stop-continuation 的服务名
// 跨包断言同一纪律：两个补丁包各自独立安装，**不能**跨包 import 源码，
// 所以一致性只能靠单测保证。R-10 常量同步风险见 constants.ts 的注释块。
//
// 为什么不是「任何 atlas 委派都注入」：那会把本 listener 变成对 atlas 的**无差别
// 噪音源**（每个 atlas 委派都收到一份计划上下文），而上游的 marker 门是**精确**
// 的。收窄到「任务文本含工作计划意图」是 DSH 侧最接近 marker 门的等价物，且方向
// 是安全的（漏注入 ≠ 错注入）。
//
// ═══════════ ctx.jobs 作为存储面（任务书口径） ═══════════
//
// 上游把「一次 work session 的建立」写成 `.omo/boulder.json`（`writeBoulderState`
// / `addBoulderWork` / `createBoulderState`）。DSH 没有这张跨会话工作表，本移植
// 的存储面 = **`ctx.jobs`**：首次激活时注册一个 `kind: 'ulw-execute'` 的 job，
// label 承载计划名，同步 run() 里落 notepad 脚手架，`output` 承载落地事实
// （见 live-state.ts 的 `startWorkJob`）。
//
// **延迟获取（P3-T13 先例）**：`ctx.get('jobs')` 在 apply() 时**通常是
// `undefined`**——loader 与本插件同一批创建 `jobs` provider 行，cordis 的严格读取
// 对「provider fiber 尚未 active」返回 undefined（background-notification.ts 头部
// 记录了完整的 root cause 与逐字引用）。故本 registrar 同时走两条路：
//   * 立即：`ctx.get('jobs')` 命中就用（同一批次恰好先生效的情形）；
//   * 延迟：`ctx.inject(['jobs'], (jobsCtx) => …)` 武装一次，服务出现时把
//     surface 交给闭包。
// **jobs 缺席 loud-but-non-fatal**：listener 照常工作（脚手架是同步文件写，不需要
// jobs），job 面退化为「不登记」，并在启动时打一行 NOTE（与
// background-notification 的 `NOTE:` 形态同构，注册测试逐字钉死）。
//
// ═══════════ 本文件遵守的纪律（计划书 §4.2） ═══════════
//   ① Fiber 可逆：listener 经 `ctx.on` 注册（cordis 作用域 = 本 fiber）；
//      `ctx.inject` 的子 fiber、`session/disposed` 的清理同样随 fiber 销毁。
//   ② listener 体自包 try/catch 且 FAIL OPEN：`agent/pre-step` 是 waterfall，
//      抛错会让整步失败；本 listener 的所有失败路径都是「不注入」+ `return next()`。
//      **`next()` 结构性地位于 try 之外**（F-1）：自有逻辑全部收在
//      `runUlwExecuteStep`（内部零 `next()` 调用）；try 只 await 它，catch 记日志后
//      fail-open 调一次 `next()`，成功路径在 try 之后调一次——两者互斥，故每次调用
//      **恰好一次** `next()`。cordis 的 waterfall `next` 每次调用都会
//      推进回调队列，把 `next()` 放进 try 会让**下游**异常落进 catch 并二次推进、
//      吞掉下游错误（详见 listener 的注释与 directory-readme-injector.ts:528-550）。
//   ③ **事件路径无读盘**：计划清单在 apply() 时读一次（`readPlanInventory`）；
//      listener 只用缓存；上下文文档由**纯函数**拼装（无 fs、无 clock）。
//      ⚠️ 唯一的写盘是「选择计划后的 notepad 脚手架」——写，不是读，且与上游同形。
//   ④ 注册面读 manifest 的 PRIMARY event（`entry.event`），不写第二个字面量。
//   ⑤ 无模块级可变状态：per-session 幂等守卫是 registrar 闭包里的 `WeakMap`
//      （`WeakMap<object, true>`，keyed 会话对象；见 createUlwExecuteListener），
//      随 fiber 回收。
//   ⑥ 跨插件不 import：身份面（`omo-atlas` 锚点）与 prometheus-md-only 各自维持
//      一份最小实现（计划书 §4.1 末条）。
//
// R-10（计划书 §6）——**Phase 4 常量同步风险**，登记在 constants.ts：
//   `TEMPLATE_HEADER_MARKER` / `TEMPLATE_SESSION_CONTEXT_OPEN` /
//   `ULW_EXECUTE_CONTEXT_MARKER` 三个常量是**接口契约**。Phase 4 的 `/ulw-execute`
//   模板落地时，其产物必须与这三个常量逐字一致（尤其幂等 marker：不同步会让
//   幂等守卫静默失效）——本模块的单测对三个常量逐字断言，作为漂移哨兵。
//
// The `.ts` extension is load-bearing: Node 24 type-stripping (P-8.6) does no
// specifier resolution, and there is no bundler to rewrite it.
import type { HookManifestEntry } from '../manifest.ts'
import type { HookRegistrar, HooksRegistrationContext } from '../index.ts'
import { describeError } from '../boot-markers.ts'
import {
  TEMPLATE_HEADER_MARKER,
  TEMPLATE_SESSION_CONTEXT_OPEN,
  ULW_EXECUTE_CONTEXT_MARKER,
  ULW_EXECUTE_ID,
  ULW_EXECUTE_PLUGIN,
  UPSTREAM_CONTEXT_INFO_MARKER,
  WORK_INTENT_MARKERS,
} from './ulw-execute/constants.ts'
import { parseUserRequest, hasUserRequestTag, EMPTY_REQUEST, type ParsedUserRequest } from './ulw-execute/parse-request.ts'
import { readDescriptorIdentity, readAtlasIdentity, isAtlasIdentity, isAtlasPersona, isAtlasChildPreset, ULW_KNOWN_CHILD_PRESET_IDS, type SessionLike } from './ulw-execute/identity.ts'
import { narrowPresetProjections, type PresetProjectionsLike } from '../child-identity.ts'
import {
  EMPTY_BOULDER_VIEW,
  buildStaticTextBlocks,
  buildWorkContextDocument,
  type BoulderView,
  type PlanSelection,
  type StaticTextBlocks,
} from './ulw-execute/context-builder.ts'
import type { PlanEntry } from './ulw-execute/plan-discovery.ts'
import {
  EMPTY_PLAN_INVENTORY,
  isJobsSurface,
  readPlanInventory,
  startWorkJob,
  type JobsSurface,
  type PlanInventory,
} from './ulw-execute/live-state.ts'

/** 本 registrar 实现的 manifest id（manifest.ts H-32 行）。 */
export const ULW_EXECUTE_HOOK_ID = ULW_EXECUTE_ID

/** 本 listener 注册的**唯一**事件（模式 A；= manifest 行的 `event`）。 */
export const ULW_EXECUTE_PRIMARY_EVENT = 'agent/pre-step'

/**
 * 上游 `START_WORK_TEMPLATE_MARKER` 的 re-export（常量在 constants.ts，本文件
 * 只是让单测/e2e 从 listener 模块也能读到同一常量，避免第二处字面量）。
 */
export const START_WORK_TEMPLATE_MARKER = TEMPLATE_HEADER_MARKER

/** 上游 `SESSION_CONTEXT_OPEN` 的 re-export（同上）。 */
export const SESSION_CONTEXT_OPEN = TEMPLATE_SESSION_CONTEXT_OPEN

/** 上游 `CONTEXT_INFO_MARKER`（命名锚点改写后）的 re-export（同上）。 */
export const CONTEXT_INFO_MARKER = ULW_EXECUTE_CONTEXT_MARKER

/** 上游原文 marker，仅作审计（漂移对照用）。 */
export const UPSTREAM_MARKER_AUDIT = UPSTREAM_CONTEXT_INFO_MARKER

// ── 最小结构面（dsh 事件载荷；本工作区无 dsh 依赖） ──────────────────────────

/** 会话 header 本文件读到的两个叶子（cwd 是工作区根）。 */
export interface SessionHeaderLike {
  readonly cwd?: unknown
}

/** pre-step 载荷里的 agent（读 session / inject）。 */
export interface PreStepAgentLike {
  readonly id?: unknown
  readonly session?: unknown
  inject?(message: InjectedUserMessage): void
}

/** pre-step 载荷（waterfall 四参 + next）。 */
export interface PreStepPayloadLike {
  readonly agent?: unknown
  readonly messages?: unknown
}

/**
 * `agent/pre-step` waterfall 的 `next`。调用它 = 保留当前消息集合（waterfall
 * 合同："Calling next() preserves the current messages"）；本 listener 永远调用它。
 */
export type PreStepNextLike = () => Promise<unknown>

/** 注入消息的文本块（dsh-llm ContentBlock 的 text 成员）。 */
export interface InjectedTextBlock {
  readonly type: 'text'
  readonly text: string
}

/**
 * 注入消息的 **producer 归属**。
 *
 * `kind` 是 `omo-ulw-execute`，**不再是 `plugin`**：0.2.x 的 v4 native admission
 * 在每个持久消息槽位上都拒绝 `kind === 'plugin'`，注入会在落盘前被拒。此结论一手
 * 读自已安装的 npm 包 `@deepseek-ai/dsh-session-format-v3-to-v4@0.2.0-rc.2`
 * （`lib/index.js:124-127`；写侧由 `encodeEvent` `:1092-1099` 经
 * `assertV4RowAdmission` `:1107` 走到 `assertV4SourceRowAdmission` `:142-152`）：
 * 全部规则只有三条——`source` 必须是对象、`kind` 必须是非空字符串、**`kind` 不能
 * 是 `'plugin'`**。`source` 上的其它键不受任何约束 ⇒ `plugin` 与 `form` 原样保留。
 *
 * `omo-` 前缀是**取舍，不是规定**：v4 对厂商前缀既不要求也不禁止，上游自有生产者
 * 一律无前缀（`tool-jobs` —— 已装 `dsh-tool-jobs/lib/index.js:278`）。完整理由见
 * hard-blocks-injection.ts 的 `InjectedPluginSource`。
 *
 * `form: 'instructions'` = 「这段内容在指导模型」。
 */
export interface InjectedPluginSource {
  readonly kind: 'omo-ulw-execute'
  readonly plugin: string
  readonly form: 'instructions'
}

/** 注入的用户消息（id 每注入一次新铸，inbox 校验 pending-id 唯一）。 */
export interface InjectedUserMessage {
  readonly id: string
  readonly role: 'user'
  readonly content: readonly InjectedTextBlock[]
  readonly source: InjectedPluginSource
}

// ── 激活检测（纯函数，单测的第一组） ─────────────────────────────────────────

/** 不注入的原因（每个值都可单独断言；`undefined` 会让「没工作意图」与「不是
 *  atlas」糊在一起，单测就分辨不出「门在工作」还是「门坏了」）。 */
export type ActivationSkipReason =
  | 'no-agent'
  | 'no-inject'
  | 'not-a-delegated-child'
  | 'not-atlas'
  | 'no-task-text'
  | 'no-work-intent'
  | 'already-injected'
  | 'no-context'

/** 一次激活评估的结果。 */
export type ActivationDecision =
  | { readonly kind: 'inject'; readonly text: string }
  | { readonly kind: 'skip'; readonly reason: ActivationSkipReason }

/** {@link decideUlwExecuteActivation} 的输入：全部已是读出来的叶子值。 */
export interface ActivationInput {
  /**
   * legacy 身份面：子会话 descriptor.persona 的锚点文本。**T6-B2 起它不再是唯一
   * 身份门**——rc.2 的 activation descriptor 不带 persona（Q-4 §a/F-5），新形走
   * `presetId`。保留此字段是为了 legacy 形（0.2.0 旧 child）继续正判。
   */
  readonly persona: string | undefined
  /**
   * T6-B2 新形身份面：effective preset ∈ roster 派生集时的 child preset id
   * （`'omo-atlas'`＝atlas 席位）。缺席＝不是新形 atlas。
   */
  readonly presetId?: string
  /** 该会话本趟收到的任务文本（已从 messages 里抽出并 join）。 */
  readonly taskText: string
  /** 该会话是否已经注入过一次（registrar 的会话内 `WeakMap` 或会话内 marker 审计，任一命中）。 */
  readonly alreadyInjected: boolean
  /** 由 `buildWorkContextDocument` 算出的上下文文档（可能为空串）。 */
  readonly contextText: string
}

/**
 * 任务文本是否是 **Phase 4 命令模板的产物** —— 上游激活检测的逐字口径。
 *
 * 上游 `start-work-hook.ts:170-175`：
 *     if (!promptText.includes("<session-context>")
 *         || !promptText.includes(START_WORK_TEMPLATE_MARKER)) return
 * 即**两个 marker 的合取**，缺一即不激活。本移植逐字沿用该合取，并把两个
 * marker 从 `constants.ts` 取（R-10 接口常量），所以 `omo-commands` 的
 * `/ulw-execute` 模板只要逐字带上它们，这条路径就会命中。
 *
 * 为什么是**合取**而不是"任一"：上游两个 marker 分别由 wrapper 的
 * `<session-context>` 开标签与模板本体首行产生，只有两者同时出现才说明这条
 * 文本确实来自命令模板的完整三层包裹（`<command-instruction>` +
 * `<session-context>` + `<user-request>`）。任一即可命中的话，一段恰好提到
 * `<session-context>` 的普通文本就会激活 —— 那是激活门的**假阳性**，正是
 * 本 hook 明确不该有的方向。
 *
 * ⚠️ 与 `hasWorkIntent` 的分工：那条是 DSH 原生委派路径的意图面（收窄的
 * 词表 + 词边界），本条是命令路径的**精确**门。两者都满足才算意图成立。
 *
 * ═══ 判定面（BLOCKER-1 的语义更正，2026-10）═══
 *
 * 本函数的输入是 `readDelegationTaskText` 抽出的**委派任务文本**，而
 * `runUlwExecuteStep` 在 `!identity.found` 处就 return 了 —— 所以到达这里时
 * **必然**已经是一个有 descriptor 的委派子会话。
 *
 * 也就是说：命令模板 marker 抵达本 hook 的路径是
 * `指挥者会话 /ulw-execute → followup → 指挥者按模板行动 → 委派 atlas →
 * marker 作为委派任务文本进入 atlas 子会话（该子会话的首条 user 消息就是
 * 委派任务）`。**指挥者会话本身不是 H-32 的注入面**：它在没有 descriptor 的
 * 情况下早退，这与上游「没有命令 marker 时不激活」是同一种形态，属于**设计
 * 如此**，不是缺陷、更不是待修的漏洞。命令行的激活发生在指挥者**委派 atlas**
 * 之后，评审探针 CASE 3 实测该路径 injected=1。
 *
 * ⚠️ 因此这里**不应**、也没有放宽身份门：身份是 atlas lane 的前提，不是命令
 * 轨可以绕过的门。早一版曾把 `!viaCommandTemplate &&` 加在 `isAtlasPersona`
 * 前面，理由写作「命令跑在指挥者会话里、那里没有 atlas persona」—— 那个理由
 * 与上面的监听器结构矛盾（无 descriptor 时根本到不了判定函数），属于对注入面
 * 的误判，现已删除。生产可达性由 tests/omo-hooks/ulw-execute.test.ts 的
 * 「穿过 createUlwExecuteListener」集成用例钉住，而不是由纯函数用例假装。
 */
export function hasCommandTemplateMarker(text: string): boolean {
  return text.includes(TEMPLATE_SESSION_CONTEXT_OPEN)
    && text.includes(TEMPLATE_HEADER_MARKER)
}

/**
 * 激活判定，顺序固定（单测对每条理由断言）：
 *   ① 不是 atlas → `not-atlas`
 *   ② 已有幂等记录 → `already-injected`
 *   ③ 任务文本为空 → `no-task-text`
 *   ④ 无工作计划意图 → `no-work-intent`
 *   ⑤ 上下文文档为空 → `no-context`
 *   ⑥ 否则 inject
 *
 * 顺序的理由：「身份」先于「内容」（不是 atlas 就根本不该看它的文本），
 * 「幂等」先于「意图」（已注入的会话每步都会再命中意图，必须短路）。
 *
 * ═══ P4-T10：第二条**意图**轨（命令模板路径），与原生轨在同一函数内并列 ═══
 *
 * Phase 3 只交付了原生轨，因为当时**没有命令模板**可认。P4-T10 落地
 * `/ulw-execute` 后，上游那条唯一的激活路径（命令模板 marker）第一次在本部署
 * 可用，于是有两条：
 *
 *   轨 A（DSH 原生，Phase 3）：`isAtlasPersona(persona) && hasWorkIntent(text)`
 *   轨 B（命令模板，P4-T10）：  `isAtlasPersona(persona) && hasCommandTemplateMarker(text)`
 *
 * **两轨的差别只在第 ④ 条意图门，身份门是共享的前提。** 判定面见
 * {@link hasCommandTemplateMarker} 的注释块：marker 经「指挥者 → atlas 委派」
 * 抵达 atlas 子会话的委派任务文本，指挥者会话不是注入面。所以轨 B 不是「绕过
 * 身份」，而是「用精确 marker 代替收窄词表来满足同一条意图门」。
 *
 * **幂等键共享**，且 `alreadyInjected` 的位置**没有移动** —— 这是本改动唯一的
 * 回归风险点，也是它被单测逐条钉住的地方：两条轨之后都读同一个
 * `alreadyInjected` 输入，短路仍在「身份 → 幂等 → 内容」的同一位置。
 * `createUlwExecuteListener` 侧的会话级 `WeakMap` 与 `hasContextMarkerInSession`
 * 审计都按**会话**而非按轨记账，故先由轨 A 注入过的会话不会因为随后收到一条
 * 命令模板文本而二次注入，反之亦然。
 */
export function decideUlwExecuteActivation(input: ActivationInput): ActivationDecision {
  const { persona, presetId, taskText, alreadyInjected, contextText } = input
  // T6-B2 身份门：两形并联，**preset 优先**。preset 命中即正判，不再看 persona
  // ——这是 plan §4.4 判定序（effective preset 在 legacy persona 之前）在本模块的
  // 落点，也意味着「preset=omo-atlas + persona 是别家席位」这种伪造组合按
  // rc.2 的权威面（preset）判正，legacy persona 不再是否决位。
  // rc.2 的 activation descriptor **不带 persona**（Q-4 §a/F-5），所以旧的
  // `isAtlasPersona(persona)` 单腿对新形恒假——保留它是为了让 0.2.0 旧 child
  // 继续正判（legacy 回退），删掉它就是 T6 要修的漏判。
  if (!isAtlasChildPreset(presetId) && !isAtlasPersona(persona)) {
    return { kind: 'skip', reason: 'not-atlas' }
  }
  if (alreadyInjected) {
    return { kind: 'skip', reason: 'already-injected' }
  }
  if (taskText.length === 0) {
    return { kind: 'skip', reason: 'no-task-text' }
  }
  const viaCommandTemplate = hasCommandTemplateMarker(taskText)
  // 轨 B 的意图面已由 marker 合取满足，不再要求词表命中（词表是为自由文本
  // 收窄的；模板是精确产物，用词表去判它只会多一个可以漂移的耦合）。
  //
  // ⚠️ **但这个简化在真实模板上不可观测，如实登记**：`TEMPLATE_HEADER_MARKER`
  // （`You are starting an Atlas work session.`）自身就含 `atlas work session`
  //（大小写无关命中），而那是 `WORK_INTENT_MARKERS` 的一条 —— 所以对任何真实
  // 命令模板产物，词表**也会**命中，两条轨的门并不互斥。本行的作用是「不把
  // 一个可漂移的耦合加在精确路径上」，**不是**「与词表结果不同」。
  // 换句话说：谁读到这里都不要以为删掉词表检查会改变行为；真要删，得先改 marker。
  // 这条重叠由 tests/omo-hooks/ulw-execute.test.ts 的「两条轨在真实模板上重叠」
  // 一例钉住（该例最初被我写反，断言"最小产物不命中词表"是假的）。
  if (!viaCommandTemplate && !hasWorkIntent(taskText)) {
    return { kind: 'skip', reason: 'no-work-intent' }
  }
  if (contextText.length === 0) {
    return { kind: 'skip', reason: 'no-context' }
  }
  return { kind: 'inject', text: contextText }
}

/**
 * 任务文本是否命中工作计划意图。
 *
 * ⚠️ **必须按词边界匹配，不能按子串**（P3-T17 e2e 实测踩到）。marker 表里有
 * `ulw` 与 `ulw-execute` 这类**短**词：子串匹配会让 `ulw` 命中
 * `sULW-1.0`（每个 omo-agents 注入文本都带的 `SUL-1.0` 署名行）与普通英文词
 * `wo**ulw**d`；实测后果是把"无工作计划意图"的对照会话也判成有意图、照常注入
 * ——激活门的**假阳性**，正是本 hook 明确不该有的方向（漏注入 ≠ 错注入）。
 *
 * 边界定义：marker 两侧必须是「非字母/数字/下划线/连字符」或字符串端点。取这个
 * 而非 `\b`，是因为 `\b` 在 `-` 两侧不成立，`ulw-execute` 会被切碎；排除 `-`
 * 也让 `start-work` 不会命中 `start-work-foo`。
 */
const INTENT_BOUNDARY = '[^\\p{L}\\p{N}_-]'
const WORK_INTENT_PATTERN = new RegExp(
  `(?:^|${INTENT_BOUNDARY})(${WORK_INTENT_MARKERS
    .map((marker) => marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')})(?=$|${INTENT_BOUNDARY})`,
  'iu',
)

/**
 * 大小写不敏感的词边界匹配。导出的正则形式让单测能直接钉住「子串不算命中」
 * 这条判定（`SUL-1.0` / `would` 两个真实反例都在单测里）。
 */
export function hasWorkIntent(taskText: string): boolean {
  return WORK_INTENT_PATTERN.test(taskText)
}

/**
 * 上游 `buildContinuationText` 式的文本拼装：注入正文 = 幂等 marker 行 +
 * `---` 分隔 + 上下文文档（上游 start-work-hook.ts:233-235 逐字形态：
 * `text += \`\n\n---\n${CONTEXT_INFO_MARKER}\n${contextInfo}\``）。
 *
 * 与上游的唯一差别：上游把这段**追加到已有的 text part**（就地改写命令模板
 * 产出的 prompt part）；DSH 的 pre-step 载荷是**冻结**的（不能改写已入队消息），
 * 故本移植把同一段文本作为**新消息**注入（`agent.inject`）。
 */
export function buildInjectionText(contextText: string): string {
  return `\n\n---\n${CONTEXT_INFO_MARKER}\n${contextText}`
}

/** 铸一条注入消息（每注入一次新 id）。 */
export function buildInjectionMessage(contextText: string): InjectedUserMessage {
  return {
    id: crypto.randomUUID(),
    role: 'user',
    content: [{ type: 'text', text: buildInjectionText(contextText) }],
    source: { kind: 'omo-ulw-execute', plugin: ULW_EXECUTE_PLUGIN, form: 'instructions' },
  }
}

// ── 载荷读取（防御式；每处都可能是别的插件/别的形态） ────────────────────────

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** `payload.agent`，读不到返回 undefined。 */
export function readPreStepAgent(payload: unknown): PreStepAgentLike | undefined {
  if (!isObject(payload)) return undefined
  const agent = payload.agent
  return isObject(agent) ? (agent as PreStepAgentLike) : undefined
}

/** `agent.session`，读不到返回 undefined。 */
export function readAgentSession(agent: PreStepAgentLike | undefined): unknown {
  return agent?.session
}

/** 会话工作区根（`session.header.cwd`），上游 `ctx.directory` 的 DSH 等价物。 */
export function readSessionCwd(session: unknown): string | undefined {
  if (!isObject(session)) return undefined
  const header = (session as { readonly header?: unknown }).header
  if (!isObject(header)) return undefined
  const cwd = (header as SessionHeaderLike).cwd
  return typeof cwd === 'string' && cwd.length > 0 ? cwd : undefined
}

// ── T2a：有效工作目录（rc.2 `workingDirectory.ensure`；0.2.0-rc.2 回退）────────
//
// 为什么要换（plan §4.2 WP-1 + Q-9 钉测 `.omo/evidence/p65t1/q9-workingdir-probe.md`
// §(a)/(d)）：`session.header.cwd` 是会话的**原始项目身份**；`working_directory({cd})`
// 移动的是 rc.2 `workingDirectory` 服务的投影。读 header 的消费点在 `cd` 之后仍拿旧
// 根去发现计划＝陈旧读。Q-9 同时钉死了取法：**首次 ensure 不发 change 事件**（新建
// 会话投影已非 null，服务源码 :122），所以消费点必须取 **ensure 的返回值**，绝不等事件。
//
// 特征探测而非硬依赖：当前 pin 的 0.2.0-rc.2 **没有** `workingDirectory` 服务
// （`dsh-subagent` 只 inject `agents`/`sessionProjections`；T2a-B2 在该安装树实测：
// `ctx.inject(['workingDirectory'], cb)` 既不抛也不回调，`ctx.get` 返回 undefined）。
// 因此：服务在场 → ensure；缺席 / agent 句柄不可得 / ensure 以**非 abort** 错误抛出 →
// 回退 header.cwd（纪律②：目录读取绝不让一步失败）。**abort 类抛错是例外（R1-M2
// 收口）**：`AbortError` / signal 已 abort 时的抛出＝fiber teardown 瞬间，回退
// header.cwd 会用陈旧根做决策，故返回 undefined 走「cwd 不可得」短路。回退各打
// 一行 NOTE，风格对齐 JOBS_MISSING_NOTE。

/** 本 hook 消费的 `workingDirectory` 服务面（结构式收窄，只有 ensure）。 */
export interface WorkingDirectorySurface {
  ensure(agent: unknown, signal: AbortSignal): unknown
}

/** 把 `ctx.get` / inject 到的值收窄为 {@link WorkingDirectorySurface}。 */
export function readWorkingDirectorySurface(candidate: unknown): WorkingDirectorySurface | undefined {
  if (!isObject(candidate)) return undefined
  return typeof (candidate as { readonly ensure?: unknown }).ensure === 'function'
    ? (candidate as unknown as WorkingDirectorySurface)
    : undefined
}

/** 结构式读 AbortSignal；载荷没带就返回 undefined（不是抛错的理由）。 */
function readAbortSignal(candidate: unknown): AbortSignal | undefined {
  if (!isObject(candidate)) return undefined
  return typeof (candidate as { readonly aborted?: unknown }).aborted === 'boolean'
    ? (candidate as unknown as AbortSignal)
    : undefined
}

/** R1-M2：abort 类失败的识别——`AbortError` 名字，或使用的 signal 已 abort。 */
function isAbortLikeError(error: unknown, signal: AbortSignal | undefined): boolean {
  if (signal !== undefined && signal.aborted === true) return true
  return typeof error === 'object' && error !== null
    && (error as { readonly name?: unknown }).name === 'AbortError'
}

/**
 * 一次 pre-step 的**有效工作目录**：服务在场且 `agent.session` 可达 → `ensure(agent,
 * signal)` 的返回值；否则 `session.header.cwd`。
 *
 * signal 来源（任务书钉的纪律）：`agent/pre-step` 载荷在 rc.2 上**自带** `signal`
 * （dsh-agent-loop/lib/index.js:698-703 的 waterfall 载荷含 `signal`），优先用它；
 * 载荷没带（0.2.0 形态 / 单测夹具）才用注册期 AbortController 的 signal——它经
 * `ctx.effect` 随本插件 fiber 中止，不会常驻泄漏。`ensure` 自身对 undefined signal
 * 也宽容（服务源码 :188 回退 lifecycle signal），但本移植不裸传 undefined。
 *
 * 失败路径分两类（R1-M2 收口）：**非 abort** 的 `ensure` 抛错按纪律②回退
 * `header.cwd`；**abort 类**抛错（`AbortError` 名字，或使用的 signal 已 abort
 * 时的任何抛出）意味着 fiber 正在 teardown——此刻回退 `header.cwd` 等于拿陈旧
 * 根做决策，所以返回 `undefined`，走调用方现成的「cwd 不可得」短路
 * （`buildContextTextFor` 的 `cwd === undefined` 分支），与既有语义一致。
 */
export async function resolveEffectiveCwd(
  payload: unknown,
  agent: PreStepAgentLike | undefined,
  session: unknown,
  deps: Pick<UlwExecuteDeps, 'readWorkingDirectory' | 'fallbackSignal'>,
  note: (line: string) => void,
): Promise<string | undefined> {
  const surface = readWorkingDirectorySurface(deps.readWorkingDirectory?.())
  if (surface !== undefined && isObject(agent) && isObject((agent as { readonly session?: unknown }).session)) {
    // 载荷 signal 优先；没有就用注册期的 fallbackSignal；两者都没有（纯夹具 /
    // 极简 host）才当场铸一个——契约要求**永不裸传 undefined**，铸一个的成本是
    // 一次 `ensure` 的生命周期，随 promise 结束即回收。
    const signal = readAbortSignal(isObject(payload) ? payload.signal : undefined)
      ?? deps.fallbackSignal
      ?? new AbortController().signal
    try {
      const cwd = await surface.ensure(agent, signal)
      if (typeof cwd === 'string' && cwd.length > 0) return cwd
      note(formatUlwExecuteLine('NOTE: workingDirectory.ensure returned no cwd; falling back to session.header.cwd'))
    } catch (err) {
      // R1-M2：abort 类失败不回退陈旧根——返回 undefined 走「cwd 不可得」短路；
      // 其余错误保持纪律②的 header.cwd 回退。
      if (isAbortLikeError(err, signal)) {
        note(formatUlwExecuteLine(`NOTE: workingDirectory.ensure aborted (${describeError(err)}); effective cwd unavailable, no header.cwd fallback`))
        return undefined
      }
      note(formatUlwExecuteLine(`NOTE: workingDirectory.ensure failed (${describeError(err)}); falling back to session.header.cwd`))
    }
  }
  return readSessionCwd(session)
}

/**
 * 会话 id（`session.header.id`）。DSH 的 Session header 带 durable id
 * （e2e/日志用）；缺失时退化为空串（`$SESSION_ID` 语义，不阻断）。
 */
export function readSessionId(session: unknown): string {
  if (!isObject(session)) return ''
  const header = (session as { readonly header?: unknown }).header
  if (!isObject(header)) return ''
  const id = (header as { readonly id?: unknown }).id
  return typeof id === 'string' ? id : ''
}

/**
 * DSH's continuable-return guidance prefix, verbatim from the pinned install's
 * `withContinuableReturnGuidance` (dsh-subagent/lib/index.js:627-636):
 *
 *   `Your parent agent id is ${encodedParentId}. Before you finish, send your
 *    result to that agent with send_message({ agent_id: …, message: "…" }). …`
 *
 * The continuation prose CONTAINS the word pair "start work" ("…when a finding
 * changes what the parent should **start work**ing on…" is NOT the wording, but
 * the guidance's second sentence plus other prompt sections do produce the
 * bigram), which is one of {@link WORK_INTENT_MARKERS}. That is why
 * {@link readDelegationTaskText} cuts at this prefix instead of scanning the
 * whole claimed batch (see that function's note).
 */
export const RETURN_GUIDANCE_PREFIX = 'Your parent agent id is '

/**
 * 从 pre-step 载荷的 `messages` 里抽出**模型可见的任务文本**：每个 user
 * 消息的 `text` 内容块 join。非 user 消息、非 text 块、畸形条目一律跳过
 * （live 对象只读叶子，不复制、不序列化——纪律①）。
 */
export function readTaskText(payload: unknown): string {
  if (!isObject(payload)) return ''
  const messages = payload.messages
  if (!Array.isArray(messages)) return ''
  const texts: string[] = []
  for (const message of messages) {
    if (!isObject(message)) continue
    if (message.role !== 'user') continue
    const content = message.content
    if (!Array.isArray(content)) continue
    for (const block of content) {
      if (!isObject(block)) continue
      if (block.type !== 'text') continue
      const text = block.text
      if (typeof text === 'string' && text.length > 0) texts.push(text)
    }
  }
  return texts.join('\n').trim()
}

/**
 * 本次激活检测真正要看的文本：**委派自己的任务**，不是「本步认领的全部文本」。
 *
 * ⚠️ **这是 P3-T17 e2e 实测踩出的第二处假阳性修正**（第一处是 `ulw` 的子串匹配，
 * 见 {@link hasWorkIntent}）。`agent/pre-step` 的 `messages` 是**本步认领的
 * 全部消息**——首步之后它还会带上**别的插件注入的上下文**（`omo-agents` 的
 * hard-blocks / delegation-discipline 段、dsh 自己的 system-prompt 快照，以及
 * **本 hook 自己的 `ctx.jobs` 完成通知**）。实测两轮假阳性：
 *   * 第二轮 pre-step 把 hard-blocks 注入段当成任务文本（其中含
 *     `Start work only when …` 一类措辞）；
 *   * 第三轮 pre-step 把 **job 完成通知**当成任务文本——该通知的 label 恰好是
 *     `ulw-execute: alpha`，于是命中了意图表里的 `ulw-execute` 标记（自指假阳性）。
 * 上游的对应面是**命令模板的 prompt 文本**（一个明确的、唯一的输入），本移植的
 * 等价物就是「委派子会话收到的**那一条**、**由用户发起**的任务消息」，因此：
 *
 *   ① 跳过**非用户来源**的 user 消息（`source.kind !== 'user'`）——注入上下文、
 *      system-prompt 快照、job 通知全部不是「用户的任务表达」；本 hook 自己的注入
 *      带 `kind: 'omo-ulw-execute'`，同样落在这一侧（正向白名单只认 `'user'`）；
 *   ② 取第一条通过的 user 消息的文本块（= 委派的任务，见 dsh-tool-subagent
 *      构造的 `prompt` 块）；
 *   ③ 在 {@link RETURN_GUIDANCE_PREFIX} 处截断，去掉 dsh 追加的续作指引
 *      （那段指引不属于用户的意图表达）。
 *
 * 空结果 → 判定为 `no-task-text`（`decideUlwExecuteActivation` 的第三条），
 * 即「没拿到任务文本就不注入」——保守方向（漏注入 ≠ 错注入）。
 */
export function readDelegationTaskText(payload: unknown): string {
  if (!isObject(payload)) return ''
  const messages = payload.messages
  if (!Array.isArray(messages)) return ''
  for (const message of messages) {
    if (!isObject(message)) continue
    if (message.role !== 'user') continue
    if (!isUserAuthored(message)) continue
    const content = message.content
    if (!Array.isArray(content)) continue
    const texts: string[] = []
    for (const block of content) {
      if (!isObject(block)) continue
      if (block.type !== 'text') continue
      const text = block.text
      if (typeof text === 'string' && text.length > 0) texts.push(text)
    }
    const joined = texts.join('\n')
    if (joined.length === 0) continue
    const guidanceIndex = joined.indexOf(RETURN_GUIDANCE_PREFIX)
    const task = guidanceIndex >= 0 ? joined.slice(0, guidanceIndex) : joined
    return task.trim()
  }
  return ''
}

/**
 * true when a claimed message was authored by the USER side rather than by some
 * other producer. The rule is a POSITIVE whitelist on `source.kind === 'user'`,
 * so every other kind — upstream's unprefixed ones (`tool-jobs`,
 * `agent-instructions`, …) and OMO's own `omo-*` carriers alike — is excluded.
 * An ABSENT `source` returns true: this read face is deliberately permissive
 * toward hand-built/foreign payloads, and the unit suite pins that
 * (`tests/omo-hooks/ulw-execute.test.ts` ⑫ — a source-less user message still
 * yields its task text). Note that `keyword-detector/filters.ts`'s
 * `isUserAuthoredMessage` takes the OPPOSITE branch on an absent source; the
 * two are not the same rule despite the wording that has been used for both.
 */
function isUserAuthored(message: Record<string, unknown>): boolean {
  const source = message.source
  if (source === undefined) return true
  if (!isObject(source)) return false
  return (source as { readonly kind?: unknown }).kind === 'user'
}

/**
 * 本会话是否**已经**注入过（幂等审计的唯一真源 = 会话内日志）。上游的判据是
 * 「命令 pane 的 text part 里已有 CONTEXT_INFO_MARKER」（start-work-hook.ts:224），
 * 落点就是**已入队的消息文本**；DSH 的等价物 = 会话日志里已有一条 user 消息
 * 带该 marker。
 *
 * 与 registrar 的会话内守卫的关系：`injected`（`WeakMap<object, true>`）是 O(1) 的
 * **热路径**短路——每个会话在**本进程内**首次注入后打标，keyed 会话对象、随 fiber
 * 回收；本审计是**跨重启/冷续**的兜底真源（会话日志持久）。注册面把两者接成
 * **或**：**任一**命中即跳过注入（见 listener 的短路条件与单测两条各自独立触发的
 * 用例）——保守方向（漏注入 ≠ 重复注入）。
 */
export function hasContextMarkerInSession(session: unknown): boolean {
  if (!isObject(session)) return false
  const s = session as SessionLike
  let events: readonly unknown[]
  try {
    if (typeof s.ownEvents === 'function') events = s.ownEvents()
    else if (typeof s.snapshotEvents === 'function') events = s.snapshotEvents()
    else return false
  } catch {
    return false
  }
  for (const event of events) {
    if (!isObject(event)) continue
    if ((event as { readonly type?: unknown }).type !== 'user/message') continue
    const data = (event as { readonly data?: unknown }).data
    if (!isObject(data)) continue
    const content = data.content
    if (!Array.isArray(content)) continue
    for (const block of content) {
      if (!isObject(block)) continue
      const text = block.text
      if (typeof text === 'string' && text.includes(ULW_EXECUTE_CONTEXT_MARKER)) return true
    }
  }
  return false
}

// ── boulder 投影（S-1 的落地：会话内事实，非磁盘） ──────────────────────────

/**
 * 本会话的 work 身份（descriptor 的 label，一次 descriptor 扫描的副产物）。
 * **不是**上游的 `plan_name`：DSH 的委派 label 是模型自填的 `description`
 * （dsh-tool-subagent），因此它只用作**日志/观测**，绝不参与「哪个计划」的判定
 * （计划身份只能来自计划文件本身）。
 *
 * 导出是为了让单测能直接钉住这条「label 只观测不判定」的契约；listener 走的是
 * `readDescriptorIdentity(...).label`（同一次扫描，不重复读 `ownEvents()`）。
 */
export function readWorkLabel(session: unknown): string | undefined {
  return readDescriptorIdentity(session).label
}

/**
 * S-1 的落地形态：DSH 侧没有 `.omo/boulder.json` 的读者，故 boulder 投影的
 * **默认**是空的（= 「没有已知的活动 work」），判定树因此走计划发现主干。
 *
 * 保留为函数（而不是直接内联 `EMPTY_BOULDER_VIEW`）是为了让「未来接上会话内
 * work 状态」有一个唯一接缝：本函数是唯一构造 `BoulderView` 的地方。
 */
export function readBoulderView(_session: unknown): BoulderView {
  return EMPTY_BOULDER_VIEW
}

// ── listener ────────────────────────────────────────────────────────────────

/** listener 的依赖缝（单测注入，registrar 用真实实现）。 */
export interface UlwExecuteDeps {
  /** apply 时预构建的静态文本块表（纪律③）。 */
  readonly blocks: StaticTextBlocks
  /**
   * 计划清单的**读取缝**。计划清单是唯一真正需要读盘的输入：`.omo/plans/*.md`
   * 的进度来自文件内容，而上游 `getPlanProgress` 同样是「每次问就现读」
   * （boulder-state plan-progress.ts:35-51，无缓存）。
   *
   * ⚠️ **纪律③的实测边界（登记在案，不静默放宽）**：`apply()` 时**拿不到**会话
   * 的工作区根——插件的 `process.cwd()` 是 dsh 服务的启动目录，而本 hook 要读的
   * 是**子会话 header 的 cwd**（委派子会话的 cwd 由父会话复制，两者不必等于
   * 服务启动目录；e2e 沙箱里也确实不同）。因此本移植把读面做成**按 cwd 记忆化**：
   * 某个工作区根**首次**被某个 atlas 会话看到时读一次（`readPlanInventory`），
   * 之后同一 cwd 的每一次 pre-step 都命中内存缓存，**不再触盘**。即本 listener
   * 对每个工作区根在**每个缓存寿命内**只读一次盘，而不是每步一次——这正是纪律③
   * 要防的「每步 I/O 与不可预期延迟」；完全零读盘在此处会让计划发现（本模块的
   * 核心语义）无输入。
   * 首个读点另打一行 `inventory loaded` 日志，使这条边界在运行时可审计。
   * 单测注入固定清单（零 I/O 与真实读盘两条路径都有覆盖）。
   *
   * ⚠️ **缓存的失效边界（PR #9 评审 F3）**：与 fiber 同寿的 Map 若永不失效，
   * 长命 dsh/web 进程里「同一个 cwd 第一次激活后新建/改写的计划」永远不可见，
   * 偏离上游「每次激活重读清单」的语义。失效点是 `session/disposed`：registrar 在
   * 该事件上按 cwd 调用 {@link PlanInventoryReader.invalidate}，于是**下一次**激活
   * （新子会话、同一工作区根）重新触盘。按 cwd 而不是按 session 失效，是因为缓存
   * 的键就是 cwd，而 cwd 会跨会话复用；这也意味着一个会话 dispose 只丢掉它自己
   * 工作区的那一条记忆，其他工作区不受影响。
   */
  readonly inventoryFor: (directory: string) => PlanInventory
  /** 读取当前 jobs surface（延迟获取的落地值；缺席为 undefined）。 */
  readonly readJobs: () => JobsSurface | undefined
  /** 诊断口（registrar 传 console.warn；单测传收集器）。 */
  readonly log: (line: string) => void
  /**
   * T2a：延迟获取的 `workingDirectory` 服务（**提供者**而不是值——服务可能与本
   * 插件同批创建，注册时 `get` 还是 undefined）。缺席＝回退 `header.cwd`；单测
   * 夹具不提供它也保持合法。
   */
  readonly readWorkingDirectory?: () => WorkingDirectorySurface | undefined
  /**
   * T6-B2：延迟获取的 **effective-preset 读面**（提供者而不是值——`agentPresets`
   * registry 可能与本插件同批创建，注册期 `ctx.get` 还是 undefined；晚到的 inject
   * 回调必须能让消费点看见，否则新形 child 会被永久判成 legacy 而漏判）。
   * 缺席＝只走 legacy persona 回退＝T6 之前的行为（fail-open，见 identity.ts）。
   */
  readonly readIdentityProjections?: () => PresetProjectionsLike | undefined
  /** 载荷没有自带 `signal` 时给 `ensure` 用的注册期取消（见 {@link resolveEffectiveCwd}）。 */
  readonly fallbackSignal?: AbortSignal
  /** 本会话用过的 effective cwd 记账（T2a 缓存键失效的唯一来源；缺席＝不记账）。 */
  readonly rememberCwd?: (session: unknown, cwd: string) => void
  /** 时钟（单测可注入固定值；生产用 `new Date().toISOString()`）。 */
  readonly now: () => string
}

/**
 * {@link createInventoryReader} 的读面 + 失效面。把失效做成**显式方法**而不是
 * 内部定时器/TTL，是为了让「什么时候允许丢掉记忆」成为调用方（registrar）的
 * 一个可审计决定：本移植只在 `session/disposed` 上丢掉对应 cwd。
 */
export interface PlanInventoryReader {
  /** 按 cwd 记忆化的读面（{@link UlwExecuteDeps.inventoryFor}）。 */
  readonly inventoryFor: (directory: string) => PlanInventory
  /**
   * 丢弃某个 cwd 的记忆化清单：该 cwd 的**下一次**读取重新触盘。`session/disposed`
   * 是生产上的唯一调用点（PR #9 评审 F3）。
   */
  readonly invalidate: (directory: string) => void
  /** 丢弃全部记忆（fiber 销毁的兜底面 / 测试用）。 */
  readonly clear: () => void
}

/**
 * 按 cwd 记忆化的计划清单读取器（见 {@link UlwExecuteDeps.inventoryFor}）。
 * 缓存是 registrar 闭包里的一个 Map（fiber 作用域，随插件销毁）；键是会话的
 * 工作区根，值是**已解析的清单**（不含任何 live 对象）。`onFirstLoad` 在该键
 * **首次**被读取后回调一次（调用方据此打审计日志），缓存命中时不回调。
 *
 * 清单**不随进程永久有效**：调用方在计划可能变更的边界按 cwd 调
 * {@link PlanInventoryReader.invalidate}（本移植的边界是 `session/disposed`），
 * 于是「同一 cwd 只读一次」不再是永久不变量，而只是「一次缓存寿命内读一次」。
 */
export function createInventoryReader(
  read: (directory: string) => PlanInventory,
  onFirstLoad?: (directory: string, inventory: PlanInventory) => void,
): PlanInventoryReader {
  const cache = new Map<string, PlanInventory>()
  const inventoryFor = (directory: string): PlanInventory => {
    const cached = cache.get(directory)
    if (cached !== undefined) return cached
    let inventory: PlanInventory
    try {
      inventory = read(directory)
    } catch {
      inventory = EMPTY_PLAN_INVENTORY
    }
    cache.set(directory, inventory)
    if (onFirstLoad !== undefined) {
      try {
        onFirstLoad(directory, inventory)
      } catch {
        // 审计日志不值得一次 pre-step 失败。
      }
    }
    return inventory
  }
  return {
    inventoryFor,
    invalidate: (directory) => {
      cache.delete(directory)
    },
    clear: () => {
      cache.clear()
    },
  }
}

/** `agent/pre-step` waterfall listener 的签名（返回未知值给 driver）。 */
export type PreStepListener = (payload: unknown, next: unknown) => Promise<unknown>

/** 一行诊断（稳定、可 grep，与 boot marker 区分）。 */
export function formatUlwExecuteLine(what: string): string {
  return `[omo-hooks] ${ULW_EXECUTE_ID}: ${what}`
}

/** jobs 缺席的 NOTE 行（loud-but-non-fatal；注册测试逐字钉死）。 */
export const JOBS_MISSING_NOTE =
  `[omo-hooks] ${ULW_EXECUTE_ID} NOTE: jobs service never appeared; `
  + 'work-session registration degraded to the notepad scaffold only'

/** 吞掉的失败行。 */
export function formatUlwExecuteFailureLine(what: string, err: unknown): string {
  return `[omo-hooks] ${ULW_EXECUTE_ID}: ${what}: ${describeError(err)}`
}

/** 一次日志调用绝不能让一步失败（纪律②）。 */
function logSafely(deps: UlwExecuteDeps, line: string): void {
  try {
    deps.log(line)
  } catch {
    // 诊断不值得一次 turn/step 失败。
  }
}

/**
 * 构造 `agent/pre-step` listener。幂等守卫是**闭包内的 WeakMap**
 * （keyed 会话对象 → 已注入标记），随 fiber 回收（纪律⑤）；它只加速，
 * 真源仍是会话日志里的 marker（`hasContextMarkerInSession`）。
 *
 * 返回 `void` 语义：永远 `return next()`（waterfall 合同），效果是
 * `agent.inject(...)` 的**副作用**（把上下文排到下一个 pre-step）。
 */
export function createUlwExecuteListener(deps: UlwExecuteDeps): PreStepListener {
  const injected = new WeakMap<object, true>()
  // T2a：回退 NOTE 每个 listener 实例最多一行——「服务缺席」是部署事实，不是每步
  // 都要重复的事件；ensure 抛错同样只响一次，之后安静走 header.cwd。
  let noted = false
  const noteOnce = (line: string): void => {
    if (noted) return
    noted = true
    logSafely(deps, line)
  }
  return async (payload, next) => {
    const delegate = next as PreStepNextLike
    // The `next()` calls are deliberately OUTSIDE the try (discipline ②, the
    // directory-readme-injector.ts:528-550 precedent). A cordis waterfall `next`
    // advances the callback queue on EVERY call, so a `delegate()` inside the try
    // would route a *downstream* throw into this catch, re-enter the waterfall a
    // second time, and — when that second call succeeds — swallow the real
    // downstream error (the F-1 defect). The body's own logic lives in
    // `runUlwExecuteStep`, which contains no `next()` call at all; the two
    // mutually exclusive delegates below (catch = fail open, fall-through =
    // success) make `next()` run exactly once per invocation.
    try {
      await runUlwExecuteStep(deps, payload, injected, noteOnce)
    } catch (err) {
      // FAIL OPEN（纪律②）：pre-step 抛错会让整步失败；不注入是安全方向。
      logSafely(deps, formatUlwExecuteFailureLine('listener failed', err))
      return await delegate()
    }
    return await delegate()
  }
}

/**
 * The listener's OWN logic, deliberately free of any `next()` call (F-1): it runs
 * inside the fail-open try, its early exits are plain `return`s, and the single
 * `next()` call happens in the caller after this resolves. Splitting it out is
 * what makes "next() 永远在 try 之外" structurally true instead of a comment.
 *
 * Per-event descriptor read (one `ownEvents()` pass per pre-step, never two): the
 * identity gate and the job label read the SAME descriptor, and a second scan per
 * step would be pure waste on the hot path. `workLabel` is a local, so no state
 * leaks across steps (纪律⑤).
 */
async function runUlwExecuteStep(
  deps: UlwExecuteDeps,
  payload: unknown,
  injected: WeakMap<object, true>,
  noteOnce: (line: string) => void,
): Promise<void> {
  const agent = readPreStepAgent(payload)
  if (agent === undefined || typeof agent.inject !== 'function') return
  const session = readAgentSession(agent)
  // T6-B2：身份判定改接 B1 的唯一数据层（经 `readAtlasIdentity` 包装，它顺手取
  // label）。旧的 `readDescriptorIdentity` 单腿在 rc.2 上对新形恒不可判（activation
  // descriptor 无 persona，Q-4 §a/F-5）；新源先判 child 再看 effective preset，
  // legacy persona 只在 preset 不在已知子 preset 集内时回退。
  const identity = readAtlasIdentity(session, {
    knownChildPresetIds: ULW_KNOWN_CHILD_PRESET_IDS,
    projections: deps.readIdentityProjections?.(),
  })
  if (!identity.found) {
    // 身份不可判定：绝大多数是**主会话**（`header.origin` 缺席 ⇒ `child:false`），
    // 本 hook 不适用（上游的对应形态是「没有命令 marker」）。不记日志——这是绝大多数
    // pre-step 的常态。
    //
    // ⚠️ 剩下的静默形态是 `undecidable` child（child 但投影面读不到 preset、descriptor
    // 又不带 persona）——**这是 fail-open（纪律②），不是正确判定**：它降级为「不触发」，
    // 绝不「对所有人触发」。已在 identity.ts 头部登记。
    return
  }
  const workLabel = identity.label
  const alreadyInjected = (isObject(session) && injected.has(session))
    || hasContextMarkerInSession(session)
  const taskText = readDelegationTaskText(payload)
  // 两形并联（preset 形 + legacy persona 形），见 `isAtlasIdentity`。
  const needsContext = !alreadyInjected && isAtlasIdentity(identity)
  // T2a：目录解析提到构建上下文**之前**，解析结果作参传给 `buildContextTextFor`
  // （那个函数因此保持纯函数：它不再读 `session.header.cwd`，只接收目录）。
  // 只在真的需要构建上下文时才 ensure——非 atlas / 已注入的绝大多数 pre-step
  // 不该为一份用不上的目录多打一次服务调用。
  const effectiveCwd = needsContext
    ? await resolveEffectiveCwd(payload, agent, session, deps, noteOnce)
    : undefined
  if (needsContext && effectiveCwd !== undefined) deps.rememberCwd?.(session, effectiveCwd)
  const built = needsContext
    ? buildContextTextFor(deps, session, taskText, effectiveCwd)
    : { text: '', selection: undefined, directory: '' }
  const decision = decideUlwExecuteActivation({
    persona: identity.persona,
    presetId: identity.presetId,
    taskText,
    alreadyInjected,
    contextText: built.text,
  })
  // ⚠️ 副作用必须在**决定注入之后**才落地（P3-T17 e2e 实测的 runaway）：
  // 早期版本把 `runPlanSelection` 放在构建上下文里（= 每次 pre-step 都跑），
  // 于是「跳过注入」的会话也在反复注册 `ctx.jobs` work session；每个 job 立即
  // 结算又给该会话投递一条完成通知 → 新的 pre-step → 再注册……形成**自激循环**
  // （无意图对照场景实测 268 步、job 号一路涨到 ulw-execute-268）。
  // 上游同形：只有**选中计划**的那几个分支才 `writeBoulderState` /
  // `ensureNotepadScaffold`，而选中分支必然产出非空 contextInfo 并被注入。
  if (decision.kind === 'skip') {
    logSafely(deps, formatUlwExecuteLine(`skipped: ${decision.reason}`))
    return
  }

  logSafely(deps, formatUlwExecuteLine(`branch=${built.branch ?? '(none)'}`))
  runPlanSelection(
    deps,
    session,
    agent,
    built.directory,
    readSessionId(session),
    built.selection,
    workLabel,
  )
  agent.inject(buildInjectionMessage(decision.text))
  if (isObject(session)) injected.set(session, true)
  logSafely(deps, formatUlwExecuteLine(`context injected (${decision.text.length} chars)`))
}

/**
 * 算上下文文档 + 把「计划选择」的副作用（notepad 脚手架 + jobs work session）
 * 落到注册的 jobs surface 上。所有 I/O 都在 `startWorkJob`（写脚手架）里，
 * 且只在**选中了计划**的这一趟发生（上游同形：只有选计划的三个分支写 state）。
 */
function buildContextTextFor(
  deps: UlwExecuteDeps,
  session: unknown,
  taskText: string,
  cwd: string | undefined,
): {
  readonly text: string
  readonly selection: PlanSelection | undefined
  readonly directory: string
  readonly branch?: string
} {
  // T2a：`cwd` 是**入参**（调用方在 pre-step 里解析出的 effective cwd：rc.2 =
  // `workingDirectory.ensure` 的返回值，0.2.0-rc.2 = `header.cwd` 回退）。本函数
  // 因此仍是纯函数——它不再自己碰会话身份。
  if (cwd === undefined) {
    // 没有工作区根 → 计划发现无输入 → 空文档（判定树会返回 no-plans 文案，
    // 但空 cwd 连 `.omo/plans` 都拼不出来，直接短路比伪造一个路径诚实）。
    return { text: '', selection: undefined, directory: '' }
  }
  const sessionId = readSessionId(session)
  const timestamp = deps.now()
  const request = parseUserRequestFor(taskText)
  const result = buildWorkContextDocument({
    blocks: deps.blocks,
    sessionId,
    timestamp,
    directory: cwd,
    activeAgent: 'atlas',
    inventory: deps.inventoryFor(cwd).entries,
    explicitPlanName: request.planName,
    explicitWorktreePath: request.explicitWorktreePath,
    makePr: request.makePr,
    ship: request.ship,
    // S-1：无偏好计划（会话历史读面未移植）。
    preferredPlanPath: null,
    boulder: readBoulderView(session),
    // S-2：`--worktree <path>` 的校验 = 非空即接受（不做 git 探测）。
    validateWorktree: (candidate) => (candidate.trim().length > 0 ? candidate.trim() : undefined),
  })
  return { text: result.text, selection: result.selectPlan, directory: cwd, branch: result.branch }
}

/**
 * 从任务文本解析出上游 `parseUserRequest` 的四元组，**且区分两种输入形态**
 * （P3-T1 §3 C-2 的落地处置）：
 *
 *   * **Phase 4 形态**：任务文本真的带 `<user-request>…</user-request>` 标签
 *     （命令模板产物）→ 直接交给 `parseUserRequest`，上游语义逐字成立
 *     （planName / --worktree / --make-pr / --ship 全部生效）。
 *   * **Phase 3 形态**：**没有**标签 → 上游的解析器无从下手（它会返回
 *     `EMPTY_REQUEST`），而此时把**整段任务文本**当作计划名是**错的**：委派
 *     prompt 是一段自然语言（"start work on the plan: read it and begin
 *     execution"），把它当计划名会让判定树走进「计划未找到 → 只有唯一未完成
 *     计划 → 兜底选中」的分支，并给用户可见文案塞进一条**虚假的**
 *     `**Reason**: Only incomplete plan available after "<整段话>" did not match
 *     any plan`。故 Phase 3 形态下本函数返回 `EMPTY_REQUEST`（= **无显式计划
 *     名、无 flag**），判定树因此走它的自然主干：无活动 work → 计划发现 →
 *     唯一未完成计划自动选中 / 多计划询问。这正是本阶段定义的语义，也让
 *     `--worktree` / `--make-pr` / `--ship` 三个 flag 在 Phase 3 **不生效**
 *     （它们是 Phase 4 命令面参数；本文件头部 S-2 已把 worktree 探测登记为跳过段）。
 *
 * 两个形态都由单测钉死；Phase 4 模板落地后**无需改动**本函数。
 */
export function parseUserRequestFor(taskText: string): ParsedUserRequest {
  if (!hasUserRequestTag(taskText)) return EMPTY_REQUEST
  return parseUserRequest(taskText)
}

/**
 * 执行计划选择的副作用（上游 `createNewWorkOrInitialize` /
 * `buildAutoSelectedPlanContextWithStateInit`）。任何失败都只记一行、绝不上抛
 * （纪律②：注入已决定，副作用失败不能吃掉它）。
 */
function runPlanSelection(
  deps: UlwExecuteDeps,
  session: unknown,
  agent: PreStepAgentLike,
  cwd: string,
  sessionId: string,
  selection: PlanSelection | undefined,
  workLabel: string | undefined,
): void {
  if (selection === undefined) return
  try {
    const planName = planNameOf(selection.planPath)
    const jobs = deps.readJobs()
    const result = startWorkJob({
      jobs,
      directory: cwd,
      planName,
      sessionId,
      // `owner` 的形状由 `startWorkJob` 内部按共享身份标记 `dshRuntimeShape(jobs)`
      // 分叉（P4.5-T4 **C2**）；调用点两个值都照旧提供、零判断：
      //   * **[0.1.5]** 用这里的 `agent` —— `JobStart.owner` 要求**活 Agent 实例**
      //     （"The instance must be the one currently registered under its agent
      //     id"，dsh-jobs/lib/types/types.d.ts:48-55 — P3-T17-era reading, H2
      //     unre-verified），不是它的 session；传 session 会被预检拒绝；
      //   * **[0.2.x]** 用上面的 `sessionId` 字符串 —— `JobSpec.owner?: SessionId`
      //     （packages/jobs/jobs/src/types.ts:131-137）要的就是会话 id，registry
      //     自己拿它去 `agents.get(session)` 找活实例
      //     （packages/jobs/jobs-local/src/index.ts:357-367）；传 Agent 对象反而
      //     查不到 → `:365` 预检拒绝 → 永久降级。
      // 两代各自传错都会静默失效，所以形状由 live-state 的测试逐字钉死。
      agent,
      // 诊断汇（P4.5-T4 **C4**）：`StartWorkJobResult` 被 **C5** 冻结成三个字段，
      // 「服务缺席 / 预检拒绝 / 真实启动失败」三态在返回值上只剩两比特，分不出
      // 后两者——不传这个汇，复核 §3.2-3 点名的「日志依旧干净」病灶就还在。
      log: (line) => logSafely(deps, line),
    })
    // `[jobs absent]` 只在服务**真的不在**时说；在场但被拒/真失败时改说
    // `[degraded]`，否则这一行会把「registry 拒了我的声明」报成「没装 jobs」——
    // 那正是 §3.2-3 的病灶。既有 v1 降级用例断言的 `[jobs absent]` 语义不变
    // （那条用例的 jobs 本来就是 undefined）。
    const degradedNote = result.degraded
      ? (jobs === undefined ? ' [jobs absent]' : ' [degraded: see the startWorkJob line above]')
      : ''
    logSafely(deps, formatUlwExecuteLine(
      `work session ${result.jobId ?? '(no jobs)'} plan=${planName}`
      + ` notepad=${result.scaffold.created.length} created`
      + `/${result.scaffold.skipped.length} skipped`
      + degradedNote
      + (workLabel !== undefined ? ` label="${workLabel}"` : ''),
    ))
  } catch (err) {
    logSafely(deps, formatUlwExecuteFailureLine('plan selection failed', err))
  }
}

/** 计划文件名（去 `.md`）；与 plan-discovery 的 `getPlanName` 同语义。 */
export function planNameOf(planPath: string): string {
  const normalized = planPath.replace(/\\/g, '/')
  const base = normalized.slice(normalized.lastIndexOf('/') + 1)
  return base.endsWith('.md') ? base.slice(0, -'.md'.length) : base
}

// ── 注册 ────────────────────────────────────────────────────────────────────

/**
 * 读取 `ctx.get('jobs')`（严格读；缺席 ⇒ 降级路径）。与
 * background-notification 的 `readJobsService` 同形。
 */
export function readJobsService(ctx: HooksRegistrationContext): JobsSurface | undefined {
  if (typeof ctx.get !== 'function') return undefined
  const jobs = ctx.get('jobs')
  return isJobsSurface(jobs) ? jobs : undefined
}

/**
 * 本 registrar。上游 20 文件 → 1 个 pre-step listener + 1 个 jobs 延迟获取 +
 * 1 个 `session/disposed` 清理（纪律⑤：幂等守卫随会话回收；**同时**按 cwd 失效
 * 计划清单缓存，见 {@link PlanInventoryReader.invalidate}）。
 *
 * `entry.event`（manifest 的 PRIMARY event = `agent/pre-step`）是唯一事件来源；
 * 本文件不写第二个事件字面量（纪律④）。`session/disposed` 是生命周期事件，
 * 不是本 hook 的替代主事件（与 prometheus-md-only.ts:749 的形态一致）。
 */
/**
 * workingDirectory 注册末尾**不可观测**的 NOTE 行（D-T2aB2-T1 + R2-I-3 文案收口；
 * 与 JOBS_MISSING_NOTE 同形态、注册测试逐字钉死）。注册末尾句柄仍为 undefined
 * （含 0.2.0-rc.2 实测的 never-fires 形态，raw
 * `.omo/evidence/p65t2a/b2/inject-absence-probe.out.txt`）时经 `console.warn`
 * 恰好一次——**语义是"not observable at registration"，不是缺席终判**：若后续
 * inject 回调观测到服务在场，消费点切到 ensure 读数并打 service observed 行，
 * 本 NOTE 不追发、也不回收；不是每次读取（apply 期的 console.log 流被
 * registration.test.ts 逐字钉死，故走 warn 通道）。
 */
export const WORKING_DIRECTORY_MISSING_NOTE =
  `[omo-hooks] ${ULW_EXECUTE_ID} NOTE: workingDirectory service not observable at registration; `
  + 'effective cwd falls back to session.header.cwd unless a later inject callback observes it (this note is not re-emitted)'

/**
 * T6-B2：注册末尾 **effective-preset 读面仍不可观测** 的 NOTE 行（与
 * `WORKING_DIRECTORY_MISSING_NOTE` / `JOBS_MISSING_NOTE` 同形态：一次注册恰好一行，
 * `console.warn` 通道，永不 per-read）。语义同样是 **"not observable at registration"，
 * 不是缺席终判**——晚到的 inject 回调若观测到 `agentPresets`/`sessionProjections`，
 * 消费点切到 preset 腿并打 `effective-preset face observed` 行，本 NOTE 不追发也不回收。
 *
 * 为什么这条 NOTE 必须存在：面缺席时 atlas 判定只剩 legacy persona 回退，而 rc.2 的
 * activation descriptor **不带 persona**（Q-4 §a/F-5）⇒ 新形 atlas child **漏判且静默**。
 * 没有这行，那个降级就完全没有可观测痕迹（fail-open 必须 loud，纪律②）。
 */
export const IDENTITY_PRESET_PROJECTIONS_MISSING_NOTE =
  `[omo-hooks] ${ULW_EXECUTE_ID} NOTE: effective-preset face (agentPresets/sessionProjections) not observable at registration; `
  + 'atlas child detection degrades to the legacy descriptor-persona fallback and cannot see rc.2 children unless a later inject callback observes it (this note is not re-emitted)'

export const registerUlwExecute: HookRegistrar = (
  ctx: HooksRegistrationContext,
  entry: HookManifestEntry,
) => {
  // 纪律③的静态半：静态文本块在 apply() 时构建一次（纯常量函数）；
  // 计划清单走按 cwd 记忆化的读面（见 UlwExecuteDeps.inventoryFor —— 每个工作区
  // 根首次现形时读一次并打一行审计日志，之后的 pre-step 不再触盘）。
  const inventory = createInventoryReader(readPlanInventory, (directory, loaded) => {
    console.warn(formatUlwExecuteLine(
      `inventory loaded for ${directory}: ${loaded.entries.length} plan(s)`
      + ` (${loaded.scannedDirs.length} dir(s) scanned)`,
    ))
  })
  const blocks = buildStaticTextBlocks()

  // T2a：**缓存键＝解析出的 effective cwd**（不是 `header.cwd`）。`cd` 之后的第一
  // 次激活因此以新目录为键、读到新目录的清单；旧目录的记忆仍然各归其键，不会把
  // 上一处的清单当成这一处的。
  //
  // 失效＝per-session WeakMap（会话对象 → 本会话用过的 effective cwd 集合），
  // `session/disposed` 时逐键 invalidate：语义仍是「按工作区根丢弃记忆」，只是
  // 比旧实现精确——旧实现只记得 `header.cwd` 这一个键，`cd` 过的会话 dispose 后
  // 它在别处生成的键就永久留在 Map 里（陈旧清单能活得比会话久）。
  const usedCwds = new WeakMap<object, Set<string>>()

  // T2a：`workingDirectory` 延迟获取，与下面的 `jobs` 完全同形（同一 loader 竞争，
  // 见 background-notification 的 WHY 段）。**必须是提供者闭包而不是值**：注入回调
  // 晚于这里构建 deps。缺席＝回退 `header.cwd`——当前 pin 的 0.2.0-rc.2 就没有这个
  // 服务（实测 `inject` 不抛不回调、`get` 为 undefined），required 会让整行注册失败。
  let workingDirectory = readWorkingDirectorySurface(
    typeof ctx.get === 'function' ? ctx.get('workingDirectory') : undefined,
  )
  // D-T2aB2-T1：注册期**一次性**旗标，覆盖三种缺席形态（get 未命中 /
  // inject 回调触发但无服务 / never-fires）。声明在 inject 武装之前，
  // 两个发射点共享同一旗标，保证任何形态下都恰好一行。
  let wdMissingNoted = false
  const noteWorkingDirectoryMissing = (): void => {
    if (wdMissingNoted || workingDirectory !== undefined) return
    wdMissingNoted = true
    try {
      console.warn(WORKING_DIRECTORY_MISSING_NOTE)
    } catch {
      // 诊断绝不让注册失败（纪律②）。
    }
  }
  if (workingDirectory === undefined && typeof ctx.inject === 'function') {
    try {
      ctx.inject(['workingDirectory'], (injected) => {
        const discovered = readWorkingDirectorySurface(injected.workingDirectory)
          ?? readWorkingDirectorySurface(typeof injected.get === 'function' ? injected.get('workingDirectory') : undefined)
        if (discovered !== undefined) {
          workingDirectory = discovered
          console.log(formatUlwExecuteLine('workingDirectory service observed; effective cwd read from ensure()'))
          return
        }
        noteWorkingDirectoryMissing()
      })
    } catch (err) {
      console.warn(formatUlwExecuteFailureLine('ctx.inject("workingDirectory") failed', err))
    }
  }

  // 注册期取消：pre-step 载荷在 rc.2 上自带 signal（dsh-agent-loop :698-703），
  // 这里只兜住载荷没带的情形；`ctx.effect` 让它随本插件 fiber 中止（纪律①：
  // 注册的东西随 fiber 回收，不常驻）。
  const disposal = new AbortController()
  if (typeof ctx.effect === 'function') ctx.effect(() => () => disposal.abort())

  let jobs = readJobsService(ctx)
  if (jobs === undefined && typeof ctx.inject === 'function') {
    try {
      ctx.inject(['jobs'], (injected) => {
        const discovered = isJobsSurface(injected.jobs)
          ? injected.jobs
          : (typeof injected.get === 'function' ? injected.get('jobs') : undefined)
        if (isJobsSurface(discovered)) {
          jobs = discovered
          console.log(formatUlwExecuteLine('jobs service observed; work-session registration live'))
          return
        }
        console.log(JOBS_MISSING_NOTE)
      })
    } catch (err) {
      console.warn(formatUlwExecuteFailureLine('ctx.inject("jobs") failed', err))
    }
  } else if (jobs === undefined) {
    console.log(JOBS_MISSING_NOTE)
  }

  // ── T6-B2：effective-preset 读面的延迟获取（与上面 `jobs`/`workingDirectory` 同形）──
  // 为什么必须延迟而不是注册期一次性 `ctx.get`：rc.2 的 `agentPresets` registry 可能
  // 与本插件同批创建，注册期严格读为 undefined（cordis `get` 对未 ACTIVE 的 fiber 返回
  // undefined）。一次性获面 ⇒ 整个进程生命周期只走 legacy persona 回退 ⇒ 而 rc.2 的
  // activation descriptor **不带 persona**（Q-4 §a/F-5）⇒ **新形 atlas child 永久漏判**
  // （静默 fail-open，正是 T6 要修的 P1）。晚到的 inject 回调刷新这个变量，消费点经
  // 提供者闭包现读，于是「晚可见」不再等于「永不可见」。
  let identityProjections = narrowPresetProjections(
    typeof ctx.get === 'function' ? ctx.get('agentPresets') : undefined,
  ) ?? narrowPresetProjections(
    typeof ctx.get === 'function' ? ctx.get('sessionProjections') : undefined,
  )
  let identityFaceNoted = false
  const noteIdentityFaceMissing = (): void => {
    if (identityFaceNoted || identityProjections !== undefined) return
    identityFaceNoted = true
    try {
      console.warn(IDENTITY_PRESET_PROJECTIONS_MISSING_NOTE)
    } catch {
      // 诊断绝不让注册失败（纪律②）。
    }
  }
  if (identityProjections === undefined && typeof ctx.inject === 'function') {
    // 两个面各自一条臂：rc.2 只有 `agentPresets`、0.2.0 只有 `sessionProjections`，
    // 合成一条 inject 会在两版本上都永不触发（inject 要求列出的依赖全部在场）。
    for (const name of ['agentPresets', 'sessionProjections'] as const) {
      try {
        ctx.inject([name], (injected) => {
          const discovered = narrowPresetProjections(injected[name])
            ?? narrowPresetProjections(typeof injected.get === 'function' ? injected.get(name) : undefined)
          if (discovered === undefined) {
            noteIdentityFaceMissing()
            return
          }
          // **registry 面优先**（child-identity.ts 固定的分派序）：`sessionProjections`
          // 先到时不被 registry 之外的面覆盖，registry 晚到则翻案接管。
          if (name === 'agentPresets' || identityProjections === undefined) {
            identityProjections = discovered
          }
          console.log(formatUlwExecuteLine(`effective-preset face observed via "${name}"; atlas identity reads the preset lane`))
        })
      } catch (err) {
        console.warn(formatUlwExecuteFailureLine(`ctx.inject("${name}") failed`, err))
      }
    }
  }
  // 注册末尾：两个面都不可观测 ⇒ 恰好一行具名 NOTE（晚到的 inject 回调不追发也不
  // 回收）。缺这行，「新形 atlas 判不出」就没有任何可观测痕迹（纪律②）。
  noteIdentityFaceMissing()

  const listener = createUlwExecuteListener({
    blocks,
    inventoryFor: inventory.inventoryFor,
    readJobs: () => jobs,
    readWorkingDirectory: () => workingDirectory,
    readIdentityProjections: () => identityProjections,
    fallbackSignal: disposal.signal,
    rememberCwd: (session, cwd) => {
      if (typeof session !== 'object' || session === null) return
      const used = usedCwds.get(session) ?? new Set<string>()
      used.add(cwd)
      usedCwds.set(session, used)
    },
    log: (line) => console.warn(line),
    now: () => new Date().toISOString(),
  })

  ctx.on(entry.event, (payload, next) => listener(payload, next))

  // 幂等守卫的 WeakMap 是 listener 闭包内的；这条注册是**兜底**：将来若守卫
  // 改成强引用，会话回收的清理点已经就位（纪律⑤）。
  //
  // PR #9 评审 F3：它同时是**计划清单缓存的失效边界**。T2a 之后键是**effective
  // cwd**（rc.2 = `ensure` 返回值），所以失效不再是「猜一个 `header.cwd`」，而是
  // 逐键丢掉**本会话真的用过**的那些目录（`usedCwds`）；下一次同一目录的激活重新
  // 触盘，长命进程里新建/改写的计划因此可见。payload 是 `session/disposed(session)`
  // （dsh-session/lib/types/index.d.ts:50），畸形载荷只是少失效一次，绝不上抛。
  //
  // 仲裁注记（评审质疑①，PR #9 第二轮，按 T2a 新现实改写）：键是目录、会跨会话
  // 复用，所以一个会话 dispose 掉某个键时，**同一目录上的其他活会话**下一次
  // pre-step 会多读一次盘（一次 `readPlanInventory`）。这是**有意选择**，不是遗漏：
  // 失效按目录而不是按 session，是因为缓存的键就是目录；代价是每个幸存会话一次多余
  // 的读盘，方向与上游「每次激活重读清单」同向（多读不多用），不改变任何判定——
  // 失效只影响「何时再读」，不影响读到什么。
  //
  // **为什么本轮不需要订阅 `working-directory/change`**（任务书要求的显式分析）：
  //   ① 初值取不到——Q-9 钉死首次 `ensure` **不发** change 事件（新建会话投影已非
  //      null），靠事件建 cwd 会让消费端首帧死等，所以读值一律走 `ensure` 返回值；
  //   ② 变更基本不需要——**未注入会话**的 pre-step 每次都重新 `ensure` 取当前值，
  //      `cd` 之后的下一步自然落在新键上、读到新清单；不存在「事件未到而读到旧值」
  //      的窗口。**R1-M1 收窄的准确范围**：该「每次 pre-step 重新 ensure」只对
  //      **未注入会话**成立——`runUlwExecuteStep` 里 `needsContext = !alreadyInjected
  //      && isAtlasPersona(…)`，**已注入会话**经 needsContext 短路，ensure 根本不跑，
  //      同会话 `cd` 之后不产生新缓存键、不重读清单。这是注入幂等守卫的既有行为
  //      （同一会话不再二次注入；目录只在真要注入时才读），本注记如实登记该边界，
  //      不发明新行为；若 T2b/T8 要求「同会话重注入 / cd 后同会话跟进新键」，
  //      须先改守卫语义，另行裁决（测试钉住的是登记语义，不是新行为）。
  //   ③ 失效已经闭合——会话存活期间不同 cwd 各自独立键、各读各的，会话结束时
  //      `usedCwds` 逐键 invalidate（比旧实现多清掉的正是 `cd` 出来的键）。
  // 事件负载 `{cwd}` 也只带新值、不带会话身份（Q-9 §(b)），拿它做失效反而需要再反查
  // 会话，信息量不如现成的 `session/disposed`。⇒ 加订阅只会多一条状态同步路径，
  // 修不了任何真实缺陷；若将来缓存改成跨会话共享的长命快照，再回来补这一路。
  ctx.on('session/disposed', (session) => {
    if (typeof session !== 'object' || session === null) return
    const used = usedCwds.get(session)
    if (used === undefined) return
    for (const cwd of used) inventory.invalidate(cwd)
    usedCwds.delete(session)
  })
  // D-T2aB2-T1：注册末尾。get 未命中 / never-fires → 恰好这一行 NOTE；
  // 服务已经拿到（get 命中或 inject 回调已跑过并赋值）时是 no-op。
  noteWorkingDirectoryMissing()
}
