// tests/omo-agents/doctor-lite-shape-gate.test.ts — T5-B1 (phase6.5-tasks.md T5;
// plan §4.3 F1 加固): the SHAPE-DISPATCHED half of gate 4.
//
// What this file owns:
//   1. the shape token discipline — doctor-lite's `staticRuntimeShape` recognizes
//      the SAME two real shapes as `runtime-shape.ts:resolveExplicitRuntimeShape`
//      and invents no third discriminator ('auto'/garbage/absent = "not explicit"
//      = the static gate's loud default 'legacy', because a static script has no
//      Host to probe);
//   2. the NEW-shape per-row contract (`childPresetDelegationRowProblems`) with
//      its DoD negatives: put `persona` / `toolFilter` back on a delegation row
//      and the gate reddens; an `agentPreset` naming an UNDECLARED child preset
//      reddens (that is the F1 bypass wearing the new key);
//   3. the LEGACY mirror (`legacyRowAgentPresetProblem`) — a legacy row that grew
//      `agentPreset` is silently ignored by the pinned 0.2.0, so the static gate
//      is the only thing that can see it;
//   4. the SHAPE CENSUS (`shapeCensusProblems` / `shapeCensusSummary`) computed
//      from BOTH real renders plus the declared child-preset definitions: the two
//      forms used to report the identical `checked=26` and the row difference was
//      invisible to the gate — now the numbers, the named delta, and every
//      unsanctioned drop/add are assertions with teeth (tampering reddens).
//
// No boot anywhere: the two forms come from `syncConcertoPreset` into throwaway
// dirs (the same outlet gate 4 uses), parsed with the INSTALLED dsh's YAML
// dialect, and the definition side is the pure `buildChildPresetDefinitions()`.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  childPresetDelegationRowProblems,
  collectRowsByName,
  flattenDefinitionRowIds,
  flattenRowIds,
  legacyRowAgentPresetProblem,
  personaHeadingProblem,
  runtimeShapeSource,
  shapeCensusProblems,
  shapeCensusSummary,
  staticRuntimeShape,
} from '../../scripts/doctor-lite-core.ts'
import { loadYamlDialect, REPO_ROOT } from '../../scripts/doctor-lite.mjs'
import { resolveExplicitRuntimeShape } from '../../patches/omo-dsh/omo-agents/src/runtime-shape.ts'

type Row = Record<string, unknown>

const tempLegacy = mkdtempSync(join(tmpdir(), 'omo-t5b1-legacy-'))
const tempChild = mkdtempSync(join(tmpdir(), 'omo-t5b1-child-'))
const temps = [tempLegacy, tempChild]

let legacyRows: Row[] = []
let childRows: Row[] = []
let childDefs: Array<Record<string, unknown>> = []
let delegationRowIds: string[] = []

beforeAll(async () => {
  const concerto = await import('../../patches/omo-dsh/omo-agents/src/concerto-preset.ts')
  const roster = await import('../../patches/omo-dsh/omo-agents/src/roster.ts')
  const childPresets = await import('../../patches/omo-dsh/omo-agents/src/child-presets.ts')
  // EXPLICIT shape on both calls, never probed (T4-B1b slot discipline: `shape`
  // lives ONLY on the 5th parameter, `opts`).
  concerto.syncConcertoPreset(tempLegacy, undefined, undefined, {}, { shape: 'legacy' })
  concerto.syncConcertoPreset(tempChild, undefined, undefined, {}, { shape: 'child-preset' })
  legacyRows = (await loadYamlDialect(join(tempLegacy, 'agent.cordis.yml'))) as Row[]
  childRows = (await loadYamlDialect(join(tempChild, 'agent.cordis.yml'))) as Row[]
  childDefs = childPresets.buildChildPresetDefinitions() as unknown as Array<Record<string, unknown>>
  delegationRowIds = roster.DELEGATION_ENTRIES.map((entry: { id: string }) => `tool-subagent-${entry.id}`)
})

afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

/** The declared id set, derived exactly the way gate 4 derives it. */
const declaredIds = () => childDefs.map((def) => String(def.id))

/** Tree-level tampering helpers: the delegation rows are NESTED inside the
 * `delegation` group, so a top-level filter would be a vacuous negative — these
 * walk the same nesting `flattenRowIds` walks. */
function withoutRow(rows: readonly unknown[], id: string): unknown[] {
  const out: unknown[] = []
  for (const row of rows) {
    if (row === null || typeof row !== 'object' || Array.isArray(row)) continue
    const r = row as Row
    if (r.id === id) continue
    out.push(Array.isArray(r.config) ? { ...r, config: withoutRow(r.config, id) } : r)
  }
  return out
}

function duplicateRow(rows: readonly unknown[], id: string): unknown[] {
  const out: unknown[] = [...rows]
  const found = collectRowsByName(rows, '@deepseek-ai/dsh-tool-subagent').find((row) => row.id === id)
  if (found !== undefined) out.push(found)
  return out
}

/** The census input gate 4 builds, from the two real renders. */
const censusOf = (legacy: readonly Row[], child: readonly Row[]) => ({
  legacyRowIds: flattenRowIds(legacy),
  childPresetRowIds: flattenRowIds(child),
  delegationRowIds,
  newFormMountedRowIds: flattenDefinitionRowIds(childDefs),
})

const cleanNewShapeRow = (): Row => ({
  provider: 'spawn',
  toolName: 'explore',
  agentOptions: { provider: 'deepseek', model: 'deepseek-flash' },
  agentPreset: 'omo-explore',
  maxDepth: 2,
})

describe('staticRuntimeShape (T5-B1 主线程裁定 ①: explicit or loud default, no third discriminator)', () => {
  it('recognizes exactly the two real shapes the runtime-vocabulary declares', () => {
    expect(staticRuntimeShape({ OMO_RUNTIME_SHAPE: 'child-preset' })).toBe('child-preset')
    expect(staticRuntimeShape({ OMO_RUNTIME_SHAPE: 'legacy' })).toBe('legacy')
  })

  it('agrees with runtime-shape.ts on every explicit value (one vocabulary, pinned)', () => {
    for (const value of ['legacy', 'child-preset', 'auto', '', 'CHILD-PRESET', 'preset', undefined]) {
      const env: Record<string, string | undefined> = { OMO_RUNTIME_SHAPE: value }
      const explicit = resolveExplicitRuntimeShape(undefined, env)
      const staticSide = staticRuntimeShape(env)
      // Where runtime-shape has an explicit verdict, the static gate MUST match.
      expect(staticSide, `OMO_RUNTIME_SHAPE=${String(value)}`).toBe(explicit ?? 'legacy')
    }
  })

  it("treats 'auto'/garbage/absent as NOT explicit — the static default is 'legacy'", () => {
    expect(resolveExplicitRuntimeShape(undefined, { OMO_RUNTIME_SHAPE: 'auto' })).toBeUndefined()
    expect(staticRuntimeShape({ OMO_RUNTIME_SHAPE: 'auto' })).toBe('legacy')
    expect(staticRuntimeShape({})).toBe('legacy')
    expect(staticRuntimeShape({ OMO_RUNTIME_SHAPE: 'bogus' })).toBe('legacy')
  })

  it('the doctor reads the env, never probes a Host: the pure fn answers from the map alone', () => {
    // No argument at all = process.env; the map form proves there is no I/O.
    expect(staticRuntimeShape({ OMO_RUNTIME_SHAPE: 'child-preset' })).toBe('child-preset')
    expect(staticRuntimeShape({ OMO_RUNTIME_SHAPE: 'child-preset ' })).toBe('legacy')
  })
})

describe('childPresetDelegationRowProblems (T5-B1 主线程裁定 ②③: the NEW-shape row contract)', () => {
  it('accepts the correct new-form row against the declared set', () => {
    expect(childPresetDelegationRowProblems(cleanNewShapeRow(), { id: 'explore', agentPreset: 'omo-explore' }, declaredIds())).toEqual([])
  })

  it('DoD 负例 1: putting `persona` back on a delegation row reddens the gate', () => {
    const problems = childPresetDelegationRowProblems(
      { ...cleanNewShapeRow(), persona: '# Explore: Read-Only Retrieval Agent\nrebuilt by hand' },
      { id: 'explore', agentPreset: 'omo-explore' },
      declaredIds(),
    )
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('persona')
    expect(problems[0]).toContain('banned key present')
  })

  it('negative: `toolFilter` riding along reddens too (all three banned keys, named)', () => {
    expect(childPresetDelegationRowProblems({ ...cleanNewShapeRow(), toolFilter: { deny: ['write'] } }, { id: 'explore', agentPreset: 'omo-explore' }, declaredIds()).map((p) => p.split(':')[0])).toEqual(['toolFilter'])
    expect(childPresetDelegationRowProblems({ ...cleanNewShapeRow(), backgroundMode: 'continuable' }, { id: 'explore', agentPreset: 'omo-explore' }, declaredIds()).map((p) => p.split(':')[0])).toEqual(['backgroundMode'])
    const allThree = childPresetDelegationRowProblems(
      { ...cleanNewShapeRow(), persona: 'x', toolFilter: {}, backgroundMode: 'one-shot' },
      { id: 'explore', agentPreset: 'omo-explore' },
      declaredIds(),
    )
    expect(allThree).toHaveLength(3)
  })

  it('negative: an agentPreset naming an UNDECLARED child preset reddens (absent id)', () => {
    const problems = childPresetDelegationRowProblems(
      { ...cleanNewShapeRow(), agentPreset: 'omo-ghost-seat' },
      { id: 'explore', agentPreset: 'omo-explore' },
      declaredIds(),
    )
    expect(problems.some((p) => p.includes('names NO declared child preset'))).toBe(true)
    expect(problems.some((p) => p.includes('omo-ghost-seat'))).toBe(true)
  })

  it('negative: an empty declared set reddens every reference (the set is data, not a vibe)', () => {
    expect(childPresetDelegationRowProblems(cleanNewShapeRow(), { id: 'explore', agentPreset: 'omo-explore' }, []).some((p) => p.includes('names NO declared child preset'))).toBe(true)
  })

  it('negative: a row WITHOUT agentPreset reddens — it inherits the parent concerto (F1)', () => {
    const row = cleanNewShapeRow()
    delete row.agentPreset
    const problems = childPresetDelegationRowProblems(row, { id: 'explore', agentPreset: 'omo-explore' }, declaredIds())
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('re-opens F1')
  })

  it('reports the banned key AND the bad reference together in one pass', () => {
    const problems = childPresetDelegationRowProblems(
      { ...cleanNewShapeRow(), agentPreset: 'omo-ghost', persona: 'x' },
      { id: 'explore', agentPreset: 'omo-explore' },
      declaredIds(),
    )
    expect(problems.length).toBeGreaterThanOrEqual(3)
  })
})

describe('legacyRowAgentPresetProblem (the LEGACY mirror — 0.2.0 ignores the key silently)', () => {
  it('a legacy row without agentPreset is clean', () => {
    expect(legacyRowAgentPresetProblem({ provider: 'spawn', toolName: 'explore', persona: 'x', backgroundMode: 'continuable' })).toBeUndefined()
  })
  it('a legacy row that grew agentPreset reddens, naming the value', () => {
    const problem = legacyRowAgentPresetProblem({ provider: 'spawn', toolName: 'explore', agentPreset: 'omo-explore' })
    expect(problem).toContain('agentPreset="omo-explore"')
    expect(problem).toContain('silently')
  })
})

describe('shapeCensus (T5-B1 主线程裁定 ④: make the two forms differ in the report)', () => {
  it('the two real renders differ, and the gate reports both numbers', () => {
    const census = censusOf(legacyRows, childRows)
    const summary = shapeCensusSummary(census)
    expect(summary).toContain(`census legacy=${String(census.legacyRowIds.length)}`)
    expect(summary).toContain(`census legacy=${String(census.legacyRowIds.length)} child-preset=${String(census.childPresetRowIds.length)}`)
    expect(census.childPresetRowIds.length).toBeLessThan(census.legacyRowIds.length)
    // The sanctioned delta (F-B2a-1): the list-agents subpath row is legacy-only,
    // and the NEW form must not mount it ANYWHERE — both facts derived, not typed.
    const legacyOnly = census.legacyRowIds.filter((id) => !census.childPresetRowIds.includes(id))
    expect(legacyOnly).toEqual(['tool-subagent-list-agents'])
    expect(census.newFormMountedRowIds).not.toContain('tool-subagent-list-agents')
    expect(summary).toContain('delta=1 [tool-subagent-list-agents]')
  })

  it('the correct pair produces NO census problems (green arm)', () => {
    expect(shapeCensusProblems(censusOf(legacyRows, childRows))).toEqual([])
  })

  it('every roster delegation row appears exactly once in BOTH forms', () => {
    const census = censusOf(legacyRows, childRows)
    for (const ids of [census.legacyRowIds, census.childPresetRowIds]) {
      for (const id of delegationRowIds) {
        expect(ids.filter((entry) => entry === id)).toHaveLength(1)
      }
    }
    expect(delegationRowIds.length).toBeGreaterThan(0)
  })

  it('negative: dropping a delegation row from the new form reddens the census', () => {
    const tampered = withoutRow(childRows, 'tool-subagent-oracle') as Row[]
    const problems = shapeCensusProblems(censusOf(legacyRows, tampered))
    expect(problems.some((p) => p.includes('child-preset') && p.includes('tool-subagent-oracle'))).toBe(true)
  })

  it('negative: dropping a delegation row from the LEGACY form reddens too (both sides have teeth)', () => {
    const problems = shapeCensusProblems(censusOf(withoutRow(legacyRows, 'tool-subagent-atlas') as Row[], childRows))
    expect(problems.some((p) => p.includes('legacy') && p.includes('tool-subagent-atlas'))).toBe(true)
  })

  it('negative: dropping a row the child presets STILL mount reddens as unsanctioned drift', () => {
    // `tool-subagent-control` is mounted by the child preset definitions, so the
    // new-form template may not silently drop it.
    const tampered = withoutRow(childRows, 'tool-subagent-control') as Row[]
    const problems = shapeCensusProblems(censusOf(legacyRows, tampered))
    expect(problems.some((p) => p.includes('tool-subagent-control') && p.includes('unsanctioned census drift'))).toBe(true)
  })

  it('negative: a new-form-only row mounted by nothing reddens (unsanctioned addition)', () => {
    const tampered: Row[] = [...childRows, { id: 'tool-ghost', name: '@deepseek-ai/dsh-tool-ghost' }]
    const problems = shapeCensusProblems(censusOf(legacyRows, tampered))
    expect(problems.some((p) => p.includes('tool-ghost') && p.includes('unsanctioned census addition'))).toBe(true)
  })

  it('negative: a duplicated delegation row reddens (exactly-once is the census)', () => {
    const problems = shapeCensusProblems(censusOf(legacyRows, duplicateRow(childRows, 'tool-subagent-atlas') as Row[]))
    expect(problems.some((p) => p.includes('tool-subagent-atlas') && p.includes('present 2×'))).toBe(true)
  })

  it('the census counts come from the renders — a template edit moves them (no literal)', () => {
    const census = censusOf(legacyRows, childRows)
    expect(census.legacyRowIds.length).toBe(legacyRows.reduce((n: number, row: Row) => n + (Array.isArray(row.config) ? 1 + flattenRowIds(row.config).length : 1), 0))
  })
})

describe('the new-shape definition side + explore specialization (T5-B1)', () => {
  it('every declared child preset carries exactly one persona row', () => {
    for (const def of childDefs) {
      expect(collectRowsByName((def.plugins ?? []) as unknown[], '@deepseek-ai/dsh-persona')).toHaveLength(1)
    }
    expect(childDefs.length).toBe(delegationRowIds.length)
  })

  it('the explore child preset carries the T10 heading (where the new form keeps the bytes)', async () => {
    const roster = await import('../../patches/omo-dsh/omo-agents/src/roster.ts')
    const explore = roster.DELEGATION_ENTRIES.find((entry: { id: string }) => entry.id === 'explore')!
    const def = childDefs.find((d) => d.id === String(explore.presetId))
    expect(def).toBeDefined()
    const personaRow = collectRowsByName((def!.plugins ?? []) as unknown[], '@deepseek-ai/dsh-persona')[0]
    const prefix = (personaRow?.config ?? {}) as Record<string, unknown>
    expect(personaHeadingProblem(prefix.prefix, '# Explore: Read-Only Retrieval Agent')).toBeUndefined()
  })

  it('negative: an empty persona row in the explore child preset reddens the specialization', async () => {
    const roster = await import('../../patches/omo-dsh/omo-agents/src/roster.ts')
    const explore = roster.DELEGATION_ENTRIES.find((entry: { id: string }) => entry.id === 'explore')!
    const def = childDefs.find((d) => d.id === String(explore.presetId))!
    const personaRow = collectRowsByName((def.plugins ?? []) as unknown[], '@deepseek-ai/dsh-persona')[0]
    const tampered: unknown[] = [{ ...personaRow, config: { prefix: '' } }]
    const tamperedPrefix = (collectRowsByName(tampered, '@deepseek-ai/dsh-persona')[0]?.config ?? {}) as Record<string, unknown>
    expect(personaHeadingProblem(tamperedPrefix.prefix, '# Explore: Read-Only Retrieval Agent')).toBeDefined()
  })

  it('the orchestrator child preset delegates to DECLARED ids only', () => {
    const atlas = childDefs.filter((def) => collectRowsByName((def.plugins ?? []) as unknown[], '@deepseek-ai/dsh-tool-subagent').length > 0)
    expect(atlas.length).toBe(1)
    for (const row of collectRowsByName((atlas[0]!.plugins ?? []) as unknown[], '@deepseek-ai/dsh-tool-subagent')) {
      const cfg = (row.config ?? {}) as Record<string, unknown>
      expect(declaredIds()).toContain(String(cfg.agentPreset))
      for (const banned of ['persona', 'toolFilter', 'backgroundMode']) {
        expect(cfg[banned], `${String(row.id)} carries ${banned}`).toBeUndefined()
      }
    }
  })

  it('negative: a tampered atlas child-preset row (absent id + persona back) reddens the contract', () => {
    const atlas = childDefs.find((def) => collectRowsByName((def.plugins ?? []) as unknown[], '@deepseek-ai/dsh-tool-subagent').length > 0)!
    const row = collectRowsByName((atlas.plugins ?? []) as unknown[], '@deepseek-ai/dsh-tool-subagent')[0]
    const cfg = { ...(row.config as Record<string, unknown>), agentPreset: 'omo-nowhere', persona: 'x' }
    const problems = childPresetDelegationRowProblems(cfg, { id: 'explore', agentPreset: 'omo-explore' }, declaredIds())
    expect(problems.some((p) => p.includes('names NO declared child preset'))).toBe(true)
    expect(problems.some((p) => p.includes('persona'))).toBe(true)
  })
})

describe('the gate really renders both forms (sanity: the inputs are the shipped bytes)', () => {
  it('the legacy render still carries the removed-key trio', () => {
    const row = collectRowsByName(legacyRows, '@deepseek-ai/dsh-tool-subagent').find((r) => r.id === 'tool-subagent-explore')!
    const cfg = row.config as Record<string, unknown>
    expect(typeof cfg.persona).toBe('string')
    expect(cfg.backgroundMode).toBe('continuable')
    expect(cfg.agentPreset).toBeUndefined()
  })

  it('the new render carries agentPreset and none of the trio, on EVERY delegation row', () => {
    const rows = collectRowsByName(childRows, '@deepseek-ai/dsh-tool-subagent')
    expect(rows.length).toBe(delegationRowIds.length)
    for (const row of rows) {
      const cfg = row.config as Record<string, unknown>
      expect(typeof cfg.agentPreset).toBe('string')
      expect(declaredIds()).toContain(String(cfg.agentPreset))
      for (const banned of ['persona', 'toolFilter', 'backgroundMode']) {
        expect(cfg[banned], `${String(row.id)} carries ${banned}`).toBeUndefined()
      }
    }
  })

  it('negative (DoD 负例 1, rendered-text arm): persona back on a new-form row reddens', () => {
    const rows = collectRowsByName(childRows, '@deepseek-ai/dsh-tool-subagent')
    const tampered = { ...(rows[0]!.config as Record<string, unknown>), persona: '# Explore: Read-Only Retrieval Agent' }
    const problems = childPresetDelegationRowProblems(tampered, { id: 'explore', agentPreset: 'omo-explore' }, declaredIds())
    expect(problems.length).toBeGreaterThan(0)
  })

  it('the repo template dir is the one the doctor renders from (no second tree)', () => {
    expect(existsSync(join(REPO_ROOT, 'patches', 'omo-dsh', 'omo-agents', 'concerto', 'agent.cordis.child-preset.yml'))).toBe(true)
  })
})

// ── T5-B1 FIX ROUND (tester TB1-D01 / TB1-D02) ──────────────────────────────
//
// D01: `OMO_RUNTIME_SHAPE=auto` made the pass line print `source=explicit:OMO_
// RUNTIME_SHAPE` while the gate honoured its loud default — the label said the
// opposite of the behaviour. `runtimeShapeSource` now owns the wording in the
// SAME token discipline as `staticRuntimeShape`, and the tests below read the
// TEXT off real gate runs (absent / child-preset / auto), so a flipped ternary
// reddens and not just a flipped constant.
//
// D02: the census rendered the OTHER form through the FOUR-parameter
// `renderConcertoComposition`, a call site the 5-slot guard in
// runtime-shape.test.ts never looked at. A shape sliding out of `opts` into
// slot 4 (`inputs`, which has no shape key) rendered legacy on BOTH sides: the
// gate then printed `census legacy=32 child-preset=32 delta=0` and stayed GREEN
// (tester attack A4/A4b). Two nets now: the census call is the SAME five-slot
// `syncConcertoPreset` as the primary render (so the slot guard covers both
// call sites and the census reads back materialized bytes on both sides), and
// every census number the gate prints is cross-checked against THIS file's own
// two renders in every shape mode — a swallowed shape moves one side.
const GATE_SCRIPT = join(REPO_ROOT, 'scripts', 'doctor-lite.mjs')

/** Run gate 4 for real (no boot: the doctor is a static script) and return the
 *  `subagent-config` PASS line — the text the fix round is about. Throws on a
 *  non-zero exit, so a red gate is a loud test failure, never a silent one. */
function runGate(env: Record<string, string>): string {
  // B2FIX-A: the map argument is the FULL shape statement for THIS run.
  // Plain `...process.env` inheritance let the rc.2 leg's exported
  // OMO_RUNTIME_SHAPE=child-preset leak into the `runGate({})` 'absent'
  // case, so the gate printed its explicit child-preset label where this
  // test pins the honest default label. Deleting the token when the caller
  // does not name it makes 'absent' mean ABSENT on every leg — nothing is
  // relaxed: the gate still prints whatever it really decided from the env
  // it was given, and the explicit/auto runs pass their token through.
  const childEnv: Record<string, string | undefined> = { ...process.env, ...env }
  if (!('OMO_RUNTIME_SHAPE' in env)) delete childEnv.OMO_RUNTIME_SHAPE
  const out = execFileSync(process.execPath, [GATE_SCRIPT, '--json'], {
    cwd: REPO_ROOT,
    env: childEnv as NodeJS.ProcessEnv,
    encoding: 'utf8',
    timeout: 120_000,
    maxBuffer: 32 * 1024 * 1024,
  })
  const parsed = JSON.parse(out) as { checks: Array<{ name: string; status: string; message: string }> }
  const gate = parsed.checks.find((c) => c.name === 'subagent-config')
  if (gate === undefined) throw new Error('gate 4 (subagent-config) is missing from the doctor report')
  expect(gate.status, `gate 4 failed: ${gate.message}`).toBe('pass')
  return gate.message
}

describe('runtimeShapeSource (TB1-D01: the label states what the gate did)', () => {
  it('only the two real tokens are explicit; auto/garbage/empty/unset are the loud default', () => {
    for (const token of ['legacy', 'child-preset']) {
      expect(runtimeShapeSource({ OMO_RUNTIME_SHAPE: token })).toBe('explicit:OMO_RUNTIME_SHAPE')
    }
    // 'auto' is the value that used to lie: NOT explicit, named, and honest.
    const auto = runtimeShapeSource({ OMO_RUNTIME_SHAPE: 'auto' })
    expect(auto).toContain('default-legacy')
    expect(auto).not.toContain('explicit')
    expect(auto).toContain('"auto"')
    for (const raw of ['', 'AUTO', 'CHILD-PRESET', 'preset', 'child-preset ', 'legacy ']) {
      const label = runtimeShapeSource({ OMO_RUNTIME_SHAPE: raw })
      expect(label, `${JSON.stringify(raw)} is not a shape token`).toContain('default-legacy')
      expect(label).not.toContain('explicit')
    }
    expect(runtimeShapeSource({})).toBe('default-legacy')
  })

  it('agrees with staticRuntimeShape and the runtime resolver on every value', () => {
    // One vocabulary, one verdict per value (裁定 ①): an explicit label only
    // ever rides its own shape; every other value answers 'legacy'.
    for (const raw of [undefined, 'legacy', 'child-preset', 'auto', '', 'garbage', 'CHILD-PRESET']) {
      const env = raw === undefined ? {} : { OMO_RUNTIME_SHAPE: raw }
      const explicit = runtimeShapeSource(env) === 'explicit:OMO_RUNTIME_SHAPE'
      expect(explicit, `${String(raw)}: label and decision must agree`).toBe(staticRuntimeShape(env) === raw)
      expect(staticRuntimeShape(env)).toBe(explicit ? raw : 'legacy')
      expect(resolveExplicitRuntimeShape({}, env)).toBe(explicit ? raw : undefined)
    }
  })

  it('the three real gate runs print the three honest labels (text with teeth)', { timeout: 90_000 }, () => {
    const absent = runGate({})
    expect(absent).toMatch(/shape=legacy \(source=default-legacy\)/)
    expect(absent).not.toContain('source=explicit')
    const child = runGate({ OMO_RUNTIME_SHAPE: 'child-preset' })
    expect(child).toContain('shape=child-preset (source=explicit:OMO_RUNTIME_SHAPE)')
    const auto = runGate({ OMO_RUNTIME_SHAPE: 'auto' })
    expect(auto, 'auto is NOT explicit — the gate answered with its loud default')
      .toContain('shape=legacy (source=default-legacy:OMO_RUNTIME_SHAPE="auto" is not a shape token)')
    expect(auto).not.toContain('source=explicit')
  })
})

describe('the census call site rides the FIFTH slot too (TB1-D02: no silent legacy)', () => {
  const GATE_SRC = readFileSync(GATE_SCRIPT, 'utf8')

  /** A five-parameter `syncConcertoPreset` call, slots pinned verbatim. */
  const FIVE_SLOT = /syncConcertoPreset\([A-Za-z_$][\w$]*, undefined, undefined, \{\}, \{ shape: [A-Za-z_$.]+ \}\)/g
  /** The slot-4 misuse that used to be invisible to the guard. */
  const SHAPE_IN_SLOT_4 = /, undefined, undefined, \{ shape:/

  it('gate 4 renders BOTH forms through the five-slot outlet (2 calls, 0 slot-4)', () => {
    expect(GATE_SRC.match(FIVE_SLOT) ?? []).toHaveLength(2)
    expect(GATE_SRC).not.toMatch(SHAPE_IN_SLOT_4)
    // No shape ever reaches the four-parameter outlet from this script again:
    // `renderConcertoComposition` has no caller here, so there is no fourth
    // slot left for a shape to regress into.
    expect(GATE_SRC).not.toMatch(/renderConcertoComposition\([^)]*\{[^}]*shape:/)
    // The second render needs its own target dir AND its own cleanup.
    expect(GATE_SRC).toContain("mkdtempSync(join(tmpdir(), 'omo-doctor-lite-concerto-other-'))")
    expect(GATE_SRC).toContain('rmSync(tempOther, { recursive: true, force: true })')
  })

  it('the guard is not vacuous: the shipped four-slot call matched nothing it had to match', () => {
    // The text that shipped at `:876` in the frozen tree. The old guard in
    // runtime-shape.test.ts greps `syncConcertoPreset`, so it passed while
    // carrying a shape that lands in `inputs` — the reason these slot counts
    // and the slot-4 rejection exist.
    const oldCall = 'concerto.renderConcertoComposition(concerto.CONCERTO_TEMPLATE_DIR, undefined, {}, { shape: otherShape })'
    expect(oldCall.match(FIVE_SLOT) ?? []).toHaveLength(0)
    expect(oldCall).toMatch(/renderConcertoComposition\([^)]*\{[^}]*shape:/)
    const slot4Call = 'concerto.syncConcertoPreset(tempOther, undefined, undefined, { shape: otherShape })'
    expect(slot4Call.match(FIVE_SLOT) ?? []).toHaveLength(0)
    expect(slot4Call).toMatch(SHAPE_IN_SLOT_4)
    const currentCall = 'concerto.syncConcertoPreset(tempOther, undefined, undefined, {}, { shape: otherShape })'
    expect(currentCall.match(FIVE_SLOT) ?? []).toHaveLength(1)
    expect(currentCall).not.toMatch(SHAPE_IN_SLOT_4)
  })

  it('cross-assertion: every census number the gate prints is THIS file\'s own render, in every shape mode', { timeout: 90_000 }, () => {
    // Derived, never hand-copied: `legacyRows` / `childRows` are THIS file's
    // two renders from beforeAll. If gate 4's census render swallows the shape
    // or hardcodes `otherShape`, one side of its printed pair moves (32/32)
    // and these equalities redden — the A4/A4b false green cannot survive.
    const ownLegacy = flattenRowIds(legacyRows)
    const ownChild = flattenRowIds(childRows)
    const legacyOnly = ownLegacy.filter((id) => !ownChild.includes(id))
    expect(legacyOnly.length, 'the two forms DO differ (a census with no delta proves nothing)').toBeGreaterThan(0)
    for (const mode of [undefined, 'child-preset', 'auto']) {
      const msg = runGate(mode === undefined ? {} : { OMO_RUNTIME_SHAPE: mode })
      const printed = msg.match(/census legacy=(\d+) child-preset=(\d+) delta=(\d+)(?: \[([^\]]*)\])? delegationRows=(\d+)/)
      expect(printed, `gate printed no census summary under ${String(mode)}`).not.toBeNull()
      const [, legacyCount, childCount, deltaCount, deltaList, delegationCount] = printed as unknown as Array<string | undefined>
      expect(Number(legacyCount), `legacy rows under ${String(mode)}`).toBe(ownLegacy.length)
      expect(Number(childCount), `child-preset rows under ${String(mode)} — a swallowed shape prints ${ownLegacy.length} here`).toBe(ownChild.length)
      expect(Number(deltaCount), `delta under ${String(mode)}`).toBe(legacyOnly.length)
      expect(deltaList ?? '', `the named delta under ${String(mode)}`).toBe(legacyOnly.join(', '))
      expect(Number(delegationCount), `delegation rows under ${String(mode)}`).toBe(delegationRowIds.length)
    }
  })
})
