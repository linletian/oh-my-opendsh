// P7-T4 批3 — Team 消息投递**终态矩阵**（store 面 + 工具面）。
//
// WHY THIS FILE EXISTS. `docs/followup-team-message-delivery.md` 列了八种故障形，
// 但既有回归腿是**按评审轮次**长出来的（T16/T19/T20/T21/T23/T25），矩阵里三格
// 从来没有钉：重启后的在途行、时钟回拨、以及「全部已送达」这一路满载终态文本；
// 而且文档 §5-1 声称的「停滞告警进成功路径」在代码里**并不存在**（只有
// `team_status` 的被动读面）。本文件按 P7-T4 做什么 6 的矩阵逐项落钉，
// 并把告警的代码面补齐（team-message.ts 提交后回读账）。
//
// 投递**合同**（业主已接受：仲裁 2026-12-15 D-A=ACCEPT，裁决 .omo/evidence/p7t4/arbiter/RULING-DELIVERY.md）：
//   ① 同 correlationId 防重（本仓账，非宿主）；② 可能漏投（停滞静默，现已具名）；
//   ③ 跨 id 可能重复。宿主 rc.2 侧无幂等键/无 fencing（真机读数见
//   `.omo/evidence/p7t4/b6/raw/probe-findings.txt`）。
//
// The `.ts` import extensions are load-bearing (Node type-stripping; see
// tsconfig.host.json header).
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'
import { cleanupEphemeralStores, ephemeralConfig, makeStore } from './support/ephemeral-store.ts'
import {
  TeamStateError,
  TeamStateStore,
  TEAM_MESSAGE_RESERVATION_TTL_MS,
} from '../../patches/omo-dsh/omo-team/src/team/team-state.ts'
import {
  TeamMessageError,
  executeTeamSendMessage,
  type TeamLiveAgents,
  type TeamMessageSendChannel,
} from '../../patches/omo-dsh/omo-team/src/tools/team-message.ts'
import type { TeamAgent } from '../../patches/omo-dsh/omo-team/src/tools/team-create.ts'

afterEach(async () => {
  await cleanupEphemeralStores()
})

// ── 与 team-message.test.ts 同形的最小 mock（不共享，避免跨文件耦合）────────
interface MockSendChannel extends TeamMessageSendChannel {
  sends: { targetSessionId: string }[]
}
function makeSendChannel(): MockSendChannel {
  return {
    sends: [],
    async sendMessage(_sender, targetSessionId) {
      this.sends.push({ targetSessionId })
      return `accepted-${this.sends.length}`
    },
  }
}
function makeAgentsRegistry(liveIds: Iterable<string>): TeamLiveAgents {
  const live = new Set(liveIds)
  return {
    get: (sessionId: string) => (live.has(sessionId)
      ? ({ session: { header: { id: sessionId } } } as unknown as TeamAgent)
      : undefined),
  }
}
function makeAgent(sessionId: string): TeamAgent {
  return {
    session: { header: { id: sessionId } },
    ctx: { tools: { register: (definition: unknown) => definition } },
  } as unknown as TeamAgent
}
const execOf = (agent: TeamAgent) => ({ agent, signal: new AbortController().signal })

async function seedTeam(store: TeamStateStore): Promise<{
  teamRunId: string, leadSessionId: string, analystSessionId: string, builderSessionId: string
}> {
  const leadSessionId = 'lead-session-1'
  const analystSessionId = 'child-analyst-1'
  const builderSessionId = 'child-builder-1'
  const state = await store.create({
    teamName: 'delivery-matrix',
    leadSessionId,
    members: [
      { name: 'analyst', seat: 'sisyphus-junior', childId: analystSessionId },
      { name: 'builder', seat: 'hephaestus', childId: builderSessionId },
    ],
  })
  await store.transition(state.teamRunId, 'active')
  await store.setMemberPhase(state.teamRunId, 'analyst', 'running')
  await store.setMemberPhase(state.teamRunId, 'builder', 'running')
  return { teamRunId: state.teamRunId, leadSessionId, analystSessionId, builderSessionId }
}

/** 在途行的直接改写（模拟时间流逝/时钟回拨）——账本落盘形态见 paths.ts。 */
function ledgerPath(store: TeamStateStore, teamRunId: string): string {
  const base = store.config.base_dir
  if (base === undefined) throw new Error('test base_dir must be set (OMO_TEAM_BASE_DIR coverage arm)')
  return join(base, 'runtime', teamRunId, 'omo-team-extensions.json')
}
function rewriteInFlightRows(
  store: TeamStateStore,
  teamRunId: string,
  shift: (row: { id: string, at: number, token: string }) => number,
): void {
  const path = ledgerPath(store, teamRunId)
  const ledger = JSON.parse(readFileSync(path, 'utf8')) as { inFlightMessages: { id: string, at: number, token: string }[] }
  ledger.inFlightMessages = ledger.inFlightMessages.map((row) => ({ ...row, at: shift(row) }))
  writeFileSync(path, `${JSON.stringify(ledger, null, 2)}\n`, 'utf8')
}

async function reserveToken(store: TeamStateStore, teamRunId: string, messageId: string): Promise<string> {
  const result = await store.reserveMessageDelivery(teamRunId, messageId)
  if (result.state !== 'reserved') throw new Error(`expected 'reserved' for ${messageId}, got '${result.state}'`)
  return result.token
}

const CORRID = '11111111-2222-3333-4444-555555555555'

describe('P7-T4 批3 — 消息投递终态矩阵（重启 / 时钟 / 满载 / 停滞告警）', { timeout: 20_000 }, () => {
  it('restart: the in-flight row survives and the delivery right is NOT handed over; only its own token can settle it', async () => {
    // 故障形「重启」的终态：在途行是**持久**的，新进程读到它就是「别人正在投」——
    // 既不重复投（不交出投递权），也不因为换进程而作废；能把这行 settle 的只有
    // 携带**同一枚 token** 的原调用。重启后 token 只存在于已死调用方的栈里 ⇒
    // 该行实践上必然停滞到 TTL，然后进入 quarantine（下一腿钉）。
    const storeA = makeStore()
    const { teamRunId } = await seedTeam(storeA)
    const preRestartToken = await reserveToken(storeA, teamRunId, CORRID)
    // 同一 base_dir 的新 store 实例 = 重启。
    // 「重启」= 同一 base_dir 上的新实例 + rebuildIndexes（boot 的同形）。
    const storeB = new TeamStateStore(storeA.config)
    await storeB.rebuildIndexes()
    expect(await storeB.reserveMessageDelivery(teamRunId, CORRID)).toMatchObject({ state: 'in-flight' })
    expect(await storeB.messageBudget(teamRunId)).toMatchObject({ inFlight: 1, delivered: 0, stalledInFlight: 0 })
    // 新调用拿不到投递权 ⇒ 也没有任何 native 投递被它做掉（防重成立）。
    expect(await storeB.reserveMessageDelivery(teamRunId, CORRID)).toMatchObject({ state: 'in-flight' })
    // 迟到 settle 认 token，不认进程：携带原 token 的调用（哪怕换了 store 实例）
    // 仍能把它清掉/转送达。
    await storeB.rollbackMessageReservation(teamRunId, CORRID, preRestartToken)
    expect(await storeB.messageBudget(teamRunId)).toMatchObject({ inFlight: 0 })
    await expect(storeB.reserveMessageDelivery(teamRunId, CORRID)).resolves.toMatchObject({ state: 'reserved' })
  })

  it('restart + TTL: the row goes STALLED ⇒ quarantined on read, counted in the audit face, never reclaimed', async () => {
    const storeA = makeStore()
    const { teamRunId } = await seedTeam(storeA)
    await reserveToken(storeA, teamRunId, CORRID)
    rewriteInFlightRows(storeA, teamRunId, () => Date.now() - 10 * 60 * 1000)
    const storeB = new TeamStateStore(storeA.config)
    await storeB.rebuildIndexes()
    expect(await storeB.reserveMessageDelivery(teamRunId, CORRID)).toMatchObject({ state: 'quarantined' })
    expect(await storeB.messageBudget(teamRunId)).toMatchObject({ stalledInFlight: 1, inFlight: 1, delivered: 0 })
    // **不自动回收**：再读仍是 quarantined，名额也仍被占着。
    expect(await storeB.reserveMessageDelivery(teamRunId, CORRID)).toMatchObject({ state: 'quarantined' })
    expect(await storeB.messageBudget(teamRunId)).toMatchObject({ stalledInFlight: 1 })
  })

  it('clock rollback (P8): a future-dated row never quarantines and never counts as stalled — the registered wall-clock boundary', async () => {
    // P8 现状钉死（**未**缓解，等业主裁定）：TTL 与 `at` 都用 `Date.now()`。
    // 时钟回拨让在途行「变新」⇒ 请求方永远得到 `in-flight`（继续等），
    // 停滞读面也看不见它（`stalledInFlight=0`）——这就是没有单调时钟的代价。
    const store = makeStore()
    const { teamRunId } = await seedTeam(store)
    await reserveToken(store, teamRunId, CORRID)
    rewriteInFlightRows(store, teamRunId, () => Date.now() + 60 * 60 * 1000)
    expect(await store.reserveMessageDelivery(teamRunId, CORRID)).toMatchObject({ state: 'in-flight' })
    expect(await store.messageBudget(teamRunId)).toMatchObject({ stalledInFlight: 0, inFlight: 1 })
    // 反方向（时钟前跳）= 提前封存：TTL 是**推定**死亡，不是确认死亡。
    rewriteInFlightRows(store, teamRunId, () => Date.now() - TEAM_MESSAGE_RESERVATION_TTL_MS - 1000)
    const verdict = await store.reserveMessageDelivery(teamRunId, CORRID)
    expect(verdict.state).toBe('quarantined')
  })

  it('budget exhausted BY DELIVERED rows is terminal: the text names all-delivered + the only recovery, never TEMPORARY', async () => {
    // 满载三路里的第三路（前两路已有 T23 腿）：名额全被**已送达**占着才是终态。
    const capped = new TeamStateStore({ ...ephemeralConfig(), max_messages_per_run: 1 })
    const { teamRunId } = await seedTeam(capped)
    const token = await reserveToken(capped, teamRunId, CORRID)
    await capped.commitMessageDelivery(teamRunId, CORRID, token)
    const nextId = '22222222-2222-3333-4444-555555555555'
    // 断言**形状**（具名码），不是仅"它抛了"。
    await expect(capped.reserveMessageDelivery(teamRunId, nextId)).rejects.toMatchObject({ code: 'MESSAGE_LEDGER_FULL' })
    const err = await capped.reserveMessageDelivery(teamRunId, nextId).then(
      () => { throw new Error('expected a MESSAGE_LEDGER_FULL rejection — it resolved instead') },
      (e: unknown) => e as Error,
    )
    const message = err.message
    expect(message).toContain('all 1 units are DELIVERED')
    expect(message).toContain('tear this run down (team_delete) and start a new one')
    expect(message).not.toContain('TEMPORARY')
  })

  it('the SUCCESS path carries the named stalled audit warning once any row has stalled (follow-up §5-1 code face)', async () => {
    const store = makeStore()
    const fixture = await seedTeam(store)
    const deps = { subagents: makeSendChannel(), agents: makeAgentsRegistry([fixture.leadSessionId, fixture.analystSessionId, fixture.builderSessionId]), store }
    const lead = makeAgent(fixture.leadSessionId)

    // 干净账：成功投递的 note **不带**告警（不误报）。
    const clean = await executeTeamSendMessage(
      { teamRunId: fixture.teamRunId, to: 'analyst', body: 'clean', correlationId: CORRID }, execOf(lead), deps,
    )
    expect(clean.delivered).toBe(true)
    expect(clean.note).not.toContain('AUDIT WARNING')

    // 制造一条停滞行（另开一枚 id，改到 TTL 之外 ⇒ 它占着名额且 stalled）。
    const stalledToken = await reserveToken(store, fixture.teamRunId, '33333333-2222-3333-4444-555555555555')
    void stalledToken
    rewriteInFlightRows(store, fixture.teamRunId, (row) => (row.id === CORRID ? row.at : Date.now() - 10 * 60 * 1000))

    const logs: string[] = []
    const originalLog = console.log
    console.log = (...args: unknown[]) => { logs.push(args.map(String).join(' ')) }
    let second: Awaited<ReturnType<typeof executeTeamSendMessage>>
    try {
      second = await executeTeamSendMessage(
        { teamRunId: fixture.teamRunId, to: 'builder', body: 'after-stall', correlationId: '44444444-2222-3333-4444-555555555555' },
        execOf(lead), deps,
      )
    } finally {
      console.log = originalLog
    }
    expect(second.delivered).toBe(true)
    // 具名告警进模型可见面（不是只有被动读面）。
    expect(second.note).toContain('AUDIT WARNING')
    expect(second.note).toContain('are STALLED (')
    expect(second.note).toContain('PRESUMES a dead sender, it does not prove one')
    expect(second.note).toContain('NOT auto-reclaimed')
    // 也不伪称送达：它明写「可能落地过」。
    expect(second.note).toContain('MAY or MAY NOT have landed')
    expect(logs.some((l) => l.includes('stalled-audit'))).toBe(true)
    // 告警不改变投递事实：native 调用恰两次，账上 delivered=2。
    expect(deps.subagents.sends).toHaveLength(2)
    expect(await store.messageBudget(fixture.teamRunId)).toMatchObject({ delivered: 2, stalledInFlight: 1 })
  })

  it('P7-T4 批5 F1: a FAILED post-commit audit read degrades to a WARN, never to a failed result', async () => {
    // 已 native 投递且已 commit 的调用**不得**因辅助审计（回读预算）失败而以失败返回——
    // 失败返回会诱使调用方以为可以原 id 重投，那正是要防的重复投递窗口。
    const store = makeStore()
    const fixture = await seedTeam(store)
    const deps = { subagents: makeSendChannel(), agents: makeAgentsRegistry([fixture.leadSessionId, fixture.analystSessionId, fixture.builderSessionId]), store }
    const lead = makeAgent(fixture.leadSessionId)
    // 注入：只让审计读这一支抛错（投递与 commit 都不碰）。
    ;(store as unknown as { messageBudget: () => Promise<unknown> }).messageBudget = () => {
      throw new Error('injected: post-commit budget read failed')
    }
    const warns: string[] = []
    const originalWarn = console.warn
    console.warn = (...args: unknown[]) => { warns.push(args.map(String).join(' ')) }
    let result: Awaited<ReturnType<typeof executeTeamSendMessage>>
    try {
      result = await executeTeamSendMessage(
        { teamRunId: fixture.teamRunId, to: 'analyst', body: 'audit-failed', correlationId: CORRID }, execOf(lead), deps,
      )
    } finally {
      console.warn = originalWarn
    }
    // 主结果仍是成功，note 不带停滞 clause（读不到就不假装有读数）。
    expect(result.delivered).toBe(true)
    expect(result.note).not.toContain('AUDIT WARNING')
    // 具名 warn 在场（审计失败本身可观测，不静默）。
    expect(warns.some((w) => w.includes('stalled-audit') && w.includes('FAILED'))).toBe(true)
    expect(warns.some((w) => w.includes('WAS delivered and stays COMMITTED'))).toBe(true)
    // 投递与账都不受影响：恰一次 native，id 仍进已送达账。
    expect(deps.subagents.sends).toHaveLength(1)
    expect(store.hasDeliveredMessage(fixture.teamRunId, CORRID)).toBe(true)
  })

  it('P7-T4 批5 H2: an FOREIGN token cannot clear a stalled row — rollback is a no-op, budget stays held', async () => {
    // 判据有牙的版本：清行**认 token**。外来 token 的 rollback 既不删行也不还名额
    // （不是"被拒并抛错"，而是具名的**无操作**——这是 P5-T20 MAJOR-2 的形状）；
    // 只有原 owner 的迟到 rollback 真能把停滞行清掉。
    const store = makeStore()
    const { teamRunId } = await seedTeam(store)
    const ownerToken = await reserveToken(store, teamRunId, CORRID)
    rewriteInFlightRows(store, teamRunId, () => Date.now() - 10 * 60 * 1000)
    await store.rollbackMessageReservation(teamRunId, CORRID, 'intruder-token-not-the-owner')
    expect(await store.messageBudget(teamRunId)).toMatchObject({ inFlight: 1, stalledInFlight: 1, delivered: 0 })
    // 名额仍被占：同 id 仍是 quarantined（既没被接管，也没被清空）。
    expect(await store.reserveMessageDelivery(teamRunId, CORRID)).toMatchObject({ state: 'quarantined' })
    // 原 owner 这一支才是设计内的清行（它用行动证明"这次投递失败"）。
    await store.rollbackMessageReservation(teamRunId, CORRID, ownerToken)
    expect(await store.messageBudget(teamRunId)).toMatchObject({ inFlight: 0, stalledInFlight: 0, delivered: 0 })
    await expect(store.reserveMessageDelivery(teamRunId, CORRID)).resolves.toMatchObject({ state: 'reserved' })
    // 注：外来 token 的 commit 仍是**无条件记账**（幂等），但绝不动别人的在途行——
    // 那一支已由 tests/omo-team/team-state.test.ts 的 P5-T20 (MAJOR-2) token 腿钉，此处不重复。
  })

  it('a stalled/quarantined row never becomes a delivery: every refusal stays named (in-flight / quarantined), zero native calls', async () => {
    // 「可能漏投」这一路的可观测面：同一 id 在停滞前后都**不会**被投出去，
    // 且两次都具名（不是静默成功）。
    const store = makeStore()
    const fixture = await seedTeam(store)
    const deps = { subagents: makeSendChannel(), agents: makeAgentsRegistry([fixture.leadSessionId, fixture.analystSessionId, fixture.builderSessionId]), store }
    const lead = makeAgent(fixture.leadSessionId)
    await reserveToken(store, fixture.teamRunId, CORRID)
    const inFlight = await executeTeamSendMessage(
      { teamRunId: fixture.teamRunId, to: 'analyst', body: 'contended', correlationId: CORRID }, execOf(lead), deps,
    )
    expect(inFlight).toMatchObject({ delivered: false, deduplicated: false, inFlight: true, quarantined: false })
    rewriteInFlightRows(store, fixture.teamRunId, () => Date.now() - 10 * 60 * 1000)
    const quarantined = await executeTeamSendMessage(
      { teamRunId: fixture.teamRunId, to: 'analyst', body: 'contended', correlationId: CORRID }, execOf(lead), deps,
    )
    expect(quarantined).toMatchObject({ delivered: false, deduplicated: false, inFlight: false, quarantined: true })
    expect(quarantined.note).toContain('BEST-EFFORT')
    expect(quarantined.note).toContain('did NOT deliver it')
    // 全程零 native 投递 ⇒ 同 id 防重在两种停滞态下都成立。
    expect(deps.subagents.sends).toHaveLength(0)
  })
})
