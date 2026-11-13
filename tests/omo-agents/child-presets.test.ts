// T3-B1 (phase6.5-plan.md §4.3 WP-2 / phase6.5-tasks.md T3) — the PURE
// child-preset builder's unit suite. NOTHING here registers anything, boots a
// Host, or touches the restriction RUNTIME layer: it pins the DATA the later
// WP-2 slices consume (`buildChildPresetDefinitions()` / `restrictionFor()`).
//
// WHAT EACH BLOCK PROVES
//   A  snapshot — `__snapshots__/child-presets.md` byte-equals a fresh render
//      (read + toBe, never toMatchFileSnapshot: no code path rewrites it), with
//      R-5 non-vacuity asserted IN the test.
//   B  class matrix — every seat → class → `tool-fs` config, derived from
//      `CLASS_TOOL_FS_CONFIG` and the roster's own class, plus the count
//      split derived from `DELEGATION_ENTRIES` (no hand-written 6/2/1/1).
//   C  restriction metadata — three shapes, and the deny set is element-wise
//      equal to `[...DELEGATION_TOOL_NAMES, ...RC2_DENY_TOOL_NAMES]` (both
//      halves derived; a name added to either list is visible here).
//   D  persona bytes — every persona row `=== buildAgentPersona(id)` and
//      carries each seat's content anchor (personas-batch discipline).
//   E  no `{{` — the FULLY serialized text of all ten definitions holds zero
//      double-brace sequences (renderPrompt would throw on them).
//   F  PARITY / anti-drift against `concerto/agent.cordis.yml` — parse the
//      template in the loader's own dialect and compare every shared row the
//      builder mounts against its template row; a difference IS drift.
//      `!!js` note: the object face of the 0.2.x registration form is
//      `disabled: { __jsExpr: "<source>" }` (verified, see child-presets.ts
//      header for the three citations), which is exactly what
//      `parseCompositionInLoaderDialect()` yields for the template's
//      `disabled: !!js …` lines — so the comparison is shape-honest on both
//      sides, and `compositionStringDisabledProblem()` re-guards the built
//      rows with the production guard.
//   G  delegation rows — only atlas has them; count from `DELEGATION_ENTRIES`;
//      `agentPreset` = `childPresetId(seat)`; the three banned keys absent;
//      `allowedAgentPresets` never set.
//   H  A1 anti-drift — the AUTHORED `entry.presetId` literal is the production
//      id source (child-presets.ts reads it): per seat `entry.presetId ===
//      childPresetId(entry.id)`, every definition `id` and every atlas
//      `agentPreset` equals its row's literal. A typo in one cell is red here.
//   I  A2 fail-closed — `restrictionFor` and the `tool-fs` row throw on a
//      missing/unknown class or a missing `allowTools`; the ONLY legal
//      `undefined` is the orchestrator plus the class-less conductor row.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  CHILD_PRESET_ORDER_BASE,
  CLASS_TOOL_FS_CONFIG,
  SHARED_ROW_IDS,
  buildChildPresetDefinition,
  buildChildPresetDefinitions,
  childPresetName,
  childPresetOrder,
  renderChildPresetSnapshot,
  type ChildPresetDefinition,
  type ChildPresetRow,
} from '../../patches/omo-dsh/omo-agents/src/child-presets.ts'
import {
  CONCERTO_CHILD_PRESET_TEMPLATE_FILE,
  CONCERTO_LEGACY_CWD_SUFFIX_LINE,
  agentSentinelName,
  parseCompositionInLoaderDialect,
} from '../../patches/omo-dsh/omo-agents/src/concerto-preset.ts'
import { compositionStringDisabledProblem } from '../../patches/omo-dsh/omo-agents/src/concerto-preset.ts'
import { buildAgentPersona } from '../../patches/omo-dsh/omo-agents/src/persona-prompts.ts'
import { resolveModelRoutes } from '../../patches/omo-dsh/omo-agents/src/model-routes.ts'
import {
  CHILD_PRESET_ID_PREFIX,
  CONDUCTOR_ID,
  ROSTER,
  DELEGATION_ENTRIES,
  DELEGATION_TOOL_NAMES,
  RC2_DENY_TOOL_NAMES,
  childPresetId,
  restrictionFor,
  type AgentClass,
  type AgentId,
  type DelegationRosterEntry,
  type RosterEntry,
} from '../../patches/omo-dsh/omo-agents/src/roster.ts'

// Empty env everywhere: the pins below hold against the DOCUMENTED defaults, so
// a developer's OMO_<SEAT>_{PROVIDER,MODEL} override can never fork a snapshot
// or an agentOptions comparison (same discipline as roster-snapshot.ts).
const ENV = {}

const DEFINITIONS: readonly ChildPresetDefinition[] = buildChildPresetDefinitions(ENV)

/**
 * F-B2a-1 (T4-B2a REAL BOOT, HIGH) — the SANCTIONED legacy-only row set.
 * `tool-subagent-list-agents / @deepseek-ai/dsh-tool-subagent-control/list-agents`
 * is UNMOUNTABLE on 0.2.2-rc.2: the package's exports map is
 * `[ ".", "./src/*", "./package.json", "./locale/*.json" ]`, so there is no
 * `./list-agents` (ISO-B) and the `./src/*` spelling never starts either
 * (ISO-C). At real boot every child preset carrying it registered
 * `broken=… never started` — 9 of 10 leaf presets plus concerto (the only
 * clean seat was the tool-fs-only `omo-multimodal-looker`, which mounts no
 * shared row at all). The parent row registers `list_agents` / `wait_agent`
 * / `interrupt_agent` / `send_message` itself (ISO-A healthy), so dropping
 * the child row loses NOTHING.
 *
 * The row therefore stays in the NEW form's sources (this builder +
 * `agent.cordis.child-preset.yml`) NOT AT ALL, and STAYS in
 * `concerto/agent.cordis.yml` BYTE-UNCHANGED — the legacy form answers that
 * face on 0.2.0, and the legacy behaviour is retained until T12b. Every
 * parity arm below skips these ids BY NAME, and the reverse-direction arms
 * assert they really are gone from the new form (a sanctioned diff has to be
 * visible, not silent).
 */
const SANCTIONED_LEGACY_ONLY_ROW_IDS: readonly string[] = ['tool-subagent-list-agents']

/** Package-ROOT specifier guard — the F-B2a-1 defect CLASS, not the row. */
const PACKAGE_ROOT_SPEC = /^@deepseek-ai\/[a-z0-9.-]+$/

/** The template's shared rows, parsed once per process in the loader dialect. */
const TEMPLATE_PATH = fileURLToPath(new URL('../../patches/omo-dsh/omo-agents/concerto/agent.cordis.yml', import.meta.url))

function rowById(rows: readonly ChildPresetRow[], id: string): ChildPresetRow | undefined {
  return rows.find((row) => row.id === id)
}

function defOf(seatId: string): ChildPresetDefinition {
  const def = DEFINITIONS.find((candidate) => candidate.id === childPresetId(seatId))
  if (def === undefined) throw new Error(`no child preset definition for seat ${seatId}`)
  return def
}

/** Flattened (id → row) map of a parsed composition at every nesting depth. */
async function templateRows(): Promise<Map<string, ChildPresetRow>> {
  const loaded = await parseCompositionInLoaderDialect(readFileSync(TEMPLATE_PATH, 'utf8'))
  const map = new Map<string, ChildPresetRow>()
  const walk = (list: unknown): void => {
    if (!Array.isArray(list)) return
    for (const row of list) {
      if (typeof row !== 'object' || row === null) continue
      const record = row as ChildPresetRow
      if (typeof record.id === 'string' && !map.has(record.id)) map.set(record.id, record)
      if (record.group === true) walk(record.config)
    }
  }
  walk(loaded)
  return map
}

describe('T3-B1 A — child preset snapshot', () => {
  const snapshotFile = fileURLToPath(new URL('./__snapshots__/child-presets.md', import.meta.url))

  it(`builds exactly DELEGATION_ENTRIES.length definitions, ids = childPresetId(seat), roster order`, () => {
    expect(DEFINITIONS).toHaveLength(DELEGATION_ENTRIES.length)
    expect(DEFINITIONS.map((def) => def.id)).toEqual(DELEGATION_ENTRIES.map((entry) => childPresetId(entry.id)))
    // One definition per seat, none for the conductor (it rides `concerto`).
    expect(DEFINITIONS.some((def) => def.id === `${CHILD_PRESET_ID_PREFIX}${CONDUCTOR_ID}`)).toBe(false)
    expect(() => childPresetId(CONDUCTOR_ID)).toThrow(/conductor/)
  })

  it('checked-in child-presets.md byte-equals a fresh render (non-empty)', () => {
    const snapshot = readFileSync(snapshotFile, 'utf8')
    const rendering = renderChildPresetSnapshot(ENV)
    expect(snapshot.trim().length).toBeGreaterThan(0)
    expect(rendering.trim().length).toBeGreaterThan(0)
    expect(snapshot).toBe(rendering)
  })

  it('Q-11 mitigation: order = CHILD_PRESET_ORDER_BASE + roster index, strictly after concerto order 5', () => {
    const concertoOrder = 5 // concerto/preset.yml:21
    DEFINITIONS.forEach((def, index) => {
      expect(def.order).toBe(childPresetOrder(index))
      expect(def.order! - CHILD_PRESET_ORDER_BASE).toBe(index)
      expect(def.order!).toBeGreaterThan(concertoOrder)
    })
    // A base of 20 keeps the internal seats well below the conductor in the
    // selector; the gap is the documented constant, not a coincidence.
    expect(CHILD_PRESET_ORDER_BASE).toBeGreaterThan(concertoOrder)
    expect(DEFINITIONS.map((def) => def.name)).toEqual(
      DELEGATION_ENTRIES.map((entry) => childPresetName(entry.id)),
    )
    for (const def of DEFINITIONS) {
      expect(def.name).toMatch(/^OMO /)
      expect(def.description && def.description.length).toBeGreaterThan(20)
    }
  })
})

describe('T3-B1 B — class matrix (seat → class → tool-fs knobs)', () => {
  it('every definition mounts the tool-fs row with its class config, verbatim', () => {
    for (const entry of DELEGATION_ENTRIES) {
      const fsRow = rowById(defOf(entry.id).plugins, 'tool-fs')
      expect(fsRow, entry.id).toBeDefined()
      expect(fsRow!.name).toBe('@deepseek-ai/dsh-tool-fs')
      expect(fsRow!.config, entry.id).toEqual(CLASS_TOOL_FS_CONFIG[entry.class as AgentClass])
      // F-10: applyPatch:false is EXPLICIT on every class, never inherited.
      expect((fsRow!.config as Record<string, unknown>).applyPatch).toBe(false)
    }
  })

  it('read-only seats deny mutation at the row level; worker/orchestrator open it', () => {
    for (const entry of DELEGATION_ENTRIES) {
      const cfg = CLASS_TOOL_FS_CONFIG[entry.class as AgentClass]
      if (entry.class === 'read-only' || entry.class === 'allowlist') {
        expect(cfg.write, entry.id).toBe(false)
        expect(cfg.edit, entry.id).toBe(false)
        expect(cfg.read, entry.id).toBe(true)
        expect(cfg.readImage, entry.id).toBe(true)
      } else {
        expect(cfg.write, entry.id).toBe(true)
        expect(cfg.edit, entry.id).toBe(true)
      }
      // writeCapable in the roster and the mounted knobs cannot disagree.
      expect(cfg.write, entry.id).toBe(entry.writeCapable)
    }
  })

  it('looker mounts ONLY persona + tool-fs; every other class carries the full shared set', () => {
    const sharedFromBuilder = DEFINITIONS
      .find((def) => def.id === childPresetId('explore'))!
      .plugins.filter((row) => row.id !== 'persona' && row.id !== 'tool-fs')
      .map((row) => row.id)
    expect(sharedFromBuilder.length).toBeGreaterThan(10)
    for (const entry of DELEGATION_ENTRIES) {
      const ids = defOf(entry.id).plugins.map((row) => row.id)
      if (entry.class === 'allowlist') {
        expect(ids, entry.id).toEqual(['persona', 'tool-fs'])
      } else {
        // atlas additionally owns the delegation group; every other non-looker
      // class carries exactly the shared set.
      expect(ids.filter((id) => id !== 'persona' && id !== 'tool-fs' && id !== 'delegation'), entry.id)
        .toEqual(sharedFromBuilder)
        // Control-plane parity (plan §4.3 控制/列席工具): inherited in the old
        // form, therefore mounted here — for every non-looker class.
        expect(ids).toContain('tool-subagent-control')
        // F-B2a-1: the list-agents SUBPATH row is gone from the new form and
        // lives on ONLY in the legacy template (see SANCTIONED_LEGACY_ONLY_ROW_IDS).
        for (const legacyOnly of SANCTIONED_LEGACY_ONLY_ROW_IDS) {
          expect(ids, `${legacyOnly} must not mount on rc.2`).not.toContain(legacyOnly)
        }
      }
    }
    expect(DELEGATION_ENTRIES.filter((e) => e.class === 'allowlist')).toHaveLength(1)
    expect(new Set(DELEGATION_ENTRIES.map((e) => e.class))).toEqual(
      new Set<AgentClass>(['read-only', 'worker', 'orchestrator', 'allowlist']),
    )
  })
})

describe('T3-B1 C — restriction metadata (roster data, never a plugin row)', () => {
  it('read-only / worker → deny == delegation names + rc.2 names, element-wise', () => {
    const expected = [...DELEGATION_TOOL_NAMES, ...RC2_DENY_TOOL_NAMES]
    for (const entry of DELEGATION_ENTRIES) {
      const restriction = restrictionFor(entry)
      if (entry.class === 'read-only' || entry.class === 'worker') {
        expect(restriction, entry.id).toBeDefined()
        expect(restriction!.deny, entry.id).toEqual(expected)
        expect('allow' in (restriction ?? {}), entry.id).toBe(false)
        // The deny set is EXACTLY the derived union — no extra, no missing.
        expect(new Set(restriction!.deny).size).toBe(expected.length)
      }
    }
    // Non-vacuity of both halves: the union is neither list alone.
    expect(RC2_DENY_TOOL_NAMES).toEqual(['apply_patch', 'subagent', 'subagent_fork'])
    expect(expected.length).toBe(DELEGATION_TOOL_NAMES.length + RC2_DENY_TOOL_NAMES.length)
  })

  it('looker → allow == its own roster allowTools; atlas/conductor → no layer', () => {
    const looker = DELEGATION_ENTRIES.find((entry) => entry.id === 'multimodal-looker')!
    expect(restrictionFor(looker)).toEqual({ allow: ['read', 'read_image'] })
    expect(restrictionFor(looker)!.allow).toEqual([...looker.allowTools!])
    const atlas = DELEGATION_ENTRIES.find((entry) => entry.id === 'atlas')!
    expect(restrictionFor(atlas)).toBeUndefined()
    const conductor = ROSTER.find((entry) => entry.id === CONDUCTOR_ID)!
    expect(conductor.presetId).toBe('concerto')
    expect(restrictionFor(conductor)).toBeUndefined()
    // F-11: the looker allow set excludes the control-plane/agent names and
    // every rc.2 name, so no `team_task_*`/`send_message` can ride in.
    for (const banned of ['send_message', 'list_agents', 'wait_agent', 'interrupt_agent', ...RC2_DENY_TOOL_NAMES]) {
      expect(restrictionFor(looker)!.allow).not.toContain(banned)
    }
  })

  it('restriction metadata never leaks into a PresetDefinition', () => {
    const text = JSON.stringify(DEFINITIONS)
    expect(text).not.toContain('"restrict"')
    // `__jsExpr` appears ONLY as the two platform gates of each non-looker
    // definition's shell pair — never as a stray value elsewhere.
    const jsExprCount = (text.match(/__jsExpr/g) ?? []).length
    const gatedRows = DEFINITIONS.flatMap((def) => def.plugins).filter((row) => 'disabled' in row)
    expect(gatedRows.length).toBeGreaterThan(0)
    expect(jsExprCount).toBe(gatedRows.length)
    for (const row of gatedRows) {
      expect(['tool-bash', 'tool-pwsh']).toContain(row.id)
      expect(row.disabled).toEqual({ __jsExpr: expect.any(String) })
    }
    for (const def of DEFINITIONS) {
      for (const row of def.plugins) {
        expect('restrict' in row).toBe(false)
      }
    }
  })
})

describe('T3-B1 D — persona rows', () => {
  const ANCHORS: Record<string, string> = {
    // Real role headings of `system-sections/<id>-persona.md` (the anchors the
    // personas-batch suites pin; a persona swap or deletion is red here).
    explore: '# Explore: Read-Only Retrieval Agent',
    hephaestus: '# Hephaestus: Autonomous Deep Worker',
    oracle: '# Oracle: Read-Only Technical Advisor',
    librarian: '# The Librarian: Documentation and OSS Source Search',
    'plan-consultant': '# Plan Consultant: Pre-Planning Gap Analysis',
    'plan-reviewer': '# Plan Reviewer: Plan Critic and Review Gate',
    atlas: '# Atlas: Master Orchestrator (TODO Execution)',
    'multimodal-looker': '# Multimodal Looker: Media and Document Analysis',
    'sisyphus-junior': '# Sisyphus-Junior: Focused Task Executor',
    prometheus: '# Prometheus: Interview-Style Strategic Planner',
  }

  it('every persona row prefix === buildAgentPersona(seat), byte for byte', () => {
    for (const entry of DELEGATION_ENTRIES) {
      const row = rowById(defOf(entry.id).plugins, 'persona')
      expect(row, entry.id).toBeDefined()
      expect(row!.name, entry.id).toBe('@deepseek-ai/dsh-persona')
      const prefix = (row!.config as Record<string, unknown>).prefix
      expect(typeof prefix, entry.id).toBe('string')
      expect(prefix, entry.id).toBe(buildAgentPersona(entry.id))
      expect((prefix as string).length, entry.id).toBeGreaterThan(200)
    }
  })

  it('each persona carries its content anchor (personas-batch discipline)', () => {
    for (const entry of DELEGATION_ENTRIES) {
      const prefix = (rowById(defOf(entry.id).plugins, 'persona')!.config as Record<string, unknown>).prefix as string
      expect(prefix, entry.id).toContain(ANCHORS[entry.id]!)
      // The conductor's assembled headings stay its own (T16 boundary).
      expect(prefix).not.toContain('__OMO_')
    }
  })
})

describe('T3-B1 E — no `{{` survives anywhere', () => {
  it('the serialized text of all ten definitions holds zero double-brace sequences', () => {
    // The ban is `{{` specifically (persona-prompts guardPersonaText / the T8
    // assembled markdown gate): `}}` appears legitimately inside persona
    // markdown code examples, `{{` never does.
    const text = JSON.stringify(DEFINITIONS)
    expect(text).not.toContain('{{')
    expect(renderChildPresetSnapshot(ENV)).not.toContain('{{')
    for (const def of DEFINITIONS) {
      for (const row of def.plugins) {
        expect(JSON.stringify(row)).not.toContain('{{')
      }
    }
  })
})

describe('T3-B1 F — parity against concerto/agent.cordis.yml (anti-drift)', () => {
  it('every shared row the builder mounts equals its template row, byte-for-byte', async () => {
    const template = await templateRows()
    // The template really carries the rows we claim to mirror (anti-vacuous).
    for (const id of ['tool-bash', 'tool-pwsh', 'tool-fs-search', 'tool-jobs', 'skill-filesystem', 'tool-skill',
      'tool-ask-user', 'tool-todo', 'tool-web', 'present', 'command-goal', 'tool-goal', 'agent-instructions',
      'compaction', 'compaction-basic', 'command-compact', 'tool-result-pruner',
      'tool-subagent-control', 'tool-subagent-list-agents']) {
      // `tool-subagent-list-agents` is on this list because the LEGACY
      // template really does carry it (byte-unchanged until T12b); the
      // builder does NOT mount it — the loop below can only compare rows the
      // builder emits, so the sanctioned legacy-only ids are asserted
      // absent from the builder face explicitly, right after this loop.
      expect(template.has(id), id).toBe(true)
    }
    const readRow = defOf('explore').plugins
    for (const row of readRow) {
      const id = row.id as string
      if (id === 'persona' || id === 'tool-fs') continue // class/persona-mapped, not shared
      const tpl = template.get(id)
      expect(tpl, id).toBeDefined()
      expect(row, id).toEqual(tpl)
    }
    // SANCTIONED legacy-only diff, named: the builder mounts NONE of these and
    // the legacy template carries ALL of them (F-B2a-1).
    for (const legacyOnly of SANCTIONED_LEGACY_ONLY_ROW_IDS) {
      expect(readRow.map((row) => row.id), legacyOnly).not.toContain(legacyOnly)
      expect(template.has(legacyOnly), `${legacyOnly} stays in agent.cordis.yml`).toBe(true)
    }
    // Anti-vacuity, DERIVED (no literal count): the builder's TOP-LEVEL
    // shared set is exactly the template's TOP-LEVEL shared row set MINUS
    // the sanctioned legacy-only ids. Nested group children (compaction-basic
    // …, the delegation seats) are not builder shared rows — the builder
    // mounts the compaction GROUP and, for atlas only, its own delegation
    // group, which G-blocks pin separately.
    const legacyTop = await parseCompositionInLoaderDialect(readFileSync(TEMPLATE_PATH, 'utf8')) as ChildPresetRow[]
    const legacyTopShared = legacyTop
      .map((row) => row.id as string)
      .filter((id) => id !== 'persona' && id !== 'tool-fs' && id !== 'delegation' && !id.startsWith('tool-subagent-'))
    const builderShared = readRow.map((row) => row.id as string).filter((id) => id !== 'persona' && id !== 'tool-fs')
    expect(builderShared).toEqual(SHARED_ROW_IDS)
    // The one structural difference predates this fix round: the builder
    // HOISTS the control-plane row out of the delegation group (a child has
    // no conductor delegation group of its own to inherit it from).
    const hoisted = builderShared.filter((id) => !legacyTopShared.includes(id))
    expect(hoisted, 'rows the builder mounts that the legacy TOP LEVEL does not').toEqual(['tool-subagent-control'])
    expect(legacyTopShared).toEqual(builderShared.filter((id) => id !== 'tool-subagent-control'))
    // None of the sanctioned legacy-only ids is a builder shared row.
    for (const legacyOnly of SANCTIONED_LEGACY_ONLY_ROW_IDS) {
      // It lives in the legacy template's DELEGATION GROUP (nested, so not
      // in legacyTopShared) and it is gone from every new-form face.
      expect(readFileSync(TEMPLATE_PATH, 'utf8'), `${legacyOnly} stays legacy`).toContain(`- id: ${legacyOnly}`)
      expect(builderShared, `${legacyOnly} left the builder`).not.toContain(legacyOnly)
    }
    // The two platform gates are the loader's `{__jsExpr}` objects on BOTH sides.
    const bash = rowById(readRow, 'tool-bash')!
    expect(bash.disabled).toEqual({ __jsExpr: "process.platform === 'win32'" })
    expect(bash.disabled).toEqual((template.get('tool-bash') as ChildPresetRow).disabled)
    const pwsh = rowById(readRow, 'tool-pwsh')!
    expect(pwsh.disabled).toEqual({ __jsExpr: "process.platform !== 'win32'" })
    expect(pwsh.disabled).toEqual((template.get('tool-pwsh') as ChildPresetRow).disabled)
    // The production guard runs over the BUILT rows too: no bare-string disabled.
    expect(compositionStringDisabledProblem(DEFINITIONS.map((def) => def.plugins))).toBeUndefined()
  })

  it('F-B2a-1 — every builder row is a package-ROOT specifier (no unmountable subpath)', async () => {
    // The CLASS of the F-B2a-1 defect is a row naming a SUBPATH of an
    // installed package. rc.2 resolves such a row only when the package's
    // own exports map publishes it; `…/list-agents` does not (ISO-B/C), and
    // the failure is only visible at REAL boot. This arm makes it visible
    // statically: every row the new form mounts is either the loader's
    // `cordis:group` or a package ROOT of the form `@deepseek-ai/<name>`.
    const names = new Set<string>()
    const walk = (rows: readonly ChildPresetRow[]): void => {
      for (const row of rows) {
        if (typeof row.name === 'string') names.add(row.name)
        if (row.group === true && Array.isArray(row.config)) walk(row.config as readonly ChildPresetRow[])
      }
    }
    for (const def of DEFINITIONS) walk(def.plugins)
    const subpaths = [...names].filter((n) => n !== 'cordis:group' && !PACKAGE_ROOT_SPEC.test(n))
    expect(subpaths, 'unmountable subpath rows').toEqual([])
    expect(names.has('@deepseek-ai/dsh-tool-subagent-control')).toBe(true)
    expect(names.has('@deepseek-ai/dsh-tool-subagent-control/list-agents')).toBe(false)
    // The NEW template face, same teeth: no subpath row survives there either.
    const fresh = await templateRowsFrom(NEW_TEMPLATE_PATH)
    const freshSubpaths = [...new Set([...fresh.values()]
      .map((row) => row.name)
      .filter((n): n is string => typeof n === 'string'))]
      .filter((n) => n !== 'cordis:group' && !PACKAGE_ROOT_SPEC.test(n))
    expect(freshSubpaths, 'subpath rows in agent.cordis.child-preset.yml').toEqual([])
    for (const legacyOnly of SANCTIONED_LEGACY_ONLY_ROW_IDS) {
      expect(fresh.has(legacyOnly), `${legacyOnly} must be gone from the new template`).toBe(false)
    }
    // …and it STAYS in the legacy template, byte-unchanged (T12b).
    const legacyText = readFileSync(TEMPLATE_PATH, 'utf8')
    expect(legacyText).toContain('@deepseek-ai/dsh-tool-subagent-control/list-agents')
  })

  it('the template is NOT reused verbatim wholesale: conductor rows are absent from children', () => {
    for (const def of DEFINITIONS) {
      const ids = def.plugins.map((row) => row.id)
      // conductor-only rows: the generic spawn/fork rows never reappear, and no
      // child carries a second delegation group beyond atlas's.
      expect(ids).not.toContain('tool-subagent')
      expect(ids).not.toContain('tool-subagent-fork')
      expect(ids.filter((id) => id === 'delegation')).toHaveLength(def.id === 'omo-atlas' ? 1 : 0)
    }
  })

  // T4-B1a — the DELEGATION-ROW skip is GONE: the child-preset template
  // (agent.cordis.child-preset.yml) is the third face. Shared rows are
  // compared byte-for-byte against the legacy template; delegation rows get
  // a semantic mapping instead of a skip (same toolName/provider/maxDepth,
  // the same AGENT_OPTIONS sentinel, and legacy persona/toolFilter/
  // backgroundMode ↔ new agentPreset = roster presetId, one-to-one). Any
  // drift between the two shipped templates is RED here.
  async function templateRowsFrom(path: string): Promise<Map<string, ChildPresetRow>> {
    const loaded = await parseCompositionInLoaderDialect(readFileSync(path, 'utf8'))
    const map = new Map<string, ChildPresetRow>()
    const walk = (list: unknown): void => {
      if (!Array.isArray(list)) return
      for (const row of list) {
        if (typeof row !== 'object' || row === null) continue
        const record = row as ChildPresetRow
        if (typeof record.id === 'string' && !map.has(record.id)) map.set(record.id, record)
        if (record.group === true) walk(record.config)
      }
    }
    walk(loaded)
    return map
  }
  const NEW_TEMPLATE_PATH = fileURLToPath(new URL(`../../patches/omo-dsh/omo-agents/concerto/${CONCERTO_CHILD_PRESET_TEMPLATE_FILE}`, import.meta.url))

  it('T4-B1a — the two shipped templates share every non-delegation, non-suffix row byte-for-byte', async () => {
    const legacy = await templateRows()
    const fresh = await templateRowsFrom(NEW_TEMPLATE_PATH)
    const seatIds = new Set(DELEGATION_ENTRIES.map((entry) => `tool-subagent-${entry.id}`))
    let shared = 0
    let legacyOnlySeen = 0
    for (const [id, row] of fresh) {
      if (seatIds.has(id)) continue
      if (id === 'persona') continue // suffix is the sanctioned legacy-only diff
      if (id === 'delegation') {
        // the delegation GROUP itself is shared EXCEPT its nested seat rows:
        // compare the group's own keys and its control/list-agents children,
        // the ten seats get their own mapping arm below.
        const lg = legacy.get(id) as ChildPresetRow
        const { config: lgConfig, ...lgRest } = lg
        const { config: frConfig, ...frRest } = row
        expect(lgRest, 'delegation group meta').toEqual(frRest)
        const lgRows = Array.isArray(lgConfig) ? lgConfig as unknown as ChildPresetRow[] : []
        const frRows = Array.isArray(frConfig) ? frConfig as unknown as ChildPresetRow[] : []
        // LEGACY ids skipped here are ONLY the sanctioned ones — a name that
        // shows up here by accident (or disappears) is still RED (the count
        // arithmetic below owns it).
        const legacyGroupIds = lgRows.map((r) => r.id) as string[]
        const freshGroupIds = frRows.map((r) => r.id) as string[]
        expect(legacyGroupIds.filter((i) => !SANCTIONED_LEGACY_ONLY_ROW_IDS.includes(i)))
          .toEqual(freshGroupIds)
        expect(freshGroupIds).toEqual([
          'tool-subagent-control',
          // F-B2a-1: the new delegation group is 1 control row + N roster
          // seats — DERIVED, no hand-written count.
          ...DELEGATION_ENTRIES.map((entry) => `tool-subagent-${entry.id}`),
        ])
        // Only the group's OWN control row is byte-compared here; the ten
        // seat rows differ BY DESIGN (banned trio ↔ agentPreset) and are the
        // next arm's job.
        for (const cid of freshGroupIds.filter((i) => !seatIds.has(i))) {
          expect(lgRows.find((r) => r.id === cid), cid).toEqual(frRows.find((r) => r.id === cid))
        }
        for (const legacyOnly of SANCTIONED_LEGACY_ONLY_ROW_IDS) {
          expect(lgRows.some((r) => r.id === legacyOnly), `${legacyOnly} legacy group`).toBe(true)
          expect(freshGroupIds).not.toContain(legacyOnly)
        }
        continue
      }
      expect(legacy.get(id), `shared row ${id}`).toEqual(row)
      shared += 1
    }
    for (const [id] of legacy) {
      if (seatIds.has(id) || id === 'persona') continue
      if (SANCTIONED_LEGACY_ONLY_ROW_IDS.includes(id)) {
        // F-B2a-1 sanctioned legacy-only: present here, GONE from the new form.
        expect(fresh.has(id), `${id} must NOT come back into the new template`).toBe(false)
        legacyOnlySeen += 1
        continue
      }
      expect(fresh.has(id), `legacy row ${id} vanished from the child-preset template`).toBe(true)
    }
    // Anti-vacuity, DERIVED: every non-seat legacy row is either shared byte
    // -for-byte or is a sanctioned legacy-only id — no third category.
    expect(shared + legacyOnlySeen).toBe([...legacy.keys()]
      .filter((id) => !seatIds.has(id) && id !== 'persona' && id !== 'delegation').length)
    expect(shared).toBeGreaterThan(15) // anti-vacuous: the shared set is the whole non-seat tree
    expect(legacyOnlySeen).toBe(SANCTIONED_LEGACY_ONLY_ROW_IDS.length)
    // persona row: SAME prefix sentinel; the cwd suffix is legacy-only
    const legacyPersona = legacy.get('persona') as ChildPresetRow
    const freshPersona = fresh.get('persona') as ChildPresetRow
    const lpc = legacyPersona.config as Record<string, unknown>
    const fpc = freshPersona.config as Record<string, unknown>
    expect(fpc.prefix).toBe(lpc.prefix)
    expect(fpc.suffix).toBeUndefined()
    const legacyText = readFileSync(TEMPLATE_PATH, 'utf8')
    const freshText = readFileSync(NEW_TEMPLATE_PATH, 'utf8')
    expect(legacyText.split(CONCERTO_LEGACY_CWD_SUFFIX_LINE).length - 1).toBe(1)
    expect(freshText).not.toContain(CONCERTO_LEGACY_CWD_SUFFIX_LINE)
    expect(freshText).not.toContain('{{')
  })

  it('T4-B1a — delegation rows map across the two forms seat by seat, and against the atlas builder rows', async () => {
    const legacy = await templateRows()
    const fresh = await templateRowsFrom(NEW_TEMPLATE_PATH)
    const atlasDelegation = rowById(defOf('atlas').plugins, 'delegation') as ChildPresetRow
    const builderRows = atlasDelegation.config as unknown as ChildPresetRow[]
    for (const entry of DELEGATION_ENTRIES) {
      const id = `tool-subagent-${entry.id}`
      const l = (legacy.get(id) as ChildPresetRow).config as Record<string, unknown>
      const n = (fresh.get(id) as ChildPresetRow).config as Record<string, unknown>
      expect(l, `legacy seat ${id}`).toBeDefined()
      expect(n, `child-preset seat ${id}`).toBeDefined()
      // shared keys equal across the forms
      expect(n.provider, id).toBe(l.provider)
      expect(n.provider, id).toBe('spawn')
      expect(n.toolName, id).toBe(entry.id)
      expect(n.maxDepth, id).toBe(l.maxDepth)
      expect(n.maxDepth, id).toBe(entry.maxDepth)
      expect(n.agentOptions, id).toBe(l.agentOptions)
      expect(n.agentOptions, id).toBe(agentSentinelName(entry.id, 'AGENT_OPTIONS'))
      // the banned trio ↔ the one new key, one-to-one
      expect(l.backgroundMode, id).toBe('continuable')
      expect(n.backgroundMode, id).toBeUndefined()
      expect(l.persona, id).toBe(agentSentinelName(entry.id, 'PERSONA'))
      expect(n.persona, id).toBeUndefined()
      if (entry.class === 'allowlist') {
        expect(l.toolFilter, id).toEqual({ allow: [...(entry.allowTools ?? [])] })
      } else if (entry.class !== 'orchestrator') {
        expect(l.toolFilter, id).toEqual({ deny: agentSentinelName(entry.id, 'DENY') })
      } else {
        expect(l.toolFilter, id).toBeUndefined()
      }
      expect(n.toolFilter, id).toBeUndefined()
      expect(n.agentPreset, id).toBe(agentSentinelName(entry.id, 'PRESET_ID'))
      // builder face: atlas's delegation rows for the same seats match the
      // template's shared keys and carry the RENDERED id, not a sentinel
      const built = builderRows.find((row) => (row.config as Record<string, unknown>)?.toolName === entry.id)
      expect(built, `atlas builder row ${entry.id}`).toBeDefined()
      const bc = built!.config as Record<string, unknown>
      expect(bc.provider, id).toBe('spawn')
      expect(bc.maxDepth, id).toBe(entry.maxDepth)
      expect(bc.agentPreset, id).toBe(entry.presetId)
      expect(n.agentPreset, id).toBe(agentSentinelName(entry.id, 'PRESET_ID'))
    }
    // the seat SET cannot drift between the two templates — the sanctioned
    // legacy-only row is compared in the arm above and is NOT a seat row
    // (`tool-subagent-${seat}` for the 10 roster seats is the seat family).
    expect(freshKeysOf(fresh)).toEqual(freshKeysOf(legacy).filter((id) => !SANCTIONED_LEGACY_ONLY_ROW_IDS.includes(id)))
    expect(freshKeysOf(legacy).length - freshKeysOf(fresh).length).toBe(SANCTIONED_LEGACY_ONLY_ROW_IDS.length)
  })
})

function freshKeysOf(map: Map<string, ChildPresetRow>): string[] {
  return [...map.keys()].filter((id) => id.startsWith('tool-subagent-')).sort()
}

describe('T3-B1 G — atlas delegation rows (agentPreset, nothing else)', () => {
  const atlas = DELEGATION_ENTRIES.find((entry) => entry.id === 'atlas')!

  it('only atlas carries delegation rows, and it carries every roster seat', () => {
    for (const entry of DELEGATION_ENTRIES) {
      const group = rowById(defOf(entry.id).plugins, 'delegation')
      if (entry.id === 'atlas') {
        expect(group).toBeDefined()
        const rows = group!.config as ChildPresetRow[]
        expect(rows).toHaveLength(DELEGATION_ENTRIES.length)
        expect(rows.map((row) => row.id)).toEqual(DELEGATION_ENTRIES.map((e) => `tool-subagent-${e.id}`))
        rows.forEach((row, index) => {
          const seat = DELEGATION_ENTRIES[index]!
          const cfg = row.config as Record<string, unknown>
          expect(row.name).toBe('@deepseek-ai/dsh-tool-subagent')
          expect(cfg.provider).toBe('spawn')
          expect(cfg.toolName).toBe(seat.id)
          expect(cfg.agentPreset).toBe(childPresetId(seat.id))
          expect(cfg.maxDepth).toBe(seat.maxDepth)
          // agentOptions = resolveModelRoutes()[seat] (same single source, empty env).
          expect(cfg.agentOptions).toEqual({
            provider: resolveModelRoutes(ENV)[seat.id as AgentId].provider,
            model: resolveModelRoutes(ENV)[seat.id as AgentId].model,
          })
          // BANNED / NOT-ENABLED keys (plan §4.3 委派行改造 + F1 加固).
          expect('persona' in cfg, seat.id).toBe(false)
          expect('toolFilter' in cfg, seat.id).toBe(false)
          expect('backgroundMode' in cfg, seat.id).toBe(false)
          expect('allowedAgentPresets' in cfg, seat.id).toBe(false)
          // Every agentPreset target is one of the ten definitions.
          expect(DEFINITIONS.some((def) => def.id === cfg.agentPreset)).toBe(true)
        })
      } else {
        expect(group, entry.id).toBeUndefined()
      }
    }
    // atlas's own row targets omo-atlas (self-recursion capped by maxDepth).
    const self = (rowById(defOf(atlas.id).plugins, 'delegation')!.config as ChildPresetRow[])
      .find((row) => row.id === 'tool-subagent-atlas')!
    expect(self.config).toMatchObject({ agentPreset: 'omo-atlas', maxDepth: atlas.maxDepth })
  })

  it('an env route override reaches the delegation rows (no frozen route literal)', () => {
    const overridden = buildChildPresetDefinitions({
      OMO_ORACLE_PROVIDER: 'custom-provider',
      OMO_ORACLE_MODEL: 'custom-model',
    })
    const rows = (rowById(overridden.find((def) => def.id === childPresetId('atlas'))!.plugins, 'delegation')!.config as ChildPresetRow[])
    const oracleRow = rows.find((row) => row.id === 'tool-subagent-oracle')!
    expect(oracleRow.config).toMatchObject({
      agentPreset: childPresetId('oracle'),
      agentOptions: { provider: 'custom-provider', model: 'custom-model' },
    })
  })
})

// ── T3-B1 fix round (arbiter A1-①) ──────────────────────────────────────────
// The arbitration settled the id-source question: the AUTHORED `presetId`
// literal in roster.ts is what production registers (`child-presets.ts` reads
// `entry.presetId` for the definition id, every delegation `agentPreset` and the
// description), and `childPresetId()` survives as the TEST INVARIANT. These
// three blocks are the per-seat guards that claim to make "单一来源" true: a
// typo in one of the 10 cells, or a builder that quietly re-derives the id, is
// red here instead of registering a preset the delegation rows cannot resolve.

describe('T3-B1 H — the authored presetId literal is the production id source (A1-①)', () => {
  it('every delegation row: entry.presetId === childPresetId(entry.id), seat by seat', () => {
    expect(DELEGATION_ENTRIES.length).toBeGreaterThan(0)
    for (const entry of DELEGATION_ENTRIES) {
      expect(entry.presetId, entry.id).toBe(childPresetId(entry.id))
      expect(entry.presetId, entry.id).toBe(`${CHILD_PRESET_ID_PREFIX}${entry.id}`)
    }
    // Non-vacuity: the invariant covers all seats and they stay distinct.
    expect(new Set(DELEGATION_ENTRIES.map((entry) => entry.presetId)).size).toBe(DELEGATION_ENTRIES.length)
    // The conductor authors its own exception — `concerto`, not `omo-sisyphus`.
    const conductor = ROSTER.find((entry) => entry.id === CONDUCTOR_ID)!
    expect(conductor.presetId).toBe('concerto')
    expect(conductor.delegation).toBe(false)
    expect(() => childPresetId(CONDUCTOR_ID)).toThrow(/conductor/)
  })

  it('each generated definition id === its OWN row literal, in roster order', () => {
    expect(DEFINITIONS).toHaveLength(DELEGATION_ENTRIES.length)
    DEFINITIONS.forEach((def, index) => {
      const entry = DELEGATION_ENTRIES[index]!
      expect(def.id, entry.id).toBe(entry.presetId)
    })
  })

  it('every atlas delegation agentPreset === that seat row literal', () => {
    const atlasEntry = DELEGATION_ENTRIES.find((entry) => entry.id === 'atlas')!
    const rows = rowById(defOf(atlasEntry.id).plugins, 'delegation')!.config as ChildPresetRow[]
    expect(rows).toHaveLength(DELEGATION_ENTRIES.length)
    rows.forEach((row, index) => {
      const seat = DELEGATION_ENTRIES[index]!
      const cfg = row.config as Record<string, unknown>
      expect(cfg.toolName, seat.id).toBe(seat.id)
      expect(cfg.agentPreset, seat.id).toBe(seat.presetId)
      // Every delegation row targets a preset the builder really registered.
      expect(DEFINITIONS.some((def) => def.id === seat.presetId), seat.id).toBe(true)
    })
  })
})

// ── T3-B1 fix round (arbiter A2) ────────────────────────────────────────────
// Fail-closed class handling: `restrictionFor` and the class→`tool-fs` lookup
// throw instead of returning an unrestricted shape, so a mis-authored row can
// never mount a child with no deny list (or an empty `tool-fs` config that
// rc.2 resolves to the host/base defaults — the exact F-10 hole).

describe('T3-B1 I — fail-closed class handling (A2)', () => {
  const atlasEntry = DELEGATION_ENTRIES.find((entry) => entry.id === 'atlas')!
  const lookerEntry = DELEGATION_ENTRIES.find((entry) => entry.id === 'multimodal-looker')!

  /** A roster row with one field re-authored, exactly as a future edit would do. */
  function rowLike<T extends RosterEntry>(entry: T, over: Partial<RosterEntry>): T {
    return { ...entry, ...over } as T
  }

  it('delegation row with NO class → restrictionFor throws, builder throws too', () => {
    expect(() => restrictionFor(rowLike(atlasEntry, { class: undefined }))).toThrow(/declares no class/)
    // The row that used to return `undefined` (= no layer at all = unrestricted).
    expect(() => restrictionFor(rowLike(lookerEntry, { class: undefined }))).toThrow(/declares no class/)
    // Same hole on the row side: no class means no `tool-fs` config, and a
    // silent `{}` there is the rc.2 F-10 default-inheritance shape.
    expect(() => buildChildPresetDefinition(rowLike(atlasEntry, { class: undefined }), 0, ENV))
      .toThrow(/no tool-fs config/)
  })

  it('UNKNOWN class → both throw; no empty tool-fs config is ever produced', () => {
    const bogus = 'not-a-class' as unknown as AgentClass
    expect(() => restrictionFor(rowLike(atlasEntry, { class: bogus }))).toThrow(/unknown class/)
    expect(() => buildChildPresetDefinition(rowLike(atlasEntry, { class: bogus }), 0, ENV))
      .toThrow(/no tool-fs config/)
    // Positive control over the real output: every mounted tool-fs row carries
    // its full non-empty knob set (10 seats × 4–5 knobs, none empty).
    for (const def of DEFINITIONS) {
      const cfg = rowById(def.plugins, 'tool-fs')!.config as Record<string, unknown>
      expect(Object.keys(cfg).length, def.id).toBeGreaterThanOrEqual(4)
      expect(cfg.applyPatch, def.id).toBe(false)
    }
  })

  it('allowlist row without allowTools → throws (never a silently open child)', () => {
    expect(() => restrictionFor(rowLike(lookerEntry, { allowTools: undefined }))).toThrow(/no allowTools/)
  })

  it('the ONLY legal undefined: the orchestrator and the class-less conductor row', () => {
    expect(atlasEntry.class).toBe('orchestrator')
    expect(restrictionFor(atlasEntry)).toBeUndefined()
    const conductor = ROSTER.find((entry) => entry.id === CONDUCTOR_ID)!
    expect(conductor.class).toBeUndefined()
    expect(conductor.delegation).toBe(false)
    expect(restrictionFor(conductor)).toBeUndefined()
    // Every OTHER delegation seat gets a real layer — no silent pass-through.
    expect(DELEGATION_ENTRIES.filter((entry) => entry.class === 'orchestrator')).toHaveLength(1)
    for (const entry of DELEGATION_ENTRIES) {
      if (entry.class === 'orchestrator') continue
      expect(restrictionFor(entry), entry.id).toBeDefined()
    }
  })
})
