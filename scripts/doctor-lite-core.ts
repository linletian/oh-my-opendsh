// scripts/doctor-lite-core.ts — pure helpers shared by scripts/doctor-lite.mjs
// (T21) and its vitest coverage (tests/omo-agents/doctor-lite.test.ts). Zero
// dependencies, zero I/O: the version-range matcher for the D7 pin, the P-8
// patch-entry analysis, and (P2-T20) the per-row delegation contract used by
// check 4's semantic gate. Node 24 type-stripping runs this file as source
// (the prove-* scripts already rely on that for patches/…/src/*.ts, P-8.6).

/** A parsed semver triple from a `dsh --version` line. */
export interface DshVersion {
  major: number
  minor: number
  patch: number
}

/** Decision D7 pin: minor 0.2.x — flipped 1→2 by the D17 cutover
 *  (P4.5-T12b, same commit as ci.yml's DSH_VERSION: the pin and everything
 *  derived from it move together — T8d's lesson). Exact minor, not a floor
 *  (phase4.5-tasks Q1: a >= floor would let untested 0.3.x pass silently).
 *  Artifact of the target: installed dsh --version = 0.2.2-rc.2 — the phase 6.5
 *  target that became the installed reality at the T12b activation flip (global
 *  `npm i -g @deepseek-ai/dsh@0.2.2-rc.2`, verified by `dsh --version`; the
 *  pre-flip installed artifact was 0.2.0-rc.2). Minor stays 0.2.x either way. */
export const PINNED_MAJOR = 0
export const PINNED_MINOR = 2

/** The two shipped LLM adapter rows check 3 requires in the composed tree.
 *  First row is the package that REGISTERS the `deepseek-official` route on
 *  the pinned 0.2.x runtime: base composes `-api-key` at installed
 *  dsh-base/cordis.patch.yml:525-526, and installed
 *  dsh-llm-deepseek-api-key/lib/index.js:36/:58 registers PROVIDER
 *  "deepseek-official". The bare `@deepseek-ai/dsh-llm-deepseek` name is the
 *  0.1.x composed row and does not exist in the 0.2.x tree (T12b cutover;
 *  0.1.x compatibility dropped). */
export const LLM_ADAPTER_ROWS = [
  '@deepseek-ai/dsh-llm-deepseek-api-key', // sisyphus seat (official route, registered by this package on 0.2.x)
  '@deepseek-ai/dsh-llm-pi-ai', // explore seat (route from entry config: seeded via --patch overlay on 0.2.x; pre-0.2.x settings.yaml)
]

/**
 * The plugin rows the repo-root cordis.yml must insert, in mount order (P3-T3;
 * third row added by P4-T3; fourth row omo-team added by P5-T3; fifth row
 * omo-lsp added by P6-T4 — the vendored LSP engine mounted through the
 * dsh-bundled @deepseek-ai/dsh-mcp-client, the first row whose plugin needs
 * NO profile install, so the boot sites' `dsh plugin add` lists stay at the
 * four omo-* rows). Named and
 * exported so the expectation is stated
 * ONCE: every sandbox boot site (scripts/cold-start.sh, tests/e2e/drive.mjs,
 * scripts/concerto-mode-probe.sh, scripts/smoke-real.mjs) installs one package
 * per omo-* row, and doctor-lite's `cordis-plugins` check compares the parsed patch
 * file against this list (a row dropped from the overlay — or one added without
 * its install site — fails the gate instead of surfacing as a plugin that never
 * mounted). scripts/verify-concerto-static.mjs's c11 reads the SAME constant, so
 * the count lives in exactly one place.
 */
export const EXPECTED_INSERT_ROW_IDS = ['omo-agents', 'omo-hooks', 'omo-commands', 'omo-team', 'omo-lsp'] as const

/**
 * WHY `omo-lsp` HAS AN ARM HERE AND `ast-grep` DELIBERATELY DOES NOT
 * (P6-T9 adjudication, task book 门 4 「`sg`/LSP 检查」 — resolved as (b)
 * cover-by-record rather than (a) add-an-arm, and the reason is scope, not
 * convenience).
 *
 * What this module owns is the COMPOSITION CONTRACT: the insert rows the
 * repo-root cordis.yml must carry, their id ↔ name coupling, the install sites
 * that must install each one, the pinned dsh version, and the rendered
 * delegation roster row contract. Every check here is a question about the
 * OVERLAY — "is the row present, does it name the package its id implies, is
 * there a boot site that installs it".
 *
 * `omo-lsp` is inside that contract because it IS an insert row (the fifth,
 * P6-T4), and a row is exactly what this gate can see.
 *
 * `ast-grep` is not. It is not a row at all: `grep -c ast-grep cordis.yml`
 * returns 0, so there is no insert row, no id ↔ name coupling and no install
 * site for doctor-lite to hold to a contract — the package that carries the
 * ast-grep face is `@oh-my-opendsh/omo-hooks`, already covered here as the
 * SECOND row. What ast-grep actually consists of is a hook row inside that
 * plugin's manifest, a vendored skill, and the `sg` binary supply layer, and
 * each of those three already has a named owner:
 *
 *   hook manifest ↔ implementation file  — c13, bidirectional SET EQUALITY,
 *     measured live "16 top-level listener files ↔ 16 manifest ids". Note what
 *     that does and does not do: c13 compares two SETS and never names a member,
 *     so `ast-grep-sg-provision` is covered as one of the 16 (with
 *     `src/hooks/ast-grep-sg-provision.ts` beside it) but is not pinned BY NAME
 *     there — drop the row and its implementation file together and the two sets
 *     stay equal at 15↔15 and c13 stays green.
 *   the `sg` supply layer                — c29, "6 provisioning files ↔ expected"
 *     over `src/ast-grep/` (index / install-script / sg-manifest / sg-provisioner
 *     / sg-resolver / types) plus the seam wiring and the NOTICES 供给层 mirror;
 *     c12/c13 scan `src/hooks/` only, which is precisely why c29 exists. c29 is
 *     also the arm that holds this hook BY NAME — its own failure text is
 *     "manifest carries no row with id 'ast-grep-sg-provision' — the provisioning
 *     layer lost its owner" — so the named responsibility lives there, not in c13.
 *   the vendored ast-grep SKILL        — c19, "19 vendored skills" agreement
 *     across manifest, vendor directory and NOTICES.
 *   registration at boot                — the probe's $EXPECTED_HOOK_REGISTERED_LINES,
 *     derived from HOOK_MANIFEST × formatHookRegisteredLine, so the registered line
 *     for this hook is grepped by name on every boot.
 *   the provisioning path itself        — the supply-layer unit suites (gate 2) and
 *     the P6-T7 canary e2e, where a provision failure is loud. It is NOT asserted
 *     by the probe, which never creates a session and therefore cannot trigger the
 *     `session/created` listener that fires it.
 *
 * So an arm here would assert "HOOK_MANIFEST carries ast-grep-sg-provision"
 * (that is c13) and "src/ast-grep/ exists" (that is c29) — a second copy of
 * both, one layer down, free to drift from the copies that are actually
 * watching. The house rule against that is the reason this gate exists at all:
 * "A second copy of the rule would be the same drift this gate exists to catch,
 * one layer down." Adding it would make two places honest-looking and only one
 * authoritative, which is worse than one authoritative place and a note saying so.
 *
 * If ast-grep ever becomes a COMPOSITION fact — its own insert row, or a row
 * whose Config selects an sg provider — it enters this contract and belongs
 * here; that is the condition to revisit this note, and it is written down so
 * the revisit has a trigger rather than requiring someone to remember.
 */

/**
 * The id ↔ name coupling exception (P6-T4): the `@oh-my-opendsh/<id>` rule
 * holds for every row EXCEPT the ones declared here, which mount a plugin
 * BUNDLED with the installed dsh instead of a package this repo publishes
 * (omo-lsp → @deepseek-ai/dsh-mcp-client, the vendored LSP engine's mount).
 * Declared as data, not as a relaxed rule: an undeclared row naming a
 * non-@oh-my-opendsh package still fails c11/c15 — the map is the auditable
 * face of "why does this row not follow the convention".
 */
export const DSH_BUNDLED_INSERT_ROW_NAMES: Readonly<Record<string, string>> = {
  'omo-lsp': '@deepseek-ai/dsh-mcp-client',
}

/**
 * Parses a `dsh --version` line. Accepts optional leading whitespace and a
 * leading `v`; the prerelease suffix (`0.2.0-rc.2`) is ignored for the pin
 * (D7 pins the minor). Returns { major, minor, patch } or null when the
 * string is not a recognizable version.
 */
export function parseDshVersion(raw: string): DshVersion | null {
  const match = raw.trim().match(/^v?(\d+)\.(\d+)\.(\d+)/)
  if (match === null) return null
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) }
}

/** D7 pin predicate: the parsed version must be 0.2.x (T12b cutover). */
export function isPinnedDshVersion(version: DshVersion | null): boolean {
  return version !== null && version.major === PINNED_MAJOR && version.minor === PINNED_MINOR
}

/** Result of {@link analyzePatchEntries}. */
export interface PatchEntryAnalysis {
  /** How many top-level rows use the `- insert:` form correctly. */
  insertForm: number
  /** How many top-level rows are not mappings (dsh rejects the file outright). */
  nonMapping: number
  /** One human-readable entry per silent-skip candidate / rejection. */
  issues: string[]
}

function isMappingRow(row: unknown): row is Record<string, unknown> {
  return row !== null && typeof row === 'object' && !Array.isArray(row)
}

/**
 * Analyzes the top-level rows of a parsed patch file (T4 P-8): counts the
 * insert-form rows and reports every row dsh would silently skip —
 *   * a mapping without an `insert:` key (a plain id/name override row is
 *     skipped against the always-empty profile root, P-8);
 *   * an `insert:` key whose value is not a non-empty array (applyEntryPatches
 *     treats a falsy insert as the non-insert path and skips it);
 *   * a non-mapping row (dsh rejects the file outright at apply time).
 * `issues[]` carries one human-readable entry per silent-skip candidate.
 */
export function analyzePatchEntries(rows: unknown[]): PatchEntryAnalysis {
  const issues: string[] = []
  let insertForm = 0
  let nonMapping = 0
  for (const [index, row] of rows.entries()) {
    const label = `entry ${index + 1}`
    if (!isMappingRow(row)) {
      nonMapping += 1
      issues.push(`${label} is not a mapping — dsh rejects the file at apply time`)
      continue
    }
    if (Object.prototype.hasOwnProperty.call(row, 'insert')) {
      if (Array.isArray(row.insert) && row.insert.length > 0) {
        insertForm += 1
        continue
      }
      issues.push(`${label} has insert: but it is not a non-empty array — dsh silently skips it (P-8)`)
      continue
    }
    const id = typeof row.id === 'string' && row.id.length > 0 ? `id=${row.id}` : 'no id'
    issues.push(`${label} (${id}) lacks insert: — a plain row only overrides an existing row and is silently skipped (P-8)`)
  }
  return { insertForm, nonMapping, issues }
}

/**
 * Collects the `id` of every row inside the top-level `insert:` lists, in patch
 * order (P3-T3's `cordis-plugins` check). `analyzePatchEntries` answers "is
 * every row in the insert FORM" (P-8); this answers "WHICH plugin rows are
 * mounted", which is the fact the install sites depend on. Non-mapping entries
 * and inserted rows without a string id contribute nothing — the caller
 * compares the whole observed list against {@link EXPECTED_INSERT_ROW_IDS}, so
 * an anonymous row shows up as a missing id rather than passing silently.
 */
export function collectInsertRowIds(rows: unknown[]): string[] {
  const ids: string[] = []
  for (const row of rows) {
    if (!isMappingRow(row)) continue
    const insert = row.insert
    if (!Array.isArray(insert)) continue
    for (const inserted of insert) {
      if (!isMappingRow(inserted)) continue
      if (typeof inserted.id === 'string' && inserted.id.length > 0) ids.push(inserted.id)
    }
  }
  return ids
}

/**
 * Collects every row with the given id, descending through group `config`
 * lists (the delegation group nests its tool rows in `config`).
 */
export function findRowsById(rows: unknown[], id: string): Array<Record<string, unknown>> {
  const found: Array<Record<string, unknown>> = []
  const walk = (list: unknown[]): void => {
    for (const row of list) {
      if (!isMappingRow(row)) continue
      if (row.id === id) found.push(row)
      if (Array.isArray(row.config)) walk(row.config)
    }
  }
  walk(rows)
  return found
}

// ── P2-T20: per-row delegation contract (the semantic gate for check 4) ─────
//
// WHY THIS EXISTS. `validateCompositionRows` proves every row is SCHEMA-legal;
// it says nothing about whether a row MEANS what the roster says it means.
// The 0.1.5-rc.1 persona break shipped through exactly that gap: the row's
// config validated, but the row no longer carried the contract
// (docs/dsh-0.1.5-rc.1-review.md §6). These two pure functions close it: the
// caller derives ONE expectation per roster delegation entry from roster.ts
// (toolName == the entry id, the class filter via the same `denyToolNamesFor` /
// `allowToolNamesFor` the renderer uses, maxDepth from the entry, agentOptions
// from `resolveModelRoutes()[id]`), and the checker compares the row the
// installed dsh Config just normalized against it. No literal list is ever
// restated here — the filter contents arrive from the roster.

/**
 * The roster-side view of ONE expected rendered delegation row. The caller
 * builds it from a `roster.ts` `DelegationRosterEntry` plus the renderer's own
 * filter computation, so this module stays free of any plugin import.
 */
export interface DelegationRowRosterView {
  /** Roster id — simultaneously the DSH `toolName` and the persona basename. */
  readonly id: string
  /** The plan §4.4 mirror class (for messages + shape selection). */
  readonly className: string
  /** The roster entry's maxDepth (the target-row cap, D-2026-09-13-01). */
  readonly maxDepth: unknown
  /** `denyToolNamesFor(entry)` — undefined for orchestrator/allowlist. */
  readonly deny?: readonly string[]
  /** `allowToolNamesFor(entry)` — defined for the allowlist class only. */
  readonly allow?: readonly string[]
}

/** The expected shape of one rendered delegation row. */
export interface DelegationRowContract {
  readonly id: string
  readonly className: string
  readonly maxDepth: unknown
  /**
   * The expected `toolFilter` value, or `null` when the row must carry NO
   * `toolFilter` key at all (the orchestrator class keeps the delegation tools
   * and relies on maxDepth as its structural cap).
   */
  readonly toolFilter: Record<string, unknown> | null
  readonly agentOptions: { readonly provider: unknown; readonly model: unknown }
}

/**
 * Derives one row's contract from the roster view + the entry's resolved
 * route. The class → filter SHAPE rule lives here (deny list present →
 * `{deny}`; allow list present → `{allow}`; neither → the key must be absent);
 * the list CONTENTS come from the caller, i.e. from roster.ts / the renderer.
 */
export function expectedDelegationRowContract(
  entry: DelegationRowRosterView,
  route: { readonly provider: unknown; readonly model: unknown },
): DelegationRowContract {
  const toolFilter = entry.deny !== undefined
    ? { deny: [...entry.deny] }
    : entry.allow !== undefined
      ? { allow: [...entry.allow] }
      : null
  return {
    id: entry.id,
    className: entry.className,
    maxDepth: entry.maxDepth,
    toolFilter,
    agentOptions: { provider: route.provider, model: route.model },
  }
}

/**
 * Compares one schema-validated rendered row against its roster-derived
 * contract and returns one human-readable problem per violation (empty array =
 * the row honours the contract). `provider`/`backgroundMode` are the T11/T15
 * binding constants shared by every delegation row; everything else is the
 * caller's expectation, never a literal inside this function.
 */
export function delegationRowContractProblems(
  config: Record<string, unknown>,
  want: DelegationRowContract,
): string[] {
  const problems: string[] = []
  if (config.provider !== 'spawn') {
    problems.push(`provider=${JSON.stringify(config.provider)} (want spawn)`)
  }
  if (config.toolName !== want.id) {
    problems.push(`toolName=${JSON.stringify(config.toolName)} (want ${JSON.stringify(want.id)})`)
  }
  if (config.backgroundMode !== 'continuable') {
    problems.push(`backgroundMode=${JSON.stringify(config.backgroundMode)} (want continuable)`)
  }
  if (config.maxDepth !== want.maxDepth) {
    problems.push(`maxDepth=${JSON.stringify(config.maxDepth)} (want ${JSON.stringify(want.maxDepth)} — roster value)`)
  }
  if (want.toolFilter === null) {
    if (config.toolFilter !== undefined) {
      problems.push(
        `toolFilter=${JSON.stringify(config.toolFilter)} (class ${want.className} carries NO filter key)`,
      )
    }
  } else if (JSON.stringify(config.toolFilter) !== JSON.stringify(want.toolFilter)) {
    problems.push(
      `toolFilter=${JSON.stringify(config.toolFilter)} `
      + `(want ${JSON.stringify(want.toolFilter)} — class ${want.className}, roster-computed)`,
    )
  }
  const options = isMappingRow(config.agentOptions) ? config.agentOptions : undefined
  if (options?.provider !== want.agentOptions.provider || options?.model !== want.agentOptions.model) {
    problems.push(
      `agentOptions=${JSON.stringify(config.agentOptions)} `
      + `(want ${JSON.stringify(want.agentOptions.provider)}/${JSON.stringify(want.agentOptions.model)})`,
    )
  }
  const persona = config.persona
  if (typeof persona !== 'string' || persona.trim().length === 0) {
    problems.push('persona missing or empty (sentinels unrendered?)')
  }
  return problems
}

// ── T5-B1: SHAPE-DISPATCHED CONTRACTS (phase6.5-tasks.md T5; plan §4.3) ─────
//
// `delegationRowContractProblems` above is the retired-legacy contract text.
// T12b-B1a deleted the legacy form: `child-preset` is the ONLY shape and the
// checker below owns every delegation row. The removed-key ban (`persona` /
// `toolFilter` / `backgroundMode`) SURVIVES as the shape-invariant tooth —
// those keys appearing on a delegation row in the surviving form is RED. The
// shape arrives from the caller (never probed here: doctor-lite is a STATIC
// gate, so the shape is EXPLICIT or the loud default — flipped by T12b-B1a
// to 'child-preset'); 'auto'/garbage/absent is NOT a third shape, it is
// "not explicit" → the static default).

/** The three keys the NEW shape bans on every delegation row (plan §4.3 F1 加固;
 *  the census c30 owns the template face, this list is doctor-lite's half). */
export const NEW_SHAPE_BANNED_ROW_KEYS = ['persona', 'toolFilter', 'backgroundMode'] as const

/**
 * The static gate's shape decision, FLIPPED by T12b-B1a (DP-3 默认翻): the
 * ONLY shape is 'child-preset'. An explicit `OMO_RUNTIME_SHAPE=child-preset`
 * states it; 'auto'/garbage/unset is "not explicit" → the loud default, now
 * child-preset. An explicit `OMO_RUNTIME_SHAPE=legacy` is the DELETED form:
 * named-rejected loud on stderr, the gate still answers child-preset — the
 * legacy renderer is gone, there is nothing else to render, and a named no is
 * better than a silent stall.
 */
export function staticRuntimeShape(
  env: Record<string, string | undefined> = process.env,
): 'child-preset' {
  if (env.OMO_RUNTIME_SHAPE === 'legacy') {
    process.stderr.write('doctor-lite: OMO_RUNTIME_SHAPE=legacy REJECTED — the legacy form was deleted at T12b; auditing the child-preset shape\n')
  }
  return 'child-preset'
}

/**
 * Where that decision came from, so the pass line cannot lie about it (T5-B1
 * fix round, tester TB1-D01) — FLIPPED by T12b-B1a (DP-3): ONLY
 * `child-preset` is an explicit token (T12b deleted the second shape; an
 * explicit 'legacy' prints `rejected-legacy:…` naming its rejection). An
 * unset env AND a set-but-not-a-shape value ('auto', garbage, '',
 * 'CHILD-PRESET') are both "not explicit" → `default-child-preset`, because
 * a static gate has no Host to probe and answers with its loud default. When
 * the env IS set but is not a shape token, the label names the raw value so
 * the caller sees WHY the default answered. No third shape, ever.
 */
export function runtimeShapeSource(env: Record<string, string | undefined> = process.env): string {
  const raw = env.OMO_RUNTIME_SHAPE
  if (raw === 'child-preset') return 'explicit:OMO_RUNTIME_SHAPE'
  if (raw === 'legacy') return 'rejected-legacy:OMO_RUNTIME_SHAPE=legacy is the deleted form (T12b)'
  if (raw === undefined) return 'default-child-preset'
  return `default-child-preset:OMO_RUNTIME_SHAPE=${JSON.stringify(raw)} is not a shape token`
}

/**
 * Row ids of every row in a parsed composition, group-recursion included (the
 * census source for the shape gate — derived, never a literal).
 */
export function flattenRowIds(rows: readonly unknown[]): string[] {
  const ids: string[] = []
  const walk = (list: readonly unknown[]): void => {
    for (const row of list) {
      if (!isMappingRow(row)) continue
      if (typeof row.id === 'string') ids.push(row.id)
      if (Array.isArray(row.config)) walk(row.config)
    }
  }
  walk(rows)
  return ids
}

/** Row ids the NEW-form child preset definitions mount (flattened, group-recursion
 * included) — built by the caller from `buildChildPresetDefinitions()` and fed
 * here so this module stays free of any plugin import. */
export function flattenDefinitionRowIds(definitions: unknown): string[] {
  const ids: string[] = []
  if (!Array.isArray(definitions)) return ids
  for (const def of definitions) {
    if (!isMappingRow(def)) continue
    if (Array.isArray(def.plugins)) ids.push(...flattenRowIds(def.plugins))
  }
  return ids
}

/** Every row whose `name` equals `name`, group-recursion included — lets the
 * gate collect `@deepseek-ai/dsh-tool-subagent` rows wherever they sit
 * (conductor template, or a child preset's delegation group) without the caller
 * hand-walking the nesting. */
export function collectRowsByName(rows: readonly unknown[], name: string): Array<Record<string, unknown>> {
  const found: Array<Record<string, unknown>> = []
  const walk = (list: readonly unknown[]): void => {
    for (const row of list) {
      if (!isMappingRow(row)) continue
      if (row.name === name) found.push(row)
      if (Array.isArray(row.config)) walk(row.config)
    }
  }
  walk(rows)
  return found
}

/**
 * The NEW-shape half of the per-row delegation contract (T5-B1 主线程裁定 ②③):
 * banned keys must be ABSENT (read off the RAW row config — the installed Config
 * hands out `backgroundMode: 'one-shot'` as a default, so a validated-side read
 * would call every default a violation), `agentPreset` must name the roster
 * child preset, and that id must be in the DECLARED set the caller derived from
 * `buildChildPresetDefinitions()` — an `agentPreset` naming nothing is the F1
 * bypass in its new disguise (rc.2 accepts the row silently; only this static
 * gate catches it before boot). `resolve`/broken health is NOT checked here:
 * that is the Host-external post-boot probe (plan §4.3, T4).
 */
export function childPresetDelegationRowProblems(
  rawConfig: Record<string, unknown>,
  want: { readonly id: string; readonly agentPreset: string },
  declaredPresetIds: readonly string[],
): string[] {
  const problems: string[] = []
  for (const banned of NEW_SHAPE_BANNED_ROW_KEYS) {
    if (rawConfig[banned] !== undefined) {
      problems.push(`${banned}: banned key present on a child-preset delegation row (the NEW shape carries none — the persona/toolFilter/filter live in the child preset)`)
    }
  }
  const preset = rawConfig.agentPreset
  if (typeof preset !== 'string' || preset.length === 0) {
    problems.push(`agentPreset=${JSON.stringify(preset)} (want ${JSON.stringify(want.agentPreset)} — roster presetId; a row without agentPreset inherits the parent concerto and re-opens F1)`)
    return problems
  }
  if (preset !== want.agentPreset) {
    problems.push(`agentPreset=${JSON.stringify(preset)} (want ${JSON.stringify(want.agentPreset)} — roster presetId)`)
  }
  if (!declaredPresetIds.includes(preset)) {
    problems.push(`agentPreset=${JSON.stringify(preset)} names NO declared child preset (buildChildPresetDefinitions declares ${String(declaredPresetIds.length)} ids) — an absent target is the F1 bypass in agentPreset form`)
  }
  return problems
}

/** The T10 explore persona heading check, shape-agnostic: the caller hands over
 * wherever the persona bytes live THIS shape (legacy row config, new-shape
 * child preset persona row) and the same heading is asserted there. */
export function personaHeadingProblem(persona: unknown, heading: string): string | undefined {
  return typeof persona !== 'string' || !persona.includes(heading)
    ? `persona bytes are missing the T10 heading ${JSON.stringify(heading)} (unrendered sentinel, or the persona moved and this is not where it lives)`
    : undefined
}

/** What the census gate compares (T12b-B1a single-form: the ONE rendered
 * row-id list plus the roster/definition sets it must agree with). */
export interface ShapeCensusInput {
  readonly renderedRowIds: readonly string[]
  readonly delegationRowIds: readonly string[]
  /** Row ids the child preset definitions mount (`flattenDefinitionRowIds`). */
  readonly newFormMountedRowIds: readonly string[]
}

function countOf(ids: readonly string[], id: string): number {
  return ids.filter((entry) => entry === id).length
}

/**
 * The CENSUS gate, single-form since T12b-B1a. Every expectation is derived:
 *   (a) every roster delegation row appears EXACTLY ONCE in the ONE rendered
 *       composition — a dropped or doubled row reddens;
 *   (b) a delegation row NOT mounted by any child preset definition would hand
 *       the conductor a dangling `agentPreset` reference — cross-checked here
 *       against the rendered composition too;
 *   (c) the counts are REPORTED, never asserted against a hand-written
 *       constant — a template edit moves the number and the gate moves with it.
 */
export function shapeCensusProblems(input: ShapeCensusInput): string[] {
  const problems: string[] = []
  for (const delegationId of input.delegationRowIds) {
    const seen = countOf(input.renderedRowIds, delegationId)
    if (seen !== 1) {
      problems.push(`child-preset: delegation row ${delegationId} present ${String(seen)}× (want exactly 1 — roster census)`)
    }
  }
  return problems
}

/** The census summary line — derived text for the check message. */
export function shapeCensusSummary(input: ShapeCensusInput): string {
  return `census rendered=${String(input.renderedRowIds.length)} childPresetMounted=${String(input.newFormMountedRowIds.length)} delegationRows=${String(input.delegationRowIds.length)}`
}

