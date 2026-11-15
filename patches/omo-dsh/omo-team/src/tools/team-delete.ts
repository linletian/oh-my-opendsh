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
// 不随 interrupt 抹除）+ 一把 `drainContinuableChildren(lead, childIds)`
// 释放驻留句柄（index.js:2957）。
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
// ── P6.5-T10-B2 · 拆除双形（主线程裁定 T10-B2-①）───────────────────────────
// 本文件的 ④ 段（资源拆除）自 T10-B2 起按 **run 自身的形态**分派两条臂：
//   * **legacy 臂（0.2.0，保留到 T12b）**：`drainContinuableChildren(lead,
//     interruptedSessionIds)` 旧路**逐字节不动**——逐成员 interrupt（尝试全集
//     语义 :227-241：先 push 后开火，interrupt 抛了的成员照样进 drain 批次）
//     + 一把 drain；这条臂的每个字节、每种失败语义都是 T7 评审轮的成品。
//   * **activation 臂（0.2.2-rc.2）**：逐成员 interrupt（**成功开火集**才进
//     `interruptedSessionIds`——新形的清单要精确，冒报不留）→ **逐成员精确
//     dispose**（清单唯一来源 = `store.retainedActivationHandles(teamRunId)`，
//     B1 的进程内句柄账；`dispose()` 只释放该枚 activation 的驻留 epoch，
//     Q-6 幂等，绝不指后续 resume）→ **整树兜底 `drainDescendants([lead])`
//     恰一次**（rc.2 面替代 drainContinuableChildren 的第二道闸）。
// 形态判定（钉死裁定 T10-B2-①b：**run 自带的 durable 标记优先于全局 verdict**）：
// `member.activationName`（B1 落 sidecar 的持久标记）在场 = 这支队伍生在
// child-preset 上；缺席 = 生在 legacy 上。全局 shape reader（`deps.runtimeShape`，
// 与 team_create 同一个组装点）只做**交叉核对**：reader 与 durable 冲突时
// durable 赢并打 NOTE（reader 说的是"这台 boot 现在是什么形"，而跨重启的旧队
// 可能有另一形的账——拆它的必须是它自己的形）。两者都指不了臂（durable 空 +
// 通道无 legacy 臂）= 具名 fail-loud，不猜。
// **OBS-1 落地（B1 遗留验收条目：违约句柄不入账）**：activation 臂里凡是有
// sessionId、账上应有 activation（activationName 在册）却在句柄账中缺席的成员
// = 违约句柄——它没有任何精确 dispose 覆盖，因此整树兜底 `drainDescendants
// ([lead])` **无条件开火一次**（不受"全部 dispose 成功"门约束），并打一行具名
// GAP 行（token `activation ledger GAP`，单测/e2e 取证）。
// dispose fault 纪律与 B1 回滚同构（MU-1）：**任一 dispose 失败 ⇒ 句柄账
// 不退账**（未收的 epoch 留在账上让重试腿可见），fault 进 `TEARDOWN_FAULT`
// 全集，账停在 `deleting`。

import { TEAM_DELETABLE_MEMBER_PHASES, type TeamStateStore } from '../team/team-state.ts'
import type { TeamAgent, TeamContinuableChannel, ResolvedTeamRuntimeShape } from './team-create.ts'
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
  /**
   * T10-B2：全局 shape 的**交叉核对** reader（与 team_create 同一个组装点 =
   * index.ts 的 `readTeamCreateRuntimeShape`）。OPTIONAL 是刻意的：拆除臂的
   * 权威判据是 run 自身的 durable 标记（`activationName`），reader 只核对不
   * 决断；缺席 = 少一道核对、语义不变（旧调用方零改动）。
   */
  readonly runtimeShape?: () => ResolvedTeamRuntimeShape | undefined
}

/**
 * 拆除形态（T10-B2-①b）。`teardownShape` 是分派结果，`conflictNote` 是
 * durable 与全局 reader 冲突时的具名一句话（无冲突 = undefined）。
 * 判据顺序钉死：durable（`activationName` / 句柄账在场）→ reader 核对 →
 * durable 缺席时才看通道的臂；两者都指不了 = `TEARDOWN_SHAPE_UNRESOLVED`。
 */
export interface TeamTeardownShape {
  readonly teardownShape: 'legacy' | 'activation'
  readonly conflictNote?: string
}

/** 形态判定核（纯函数，单测直钉三臂 + 冲突 + 未定四条腿）。 */
export function resolveTeamTeardownShape(
  run: { members: readonly { sessionId?: string; activationName?: string }[] },
  // 两枚都是 OPTIONAL 入参：判定的对象正是"这面 face 有没有这条收摊路"，
  // 声明成必填就等于把待测的缺席预先补上（那才是假绿的温床）。
  channel: { drainContinuableChildren?: TeamContinuableChannel['drainContinuableChildren']; drainDescendants?: TeamContinuableChannel['drainDescendants'] },
  reader: (() => ResolvedTeamRuntimeShape | undefined) | undefined,
): TeamTeardownShape {
  const durableActivation = run.members.some((member) => member.activationName !== undefined)
  const hasLegacyArm = typeof channel.drainContinuableChildren === 'function'
  const hasActivationArm = typeof channel.drainDescendants === 'function'
  const verdict = typeof reader === 'function' ? reader() : undefined
  const globalShape = verdict !== null && typeof verdict === 'object'
    && (verdict.shape === 'legacy' || verdict.shape === 'child-preset')
    ? verdict.shape
    : undefined
  if (durableActivation) {
    // run 生在 child-preset：拆它的必须是 activation 臂，全局 verdict 说 legacy
    // 只打 NOTE 不改道（跨重启的旧账按自己的形收摊）。
    if (!hasActivationArm) {
      throw new TeamDeleteError(
        `${TEAM_DELETE_TOOL_NAME}: team run carries activation names (child-preset lineage) but the subagents channel has no drainDescendants arm — cannot tear down a child-preset run on a legacy face; the run stays in 'deleting'`,
        'TEARDOWN_SHAPE_UNRESOLVED',
      )
    }
    const conflictNote = globalShape === 'legacy'
      ? `global runtime shape says 'legacy' but this run's durable activationName ledger says child-preset — the durable ledger wins for this teardown`
      : undefined
    return { teardownShape: 'activation', ...(conflictNote !== undefined ? { conflictNote } : {}) }
  }
  // durable 缺席 = legacy  lineage：旧臂逐字节。
  if (!hasLegacyArm) {
    throw new TeamDeleteError(
      `${TEAM_DELETE_TOOL_NAME}: no member of this run carries an activationName (legacy lineage) and the subagents channel has no drainContinuableChildren arm — the teardown shape is unresolved; nothing was interrupted`,
      'TEARDOWN_SHAPE_UNRESOLVED',
    )
  }
  const conflictNote = globalShape === 'child-preset'
    ? `global runtime shape says 'child-preset' but this run's ledger has no activationName (legacy lineage) — the durable ledger wins and the legacy drain arm tears this run down`
    : undefined
  return { teardownShape: 'legacy', ...(conflictNote !== undefined ? { conflictNote } : {}) }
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
  const teardown = resolveTeamTeardownShape(current, deps.subagents, deps.runtimeShape)
  if (teardown.conflictNote !== undefined) {
    console.log(`${LOG_PREFIX} NOTE team ${teamRunId}: ${teardown.conflictNote}`)
  }
  const interruptedSessionIds: string[] = []
  const interruptFaults: string[] = []
  if (teardown.teardownShape === 'legacy') {
    // ── legacy 臂（0.2.0）：旧路逐字节（尝试全集语义，T7 成品不动）────────
    for (const member of current.members) {
      if (member.sessionId === undefined) continue
      interruptedSessionIds.push(member.sessionId)
      try {
        deps.subagents.interrupt(member.sessionId, { kind: 'ancestor', agent: interruptAgent })
      } catch (err) {
        // 响亮不吞（T5 回滚同纪律）：fault 进错误文本，其余成员继续拆。
        interruptFaults.push(`${member.name}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
  } else {
    // ── activation 臂（0.2.2-rc.2）：逐成员 interrupt（成功开火集）─────────
    // 与 legacy 的集合语义**不同且如实分账**：只有 interrupt 成功签发的成员
    // 进 `interruptedSessionIds`——新形的返回清单要给精确事实，不冒报未停的
    // 成员（失败者进 fault 桶并随 TEARDOWN_FAULT 一起点名）。
    for (const member of current.members) {
      if (member.sessionId === undefined) continue
      try {
        deps.subagents.interrupt(member.sessionId, { kind: 'ancestor', agent: interruptAgent })
        interruptedSessionIds.push(member.sessionId)
      } catch (err) {
        interruptFaults.push(`${member.name}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
  }
  // ── activation 臂专属：精确 dispose + 整树兜底（legacy 臂一个都不碰）────
  let disposeFaults: string[] = []
  let disposedMemberNames: string[] = []
  let gapMemberNames: string[] = []
  let drainFault: string | undefined
  if (teardown.teardownShape === 'activation') {
    // OBS-1（B1 遗留验收条目）：账上应有 activation（activationName 在册）、
    // 会话可寻址，句柄账里却没有这枚句柄 = 违约句柄——精确 dispose 覆盖不到
    // 它，兜底闸必须为它开。点名，不静默。
    const retained = deps.store.retainedActivationHandles(teamRunId)
    gapMemberNames = current.members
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
        // MU-1 同构纪律：dispose 失败**不退账**（下面的 forget 由全成功门控），
        // 未收的 epoch 留在账上，重试腿看得见。
        disposeFaults.push(`${memberName}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
    // 整树兜底 drainDescendants([lead]) **恰一次**（T10-B2-① / OBS-1）：
    // 有成员在场（含违约句柄成员）就开火——它是 GAP 成员唯一的收摊面，
    // 因此不受"dispose 全成功"门约束；零成员的 run 不调（真相是"没树可 drain"）。
    if (current.members.some((member) => member.sessionId !== undefined)) {
      try {
        await deps.subagents.drainDescendants!([interruptAgent])
      } catch (err) {
        drainFault = err instanceof Error ? err.message : String(err)
      }
    }
    if (gapMemberNames.length > 0) {
      console.log(
        `${LOG_PREFIX} NOTE team ${teamRunId}: activation ledger GAP — member(s) ${gapMemberNames.join(', ')} carry an activationName but have NO retained handle in the ledger (违约句柄不入账, OBS-1); precise dispose could not cover them, the whole-tree backstop drainDescendants([lead]) fired once to collect them (loud-but-checked)`,
      )
    }
    if (disposeFaults.length === 0) deps.store.forgetActivationHandles(teamRunId)
  } else {
    // legacy 臂的 drain：旧路一把（drainFault 语义逐字节保留）。
    try {
      await deps.subagents.drainContinuableChildren(interruptAgent, interruptedSessionIds)
    } catch (err) {
      drainFault = err instanceof Error ? err.message : String(err)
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
      + `re-run ${TEAM_DELETE_TOOL_NAME} for the same teamRunId to finish the teardown (interrupts and drains are idempotent)`,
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
  const teardownClause = teardown.teardownShape === 'activation'
    ? `activation arm: ${interruptedSessionIds.length} interrupted + ${disposedMemberNames.length} activation(s) disposed precisely + whole-tree drainDescendants([lead]) backstop${gapMemberNames.length > 0 ? ` (OBS-1 gap covered: ${gapMemberNames.join(', ')})` : ''}`
    : 'legacy arm: interrupt + drainContinuableChildren'
  console.log(
    `${LOG_PREFIX} team ${teamRunId} deleted (${teardownClause}, forced=${forced}${forceCompletedMembers.length > 0 ? `, force-completed: ${forceCompletedMembers.join(', ')}` : ''})`,
  )
  return {
    teamRunId,
    status: 'deleted',
    forced,
    forceCompletedMembers,
    interruptedSessionIds,
    note: `team ${teamRunId} deleted — member sessions interrupted with inbox preserved (native keepInbox); the teamRunId is now retired`,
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
