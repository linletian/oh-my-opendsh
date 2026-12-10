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
  }
}

/** durable activationName + 句柄两本账的逐枚入账（T12b-B1a：拆除唯一分派权威）。 */
async function seedActivations(store: TeamStateStore, teamRunId: string, names: ReadonlyMap<string, string>, disposeCalls: Map<string, number>): Promise<void> {
  for (const [memberName, childId] of names) {
    await store.recordActivation(teamRunId, memberName, {
      childId,
      name: `lead/${memberName}`,
      async dispose() {
        disposeCalls.set(memberName, (disposeCalls.get(memberName) ?? 0) + 1)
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
  await seedActivations(store, state.teamRunId, new Map([['analyst', 'child-analyst'], ['builder', 'child-builder']]), channel.disposeCalls)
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
  await seedActivations(store, state.teamRunId, new Map([['analyst', 'child-analyst']]), channel.disposeCalls)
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
    const { deps, teamRunId, store, channel } = await makeFixture()
    await approveBoth(store, teamRunId)
    // GAP 构造（兜底开火的唯一合法入口）：句柄账清掉，activationName 仍在。
    store.forgetActivationHandles(teamRunId)
    channel.failDrain = true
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
    expect(channel.drains).toHaveLength(1)
    // 重跑即续上（GAP 重算→兜底再开一次，幂等）。
    channel.failDrain = false
    const retry = await executeTeamDelete({ teamRunId }, { agent: makeAgent(LEAD), signal: abortSignal }, deps)
    expect(retry.status).toBe('deleted')
    expect(store.get(teamRunId)!.status).toBe('deleted')
    expect(store.participationOfMember('child-analyst')).toBeUndefined()
    expect(channel.drains).toHaveLength(2)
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
  failBackstop: boolean
  handles: Map<string, ActivationHandleSpy>
  interrupt(targetSessionId: string, authority: { kind: string; agent?: TeamAgent }): unknown
  drainDescendants?(parents: readonly TeamAgent[]): Promise<void>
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
    failBackstop: false,
    handles: new Map<string, ActivationHandleSpy>(),
    interrupt(targetSessionId, authority) {
      this.interrupts.push({ targetSessionId, authority })
      if (this.failInterruptOn.has(targetSessionId)) throw new Error(`mock: interrupt rejected for ${targetSessionId}`)
    },
    async drainDescendants(parents) {
      this.backstopCalls.push({ parentId: parents[0]!.session.header.id, sameAsLead: parents.length === 1 && parents[0]!.session.header.id === LEAD })
      if (this.failBackstop) throw new Error('mock: drainDescendants rejected (aggregate: one branch failed)')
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
        if (channel.failDisposeOn.has(memberName)) throw new Error(`mock: dispose rejected for '${memberName}' (residency epoch still held)`)
      },
    }
    channel.handles.set(memberName, spy)
  }
  return channel
}

/** child-preset 形态的同一支队伍：members 逐枚 recordActivation（durable
 * activationName + 进程内句柄两本账同时入账——team-create 成功臂的真实写序）。 */
async function makeActivationFixture(names: readonly string[] = ['analyst', 'builder']): Promise<{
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
  const deps: TeamDeleteDeps = {
    subagents: channel as unknown as TeamDeleteDeps['subagents'],
    agents: { get: (sessionId: string) => (sessionId === LEAD ? leadAgent : undefined) },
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

  it('OBS-1 (违约句柄不入账): a roster member with an activationName but NO handle fires the whole-tree backstop and leaves a named GAP line', async () => {
    const { deps, teamRunId, store, channel } = await makeActivationFixture()
    const leadAgent = makeAgent(LEAD)
    // 违约构造：analyst 的 activationName 是 durable 的（sidecar 持久），句柄
    // 却没进账——recordActivation 之后 forgetActivationHandles 就是这个形状
    // （dispose fault 后的账形、或跨 epoch 的漏记；两种成因同一个可测形状）。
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

  it('a dispose fault keeps the handle ledger open, does NOT escalate to a whole-tree drain, and leaves the run in deleting', async () => {
    const { deps, teamRunId, store, channel } = await makeActivationFixture()
    const leadAgent = makeAgent(LEAD)
    channel.failDisposeOn.add('analyst')
    const err = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps))
    expect(err.code).toBe('TEARDOWN_FAULT')
    expect(err.message).toContain('dispose: analyst')
    // MU-1 纪律：有 fault ⇒ 不退账（builder 那枚已成功也留在账上，重试腿看得见）。
    expect(store.retainedActivationHandles(teamRunId).size).toBe(2)
    // F3/ARB-4 C3-③：普通 dispose fault **不自动扩大成整树关停**——留账
    // 具名重试是正解，把兜底"不受 dispose 成败门约束"照开的旧语义已废
    // （每次 dispose 失败就永久关闭 lead 委派 = R2-M1 的另一副面孔）。
    expect(channel.backstopCalls).toHaveLength(0)
    expect(channel.legacyDrainCalls).toBe(0)
    // 账不收口：停在 deleting（重删合法），tombstone 未立、参与索引未撤。
    expect(store.get(teamRunId)!.status).toBe('deleting')
    expect(store.participationOfMember('child-analyst')?.teamRunId).toBe(teamRunId)

    // 重试腿：fault 清掉后同一 teamRunId 再删——dispose 幂等重放、**仍零兜底**
    // （逐枚精确覆盖，无需整树）、第二轮才退账（多轮采样把「第一次没退、
    // 第二次退了」钉成可测序列）。
    channel.failDisposeOn.clear()
    const retry = await executeTeamDelete({ teamRunId }, { agent: leadAgent, signal: abortSignal }, deps)
    expect(retry.status).toBe('deleted')
    expect([...channel.handles.values()].map((handle) => handle.disposeCalls)).toEqual([2, 2])
    expect(channel.backstopCalls).toHaveLength(0)
    expect(store.retainedActivationHandles(teamRunId).size).toBe(0)
    expect(store.get(teamRunId)!.status).toBe('deleted')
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
