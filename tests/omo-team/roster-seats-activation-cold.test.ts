// P6.5-T10-B3 — 新形席位核对（roster-seats 的第三张对账面）+ Q-17 冷恢复 /
// 跨重启 name 重用（DUPLICATE_AGENT_NAME 永久占位）+ Q-4 冷恢复身份字段一致可读。
//
// WHY THIS FILE EXISTS (B3 收口, two gaps B1 left open by design):
//   1. B1 wrote the child-preset seat table (`TEAM_ROSTER_SEAT_ACTIVATIONS` +
//      `resolveTeamSeatActivation`) and its header names the cross-check
//      ("引用等值由 tests 钉死"), but `roster-seats.test.ts` never grew the
//      activation legs — so the {agentPreset, agentOptions} rows had NO second
//      read point. The pin here is the ONE-WAY SYNC check against the FACT
//      SOURCE: `agentPreset === ROSTER row.presetId` (roster.ts:169/:294),
//      plus the structural absence of `persona`/`toolFilter` on the new-form
//      row (T10-B1 ruling ⑤: persona lives on the child preset, deny is
//      replaced by structural absence of the delegation tools).
//   2. Q-17 (plan §"冷恢复"): the rc.2 catalog name is a PERMANENT placeholder
//      (Q-5 measured, single parent lifetime). B1 pinned DUPLICATE_AGENT_NAME
//      INSIDE one process; the cross-restart leg was left open ("跨重启 name
//      重用须红"). At unit level a restart is honest and cheap: a DURABLE
//      catalog map shared by two simulated processes (fresh channel + fresh
//      TeamStateStore over the SAME base_dir), while the cold read (Q-4)
//      proves the identity fields survive the restart identically.
//      The real-machine leg belongs to B5.
//
// The `.ts` extension in import specifiers is load-bearing (Node 24 stripping).
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { ROSTER, type RosterEntry } from '../../patches/omo-dsh/omo-agents/src/roster.ts'
import { buildTeamModeConfig } from '../../patches/omo-dsh/omo-team/src/team/team-config.ts'
import {
  OMO_TEAM_LEDGER_FILE,
  TeamStateStore,
} from '../../patches/omo-dsh/omo-team/src/team/team-state.ts'
import {
  TEAM_ROSTER_SEAT_ACTIVATIONS,
  resolveTeamSeatActivation,
} from '../../patches/omo-dsh/omo-team/src/team/roster-seats.ts'
import {
  executeTeamCreate,
  type TeamActivationSpec,
  type TeamAgent,
  type TeamContinuableChannel,
} from '../../patches/omo-dsh/omo-team/src/tools/team-create.ts'

const presetShape = () => ({ shape: 'child-preset', source: 'explicit' }) as const

function rosterRow(id: string): RosterEntry {
  const row = ROSTER.find((entry) => entry.id === id)
  if (row === undefined) throw new Error(`roster.ts has no row '${id}' — the seat moved, reconcile this test`)
  return row
}

function makeLeadAgent(sessionId = 'lead-session-b3') {
  const raw = {
    session: { header: { id: sessionId } },
    ctx: { tools: { register: (definition: unknown) => definition } },
    inject: () => {},
  }
  return raw as unknown as TeamAgent
}

const SPEC_ONE_ANALYST = {
  name: 'b3-cold-team',
  members: [{ name: 'structure-analyst', category: 'quick', prompt: 'Map the module graph.' }],
}

/**
 * DURABLE catalog (rc.2 truth): a registered leaf name is occupied FOREVER —
 * it survives a process restart because the map lives outside the channel.
 * A restart hands the SAME map to a brand-new channel; a reused name THROWS
 * with the rc.2 token verbatim.
 */
interface DurableCatalog {
  occupied: Map<string, string>
}

function makeDurableCatalog(): DurableCatalog {
  return { occupied: new Map<string, string>() }
}

interface RestartChannel extends TeamContinuableChannel {
  specs: TeamActivationSpec[]
  disposeCalls: Map<string, number>
  interrupts: Array<{ targetSessionId: string, authorityKind: string }>
  drains: number
}

function makeRestartChannel(catalog: DurableCatalog, namePrefix = 'lead/'): RestartChannel {
  const channel: RestartChannel = {
    specs: [],
    disposeCalls: new Map<string, number>(),
    interrupts: [],
    drains: 0,
    async startActivation(spec) {
      channel.specs.push(spec)
      // rc.2 catalog semantics: the placeholder is PERMANENT, so occupancy is
      // read from the durable map, never from this channel's own memory.
      if (catalog.occupied.has(spec.name)) {
        throw new Error(`DUPLICATE_AGENT_NAME: name '${spec.name}' already registered`)
      }
      catalog.occupied.set(spec.name, spec.childId ?? 'host-allocated')
      const handle = {
        childId: spec.childId ?? 'host-allocated',
        name: `${namePrefix}${spec.name}`,
        messageId: 'msg-cold-1',
        result: Promise.resolve({ output: [], stopReason: 'completed' as const }),
        async dispose() {
          channel.disposeCalls.set(spec.name, (channel.disposeCalls.get(spec.name) ?? 0) + 1)
        },
      }
      return handle
    },
    interrupt(targetSessionId: string, authority: { kind: string }) {
      channel.interrupts.push({ targetSessionId, authorityKind: authority.kind })
    },
    async drainDescendants() {
      channel.drains += 1
    },
  }
  return channel
}

/** Walk a runtime tree and read the two durable files B3 cares about. */
function readDurableFiles(baseDir: string): { stateRaw: string | null, ledgerRaw: string | null } {
  let stateRaw: string | null = null
  let ledgerRaw: string | null = null
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name)
      if (statSync(p).isDirectory()) { walk(p); continue }
      if (name === 'state.json' && stateRaw === null) stateRaw = readFileSync(p, 'utf8')
      if (name === OMO_TEAM_LEDGER_FILE) ledgerRaw = readFileSync(p, 'utf8')
    }
  }
  walk(baseDir)
  return { stateRaw, ledgerRaw }
}

// CI-TIMEOUT-MARGIN (CITO-1): these suites await REAL async dispatch (settle /
// claim / release / cold-resume). On the CI runner the same test that runs in
// hundreds of ms locally stalled past the 5000ms vitest default (push run
// 48305942456 gate 2: 10 red, 5001-6478ms). The ceiling is raised to 20_000ms
// = 4x the default on EVERY top-level suite here; ceilings only - no judgement,
// no assertion, no test name is touched. vitest 4.1.11 propagates a suite
// option to every test it collects (runner: inherit repeats, retry, timeout
// from suite), so one option per top-level describe covers the whole file.
describe('P6.5-T10-B3 新形席位 {agentPreset, agentOptions} — 第二读点对账', { timeout: 20_000 }, () => {
  it('activation table covers EXACTLY the eligible seats (T12b-B1a 单形：三件套表已删)', () => {
    expect(Object.keys(TEAM_ROSTER_SEAT_ACTIVATIONS).sort()).toEqual(['hephaestus', 'sisyphus-junior'])
    // 资格层同判：可入队席的 resolver 全绿，表与资格两表无漂移。
    for (const seat of ['hephaestus', 'sisyphus-junior']) {
      expect(resolveTeamSeatActivation(seat).ok, `seat ${seat} must resolve`).toBe(true)
    }
  })

  it('agentPreset is a REFERENCE to the roster row presetId (no new preset invented)', () => {
    for (const seat of Object.keys(TEAM_ROSTER_SEAT_ACTIVATIONS)) {
      const row = TEAM_ROSTER_SEAT_ACTIVATIONS[seat]!
      expect(row.agentPreset).toBe(rosterRow(seat).presetId)
    }
    // 逐字钉两个事实源锚点（roster.ts:169 / :294）。
    expect(TEAM_ROSTER_SEAT_ACTIVATIONS['hephaestus']!.agentPreset).toBe('omo-hephaestus')
    expect(TEAM_ROSTER_SEAT_ACTIVATIONS['sisyphus-junior']!.agentPreset).toBe('omo-sisyphus-junior')
  })

  it('agentOptions equals the roster defaultRoute (second read point, direct — trio gone at T12b)', () => {
    for (const seat of Object.keys(TEAM_ROSTER_SEAT_ACTIVATIONS)) {
      expect(TEAM_ROSTER_SEAT_ACTIVATIONS[seat]!.agentOptions).toEqual(rosterRow(seat).defaultRoute)
    }
  })

  it('the new-form row carries NO persona and NO toolFilter (T10-B1 ruling ⑤)', () => {
    for (const seat of Object.keys(TEAM_ROSTER_SEAT_ACTIVATIONS)) {
      // FIX-1（DEFECT-B1T-1 / T10-B6）：原先的 `as Record<string, unknown>`
      // 强转编译不过（TS2352：TeamSeatActivationRow 没有 index signature）。
      // typed 行本身就走 `in` 与 `Object.keys`——**不经任何 cast 中转**，三张
      // 断言读的还是同一张活表，语义零变化（persona/toolFilter 缺席、键集恰两枚）。
      const row = TEAM_ROSTER_SEAT_ACTIVATIONS[seat]!
      expect('persona' in row).toBe(false)
      expect('toolFilter' in row).toBe(false)
      expect(Object.keys(row).sort()).toEqual(['agentOptions', 'agentPreset'])
    }
  })

  it('resolveTeamSeatActivation: eligible seats ok, refusals named verbatim', () => {
    const h = resolveTeamSeatActivation('hephaestus')
    expect(h.ok).toBe(true)
    if (h.ok) expect(h.activation.agentPreset).toBe('omo-hephaestus')
    const j = resolveTeamSeatActivation('sisyphus-junior')
    expect(j.ok).toBe(true)
    if (j.ok) expect(j.activation.agentOptions).toEqual({ provider: 'deepseek', model: 'deepseek-flash' })
    expect(resolveTeamSeatActivation('explore').ok).toBe(false)
    if (!resolveTeamSeatActivation('explore').ok) {
      expect((resolveTeamSeatActivation('explore') as { reason: string }).reason).toContain('read-only')
    }
    const nope = resolveTeamSeatActivation('qixi-bot')
    expect(nope.ok).toBe(false)
    if (!nope.ok) expect(nope.reason).toContain('unknown seat')
  })
})

describe('P6.5-T10-B3 Q-17 冷恢复 / 跨重启 name 重用（DUPLICATE_AGENT_NAME 永久占位）', { timeout: 20_000 }, () => {
  const dirs: string[] = []
  const newBaseDir = () => {
    const dir = mkdtempSync(join(tmpdir(), 'omo-team-b3-'))
    dirs.push(dir)
    return dir
  }

  it('cold read (Q-4): after a restart the identity fields read back IDENTICAL and the name lives on the sidecar, not state.json', async () => {
    const baseDir = newBaseDir()
    const catalog = makeDurableCatalog()
    const lead = makeLeadAgent()

    const store1 = new TeamStateStore(buildTeamModeConfig({ OMO_TEAM_BASE_DIR: baseDir }))
    const ch1 = makeRestartChannel(catalog)
    const first = await executeTeamCreate({ inline_spec: SPEC_ONE_ANALYST }, { agent: lead, signal: new AbortController().signal },
      { subagents: ch1, store: store1, runtimeShape: presetShape })
    expect(first.members[0]!.activationName).toBe('lead/structure-analyst')

    // ── RESTART: brand-new store over the SAME base_dir (fresh process),
    // boot-form `rebuildIndexes()`（team-state.test.ts:628 同款重启同形）。
    const store2 = new TeamStateStore(buildTeamModeConfig({ OMO_TEAM_BASE_DIR: baseDir }))
    await store2.rebuildIndexes()
    const cold = store2.get(first.teamRunId)
    expect(cold, 'the persisted team must survive a cold restart').toBeDefined()
    expect(cold!.status).toBe(first.status)
    expect(cold!.members[0]!.name).toBe('structure-analyst')
    // Q-4 身份字段一致可读：冷读的 name / activationName / sessionId 与热态逐字相等。
    expect(cold!.members[0]!.activationName).toBe(first.members[0]!.activationName)
    expect(cold!.members[0]!.sessionId).toBe(first.members[0]!.sessionId)
    expect(cold!.members[0]!.seat).toBe(first.members[0]!.seat)
    // 落盘位钉：activationName 在 sidecar，不在 state.json（T10-B1 裁定）。
    const { stateRaw, ledgerRaw } = readDurableFiles(baseDir)
    expect(stateRaw).not.toBeNull()
    expect(stateRaw).not.toContain('activationName')
    expect(ledgerRaw).not.toBeNull()
    expect(ledgerRaw).toContain('memberActivationNames')
    expect(ledgerRaw).toContain('lead/structure-analyst')
    // 冷恢复的句柄账=进程内表：重启后必空（句柄不跨进程），持久的是 name。
    expect(store2.retainedActivationHandles(first.teamRunId).size).toBe(0)

    await rm(baseDir, { recursive: true, force: true })
  })

  it('cross-restart name reuse is RED: the durable placeholder outlives the process (Q-17)', async () => {
    const baseDir = newBaseDir()
    const catalog = makeDurableCatalog()
    const leadA = makeLeadAgent('lead-session-A')
    const store1 = new TeamStateStore(buildTeamModeConfig({ OMO_TEAM_BASE_DIR: baseDir }))
    const ch1 = makeRestartChannel(catalog)
    const first = await executeTeamCreate({ inline_spec: SPEC_ONE_ANALYST }, { agent: leadA, signal: new AbortController().signal },
      { subagents: ch1, store: store1, runtimeShape: presetShape })
    expect(catalog.occupied.has('structure-analyst')).toBe(true)

    // ── RESTART: new channel + new store + a DIFFERENT lead session, SAME catalog.
    const store2 = new TeamStateStore(buildTeamModeConfig({ OMO_TEAM_BASE_DIR: baseDir }))
    await store2.rebuildIndexes()
    const ch2 = makeRestartChannel(catalog)
    const leadB = makeLeadAgent('lead-session-B')
    const err = await executeTeamCreate({ inline_spec: SPEC_ONE_ANALYST }, { agent: leadB, signal: new AbortController().signal },
      { subagents: ch2, store: store2, runtimeShape: presetShape }).catch((e) => e)
    const msg = String(err instanceof Error ? err.message : err)
    expect(ch2.specs).toHaveLength(1) // the reuse attempt really reached the channel
    expect(msg).toContain('DUPLICATE_AGENT_NAME')
    expect(msg).toContain('structure-analyst')
    expect(msg).toContain('do NOT reuse the occupied name') // 可行动错误（裁定③）
    expect(msg).toContain('team_create rolled back')
    // 拒在通道之前：没有任何成员被起来 ⇒ dispose 0 次、整树兜底 drain 0 次
    // （team-create.ts:674「有已建成员才 drain」的诚实空清单语义）。
    expect(ch2.disposeCalls.size).toBe(0)
    expect(ch2.drains).toBe(0)
    // 永久占位且**不被覆盖**：占位仍指向第一次的 childId。
    expect(catalog.occupied.get('structure-analyst')).toBe(ch1.specs[0]!.childId)
    // 失败的新 run 不得污染旧的持久账：first 仍 active、其 name 仍可读。
    const cold = store2.get(first.teamRunId)!
    expect(cold.status).toBe('active')
    expect(cold.members[0]!.activationName).toBe('lead/structure-analyst')
    // 新 run 的句柄账为空（唯一成员起失败 ⇒ 无 retain），其 state 落 failed。
    const failedRunId = msg.match(/team (\S+) is failed/)![1]!
    expect(store2.get(failedRunId)!.status).toBe('failed')
    expect(store2.retainedActivationHandles(failedRunId).size).toBe(0)

    await rm(baseDir, { recursive: true, force: true })
  })

  it('cross-restart reuse of the SECOND member name: first member rolled back with dispose×1 + whole-tree drain×1', async () => {
    const baseDir = newBaseDir()
    const catalog = makeDurableCatalog()
    const store1 = new TeamStateStore(buildTeamModeConfig({ OMO_TEAM_BASE_DIR: baseDir }))
    const ch1 = makeRestartChannel(catalog)
    const first = await executeTeamCreate({ inline_spec: SPEC_ONE_ANALYST },
      { agent: makeLeadAgent('lead-A'), signal: new AbortController().signal },
      { subagents: ch1, store: store1, runtimeShape: presetShape })
    expect(catalog.occupied.has('structure-analyst')).toBe(true)

    // Restart: a NEW two-member team reuses the occupied name as member #2, so
    // member #1 really starts and must be rolled back (B1's rollback discipline
    // measured on a collision created by an EARLIER process).
    const store2 = new TeamStateStore(buildTeamModeConfig({ OMO_TEAM_BASE_DIR: baseDir }))
    await store2.rebuildIndexes()
    const ch2 = makeRestartChannel(catalog)
    const leadB = makeLeadAgent('lead-B')
    const twoMember = {
      name: 'b3-cold-team-2',
      members: [
        { name: 'deep-builder', seat: 'hephaestus', prompt: 'Refactor the parser.' },
        { name: 'structure-analyst', category: 'quick', prompt: 'Map the module graph.' },
      ],
    }
    const err = await executeTeamCreate({ inline_spec: twoMember }, { agent: leadB, signal: new AbortController().signal },
      { subagents: ch2, store: store2, runtimeShape: presetShape }).catch((e) => e)
    const msg = String(err instanceof Error ? err.message : err)
    expect(msg).toContain('DUPLICATE_AGENT_NAME')
    expect(msg).toContain('structure-analyst')
    // 已起的 deep-builder：interrupt(ancestor) + 精确 dispose 恰一次 + 兜底 drain 恰一次。
    expect(ch2.interrupts).toHaveLength(1)
    expect(ch2.disposeCalls.get('deep-builder')).toBe(1)
    expect(ch2.drains).toBe(1)
    // dispose 全成功 ⇒ 退账（与 B1 退账纪律一致）。
    const failedRunId = msg.match(/team (\S+) is failed/)![1]!
    expect(store2.retainedActivationHandles(failedRunId).size).toBe(0)
    expect(store2.get(failedRunId)!.status).toBe('failed')
    // 旧 run 与占位一字未动。
    expect(store2.get(first.teamRunId)!.status).toBe('active')
    expect(catalog.occupied.get('structure-analyst')).toBe(ch1.specs[0]!.childId)

    await rm(baseDir, { recursive: true, force: true })
  })
})
