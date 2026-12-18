// roster.ts — Phase 2 SINGLE source of truth for the 11-agent roster
// (docs/plans/phase2-dev/phase2-plan.md §4.1/§4.2/§4.4/§4.6; task P2-T2;
// data table docs/plans/phase2-dev/phase2-roster.md §1 总表).
//
// WHY THIS FILE EXISTS (plan §4.2). Before Phase 2 the roster knowledge was
// smeared across three places: model-routes.ts hardcoded {sisyphus, explore},
// concerto-preset.ts had an explore-only renderer, and the concerto template
// YAML carried explore-only sentinels. Scaling to 11 agents would have
// reproduced that per-agent hardcoding ten times. Everything per-agent that
// more than one module needs — id (== toolName == persona basename), persona
// markdown file, route env override pair, default route, mirror class,
// maxDepth, allowlist, write capability, delegation-target flag — is declared
// ONCE here; every consumer derives from these rows.
//
// THE ONE SHAPE DECISION — sisyphus is ROUTE-ONLY. The conductor is the
// main-session persona (the concerto preset's persona row), NOT a
// dsh-tool-subagent instance, so it is not one of the 10 delegation tools. Its
// route is nevertheless part of this single source (11 routes; the delegation
// rows consume 10) per plan §4.2. That is expressed as a FIELD on the row —
// `delegation: false` — chosen over a separate exported constant so that "all
// 11 routes" stays ONE array and no consumer can silently forget the
// conductor's route. The conductor row carries no `class` / `maxDepth` /
// `personaFile`: phase2-roster.md §1 总表 records those cells as `—` (it is
// neither a read-only/worker/orchestrator/allowlist child nor a single persona
// markdown file — its prompt is assembled from SISYPHUS_SECTION_ORDER). Those
// three fields are therefore OPTIONAL on `RosterEntry`; on the 10 delegation
// rows they are present and load-bearing (see `isDelegationEntry`, and
// `denyToolNamesFor`, which throws if a delegation row is missing its class
// rather than silently rendering a filter-less child).
//
// ORDER IS SEMANTIC. ROSTER is ordered exactly like phase2-roster.md §1 总表
// (sisyphus, explore, hephaestus, oracle, librarian, plan-consultant,
// plan-reviewer, atlas, multimodal-looker, sisyphus-junior, prometheus).
// `DELEGATION_TOOL_NAMES` is derived in that order, so the deny-sentinel
// renderer (P2-T15) and the static assertions (P2-T20) emit a stable list.
// (The illustrative deny flow-sequence printed in roster §1's "deny 列表"
// block happens to reorder the same 10 names; plan §4.4 requires that list to
// be COMPUTED from this module, so the derived roster order above is
// authoritative rather than the printed example — the two lists are equal as
// sets.)
//
// The `import type` below is erased by Node 24 type-stripping, so model-routes.ts
// may import this module at runtime without creating an import cycle.

import type { ModelRoute } from './model-routes.ts'

/**
 * The four tool-filter mirror classes of plan §4.4, mapping the OMO
 * `permission` semantics onto the DSH `dsh-tool-subagent` `toolFilter`.
 */
export type AgentClass = 'read-only' | 'worker' | 'orchestrator' | 'allowlist'

/**
 * One `OMO_<AGENT>_{PROVIDER,MODEL}` override pair. Names are literal below
 * (not computed) because phase2-roster.md §1 总表 lists them per row and they
 * are the deployment's documented configuration surface; roster.test.ts pins
 * them against the `id.toUpperCase().replaceAll('-', '_')` rule as well.
 */
export interface RouteEnvVars {
  readonly provider: string
  readonly model: string
}

/**
 * One row of the roster (plan §4.2). `class`, `maxDepth` and `personaFile`
 * are optional ONLY for the route-only conductor row (see header); every
 * delegation row declares them.
 */
export interface RosterEntry {
  /** 'oracle' — simultaneously the DSH toolName and the persona file basename. */
  readonly id: string
  /**
   * T3-B1 (phase6.5-plan.md §4.3 WP-2) — the row's OWN agent-preset id, and
   * the PRODUCTION TRUTH SOURCE for it: `child-presets.ts` reads this field for
   * every `PresetDefinition.id` (`buildChildPresetDefinition`'s id), every
   * delegation row's `agentPreset` (`delegationRows`) and every `description`
   * (`childPresetDescription`) — cited by symbol, not by line number, because the
   * file shifts, so what is authored here is what gets
   * registered. The 10 delegation rows author `omo-<seatId>`; the conductor row
   * authors `concerto`, the ONE authored exception — its preset is the concerto
   * mode preset whose id is `concerto` (not `omo-sisyphus`) and whose
   * composition is the conductor composition, not a child (mirrors how
   * `personaFile` is absent-by-design on this row rather than derived).
   *
   * `childPresetId()` is therefore NOT the production id source: it is a TEST
   * INVARIANT — `tests/omo-agents/child-presets.test.ts` asserts, seat by seat,
   * that `entry.presetId === childPresetId(entry.id)` for all 10 delegation
   * rows and that the conductor's literal is `concerto`. A typo in one of these
   * cells turns that assertion red instead of registering a phantom preset that
   * the derived delegation rows could never resolve.
   */
  readonly presetId: string
  /** 'oracle-persona.md' under system-sections/ (absent on the conductor row). */
  readonly personaFile?: string
  /** The per-field env override pair, e.g. OMO_ORACLE_PROVIDER / OMO_ORACLE_MODEL. */
  readonly routeEnvVars: RouteEnvVars
  /** The plan §4.6 seat default; the per-row comment names the OMO chain head. */
  readonly defaultRoute: ModelRoute
  /** The plan §4.4 mirror class (absent on the conductor row). */
  readonly class?: AgentClass
  /**
   * The INVOKED row's depth cap — every delegation row is 2 (absent on the
   * conductor). Semantics corrected 2026-09-13 (arbiter D-2026-09-13-01): dsh
   * reads the CALLED row's cap, not the caller's subtree budget
   * (dsh-tool-subagent/lib/index.js:508-519 folds `config.maxDepth` into
   * `request.maxDepth`; dsh-subagent/lib/index.js:432-438 `resolveChildDepth`
   * throws once `parent.depth + 1 > maxDepth`). A uniform 2 therefore permits
   * the chain conductor 0 → atlas 1 → worker 2 while making depth 3
   * structurally impossible; the deny lists (F1) remain the primary guard and
   * this cap is defense-in-depth. The 1|2 union is unchanged.
   */
  readonly maxDepth?: 1 | 2
  /** Only multimodal-looker: ['read', 'read_image'] (plan §4.4 H-1 mapping). */
  readonly allowTools?: readonly string[]
  /** worker + orchestrator = true; read-only / allowlist = false (plan §4.2). */
  readonly writeCapable: boolean
  /** true for the 10 `dsh-tool-subagent` targets; false for the conductor. */
  readonly delegation: boolean
}

/**
 * The 11-row roster, in phase2-roster.md §1 总表 order. Seat defaults are the
 * plan §4.6 three-seat map (strong / fast / vision); the default distribution
 * intentionally COALESCES (7 strong, 3 fast, 1 vision) — "independent route"
 * means independently overridable, not default-distinct (plan §5 "明确不属于
 * 退出标准"). `as const satisfies` keeps the literal ids for `AgentId` while
 * still checking the shape against RosterEntry.
 */
const ROSTER_ROWS = [
  {
    id: 'sisyphus',
    // T3-B1 child-preset id (WP-2 single source): see RosterEntry.presetId.
    presetId: 'concerto',
    // Route-only conductor row (see header): no personaFile / class / maxDepth.
    routeEnvVars: { provider: 'OMO_SISYPHUS_PROVIDER', model: 'OMO_SISYPHUS_MODEL' },
    // STRONG seat — deepseek-official / deepseek-v4-pro. OMO chain-head
    // reference: the conductor sits on the strong row of plan §4.6 ("claude-opus-5
    // / gpt-5.6-sol 系"); this is the pre-existing MVP T14 conductor route and is
    // UNCHANGED, including its env names (backward compatibility).
    defaultRoute: { provider: 'deepseek-official', model: 'deepseek-v4-pro' },
    writeCapable: true,
    delegation: false,
  },
  {
    id: 'explore',
    // T3-B1 child-preset id (WP-2 single source): see RosterEntry.presetId.
    presetId: 'omo-explore',
    personaFile: 'explore-persona.md',
    routeEnvVars: { provider: 'OMO_EXPLORE_PROVIDER', model: 'OMO_EXPLORE_MODEL' },
    // FAST seat — deepseek (llm-pi-ai catalog route) / deepseek-flash. OMO
    // chain head (roster §2.1 + plan §4.6): the "gpt-5.6-luna-fast /
    // deepseek-v4-flash 系" fast row for read-only retrieval — on the pinned
    // 0.2.x runtime that chain's DeepSeek fast id is `deepseek-flash`: the
    // installed pi-ai@0.87.1 deepseek.json (under
    // ~/.npm-global/lib/node_modules/@deepseek-ai/dsh/node_modules/) lists
    // EXACTLY deepseek-flash + deepseek-v4-pro; `deepseek-v4-flash` was the
    // 0.1.x-era id (pi-ai@0.85.1) and no 0.2.x catalog lists it (T12b cutover).
    defaultRoute: { provider: 'deepseek', model: 'deepseek-flash' },
    class: 'read-only',
    // maxDepth 2 (roster §1 修正块): pre-Phase-2 this row was 1; under the
    // corrected target-row semantics a maxDepth-1 row could never be invoked by
    // depth-1 atlas (its call would be depth 2 > 1). All 10 delegation rows are
    // 2 — chain cap 2 levels.
    maxDepth: 2,
    writeCapable: false,
    delegation: true,
  },
  {
    id: 'hephaestus',
    // T3-B1 child-preset id (WP-2 single source): see RosterEntry.presetId.
    presetId: 'omo-hephaestus',
    personaFile: 'hephaestus-persona.md',
    routeEnvVars: { provider: 'OMO_HEPHAESTUS_PROVIDER', model: 'OMO_HEPHAESTUS_MODEL' },
    // STRONG seat — frontier autonomous deep worker. OMO chain head (roster
    // §2.2, AGENT_MODEL_REQUIREMENTS direct read): `gpt-5.6-sol medium` only,
    // requiresProvider openai/copilot/opencode/vercel — a top reasoning seat,
    // so DeepSeek's strong model (R1: DeepSeek-family first; the requiresProvider
    // gate is deliberately not ported).
    defaultRoute: { provider: 'deepseek-official', model: 'deepseek-v4-pro' },
    class: 'worker',
    maxDepth: 2,
    writeCapable: true,
    delegation: true,
  },
  {
    id: 'oracle',
    // T3-B1 child-preset id (WP-2 single source): see RosterEntry.presetId.
    presetId: 'omo-oracle',
    personaFile: 'oracle-persona.md',
    routeEnvVars: { provider: 'OMO_ORACLE_PROVIDER', model: 'OMO_ORACLE_MODEL' },
    // STRONG seat — read-only high-IQ architecture/debug advisor. OMO chain
    // head (roster §2.3): gpt-5.6-sol xhigh → gemini-3.1-pro high →
    // claude-opus-5 max → glm-5.2; a max-effort advisor belongs on the strong seat.
    defaultRoute: { provider: 'deepseek-official', model: 'deepseek-v4-pro' },
    class: 'read-only',
    maxDepth: 2,
    writeCapable: false,
    delegation: true,
  },
  {
    id: 'librarian',
    // T3-B1 child-preset id (WP-2 single source): see RosterEntry.presetId.
    presetId: 'omo-librarian',
    personaFile: 'librarian-persona.md',
    routeEnvVars: { provider: 'OMO_LIBRARIAN_PROVIDER', model: 'OMO_LIBRARIAN_MODEL' },
    // FAST seat — documentation / OSS source search. OMO chain head (roster
    // §2.4): gpt-5.6-luna-fast low → deepseek-v4-flash → qwen3.7-plus → …;
    // the upstream chain's DeepSeek fast entry lives on the pinned 0.2.x
    // runtime as `deepseek-flash` (installed pi-ai@0.87.1 deepseek.json lists
    // it; `deepseek-v4-flash` is the 0.1.x-era id, dropped with the T12b
    // cutover) — same direction (cheap exploration volume).
    defaultRoute: { provider: 'deepseek', model: 'deepseek-flash' },
    class: 'read-only',
    maxDepth: 2,
    writeCapable: false,
    delegation: true,
  },
  {
    id: 'plan-consultant',
    // T3-B1 child-preset id (WP-2 single source): see RosterEntry.presetId.
    presetId: 'omo-plan-consultant',
    personaFile: 'plan-consultant-persona.md',
    routeEnvVars: { provider: 'OMO_PLAN_CONSULTANT_PROVIDER', model: 'OMO_PLAN_CONSULTANT_MODEL' },
    // STRONG seat — pre-plan gap analysis (OMO v4 name: metis). OMO chain head
    // (roster §2.5): claude-opus-5 high → kimi-k3 low; finding hidden intent and
    // AI failure points is a reasoning task, so the strong seat.
    defaultRoute: { provider: 'deepseek-official', model: 'deepseek-v4-pro' },
    class: 'read-only',
    maxDepth: 2,
    writeCapable: false,
    delegation: true,
  },
  {
    id: 'plan-reviewer',
    // T3-B1 child-preset id (WP-2 single source): see RosterEntry.presetId.
    presetId: 'omo-plan-reviewer',
    personaFile: 'plan-reviewer-persona.md',
    routeEnvVars: { provider: 'OMO_PLAN_REVIEWER_PROVIDER', model: 'OMO_PLAN_REVIEWER_MODEL' },
    // STRONG seat — plan review (OMO v4 name: momus). OMO chain head (roster
    // §2.6): gpt-5.6-terra high → gpt-5.6-sol xhigh; adversarial review rigor
    // is a strong-seat task (ROADMAP names plan-reviewer as the read-only exemplar).
    defaultRoute: { provider: 'deepseek-official', model: 'deepseek-v4-pro' },
    class: 'read-only',
    maxDepth: 2,
    writeCapable: false,
    delegation: true,
  },
  {
    id: 'atlas',
    // T3-B1 child-preset id (WP-2 single source): see RosterEntry.presetId.
    presetId: 'omo-atlas',
    personaFile: 'atlas-persona.md',
    routeEnvVars: { provider: 'OMO_ATLAS_PROVIDER', model: 'OMO_ATLAS_MODEL' },
    // STRONG seat — todo-execution orchestrator (the only sub-agent that keeps
    // the delegation tools). OMO chain head (roster §2.7): claude-sonnet-5 →
    // kimi-k3 → gpt-5.6-sol medium → minimax-m3; orchestration quality justifies
    // the strong seat. maxDepth 2 expresses its role AND, under the corrected
    // target-row semantics, is what lets atlas(1) call the other rows at depth 2
    // (roster §1 修正块). Its own recursion caps at depth 2 by the same rule.
    defaultRoute: { provider: 'deepseek-official', model: 'deepseek-v4-pro' },
    class: 'orchestrator',
    maxDepth: 2,
    writeCapable: true,
    delegation: true,
  },
  {
    id: 'multimodal-looker',
    // T3-B1 child-preset id (WP-2 single source): see RosterEntry.presetId.
    presetId: 'omo-multimodal-looker',
    personaFile: 'multimodal-looker-persona.md',
    routeEnvVars: { provider: 'OMO_MULTIMODAL_LOOKER_PROVIDER', model: 'OMO_MULTIMODAL_LOOKER_MODEL' },
    // VISION seat — deepseek-official / deepseek-flash, the ONLY id on the
    // pinned 0.2.x official route whose catalog entry advertises image input
    // (installed dsh-llm-deepseek/lib/index.js DEFAULT_MODELS: deepseek-flash
    // inputModalities ["text","image"] + deepseek-v4-pro text-only; the
    // 0.1.x-era deepseek-v4-flash-vision-exp is gone — T12b cutover). NEVER
    // give this seat a text-only id: the harness would silently project images
    // to text. OMO chain head (roster §2.8): gpt-5.6-sol low → kimi-k3 →
    // glm-4.6v → gpt-5-nano. The default provider is deepseek-official because
    // it is registered by the base composition in every profile with no settings
    // dependency (plan §6 R-4).
    defaultRoute: { provider: 'deepseek-official', model: 'deepseek-flash' },
    class: 'allowlist',
    maxDepth: 2,
    // Plan §4.4 H-1 mapping: OMO's single `read` splits in DSH into `read`
    // (UTF-8 text) + `read_image` (conditionally registered by dsh-tool-fs while
    // `attachments` is mounted — inherited by concerto children). `allow: [read]`
    // alone would hide `read_image` and close the vision entry point.
    allowTools: ['read', 'read_image'],
    writeCapable: false,
    delegation: true,
  },
  {
    id: 'sisyphus-junior',
    // T3-B1 child-preset id (WP-2 single source): see RosterEntry.presetId.
    presetId: 'omo-sisyphus-junior',
    personaFile: 'sisyphus-junior-persona.md',
    routeEnvVars: { provider: 'OMO_SISYPHUS_JUNIOR_PROVIDER', model: 'OMO_SISYPHUS_JUNIOR_MODEL' },
    // FAST seat — focused executor without delegation rights (volume work). OMO
    // chain head (roster §2.9): the atlas chain plus a big-pickle fallback; as a
    // category-worker successor it is throughput-oriented, so the fast seat —
    // deepseek-flash on the pinned 0.2.x pi-ai catalog (installed pi-ai@0.87.1
    // deepseek.json; the 0.1.x-era deepseek-v4-flash id is dropped, T12b).
    defaultRoute: { provider: 'deepseek', model: 'deepseek-flash' },
    class: 'worker',
    maxDepth: 2,
    writeCapable: true,
    delegation: true,
  },
  {
    id: 'prometheus',
    // T3-B1 child-preset id (WP-2 single source): see RosterEntry.presetId.
    presetId: 'omo-prometheus',
    personaFile: 'prometheus-persona.md',
    routeEnvVars: { provider: 'OMO_PROMETHEUS_PROVIDER', model: 'OMO_PROMETHEUS_MODEL' },
    // STRONG seat — interview-style strategic planning (as a delegation target
    // its interviewer becomes the conductor, see roster §2.10). OMO chain head
    // (roster §2.10): claude-fable-5 xhigh → kimi-k3 max; long-horizon strategy
    // on the strong seat.
    defaultRoute: { provider: 'deepseek-official', model: 'deepseek-v4-pro' },
    class: 'read-only',
    maxDepth: 2,
    writeCapable: false,
    delegation: true,
  },
] as const satisfies readonly RosterEntry[]

/**
 * Every roster id, in roster order — derived from the literal rows above, so a
 * typo in an `id` cannot silently widen the union.
 */
export type AgentId = (typeof ROSTER_ROWS)[number]['id']

/**
 * The 11-row roster, in roster order, as `RosterEntry[]`. The literal tuple
 * above is deliberately NOT exported under this name: `as const` omits the
 * optional keys a row does not declare, which makes a legitimate branch on
 * `class` / `maxDepth` / `personaFile` (the conductor's `—` cells) a type
 * error. Widening here keeps one authored array while giving every consumer
 * the declared shape; `AgentId` still comes from the literals.
 */
export const ROSTER: readonly RosterEntry[] = ROSTER_ROWS

/** The 10 delegation target ids (every roster id except the conductor). */
export type DelegationAgentId = Exclude<AgentId, 'sisyphus'>

/** Every roster id, in roster order. */
export const ALL_AGENT_IDS: readonly AgentId[] = ROSTER_ROWS.map((entry) => entry.id)

/**
 * A delegation row with the fields the plan guarantees for the 10
 * `dsh-tool-subagent` targets present (narrowed by `isDelegationEntry`).
 */
export type DelegationRosterEntry = RosterEntry & {
  readonly delegation: true
  readonly class: AgentClass
  readonly maxDepth: 1 | 2
  readonly personaFile: string
}

/** Narrows a roster row to a delegation target (conductor row → false). */
export function isDelegationEntry(entry: RosterEntry): entry is DelegationRosterEntry {
  return entry.delegation
    && entry.class !== undefined
    && entry.maxDepth !== undefined
    && entry.personaFile !== undefined
}

/**
 * The 10 delegation-target rows, in roster order (typed narrowing via the
 * predicate above).
 */
export const DELEGATION_ENTRIES: readonly DelegationRosterEntry[] = ROSTER.filter(isDelegationEntry)

/**
 * The ORDERED list of the 10 delegation toolNames — all roster rows except the
 * conductor, in roster order. Consumed by the per-row deny-sentinel renderer
 * (P2-T15) and by roster/model-route assertions (P2-T17/P2-T20).
 */
export const DELEGATION_TOOL_NAMES: readonly DelegationAgentId[] = DELEGATION_ENTRIES.map(
  // `DELEGATION_ENTRIES` is the predicate-filtered subset, so it never contains
  // the conductor and every id is a DelegationAgentId; that invariant is known
  // only here, hence the localized assertion.
  (entry) => entry.id as DelegationAgentId,
)

/** The conductor's roster id (it has no delegation tool of its own). */
export const CONDUCTOR_ID = 'sisyphus' satisfies AgentId

/**
 * The two mutation tools every read-only row denies (plan §4.4). OMO's
 * `apply_patch` has no DSH counterpart, so `[write, edit, apply_patch]` maps to
 * these two (roster §2 镜像映射 preamble).
 */
export const MUTATION_TOOL_NAMES = ['write', 'edit'] as const

/**
 * Per-class `toolFilter.deny` computation (plan §4.4; roster §1 "deny 列表与
 * 逐行哨兵"). roster-driven: derived from the row's `class` plus the
 * roster-order delegation toolName list, never restated.
 *
 *   - read-only (explore, oracle, librarian, plan-consultant, plan-reviewer,
 *     prometheus — 6 rows) → ['write', 'edit', ...DELEGATION_TOOL_NAMES]
 *   - worker (hephaestus, sisyphus-junior — 2 rows) → [...DELEGATION_TOOL_NAMES]
 *   - orchestrator (atlas) → undefined: the row renders NO `toolFilter` key; it
 *     keeps the delegation tools and relies on maxDepth 2 as its structural cap
 *   - allowlist (multimodal-looker) → undefined: the row renders `allow:
 *     [read, read_image]` instead. Q-3 (roster §3, closed by P2-T1) established
 *     `allow ∧ ¬deny`, so the delegation names are already invisible and an extra
 *     deny would be pure redundancy plus more R-9 name-drift surface
 *   - conductor (sisyphus) → undefined: not a delegation row at all
 *
 * Throws (R-7 discipline) if a delegation row is missing its class instead of
 * silently rendering a filter-less child.
 */
export function denyToolNamesFor(entry: RosterEntry): readonly string[] | undefined {
  if (entry.delegation && entry.class === undefined) {
    throw new Error(
      `roster: delegation row '${entry.id}' declares no class — its deny list cannot be computed`,
    )
  }
  switch (entry.class) {
    case 'read-only':
      return [...MUTATION_TOOL_NAMES, ...DELEGATION_TOOL_NAMES]
    case 'worker':
      return [...DELEGATION_TOOL_NAMES]
    case 'orchestrator':
    case 'allowlist':
      return undefined
    default:
      return undefined
  }
}

/**
 * Per-class `toolFilter.allow` computation: only the allowlist class has one
 * (plan §4.4). Kept beside the deny computation so the P2-T15 renderer derives
 * both filters from the same row + class.
 */
export function allowToolNamesFor(entry: RosterEntry): readonly string[] | undefined {
  return entry.class === 'allowlist' ? entry.allowTools : undefined
}

// ── T3-B1: child preset identity + per-class restriction metadata ───────────
// phase6.5-plan.md §4.3 WP-2 / phase6.5-tasks.md T3. Everything below is
// ROSTER DATA: pure derivations over the rows above. It deliberately changes
// none of the legacy render bytes (`denyToolNamesFor` / `allowToolNamesFor`
// stay exactly as the 0.2.0 sentinel renderer consumes them), because the
// new-shape restriction layer is a DIFFERENT mechanism (runtime
// `ctx.tools.restrict` on the child ctx, T1-B4) with a different vocabulary —
// merging the two would fork the semantics of both.

/**
 * The prefix every internal child preset id carries. One constant so a rename
 * is one edit (same discipline as the sentinel delimiters above).
 */
export const CHILD_PRESET_ID_PREFIX = 'omo-'

/**
 * seat id → child preset id (`explore` → `omo-explore`). Throws on the
 * conductor: `sisyphus` rides the `concerto` preset (its row authors
 * `presetId: 'concerto'`), so a caller that reaches for
 * `childPresetId('sisyphus')` is holding the wrong assumption about the seat
 * and must be told, not handed `omo-sisyphus` to register as a phantom child.
 */
export function childPresetId(seatId: string): string {
  if (seatId === CONDUCTOR_ID) {
    throw new Error(
      `roster: '${CONDUCTOR_ID}' is the conductor — it rides the 'concerto' preset, `
      + 'there is no child preset id for it (plan §4.3 WP-2)',
    )
  }
  return `${CHILD_PRESET_ID_PREFIX}${seatId}`
}

/** The restriction layer's input: `allow` or `deny` (T1-B4: allow is the closure). */
export interface ChildRestriction {
  readonly allow?: readonly string[]
  readonly deny?: readonly string[]
}

/**
 * Names outside the roster that the deny layer must still enumerate: the
 * rc.2 `apply_patch` (F-10) and the two generic delegation tools the F1 fix
 * dropped from the composition. They are not seats, so `DELEGATION_TOOL_NAMES`
 * cannot supply them — naming them once here keeps the deny set exhaustive over
 * the KNOWN names (a deny layer only covers what it lists; the allow layer is
 * what closes late registrations, T1-B4).
 */
export const RC2_DENY_TOOL_NAMES = ['apply_patch', 'subagent', 'subagent_fork'] as const

/**
 * Per-class restriction METADATA for the per-child restriction layer (plan
 * §4.3 H-3/R2-H-3; T3-B1 ruling §3). Roster data, NOT a plugin row: it never
 * enters a `PresetDefinition`.
 *
 *   - read-only / worker → deny `[...DELEGATION_TOOL_NAMES, ...RC2_DENY_TOOL_NAMES]`
 *     (the 10 seat names plus apply_patch and the two generic spawn/fork names;
 *     read-only keeps write/edit off at the `tool-fs` ROW, see
 *     child-presets.ts `CLASS_TOOL_FS_CONFIG`)
 *   - allowlist (multimodal-looker) → allow, copied from the row's OWN
 *     `allowTools` (never restated here)
 *   - orchestrator (atlas) → `undefined`: no layer applied, it keeps delegating
 *
 * FAIL-CLOSED (T3-B1 fix round, arbiter A2). Exactly TWO cases return a legal
 * `undefined`: the `orchestrator` class, and a NON-delegation row that declares
 * no class — i.e. the route-only conductor (`sisyphus`, whose row records `—`
 * for class in phase2-roster.md §1 and which rides the `concerto` preset).
 * Everything else throws, in the same R-7 discipline as `denyToolNamesFor`
 * above: a delegation row with a missing class, an allowlist row with a missing
 * `allowTools`, and any class outside the four §4.4 classes. Before this round
 * all three silently returned `undefined`, which in the restriction layer means
 * NO restriction at all — a mis-authored row would have mounted an unrestricted
 * child instead of failing at registration.
 *
 * tests/omo-agents/child-presets.test.ts asserts the deny set equals that
 * derivation, the two legal `undefined` seats, and the three throw paths.
 */
export function restrictionFor(entry: RosterEntry): ChildRestriction | undefined {
  const klass: string | undefined = entry.class
  if (entry.delegation && klass === undefined) {
    throw new Error(
      `roster: delegation row '${entry.id}' declares no class — its restriction cannot be computed`,
    )
  }
  switch (entry.class) {
    case 'read-only':
    case 'worker':
      return { deny: [...DELEGATION_TOOL_NAMES, ...RC2_DENY_TOOL_NAMES] }
    case 'allowlist':
      if (entry.allowTools === undefined) {
        throw new Error(
          `roster: allowlist row '${entry.id}' declares no allowTools — its restriction cannot be computed`,
        )
      }
      return { allow: [...entry.allowTools] }
    case 'orchestrator':
      return undefined
    default:
      // The route-only conductor is the only class-less row that is not a
      // delegation target (plan §4.2 / phase2-roster.md §1 `—` cell).
      if (klass === undefined && !entry.delegation) return undefined
      throw new Error(
        `roster: row '${entry.id}' declares unknown class '${klass ?? '(none)'}' — its restriction cannot be computed`,
      )
  }
}
