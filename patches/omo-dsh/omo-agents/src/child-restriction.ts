// child-restriction.ts — T3-B2 (phase6.5-plan.md §4.3 "Host global 工具层"
// H-3 / R2-H-3; phase6.5-tasks.md T3 "per-child restriction layer").
//
// THE PROBLEM (H-3). `dsh-base` mounts Host-global tools at root
// (`working_directory`, conditionally `team_task_*`, and on bundle-enabled
// shapes the global delegation tools). A child preset that OMITS a row only
// removes that row's OWN registration — it never removes the Host-global
// same-name tool (plan §4.3). The plugin line therefore needs a RUNTIME layer
// calling the still-public `ctx.tools.restrict({allow|deny})` on each child's
// scoped tools face.
//
// EVERY BRANCH CITES Q-13 (.omo/evidence/p65t1/q13-restriction-probe.md,
// measured on the real 0.2.2-rc.2 runtime):
//   * application time = `agent/created` **@mode serial** listener, payload
//     `{agent, source, signal}` (runtime-types.d.ts:227 @ 0.2.0-rc.2); inside
//     that tick `payload.agent.ctx.get('tools')` answers and restrict lands
//     before the child's first prompt assembly (Q-13 §a, run3 4027→4029ms).
//   * **allow is the primary semantic** (T1-B4 / Q-13 §f): `admits()`
//     (dsh-tools/lib/index.js:392) is re-evaluated on every `view()`, so an
//     allow-list also covers LATE-registered globals; a deny-list does NOT
//     (tester legs `b4t-boot.log` L30-31 GREEN vs L53-55 GREEN). Deny is
//     therefore supplementary and must be recomputed on `tools/change` (§d).
//   * sanitize = intersect DENY names with the **root global view**
//     `toolsSvc.definitions()`, NEVER the child's visible union: restrict
//     validates names against the scope-visible union, and denying a SCOPED
//     name silently closes the seat's own tools too (Q-13 §c, builder
//     over-closure `DEFS … n=0` RED). The correct leg is the tester's
//     `∩ root global, n=5 GREEN` (§e).
//   * unknown names THREW atomically, nothing partially applied (Q-13 §c) —
//     pre-intersection avoids leaning on that throw.
//   * restrict returns a disposer; layers intersect and `dispose` lifts
//     exactly one (§e) ⇒ a replacement MUST dispose its predecessor first.
//   * `tools/change` carries NO payload (§d) ⇒ recompute = full re-read, and
//     restrict/dispose themselves emit `tools/change` ⇒ a synchronous reentry
//     guard is mandatory (§e: depth=1, guard-blocked=1, no recursion).
//   * restrict after a child settled (already disposed) THREW `cannot create
//     effect on inactive context` (§a/§e) ⇒ only LIVE children are touched,
//     and the throw is loud, never silent.
//
// FAILURE POLICY (plan §4.3 "失败 loud marker/fail-closed"; marker style =
// the existing `[omo-agents] … FAILED:` lines of index.ts/boot-markers.ts):
//   1) loud `child restriction FAILED …` marker;
//   2) exactly ONE sanitized retry — allowlist seats narrow to the names the
//      child's own view really lists, deny seats fall back to the delegation
//      core (the minimum H-3 exists for);
//   3) still failing → the seat is recorded in the `degraded` set, retried on
//      every later `tools/change`, and never reported as closed.
//      An allowlist seat that cannot take its allow filter ends at
//      `restrict({ allow: [] })` (Q-13 §b: allow:[] closes EVERYTHING,
//      scoped included) — "nothing but read/read_image" degrading to
//      "nothing" stays inside that seat's contract. Silent non-restriction is
//      unreachable by construction: every path logs, degrades, or applies.
//
// IDENTITY DECISION (T6 identity face is NOT migrated yet — the honest,
// measured basis for WHO this layer may touch):
//   (1) `agentPresets.composedPreset(agent.ctx)` — 0.2.2-rc.2
//       `dsh-agent-preset-registry/lib/index.js:733-735` reads
//       `generationFor(ctx)?.mount.presetId`; the installed 0.2.0-rc.2 :723
//       reads `standingMountFor(ctx)?.presetId` — SAME semantics, DIFFERENT
//       source text (the two bodies are not byte-identical; tester OBS-1 /
//       R2-04, both installs read); rc.2 `applyChildComposition` mounts the
//       delegation ROW's `agentPreset` on the CHILD scope
//       (`dsh-subagent/lib/types/child-agent.js:142-151`), so an omo child
//       answers its own `omo-<seat>` there;
//   (2) fallback `agentPresets.presetForSession(session)` — rc.2 only
//       (`dsh-agent-preset-registry/lib/index.js:479`; ABSENT in the
//       installed 0.2.0-rc.2 — verified by grep of both installs);
//   (3) last fallback `agent.session.header.agentPreset` — durable, stamped by
//       `childSessionMeta`: rc.2 child-agent.js:106-116 records the CHILD's
//       selection (`selectedPreset ??` parent), 0.2.0-rc.2
//       child-agent.js:113-116 records the PARENT's composed preset.
// A restriction is applied ONLY when the resolved id equals a roster row's
// authored `presetId` (`omo-<seat>`). MEASURED LIMIT, recorded as required:
// on 0.2.0-rc.2 a concerto child inherits the conductor generation, so (1)
// and (3) answer `concerto` for it; tagged with `origin === 'subagent'` that
// is classified `inherited-concerto` = seat UNDETERMINABLE ⇒ NOT restricted,
// loudly. The conductor itself (preset `concerto`, origin ≠ 'subagent') is
// never restricted (plan §4.3: 指挥不施加). Deriving a seat from anything but
// the preset id is forbidden ("不得猜"), so the layer stays inert there until
// T6 ships the identity face.

import {
  CHILD_PRESET_ID_PREFIX,
  DELEGATION_TOOL_NAMES,
  ROSTER,
  restrictionFor,
  type ChildRestriction,
  type RosterEntry,
} from './roster.ts'

/** The conductor preset id — never a restriction target (plan §4.3). */
export const CONCERTO_PRESET_ID = 'concerto'

/** The durable child marker (`childSessionMeta.origin`), stable 0.1.x→rc.2. */
export const SUBAGENT_ORIGIN = 'subagent'

/** The three events this layer subscribes to. */
export const CHILD_RESTRICTION_EVENTS = {
  created: 'agent/created',
  toolsChange: 'tools/change',
  disposed: 'agent/disposed',
} as const

/**
 * The named NOTE for the 0.2.0 shape (T4-B2b). `tools.definitions` is ABSENT
 * in the installed production pin 0.2.0-rc.2 — that install's
 * `dsh-tools/lib/index.js` carries `register` / `restrict` / `view` /
 * `admits` and NO `definitions` (the face arrived with rc.2's
 * `definitions(scope, toolSet)` at `dsh-tools/lib/index.js:579-581`), which
 * is exactly why 0.2.0's deny path ran on the legacy `toolFilter` instead. An
 * absent face means THIS runtime has no restriction-observation capability, so
 * the layer does NOT apply there — the same fail-safe family as an
 * undeterminable seat identity ("不得猜", header IDENTITY DECISION): skip
 * loudly, never guess, never throw out of the serial listener. ONE grep-stable
 * constant, emitted ONCE per layer (never per event, never per recompute),
 * matching the `WORKING_DIRECTORY_MISSING_NOTE` family's wording and one-shot
 * discipline (omo-hooks/src/hooks/prometheus-md-only.ts:874).
 */
export const RESTRICTION_FACE_MISSING_NOTE = `[omo-agents] NOTE: tools.definitions face absent (0.2.0 dsh-tools shape); restriction layer not applied on this runtime (this note is not re-emitted)`

/**
 * Face-existence guard (T4-B2b). Structural, side-effect free: `true` only
 * when the object really carries a callable `definitions`. Every take-face
 * point in the layer passes its view through this FIRST, so an absent face
 * becomes a stated NOT-APPLIED verdict instead of the `TypeError` a bare call
 * produced on 0.2.0 (`rootTools.definitions is not a function`, raw
 * neg020-v2). A face that merely THROWS is NOT this shape — it still runs
 * into the loud failure ladder below.
 */
export function hasDefinitionsFace(tools: unknown): boolean {
  return typeof (tools as { definitions?: unknown } | undefined)?.definitions === 'function'
}

/**
 * Root tools view. `definitions()` with no scope = the ROOT GLOBAL view —
 * the face Q-13 §c/§e requires for the deny sanitize.
 *
 * T4-B2b FIX (OPTIONAL BY DESIGN): the installed production pin is
 * 0.2.0-rc.2, whose dsh-tools carries NO `definitions` face at all
 * (measured: `TypeError: rootTools.definitions is not a function` at this
 * layer's :305 during a real 0.2.0 boot — raw
 * `.omo/evidence/p65t4/b2b/raw/neg020-v2/b2b-boot.log`; R1-delta already
 * registered "本 checkout 内 dsh-tools 为 0.2.0-rc.2（无 definitions 面）").
 * The type therefore models the face as OPTIONAL: an absent face is a RUNTIME
 * FACT, not a caller bug, and every take-face point below answers it with the
 * NOT-APPLIED fail-safe instead of throwing out of the `agent/created`
 * @mode serial listener.
 */
export interface RootToolsViewLike {
  definitions?(): readonly { name: string }[]
}

/**
 * The child-scoped tools face (`agent.ctx.get('tools')`, Q-13 §a).
 * `definitions` carries the REAL rc.2 arity (`dsh-tools/lib/index.js:579-581`).
 * The face is OPTIONAL (T4-B2b): the installed production pin 0.2.0-rc.2
 * carries NO `definitions` face at all, and {@link hasDefinitionsFace} is the
 * single guard every take-face point passes through.
 * `definitions(scope, toolSet)` → `view(scope)`, and `lib/types/index.d.ts`
 * documents "omitted selects the global view" — so NO scope is the ROOT GLOBAL
 * view and `definitions(agent)` is that CHILD's visible union. The Q-13 probe
 * read exactly these two faces: `svc.definitions(agent)` for the child
 * (`.omo/evidence/p65t1/probe-b4/index.js:36-38`) and
 * `toolsSvc.definitions()` for the root (`:88-92`). This layer uses the
 * no-scope face ONLY for the primary deny sanitize and the SCOPE face ONLY to
 * narrow a failed rung to names the child really lists (D1).
 */
export interface ChildToolsLike {
  restrict(filter: ChildRestriction): () => void
  definitions?(scope?: unknown): readonly { name: string }[]
}

/** Minimal agent shape this layer reads (structural, no dsh dependency). */
export interface RestrictionAgentLike {
  id: string
  session?: { header?: { agentPreset?: string; origin?: string } }
  ctx?: { get?(name: string): unknown }
}

/**
 * A context able to carry listeners (cordis `ctx.on`). The listener is typed
 * loosely on purpose: the same host object answers the waterfall
 * `agent/pre-step` form and the payload/emit forms, and TS compares method
 * parameters bivariantly only through `any` here.
 */
export interface ChildRestrictionHostLike {
  on(event: string, listener: (...args: any[]) => any): unknown
}

/** Identity verdict — why an agent is restricted, skipped, or undecidable. */
export type IdentityVerdict =
  | { readonly outcome: 'seat'; readonly entry: RosterEntry; readonly presetId: string }
  | { readonly outcome: 'conductor'; readonly presetId: string }
  | { readonly outcome: 'inherited-concerto'; readonly presetId: string }
  | { readonly outcome: 'unknown-preset'; readonly presetId: string }
  | { readonly outcome: 'no-identity' }

/** One live application: the filter in force plus its exact disposer. */
export interface AppliedRestriction {
  readonly agentId: string
  readonly presetId: string
  readonly seatId: string
  readonly restriction: ChildRestriction
  /** Idempotent disposer lifting THIS agent's layer (Q-13 §e). */
  dispose(): void
}

/** The layer handle: one disposer plus honest introspection for probes. */
export interface ChildRestrictionLayer {
  dispose(): void
  /** Live applications, in application order. */
  live(): readonly AppliedRestriction[]
  /** Seats whose restriction could not be applied (never silently empty). */
  degraded(): readonly { agentId: string; reason: string }[]
  /** Counters a probe asserts instead of trusting the log alone. */
  counters(): { restrict: number; dispose: number; recompute: number; recomputeBlocked: number }
}

/** Names carried by a filter (`allow` is the closure, so it wins). */
export function restrictionNames(filter: ChildRestriction): readonly string[] {
  return filter.allow ?? filter.deny ?? []
}

/**
 * Resolve a child's preset identity. Pure, side-effect free; reads only the
 * three faces documented in the header, in that order (rc.2 first, then the
 * durable header that both runtimes stamp).
 */
export function resolveChildPresetIdentity(agent: RestrictionAgentLike): IdentityVerdict {
  let presetId: string | undefined
  const ctx: any = agent.ctx
  const presets: any = typeof ctx?.get === 'function' ? ctx.get('agentPresets') : undefined
  if (typeof presets?.composedPreset === 'function') {
    try {
      presetId = presets.composedPreset(ctx) ?? undefined
    } catch {
      presetId = undefined
    }
  }
  if (presetId === undefined && typeof presets?.presetForSession === 'function' && agent.session !== undefined) {
    try {
      presetId = presets.presetForSession(agent.session) ?? undefined
    } catch {
      presetId = undefined
    }
  }
  if (presetId === undefined) presetId = agent.session?.header?.agentPreset ?? undefined

  const isChild = agent.session?.header?.origin === SUBAGENT_ORIGIN
  if (presetId === undefined) return { outcome: 'no-identity' }
  if (presetId === CONCERTO_PRESET_ID) {
    return isChild ? { outcome: 'inherited-concerto', presetId } : { outcome: 'conductor', presetId }
  }
  if (!presetId.startsWith(CHILD_PRESET_ID_PREFIX)) return { outcome: 'unknown-preset', presetId }
  const entry = ROSTER.find((row) => row.presetId === presetId)
  if (entry === undefined) return { outcome: 'unknown-preset', presetId }
  return { outcome: 'seat', entry, presetId }
}

/**
 * Sanitize a filter before it reaches `restrict`.
 * DENY: intersect with the ROOT GLOBAL view (Q-13 §c/§e) — a name that is
 * not a root global is either unknown (atomic throw) or one of the seat's own
 * SCOPED tools (the §c over-closure RED example); both are dropped.
 * ALLOW: returned verbatim — allow is the closure semantic (Q-13 §f) and its
 * names need no root membership to take effect (§b).
 */
export function sanitizeFilterAgainstRootGlobals(
  filter: ChildRestriction,
  rootNames: readonly string[],
): ChildRestriction {
  if (filter.allow !== undefined) return { allow: [...filter.allow] }
  const root = new Set(rootNames)
  return { deny: restrictionNames(filter).filter((name) => root.has(name)) }
}

/**
 * The single sanitized retry / fail-closed filter for one seat
 * (plan §4.3 不可恢复时保守收口):
 *   * allowlist → `allow: []` (Q-13 §b closes everything; §f allow is what
 *     still covers late registrations, so the degraded form is still sound);
 *   * deny seat → the delegation core `DELEGATION_TOOL_NAMES`, narrowed to
 *     names the child's own view actually lists (unknown names throw
 *     atomically, §c).
 */
export function failClosedFilter(
  entry: RosterEntry,
  childVisibleNames: readonly string[],
): ChildRestriction {
  if (entry.class === 'allowlist') return { allow: [] }
  const visible = new Set(childVisibleNames)
  return { deny: DELEGATION_TOOL_NAMES.filter((name) => visible.has(name)) }
}

/** What the layer remembers about one child it decided to govern. */
interface GovernedTarget {
  readonly agent: RestrictionAgentLike
  readonly entry: RosterEntry
  readonly presetId: string
}

/**
 * Register the per-child restriction layer on a host/plugin context.
 *
 *   * `agent/created` @mode serial → apply per seat (Q-13 §a);
 *   * `tools/change` (no payload) → full recompute of LIVE children under a
 *     synchronous reentry guard (Q-13 §d/§e);
 *   * `agent/disposed` @mode emit → clear the per-agent maps (Q-13 §e).
 *
 * The returned disposer is idempotent and lifts listeners BEFORE layers, so
 * no recompute can resurrect a lifted restriction.
 */
export function registerChildRestrictionLayer(
  host: ChildRestrictionHostLike,
  rootTools: RootToolsViewLike,
  log: (line: string) => void = (line) => console.log(line),
): ChildRestrictionLayer {
  /** agentId → live application. ONE per agent: replacement disposes first. */
  const applied = new Map<string, AppliedRestriction>()
  /** agentId → what the layer governs (agent handle for later recomputes). */
  const governed = new Map<string, GovernedTarget>()
  /** agentId → why the seat is currently NOT closed (loud, retried later). */
  const degraded = new Map<string, string>()

  let recomputing = false
  /** Depth counter, so a nested apply never clears the outer guard early. */
  let mutatingDepth = 0
  let restrictCalls = 0
  let disposeCalls = 0
  let recomputeCalls = 0
  let recomputeBlocked = 0

  /**
   * Open the synchronous reentry guard around every mutation of a child's
   * restriction. restrict/dispose emit a payload-less `tools/change`
   * SYNCHRONOUSLY (Q-13 §d/§e), so without this guard one application would
   * re-enter its own recompute, dispose itself, re-restrict, and emit again.
   * Q-13 §e measured the guarded shape: depth=1, guard-blocked=1, no
   * recursion — the same numbers this guard produces in the fake suite.
   */
  function mutating<T>(fn: () => T): T {
    mutatingDepth++
    recomputing = true
    try {
      return fn()
    } finally {
      mutatingDepth--
      if (mutatingDepth === 0) recomputing = false
    }
  }

  /**
   * Take the ROOT GLOBAL face (Q-13 §c/§e). T4-B2b: `undefined` = the face is
   * ABSENT on this runtime (the 0.2.0-rc.2 shape) — a stated verdict, never a
   * bare call, because the bare call threw `rootTools.definitions is not a
   * function` out of the serial `agent/created` listener on the real 0.2.0
   * boot (raw neg020-v2).
   */
  const rootNames = (): string[] | undefined =>
    hasDefinitionsFace(rootTools) ? rootTools.definitions!().map((tool) => tool.name) : undefined

  /**
   * ONE-SHOT note flag (the `wdMissingNoted` discipline of the
   * WORKING_DIRECTORY_MISSING_NOTE family): the runtime shape does not change
   * per event, so the layer states it once, never per created/tools-change.
   */
  let faceMissingNoted = false
  /** agentIds whose absent-face verdict was already stated (quiet rechecks). */
  const faceMissingStated = new Set<string>()
  const noteRestrictionFaceMissing = (): void => {
    if (faceMissingNoted) return
    faceMissingNoted = true
    log(RESTRICTION_FACE_MISSING_NOTE)
  }

  /**
   * Registration-time face check (T4-B2b): the NOTE prints at the moment the
   * layer learns the runtime cannot observe the root view, so a probe sees the
   * verdict without waiting for a child. The listeners stay mounted — a face
   * that appears later (`tools/change`) re-runs the normal path, so face
   * recovery applies without re-registration.
   */
  if (!hasDefinitionsFace(rootTools)) noteRestrictionFaceMissing()

  /** Clear the per-agent quiet flag when the faces come back. */
  const unstateFaceMissing = (agentId: string): void => {
    faceMissingStated.delete(agentId)
  }

  /** The live scoped tools face of one child, or undefined when gone. */
  function childTools(agent: RestrictionAgentLike): ChildToolsLike | undefined {
    const tools: any = agent.ctx?.get?.('tools')
    return typeof tools?.restrict === 'function' ? (tools as ChildToolsLike) : undefined
  }

  /**
   * Restrict one child to one seat's filter. The whole application runs
   * inside the reentry guard, because both `restrict()` and the disposer it
   * returns emit `tools/change` synchronously (Q-13 §d/§e).
   */
  function restrictOne(target: GovernedTarget): boolean {
    return mutating(() => restrictOneInner(target))
  }

  function restrictOneInner(target: GovernedTarget): boolean {
    const { agent, entry, presetId } = target
    // D3 (R1-F1): `restrictionFor` THROWS on a mis-authored row (roster.ts
    // :517-543 — delegation row without a class, allowlist row without
    // allowTools, unknown class). The call sits OUTSIDE the restrict ladder's
    // try, so without this local guard a throw would escape the listener and
    // leave the seat silent — the one outcome the fail-closed contract forbids.
    // The catch is LOCAL to this call: no listener-wide wrapper, no roster
    // change (arbitration D3).
    let seatFilter: ChildRestriction | undefined
    try {
      seatFilter = restrictionFor(entry)
    } catch (err) {
      degraded.set(agent.id, `restrictionFor: ${String(err)}`)
      log(
        `[omo-agents] child restriction FAILED id=${agent.id} preset=${presetId} seat=${entry.id} `
        + `failClosed=true reason=restrictionFor: ${String(err)}`,
      )
      return false
    }
    if (seatFilter === undefined) {
      // orchestrator (atlas) keeps its delegation tools by design (§4.3).
      log(`[omo-agents] child restriction SKIP id=${agent.id} preset=${presetId} reason=no-layer-for-class`)
      return true
    }
    const tools = childTools(agent)
    if (tools === undefined) {
      degraded.set(agent.id, 'no-tools-face')
      log(`[omo-agents] child restriction FAILED id=${agent.id} preset=${presetId} reason=no-tools-face failClosed=true`)
      return false
    }

    // ── T4-B2b FACE GUARD (fail-safe: 面缺席 = 不施加) ──────────────────────
    // The layer reads exactly TWO `definitions` faces: the root GLOBAL one
    // (Q-13 §c/§e) and the child's own union (D1). On the installed production
    // pin 0.2.0-rc.2 NEITHER exists — that dsh-tools has no `definitions` face
    // at all — and the bare root call threw `TypeError: rootTools.definitions
    // is not a function` out of the serial `agent/created` listener while a
    // real delegation child was being created (raw
    // `.omo/evidence/p65t4/b2b/raw/neg020-v2/b2b-boot.log`). SEMANTIC RULING:
    // an absent face = this runtime has no restriction-observation capability =
    // the layer does NOT apply, the same fail-safe family as an undeterminable
    // seat identity (header IDENTITY DECISION, 不猜). The deny semantics that
    // need the face never applied on 0.2.0 anyway — that runtime restricts
    // through the legacy `toolFilter`. Stated ONCE per agent (quiet rechecks)
    // with the NOTE once per layer, and NOT recorded degraded: nothing was
    // expected to close on this runtime, so no retry could ever succeed. A
    // face that comes back later is picked up by the `tools/change` recompute
    // (face recovery applies without re-registration); a face that EXISTS and
    // THROWS is a different shape and still runs the loud failure ladder below.
    const rootDefs = rootNames()
    const childDefs = hasDefinitionsFace(tools)
      ? tools.definitions!(agent).map((tool) => tool.name)
      : undefined
    if (rootDefs === undefined || childDefs === undefined) {
      if (!faceMissingStated.has(agent.id)) {
        faceMissingStated.add(agent.id)
        log(
          `[omo-agents] child restriction SKIP id=${agent.id} preset=${presetId} seat=${entry.id} `
          + `reason=definitions-face-absent NOT-APPLIED`,
        )
        noteRestrictionFaceMissing()
      }
      // A previously applied layer stays in force — dropping it here would
      // OPEN a seat that is currently closed; this branch can only ever not
      // add a filter, never remove one.
      return true
    }
    unstateFaceMissing(agent.id)

    // Replace discipline (Q-13 §e): lift the previous layer BEFORE adding a
    // new one — layers intersect, so a stale filter would keep biting.
    applied.get(agent.id)?.dispose()

    // D1: the FAILED rungs narrow against the CHILD's OWN view — `definitions`
    // is called WITH the agent as scope, the same face the Q-13 probe read at
    // probe-b4/index.js:36-38 (no scope would be the ROOT GLOBAL view,
    // dsh-tools/lib/index.js:579-581 + types/index.d.ts "omitted selects the
    // global view", and would narrow an allow seat to `allow:[]` instead of the
    // intended still-visible names). This is NOT the primary deny sanitize:
    // deny rung1 below stays the root GLOBAL `rootDefs` — no scope (plan §4.3 /
    // Q-13 §c/§e), untouched by this fix. T4-B2b: BOTH faces are read through
    // the guard above (`childDefs` / `rootNames()`), so the optional-call form
    // `definitions?.()` — which silently produced `[]` and then narrowed an
    // allow seat to `allow:[]` on an observation-less runtime — is gone.
    const childVisible = childDefs
    // The attempt ladder — `sanitize 重试一次 + 不可恢复时保守收口` (plan
    // §4.3). ALLOW seats: (1) the authored allow verbatim (allow is the
    // closure and covers late registrations, Q-13 §f); (2) ONE sanitized retry
    // narrowed to names the child's view really lists, because restrict
    // validates against the scope-visible union and an optional tool that is
    // simply not mounted yet (e.g. `read_image` without attachments) would
    // otherwise throw atomically (§c); (3) `allow: []`, which §b proves closes
    // EVERYTHING including scoped — still inside the looker's contract.
    // DENY seats: (1) deny ∩ ROOT GLOBAL (§c/§e: never the visible union);
    // (2) the delegation core ∩ visible, the minimum H-3 exists for.
    const attempts: readonly { filter: ChildRestriction; label: string }[] =
      seatFilter.allow !== undefined
        ? [
            { filter: { allow: [...seatFilter.allow] }, label: 'allow' },
            {
              filter: { allow: seatFilter.allow.filter((name) => childVisible.includes(name)) },
              label: 'sanitized-retry',
            },
            { filter: failClosedFilter(entry, childVisible), label: 'fail-closed-allow-empty' },
          ]
        : [
            { filter: sanitizeFilterAgainstRootGlobals(seatFilter, rootDefs), label: 'sanitized' },
            { filter: failClosedFilter(entry, childVisible), label: 'fail-closed-deny-core' },
          ]

    let firstError: string | undefined
    for (let attempt = 0; attempt < attempts.length; attempt++) {
      const { filter, label } = attempts[attempt]
      const final = attempt === attempts.length - 1
      // An EMPTY deny filter closes NOTHING. Passing one would print an
      // APPLIED marker over a seat whose leak is still open — fail-open
      // dressed as a verdict — so no call is made. Two honest outcomes:
      //   * attempt 0 (the sanitized rung) and nothing threw ⇒ the root view
      //     simply holds none of the names this seat must not have. Nothing
      //     is closed because nothing needs closing; the target stays
      //     GOVERNED, so the next `tools/change` re-runs the intersection and
      //     closes the name the moment a bundle registers it (plan §4.3's
      //     "deny 名单 ∩ 当前已知 global + tools/change 重算").
      //   * a later rung ⇒ an earlier restrict already threw, so the seat is
      //     recorded degraded with that first error, never as closed.
      if (filter.deny !== undefined && filter.deny.length === 0) {
        if (attempt === 0) {
          log(
            `[omo-agents] child restriction SKIP id=${agent.id} preset=${presetId} seat=${entry.id} `
            + `reason=no-deny-names-in-root-view watching=${CHILD_RESTRICTION_EVENTS.toolsChange}`,
          )
          return true
        }
        degraded.set(agent.id, firstError ?? 'empty-deny-closes-nothing')
        log(
          `[omo-agents] child restriction FAILED id=${agent.id} preset=${presetId} seat=${entry.id} `
          + `rung=${label} failClosed=true reason=empty-deny-closes-nothing`,
        )
        return false
      }
      try {
        restrictCalls++
        const rawDispose = tools.restrict(filter)
        let disposed = false
        const disposer = (): void => {
          if (disposed) return
          disposed = true
          disposeCalls++
          applied.delete(agent.id)
          try {
            // Guard stays open across dispose too — it emits `tools/change`
            // exactly like restrict does (Q-13 §e, run3 A `dispose×1`).
            mutating(() => rawDispose())
          } catch (err) {
            log(`[omo-agents] child restriction dispose FAILED id=${agent.id}: ${String(err)}`)
          }
        }
        applied.set(agent.id, {
          agentId: agent.id,
          presetId,
          seatId: entry.id,
          restriction: filter,
          dispose: disposer,
        })
        degraded.delete(agent.id)
        log(
          `[omo-agents] child restriction APPLIED id=${agent.id} preset=${presetId} seat=${entry.id} `
          + `mode=${filter.allow !== undefined ? 'allow' : 'deny'} names=[${restrictionNames(filter).join(',')}]`
          + `${attempt > 0 ? ` via=${label}` : ''}`,
        )
        return true
      } catch (err) {
        applied.delete(agent.id)
        firstError ??= String(err)
        if (final) {
          degraded.set(agent.id, String(err))
          log(
            `[omo-agents] child restriction FAILED id=${agent.id} preset=${presetId} seat=${entry.id} `
            + `failClosed=true error=${String(err)}`,
          )
          return false
        }
        // The label names the rung that FAILED; the next rung is named in the
        // success line's `via=` so a probe can pair the two.
        log(
          `[omo-agents] child restriction FAILED id=${agent.id} preset=${presetId} seat=${entry.id} `
          + `rung=${label}: ${String(err)}`,
        )
      }
    }
    return false
  }

  /** `agent/created` @mode serial — the pinned application window (§a). */
  function onAgentCreated(payload?: any): void {
    const agent: RestrictionAgentLike | undefined = payload?.agent
    if (agent === undefined || typeof agent.id !== 'string') return
    const verdict = resolveChildPresetIdentity(agent)
    switch (verdict.outcome) {
      case 'seat': {
        const target: GovernedTarget = { agent, entry: verdict.entry, presetId: verdict.presetId }
        governed.set(agent.id, target)
        restrictOne(target)
        return
      }
      case 'conductor':
        // Same NOT-APPLIED token family as every other non-applying branch, so
        // one grep finds every seat the layer left open (R1-F3).
        log(`[omo-agents] child restriction SKIP id=${agent.id} preset=${verdict.presetId} reason=conductor NOT-APPLIED`)
        return
      case 'inherited-concerto':
        log(
          `[omo-agents] child restriction SKIP id=${agent.id} reason=inherited-concerto NOT-APPLIED `
          + `(0.2.0-rc.2 stamps the PARENT preset on the child header; seat undeterminable, 不猜)`,
        )
        return
      case 'unknown-preset':
        log(
          `[omo-agents] child restriction SKIP id=${agent.id} preset=${verdict.presetId} `
          + `reason=preset-not-in-roster NOT-APPLIED`,
        )
        return
      case 'no-identity':
        log(
          `[omo-agents] child restriction SKIP id=${agent.id} reason=no-preset-identity NOT-APPLIED `
          + `(composedPreset / presetForSession / header.agentPreset all absent)`,
        )
        return
    }
  }

  /**
   * `tools/change` — NO payload (Q-13 §d) ⇒ full re-read of every governed
   * child. restrict/dispose emit this same event, hence the synchronous
   * reentry guard (§e: depth=1, guard-blocked=1, no recursion).
   */
  function onToolsChange(): void {
    if (recomputing) {
      recomputeBlocked++
      return
    }
    recomputeCalls++
    // The guard opens for the WHOLE sweep: every dispose and every restrict
    // inside it emits `tools/change` again (Q-13 §d/§e — depth=1,
    // guard-blocked=1, no recursion).
    mutating(() => {
      for (const [agentId, target] of [...governed.entries()]) {
        const tools = childTools(target.agent)
        if (tools === undefined) {
          // Gone / settled child: drop it, loudly (Q-13 §a inactive context).
          governed.delete(agentId)
          applied.delete(agentId)
          degraded.set(agentId, 'tools-face-gone')
          log(`[omo-agents] child restriction DROPPED id=${agentId} reason=tools-face-gone`)
          continue
        }
        restrictOne(target)
      }
    })
  }

  /** `agent/disposed` @mode emit — clear the per-agent maps (Q-13 §e). */
  function onAgentDisposed(payload?: any): void {
    const agentId: string | undefined = payload?.agent?.id
    if (agentId === undefined) return
    applied.delete(agentId)
    governed.delete(agentId)
    degraded.delete(agentId)
    // T4-B2b: the absent-face verdict is per live agent; a fresh child with
    // the same id slot gets its own loud verdict, not this one's silence.
    unstateFaceMissing(agentId)
  }

  const listenerHandles: readonly unknown[] = [
    host.on(CHILD_RESTRICTION_EVENTS.created, onAgentCreated),
    host.on(CHILD_RESTRICTION_EVENTS.toolsChange, onToolsChange),
    host.on(CHILD_RESTRICTION_EVENTS.disposed, onAgentDisposed),
  ]

  let disposed = false
  return {
    dispose(): void {
      if (disposed) return
      disposed = true
      // Listeners FIRST: nothing may re-restrict a layer we are lifting.
      for (const handle of [...listenerHandles].reverse()) {
        if (typeof handle === 'function') {
          try {
            (handle as () => void)()
          } catch (err) {
            log(`[omo-agents] child restriction listener dispose FAILED: ${String(err)}`)
          }
        }
      }
      for (const application of [...applied.values()]) application.dispose()
      applied.clear()
      governed.clear()
      degraded.clear()
      faceMissingStated.clear()
    },
    live: () => [...applied.values()],
    degraded: () => [...degraded.entries()].map(([agentId, reason]) => ({ agentId, reason })),
    counters: () => ({ restrict: restrictCalls, dispose: disposeCalls, recompute: recomputeCalls, recomputeBlocked }),
  }
}
