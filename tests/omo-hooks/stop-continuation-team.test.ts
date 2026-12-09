// P5-T9 · 单测：stop-continuation guard 的 **team 分支**（manifest 行 ⑰
// `stop-continuation-team` 的消费半）+ 跨包服务名的交叉等值（R-5 同族）。
//
// 这个文件钉的是任务书交付面 3 的全部断言面：
//   * team 在场：逐成员 interrupt 的**调用序**（先 jobs 级联后 team 分支、
//     成员按查询面行序、drain 一把且只带成功开火的 id）；
//   * jobs 级联**并存**：同一 stop 里 jobs.kill 与 team.interrupt 都发生，
//     两族 marker 互不混淆（`stop-continuation-guard:` 与
//     `stop-continuation-guard team` 前缀互斥）；
//   * **降级 marker 可区分**：查询面缺席 / lead 不在场 / 通道缺席各自一句
//     NOTE，且 happy path 反向断言它们一条都不出现（Phase 4.5 金丝雀纪律）；
//   * team 缺席 = **静默**：非 team 会话的 stop 不产出任何 team 前缀行，
//     也不碰通道（反向断言）；
//   * **同步契约（Q-6 NOTES-7）**：stop() 在 drain 未 settle 时已同步返回
//     verdict；异步落地经 outcome.team.teamDrain 可 join，永不 reject。
//
// 跨包纪律的镜像：本文件 import omo-team 只为一件事——把提供侧的服务名常量
// 拿来与消费侧的本地常量做**等值断言**（`omoStopContinuation` 的 R-5 先例，
// tests/omo-commands/stop-continuation.test.ts 同族）。生产代码两侧零 import，
// 这里就是那个"钉"。

import { afterEach, describe, expect, it } from 'vitest'

import {
  OMO_TEAM_MEMBER_QUERY_SERVICE,
  STOP_CONTINUATION_GUARD_ID,
  createStopContinuationGuard,
  type StopContinuationGuard,
  type StopContinuationJobsLike,
  type StopContinuationOutcome,
} from '../../patches/omo-dsh/omo-hooks/src/services/stop-continuation-guard.ts'
import {
  OMO_TEAM_MEMBER_QUERY_SERVICE as PROVIDER_SIDE_SERVICE_NAME,
  createTeamMemberQueryService,
} from '../../patches/omo-dsh/omo-team/src/team/team-stop-continuation.ts'
import { TeamStateStore } from '../../patches/omo-dsh/omo-team/src/team/team-state.ts'
import { readSubagentsService } from '../../patches/omo-dsh/omo-hooks/src/index.ts'
import { cleanupEphemeralStores, makeStore } from '../omo-team/support/ephemeral-store.ts'

afterEach(async () => {
  await cleanupEphemeralStores()
})

const LEAD = 'lead-session-t9'

// T12b-B1a：durable activationName 是拆除的唯一分派权威（legacy 臂已删）——
// 基础 roster 自带 activationName；「无 activationName」的负例见 activation
// block 的 named-skip 腿。
const members = [
  { teamRunId: 'run-1', memberName: 'analyst', sessionId: 'child-analyst', activationName: 'lead/analyst' },
  { teamRunId: 'run-1', memberName: 'builder', sessionId: 'child-builder', activationName: 'lead/builder' },
]

// ── 假面（记录一切调用，形状贴着 guard 的结构声明）────────────────────────────

type RecordedInterrupt = { targetSessionId: string; authorityKind: string; agent: unknown }

interface FakeChannel {
  interrupts: RecordedInterrupt[]
  /** T12b-B1a 单形：兜底 = drainDescendants(parents)，记录活体 parents 集。 */
  drains: Array<{ parents: readonly unknown[] }>
  disposeCalls: string[]
  /** drain 的可控 promise：默认 pending，测试手动 settle/reject。 */
  drainControl: { settle: () => void; fail: (err: Error) => void }
  drainPromise: Promise<unknown>
  interruptBehavior: (targetSessionId: string) => void
}

function makeChannel(): FakeChannel {
  let settle!: () => void
  let fail!: (err: Error) => void
  const drainPromise = new Promise<unknown>((resolve, reject) => {
    settle = () => resolve(undefined)
    fail = (err: Error) => reject(err)
  })
  // guard 只发起不 await；这条尾巴的 catch 归 guard，测试这里再挂一个 noop
  // 防 Node 的 unhandled-rejection 噪音（drain 失败用例专用）。
  drainPromise.catch(() => undefined)
  return {
    interrupts: [],
    drains: [],
    disposeCalls: [],
    drainControl: { settle: () => settle(), fail: (err: Error) => fail(err) },
    drainPromise,
    interruptBehavior: () => undefined,
  }
}

function channelFacade(channel: FakeChannel) {
  return {
    interrupt: (targetSessionId: string, authority: { kind: string; agent?: unknown }) => {
      if (authority.kind !== 'ancestor') {
        throw new Error(`fake channel: only ancestor authority is modeled, got ${authority.kind}`)
      }
      channel.interrupts.push({ targetSessionId, authorityKind: authority.kind, agent: authority.agent })
      channel.interruptBehavior(targetSessionId)
    },
    drainDescendants: (parents: readonly unknown[]) => {
      channel.drains.push({ parents })
      return channel.drainPromise
    },
  }
}

function fakeJobs(rows: Array<{ id: string; status: string; owner: string }>): { jobs: StopContinuationJobsLike; kills: string[] } {
  const kills: string[] = []
  const jobs: StopContinuationJobsLike = {
    // v2 面（0.2.x）：caller 是 SessionId 字符串；带 `events` 让 dshRuntimeShape
    // 判 v2（身份标记，非能力探针）。
    events: {},
    list: () => rows,
    kill: (id: string) => {
      kills.push(id)
      return 'requested'
    },
  }
  return { jobs, kills }
}

interface GuardFixture {
  guard: StopContinuationGuard
  logs: string[]
  channel: FakeChannel
}

function makeGuard(opts: {
  members?: Array<{ teamRunId: string; memberName: string; sessionId: string }>
  /** undefined = 查询面缺席（ctx.get 回 undefined）；'unwired' = seam 缺席。 */
  queryService?: 'absent' | 'unwired'
  leadPresent?: boolean
  jobs?: Array<{ id: string; status: string; owner: string }>
  /** subagents 通道的三种不健康形态（评审 MINOR 补测的三扇门）：
   *  'unwired' = readAgents/readSubagents seam 缺席（cascadeTeamMembers ④
   *              seam-缺席的 NOTE 支）；
   *  'absent'  = seam 在、ctx.get 回 undefined（cascadeTeamMembers 里
   *              `subagents === undefined` 的 NOTE 支）；
   *  'throws'  = seam 的取数直接抛（cascadeTeamMembers 里
   *              `deps.readSubagents()` 补 try 后的新 NOTE 支）。 */
  subagentsSurface?: 'unwired' | 'absent' | 'throws'
  /** true = drainDescendants **同步**抛（服务面坏，方法不在脸上）——
   *  cascadeTeamMembers ⑥ 的同步抛 catch 兜底支：NOTE + teamDrain 落成
   *  false，stop 不抛。 */
  drainThrowsSync?: boolean
}): GuardFixture {
  const logs: string[] = []
  const channel = makeChannel()
  const leadAgent = { id: LEAD }
  const members = opts.members ?? []
  const queryServicePresent = opts.queryService !== 'absent' && opts.queryService !== 'unwired'
  const { jobs, kills } = fakeJobs(opts.jobs ?? [])
  void kills
  const subagentsSurface = opts.subagentsSurface
  const facade = channelFacade(channel)
  const guard = createStopContinuationGuard({
    readJobs: () => jobs,
    ...(opts.queryService === 'unwired' ? {} : {
      readTeamQuery: () => (queryServicePresent
        ? {
            liveMembersOfLead: (leadSessionId: string) => (leadSessionId === LEAD ? members : []),
            // T12b-B1a activation 单形的句柄账：两枚句柄逐成员精确 dispose。
            retainedActivationHandles: () => new Map<string, { childId: string; name: string; dispose(): Promise<void> }>(
              members.map((member) => [member.memberName, {
                childId: `child-${member.memberName}`,
                name: member.memberName,
                dispose: async () => { channel.disposeCalls.push(member.memberName) },
              }]),
            ),
          }
        : undefined),
    }),
    ...(opts.queryService === 'unwired' || subagentsSurface === 'unwired' ? {} : {
      readSubagents: subagentsSurface === 'absent'
        ? () => undefined
        : subagentsSurface === 'throws'
          ? (() => {
              throw new Error('subagents registry exploded')
            })
          : () => (opts.drainThrowsSync
            ? {
                ...facade,
                drainDescendants: () => {
                  throw new TypeError('drainDescendants is not a function on this face')
                },
              }
            : facade),
      readAgents: () => ({ get: (sessionId: string) => (sessionId === LEAD && opts.leadPresent !== false ? leadAgent : undefined) }),
    }),
    log: (line) => logs.push(line),
  })
  return { guard, logs, channel }
}

const TEAM_MARKER_PREFIX = `[omo-hooks] ${STOP_CONTINUATION_GUARD_ID} team`
const JOBS_LINE_PREFIX = `[omo-hooks] ${STOP_CONTINUATION_GUARD_ID}: continuation stopped for session `
const TEAM_NOTE_PREFIX = `[omo-hooks] ${STOP_CONTINUATION_GUARD_ID} team NOTE:`

// ── ① team 在场：调用序 + marker 可区分 + jobs 并存 ─────────────────────────

// CI-TIMEOUT-MARGIN (CITO-1): these suites await REAL async dispatch (settle /
// claim / release / cold-resume). On the CI runner the same test that runs in
// hundreds of ms locally stalled past the 5000ms vitest default (push run
// 48305942456 gate 2: 10 red, 5001-6478ms). The ceiling is raised to 20_000ms
// = 4x the default on EVERY top-level suite here; ceilings only - no judgement,
// no assertion, no test name is touched. vitest 4.1.11 propagates a suite
// option to every test it collects (runner: inherit repeats, retry, timeout
// from suite), so one option per top-level describe covers the whole file.
describe('P5-T9 team branch — team present: call order, markers, jobs coexistence', { timeout: 20_000 }, () => {
  it('interrupts every member in roster order under ancestor authority, then initiates ONE drain with the interrupted ids', () => {
    const { guard, channel } = makeGuard({ members })
    const outcome = guard.stop(LEAD)
    // 逐成员 interrupt，行序 = 查询面行序；authority = ancestor + 活体精确实例。
    expect(channel.interrupts.map((i) => i.targetSessionId)).toEqual(['child-analyst', 'child-builder'])
    expect(channel.interrupts.every((i) => i.authorityKind === 'ancestor')).toBe(true)
    expect(channel.interrupts.every((i) => i.agent !== undefined)).toBe(true)
    // T12b-B1a 单形：逐成员精确 dispose 各一次 + 整树兜底 drainDescendants
    // 恰一次（入参 = 活体 lead 单例）。drainContinuableChildren 已无脸可循。
    expect(channel.disposeCalls).toEqual(['analyst', 'builder'])
    expect(channel.drains).toHaveLength(1)
    expect(channel.drains[0]!.parents).toHaveLength(1)
    expect((channel.drains[0]!.parents[0] as { id?: string }).id).toBe(LEAD)
    // verdict 同步在场。
    expect(outcome.team?.teamServicePresent).toBe(true)
    expect(outcome.team?.teamRunId).toBe('run-1')
    expect(outcome.team?.interruptedMemberSessionIds).toEqual(['child-analyst', 'child-builder'])
    expect(outcome.team?.interruptFailedMemberSessionIds).toEqual([])
    expect(outcome.team?.drainInitiated).toBe(true)
  })

  it('the jobs cascade coexists and the two marker families are mutually exclusive strings', async () => {
    const { guard, logs, channel } = makeGuard({
      members,
      jobs: [{ id: 'job-1', status: 'running', owner: LEAD }],
    })
    const outcome = guard.stop(LEAD)
    // jobs 级联照常跑（并存，不是被 team 分支替换）。
    expect(outcome.cancelledJobIds).toEqual(['job-1'])
    expect(outcome.team?.interruptedMemberSessionIds).toHaveLength(2)
    // jobs 行在场且不含 team token；team 行在场且不含 jobs 从句。
    const jobsLines = logs.filter((line) => line.startsWith(JOBS_LINE_PREFIX))
    const teamLines = logs.filter((line) => line.startsWith(TEAM_MARKER_PREFIX))
    expect(jobsLines).toHaveLength(1)
    expect(teamLines.length).toBeGreaterThanOrEqual(1)
    expect(jobsLines[0]).not.toContain('stop-continuation-guard team')
    expect(teamLines.every((line) => !line.includes('jobs service'))).toBe(true)
    // 降级 NOTE 一条都不出现（happy path 反向断言）。
    expect(logs.some((line) => line.startsWith(TEAM_NOTE_PREFIX))).toBe(false)
    expect(logs.some((line) => line.includes('drain FAILED'))).toBe(false)
    // drain settle 后自己的 marker 行落地（异步出口可观察）。
    channel.drainControl.settle()
    await outcome.team?.teamDrain
    expect(logs.some((line) => line.includes('drain settled') && line.includes('run-1'))).toBe(true)
  })

  it('the drain settles AFTER stop() returned — the synchronous contract of NOTES-7 survives', () => {
    const { guard, logs } = makeGuard({ members })
    let returned: StopContinuationOutcome | undefined
    // stop() 必须同步返回（没有任何 await 点）；drain 此刻仍 pending。
    const call = () => {
      returned = guard.stop(LEAD)
    }
    call()
    expect(returned).toBeDefined()
    expect(returned!.team?.drainInitiated).toBe(true)
    // stop 返回时日志里只有发起行，没有 settle 行——settle 是异步尾巴。
    expect(logs.some((line) => line.includes('drain settled'))).toBe(false)
    expect(returned!.team?.teamDrain).toBeInstanceOf(Promise)
  })

  it('a rejected drain is loud-but-non-fatal: its own FAILED marker, the promise resolves false', async () => {
    const { guard, logs, channel } = makeGuard({ members })
    const outcome = guard.stop(LEAD)
    channel.drainControl.fail(new Error('manager exploded'))
    const settled = await outcome.team?.teamDrain
    expect(settled).toBe(false)
    expect(logs.some((line) => line.includes('team drain FAILED') && line.includes('manager exploded'))).toBe(true)
    // FAILED 行仍带 team 前缀（marker 纪律：整族可 grep）。
    expect(logs.filter((line) => line.includes('team drain FAILED')).every((line) => line.startsWith(TEAM_MARKER_PREFIX))).toBe(true)
  })

  it('one member whose interrupt throws goes to its own bucket; the rest keep going; drain carries only the interrupted ids', () => {
    const { guard, logs, channel } = makeGuard({ members })
    channel.interruptBehavior = (targetSessionId: string) => {
      if (targetSessionId === 'child-analyst') throw new Error('UNAUTHORIZED: not a live target of this parent')
    }
    const outcome = guard.stop(LEAD)
    expect(outcome.team?.interruptedMemberSessionIds).toEqual(['child-builder'])
    expect(outcome.team?.interruptFailedMemberSessionIds).toEqual(['child-analyst'])
    // 整树兜底与中断成败无关，照开一次（活体 lead 入参）。
    expect(channel.drains).toHaveLength(1)
    expect((channel.drains[0]!.parents[0] as { id?: string }).id).toBe(LEAD)
    // 失败成员有自己的行，汇总行报出非零失败数（不谎报零失败）。
    expect(logs.some((line) => line.includes('interrupt child-analyst') && line.includes('UNAUTHORIZED'))).toBe(true)
    expect(logs.some((line) => line.includes('interrupted 1 member session(s)') && line.includes('interrupt failed 1'))).toBe(true)
  })
})

// ── ② team 缺席：静默 + 不碰通道（反向断言）─────────────────────────────────

describe('P5-T9 team branch — team absent: silence, zero channel calls (the reverse canary)', { timeout: 20_000 }, () => {
  it('a session leading no team produces NO team-prefixed line and touches neither interrupt nor drain', () => {
    const { guard, logs, channel } = makeGuard({ members: [] })
    const outcome = guard.stop(LEAD)
    expect(logs.filter((line) => line.startsWith(TEAM_MARKER_PREFIX))).toHaveLength(0)
    expect(channel.interrupts).toHaveLength(0)
    expect(channel.drains).toHaveLength(0)
    // 诚实由 verdict 自证：查询面在场、无事可做。
    expect(outcome.team?.teamServicePresent).toBe(true)
    expect(outcome.team?.interruptedMemberSessionIds).toEqual([])
    expect(outcome.team?.drainInitiated).toBe(false)
  })

  it('the unwired seam (a pre-T9 caller) stays silent too — one stop, one log line', () => {
    const { guard, logs, channel } = makeGuard({ queryService: 'unwired' })
    guard.stop(LEAD)
    // 构造期事实不占运行时日志：既有的"一次 stop 一行日志"契约逐字不变。
    expect(logs).toHaveLength(1)
    expect(logs[0]!.startsWith(JOBS_LINE_PREFIX)).toBe(true)
    expect(channel.interrupts).toHaveLength(0)
  })

  it('service absent at lookup time = the degraded NOTE, greppable and distinct from the jobs degraded clause', () => {
    const { guard, logs, channel } = makeGuard({ queryService: 'absent', members })
    const outcome = guard.stop(LEAD)
    expect(outcome.team?.teamServicePresent).toBe(false)
    expect(outcome.team?.note).toBe('team query service absent')
    const noteLines = logs.filter((line) => line.startsWith(TEAM_NOTE_PREFIX))
    expect(noteLines).toHaveLength(1)
    expect(noteLines[0]).toContain('team query service absent')
    // 与 jobs 的降级从句词汇级区分：jobs 行说的是 'jobs service absent'。
    expect(noteLines[0]).not.toContain('jobs service')
    expect(channel.interrupts).toHaveLength(0)
    expect(channel.drains).toHaveLength(0)
  })

  it('a live roster without a live lead agent degrades loudly and does NOT fire', () => {
    const { guard, logs, channel } = makeGuard({ members, leadPresent: false })
    const outcome = guard.stop(LEAD)
    const noteLines = logs.filter((line) => line.startsWith(TEAM_NOTE_PREFIX))
    expect(noteLines).toHaveLength(1)
    expect(noteLines[0]).toContain('live lead agent')
    expect(noteLines[0]).toContain('NOT interrupted')
    expect(outcome.team?.note).toContain('live lead agent absent')
    expect(channel.interrupts).toHaveLength(0)
    expect(channel.drains).toHaveLength(0)
  })

  // ── 评审 MINOR 补测：三处防御分支 + readSubagents 抛的新 catch，逐扇进门 ──

  it('query wired with members but the subagents/agents SEAM unwired = NOTE + zero fire (guard cascadeTeamMembers step ④ seam-absent branch)', () => {
    const { guard, logs, channel } = makeGuard({ members, subagentsSurface: 'unwired' })
    const outcome = guard.stop(LEAD)
    // 运行时 NOTE（区别于 seam-缺席的静默①：查询面在、成员在，通道半缺席）。
    const noteLines = logs.filter((line) => line.startsWith(TEAM_NOTE_PREFIX))
    expect(noteLines).toHaveLength(1)
    expect(noteLines[0]).toContain('subagents/agents seam not wired')
    expect(noteLines[0]).toContain(`${members.length} member(s) NOT interrupted`)
    expect(outcome.team?.teamServicePresent).toBe(true)
    expect(outcome.team?.teamRunId).toBe('run-1')
    expect(outcome.team?.interruptedMemberSessionIds).toEqual([])
    expect(outcome.team?.drainInitiated).toBe(false)
    expect(outcome.team?.note).toBe('subagents/agents seam not wired')
    expect(channel.interrupts).toHaveLength(0)
    expect(channel.drains).toHaveLength(0)
  })

  it('subagents seam wired but resolves undefined = NOTE + zero fire (guard cascadeTeamMembers `subagents === undefined` NOTE branch)', () => {
    const { guard, logs, channel } = makeGuard({ members, subagentsSurface: 'absent' })
    const outcome = guard.stop(LEAD)
    const noteLines = logs.filter((line) => line.startsWith(TEAM_NOTE_PREFIX))
    expect(noteLines).toHaveLength(1)
    expect(noteLines[0]).toContain('subagents service absent')
    expect(outcome.team?.note).toBe('subagents service absent')
    expect(outcome.team?.drainInitiated).toBe(false)
    expect(channel.interrupts).toHaveLength(0)
    expect(channel.drains).toHaveLength(0)
  })

  it('readSubagents THROWING degrades to the same family NOTE, never throws out of stop() (guard cascadeTeamMembers `deps.readSubagents()` try/catch, MINOR-4)', () => {
    const { guard, logs, channel } = makeGuard({ members, subagentsSurface: 'throws' })
    let outcome: StopContinuationOutcome | undefined
    expect(() => {
      outcome = guard.stop(LEAD)
    }).not.toThrow()
    const noteLines = logs.filter((line) => line.startsWith(TEAM_NOTE_PREFIX))
    expect(noteLines).toHaveLength(1)
    // 具名降级：'subagents lookup failed' 与缺席支的 'service absent' 词汇
    // 级可区分（抛与缺席各有各的 NOTE）。
    expect(noteLines[0]).toContain('subagents lookup failed')
    expect(noteLines[0]).toContain('subagents registry exploded')
    expect(outcome!.team?.teamServicePresent).toBe(true)
    expect(outcome!.team?.interruptedMemberSessionIds).toEqual([])
    expect(outcome!.team?.drainInitiated).toBe(false)
    expect(outcome!.team?.note).toContain('subagents lookup failed')
    expect(channel.interrupts).toHaveLength(0)
    expect(channel.drains).toHaveLength(0)
  })

  it('drainDescendants throwing SYNCHRONOUSLY = NOTE + teamDrain resolves false, stop never throws (guard cascadeTeamMembers step ⑥ sync-throw catch)', async () => {
    const { guard, logs, channel } = makeGuard({ members, drainThrowsSync: true })
    let outcome: StopContinuationOutcome | undefined
    expect(() => {
      outcome = guard.stop(LEAD)
    }).not.toThrow()
    // interrupt 照常开火（坏的是 drain 面，不是 interrupt 面）。
    expect(channel.interrupts).toHaveLength(2)
    expect(channel.drains).toHaveLength(0)
    const noteLines = logs.filter((line) => line.startsWith(TEAM_NOTE_PREFIX))
    expect(noteLines).toHaveLength(1)
    expect(noteLines[0]).toContain('drain could not even be initiated')
    expect(noteLines[0]).toContain('2 interrupted member(s) stay resident')
    expect(outcome!.team?.drainInitiated).toBe(false)
    // 异步出口仍然可 join 且落 false——never-reject 契约对同步抛同样成立。
    await expect(outcome!.team?.teamDrain).resolves.toBe(false)
  })
})

// ── ③ 跨包服务名交叉等值（R-5 同族）+ 查询面在真 store 上的读语义 ──────────

describe('P5-T9 cross-package pin — the two spellings of the service name are ONE name', { timeout: 20_000 }, () => {
  it('omo-hooks consumer constant === omo-team provider constant', () => {
    expect(OMO_TEAM_MEMBER_QUERY_SERVICE).toBe(PROVIDER_SIDE_SERVICE_NAME)
    expect(OMO_TEAM_MEMBER_QUERY_SERVICE).toBe('omoTeamMemberQuery')
  })
})

describe('P5-T9 the read-only query surface over the real state skeleton', { timeout: 20_000 }, () => {
  it('an ACTIVE run answers its addressable members; a non-lead session answers empty', async () => {
    const store: TeamStateStore = makeStore()
    const state = await store.create({
      teamName: 'query-team',
      leadSessionId: LEAD,
      members: [
        { name: 'analyst', seat: 'sisyphus-junior', childId: 'child-analyst' },
        { name: 'builder', seat: 'hephaestus', childId: 'child-builder' },
      ],
    })
    await store.transition(state.teamRunId, 'active')
    const query = createTeamMemberQueryService({ store })
    expect(query.liveMembersOfLead(LEAD).map((row) => row.sessionId)).toEqual(['child-analyst', 'child-builder'])
    expect(query.liveMembersOfLead(LEAD).map((row) => row.memberName)).toEqual(['analyst', 'builder'])
    // 非 lead 会话查无此队——空集，不抛。
    expect(query.liveMembersOfLead('some-other-session')).toEqual([])
  })

  it('teardown retires the lead index: the query goes EMPTY while the tombstone stays readable by run id (the T7 asymmetry)', async () => {
    const store: TeamStateStore = makeStore()
    const state = await store.create({
      teamName: 'retire-team',
      leadSessionId: LEAD,
      members: [{ name: 'analyst', seat: 'sisyphus-junior', childId: 'child-analyst' }],
    })
    await store.transition(state.teamRunId, 'active')
    const query = createTeamMemberQueryService({ store })
    expect(query.liveMembersOfLead(LEAD)).toHaveLength(1)
    // 拆除的账面：deleted + retireRunIndexes（team_delete 执行链的 ⑤⑥ 步）。
    await store.transition(state.teamRunId, 'deleting')
    await store.transition(state.teamRunId, 'deleted')
    store.retireRunIndexes(state.teamRunId)
    // guard 的视角：查无成员（对退场的树不开火）。
    expect(query.liveMembersOfLead(LEAD)).toEqual([])
    // 不对称的另一面：lead 经 tombstone 仍读得到事实行（team_status 的查询面）。
    const tombstone = store.get(state.teamRunId)
    expect(tombstone?.status).toBe('deleted')
    // 成员的参与账同步撤清。
    expect(store.participationOfMember('child-analyst')).toBeUndefined()
  })

  it('a run in a terminal-but-not-deleted state answers empty (failed/orphaned are not continuation-stop objects)', async () => {
    const store: TeamStateStore = makeStore()
    const state = await store.create({
      teamName: 'failed-team',
      leadSessionId: LEAD,
      members: [{ name: 'analyst', seat: 'sisyphus-junior', childId: 'child-analyst' }],
    })
    await store.transition(state.teamRunId, 'failed')
    const query = createTeamMemberQueryService({ store })
    expect(query.liveMembersOfLead(LEAD)).toEqual([])
  })

  it('creating stays in the set — a team stopped mid-spawn still reaches its resident members', async () => {
    const store: TeamStateStore = makeStore()
    const state = await store.create({
      teamName: 'spawning-team',
      leadSessionId: LEAD,
      members: [{ name: 'analyst', seat: 'sisyphus-junior', childId: 'child-analyst' }],
    })
    // status stays 'creating' — no transition.
    const query = createTeamMemberQueryService({ store })
    expect(query.liveMembersOfLead(state.leadSessionId ?? '').map((row) => row.sessionId)).toEqual(['child-analyst'])
  })
})

// ── P6.5-T10-B2 · 停摆级联双形（omo-hooks 侧）──────────────────────────────
// 钉四件事：
//   ① **准入双形**（index.ts `readSubagentsService`）：rc.2 face（interrupt +
//      drainDescendants，**没有** drainContinuableChildren）必须准入——旧的
//      `interrupt && drainContinuableChildren` 判据在这面上整面拒入，级联在
//      真 rc.2 上静默失效，这就是本批要修的洞；两臂皆无 = 仍拒（不猜）。
//   ② **新形级联精确性**：逐成员 interrupt → 逐成员 `dispose()` 恰一次/枚 →
//      整树兜底 `drainDescendants([lead])` 恰一次；`drainContinuableChildren`
//      一臂零调用；`teardownShape='activation'` 随 verdict 报出。
//   ③ **OBS-1（B1 遗留验收条目）**：句柄账缺某人 = 精确覆盖不到 → 具名 GAP
//      NOTE + 兜底照开（无条件的半），零孤儿由 store 面兜住。
//   ④ **legacy 逐字节**：无 activationName 的 roster 走旧臂（上面的既有用例
//      整体就是这条腿的回归网），新臂字段一个都不出现。
describe('P6.5-T10-B2 admission — the rc.2 subagents face must enter', { timeout: 20_000 }, () => {
  const interrupt = () => undefined
  it('interrupt + drainDescendants (rc.2, NO drainContinuableChildren) is admitted', () => {
    const face = { interrupt, drainDescendants: async () => undefined }
    expect(readSubagentsService({ get: () => face } as never)).toBe(face)
  })

  it('interrupt + drainContinuableChildren (0.2.0-only face) is REFUSED; interrupt alone or neither arm is refused', () => {
    // T12b-B1a 准入单形：只有 rc.2 面过闸。legacy-only 面（0.2.0 的
    // drainContinuableChildren）随旧通道删除——不再准入，级联不认它。
    const legacyOnly = { interrupt, drainContinuableChildren: async () => undefined }
    expect(readSubagentsService({ get: () => legacyOnly } as never)).toBeUndefined()
    expect(readSubagentsService({ get: () => ({ interrupt }) } as never)).toBeUndefined()
    expect(readSubagentsService({ get: () => ({ drainDescendants: async () => undefined }) } as never)).toBeUndefined()
    expect(readSubagentsService({ get: () => undefined } as never)).toBeUndefined()
  })
})

interface Rc2Spy {
  interrupts: string[]
  disposeCalls: Map<string, number>
  backstopCalls: unknown[][]
  legacyDrainCalls: number
  disposeFail: Set<string>
  interruptFail: Set<string>
}

function makeRc2Fixture(opts: {
  activationNames?: Record<string, string | undefined>
  handles?: string[]
  queryHandlesMethod?: boolean
  faceDrainDescendants?: boolean
  disposeFail?: string[]
  /** F-1 探针形态：点名会话的 interrupt **抛错**（rc.2 真面会给未在册目标回
   *  `Target session is not controllable …`——这里换成抛，钉"全员 interrupt 失败
   *  + 句柄账非空"这条早退门误判的可达路径）。抛错**不影响记账**：attempt 先入
   *  interrupts，失败桶归 guard。 */
  interruptFail?: string[]
  /** true = 整树兜底 `drainDescendants` 以 reject 落地（join 出口的兜底半）。 */
  backstopFail?: boolean
}): { guard: StopContinuationGuard; spy: Rc2Spy; logs: string[]; leadAgent: unknown } {
  const spy: Rc2Spy = {
    interrupts: [],
    disposeCalls: new Map<string, number>(),
    backstopCalls: [],
    legacyDrainCalls: 0,
    disposeFail: new Set<string>(opts.disposeFail ?? []),
    interruptFail: new Set<string>(opts.interruptFail ?? []),
  }
  const leadAgent = { id: LEAD }
  // 基础行剥掉烘焙的 activationName——本 fixture 的 activationNames 选项是
  // 这条 durable 键的**唯一**写入点（named-skip 负例靠它缺席）。
  const roster = members.map(({ activationName: _omitted, ...rest }) => ({
    ...rest,
    ...(opts.activationNames?.[rest.memberName] !== undefined
      ? { activationName: opts.activationNames[rest.memberName] as string }
      : {}),
  }))
  const handleNames = opts.handles ?? members.map((member) => member.memberName)
  const handles = new Map<string, { childId: string; name: string; dispose(): Promise<void> }>()
  for (const name of handleNames) {
    handles.set(name, {
      childId: `child-${name}`,
      name,
      dispose: async () => {
        spy.disposeCalls.set(name, (spy.disposeCalls.get(name) ?? 0) + 1)
        if (spy.disposeFail.has(name)) throw new Error(`fake: dispose failed for '${name}'`)
      },
    })
  }
  const face: Record<string, unknown> = {
    interrupt: (targetSessionId: string, authority: { kind: string; agent?: unknown }) => {
      if (authority.kind !== 'ancestor') throw new Error('fake: only ancestor modeled')
      spy.interrupts.push(targetSessionId)
      if (spy.interruptFail.has(targetSessionId)) {
        throw new Error(`fake: interrupt refused for '${targetSessionId}' (rc.2 shape: Target session is not controllable by this caller)`)
      }
    },
  }
  // T12b-B1a：face 上不再挂 drainContinuableChildren——legacy 臂已删，
  // spy.legacyDrainCalls 是「它零调用」的哨兵。
  if (opts.faceDrainDescendants !== false) {
    face.drainDescendants = async (parents: readonly unknown[]) => {
      spy.backstopCalls.push([...parents])
      if (opts.backstopFail) throw new Error('fake: whole-tree drain failed (manager exploded)')
    }
  }
  const query: Record<string, unknown> = {
    liveMembersOfLead: (leadSessionId: string) => (leadSessionId === LEAD ? roster : []),
  }
  if (opts.queryHandlesMethod !== false) {
    query.retainedActivationHandles = () => handles
  }
  const logs: string[] = []
  const guard = createStopContinuationGuard({
    readJobs: () => fakeJobs([]).jobs,
    readTeamQuery: () => query as never,
    readSubagents: () => face as never,
    readAgents: () => ({ get: (sessionId: string) => (sessionId === LEAD ? leadAgent : undefined) }),
    log: (line) => logs.push(line),
  })
  return { guard, spy, logs, leadAgent }
}

describe('P6.5-T10-B2 cascadeTeamMembers — the activation arm (0.2.2-rc.2)', { timeout: 20_000 }, () => {
  it('per-member interrupt + dispose×1 per handle + drainDescendants([lead]) exactly once (activation arm only)', async () => {
    const { guard, spy, logs, leadAgent: leadAgent_ref } = makeRc2Fixture({
      activationNames: { analyst: 'analyst', builder: 'builder' },
    })
    const outcome = guard.stop(LEAD)
    expect(outcome.team?.teardownShape).toBe('activation')
    expect(spy.interrupts).toEqual(['child-analyst', 'child-builder'])
    expect(outcome.team?.interruptedMemberSessionIds).toEqual(['child-analyst', 'child-builder'])
    expect(outcome.team?.disposeInitiatedMemberNames).toEqual(['analyst', 'builder'])
    expect(spy.backstopCalls).toHaveLength(1)
    // 兜底入参 = 活体 lead 单例本身（同一引用，不是副本）。
    expect(spy.backstopCalls[0]).toEqual([{ id: LEAD }])
    expect(spy.backstopCalls[0]![0]).toBe(leadAgent_ref)
    expect(spy.legacyDrainCalls).toBe(0)
    expect(outcome.team?.drainInitiated).toBe(true)
    await expect(outcome.team?.teamDrain).resolves.toBe(true)
    expect(logs.filter((line) => line.includes('activation arm:'))).toHaveLength(1)
    expect(logs.filter((line) => line.includes('NOTE'))).toHaveLength(0)
    // join 之后才读异步桶（NOTES-7：同步 verdict 不冒充已落地的事实）。
    await outcome.team?.teamDrain
    expect([...(spy.disposeCalls.entries())]).toEqual([['analyst', 1], ['builder', 1]])
    expect(outcome.team?.disposeFailedMemberNames).toEqual([])
  })

  it('OBS-1: a roster member whose handle never entered the ledger is named in a GAP NOTE and the backstop fires anyway', async () => {
    const { guard, spy, logs } = makeRc2Fixture({
      activationNames: { analyst: 'analyst', builder: 'builder' },
      handles: ['builder'],
    })
    const outcome = guard.stop(LEAD)
    expect(outcome.team?.activationLedgerGapMemberNames).toEqual(['analyst'])
    expect([...spy.disposeCalls.keys()]).toEqual(['builder'])
    expect(spy.backstopCalls).toHaveLength(1)
    const gap = logs.filter((line) => line.includes('activation ledger GAP'))
    expect(gap).toHaveLength(1)
    expect(gap[0]).toContain('analyst')
    await expect(outcome.team?.teamDrain).resolves.toBe(true)
  })

  it('a pre-T10 query face (no retainedActivationHandles) puts EVERY member in the GAP and still fires the backstop once', async () => {
    const { guard, spy, logs } = makeRc2Fixture({
      activationNames: { analyst: 'analyst', builder: 'builder' },
      queryHandlesMethod: false,
    })
    const outcome = guard.stop(LEAD)
    expect(outcome.team?.activationLedgerGapMemberNames).toEqual(['analyst', 'builder'])
    expect(spy.disposeCalls.size).toBe(0)
    expect(spy.backstopCalls).toHaveLength(1)
    expect(logs.filter((line) => line.includes('activation ledger GAP'))).toHaveLength(1)
    await expect(outcome.team?.teamDrain).resolves.toBe(true)
  })

  it('a dispose failure resolves teamDrain false, marks its own FAILED line, and never suppresses the backstop', async () => {
    const { guard, spy, logs } = makeRc2Fixture({
      activationNames: { analyst: 'analyst', builder: 'builder' },
      disposeFail: ['analyst'],
    })
    const outcome = guard.stop(LEAD)
    expect(outcome.team?.disposeInitiatedMemberNames).toEqual(['analyst', 'builder'])
    expect(spy.backstopCalls).toHaveLength(1)
    await expect(outcome.team?.teamDrain).resolves.toBe(false)
    expect(outcome.team?.disposeFailedMemberNames).toEqual(['analyst'])
    expect(logs.filter((line) => line.includes('team dispose FAILED'))).toHaveLength(1)
  })

  it('a child-preset roster on a face WITHOUT drainDescendants interrupts nothing and degrades by name', () => {
    const { guard, spy, logs } = makeRc2Fixture({
      activationNames: { analyst: 'analyst', builder: 'builder' },
      faceDrainDescendants: false,
    })
    const outcome = guard.stop(LEAD)
    expect(spy.interrupts).toHaveLength(0)
    expect(spy.disposeCalls.size).toBe(0)
    expect(spy.backstopCalls).toHaveLength(0)
    expect(outcome.team?.drainInitiated).toBe(false)
    expect(outcome.team?.teardownShape).toBe('activation')
    expect(outcome.team?.note).toContain('drainDescendants arm absent')
    expect(logs.filter((line) => line.includes('no drainDescendants arm'))).toHaveLength(1)
  })

  it('a roster without activationName (the deleted legacy form) is a NAMED EARLY EXIT: zero interrupts, zero drains, no fallback (T12b-B1a DP-2)', async () => {
    const { guard, spy, logs } = makeRc2Fixture({})
    const outcome = guard.stop(LEAD)
    // 无 durable activationName = 非 child-preset 血统；旧拆除臂已删——
    // 具名早退，一发都不开火（响亮跳过 ≠ 静默成功）。
    expect(spy.interrupts).toHaveLength(0)
    expect(spy.legacyDrainCalls).toBe(0)
    expect(spy.backstopCalls).toHaveLength(0)
    expect(spy.disposeCalls.size).toBe(0)
    expect(outcome.team?.teardownShape).toBeUndefined()
    expect(outcome.team?.disposeInitiatedMemberNames).toBeUndefined()
    expect(outcome.team?.drainInitiated).toBe(false)
    expect(outcome.team?.interruptedMemberSessionIds).toEqual([])
    expect(outcome.team?.note).toContain('non-child-preset run not torn down')
    expect(logs.filter((line) => line.includes('legacy drain arm was deleted at T12b'))).toHaveLength(1)
    await Promise.resolve()
  })

  it('provider cross-pin: the published store-backed face exposes the handle ledger and the durable activationName on rows', async () => {
    const store = makeStore()
    const state = await store.create({
      teamName: 'activation-cascade',
      leadSessionId: LEAD,
      members: [{ name: 'analyst', seat: 'sisyphus-junior', childId: 'child-analyst' }],
    })
    await store.transition(state.teamRunId, 'active')
    const query = createTeamMemberQueryService({ store })
    // 未记 activation：legacy 形状的行（无 activationName 键）+ 空句柄账。
    expect(query.liveMembersOfLead(LEAD)).toEqual([{ teamRunId: state.teamRunId, memberName: 'analyst', sessionId: 'child-analyst' }])
    expect(query.retainedActivationHandles(state.teamRunId).size).toBe(0)
    let disposed = 0
    await store.recordActivation(state.teamRunId, 'analyst', {
      childId: 'child-analyst',
      name: 'analyst',
      dispose: async () => {
        disposed += 1
      },
    })
    const rows = query.liveMembersOfLead(LEAD)
    expect(rows[0]).toMatchObject({ activationName: 'analyst' })
    const ledger = query.retainedActivationHandles(state.teamRunId)
    expect([...ledger.keys()]).toEqual(['analyst'])
    await ledger.get('analyst')!.dispose()
    expect(disposed).toBe(1)
    // 只读性：查询面读句柄不销账（退账归 store 的拆除路径）。
    expect(query.retainedActivationHandles(state.teamRunId).size).toBe(1)
    store.forgetActivationHandles(state.teamRunId)
    expect(query.retainedActivationHandles(state.teamRunId).size).toBe(0)
  })
})

// ── P6.5-T10-B2 修复轮 · F-1（双评审 R1-F1 / R2-F1 同判）────────────────────
// 早退门的旧形 `interrupted==0 && gap==0` 在**句柄账非空**时误判"没树可收"：
// dispose 已发起却不 join、`Promise.resolve(同步读的异步桶)` 恒 true、兜底静默
// 跳过、无汇总 marker。修复=门加第三把尺子 `pendingDisposes.length === 0`。
// 本 describe 钉三条：
//   ① 探针形态（R1/R2 指定）：全员 interrupt 抛错 + analyst dispose 抛错
//      ⇒ **teamDrain 必须 false** + 兜底恰一次开火 + 汇总 marker 在场；
//   ② 同门下的正态：全员 interrupt 抛错但 dispose 全成功 ⇒ 兜底照开、出口落
//      true（收摊判据与 interrupt 成败解耦，与 team_delete 臂同构）；
//   ③ 兜底自己 reject 时 join 出口同样落 false + 具名 FAILED marker。
// 契约钉（三支共用）：`disposeInitiated > 0 ⇒ drainInitiated === true`——早退
// 支在句柄账非空时不可达（第三把尺子），异步出口只能出自 join 全部尾巴的
// 合成出口（NOTES-7：true = 驻留已全部释放，不许冒报）。
describe('P6.5-T10-B2 F-1 fix — the activation arm never exits early while disposes are in flight', { timeout: 20_000 }, () => {
  it('every interrupt fails + analyst dispose fails → teamDrain resolves FALSE, the backstop fires once, and the summary marker is present', async () => {
    const { guard, spy, logs } = makeRc2Fixture({
      activationNames: { analyst: 'analyst', builder: 'builder' },
      interruptFail: ['child-analyst', 'child-builder'],
      disposeFail: ['analyst'],
    })
    const outcome = guard.stop(LEAD)
    // 两枚成员都**尝试**过 interrupt（尝试痕迹在 spy 上），成功集为空。
    expect(spy.interrupts).toEqual(['child-analyst', 'child-builder'])
    expect(outcome.team?.interruptedMemberSessionIds).toEqual([])
    expect(outcome.team?.interruptFailedMemberSessionIds).toEqual(['child-analyst', 'child-builder'])
    expect(outcome.team?.teardownShape).toBe('activation')
    // **第三把尺子的正面**：句柄账非空 ⇒ dispose 必发起 ⇒ 早退支不可达 ⇒
    // drainInitiated 必为 true、兜底必开火（旧码在这两处同时撒谎）。
    expect(outcome.team?.disposeInitiatedMemberNames).toEqual(['analyst', 'builder'])
    expect(outcome.team?.drainInitiated).toBe(true)
    expect(spy.backstopCalls).toHaveLength(1)
    expect(spy.backstopCalls[0]).toEqual([{ id: LEAD }])
    expect(spy.legacyDrainCalls).toBe(0)
    // NOTES-7 契约：dispose 稍后失败 ⇒ 异步出口必须落 false，不许恒 true。
    await expect(outcome.team?.teamDrain).resolves.toBe(false)
    // 异步桶只在 join 之后才是完整事实（口径不变）。
    expect(outcome.team?.disposeFailedMemberNames).toEqual(['analyst'])
    // 汇总 marker 补齐（R2-F1 缺口 ③）：这个形态下"兜底开火了/失败了"可 grep。
    const summary = logs.filter((line) => line.includes('activation arm:'))
    expect(summary).toHaveLength(1)
    expect(summary[0]).toContain('interrupted 0 member session(s)')
    expect(summary[0]).toContain('whole-tree backstop initiated')
    expect(summary[0]).toContain('interrupt failed 2')
    expect(summary[0]).toContain('2 precise dispose(s) initiated')
    expect(logs.filter((line) => line.includes('team dispose FAILED'))).toHaveLength(1)
    expect(logs.filter((line) => line.includes('NOTE'))).toHaveLength(0)
  })

  it('every interrupt fails but every dispose succeeds → the backstop still fires once and the joined exit resolves TRUE', async () => {
    const { guard, spy, logs } = makeRc2Fixture({
      activationNames: { analyst: 'analyst', builder: 'builder' },
      interruptFail: ['child-analyst', 'child-builder'],
    })
    const outcome = guard.stop(LEAD)
    // 收摊判据与 interrupt 成败**解耦**：dispose 一发起就开兜底（team_delete
    // 同族：有驻留事实要收就开火）。
    expect(outcome.team?.drainInitiated).toBe(true)
    expect(spy.backstopCalls).toHaveLength(1)
    expect(spy.disposeCalls.size).toBe(2)
    await expect(outcome.team?.teamDrain).resolves.toBe(true)
    expect(outcome.team?.disposeFailedMemberNames).toEqual([])
    const summary = logs.filter((line) => line.includes('activation arm:'))
    expect(summary).toHaveLength(1)
    expect(summary[0]).toContain('dispose failed 0')
    expect(summary[0]).toContain('interrupt failed 2')
  })

  it('the backstop itself rejecting resolves the joined exit FALSE with its own FAILED marker (interrupts failing does not mute it)', async () => {
    const { guard, spy, logs } = makeRc2Fixture({
      activationNames: { analyst: 'analyst', builder: 'builder' },
      interruptFail: ['child-analyst', 'child-builder'],
      backstopFail: true,
    })
    const outcome = guard.stop(LEAD)
    expect(spy.backstopCalls).toHaveLength(1)
    expect(outcome.team?.drainInitiated).toBe(true)
    await expect(outcome.team?.teamDrain).resolves.toBe(false)
    expect(logs.filter((line) => line.includes('team drain FAILED'))).toHaveLength(1)
    expect(logs.filter((line) => line.includes('team dispose FAILED'))).toHaveLength(0)
  })
})
