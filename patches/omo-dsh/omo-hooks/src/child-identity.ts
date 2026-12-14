// child-identity.ts — T6-B1 (phase6.5-plan.md §4.4 WP-3): the ONE new child
// identity data layer. Pure, deps-injected, zero boot, never throws.
//
// ═══════════ UPSTREAM SOURCE / ATTRIBUTION (frozen tag v4.19.4, commit b072d279110bdda2c6ac2525d0d24dc54d16148a; PRE-1) ═══════════
// 语义移植 of ONE half, not a copy of any single upstream file. SEMANTIC 出处:
//   packages/omo-opencode/src/hooks/prometheus-md-only/agent-resolution.ts
//   packages/omo-opencode/src/hooks/prometheus-md-only/agent-matcher.ts
//   packages/omo-opencode/src/hooks/prometheus-md-only/hook.ts
// — the upstream sites that answer「which seat is this session」; their
// `descriptor.persona` read is exactly the semantics step ⑤ below carries (the
// legacy fallback). These three paths are the manifest's OWN verified
// `upstreamFiles` of the `prometheus-md-only` row — quoted from there, not
// re-surveyed here — and no line number is claimed, because nothing was copied
// line for line.
// The OTHER halves — `header.origin === 'subagent'` as the ONLY child criterion,
// the effective-preset projection, and the two read faces (`presetForSession` /
// `stateOf`) — are **DSH 原生 / 无上游对应物**: original work of this repository
// (P6.5-T6-B1, measured by the Q-4 probe). Upstream v4.19.4 has no `origin`
// field and no preset projection, so those halves have no upstream file and none
// is claimed (the NATIVE_DECLARATIONS vocabulary gate 6 c16/c25 uses).
//
// ═══════════ PLACEMENT — RESOLVED (T6 micro-fix round, after the B3 registration) ═══════════
// This file is a support library, NOT a listener: it registers nothing and
// therefore can have NO manifest row — `validateManifest` demands a non-empty
// `upstreamFiles` AND a registration `event` on every row, and a module that
// registers nothing could state neither without inventing upstream files and a
// fake event. The house rule for such a module is precedented TWICE and says it
// lives OUTSIDE `src/hooks/`, where c12/c13/c21 do not enumerate it:
// `src/dsh-runtime-shape.ts` (same face — shared, DSH-native, consumed by
// several listeners; its own header says the c12 contract is 「a rule about
// PORTED listeners, and this is not one」) and
// `src/services/stop-continuation-guard.ts` (NOTICES row: 「无 manifest 条目 …
// 不入 c13 文件集核对」; record c29's header states the same rule for
// `src/ast-grep/`). Placing this file at `src/hooks/child-identity.ts` was the
// error that turned gate 6 red at cbb023f: c13's BACKWARD arm
// (`src/hooks/<id>.ts with no manifest entry`) does not skip non-listeners, so
// the invisibility `tests/omo-hooks/strip-only.test.ts` originally assumed for it
// was FALSE for a TOP-LEVEL file in that directory. The terminal fix named by
// `.omo/evidence/p65t6/b3/gate-fix.md` §5 has now been PERFORMED: the file lives
// at `src/child-identity.ts` (the dsh-runtime-shape precedent), all 5 consumer
// specifiers and the test specifiers moved with it, and the strip-only census line
// registers it under its new `src/`-root name — where the invisibility is now
// TRUE and this roster, not c13, is its only coverage. The NOTICES row + the two
// c21 count anchors returning to `16 / 27` sit OUTSIDE this round's write
// allowlist (THIRD_PARTY_NOTICES.md is not in it) and are handed to the main
// thread's same commit, registered in `.omo/evidence/p65t6/b3/gate-fix.md`.
//
// ═══════════ WHY THIS EXISTS (plan §4.4; Q-4 钉测 `.omo/evidence/p65t1/q4-identity-probe.md`) ═══════════
// Before 6.5 every consumer identified a delegation child through the child's
// durable `subagent/descriptor.persona`. Two real-data shapes break that:
//   * on 0.2.2-rc.2 a new child's descriptor carries NO persona and NO
//     toolFilter (Q-4 §a, F-5 实证); its identity lives in `header.agentPreset`
//     = the CHILD preset id, advanced into the effective-preset projection;
//   * on 0.2.0 a legacy child's `header.agentPreset` is the PARENT conductor
//     preset (`concerto`) and only `descriptor.persona` names the seat (H-2),
//     so the preset step must NOT short-circuit the persona fallback.
// And a top-level session MAY select an internal child preset by hand — that
// is still not a child (H-2 反例), which is why the child decision runs FIRST
// and comes ONLY from `header.origin === 'subagent'`.
//
// ═══════════ THE PINNED JUDGMENT ORDER (主线程裁定 1, mirrors plan §4.4) ═══════════
//   ① child 判定 = ONLY `session.header.origin === 'subagent'`. The descriptor
//      is an auxiliary output/legacy carrier, never a child criterion (Q-4 §c:
//      「header 无值 ≠ 非 child」 cuts the other way — origin is the criterion).
//   ② not a child → `{child:false}` immediately (top-level session selecting an
//      internal preset short-circuits here, before ③④⑤ — H-2).
//   ③ effective preset = feature-detect dispatch over the version's NON-
//      deprecated read face, in this fixed order (登记语义):
//        a. `presetForSession(session)`      — the rc.2 registry face
//           (`agentPresets`; Q-4: P = f(header, agent-preset/selected 事件),
//           registry session.ts:40-42; reading P already covers header init
//           fallback, event count is at most a boolean discriminator);
//        b. `stateOf(session, 'agentPreset')` — the 0.2.0 projections face
//           (@deprecated ON rc.2, current on 0.2.0; used ONLY when face (a) is
//           absent, and that use is registered here, not hidden).
//      A throw while reading either face is "投影不可读" → treated as no
//      preset for step ④ and falls through to ⑤ (discipline ②: fail-open).
//   ④ preset ∈ knownChildPresetIds → `{child:true, presetId}` — a NEW child.
//      rc.2 new children (descriptor without persona) hit here via presetId.
//   ⑤ preset ∉ knownChildPresetIds (e.g. `concerto` or a foreign preset) →
//      legacy fallback: scan the session's own in-memory `subagent/descriptor`
//      (mirrors prometheus-md-only's readDescriptorIdentity; first event is
//      authoritative) → persona present → `{child:true, legacyPersona}`; no
//      persona → `{child:true, undecidable:true}` (the consumer's existing
//      conservative path).
//
// Caching is deliberately the CONSUMER's job (this function is stateless);
// the consumer decides cacheability (durable facts only) — see
// prometheus-md-only's `isPrometheusSession` for the pinned policy.

/** The `omo-` prefix every roster child preset id is authored with (WP-2 §4.3). */
export const CHILD_PRESET_ID_PREFIX = 'omo-'

/** The conductor seat id — it rides the `concerto` preset and has NO child preset id. */
export const CONDUCTOR_SEAT_ID = 'sisyphus'

/** The projection key the effective preset lives under (both read faces, both versions). */
export const AGENT_PRESET_PROJECTION_KEY = 'agentPreset'

/**
 * Pure derivation of the known child preset ids from roster agent ids, in the
 * authored `omo-<id>` form. This is a DERIVATION, not a second roster: the
 * list input is the single source and the repo suite asserts the derived set
 * equals the roster's delegation-row `presetId` set
 * (`tests/omo-hooks/child-identity.test.ts`, cross-package import is legal
 * test-side only). The conductor seat maps to NOTHING: `concerto` is not a
 * child preset id (`roster.childPresetId('sisyphus')` throws for exactly this
 * reason), so feeding it a roster id list drops the conductor silently.
 */
export function deriveChildPresetIds(agentIds: readonly string[]): string[] {
  return agentIds
    .filter((id) => id.length > 0 && id !== CONDUCTOR_SEAT_ID)
    .map((id) => `${CHILD_PRESET_ID_PREFIX}${id}`)
}

/** The session shape this module reads (leaves only; live session or fake). */
export interface IdentitySessionLike {
  readonly header?: { readonly origin?: unknown }
  ownEvents?(): readonly unknown[]
  snapshotEvents?(): readonly unknown[]
}

/**
 * The two effective-preset read faces, narrowed structurally and merged into
 * ONE optional surface. `presetForSession` is the rc.2 registry face
 * (`agentPresets` service); `stateOf` is the 0.2.0 projections face
 * (`sessionProjections`; @deprecated on rc.2 — its use there is registered in
 * the header above). Dispatch order is FIXED: presetForSession first.
 */
export interface PresetProjectionsLike {
  presetForSession?(session: unknown): unknown
  stateOf?(session: unknown, key: string): unknown
}

/** Deps the consumer injects. `projections` is optional by design: absent →
 *  step ③ yields no preset and a child can only resolve through ⑤ legacy. */
export interface ChildIdentityDeps {
  readonly knownChildPresetIds: ReadonlySet<string>
  readonly projections?: PresetProjectionsLike
}

/** The verdict union — exactly the主线程裁定 shape, nothing else. */
export type ChildIdentityVerdict =
  | { readonly child: false }
  | { readonly child: true; readonly presetId: string }
  | { readonly child: true; readonly legacyPersona: string }
  | { readonly child: true; readonly undecidable: true }

/** A non-empty string or undefined, defensively (every face returns `unknown`). */
function readNonEmptyString(candidate: unknown): string | undefined {
  return typeof candidate === 'string' && candidate.length > 0 ? candidate : undefined
}

/**
 * The descriptor scan (mirrors prometheus-md-only's readDescriptorIdentity —
 * the FIRST `subagent/descriptor` event is authoritative, in-memory log only,
 * no disk reads, leaf reads only). Returns found=false when the log is
 * unreadable too: a throw is fail-open ②, not a child-criterion.
 */
export function scanDescriptorPersona(session: unknown): {
  readonly found: boolean
  readonly persona: string | undefined
} {
  if (typeof session !== 'object' || session === null) return { found: false, persona: undefined }
  const s = session as IdentitySessionLike
  let events: readonly unknown[]
  try {
    if (typeof s.ownEvents === 'function') events = s.ownEvents()
    else if (typeof s.snapshotEvents === 'function') events = s.snapshotEvents()
    else return { found: false, persona: undefined }
  } catch {
    return { found: false, persona: undefined }
  }
  for (const event of events) {
    if (typeof event !== 'object' || event === null) continue
    if ((event as { readonly type?: unknown }).type !== 'subagent/descriptor') continue
    const data = (event as { readonly data?: unknown }).data
    if (typeof data !== 'object' || data === null) return { found: true, persona: undefined }
    return {
      found: true,
      persona: readNonEmptyString((data as { readonly persona?: unknown }).persona),
    }
  }
  return { found: false, persona: undefined }
}

/**
 * The effective preset via the feature-detect face dispatch (header ③).
 * `undefined` = "no readable effective preset" (absent faces, a null-ish
 * projection value, or a throw — 投影不可读 goes to ⑤, never a re-invented
 * header majority vote).
 */
export function readEffectivePreset(
  session: unknown,
  projections: PresetProjectionsLike | undefined,
): string | undefined {
  if (projections === undefined) return undefined
  try {
    if (typeof projections.presetForSession === 'function') {
      return readNonEmptyString(projections.presetForSession(session))
    }
    if (typeof projections.stateOf === 'function') {
      return readNonEmptyString(projections.stateOf(session, AGENT_PRESET_PROJECTION_KEY))
    }
  } catch {
    return undefined
  }
  return undefined
}

/** Is this session a delegation child? ONLY `header.origin === 'subagent'`. */
function isSubagentOrigin(session: unknown): boolean {
  if (typeof session !== 'object' || session === null) return false
  const header = (session as IdentitySessionLike).header
  if (typeof header !== 'object' || header === null) return false
  return (header as { readonly origin?: unknown }).origin === 'subagent'
}

/**
 * Narrow a `ctx.get`/injected service candidate to {@link PresetProjectionsLike}
 * (the optional projections face; absent or face-less candidates → `undefined`,
 * never a throw). The registrar feature-detects `agentPresets` (rc.2 registry,
 * carries `presetForSession`) BEFORE `sessionProjections` (0.2.0, carries
 * `stateOf`); whichever surface exposes a read face first is the one used, and
 * {@link readEffectivePreset} keeps that same dispatch order internally.
 */
export function narrowPresetProjections(candidate: unknown): PresetProjectionsLike | undefined {
  if (typeof candidate !== 'object' || candidate === null) return undefined
  const c = candidate as { readonly presetForSession?: unknown; readonly stateOf?: unknown }
  if (typeof c.presetForSession === 'function' || typeof c.stateOf === 'function') {
    return c as PresetProjectionsLike
  }
  return undefined
}

/**
 * The identity read (judgment order pinned above). Never throws (discipline ②):
 * every platform read is narrowed and guarded, and every unreadable surface
 * routes toward the conservative branch instead of a deny.
 */
export function readChildIdentity(
  session: unknown,
  deps: ChildIdentityDeps,
): ChildIdentityVerdict {
  // ①② child 判定 first — a non-child short-circuits before any preset read.
  if (!isSubagentOrigin(session)) return { child: false }
  // ③ effective preset over the version's non-deprecated face.
  const preset = readEffectivePreset(session, deps.projections)
  // ④ known child preset → NEW identity.
  if (preset !== undefined && deps.knownChildPresetIds.has(preset)) {
    return { child: true, presetId: preset }
  }
  // ⑤ legacy fallback — the preset step must NOT short-circuit here (H-2:
  // a 0.2.0 child's header is the parent's `concerto`).
  const descriptor = scanDescriptorPersona(session)
  if (descriptor.persona !== undefined) return { child: true, legacyPersona: descriptor.persona }
  return { child: true, undecidable: true }
}
