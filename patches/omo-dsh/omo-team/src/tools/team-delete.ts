// team-delete.ts — P5-T7 · team_delete 工具（拆除路径：DELETABLE 门禁 +
// force 旁路 + 原生 interrupt（保 inbox）+ drain + deleting→deleted）。
//
// ── 语义移植声明（SEMANTIC PORT, NOT A COPY）────────────────────────────────
// 上游源路径（署名，OMO tag v4.19.4 = commit b072d279110bdda2c6ac2525d0d24dc54d16148a，
// PRE-3 冻结基线；逐字原文已入证据档 Q1a-tools-lifecycle.md §2.2/§5）：
//   - packages/omo-opencode/src/features/team-mode/tools/lifecycle-shutdown-tools.ts
//     —— 工具骨架与门禁词汇：描述 :53-58 `"Delete a completed or
//     shutdown-approved team run. Pass force=true to tear it down even while
//     members are still active."` 逐字承载；lead-only 具名拒（gating hook
//     的 `team_delete is lead-only` 同一裁决）；force 旁路的 lead 半
//     （hook :87-98：force + orphaned/deleting + participant 可绕 lead-only）
//     在本文件 enforcePermissions 同形承载。
//   - packages/omo-opencode/src/features/team-mode/team-runtime/delete-team.ts
//     —— 拆除执行序（deleteTeam :72-108 + deleteTeamResources :110-196）：
//     ① 非 force 且存在非 DELETABLE 成员 → `members still active` 具名拒
//     （:74-76 逐字，DELETABLE_MEMBER_STATUSES = completed|shutdown_approved|
//     errored，shutdown-helpers.ts:7-11——本仓词表 = team-state.ts 的
//     TEAM_DELETABLE_MEMBER_PHASES，同一三值）；② run 状态白名单
//     DELETABLE_TEAM_STATUSES（active|shutdown_requested|deleting|deleted，
//     :25-30），force 扩 FORCE_DELETABLE_TEAM_STATUSES（+creating|orphaned，
//     :32-36），表外具名抛 `team cannot be deleted from '<status>'`（:81-83
//     逐字——failed 连 force 都不收，上游事实随行）；③ → deleting（force 对
//     creating|orphaned 走绕表直存，:133-140 语义 = team-state.ts
//     forceTransitionToDeleting）；④ 资源拆除（tmux/worktree 两臂 D4 不采，
//     (B) 形态的执行面 = 原生 interrupt + drain，见下）；⑤ → deleted
//     （transition 合法性由 team-state.ts 迁移表钉死：deleting→deleted）；
//     ⑥ unregisterTeamSessionsByTeam（:190）= team-state.ts
//     retireRunIndexes（tombstone 留行、参与索引撤账）。
//   - packages/senpi-task/src/team/runtime.ts:48-51 —— senpi 侧「缺账 =
//     已删 no-op」的幂等双删语义**不采**（Q1a NOTES 两套面并存的事实）：
//     本仓 team_delete 对无账团队具名拒 TEAM_NOT_FOUND（OMO 面 delete-team
//     的 loadRuntimeState 抛同一族），差异记此。
//
// ── 底层执行面（任务书 P5-T7 钉死，fork (B)）───────────────────────────────
// 原生 `ctx.subagents.interrupt(targetSessionId, { kind:'ancestor', agent })`
// ——T5 首败回滚同款：authority 'ancestor' 携 lead 活体 agent（dsh-subagent
// index.js:843-855 的 lineage 校验 + `cancel({kind:'parent'},
// { keepInbox: true })`——**保 inbox** 是这条原生边的固有语义（keepInbox
// 由宿主在 index.js:855 写死，本仓不传也不改），成员已收的询问帧/消息帧
// 不随 interrupt 抹除）+ 一把 `drainDescendants([lead])`
// 释放驻留句柄（rc.2 面；T12b-B1a 删 drainContinuableChildren 旧臂）。
// 调用序钉死（单测）：**逐成员 interrupt → 一次 drain**（与 T5 回滚同序——
// 先停火再收柄，反序会让 drain 等一个还在烧的会话）。
//
// 「保 inbox」的证明面（评审 T7-MAJOR 裁决，措辞如实收窄）：
//   * e2e **主锚** = delete 收停成员之后，driver 经原生通道（Remote
//     `subagents/prompt`，与团队消息同一条 deliverToChild/coldResume 管线）
//     向已停成员**再投一条新消息**，断言它落进成员日志（spliced/turn 活动）
//     ——成员会话与其原生 inbox 通道**活过了 teardown 的 interrupt+drain**、
//     仍接收投递，这才可证伪：若拆除把成员通道拆了（dispose 而非 interrupt
//     那类实现），这条投递落不进。drive.mjs
//     `postDeleteNativeDeliveryLandedAtAnalyst`。
//   * 旧断言（成员日志在 delete 之后仍**读到**删除前落库的询问帧/拒批/
//     批准结果）降级为**辅助证据**：append-only 日志下它不可单独证伪
//     keepInbox（drive.mjs `inboxPreservedThroughDelete` 行注同文）。
//   * keepInbox:true 本身钉在单测调用参数上（authority 'ancestor' + 精确
//     活体 lead agent + 闭形 authority 对象，与 T5 回滚臂对拍见
//     team-create.test.ts 的 `channel.interrupts` 深等值）——本仓经通道
//     不可表达 keepInbox:false，宿主写死处即语义所在，引用为证。
//
// ── deleted 后的具名不可再用（assertTeamAcceptsMessages 对齐）───────────────
// tombstone 行留在骨架（status='deleted'）：team_send_message / 握手三件对
// deleted 团队具名拒（TEAM_DELETED `team <id> is deleted`，team-message.ts
// 既有错误族——上游 assertTeamAcceptsMessages 对 deleting/deleted 的同一
// 裁决面，send.ts:67-80）；team_status 是**查询面**可读 tombstone（上游
// query.ts 对 deleted 态同样返回聚合，差异不成文即默认同构）。嵌套闸
// participantOf 只数 ACTIVE 态 + retireRunIndexes 双保险，lead 拆完可再组队。
// **T7 遗留补句（P5-T9 成文）**：`retireRunIndexes` 的两张参与索引撤账是
// **member/lead 不对称**的——delete 之后成员再问 `participationOfMember` =
// 查无此人（`NOT_PARTICIPANT` 具名拒，参与账已撤），而 lead 经 tombstone
// mirror 的 `get(teamRunId)` 仍读得到 deleted 行（state.json 留盘、镜像留行，
// 直到重启 sweep）；同一场拆除，两种失明度，这不是漏洞而是「参与账随拆队撤、
// 事实账留墓碑」的同一裁决的两面（消费面各自具名，不互相冒充）。
//
// strip-only 纪律（T5 NOTES-6）：本文件不用参数属性；零 @deepseek-ai
// import（TeamActivationChannel/TeamLiveAgents/TeamAgent 复用既有声明）。
//
// ── P6.5-T12b-B1a · 拆除单形（T10-B2 双形只剩 activation 臂）────────────────
// 本文件的 ④ 段（资源拆除）自 T12b 起只有 **activation 臂**（0.2.2-rc.2）：
// 逐成员 interrupt（**成功开火集**才进 `interruptedSessionIds`——清单要精确，
// 冒报不留）→ **逐成员精确 dispose**（清单唯一来源 =
// `store.retainedActivationHandles(teamRunId)`，B1 的进程内句柄账；`dispose()`
// 只释放该枚 activation 的驻留 epoch，Q-6 幂等，绝不指后续 resume）。
// **F3 / ARB-4 C3 改判——精确 dispose 为主，整树 drain 不再是固定尾步**：
// rc.2 `drainDescendants(root)` 会先把 root 加进 closingRoots 再 dispose 整树
// （dsh-subagent manager.ts:289-298），root 还在 = 该会话一切后续委派永久
// DRAINING（assertAdmitting :693-706），且连坐非本队孩子——旧版"每次 delete
// 都整树兜底一把"与此契约冲突（R2-M1 实证：team_create→team_delete→explore
// 抛 DRAINING）。正常路径（无 GAP、dispose 全成功）**零整树 drain**，
// 拆完可再组队（:68 契约）自此可兑现；整树兜底只在 **ledger GAP**
//（activationName 在册而句柄账缺位，精确面覆盖不到）时开火一次，
// 且开火即**明示** DRAINING（NOTE 行 + 工具返回 note）；deleted 重删是
// 真正幂等 no-op（入口态 deleted = 已收摊退账，不得误判 GAP，C3-⑤）；
// 普通 dispose fault 走**留账具名重试**（MU-1），不自动扩大成整树关停。
// **T12b-F9b（ARB-5 Q3-B）冷恢复甄别 → F9d 换面（F9C-1）→ F9f 换真 residency
// 面（ARB-5 F9-FINAL 唯一阻断）**：GAP 的第四把尺子是**成员的当前 residency**，
// 读宿主公开面 `subagents.listDescendants(lead)` 的 `activity` 列。
//   * F9b 用 root Agent registry（`deps.agents.get`）当尺子——rc.2 activation
//     child **不在**那里（`.omo/evidence/p65t9/r2-review/raw/r2-inspect.log:10`
//     实测活体未 dispose 的 child `get(childId)=false,false`），活体缺句柄被误
//     判 cold、真 GAP 被吞；
//   * F9d 改用「catalog 里有没有这枚 child 行」，**并把 `activity` 列弃用**——
//     这是错的：catalog 是 append-only 持久投影（catalog.ts:134-137），dispose
//     后行仍在（`inactive`）、重启 adopt 后旧行重投影（`inactive`），于是
//     「行在场」被当成「本进程起过」⇒ 真冷恢复被误判 GAP ⇒ 整树 drain ⇒ root
//     永久 DRAINING（ARB-5 两反例）；
//   * F9f 起判据 = `activity === 'running'`（list-children.ts:122 逐字：
//     `sessions.get(entry.id) === undefined ? 'inactive' : 'running'`，即**这一刻**
//     宿主进程里有没有这枚会话对象）：有 running 行 = 活体缺句柄 = 真 GAP ⇒
//     兜底 drain + 明示 DRAINING；只有 inactive 行 / 无行 = 历史行或冷恢复 ⇒
//     只清账 + tombstone + 明示 `cold-recovery: … ledger closed without drain`。
//     面缺席 / 遍历抛错 / 同 id 行形状不可判活（diagnostic、activity 缺失或未知）
//     = 不可观测（F9g 边界修正）⇒ **不猜冷**，继续按 GAP 处理。
// 见 `TeamDescendantRow` / `TeamSubagentFace` / `classifySubagentLiveness`。
// legacy 臂（`drainContinuableChildren` + 尝试全集 interrupt 语义）已随 0.2.0
// 旧通道整体删除。
// 形态判定（钉死裁定 T10-B2-①b 的单形延续 + F1/ARB-4 C2 消费面退役：
// **run 自带的 durable 标记为准**）：`member.activationName`（B1 落 sidecar 的
// 持久标记）在场 = activation 拆除；缺席 = legacy lineage 的回落拆除已随 T12b
// 删除——**具名 fail-loud**，不猜、不回落（DP-2 裁定 2026-12-08）。全局 shape
// reader（`deps.runtimeShape`）随消费面退役删除——单形世界不再有跨形冲突可核对。
// **OBS-1 落地（B1 遗留验收条目：违约句柄不入账）**：activation 臂里凡是有
// sessionId、账上应有 activation（activationName 在册）却在句柄账中缺席的成员
// = 违约句柄——它没有任何精确 dispose 覆盖，因此整树兜底 `drainDescendants
// ([lead])` **无条件开火一次**（不受"全部 dispose 成功"门约束），并打一行具名
// GAP 行（token `activation ledger GAP`，单测/e2e 取证）。
// dispose fault 纪律与 B1 回滚同构（MU-1）：**任一 dispose 失败 ⇒ 句柄账
// 不退账**（未收的 epoch 留在账上让重试腿可见），fault 进 `TEARDOWN_FAULT`
// 全集，账停在 `deleting`。

import { TEAM_DELETABLE_MEMBER_PHASES, type TeamStateStore } from '../team/team-state.ts'
import type { TeamAgent, TeamActivationChannel } from './team-create.ts'
import type { TeamLiveAgents } from './team-message.ts'

/**
 * T12b-F9f（ARB-5 F9-FINAL 唯一阻断）· 宿主子代理存活面的**结构化子集**：
 * `ctx.subagents.listDescendants(rootSessionId, signal)` 返回的行（rc.2
 * dsh-subagent/src/list-children.ts:67-132 / lib/index.js:2471-2535）。
 *
 * **三列全读，`activity` 是唯一的活体判据**（F9d 读 `kind`+`id` 而弃用
 * `activity` 是错的，理由见下面 `TeamSubagentFace` 与甄别段的一手事实）：
 *   * `kind` = 'child'（真会话行）/ 'diagnostic'（坏分支，**不构成**存活证明）；
 *   * `id`   = 该 child 的 durable 会话 id（与成员的 `member.sessionId` 同词汇）；
 *   * `activity` = 宿主**活体观测**，rc.2 原文逐字为
 *     `sessions.get(entry.id) === undefined ? 'inactive' : 'running'`
 *     （list-children.ts:122），即「这一刻宿主进程里有这枚会话对象」。
 *
 * 一手事实（本文件改判的全部依据）：
 *   1. child 行来自 lead 的**持久会话投影** `subagentCatalog`
 *      （list-children.ts:46-56，catalog.ts:130-140）；
 *   2. catalog 是 **append-only**（catalog.ts:134-137 `apply` 只 append，
 *      全文件无移除事件）——dispose 之后行**仍在**，以 `inactive` 形态留下；
 *   3. 进程重启 adopt 同一 lead 后，**旧行原样重投影**（同一持久投影 + 同一
 *      SessionStore 读法），`inactive` 同样是旧行的形态；
 *   4. 因此「行在场」≠ 活体（F9d 的判据把 dispose 后的死行与重启后的历史行
 *      都当成「本进程起过」，真冷恢复被误判成 GAP → 整树 drain → root 永久
 *      DRAINING）；「行缺席」也≠ 冷（catalog 尚不可读时同样缺席）。
 *    ⇒ 唯一可用的真面是 `activity === 'running'` 对应的宿主活体观测。
 */
export interface TeamDescendantRow {
  readonly kind?: string
  readonly id?: string
  readonly activity?: 'running' | 'inactive'
}

/**
 * T12b-F9f · **宿主子代理存活/活体查询面**（`ctx.subagents` 的结构化子集）。
 *
 * rc.2 能力账（为什么只有这一面、没能问出更强的 process/boot-epoch 面）：
 *   * `SubagentManager.resident`（src/manager.ts:141，`Map<SessionId,
 *     Activation>`）是 process-local 的 residency 真账——`startActivation`
 *     落账（manager.ts:1129 附近的 `this.resident.set`）、dispose/rollback 退账
 *     （manager.ts:1056/1060/:940 的 `this.resident.delete`）；**但它不在任何
 *     公开服务面上**（index.ts 无 accessor，control.ts 无 RPC），插件拿不到；
 *   * `ctx.agents`（root Agent registry）不是它：activation child 从不入册
 *     （`.omo/evidence/p65t9/r2-review/raw/r2-inspect.log:10`：活体未 dispose
 *     的 child `get(childId)=false`）——team-status.ts:239 的 `member.resident`
 *     用的是 root registry，对 team 成员**恒 false**，不是可用的成员活体面；
 *   * `listDescendants` 是公开面上**唯一**带宿主活体观测的一行（list-children.ts:122）。
 * 故冷恢复判据 = 该成员在存活面上「**没有 `activity==='running'` 的行**」。
 */
export interface TeamSubagentFace extends TeamActivationChannel {
  /**
   * 可选：rc.2 公开服务面（typert.host.js：`listDescendants(rootSessionId,
   * signal?)`）。缺席 = 存活面不可观测 ⇒ **不得**宣称冷恢复，继续按 GAP 处理。
   */
  listDescendants?(rootSessionId: string, signal: AbortSignal): Promise<readonly unknown[]>
}

/** T12b-F9f · 一次存活面读的结果（structured，便于单测逐字段钉）。 */
export type TeamLivenessVerdict =
  /** 面上有一枚 `activity==='running'` 的 child 行 = 本进程活体。 */
  | { readonly kind: 'resident' }
  /**
   * 面读到、遍历成功、该 id **可观测且确定不活**（只有 `inactive` 行 / 一行都没有）
   * → 冷。`rowPresent` 区分「append-only 历史行仍在」与「行也没有」。
   */
  | { readonly kind: 'cold'; readonly rowPresent: boolean }
  /**
   * 面缺席 / 遍历抛错 / 该成员**行形状不可判活**（同 id 的 diagnostic 行、或 child
   * 行 activity 缺失/非 running|inactive）= 不可观测，**不猜冷**（按 GAP 兜底）。
   */
  | { readonly kind: 'unobservable'; readonly reason: string }

/**
 * T12b-F9f（边界修正 F9F-EDGE-1）· 把存活面读结果压成
 * **resident | cold | unobservable** 三态。
 *
 * 判据（ARB-5 F9-FINAL 第 1 条：不得把 durable 行在场当作 resident 证明）：
 *   * 只有 `kind==='child'` 且 `activity==='running'` 的行才算活体证据；
 *   * `activity==='inactive'` 的行 = append-only 历史行（disposed / 重启前旧行），
 *     **不构成**活体，但如实记 `rowPresent`（断言面要看得见「行还在」）；
 *   * `kind==='diagnostic'` 的行（宿主 list-children.ts:105-118 在子 catalog 读
 *     失败 / mode='unknown' 时为**同一 id** 发出的行，不携带 activity）⇒ 该成员
 *     的**活体部分不可观测**：不得落 cold（F9F-EDGE-1 的 fail-open 吞活体），
 *     一律 unobservable；
 *   * 同 id 的 child 行 `activity` 缺失 / 非 `running|inactive` ⇒ 同上，行形状
 *     不可判活 = unobservable（`TeamLivenessVerdict.unobservable` 的自我声明）；
 *   * 整个遍历抛错（catalog 读不出来）由调用方压成 undefined ⇒ unobservable。
 *
 * 扫描**全量**：resident（任一 running 行）> unobservable（任一行不可判活）>
 * cold（其余）。`rowPresent` 只在确定 cold 时有意义——不可判活的行**不计入**
 * 「确定冷证据」。
 */
export function classifySubagentLiveness(
  rows: readonly unknown[],
  sessionId: string,
): TeamLivenessVerdict {
  let rowPresent = false
  let unobservableReason: string | undefined
  // 非对象行（null/数字/字符串/函数）是**面上任何** id 都无信息的噪声行，
  // 与「同 id 的行形状不对」不同：它们不为任何成员承担证据，跳过即可。
  for (const raw of rows) {
    if (raw === null || typeof raw !== 'object') continue
    const row = raw as TeamDescendantRow
    if (row.id !== sessionId) continue
    if (row.kind === 'diagnostic') {
      // 坏分支（同 id）：该成员子树读不出来 ⇒ 活体不可观测，方向必须是 GAP。
      unobservableReason ??= `diagnostic row for ${sessionId} (reason=${String((row as { reason?: unknown }).reason ?? 'unknown')})`
      continue
    }
    if (row.kind !== 'child') {
      unobservableReason ??= `row shape for ${sessionId} is not a child row (kind=${String(row.kind)})`
      continue
    }
    if (row.activity === 'running') return { kind: 'resident' }
    if (row.activity === 'inactive') {
      rowPresent = true
      continue
    }
    unobservableReason ??= `child row for ${sessionId} carries no decidable activity (activity=${String(row.activity)})`
  }
  if (unobservableReason !== undefined) return { kind: 'unobservable', reason: unobservableReason }
  return { kind: 'cold', rowPresent }
}

/** 工具名（manifest.ts team_delete 行的 id 同一词汇）。 */
export const TEAM_DELETE_TOOL_NAME = 'team_delete'

/** 本文件的日志前缀（工具层前缀体例）。 */
const LOG_PREFIX = '[omo-team team_delete]'

/**
 * run 状态白名单（上游 delete-team.ts:25-30 DELETABLE_TEAM_STATUSES 逐字
 * 词表）与 force 扩展集（:32-36 +creating|orphaned）。deleting/deleted 在
 * 白名单内 = 幂等重删的入口（上游同：重删走一遍资源拆除，interrupt/drain
 * 对已散的孩子天然 no-op，dsh-subagent index.js:849 的 resident-miss 早退）。
 */
export const TEAM_DELETABLE_STATUSES: ReadonlySet<string> = new Set<string>([
  'active',
  'shutdown_requested',
  'deleting',
  'deleted',
])
export const TEAM_FORCE_DELETABLE_STATUSES: ReadonlySet<string> = new Set<string>([
  ...TEAM_DELETABLE_STATUSES,
  'creating',
  'orphaned',
])

/** team_delete 错误族（具名 code + 上游文案；显式字段，strip-only）。 */
export class TeamDeleteError extends Error {
  readonly code: string
  constructor(message: string, code: string) {
    super(message)
    this.name = 'TeamDeleteError'
    this.code = code
  }
}

/** 工具层装配依赖（interrupt + drain 通道、活体注册表取 lead、状态骨架）。 */
export interface TeamDeleteDeps {
  /**
   * T12b-F9f：通道面即 `TeamSubagentFace`——冷恢复甄别只经公开面
   * `listDescendants`（见 `TeamSubagentFace` 的 rc.2 能力账）；`TeamActivationChannel`
   * 是它的超集，既有装配点（index.ts:357 `ctx.subagents`）零改动。
   */
  readonly subagents: TeamSubagentFace
  readonly agents: TeamLiveAgents
  readonly store: TeamStateStore
  // F1 (ARB-4 C2)：`runtimeShape` 交叉核对 reader 退役——拆除臂的权威判据是
  // run 自身的 durable 标记（`activationName`）+ 通道必选件在场，单形世界
  // 不再读全局 shape 服务。
}

/**
 * 拆除形态（T10-B2-①b 单形延续 + F1/ARB-4 C2）。判据顺序钉死：durable
 * （`activationName` / 句柄账在场）→ 通道必选件在场；durable 缺席 =
 * `TEARDOWN_SHAPE_UNRESOLVED` 具名 fail-loud。全局 shape reader 已退役，
 * 不再有 durable-vs-global 的冲突面。
 */
export interface TeamTeardownShape {
  readonly teardownShape: 'activation'
}

/** 形态判定核（纯函数，单测直钉 durable 在场/缺席 + 通道缺臂三条腿）。 */
export function resolveTeamTeardownShape(
  run: { members: readonly { sessionId?: string; activationName?: string }[] },
  // OPTIONAL 入参保持：判定的对象正是"这面 face 有没有这条收摊路"，
  // 声明成必填就等于把待测的缺席预先补上（那才是假绿的温床）。
  channel: { drainDescendants?: TeamActivationChannel['drainDescendants'] },
): TeamTeardownShape {
  const durableActivation = run.members.some((member) => member.activationName !== undefined)
  const hasActivationArm = typeof channel.drainDescendants === 'function'
  if (durableActivation) {
    if (!hasActivationArm) {
      throw new TeamDeleteError(
        `${TEAM_DELETE_TOOL_NAME}: team run carries activation names (child-preset lineage) but the subagents channel has no drainDescendants arm — the channel is misassembled for the only supported form; the run stays in 'deleting'`,
        'TEARDOWN_SHAPE_UNRESOLVED',
      )
    }
    return { teardownShape: 'activation' }
  }
  // durable 缺席（T12b-B1a，DP-2）：legacy lineage 的回落拆除臂已删——
  // 具名 fail-loud，不猜、不回落。
  throw new TeamDeleteError(
    `${TEAM_DELETE_TOOL_NAME}: no member of this run carries an activationName — the legacy-lineage teardown (drainContinuableChildren) was deleted at T12b; this run cannot be torn down by the retained activation arm and nothing was interrupted`,
    'TEARDOWN_SHAPE_UNRESOLVED',
  )
}

/** execute 的第二参（同族工具同一形状）。 */
interface TeamDeleteToolExec {
  readonly agent?: TeamAgent
  readonly signal: AbortSignal
}

/** team_delete 的成功返回（interruptedSessionIds = 本次 interrupt 的具名单）。 */
export interface TeamDeleteResult {
  readonly teamRunId: string
  readonly status: 'deleted'
  readonly forced: boolean
  readonly forceCompletedMembers: readonly string[]
  readonly interruptedSessionIds: readonly string[]
  readonly note: string
}

/**
 * 执行链（上游 deleteTeam 的序逐段对齐，见文件头①-⑥）：
 * 参数 → team 在场（TEAM_NOT_FOUND 具名）→ 权限（lead-only；force +
 * orphaned/deleting + 本队 participant 的旁路上游同形）→ 非 force 的
 * DELETABLE 门禁（`members still active` 逐字 + 点名活跃名单）→ force 的
 * 成员预清账（pending|running|idle → completed）→ 状态白名单（表外
 * `team cannot be deleted from '<status>'` 逐字）→ deleting（正常迁移；
 * force 对 creating|orphaned 绕表）→ interrupt 逐成员（ancestor = lead
 * 活体）→ drain 一把 → deleted → retireRunIndexes（tombstone 留行）。
 */
export async function executeTeamDelete(
  args: { teamRunId?: unknown; force?: unknown },
  exec: TeamDeleteToolExec,
  deps: TeamDeleteDeps,
): Promise<TeamDeleteResult> {
  if (typeof args.teamRunId !== 'string' || args.teamRunId.length === 0) {
    throw new TeamDeleteError('teamRunId is required and must be a non-empty string', 'TEAM_RUN_ID_REQUIRED')
  }
  const teamRunId = args.teamRunId
  const forced = args.force === true
  const caller = exec.agent
  if (caller === undefined) {
    throw new TeamDeleteError(
      `${TEAM_DELETE_TOOL_NAME}: exec.agent is undefined — teardown needs the live calling agent`,
      'CALLER_MISSING',
    )
  }
  const state = deps.store.get(teamRunId)
  if (state === undefined) {
    throw new TeamDeleteError(
      `${TEAM_DELETE_TOOL_NAME}: no team run '${teamRunId}' in the team state store`,
      'TEAM_NOT_FOUND',
    )
  }
  const callerSessionId = caller.session.header.id

  // 权限：lead-only；上游 hook.ts:87-98 的 force 旁路半同形——force 且
  // run 卡在 deleting/orphaned 且 caller 是本队 participant（lead 或成员）
  // 时可绕（(B) 形态无独立 session-registry，participant 查状态骨架双账）。
  const isLead = state.leadSessionId === callerSessionId
  const isMember = deps.store.participationOfMember(callerSessionId)?.teamRunId === teamRunId
  const forceBypass = forced && (state.status === 'orphaned' || state.status === 'deleting') && (isLead || isMember)
  if (!isLead && !forceBypass) {
    throw new TeamDeleteError(`${TEAM_DELETE_TOOL_NAME} is lead-only`, 'LEAD_ONLY')
  }

  // ① 非 force 的 DELETABLE 门禁（上游 :74-76 逐字文案 + 点名活跃名单，
  // 点名词尾格式与 team-message.ts 的 32KB 臂同一族）。
  if (!forced) {
    const stillActive = state.members.filter((member) => !TEAM_DELETABLE_MEMBER_PHASES.has(member.phase))
    if (stillActive.length > 0) {
      throw new TeamDeleteError(
        `members still active (${stillActive.map((member) => `${member.name}=${member.phase}`).join(', ')})`,
        'MEMBERS_STILL_ACTIVE',
      )
    }
  }

  // ② 状态白名单（表外连 force 都拒——failed 不在 force 扩展集里，上游
  // FORCE_DELETABLE_TEAM_STATUSES 的闭包事实逐字随表）。
  const deletableStatuses = forced ? TEAM_FORCE_DELETABLE_STATUSES : TEAM_DELETABLE_STATUSES
  if (!deletableStatuses.has(state.status)) {
    throw new TeamDeleteError(`team cannot be deleted from '${state.status}'`, 'TEAM_NOT_DELETABLE')
  }

  // ③ force 的成员预清账（上游 :114-123）+ 入 deleting（:125-141）。
  const forceCompletedMembers = forced ? await deps.store.forceCompleteMembers(teamRunId) : []
  if (state.status === 'creating' || state.status === 'orphaned') {
    // force 绕表臂（上游 saveRuntimeState 绕 VALIDATION 的同一语义，收窄
    // 成显式入口 team-state.ts:forceTransitionToDeleting）。
    await deps.store.forceTransitionToDeleting(teamRunId)
  } else if (state.status === 'active' || state.status === 'shutdown_requested') {
    await deps.store.transition(teamRunId, 'deleting')
  }
  // deleting/deleted：同态放行（幂等重删入口，上游 :126 同一早判）。

  // ④ 资源拆除：双形分派（T10-B2-①）。lead 活体 = ancestor authority 的载体；
  // lead 不在场 = 响亮具名拒（账已入 deleting，重试的下一拍 lead 若在，路径可续）。
  const lead = deps.agents.get(state.leadSessionId ?? callerSessionId)
  const interruptAgent = state.leadSessionId === undefined || state.leadSessionId === callerSessionId ? caller : lead
  if (interruptAgent === undefined) {
    throw new TeamDeleteError(
      `${TEAM_DELETE_TOOL_NAME}: live lead agent for session ${state.leadSessionId ?? callerSessionId} is required as ancestor authority for interrupt — retry once the lead is live`,
      'LEAD_NOT_LIVE',
    )
  }
  const current = deps.store.get(teamRunId) ?? state
  // 形态判定在任何开火**之前**（fail-loud 的牙齿：判不出形就不碰树、不碰账）。
  const teardown = resolveTeamTeardownShape(current, deps.subagents)
  const interruptedSessionIds: string[] = []
  const interruptFaults: string[] = []
  // ── activation 单臂（T12b-B1a）：逐成员 interrupt（成功开火集）───────────
  // 集合语义如实分账：只有 interrupt 成功签发的成员进 `interruptedSessionIds`
  // ——返回清单要给精确事实，不冒报未停的成员（失败者进 fault 桶并随
  // TEARDOWN_FAULT 一起点名）。
  for (const member of current.members) {
    if (member.sessionId === undefined) continue
    try {
      deps.subagents.interrupt(member.sessionId, { kind: 'ancestor', agent: interruptAgent })
      interruptedSessionIds.push(member.sessionId)
    } catch (err) {
      interruptFaults.push(`${member.name}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  // ── 精确 dispose 为主 + GAP 才兜底（F3 / ARB-4 C3）────────────────────────
  // rc.2 宿主事实（manager.ts:289-298 / :693-706）：`drainDescendants(root)`
  // 把 root 加进 closingRoots 后**整树永久关准入**——root 还在时该会话的后续
  // 一切委派（explore/atlas/再次 team_create）都抛 DRAINING，整树还连坐非本队
  // 孩子。因此整树 drain **不再是拆除的固定尾步**：正常路径逐 activation 精确
  // dispose 就收摊完毕，会话对后续委派保持开放（"拆完可再组队" :68 的成文
  // 契约自此可兑现）。
  let disposeFaults: string[] = []
  let disposedMemberNames: string[] = []
  // P7-T4/MU-1：重试腿的两本账——经公开存活面恢复成功的成员，以及
  // 「关闭事务已被 memoize、且存活面仍报活」的具名 fault（两者都在下面的
  // fault 聚合与返回面消费，故与 disposeFaults 同域声明）。
  let recoveredMemberNames: string[] = []
  // A1（P7-T4 修复段）：上一轮**已成功收摊**（close 账结局=fulfilled）的句柄，
  // 本轮只退处置账，不读面、不记 fault、不重放那笔已成功的 memoized 事务。
  let priorCollectedMemberNames: string[] = []
  let memoizedFaults: string[] = []
  let gapMemberNames: string[] = []
  // T12b-F9b（ARB-5 Q3-B）：**冷恢复**成员（进程重启后句柄账空 + 宿主侧会话
  // 已非 resident）单列一份账——他们不是 GAP，也没有可 dispose 的 epoch。
  let coldRecoveryMemberNames: string[] = []
  // T12b-F9f：冷成员的 catalog 行**仍在**（append-only，`inactive` 形态）的名单
  //——如实取证：冷 ≠ 行消失了，冷 = 行在但不活。
  let coldRowsStillPresent: string[] = []
  // T12b-F9g（F9F-EDGE-1）：判不出活体的 GAP 成员 → 理由（进 NOTE 行 + 返回）。
  const unobservableGapReasons = new Map<string, string>()
  let drainFault: string | undefined
  let backstopFired = false
  // deleted 重删真正幂等（ARB-4 C3-⑤）：入口态已是 deleted = 上一轮已精确
  // 收摊并 forgetActivationHandles 退账——句柄账空是**已收摊**的事实，不是
  // GAP。把历史成员误判成 GAP 再开整树兜底，就是本批要拆掉的永久闭闸。
  const alreadyDeletedAtEntry = state.status === 'deleted'
  {
    const retained = deps.store.retainedActivationHandles(teamRunId)
    // OBS-1（B1 遗留验收条目）：账上应有 activation（activationName 在册）、
    // 会话可寻址，句柄账里却没有这枚句柄 = 违约句柄——精确 dispose 覆盖不到
    // 它，兜底闸只为它开。点名，不静默。
    //
    // **T12b-F9b 冷恢复甄别（ARB-5 Q3-B，实锤见 arb-5/cold-delete-probe.log）**：
    // 上面的三条件**不足以**判定违约。宿主事实（team-state.ts:1393-1397）：
    // `activationName` 是 durable sidecar 标记（跨 boot 在册），而
    // `activationHandles` 是**进程内**表——`rebuildIndexes()`（:863-869）在
    // boot 时**无条件 clear**，注释原文即「boot 重建 = 新进程，旧进程的
    // activation 句柄全部失效」。于是进程一重启，每个成员都同时满足
    // 「activationName 在册 + 会话 id 可寻址 + 句柄账无此名」——旧判据把整队
    // 冷恢复成员一律误判 GAP，随即整树 drainDescendants 把 root 永久塞进
    // closingRoots（后续一切委派抛 DRAINING、连坐非本队孩子），而**根本没有任何
    // 可 dispose 的 epoch 可收**。冷恢复探针实测 drainCalls=1 / 0 precise dispose。
    //
    // 甄别条件（第四把尺子，与前三条件同读）：该成员会话此刻在宿主活体注册表里
    // **非 resident**（`agents.get(sessionId) === undefined`，team-status.ts:239 /
    // team-message.ts:562 的同一活体事实面）= 宿主重启后子会话已不存在。此时
    // 「句柄账缺位」不是违约，而是**句柄账与活体现实一致**：无可 dispose、
    // 无需 drain。反例（真正的 GAP）方向不变：只要成员有**能应答 interrupt**
    // 的活体会话（drain 只可能发生在活体树上），句柄缺位就仍是违约 → 兜底。
    //
    // **T12b-F9d（ARB-5 自查 F9C-1）——第四把尺子换面**：`deps.agents.get` 是
    // **root Agent registry**，而 rc.2 activation child 根本不住在那里。宿主
    // 铁证 `.omo/evidence/p65t9/r2-review/raw/r2-inspect.log:10`：两枚 activation
    // child 已启动且**尚未 dispose** 时 `registryAgentIds=t15-parent`、
    // `get(childId)=false,false`——用 root registry 判 cold，就是把**活体缺句柄**
    // 一律误判成冷恢复（真 GAP 被吞、账照删、tombstone 照立，活体成员/子树
    // 遗留）。弃用该面，换**宿主自己的子代理存活面**：
    // `deps.subagents.listDescendants(lead, signal)`（rc.2
    // dsh-subagent/lib/index.js:3152 → :2471，逐行 `activity: sessions.get(id)
    // === undefined ? 'inactive' : 'running'`，:2530）——它走 SessionStore +
    // subagent/catalog，与 manager 自己判活是同一面，**与 root registry 无关**，
    // 且 settled/idle 的活体 child 在 catalog 里仍是 `running` 行（T15 实锤：
    // `roster children already settled → inactive rows` 仅在 dispose 之后）。
    // 反向的**行在场**同样算活体：catalog 里有这枚 child 的行（哪怕 active 场
    // 说 inactive）= 本进程曾把它起成 child ⇒ 不是「重启后消失」⇒ 仍是 GAP。
    // 只有「whole-tree 遍历成功 + 该会话 id **无任何 child 行**」才允许宣称
    // 冷恢复；遍历失败 / 面缺席 = **不敢宣称冷**，继续按 GAP 处理（宁可兜底
    // 也不吞活体——F9b 的不猜边界原样保留）。
    //
    // **T12b-F9f（ARB-5 F9-FINAL 唯一阻断）——判据从「行在不在」换成
    // 「行是不是活的」**：F9d 读 `kind`+`id` 而**弃用** `activity`，宣称「有行
    // = 本进程起过 = 活体」「无行 = 重启后消失 = 冷」。宿主一手事实逐条反驳
    // （label 行号见 `TeamDescendantRow` 注释）：catalog 是 append-only 持久
    // 投影（catalog.ts:134-137），dispose 之后**行仍在**以 `inactive` 留下
    //（tests/e2e/probes/team-probe-plugin/index.js:48-50 与
    // drive.mjs:23142-23146 的拆除断言本身就是「全 inactive 行仍在」），重启
    // 同 id adopt 之后**旧行原样重投影**（同一持久投影）。于是两个反例都被
    // F9d 判成 GAP：① 成员 dispose 后行仍在（`inactive`）→ 真 GAP 兜底 → root
    // 永久 DRAINING；② 重启 adopt 后旧行重投影（`inactive` 直到真 adopt）→
    // 同一误判。唯一能区分「活」与「历史行」的列是 `activity`——它的语义逐字
    // 是 `sessions.get(id) === undefined ? 'inactive' : 'running'`
    //（list-children.ts:122），即**这一刻**宿主进程里有没有这枚会话对象。
    // 甄别（三态，见 `classifySubagentLiveness`）：
    //   * `resident`（面上有一枚 `activity==='running'` 的同 id child 行）⇒
    //     活体缺句柄 = 真 GAP ⇒ 兜底 drain + 明示 DRAINING；
    //   * `cold`（遍历成功，面上同 id 行**可观测且确定不活**——只在 `inactive`
    //     形态 / 一行都没有）⇒ 历史行 / 冷恢复：无可 dispose、无可 drain ⇒
    //     只清账 + tombstone + 明示；
    //   * `unobservable`（面缺席 / 遍历抛错 / **同 id 的 diagnostic 行** /
    //     activity 缺失或非 running|inactive 的畸形 child 行）⇒ **不猜冷**，
    //     按 GAP 兜底开火（F9g 边界修正 F9F-EDGE-1：行形状判不出活体 ≠ 已证明
    //     不活；`diagnostic` 行恰恰是宿主对**同一 id** 的「子树读不出来」通报）。
    const livenessRows: readonly unknown[] | undefined = await (async () => {
      if (typeof deps.subagents.listDescendants !== 'function') return undefined
      const rootSessionId = state.leadSessionId ?? callerSessionId
      try {
        const rows = await deps.subagents.listDescendants(rootSessionId, new AbortController().signal)
        return Array.isArray(rows) ? rows as readonly unknown[] : undefined
      } catch {
        // 遍历失败 = 存活面不可观测 ⇒ 返回 undefined（下面的 cold 恒 false：
        // 不猜冷，按 GAP 走）。静默但**方向安全**：错的代价是多一次可恢复的
        // 兜底，不是把活体当成重启残留。
        return undefined
      }
    })()
    // T12b-F9f 取证行（真机腿的诊断面）：成员面 / 存活面 / 判词逐成员一行。
    // 前几轮的真机诊断在没有这行时只能靠猜（`gapCandidates` 空 ⇒ 两条分支都
    // 不写 NOTE，note 看起来像"正常收摊"）。
    console.log(
      `${LOG_PREFIX} team ${teamRunId} residency probe: members=${JSON.stringify(current.members.map((member) => ({ name: member.name, sessionId: member.sessionId ?? null, activationName: member.activationName ?? null, phase: member.phase })))}, retainedHandles=${JSON.stringify([...retained.keys()])}, status=${current.status}, face=${livenessRows === undefined ? 'absent' : `${livenessRows.length} rows`}`,
    )
    // 逐成员三态判定（每次调一次纯函数，测试可直接钉这一枚）。
    const livenessOf = (member: { name: string; sessionId?: string }): TeamLivenessVerdict =>
      member.sessionId === undefined || livenessRows === undefined
        ? { kind: 'unobservable', reason: member.sessionId === undefined ? 'member has no sessionId' : 'survival face absent or threw' }
        : classifySubagentLiveness(livenessRows, member.sessionId)
    const coldRecovery = (member: { name: string; sessionId?: string }): boolean =>
      livenessOf(member).kind === 'cold'
    // F9g：`unobservable` 成员**不进** cold 名单（只清账跳过兜底的那条路只对
    // 确定冷开放），于是它们留在下面的 GAP 候选里 = 兜底开火的那一侧。
    // 取证：不可观测的 GAP 成员单独一行点名（reason 逐成员如实），避免
    // 「GAP 行在场但看不出为什么判 GAP」。
    const gapCandidates = alreadyDeletedAtEntry ? [] : current.members
      .filter((member) => member.sessionId !== undefined
        && member.activationName !== undefined
        && !retained.has(member.name))
    gapMemberNames = gapCandidates.filter((member) => !coldRecovery(member)).map((member) => member.name)
    for (const member of gapCandidates) {
      const verdict = livenessOf(member)
      if (verdict.kind === 'unobservable') unobservableGapReasons.set(member.name, verdict.reason)
    }
    coldRecoveryMemberNames = gapCandidates.filter((member) => coldRecovery(member)).map((member) => member.name)
    // 取证用：冷成员的 catalog 行是否仍在（append-only 事实），进 cold NOTE 行。
    coldRowsStillPresent = coldRecoveryMemberNames.filter((name) => {
      const member = gapCandidates.find((candidate) => candidate.name === name)
      const verdict = member === undefined ? undefined : livenessOf(member)
      return verdict?.kind === 'cold' && verdict.rowPresent
    })
    // 逐成员精确 dispose：清单唯一 = 句柄账（B1 的进程内账，Q-6 epoch 身份）。
    //
    // **P7-T4 / MU-1（F-7）恢复路径——重试不得再 await 同一笔关闭事务**：
    // 宿主 `close()` 把一枚 activation 的关闭事务 **memoize**
    //（dsh-subagent/src/manager.ts `private dispose()`→`close()`；已发布 lib
    // 锚 `index.js:1878-1888`：`if (activation.closing !== undefined) return
    // activation.closing`）。首次 dispose 失败 ⇒ 该句柄此后每次 `dispose()`
    // 都拿回**同一枚已拒 promise**（`finishDisposal` 在尾段 rethrow，lib
    // `:2120-2179`），所以「留账 + 精确重放 dispose」在真机上永不自愈——
    // p65t12b/f3-r2 F1 记的就是这条死路，旧单测的二次 dispose 成功是 mock 面。
    //
    // 恢复走**公开面**，不重放那笔事务（三态）：
    //   1. 关闭事务**未发起** ⇒ 第一次也是唯一一次 `dispose()`（正常路径，
    //      与 F3 完全一致：逐 activation 精确、零整树 drain）。
    //   2. 已发起 + 公开存活面（`listDescendants`，F9f 已钉的同一枚面）判该
    //      会话 **cold**（确定不活）⇒ **驻留已经释放**，这是宿主自己给的证据：
    //      `finishDisposal` 在 rethrow **之前**无条件 `this.resident.delete
    //      (childId)` + `activation.releaseSlot()`（manager.ts finishDisposal
    //      尾段）——「关闭事务报了错」≠「驻留还持着」。句柄退账、具名 NOTE、
    //      **不记 fault**，拆除在此收摊，零整树 drain。
    //   3'. **A1（仲裁修复段）**：已发起且结局记为 **fulfilled** ⇒ 那笔 memoized
    //      事务**已经成功收摊**（宿主 memoize 的是同一笔事务，其结局可以是成功：
    //      lib `:1878-1883`）。本轮**只逻辑跳过**：不读存活面、不记 fault、不
    //      re-await，**句柄与 fulfilled 结局都留在账上**（仲裁 D1：单项物理
    //      retire 会让该成员在后续轮被 GAP 判据重吞并开整树 drain）；收账由
    //      「整 run 无 fault」门 `forgetActivationHandles` 统一完成。
    //   3. 结局确证 **rejected**（或未确证）+ 存活面仍判 **resident / unobservable** ⇒ 进程内没有任何
    //      公开面能取到这枚 epoch 的**新**句柄（`startActivation` 的
    //      reserved-childId 冷 resume 只向**非 resident** 身份开放；external
    //      后端的 reserved id 一律 `UNSUPPORTED_CAPABILITY`），也没有别的
    //      in-process 收摊面。保持留账 + **具名** fault，并把可执行的人工
    //      恢复写进错误面（A3 口径：① 重启宿主并**恢复同一 lead 会话**——
    //      lead 不在场时重删会先撞 `LEAD_NOT_LIVE`（:437-444 的 ancestor
    //      authority 要求），"结束 lead 会话"不是可执行前置；② 对同一
    //      teamRunId 重跑 `team_delete`；③ 只有存活面**可观测且证明**未覆盖成员
    //      为 cold 时才零 drain 收账，面不可观测时它们落 GAP 臂、整树兜底**可能
    //      开火**。因此不得无条件承诺 zero drain）。**绝不**为普通 dispose fault
    //      主动开整树兜底（ARB-4 C3-③），也绝不宣称重试有效。
    const memberByName = new Map(current.members.map((member) => [member.name, member]))
    for (const [memberName, activation] of retained) {
      if (deps.store.activationCloseAttempted(teamRunId, memberName)) {
        const closeOutcome = deps.store.activationCloseOutcome(teamRunId, memberName)
        if (closeOutcome === 'fulfilled') {
          // A1 + D1（仲裁修复段）：上一轮那笔 memoized 事务**已 fulfilled** ⇒
          // epoch 已被宿主收摊。本轮**只逻辑跳过**：不读存活面（面故障因此没有
          // 把已收口成员谎报成 fault 的机会）、不记 fault、不 re-await，并且
          // **保留句柄与 fulfilled 结局**——物理 retire 会把结局账抹掉，下一轮
          // GAP 判据（durable activationName + 无 retained 句柄）就会把这名已
          // 收账成员重新纳入并开整树 drain（D1 复现形）。统一收账由下面的
          // 「整 run 无 fault」门 forgetActivationHandles 完成。
          priorCollectedMemberNames.push(memberName)
          console.log(
            `${LOG_PREFIX} NOTE team ${teamRunId}: A1 close-ledger bookkeeping — member '${memberName}' handle's close transaction was already initiated AND completed successfully in an earlier round (the host memoizes the SAME transaction, and its outcome can be success: lib index.js:1878-1883). This retry therefore SKIPPED it logically — no re-await, no survival-face read, no fault, no drain — while the handle and its fulfilled outcome STAY on the ledger, to be forgotten only when the whole run closes fault-free (arbiter D1: physically retiring it here would erase the outcome and let a later round re-swallow this collected member as an activation-ledger GAP)`,
          )
          continue
        }
        // 只有**确证被拒**（或结局未确证）的句柄才配走下面的公开面恢复/具名
        // fault 路径——「再 await 必得同一枚已拒 promise」这句话只对它们成立。
        const member = memberByName.get(memberName)
        const verdict: TeamLivenessVerdict = member === undefined
          ? { kind: 'unobservable', reason: 'member is no longer listed in the roster' }
          : livenessOf(member)
        if (verdict.kind === 'cold') {
          recoveredMemberNames.push(memberName)
          // A4（仅文案）：冷证据按行形状分述——`inactive` 同 id 行 vs **成功遍历后
          // 无匹配行**（F9g 契约：后者同样归 cold，见 p65t12b/f9g/INDEX.md 与
          // team-create.ts 的 TeamDescendantRow 注释）；不得对无行也说「reports
          // NOT resident」，那是越过证据的措辞。
          // 收口措辞同按 rowPresent 分述（A4 后半句，同一风格）：inactive 行才是
          // **宿主自己的信号**；成功遍历无行只是**账面判定**（F9g 契约），不是面证明——
          // 对从不在这张面出现的成员（如 external 后端），旧尾句强于面所能证明的。
          const coldEvidence = verdict.rowPresent
            ? `the survival face (listDescendants) still carries this session's child row stamped activity='inactive' (append-only catalog: a row that is present but not live) — that row IS the host's own signal that no live epoch in this process holds the residency (finishDisposal deletes residency and releases the capacity slot BEFORE it rethrows)`
            : `the survival face enumerated the whole tree successfully and returned NO child row for this session id (F9g contract: a successful enumeration without a matching row is cold, not unobservable) — the ledger therefore closes this member as cold by that bookkeeping contract, NOT by a face proof (a session that never appears on this face offers no host-side signal either way)`
          console.log(
            `${LOG_PREFIX} NOTE team ${teamRunId}: MU-1 recovery — member '${memberName}' handle's close transaction was ALREADY initiated and its recorded outcome is NOT success, so this retry did NOT re-await it (a second dispose() on a rejected transaction returns the SAME rejected promise). Cold evidence on the public face: ${coldEvidence}. Teardown completed here — no whole-tree drain, lead stays open for delegation; the handle and its recorded outcome stay on the ledger until the run's fault-free forget gate`,
          )
          continue
        }
        memoizedFaults.push(
          `${memberName}: close transaction already initiated and its recorded outcome is ${closeOutcome === 'rejected' ? 'REJECTED' : 'UNCONFIRMED'} (re-awaiting this handle can only return the SAME settled promise — MU-1), and the public survival face still reports it ${verdict.kind === 'resident' ? 'RESIDENT' : `UNOBSERVABLE (${verdict.reason})`}; no public face hands out a NEW handle for a still-resident epoch (reserved-childId cold resume only admits non-resident identities; reserved ids are UNSUPPORTED_CAPABILITY for external backends) — NAMED MANUAL RECOVERY (executable order): (1) restart the host and resume the SAME lead session — team_delete needs a live lead agent as interrupt authority, a deleted lead session makes the retry fail LEAD_NOT_LIVE; (2) re-run ${TEAM_DELETE_TOOL_NAME} for teamRunId ${teamRunId}; (3) the ledger then closes WITHOUT drain ONLY IF the survival face is observable and proves the uncovered members cold (inactive row or a successful enumeration with no row); if the face is unobservable, those members fall into the GAP arm and the whole-tree backstop may fire (DRAINING). No zero-drain outcome is promised unconditionally`,
        )
        continue
      }
      // 关闭事务发起前先入账：一旦 await 过，这枚句柄在进程内就再也拿不回
      // 「未发起」状态（宿主 memoize），重试腿必须看得见这件事。
      deps.store.markActivationCloseAttempted(teamRunId, memberName)
      try {
        await activation.dispose()
        // A1：结局入账——这枚 memoized 事务确证**成功**，次轮重试只退账。
        deps.store.markActivationCloseOutcome(teamRunId, memberName, 'fulfilled')
        disposedMemberNames.push(memberName)
      } catch (err) {
        // A1：确证**被拒**：下一轮才允许说「再 await 只会拿回同一枚已拒 promise」。
        deps.store.markActivationCloseOutcome(teamRunId, memberName, 'rejected')
        // MU-1 纪律：dispose 失败**不退账**（下面的 forget 由无 fault 全
        // 成功门控），未收的 epoch 留在账上，重试腿走上面的公开面恢复。
        // **也不自动扩大成整树关停**（ARB-4 C3-③）：整树兜底只属于 GAP。
        disposeFaults.push(`${memberName}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
    // 整树兜底 drainDescendants([lead]) **仅当 ledger GAP**（F3/ARB-4 C3-③）：
    // GAP 成员没有任何精确覆盖，兜底是他们唯一的收摊面；zero-GAP 的正常路径
    // 一次都不调。开火即明示（NOTE + 下面的工具返回 note）：本会话委派自此
    // 进入 DRAINING/关闭，同树非本队孩子一并受影响。
    if (gapMemberNames.length > 0) {
      backstopFired = true
      try {
        await deps.subagents.drainDescendants([interruptAgent])
      } catch (err) {
        drainFault = err instanceof Error ? err.message : String(err)
      }
      if (unobservableGapReasons.size > 0) {
        const named = gapMemberNames
          .filter((name) => unobservableGapReasons.has(name))
          .map((name) => `${name} [${unobservableGapReasons.get(name)}]`)
          .join('; ')
        console.log(
          `${LOG_PREFIX} NOTE team ${teamRunId}: survival face UNOBSERVABLE for ${unobservableGapReasons.size} member(s) — ${named}; a row shape that cannot decide liveness is NOT proof of cold (F9F-EDGE-1), so those members were judged by the safe direction: GAP (backstop fires, ledger close never swallows them)`,
        )
      }
      console.log(
        `${LOG_PREFIX} NOTE team ${teamRunId}: activation ledger GAP — member(s) ${gapMemberNames.join(', ')} carry an activationName but have NO retained handle in the ledger (违约句柄不入账, OBS-1); precise dispose could not cover them, the whole-tree backstop drainDescendants([lead]) fired once to collect them (loud-but-checked) — EXPLICIT: this lead session's delegation is now DRAINING/CLOSED, further delegation on this root throws DRAINING until the root session disposes, and non-team children of the same tree were drained too`,
      )
    }
    // 退账门（F3 收紧）：**任一 fault（interrupt/dispose/memoized-retry/drain）
    // 都不退账**——账不收口时句柄留在账上，重试腿逐枚走上面的公开面恢复，
    // 永远不需要靠整树兜底来找未收的 epoch。**MU-1 恢复成功（cold 已释放）
    // 不是 fault**，它正是这条腿要产出的收摊证据。
    if (interruptFaults.length === 0 && disposeFaults.length === 0 && memoizedFaults.length === 0 && drainFault === undefined) {
      deps.store.forgetActivationHandles(teamRunId)
    }
  }

  // P5-T16（评审 MAJOR-1 更正）：**任一拆解 fault ⇒ 账不收口**。
  //
  // 第一轮修复轮曾把「只有 drain 失败」判成「成员全停摆 ⇒ 账可安全收口」——
  // **那条推理是错的**，本轮评审把它驳回了，理由成立：
  //   * 原生 `interrupt` 只是**发起异步取消**，不代表目标已经停下；
  //   * DSH 的 `drainChildren`（dsh-subagent/lib/index.js:929-940）在
  //     exact-live-parent 校验失败时**在任何 child release 之前**就抛
  //     `UNAUTHORIZED`；child dispose 失败同样会让 drain 抛错——所以
  //     **drain 失败恰恰意味着「成员可能仍在 resident 且仍在跑」**。
  // 收账（deleted + 撤参与索引）会把这些成员变成**无主且仍在运行**的孤儿。
  //
  // 更正：任何 fault（成员 interrupt 失败 **或** drain 失败）都
  //   * 账**留在 `deleting`**（`deleting` 在门禁白名单内 ⇒ 重删合法），且
  //   * 抛具名 TEARDOWN_FAULT，错误文本写明「重跑同一 teamRunId 即可续上」
  //     （interrupt/drain 对已散的孩子天然 no-op，重跑是幂等的）。
  // 这同时是第一轮 MINOR-6 给的两案里的**第 2 案**（「drain 的 UNAUTHORIZED
  // 降级为非致命并在错误文本里写明可重试」）——第一轮我选了第 1 案（收账），
  // 本轮按评审驳回改选第 2 案。永久性 fault 的收口仍由 boot 的 deleting
  // 清扫（STALE_DELETING_TTL_MS）负责。
  const faults = [
    ...interruptFaults,
    ...disposeFaults.map((fault) => `dispose: ${fault}`),
    ...memoizedFaults.map((fault) => `dispose-retry: ${fault}`),
    ...(drainFault === undefined ? [] : [`drain: ${drainFault}`]),
  ]
  if (faults.length > 0) {
    throw new TeamDeleteError(
      `${TEAM_DELETE_TOOL_NAME}: teardown faults for team ${teamRunId}: ${faults.join('; ')} — `
      + `the ledger is NOT closed and the run stays in 'deleting' (a member may still be resident and running, so closing the ledger would orphan it); `
      // GAP 兜底一旦开火，即便 drain 抛错 root 也已入 closingRoots（rc.2
      // manager.ts:289-298 先入集再 dispose）——抛出的错误同样必须明示（C3-④）。
      + (backstopFired ? `NOTE: the whole-tree backstop drainDescendants([lead]) FIRED for the activation ledger GAP — this lead session's delegation is DRAINING/CLOSED until the root session disposes (non-team children of the same tree were drained too); ` : '')
      + (memoizedFaults.length > 0
        // MU-1：这一类 fault 的重跑**不会**重放那笔被 memoize 的关闭事务
        //（再 await 只会拿回同一枚已拒 promise）；错误面必须把可执行的人工
        // 恢复写清楚，而不是重复那句「re-run ... interrupts and dispose are idempotent」。
        ? `re-run ${TEAM_DELETE_TOOL_NAME} for the same teamRunId to finish the teardown (interrupts are idempotent; a handle whose close transaction already ran is recovered through the host's public survival face, never by re-awaiting that transaction — see the dispose-retry lines above for the named manual recovery)`
        // A2：首轮 dispose fault / 纯 interrupt fault 的文案也不得再承诺
        // 「dispose 幂等可重放」——同一枚句柄的 close 事务被宿主 memoize，重放
        // 只会拿回同一枚已 settle 的 promise。恢复口径与 :733 一致：按**已记
        // 结局**（fulfilled 退账 / rejected 走公开面）或公开存活面恢复。
        : `re-run ${TEAM_DELETE_TOOL_NAME} for the same teamRunId to finish the teardown (interrupts are idempotent; a member's close transaction is NOT replayed — the retry recovers each handle by its recorded close outcome, or through the host's public survival face, never by re-awaiting a transaction that already settled)`),
      'TEARDOWN_FAULT',
    )
  }

  // ⑤ → deleted + ⑥ 参与索引撤账（tombstone 留行）。
  // 幂等重删：`deleted` 是终态（迁移表 `deleted: ∅`），再转一次会抛
  // INVALID_TRANSITION——「deleting/deleted 在白名单内 = 幂等重删的入口」这句
  // 契约要求重删**成功**，故终态已到位时跳过迁移。
  const beforeClose = deps.store.get(teamRunId)
  if (beforeClose?.status !== 'deleted') {
    await deps.store.transition(teamRunId, 'deleted')
  }
  deps.store.retireRunIndexes(teamRunId)
  // 返回面必须如实分账三种拆除形态（ARB-4 C3-④ + T12b-F9b/ARB-5 Q3-B）：
  // 正常=零整树 drain、会话仍可委派；冷恢复=零 drain + 明示「成员会话已非
  // resident、账已收口」；GAP 兜底开火=DRAINING 明示，不得再冒报"可再组队"。
  const coldRecoveryClause = coldRecoveryMemberNames.length > 0
    ? `cold-recovery: member sessions (${coldRecoveryMemberNames.join(', ')}) are NOT resident on the host's live subagent face (listDescendants: no child row with activity='running'${coldRowsStillPresent.length > 0 ? `; their append-only catalog row is still present as activity='inactive' for ${coldRowsStillPresent.join(', ')}` : ''}) — the activation handles died with the previous process (or were already disposed), so there was NO handle to dispose and NO whole-tree drain was needed; the ledger is closed`
    : undefined
  // 三态在返回面同形分账（F9g）：unobservable 成员**不得**进 cold 措辞——它们
  // 是「判不出」而不是「已证明不活」，与 GAP 同一侧（兜底已开火那批），
  // 逐成员点名 + reason 如实，避免把「不猜」讲成「确认冷」。
  const unobservableClause = unobservableGapReasons.size > 0 && backstopFired
    ? `; additionally the survival face was UNOBSERVABLE for ${[...unobservableGapReasons].map(([name, reason]) => `${name} [${reason}]`).join('; ')} — an undecidable row is NOT proof of a cold member (F9F-EDGE-1), so those members were treated as GAP, were NOT claimed as cold and their ledger close never swallowed them`
    : ''
  const recoveredClause = (recoveredMemberNames.length > 0
    ? ` + ${recoveredMemberNames.length} activation(s) recovered on retry through the host's public survival face (${recoveredMemberNames.join(', ')}: close transaction already initiated, outcome not success, NOT re-awaited; the survival face proves the epoch is not live in this process)`
    : '') + (priorCollectedMemberNames.length > 0
    ? ` + ${priorCollectedMemberNames.length} activation(s) whose close transaction had ALREADY completed successfully in an earlier round (${priorCollectedMemberNames.join(', ')}: logically skipped this round — no re-await, no survival-face read, no fault — while the handle and its fulfilled outcome stay on the ledger until the whole run closes fault-free; arbiter D1)`
    : '')
  const teardownClause = backstopFired
    ? `activation arm: ${interruptedSessionIds.length} interrupted + ${disposedMemberNames.length} activation(s) disposed precisely${recoveredClause} + whole-tree drainDescendants([lead]) backstop FIRED ONCE for the activation-ledger GAP (${gapMemberNames.join(', ')})${unobservableClause} — this lead session is now DRAINING: further delegation on this root throws DRAINING until the root session disposes, non-team children of the same tree drained too`
    : coldRecoveryClause !== undefined
      ? `activation arm: ${interruptedSessionIds.length} interrupted + ${disposedMemberNames.length} activation(s) disposed precisely${recoveredClause} — ${coldRecoveryClause}`
      : `activation arm: ${interruptedSessionIds.length} interrupted + ${disposedMemberNames.length} activation(s) disposed precisely${recoveredClause}, NO whole-tree drain (precise-dispose-only; this lead session stays open for new delegation)`
  if (coldRecoveryClause !== undefined && !backstopFired) {
    console.log(`${LOG_PREFIX} NOTE team ${teamRunId}: cold-recovery mutation — member(s) ${coldRecoveryMemberNames.join(', ')} carry a durable activationName but are NOT resident on the host's live subagent face (listDescendants of the lead: no child row with activity='running'; the catalog is append-only, so a disposed or pre-restart row can still be present as activity='inactive'${coldRowsStillPresent.length > 0 ? ` — still present: ${coldRowsStillPresent.join(', ')}` : ' — no row at all'}) and the in-process handle ledger is empty by construction (team-state.ts rebuildIndexes clears it at boot); there is nothing to dispose and nothing to drain — ledger closed without drain (ARB-5 Q3-B / F9f live-residency face)`)
  }
  console.log(
    `${LOG_PREFIX} team ${teamRunId} deleted (${teardownClause}, forced=${forced}${forceCompletedMembers.length > 0 ? `, force-completed: ${forceCompletedMembers.join(', ')}` : ''})`,
  )
  return {
    teamRunId,
    status: 'deleted',
    forced,
    forceCompletedMembers,
    interruptedSessionIds,
    note: backstopFired
      ? `team ${teamRunId} deleted — WARNING: activation ledger GAP (${gapMemberNames.join(', ')}) forced the whole-tree backstop drainDescendants([lead])${unobservableClause}; this lead session's delegation is NOW DRAINING/CLOSED — further delegation on this root session throws DRAINING until the root session disposes, and non-team children of the same tree were drained too; the teamRunId is now retired`
      : alreadyDeletedAtEntry
        ? `team ${teamRunId} re-deleted — idempotent re-delete of an already-deleted run: the handles were retired by the earlier delete, nothing was disposed or drained again; the teamRunId stays retired`
        : coldRecoveryClause !== undefined
          // A1：同一轮里可能既有冷恢复成员（句柄随旧进程消失）又有 fulfilled 退账/
          // 公开面恢复成员（本进程早前已收）——返回面必须把后者也点到，不得被
          // 冷恢复措辞吞掉（否则读者看不出这些句柄是本进程内退的账）。
          ? `team ${teamRunId} deleted — cold-recovery: member sessions (${coldRecoveryMemberNames.join(', ')}) are not resident on the host's live subagent face (listDescendants: no child row with activity='running'), ledger closed without drain (no activation handle survived the process restart, so there was nothing to dispose and no whole-tree drain was needed)${recoveredClause}; this session stays open for new delegation; the teamRunId is now retired`
          : `team ${teamRunId} deleted — member sessions interrupted with inbox preserved (native keepInbox); activations disposed precisely${recoveredClause}, NO whole-tree drain, this session stays open for new delegation; the teamRunId is now retired`,
  }
}

/** team_delete 定义（描述 = 上游 lifecycle-shutdown-tools.ts:53-58 逐字）。 */
export function createTeamDeleteDefinition(deps: TeamDeleteDeps): unknown {
  return {
    name: TEAM_DELETE_TOOL_NAME,
    description:
      'Delete a completed or shutdown-approved team run. Pass force=true to tear it down even while members are still active. '
      + 'Teardown interrupts every member session (native keepInbox — received messages are preserved) and drains the continuable children, then the teamRunId is retired: messaging/shutdown tools refuse it by name.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['teamRunId'],
      properties: {
        teamRunId: { type: 'string', minLength: 1, description: 'Team run id to delete.' },
        force: { type: 'boolean', description: 'Tear down even while members are still active.' },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['teamRunId', 'status', 'forced', 'forceCompletedMembers', 'interruptedSessionIds', 'note'],
        properties: {
          teamRunId: { type: 'string' },
          status: { type: 'string', enum: ['deleted'] },
          forced: { type: 'boolean' },
          forceCompletedMembers: { type: 'array', items: { type: 'string' } },
          interruptedSessionIds: { type: 'array', items: { type: 'string' } },
          note: { type: 'string' },
        },
      },
      render: (_args: unknown, value: unknown) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    execute: (args: { teamRunId?: unknown; force?: unknown }, exec: TeamDeleteToolExec) =>
      executeTeamDelete(args, exec, deps),
  }
}

/**
 * 按角色分发：lead 面（root 会话）装 team_delete；**成员面结构性缺席**
 * （任务书 P5-T7 交付面 5：结构性仍无 team_create/team_delete/
 * team_shutdown_request——权限闸是第二道，结构缺面是第一道）。
 */
export function registerTeamDeleteSurface(
  ctx: { on(event: 'agent/created', listener: (payload: { agent: TeamAgent }) => unknown): unknown },
  deps: TeamDeleteDeps,
): () => void {
  const off = ctx.on('agent/created', ({ agent }) => {
    const header = agent.session.header
    const isChild = header.origin === 'subagent' || header.parentSession !== undefined
    if (isChild) return
    agent.ctx.tools.register(createTeamDeleteDefinition(deps))
    console.log(`${LOG_PREFIX} lead-only delete surface installed on root session ${header.id}`)
  })
  return () => {
    if (typeof off === 'function') (off as () => void)()
  }
}
