// team-create.ts — P5-T5 · team_create 工具（组建路径 + per-member 路由）。
//
// ── 语义移植声明（SEMANTIC PORT, NOT A COPY）────────────────────────────────
// 上游源路径（署名，OMO tag v4.19.4 = commit b072d279110bdda2c6ac2525d0d24dc54d16148a）：
//   - packages/omo-opencode/src/features/team-mode/tools/lifecycle-create-tool.ts
//     —— team_create 的工具骨架（参数 union、执行序「解析→校验→嵌套闸→
//     spawn→active」、错误冒泡形态）；逐字段语义在 Q1a-tools-lifecycle.md
//     §2/§3 对账（v1 收窄：inline_spec 单臂，teamName 命名 spec = 记差异，
//     manifest.ts team_create 行成文）。
//   - packages/omo-opencode/src/hooks/team-tool-gating/hook.ts
//     :102-108 —— 嵌套闸文案的真实出处：lead 与 member 都计入 participant，
//     `team_create denied: session is already a participant of team <id>` 的
//     语义逐字承载于本文件的 gate（Q1a §2.0 引文在档）。
//   - packages/senpi-task/src/team/spawn-members.ts:146-157 —— 成员 briefing
//     的 senpi 5 行版（identity / work-arrives-as-injected-messages /
//     report-to-lead-then-end-turn / no-child-delegation / wrap-up-summary）：
//     本文件的 buildTeamBriefingText 是其**语义移植**（DSH 载体措辞：注入
//     消息 = agent.inject 的 durable UserMessage，见「briefing 机制」段），
//     不是逐字复制；omo-opencode 的 member-guidance 版是**对照面**（其
//     「不再派生子女」纪律同一，载体不同）。
//   - packages/senpi-task/src/team/normalize.ts:40-42 —— 成员 label 惯例
//     `team:<teamRunId>:<memberName>`：本文件的 buildTeamMemberLabel 逐字
//     承载该词汇（fork (B) 沿用 senpi 命名空间，UI 上一眼可辨团队子女）。
//   - packages/omo-opencode/src/.../team-spec-input-normalizer.ts:127 ——
//     成员无 prompt 时的兜底初始指令语义：本文件以固定英文句承载（任务书
//     钉死默认句），不 import 上游件。
//
// ── briefing 机制：独立注入的 UserMessage，禁止并入 spawn prompt 正文 ──────
// 机制先例 = patches/omo-dsh/omo-agents/src/hard-blocks-injection.ts:134-141
// 的调用形状（origin==='subagent' 门 + agent.inject({id, role:'user',
// content:[{type:'text',text}], source:{kind, plugin, form:'instructions'}})），
// 本文件同构复用：
//   * source.kind = 'omo-team-briefing'（Q-8 的 canary 锚：成员会话日志里
//     briefing 帧的 source.kind 必须与 native 初始 prompt 帧的 kind:'user'
//     （dsh-subagent/lib/index.js:1738-1739 withContinuableReturnGuidance 的
//     盖章）可区分——两类帧各证各的，briefing 文本混进 kind:'user' 帧即
//     Q-8 违例）；
//   * 注入点在 agent/created 监听内（宿主对监听**串行 await**，
//     dsh-agent runtime-types.d.ts:139 区段），先于成员首个 pre-step——
//     briefing 必在成员第一次模型请求前入会话；
//   * **禁止并入 spawn prompt 正文**：request.prompt 只装调用方给的
//     member.prompt（缺省 = TEAM_MEMBER_DEFAULT_INITIAL_PROMPT），briefing
//     走独立注入帧——两帧两源，审计面才能分开「用户意图」与「运行时纪律」
//     （Q-8 §3 的分离命题；混装即无法证伪 briefing 是否泄漏进用户帧）。
//
// ── 执行链（任务书 P5-T5 钉死的五段序；T10 第 5 段双形分派）────────────────
// parse（T4 parseTeamSpec，object|JSON string 直吃）→ member-validator 逐
// 成员资格（拒绝具名、reason 原文冒泡为工具错误文本）→ 嵌套闸（participant
// 账查 team-state.ts，上游 hook.ts:102-108 文案）→ 状态机 creating → 逐成员
// 启动（legacy = startContinuable 三件套席位值；child-preset = 扁平
// startActivation {agentPreset, agentOptions}+delivery+name，T10 双形裁定见
// 下）→ active。首败回滚：任一成员启动拒绝 → 先翻 failed（嵌套闸即时松绑，
// lead 可重试）→ 已建成员逐个 interrupt（authority 'ancestor' 携 lead 活
// agent，dsh-subagent interrupt 的 lineage 校验语义）→ 新形逐成员 activation
// .dispose() + 整树兜底 drainDescendants([lead])、旧形 drainContinuableChildren
// 释放驻留句柄 → 工具错误文本点名失败成员与回滚计数。回滚自身 faults 不吞
// （并入错误文本，响亮优于静默）。
//
// childId 预留：randomUUID() 在 create 前入 store 成员索引（ContinuableStart
// .childId 的 caller-reserved 语义，types.d.ts:33-37「durable parent record
// provisioning before child materialization」）——agent/created 事件到达时
// participationOfMember 必已在场，按角色分发不竞态。startContinuable 返回的
// childId 与预留值不符 = 宿主违约，响亮抛（回滚链接管）。两形态同一断言：
// rc.2 扁平 startActivation 返回的 activation.childId 也必须等于预留值
// （T10 双形契约，plan §4.6）。
//
// ── P6.5-T10-B1 · 双形通道适配层（shape 分派落点 = TeamContinuableChannel）──
// `TeamContinuableChannel` 自本任务起是**双形通道**：
//   * legacy 形（0.2.0）：startContinuable / drainContinuableChildren 旧 API，
//     三件套（agentOptions/persona/toolFilter）随 request 包裹形逐格搬运——
//     本臂保留到 T12b（届时删旧分支，结构可达性由 shape 分派保证，非死代码）；
//   * child-preset 新形（0.2.2-rc.2）：扁平 startActivation——任务字段在顶层
//     （prompt/parent/agentOptions/agentPreset），**删除 persona/toolFilter**
//     （persona 文本由 T3 child preset 面承载：omo-agents child-presets.ts
//     personaRow 内嵌 buildAgentPersona 字节；deny 列表由子 preset 工具面
//     缺席替代——席位不再携带）+ delivery='parent' + 成员 leaf name +
//     逐成员精确 dispose + 整树兜底 drainDescendants([lead])。
// shape 来源（钉死裁定 T10-B1-①）：index.ts 组装点注入的 runtimeShape reader
// ——显式 row Config `runtimeShape`（team-row-config.ts）优先，其次是 T4-B1b
// 消费的 `omoRuntimeShape` stash（consumedRuntimeShape）；两者皆缺席 =
// fail-loud（T4 契约：缺席绝不静默降级，omo-hooks/index.ts:659-711 同族先例）。
// 直调三前提（T1-B3a，Q-5 实测钉死）：prompt 必为 **content-block 数组**
// （字符串不抛但被 withResultDeliveryGuidance 的 [...prompt] 静默字符化——
// assertTeamActivationSpec 一律拒）、label+signal 必传；service 句柄
// own={childId,dispose,messageId,name,result} **无 kind**（{kind:'activation'}
// 是工具面包装，句柄面不采）。
// delivery 裁定（钉死裁定 T10-B1-②）='parent'：与 T8 background-notification
// subagent 分支退役裁定自洽（该分支退役的前提正是 parent 收原生 name 化
// 完成通知，background-notification.ts:693-698/:777），团队不另建公告通道；
// 「create 后恰 1 条 name 化完成通知」的契约由 B3 e2e 验证。'caller' 不采用。
// name 策略（钉死裁定 T10-B1-③）：startActivation 传成员 leaf name
// （memberName）；DUPLICATE_AGENT_NAME（catalog 永久占位，Q-5 实测）
// fail-loud 给可行动错误；跨重启/重名冷恢复腿归 B3，本轮不造行为。
// 拆除面接缝（B2）：句柄账的家在 team-state.ts——成功 start 臂 `store
// .recordActivation` 记 name（sidecar 持久）+ handle（进程内），B2 经
// `store.retainedActivationHandles` 取逐成员精确 dispose 清单、终态经
// `store.forgetActivationHandles` 退账，另有通道的 drainDescendants 整树兜底
// 臂；本任务不改 team-delete/shutdown/omo-hooks。

import { randomUUID } from 'node:crypto'
import { parseTeamSpec } from '../team/team-spec.ts'
import {
  resolveTeamSeat,
  resolveTeamSeatActivation,
  type TeamSeatActivationRow,
  type TeamSeatTrio,
} from '../team/roster-seats.ts'
import {
  ACTIVE_TEAM_RUNTIME_STATUSES,
  TEAM_LEAD_SENTINEL,
  type TeamStateStore,
} from '../team/team-state.ts'

/** 工具名（manifest.ts team_create 行的 id 同一词汇）。 */
export const TEAM_CREATE_TOOL_NAME = 'team_create'

/** briefing 注入帧的 source.kind（Q-8 canary 锚）与 source.plugin。 */
export const TEAM_BRIEFING_SOURCE_KIND = 'omo-team-briefing'
export const TEAM_BRIEFING_SOURCE_PLUGIN = 'omo-team'

/**
 * 成员缺省初始指令（上游 team-spec-input-normalizer.ts:127 的兜底语义承载，
 * 任务书钉死英文句）。member.prompt 在场则原文用之——用户意图不改写。
 */
export const TEAM_MEMBER_DEFAULT_INITIAL_PROMPT =
  'Work on the assigned team task and report findings to the lead.'

/** 本文件的日志前缀（与 index.ts 的 `[omo-team]` 面区分：工具层事件独立前缀）。 */
const LOG_PREFIX = '[omo-team team_create]'

// ── 宿主面的最小结构化声明（零 @deepseek-ai import，duck-typed ctx 纪律）────
// 每个成员的形状都对照 dsh 安装件的真实类型收窄到本文件用得到的子集；
// 真实类型：dsh-subagent/lib/types/types.d.ts（ContinuableStartSpec/
// ContinuableStart/SubagentInterruptAuthority）与 dsh-agent/lib/types/
// runtime-types.d.ts（Agent.inject / agent/created payload / Agent.ctx）。

/** startContinuable.request 的结构化子集（SubagentStartRequest 去 label/signal/outputSchema）。 */
export interface TeamMemberStartRequest {
  readonly prompt: readonly { type: 'text'; text: string }[]
  readonly parent: TeamAgent
  readonly agentOptions?: { provider: string; model: string }
  readonly persona?: string
  readonly toolFilter?: { deny?: readonly string[]; allow?: readonly string[] }
  readonly maxDepth?: number
}

// ── T10 双形通道词汇（shape token 与 omo-agents runtime-shape.ts 的
// RuntimeShape/ConcertoCompositionShape 交叉等值——同一 tokens 表，
// tests/omo-team/team-channel-shape.test.ts 逐字钉死）─────────────────────

/** 运行时形态词汇（'legacy' = 0.2.0 旧 API；'child-preset' = 0.2.2-rc.2 扁平形）。 */
export type TeamRuntimeShape = 'legacy' | 'child-preset'

/** 形态来源（'explicit' = row Config 显式声明；'probe' = omoRuntimeShape 探测产物）。 */
export type TeamRuntimeShapeSource = 'explicit' | 'probe'

/** 已定形的 shape 判定（终态 token 才配进通道分派；'pending'/'failed' 非终态）。 */
export interface ResolvedTeamRuntimeShape {
  readonly shape: TeamRuntimeShape
  readonly source: TeamRuntimeShapeSource
}

/**
 * 新形（child-preset）扁平成员启动形——rc.2 `SubagentActivationSpec` 的
 * team 消费子集（types.d.ts:23-39 逐字对照）：任务字段在**顶层**，
 * 无 request 包裹、无 persona/toolFilter（新形删除，见文件头裁定）；
 * `delivery` 钉死 'parent'（裁定 T10-B1-②）；`name` 为成员 leaf name
 * （裁定 T10-B1-③，rc.2 约束：1–32 小写字母/数字/连字符、字母开头、
 * 不得为 'lead'——同文件 assertTeamActivationSpec 预检，宿主 DUPLICATE
 * _AGENT_NAME 冒泡另有可行动包装）。
 */
export interface TeamActivationSpec {
  readonly provider: string
  readonly label: string
  readonly name: string
  readonly childId?: string
  readonly prompt: readonly { type: 'text'; text: string }[]
  readonly parent: TeamAgent
  readonly agentOptions?: { provider: string; model: string }
  readonly agentPreset?: string
  readonly delivery: 'parent'
  readonly signal: AbortSignal
}

/**
 * 新形成员 activation 句柄——rc.2 `SubagentActivation` 的自有面
 * （types.d.ts:42-64：own = {childId, dispose, messageId, name, result}，
 * **无 kind**——{kind:'activation',name} 是 dsh-tool-subagent 的工具面包装，
 * 服务句柄面不采）。`dispose()` 只释放这一枚 activation（Q-6：精确、幂等、
 * dispose≠durable 销毁）；B2 的 team-delete/stop-continuation-guard 经
 * store.retainedActivationHandles 取回句柄后逐成员 interrupt+dispose。
 */
export interface TeamMemberActivation {
  readonly childId: string
  readonly name: string
  readonly messageId?: string
  readonly result: Promise<unknown>
  dispose(): Promise<void>
}

/**
 * 成员建立通道的结构化面（ctx.subagents 的 T10 双形子集；index.ts 的
 * inject 面同名）。**双形裁定 T10-B1-①**：本接口自 T10 起承载两条臂——
 *   * legacy 臂（必选，0.2.0）：startContinuable + drainContinuableChildren，
 *     保留到 T12b（届时随 team-delete/stop-continuation 迁移一并删旧形；
 *     必选声明同时是 B2 之前的编译期牙齿——team-delete 仍直呼旧臂）；
 *   * child-preset 臂（可选声明 + **运行时按 shape 强制**，0.2.2-rc.2）：
 *     startActivation + drainDescendants；shape=child-preset 而臂缺席 =
 *     通道组装说谎，executeTeamCreate 具名 fail-loud，不回落。
 * interrupt 两形同在（rc.2 index.d.ts:196 interrupt 保留，authority 形不变）。
 */
export interface TeamContinuableChannel {
  startContinuable(spec: {
    provider: string
    label: string
    childId?: string
    request: TeamMemberStartRequest
    signal: AbortSignal
  }): Promise<{ childId: string; messageId: string }>
  interrupt(targetSessionId: string, authority: { kind: 'ancestor'; agent: TeamAgent } | { kind: 'user'; parentSessionId: string }): unknown
  drainContinuableChildren(parent: TeamAgent, childIds: readonly string[]): Promise<void>
  /** child-preset 新形臂（shape=child-preset 时必为函数，缺席具名抛）。 */
  startActivation?(spec: TeamActivationSpec): Promise<TeamMemberActivation>
  /** rc.2 整树兜底 drain（typert 签名 `drainDescendants(parents: readonly Agent[])`）。 */
  drainDescendants?(parents: readonly TeamAgent[]): Promise<void>
}

/**
 * 新形直调断言核（T1-B3a 的执法点，纯函数、正/负例单测直钉）。断言对象是
 * **交给宿主 startActivation 之前的扁平 spec**：
 *   * prompt 必为 content-block 数组且逐块 {type:'text', text:string}——
 *     字符串一律拒（Q-5：字符串不抛但被 [...prompt] 静默字符化，「parent
 *     不抛」绝不等于安全）；
 *   * label + signal 必传（Q-5 直调三前提之二三）；
 *   * delivery === 'parent'（裁定 T10-B1-② 的执法面）；
 *   * name 满足 rc.2 约束（^[a-z][a-z0-9-]{0,31}$ 且 ≠ 'lead'）——预检
 *     让可行动错误在**发起前**具名冒出来，而不是等宿主的晦涩拒绝；
 *   * 扁平形：request/persona/toolFilter 三键在场 = 旧形残影混进新形，拒。
 */
export function assertTeamActivationSpec(spec: unknown, memberName: string): asserts spec is TeamActivationSpec {
  const fail = (problem: string): never => {
    throw new Error(`team_create: activation spec for member '${memberName}' rejected — ${problem}`)
  }
  if (spec === null || typeof spec !== 'object' || Array.isArray(spec)) {
    fail(`spec must be a plain object, got ${Array.isArray(spec) ? 'array' : typeof spec}`)
  }
  const s = spec as Record<string, unknown>
  if (typeof s.provider !== 'string' || s.provider.length === 0) fail('provider must be a non-empty string (top level — the flat rc.2 shape has no request wrapper)')
  if (typeof s.label !== 'string' || s.label.length === 0) fail('label is REQUIRED by the rc.2 direct-call contract (T1-B3a)')
  if (!(s.signal instanceof AbortSignal)) fail('signal is REQUIRED by the rc.2 direct-call contract (T1-B3a)')
  if (typeof s.prompt === 'string') {
    fail(`prompt must be a content-block ARRAY, not a string — a string prompt is silently char-split by the host's [...prompt] spread (Q-5 / T1-B3a); build [{type:"text",text}] instead`)
  }
  if (!Array.isArray(s.prompt) || s.prompt.length === 0) {
    fail(`prompt must be a non-empty content-block array, got ${Array.isArray(s.prompt) ? 'empty array' : typeof s.prompt}`)
  }
  for (const [i, block] of (s.prompt as unknown[]).entries()) {
    if (block === null || typeof block !== 'object'
      || (block as { type?: unknown }).type !== 'text'
      || typeof (block as { text?: unknown }).text !== 'string') {
      fail(`prompt block[${i}] must be {type:'text', text:string}, got ${JSON.stringify(block)}`)
    }
  }
  if (s.delivery !== 'parent') fail(`delivery must be 'parent' (T10-B1 ruling ②), got ${JSON.stringify(s.delivery)}`)
  if (typeof s.name !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(s.name)) {
    fail(`activation name '${String(s.name)}' violates the rc.2 child-name constraint (1-32 lower-case letters/digits/hyphens, starting with a letter)`)
  }
  if (s.name === 'lead') fail("activation name 'lead' is reserved for the tree root — members cannot be named 'lead'")
  for (const legacyKey of ['request', 'persona', 'toolFilter'] as const) {
    if (legacyKey in s) fail(`'${legacyKey}' is a legacy-shape field and was deleted from the child-preset activation spec — the flat rc.2 shape carries neither`)
  }
  const parent = s.parent as { session?: { header?: { id?: unknown } } } | undefined
  if (parent === null || typeof parent !== 'object' || typeof parent.session?.header?.id !== 'string') {
    fail('parent must be the exact live lead Agent (session.header.id readable)')
  }
}

/**
 * shape 判定核：向 deps 携带的 reader 要一次终态判定，缺席/非终态 =
 * **fail-loud**（T4 契约——「探测不可得时必须显式配置」，绝不静默选臂）。
 * 错误文案给出可行动的两条正路（row Config `runtimeShape` / 等 omoRuntimeShape
 * settled probe 落定），与 omo-hooks/index.ts:659-711 的 degraded-marker 族同话术。
 */
export function resolveTeamCreateRuntimeShape(
  read: (() => ResolvedTeamRuntimeShape | undefined) | undefined,
): ResolvedTeamRuntimeShape {
  if (typeof read !== 'function') {
    throw new Error(
      'team_create: the dual-shape channel has no runtimeShape reader — index.ts must wire one '
      + '(explicit row Config `runtimeShape` or the settled `omoRuntimeShape` stash). '
      + 'Absence of a shape verdict is fail-loud by the T4 contract — nothing defaults.',
    )
  }
  const verdict = read()
  if (verdict === null || typeof verdict !== 'object'
    || (verdict.shape !== 'legacy' && verdict.shape !== 'child-preset')
    || (verdict.source !== 'explicit' && verdict.source !== 'probe')) {
    throw new Error(
      `team_create: runtime shape unresolved (reader returned ${JSON.stringify(verdict ?? null)}) — `
      + 'set the row Config `runtimeShape: legacy|child-preset`, or await the settled omoRuntimeShape probe '
      + '(OMO_RUNTIME_SHAPE=legacy|child-preset). A non-terminal verdict (pending/failed/absent) never picks a channel arm — fail-loud by the T4 contract.',
    )
  }
  return { shape: verdict.shape, source: verdict.source }
}

// ── T10 拆除面接缝（B2 消费）：句柄账的家在 team-state.ts ──────────────────
// 句柄账（**进程内** name→handle + 持久 sidecar name）由 team-state.ts 的
// T10-B1 承载：写点唯一 = 本文件的成功 start 臂 `store.recordActivation`；
// 读面 = `store.retainedActivationHandles(teamRunId)`（B2 的 team_delete 逐
// 成员 interrupt+精确 dispose 与 stop-continuation-guard 的唯一清单）；退账 =
// `store.forgetActivationHandles(teamRunId)`（dispose 过后/run 终态）。句柄
// 是 live 租约不持久化（Q-6：dispose 只指向本 epoch、send_message 可复活），
// 持久的是 name+sessionId——两本账两个生命周期，team-state.ts 头注成文。
// 本文件不再自设第二张表（单账纪律）；不改 team-delete/shutdown/omo-hooks。

/** 工具执行处的 Agent 结构化面（session.header 身份 + ctx.tools 注册口 + inject）。 */
export interface TeamAgent {
  readonly session: {
    readonly header: {
      readonly id: string
      readonly parentSession?: string
      readonly origin?: string
    }
  }
  readonly ctx: {
    readonly tools: { register(definition: unknown): unknown }
  }
  inject(frame: {
    id: string
    role: 'user'
    content: readonly { type: 'text'; text: string }[]
    source: { kind: string; plugin: string; form: 'instructions' }
  }): unknown
}

/** execute 的第二参（dsh-tools 的 ToolExec 结构化子集）。 */
interface TeamToolExec {
  readonly agent?: TeamAgent
  readonly signal: AbortSignal
}

/** 工具层装配依赖：通道 + 状态机 + shape 判定（单测注入 mock，生产由 index.ts 供真件）。 */
export interface TeamCreateDeps {
  readonly subagents: TeamContinuableChannel
  readonly store: TeamStateStore
  /**
   * P5-T14（门 4）：挂载行 row Config 的成员上限（team-row-config.ts 校验后
   * 值）。缺省 = MAX_TEAM_MEMBERS（vendored 硬顶，默认路径逐字节不变）；给了
   * 就生效——本字段是 Config 从 apply 到 spec 校验的唯一通路。
   */
  readonly maxMembers?: number
  /**
   * T10-B1：双形通道的 shape 判定 reader（REQUIRED——通道没有 shape 来源 =
   * 组装缺件，编译期拒；运行时读不到终态判定 = resolveTeamCreateRuntimeShape
   * fail-loud）。生产实现在 index.ts：显式 row Config `runtimeShape` 优先，
   * 次为 T4-B1b 的 consumedRuntimeShape stash（闭包读活绑定，apply 时不锁死
   * ——rc.2 的 shape 在 boot ~3s 才 settle，早于任何 team_create 调用）。
   */
  readonly runtimeShape: () => ResolvedTeamRuntimeShape | undefined
}

const describeError = (err: unknown): string =>
  err instanceof Error ? err.message : String(err)

/**
 * 成员 label：`team:<teamRunId>:<memberName>`——senpi normalize.ts:40-42 的
 * 命名空间惯例逐字承载（UI/日志上一眼可辨团队子女）。
 */
export function buildTeamMemberLabel(teamRunId: string, memberName: string): string {
  return `team:${teamRunId}:${memberName}`
}

/**
 * 成员 briefing 文本：senpi spawn-members.ts:146-157 的 5 段版式语义移植
 * （identity / work-arrives / report-then-end / no-delegation / wrap-up），
 * 载体措辞换为 DSH 的注入消息模型。**不得**掺入 member.prompt（两帧两源，
 * Q-8 分离命题；单测逐字钉死）。lead 称谓用 TEAM_LEAD_SENTINEL。
 *
 * P5-T6 追加第 6 段——**team coordinates**（`{"teamRunId":"<uuid>"}` 机器可
 * 读片段）：team_send_message 的 teamRunId 必填（上游 messaging.ts:28-36 zod
 * 形状，Q1a §2.6 逐字在档），成员模型只能从自己的持久语境里抄到这个 id，
 * briefing 是成员会话里唯一由 omo-team 书写的帧——coordinates 落在这里是
 * 该参数可填的唯一诚实位置（briefing kind 不变，仍是 omo-team-briefing）。
 */
/**
 * 名字插值的**净化**（P5-T16 评审 NIT-19）。
 *
 * 队名 / 成员名来自模型自己的 `inline_spec`，所以插值进注入帧属**自注入**
 * （无跨用户边界），风险低；但换行 / `#` 之类的字符可以**伪造帧结构**——例如
 * 成员名里带一个换行就能让注入帧多出一段看似独立的指令。
 *
 * 处置：**引号包裹 + 控制字符清理**（不改写语义——只把控制字符换成空格并
 * 折叠空白），让插值永远落在**一行**里、且不破坏引号配对。
 */
export function sanitizeTeamNameFragment(name: string): string {
  // 控制字符（含换行/制表）→ 空格；再折叠连续空白；首尾空白去掉。
  const cleaned = name.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  // 单引号会让 `'${name}'` 的引号配对失真 → 换成全角引号（可读、不改语义）。
  return cleaned.replace(/'/g, '’')
}

export function buildTeamBriefingText(teamName: string, memberName: string, teamRunId: string): string {
  const safeMember = sanitizeTeamNameFragment(memberName)
  const safeTeam = sanitizeTeamNameFragment(teamName)
  const safeRunId = sanitizeTeamNameFragment(teamRunId)
  return [
    '# Team Briefing',
    `You are '${safeMember}', a member of team '${safeTeam}' running under the omo-team runtime on DSH. The team lead is addressed as '${TEAM_LEAD_SENTINEL}'.`,
    'Work arrives as injected messages steered into this resident session. Finish the instructions you were given, report your result to the lead, then end your turn — going idle after reporting is the expected flow: idle is not an error and does not end your membership; the next injected message wakes this session with more work.',
    'You must NOT spawn or delegate further children: team members never create sub-sessions and never create teams. No child-delegation channel exists on this surface and you must not attempt to create one — do the assigned work yourself with the tools you keep.',
    'When you complete assigned work, address a concise summary to the lead via the team messaging surface (team_send_message, once it is mounted in your tool set), then end your turn.',
    `Your team coordinates for the messaging surface: {"teamRunId":"${safeRunId}"} — pass that teamRunId verbatim to team_send_message; 'lead' is a valid \`to\` value, addressed to the session that leads this team.`,
  ].join('\n\n')
}

/** 执行链第 4/5 段的逐成员 spawn 计划行（parse+validator+seat 三关全过后的形状）。 */
interface MemberSpawnPlan {
  readonly name: string
  readonly seat: string
  readonly category?: string
  readonly initialPrompt: string
  /** legacy 三件套（0.2.0 臂消费；T12b 随旧形删）。 */
  readonly trio: TeamSeatTrio
  /** 新形席位行（child-preset 臂消费，T10：{agentPreset, agentOptions}）。 */
  readonly activation: TeamSeatActivationRow
  readonly childId: string
}

/** executeTeamCreate 的成员回执行（新形另携带宿主返回的 activationName）。 */
interface TeamCreateMemberReceipt {
  readonly name: string
  readonly seat: string
  readonly sessionId: string
  /**
   * 宿主 activation 句柄返回的模型面 name（裁定 T10-B1-③：传入 leaf name，
   * 持久化/回执展示**返回值**——rc.2 可能是树路径形，逐字承载不重造）。
   * 诊断/模型面词汇；内部寻址仍 sessionId。legacy 形无此字段。
   */
  readonly activationName?: string
}

/**
 * 执行链主体（导出供单测以结构化 mock 逐字段断言调用序与实参）。
 * 五段序与回滚语义见文件头「执行链」段；一切失败路径具名冒泡，不静默。
 *
 * T10-B1 起第 5 段是**双形分派**：shape=legacy → startContinuable 旧臂
 * （逐字节旧行为）；shape=child-preset → 扁平 startActivation 新臂
 * （assertTeamActivationSpec 前置断言 + 句柄 retain + activationName 落账；
 * 回滚 = 逐成员 interrupt + 句柄精确 dispose + drainDescendants([lead]) 兜底）。
 * 两臂各自的通道必选件缺席 = 具名 fail-loud，不跨臂回落。
 */
export async function executeTeamCreate(
  args: { inline_spec?: unknown },
  exec: TeamToolExec,
  deps: TeamCreateDeps,
): Promise<{
  teamRunId: string
  teamName: string
  status: 'active'
  members: readonly TeamCreateMemberReceipt[]
}> {
  // 1) parse（T4 解析器直吃 object | JSON string；失败原因原文冒泡。
  //    P5-T14：成员上限随 row Config 走——deps.maxMembers 缺省时解析器回落
  //    MAX_TEAM_MEMBERS，默认路径逐字节不变）。
  const parsed = parseTeamSpec(args.inline_spec, deps.maxMembers)
  if (!parsed.ok) {
    throw new Error(`team_create: ${parsed.message}`)
  }

  const lead = exec.agent
  if (lead === undefined) {
    throw new Error('team_create: exec.agent is undefined — the tool needs the live lead agent to parent its members')
  }
  const leadSessionId = lead.session.header.id

  // 2) 嵌套闸：lead 本人的 participant 账（上游 hook.ts:102-108 语义：lead
  // 也计入 participant——同会话二次 team_create 同样被拒，文案逐字对齐）。
  const participant = deps.store.participantOf(leadSessionId)
  if (participant !== undefined) {
    throw new Error(`team_create denied: session is already a participant of team ${participant.teamRunId}`)
  }

  // 3) 逐成员资格 + 席位解析（parse 层已定 seat；此处纵深再判，拒绝
  // 具名、reason 原文冒泡）。childId 预留先于任何通道调用（防竞态注见文件头）。
  // T10：两形席位表都过一遍——legacy 三件套与新形 {agentPreset, agentOptions}
  // 各自查表、各自具名拒漂移（ONE-WAY SYNC 纪律的第二个读点，非死代码：
  // 缺席即红，无论当前 shape 用到谁）。
  const plans: MemberSpawnPlan[] = []
  for (const member of parsed.spec.members) {
    const seat = resolveTeamSeat(member.seat)
    if (!seat.ok) {
      throw new Error(`team_create: member '${member.name}' rejected — ${seat.reason}`)
    }
    const activationSeat = resolveTeamSeatActivation(member.seat)
    if (!activationSeat.ok) {
      throw new Error(`team_create: member '${member.name}' rejected — ${activationSeat.reason}`)
    }
    plans.push({
      name: member.name,
      seat: member.seat,
      ...(member.category === undefined ? {} : { category: member.category }),
      initialPrompt: member.prompt ?? TEAM_MEMBER_DEFAULT_INITIAL_PROMPT,
      trio: seat.trio,
      activation: activationSeat.activation,
      childId: randomUUID(),
    })
  }

  // 3.5) T10-B1：shape 判定先于任何落账与通道调用——缺席/非终态 = fail-loud
  // （T4 契约），坏配置不留下 failed run 的残账；选定臂的通道必选件在场同刻
  // 验（child-preset 形而 startActivation/drainDescendants 缺席 = 组装说谎）。
  const shape = resolveTeamCreateRuntimeShape(deps.runtimeShape)
  if (shape.shape === 'child-preset') {
    if (typeof deps.subagents.startActivation !== 'function') {
      throw new Error(
        'team_create: runtime shape is child-preset but the channel carries no startActivation — '
        + 'the dual-shape channel is misassembled (rc.2 face missing; 0.2.0 has no such arm). '
        + 'Fix the mount (pin/runtimeShape), do NOT fall back to startContinuable under child-preset.',
      )
    }
    if (typeof deps.subagents.drainDescendants !== 'function') {
      throw new Error(
        'team_create: runtime shape is child-preset but the channel carries no drainDescendants — '
        + 'the whole-tree fallback drain of the rollback chain has no carrier on this face (rc.2 typert face).',
      )
    }
  }

  // 4) 状态机 creating（成员索引随 create 在场；bounds 执法在 team-spec 与
  // store.create 双闸）。
  const state = await deps.store.create({
    teamName: parsed.spec.name,
    leadSessionId,
    members: plans.map((plan) => ({
      name: plan.name,
      seat: plan.seat,
      ...(plan.category === undefined ? {} : { category: plan.category }),
      childId: plan.childId,
    })),
  })
  console.log(`${LOG_PREFIX} creating team ${state.teamRunId} '${state.teamName}' with ${plans.length} member(s)`)

  // 5) 逐成员启动（双形分派，shape 已在 3.5 定形）：provider 'spawn'
  // （两形同名后端：legacy = dsh 内建 continuable 后端；rc.2 = spawn-in-process
  // 注册名 'spawn'，Config 默认值亲验）。briefing 不在这里（独立注入帧，见
  // 文件头机制段）。
  const startedChildIds: string[] = []
  /** 新形回执：memberName → 宿主返回的 activationName（active 后随回执透出）。 */
  const activationNames = new Map<string, string>()
  if (shape.shape === 'legacy') {
    // ── legacy 臂（0.2.0）：旧 API 逐字节旧行为；T12b 删本臂 ──────────────
    for (const plan of plans) {
      try {
        const started = await deps.subagents.startContinuable({
          provider: 'spawn',
          label: buildTeamMemberLabel(state.teamRunId, plan.name),
          childId: plan.childId,
          request: {
            prompt: [{ type: 'text', text: plan.initialPrompt }],
            parent: lead,
            agentOptions: { ...plan.trio.agentOptions },
            persona: plan.trio.persona,
            toolFilter: { deny: [...plan.trio.toolFilter.deny] },
          },
          signal: exec.signal,
        })
        if (started.childId !== plan.childId) {
          throw new Error(
            `host returned childId ${started.childId} for reserved ${plan.childId} — the reserved-identity contract is broken`,
          )
        }
        startedChildIds.push(plan.childId)
        await deps.store.setMemberPhase(state.teamRunId, plan.name, 'running')
        console.log(`${LOG_PREFIX} member '${plan.name}' seated at '${plan.seat}' -> session ${started.childId} (legacy)`)
      } catch (err) {
        throw await rollBackFirstFailure(state.teamRunId, plan.name, lead, err)
      }
    }
  } else {
    // ── child-preset 新臂（0.2.2-rc.2）：扁平 startActivation ──────────────
    // 逐成员：assertTeamActivationSpec 前置（T1-B3a 三前提 + name/delivery
    // 预检）→ startActivation（顶层任务字段 + delivery='parent' + leaf name）
    // → childId 预留断言（与 legacy 同一契约文字）→ 句柄 retain（B2 拆除面）
    // → activationName 落账（持久化+展示，诊断/模型面词汇）。
    for (const plan of plans) {
      try {
        const spec: TeamActivationSpec = {
          provider: 'spawn',
          label: buildTeamMemberLabel(state.teamRunId, plan.name),
          // 裁定 T10-B1-③：传成员 leaf name；撞名（DUPLICATE_AGENT_NAME =
          // catalog 永久占位，Q-5 实测）由下方 catch 包成可行动错误。
          name: plan.name,
          childId: plan.childId,
          // prompt 恒为 content-block 数组（断言在 assertTeamActivationSpec，
          // 字符串在这里就没机会出现）。
          prompt: [{ type: 'text', text: plan.initialPrompt }],
          parent: lead,
          agentOptions: { ...plan.activation.agentOptions },
          // agentPreset 引用 T3/T4 已注册 child preset id（零 resolve：引用
          // 来自 TEAM_ROSTER_SEAT_ACTIVATIONS 的现有 roster 数据，不新建）。
          agentPreset: plan.activation.agentPreset,
          // 裁定 T10-B1-②：'parent'——与 T8 background-notification subagent
          // 分支退役裁定自洽；恰 1 条 name 化完成通知由 B3 e2e 断言。
          delivery: 'parent',
          signal: exec.signal,
        }
        assertTeamActivationSpec(spec, plan.name)
        const activation = await deps.subagents.startActivation!(spec)
        if (activation.childId !== plan.childId) {
          throw new Error(
            `host returned childId ${activation.childId} for reserved ${plan.childId} — the reserved-identity contract is broken`,
          )
        }
        // 句柄面诚实性（T10 直调警告落地）：rc.2 service 句柄无 kind 字段
        // ——{kind:'activation'} 是工具面包装；采到即谎，响亮拆。
        if ('kind' in activation) {
          throw new Error(
            `host activation handle for member '${plan.name}' carries a 'kind' field — the rc.2 service handle face has no kind (tool-face wrapper leaked into the service seam)`,
          )
        }
        startedChildIds.push(plan.childId)
        activationNames.set(plan.name, activation.name)
        // 记 activation 账（team-state.ts T10-B1 双账：name 入 sidecar 持久、
        // 句柄入进程内表——B2 的精确 dispose 清单由 store.retainedActivation
        // -Handles 读出，本文件不再自设第二张表）。
        await deps.store.recordActivation(state.teamRunId, plan.name, activation)
        await deps.store.setMemberPhase(state.teamRunId, plan.name, 'running')
        console.log(`${LOG_PREFIX} member '${plan.name}' seated at '${plan.seat}' -> session ${activation.childId} (child-preset, activation name '${activation.name}', delivery=parent)`)
      } catch (err) {
        const described = describeError(err)
        const actionable = described.includes('DUPLICATE_AGENT_NAME')
          ? `${described} — the activation name '${plan.name}' collides with an already-registered child name under this parent (the rc.2 catalog name stays occupied permanently, Q-5). ACTION: give this member a different kebab-case name (^[a-z][a-z0-9-]{0,31}$, not 'lead') and retry; do NOT reuse the occupied name.`
          : described
        throw await rollBackFirstFailure(state.teamRunId, plan.name, lead, actionable)
      }
    }
  }

  // 首败回滚（两形共用骨架；先翻 failed 让嵌套闸即时松绑，再 interrupt 已建
  // 成员——authority 'ancestor' 携 lead 活体，语义对齐上游 spawn-members 的
  // 首败回滚 + 任务书 P5-T5 钉死序）。新形另走句柄精确 dispose + 整树兜底
  // drainDescendants([lead])；旧形 drainContinuableChildren（T12b 随旧臂删）。
  async function rollBackFirstFailure(teamRunId: string, failedMember: string, lead: TeamAgent, err: unknown): Promise<Error> {
    // `lead` 作参数收 narrow：外层 `let lead` 的判空 narrowing 不跨进嵌套函数（TS），
    // 而两个调用点都已在同一函数体内判过 undefined——把活体 lead 交进来再也不会是 undefined。
    await deps.store.transition(teamRunId, 'failed')
    const faults: string[] = []
    for (const childId of startedChildIds) {
      try {
        deps.subagents.interrupt(childId, { kind: 'ancestor', agent: lead })
      } catch (rollbackErr) {
        faults.push(`interrupt ${childId}: ${describeError(rollbackErr)}`)
      }
    }
    // 新形逐成员精确 dispose（裁定 T10-B1-①：dispose 只释放该枚 activation，
    // Q-6 幂等）。清单 = store 的 T10 账（唯一读面）；全部 dispose 成功才
    // forgetActivationHandles 退账——有 fault 就把清单留在账上，让 B2 的
    // team_delete 重试腿还能看见未收摊的 epoch（响亮优于静默丢）。
    if (shape.shape === 'child-preset') {
      let disposeFaults = 0
      for (const [memberName, activation] of deps.store.retainedActivationHandles(teamRunId)) {
        try {
          await activation.dispose()
        } catch (rollbackErr) {
          disposeFaults += 1
          faults.push(`dispose ${memberName}: ${describeError(rollbackErr)}`)
        }
      }
      if (disposeFaults === 0) deps.store.forgetActivationHandles(teamRunId)
    }
    // 有已建成员才 drain：空清单不调通道（drain([]) 是通道上的无意义往返，
    // 零成员回滚的真相是「什么都没发生」，不是「drain 了零个」）。
    if (startedChildIds.length > 0) {
      try {
        if (shape.shape === 'child-preset') {
          // 整树兜底（逐成员 dispose 之外的第二道闸，plan §4.6 team-delete
          // 同构语义的 create 回滚腿）：入参是活体 lead Agent（typert 签名）。
          await deps.subagents.drainDescendants!([lead])
        } else {
          await deps.subagents.drainContinuableChildren(lead, startedChildIds)
        }
      } catch (rollbackErr) {
        faults.push(`drain: ${describeError(rollbackErr)}`)
      }
    }
    return new Error(
      `team_create rolled back: member '${failedMember}' failed to start: ${describeError(err)} — `
      + `${startedChildIds.length} already-created member(s) interrupted and drained; team ${teamRunId} is failed`
      + `${faults.length > 0 ? ` (rollback faults: ${faults.join('; ')})` : ''}`,
    )
  }

  // 全员就位 → active。briefing 注入与成员工具面已在各自的 agent/created 里
  // 完成（监听串行 await，成员启动解析前已发生——时序注见注册段）。
  await deps.store.transition(state.teamRunId, 'active')
  console.log(`${LOG_PREFIX} team ${state.teamRunId} active (shape=${shape.shape}, source=${shape.source})`)
  return {
    teamRunId: state.teamRunId,
    teamName: state.teamName,
    status: 'active',
    members: plans.map((plan): TeamCreateMemberReceipt => ({
      name: plan.name,
      seat: plan.seat,
      sessionId: plan.childId,
      // 新形回执带宿主返回的 activation name（模型面/诊断；寻址仍 sessionId）。
      ...(activationNames.get(plan.name) !== undefined ? { activationName: activationNames.get(plan.name)! } : {}),
    })),
  }
}

/**
 * team_create 的工具定义（dsh-tools raw register 方言：parameters 是编译后
 * JSON Schema，`required` 只挂 type:'object' 节点——q3 坑实录的同一纪律；
 * output 必携 {schema, render}）。inline_spec 两臂 = T4 解析器的 union 直吃。
 */
export function createTeamCreateDefinition(deps: TeamCreateDeps): unknown {
  return {
    name: TEAM_CREATE_TOOL_NAME,
    description:
      'Create a team run from an inline team spec. Each member becomes a continuable child session routed through its roster seat '
      + '(provider/model/persona/tool-filter come from the seat, not from you). inline_spec accepts an object or its JSON string: '
      + '{ name, members: [{ name, category | seat, prompt? }] } with category in {quick, deep} and seat in {hephaestus, sisyphus-junior}. '
      + 'The calling session becomes the team lead — the lead is a participant and cannot create another team while this run is active. '
      + `Members receive their standing orders as an injected briefing (source kind '${TEAM_BRIEFING_SOURCE_KIND}'), never inside the spawn prompt.`,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['inline_spec'],
      properties: {
        inline_spec: {
          oneOf: [{ type: 'object' }, { type: 'string' }],
          description:
            'Inline team spec as an object or JSON string, e.g. {"name":"analysis-team","members":[{"name":"structure-analyst","category":"quick","prompt":"Analyze the project structure."}]}.',
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['teamRunId', 'teamName', 'status', 'members'],
        properties: {
          teamRunId: { type: 'string' },
          teamName: { type: 'string' },
          status: { type: 'string' },
          members: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['name', 'seat', 'sessionId'],
              properties: {
                name: { type: 'string' },
                seat: { type: 'string' },
                sessionId: { type: 'string' },
                // T10 新形：宿主 activation 句柄返回的模型面 name（诊断/展示；
                // 内部寻址仍 sessionId，两路不混用——T1-B5a name 契约）。
                activationName: { type: 'string' },
              },
            },
          },
        },
      },
      render: (_args: unknown, value: unknown) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    execute: (args: { inline_spec?: unknown }, exec: TeamToolExec) => executeTeamCreate(args, exec, deps),
  }
}

/**
 * 按角色分发的 agent/created 装配（任务书交付面 4 的 T5 半）：
 *   * 根会话（无 parentSession 且 origin !== 'subagent'）→ scoped lead 面：
 *     team_create +（T6 team_send_message / T7 team_delete 的占位注）——
 *     scoped 注册走 agent.ctx.tools.register（dsh-tools/lib/index.js:2873-2890：
 *     agent 局部贡献、dispose 自动 unwind、同名遮蔽全局）；
 *   * team 子女（byMemberSession 索引命中）→ scoped member 面：**结构上不含
 *     team_create**（成员派生子女被 fork (B) 的「不再派生」纪律裁决为无通道，
 *     结构缺席是最强执法），T6 消息工具占位注 + briefing 注入帧
 *     （source.kind='omo-team-briefing'，机制 = hard-blocks-injection.ts:134-141
 *     先例同构）；
 *   * 其他子女（普通 delegation child，无团队账）→ 什么都不装。
 * 机制学习面 = $DSH/dsh-experimental-tool-agent-team/lib/index.js:230-241
 * （agent/created + 按身份 scoped 安装的骨架）与 :539-546——**只学机制不采
 * 语义**（experimental 面不作执行面，计划书裁决）。
 *
 * 返回 disposer（订阅退订；已 scoped 安装的贡献随各 agent dispose 自动 unwind）。
 */
export function registerTeamCreateSurface(
  ctx: {
    on(event: 'agent/created', listener: (payload: { agent: TeamAgent }) => unknown): unknown
  },
  deps: TeamCreateDeps,
): () => void {
  const off = ctx.on('agent/created', async ({ agent }) => {
    const header = agent.session.header
    const isChild = header.origin === 'subagent' || header.parentSession !== undefined
    if (!isChild) {
      // lead 面：每个根会话都收 team_create（lead 恒为当前会话——无独立
      // lead 席位可指，Q1a §4 的同一裁决）。team_send_message 已由
      // tools/team-message.ts 的 registerTeamMessageSurface 在同一 scoped 口
      // 装上（T6 转正）；T7 占位：lead 面后续追加 team_delete（T7），
      // 同一 scoped 口。
      agent.ctx.tools.register(createTeamCreateDefinition(deps))
      console.log(`${LOG_PREFIX} lead surface installed on root session ${header.id}`)
      return
    }
    const participation = deps.store.participationOfMember(header.id)
    if (participation === undefined) {
      // 非团队子女（普通 delegation 等）：本插件不碰其工具面。
      return
    }
    const state = deps.store.get(participation.teamRunId)
    if (state === undefined) {
      // 成员账在场而 run 状态缺失 = 应不可能态（账与状态同 commit 维护，
      // 见 team-state.ts 索引段注）——响亮 warn 优于静默 return。
      console.warn(
        `${LOG_PREFIX} impossible state: member session ${header.id} has a participation row for team run ${participation.teamRunId} but that run's state is missing from the store — member surface NOT installed`,
      )
      return
    }
    // 状态闸：只给还活着的 run（creating/active/shutdown_requested，上游
    // ACTIVE_RUNTIME_STATUSES 同态集）装成员面——briefing 只属于进行中的编队，
    // failed/deleted/orphaned 的终态账是诊断面不是分发依据。组建期 agent/created
    // 先于 startContinuable 解析、彼时状态恒 'creating'，闸不误伤正常时序。
    if (!ACTIVE_TEAM_RUNTIME_STATUSES.has(state.status)) return
    // member 面：结构上无 team_create（上面的「其他子女不装」是其退化形）；
    // team_send_message 已由 tools/team-message.ts 的 registerTeamMessageSurface
    // 在同一 scoped 口落此（T6 转正，双面各装各的）；briefing 独立注入：
    // prompt 正文与 briefing 帧两源（Q-8 分离命题），帧形 = hard-blocks 先例。
    //
    // P5-T7 briefing 重注入治理（仲裁增补，T6 NOTES-7 实证 frameCount:2）：
    // 本臂在冷启 wake 的**再物化**时会再 fire（agent/created 对同一成员
    // 会话可多次到达——T6 e2e 实测每物化一帧），briefing 是 standing orders，
    // 一个成员一份就够。注入前先向状态骨架**原子claim**（账 = team-state.ts
    // 的 briefingInjectedMembers，键 = teamRunId+memberName——任务书钉死的
    // 去重键；claim 语义与 processedMessageIds 的去重账同一族）：claim 到
    // → 注入并记账；claim 空 → 已注过，跳过（重物化/重放不再补帧）；
    // inject 抛错 → releaseBriefingInjection 退账（未送达不占幂等位，见下臂）。
    // 工具面照常装（scoped 贡献随各 agent 实例，与 briefing 的账无关——
    // 去重的是**帧**，不是**面**）。e2e 硬断言：离线唤醒后 briefing 帧数
    // 恰 1（drive.mjs `team-create-and-message` 的 exactly-once 检查）。
    //
    // P5-T16（评审 NIT-20）：**claim 臂也包进 try/catch**。
    //
    // 宿主契约逐字（dsh-agent types/index.d.ts:288-291）："Rejects if the id is
    // already registered **or a serial `agent/created` listener fails**"，且
    // "every agent or session creation announcement that began is paired by
    // `agent/disposed` … during rollback"。即：监听器抛错 ⇒ 该**成员 agent 被
    // 连带 dispose**。
    //
    // 旧实现里 `claimBriefingInjection`（一次 fs/锁读改写）**不在** try/catch
    // 里 ⇒ 一次瞬时的磁盘错误会让整个成员 agent 被连带处置掉，而它本该只是
    // 「跳过这次 briefing」。处置：claim 失败 → **warn + 跳过**（不抛、不吞成员
    // agent）；账既未记（claim 抛错 ⇒ 未占幂等位），下一次物化仍可再投。
    let claimed = false
    try {
      claimed = await deps.store.claimBriefingInjection(participation.teamRunId, participation.memberName)
    } catch (err) {
      console.warn(
        `${LOG_PREFIX} briefing claim FAILED for member '${participation.memberName}' of team ${participation.teamRunId} (${err instanceof Error ? err.message : String(err)}) — skipping this briefing frame (the member agent is NOT disposed for a briefing-side failure; the ledger was not marked, so the next materialization may retry)`,
      )
      return
    }
    if (!claimed) {
      console.log(
        `${LOG_PREFIX} briefing already injected for member '${participation.memberName}' of team ${participation.teamRunId} — skipping re-injection on re-materialization of session ${header.id}`,
      )
      return
    }
    // 退账臂（评审 T7-MINOR）：inject 抛错 = **未送达**，未送达不占幂等位
    // （与 releaseShutdownRequest/unmarkMessageProcessed 同一不变量）——
    // releaseBriefingInjection 退账后，下一次物化才可能再 claim 再投；
    // 错误照常冒（监听方异常由宿主处置，响亮不吞）。
    try {
      agent.inject({
        id: randomUUID(),
        role: 'user',
        content: [{ type: 'text', text: buildTeamBriefingText(state.teamName, participation.memberName, participation.teamRunId) }],
        source: {
          kind: TEAM_BRIEFING_SOURCE_KIND,
          plugin: TEAM_BRIEFING_SOURCE_PLUGIN,
          form: 'instructions',
        },
      })
    } catch (err) {
      await deps.store.releaseBriefingInjection(participation.teamRunId, participation.memberName)
      console.error(
        `${LOG_PREFIX} briefing injection FAILED for member '${participation.memberName}' of team ${participation.teamRunId} — ledger released, the next materialization may re-inject: ${err instanceof Error ? err.message : String(err)}`,
      )
      throw err
    }
    console.log(`${LOG_PREFIX} member surface + briefing on session ${header.id} (team ${participation.teamRunId})`)
  })
  return () => {
    if (typeof off === 'function') (off as () => void)()
  }
}
