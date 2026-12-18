// @oh-my-opendsh/omo-agents — MVP cordis plugin (AC-1) + T6 Concerto Mode
// registration (FR-2, AC-2) + T8 omo-sisyphus system prompt (FR-3, AC-3)
// + T14 dual model route resolution (FR-5, P-2; AC-5 config half)
// + T16 Hard Blocks injection listener (FR-6, P-3)
// + T10 omo-explore read-only subagent persona (FR-4)
// + P2-T16 roster-wide boot markers and non-blocking route warnings.
//
// T6: apply-time authoring registers the 协奏 / Concerto Mode preset as a real
// 5th run mode at the same roster level as the official 4 (P-1 verdict:
// register-branch). syncConcertoPreset materializes the repo-shipped template
// (../concerto/) into `$DSH_HOME/.agent-presets/concerto/` — the user root
// dsh-agent-presets auto-appends — idempotently; the roster log line via
// ctx.inject is the in-process observable, and POST /api/agentPreset.list is
// the external one (scripts/concerto-mode-probe.sh). The T4 load marker is
// kept; "(no-op)" is dropped because the plugin now performs registration.
//
// T8: the materialized preset's persona is the assembled omo-sisyphus system
// prompt — buildSisyphusSystemPrompt() renders the sentinel in the template
// at apply() time (design (a); see system-prompt.ts), so the concerto mode's
// main-agent brain is the system-sections markdown files, rebuilt fresh on
// every boot. The `omo-sisyphus system prompt assembled` line is the
// in-process marker the probe asserts. The conductor has NO child persona
// marker: it is a preset persona, not a dsh-tool-subagent instance.
//
// T16: one `agent/pre-step` waterfall listener injects the Hard Blocks +
// Anti-Patterns sections into every sub-agent's context via agent.inject()
// (see hard-blocks-injection.ts for the verified API citations). The
// `hard-blocks injection listener registered on agent/pre-step` line is the
// boot-level registration observable.
//
// T10 → P2-T16(A): the omo-explore read-only retrieval subagent persona is
// assembled at apply() time from system-sections/explore-persona.md (see
// explore-prompt.ts for the architecture decision + the T11 binding contract).
// Since P2-T16 the explore-only block is a LOOP over roster.ts
// DELEGATION_ENTRIES, so every one of the 10 delegation agents logs its own
// assembly at boot — with an independent try/catch per agent, so one broken
// persona file never takes the other nine down (loud-but-non-fatal). A broken
// persona is loud at boot, never at the first delegation.
//
// P2-T16 marker formats (documented in full, with the probe-anchor reasoning,
// in boot-markers.ts — the pure module that builds every line below; KEEP
// THESE FORMATS STABLE, extend the probe rather than the format):
//   * `[omo-agents] omo-<id> persona assembled: 1 section, <N> chars`
//     — 10 lines, one per DELEGATION_ENTRIES row, in roster order. The explore
//       line is byte-identical to the pre-P2-T16 T10 marker, which
//       scripts/concerto-mode-probe.sh:694 greps as a substring.
//   * `[omo-agents] omo-<id> persona FAILED: <describeError>`
//     — the per-agent failure form (same wording the T10 block already used).
//   * `[omo-agents] model routes: sisyphus=<P>/<M> explore=<P>/<M>
//      hephaestus=<P>/<M> oracle=<P>/<M> librarian=<P>/<M>
//      plan-consultant=<P>/<M> plan-reviewer=<P>/<M> atlas=<P>/<M>
//      multimodal-looker=<P>/<M> sisyphus-junior=<P>/<M> prometheus=<P>/<M>`
//     — ONE line, all 11 roster routes in roster order (P2-T16(B)). The
//       `sisyphus=<P>/<M> explore=<P>/<M>` prefix is byte-compatible with the
//       T14 marker the probe greps (concerto-mode-probe.sh:707, no line-end
//       anchor); the full 11-field line is the P2-T20 11-route anchor. The
//       AC-5 throw path keeps the `[omo-agents] model routes FAILED: …` line.
//   * `[omo-agents] route warning [<code>]: <message>`
//     — ONE non-blocking line per resolveModelRoutesWithWarnings() warning
//       (plan §4.6 rules 1/2; P2-T16(C)). Nothing logs when they do not fire —
//       the default three-seat distribution must stay silent.
//   * `[omo-agents] route provider not registered: <provider> (agents: <ids>)`
//     — ONE non-blocking line per distinct route provider with no registered
//       adapter (plan §4.6 third warning, runtime layer; P2-T16(D)). Read
//       through ctx.inject(['llm']) -> llm.listProviders() (verified surface:
//       dsh-llm lib/index.js:1846, LlmProviderInfo {id,name}). Registration is
//       keyless and hot-loadable, so this NEVER throws and NEVER blocks; when
//       the llm service is absent the inject simply never fires. The read is
//       SETTLED, not literally synchronous at apply(): a bare t0 read is a
//       measured false positive because dsh-llm-pi-ai registers its
//       settings-driven routes asynchronously AFTER our apply() — see
//       boot-markers.ts ROUTE_PROVIDER_CHECK_SETTLE_MS for the measured
//       timeline and the registry-growth + quiet-fallback design.
//   * `[omo-agents] route provider check FAILED: <describeError>` /
//     `[omo-agents] llm inject FAILED: <describeError>`
//     — unexpected-error discipline shared with every sibling boot block.
//   * P4.5-T5 registration outlet (three forms, built by concerto-preset.ts):
//     `[omo-agents] concerto preset registered: id=concerto broken=absent`
//     — the ONLY success form: register resolved AND the roster read back
//     the entry with `broken` ABSENT (arbitration ②: "register did not
//     throw" is not evidence — mount failures never reject). The line names
//     the id and the verdict; the probe greps it whole (-qF), never as a
//     prefix.
//     `[omo-agents] concerto preset register face absent, materialized path
//     only` — the no-register-face shape. KEPT by the P4.5-T13 ruling (D17
//     dropped 0.1.x as a SUPPORTED target; the CAPABILITY PROBE stays because
//     it is how this outlet selects behaviour on ANY runtime — a future 0.2.x
//     that moves the face again degrades to this named marker instead of
//     collapsing into an indistinguishable `register FAILED` line; Review B
//     MINOR-3 correction: a TypeError on `.register` would have been swallowed
//     by registerConcertoPreset's try block, so WITHOUT the probe face-absence
//     stops being a distinct, greppable outcome — the probe is what keeps the
//     alarm an alarm). Only a 0.1.x-shape handle
//     answers face-absent, and on that shape the materialized write above really
//     does own the registration — the sentence is true exactly when it prints,
//     and seeing it on the pinned 0.2.x runtime is itself the regression alarm
//     (scripts/concerto-mode-probe.sh asserts the two shapes mutually exclusive).
//     `[omo-agents] concerto preset register FAILED: <reason>` — loud-but-
//     non-fatal; already inside the probe's existing negative grep
//     `\[omo-agents\] concerto .* FAILED` (scripts/concerto-mode-probe.sh:939).

// The `.ts` extension is load-bearing: Node 24 type-stripping (P-8.6) does no
// specifier resolution, and there is no bundler to rewrite it.
import {
  CONCERTO_TEMPLATE_DIR,
  concertoPresetDir,
  formatConcertoRegisterFailedLine,
  syncConcertoPreset,
  type ConcertoSyncOutcome,
  type PresetDisposer,
} from './concerto-preset.ts'
import { SISYPHUS_SECTION_ORDER, buildSisyphusSystemPrompt } from './system-prompt.ts'
import { resolveModelRoutesWithWarnings, type ModelRoutes } from './model-routes.ts'
import { DELEGATION_ENTRIES } from './roster.ts'
import { buildAgentPersona } from './persona-prompts.ts'
import {
  describeError,
  formatPersonaAssembledLine,
  formatPersonaFailedLine,
  formatRouteSummaryLine,
  formatRouteWarningLine,
  registerRouteProviderCheck,
  type LlmServiceLike,
} from './boot-markers.ts'
import {
  HARD_BLOCKS_INJECTION_EVENT,
  registerHardBlocksInjection,
  type PreStepRegistrationContext,
} from './hard-blocks-injection.ts'
import {
  CHILD_RESTRICTION_EVENTS,
  registerChildRestrictionLayer,
  type ChildRestrictionLayer,
  type RootToolsViewLike,
} from './child-restriction.ts'
import {
  RUNTIME_SHAPE_FAILED,
  RUNTIME_SHAPE_LEGACY_REJECTED_LINE,
  RUNTIME_SHAPE_PENDING,
  RUNTIME_SHAPE_SERVICE,
  createShapeRegistrationOrchestrator,
  explicitLegacyRequested,
  resolveExplicitRuntimeShape,
  type RuntimeShapeService,
  type ShapeOrchestrator,
} from './runtime-shape.ts'

export const name = 'omo-agents'

// Minimal structural typings — this workspace has no cordis dependency, so
// the plugin declares only the shape it touches (keeps `pnpm typecheck`
// honest without importing DSH types).
// P4.5-T5 shape extension: 0.2.x `agent-preset-registry` rows carry
// `broken?: string` — ABSENT is the normal form (`...(broken === undefined
// ? {} : { broken })`, agent-preset-registry/src/index.ts:161 @
// dsh-v0.2.0-rc.2), so the readback asserts absence, never a value.
//
// P4.5-T6: `trust` is GONE from this declaration. The 0.2.x roster row is
// built by one object literal (agent-preset-registry/src/index.ts:156-162 @
// dsh-v0.2.0-rc.2) whose ONLY keys are id/name/description/order/broken —
// `trust` was 0.1.5-only vocabulary, so a field left declared here would be
// an invitation to read a key that can never exist (it printed `concerto:?`
// at boot, which is what the probe used to assert). Deleting the key makes
// the vocabulary DEAD in this repo: any re-introduced `preset.trust` read
// fails `pnpm typecheck`, so the regression cannot come back silently.
// `isDefault` is deliberately NOT declared here either: it is NOT a `list()`
// key — only `remoteExportList()` adds it (:173), and the print line below
// reads `list()`. Asserting `isDefault` belongs to the roster RPC face in
// scripts/concerto-mode-probe.sh, never to this in-process row.
interface RosterEntry {
  id: string
  name?: string
  broken?: string
}

// P4.5-T5 / kept by the P4.5-T13 ruling (D17): `register` is OPTIONAL on
// purpose — its presence IS the capability probe's answer, read off the RUNTIME
// handle by concerto-preset.ts `hasAgentPresetsRegisterFace`, never off a
// version string. The optionality is what lets the probe answer "no" on ANY
// future runtime that moves the face again (the pinned target is 0.2.x per
// D17 — 0.1.x support is dropped — but the probe is capability vocabulary,
// not 0.1.5 vocabulary: making `register` REQUIRED here would delete the
// probe's right to answer no and turn a future face regression into a crash).
interface AgentPresetsLike {
  list(): Promise<RosterEntry[]>
  register?(definition: {
    id: string
    name?: string
    description?: string
    order?: number
    plugins: readonly Record<string, unknown>[]
  }): Promise<PresetDisposer>
}

/**
 * `ctx.inject` is cordis's "start this callback once these services exist"
 * form. One overload per call site keeps each callback's injected surface
 * exact: agentPresets for the T6 roster read, and — since P2-T16(D) — the llm
 * service for the provider-registration warning. The `llm` overload types ONLY
 * the method the check calls (boot-markers.ts `LlmServiceLike`).
 */
interface InjectingContext extends PreStepRegistrationContext {
  inject(
    deps: readonly ['agentPresets'],
    cb: (injected: { agentPresets: AgentPresetsLike }) => unknown,
  ): void
  inject(
    deps: readonly ['llm'],
    cb: (injected: LlmInjection) => unknown,
  ): void
  /**
   * T3-B2: the tools service for the per-child restriction layer. `tools` is
   * declared as `RootToolsViewLike` because the layer reads exactly ONE face
   * off it — `definitions()` with no scope, the ROOT GLOBAL view Q-13 §c/§e
   * requires for sanitize (never the child's visible union).
   */
  inject(
    deps: readonly ['tools'],
    cb: (injected: { tools: RootToolsViewLike }) => unknown,
  ): void
  /**
   * T4-B1b (q15): `provide` publishes the `omoRuntimeShape` service — this
   * plugin is its PRODUCER. The value is the orchestrator's MUTABLE holder
   * (shape/source mutated at resolution); `ctx.set` re-firing inject
   * callbacks is NOT assumed (q15 measured: it does not re-fire), consumers
   * re-read. `get` is the post-settle discrimination read of `subagents`
   * (unreachable in apply()'s synchronous stretch — T1-B2a ④ — so it is
   * only ever called from the settled probe timer).
   */
  provide(name: typeof RUNTIME_SHAPE_SERVICE, value: RuntimeShapeService): unknown
  get(name: string): unknown
}

/**
 * The `ctx.inject(['llm'])` surface: the service plus `on`, which the settled
 * provider check uses to observe `llm/adapters-updated` (see
 * boot-markers.ts `registerRouteProviderCheck`). `on` is the same cordis
 * listener form as PreStepRegistrationContext's, just without a payload.
 */
interface LlmInjection {
  llm: LlmServiceLike
  on(event: string, listener: () => void): unknown
}

export function apply(ctx: InjectingContext, config?: unknown): void {
  console.log('[omo-agents] loaded')

  // T4-B1b (plan §4.3 R2-H-4, q15): the ONE shape resolution point. The
  // service value is provided synchronously as a MUTABLE holder (pending);
  // an explicit `runtimeShape` (plugin config / OMO_RUNTIME_SHAPE) resolves
  // immediately (source='explicit', NO probe); otherwise the settled probe
  // (bounded, ROUTE_PROVIDER_CHECK_SETTLE_MS precedent) reads the
  // `subagents` face post-settle and discriminates on `startActivation`, the
  // ONLY mountable arm (the 0.2.0 `startContinuable` arm is deleted: a face that
  // carries only it gets NO answer, i.e. discrimination failure). Discrimination
  // failure / unreachable face = loud FAILED
  // marker and ZERO registration — a wrong shape is never registered. The
  // inject(['agentPresets']) callback below hands the handle over; the
  // orchestration runs only once shape AND handle are both present.
  let shapeOrchestrator: ShapeOrchestrator
  try {
    // T12b-B1a (DP-2 ruling 2026-12-08): a host WITHOUT the provide/get
    // faces can no longer express ANY mountable form — the legacy fallback
    // that used to live here is DELETED. Such a host (and an explicit
    // deleted-'legacy' statement, and this catch branch) is born FAILED:
    // loud marker, zero registration, never a silent default.
    const serviceFaceAvailable =
      typeof ctx.get === 'function' && typeof ctx.provide === 'function'
    if (explicitLegacyRequested(config)) {
      console.log(RUNTIME_SHAPE_LEGACY_REJECTED_LINE)
      shapeOrchestrator = createShapeRegistrationOrchestrator({
        log: console.log,
        readSubagents: () => undefined,
        initialFailureReason: RUNTIME_SHAPE_LEGACY_REJECTED_LINE,
      })
    } else if (!serviceFaceAvailable) {
      shapeOrchestrator = createShapeRegistrationOrchestrator({
        log: console.log,
        readSubagents: () => undefined,
        initialFailureReason: 'host without provide/get faces — no probe is possible '
          + '(the legacy fallback was deleted at T12b; zero registration)',
      })
    } else {
      shapeOrchestrator = createShapeRegistrationOrchestrator({
        log: console.log,
        readSubagents: () => ctx.get('subagents'),
        explicitShape: resolveExplicitRuntimeShape(config),
      })
    }
    if (typeof ctx.provide === 'function') {
      ctx.provide(RUNTIME_SHAPE_SERVICE, shapeOrchestrator.service)
    }
    if (shapeOrchestrator.service.source === 'explicit') {
      console.log(
        `[omo-agents] runtime shape=${shapeOrchestrator.service.shape} (source=explicit)`,
      )
    }
    shapeOrchestrator.arm()
  } catch (err) {
    // Loud-but-non-fatal for the BOOT; loud-and-terminal for the shape:
    // shape undetermined = zero registration (the old 'legacy' fallback in
    // this branch is DELETED — DP-2), the SKIPPED line below names it.
    console.log(`[omo-agents] runtime shape service FAILED: ${describeError(err)}`)
    shapeOrchestrator = createShapeRegistrationOrchestrator({
      log: console.log,
      readSubagents: () => undefined,
      initialFailureReason: `runtime shape service FAILED: ${describeError(err)} `
        + '(shape undetermined = zero registration)',
    })
  }

  // T16 first: the listener is independent of preset sync, so a sync throw
  // must never take the registration down with it.
  try {
    registerHardBlocksInjection(ctx)
    console.log(
      `[omo-agents] hard-blocks injection listener registered on ${HARD_BLOCKS_INJECTION_EVENT}`,
    )
  } catch (err) {
    console.log(`[omo-agents] hard-blocks injection FAILED: ${describeError(err)}`)
  }

  // T3-B2 (plan §4.3 H-3/R2-H-3): the per-child restriction layer. Host-global
  // tools (`working_directory`, conditional `team_task_*`, bundle delegation
  // tools) are NOT removed by a child preset omitting a row, so every child
  // whose preset resolves to a roster seat gets `ctx.tools.restrict()` applied
  // on its OWN scoped tools face at `agent/created` @mode serial — the exact
  // window Q-13 pinned (see child-restriction.ts for the line-by-line citations
  // of the mechanism, the allow-is-the-closure choice, the root-global sanitize,
  // the per-agent disposer, the reentry guard and the fail-closed ladder).
  // Registered EARLY, before the preset blocks, because a registration failure
  // must never take the boot down with it and the listener has to exist before
  // the first child is created. `inject(['tools'])` never fires without the
  // tools service, in which case no listener exists and no line prints — the
  // same shape-inertness the P2-T16(D) llm check documents.
  try {
    ctx.inject(['tools'], (injected) => {
      const layer: ChildRestrictionLayer = registerChildRestrictionLayer(
        ctx,
        injected.tools,
        console.log,
      )
      console.log(
        `[omo-agents] child restriction layer registered on ${CHILD_RESTRICTION_EVENTS.created}`
        + ` + ${CHILD_RESTRICTION_EVENTS.toolsChange} + ${CHILD_RESTRICTION_EVENTS.disposed}`,
      )
      // Return the disposer so cordis disposes it with the injected child
      // fiber — same cost-registered convention arbitration #4 documents
      // above; idempotent, so no once guard.
      return () => layer.dispose()
    })
  } catch (err) {
    console.log(`[omo-agents] child restriction register FAILED: ${describeError(err)}`)
  }

  // T14 → P2-T16(B/C): resolve + validate all 11 roster routes at apply() time
  // so a misconfiguration is loud at boot (the probe asserts the summary
  // marker), log the ONE 11-route summary line, and surface the two
  // non-blocking plan §4.6 route-value warnings. The AC-5 precheck still
  // throws through this same catch: `model routes FAILED` is unchanged.
  let routes: ModelRoutes | undefined
  try {
    const resolved = resolveModelRoutesWithWarnings()
    routes = resolved.routes
    console.log(formatRouteSummaryLine(resolved.routes))
    for (const warning of resolved.warnings) console.log(formatRouteWarningLine(warning))
  } catch (err) {
    console.log(`[omo-agents] model routes FAILED: ${describeError(err)}`)
  }

  // P2-T16(D): runtime provider-registration check (plan §4.6 third warning).
  // NON-BLOCKING by contract — registration is keyless and hot-loadable, so a
  // missing adapter must never take the boot down; a deployment missing e.g.
  // the pi-ai settings section otherwise only fails later, when a fast-seat
  // child is first delegated to (session-level model-unavailable, not a
  // boot-visible line). `ctx.inject` never fires without the llm service, in
  // which case no line is logged at all. Only runs when the routes resolved,
  // because the check is a function of them. The reporting read is SETTLED
  // (boot-markers.ts registerRouteProviderCheck): a settings-driven adapter
  // registers after this apply() runs, so an immediate read would false-
  // positive on a fully registered deployment.
  if (routes !== undefined) {
    const resolvedRoutes = routes
    try {
      ctx.inject(['llm'], (injected) => {
        registerRouteProviderCheck(injected, injected.llm, resolvedRoutes, console.log)
      })
    } catch (err) {
      console.log(`[omo-agents] llm inject FAILED: ${describeError(err)}`)
    }
  }

  // P2-T16(A): assemble every delegation persona at apply() time — the T10
  // explore block generalized to `DELEGATION_ENTRIES` (roster order). Same
  // loud-but-non-fatal discipline, now PER AGENT: each row gets its own
  // try/catch, so one broken persona file surfaces here (naming the agent)
  // rather than at that agent's first delegation, and never suppresses the
  // other nine markers. The conductor keeps its separate
  // `omo-sisyphus system prompt assembled` marker below.
  for (const entry of DELEGATION_ENTRIES) {
    try {
      const persona = buildAgentPersona(entry.id)
      console.log(formatPersonaAssembledLine(entry.id, persona))
    } catch (err) {
      console.log(formatPersonaFailedLine(entry.id, err))
    }
  }

  let outcome: ConcertoSyncOutcome
  const targetDir = concertoPresetDir()
  try {
    const personaPrompt = buildSisyphusSystemPrompt()
    console.log(
      `[omo-agents] omo-sisyphus system prompt assembled: `
      + `${SISYPHUS_SECTION_ORDER.length} sections, ${personaPrompt.length} chars`,
    )
    outcome = syncConcertoPreset(targetDir, CONCERTO_TEMPLATE_DIR, personaPrompt)
  } catch (err) {
    // A throw is loud-but-non-fatal evidence: the host keeps booting and the
    // probe fails on the missing roster entry, never on a dressed-up success.
    console.log(`[omo-agents] concerto preset sync FAILED: ${describeError(err)}`)
    return
  }
  console.log(`[omo-agents] concerto preset ${outcome} at ${targetDir}`)

  try {
    ctx.inject(['agentPresets'], async (injected) => {
      // T4-B1b (主线程裁定②): the shape decides the FORM before anything
      // registers. 'child-preset' runs the ordered orchestration (10 leaf in
      // roster order → atlas → concerto, one disposer per preset, released
      // in REVERSE — runtime-shape.ts); 'legacy' — including the explicit
      // fallback on hosts without the provide/get faces, which can only
      // mount the legacy form (q12/q15) — keeps the pre-T4-B1b byte path
      // untouched below. An UNRESOLVED shape registers NOTHING: the probe's
      // FAILED marker already fired (R2-H-2/⑤).
      let shape: string = shapeOrchestrator.service.shape
      if (shape === RUNTIME_SHAPE_PENDING) {
        shape = await shapeOrchestrator.waitShape() ?? RUNTIME_SHAPE_FAILED
      }
      if (shape === 'child-preset') {
        // F5/ARB-4 D2 atomic composition: the orchestration is all-or-nothing
        // — a seat that fails rolls the already-registered children back in
        // REVERSE order and the Concerto never registers (runtime-shape.ts
        // `child composition rollback:` names the seat and the reason). The
        // carrier below therefore releases NOTHING extra on a rolled-back
        // boot (held list empty; idempotent disposers) and releases all 11
        // in REVERSE on a healthy one.
        try {
          await shapeOrchestrator.attachAgentPresets(injected.agentPresets)
        } catch (err) {
          // Unreachable by construction (orchestrate never throws — its
          // outermost guard rolls back and names the crash); last-resort
          // marker, never a silent swallow.
          console.log(formatConcertoRegisterFailedLine(describeError(err)))
        }
        return () => shapeOrchestrator.releaseAllRegistrations()
      }
      // T12b-B1a: this is now the ONLY non-child exit — the legacy byte
      // path (single concerto register + roster readback) is DELETED. Any
      // unresolved shape registers NOTHING and says so by name (DP-2).
      console.log(
        '[omo-agents] concerto preset register SKIPPED: runtime shape unresolved '
        + '(zero registration — configure runtimeShape explicitly, plan §4.3)',
      )
      return undefined
    })
  } catch (err) {
    console.log(`[omo-agents] agentPresets inject FAILED: ${describeError(err)}`)
  }
}
