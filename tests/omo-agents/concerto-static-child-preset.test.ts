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
// P7-T3 added a second family: the c24 child-lift write-face accounting
// (`gate.c24ChildLiftWriteFace` + its two hoisted source readers) — synthetic
// bodies here prove the F-1 count arm has teeth, and the live pin re-reads the
// real drive.mjs fixture through the same function.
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

  it('no default any more: an omitted shape THROWS; only an explicit legacy label is shape-sanctioned', () => {
    // CL-05 (T12b-B1d single form): the implicit 0.2.0 default was removed, so an
    // omitted argument is an unknown label and must throw — never a silent [].
    expect(() => gate.newShapeAgentPresetProblems(f1BadRows(), undefined as any),
      'omitted shape must throw, not inherit a default').toThrow(/unknown shape label/)
    // CL-06: the SAME rows stay green ONLY under the explicit historical label,
    // and go RED under the live label — the negative is a fixture, not a runtime arm.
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

// ── P7-T3 — c24's child-lift write-face count arm (p65t12b/del-r2 F-1) ─────
//
// THE GAP THIS CLOSES. The review measured mutation A′: a legal child-lift plus a
// SECOND, undeclared child-face `writeFileSync` stayed 44/44 GREEN — c24's
// recognition arm matched the exact worker-lift spelling and therefore waved the
// ride-along write through, while its banner claimed reconciliation "in both
// directions". The counting criterion now lives in the gate as the exported pure
// function `c24ChildLiftWriteFace`, so the negatives below exercise the SAME code
// c24 runs (no e2e scenario is booted or touched).
describe('P7-T3 · c24 child-lift write-face accounting (F-1 reversal)', () => {
  /** A body in the recognised child-lift shape; `extra` rides along after the lift. */
  const liftBody = (extra = '') => `
  const childPresetsCopy = join(pluginCopyDir(sandbox), 'src', 'child-presets.ts')
  const tsText = readFileSync(childPresetsCopy, 'utf8')
  const tsAnchor = "    toolFsRow(entry.class),"
  if (tsText.split(tsAnchor).length - 1 !== 1) {
    throw new Error('the sandbox copy must carry the anchor exactly once')
  }
  writeFileSync(childPresetsCopy, tsText.replace(tsAnchor,
    "    toolFsRow(entry.id === 'prometheus' ? 'worker' : entry.class),"))
${extra}
  return [{ row: PROMETHEUS_ROW_ID, key: 'toolFilter.deny', after: null }]
`

  it('POSITIVE — the recognised lift shape yields exactly one reconcilable write', () => {
    const face = gate.c24ChildLiftWriteFace(liftBody(), 'enablePrometheusWriteTools')
    expect(face.problems, face.problems.join(' | ')).toEqual([])
    expect(face.writeSyncCount).toBe(1)
    expect(face.writes).toEqual([{ key: 'toolFilter.deny', after: null }])
  })

  it('NEGATIVE ① — a second `writeFileSync` riding the recognised lift is RED by count', () => {
    const body = liftBody("  writeFileSync(childPresetsCopy, tsText.replace('applyPatch: false', 'applyPatch: true'))")
    const face = gate.c24ChildLiftWriteFace(body, 'enablePrometheusWriteTools')
    // The review's mutation A′, verbatim in shape: 2 writes, only the pair is
    // reconcilable — so it must fail LOUD, naming the count, not ride the lift.
    expect(face.writeSyncCount).toBe(2)
    expect(face.problems.join(' | ')).toMatch(/2 `writeFileSync\(` call\(s\)/)
    expect(face.problems.join(' | ')).toMatch(/1 further write\(s\) in that body ride the recognised pair undeclared/)
    // Still exactly ONE recognised write for the reconciliation arm — the count arm
    // reports, it does not invent a second reconcilable write.
    expect(face.writes).toEqual([{ key: 'toolFilter.deny', after: null }])
  })

  it('NEGATIVE ② — a toolFsRow lift re-pointed off the recognised spelling is RED', () => {
    for (const tampered of [
      // worker → builder (a different knob face, same shape otherwise)
      liftBody().replace("'prometheus' ? 'worker' : entry.class", "'prometheus' ? 'builder' : entry.class"),
      // the anchor itself moved off `entry.class`
      liftBody().replace('toolFsRow(entry.class),', 'toolFsRow(entry.role),'),
    ]) {
      const face = gate.c24ChildLiftWriteFace(tampered, 'enablePrometheusWriteTools')
      expect(face.problems.join(' | ')).toMatch(/without the exact recognised worker-lift spelling/)
      expect(face.writes).toEqual([])
    }
  })

  it('NEGATIVE ③ — a comment-disguised write is neither counted nor faked as red', () => {
    // Same write, commented out (line and block form): the accounting runs over
    // DE-COMMENTED text, so a comment is never a write…
    for (const disguised of [
      "  // writeFileSync(childPresetsCopy, tsText.replace('applyPatch: false', 'applyPatch: true'))",
      "  /* writeFileSync(childPresetsCopy, tsText.replace('applyPatch: false', 'applyPatch: true')) */",
    ]) {
      const face = gate.c24ChildLiftWriteFace(liftBody(disguised), 'enablePrometheusWriteTools')
      expect(face.writeSyncCount, 'a commented write must not count as a write').toBe(1)
      expect(face.problems, face.problems.join(' | ')).toEqual([])
      // …and un-commenting that very line reddens it — the green above is the
      // comment's doing, not an arm that is off.
      const real = gate.c24ChildLiftWriteFace(liftBody(disguised.replace(/^\s*(?:\/\/|\/\*|\*\/)\s*/g, '')), 'x')
      expect(real.writeSyncCount).toBe(2)
      expect(real.problems.join(' | ')).toMatch(/2 `writeFileSync\(` call\(s\)/)
    }
  })

  it('NEGATIVE ④ — a lift that lost its write is RED, and an unrelated body stays quiet', () => {
    // The lift is spelled, the write is gone → unrecognized child-face shape, loud.
    const noWrite = liftBody().replace(/\n\s*writeFileSync\(childPresetsCopy, tsText\.replace\(tsAnchor,\n\s*"    toolFsRow\(entry\.id === 'prometheus' \? 'worker' : entry\.class\),"\)/, '')
    expect(noWrite).not.toContain('writeFileSync')
    const face = gate.c24ChildLiftWriteFace(noWrite, 'enablePrometheusWriteTools')
    expect(face.writeSyncCount).toBe(0)
    expect(face.problems.join(' | ')).toMatch(/without the exact recognised worker-lift spelling/)
    // Non-vacuous in the other direction: a fixture that never touches the child
    // face is not judged by this arm at all (it is judged by the splice/lines arms).
    const elsewhere = gate.c24ChildLiftWriteFace("  lines[3] = '        maxDepth: 2'\n  return [{ row: R, key: 'maxDepth', after: '2' }]", 'other-fixture')
    expect(elsewhere.problems).toEqual([])
    expect(elsewhere.writeSyncCount).toBe(0)
  })

  it('LIVE PIN — the REAL e2e fixture body passes the same accounting, and the count arm is ACTIVE in the gate source', () => {
    // The drive.mjs fixture is not booted here; it is READ, exactly as c24 reads
    // it, and judged by the same exported function. Inject a second child-face
    // write into that fixture and THIS test reddens alongside the static gate.
    const driveSrc = readFileSync(join(REPO_ROOT, 'tests', 'e2e', 'drive.mjs'), 'utf8')
    const body = gate.jsFunctionBody(gate.stripJsComments(driveSrc), 'enablePrometheusWriteTools')
    expect(body, 'c24 could not locate the enablePrometheusWriteTools body').not.toBeNull()
    const face = gate.c24ChildLiftWriteFace(body!, 'enablePrometheusWriteTools')
    expect(face.problems, face.problems.join(' | ')).toEqual([])
    expect(face.writeSyncCount, 'the live child-lift fixture must perform exactly one writeFileSync').toBe(1)
    expect(face.writes).toEqual([{ key: 'toolFilter.deny', after: null }])
    // The count arm must be an ACTIVE statement in the gate, never a commented-out
    // token (same discipline as the NG01/SHAPE-MARKER pins above).
    const gateSrc = readFileSync(join(REPO_ROOT, 'scripts', 'verify-concerto-static.mjs'), 'utf8')
    expect(/^[ \t]*if \(writeSyncCount > 1\) \{$/m.test(gateSrc), 'the >1 count arm must be active code').toBe(true)
    expect(/^[ \t]*c24Problems\.push\(\.\.\.childFace\.problems\)$/m.test(gateSrc), 'c24 must consume the accounting problems').toBe(true)
    expect(gateSrc).toMatch(/writeSyncCount > 1/)
  })
})

// ── T5-B3 R2-F-01 / R2-F-02 / NG01-class pins ─────────────────────────────
describe('T5-B3 R2-F-01: the INDEPENDENT name ledger re-pins ROW_TOOL_FACE', () => {
  it('gate.INDEPENDENT_MODEL_FACING_NAMES equals roster-toolfilter-mechanism.test.ts CONCERTO_TOOLS minus delegation names', () => {
    // The independence is the point: this expectation is read off the TEST file's
    // own hand-maintained CONCERTO_TOOLS text — it never consults ROW_TOOL_FACE.
    // A ledger mis-map (ask_user_question → ask_user) reddens gate c32 AND, if
    // someone "fixes" the gate list, it reddens THIS test (two hand-maintained
    // sources must be edited in one commit to survive).
    const testSrc = readFileSync(new URL('./roster-toolfilter-mechanism.test.ts', import.meta.url), 'utf8')
    const m = testSrc.match(/const CONCERTO_TOOLS = \[([\s\S]*?)\]/)
    expect(m).not.toBeNull()
    const literals = [...(m![1].matchAll(/'([a-z_]+)'/g))].map((x) => x[1])
    expect(literals.length).toBeGreaterThanOrEqual(16)
    const nonBoundary = literals.filter((n) => !DELEGATION_TOOL_NAMES.includes(n as any))
    // the SHELL entry in the test list is a variable, not a literal — the platform
    // pair is exempted from the text extraction and covered by the gate itself:
    if (process.platform !== 'win32') nonBoundary.push('bash'); else nonBoundary.push('pwsh')
    for (const n of nonBoundary) expect(gate.INDEPENDENT_MODEL_FACING_NAMES).toContain(n)
    for (const n of gate.INDEPENDENT_MODEL_FACING_NAMES) expect(nonBoundary).toContain(n)
    // A mis-mapped ledger value is NOT in the independent list — prove the red
    // surface exists without touching the ledger itself:
    expect(gate.INDEPENDENT_MODEL_FACING_NAMES).toContain('ask_user_question')
    expect(gate.INDEPENDENT_MODEL_FACING_NAMES).not.toContain('ask_user')
  })
  it('the ledger itself still yields every independent name (live wiring, red on mis-map)', async () => {
    // Same derivation the gate runs at c32: rename one ledger value in the gate
    // source and THIS turns red — measured green now.
    // `loadYamlDialect` is declared `Promise<unknown>` in scripts/doctor-lite.d.mjs
    // (a file outside this batch's write list), so the row-array cast lives HERE —
    // a type-face annotation, no judgement change. T12b-B1a: the legacy composition
    // was DELETED — the bytes now come from the shipped child-preset template (the
    // only composition carrier) and the derivation is still the gate's own.
    const childRows = (await loadYamlDialect(join(REPO_ROOT, 'patches/omo-dsh/omo-agents/concerto/agent.cordis.child-preset.yml'))) as unknown[]
    const derived = gate.collectScopedToolNames(
      [...childRows, ...buildChildPresetDefinitions({}).flatMap((d: any) => d.plugins)], 'pin',
    )
    for (const n of gate.INDEPENDENT_MODEL_FACING_NAMES) expect(derived.names.has(n)).toBe(true)
  })
})

describe('T5-B3 R2-F-02/NG01: census + non-emptiness are non-vacuous', () => {
  it('c31 family census is exactly six unique ids (deleting an emit reddens the gate census)', () => {
    // Inference kept (`readonly [string, string]` elements, exactly as the gate
    // declares and as :242 already reads them); the old `[string]` annotation was a
    // mutable 1-tuple that TypeScript could not feed from a readonly pair — TS2345.
    const ids = gate.C31_ASSERTIONS.map(([id]) => id)
    expect(ids).toEqual(['c31.1', 'c31.2', 'c31.3', 'c31.4', 'c31.5', 'c31.6'])
    // The gate census钉. T12b-B1d SINGLE-FORM re-pin: the legacy shape is
    // gone, so the old dual total 42 legacy / 49 child-preset collapsed to a
    // single pin 44 = 49 minus c10's five RETIRED legacy-trio legs
    // (c10.3/c10.4/c10.5/c10.6/c10.8 — DP-1 (b); their faces live on in
    // c30 + c31.1…c31.6 + c32). c41/c41.1/c42 stay (c41.1 = the exact-pin
    // override leg of D-P65T11-B1-01, rewritten child-only in B1c). The
    // retired ids are NAMED at the census, so a half-revert that re-emits
    // one is CENSUS FAIL by name, not green-by-silence. Deleting any push
    // still prints CENSUS FAIL.
    const src = readFileSync(join(REPO_ROOT, 'scripts/verify-concerto-static.mjs'), 'utf8')
    expect(src).toContain('census pins ${expectedTotal}')
    expect(src.match(/expectedTotal = 44\b/)).not.toBeNull()
    // T12b-B1d retirement pin: the retired-id list is structurally present,
    // names exactly the five legacy-trio legs, and none of them survives in
    // the surviving C10_ASSERTIONS roster.
    expect(gate.C10_RETIRED_IDS).toEqual(['c10.3', 'c10.4', 'c10.5', 'c10.6', 'c10.8'])
    const liveC10 = gate.C10_ASSERTIONS.map(([id]) => id)
    expect(liveC10).toEqual(['c10.1', 'c10.2', 'c10.7', 'c10.9', 'c10.10'])
    for (const id of gate.C10_RETIRED_IDS) expect(liveC10).not.toContain(id)
    expect(src).toContain('RE-T10-RETIRED')
    // Companion pin (registered reason above): the c41.1 leg must exist in the
    // gate source, run the same-triple override installer, and bite. T12b-B1d
    // re-pin (the stale pre-flip phrase 'a relaxed 0.2.2-rc* prefix match' died
    // with the legacy exact-pin routing in the B1c rewrite — full-suite first
    // run caught it HERE): the leg now pins the child-preset non-exact-pin
    // WARNING — 'the override installs the child shape and says it is untested'.
    // If someone deletes the arm the census (44) already reddens the gate; this
    // names WHY, so a future 'fix' cannot silently drop it.
    expect(src).toContain("runInstaller('0.2.2-rc.1', 'override-rc1', true)")
    expect(src).toContain("check('c41.1'")
    expect(src).toContain('child-preset shape WITHOUT an exact-pin test')
  })
  it('NG01-class non-emptiness: the roster binds more than zero child presets (tracked, not evidence-dir)', () => {
    // The probe's 新形 child fetch refuses an EMPTY child-id list; the static
    // leg of that guard lives HERE so the rule can never vanish from tracked
    // code: bound seats > 0 is a precondition of every child-face zero-hit fact.
    const bound = [...new Set(DELEGATION_ENTRIES.map((e) => e.presetId))].filter((id) => id !== 'concerto')
    expect(bound.length).toBe(10)
    const probe = readFileSync(join(REPO_ROOT, 'scripts/concerto-mode-probe.sh'), 'utf8')
    // D5 / R2B3-05 (arbitration, T5-B3): these were BARE `toContain` calls, which a
    // COMMENTED-OUT guard still satisfies (measured: r2-review/raw/mut3-vitest.raw —
    // commenting out the guard left 646 GREEN). Pinned STRUCTURALLY instead: the
    // token must sit in an ACTIVE block, never in a comment.
    //  (a) NG01 = probe:1774-1775, `[[ -n "$child_ids" ]]` whose very NEXT LINE is
    //      the `|| fail … NG01-class non-emptiness guard, T5-B3` continuation;
    //  (b) SHAPE-MARKER = probe:2264-2265, a LINE-START-anchored ACTIVE
    //      `if [[ -z "$runtime_shape" ]] …; then` whose very NEXT LINE is
    //      `fail … SHAPE-MARKER-MISSING`.
    // `m`-anchors + `[ \t]*` (never `#`) before `[[` / `if` / `fail` mean commenting
    // out, deleting, or splitting either block reddens THIS test BY NAME. No runtime
    // code changed; the real red block stays probe:2262-2266.
    const ng01ActiveBlock = /^[ \t]*\[\[ -n "\$child_ids" \]\].*\n[ \t]*\|\| fail.*NG01-class non-emptiness guard, T5-B3/m
    expect(ng01ActiveBlock.test(probe), 'NG01 guard must be an ACTIVE `[[ … ]] || fail` pair, not a commented-out token').toBe(true)
    const shapeMarkerActiveBlock = /^[ \t]*if \[\[ -z "\$runtime_shape" \]\].*\n[ \t]*fail.*SHAPE-MARKER-MISSING/m
    expect(shapeMarkerActiveBlock.test(probe), 'SHAPE-MARKER-MISSING must be an ACTIVE `if [[ -z "$runtime_shape" ]]` + next-line `fail`, not a commented-out token').toBe(true)
  })
})
