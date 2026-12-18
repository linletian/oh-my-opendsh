// child-presets.ts — T3-B1 (phase6.5-plan.md §4.3 WP-2; phase6.5-tasks.md T3).
// The PURE child-preset builder: roster.ts (seats, classes, routes, allowTools,
// presetId) is the single source; this module only maps them onto the 0.2.x
// `PresetDefinition` object face. The child preset id read here is the row's
// OWN authored `entry.presetId` literal (T3-B1 fix round, arbiter A1-②), so the
// literal is the production truth source and `roster.ts:childPresetId()` is the
// test invariant pinned seat-by-seat against it. NO registration, NO filesystem,
// NO runtime orchestration lives here (that stays WP-2's later slice in
// concerto-preset.ts / index.ts, both untouched by T3-B1).
//
// WHY A SEPARATE MODULE. The shared base row set (bash/fs/search/skills/todo/
// ask-user/present/compaction/goal/agent-instructions + the control-plane pair)
// is a composition concern, not roster knowledge: roster.ts stays the authored
// 11-row seat table (phase2-plan.md §4.2), this file is the class→composition
// projection. One authored copy of each row, mounted by every class that needs
// it — the plan's ban on "10 份手抄 YAML" (§4.3 旁效应) applies to the object
// face just as it does to YAML.
//
// THE `!!js` / `disabled` SHAPE (verified against the installed runtime, not
// assumed). `agentPresets.register()` takes
//   plugins: readonly (Omit<EntryOptions,'id'|'disabled'> & {
//     id?: string; disabled?: EntryOptions['disabled'] | JsExpr })[]
// (dsh-v0.2.0-rc.2 `dsh-agent-preset-registry/lib/typert.host.js:575`), i.e.
// `disabled` legitimately carries a `JsExpr`. The loader consumes exactly the
// object `{ __jsExpr: <source> }`: `cordis-plugin-loader/lib/index.js:240`
// (`isJsExpr(value) → evaluate(ctx, value.__jsExpr)`), `:247`
// (`value instanceof Object && '__jsExpr' in value`) and `:348` (effective
// disabled = `isJsExpr(options.disabled) ? Boolean(evaluate(__jsExpr))
// : Boolean(options.disabled)`). The same object form is what
// `parseCompositionInLoaderDialect()` (concerto-preset.ts:779-818) produces for
// the template's `disabled: !!js …` lines, so builder rows and template rows
// are comparable in ONE shape — which is what tests/omo-agents/child-presets
// .test.ts asserts row by row (drift = red). A bare string here would be the
// silent-disable footgun `compositionStringDisabledProblem()` already guards.
//
// CLASS MATRIX (plan §4.3 table; mainline ruling T3-B1 §2). The tool-fs config
// per class is the ONLY per-class difference in the mounted rows; everything
// else is the shared set. `applyPatch:false` is written explicitly on every
// class. rc.2 实测事实 (T5B2-O01 回灌, 与 T3-B1 裁定⑤一致): the tool-fs SCHEMA
// default IS `applyPatch:false` AND the base/standard presets write it
// explicitly false (q16-delta-probe D-B4-1) — the pre-rc.2 wording "base/
// standard default applyPatch is NOT inherited" was wrong for rc.2; OMO still
// writes the explicit `applyPatch:false` per class, so the net is unchanged
// (corrected fact, same net — mirrored at verify-concerto-static.mjs T5B2-O01).
//
// The conductor's own preset (`concerto`) is NOT built here: its persona is the
// assembled omo-sisyphus prompt and its delegation rows ride the child-preset
// agentPreset shape (T12b-B1c: single form — the legacy toolFilter form is deleted).

import {
  DELEGATION_ENTRIES,
  restrictionFor,
  type AgentClass,
  type AgentId,
  type DelegationRosterEntry,
} from './roster.ts'
import { resolveModelRoutes, type ModelRouteEnv } from './model-routes.ts'
import {
  CONCERTO_MOCKROLE_ROLE,
  applyMockLanePersona,
  mockLaneArmed,
  readMockLaneMap,
  validateMockLaneMap,
} from './mock-lane-marker.ts'
import { buildAgentPersona } from './persona-prompts.ts'

/** One composition row, loose by design (same shape concerto-preset.ts uses). */
export type ChildPresetRow = { [key: string]: unknown }

/** The 0.2.x `PresetDefinition` object face (definition.ts:5-11 @ rc.2). */
export interface ChildPresetDefinition {
  readonly id: string
  readonly name?: string
  readonly description?: string
  readonly order?: number
  readonly plugins: readonly ChildPresetRow[]
}

/**
 * Q-11 mitigation (plan §6.3, registered decision item). The 10 internal child
 * presets are visible in the Web preset selector (`PresetDefinition` has no
 * hidden field); `order: 20 + roster index` sorts them WELL AFTER the conductor
 * preset `concerto`, which carries `order: 5`
 * (concerto/preset.yml:21; official standard/ptc/minimal/cordis are 1–4).
 * 20 is the documented gap constant — it must stay > 5 so the conductor never
 * sorts below its own children.
 */
export const CHILD_PRESET_ORDER_BASE = 20

/** `order` of child preset `i` (roster-order index), derived never guessed. */
export function childPresetOrder(index: number): number {
  return CHILD_PRESET_ORDER_BASE + index
}

/** Selector display name — the rule this implementation ACTUALLY applies: `OMO `
 * plus the seat id with ONLY its first character uppercased. So the single-word
 * seats read as `OMO Explore` / `OMO Hephaestus` / `OMO Prometheus`, while the
 * hyphenated seats keep their lowercase tail: `OMO Multimodal-looker`,
 * `OMO Plan-consultant`, `OMO Plan-reviewer`, `OMO Sisyphus-junior` (computed
 * from `seatId`, never hand-authored — `tests/omo-agents/child-presets.test.ts`
 * pins the whole list against this function). The gap to the persona H1
 * (`# Multimodal Looker: …`) is the cosmetic Q-11 follow-up T3-B1 registers but
 * does NOT fix: display bytes are pinned by the checked-in snapshot.
 */
export function childPresetName(seatId: string): string {
  return `OMO ${seatId.charAt(0).toUpperCase()}${seatId.slice(1)}`
}

/** The platform-gated shell pair, in the loader's `disabled` object form. */
const SHELL_ROWS: readonly ChildPresetRow[] = [
  {
    id: 'tool-bash',
    name: '@deepseek-ai/dsh-tool-bash',
    disabled: { __jsExpr: "process.platform === 'win32'" },
  },
  {
    id: 'tool-pwsh',
    name: '@deepseek-ai/dsh-tool-pwsh',
    disabled: { __jsExpr: "process.platform !== 'win32'" },
  },
]

/**
 * The shared, class-independent rows — the concerto template's shared row set
 * MINUS the conductor persona, MINUS the conductor's delegation rows, MINUS
 * `tool-fs` (which is class-mapped, see CLASS_TOOL_FS_CONFIG). Byte-parity
 * with `concerto/agent.cordis.yml` is asserted by the drift test.
 */
const SHARED_ROWS: readonly ChildPresetRow[] = [
  { id: 'agent-instructions', name: '@deepseek-ai/dsh-agent-instructions', config: { maxBytes: 65536 } },
  ...SHELL_ROWS,
  { id: 'tool-fs-search', name: '@deepseek-ai/dsh-tool-fs-search', config: { sampleOverCapGlobResults: false } },
  { id: 'tool-jobs', name: '@deepseek-ai/dsh-tool-jobs' },
  { id: 'skill-filesystem', name: '@deepseek-ai/dsh-skill-filesystem' },
  { id: 'tool-skill', name: '@deepseek-ai/dsh-tool-skill' },
  { id: 'command-goal', name: '@deepseek-ai/dsh-command-goal' },
  { id: 'tool-goal', name: '@deepseek-ai/dsh-tool-goal' },
  {
    id: 'compaction',
    name: 'cordis:group',
    group: true,
    isolate: { compaction: true, toolResultPruner: true },
    config: [
      { id: 'compaction-basic', name: '@deepseek-ai/dsh-compaction-basic' },
      { id: 'command-compact', name: '@deepseek-ai/dsh-command-compact' },
      {
        id: 'tool-result-pruner',
        name: '@deepseek-ai/dsh-compaction-tool-result-pruner',
        config: { thresholdChars: 8192, headChars: 4096, tailChars: 1024 },
      },
    ],
  },
  // Control-plane parity (plan §4.3 控制/列席工具): the child presets mount
  // these explicitly — the ONLY way a child keeps them once it stops
  // inheriting. multimodal-looker is excluded by its allowlist
  // (restrictionFor → allow).
  //
  // F-B2a-1 (T4-B2a REAL BOOT, HIGH): the subpath row
  // `tool-subagent-list-agents / @deepseek-ai/dsh-tool-subagent-control/list-agents`
  // is REMOVED here. rc.2 measured — the package's exports map is
  // `[ ".", "./src/*", "./package.json", "./locale/*.json" ]`, there is NO
  // `./list-agents` (ISO-B) and the `./src/*` spelling never starts either
  // (ISO-C); a child carrying the row registers `broken=… never started`,
  // which took down 9/10 leaf presets plus concerto at real boot. The parent
  // row above already registers `list_agents` / `wait_agent` /
  // `interrupt_agent` / `send_message` (ISO-A healthy), so the child keeps
  // the function with ZERO loss. T12b-B1a: the former LEGACY-ONLY DIFF
  // disappeared with the deleted `concerto/agent.cordis.yml` — this child
  // table is now the only carrier. Sanctioned in
  // tests/omo-agents/child-presets.test.ts (F block) by name.
  { id: 'tool-subagent-control', name: '@deepseek-ai/dsh-tool-subagent-control' },
  { id: 'tool-ask-user', name: '@deepseek-ai/dsh-tool-ask-user' },
  { id: 'tool-todo', name: '@deepseek-ai/dsh-tool-todo', config: { allowParallelInProgress: true } },
  { id: 'tool-web', name: '@deepseek-ai/dsh-tool-web', config: { fetch: true, searchTimeoutMs: 60000 } },
  { id: 'present', name: '@deepseek-ai/dsh-tool-present' },
]

/** Row ids of the shared set — the count source for the tests (no literals). */
export const SHARED_ROW_IDS: readonly string[] = SHARED_ROWS.map((row) => row.id as string)

/**
 * Per-class `tool-fs` config (plan §4.3 WP-2 表; rc.2 F-10 adds applyPatch).
 * Explicit `false` on every mutation knob: omitting a key would inherit the
 * host/base default, and the F1/worker distinction may not rest on a default.
 */
export const CLASS_TOOL_FS_CONFIG: Readonly<Record<AgentClass, Readonly<Record<string, boolean>>>> = {
  'read-only': { read: true, readImage: true, write: false, edit: false, applyPatch: false },
  worker: { read: true, write: true, edit: true, applyPatch: false },
  orchestrator: { read: true, write: true, edit: true, applyPatch: false },
  allowlist: { read: true, readImage: true, write: false, edit: false, applyPatch: false },
}

/**
 * The allowlist class mounts NOTHING but its `tool-fs` row (plus its persona):
 * the plan's "只挂 tool-fs 的 read + readImage"; the Host-global leak
 * (`working_directory`, bundle delegation tools) is closed by the restriction
 * layer's `allow` list, not by row absence.
 */
const ALLOWLIST_CLASS: AgentClass = 'allowlist'

/** One sentence of selector description, derived from the row's class semantics.
 * `presetId` is read from the row (A1-②): the roster literal is the production
 * truth source, `childPresetId()` only the test-side invariant.
 */
function childPresetDescription(entry: DelegationRosterEntry): string {
  const presetId = entry.presetId
  switch (entry.class) {
    case 'read-only':
      return `内部席位 ${presetId}：只读分析/检索席位，禁用 write/edit/apply_patch 与全部委派工具（组合缺席 + restriction deny）。Read-only OMO seat: no mutation tools, no delegation.`
    case 'worker':
      return `内部席位 ${presetId}：可写执行席位，read/write/edit 开、applyPatch 关，禁用全部委派工具（restriction deny）。Write-capable OMO worker seat: no delegation.`
    case 'orchestrator':
      return `内部席位 ${presetId}：编排席位，保留 ${DELEGATION_ENTRIES.length} 行委派工具，每行指向对应 child preset，maxDepth ${entry.maxDepth}。Orchestrating OMO seat: the only child that delegates.`
    case 'allowlist':
      return `内部席位 ${presetId}：视觉入口席位，只挂 tool-fs 并由 restriction 收口为 allow [${entry.allowTools?.join(', ')}]。Vision OMO seat: allowlist-only.`
    default:
      return `内部席位 ${presetId}。Internal OMO seat.`
  }
}

/** The persona row: the roster markdown persona, embedded straight (no YAML sentinel). */
/**
 * The seat's persona row. `applyMockLanePersona` is the only test seam in this path:
 * with `OMO_TEST_MOCKROLE` not exactly '1' it returns the persona byte-for-byte and
 * never reads the lane map (P7-T9 批2; negative-pinned in mock-lane-marker.test.ts).
 */
function personaRow(seatId: string, env: ModelRouteEnv): ChildPresetRow {
  return {
    id: 'persona',
    name: '@deepseek-ai/dsh-persona',
    config: { prefix: applyMockLanePersona(seatId, buildAgentPersona(seatId), env) },
  }
}

/**
 * The class-mapped `tool-fs` row that shadows the Host global one (H-3).
 *
 * FAIL-CLOSED (T3-B1 fix round, arbiter A2). The lookup is widened through a
 * `| undefined` view on purpose: `CLASS_TOOL_FS_CONFIG` is `Record<AgentClass,…>`
 * so TypeScript cannot see a miss, but a roster row whose `class` came from an
 * untyped source (JSON, a cast, a future authored typo) CAN miss. Spreading a
 * miss would silently produce `config: {}`, which rc.2 reads as "no knobs set"
 * and falls back to the Host/base defaults — the exact F-10 shape this row
 * exists to close. A miss therefore throws at build time instead of mounting a
 * child whose mutation knobs are decided by a default.
 */
function toolFsRow(klass: AgentClass): ChildPresetRow {
  const table = CLASS_TOOL_FS_CONFIG as Readonly<Record<string, Readonly<Record<string, boolean>> | undefined>>
  const config = table[klass]
  if (config === undefined) {
    throw new Error(
      `child-presets: no tool-fs config for class '${String(klass)}' — refusing to emit an empty config `
      + '(plan §4.3 WP-2 表 / rc.2 F-10)',
    )
  }
  return {
    id: 'tool-fs',
    name: '@deepseek-ai/dsh-tool-fs',
    config: { ...config },
  }
}

/**
 * atlas's ten delegation rows — one per delegation seat, in roster order. The
 * NEW shape only: `provider`/`toolName`/`agentOptions`/`maxDepth` are kept,
 * `agentPreset` names the child preset — taken from the row's OWN `presetId`
 * literal, the same value the definition is registered under, so a row can never
 * point at a preset that was not built — and `persona`/`toolFilter`/
 * `backgroundMode` are ABSENT by design (rc.2 rejects the first two; the
 * third is one of the three statically-banned keys, plan §4.3 F1 加固).
 * `allowedAgentPresets` stays OFF: the roster is a fixed seat list, the model
 * may not pick presets.
 */
function atlasDelegationRows(env: ModelRouteEnv): ChildPresetRow[] {
  const routes = resolveModelRoutes(env)
  return DELEGATION_ENTRIES.map((entry) => ({
    id: `tool-subagent-${entry.id}`,
    name: '@deepseek-ai/dsh-tool-subagent',
    config: {
      provider: 'spawn',
      toolName: entry.id,
      agentOptions: { provider: routes[entry.id as AgentId].provider, model: routes[entry.id as AgentId].model },
      agentPreset: entry.presetId,
      maxDepth: entry.maxDepth,
    },
  }))
}

/**
 * One child preset definition, roster row → object face. Row order is
 * deterministic: persona, tool-fs (class-mapped), the shared rows, and — only
 * for the orchestrator class — the delegation group. The definition `id` is the
 * row's authored `presetId` (A1-②), never a re-derivation of `entry.id`.
 */
export function buildChildPresetDefinition(
  entry: DelegationRosterEntry,
  index: number,
  env: ModelRouteEnv = process.env,
): ChildPresetDefinition {
  const plugins: ChildPresetRow[] = [
    personaRow(entry.id, env),
    toolFsRow(entry.class),
  ]
  if (entry.class !== ALLOWLIST_CLASS) {
    plugins.push(...SHARED_ROWS.map((row) => ({ ...row })))
    if (entry.class === 'orchestrator') {
      plugins.push({
        id: 'delegation',
        name: 'cordis:group',
        group: true,
        isolate: { workflowEngine: true },
        config: atlasDelegationRows(env),
      })
    }
  }
  return {
    id: entry.presetId,
    name: childPresetName(entry.id),
    description: childPresetDescription(entry),
    order: childPresetOrder(index),
    plugins,
  }
}

/**
 * The ten child preset definitions, in roster order (plan §4.3 WP-2 注册顺序
 * 叶子→atlas→concerto is a REGISTRATION concern, not a data concern: this list
 * keeps roster order and the orchestrator is identified by its `delegation`
 * group). Pure: env-dependent routes come from `resolveModelRoutes()` exactly
 * like the legacy renderer, so an OMO_<SEAT>_{PROVIDER,MODEL} override is honoured.
 */
export function buildChildPresetDefinitions(env: ModelRouteEnv = process.env): readonly ChildPresetDefinition[] {
  // Pre-flight (armed only): an unknown role key or a duplicated lane must fail BEFORE
  // any seat registers, so a half-marked roster is never observable.
  if (mockLaneArmed(env)) {
    validateMockLaneMap(readMockLaneMap(env), [...DELEGATION_ENTRIES.map((entry) => entry.id), CONCERTO_MOCKROLE_ROLE])
  }
  return DELEGATION_ENTRIES.map((entry, index) => buildChildPresetDefinition(entry, index, env))
}

/**
 * TEST-ONLY EXPORT (CL-11, stated rather than implied): its only consumers are
 * `tests/omo-agents/child-presets.test.ts` and `tests/omo-agents/mock-lane-marker.test.ts`
 * — the production registration path never calls it (verified by grep: no consumer
 * outside tests/, and `buildChildPresetDefinitions` is what the host registers).
 * It stays in src because T3-B1's write allow-list adds no new test-side helper
 * module and a second copy of the render logic in the test would be exactly the
 * drift it is meant to catch; moving it to test-side is the default for the next
 * time this file is legitimately edited (same move `tests/omo-agents/roster-snapshot.ts`
 * already made for the roster). Pure: no clock, no env, no filesystem — a deterministic text of the ten
 * definitions, regenerated by the command documented in
 * `tests/omo-agents/__snapshots__/child-presets.md` and byte-compared there.
 */
export function renderChildPresetSnapshot(env: ModelRouteEnv = process.env): string {
  const definitions = buildChildPresetDefinitions(env)
  const lines: string[] = [
    '# T3-B1 child preset snapshot (WP-2)',
    '',
    '> GENERATED — do not hand-edit. Every value comes from `src/roster.ts`',
    '> (seats, classes, routes, allowTools) projected by',
    '> `src/child-presets.ts:buildChildPresetDefinitions()` /',
    '> `renderChildPresetSnapshot()`, with `resolveModelRoutes()` on an EMPTY env',
    '> (the documented defaults) and `buildAgentPersona(id)` for persona bytes.',
    '> `tests/omo-agents/child-presets.test.ts` reads this file and asserts it',
    '> byte-equals a fresh render; no code path rewrites it. Regenerate:',
    '>',
    '> ```',
    "> node --experimental-strip-types -e \"import('./patches/omo-dsh/omo-agents/src/child-presets.ts').then(m => process.stdout.write(m.renderChildPresetSnapshot()))\" > tests/omo-agents/__snapshots__/child-presets.md",
    '> ```',
    '> (run with OMO_* route overrides cleared)',
    '',
    `Definitions: ${String(definitions.length)} · order base ${String(CHILD_PRESET_ORDER_BASE)} (concerto is order 5)`,
    '',
  ]
  definitions.forEach((def, index) => {
    const entry = DELEGATION_ENTRIES[index]!
    const fsRow = def.plugins.find((row) => row.id === 'tool-fs')
    const delegation = def.plugins.find((row) => row.id === 'delegation')
    const delegationRows = Array.isArray(delegation?.config) ? (delegation!.config as ChildPresetRow[]) : []
    lines.push(`## ${def.id}`)
    lines.push('')
    lines.push(`- name: ${def.name}`)
    lines.push(`- order: ${String(def.order)}`)
    lines.push(`- class: ${entry.class}`)
    lines.push(`- maxDepth: ${String(entry.maxDepth)}`)
    lines.push(`- tool-fs: ${JSON.stringify(fsRow?.config ?? null)}`)
    lines.push(`- restriction: ${JSON.stringify(restrictionFor(entry) ?? null)}`)
    lines.push(`- persona bytes: ${String(buildAgentPersona(entry.id).length)}`)
    lines.push(`- rows (${String(def.plugins.length)}): ${def.plugins.map((row) => String(row.id)).join(', ')}`)
    lines.push(`- delegation rows: ${String(delegationRows.length)}`)
    delegationRows.forEach((row) => {
      const cfg = (row.config ?? {}) as Record<string, unknown>
      lines.push(`  - ${String(row.id)} → agentPreset=${String(cfg.agentPreset)} provider=${String(cfg.provider)} toolName=${String(cfg.toolName)} maxDepth=${String(cfg.maxDepth)} agentOptions=${JSON.stringify(cfg.agentOptions)}`)
    })
    lines.push('')
  })
  return `${lines.join('\n')}\n`
}
