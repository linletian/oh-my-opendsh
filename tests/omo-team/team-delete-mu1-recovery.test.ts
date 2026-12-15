// P7-T4 / MU-1 — 首次 dispose 失败后的恢复路径（宿主 memoized close transaction，F-7）。
//
// WHY THIS FILE EXISTS AT ALL (the anti-false-green statement).
// The pre-P7-T12b teardown story said: a dispose fault keeps the handle ledger
// open and "re-running team_delete replays dispose (idempotent)". On the real
// host that retry can NEVER succeed: `SubagentManager.dispose` routes through
// `close()`, which MEMOIZES the close transaction
// (`dsh-subagent/src/manager.ts`, published lib anchor `index.js:1878-1888`:
// `if (activation.closing !== undefined) return activation.closing`), and
// `finishDisposal` rethrows at its tail (lib `:2120-2179`). So after ONE failed
// dispose, every later `dispose()` on that handle returns the **same rejected
// promise**. The old unit fixture let `dispose()` succeed on the second call —
// that green was a mock artefact (registered as MU-1 in p65t12b/f3-r2 F1).
//
// Every handle in this file is therefore **host-shaped**: `dispose()` hands back
// the identical memoized promise object, the underlying release runs at most
// once, and — the host fact the recovery rides on — `finishDisposal` deletes
// residency and releases the capacity slot BEFORE it rethrows
// (`finishDisposal` tail: `this.resident.delete(childId)`;
// `activation.releaseSlot()`), which the public survival face
// (`listDescendants` → `activity`) reports as `inactive`.
//
// The `.ts` extension in import paths is load-bearing (Node 24 type-stripping).
import { describe, expect, it } from 'vitest'
import { makeStore } from './support/ephemeral-store.ts'
import {
  executeTeamDelete,
  type TeamDeleteDeps,
  type TeamDeleteResult,
} from '../../patches/omo-dsh/omo-team/src/tools/team-delete.ts'
import type { TeamAgent } from '../../patches/omo-dsh/omo-team/src/tools/team-create.ts'
import type { TeamStateStore } from '../../patches/omo-dsh/omo-team/src/team/team-state.ts'

const LEAD = 'lead-session-1'
const abortSignal = new AbortController().signal

function makeAgent(sessionId: string): TeamAgent {
  return {
    session: { header: { id: sessionId } },
    ctx: { tools: { register: (_def: unknown) => ({}) } },
    inject: (_frame: unknown) => ({}),
  } as unknown as TeamAgent
}

/**
 * 宿主形 activation 句柄（`SubagentActivation.dispose` 的行为面复刻）。
 *
 * `resident` 是宿主存活面的唯一真相源：`listDescendants` 的
 * `activity: sessions.get(id) === undefined ? 'inactive' : 'running'`
 *（dsh-subagent/src/list-children.ts:122）。
 *
 * @param childId - 该 epoch 的会话 id。
 * @param resident - 共享的存活账（本 fixture 的 sessions 面）。
 * @param options.releaseClearsResidency - 宿主两形：
 *   `true`（默认）= 失败发生在 rethrow 之前的任一 boundary（flush/whenIdle/
 *   result），`finishDisposal` 尾段仍会 `resident.delete` + `releaseSlot`，
 *   于是存活面转 `inactive`——这是 MU-1 恢复臂的证据面；
 *   `false` = 失败恰好落在资源释放自身（`handle.dispose()` 抛），会话面
 *   还能看见这枚 child（`running`），此时进程内无公开面可换新句柄。
 */
/** `Promise.withResolvers` 的等价手搭（仓库根 tsconfig target=ES2022 ⇒ 直接写
 * `Promise.withResolvers` 触发 TS2550；宿主 manager.ts 用的正是这套 resolvers
 * 形状，语义不变）。 */
function deferred(): {
  promise: Promise<void>
  resolve: (value: void | PromiseLike<void>) => void
  reject: (reason?: unknown) => void
} {
  let resolve!: (value: void | PromiseLike<void>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function makeHostShapedActivation(
  childId: string,
  memberName: string,
  resident: Map<string, 'running' | 'inactive'>,
  options: { failFirstDispose: boolean; releaseClearsResidency?: boolean },
): {
  childId: string
  name: string
  dispose(): Promise<void>
  /** `dispose()` 的调用次数（重试腿再 await 一次就 +1 —— 恢复路径必须让它停在 1）。 */
  invocations: () => number
  /** 底层 release 的真实尝试次数（宿主 memoize ⇒ 至多 1）。 */
  releaseAttempts: () => number
  /** memoize 证据：首次与末次返回的 promise 身份。 */
  firstPromise: () => Promise<void> | undefined
  lastPromise: () => Promise<void> | undefined
} {
  const state = {
    invocations: 0,
    releaseAttempts: 0,
    closing: undefined as Promise<void> | undefined,
    first: undefined as Promise<void> | undefined,
    last: undefined as Promise<void> | undefined,
    failedOnce: false,
  }
  const release = async (): Promise<void> => {
    state.releaseAttempts += 1
    const failsThisTime = options.failFirstDispose && !state.failedOnce
    // finishDisposal 两形：成功释放与「边界失败但资源释放已过」都落 resident.delete
    //（宿主尾段无条件执行）；只有**资源释放自身抛**那一形才让会话面继续可见。
    if (!(failsThisTime && options.releaseClearsResidency === false)) resident.set(childId, 'inactive')
    if (failsThisTime) {
      state.failedOnce = true
      throw new Error(`host: subagent "${childId}" activation teardown failed: ACTIVATION_TEARDOWN_FAILED (injected first-failure)`)
    }
  }
  // manager.ts close()：memoize + 只 release 一次。
  const close = (): Promise<void> => {
    if (state.closing !== undefined) return state.closing
    const completion = deferred()
    state.closing = completion.promise
    void release().then(completion.resolve, completion.reject)
    return completion.promise
  }
  return {
    childId,
    name: `lead/${memberName}`,
    dispose() {
      state.invocations += 1
      const promise = close()
      state.first ??= promise
      state.last = promise
      return promise
    },
    invocations: () => state.invocations,
    releaseAttempts: () => state.releaseAttempts,
    firstPromise: () => state.first,
    lastPromise: () => state.last,
  }
}

interface FixtureOptions {
  /** 成员名 → 是否首次 dispose 失败。 */
  failFirstDispose?: Record<string, boolean>
  /** 失败形：false = 资源释放自身失败（会话面仍 running）。 */
  releaseClearsResidency?: boolean
  /** 存活面探针本身不健康：'throw' = 遍历抛错（F9g 的 unobservable 形）。 */
  faceMode?: 'live' | 'throw' | 'no-rows'
}

async function makeFixture(
  names: readonly string[] = ['analyst', 'builder'],
  opts: FixtureOptions = {},
): Promise<{
  deps: TeamDeleteDeps
  teamRunId: string
  store: TeamStateStore
  handles: Map<string, ReturnType<typeof makeHostShapedActivation>>
  resident: Map<string, 'running' | 'inactive'>
  drainCalls: number
  interruptCalls: string[]
  /** A1 腿：把某些成员的 interrupt 配成（可撤销的）故障源。 */
  setInterruptFaults: (names: readonly string[]) => void
  /** A1 腿：存活面可在轮间变健康/变不健康（真机的瞬时面故障形）。 */
  setFaceMode: (mode: 'live' | 'throw' | 'no-rows') => void
  leadAgent: TeamAgent
}> {
  const store = makeStore()
  const state = await store.create({
    teamName: 'mu1-recovery',
    leadSessionId: LEAD,
    members: names.map((name) => ({ name, seat: 'sisyphus-junior', childId: `child-${name}` })),
  })
  await store.transition(state.teamRunId, 'active')
  for (const name of names) await store.setMemberPhase(state.teamRunId, name, 'completed')

  const resident = new Map<string, 'running' | 'inactive'>(names.map((name) => [`child-${name}`, 'running' as const]))
  const handles = new Map<string, ReturnType<typeof makeHostShapedActivation>>()
  for (const name of names) {
    const handle = makeHostShapedActivation(`child-${name}`, name, resident, {
      failFirstDispose: opts.failFirstDispose?.[name] === true,
      releaseClearsResidency: opts.releaseClearsResidency,
    })
    handles.set(name, handle)
    await store.recordActivation(state.teamRunId, name, handle)
  }
  const leadAgent = makeAgent(LEAD)
  const counters = { drainCalls: 0, interruptCalls: [] as string[] }
  // A1 腿需要「首轮 interrupt 失败、次轮恢复」的形：可变的瞬时 interrupt 故障。
  let interruptFaultTargets: string[] = []
  let faceMode: 'live' | 'throw' | 'no-rows' = opts.faceMode ?? 'live'
  const subagents = {
    interrupt(targetSessionId: string) {
      if (interruptFaultTargets.includes(targetSessionId)) throw new Error(`mock: interrupt refused for ${targetSessionId}`)
      counters.interruptCalls.push(targetSessionId)
    },
    async drainDescendants() {
      counters.drainCalls += 1
    },
    // 宿主存活面：逐 child 行，activity 由 resident 账现算（list-children.ts:122）。
    async listDescendants() {
      if (faceMode === 'throw') throw new Error('mock: listDescendants failed (catalog unreadable)')
      // A4 重验：成功遍历但**无匹配行** = F9g 契约下的 cold（不是 unobservable）。
      if (faceMode === 'no-rows') return []
      return names.map((name) => ({ kind: 'child', id: `child-${name}`, activity: resident.get(`child-${name}`) ?? 'inactive' }))
    },
    async startActivation() {
      throw new Error('mock: team_delete never starts activations')
    },
  }
  const deps: TeamDeleteDeps = {
    subagents: subagents as unknown as TeamDeleteDeps['subagents'],
    agents: { get: (sessionId: string) => (sessionId === LEAD ? leadAgent : undefined) } as unknown as TeamDeleteDeps['agents'],
    store,
  }
  return {
    deps,
    teamRunId: state.teamRunId,
    store,
    handles,
    resident,
    get drainCalls() { return counters.drainCalls },
    setFaceMode: (mode: 'live' | 'throw' | 'no-rows') => {
      faceMode = mode
    },
    setInterruptFaults: (names: readonly string[]) => {
      interruptFaultTargets = names.map((name) => `child-${name}`)
    },
    get interruptCalls() { return counters.interruptCalls },
    leadAgent,
  }
}

async function rejectionOf(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise
  } catch (err) {
    return err as Error
  }
  throw new Error('expected a rejection, got a resolution')
}

describe('P7-T4 / MU-1 — memoized close transaction and the recovery face (host-shaped fixture)', { timeout: 20_000 }, () => {
  it('PROBE PIN: dispose() returns the SAME rejected promise on every call (host memoization, not our inference)', async () => {
    const resident = new Map<string, 'running' | 'inactive'>([['child-analyst', 'running']])
    const handle = makeHostShapedActivation('child-analyst', 'analyst', resident, { failFirstDispose: true })

    const first = handle.dispose()
    const second = handle.dispose()
    // Promise 身份：宿主 `close()` 的 memoize 直接在公开句柄面上可见。
    expect(second).toBe(first)
    const [firstError, secondError] = await Promise.all([
      rejectionOf(first),
      rejectionOf(second),
    ])
    // 错误身份：同一枚已拒 promise ⇒ 同一个 error 对象。重试拿不回新的结局。
    expect(secondError).toBe(firstError)
    expect(firstError.message).toContain('ACTIVATION_TEARDOWN_FAILED')
    // 底层 release 恰一次；第二次 dispose 在宿主里**没有**重新收摊。
    expect(handle.releaseAttempts()).toBe(1)
    expect(handle.invocations()).toBe(2)
    // 宿主事实：报错之前驻留已释放（finishDisposal 尾段 resident.delete）。
    expect(resident.get('child-analyst')).toBe('inactive')
  })

  it('retry does NOT re-await the memoized transaction: it recovers via the public survival face and finishes teardown', async () => {
    const fixture = await makeFixture(['analyst', 'builder'], { failFirstDispose: { analyst: true } })
    const { deps, teamRunId, store, handles } = fixture

    // 第一次 team_delete：analyst 的首次 dispose 失败 ⇒ 具名 fault、留账、不删账。
    const firstError = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps))
    expect(firstError.message).toContain('dispose: analyst')
    expect(store.get(teamRunId)!.status).toBe('deleting')
    expect(store.retainedActivationHandles(teamRunId).size).toBe(2)
    const analyst = handles.get('analyst')!
    const builder = handles.get('builder')!
    expect(analyst.invocations()).toBe(1)
    expect(analyst.releaseAttempts()).toBe(1)

    // 第二次 team_delete（留账重试）。
    const result = await executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps) as TeamDeleteResult
    expect(result.status).toBe('deleted')
    // **MU-1 的核心钉**：重试腿没有再 await 那笔被 memoize 的事务——
    // 把恢复路径退化回「reuse the same rejected promise」，本钉当场红。
    expect(analyst.invocations()).toBe(1)
    expect(analyst.releaseAttempts()).toBe(1)
    // builder 无故障 ⇒ 逐 activation 精确，各恰一次。
    expect(builder.invocations()).toBe(1)
    expect(builder.releaseAttempts()).toBe(1)
    // 语义保护：恢复走公开存活面，**不是**整树 drain；lead 保持可委派。
    expect(fixture.drainCalls).toBe(0)
    expect(result.note).toContain('NO whole-tree drain')
    expect(result.note).toContain('recovered on retry through the host')
    // 恢复腿在 NOTE 里具名（不静默、不冒报 disposed）。
    expect(result.note).toContain('close transaction already initiated, outcome not success')
    // 账收口：句柄账退空、run 落 deleted、参与索引撤账。
    expect(store.retainedActivationHandles(teamRunId).size).toBe(0)
    expect(store.get(teamRunId)!.status).toBe('deleted')
    expect(store.participationOfMember('child-analyst')).toBeUndefined()
    // 逐 activation 精确性未被破坏：两枚成员各被 interrupt 恰一次（两轮之和）。
    expect(fixture.interruptCalls.filter((id) => id === 'child-analyst')).toHaveLength(2)
  })

  it('a memoized fault whose session is STILL resident is a named fault with executable manual recovery, never a drain and never a claimed retry', async () => {
    // 反形：失败落在资源释放自身 ⇒ 存活面仍报 running（进程内无公开面可换新句柄）。
    const fixture = await makeFixture(['analyst', 'builder'], {
      failFirstDispose: { analyst: true },
      releaseClearsResidency: false,
    })
    const { deps, teamRunId, store, handles } = fixture

    await rejectionOf(executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps))
    const analyst = handles.get('analyst')!
    expect(fixture.resident.get('child-analyst')).toBe('running')

    const round2Logs: string[] = []
    const originalLog = console.log
    console.log = (...args: unknown[]) => { round2Logs.push(args.map(String).join(' ')) }
    let retryError: Error
    try {
      retryError = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps))
    } finally {
      console.log = originalLog
    }
    // A1：首轮 fulfilled 的那枚句柄本轮**只退账**并留一行具名 NOTE（不读面、不记 fault）。
    expect(round2Logs.some((l) => l.includes('A1 close-ledger bookkeeping'))).toBe(true)
    // 具名 + 可执行恢复（具名人工恢复：宿主重启/lead 终态后重跑，冷恢复臂收账）。
    expect(retryError.message).toContain('dispose-retry: analyst')
    expect(retryError.message).toContain('only return the SAME settled promise')
    expect(retryError.message).toContain('NAMED MANUAL RECOVERY (executable order)')
    // A3：人工恢复必须是可执行口径，且**不**无条件承诺零 drain。
    expect(retryError.message).toContain('restart the host and resume the SAME lead session')
    expect(retryError.message).toContain('LEAD_NOT_LIVE')
    expect(retryError.message).toContain('No zero-drain outcome is promised unconditionally')
    expect(retryError.message).not.toContain('the cold-recovery arm closes the ledger with zero drain')
    // 重试腿**没有**重放那笔事务（不宣称重试有效）。
    expect(analyst.invocations()).toBe(1)
    expect(analyst.releaseAttempts()).toBe(1)
    // DRAINING 不是普通故障的默认结果：零整树 drain；账留在 deleting。
    expect(fixture.drainCalls).toBe(0)
    expect(store.get(teamRunId)!.status).toBe('deleting')
    // A1 + D1：另一枚句柄首轮已 fulfilled ⇒ 本轮**只逻辑跳过**，句柄与 fulfilled
    // 结局都留在账上（物理 retire 会让下一轮把它当 GAP 重吞）。
    expect(store.retainedActivationHandles(teamRunId).size).toBe(2)
    expect(store.retainedActivationHandles(teamRunId).has('builder')).toBe(true)
    expect(store.activationCloseOutcome(teamRunId, 'builder')).toBe('fulfilled')
    expect(fixture.handles.get('builder')!.invocations()).toBe(1)

    // 第三轮：宿主重启后的冷恢复臂（存活面已无 running 行）在无 dispose 的情况下收账。
    fixture.resident.set('child-analyst', 'inactive')
    const cold = await executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps) as TeamDeleteResult
    expect(cold.status).toBe('deleted')
    // 混合形如实分账：analyst = 本进程公开面恢复；builder = A1 已退账后成为冷成员
    // （durable activationName + 无句柄 + 无 running 行）⇒ 走冷恢复措辞，两者都在返回面。
    expect(cold.note).toContain('recovered on retry through the host')
    // D1：builder 仍是 retained 句柄（fulfilled 结局在册）⇒ 它**不是**冷恢复 GAP
    // 候选，而是被逻辑跳过；账上因此不再有冷恢复成员，只有公开面恢复那一名。
    expect(cold.note).toContain('ALREADY completed successfully in an earlier round')
    expect(cold.note).not.toContain('cold-recovery: member sessions (builder)')
    expect(analyst.invocations()).toBe(1)
    expect(fixture.drainCalls).toBe(0)
    expect(store.retainedActivationHandles(teamRunId).size).toBe(0)
  })

  it('P7-T4 批2 (发现② 钉) the recovery arm NEVER widens the DRAINING face, even when the liveness face read itself fails', async () => {
    // 批1 真机发现：冷 resume 之后插件作用域的 listDescendants 会报
    // SUBAGENT_CONTROL_SESSION_STORE_UNAVAILABLE（raw/probe-findings.txt
    // faceReads[tag=after-B]）。既有 F9g 把「面读不出」判成 unobservable ⇒
    // GAP ⇒ 整树 drain；本腿钉住**新恢复臂不沿那条尺子走**：句柄在册 + 关闭事务
    // 已发起 + 面读失败 ⇒ 只具名 fault、留账、零整树 drain（恢复臂不得把普通
    // dispose 故障升级成 DRAINING）。
    const fixture = await makeFixture(['analyst', 'builder'], {
      failFirstDispose: { analyst: true },
      faceMode: 'throw',
    })
    const { deps, teamRunId, store } = fixture
    const first = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps))
    expect(first.message).toContain('dispose: analyst')

    const second = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps))
    // 具名、可执行的恢复面（不是 drain，也不是重放那笔被 memoize 的事务）。
    expect(second.message).toContain('dispose-retry: analyst')
    expect(second.message).toContain('only return the SAME settled promise')
    // 互斥钉：恢复臂一条 drain 都不开。
    expect(fixture.drainCalls).toBe(0)
    // 句柄账与 close-attempt 账都留着（DRAINING 不是结果，账也不收）。
    // A1 + D1：另一枚句柄首轮已 fulfilled ⇒ 本轮**只逻辑跳过**，句柄与 fulfilled
    // 结局都留在账上（物理 retire 会让下一轮把它当 GAP 重吞）。
    expect(store.retainedActivationHandles(teamRunId).size).toBe(2)
    expect(store.retainedActivationHandles(teamRunId).has('builder')).toBe(true)
    expect(store.activationCloseOutcome(teamRunId, 'builder')).toBe('fulfilled')
    expect(fixture.handles.get('builder')!.invocations()).toBe(1)
    expect(store.activationCloseAttempted(teamRunId, 'analyst')).toBe(true)
    // builder 未被二次 re-await：恢复臂只处置那笔已发起的事务，不触碰健康句柄。
    expect(fixture.handles.get('builder')!.invocations()).toBe(1)
  })

  it('P7-T4 批2 互斥钉 GAP 臂独占整树 drain；恢复臂在同一轮里不额外开 drain', async () => {
    // 两臂同时在场、尺子不同、出口不同（P7-T4 第 4 条要求钉死的互斥）：
    //   builder = durable activationName + 句柄账从未入账（OBS-1 违约形）且
    //             存活面仍 running ⇒ 真 GAP ⇒ 整树兜底**每轮恰好一次**；
    //   analyst = 句柄在册、关闭事务已发起、释放本身失败 ⇒ 仍 resident ⇒ 具名
    //             `dispose-retry` fault，恢复臂自己**一条 drain 都不开**。
    // 计数读法：drain 从 1 → 2 只因为 GAP 每轮重算重开（既有 F9g 语义），
    // 恢复臂的增量恒为 0；把恢复臂退化/删掉，这一列不会变。
    const fixture = await makeFixture(['analyst', 'builder'], {
      failFirstDispose: { analyst: true },
      releaseClearsResidency: false,
    })
    const { deps, teamRunId, store } = fixture
    // GAP 构造（兜底开火的唯一合法入口）：句柄账撤净，只把 analyst 补回 ——
    // builder 因此账实不符（activationName durable + 无句柄 + 存活面 running）。
    store.forgetActivationHandles(teamRunId)
    await store.recordActivation(teamRunId, 'analyst', fixture.handles.get('analyst')!)

    const logs: string[] = []
    const originalLog = console.log
    console.log = (...args: unknown[]) => { logs.push(args.map(String).join(' ')) }
    let firstError: Error
    let secondError: Error
    try {
      firstError = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps))
      const afterFirst = fixture.drainCalls
      secondError = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps))
      // GAP 臂：每轮一次兜底并留具名行（analyst 有句柄，永不进 GAP 候选）。
      expect(afterFirst).toBe(1)
      expect(fixture.drainCalls).toBe(2)
      expect(logs.filter((line) => line.includes('activation ledger GAP')).length).toBe(2)
      // 恢复臂：第二轮起只具名 fault，不给 drain 计数加一票。
      expect(firstError.message).toContain('dispose: analyst')
      expect(firstError.message).not.toContain('dispose-retry')
      expect(secondError.message).toContain('dispose-retry: analyst')
      expect(secondError.message).toContain('only return the SAME settled promise')
      expect(secondError.message).toContain('NAMED MANUAL RECOVERY (executable order)')
    } finally {
      console.log = originalLog
    }
    // 恢复臂没有把健康句柄二次 re-await，也没有把账收掉（DRAINING 不是结果）。
    // 本形的账上**只有 analyst**：builder 是「从未入账且无句柄」的真 GAP 反例，
    // 没有 fulfilled 兄弟句柄可留守 ⇒ 真 GAP 每轮照常开火，未被 A1/D1 臂削弱。
    expect(fixture.handles.get('analyst')!.invocations()).toBe(1)
    expect(store.retainedActivationHandles(teamRunId).size).toBe(1)
    expect(store.retainedActivationHandles(teamRunId).has('builder')).toBe(false)
    expect(store.activationCloseAttempted(teamRunId, 'analyst')).toBe(true)
    expect(store.activationCloseAttempted(teamRunId, 'analyst')).toBe(true)
    expect(store.get(teamRunId)!.status).toBe('deleting')
  })

  it('A4 re-verification: both cold NOTE shapes are stated faithfully (inactive row vs successful enumeration with NO matching row), never "reports NOT resident"', async () => {
    // (a) 同 id 行在场、stamp 为 inactive（append-only catalog 的历史行形）
    const withRow = await makeFixture(['analyst'], { failFirstDispose: { analyst: true } })
    await rejectionOf(executeTeamDelete({ teamRunId: withRow.teamRunId }, { agent: withRow.leadAgent, signal: abortSignal }, withRow.deps))
    const rowLogs: string[] = []
    const originalLog = console.log
    console.log = (...args: unknown[]) => { rowLogs.push(args.map(String).join(' ')) }
    let rowResult: TeamDeleteResult
    try {
      rowResult = await executeTeamDelete({ teamRunId: withRow.teamRunId }, { agent: withRow.leadAgent, signal: abortSignal }, withRow.deps) as TeamDeleteResult
    } finally {
      console.log = originalLog
    }
    expect(rowResult.status).toBe('deleted')
    expect(rowLogs.some((l) => l.includes("stamped activity='inactive'"))).toBe(true)
    expect(rowLogs.some((l) => l.includes('reports that session NOT resident'))).toBe(false)

    // (b) 整面遍历成功 + 该 id **无任何行** ⇒ 同样 cold（F9g 契约），措辞必须按无行分述
    const noRow = await makeFixture(['analyst'], { failFirstDispose: { analyst: true } })
    await rejectionOf(executeTeamDelete({ teamRunId: noRow.teamRunId }, { agent: noRow.leadAgent, signal: abortSignal }, noRow.deps))
    noRow.setFaceMode('no-rows')
    const noRowLogs: string[] = []
    console.log = (...args: unknown[]) => { noRowLogs.push(args.map(String).join(' ')) }
    let noRowResult: TeamDeleteResult
    try {
      noRowResult = await executeTeamDelete({ teamRunId: noRow.teamRunId }, { agent: noRow.leadAgent, signal: abortSignal }, noRow.deps) as TeamDeleteResult
    } finally {
      console.log = originalLog
    }
    expect(noRowResult.status).toBe('deleted')
    expect(noRowLogs.some((l) => l.includes('returned NO child row for this session id'))).toBe(true)
    expect(noRowLogs.some((l) => l.includes('activation ledger GAP'))).toBe(false)
    expect(noRow.drainCalls).toBe(0)
    expect(noRow.handles.get('analyst')!.invocations()).toBe(1)
  })

  it('A1: a FULFILLED close transaction skips logically on the next retry, forgotten only when the run closes fault-free (no dispose-retry, never stuck in deleting)', async () => {
    // 仲裁 A1：close 账只记发起不记结局时，首轮**成功** dispose 的句柄会在次轮
    // 被谎报成「已拒事务」，面读失败时更会把已收口的成员永久卡在 `deleting`。
    const fixture = await makeFixture(['analyst', 'builder'])
    const { deps, teamRunId, store } = fixture
    // 首轮：两枚句柄都 dispose 成功（结局=fulfilled），但 interrupt 故障让账不收口。
    fixture.setInterruptFaults(['builder'])
    const first = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps))
    expect(first.message).toContain('interrupt refused for child-builder')
    expect(store.get(teamRunId)!.status).toBe('deleting')
    expect(store.retainedActivationHandles(teamRunId).size).toBe(2)
    expect(store.activationCloseOutcome(teamRunId, 'analyst')).toBe('fulfilled')
    expect(store.activationCloseOutcome(teamRunId, 'builder')).toBe('fulfilled')

    // 次轮：interrupt 恢复 + **存活面读失败**（真机发现② 的瞬时形）。
    fixture.setInterruptFaults([])
    fixture.setFaceMode('throw')
    const logs: string[] = []
    const originalLog = console.log
    console.log = (...args: unknown[]) => { logs.push(args.map(String).join(' ')) }
    let second: TeamDeleteResult
    try {
      second = await executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps) as TeamDeleteResult
    } finally {
      console.log = originalLog
    }
    expect(second.status).toBe('deleted')
    // 无 dispose-retry 文案（它们不是被拒事务），且账收口。
    expect(second.note).not.toContain('dispose-retry')
    expect(second.note).toContain('ALREADY completed successfully in an earlier round')
    expect(logs.filter((l) => l.includes('A1 close-ledger bookkeeping')).length).toBe(2)
    // 面读失败**没有**把已收口的成员拖进 GAP/drain。
    expect(fixture.drainCalls).toBe(0)
    expect(logs.some((l) => l.includes('activation ledger GAP'))).toBe(false)
    // 仅 fulfilled 跳过、无其它 fault 的轮次 = 合法收口正例：两枚句柄各只 dispose
    // 过一次（未重放），整 run 无 fault 门 forgetActivationHandles **统一**清两本账。
    expect(fixture.handles.get('analyst')!.invocations()).toBe(1)
    expect(fixture.handles.get('builder')!.invocations()).toBe(1)
    expect(store.retainedActivationHandles(teamRunId).size).toBe(0)
    expect(store.activationCloseAttempted(teamRunId, 'analyst')).toBe(false)
    expect(store.activationCloseAttempted(teamRunId, 'builder')).toBe(false)
    expect(store.activationCloseOutcome(teamRunId, 'analyst')).toBeUndefined()
    expect(store.activationCloseOutcome(teamRunId, 'builder')).toBeUndefined()
  })

  it('A1 mixed shape: only the REJECTED transaction keeps a dispose-retry fault; the fulfilled sibling is skipped logically and costs no drain', async () => {
    const fixture = await makeFixture(['analyst', 'builder'], { failFirstDispose: { analyst: true } })
    const { deps, teamRunId, store } = fixture
    await rejectionOf(executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps))
    expect(store.activationCloseOutcome(teamRunId, 'analyst')).toBe('rejected')
    expect(store.activationCloseOutcome(teamRunId, 'builder')).toBe('fulfilled')

    fixture.setFaceMode('throw')
    const logs: string[] = []
    const originalLog = console.log
    console.log = (...args: unknown[]) => { logs.push(args.map(String).join(' ')) }
    let retryError: Error
    try {
      retryError = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps))
    } finally {
      console.log = originalLog
    }
    // 只有确证被拒的那枚保留 dispose-retry 断言；fulfilled 的兄弟句柄被逻辑跳过，
    // 句柄与结局都留在账上（D1）。
    expect(retryError.message).toContain('dispose-retry: analyst')
    expect(retryError.message).toContain('recorded outcome is REJECTED')
    expect(retryError.message).not.toContain('dispose-retry: builder')
    expect(logs.some((l) => l.includes('A1 close-ledger bookkeeping') && l.includes("'builder'"))).toBe(true)
    expect(logs.some((l) => l.includes('activation ledger GAP'))).toBe(false)
    expect(fixture.drainCalls).toBe(0)
    expect(store.retainedActivationHandles(teamRunId).size).toBe(2)
    expect(store.retainedActivationHandles(teamRunId).has('builder')).toBe(true)
    expect(store.activationCloseOutcome(teamRunId, 'builder')).toBe('fulfilled')
    expect(fixture.handles.get('builder')!.invocations()).toBe(1)
    expect(fixture.handles.get('analyst')!.invocations()).toBe(1)
  })

  it('D1 cross-round pin: persistent rejected + two consecutive face-read failures keep drain at 0, preserve the fulfilled outcome and never make that member a GAP candidate; the run closes only when the face proves cold', async () => {
    // 仲裁 D1 的反证场景（探针 r1-review/probe-a1-later-round 的镜像）：analyst 的
    // close 事务持续 rejected、builder 持续 fulfilled、存活面**连续两轮**读失败。
    // 旧形（fulfilled 即物理 retire）在 R3 会把 builder 重新纳入 GAP 候选并开整树
    // drain；修复后 builder 始终是 retained 句柄 ⇒ 不造 GAP、drain 恒 0、结局不丢。
    const fixture = await makeFixture(['analyst', 'builder'], { failFirstDispose: { analyst: true } })
    const { deps, teamRunId, store } = fixture
    await rejectionOf(executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps))
    expect(store.activationCloseOutcome(teamRunId, 'analyst')).toBe('rejected')
    expect(store.activationCloseOutcome(teamRunId, 'builder')).toBe('fulfilled')

    fixture.setFaceMode('throw')
    for (const round of [2, 3]) {
      void round
      const logs: string[] = []
      const originalLog = console.log
      console.log = (...args: unknown[]) => { logs.push(args.map(String).join(' ')) }
      let err: Error
      try {
        err = await rejectionOf(executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps))
      } finally {
        console.log = originalLog
      }
      expect(err.message).toContain('dispose-retry: analyst')
      expect(err.message).not.toContain('dispose-retry: builder')
      // fulfilled 成员既不被谎报成 fault，也不进 GAP 候选 ⇒ 零整树 drain。
      expect(logs.some((l) => l.includes('A1 close-ledger bookkeeping') && l.includes("'builder'"))).toBe(true)
      expect(logs.some((l) => l.includes('activation ledger GAP'))).toBe(false)
      expect(fixture.drainCalls).toBe(0)
      // D1 的核心事实：**结局账不得被抹掉**（一旦被抹，下一轮的 GAP 判据就会
      // 把这名已收账成员重新纳入并开整树 drain ⇒ 上面两条 GAP/drain 钉随后也会红）。
      expect(store.activationCloseOutcome(teamRunId, 'analyst')).toBe('rejected')
      expect(store.activationCloseOutcome(teamRunId, 'builder')).toBe('fulfilled')
      // 两枚句柄各只 dispose 过一次（从不重放）。
      expect(fixture.handles.get('analyst')!.invocations()).toBe(1)
      expect(fixture.handles.get('builder')!.invocations()).toBe(1)
      expect(store.get(teamRunId)!.status).toBe('deleting')
    }
    // 有 fault ⇒ 账不收口：句柄与结局都还在（卡 deleting 的语义维持）。
    expect(store.retainedActivationHandles(teamRunId).size).toBe(2)
    expect(store.retainedActivationHandles(teamRunId).has('builder')).toBe(true)

    // 面恢复可观测且证明 analyst 已 cold ⇒ 恢复臂收账 + fulfilled 跳过，整 run 无
    // fault ⇒ 统一 forgetActivationHandles 收口（句柄账与结局账一起清空），总 drain 仍 0。
    fixture.setFaceMode('live')
    const closing = await executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps) as TeamDeleteResult
    expect(closing.status).toBe('deleted')
    expect(closing.note).toContain('recovered on retry through the host')
    expect(closing.note).toContain('ALREADY completed successfully in an earlier round')
    expect(fixture.drainCalls).toBe(0)
    expect(store.retainedActivationHandles(teamRunId).size).toBe(0)
    expect(store.activationCloseAttempted(teamRunId, 'analyst')).toBe(false)
    expect(store.activationCloseAttempted(teamRunId, 'builder')).toBe(false)
    expect(store.activationCloseOutcome(teamRunId, 'analyst')).toBeUndefined()
    expect(store.activationCloseOutcome(teamRunId, 'builder')).toBeUndefined()
    // 真 GAP 反例（从未入账且无句柄 ⇒ 兜底开火）由同文件另一腿守着，本臂不削弱它。
    expect(fixture.handles.get('analyst')!.invocations()).toBe(1)
  })

  it('A2: no teardown error face promises dispose replay — first dispose fault, memoized retry and pure interrupt fault all use the MU-1 recovery wording', async () => {
    const stale = 'interrupts and dispose are idempotent'
    // (a) 首轮 dispose fault
    const fixture = await makeFixture(['analyst', 'builder'], { failFirstDispose: { analyst: true } })
    const first = await rejectionOf(executeTeamDelete({ teamRunId: fixture.teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, fixture.deps))
    expect(first.message).toContain('dispose: analyst')
    expect(first.message).not.toContain(stale)
    expect(first.message).toContain('close transaction is NOT replayed')
    expect(first.message).toContain('recorded close outcome')
    // (b) memoized retry（次轮；另配一枚「释放本身失败」的形，保证次轮仍见 resident）
    const poisoned = await makeFixture(['analyst', 'builder'], { failFirstDispose: { analyst: true }, releaseClearsResidency: false })
    await rejectionOf(executeTeamDelete({ teamRunId: poisoned.teamRunId }, { agent: poisoned.leadAgent, signal: abortSignal }, poisoned.deps))
    const retry = await rejectionOf(executeTeamDelete({ teamRunId: poisoned.teamRunId }, { agent: poisoned.leadAgent, signal: abortSignal }, poisoned.deps))
    expect(retry.message).toContain('dispose-retry: analyst')
    expect(retry.message).not.toContain(stale)
    expect(poisoned.handles.get('analyst')!.invocations()).toBe(1)
    // (c) 纯 interrupt fault（dispose 全成功）
    const clean = await makeFixture(['analyst', 'builder'])
    clean.setInterruptFaults(['builder'])
    const interruptOnly = await rejectionOf(executeTeamDelete({ teamRunId: clean.teamRunId }, { agent: clean.leadAgent, signal: abortSignal }, clean.deps))
    expect(interruptOnly.message).toContain('interrupt refused for child-builder')
    expect(interruptOnly.message).not.toContain(stale)
    expect(interruptOnly.message).toContain('close transaction is NOT replayed')
  })

  it('P7-T4 批3 一致性钉：消息投递账（在途/停滞）不改变拆除形状，拆除也不吞消息行', async () => {
    // 与 close 账/GAP 臂的**互不干扰**：消息面有自己的在途/停滞账（team-state），
    // 拆除环有自己的 close 账；两者必须各走各的门——否则一条挂了的消息会把
    // 精确 dispose 推成整树 drain（或反过来，拆除把停滞行悄悄清掉）。
    const fixture = await makeFixture(['analyst', 'builder'], { failFirstDispose: { analyst: true } })
    const { deps, teamRunId, store } = fixture
    const messageId = '11111111-2222-3333-4444-555555555555'
    const reserve = await store.reserveMessageDelivery(teamRunId, messageId)
    expect(reserve.state).toBe('reserved')

    await rejectionOf(executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps))
    expect(store.get(teamRunId)!.status).toBe('deleting')
    expect(store.activationCloseOutcome(teamRunId, 'analyst')).toBe('rejected')
    expect(await store.messageBudget(teamRunId)).toMatchObject({ inFlight: 1, delivered: 0 })

    const closed = await executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps) as TeamDeleteResult
    expect(closed.status).toBe('deleted')
    // 拆除形状不因消息账改变：绝不整树 drain，句柄各 dispose 恰一次。
    expect(fixture.drainCalls).toBe(0)
    expect(fixture.handles.get('analyst')!.invocations()).toBe(1)
    expect(fixture.handles.get('builder')!.invocations()).toBe(1)
    // close 账清空，但**消息账不被拆除吞掉**：在途行仍在原地（它只能由原 owner
    // 的迟到 settle 或 run 目录的清除处理，拆除环无权回收）。
    expect(store.retainedActivationHandles(teamRunId).size).toBe(0)
    expect(await store.messageBudget(teamRunId)).toMatchObject({ inFlight: 1, delivered: 0, stalledInFlight: 0 })
  })

  it('close-attempt accounting is process-local: boot rebuild forgets it (no ghost memoized handles across epochs)', async () => {
    const fixture = await makeFixture(['analyst'], { failFirstDispose: { analyst: true } })
    const { deps, teamRunId, store } = fixture
    await rejectionOf(executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps))
    expect(store.activationCloseAttempted(teamRunId, 'analyst')).toBe(true)

    await store.rebuildIndexes()
    // 新进程 = 新句柄账（空），close-attempt 同生命周期清空 ⇒ 新的 epoch 才允许
    // 第一次 dispose；旧的鬼账不得残留。
    expect(store.retainedActivationHandles(teamRunId).size).toBe(0)
    expect(store.activationCloseAttempted(teamRunId, 'analyst')).toBe(false)
    // 跨 boot 的重删走冷恢复臂：无 dispose、无 drain、账收口。
    const cold = await executeTeamDelete({ teamRunId }, { agent: fixture.leadAgent, signal: abortSignal }, deps) as TeamDeleteResult
    expect(cold.status).toBe('deleted')
    expect(fixture.drainCalls).toBe(0)
    expect(store.activationCloseAttempted(teamRunId, 'analyst')).toBe(false)
  })
})
