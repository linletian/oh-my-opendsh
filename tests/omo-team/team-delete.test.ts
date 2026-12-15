// P5-T7 — team-delete.ts 的结构化 mock 单测（DELETABLE 门禁 / force 旁路 /
// 迁移序 / interrupt+drain 调用序 / tombstone 具名不可再用）。
//
// WHY A STRUCTURAL MOCK. The unit boundary is teardown's decision surface:
// WHICH gate fires (`members still active` vs lead-only vs the status
// whitelist), in WHICH ORDER the host channel is touched (逐成员 interrupt →
// 一把 drain — 先停火再收柄), whether the run lands on 'deleted' THROUGH
// 'deleting' (the transition table is the law), and whether the participation
// indexes are retired while the tombstone row survives (the named refusal of
// a deleted teamRunId needs a row to say the name). The real process-level
// teardown (no orphans across generations) is the e2e scenario's job.
//
// The `.ts` extension in the import paths is load-bearing (Node 24
// type-stripping).
import { describe, expect, it } from 'vitest'
import { makeStore } from './support/ephemeral-store.ts'
import {
  TEAM_DELETE_TOOL_NAME,
  TEAM_DELETABLE_STATUSES,
  TEAM_FORCE_DELETABLE_STATUSES,
  TeamDeleteError,
  classifySubagentLiveness,
  createTeamDeleteDefinition,
  executeTeamDelete,
  registerTeamDeleteSurface,
  resolveTeamTeardownShape,
  type TeamDeleteDeps,
  type TeamDeleteResult,
} from '../../patches/omo-dsh/omo-team/src/tools/team-delete.ts'
import { executeTeamSendMessage } from '../../patches/omo-dsh/omo-team/src/tools/team-message.ts'
import type { TeamAgent } from '../../patches/omo-dsh/omo-team/src/tools/team-create.ts'
import {
  TEAM_DELETABLE_MEMBER_PHASES,
  TEAM_FORCE_COMPLETABLE_MEMBER_PHASES,
  TeamStateStore,
} from '../../patches/omo-dsh/omo-team/src/team/team-state.ts'

const LEAD = 'lead-session-1'

function makeAgent(sessionId: string): TeamAgent {
  return {
    session: { header: { id: sessionId } },
    ctx: { tools: { register: (_def: unknown) => ({}) } },
    inject: (_frame: unknown) => ({}),
  } as unknown as TeamAgent
}

/** 通道 mock：interrupt / drain 调用逐枚记录（序 = 断言对象）。 */
interface MockChannel {
  // authority 按**原样**记录（对象不拆解）——评审 T7-MAJOR 的调用参数逐字钉：
  // 深等值 + 活体同一性（agent === 那枚 lead）都读这份原始记录。
  interrupts: Array<{ targetSessionId: string; authority: { kind: string; agent?: TeamAgent; parentSessionId?: string } }>
  /** T12b-B1a 单形：整树兜底 drainDescendants(parents)，parents[0]=活体 lead。 */
  drains: Array<{ parents: readonly TeamAgent[]; parentId: string }>
  disposeCalls: Map<string, number>
  failInterruptOn: Set<string>
  /** P5-T16（MINOR-6）：drain 失败开关（与 interrupt 失败分开判）。 */
  failDrain: boolean
  interrupt(targetSessionId: string, authority: { kind: string; agent?: TeamAgent; parentSessionId?: string }): unknown
  drainDescendants(parents: readonly TeamAgent[]): Promise<void>
  /** T12b-B1a 单形必选臂：delete 通路从不合法调用——具名抛是边界牙。 */
  startActivation(spec: unknown): Promise<{ childId: string; name: string; result: Promise<unknown>; dispose(): Promise<void> }>
  /** P7-T4/MU-1：rc.2 存活面（`activity = sessions.get(id)===undefined ? 'inactive' : 'running'`，
   * list-children.ts:122）。dispose 过 ⇒ `inactive`（append-only 行仍在）。 */
  releasedChildren: Set<string>
  knownChildren: Set<string>
  listDescendants(rootSessionId: string, signal?: AbortSignal): Promise<readonly unknown[]>
}

function makeChannel(): MockChannel {
  return {
    interrupts: [],
    drains: [],
    disposeCalls: new Map<string, number>(),
    failInterruptOn: new Set<string>(),
    failDrain: false,
    interrupt(targetSessionId, authority) {
      this.interrupts.push({ targetSessionId, authority })
      if (this.failInterruptOn.has(targetSessionId)) throw new Error(`mock: interrupt rejected for ${targetSessionId}`)
    },
    async drainDescendants(parents) {
      this.drains.push({ parents, parentId: parents[0]!.session.header.id })
      if (this.failDrain) throw new Error('mock: drain rejected (UNAUTHORIZED: stale parent)')
    },
    async startActivation() {
      throw new Error('mock: team-delete never starts an activation — the arm exists for the channel type, not for this tool')
    },
    releasedChildren: new Set<string>(),
    knownChildren: new Set<string>(),
    // P7-T4/MU-1：legacy fixture 也带上 rc.2 的存活面（真实宿主恒在场）。
    async listDescendants() {
      return Promise.resolve([...this.knownChildren].map((id) => ({
        kind: 'child',
        id,
        activity: this.releasedChildren.has(id) ? 'inactive' : 'running',
      })))
    },
  }
}

/** durable activationName + 句柄两本账的逐枚入账（T12b-B1a：拆除唯一分派权威）。
 * 句柄的 dispose 同时把该 child 记进 `channel.releasedChildren`——宿主事实：
 * `finishDisposal` 在 rethrow **之前**无条件 `resident.delete` + `releaseSlot`，
 * 成功路径更是如此，所以 dispose 过后存活面必转 `inactive`（append-only 行仍在）。
 * 旧 mock 从不翻转 activity，等于伪造一张「dispose 过后仍 running」的存活面；
 * MU-1 的恢复臂正是读这张面，故在此按宿主事实修正。 */
async function seedActivations(store: TeamStateStore, teamRunId: string, names: ReadonlyMap<string, string>, channel: MockChannel): Promise<void> {
  for (const [memberName, childId] of names) {
    channel.knownChildren.add(childId)
    await store.recordActivation(teamRunId, memberName, {
      childId,
      name: `lead/${memberName}`,
      async dispose() {
        channel.disposeCalls.set(memberName, (channel.disposeCalls.get(memberName) ?? 0) + 1)
        channel.releasedChildren.add(childId)
      },
    } as never)
  }
}

const abortSignal = new AbortController().signal

/** lead + 两成员（analyst/builder）的 active 团队。**活体 lead 是稳定单例**
 * ——ancestor authority 的同一性断言（评审 T7-MAJOR）必须读 agents.get 返回
 * 的那枚精确实例；每次 get 造新对象会让同一性假绿/假红。 */
async function makeFixture(): Promise<{ deps: TeamDeleteDeps; teamRunId: string; store: TeamStateStore; channel: MockChannel; leadAgent: TeamAgent }> {
  const store = makeStore()
  const state = await store.create({
    teamName: 'teardown-team',
    leadSessionId: LEAD,
    members: [
      { name: 'analyst', seat: 'sisyphus-junior', childId: 'child-analyst' },
      { name: 'builder', seat: 'hephaestus', childId: 'child-builder' },
    ],
  })
  await store.transition(state.teamRunId, 'active')
  const channel = makeChannel()
  // T12b-B1a：durable activationName 是拆除的唯一通路——建队即逐枚入账。
  await seedActivations(store, state.teamRunId, new Map([['analyst', 'child-analyst'], ['builder', 'child-builder']]), channel)
  const leadAgent = makeAgent(LEAD)
  const agents = {
    get: (sessionId: string) => (sessionId === LEAD ? leadAgent : undefined),
  }
  const deps: TeamDeleteDeps = { subagents: channel, agents, store }
  return { deps, teamRunId: state.teamRunId, store, channel, leadAgent }
}

/** 建队但停在指定态（creating 原样；failed 走 creating→failed 合法边）。 */
async function makeFixtureInStatus(status: 'creating' | 'failed'): Promise<{ deps: TeamDeleteDeps; teamRunId: string; store: TeamStateStore }> {
  const store = makeStore()
  const state = await store.create({
    teamName: 'stalled-team',
    leadSessionId: LEAD,
    members: [{ name: 'analyst', seat: 'sisyphus-junior', childId: 'child-analyst' }],
  })
  if (status === 'failed') await store.transition(state.teamRunId, 'failed')
  const channel = makeChannel()
  await seedActivations(store, state.teamRunId, new Map([['analyst', 'child-analyst']]), channel)
  const agents = { get: (sessionId: string) => (sessionId === LEAD ? makeAgent(LEAD) : undefined) }
  return { deps: { subagents: channel, agents, store }, teamRunId: state.teamRunId, store }
}

async function rejectionOf(promise: Promise<unknown>): Promise<TeamDeleteError> {
  try {
    await promise
  } catch (err) {
    if (err instanceof TeamDeleteError) return err
    throw new Error(`expected TeamDeleteError, got ${String(err)}`)
  }
  throw new Error('expected a rejection, the promise resolved')
}

async function approveBoth(store: TeamStateStore, teamRunId: string): Promise<void> {
  await store.requestShutdown(teamRunId, 'analyst', 'lead')
  await store.requestShutdown(teamRunId, 'builder', 'lead')
  await store.approveShutdown(teamRunId, 'analyst')
  await store.approveShutdown(teamRunId, 'builder')
}

// CI-TIMEOUT-MARGIN (CITO-1): these suites await REAL async dispatch (settle /
// claim / release / cold-resume). On the CI runner the same test that runs in
// hundreds of ms locally stalled past the 5000ms vitest default (push run
// 48305942456 gate 2: 10 red, 5001-6478ms). The ceiling is raised to 20_000ms
// = 4x the default on EVERY top-level suite here; ceilings only - no judgement,
// no assertion, no test name is touched. vitest 4.1.11 propagates a suite
// option to every test it collects (runner: inherit repeats, retry, timeout
// from suite), so one option per top-level describe covers the whole file.
describe('P5-T7 executeTeamDelete — DELETABLE 门禁', { timeout: 20_000 }, async () => {
  it('non-force with a RUNNING member is refused verbatim: members still active', async () => {
    const { deps, teamRunId, store } = await makeFixture()
    await store.setMemberPhase(teamRunId, 'analyst', 'running')
    await store.setMemberPhase(teamRunId, 'builder', 'running')
    const err = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: makeAgent(LEAD), signal: abortSignal }, deps))
    expect(err.code).toBe('MEMBERS_STILL_ACTIVE')
    expect(err.message).toContain('members still active')
    expect(err.message).toContain('analyst=running')
    // 门禁先于通道：interrupt/drain 一次都没碰。
    expect(deps.subagents).toMatchObject({ interrupts: [], drains: [] })
    expect((deps.subagents as unknown as MockChannel).interrupts).toHaveLength(0)
    expect(store.get(teamRunId)!.status).toBe('active')
  })

  it('non-force with ALL members shutdown_approved deletes through deleting→deleted', async () => {
    const { deps, teamRunId, store, channel, leadAgent } = await makeFixture()
    await approveBoth(store, teamRunId)
    // caller **就是** agents.get(LEAD) 那枚活体（fixture 单例）——executeTeamDelete
    // 的 carrier 选择在 caller 即 lead 时取 caller（team-delete.ts:214），
    // 同一实例让「携 lead 活体」的同一性钉读的是真身而非复刻。
    const result = await executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps)
    expect(result).toMatchObject({ teamRunId, status: 'deleted', forced: false })
    expect(result.interruptedSessionIds).toEqual(['child-analyst', 'child-builder'])
    expect(result.forceCompletedMembers).toEqual([])
    // 终点钉：到 deleted 时 status 落账。**经由 deleting 的中间态**不由本例
    // 直接观测（一次调用内不可见）——它钉在下面 TEARDOWN_FAULT 例（interrupt
    // 抛错时账**停在 deleting**，:321-336，断言行 :331）；绕表直达 deleted 被
    // 迁移表当场抛 INVALID_TRANSITION（team-state.ts:525），活不到断言行。迁移
    // 表是法、TEARDOWN_FAULT 是实证，两例合读才是序（评审 T7-NIT 的如实措辞）。
    const states = store.listAll().filter((row) => row.teamRunId === teamRunId).map((row) => row.status)
    expect(states).toEqual(['deleted'])
    // interrupt 调用序：逐成员 interrupt（ancestor=lead）；收柄=逐 activation
    // 精确 dispose（F3/ARB-4 C3 后不再有一把整树 drain——见下面的零 drain 钉）。
    expect(channel.interrupts.map((row) => row.targetSessionId)).toEqual(['child-analyst', 'child-builder'])
    // 调用参数**逐字钉死**（评审 T7-MAJOR 的单测半）：深等值携**活体实例**，
    // 与 T5 回滚臂对拍——team-create.test.ts:306/:358 钉的是同一对语义
    // （interrupt {targetSessionId, kind:'ancestor'} 携 lead 活体 + drain
    // childIds 恰已建成员）；拆除臂多钉两枚：活体同一性 + authority 闭形。
    expect(channel.interrupts).toEqual([
      { targetSessionId: 'child-analyst', authority: { kind: 'ancestor', agent: leadAgent } },
      { targetSessionId: 'child-builder', authority: { kind: 'ancestor', agent: leadAgent } },
    ])
    // 活体同一性：authority.agent **就是** agents.get(LEAD) 那枚实例
    // （宿主 dsh-subagent lib/index.js:843-847 的 UNAUTHORIZED 判据读精确
    // 身份，不是读快照）。
    expect(channel.interrupts.every((row) => row.authority.agent === leadAgent)).toBe(true)
    // 闭形：authority 恰 {kind, agent} 两键——**没有 keepInbox 可传**。
    // keepInbox:true 由宿主 interrupt 臂写死（dsh-subagent lib/index.js:855
    // `cancel({kind:'parent'}, {keepInbox:true})`），本仓经通道不可表达
    // keepInbox:false——「保 inbox」的 e2e 主锚因此不在参数面而在通道面
    // （delete 后原生再投落库：drive.mjs postDeleteNativeDeliveryLandedAtAnalyst）。
    expect(channel.interrupts.every((row) => Object.keys(row.authority).sort().join(',') === 'agent,kind')).toBe(true)
    // F3 (ARB-4 C3)：正常路径**零整树 drain**——drainDescendants 会把 lead
    // 永久关进 closingRoots（rc.2 manager.ts:289-298），正常拆除只走逐
    // activation 精确 dispose；把 drain 加回正常路径 = 本钉当场红（R2-M1）。
    expect(channel.drains).toHaveLength(0)
    // 逐成员精确 dispose 各恰一次（句柄账唯一读面）。
    expect([...channel.disposeCalls.entries()]).toEqual([['analyst', 1], ['builder', 1]])
    // 返回面明示：正常拆除=精确 dispose 为主、会话仍可委派（不得冒报的相反面
    // 在下面 GAP 兜底腿钉 DRAINING）。
    expect(result.note).toContain('NO whole-tree drain')
    expect(result.note).toContain('stays open for new delegation')
    // tombstone：状态行在、参与索引撤。
    expect(store.get(teamRunId)!.status).toBe('deleted')
    expect(store.participantOf(LEAD)).toBeUndefined()
    expect(store.participationOfMember('child-analyst')).toBeUndefined()
  })

  it('the deleted tombstone makes the teamRunId unusable BY NAME on messaging', async () => {
    const { deps, teamRunId, store } = await makeFixture()
    await approveBoth(store, teamRunId)
    await executeTeamDelete({ teamRunId }, { agent: makeAgent(LEAD), signal: abortSignal }, deps)
    // team_send_message 对 deleted 团队具名拒（TEAM_DELETED，assertTeamAccepts
    // Messages 对齐——team-message.ts 的既有错误族）。
    const sendChannel = {
      sendMessage: async () => {
        throw new Error('must never deliver to a deleted team')
      },
    }
    const sendDeps = { subagents: sendChannel, agents: { get: () => makeAgent(LEAD) }, store }
    const err = await executeTeamSendMessage(
      { teamRunId, to: 'analyst', body: 'still there?' },
      { agent: makeAgent(LEAD), signal: abortSignal },
      sendDeps,
    ).then(() => undefined, (caught: unknown) => caught as { code: string; message: string })
    expect(err?.code).toBe('TEAM_DELETED')
    expect(err?.message).toBe(`team ${teamRunId} is deleted`)
  })

  it('a re-delete of a deleted team is idempotent success (上游白名单含 deleted)', async () => {
    const { deps, teamRunId, store } = await makeFixture()
    await approveBoth(store, teamRunId)
    await executeTeamDelete({ teamRunId }, { agent: makeAgent(LEAD), signal: abortSignal }, deps)
    // F3/ARB-4 C3-⑤ 的取证前置：首轮拆除已把句柄账退空。
    expect(store.retainedActivationHandles(teamRunId).size).toBe(0)
    const again = await executeTeamDelete({ teamRunId }, { agent: makeAgent(LEAD), signal: abortSignal }, deps)
    expect(again.status).toBe('deleted')
    expect(store.get(teamRunId)!.status).toBe('deleted')
    // C3-⑤ 正钉：重删**零开火**——句柄账空是已收摊事实，不得把带
    // activationName 的历史成员误判成 GAP 再开整树兜底永久闭闸。
    expect((deps.subagents as unknown as MockChannel).drains).toHaveLength(0)
    expect(again.note).toContain('idempotent re-delete')
  })
})

describe('P5-T7 executeTeamDelete — force 旁路与 lead-only', { timeout: 20_000 }, async () => {
  it('force tears down RUNNING members: force-complete first, then interrupt + precise dispose (zero whole-tree drain)', async () => {
    const { deps, teamRunId, store, channel } = await makeFixture()
    await store.setMemberPhase(teamRunId, 'analyst', 'running')
    await store.setMemberPhase(teamRunId, 'builder', 'running')
    const result = await executeTeamDelete(
      { teamRunId, force: true },
      { agent: makeAgent(LEAD), signal: abortSignal },
      deps,
    )
    expect(result.forced).toBe(true)
    expect(result.forceCompletedMembers).toEqual(['analyst', 'builder'])
    expect(result.interruptedSessionIds).toEqual(['child-analyst', 'child-builder'])
    expect(channel.interrupts).toHaveLength(2)
    // F3/C3：force 也不豁免整树 drain——句柄账全覆盖就精确收柄，零兜底。
    expect(channel.drains).toHaveLength(0)
    expect(store.get(teamRunId)!.status).toBe('deleted')
  })

  it('force from CREATING bypasses the transition table into deleting, then lands deleted', async () => {
    // creating 态专用 fixture（迁移表 creating→{active,failed}——把 active
    // 队「拉回」creating 本身就是表违规，所以这里从建队就不推 active）。
    const { deps, teamRunId, store } = await makeFixtureInStatus('creating')
    expect(store.get(teamRunId)!.status).toBe('creating')
    // 非 force 先撞**成员门**（上游 delete-team.ts 的序：:74 members-still-
    // active 在 :81 状态白名单之前——creating 队的成员是 pending，先落成员门）。
    const polite = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: makeAgent(LEAD), signal: abortSignal }, deps))
    expect(polite.code).toBe('MEMBERS_STILL_ACTIVE')
    // 成员全清后仍撞白名单（creating ∉ DELETABLE_TEAM_STATUSES，非 force）。
    for (const m of store.get(teamRunId)!.members) await store.setMemberPhase(teamRunId, m.name, 'shutdown_approved')
    const whitelisted = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: makeAgent(LEAD), signal: abortSignal }, deps))
    expect(whitelisted.code).toBe('TEAM_NOT_DELETABLE')
    expect(whitelisted.message).toBe(`team cannot be deleted from 'creating'`)
    // force 走绕表臂 creating→(bypass)→deleting→deleted。
    const forced = await executeTeamDelete({ teamRunId, force: true }, { agent: makeAgent(LEAD), signal: abortSignal }, deps)
    expect(forced.status).toBe('deleted')
    expect(store.get(teamRunId)!.status).toBe('deleted')
    expect(TEAM_FORCE_DELETABLE_STATUSES.has('creating')).toBe(true)
    expect(TEAM_DELETABLE_STATUSES.has('creating')).toBe(false)
  })

  it('failed teams cannot be deleted even with force (上游 FORCE 集不含 failed)', async () => {
    const { deps, teamRunId, store } = await makeFixtureInStatus('failed')
    expect(store.get(teamRunId)!.status).toBe('failed')
    const err = await rejectionOf(executeTeamDelete(
      { teamRunId, force: true },
      { agent: makeAgent(LEAD), signal: abortSignal },
      deps,
    ))
    expect(err.code).toBe('TEAM_NOT_DELETABLE')
    expect(err.message).toBe(`team cannot be deleted from 'failed'`)
  })

  it('a non-lead caller is refused lead-only by name', async () => {
    const { deps, teamRunId } = await makeFixture()
    const err = await rejectionOf(executeTeamDelete(
      { teamRunId },
      { agent: makeAgent('child-analyst'), signal: abortSignal },
      deps,
    ))
    expect(err.message).toBe(`${TEAM_DELETE_TOOL_NAME} is lead-only`)
    expect(err.code).toBe('LEAD_ONLY')
  })

  it('force + deleting + a participant caller rides the upstream force-bypass', async () => {
    const { deps, teamRunId, store } = await makeFixture()
    await approveBoth(store, teamRunId)
    await store.transition(teamRunId, 'deleting')
    // builder 是本队成员：force + deleting + participant = 上游 hook :87-98 旁路。
    const bypassAgents = {
      get: (sessionId: string) => (sessionId === LEAD ? makeAgent(LEAD) : sessionId === 'child-builder' ? makeAgent('child-builder') : undefined),
    }
    const forced = await executeTeamDelete(
      { teamRunId, force: true },
      { agent: makeAgent('child-builder'), signal: abortSignal },
      { ...deps, agents: bypassAgents },
    )
    expect(forced.status).toBe('deleted')
    // ancestor authority 落 lead（不是 caller）——interrupt 的 lineage 语义。
    expect((deps.subagents as unknown as MockChannel).interrupts.every(
      (row) => row.authority.kind === 'ancestor' && row.authority.agent?.session.header.id === LEAD,
    )).toBe(true)
  })

  it('a foreign non-lead caller with force is STILL refused lead-only', async () => {
    const { deps, teamRunId } = await makeFixture()
    const err = await rejectionOf(executeTeamDelete(
      { teamRunId, force: true },
      { agent: makeAgent('foreign-session'), signal: abortSignal },
      deps,
    ))
    expect(err.code).toBe('LEAD_ONLY')
  })

  it('interrupt faults are surfaced, not swallowed; the run stays deleting for retry', async () => {
    const { deps, teamRunId, store, channel } = await makeFixture()
    await approveBoth(store, teamRunId)
    channel.failInterruptOn.add('child-builder')
    const err = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: makeAgent(LEAD), signal: abortSignal }, deps))
    expect(err.code).toBe('TEARDOWN_FAULT')
    expect(err.message).toContain('child-builder')
    // analyst 的 interrupt 已经发生（不吞别的成员）。
    expect(channel.interrupts.map((row) => row.targetSessionId)).toContain('child-analyst')
    // 账停在 deleting：重试合法（deleting 在门禁白名单）。
    expect(store.get(teamRunId)!.status).toBe('deleting')
    channel.failInterruptOn.delete('child-builder')
    const retry = await executeTeamDelete({ teamRunId }, { agent: makeAgent(LEAD), signal: abortSignal }, deps)
    expect(retry.status).toBe('deleted')
    expect(store.get(teamRunId)!.status).toBe('deleted')
  })

  it('P5-T16 (MAJOR-1) recast on the GAP-only backstop: a drain fault does NOT close the ledger, DRAINING is disclosed, retry completes', async () => {
    // 第二轮评审 MAJOR-1 的正面腿（F3/ARB-4 C3 后重铸：整树 drain 只活在
    // GAP 兜底路上，本腿因此把 failDrain 配在 GAP 形状上）。
    // 原生 `interrupt` 只是发起异步取消；DSH 的 `drainChildren` 在
    // exact-live-parent 校验失败时**在任何 child release 之前**抛
    // `UNAUTHORIZED`（dsh-subagent/lib/index.js:929-940）——所以 drain 失败
    // 恰恰意味着「成员可能仍在 resident 且仍在跑」。此时收账（deleted + 撤
    // 参与索引）会制造**无主且仍在运行**的成员。
    const { deps, teamRunId, store, channel } = await makeActivationFixture()
    // GAP 构造（兜底开火的唯一合法入口）：句柄账清掉，activationName 仍在，
    // 且成员会话**仍 resident**（缺省 fixture 全员在册）——T12b-F9b 的第四把
    // 尺子因此不发话，这仍是 ARB-5 Q3-B 意义上的真 GAP（不是冷恢复）。
    store.forgetActivationHandles(teamRunId)
    channel.failBackstop = true
    const err = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: makeAgent(LEAD), signal: abortSignal }, deps))
    expect(err.code).toBe('TEARDOWN_FAULT')
    expect(err.message).toContain('drain:')
    expect(err.message).toContain('the ledger is NOT closed')
    // C3-④ 的抛出半：兜底已开火（root 先入 closingRoots 再 dispose），错误
    // 文本必须明示 DRAINING，不得只留后台日志。
    expect(err.message).toContain('DRAINING')
    // 账留在 deleting，参与索引**不动**（成员仍属于本队，不是孤儿）。
    expect(store.get(teamRunId)!.status).toBe('deleting')
    expect(store.participationOfMember('child-analyst')).toBeDefined()
    expect(store.participationOfMember('child-builder')).toBeDefined()
    expect(channel.backstopCalls).toHaveLength(1)
    // 重跑即续上（GAP 重算→兜底再开一次，幂等）。
    channel.failBackstop = false
    const retry = await executeTeamDelete({ teamRunId }, { agent: makeAgent(LEAD), signal: abortSignal }, deps)
    expect(retry.status).toBe('deleted')
    expect(store.get(teamRunId)!.status).toBe('deleted')
    expect(store.participationOfMember('child-analyst')).toBeUndefined()
    expect(channel.backstopCalls).toHaveLength(2)
  })

  it('P5-T16 (MINOR-6) the idempotent re-delete succeeds (deleted is terminal — no INVALID_TRANSITION)', async () => {
    // 「deleting/deleted 在白名单内 = 幂等重删的入口」这句契约今天名不副实：
    // 末段的 transition('deleted') 在已是 deleted 的 run 上会被迁移表当场拒
    // （`deleted: ∅`）。更正后终态已到位时跳过迁移，重删返回成功。
    const { deps, teamRunId, store } = await makeFixture()
    await approveBoth(store, teamRunId)
    const first = await executeTeamDelete({ teamRunId }, { agent: makeAgent(LEAD), signal: abortSignal }, deps)
    expect(first.status).toBe('deleted')
    const second = await executeTeamDelete({ teamRunId }, { agent: makeAgent(LEAD), signal: abortSignal }, deps)
    expect(second.status).toBe('deleted')
    expect(store.get(teamRunId)!.status).toBe('deleted')
  })

  it('unknown teamRunId is refused TEAM_NOT_FOUND (senpi 缺账 no-op 不采，差异成文)', async () => {    const { deps } = await makeFixture()
    const err = await rejectionOf(executeTeamDelete(
      { teamRunId: 'no-such-run' },
      { agent: makeAgent(LEAD), signal: abortSignal },
      deps,
    ))
    expect(err.code).toBe('TEAM_NOT_FOUND')
  })
})

describe('P5-T7 team-delete vocabulary & surface', { timeout: 20_000 }, async () => {
  it('the deletable vocab mirrors upstream word-for-word', async () => {
    expect([...TEAM_DELETABLE_MEMBER_PHASES].sort()).toEqual(['completed', 'errored', 'shutdown_approved'])
    expect([...TEAM_FORCE_COMPLETABLE_MEMBER_PHASES].sort()).toEqual(['idle', 'pending', 'running'])
    expect([...TEAM_DELETABLE_STATUSES].sort()).toEqual(['active', 'deleted', 'deleting', 'shutdown_requested'])
  })

  it('the definition carries the upstream description first sentence verbatim', async () => {
    const def = createTeamDeleteDefinition({ subagents: makeChannel(), agents: { get: () => undefined }, store: makeStore() }) as {
      name: string
      description: string
    }
    expect(def.name).toBe(TEAM_DELETE_TOOL_NAME)
    expect(def.description.startsWith('Delete a completed or shutdown-approved team run. Pass force=true to tear it down even while members are still active.')).toBe(true)
  })

  it('lead face YES, member face structurally absent', async () => {
    const names: string[] = []
    const store = makeStore()
    const state = await store.create({
      teamName: 't',
      leadSessionId: LEAD,
      members: [{ name: 'analyst', seat: 'sisyphus-junior', childId: 'child-analyst' }],
    })
    await store.transition(state.teamRunId, 'active')
    let captured: ((payload: { agent: TeamAgent }) => unknown) | undefined
    registerTeamDeleteSurface({ on: (_event, listener) => { captured = listener; return () => {} } }, {
      subagents: makeChannel(),
      agents: { get: () => undefined },
      store,
    })
    const track = (sessionId: string, isChild: boolean) => {
      const agent = {
        session: { header: { id: sessionId, ...(isChild ? { origin: 'subagent' as const, parentSession: LEAD } : {}) } },
        ctx: { tools: { register: (def: unknown) => { names.push((def as { name: string }).name); return {} } } },
        inject: () => ({}),
      } as unknown as TeamAgent
      captured!({ agent })
    }
    track(LEAD, false)
    track('child-analyst', true)
    expect(names).toEqual([TEAM_DELETE_TOOL_NAME]) // 只有 lead 面收到
  })
})

// ── P6.5-T10-B2 · activation 臂（0.2.2-rc.2）+ OBS-1 兜底（F3/C3 收窄）────
// T12b-B1a：上面的整份文件已整体翻上 activation 单形（legacy drain 臂已删）；
// F3 (ARB-4 C3) 再收窄一档——**精确 dispose 为主，整树 drain 仅限 GAP 兜底**：
//   * **精确性**：逐成员 interrupt（成功开火集）→ 逐成员 dispose **恰一次/枚**
//     → 正常路径整树兜底 **零调用**（把 drain 加回正常尾步=当场红）；
//     `drainContinuableChildren` 与 `startContinuable` 在本臂**一次都不许出现**；
//   * **OBS-1（违约句柄不入账）**：账上有 activationName 却没有句柄的成员，
//     兜底闸为他們开火一次并留具名 GAP 行，**且 NOTE/返回都明示 DRAINING**
//     （C3-④）；deleted 重删不再误判 GAP（C3-⑤，兜底不再开火）；
//   * **fault 不退账（MU-1 同构）**：dispose/interrupt fault ⇒ 句柄账留在账上、
//     账停在 'deleting'、**不自动升级整树关停**（C3-③），重试腿逐枚精确重放；
//   * **零孤儿（Q-6）**：只经 store 面 + 多轮采样断言（句柄账 size、参与索引、
//     run 态）——不依赖 agents.list/agents.get 任一枚（rc.2 activation 子不在
//     ctx.agents 里，拿它当存活面就是 T9 评审 F-01 那种恒真断言）。

interface ActivationHandleSpy {
  readonly childId: string
  readonly name: string
  disposeCalls: number
  dispose(): Promise<void>
}

interface ActivationChannel {
  interrupts: Array<{ targetSessionId: string; authority: { kind: string; agent?: TeamAgent } }>
  disposeOrder: string[]
  legacyDrainCalls: number
  backstopCalls: Array<{ parentId: string; sameAsLead: boolean }>
  failInterruptOn: Set<string>
  failDisposeOn: Set<string>
  /**
   * A5（P7-T4 修复段）：dispose 失败的**两形**分开配。本集合 = `handle.dispose`
   * 自身失败（释放没走完 ⇒ 存活面**仍可 running**）；`failDisposeOn` = 释放前
   * 失败（执行/结果失败）。见下面 dispose() 里的宿主事实注释。
   */
  failDisposeHandleReleaseOn: Set<string>
  failBackstop: boolean
  handles: Map<string, ActivationHandleSpy>
  /** T12b-F9d（ARB-5 自查 F9C-1）：宿主**子代理存活面**
   * `ctx.subagents.listDescendants(lead, signal)`。这里放的是 lead 之下的
   * child 行（rc.2 :2471-2535 形状）；`undefined` = 面缺席，'throw' = 遍历
   * 抛错（两种都必须按「不猜冷」处理）。冷恢复 = 期望的 child 行**不在**图里。 */
  descendantRows: Array<{ kind: 'child' | 'diagnostic'; id: string; activity?: 'running' | 'inactive' }>
  listDescendantsMode: 'live' | 'throw' | 'absent'
  /** T12b-F9g（F9F-EDGE-1）：存活面上**原样注入**的额外行（diagnostic /
   * activity 缺失 / 未知 activity / 畸形 kind）——append-only child 行之外，
   * 宿主还会为**同一 id** 发出不可判活的行（list-children.ts:105-118）。 */
  extraRows: unknown[]
  descendantCalls: string[]
  interrupt(targetSessionId: string, authority: { kind: string; agent?: TeamAgent }): unknown
  drainDescendants?(parents: readonly TeamAgent[]): Promise<void>
  listDescendants?(rootSessionId: string, signal?: AbortSignal): Promise<readonly unknown[]>
  drainContinuableChildren?(parent: TeamAgent, childIds: readonly string[]): Promise<void>
}

function makeActivationChannel(memberNames: ReadonlyMap<string, string>): ActivationChannel {
  const channel: ActivationChannel = {
    interrupts: [],
    disposeOrder: [],
    legacyDrainCalls: 0,
    backstopCalls: [],
    failInterruptOn: new Set<string>(),
    failDisposeOn: new Set<string>(),
    failDisposeHandleReleaseOn: new Set<string>(),
    failBackstop: false,
    handles: new Map<string, ActivationHandleSpy>(),
    descendantRows: [],
    listDescendantsMode: 'live',
    extraRows: [],
    descendantCalls: [],
    interrupt(targetSessionId, authority) {
      this.interrupts.push({ targetSessionId, authority })
      if (this.failInterruptOn.has(targetSessionId)) throw new Error(`mock: interrupt rejected for ${targetSessionId}`)
    },
    async drainDescendants(parents) {
      this.backstopCalls.push({ parentId: parents[0]!.session.header.id, sameAsLead: parents.length === 1 && parents[0]!.session.header.id === LEAD })
      if (this.failBackstop) throw new Error('mock: drainDescendants rejected (aggregate: one branch failed)')
    },
    // T12b-F9d：存活面（真实宿主形状——child 行在 catalog 里，**不在** root
    // Agent registry；本 fixture 的 agents.get 对成员会话恒 undefined，见
    // F9C-1 的反例腿）。
    listDescendants(rootSessionId: string) {
      this.descendantCalls.push(rootSessionId)
      if (this.listDescendantsMode === 'throw') throw new Error('mock: listDescendants failed (catalog unreadable)')
      if (this.listDescendantsMode === 'absent') return Promise.reject(new Error('mock: listDescendants absent'))
      return Promise.resolve([...this.descendantRows.map((row) => ({ ...row })), ...this.extraRows])
    },
    drainContinuableChildren() {
      this.legacyDrainCalls += 1
      throw new Error('mock: drainContinuableChildren must NOT be reached on a child-preset run (T10-B2 dual-form)')
    },
  }
  // 句柄 spy 闭包指回 channel（`this` 在句柄字面量里指的是句柄自己，
  // 记账数组住在 channel 上——用错 `this` 就是假红，这里显式捕获）。
  for (const [memberName, childId] of memberNames) {
    const spy: ActivationHandleSpy = {
      childId,
      name: memberName,
      disposeCalls: 0,
      async dispose() {
        spy.disposeCalls += 1
        channel.disposeOrder.push(memberName)
        // A5（P7-T4 修复段）· 存活面按**两形**建模，不再无条件翻转 activity，
        // 免得 fixture 自证一件未实证的事：
        //   * `failDisposeOn`（**释放前**失败 = 执行/结果失败）：`finishDisposal`
        //     在 rethrow 之前已 `resident.delete` + `releaseSlot()`（lib :2148-2166），
        //     会话对象可已退出 SessionStore ⇒ 存活面**可**转 `inactive`。
        //     **证据边界（如实标注）**：真机只实证了「**成功** dispose 后行转
        //     inactive」（b2/raw LEG A，provider=spawn/local）；失败腿的会话面形状
        //     未实证，这里按可观测形状建模，不作真机结论。
        //   * `failDisposeHandleReleaseOn`（**handle.dispose 自身**失败）：释放没走完
        //     ⇒ 会话面**仍可 running**，恢复臂不得把它当冷收（b2 LEG C 只证明
        //     external 在该面无行，不能外推 spawn/local 失败必转 inactive）。
        // 另注：`manager.resident` 的无条件删除**不是** activity 的读数面——
        // activity 逐字取 SessionStore（list-children.ts:122 / lib index.js:2530）。
        const handleReleaseFailure = channel.failDisposeHandleReleaseOn.has(memberName)
        const row = channel.descendantRows.find((candidate) => candidate.id === childId)
        if (row !== undefined && !handleReleaseFailure) row.activity = 'inactive'
        if (handleReleaseFailure) throw new Error(`mock: activation handle dispose itself failed for '${memberName}' (release did not complete; the survival face keeps its running row)`)
        if (channel.failDisposeOn.has(memberName)) throw new Error(`mock: dispose rejected for '${memberName}' (the close transaction reported failure; modeled per the host's finishDisposal tail — the residency delete/release already ran)`)
      },
    }
    channel.handles.set(memberName, spy)
  }
  return channel
}

/** child-preset 形态的同一支队伍：members 逐枚 recordActivation（durable
 * activationName + 进程内句柄两本账同时入账——team-create 成功臂的真实写序）。
 *
 * T12b-F9d（ARB-5 自查 F9C-1）——**活体形状固定为真宿主形状**：rc.2 的
 * activation child **不在** root Agent registry（`ctx.agents`）里，所以本
 * fixture 的 `agents.get` 对成员会话**恒 undefined**（与 r2-inspect.log:10 的
 * `registryAgentIds=t15-parent` / `get(childId)=false,false` 同形）。成员是否
 * 活体只由**宿主子代理存活面**表达：
 *   * `opts.descendantActivity` 列出的成员 = 存活面上有 child 行（'running'
 *     = 还在跑；'inactive' = settled/idle 但**尚未 dispose**，仍是活体）；
 *   * 缺席 = 存活面上没有这枚 child 行 = **冷恢复**（进程重启后子会话消失）。
 * 两条反例腿（见下面 F9d describe）钉死「root registry 判缺 ⇒ 不得猜冷」。 */
async function makeActivationFixture(
  names: readonly string[] = ['analyst', 'builder'],
  opts: {
    /** 存活面 child 行：成员名 → activity（'running' 在跑 / 'inactive'
     * settled-idle-未 dispose）。缺省（未给本键）= 全员 'running'（正常活体
     * 拆除）；传 `{}` = 存活面上**一行都没有**（真冷恢复）。 */
    descendantActivity?: Record<string, 'running' | 'inactive'>
    /** 存活面探针自身不健康：'throw' = 遍历抛错；'absent' = 面缺席（方法不在）。 */
    listDescendantsMode?: 'throw' | 'absent'
    /** T12b-F9g：存活面上原样注入的额外行（诊断/畸形行，见 channel.extraRows）。 */
    extraRows?: unknown[]
  } = {},
): Promise<{
  deps: TeamDeleteDeps
  teamRunId: string
  store: TeamStateStore
  channel: ActivationChannel
  leadAgent: TeamAgent
}> {
  const store = makeStore()
  const state = await store.create({
    teamName: 'activation-teardown',
    leadSessionId: LEAD,
    members: names.map((name) => ({ name, seat: 'sisyphus-junior', childId: `child-${name}` })),
  })
  await store.transition(state.teamRunId, 'active')
  // DELETABLE 门禁（TEAM_DELETABLE_MEMBER_PHASES = completed|shutdown_approved|
  // errored）在拆除之前开火，非 force 路径必须先让成员进可删态——本 fixture 走
  // 的是「自然完成的可删队」，force 旁路留给 legacy 臂的既有断言。
  for (const name of names) await store.setMemberPhase(state.teamRunId, name, 'completed')
  const memberNames = new Map(names.map((name) => [name, `child-${name}`]))
  const channel = makeActivationChannel(memberNames)
  for (const name of names) {
    const handle = channel.handles.get(name)!
    await store.recordActivation(state.teamRunId, name, handle)
  }
  const leadAgent = makeAgent(LEAD)
  // 真实宿主形状：root registry 只有 lead，activation child 一枚都不在里面
  //（r2-inspect.log:10 的 registryAgentIds=t15-parent / get(childId)=false,false）。
  const childScoped = { get: (sessionId: string) => (sessionId === LEAD ? leadAgent : undefined) }
  const warm = opts.descendantActivity ?? Object.fromEntries(names.map((name) => [name, 'running' as const]))
  for (const [name, activity] of Object.entries(warm)) {
    channel.descendantRows.push({ kind: 'child', id: `child-${name}`, activity })
  }
  if (opts.listDescendantsMode !== undefined) channel.listDescendantsMode = opts.listDescendantsMode
  if (opts.extraRows !== undefined) channel.extraRows = [...opts.extraRows]
  const deps: TeamDeleteDeps = {
    subagents: channel as unknown as TeamDeleteDeps['subagents'],
    // 成员是否活体**不**经这面（它恒 undefined）；存活面 = channel.listDescendants。
    agents: childScoped,
    store,
  }
  return { deps, teamRunId: state.teamRunId, store, channel, leadAgent }
}

describe('P6.5-T10-B2 executeTeamDelete — activation arm precision (0.2.2-rc.2)', { timeout: 20_000 }, () => {
  it('per-member interrupt + dispose×1 per handle, ZERO whole-tree drain on the normal path (F3/ARB-4 C3); the legacy arm is never touched', async () => {
    const { deps, teamRunId, store, channel, leadAgent } = await makeActivationFixture()
    // 采样第 0 轮（拆除前）：句柄账满、参与账在。
    expect(store.retainedActivationHandles(teamRunId).size).toBe(2)
    expect(store.participationOfMember('child-analyst')?.teamRunId).toBe(teamRunId)

    const result = await executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps)

    expect(result.status).toBe('deleted')
    // 逐成员 interrupt：两枚、authority ancestor、carrier = 精确活体 lead。
    expect(channel.interrupts.map((row) => row.targetSessionId)).toEqual(['child-analyst', 'child-builder'])
    expect(channel.interrupts[0]!.authority.agent).toBe(leadAgent)
    // 精确 dispose：每枚句柄恰一次，且发生在 interrupt 之后（先停火再收柄）。
    expect([...channel.handles.values()].map((handle) => handle.disposeCalls)).toEqual([1, 1])
    expect(channel.disposeOrder).toEqual(['analyst', 'builder'])
    // F3/ARB-4 C3 的**红证钉**：正常路径（句柄账全覆盖、dispose 全成功）
    // 整树 drain **零调用**——把一把 drainDescendants([lead]) 加回正常尾步，
    // 本钉当场红（同一钉在 drive.mjs 的 delete→explore 尾腿有真机互证）。
    expect(channel.backstopCalls).toHaveLength(0)
    // 返回面明示"仍可委派"（不冒报的相反面由 OBS-1 腿钉 DRAINING）。
    expect(result.note).toContain('NO whole-tree drain')
    expect(result.note).toContain('stays open for new delegation')
    // 旧臂零调用。
    expect(channel.legacyDrainCalls).toBe(0)
    // 采样第 1 轮（成功后）：句柄账退空、参与索引撤账、run 落在 deleted。
    expect(store.retainedActivationHandles(teamRunId).size).toBe(0)
    expect(store.participationOfMember('child-analyst')).toBeUndefined()
    expect(store.get(teamRunId)!.status).toBe('deleted')
  })

  it('OBS-1 (违约句柄不入账): a RESIDENT member with an activationName but NO handle fires the whole-tree backstop and leaves a named GAP line', async () => {
    const { deps, teamRunId, store, channel } = await makeActivationFixture()
    const leadAgent = makeAgent(LEAD)
    // 违约构造：analyst 的 activationName 是 durable 的（sidecar 持久），句柄
    // 却没进账——recordActivation 之后 forgetActivationHandles 就是这个形状
    // （dispose fault 后的账形、或跨 epoch 的漏记；两种成因同一个可测形状）。
    // T12b-F9b（ARB-5 Q3-B）甄别：成员会话**仍 resident**（缺省 fixture 全员
    // 在册）⇒ 账实不符 = 真 GAP，兜底必开火。冷恢复（非 resident）是另一个
    // 分支，见下面冷恢复 describe——那里同一个 forget 形状**零 drain**。
    store.forgetActivationHandles(teamRunId)
    const logs: string[] = []
    const realLog = console.log
    console.log = (line?: unknown) => { logs.push(String(line)) }
    let result: TeamDeleteResult | undefined
    try {
      result = await executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps)
    } finally {
      console.log = realLog
    }
    expect(result!.status).toBe('deleted')
    // 兜底必须为没句柄的成员开火：dispose 覆盖为 0，兜底恰一次。
    expect([...channel.handles.values()].every((handle) => handle.disposeCalls === 0)).toBe(true)
    expect(channel.backstopCalls).toHaveLength(1)
    const gapLines = logs.filter((line) => line.includes('activation ledger GAP'))
    expect(gapLines).toHaveLength(1)
    expect(gapLines[0]).toContain('analyst')
    expect(gapLines[0]).toContain('builder')
    // C3-④ 明示钉：兜底开火的 NOTE 与工具返回必须都说出 DRAINING——只写
    // "loud-but-checked" 不再够格（把 EXPLICIT/DRAINING 从句子里删掉=本钉红）。
    expect(gapLines[0]).toContain('DRAINING')
    expect(result!.note).toContain('WARNING')
    expect(result!.note).toContain('DRAINING/CLOSED')
    // 采样两轮（成功收口后）：句柄账仍空、零孤儿、run 终态——不经 agents 面。
    expect(store.retainedActivationHandles(teamRunId).size).toBe(0)
    expect(store.get(teamRunId)!.status).toBe('deleted')
    // C3-⑤ 的 GAP 形态腿：兜底收过账的 deleted run 重删——deleted 入口态
    // 不再把带 activationName 的历史成员判成 GAP，兜底**不再开火**。
    const again = await executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps)
    expect(again.status).toBe('deleted')
    expect(channel.backstopCalls).toHaveLength(1)
    expect(again.note).toContain('idempotent re-delete')
  })

  // A5 证据边界：本腿走 `failDisposeOn` = **释放前失败**形（会话面按可观测形状
  // 转 inactive，真机实证仅在成功腿），次轮因此可由公开存活面判冷收账。
  // 「handle.dispose 自身失败 ⇒ 面仍 running」的反形在下一条腿单独钉。
  it('a dispose fault keeps the handle ledger open, does NOT escalate to a whole-tree drain, and leaves the run in deleting', async () => {
    const { deps, teamRunId, store, channel } = await makeActivationFixture()
    const leadAgent = makeAgent(LEAD)
    channel.failDisposeOn.add('analyst')
    const err = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps))
    expect(err.code).toBe('TEARDOWN_FAULT')
    expect(err.message).toContain('dispose: analyst')
    // MU-1 纪律：有 fault ⇒ 不退账（builder 那枚已成功也留在账上，重试腿看得见）。
    expect(store.retainedActivationHandles(teamRunId).size).toBe(2)
    // F3/ARB-4 C3-③：普通 dispose fault **不自动扩大成整树关停**——留账 +
    // 具名恢复是正解，把兜底"不受 dispose 成败门约束"照开的旧语义已废
    // （每次 dispose 失败就永久关闭 lead 委派 = R2-M1 的另一副面孔）。
    // P7-T4/MU-1：这里的"留账"是**公开存活面恢复**的账，不是重放那笔
    // 被宿主 memoize 的关闭事务（再 await 只会拿回同一枚已拒 promise）。
    expect(channel.backstopCalls).toHaveLength(0)
    expect(channel.legacyDrainCalls).toBe(0)
    // 账不收口：停在 deleting（重删合法），tombstone 未立、参与索引未撤。
    expect(store.get(teamRunId)!.status).toBe('deleting')
    expect(store.participationOfMember('child-analyst')?.teamRunId).toBe(teamRunId)

    // 重试腿（P7-T4/MU-1 改判）：真实宿主的关闭事务被 `close()` **memoize**
    //（manager.ts；lib index.js:1878-1888），首次失败后同一句柄再 dispose
    // 只会拿回**同一枚已拒 promise**——旧「幂等重放」臂在真机上永不自愈，
    // 那条 [2,2] 的绿是 mock 允许二次 dispose 成功的假绿（p65t12b/f3-r2 F1）。
    // 现在重试读**公开存活面**恢复（dispose 过后 activity 已转 inactive），
    // 并且**绝不**再 await 那笔事务：每枚句柄的 dispose 调用停在恰一次。
    channel.failDisposeOn.clear()
    const retry = await executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps)
    expect(retry.status).toBe('deleted')
    expect([...channel.handles.values()].map((handle) => handle.disposeCalls)).toEqual([1, 1])
    expect(retry.note).toContain('recovered on retry through the host')
    expect(channel.backstopCalls).toHaveLength(0)
    expect(store.retainedActivationHandles(teamRunId).size).toBe(0)
    expect(store.get(teamRunId)!.status).toBe('deleted')
  })

  it('A5 reverse shape: a handle-release failure leaves the survival face RUNNING — the retry names a dispose-retry fault with manual recovery, keeps the ledger, and still drains nothing', async () => {
    // 与上一腿同队、同注入面，只把失败形换成「`handle.dispose` 自身失败」：
    // 存活面保持 running ⇒ 恢复臂**不得**把它当冷收（A5 的反形，防止 fixture
    // 自证「失败即 inactive」这件未实证的外推）。
    const { deps, teamRunId, store, channel } = await makeActivationFixture()
    const leadAgent = makeAgent(LEAD)
    channel.failDisposeHandleReleaseOn.add('analyst')
    const err = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps))
    expect(err.message).toContain('dispose: analyst')
    expect(store.get(teamRunId)!.status).toBe('deleting')

    const retry = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps))
    // 面上仍 running ⇒ 具名 fault（RESIDENT 形）+ 可执行人工恢复；不重放事务。
    expect(retry.message).toContain('dispose-retry: analyst')
    expect(retry.message).toContain('reports it RESIDENT')
    expect([...channel.handles.values()].map((handle) => handle.disposeCalls)).toEqual([1, 1])
    // DRAINING 不是普通故障的结果：零整树兜底、零 legacy drain。
    expect(channel.backstopCalls).toHaveLength(0)
    expect(channel.legacyDrainCalls).toBe(0)
    expect(store.get(teamRunId)!.status).toBe('deleting')
    // builder 那枚首轮 fulfilled ⇒ 次轮由 A1 臂**逻辑跳过**，句柄与结局仍在账上（D1）。
    expect(store.retainedActivationHandles(teamRunId).size).toBe(2)

    // 会话面后来真的不活（宿主收掉会话）⇒ 冷恢复臂在无 dispose 的情况下收账，
    // 仍然零 drain。
    const row = channel.descendantRows.find((candidate) => candidate.id === 'child-analyst')
    if (row !== undefined) row.activity = 'inactive'
    const third = await executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps)
    expect(third.status).toBe('deleted')
    expect(third.note).toContain('recovered on retry through the host')
    expect([...channel.handles.values()].map((handle) => handle.disposeCalls)).toEqual([1, 1])
    expect(channel.backstopCalls).toHaveLength(0)
    expect(store.retainedActivationHandles(teamRunId).size).toBe(0)
  })

  it('an interrupt fault puts only the un-fired member out of the interrupted set (precise set), disposes the whole ledger precisely with zero drain, keeps the ledger for retry, and stays in deleting', async () => {
    const { deps, teamRunId, store, channel } = await makeActivationFixture()
    const leadAgent = makeAgent(LEAD)
    channel.failInterruptOn.add('child-analyst')
    const err = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps))
    expect(err.code).toBe('TEARDOWN_FAULT')
    expect(err.message).toContain('analyst')
    // 成功开火集：analyst 不在清单（未签发的不冒报），builder 在。
    expect(err.message).toContain('analyst:')
    // 句柄账全体仍是 dispose 清单——interrupt 没停住的成员，驻留 epoch 更要收回。
    expect([...channel.handles.values()].map((handle) => handle.disposeCalls)).toEqual([1, 1])
    // 正常句柄全覆盖 ⇒ 零整树 drain（会话不因此闭闸）。
    expect(channel.backstopCalls).toHaveLength(0)
    expect(store.get(teamRunId)!.status).toBe('deleting')
    // F3 退账门收紧：**任一 fault 不退账**——句柄留在账上，重试腿逐枚精确
    // 重放（Q-6 幂等），永远不需要整树兜底来找未收的 epoch。
    expect(store.retainedActivationHandles(teamRunId).size).toBe(2)
    // 重试腿：interrupt 恢复后重删——全成功 ⇒ 退账 + deleted；零 drain。
    channel.failInterruptOn.clear()
    const retry = await executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps)
    expect(retry.status).toBe('deleted')
    expect(store.retainedActivationHandles(teamRunId).size).toBe(0)
    expect(channel.backstopCalls).toHaveLength(0)
  })

  it('a child-preset run on a face without drainDescendants is a named refusal BEFORE any fire (no interrupt, no dispose, no drain)', async () => {
    const { deps, teamRunId, store, channel } = await makeActivationFixture()
    const leadAgent = makeAgent(LEAD)
    const faceless = { ...channel, drainDescendants: undefined }
    const depsFaceless: TeamDeleteDeps = { ...deps, subagents: faceless as unknown as TeamDeleteDeps['subagents'] }
    const err = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, depsFaceless))
    expect(err.code).toBe('TEARDOWN_SHAPE_UNRESOLVED')
    expect(channel.interrupts).toHaveLength(0)
    expect([...channel.handles.values()].every((handle) => handle.disposeCalls === 0)).toBe(true)
    expect(channel.legacyDrainCalls).toBe(0)
    // 未开火 ⇒ 未迁移（deleting 已入账是门禁段的既有事实，重删合法）。
    expect(store.get(teamRunId)!.status).toBe('deleting')
  })

  // F1 (ARB-4 C2)：原「global verdict contradicts durable ledger → NOTE」腿
  // 随消费面 shape reader 退役删除——单形世界不再有 durable-vs-global 的
  // 矛盾面；durable activationName 账是唯一形态判据（正例见上面各 happy 腿，
  // 反例见下一条 legacy 血统 fail-loud 腿）。

  it('a legacy run (no activationName) is a NAMED fail-loud: the legacy teardown arm was deleted at T12b (DP-2)', async () => {
    const { deps, teamRunId, channel } = await makeActivationFixture()
    const leadAgent = makeAgent(LEAD)
    // 同一支队伍的 legacy 镜像：把 durable 标记抹掉（= 这支队伍生在前 rc.2 世代）。
    const legacyStore = makeStore()
    const state = await legacyStore.create({
      teamName: 'legacy-teardown',
      leadSessionId: LEAD,
      members: [
        { name: 'analyst', seat: 'sisyphus-junior', childId: 'child-analyst' },
        { name: 'builder', seat: 'hephaestus', childId: 'child-builder' },
      ],
    })
    await legacyStore.transition(state.teamRunId, 'active')
    await legacyStore.setMemberPhase(state.teamRunId, 'analyst', 'completed')
    await legacyStore.setMemberPhase(state.teamRunId, 'builder', 'completed')
    const legacyChannel = makeActivationChannel(new Map([['analyst', 'child-analyst'], ['builder', 'child-builder']]))
    const legacyDeps: TeamDeleteDeps = {
      subagents: {
        interrupt: (target: string, authority: { kind: string; agent?: TeamAgent }) => legacyChannel.interrupt(target, authority),
        drainDescendants: async () => {
          legacyChannel.backstopCalls.push({ parentId: 'never', sameAsLead: false })
        },
      } as unknown as TeamDeleteDeps['subagents'],
      agents: { get: (sessionId: string) => (sessionId === LEAD ? leadAgent : undefined) },
      store: legacyStore,
    }
    // durable activationName 缺席 = 不再有 legacy 回落——具名 fail-loud，不猜。
    const err = await executeTeamDelete({ teamRunId: state.teamRunId }, { agent: leadAgent, signal: abortSignal }, legacyDeps)
      .then(() => undefined, (e) => e)
    expect(err).toBeInstanceOf(Error)
    const msg = String((err as Error).message)
    expect(msg).toContain('no member of this run carries an activationName')
    expect(msg).toContain('deleted at T12b')
    expect(msg).toContain('nothing was interrupted')
    expect((err as { code?: string }).code).toBe('TEARDOWN_SHAPE_UNRESOLVED')
    // 不猜的实证：零 interrupt、零 dispose、零 drain。
    expect(legacyChannel.interrupts).toHaveLength(0)
    expect(legacyChannel.backstopCalls).toHaveLength(0)
    expect([...legacyChannel.handles.values()].every((handle) => handle.disposeCalls === 0)).toBe(true)
    // 形态未定 ⇒ 停在 deleting（可重试），但一枪未开（nothing was interrupted）。
    expect(legacyStore.get(state.teamRunId)!.status).toBe('deleting')
    void channel
    void teamRunId
    void deps
  })
})

// ── T12b-F9b · ARB-5 Q3-B：冷恢复不得误入 GAP 兜底 ──────────────────────────
// ARB-5 实锤（`team-delete.ts:337-368` 旧形 + arb-5/cold-delete-probe.log）：
// 宿主事实（team-state.ts:1393-1397）——`activationName` 是 durable sidecar
// 标记（跨 boot 在册），`activationHandles` 是**进程内**表且 `rebuildIndexes()`
// （:863-869）在 boot 时**无条件 clear**。于是进程一重启，每个成员同时满足
// 旧 GAP 三条件，一次 team_delete 就打整树 drainDescendants（实测
// drainCalls=1 / 0 precise dispose），root 从此永久 DRAINING。修法：
// 第四把尺子 = 该成员会话在宿主活体注册表里**非 resident**（重启后子会话
// 消失）⇒ 无可 dispose、无需 drain，正常路径只清账 + tombstone + 明示。
// 本 describe 钉四腿：① 冷恢复零 drain/账清/tombstone/明示；② 混合队里只有
// resident 的那枚开兜底（GAP 甄别不误伤）；③ 全队 resident 的同一 forget
// 形状仍是真 GAP（负例：甄别没有把兜底整个关掉）；④ 不猜的边界——查不到
// residence 就不敢宣称冷恢复（继续按 GAP 处理，宁可兜底也不吞掉活体）。
// ── T12b-F9b（ARB-5 Q3-B）+ T12b-F9d（ARB-5 自查 F9C-1）──────────────────────
// F9b 的事实面（team-state.ts:1393-1397）：`activationName` 是 durable sidecar
// 标记（跨 boot 在册），`activationHandles` 是**进程内**表且 `rebuildIndexes()`
// 在 boot 时**无条件 clear**。进程一重启，每个成员都同时满足旧 GAP 三条件，
// 一次 team_delete 就打整树 drainDescendants、root 从此永久 DRAINING。
// F9b 的修法（冷恢复甄别）本身对，但**第四把尺子选错了面**：F9c 用 root Agent
// registry（`deps.agents.get`）判活，而 rc.2 activation child 根本不在那里
// （r2-inspect.log:10：活体未 dispose 的 child `get(childId)=false,false`）⇒
// 活体缺句柄被一律误判 cold、真 GAP 被吞。F9d 换面 = 宿主**子代理存活面**
// `subagents.listDescendants(lead)`（rc.2 :2471/:2530，catalog + SessionStore）。
// **T12b-F9f（ARB-5 F9-FINAL 唯一阻断）——判据再换一次面，这次是换对**：F9d
// 用「catalog 里有没有这枚 child 行」，并把宿主已经给出的 `activity` 列**弃用**
// ——但 catalog 是 append-only 持久投影（catalog.ts:134-137），dispose 后行仍在
//（`inactive`）、重启 adopt 后旧行重投影（`inactive`），于是「行在场」被当成
//「本进程起过」⇒ 真冷恢复被误判 GAP ⇒ 整树 drain ⇒ root 永久 DRAINING。
// F9f 的判据 = `activity === 'running'`（list-children.ts:122 逐字
// `sessions.get(id) === undefined ? 'inactive' : 'running'`，宿主**当前进程**
// 的会话对象在场证明）：running 行 = 活体缺句柄 = 真 GAP；只有 inactive 行 /
// 无行 = 历史行或冷恢复 = 只清账 + tombstone + 明示。
// 本 describe 钉：① 真冷恢复（无行）零 drain/账清/tombstone；
// ②③ **F9f 两反例腿**——dispose 后行仍在（inactive ⇒ 冷）、重启 adopt 后旧行
// 重投影（inactive ⇒ 冷）；④⑤ **负例三态**——live（running）缺句柄 ⇒ GAP 兜底
// + 明示 DRAINING；inactive 行 ⇒ 冷；runner/inactive 混合 ⇒ 只判 runner 为 GAP；
// ⑥ 存活面不可观测（缺席/抛错）= 不猜冷、按 GAP 走；⑦ 混合队逐成员粒度；
// ⑧ 部分冷不得宣称整队冷恢复；⑨ **F9g 边界修正（F9F-EDGE-1）**——同 id 的
// diagnostic 行 / activity 缺失或未知的畸形行 = **unobservable** ⇒ backstop
// 恰一次 + DRAINING 明示 + 无 cold-recovery（修复前这些腿判 cold，是 fail-open）。
describe('T12b-F9b/F9d/F9f (ARB-5 Q3-B + F9C-1 + F9-FINAL) cold-recovery live-residency discrimination', { timeout: 20_000 }, () => {
  const captureLogs = async <T,>(run: () => Promise<T>): Promise<{ result: T; logs: string[] }> => {
    const logs: string[] = []
    const realLog = console.log
    console.log = (line?: unknown) => { logs.push(String(line)) }
    try {
      const result = await run()
      return { result, logs }
    } finally {
      console.log = realLog
    }
  }

  // ── T12b-F9f（ARB-5 F9-FINAL 唯一阻断）两个反例腿 ─────────────────────────
  // 判据从「catalog 里有没有这枚 child 行」（F9d）换成「这枚 child 行是不是
  // `activity==='running'`」（宿主 list-children.ts:122 的活体观测）。catalog 是
  // append-only 持久投影（catalog.ts:134-137），所以下面两个反例里的行**都还在**，
  // 只是不再是活体——F9d 的判据在这两条腿上都必红（判成真 GAP → 整树 drain）。
  it('NEGATIVE #1 (F9-FINAL): a DISPOSED member whose catalog row is STILL present (activity=inactive) is COLD — zero drain, no DRAINING', async () => {
    // 反例①：dispose 之后行仍在（测试探针 index.js:48-50 与 e2e 拆除断言
    // drive.mjs:23142-23146 钉的就是这个形状：成员行恰仍在、全 inactive）。
    const { deps, teamRunId, store, channel, leadAgent } = await makeActivationFixture(
      ['analyst', 'builder'],
      { descendantActivity: { analyst: 'inactive', builder: 'inactive' } },
    )
    // 行**在场**是先决条件（若行消失，这条腿就退化成普通的「行不在」冷腿）。
    expect(channel.descendantRows).toEqual([
      { kind: 'child', id: 'child-analyst', activity: 'inactive' },
      { kind: 'child', id: 'child-builder', activity: 'inactive' },
    ])
    // 句柄账已清（= 本进程按精确 dispose 收过摊、或重启后构造性清空）。
    store.forgetActivationHandles(teamRunId)
    const { result, logs } = await captureLogs(() => executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps))
    expect(result.status).toBe('deleted')
    // 行在场但非活体 ⇒ 冷：零整树 drain（F9d 判据此处必红：drainCalls=1）。
    expect(channel.backstopCalls).toHaveLength(0)
    expect(logs.some((line) => line.includes('activation ledger GAP'))).toBe(false)
    expect(logs.some((line) => line.includes('DRAINING'))).toBe(false)
    expect(logs.some((line) => line.includes('WARNING'))).toBe(false)
    // 明示 cold-recovery，且如实记「行仍在、以 inactive 形态」。
    expect(result.note).toContain('cold-recovery: member sessions (analyst, builder)')
    expect(result.note).toContain("activity='running'")
    expect(result.note).toContain('ledger closed without drain')
    const coldLine = logs.find((line) => line.includes('cold-recovery mutation')) ?? ''
    expect(coldLine).toContain('still present: analyst, builder')
  })

  it('NEGATIVE #2 (F9-FINAL): after a restart adopt the OLD catalog rows are REPROJECTED as inactive — still COLD until a real activation runs', async () => {
    // 反例②：重启 + 同 id adopt 之后，listDescendants 读的是同一份持久 catalog
    // 投影（list-children.ts:46-56），旧行**原样重投影**（inactive），句柄账由
    // team-state.ts rebuildIndexes 在 boot 时构造性清空——这正是 F9d 误判
    // 「本进程起过」的形状。
    const { deps, teamRunId, store, channel, leadAgent } = await makeActivationFixture(
      ['analyst', 'builder'],
      { descendantActivity: { analyst: 'inactive', builder: 'inactive' } },
    )
    // 重启后的账形：durable activationName/sessionId 在册，进程内句柄账空。
    store.forgetActivationHandles(teamRunId)
    expect(store.retainedActivationHandles(teamRunId).size).toBe(0)
    expect(store.get(teamRunId)!.members.map((m) => m.activationName)).toEqual(['analyst', 'builder'])
    expect(store.get(teamRunId)!.members.map((m) => m.sessionId)).toEqual(['child-analyst', 'child-builder'])
    const { result, logs } = await captureLogs(() => executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps))
    expect(result.status).toBe('deleted')
    expect(channel.backstopCalls).toHaveLength(0)
    expect(logs.some((line) => line.includes('activation ledger GAP'))).toBe(false)
    expect(logs.some((line) => line.includes('DRAINING'))).toBe(false)
    // 账清 + tombstone + cold 明示（重启后仍可安全收摊，且会话保持可委派）。
    expect(store.participationOfMember('child-analyst')).toBeUndefined()
    expect(store.get(teamRunId)!.status).toBe('deleted')
    expect(result.note).toContain('cold-recovery')
    expect(result.note).toContain('this session stays open for new delegation')
  })

  it('the SAME rows flipped to activity=running are a REAL GAP: backstop fires once and DRAINING is disclosed', async () => {
    // 负例对照（与上面两条腿只差 activity 一列）：同 id、同行数、同行序，
    // running ⇒ 活体缺句柄 ⇒ GAP 兜底 + 明示 DRAINING。判据只认 activity。
    const { deps, teamRunId, store, channel, leadAgent } = await makeActivationFixture(
      ['analyst', 'builder'],
      { descendantActivity: { analyst: 'running', builder: 'inactive' } },
    )
    store.forgetActivationHandles(teamRunId)
    const { result, logs } = await captureLogs(() => executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps))
    expect(channel.backstopCalls).toHaveLength(1)
    const gapLines = logs.filter((line) => line.includes('activation ledger GAP'))
    expect(gapLines).toHaveLength(1)
    expect(gapLines[0]).toContain('analyst')
    expect(gapLines[0]).toContain('DRAINING')
    // builder 只是 inactive 行 ⇒ 不进 GAP 名单。
    expect(gapLines[0]).not.toContain('builder')
    expect(result.note).toContain('DRAINING/CLOSED')
    expect(logs.some((line) => line.includes('cold-recovery'))).toBe(false)
  })

  it('a COLD-RECOVERY delete (no child row on the survival face) fires ZERO whole-tree drain, closes the ledger, lands the tombstone and says so', async () => {
    // 冷恢复形状：句柄表构造性为空（= rebuildIndexes 后的新进程），成员会话在
    // 宿主存活面上**没有 child 行**（重启后消失），durable activationName /
    // sessionId 原样保留。
    const { deps, teamRunId, store, channel, leadAgent } = await makeActivationFixture(
      ['analyst', 'builder'],
      { descendantActivity: {} },
    )
    store.forgetActivationHandles(teamRunId)
    // 前置钉（ARB-5 探针同款）：冷读后 durable activationName / sessionId 保留
    // （makeActivationFixture 以句柄自带 name 入账）、句柄账构造性为空。
    expect(store.retainedActivationHandles(teamRunId).size).toBe(0)
    const cold = store.get(teamRunId)!
    expect(cold.members.map((member) => member.activationName)).toEqual(['analyst', 'builder'])
    expect(cold.members.map((member) => member.sessionId)).toEqual(['child-analyst', 'child-builder'])

    const { result, logs } = await captureLogs(() => executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps))

    expect(result.status).toBe('deleted')
    // 存活面**读过**（否则 cold 判定没有事实来源——这是本腿与 F9c 的分界）。
    expect(channel.descendantCalls).toEqual([LEAD])
    // **零 drain / 零 dispose**：没有活体 epoch 可收，也不需要整树关停。
    expect(channel.backstopCalls).toHaveLength(0)
    expect([...channel.handles.values()].every((handle) => handle.disposeCalls === 0)).toBe(true)
    // 账清 + tombstone：ledger 收口、参与索引撤账、run 落 deleted。
    expect(store.retainedActivationHandles(teamRunId).size).toBe(0)
    expect(store.participationOfMember('child-analyst')).toBeUndefined()
    expect(store.participationOfMember('child-builder')).toBeUndefined()
    expect(store.get(teamRunId)!.status).toBe('deleted')
    // 明示（工具返回）：cold-recovery 措辞（活体面口径：没有 running 行）+
    // 账已收口 + 无需 drain。措辞在 F9f 换面时同步改口——旧的 "no child row"
    // 说法是 F9d 的错误前提（行在场也可能冷），留着就是让日志继续撒谎。
    expect(result.note).toContain('cold-recovery: member sessions (analyst, builder)')
    expect(result.note).toContain("are not resident on the host's live subagent face")
    expect(result.note).toContain('ledger closed without drain')
    // 明示（日志）：「冷恢复」NOTE 在场，且**不得**出现 GAP/DRAINING 宣称。
    const coldLines = logs.filter((line) => line.includes('cold-recovery'))
    expect(coldLines.length).toBeGreaterThanOrEqual(2)
    expect(coldLines.some((line) => line.includes('nothing to dispose and nothing to drain'))).toBe(true)
    expect(logs.some((line) => line.includes('activation ledger GAP'))).toBe(false)
    expect(logs.some((line) => line.includes('DRAINING'))).toBe(false)
    expect(logs.some((line) => line.includes('WARNING'))).toBe(false)
  })

  // ── 反例腿族（F9C-1 的固定反例）：活体 child **不在** root registry ────────
  // 三态各一腿：running（在跑）、settled-idle（已落定但未 dispose）、以及
  // diagnostic-行形态（坏分支不可读）——三者的共同前提都是 `agents.get` 对
  // 成员会话返回 undefined，而存活面仍有该 child 行。
  const HANDLE_LESS_GAP = 'NEGATIVE (F9C-1): a resident handle-less member is STILL a real GAP even though root agents.get is blind'

  it(`${HANDLE_LESS_GAP} — state: running`, async () => {
    const { deps, teamRunId, store, channel, leadAgent } = await makeActivationFixture(
      ['analyst', 'builder'],
      { descendantActivity: { analyst: 'running', builder: 'running' } },
    )
    // F9c 的盲区复现：root registry 对这枚 child 恒 undefined（r2-inspect.log:10
    // 的 `get(childId)=false,false`），F9c 的 `agents.get` 尺子因此必判 cold。
    expect(deps.agents.get('child-analyst')).toBeUndefined()
    store.forgetActivationHandles(teamRunId)
    const { result, logs } = await captureLogs(() => executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps))
    expect(result.status).toBe('deleted')
    expect(channel.backstopCalls).toHaveLength(1)
    const gapLines = logs.filter((line) => line.includes('activation ledger GAP'))
    expect(gapLines).toHaveLength(1)
    expect(gapLines[0]).toContain('analyst')
    expect(gapLines[0]).toContain('DRAINING')
    expect(result.note).toContain('DRAINING/CLOSED')
    expect(logs.some((line) => line.includes('cold-recovery'))).toBe(false)
  })

  // ── 判据换面后**撤回**的一条旧腿（F9d 的错误前提）──────────────────────────
  // F9d 曾断言「settled/idle 的 child 在 catalog 里是 `inactive` 行 = 仍是活体」。
  // 宿主一手事实反驳了它：`activity` 逐字是 `sessions.get(id) === undefined ?
  // 'inactive' : 'running'`（list-children.ts:122）——settled 的 child **仍有会话
  // 对象**（只是 idle），所以它读 `running`；读到 `inactive` 即「会话对象不在」
  //（disposed / 重启前旧行），而那正是本条反例①。故该断言换成上面的
  // NEGATIVE #1 腿（inactive 行 ⇒ 冷），不保留。

  it(`${HANDLE_LESS_GAP} — the disposed-and-forgotten handle is the ONLY cold shape`, async () => {
    // 对照：同一队，先精确 dispose 再 forget（= 本进程正常收摊的账形）——
    // 存活面 child 行仍在（dispose 未删 catalog 行），所以即使句柄账空，也没有
    // 成员被判 cold。它钉的是「cold 只由存活面缺席触发」，不是「账空即冷」。
    const { deps, teamRunId, store, channel, leadAgent } = await makeActivationFixture(['analyst'])
    store.forgetActivationHandles(teamRunId)
    const { result, logs } = await captureLogs(() => executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps))
    expect(result.status).toBe('deleted')
    expect(channel.backstopCalls).toHaveLength(1)
    expect(logs.some((line) => line.includes('cold-recovery'))).toBe(false)
  })

  it('an UNOBSERVABLE survival face (listDescendants absent) never claims cold-recovery — the GAP backstop fires', async () => {
    const { deps, teamRunId, store, channel, leadAgent } = await makeActivationFixture(
      ['analyst', 'builder'],
      { descendantActivity: {}, listDescendantsMode: 'absent' },
    )
    store.forgetActivationHandles(teamRunId)
    const { result, logs } = await captureLogs(() => executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps))
    expect(result.status).toBe('deleted')
    // 面缺席 ⇒ 不猜冷（方向安全：多一次可恢复的兜底，而不是吞活体）。
    expect(channel.backstopCalls).toHaveLength(1)
    expect(logs.some((line) => line.includes('cold-recovery'))).toBe(false)
    expect(result.note).toContain('DRAINING/CLOSED')
  })

  it('a survival-face THROW is treated exactly like absence: never cold-recovery, the GAP backstop fires', async () => {
    const { deps, teamRunId, store, channel, leadAgent } = await makeActivationFixture(
      ['analyst', 'builder'],
      { descendantActivity: {}, listDescendantsMode: 'throw' },
    )
    store.forgetActivationHandles(teamRunId)
    const { result, logs } = await captureLogs(() => executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps))
    expect(result.status).toBe('deleted')
    expect(channel.backstopCalls).toHaveLength(1)
    expect(logs.some((line) => line.includes('cold-recovery'))).toBe(false)
    expect(result.note).toContain('DRAINING/CLOSED')
  })

  // ── T12b-F9g（F9F-EDGE-1 边界修正）：diagnostic / 畸形行 ⇒ unobservable ────
  // 这三条是 executeTeamDelete 级的反例腿：同样「句柄账空 + 有 activationName」，
  // 只是存活面上同 id 的行**判不出活体**（宿主 diagnostc 行 / activity 缺失 /
  // 未知 activity）。修复前它们被判 cold（清账跳过兜底 = fail-open 吞活体）；
  // 修复后必须：**backstop 恰一次 + DRAINING 明示 + 无 cold-recovery 明示**。
  for (const [label, rows] of [
    ['diagnostic corrupt', [{ kind: 'diagnostic', id: 'child-analyst', reason: 'corrupt' }, { kind: 'diagnostic', id: 'child-builder', reason: 'corrupt' }]],
    ['diagnostic unavailable', [{ kind: 'diagnostic', id: 'child-analyst', reason: 'unavailable' }, { kind: 'diagnostic', id: 'child-builder', reason: 'unavailable' }]],
    ['child activity MISSING', [{ kind: 'child', id: 'child-analyst' }, { kind: 'child', id: 'child-builder' }]],
    ['child activity UNKNOWN', [{ kind: 'child', id: 'child-analyst', activity: 'wat' }, { kind: 'child', id: 'child-builder', activity: 'wat' }]],
  ] as Array<[string, unknown[]]>) {
    it(`NEGATIVE (F9F-EDGE-1): ${label} rows are UNOBSERVABLE — backstop EXACTLY once, DRAINING disclosed, NO cold-recovery`, async () => {
      const { deps, teamRunId, store, channel, leadAgent } = await makeActivationFixture(
        ['analyst', 'builder'],
        // 面上没有 append-only child 行，只有不可判活的行（宿主同 id 通告）。
        { descendantActivity: {}, extraRows: rows },
      )
      store.forgetActivationHandles(teamRunId)
      expect(store.retainedActivationHandles(teamRunId).size).toBe(0)
      const { result, logs } = await captureLogs(() => executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps))
      expect(result.status).toBe('deleted')
      // ① 兜底**恰一次**（不是零次——零次就是修复前的 fail-open 清账跳过）。
      expect(channel.backstopCalls).toHaveLength(1)
      expect(channel.backstopCalls[0]).toMatchObject({ sameAsLead: true })
      // ② DRAINING 明示（NOTE 行 + 工具返回），GAP 行点名两枚成员。
      const gapLines = logs.filter((line) => line.includes('activation ledger GAP'))
      expect(gapLines).toHaveLength(1)
      expect(gapLines[0]).toContain('analyst')
      expect(gapLines[0]).toContain('builder')
      expect(gapLines[0]).toContain('DRAINING')
      expect(result.note).toContain('DRAINING/CLOSED')
      expect(result.note).toContain('WARNING')
      // ③ 逐成员点名 unobservable 的理由（取证面：判 GAP 的原因不靠猜）。
      const unobservableLines = logs.filter((line) => line.includes('survival face UNOBSERVABLE'))
      expect(unobservableLines).toHaveLength(1)
      expect(unobservableLines[0]).toContain('analyst')
      expect(unobservableLines[0]).toContain('builder')
      expect(result.note).toContain('survival face was UNOBSERVABLE for')
      // ④ 无 cold-recovery 明示（不把「判不出」讲成「确认冷」）。
      expect(logs.some((line) => line.includes('cold-recovery'))).toBe(false)
      expect(result.note).not.toContain('cold-recovery')
      expect(result.note).not.toContain('ledger closed without drain')
    })
  }

  it('NEGATIVE (F9F-EDGE-1): a MIXED face — one member diagnostic, one member cold — still fires the backstop once and never claims cold for the undecidable one', async () => {
    // 逐成员粒度 + 不可判活优先：analyst 有 diagnostic 行（不可观测），builder
    // 只有 inactive 行（确定冷）。GAP 名单 = analyst；builder 冷；因为兜底
    // 已开火，返回面走 DRAINING 分支（不得再出现「cold-recovery … 账已收口」）。
    const { deps, teamRunId, store, channel, leadAgent } = await makeActivationFixture(
      ['analyst', 'builder'],
      {
        descendantActivity: { builder: 'inactive' },
        extraRows: [{ kind: 'diagnostic', id: 'child-analyst', reason: 'corrupt' }],
      },
    )
    store.forgetActivationHandles(teamRunId)
    const { result, logs } = await captureLogs(() => executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps))
    expect(result.status).toBe('deleted')
    expect(channel.backstopCalls).toHaveLength(1)
    const gapLines = logs.filter((line) => line.includes('activation ledger GAP'))
    expect(gapLines).toHaveLength(1)
    expect(gapLines[0]).toContain('analyst')
    expect(gapLines[0]).not.toContain('builder')
    expect(result.note).toContain('DRAINING/CLOSED')
    expect(result.note).toContain('analyst [diagnostic row for child-analyst (reason=corrupt)]')
    expect(logs.some((line) => line.includes('cold-recovery'))).toBe(false)
  })

  it('a MIXED roster: only the RESIDENT (survival-face) handle-less member opens the backstop — the cold ones do not', async () => {
    // 混合：analyst 冷（存活面无 running 行、无句柄），builder 活体（running）
    // 且有句柄。builder 的句柄照常精确 dispose；analyst 无句柄且不活体 ⇒ 不算
    // GAP ⇒ **零 drain**。这条腿钉的是甄别条件的**逐成员**粒度。
    const { deps, teamRunId, store, channel, leadAgent } = await makeActivationFixture(
      ['analyst', 'builder'],
      { descendantActivity: { builder: 'running' } },
    )
    store.forgetActivationHandles(teamRunId)
    // 手工把 builder 的句柄记回去（模拟「本进程活体成员在册」）。
    await store.recordActivation(teamRunId, 'builder', channel.handles.get('builder')!)

    const result = await executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps)
    expect(result.status).toBe('deleted')
    // 精确 dispose 收了 builder 的一枚；整树兜底一次都没开。
    expect(channel.handles.get('builder')!.disposeCalls).toBe(1)
    expect(channel.handles.get('analyst')!.disposeCalls).toBe(0)
    expect(channel.backstopCalls).toHaveLength(0)
    expect(result.note).toContain('cold-recovery: member sessions (analyst)')
    expect(result.note).not.toContain('WARNING')
  })

  it('PARTIAL cold roster is NOT claimed as cold-recovery: any resident member keeps the GAP verdict', async () => {
    // analyst 冷、builder 活体但**无句柄** ⇒ builder 是真 GAP ⇒ 兜底开火。
    // 冷恢复措辞**不得**出现在明示里（不能把部分冷当成整队收口）。
    const { deps, teamRunId, store, channel, leadAgent } = await makeActivationFixture(
      ['analyst', 'builder'],
      { descendantActivity: { builder: 'running' } },
    )
    store.forgetActivationHandles(teamRunId)
    const { result, logs } = await captureLogs(() => executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps))
    expect(result.status).toBe('deleted')
    expect(channel.backstopCalls).toHaveLength(1)
    const gapLines = logs.filter((line) => line.includes('activation ledger GAP'))
    expect(gapLines).toHaveLength(1)
    // GAP 名单点名活体的 builder；冷的 analyst 不在 GAP 名单里。
    expect(gapLines[0]).toContain('builder')
    expect(result.note).toContain('DRAINING/CLOSED')
    expect(logs.some((line) => line.includes('cold-recovery'))).toBe(false)
  })
})

// ── T12b-F9f · 判据核本身的单元钉（纯函数，不经 executeTeamDelete）───────────
// 执行路径的腿在上一块；这里钉的是 F9f 换面的**最小事实**：同一枚 id 的行，
// 只有 `activity==='running'` 算活体；`inactive` 行（dispose 后 / 重启重投影）
// 与「一行都没有」同判 cold，但 rowPresent 区分二者（取证要用）。
describe('T12b-F9f classifySubagentLiveness — the live-residency criterion', { timeout: 20_000 }, () => {
  const id = 'child-analyst'

  it('activity=running is the ONLY resident proof', () => {
    expect(classifySubagentLiveness([{ kind: 'child', id, activity: 'running' }], id)).toEqual({ kind: 'resident' })
  })

  it('activity=inactive is COLD and reports the row is still present (append-only fact)', () => {
    expect(classifySubagentLiveness([{ kind: 'child', id, activity: 'inactive' }], id))
      .toEqual({ kind: 'cold', rowPresent: true })
  })

  it('no row at all is COLD with rowPresent=false', () => {
    expect(classifySubagentLiveness([{ kind: 'child', id: 'child-builder', activity: 'running' }], id))
      .toEqual({ kind: 'cold', rowPresent: false })
  })

  // T12b-F9g（F9F-EDGE-1 边界修正）：修复前的旧期望把**同 id 的 diagnostic 行**
  // 钉成 cold——那是 fail-open（判不出活体 = 宣称不活 = 清账跳过兜底）。宿主
  // list-children.ts:105-118 恰恰为**同一 id** 在子 catalog 读失败 / mode unknown
  // 时发出这种不携 activity 的行 ⇒ 该成员活体部分**不可观测**，方向必须是 GAP。
  it('a diagnostic row for the SAME id is UNOBSERVABLE (never cold) — F9f fail-open fixed at F9g', () => {
    for (const reason of ['corrupt', 'unavailable', 'unsupported']) {
      const verdict = classifySubagentLiveness([{ kind: 'diagnostic', id, reason }], id)
      expect(verdict.kind).toBe('unobservable')
      expect(verdict.kind === 'unobservable' ? verdict.reason : '').toContain(`diagnostic row for ${id}`)
      expect(verdict.kind === 'unobservable' ? verdict.reason : '').toContain(reason)
    }
    // 诊断行**排在**一枚 inactive 行之后也不得翻成 cold：undecidable 优先。
    expect(classifySubagentLiveness([
      { kind: 'child', id, activity: 'inactive' },
      { kind: 'diagnostic', id, reason: 'unavailable' },
    ], id)).toMatchObject({ kind: 'unobservable' })
    // 诊断行指向**别的** id 不影响本成员。
    expect(classifySubagentLiveness([
      { kind: 'diagnostic', id: 'child-builder', reason: 'corrupt' },
      { kind: 'child', id, activity: 'inactive' },
    ], id)).toEqual({ kind: 'cold', rowPresent: true })
  })

  it('a running row for ANOTHER id does not make this member resident', () => {
    expect(classifySubagentLiveness([
      { kind: 'child', id: 'child-builder', activity: 'running' },
      { kind: 'child', id, activity: 'inactive' },
    ], id)).toEqual({ kind: 'cold', rowPresent: true })
  })

  // T12b-F9g（F9F-EDGE-1）：非对象噪声行跳过（不为任何 id 承担证据），但**同 id
  // 的畸形行**（activity 缺失 / 未知）是不可判活 ⇒ unobservable，旧的
  // `{kind:'cold', rowPresent:true}` 期望是 fail-open，已按边界修正改写。
  it('non-object noise rows are skipped; a same-id child row with a malformed activity is UNOBSERVABLE', () => {
    // 只有噪声行 = 面上没有关于该 id 的证据 ⇒ 确定不活（cold, rowPresent=false）。
    expect(classifySubagentLiveness([null, 42, 'x', {}, undefined], id))
      .toEqual({ kind: 'cold', rowPresent: false })
    expect(classifySubagentLiveness([{ kind: 'child', id: 'child-builder', activity: 'running' }, null], id))
      .toEqual({ kind: 'cold', rowPresent: false })
    // 同 id 的 child 行 activity 缺失 / 非 running|inactive ⇒ 不可判活。
    for (const row of [
      { kind: 'child', id },
      { kind: 'child', id, activity: 'wat' },
      { kind: 'child', id, activity: null },
    ]) {
      const verdict = classifySubagentLiveness([row], id)
      expect(verdict.kind).toBe('unobservable')
      expect(verdict.kind === 'unobservable' ? verdict.reason : '').toContain('no decidable activity')
    }
    // 畸形行 + 一枚 inactive 行 ⇒ 仍 unobservable（不把不确定记成确定冷）。
    expect(classifySubagentLiveness([{ kind: 'child', id, activity: 'wat' }, { kind: 'child', id, activity: 'inactive' }], id))
      .toMatchObject({ kind: 'unobservable' })
    // 同 id 非 child/diagnostic 的 kind ⇒ 行形状不是会话行 ⇒ unobservable。
    expect(classifySubagentLiveness([{ kind: 'bogus', id }], id)).toMatchObject({ kind: 'unobservable' })
    // running 优先于任何不可判活行（活体证据确凿，仍判 resident）。
    expect(classifySubagentLiveness([{ kind: 'diagnostic', id, reason: 'corrupt' }, { kind: 'child', id, activity: 'running' }], id))
      .toEqual({ kind: 'resident' })
  })
})

describe('F1 (ARB-4 C2) resolveTeamTeardownShape — 单形判定核（durable + face, 无 reader）', { timeout: 20_000 }, () => {
  const activationFace = { drainDescendants: async () => undefined } as const

  it('durable activationName + the drain arm = activation teardown, nothing else', () => {
    expect(resolveTeamTeardownShape({ members: [{ sessionId: 'c1', activationName: 'analyst' }] }, activationFace))
      .toEqual({ teardownShape: 'activation' })
  })

  it('durable absence stays the SECOND named throw direction (legacy fallback deleted at T12b, DP-2)', () => {
    expect(() => resolveTeamTeardownShape({ members: [{ sessionId: 'c1' }] }, activationFace))
      .toThrow(/no member of this run carries an activationName/)
    let absenceCode = 'NOT-THROWN'
    try {
      resolveTeamTeardownShape({ members: [{ sessionId: 'c1' }] }, activationFace)
    } catch (err) {
      absenceCode = (err as { code?: string }).code ?? 'NO-CODE'
    }
    expect(absenceCode).toBe('TEARDOWN_SHAPE_UNRESOLVED')
    // activation 血统但通道缺 drainDescendants = 组装说谎，照样具名拒。
    expect(() => resolveTeamTeardownShape({ members: [{ activationName: 'analyst' }] }, {}))
      .toThrow(/no drainDescendants arm/)
  })
})
