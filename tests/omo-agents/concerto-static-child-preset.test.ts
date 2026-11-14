// T5-B2 — gate 6 reads the COMPOSED tree, not a row's self-description
// (phase6.5-plan.md §4.3 F1 加固 / phase6.5-tasks.md T5 完成判定).
//
// WHAT THIS SUITE PROVES. `scripts/verify-concerto-static.mjs` now exposes the
// derivation it runs under OMO_RUNTIME_SHAPE=child-preset as pure exported
// functions, and this suite calls THEM — so the gate's judgement and the test's
// judgement are the same code, and the negatives below prove the gate has teeth
// without booting anything. Inputs per the plan's three layers:
//   composition tree = `buildChildPresetDefinitions()` (roster-projected),
//   Host global layer = `HOST_GLOBAL_TOOL_NAMES` (REGISTERED fixed list; the
//     runtime authority is the T5-B3 real-boot tool dump — see the gate's note),
//   restriction layer = `restrictionFor()` (roster metadata).
// NO visible set in this file is hand-written: expectations come from the class
// table (`CLASS_TOOL_FS_CONFIG`), the roster's own `allowTools`, and
// `DELEGATION_TOOL_NAMES`.
//
// THE TWO DoD NEGATIVES (task T5 完成判定, gate-6 side — B1 covered doctor-lite):
//   ① 新形 persona 加回委派行 → red  (both on a tampered definition AND on a
//      /tmp copy of the REAL template with one line re-added),
//   ② 子 preset 委派工具行加回 → red (a delegation row re-attached to a
//      read-only child, seen through BOTH the structural guard and the derived
//      visible set).
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { loadGateStaticFace, type GateStaticFace } from './gate-static-face'
import {
  DELEGATION_ENTRIES,
  DELEGATION_TOOL_NAMES,
  RC2_DENY_TOOL_NAMES,
  restrictionFor,
} from '../../patches/omo-dsh/omo-agents/src/roster'
import { CONCERTO_CHILD_PRESET_TEMPLATE_FILE } from '../../patches/omo-dsh/omo-agents/src/concerto-preset'
import {
  CLASS_TOOL_FS_CONFIG,
  buildChildPresetDefinitions,
} from '../../patches/omo-dsh/omo-agents/src/child-presets'
import { loadYamlDialect } from '../../scripts/doctor-lite.mjs'

const REPO_ROOT = new URL('../../', import.meta.url).pathname

/** Roster seats carrying their own restriction metadata, as the gate builds them. */
function seats() {
  return DELEGATION_ENTRIES.map((entry) => ({ ...entry, restriction: restrictionFor(entry) ?? null }))
}

const TABLES = { classTable: CLASS_TOOL_FS_CONFIG, rc2Deny: RC2_DENY_TOOL_NAMES, delegationNames: DELEGATION_TOOL_NAMES }

/** The gate under test — the SAME functions c31 runs under OMO_RUNTIME_SHAPE=child-preset. */
let gate: GateStaticFace

beforeAll(async () => {
  gate = await loadGateStaticFace()
})

/** Deep-cloned definitions, safe to tamper. */
function cloneDefs() {
  return JSON.parse(JSON.stringify(buildChildPresetDefinitions({}))) as any[]
}

describe('c31 · the derived visible face of every seat (positive, gate 6 new shape)', () => {
  it('the composition tree alone gives read-only/worker seats NO delegation and NO denied mutation tool', () => {
    const problems = gate.childSeatFaceProblems(buildChildPresetDefinitions({}), seats(), TABLES)
    expect(problems, problems.join(' | ')).toEqual([])
    // Teeth of the statement itself: the same seats must really SEE something,
    // otherwise "nothing is visible" would be trivially true.
    const explore = gate.deriveVisibleToolFace(
      buildChildPresetDefinitions({}).find((d) => d.id === 'omo-explore'), restrictionFor(DELEGATION_ENTRIES.find((e) => e.id === 'explore')!) ?? null)
    expect(explore.visible).toContain('read')
    expect(explore.visible).not.toContain('write')
    for (const name of DELEGATION_TOOL_NAMES) expect(explore.visible).not.toContain(name)
  })

  it('the orchestrator is the only seat whose derived face carries all delegation tools', () => {
    const defs = buildChildPresetDefinitions({})
    for (const entry of DELEGATION_ENTRIES) {
      const face = gate.deriveVisibleToolFace(defs.find((d) => d.id === entry.presetId), restrictionFor(entry) ?? null)
      const present = DELEGATION_TOOL_NAMES.filter((n) => face.visible.includes(n))
      if (entry.class === 'orchestrator') {
        expect(present, 'atlas keeps the full delegation face').toEqual([...DELEGATION_TOOL_NAMES])
      } else {
        expect(present, `${entry.id} must not see a single delegation tool`).toEqual([])
      }
    }
  })

  it('multimodal-looker sees EXACTLY read + read_image — the Host global working_directory included', () => {
    const looker = DELEGATION_ENTRIES.find((e) => e.class === 'allowlist')!
    const face = gate.deriveVisibleToolFace(
      buildChildPresetDefinitions({}).find((d) => d.id === looker.presetId), restrictionFor(looker) ?? null)
    expect(face.visible).toEqual([...looker.allowTools!].sort())
    // Not vacuous: without the allow closure the Host-global layer leaks into it.
    const open = gate.deriveVisibleToolFace(buildChildPresetDefinitions({}).find((d) => d.id === looker.presetId), null)
    expect(open.visible).toContain('working_directory')
    expect(face.visible).not.toContain('working_directory')
  })

  it('both extra layers are live inputs (non-vacuous): globals NOT shadowed survive, withheld allow leaks', () => {
    const atlas = DELEGATION_ENTRIES.find((e) => e.class === 'orchestrator')!
    const def = buildChildPresetDefinitions({}).find((d) => d.id === atlas.presetId)!
    const face = gate.deriveVisibleToolFace(def, null)
    // working_directory has no row of its own in any child ⇒ it survives, and
    // it is the ONLY default rc.2 leak (N-T1) — the fixed list keeps it named.
    expect(face.globalsInScope).toContain('working_directory')
    // apply_patch is shadowed by the child's OWN tool-fs row (applyPatch:false):
    // same-package row replaces the Host-global copy (plan §4.3 H-3).
    expect(face.visible).not.toContain('apply_patch')
    expect(gate.HOST_GLOBAL_SOURCE_PACKAGE.apply_patch).toBe('@deepseek-ai/dsh-tool-fs')
    // The read-only deny still names it — defence in depth, plan §4.3 rc.2 第二道防线.
    const explore = DELEGATION_ENTRIES.find((e) => e.id === 'explore')!
    expect(restrictionFor(explore)?.deny ?? []).toContain('apply_patch')
  })
})

describe('T5-B2 negative ① — persona re-added to a NEW-shape delegation row is RED', () => {
  it('a re-added persona on the atlas delegation row trips the structural guard', () => {
    const defs = cloneDefs()
    const atlas = defs.find((d) => d.id === 'omo-atlas')
    const group = atlas.plugins.find((row: any) => row.id === 'delegation')
    const target = group.config.find((row: any) => row.config?.toolName === 'explore')
    target.config.persona = '{{OMO_EXPLORE_PERSONA}}'
    const problems = gate.newShapeCompositionProblems(defs, seats())
    expect(problems.join(' | ')).toMatch(/persona/)
    // And the exported template-level guard agrees on the same row.
    expect(gate.newShapeAgentPresetProblems([target], 'child-preset').join(' | ')).toMatch(/banned new-shape key persona/)
    // Anti-regression of the guard's own shape dispatch: legacy input stays green.
    expect(gate.newShapeAgentPresetProblems([target], 'legacy')).toEqual([])
  })

  it('the REAL template, tampered in a /tmp copy, is RED through the loader dialect', async () => {
    const templatePath = join(REPO_ROOT, 'patches', 'omo-dsh', 'omo-agents', 'concerto', CONCERTO_CHILD_PRESET_TEMPLATE_FILE)
    const text = readFileSync(templatePath, 'utf8')
    const dir = mkdtempSync(join(tmpdir(), 'omo-t5b2-neg1-'))
    try {
      // Baseline: the untouched copy parses and the guard is green (the arm has
      // a green reference point, so the red below is the edit's doing).
      const cleanFile = join(dir, 'clean.yml')
      writeFileSync(cleanFile, text, 'utf8')
      expect(gate.newShapeAgentPresetProblems(await loadYamlDialect(cleanFile), 'child-preset')).toEqual([])
      // Tamper: re-add ONE persona key to ONE delegation row.
      const tampered = text.replace(
        /(id:\s*tool-subagent-explore[\s\S]{0,400}?config:\n)(\s+provider:)/,
        '$1        persona: __OMO_EXPLORE_PERSONA__\n$2',
      )
      expect(tampered, 'the tamper did not land — the template shape moved').not.toBe(text)
      const tamperedFile = join(dir, 'tampered.yml')
      writeFileSync(tamperedFile, tampered, 'utf8')
      const problems = gate.newShapeAgentPresetProblems(await loadYamlDialect(tamperedFile), 'child-preset')
      expect(problems.join(' | ')).toMatch(/tool-subagent-explore/)
      expect(problems.join(' | ')).toMatch(/persona/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('T5-B2 negative ② — a delegation row re-added to a CHILD preset is RED', () => {
  it('read-only child with a delegation row: structural guard RED, derived face RED once the deny is not there to cover it', () => {
    const defs = cloneDefs()
    const explore = defs.find((d) => d.id === 'omo-explore')
    const atlas = buildChildPresetDefinitions({}).find((d) => d.id === 'omo-atlas')!
    const atlasGroup = atlas.plugins.find((row: any) => row.id === 'delegation') as { config: any[] }
    // Re-attach ONE delegation row (pointing at another child) to a read-only seat.
    const reAdded = JSON.parse(JSON.stringify(atlasGroup.config.find((r: any) => r.config?.toolName === 'librarian')))
    explore.plugins.push(reAdded)
    const seatList = seats()
    const exploreSeat = seatList.filter((s) => s.id === 'explore')
    const structural = gate.newShapeCompositionProblems(defs, seatList)
    expect(structural.join(' | ')).toMatch(/read-only child mounts delegation row/)
    // The deny layer is the SECOND line: with the roster restriction still in
    // place the row is authored but the name stays invisible — asserted here so
    // the recorded finding is exact, not implied.
    const stillClosed = gate.childSeatFaceProblems(defs, exploreSeat, TABLES)
    expect(stillClosed.filter((p) => /VISIBLE/.test(p))).toEqual([])
    // The F1 bypass the guard exists for: the row comes back WITH the preset
    // inheriting its parent's unrestricted face (no own restriction) → RED, and
    // the provenance names the row that mounted it (a FAIL must be locatable).
    const bypassed = gate.childSeatFaceProblems(defs, exploreSeat.map((s) => ({ ...s, restriction: null })), TABLES)
    expect(bypassed.join(' | ')).toMatch(/delegation tool\(s\) VISIBLE librarian/)
    expect(bypassed.join(' | ')).toMatch(/mounted by row\(s\) tool-subagent-librarian/)
  })

  it('a dropped restriction layer on the allowlist seat leaks the Host global face (red)', () => {
    const looker = seats().find((s) => s.class === 'allowlist')!
    const tampered = [{ ...looker, restriction: null }]
    const problems = gate.childSeatFaceProblems(buildChildPresetDefinitions({}), tampered, TABLES)
    expect(problems.join(' | ')).toMatch(/working_directory/)
  })

  it('a child WITHOUT its own tool-fs row is STRUCTURALLY red; the derived face only leaks when both layers go', () => {
    const defs = cloneDefs()
    const explore = defs.find((d) => d.id === 'omo-explore')
    explore.plugins = explore.plugins.filter((row: any) => row.name !== '@deepseek-ai/dsh-tool-fs')
    expect(gate.newShapeCompositionProblems(defs, seats()).join(' | ')).toMatch(/not shadowed/)
    const exploreEntry = DELEGATION_ENTRIES.find((e) => e.id === 'explore')!
    // Deny alone still closes `apply_patch` (RC2_DENY names it) — recorded exactly
    // so, because it is why the plan asks for BOTH the row knob and the deny.
    const closed = gate.deriveVisibleToolFace(explore, restrictionFor(exploreEntry) ?? null, false)
    expect(closed.visible).not.toContain('apply_patch')
    expect(closed.globalsInScope).toContain('apply_patch')
    // Lose the restriction too (the F1 bypass) and the Host global mutation tool returns.
    const leaked = gate.deriveVisibleToolFace(explore, null, false)
    expect(leaked.visible).toContain('apply_patch')
  })

  it('an unledgerved tool package is LOUD, never silently empty (ledger teeth)', () => {
    const rows = [{ id: 'tool-mystery', name: '@deepseek-ai/dsh-tool-mystery' }]
    const collected = gate.collectScopedToolNames(rows, 'probe', true)
    expect(collected.names.size).toBe(0)
    expect(collected.problems.join(' | ')).toMatch(/NOT in the gate's tool-name ledger/)
  })

  it('a tool-fs row with an implicit MUTATION knob is RED on the new-shape face (F-10)', () => {
    const rows = [{ id: 'tool-fs', name: '@deepseek-ai/dsh-tool-fs', config: { read: true } }]
    expect(gate.collectScopedToolNames(rows, 'new-shape probe', true).problems.join(' | '))
      .toMatch(/knob\(s\) write, edit, applyPatch not explicit/)    // A READ knob may stay implicit (worker/orchestrator omit `readImage`): it
    // is not the F1 boundary.
    const readOnlyRow = [{ id: 'tool-fs', name: '@deepseek-ai/dsh-tool-fs', config: { read: true, write: false, edit: false, applyPatch: false } }]
    expect(gate.collectScopedToolNames(readOnlyRow, 'read-only row', true).problems).toEqual([])
    // The LEGACY face tolerates the bare row: 0.2.0 wrote no knobs at all.
    const legacy = gate.collectScopedToolNames(rows, 'legacy probe', false)
    expect(legacy.problems).toEqual([])
    expect([...legacy.names].sort()).toEqual(['edit', 'read', 'read_image', 'write'])
  })
})

describe('T5-B2 registration — the Host global fixed list and the record census', () => {
  it('the fixed list names every rc.2 global the plan requires, and says who owns each', () => {
    // plan §4.3 F1 加固 + T5 完成判定: the new-shape inventory must include
    // send_message / list_agents / wait_agent and the base-hidden interrupt_agent.
    for (const name of ['send_message', 'list_agents', 'wait_agent', 'interrupt_agent', 'working_directory', 'apply_patch']) {
      expect(gate.HOST_GLOBAL_TOOL_NAMES).toContain(name)
      expect(gate.HOST_GLOBAL_SOURCE_PACKAGE[name], `${name} has no owning package registered`).toBeTruthy()
    }
    // The boundary is stated, not hidden: this list is static, runtime is B3.
    expect(gate.HOST_GLOBAL_TOOL_NAMES_NOTE).toMatch('T5-B3')
    expect(Object.keys(gate.FS_KNOB_TO_TOOL)).toContain('applyPatch')
  })

  it('the new-shape family is six enumerable records with unique ids', () => {
    const ids = gate.C31_ASSERTIONS.map(([id]) => id)
    expect(ids).toHaveLength(6)
    expect(new Set(ids).size).toBe(6)
    for (const [, name] of gate.C31_ASSERTIONS) expect(name.length).toBeGreaterThan(20)
  })
})

// T5B2-O02 — the shape label of the F1 guard is a fail-loud DISPATCH, not a
// silent filter. Before this fix `shape !== 'child-preset' → []` let ANY label
// (a typo, 'CHILD-PRESET', 'auto') switch the guard off and report green over
// F1-bad input (tester ATTACK3: unknown shape → guard OFF, 0 problems). Now:
// the three states are {omitted → legacy}, {'legacy' → legacy}, {'child-preset'
// → guard runs}, and every other label THROWS. The input below is F1-bad on
// purpose (delegation row, no agentPreset, banned key) so each arm bites on
// something real — a `[]` from it under 'legacy' is the sanctioned 0.2.0
// green-by-shape, a `[]` under a junk label would be the false green.
describe('T5-B2-O02 — shape dispatch is fail-loud (three states, no silent guard-off)', () => {
  /** One F1-bad NEW-shape delegation row: no agentPreset + the banned key. */
  const f1BadRows = () => [{
    id: 'tool-subagent-explore',
    name: '@deepseek-ai/dsh-tool-subagent',
    config: { toolName: 'explore', persona: '{{OMO_EXPLORE_PERSONA}}' },
  }]

  it('garbage shape labels THROW instead of switching the guard off', () => {
    const junk = ['CHILD-PRESET', 'Child-Preset', 'child_preset', 'childpreset', 'auto', 'legacy-shape', '', ' legacy', 'child-preset ', 0, 1, {}, [], true, false, NaN, Symbol.for('child-preset')]
    for (const shape of junk) {
      // The label is junk but the input is F1-bad: pre-fix this call returned
      // `[]` (guard silently off). It must throw — never a silent green.
      expect(() => gate.newShapeAgentPresetProblems(f1BadRows(), shape as any),
        `shape=${String(shape)} must throw, not return a silent []`).toThrow(/unknown shape label/)
    }
  })

  it('omitted (undefined) shape keeps the 0.2.0 default: the LEGACY face, green by shape', () => {
    // Undefined dispatches to 'legacy' — no throw, no guard, the 0.2.0 status
    // quo until T12b; the SAME rows under 'child-preset' below bite, so the
    // green here is shape-sanctioned, not vacuous.
    expect(gate.newShapeAgentPresetProblems(f1BadRows())).toEqual([])
    expect(gate.newShapeAgentPresetProblems(f1BadRows(), undefined as any)).toEqual([])
    expect(gate.newShapeAgentPresetProblems(f1BadRows(), 'legacy')).toEqual([])
  })

  it("'child-preset' runs the c31-family guard — the same rows come back RED", () => {
    const problems = gate.newShapeAgentPresetProblems(f1BadRows(), 'child-preset')
    expect(problems.join(' | ')).toMatch(/agentPreset is ABSENT/)
    expect(problems.join(' | ')).toMatch(/banned new-shape key persona/)
    // And a clean new-shape row stays green under the same label — the RED
    // above is the row's doing, not the label arm being unconditionally hot.
    const clean = [{ id: 'tool-subagent-explore', name: '@deepseek-ai/dsh-tool-subagent', config: { toolName: 'explore', agentPreset: 'omo-explore' } }]
    expect(gate.newShapeAgentPresetProblems(clean, 'child-preset')).toEqual([])
  })
})
