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
//   * T12b-B1a (DP-1/DP-2 ruling): the discriminator is the SINGLE face
//     `startActivation` → 'child-preset'. Its absence — including a 0.2.0
//     host carrying only `startContinuable` — is discrimination failure:
//     loud FAILED marker, zero registration. The legacy arm is DELETED; an
//     old host is not mountable and never silently rides a wrong shape.
//   * An EXPLICIT `runtimeShape` ('child-preset', via plugin config or
//     OMO_RUNTIME_SHAPE) skips the probe entirely (source ='explicit');
//     an explicit 'legacy' is NAMED-rejected (RUNTIME_SHAPE_LEGACY_REJECTED
//     _LINE) and lands on the FAILED branch; 'auto'/absent means probe.
//     "探测不可得时必须显式配置" (plan §4.3) is the FAILED branch, never a
//     silent default.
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
// ATOMIC COMPOSITION (F5, ARB-4 D2 业主决策② 2026-12-10): the 11 seats are
// ONE product surface. A required child seat whose register THROWS, whose
// roster readback is ABSENT, or whose readback carries `broken` fails the
// WHOLE composition — the pre-F5 arm that logged the per-seat FAILED line
// and continued to register the Concerto is DELETED. The failing seat's
// named problem (per-seat marker first, then the `child composition
// rollback:` verdict line) ends the orchestration: every already-registered
// child is released in REVERSE registration order along the same disposer
// discipline, the Concerto is NEVER registered (it is attempted only after
// all 10 children read back healthy), and the composition exposes ZERO
// registrations — the same born-FAILED/zero-registration fail-loud semantics
// DP-2 gives for a host whose SHAPE cannot settle. The two are distinct
// verdicts: DP-2's FAILED is the host-capability discrimination (an 0.2.0
// host path, untouched); a child failure keeps the settled host shape and
// fails the COMPOSITION (`compositionProblem()`). All-or-nothing both ways,
// never a half-registered face dressed up as health.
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
  CONCERTO_REGISTER_FAILED_PREFIX,
  CONCERTO_TEMPLATE_DIR,
  formatBrokenVerdict,
  formatConcertoRegisteredLine,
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
 * T12b-B1a single-shape discriminator (DP-1/DP-2 ruling 2026-12-08):
 * `startActivation` present → 'child-preset'; anything else — including a
 * 0.2.0 host whose face only carries `startContinuable` — → undefined, which
 * ends in the loud FAILED marker with ZERO registration. The legacy
 * startContinuable arm is DELETED: an old host is NOT mountable any more,
 * and an old host must never silently ride a wrong shape.
 */
export function discriminateRuntimeShape(face: unknown): RuntimeShape | undefined {
  if (face === null || typeof face !== 'object') return undefined
  const f = face as Record<string, unknown>
  return typeof f.startActivation === 'function' ? 'child-preset' : undefined
}

/** The named rejection line for an explicit `legacy` statement after T12b. */
export const RUNTIME_SHAPE_LEGACY_REJECTED_LINE
  = '[omo-agents] runtimeShape explicit legacy REJECTED: the 0.2.0 legacy form '
  + 'was deleted at T12b — configure runtimeShape: child-preset'

/**
 * True when config/env explicitly states the deleted 'legacy' shape — the
 * caller names the rejection (RUNTIME_SHAPE_LEGACY_REJECTED_LINE) instead of
 * letting it drift into the probe.
 */
export function explicitLegacyRequested(
  config: unknown,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const raw = (config !== null && typeof config === 'object'
    && typeof (config as { runtimeShape?: unknown }).runtimeShape === 'string')
    ? (config as { runtimeShape: string }).runtimeShape
    : env.OMO_RUNTIME_SHAPE
  return raw === 'legacy'
}

/**
 * The explicit-config reader: a plugin config `runtimeShape` field or the
 * OMO_RUNTIME_SHAPE env var, ONLY accepting the ONE real shape
 * 'child-preset'. 'auto', 'legacy' (deleted) or anything else means "probe"
 * (undefined) — an explicit 'legacy' is named by explicitLegacyRequested +
 * RUNTIME_SHAPE_LEGACY_REJECTED_LINE at the call site, never silently auto.
 */
export function resolveExplicitRuntimeShape(
  config: unknown,
  env: Record<string, string | undefined> = process.env,
): RuntimeShape | undefined {
  const raw = (config !== null && typeof config === 'object'
    && typeof (config as { runtimeShape?: unknown }).runtimeShape === 'string')
    ? (config as { runtimeShape: string }).runtimeShape
    : env.OMO_RUNTIME_SHAPE
  return raw === 'child-preset' ? raw : undefined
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

/** Per-preset registration/readback failure marker — under the F5/ARB-4 D2
 * atomic semantics this line is the per-seat TRIGGER of the composition
 * rollback (it never rides on as a logged-but-continued registration). */
export function formatChildPresetFailedLine(id: string, reason: string): string {
  return `[omo-agents] child preset register FAILED: id=${id}: ${reason}`
}

/** The atomic-composition marker prefix (F5/ARB-4 D2) — the ONE spelling the
 * formatter builds and the tests grep whole, never as a prefix collision. */
export const CHILD_COMPOSITION_ROLLBACK_PREFIX
  = '[omo-agents] child composition rollback: '

/**
 * The atomic rollback verdict line (F5, ARB-4 D2 业主决策②): names the
 * FAILING SEAT, the reason, and states the whole-composition disposition —
 * already-registered children released in REVERSE order, concerto NOT
 * registered, zero registration exposed. The per-seat FAILED marker above
 * still fires first at its own detection point (the seat is named there
 * byte-for-byte); this line is the composition-level verdict that replaces
 * the pre-F5 "log it and keep registering" behaviour.
 */
export function formatChildCompositionRollbackLine(
  seatId: string,
  reason: string,
  releasedCount: number,
  // F5-R2 MINOR-3 (status-dependent, replaces the F5 one-size sentence): TRUE
  // when the CONDUCTOR itself sits in the released set (the D1/F5b arm — the
  // concerto register RESOLVED, readback judged it broken, its disposer was
  // held first at :467). On that arm "concerto NOT registered" was FALSE (the
  // row was live and then released) and "child preset(s)" miscounted the
  // conductor as a child — both corrected by deriving the sentence from state.
  conductorReleased = false,
): string {
  return `${CHILD_COMPOSITION_ROLLBACK_PREFIX}seat=${seatId} FAILED (${reason}) — `
    + `releasing ${String(releasedCount)} registered seat(s) in REVERSE order, `
    + (conductorReleased
      ? 'concerto registered-then-released, zero registration exposed post-rollback (atomic composition, ARB-4 D2)'
      : 'concerto NOT registered, zero registration exposed (atomic composition, ARB-4 D2)')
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
  /** T12b-B1a (DP-2): when set, the orchestrator is born FAILED with this
   * reason — fail-loud, zero registration, no probe. This is how a host
   * without the provide/get faces, a catch-branch shape-undetermined state,
   * and an explicit deleted-'legacy' statement all express "NOT mountable":
   * the legacy fallback arm is DELETED, never a silent default. */
  initialFailureReason?: string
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
   * inject callback awaits this ONLY on probe-armed hosts — hosts whose
   * shape cannot settle end in FAILED with zero registration (T12b-B1a
   * deleted the legacy synchronous fallback). */
  waitShape(): Promise<RuntimeShape | undefined>
  /** Hand the inject-held `agentPresets` handle over; runs orchestration
   * once BOTH shape and handle are present. */
  attachAgentPresets(handle: unknown): Promise<void>
  /** The ordered held disposers (diagnostic face). Empty after an F5/ARB-4
   * D2 rollback — the composition exposes ZERO registrations. */
  heldRegistrations(): readonly PresetDisposer[]
  /** TEST-ONLY release in REVERSE registration order (production release
   * rides the inject child-fiber return of `releaseAllRegistrations` — the
   * same one disposer per register, idempotent, no once guard). */
  releaseAllRegistrations(): Promise<void>
  /** F5/ARB-4 D2: the composition verdict — `undefined` while the seat
   * registration has never failed; `seat=<id>: <reason>` once a required
   * seat failed and the atomic rollback fired. NEVER a guess: absent on a
   * healthy run, present and NAMED on a rolled-back one. Distinct from
   * `service.shape` (the host-capability discrimination, DP-2), which a
   * child failure does not rewrite. */
  compositionProblem(): string | undefined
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
    = deps.initialFailureReason !== undefined
      // T12b-B1a (DP-2): born FAILED — fail-loud, zero registration. The
      // caller logs the reason; arm/attach never move it off FAILED.
      ? { shape: RUNTIME_SHAPE_FAILED, source: RUNTIME_SHAPE_FAILED }
      : deps.explicitShape !== undefined
        ? { shape: deps.explicitShape, source: 'explicit' }
        : { shape: RUNTIME_SHAPE_PENDING, source: RUNTIME_SHAPE_PENDING }

  const disposers: PresetDisposer[] = []
  /** Parallel seat names for the disposer list (MINOR-1 naming; pushed at the
   *  SAME sites as the disposers, spliced together at rollback). */
  const disposerSeats: string[] = []
  let presets: AgentPresetsRegisterLike | undefined
  let armed = false
  let orchestrationStarted = false
  // F5/ARB-4 D2: the composition verdict — undefined = never rolled back /
  // healthy so far; set by rollbackComposition to the NAMED seat+reason of
  // the failing seat. Distinct from `service.shape`, which is the HOST
  // capability discrimination (DP-2) and never rewritten by a child failure.
  let compositionProblem: string | undefined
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

  /**
   * F5/ARB-4 D2 atomic registration of ONE seat, judged by READBACK. Any of
   * the three failure faces — register() throws, roster readback ABSENT, or
   * roster readback carrying `broken` (T1-B2b: broken present IS the red) —
   * fires the per-seat FAILED marker and returns a NAMED problem for the
   * caller's composition rollback. The pre-F5 arm that logged the line and
   * kept registering is DELETED; health is PROVEN or the seat has failed,
   * never assumed. The disposer of a register that resolved is held even when
   * the verdict fails, so the rollback releases the failing seat too.
   */
  async function registerChild(
    handle: AgentPresetsRegisterLike,
    def: ChildPresetDefinition,
  ): Promise<string | undefined> {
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
      const reason = `register threw: ${describeError(err)}`
      log(formatChildPresetFailedLine(def.id, describeError(err)))
      return reason
    }
    if (disposer !== undefined) { disposers.push(disposer); disposerSeats.push(def.id) }
    let roster: RosterRowLike[]
    try {
      roster = await settledList(handle)
    } catch (err) {
      const reason = `roster readback FAILED: ${describeError(err)}`
      log(formatChildPresetFailedLine(def.id, reason))
      return reason
    }
    const entry = roster.find((row) => row?.id === def.id)
    if (entry === undefined) {
      const reason = 'roster readback has no entry after register resolved'
      log(formatChildPresetFailedLine(def.id, reason))
      return reason
    }
    if (entry.broken !== undefined) {
      const reason = `roster readback marks it broken: ${formatBrokenVerdict(entry.broken)}`
      log(formatChildPresetFailedLine(def.id, reason))
      return reason
    }
    log(formatChildPresetRegisteredLine(def.id, entry.broken))
    return undefined
  }

  /**
   * The atomic rollback (F5/ARB-4 D2): release every already-registered
   * preset in REVERSE registration order — the same T4 disposer discipline,
   * the same idempotent no-once-guard disposers — then clear the held list
   * so the composition exposes ZERO registrations. Only ever reached BEFORE
   * the concerto register (the conductor registers last, after all 10
   * children read back healthy) or the moment its own outlet verdict says
   * the conductor did not mount; a failing seat never exposes a half face.
   */
  async function rollbackComposition(
    seatId: string,
    reason: string,
    conductorReleased = false,
  ): Promise<void> {
    const releasing = disposers.slice().reverse()
    const releasingSeats = disposerSeats.slice().reverse()
    compositionProblem = `seat=${seatId}: ${reason}`
    log(formatChildCompositionRollbackLine(seatId, reason, releasing.length, conductorReleased))
    for (const [i, disposer] of releasing.entries()) {
      try {
        await disposer()
      } catch (err) {
        // MINOR-1 (F5-R2): the failing disposer is NAMED by seat — a silent
        // swallow hid WHICH release failed; the line names it, and the loop
        // CONTINUES (fail-open per disposer: one stuck release must not park
        // the remaining seats — the others still go down in reverse).
        log(`[omo-agents] child composition rollback dispose FAILED: seat=${releasingSeats[i]}: ${describeError(err)}`)
      }
    }
    disposers.length = 0
    disposerSeats.length = 0
  }

  /**
   * T12b-B1a single-form orchestration, ATOMIC since F5/ARB-4 D2: 10 leaf
   * presets in roster order → atlas (its delegation group references the
   * leaves) → concerto. 11 disposers, ordered; a seat that fails flips the
   * WHOLE composition into reverse-order rollback (see rollbackComposition).
   * The legacy else arm (single byte-path register) is DELETED — shape can
   * only be 'child-preset' once it settles at all; anything else never
   * reaches orchestration (FAILED = zero registration). NEVER throws: an
   * unexpected escape would leave a half-registered face exposed, so the
   * outermost guard rolls back whatever is held and names the crash.
   */
  async function orchestrate(handle: AgentPresetsRegisterLike): Promise<void> {
    try {
      // T12b-B1a single-form orchestration: 10 leaf presets in roster order →
      // atlas (its delegation group references the leaves) → concerto. 11
      // disposers, ordered. The legacy else arm (single byte-path register) is
      // DELETED — shape can only be 'child-preset' once it settles at all;
      // anything else never reaches orchestration (FAILED = zero registration).
      const defs = buildChildDefs()
      const indexBySeat = new Map(DELEGATION_ENTRIES.map((entry, i) => [entry.id, i]))
      const atlasIndex = indexBySeat.get(orchestratorSeatId) ?? -1
      const ordered: ChildPresetDefinition[] = []
      defs.forEach((def, i) => {
        if (i !== atlasIndex) ordered.push(def)
      })
      if (atlasIndex >= 0 && defs[atlasIndex] !== undefined) ordered.push(defs[atlasIndex])
      for (const def of ordered) {
        const problem = await registerChild(handle, def)
        if (problem !== undefined) {
          // F5/ARB-4 D2: a required child seat failed (throw / readback absent
          // / readback `broken`). The conductor is NEVER attempted — rollback
          // first, and the registration phase ends here with zero exposure.
          await rollbackComposition(def.id, problem)
          return
        }
      }
      // All 10 children read back healthy — only now may the conductor mount.
      // The outlet stays loud-but-non-fatal BY CONTRACT (its FAILED marker is
      // the named verdict); under the atomic composition the orchestration
      // reads that verdict: success is PROVEN by the outlet's OWN registered
      // marker, never by a non-throwing call (arb-② vocabulary reused). No
      // success marker → the conductor did not mount → the children it anchors
      // roll back too; one product face is all-or-nothing.
      const concertoLog: string[] = []
      const disposer = await registerConcertoPreset(
        handle,
        (line: string) => { concertoLog.push(line); log(line) },
        CONCERTO_TEMPLATE_DIR,
        undefined,
        {},
        { shape: 'child-preset' },
      )
      // F5b/D1: the held disposer joins the list BEFORE the gate is judged —
      // the exact symmetry of the child arm, which pushes at :360 before its
      // readback. The outlet's contract is to RETURN the disposer even on a
      // post-register failure ("disposer held — release still available",
      // concerto-preset.ts:1050): when the readback says broken/absent the
      // row is LIVE on the host, so dropping the disposer here left a broken
      // concerto row exposed after rollback (f5-verify D1). Held first, the
      // gate's rollback releases 11 seats in reverse, conductor first.
      if (disposer !== undefined) { disposers.push(disposer); disposerSeats.push(CONCERTO_PRESET_ID) }
      if (!concertoLog.includes(formatConcertoRegisteredLine())) {
        const failedLine = concertoLog.find((line) => line.startsWith(CONCERTO_REGISTER_FAILED_PREFIX))
        const detail = failedLine !== undefined
          ? failedLine.slice(CONCERTO_REGISTER_FAILED_PREFIX.length).replace(' (disposer held — release still available)', '')
          : 'the registration outlet produced no success verdict'
        await rollbackComposition(CONCERTO_PRESET_ID, `concerto preset register FAILED: ${detail}`, disposer !== undefined)
        return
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
        // POST-success roster print failure: the 11 registrations are healthy
        // (marker proven); only the diagnostic line is lost. Names it loudly;
        // rolling back healthy registrations over a lost log line would itself
        // be an unannounced face loss.
        log(`[omo-agents] concerto roster FAILED: ${describeError(err)}`)
      }
    } catch (err) {
      // The only way here is an unexpected escape (the per-seat and concerto
      // lanes each name their own failures). The composition still lands
      // all-or-nothing: roll back everything held, name the crash.
      await rollbackComposition('orchestration', `unexpected orchestration throw: ${describeError(err)}`)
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
      if (armed || service.source === 'explicit' || service.source === RUNTIME_SHAPE_FAILED) return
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
            reason = 'discriminator has no answer: startActivation face absent — '
              + 'child-preset is the only mountable form (the 0.2.0 startContinuable '
              + 'legacy arm was deleted at T12b)'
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
      // After an F5/ARB-4 D2 rollback the held list is already empty, so the
      // inject child-fiber carrier is a 0ms no-op on a rolled-back boot.
      for (const disposer of disposers.slice().reverse()) {
        try {
          await disposer()
        } catch (err) {
          log(`[omo-agents] registration dispose FAILED: ${describeError(err)}`)
        }
      }
    },
    compositionProblem() {
      return compositionProblem
    },
  }
}

/** The service name — the ONE string both sides spell through this export. */
export const RUNTIME_SHAPE_SERVICE = 'omoRuntimeShape'

/** Guard: the concerto preset id stays the conductor's own row id (used by
 * tests to assert the ordered held list ends at the conductor register). */
export const CONDUCTOR_PRESET_ID = CONCERTO_PRESET_ID
