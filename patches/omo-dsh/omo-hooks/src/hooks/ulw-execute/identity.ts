// ulw-execute/identity.ts — P3-T17: 激活信号的身份面（`omo-atlas` 锚点）。
//
// Upstream: packages/omo-opencode/src/hooks/start-work/ @ v4.19.4（冻结基线 tag，
//   commit b072d279110bdda2c6ac2525d0d24dc54d16148a；逐文件处置表见
//   ../ulw-execute.ts 头部）。语义移植（非逐字复制）：上游用
//   `updateSessionAgent(input.sessionID, "atlas")` 把发起会话指派给 atlas，DSH
//   没有「会话切 agent」，改为识别**已被委派出来的 atlas 子会话**（下段的
//   descriptor.persona `omo-atlas` 锚点，T16 先例）。
//
// 上游：`hooks/start-work/start-work-hook.ts:186-192` 把**发起命令的会话**切换
// 成 atlas（`updateSessionAgent(input.sessionID, "atlas")` /
// `output.message["agent"] = resolveRegisteredAgentName("atlas")`）——上游的
// 「激活目标」是**同一个会话被指派给 atlas**。DSH 的组合模型没有「会话切 agent」
// 这个动作（agent 在子会话创建时按 roster 行固定），所以本移植的激活目标是
// **已被委派出来的 atlas 子会话**（Phase 2 名册已就位）。
//
// 身份面（T6-B2 迁移后）= B1 的唯一新数据层 `readChildIdentity`（../../child-identity.ts，T6 微修轮起住 src/ 根）：
// child 判定（`header.origin === 'subagent'`）→ effective preset（rc.2 registry 面
// `agentPresets.presetForSession` 优先，0.2.0 `sessionProjections.stateOf` 次之，
// 已登记）→ preset ∈ roster 派生集 ⇒ **新形 atlas**（`presetId === 'omo-atlas'`）；
// preset 不在集内 ⇒ legacy 回退扫子会话自有的持久 `subagent/descriptor.persona`
// （T16 先例）⇒ **legacy atlas**（persona 含 `omo-atlas` 锚点）。
//
// ⚠️ **Q-4 更正（.omo/evidence/p65t1/q4-identity-probe.md §a/F-5，取代旧头的 rc.2 前
// 台/后台persona 叙述）**：0.2.2-rc.2 的 activation descriptor 逐字
// `{version, mode, provider, label, agentProvider, agentModel}`——**无 persona、无
// toolFilter**；子会话的身份在 `header.agentPreset`＝**子** preset id（不是父 preset；
// 「header 是父 concerto」是 **0.2.0 legacy** 事实，旧文本把它当成 rc.2 现状是漂移）。
// `descriptor.persona` 自此只是 **legacy 回退面**，不再是本 hook 的主身份源。
//
// ⚠️ **静默边界（按新现实更新，登记 fail-open）**：`!found` ⇒ 静早退的语义**保留**，
// 但它的含义变了——今天 `found:false` 的绝大多数形态是**主会话**（origin 缺席 ⇒
// `child:false`），而不是「atlas 但读不到 persona」。剩下的静默形态是
// 「child 但 preset 读不到（投影面缺席）且 descriptor 无 persona（rc.2 activation
// descriptor 本来就不带）」= `undecidable`：本 hook **不注入**（降级为不触发），这是
// **fail-open**（纪律②）而非正确判定，登记于此。反例保障不变：非 atlas 的子会话
// 在任何形态下都不会因此静默路径被注入。
//
// 读取面 = `session.ownEvents()`（**内存**会话日志，非读盘）；descriptor 在子
// 会话创建窗口内（首个请求之前）落地，故首个 pre-step 即已可见（测试实测）。
//
// The `.ts` extension is load-bearing (Node 24 type-stripping; see ../index.ts).

import {
  deriveChildPresetIds,
  readChildIdentity,
  type ChildIdentityDeps,
  type PresetProjectionsLike,
} from '../../child-identity.ts'
import { OMO_ROSTER_AGENT_IDS } from '../keyword-detector/constants.ts'

/**
 * THE legacy identity anchor: the `omo-<id>` self-name that
 * `omo-agents/system-sections/atlas-persona.md` carries exactly once
 * (`You are **omo-atlas**, the master orchestrator.`). The unit suite asserts
 * against the REAL file set that this string appears in exactly one persona
 * file — the drift guard for the assumption above.
 *
 * T6-B2: since rc.2 a child's descriptor carries NO persona (Q-4 §a/F-5), so
 * this anchor is the **legacy fallback** lane only. The same string doubles as
 * the NEW lane's preset id: the roster's `atlas` seat derives to `omo-atlas`
 * ({@link ULW_KNOWN_CHILD_PRESET_IDS}), so one constant names both shapes and
 * the drift guard keeps covering both.
 */
export const ATLAS_PERSONA_ANCHOR = 'omo-atlas'

/** The persona file the anchor is drift-guarded against (repo-relative). */
export const ATLAS_PERSONA_FILE = 'patches/omo-dsh/omo-agents/system-sections/atlas-persona.md'

/**
 * The known child preset ids this hook may recognise (roster-derived, NOT a
 * second roster — see `deriveChildPresetIds`). `atlas` → `omo-atlas`, and the
 * conductor seat maps to nothing. Cross-plugin import precedent:
 * prometheus-md-only.ts:197 imports the same roster constants module.
 */
export const ULW_KNOWN_CHILD_PRESET_IDS: ReadonlySet<string>
  = new Set(deriveChildPresetIds(OMO_ROSTER_AGENT_IDS))


/** 会话面（live Session）本文件真正读到的叶子。 */
export interface SessionLike {
  ownEvents?(): readonly unknown[]
  snapshotEvents?(): readonly unknown[]
}

/** 一次身份读的结果：descriptor 命中 + legacy persona + 新形 preset + 委派 label。 */
export interface DescriptorIdentity {
  readonly found: boolean
  readonly persona: string | undefined
  /** descriptor 的 `label`（上游没有对应物；本移植只用它做日志/观测）。 */
  readonly label: string | undefined
  /**
   * T6-B2 新形身份：effective preset ∈ {@link ULW_KNOWN_CHILD_PRESET_IDS} 时的
   * child preset id（`readChildIdentity` 的 presetId 腿）。`readDescriptorIdentity`
   * （纯 descriptor 扫描）**不填**它——只有 {@link readAtlasIdentity} 填。
   */
  readonly presetId?: string
  /**
   * T6-B2 legacy 身份：`readChildIdentity` 的 legacyPersona 腿（preset 不在已知
   * 子 preset 集内时回退扫到的 descriptor.persona）。与 `persona` 同值时是
   * 0.2.0 legacy 形状；新形命中时为 undefined（rc.2 descriptor 不带 persona）。
   */
  readonly legacyPersona?: string
}

/**
 * Reads the child's own durable `subagent/descriptor` persona from the session's
 * IN-MEMORY log. The FIRST descriptor is authoritative (descriptor.d.ts: "appended
 * once by the establishing provider"), so the scan stops at the first one found.
 *
 * 与 ../prometheus-md-only.ts 的 legacy descriptor 扫描**同构**——两插件之间禁止
 * 互相 import（计划书 §4.1），故各自维持一份最小实现；漂移风险由两侧单测各自对
 * 真实 descriptor 形状断言承担。本移植多带一个 `label`：它在一次扫描里顺手取出，
 * `readWorkLabel` 因此不必再扫第二遍（本 listener 每步只扫一次 `ownEvents()`）。
 *
 * ⚠️ T6-B2：prometheus 侧的身份判定已改接 `readChildIdentity`（B1），本函数因此
 * **降级为 raw descriptor 读面**（供 `label` 与 legacy persona 取证），不再是身份
 * 判定入口——判定入口是 {@link readAtlasIdentity}。
 */
export function readDescriptorIdentity(session: unknown): DescriptorIdentity {
  if (typeof session !== 'object' || session === null) {
    return { found: false, persona: undefined, label: undefined }
  }
  const s = session as SessionLike
  let events: readonly unknown[]
  try {
    if (typeof s.ownEvents === 'function') events = s.ownEvents()
    else if (typeof s.snapshotEvents === 'function') events = s.snapshotEvents()
    else return { found: false, persona: undefined, label: undefined }
  } catch {
    return { found: false, persona: undefined, label: undefined }
  }
  for (const event of events) {
    if (typeof event !== 'object' || event === null) continue
    if ((event as { readonly type?: unknown }).type !== 'subagent/descriptor') continue
    const data = (event as { readonly data?: unknown }).data
    if (typeof data !== 'object' || data === null) {
      return { found: true, persona: undefined, label: undefined }
    }
    const persona = (data as { readonly persona?: unknown }).persona
    const label = (data as { readonly label?: unknown }).label
    return {
      found: true,
      persona: typeof persona === 'string' ? persona : undefined,
      label: typeof label === 'string' && label.length > 0 ? label : undefined,
    }
  }
  return { found: false, persona: undefined, label: undefined }
}

/** 该会话是否是 atlas 子会话（legacy persona 文本含 {@link ATLAS_PERSONA_ANCHOR}）。 */
export function isAtlasPersona(persona: string | undefined): boolean {
  return persona !== undefined && persona.includes(ATLAS_PERSONA_ANCHOR)
}

/**
 * 新形 atlas 判定：effective preset id 恰为 roster 派生的 atlas child preset id
 * （`atlas` → `omo-atlas`，与 legacy 锚点同字面量——一个常量守两形）。
 *
 * 只认**全等**，不做 `includes`：preset id 是宿主写的精确标识符，不是散文；
 * `includes` 会让 `omo-atlas-fork` 之类未知道具混进注入面（错注入方向）。
 */
export function isAtlasChildPreset(presetId: string | undefined): boolean {
  return presetId === ATLAS_PERSONA_ANCHOR
}

/**
 * THE T6-B2 identity read for this hook: the child verdict comes from B1's ONE
 * data layer ({@link readChildIdentity}), never from a private persona scan.
 *
 * * **新形 atlas**：`verdict.presetId === 'omo-atlas'`（rc.2 activation 的 child
 *   在投影面上正判，descriptor **没有** persona 也能识别——Q-4 §a/F-5）；
 * * **legacy atlas**：preset 不在已知子 preset 集内 ⇒ `verdict.legacyPersona`
 *   含锚（0.2.0 旧 child 的 header 是父 `concerto`，判定序的 ⑤ 腿，不短路）；
 * * `found:false` = 非 child（`origin` 缺席 ⇒ `{child:false}` 短路，主会话从不
 *   进这里）或 child 但身份不可判定（`undecidable`）⇒ 调用方**静默早退**，
 *   fail-open，登记见文件头「静默边界」。
 *
 * ⚠️ **热路径成本（如实登记，非零变化）**：非 child 会话在 origin 处短路，**零次**
 * descriptor 扫描（与旧实现一致——旧实现每步都扫 `ownEvents()` 拿 `found:false`）；
 * child 会话至多两次扫描（`readChildIdentity` 的 ⑤ legacy 腿 + 这里取 `label`），
 * 新形命中在 ④ 不扫 descriptor，故只有 **0.2.0 legacy 形**多扫一次。合并两次扫描
 * 需要 B1 数据层返回 label，那属 child-identity.ts 重构（本轮禁止），故登记不改。
 */
export function readAtlasIdentity(
  session: unknown,
  deps?: {
    readonly knownChildPresetIds?: ReadonlySet<string>
    readonly projections?: PresetProjectionsLike
  },
): DescriptorIdentity {
  const none: DescriptorIdentity = {
    found: false,
    persona: undefined,
    label: undefined,
    presetId: undefined,
    legacyPersona: undefined,
  }
  const identityDeps: ChildIdentityDeps = {
    knownChildPresetIds: deps?.knownChildPresetIds ?? ULW_KNOWN_CHILD_PRESET_IDS,
    projections: deps?.projections,
  }
  const verdict = readChildIdentity(session, identityDeps)
  if (verdict.child !== true) return none
  // label 只有 child 会话才有（委派 descriptor 是 child 专属载体）；主会话在上面的
  // `child:false` 早退里就已经不再扫事件了。
  const descriptor = readDescriptorIdentity(session)
  const legacyPersona = 'legacyPersona' in verdict ? verdict.legacyPersona : undefined
  const presetId = 'presetId' in verdict ? verdict.presetId : undefined
  // `found` 的语义 = **身份可判定**。`undecidable` child（既没读到 preset 也没读到
  // persona）按 `found:false` 处理，保持旧的静默口径与零日志增量。
  if (presetId === undefined && legacyPersona === undefined) return none
  return {
    found: true,
    persona: descriptor.persona ?? legacyPersona,
    label: descriptor.label,
    presetId,
    legacyPersona,
  }
}

/**
 * THE T6-B2 atlas gate: 新形（preset 形）**或** legacy 形（persona 锚）。两条腿共用
 * 一个判定入口，消费点（ulw-execute.ts 的 `needsContext` /
 * `decideUlwExecuteActivation`）不再直接读 persona 文本。
 */
export function isAtlasIdentity(identity: DescriptorIdentity): boolean {
  return isAtlasChildPreset(identity.presetId) || isAtlasPersona(identity.legacyPersona)
}
