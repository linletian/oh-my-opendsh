// T4-B1b — registration orchestration tests (fake agentPresets, zero boot).
// Pins the mainline rulings:
//  ③ order 10 leaf (roster order) → atlas → concerto, ONE disposer per
//     preset held in an ordered list, RELEASED IN REVERSE;
//  ④ readback markers carry the preset id, `resolve` is NEVER called;
//  ⑤ shape resolution FAILED → loud FAILED marker + ZERO registration;
//  ⑥ F1 (ARB-4 C2): the three consumers NO LONGER inject `omoRuntimeShape` —
//     they read it ZERO times: no marker, no NOTE, no stash on any host face;
//  ⑦ T12b-B1a: the legacy byte path is DELETED — an unresolved/non-activation
//     face never registers; born FAILED (initialFailureReason) is terminal;
//  ⑧ a NON-terminal token ('pending'/'failed') never wears the success
//     format and is never stashed (tester D-3);
//  ⑨ waitShape() three legs, one of them through the REAL apply() (D-4);
//  ⑩ F5 (ARB-4 D2 业主决策② 原子回滚): ONE required seat failing (register
//     throw / readback absent / readback `broken`) rolls the WHOLE
//     composition back — REVERSE-order release of every registered child,
//     the Concerto NEVER registered, ZERO registration exposed (held list
//     empty AND the roster holds no residue), the failure NAMED by seat and
//     reason. The pre-F5 "log it and the rest continues" legs are REWRITTEN
//     into this pin; the healthy leg ③ is byte-kept (normal path unchanged).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  CHILD_COMPOSITION_ROLLBACK_PREFIX,
  RUNTIME_SHAPE_FAILED,
  createShapeRegistrationOrchestrator,
} from '../../patches/omo-dsh/omo-agents/src/runtime-shape'

interface FakePresets {
  registerOrder: string[]
  disposeOrder: string[]
  disposeFailIds: string[]
  resolveCalls: string[]
  register(def: { id: string }): Promise<() => Promise<void>>
  list(): Promise<{ id: string; broken?: string }[]>
  resolve(id: string): Promise<never>
}

function fakePresets(opts: { throwOn?: string; brokenOn?: string; disposeThrowOn?: string } = {}): FakePresets {
  const rows: { id: string; broken?: string }[] = []
  const f: FakePresets = {
    registerOrder: [],
    disposeOrder: [],
    disposeFailIds: [],
    resolveCalls: [],
    async register(def) {
      f.registerOrder.push(def.id)
      if (opts.throwOn === def.id) throw new Error(`register threw for ${def.id}`)
      const row: { id: string; broken?: string } = { id: def.id }
      if (opts.brokenOn === def.id) row.broken = 'mock mount failure'
      rows.push(row)
      // The disposer mirrors the registry's own unregister: it removes ITS
      // row, so `list()` after a rollback is the residue face — a seat the
      // rollback forgot to release survives here and goes red.
      return async () => {
        // MINOR-1 leg knob: one seat's disposer fails LOUD — the rollback must
        // name it (`dispose FAILED`) and still release the others in reverse
        // (the silent-swallow mutant and the propagate-and-abort mutant both
        // die on this fake: the named line pins the swallow-and-continue the
        // F5 guard actually does, the disposeOrder pin proves the rest ran).
        if (opts.disposeThrowOn === def.id) {
          f.disposeFailIds.push(def.id)
          throw new Error(`disposer threw for ${def.id}`)
        }
        f.disposeOrder.push(def.id)
        const i = rows.findIndex((r) => r.id === def.id)
        if (i !== -1) rows.splice(i, 1)
      }
    },
    async list() {
      return rows.map((r) => ({ ...r }))
    },
    // A resolve member that MUST never be called in the registration phase
    // (R2-H-2) — if it runs, the counter fires and the test goes red.
    resolve(id: string) {
      f.resolveCalls.push(id)
      return Promise.reject(new Error(`resolve(${id}) must not run at register phase`))
    },
  }
  return f
}

const LEAVES_EXCEPT_ATLAS = [
  'omo-explore',
  'omo-hephaestus',
  'omo-oracle',
  'omo-librarian',
  'omo-plan-consultant',
  'omo-plan-reviewer',
  'omo-multimodal-looker',
  'omo-sisyphus-junior',
  'omo-prometheus',
]

function harness(explicit?: 'child-preset') {
  const lines: string[] = []
  const presets = fakePresets()
  const orch = createShapeRegistrationOrchestrator({
    log: (l) => lines.push(l),
    readSubagents: () => undefined,
    explicitShape: explicit,
  })
  return { lines, presets, orch }
}

// CI-TIMEOUT-MARGIN (CITO-1): these suites await REAL async dispatch (settle /
// claim / release / cold-resume). On the CI runner the same test that runs in
// hundreds of ms locally stalled past the 5000ms vitest default (push run
// 48305942456 gate 2: 10 red, 5001-6478ms). The ceiling is raised to 20_000ms
// = 4x the default on EVERY top-level suite here; ceilings only - no judgement,
// no assertion, no test name is touched. vitest 4.1.11 propagates a suite
// option to every test it collects (runner: inherit repeats, retry, timeout
// from suite), so one option per top-level describe covers the whole file.
describe('child-preset orchestration (③④)', { timeout: 20_000 }, () => {
  it('registers 10 leaf (roster order) → atlas → concerto; 11有序 disposers, reverse release', async () => {
    const { lines, presets, orch } = harness('child-preset')
    await orch.attachAgentPresets(presets)
    // ③ exact order: the 9 non-atlas leaves in roster order, then atlas,
    // then the conductor preset 'concerto'.
    expect(presets.registerOrder).toEqual([...LEAVES_EXCEPT_ATLAS, 'omo-atlas', 'concerto'])
    expect(presets.registerOrder).toHaveLength(11)
    // one disposer per preset, held in registration order
    expect(orch.heldRegistrations()).toHaveLength(11)
    // ④ readback markers: every child line names its id
    for (const id of [...LEAVES_EXCEPT_ATLAS, 'omo-atlas']) {
      expect(lines).toContain(`[omo-agents] child preset registered: id=${id} broken=absent`)
    }
    // concerto reuses the P4.5-T5 success marker byte-for-byte
    expect(lines).toContain('[omo-agents] concerto preset registered: id=concerto broken=absent')
    // the roster line still prints (settled vocabulary unchanged)
    expect(lines.some((l) => l.startsWith('[omo-agents] concerto roster: '))).toBe(true)
    // R2-H-2: NO resolve at the registration phase
    expect(presets.resolveCalls).toEqual([])
    // reverse-order release of all 11
    await orch.releaseAllRegistrations()
    expect(presets.disposeOrder).toEqual([...presets.registerOrder].reverse())
    // re-release is a no-op-safe second pass (idempotent fake re-pushes;
    // the REAL disposers are idempotent — registry :86-88 — no once guard)
  })

  // F5 (ARB-4 D2 业主决策② 原子回滚) REWRITES the two pre-F5 legs that
  // pinned "one child fails, the rest and the conductor continue". That
  // semantics was RULED OUT: the 11 seats are ONE product surface, so a
  // failed required seat fails the WHOLE composition. Both failure faces
  // below assert: registration STOPS at the failing seat (the conductor is
  // never attempted), every registered child is released in REVERSE order,
  // the roster keeps NO residue, the held list is empty, no success marker
  // ever prints, and the failure is NAMED by seat and reason.
  it('broken child readback → ATOMIC rollback: reverse release, ZERO concerto registration, named seat+reason (F5/ARB-4 D2)', async () => {
    const lines: string[] = []
    const presets = fakePresets({ brokenOn: 'omo-oracle' })
    const orch = createShapeRegistrationOrchestrator({
      log: (l) => lines.push(l),
      readSubagents: () => undefined,
      explicitShape: 'child-preset',
    })
    await orch.attachAgentPresets(presets)
    // the per-seat trigger marker still names the seat AND the reason
    expect(lines).toContain(
      '[omo-agents] child preset register FAILED: id=omo-oracle: roster readback marks it broken: mock mount failure',
    )
    // the composition-level verdict prints EXACTLY once and names both
    const rollback = lines.filter((l) => l.startsWith(CHILD_COMPOSITION_ROLLBACK_PREFIX))
    expect(rollback).toHaveLength(1)
    expect(rollback[0]).toContain('seat=omo-oracle')
    expect(rollback[0]).toContain('roster readback marks it broken: mock mount failure')
    expect(rollback[0]).toContain('concerto NOT registered')
    // registration STOPS at the failing seat — nothing after oracle was ever
    // attempted, and the conductor is last of all by construction
    expect(presets.registerOrder).toEqual(['omo-explore', 'omo-hephaestus', 'omo-oracle'])
    expect(presets.registerOrder).not.toContain('concerto')
    // reverse-order release of everything that DID register (T4 disposer 纪律)
    expect(presets.disposeOrder).toEqual(['omo-oracle', 'omo-hephaestus', 'omo-explore'])
    // zero registration exposed: held list empty AND the roster holds no residue
    expect(orch.heldRegistrations()).toHaveLength(0)
    expect(await presets.list()).toEqual([])
    // never a dressed-up success: no conductor success marker, no roster line
    expect(lines).not.toContain('[omo-agents] concerto preset registered: id=concerto broken=absent')
    expect(lines.filter((l) => l.startsWith('[omo-agents] concerto roster: '))).toHaveLength(0)
    // the HOST capability verdict stays untouched (child failure ≠ shape
    // failure — DP-2's zero-registration arm is a different verdict), while
    // the composition verdict is present and NAMED
    expect(orch.service.shape).toBe('child-preset')
    expect(orch.compositionProblem()).toContain('seat=omo-oracle')
    expect(orch.compositionProblem()).toContain('roster readback marks it broken: mock mount failure')
    // retry-after-rollback registers NOTHING (orchestration ran once); the
    // fiber release carrier is an idempotent no-op on a rolled-back boot
    await orch.attachAgentPresets(presets)
    expect(presets.registerOrder).toHaveLength(3)
    await orch.releaseAllRegistrations()
    expect(presets.disposeOrder).toHaveLength(3)
  })

  it('a child register throw rolls the WHOLE composition back: prior seats released in exact reverse, concerto never attempted (F5/ARB-4 D2)', async () => {
    const lines: string[] = []
    // atlas throws AFTER the nine leaves registered — the richest reverse-
    // order proof: nine ordered releases, forward-order regression red here.
    const presets = fakePresets({ throwOn: 'omo-atlas' })
    const orch = createShapeRegistrationOrchestrator({
      log: (l) => lines.push(l),
      readSubagents: () => undefined,
      explicitShape: 'child-preset',
    })
    await orch.attachAgentPresets(presets)
    expect(lines.some((l) => l.includes('id=omo-atlas')
      && l.includes('register threw for omo-atlas'))).toBe(true)
    const rollback = lines.filter((l) => l.startsWith(CHILD_COMPOSITION_ROLLBACK_PREFIX))
    expect(rollback).toHaveLength(1)
    expect(rollback[0]).toContain('seat=omo-atlas')
    expect(rollback[0]).toContain('register threw for omo-atlas')
    // the throwing seat attempted (id pushed pre-throw by the fake), nothing
    // after it, and the conductor NOT attempted at all
    expect(presets.registerOrder).toEqual([...LEAVES_EXCEPT_ATLAS, 'omo-atlas'])
    expect(presets.registerOrder).not.toContain('concerto')
    // EXACT reverse release order of the nine healthy leaves
    expect(presets.disposeOrder).toEqual([...LEAVES_EXCEPT_ATLAS].reverse())
    // zero residue: no held disposer, no live roster row
    expect(orch.heldRegistrations()).toHaveLength(0)
    expect(await presets.list()).toEqual([])
    expect(lines).not.toContain('[omo-agents] concerto preset registered: id=concerto broken=absent')
    expect(orch.compositionProblem()).toContain('seat=omo-atlas')
  })

  it('conductor register itself failing rolls the healthy children back too — one product face, all-or-nothing (F5/ARB-4 D2)', async () => {
    const lines: string[] = []
    const presets = fakePresets({ throwOn: 'concerto' })
    const orch = createShapeRegistrationOrchestrator({
      log: (l) => lines.push(l),
      readSubagents: () => undefined,
      explicitShape: 'child-preset',
    })
    await orch.attachAgentPresets(presets)
    // all 10 children registered healthy first (normal order kept)
    expect(presets.registerOrder).toEqual([...LEAVES_EXCEPT_ATLAS, 'omo-atlas', 'concerto'])
    // the outlet names its own failure, the orchestration names the rollback
    expect(lines.filter((l) => l.startsWith('[omo-agents] concerto preset register FAILED: ')))
      .toHaveLength(1)
    const rollback = lines.filter((l) => l.startsWith(CHILD_COMPOSITION_ROLLBACK_PREFIX))
    expect(rollback).toHaveLength(1)
    expect(rollback[0]).toContain('seat=concerto')
    expect(rollback[0]).toContain('register threw for concerto')
    // the children it anchors come back down — exact reverse, zero residue
    expect(presets.disposeOrder).toEqual([...LEAVES_EXCEPT_ATLAS, 'omo-atlas'].reverse())
    expect(orch.heldRegistrations()).toHaveLength(0)
    expect(await presets.list()).toEqual([])
    expect(lines).not.toContain('[omo-agents] concerto preset registered: id=concerto broken=absent')
    expect(lines.filter((l) => l.startsWith('[omo-agents] concerto roster: '))).toHaveLength(0)
    expect(orch.compositionProblem()).toContain('seat=concerto')
  })

  // F5-R2 MINOR-1 (F5 评审 §6): a rollback whose OWN disposer fails mid-
  // release must go LOUD (named `dispose FAILED: seat=<id>`), must NOT abort
  // the loop, and must still take every remaining seat down in REVERSE. Both
  // mutants of the F5 review died here: silent-swallow (M-R2-1a, no named
  // line) and propagate-abort (M-R2-1b, survivors stay live).
  it('a rollback disposer that THROWS names the seat and the rest still releases in reverse (F5-R2 MINOR-1)', async () => {
    const lines: string[] = []
    // oracle reads back broken (atomic rollback fires) AND explore's disposer
    // throws — explore was registered FIRST, so it is released LAST: the
    // failing release is the loop's last step, and oracle/hephaestus must
    // still come down before it.
    const presets = fakePresets({ brokenOn: 'omo-oracle', disposeThrowOn: 'omo-explore' })
    const orch = createShapeRegistrationOrchestrator({
      log: (l) => lines.push(l),
      readSubagents: () => undefined,
      explicitShape: 'child-preset',
    })
    await orch.attachAgentPresets(presets)
    const disposeFailed = lines.filter((l) => l.includes('child composition rollback dispose FAILED:'))
    expect(disposeFailed).toHaveLength(1)
    expect(disposeFailed[0]).toContain('seat=omo-explore')
    expect(disposeFailed[0]).toContain('disposer threw for omo-explore')
    // 其余逆序释放：oracle、hephaestus went down BEFORE the throwing explore
    expect(presets.disposeOrder).toEqual(['omo-oracle', 'omo-hephaestus'])
    expect(presets.disposeFailIds).toEqual(['omo-explore'])
    // the held list still empties (the throwing seat is released FROM THE
    // HELD LIST — its row may stay live on the host, and the composition
    // problem + named dispose FAILED line are what keep that audible)
    expect(orch.heldRegistrations()).toHaveLength(0)
    expect(orch.compositionProblem()).toContain('seat=omo-oracle')
    const rosterAfter = await presets.list()
    expect(rosterAfter.map((r) => r.id)).toEqual(['omo-explore'])
  })

  // F5-R2 MINOR-2 (F5 评审 §6): an UNEXPECTED escape from the orchestration
  // body (the per-seat and concerto lanes name their own failures — this
  // fires only on what neither lane can see) must land all-or-nothing: the
  // outer guard rolls back every held seat in reverse and names the crash.
  // Injected by making the child-failure rollback's OWN marker call throw
  // once (a composition-verdict line the log carrier refuses): the outer
  // guard then re-drives the rollback under seat=orchestration.
  it('an unexpected orchestration escape lands the outer-guard rollback named seat=orchestration (F5-R2 MINOR-2)', async () => {
    const lines: string[] = []
    const presets = fakePresets({ brokenOn: 'omo-oracle' })
    let poisoned = false
    const orch = createShapeRegistrationOrchestrator({
      log: (l) => {
        // the first composition-rollback verdict for the oracle seat is the
        // poisoned carrier call; everything else prints normally
        if (!poisoned && l.includes('seat=omo-oracle FAILED')) {
          poisoned = true
          throw new Error('log carrier refused the verdict line')
        }
        lines.push(l)
      },
      readSubagents: () => undefined,
      explicitShape: 'child-preset',
    })
    await orch.attachAgentPresets(presets)
    // the guard fired: exactly one orchestration-named rollback verdict
    const rollback = lines.filter((l) => l.startsWith(CHILD_COMPOSITION_ROLLBACK_PREFIX))
    expect(rollback).toHaveLength(1)
    expect(rollback[0]).toContain('seat=orchestration')
    expect(rollback[0]).toContain('unexpected orchestration throw')
    expect(rollback[0]).toContain('log carrier refused the verdict line')
    // every HELD seat went down in REVERSE (the first rollback died before
    // releasing anything; the guard re-drove the full list)
    expect(presets.disposeOrder).toEqual(['omo-oracle', 'omo-hephaestus', 'omo-explore'])
    expect(orch.heldRegistrations()).toHaveLength(0)
    expect(await presets.list()).toEqual([])
    expect(orch.compositionProblem()).toContain('seat=orchestration')
  })

  // F5b/D1 (f5-verify §3.4): the CONDUCTOR's register() RESOLVES and its
  // roster row is LIVE, but the outlet's own readback verdict says `broken`.
  // registerConcertoPreset still RETURNS the held disposer in that face —
  // "disposer held — release still available" (concerto-preset.ts:1050) — so
  // the orchestration must take it into the held list BEFORE judging the gate
  // (the symmetric child arm pushes at :360 before readback). The pre-F5b
  // arm returned at the gate and DROPPED it: the rollback released 10 and
  // the host kept a live broken concerto row — "zero registration exposed"
  // broken exactly on this path. This leg is the RED proof of that residue
  // and the GREEN pin of the fix: 11 reverse disposers, conductor first.
  it('a concerto register that RESOLVES but reads back broken still releases the conductor — 11 reverse disposers, zero residue (F5b/D1)', async () => {
    const lines: string[] = []
    const presets = fakePresets({ brokenOn: 'concerto' })
    const orch = createShapeRegistrationOrchestrator({
      log: (l) => lines.push(l),
      readSubagents: () => undefined,
      explicitShape: 'child-preset',
    })
    await orch.attachAgentPresets(presets)
    // the outlet names its own failure AND names the disposer it is holding
    const concertoFailed = lines.filter(
      (l) => l.startsWith('[omo-agents] concerto preset register FAILED: '),
    )
    expect(concertoFailed).toHaveLength(1)
    expect(concertoFailed[0]).toContain('roster readback marks id=concerto broken: mock mount failure')
    expect(concertoFailed[0]).toContain('disposer held — release still available')
    // the composition verdict prints EXACTLY once, names the conductor seat,
    // and its released count covers the conductor too — 11, not 10
    const rollback = lines.filter((l) => l.startsWith(CHILD_COMPOSITION_ROLLBACK_PREFIX))
    expect(rollback).toHaveLength(1)
    expect(rollback[0]).toContain('seat=concerto')
    expect(rollback[0]).toContain('roster readback marks id=concerto broken: mock mount failure')
    // F5-R2 MINOR-3: the conductor arm's sentence is now STATE-DEPENDENT — the
    // register RESOLVED and its disposer was held, so the truth is "registered
    // seats released, concerto registered-then-released"; the pre-MINOR-3 text
    // claimed "concerto NOT registered" on THIS arm (false) while staying true
    // on the child-failure arms (leg ⑩: 'concerto NOT registered' pinned there).
    expect(rollback[0]).toContain('releasing 11 registered seat(s)')
    expect(rollback[0]).toContain('concerto registered-then-released')
    expect(rollback[0]).not.toContain('concerto NOT registered')
    // all 11 seats attempted (children first, conductor last by construction)
    expect(presets.registerOrder).toEqual([...LEAVES_EXCEPT_ATLAS, 'omo-atlas', 'concerto'])
    // EXACT reverse release — and the CONDUCTOR is released first of all; the
    // pre-F5b drop left disposeOrder without 'concerto' (childrenReleased=10)
    expect(presets.disposeOrder).toEqual([...LEAVES_EXCEPT_ATLAS, 'omo-atlas', 'concerto'].reverse())
    expect(presets.disposeOrder).toContain('concerto')
    // zero registration exposed: held list empty AND the roster keeps NO live
    // broken concerto row — this is the D1 residue the probe caught
    expect(orch.heldRegistrations()).toHaveLength(0)
    expect(await presets.list()).toEqual([])
    // never a dressed-up success: no conductor success marker, no roster line
    expect(lines).not.toContain('[omo-agents] concerto preset registered: id=concerto broken=absent')
    expect(lines.filter((l) => l.startsWith('[omo-agents] concerto roster: '))).toHaveLength(0)
    expect(orch.compositionProblem()).toContain('seat=concerto')
    // retry-after-rollback registers NOTHING (orchestration ran once) and the
    // fiber release carrier is an idempotent no-op on a rolled-back boot
    await orch.attachAgentPresets(presets)
    expect(presets.registerOrder).toHaveLength(11)
    await orch.releaseAllRegistrations()
    expect(presets.disposeOrder).toHaveLength(11)
  })

  it('healthy composition prints ZERO rollback markers — the atomic arm fires only on failure (normal path unchanged)', async () => {
    const { lines, presets, orch } = harness('child-preset')
    await orch.attachAgentPresets(presets)
    expect(lines.filter((l) => l.startsWith(CHILD_COMPOSITION_ROLLBACK_PREFIX))).toHaveLength(0)
    expect(presets.registerOrder).toHaveLength(11)
    expect(orch.heldRegistrations()).toHaveLength(11)
    expect(orch.compositionProblem()).toBeUndefined()
    // releasing the healthy 11 still reverses in the same order and leaves
    // the roster empty — the happy path's own residue face
    await orch.releaseAllRegistrations()
    expect(presets.disposeOrder).toEqual([...presets.registerOrder].reverse())
    expect(await presets.list()).toEqual([])
  })

  it('registration waits for the shape: attach BEFORE the probe settles registers nothing', async () => {
    const { presets, orch } = harness() // pending
    await orch.attachAgentPresets(presets)
    expect(presets.registerOrder).toEqual([])
  })
})

describe('shape resolution FAILED → zero registration (⑤)', { timeout: 20_000 }, () => {
  it('FAILED marker + no register calls at all', async () => {
    const lines: string[] = []
    const scheduled: Array<() => void> = []
    const presets = fakePresets()
    const orch = createShapeRegistrationOrchestrator({
      log: (l) => lines.push(l),
      // T12b-B1a 单臂判别：startActivation 缺席（哪怕 startContinuable 在场）
      // = 判别无答案 → 到点 FAILED，legacy 不再是另一臂。
      readSubagents: () => ({ startContinuable: () => {} }),
      schedule: (fn) => { scheduled.push(fn); return 0 },
    })
    orch.arm()
    // T4-B2a: the probe POLLS (RUNTIME_SHAPE_POLL_MS=250) up to the 8000ms
    // ceiling, so a face without the activation arm is re-read until the
    // window runs out — drive every tick, then the loud FAILED must be there.
    let polls = 0
    while (scheduled.length > 0 && polls < 4096) { scheduled.shift()!(); polls += 1 }
    expect(polls).toBe(32)
    expect(lines.some((l) => l.startsWith('[omo-agents] runtime shape FAILED:'))).toBe(true)
    expect(lines.some((l) => l.includes('startActivation face absent') && l.includes('ceiling 8000ms'))).toBe(true)
    await orch.attachAgentPresets(presets)
    expect(presets.registerOrder).toEqual([])
    expect(orch.heldRegistrations()).toHaveLength(0)
  })

  it('born FAILED (initialFailureReason, T12b-B1a DP-2) is terminal: arm no-op, zero registration', async () => {
    const lines: string[] = []
    const scheduled: Array<() => void> = []
    const presets = fakePresets()
    const orch = createShapeRegistrationOrchestrator({
      log: (l) => lines.push(l),
      readSubagents: () => ({ startActivation: () => {} }),
      initialFailureReason: 'shape undetermined = zero registration',
      schedule: (fn) => { scheduled.push(fn); return 0 },
    })
    // arm() refuses to move a born-FAILED service back onto the probe.
    orch.arm()
    expect(scheduled).toHaveLength(0)
    await orch.attachAgentPresets(presets)
    expect(presets.registerOrder).toEqual([])
    expect(orch.service.shape).toBe(RUNTIME_SHAPE_FAILED)
    expect(await orch.waitShape()).toBeUndefined()
  })
})

describe('T12b-B1a 单形 orchestration (⑦): the activation face is the ONLY path', { timeout: 20_000 }, () => {
  it('a settled activation probe takes the FULL child path (11 registers, child before concerto)', async () => {
    const lines: string[] = []
    const scheduled: Array<() => void> = []
    const presets = fakePresets()
    const orch = createShapeRegistrationOrchestrator({
      log: (l) => lines.push(l),
      // startActivation 在场即 child-preset（startContinuable 同在场也不改判）。
      readSubagents: () => ({ startActivation: () => {}, startContinuable: () => {} }),
      schedule: (fn) => { scheduled.push(fn); return 0 },
    })
    orch.arm()
    await orch.attachAgentPresets(presets)
    expect(presets.registerOrder).toEqual([]) // shape still pending
    scheduled[0]!() // first ready tick answers → child-preset settles
    await vi.waitFor(() => expect(presets.registerOrder).toHaveLength(11))
    expect(presets.registerOrder).toEqual([...LEAVES_EXCEPT_ATLAS, 'omo-atlas', 'concerto'])
    expect(lines).toContain('[omo-agents] runtime shape=child-preset (source=probe)')
    expect(lines.filter((l) => l.includes('legacy'))).toHaveLength(0)
  })

  it('a face with NEITHER arm never settles the shape — attach stays empty until the ceiling FAILED', async () => {
    const lines: string[] = []
    const scheduled: Array<() => void> = []
    const presets = fakePresets()
    const orch = createShapeRegistrationOrchestrator({
      log: (l) => lines.push(l),
      readSubagents: () => ({}),
      schedule: (fn) => { scheduled.push(fn); return 0 },
    })
    orch.arm()
    await orch.attachAgentPresets(presets)
    expect(presets.registerOrder).toEqual([]) // pending = zero registration
    let polls = 0
    while (scheduled.length > 0 && polls < 4096) { scheduled.shift()!(); polls += 1 }
    expect(polls).toBe(32)
    expect(lines.some((l) => l.startsWith('[omo-agents] runtime shape FAILED:'))).toBe(true)
    await orch.attachAgentPresets(presets)
    expect(presets.registerOrder).toEqual([])
  })
})

describe('F1 (ARB-4 C2) ⑥ — the three consumers read the shape service ZERO times', { timeout: 20_000 }, () => {
  const capture = () => {
    const lines: string[] = []
    const spy = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
      lines.push(args.map(String).join(' '))
    })
    return { lines, stop: () => spy.mockRestore() }
  }
  const captureWarn = () => {
    const warnings: string[] = []
    const spy = vi.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
      warnings.push(args.map(String).join(' '))
    })
    return { warnings, stop: () => spy.mockRestore() }
  }

  for (const [pkg, path] of [
    ['omo-hooks', '../../patches/omo-dsh/omo-hooks/src/index'],
    ['omo-commands', '../../patches/omo-dsh/omo-commands/src/index'],
    ['omo-team', '../../patches/omo-dsh/omo-team/src/index'],
  ] as const) {
    it(`${pkg}: the retired channel answers in every spelling and the plugin says nothing about shape`, async () => {
      const mod = await import(path)
      // 退役的导出面在三插件上都不在场（负面对账）。
      expect('consumedRuntimeShape' in mod).toBe(false)
      const hosts: Array<[string, Record<string, unknown>]> = [
        ['terminal inject', { inject: (_d: readonly string[], cb: (i: never) => unknown) => cb({ omoRuntimeShape: { shape: 'child-preset', source: 'probe' } } as never) }],
        ['pending inject', { inject: (_d: readonly string[], cb: (i: never) => unknown) => cb({ omoRuntimeShape: { shape: 'pending', source: 'pending' } } as never) }],
        ['empty inject', { inject: (_d: readonly string[], cb: (i: never) => unknown) => cb({} as never) }],
        ['strict get', { get: () => undefined }],
        ['no face', {}],
      ]
      const { lines, stop } = capture()
      const { warnings, stop: stopWarn } = captureWarn()
      try {
        for (const [name, ctx] of hosts) {
          const before = lines.length
          try { mod.apply({ commands: { register: () => ({}) }, ...ctx } as never) } catch { /* fake depth */ }
          const spoken = lines.slice(before)
          // 钉的是 shape 话术本身：没有任何 success marker、没有 degraded 行、
          // 没有 NOTE——三插件对已退役的通道零读取。（注册循环里其它服务的
          // degraded NOTE 与本通道无关，不参与本钉。）
          expect(spoken.filter((l) => /runtime shape/.test(l)), `${pkg}/${name}`).toEqual([])
          expect(spoken.filter((l) => l.includes('shape degraded')), `${pkg}/${name}`).toEqual([])
          expect(warnings.filter((w) => w.includes('omoRuntimeShape')), `${pkg}/${name}/warn`).toEqual([])
        }
      } finally { stopWarn(); stop() }
    })
  }
})

describe('waitShape() — the three legs, one of them through the REAL apply() (tester D-4)', { timeout: 20_000 }, () => {
  it('leg 1 · already settled (explicit) → waitShape resolves at once, no parking', async () => {
    const orch = createShapeRegistrationOrchestrator({
      log: () => {},
      readSubagents: () => { throw new Error('probe must not run') },
      schedule: () => { throw new Error('schedule must not run') },
      explicitShape: 'child-preset',
    })
    await expect(orch.waitShape()).resolves.toBe('child-preset')
  })

  it('leg 2 · PENDING → waitShape parks, the settle resolves it with the probed shape', async () => {
    const scheduled: Array<() => void> = []
    const lines: string[] = []
    const orch = createShapeRegistrationOrchestrator({
      log: (l) => lines.push(l),
      readSubagents: () => ({ startActivation: () => {} }),
      schedule: (fn) => { scheduled.push(fn); return 0 },
    })
    orch.arm()
    const parked = orch.waitShape()
    let resolved = false
    void parked.then(() => { resolved = true })
    await Promise.resolve()
    expect(resolved).toBe(false) // still PARKED — no early resolve
    scheduled.shift()!() // the FIRST poll discriminates → done, no re-arm
    expect(scheduled).toHaveLength(0)
    await expect(parked).resolves.toBe('child-preset')
    expect(lines).toContain('[omo-agents] runtime shape=child-preset (source=probe)')
    // a second waiter on a settled shape gets the value immediately
    await expect(orch.waitShape()).resolves.toBe('child-preset')
  })

  it('leg 3 · FAILED → waitShape resolves UNDEFINED (never a shape guess)', async () => {
    const scheduled: Array<() => void> = []
    const lines: string[] = []
    const presets = fakePresets()
    const orch = createShapeRegistrationOrchestrator({
      log: (l) => lines.push(l),
      readSubagents: () => undefined, // unreachable at settle
      schedule: (fn) => { scheduled.push(fn); return 0 },
    })
    orch.arm()
    const parked = orch.waitShape()
    let polls = 0
    while (scheduled.length > 0 && polls < 4096) { scheduled.shift()!(); polls += 1 }
    expect(polls).toBe(32) // 8000ms ceiling / 250ms poll (T4-B2a)
    await expect(parked).resolves.toBeUndefined()
    expect(orch.service.shape).toBe('failed')
    // and the unresolved shape still registers NOTHING
    await orch.attachAgentPresets(presets)
    expect(presets.registerOrder).toEqual([])
  })

  it('index.ts apply(): the inject callback parks on waitShape() and registers ONLY at settle', async () => {
    const { apply } = await import('../../patches/omo-dsh/omo-agents/src/index')
    // apply() materializes the concerto preset under $DSH_HOME — keep it
    // hermetic (same discipline as tests/omo-agents/boot-markers.test.ts).
    const sandbox = mkdtempSync(join(tmpdir(), 'omo-b1b-waitshape.'))
    vi.stubEnv('DSH_HOME', sandbox)
    // B2FIX-A: this test pins the PROBE leg — it asserts the settle marker
    // `runtime shape=child-preset (source=probe)`, so the shape env must be
    // UNSET or the explicit answer skips the probe entirely (no parking,
    // registration at once — the B2 g2 red was exactly that leak from the
    // rc.2 leg's exported OMO_RUNTIME_SHAPE). Unsetting here is what makes
    // the park-at-settle window observable; the explicit-env leg is
    // load-bearing at boot-markers' shape-stubbed tests and the real-boot
    // probe, and the pure explicit reader is pinned above this describe.
    vi.stubEnv('OMO_RUNTIME_SHAPE', undefined)
    const lines: string[] = []
    const presets = fakePresets()
    let injectCb: ((injected: never) => unknown) | undefined
    const ctx = {
      on: () => () => true,
      provide: (_name: string, value: unknown) => value,
      get: (name: string) => (name === 'subagents' ? { startActivation: () => {} } : undefined),
      inject: (deps: readonly string[], cb: (injected: never) => unknown) => {
        if (deps[0] === 'agentPresets') injectCb = cb
        return undefined
      },
    }
    const spy = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
      lines.push(args.map(String).join(' '))
    })
    vi.useFakeTimers()
    try {
      apply(ctx as never)
      expect(injectCb, 'apply() must inject agentPresets').toBeDefined()
      void injectCb!({ agentPresets: presets } as never)
      await Promise.resolve()
      // The measured instant: shape is PENDING (explicit nothing, probe not
      // yet settled) ⇒ the callback is parked on waitShape() ⇒ ZERO registers
      // (R2-H-2/⑤). A waitShape that resolved early would fail right here.
      expect(presets.registerOrder).toEqual([])
      // T4-B2a: the shape lands at the FIRST poll (250ms), not at the old
      // single read at the 8000ms ceiling — registration therefore starts
      // ~7.75s earlier on a host that is ready at inject time.
      await vi.advanceTimersByTimeAsync(250)
      await vi.waitFor(() => expect(presets.registerOrder).toHaveLength(11))
      expect(presets.registerOrder).toEqual([...LEAVES_EXCEPT_ATLAS, 'omo-atlas', 'concerto'])
      expect(lines).toContain('[omo-agents] runtime shape=child-preset (source=probe)')
      expect(presets.resolveCalls).toEqual([])
    } finally {
      vi.useRealTimers()
      vi.unstubAllEnvs()
      spy.mockRestore()
      rmSync(sandbox, { recursive: true, force: true })
    }
  })
})
