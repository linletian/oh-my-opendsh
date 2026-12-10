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
//  ⑨ waitShape() three legs, one of them through the REAL apply() (D-4).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  RUNTIME_SHAPE_FAILED,
  createShapeRegistrationOrchestrator,
} from '../../patches/omo-dsh/omo-agents/src/runtime-shape'

interface FakePresets {
  registerOrder: string[]
  disposeOrder: string[]
  resolveCalls: string[]
  register(def: { id: string }): Promise<() => Promise<void>>
  list(): Promise<{ id: string; broken?: string }[]>
  resolve(id: string): Promise<never>
}

function fakePresets(opts: { throwOn?: string; brokenOn?: string } = {}): FakePresets {
  const rows: { id: string; broken?: string }[] = []
  const f: FakePresets = {
    registerOrder: [],
    disposeOrder: [],
    resolveCalls: [],
    async register(def) {
      f.registerOrder.push(def.id)
      if (opts.throwOn === def.id) throw new Error(`register threw for ${def.id}`)
      const row: { id: string; broken?: string } = { id: def.id }
      if (opts.brokenOn === def.id) row.broken = 'mock mount failure'
      rows.push(row)
      return async () => { f.disposeOrder.push(def.id) }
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

  it('broken child readback → per-preset FAILED marker naming the id, rest continues', async () => {
    const lines: string[] = []
    const presets = fakePresets({ brokenOn: 'omo-oracle' })
    const orch = createShapeRegistrationOrchestrator({
      log: (l) => lines.push(l),
      readSubagents: () => undefined,
      explicitShape: 'child-preset',
    })
    await orch.attachAgentPresets(presets)
    expect(lines).toContain(
      '[omo-agents] child preset register FAILED: id=omo-oracle: roster readback marks it broken: mock mount failure',
    )
    // the other nine children still registered
    expect(presets.registerOrder).toHaveLength(11)
  })

  it('a child register throw is loud-but-non-fatal; the run continues', async () => {
    const lines: string[] = []
    const presets = fakePresets({ throwOn: 'omo-explore' })
    const orch = createShapeRegistrationOrchestrator({
      log: (l) => lines.push(l),
      readSubagents: () => undefined,
      explicitShape: 'child-preset',
    })
    await orch.attachAgentPresets(presets)
    expect(lines.some((l) => l.includes('id=omo-explore')
      && l.includes('register threw for omo-explore'))).toBe(true)
    expect(presets.registerOrder).toEqual([...LEAVES_EXCEPT_ATLAS, 'omo-atlas', 'concerto'])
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
