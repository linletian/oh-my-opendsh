// T4-B1b — runtime-shape.ts unit tests (fake, zero boot).
// Pins: mutually exclusive discrimination (三态), explicit-config免探测, the
// marker contract, and the bounded settled probe's fail-loud branches.
import { describe, expect, it, vi } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createShapeRegistrationOrchestrator,
  RUNTIME_SHAPE_FAILED,
  RUNTIME_SHAPE_PENDING,
  discriminateRuntimeShape,
  formatChildPresetFailedLine,
  formatChildPresetRegisteredLine,
  formatRuntimeShapeFailedLine,
  formatRuntimeShapeLine,
  resolveExplicitRuntimeShape,
} from '../../patches/omo-dsh/omo-agents/src/runtime-shape'
// The render outlet the SCRIPTS call (doctor-lite.mjs / run-proofs.sh). The
// slot discipline below is the tester D-1 fix: `shape` is the 5th parameter.
import { syncConcertoPreset } from '../../patches/omo-dsh/omo-agents/src/concerto-preset'

describe('discriminateRuntimeShape — 三态互斥判别 (q15)', () => {
  it('startActivation only → child-preset', () => {
    expect(discriminateRuntimeShape({ startActivation: () => {} })).toBe('child-preset')
  })

  it('startContinuable only → legacy', () => {
    expect(discriminateRuntimeShape({ startContinuable: () => {} })).toBe('legacy')
  })

  it('both present → undefined (discrimination failed, never a guess)', () => {
    expect(discriminateRuntimeShape({
      startActivation: () => {},
      startContinuable: () => {},
    })).toBeUndefined()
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
  it('accepts the two real shapes from config', () => {
    expect(resolveExplicitRuntimeShape({ runtimeShape: 'legacy' }, {})).toBe('legacy')
    expect(resolveExplicitRuntimeShape({ runtimeShape: 'child-preset' }, {})).toBe('child-preset')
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

describe('settled probe — arm() branches', () => {
  function harness() {
    const lines: string[] = []
    const scheduled: Array<() => void> = []
    const face: { current: unknown } = { current: undefined }
    const orch = createShapeRegistrationOrchestrator({
      log: (l) => lines.push(l),
      readSubagents: () => face.current,
      schedule: (fn) => { scheduled.push(fn); return 0 },
    })
    return { lines, scheduled, face, orch }
  }

  it('pending before settle; probe child-preset at settle, marker printed', () => {
    const { lines, scheduled, face, orch } = harness()
    expect(orch.service.shape).toBe(RUNTIME_SHAPE_PENDING)
    orch.arm()
    expect(scheduled).toHaveLength(1)
    face.current = { startActivation: () => {} }
    scheduled[0]!()
    expect(orch.service.shape).toBe('child-preset')
    expect(orch.service.source).toBe('probe')
    expect(lines).toContain('[omo-agents] runtime shape=child-preset (source=probe)')
  })

  it('unreachable face at settle → FAILED marker, shape never registered-any', () => {
    const { lines, scheduled, orch } = harness()
    orch.arm()
    scheduled[0]!()
    expect(orch.service.shape).toBe(RUNTIME_SHAPE_FAILED)
    expect(lines.some((l) => l.startsWith('[omo-agents] runtime shape FAILED:')))
      .toBe(true)
  })

  it('non-exclusive face → FAILED', () => {
    const { lines, scheduled, face, orch } = harness()
    face.current = { startActivation: () => {}, startContinuable: () => {} }
    orch.arm()
    scheduled[0]!()
    expect(orch.service.shape).toBe(RUNTIME_SHAPE_FAILED)
    expect(lines.some((l) => l.includes('mutually exclusive'))).toBe(true)
  })

  it('explicit shape skips the probe entirely (arm schedules nothing)', () => {
    const scheduled: Array<() => void> = []
    const orch = createShapeRegistrationOrchestrator({
      log: () => {},
      readSubagents: () => { throw new Error('probe must not run') },
      schedule: () => { throw new Error('schedule must not run') },
      explicitShape: 'legacy',
    })
    expect(orch.service).toEqual({ shape: 'legacy', source: 'explicit' })
    expect(() => orch.arm()).not.toThrow()
    expect(scheduled).toHaveLength(0)
  })

  it('arm is idempotent', () => {
    const { scheduled, orch } = harness()
    orch.arm()
    orch.arm()
    expect(scheduled).toHaveLength(1)
  })

  it('vi fake timers accept the default settle window (8000ms precedent)', () => {
    vi.useFakeTimers()
    try {
      const lines: string[] = []
      const orch = createShapeRegistrationOrchestrator({
        log: (l) => lines.push(l),
        readSubagents: () => ({ startContinuable: () => {} }),
      })
      orch.arm()
      vi.advanceTimersByTime(8000)
      expect(orch.service.shape).toBe('legacy')
      expect(lines).toContain('[omo-agents] runtime shape=legacy (source=probe)')
    } finally {
      vi.useRealTimers()
    }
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

  it('the 4-slot form is the FALSE GREEN it was: the request lands in `inputs` and renders legacy', () => {
    // Diagnostic companion to the test above: it pins WHY the fix was needed,
    // so nobody "simplifies" the call back to four arguments. `shape` in the
    // 4th slot lands in ConcertoRenderInputs (no such key), `opts` defaults,
    // and the render stays legacy — the exact defect tester D-1 registered at
    // scripts/doctor-lite.mjs and scripts/run-proofs.sh.
    const buggy = renderCount('buggy')
    expect(buggy.agentPreset).toBe(0)
    expect(buggy.trio).toBeGreaterThan(0)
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

  it('PENDING → the promise parks, the settle resolves it with the probed shape', async () => {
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
    scheduled[0]!()
    await expect(parked).resolves.toBe('child-preset')
  })

  it('FAILED → resolves UNDEFINED (a wrong shape is never handed out)', async () => {
    const scheduled: Array<() => void> = []
    const orch = createShapeRegistrationOrchestrator({
      log: () => {},
      readSubagents: () => undefined,
      schedule: (fn) => { scheduled.push(fn); return 0 },
    })
    orch.arm()
    const parked = orch.waitShape()
    scheduled[0]!()
    await expect(parked).resolves.toBeUndefined()
    expect(orch.service.shape).toBe(RUNTIME_SHAPE_FAILED)
  })
})
