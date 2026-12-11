// T4-B1b — runtime-shape.ts unit tests (fake, zero boot).
// T12b-B1a (DP-1/DP-2): discrimination is SINGLE-ARM — startActivation →
// 'child-preset'; everything else (including a startContinuable-only 0.2.0
// face) → undefined → loud FAILED + zero registration. Pins: the single-arm
// discriminator, explicit-config免探测 with a NAMED 'legacy' rejection, the
// marker contract, and the bounded settled probe's fail-loud branches.
import { describe, expect, it, vi } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createShapeRegistrationOrchestrator,
  RUNTIME_SHAPE_FAILED,
  RUNTIME_SHAPE_PENDING,
  RUNTIME_SHAPE_POLL_MS,
  discriminateRuntimeShape,
  formatChildPresetFailedLine,
  formatChildPresetRegisteredLine,
  formatRuntimeShapeFailedLine,
  formatRuntimeShapeLine,
  explicitLegacyRequested,
  resolveExplicitRuntimeShape,
  RUNTIME_SHAPE_LEGACY_REJECTED_LINE,
} from '../../patches/omo-dsh/omo-agents/src/runtime-shape'
// The render outlet the SCRIPTS call (doctor-lite.mjs / run-proofs.sh). The
// slot discipline below is the tester D-1 fix: `shape` is the 5th parameter.
import { syncConcertoPreset } from '../../patches/omo-dsh/omo-agents/src/concerto-preset'

describe('discriminateRuntimeShape — 单臂判别 (T12b-B1a, q15 收窄)', () => {
  it('startActivation present → child-preset', () => {
    expect(discriminateRuntimeShape({ startActivation: () => {} })).toBe('child-preset')
  })

  it('startContinuable only → undefined (the legacy arm is DELETED, a 0.2.0 host is NOT mountable)', () => {
    expect(discriminateRuntimeShape({ startContinuable: () => {} })).toBeUndefined()
  })

  it('both present → child-preset (startActivation answers; the co-resident legacy face changes no verdict)', () => {
    expect(discriminateRuntimeShape({
      startActivation: () => {},
      startContinuable: () => {},
    })).toBe('child-preset')
  })

  it('both absent → undefined', () => {
    expect(discriminateRuntimeShape({})).toBeUndefined()
  })

  it('non-callable / non-object face → undefined', () => {
    expect(discriminateRuntimeShape({ startActivation: 'x', startContinuable: undefined }))
      .toBeUndefined()
    expect(discriminateRuntimeShape(null)).toBeUndefined()
    expect(discriminateRuntimeShape(undefined)).toBeUndefined()
    expect(discriminateRuntimeShape('legacy')).toBeUndefined()
  })
})

describe('resolveExplicitRuntimeShape — explicit 免探测', () => {
  it('accepts the ONE real shape; an explicit legacy is PROBE-bound (undefined) and named separately', () => {
    expect(resolveExplicitRuntimeShape({ runtimeShape: 'child-preset' }, {})).toBe('child-preset')
    // 'legacy' 已删：resolver 不再放行（undefined = 走探测/FAILED），但调用点
    // 必须用 explicitLegacyRequested + RUNTIME_SHAPE_LEGACY_REJECTED_LINE 具名拒。
    expect(resolveExplicitRuntimeShape({ runtimeShape: 'legacy' }, {})).toBeUndefined()
    expect(explicitLegacyRequested({ runtimeShape: 'legacy' }, {})).toBe(true)
    expect(explicitLegacyRequested(undefined, { OMO_RUNTIME_SHAPE: 'legacy' })).toBe(true)
    expect(explicitLegacyRequested({ runtimeShape: 'child-preset' }, {})).toBe(false)
    expect(RUNTIME_SHAPE_LEGACY_REJECTED_LINE).toContain('explicit legacy REJECTED')
  })

  it("config 'auto' / garbage means PROBE (undefined), not silent legacy", () => {
    expect(resolveExplicitRuntimeShape({ runtimeShape: 'auto' }, {})).toBeUndefined()
    expect(resolveExplicitRuntimeShape({ runtimeShape: 'yes' }, {})).toBeUndefined()
    expect(resolveExplicitRuntimeShape(undefined, {})).toBeUndefined()
    expect(resolveExplicitRuntimeShape(null, {})).toBeUndefined()
  })

  it('OMO_RUNTIME_SHAPE env is the explicit fallback channel', () => {
    expect(resolveExplicitRuntimeShape(undefined, { OMO_RUNTIME_SHAPE: 'child-preset' }))
      .toBe('child-preset')
    expect(resolveExplicitRuntimeShape(undefined, { OMO_RUNTIME_SHAPE: 'auto' })).toBeUndefined()
  })
})

describe('marker contract', () => {
  it('success + FAILED + per-preset readback lines are the grep anchors', () => {
    expect(formatRuntimeShapeLine('child-preset', 'probe'))
      .toBe('[omo-agents] runtime shape=child-preset (source=probe)')
    expect(formatRuntimeShapeFailedLine('boom'))
      .toBe('[omo-agents] runtime shape FAILED: boom')
    expect(formatChildPresetRegisteredLine('omo-explore', undefined))
      .toBe('[omo-agents] child preset registered: id=omo-explore broken=absent')
    expect(formatChildPresetFailedLine('omo-atlas', 'nope'))
      .toBe('[omo-agents] child preset register FAILED: id=omo-atlas: nope')
  })
})

describe('settled probe — arm() branches (T4-B2a: BOUNDED POLL)', () => {
  /**
   * The fake-timer harness for the polled probe. `queue` holds every armed
   * tick with the interval it was scheduled at, so a test can count polls,
   * read the interval, and drive the window tick by tick. `drain()` runs the
   * whole queue — including every re-arm — which is what the ceiling legs
   * need; the success legs run ONE tick and assert the queue is then empty,
   * which is exactly the "discriminates at the first ready poll, never waits
   * out the 8s window" behaviour T4-B2a registered.
   */
  function harness(pollMs?: number) {
    const lines: string[] = []
    const queue: Array<{ fn: () => void; ms: number }> = []
    const face: { current: unknown } = { current: undefined }
    const orch = createShapeRegistrationOrchestrator({
      log: (l) => lines.push(l),
      readSubagents: () => face.current,
      schedule: (fn, ms) => { queue.push({ fn, ms }); return 0 },
      ...(pollMs === undefined ? {} : { pollMs }),
    })
    const drain = (cap = 4096): number => {
      let n = 0
      while (queue.length > 0 && n < cap) {
        const tick = queue.shift()!
        tick.fn()
        n += 1
      }
      return n
    }
    return { lines, queue, face, orch, drain }
  }

  it('pending before the first poll; child-preset at the FIRST ready poll (no full window)', () => {
    const { lines, queue, face, orch } = harness()
    expect(orch.service.shape).toBe(RUNTIME_SHAPE_PENDING)
    orch.arm()
    expect(queue).toHaveLength(1)
    expect(queue[0]!.ms).toBe(RUNTIME_SHAPE_POLL_MS)
    face.current = { startActivation: () => {} }
    queue.shift()!.fn()
    expect(orch.service.shape).toBe('child-preset')
    expect(orch.service.source).toBe('probe')
    expect(lines).toContain('[omo-agents] runtime shape=child-preset (source=probe)')
    // THE fix: nothing is left scheduled — the probe is DONE, it does not
    // sit until the 8000ms ceiling any more.
    expect(queue).toHaveLength(0)
  })

  it('an UNREADY face re-arms at pollMs and the first ready tick settles (poll not wait)', () => {
    const { lines, queue, face, orch } = harness()
    orch.arm()
    let ticks = 0
    // 12 polls with NO face: pending must hold, and every poll re-arm at 250ms.
    for (let i = 0; i < 12; i += 1) {
      const tick = queue.shift()!
      expect(tick.ms, `poll ${String(i)}`).toBe(RUNTIME_SHAPE_POLL_MS)
      tick.fn()
      ticks += 1
      expect(orch.service.shape, `after poll ${String(i)}`).toBe(RUNTIME_SHAPE_PENDING)
    }
    expect(orch.service.source).toBe('pending')
    expect(lines.filter((l) => l.startsWith('[omo-agents] runtime shape='))).toHaveLength(0)
    face.current = { startActivation: () => {} }
    queue.shift()!.fn()
    ticks += 1
    expect(orch.service.shape).toBe('child-preset')
    expect(queue).toHaveLength(0)
    // 13 polls × 250ms = 3250ms — inside the measured 3.1–3.3s ready window,
    // i.e. ~4.7s earlier than the old single read at the 8000ms ceiling.
    expect(ticks * RUNTIME_SHAPE_POLL_MS).toBeLessThan(8000)
    expect(lines).toContain('[omo-agents] runtime shape=child-preset (source=probe)')
    // A startContinuable face that appears LATER cannot drag the settled verdict back.
    face.current = { startContinuable: () => {} }
    expect(orch.service.shape).toBe('child-preset')
  })

  it('unreachable face for the WHOLE window → FAILED at the ceiling, shape never registered-any', () => {
    const { lines, queue, orch, drain } = harness()
    orch.arm()
    const polls = drain()
    expect(orch.service.shape).toBe(RUNTIME_SHAPE_FAILED)
    expect(polls).toBe(Math.ceil(8000 / RUNTIME_SHAPE_POLL_MS))
    expect(queue).toHaveLength(0)
    const failed = lines.filter((l) => l.startsWith('[omo-agents] runtime shape FAILED:'))
    expect(failed).toHaveLength(1)
    // fail-loud semantics kept, sharpened: the reason names the last
    // observation, the ceiling and the poll count.
    expect(failed[0]).toContain('subagents service unreachable')
    expect(failed[0]).toContain('ceiling 8000ms')
    expect(failed[0]).toContain('configure runtimeShape explicitly')
  })

  it('a read that THROWS every poll is retried to the ceiling, then FAILED naming the error', () => {
    const lines: string[] = []
    const queue: Array<{ fn: () => void; ms: number }> = []
    let reads = 0
    const orch = createShapeRegistrationOrchestrator({
      log: (l) => lines.push(l),
      readSubagents: () => { reads += 1; throw new Error('ctx.get exploded') },
      schedule: (fn, ms) => { queue.push({ fn, ms }); return 0 },
    })
    orch.arm()
    let n = 0
    while (queue.length > 0 && n < 4096) { const t = queue.shift()!; t.fn(); n += 1 }
    expect(reads).toBe(32)
    expect(orch.service.shape).toBe(RUNTIME_SHAPE_FAILED)
    const failed = lines.filter((l) => l.startsWith('[omo-agents] runtime shape FAILED:'))
    expect(failed).toHaveLength(1)
    expect(failed[0]).toContain('subagents poll read FAILED')
    expect(failed[0]).toContain('ctx.get exploded')
    expect(failed[0]).toContain('ceiling 8000ms')
  })

  it('an activation-absent face re-arms and FAILS at the ceiling naming the single discriminator', () => {
    const h2 = harness()
    // 0.2.0-style face（只有 startContinuable）判别永无答案：NOT a guess
    // candidate——窗口耗尽，FAILED 具名单臂判别。
    h2.face.current = { startContinuable: () => {} }
    h2.orch.arm()
    const polls = h2.drain()
    expect(h2.orch.service.shape).toBe(RUNTIME_SHAPE_FAILED)
    expect(polls).toBe(Math.ceil(8000 / RUNTIME_SHAPE_POLL_MS))
    expect(h2.lines.some((l) => l.includes('startActivation face absent'))).toBe(true)
    expect(h2.lines.some((l) => l.includes('legacy arm was deleted at T12b'))).toBe(true)
  })

  it('a face that grows the activation arm mid-window settles at that tick (no stale FAILED)', () => {
    const { lines, queue, face, orch } = harness()
    orch.arm()
    // 4 activation-absent ticks, then the activation arm appears.
    face.current = { startContinuable: () => {} }
    for (let i = 0; i < 4; i += 1) queue.shift()!.fn()
    expect(orch.service.shape).toBe(RUNTIME_SHAPE_PENDING)
    face.current = { startActivation: () => {} }
    const t = queue.shift()!; t.fn()
    expect(orch.service.shape).toBe('child-preset')
    expect(lines).toContain('[omo-agents] runtime shape=child-preset (source=probe)')
    expect(lines.some((l) => l.includes('FAILED'))).toBe(false)
    expect(queue).toHaveLength(0)
  })

  it('explicit shape skips the probe entirely (arm schedules nothing)', () => {
    const scheduled: Array<() => void> = []
    const orch = createShapeRegistrationOrchestrator({
      log: () => {},
      readSubagents: () => { throw new Error('probe must not run') },
      schedule: () => { throw new Error('schedule must not run') },
      explicitShape: 'child-preset',
    })
    expect(orch.service).toEqual({ shape: 'child-preset', source: 'explicit' })
    expect(() => orch.arm()).not.toThrow()
    expect(scheduled).toHaveLength(0)
  })

  it('arm is idempotent (one poll chain, not two)', () => {
    const { queue, face, orch } = harness()
    orch.arm()
    orch.arm()
    expect(queue).toHaveLength(1)
    face.current = { startActivation: () => {} }
    const t = queue.shift()!; t.fn()
    orch.arm()
    expect(queue).toHaveLength(0)
  })

  it('vi fake timers: the DEFAULT poll settles at 250ms, not at the 8000ms ceiling', () => {
    vi.useFakeTimers()
    try {
      const lines: string[] = []
      const orch = createShapeRegistrationOrchestrator({
        log: (l) => lines.push(l),
        readSubagents: () => ({ startActivation: () => {} }),
      })
      orch.arm()
      vi.advanceTimersByTime(RUNTIME_SHAPE_POLL_MS)
      expect(orch.service.shape).toBe('child-preset')
      expect(lines).toContain('[omo-agents] runtime shape=child-preset (source=probe)')
      // Nothing scheduled after the verdict: the window never runs to 8000ms.
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it('vi fake timers: an unreachable host polls to the ceiling and fails loud there', () => {
    vi.useFakeTimers()
    try {
      const lines: string[] = []
      let reads = 0
      const orch = createShapeRegistrationOrchestrator({
        log: (l) => lines.push(l),
        readSubagents: () => { reads += 1; return undefined },
      })
      orch.arm()
      vi.advanceTimersByTime(7750)
      expect(orch.service.shape).toBe(RUNTIME_SHAPE_PENDING)
      expect(reads).toBe(31)
      vi.advanceTimersByTime(250)
      expect(orch.service.shape).toBe(RUNTIME_SHAPE_FAILED)
      expect(reads).toBe(32)
      expect(vi.getTimerCount()).toBe(0)
      expect(lines.some((l) => l.startsWith('[omo-agents] runtime shape FAILED:'))).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('a custom pollMs is honoured by every tick (injected seam)', () => {
    const { queue, face, orch } = harness(40)
    orch.arm()
    face.current = { startActivation: () => {} }
    const t = queue.shift()!; t.fn()
    expect(orch.service.shape).toBe('child-preset')
    const h = harness(40)
    h.orch.arm()
    expect(h.queue[0]!.ms).toBe(40)
    const polls = h.drain()
    expect(polls).toBe(Math.ceil(8000 / 40))
    expect(h.orch.service.shape).toBe(RUNTIME_SHAPE_FAILED)
  })
})

describe('script call-site — the EXPLICIT shape rides the FIFTH slot (tester D-1)', () => {
  /**
   * Render with the plugin's OWN outlet into a temp dir and count the row
   * FORMS. `slot` picks the call shape: 'fixed' = the five-parameter form
   * both scripts now use, 'buggy' = the four-parameter form that swallowed
   * the request. The target dir is the temp dir (the outlet WRITES there).
   */
  function renderCount(slot: 'fixed' | 'buggy'): {
    agentPreset: number
    trio: number
  } {
    const dir = mkdtempSync(join(tmpdir(), 'omo-b1b-shape.'))
    try {
      if (slot === 'fixed') {
        syncConcertoPreset(dir, undefined, undefined, {}, { shape: 'child-preset' })
      } else {
        // @ts-expect-error INTENTIONAL misuse, pinned: `{shape}` in the
        // FOURTH slot (ConcertoRenderInputs). TS's excess-property check is
        // what would have caught the scripts; they sit outside the tsc
        // program, so this assertion carries the contract instead.
        syncConcertoPreset(dir, undefined, undefined, { shape: 'child-preset' })
      }
      const text = readFileSync(join(dir, 'agent.cordis.yml'), 'utf8')
      return {
        agentPreset: (text.match(/^\s*agentPreset:/gm) ?? []).length,
        trio: (text.match(/^\s*(persona|toolFilter|backgroundMode):/gm) ?? []).length,
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  it('the 5-slot form honours child-preset (10 agentPreset / 0 trio)', () => {
    const fixed = renderCount('fixed')
    expect(fixed.agentPreset).toBe(10)
    expect(fixed.trio).toBe(0)
  })

  it('the 4-slot misuse is NEUTRALIZED at T12b: child-preset is the ONLY renderer (slot no longer decides)', () => {
    // The tester D-1 defect died with the shape selector: after T12b-B1a the
    // renderer has ONE form, so `shape` landing in the 4th slot (no such key
    // on ConcertoRenderInputs) renders the SAME child bytes. The slot guard
    // below stays: the STATED form in slot 5 remains the contract scripts owe.
    const buggy = renderCount('buggy')
    expect(buggy.agentPreset).toBe(10)
    expect(buggy.trio).toBe(0)
  })

  it('both scripts state the shape in the 5th slot (call-site guard, red on a slot regression)', () => {
    const FIXED = ', undefined, undefined, {}, { shape:'
    const BUGGY = ', undefined, undefined, { shape:'
    for (const script of ['../../scripts/doctor-lite.mjs', '../../scripts/run-proofs.sh']) {
      const src = readFileSync(new URL(script, import.meta.url), 'utf8')
      expect(src, `${script} must pass shape in slot 5`).toContain(FIXED)
      expect(src, `${script} must not pass shape in slot 4`).not.toContain(BUGGY)
    }
  })

  it('run-proofs.sh greps the RENDERED bytes so a swallowed shape exits non-zero', () => {
    const src = readFileSync(new URL('../../scripts/run-proofs.sh', import.meta.url), 'utf8')
    expect(src).toContain("AGENT_PRESET_ROWS")
    expect(src).toContain('did not render the new form')
    expect(src.match(/exit 2/g)!.length).toBeGreaterThanOrEqual(3)
  })
})

describe('waitShape() — the three legs (tester D-4)', () => {
  it('settled explicit → resolves immediately, the probe never runs', async () => {
    const orch = createShapeRegistrationOrchestrator({
      log: () => {},
      readSubagents: () => { throw new Error('probe must not run') },
      schedule: () => { throw new Error('schedule must not run') },
      explicitShape: 'child-preset',
    })
    await expect(orch.waitShape()).resolves.toBe('child-preset')
  })

  it('PENDING → the promise parks, the FIRST discriminating poll resolves it', async () => {
    const scheduled: Array<() => void> = []
    const orch = createShapeRegistrationOrchestrator({
      log: () => {},
      readSubagents: () => ({ startActivation: () => {} }),
      schedule: (fn) => { scheduled.push(fn); return 0 },
    })
    orch.arm()
    const parked = orch.waitShape()
    let settledEarly = false
    void parked.then(() => { settledEarly = true })
    await Promise.resolve()
    expect(settledEarly).toBe(false) // NEVER resolves while pending
    scheduled.shift()!() // poll 1 discriminates → settled, chain over
    await expect(parked).resolves.toBe('child-preset')
    expect(scheduled).toHaveLength(0)
  })

  it('FAILED → resolves UNDEFINED AT THE CEILING (a wrong shape is never handed out)', async () => {
    const scheduled: Array<() => void> = []
    const orch = createShapeRegistrationOrchestrator({
      log: () => {},
      readSubagents: () => undefined,
      schedule: (fn) => { scheduled.push(fn); return 0 },
    })
    orch.arm()
    const parked = orch.waitShape()
    let polls = 0
    // An unreachable face re-arms: the promise parks until the ceiling, then
    // resolves UNDEFINED — fail-loud semantics byte-kept, just bounded.
    while (scheduled.length > 0 && polls < 4096) { scheduled.shift()!(); polls += 1 }
    expect(polls).toBe(Math.ceil(8000 / RUNTIME_SHAPE_POLL_MS))
    await expect(parked).resolves.toBeUndefined()
    expect(orch.service.shape).toBe(RUNTIME_SHAPE_FAILED)
  })
})
