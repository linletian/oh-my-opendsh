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
// import（TeamContinuableChannel/TeamLiveAgents/TeamAgent 复用既有声明）。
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
import type { TeamAgent, TeamContinuableChannel } from './team-create.ts'
import type { TeamLiveAgents } from './team-message.ts'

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
  readonly subagents: TeamContinuableChannel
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
  channel: { drainDescendants?: TeamContinuableChannel['drainDescendants'] },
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
  let gapMemberNames: string[] = []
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
    gapMemberNames = alreadyDeletedAtEntry ? [] : current.members
      .filter((member) => member.sessionId !== undefined
        && member.activationName !== undefined
        && !retained.has(member.name))
      .map((member) => member.name)
    // 逐成员精确 dispose：清单唯一 = 句柄账（B1 的进程内账，Q-6 epoch 身份）。
    for (const [memberName, activation] of retained) {
      try {
        await activation.dispose()
        disposedMemberNames.push(memberName)
      } catch (err) {
        // MU-1 同构纪律：dispose 失败**不退账**（下面的 forget 由无 fault 全
        // 成功门控），未收的 epoch 留在账上，重试腿看得见。**也不自动扩大成
        // 整树关停**（ARB-4 C3-③）：普通 dispose fault 走留账具名重试，
        // 整树兜底只属于 GAP——留账重试是这条纪律的执行面。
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
      console.log(
        `${LOG_PREFIX} NOTE team ${teamRunId}: activation ledger GAP — member(s) ${gapMemberNames.join(', ')} carry an activationName but have NO retained handle in the ledger (违约句柄不入账, OBS-1); precise dispose could not cover them, the whole-tree backstop drainDescendants([lead]) fired once to collect them (loud-but-checked) — EXPLICIT: this lead session's delegation is now DRAINING/CLOSED, further delegation on this root throws DRAINING until the root session disposes, and non-team children of the same tree were drained too`,
      )
    }
    // 退账门（F3 收紧）：**任一 fault（interrupt/dispose/drain）都不退账**——
    // 账不收口时句柄留在账上，重试腿逐枚精确重放（dispose Q-6 幂等），
    // 永远不需要靠整树兜底来找未收的 epoch。
    if (interruptFaults.length === 0 && disposeFaults.length === 0 && drainFault === undefined) {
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
    ...(drainFault === undefined ? [] : [`drain: ${drainFault}`]),
  ]
  if (faults.length > 0) {
    throw new TeamDeleteError(
      `${TEAM_DELETE_TOOL_NAME}: teardown faults for team ${teamRunId}: ${faults.join('; ')} — `
      + `the ledger is NOT closed and the run stays in 'deleting' (a member may still be resident and running, so closing the ledger would orphan it); `
      // GAP 兜底一旦开火，即便 drain 抛错 root 也已入 closingRoots（rc.2
      // manager.ts:289-298 先入集再 dispose）——抛出的错误同样必须明示（C3-④）。
      + (backstopFired ? `NOTE: the whole-tree backstop drainDescendants([lead]) FIRED for the activation ledger GAP — this lead session's delegation is DRAINING/CLOSED until the root session disposes (non-team children of the same tree were drained too); ` : '')
      + `re-run ${TEAM_DELETE_TOOL_NAME} for the same teamRunId to finish the teardown (interrupts and dispose are idempotent)`,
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
  // 返回面必须如实分账两种拆除形态（ARB-4 C3-④）：正常=零整树 drain、会话
  // 仍可委派；GAP 兜底开火=DRAINING 明示，不得再冒报"可再组队"。
  const teardownClause = backstopFired
    ? `activation arm: ${interruptedSessionIds.length} interrupted + ${disposedMemberNames.length} activation(s) disposed precisely + whole-tree drainDescendants([lead]) backstop FIRED ONCE for the activation-ledger GAP (${gapMemberNames.join(', ')}) — this lead session is now DRAINING: further delegation on this root throws DRAINING until the root session disposes, non-team children of the same tree drained too`
    : `activation arm: ${interruptedSessionIds.length} interrupted + ${disposedMemberNames.length} activation(s) disposed precisely, NO whole-tree drain (precise-dispose-only; this lead session stays open for new delegation)`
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
      ? `team ${teamRunId} deleted — WARNING: activation ledger GAP (${gapMemberNames.join(', ')}) forced the whole-tree backstop drainDescendants([lead]); this lead session's delegation is NOW DRAINING/CLOSED — further delegation on this root session throws DRAINING until the root session disposes, and non-team children of the same tree were drained too; the teamRunId is now retired`
      : alreadyDeletedAtEntry
        ? `team ${teamRunId} re-deleted — idempotent re-delete of an already-deleted run: the handles were retired by the earlier delete, nothing was disposed or drained again; the teamRunId stays retired`
        : `team ${teamRunId} deleted — member sessions interrupted with inbox preserved (native keepInbox); activations disposed precisely with NO whole-tree drain, this session stays open for new delegation; the teamRunId is now retired`,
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
