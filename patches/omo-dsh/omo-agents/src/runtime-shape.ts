// runtime-shape.ts — T4-B1b (phase6.5-plan.md §4.3 R2-H-4; q15 contract).
// The ONE shape resolution point + the registration orchestration that runs
// AFTER it. Pure discrimination, settled probe, ordered disposers.
//
// WHY HERE (q1/q15 measured, not assumed):
//   * `ctx.get('subagents')` / `agentPresets` are UNREACHABLE in apply()'s
//     synchronous stretch on both pinned runtimes (T1-B2a ④) — so the
//     discrimination read is a BOUNDED POLLED read, not a synchronous one.
//     T4-B2a fix round: the poll interval is RUNTIME_SHAPE_POLL_MS = 250ms
//     and the ceiling is the ROUTE_PROVIDER_CHECK_SETTLE_MS = 8000ms
//     precedent (same measured boot timeline: services land ~3.1–3.3s). The
//     earlier design took ONE read at the 8s ceiling, which was correct but
//     8s late; the poll decides at the first tick that answers (measured
//     3.1–3.4s), and still fails loud at the ceiling when nothing ever
//     discriminates.
//   * The discriminator is the mutually exclusive face pair
//     `startActivation` ↔ `startContinuable` (q15: rc.2 answers
//     child-preset, 0.2.0 answers legacy, exclusivity reproduced on both).
//     BOTH present or BOTH absent = discrimination failure → we NEVER
//     register a wrong shape: loud FAILED marker, zero registration.
//   * An EXPLICIT `runtimeShape` ('legacy' | 'child-preset', via plugin
//     config or OMO_RUNTIME_SHAPE) skips the probe entirely (source
//     ='explicit'); 'auto'/absent means probe. "探测不可得时必须显式配置"
//     (plan §4.3) is the FAILED branch, never a silent default.
//
// REGISTRATION ORDER (mainline ruling T4-B1b ②): leaf presets in roster
// order → atlas (the orchestrator seat, registered after the leaves it
// delegates to) → concerto = 11 registrations, ONE disposer per preset held
// in an ordered list, RELEASED IN REVERSE. The registration phase only
// prints roster READBACK markers (`registered: id=… broken=absent`) —
// `resolve` is NEVER called here (R2-H-2: diagnostic may await the loader
// and must not run inside a Host row activation; reference health is a
// post-boot probe concern, plan §4.3).
//
// cordis disposer discipline (arbitration #4 kept): every disposer is
// returned to the inject callback so cordis collects it as the injected
// child fiber's disposal; the held list is the ordered diagnostic/TEST face
// (`releaseAllRegistrations`). Disposers are idempotent (registry :86-88),
// so no once guard is added anywhere.

import { DELEGATION_ENTRIES } from './roster.ts'
import {
  buildChildPresetDefinitions,
  type ChildPresetDefinition,
} from './child-presets.ts'
import {
  CONCERTO_PRESET_ID,
  CONCERTO_REGISTER_FACE_ABSENT_LINE,
  CONCERTO_TEMPLATE_DIR,
  formatBrokenVerdict,
  formatConcertoRosterLine,
  hasAgentPresetsRegisterFace,
  registerConcertoPreset,
  type AgentPresetsRegisterLike,
  type ConcertoCompositionShape,
  type PresetDisposer,
  type RosterRowLike,
} from './concerto-preset.ts'
import { describeError, ROUTE_PROVIDER_CHECK_SETTLE_MS } from './boot-markers.ts'

/** The shape vocabulary — SAME tokens as `ConcertoCompositionShape` (B1a). */
export type RuntimeShape = ConcertoCompositionShape

/** How the shape was obtained: an explicit statement, or the settled probe. */
export type RuntimeShapeSource = 'explicit' | 'probe'

/** The transient token the held service value carries before the probe lands. */
export const RUNTIME_SHAPE_PENDING = 'pending'

/** The transient token after a FAILED discrimination — never a wrong shape. */
export const RUNTIME_SHAPE_FAILED = 'failed'

/**
 * The shape-probe poll interval (T4-B2a fix round). The discrimination read
 * repeats every this many ms up to the `settleMs` ceiling; 250ms costs ~13
 * extra `ctx.get` calls across the measured 3.1–3.3s ready window and buys
 * ~4.9s off every boot that previously sat at the 8000ms ceiling.
 */
export const RUNTIME_SHAPE_POLL_MS = 250

/** The service value `omo-agents` provides under `omoRuntimeShape` (q15):
 * a MUTABLE holder — the producer mutates shape/source at resolution, the
 * consumers read `ctx.get`/the injected property (q15: the accessor at the
 * inject instant is unreliable; consumers re-read, we never rely on `set`
 * re-firing callbacks). */
export interface RuntimeShapeService {
  shape: RuntimeShape | RuntimeShapePendingToken
  source: RuntimeShapeSource | RuntimeShapePendingToken
}

type RuntimeShapePendingToken = typeof RUNTIME_SHAPE_PENDING | typeof RUNTIME_SHAPE_FAILED

/**
 * The mutually exclusive discriminator (q15): `startActivation` present AND
 * `startContinuable` absent → 'child-preset'; `startContinuable` present AND
 * `startActivation` absent → 'legacy'; both or neither → undefined (the
 * caller must fail loud, NEVER pick a default).
 */
export function discriminateRuntimeShape(face: unknown): RuntimeShape | undefined {
  if (face === null || typeof face !== 'object') return undefined
  const f = face as Record<string, unknown>
  const activation = typeof f.startActivation === 'function'
  const continuable = typeof f.startContinuable === 'function'
  if (activation === continuable) return undefined
  return activation ? 'child-preset' : 'legacy'
}

/**
 * The explicit-config reader: a plugin config `runtimeShape` field or the
 * OMO_RUNTIME_SHAPE env var, ONLY accepting the two real shapes. 'auto' or
 * anything else means "probe" (undefined) — an unrecognized explicit value
 * is NOT silently legacy, the probe (or its FAILED marker) owns the call.
 */
export function resolveExplicitRuntimeShape(
  config: unknown,
  env: Record<string, string | undefined> = process.env,
): RuntimeShape | undefined {
  const raw = (config !== null && typeof config === 'object'
    && typeof (config as { runtimeShape?: unknown }).runtimeShape === 'string')
    ? (config as { runtimeShape: string }).runtimeShape
    : env.OMO_RUNTIME_SHAPE
  return raw === 'legacy' || raw === 'child-preset' ? raw : undefined
}

/** Success marker: `[omo-agents] runtime shape=<shape> (source=<source>)`. */
export function formatRuntimeShapeLine(shape: string, source: string): string {
  return `[omo-agents] runtime shape=${shape} (source=${source})`
}

/** FAILED marker: discrimination failed / service unreachable / face absent. */
export function formatRuntimeShapeFailedLine(reason: string): string {
  return `[omo-agents] runtime shape FAILED: ${reason}`
}

/** Per-preset readback marker (registration phase, NO resolve — R2-H-2). */
export function formatChildPresetRegisteredLine(id: string, broken: string | undefined): string {
  return `[omo-agents] child preset registered: id=${id} broken=${formatBrokenVerdict(broken)}`
}

/** Per-preset loud-but-non-fatal registration/readback failure marker. */
export function formatChildPresetFailedLine(id: string, reason: string): string {
  return `[omo-agents] child preset register FAILED: id=${id}: ${reason}`
}

export interface ShapeOrchestratorDeps {
  log: (line: string) => void
  /** Reads the `subagents` service face at each poll tick (`ctx.get('subagents')`). */
  readSubagents: () => unknown
  /** An explicit shape statement (config/env) — skips the probe when set. */
  explicitShape?: RuntimeShape
  /** The bounded ceiling of the poll window — defaults to the 8000ms
   * route-check precedent. T4-B2a fix round: it is a CEILING, not the
   * discrimination instant (see `pollMs`). */
  settleMs?: number
  /** The poll interval inside the ceiling (T4-B2a fix round). The face is
   * re-read every `pollMs` and the shape is decided at the FIRST tick that
   * answers — the measured ready point is ≈3.1–3.3s, so one settled read at
   * the 8s ceiling threw away ≈4.9s of every boot before registration could
   * even start. Fail-loud semantics are unchanged: the ceiling is still
   * `settleMs`, and a window that never discriminates still ends in the
   * loud FAILED marker with zero registration. */
  pollMs?: number
  /** Timer seam for fake-timer tests (default: setTimeout). */
  schedule?: (fn: () => void, ms: number) => unknown
  /** Definitions seam (default: the real pure builder; tests may substitute). */
  buildChildDefs?: () => readonly ChildPresetDefinition[]
  /** The seat whose child preset registers LAST before concerto. */
  orchestratorSeatId?: string
}

export interface ShapeOrchestrator {
  /** The mutable service value provided under `omoRuntimeShape`. */
  readonly service: RuntimeShapeService
  /** Arm the settled probe (no-op when an explicit shape already resolved). */
  arm(): void
  /** Resolves when the shape settles; FAILED/unreachable ⇒ undefined. The
   * inject callback awaits this ONLY on probe-armed hosts — hosts lacking
   * the probe face fall back to 'legacy' synchronously and never wait. */
  waitShape(): Promise<RuntimeShape | undefined>
  /** Hand the inject-held `agentPresets` handle over; runs orchestration
   * once BOTH shape and handle are present. */
  attachAgentPresets(handle: unknown): Promise<void>
  /** The ordered held disposers (diagnostic face). */
  heldRegistrations(): readonly PresetDisposer[]
  /** TEST-ONLY release in REVERSE registration order (production release
   * rides the inject child-fiber return of `releaseAllRegistrations` — the
   * same one disposer per register, idempotent, no once guard). */
  releaseAllRegistrations(): Promise<void>
}

/**
 * The single orchestrator instance index.ts creates once per apply().
 * Resolution states: pending → (explicit | probe | failed). Registration
 * NEVER starts before the shape resolves, and NEVER starts on 'failed'.
 */
export function createShapeRegistrationOrchestrator(deps: ShapeOrchestratorDeps): ShapeOrchestrator {
  const { log } = deps
  const settleMs = deps.settleMs ?? ROUTE_PROVIDER_CHECK_SETTLE_MS
  const pollMs = deps.pollMs ?? RUNTIME_SHAPE_POLL_MS
  const schedule = deps.schedule ?? ((fn: () => void, ms: number) => setTimeout(fn, ms))
  const buildChildDefs = deps.buildChildDefs ?? (() => buildChildPresetDefinitions())
  const orchestratorSeatId = deps.orchestratorSeatId ?? 'atlas'

  const service: RuntimeShapeService
    = deps.explicitShape !== undefined
      ? { shape: deps.explicitShape, source: 'explicit' }
      : { shape: RUNTIME_SHAPE_PENDING, source: RUNTIME_SHAPE_PENDING }

  const disposers: PresetDisposer[] = []
  let presets: AgentPresetsRegisterLike | undefined
  let armed = false
  let orchestrationStarted = false
  const shapeWaiters: Array<(shape: RuntimeShape | undefined) => void> = []
  function notifyWaiters(): void {
    const done = shapeWaiters.splice(0, shapeWaiters.length)
    for (const w of done) {
      w(service.shape === RUNTIME_SHAPE_PENDING ? undefined
        : service.shape === RUNTIME_SHAPE_FAILED ? undefined
          : service.shape)
    }
  }

  function markFailed(reason: string): void {
    service.shape = RUNTIME_SHAPE_FAILED
    service.source = RUNTIME_SHAPE_FAILED
    log(formatRuntimeShapeFailedLine(reason))
    notifyWaiters()
  }

  function settledList(handle: AgentPresetsRegisterLike): Promise<RosterRowLike[]> {
    // The documented two-read settle discipline (T1 Q-3 §1.4: a first
    // `list()` can be empty at the instant rows land). Bounded: one re-read.
    return handle.list().then(async (roster) => {
      if (roster.length > 0) return roster
      await new Promise((r) => setTimeout(r, 0))
      return handle.list()
    })
  }

  async function registerChild(
    handle: AgentPresetsRegisterLike,
    def: ChildPresetDefinition,
  ): Promise<void> {
    let disposer: PresetDisposer | undefined
    try {
      disposer = await handle.register({
        id: def.id,
        ...(def.name === undefined ? {} : { name: def.name }),
        ...(def.description === undefined ? {} : { description: def.description }),
        ...(def.order === undefined ? {} : { order: def.order }),
        plugins: def.plugins,
      })
    } catch (err) {
      if (disposer !== undefined) disposers.push(disposer)
      log(formatChildPresetFailedLine(def.id, describeError(err)))
      return
    }
    if (disposer !== undefined) disposers.push(disposer)
    try {
      const roster = await settledList(handle)
      const entry = roster.find((row) => row?.id === def.id)
      if (entry === undefined) {
        log(formatChildPresetFailedLine(def.id, 'roster readback has no entry after register resolved'))
      } else if (entry.broken !== undefined) {
        log(formatChildPresetFailedLine(def.id, `roster readback marks it broken: ${formatBrokenVerdict(entry.broken)}`))
      } else {
        log(formatChildPresetRegisteredLine(def.id, entry.broken))
      }
    } catch (err) {
      log(formatChildPresetFailedLine(def.id, `roster readback FAILED: ${describeError(err)}`))
    }
  }

  async function orchestrate(handle: AgentPresetsRegisterLike): Promise<void> {
    if (service.shape === 'child-preset') {
      // NEW shape: 10 leaf presets in roster order → atlas (its delegation
      // group references the leaves) → concerto. 11 disposers, ordered.
      const defs = buildChildDefs()
      const indexBySeat = new Map(DELEGATION_ENTRIES.map((entry, i) => [entry.id, i]))
      const atlasIndex = indexBySeat.get(orchestratorSeatId) ?? -1
      const ordered: ChildPresetDefinition[] = []
      defs.forEach((def, i) => {
        if (i !== atlasIndex) ordered.push(def)
      })
      if (atlasIndex >= 0 && defs[atlasIndex] !== undefined) ordered.push(defs[atlasIndex])
      for (const def of ordered) await registerChild(handle, def)
      const disposer = await registerConcertoPreset(handle, log, CONCERTO_TEMPLATE_DIR, undefined, {}, { shape: 'child-preset' })
      if (disposer !== undefined) disposers.push(disposer)
    } else {
      // LEGACY shape: the pre-T4-B1b byte path — one concerto register
      // (default opts), then the settled roster line. Zero behaviour change.
      const disposer = await registerConcertoPreset(handle, log, CONCERTO_TEMPLATE_DIR)
      if (disposer !== undefined) disposers.push(disposer)
    }
    try {
      const roster: RosterRowLike[] = await handle.list()
      if (roster.length === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0))
        roster.splice(0, roster.length, ...(await handle.list()))
      }
      // `formatConcertoRosterLine` requires rows with a real id — registry
      // rows always carry one (:156-162); rows without are not printable.
      log(formatConcertoRosterLine(roster.filter((row) => typeof row.id === 'string')
        .map((row) => ({ id: row.id as string, ...(row.broken === undefined ? {} : { broken: row.broken }) }))))
    } catch (err) {
      log(`[omo-agents] concerto roster FAILED: ${describeError(err)}`)
    }
  }

  async function maybeOrchestrate(): Promise<void> {
    if (orchestrationStarted) return
    if (service.shape === RUNTIME_SHAPE_PENDING || service.shape === RUNTIME_SHAPE_FAILED) return
    if (presets === undefined) return // shape resolved first: the inject callback runs it
    orchestrationStarted = true
    await orchestrate(presets)
  }

  return {
    service,
    waitShape() {
      return new Promise<RuntimeShape | undefined>((resolve) => {
        if (service.shape !== RUNTIME_SHAPE_PENDING) {
          resolve(service.shape === RUNTIME_SHAPE_FAILED ? undefined : service.shape)
          return
        }
        shapeWaiters.push(resolve)
      })
    },
    arm() {
      if (armed || service.source === 'explicit') return
      armed = true
      let attempts = 0
      // BOUNDED POLL (T4-B2a fix round): the face is re-read every `pollMs`;
      // the FIRST tick whose discriminator answers settles the shape and fires
      // registration. The ceiling is still `settleMs` — a window that never
      // discriminates ends in the SAME loud FAILED + zero registration, now
      // naming the last observed reason and the poll count.
      const attempt = (): void => {
        attempts += 1
        const elapsedMs = attempts * pollMs
        let reason: string
        try {
          const face = deps.readSubagents()
          if (face === null || face === undefined) {
            reason = 'subagents service unreachable at this poll'
          } else {
            const shape = discriminateRuntimeShape(face)
            if (shape !== undefined) {
              service.shape = shape
              service.source = 'probe'
              log(formatRuntimeShapeLine(shape, 'probe'))
              notifyWaiters()
              void maybeOrchestrate()
              return
            }
            reason = 'discriminator not mutually exclusive: startActivation/startContinuable both present or both absent'
          }
        } catch (err) {
          reason = `subagents poll read FAILED: ${describeError(err)}`
        }
        if (elapsedMs >= settleMs) {
          markFailed(`${reason} — ceiling ${String(settleMs)}ms reached after `
            + `${String(attempts)} polls of ${String(pollMs)}ms; `
            + 'configure runtimeShape explicitly (plan §4.3)')
          return
        }
        schedule(attempt, pollMs)
      }
      schedule(attempt, pollMs)
    },
    async attachAgentPresets(handle: unknown) {
      if (!hasAgentPresetsRegisterFace(handle)) {
        // The face-absent shape keeps its own named marker (P4.5-T13 kept).
        if (handle === null || handle === undefined) {
          log(formatRuntimeShapeFailedLine('agentPresets inject delivered no handle'))
        } else {
          log(CONCERTO_REGISTER_FACE_ABSENT_LINE)
        }
        return
      }
      presets = handle as AgentPresetsRegisterLike
      await maybeOrchestrate()
    },
    heldRegistrations() {
      return disposers
    },
    async releaseAllRegistrations() {
      // REVERSE order; idempotent disposers, no once guard (registry :86-88).
      for (const disposer of disposers.slice().reverse()) {
        try {
          await disposer()
        } catch (err) {
          log(`[omo-agents] registration dispose FAILED: ${describeError(err)}`)
        }
      }
    },
  }
}

/** The service name — the ONE string both sides spell through this export. */
export const RUNTIME_SHAPE_SERVICE = 'omoRuntimeShape'

/** Guard: the concerto preset id stays the conductor's own row id (used by
 * tests to assert the ordered held list ends at the conductor register). */
export const CONDUCTOR_PRESET_ID = CONCERTO_PRESET_ID
