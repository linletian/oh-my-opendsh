// tests/e2e/fresh-install-drive.test.ts — P6.5-T11-B2 smoke pins for
// scripts/fresh-install-drive.mjs (the REAL fresh-install driver). SMOKE level
// by design: the load-bearing judgment for this task is the RAW run
// (.omo/evidence/p65t11/b2/fresh-rc2/); this suite only pins that
// (a) the driver parses and its seams resolve, (b) the shape/leg config cannot
// drift silently, (c) the MOCKROLE stamping binds to the right anchors and
// goes LOUD on a missing one, (d) the exit-code convention is the one the
// header registers. ZERO boot, ZERO network, ZERO sandbox.
//
// T12b FLIP RETIREMENT (ACT-B): the fresh-legacy leg retired with the pin flip —
// its premise (global dsh 0.2.0-rc.2 under TESTED_MAX=0.2.0-rc.2) vanished when
// compat/TESTED_MAX/global all moved to 0.2.2-rc.2, and a leg that cannot run is
// retired, never faked. TRADE-OFF REGISTERED here: the legacy-leg seam cases
// (two-leg exit table, legacy floor, legacy registry victims, legacy→2 mapping)
// are DELETED with the leg; the driver stays pinned single-leg (rc2→3 kept), the
// retired 'fresh-legacy' registry is pinned EMPTY (a re-emerged leg must re-open
// this file), and legacy-SHAPE coverage lives on hermetically in
// verify-concerto-static's c41 legacy arm (stubbed CLI) + T12b-B1's zero census.
// Retirement INDEX: .omo/evidence/p65t12b/act-b2/INDEX.md.
//
// Precedent: drive.mjs is asserted as TEXT by this repo's suites (it probes at
// import); this driver is import-SAFE (main() is entry-guarded) so the seams
// ARE imported — through a child process, so PATH/CLI resolution happens off
// the vitest worker and the assertion reads structured JSON, not guesses.
//
// B2-FIX pins (the four defects the b2 tester registered, anchored WITHOUT booting):
//   F-1 wireToolName resolves the FLAT Messages row AND the NESTED OpenAI row, and
//       answers null (→ LOUD) on a nameless row — never `[object Object]`.
//   F-2 the tautological `refuse-guard-proven-first` + its static "guard passed via
//       override" detail are GONE, replaced by the five measured refusal-probe ids.
//   F-3 every WARNING is attributed to its real carrier: raw-install.log (the exact-pin
//       leg — SILENT about the override since DP-1', F4b) and raw-warning-override-leg.log
//       (the arm-2 stub install: 0.2.2-rc.1 + override = loud, names version+pin+ceiling).
//   F-4 every leg owns a registry + count floor, so deleting ONE assertion line
//       (explore 子会话首轮) yields missing=[that id] and exit 3 — not green.
//
// B2-FIX2 pins (closing the R1/R2 review findings, registered per finding):
//   R1-F-A the registry is EXHAUSTIVE (covers every emitted id per leg; the driver
//       foot adds leg-emitted-ids-all-registered). Smoke pins deletion of a
//       PREVIOUSLY-UNREGISTERED class (exact patch-contains:* / prefix @* family)
//       AND an unregistered emitted id, both LOUD. Raw diff=∅ at
//       .omo/evidence/p65t11/b2-fix2/raw-registry-diff.txt.
//   F-B/R2-04 single-leg RED exits BY LEG NAME (rc2→3; 2/4 retired with the
//       legacy leg at the T12b flip); pinned as pure seam + raw e2e self-test
//       (--only=fresh-rc2 RED → EXIT=3).
//   R2-01/R2-02 delegation + child-turn assertions bind persisted session JSONL
//       EVENTS (tool/call, tool/result), never the tools[] definition face.
//   R2-03 rc2 asserts the resolve triple on omo-explore AND concerto.
//   R2-05 PROBE_JS byte-hash + protocol marker counts.
//   R2-06 probe-service-face-legacy-registered is a NOTE, out of the ledger/floor.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DRIVER = join(REPO_ROOT, 'scripts', 'fresh-install-drive.mjs')

// CI-TIMEOUT-MARGIN (CITO-1): these suites await REAL async dispatch (settle /
// claim / release / cold-resume). On the CI runner the same test that runs in
// hundreds of ms locally stalled past the 5000ms vitest default (push run
// 48305942456 gate 2: 10 red, 5001-6478ms). The ceiling is raised to 20_000ms
// = 4x the default on EVERY top-level suite here; ceilings only - no judgement,
// no assertion, no test name is touched. vitest 4.1.11 propagates a suite
// option to every test it collects (runner: inherit repeats, retry, timeout
// from suite), so one option per top-level describe covers the whole file.
describe('fresh-install-drive (T11-B2) smoke', { timeout: 20_000 }, () => {
  it('parses (node --check)', () => {
    const r = spawnSync(process.execPath, ['--check', DRIVER], { encoding: 'utf8' })
    expect(r.status, r.stderr).toBe(0)
  })

  it('imports and exposes the registered leg/exit-code seams', () => {
    const probe = `
      import { LEGS, exitCodeFor, PROBE_PKG } from ${JSON.stringify(DRIVER)}
      const out = {
        legs: LEGS.map((l) => ({ name: l.name, version: l.version, shape: l.shape })),
        exit: {
          allGreen: exitCodeFor([{ leg: 'fresh-rc2', pass: true }]),
          rc2Red: exitCodeFor([{ leg: 'fresh-rc2', pass: false }]),
        },
        pkg: PROBE_PKG,
      }
      console.log(JSON.stringify(out))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    // SINGLE-LEG since the T12b flip: fresh-legacy retired with the pin (header +
    // INDEX act-b2/INDEX.md) — the driver must not regrow a leg whose premise is
    // gone; if it ever does, THIS line is the review door that reopens.
    expect(doc.legs.map((l: { name: string }) => l.name)).toEqual(['fresh-rc2'])
    expect(doc.legs[0].version).toBe('0.2.2-rc.2')
    expect(doc.legs[0].shape).toBe('activation')
    // The exit-code convention the header registers: 0 green / 3 rc2 RED (2/4
    // retired with the legacy leg; 1 = infra, handled by main()).
    expect(doc.exit).toEqual({ allGreen: 0, rc2Red: 3 })
    expect(doc.pkg).toBe('@omo-e2e/fresh-probe-plugin')
  })

  it('MOCKROLE stamping binds the right anchors, is idempotent, and goes loud on a miss', () => {
    const stamp = `
      import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
      import { join } from 'node:path'
      import { tmpdir } from 'node:os'
      import { stampLanes } from ${JSON.stringify(DRIVER)}
      const dir = mkdtempSync(join(tmpdir(), 'fresh-stamp-'))
      const p = join(dir, 'cordis.patch.yml')
      const rc2 = [
        '- insert:',
        '    - id: preset-omo-explore',
        "      name: '@deepseek-ai/dsh-agent-preset'",
        '      config:',
        '        plugins:',
        '          - id: persona',
        '            config:',
        '              prefix: |-',
        '                explore persona body',
        '    - id: preset-concerto',
        '      config:',
        '        plugins:',
        '          - id: persona',
        '            config:',
        '              prefix: |-',
        '                conductor persona body',
        '',
      ].join('\\n')
      writeFileSync(p, rc2)
      const pairs = [
        { sectionAnchor: '- id: preset-concerto', header: 'prefix', lane: 'conductor' },
        { sectionAnchor: '- id: preset-omo-explore', header: 'prefix', lane: 'explore' },
      ]
      const first = stampLanes(p, pairs)
      const again = stampLanes(p, pairs)
      const text = readFileSync(p, 'utf8')
      const lines = text.split('\\n')
      const condIdx = lines.findIndex((l) => l.includes('MOCKROLE=conductor'))
      const expIdx = lines.findIndex((l) => l.includes('MOCKROLE=explore'))
      let loud = 'silent'
      try { stampLanes(p, [{ sectionAnchor: '- id: no-such-preset', header: 'prefix', lane: 'x' }]) }
      catch (e) { loud = e.message.slice(0, 40) }
      console.log(JSON.stringify({ first, again, condIdx, expIdx, condNext: lines[condIdx + 1], loud }))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', stamp], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    expect(doc.first.some((s: string) => s.startsWith('conductor@'))).toBe(true)
    expect(doc.first.some((s: string) => s.startsWith('explore@'))).toBe(true)
    expect(doc.again).toEqual(['conductor:already', 'explore:already'])
    // The marker must be the FIRST content line under its `prefix: |-` header,
    // in the CONCERTO section for conductor and the EXPLORE section for explore.
    expect(doc.condNext).toBe('                conductor persona body')
    expect(doc.expIdx).toBeLessThan(doc.condIdx) // explore section precedes concerto in the rc2 artifact
    expect(doc.loud).not.toBe('silent')
  })

  it('generated PROBE_JS parses standalone (dsh imports it verbatim)', () => {
    // run4 proof this leg is load-bearing: a non-async `await` slipped into the
    // probe's agent/created listener and node --check on the DRIVER could never
    // see it (string content) — dsh's import DID, loudly, in boot.log.
    const child = `
      import { mkdtempSync, writeFileSync } from 'node:fs'
      import { join } from 'node:path'
      import { tmpdir } from 'node:os'
      import { spawnSync } from 'node:child_process'
      import { PROBE_JS } from ${JSON.stringify(DRIVER)}
      const dir = mkdtempSync(join(tmpdir(), 'fresh-probe-check-'))
      const p = join(dir, 'index.js')
      writeFileSync(p, PROBE_JS)
      const r = spawnSync(process.execPath, ['--check', p], { encoding: 'utf8' })
      console.log(JSON.stringify({ status: r.status, stderr: (r.stderr ?? '').slice(0, 200) }))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', child], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    expect(doc.status, doc.stderr).toBe(0)
  })

  it('registers the honest boundaries: bundle-ON is NOT RUN, mock-only, sandbox discipline', () => {
    const text = readFileSync(DRIVER, 'utf8')
    // registered trade-off, stated, not silently missing:
    expect(text).toContain('NOT RUN')
    expect(text).toContain('subagent_codex')
    // zero real routes: the mock server is the ONLY LLM face:
    expect(text).toContain('startMockLlmServer')
    expect(text).not.toMatch(/api\.deepseek\.com/)
    // sandbox discipline: mktemp HOME/DSH_HOME + explicit overrides + cleanup:
    expect(text).toContain('mkdtempSync')
    expect(text).toContain('DSH_HOME')
    expect(text).toContain('rmSync(root')
    // the guard-first refusal check exists for the rc2 override leg:
    expect(text).toContain('OMO_ALLOW_UNTESTED_DSH')
    // P7-T7/T9 entry face: the installer is driven by a BUILT ARTIFACT, and the retired
    // working-tree switch may only ever appear as a RETIRED / forbidden mention, never as
    // an env this driver sets. Assembled needles so this file cannot satisfy them itself.
    expect(text).toContain(['OMO_INSTALL', '_ARTIFACT'].join(''))
    expect(text).toContain(['FRESH_', 'ARTIFACT'].join(''))
    expect(text).not.toMatch(new RegExp(['OMO_INSTALL', '_FROM_LOCAL'].join('') + '\\s*='))
    expect(text).toContain(['NO working-tree fall-back'].join(''))
    expect(text).toContain(['ARTIFACT', 'UNRESOLVED'].join('-'))
  })

  // F-1 (b2 tester): wire tools[] is dialect-shaped. The conductor speaks Messages
  // (FLAT `name`), the explore children speak OpenAI chat-completions (NESTED
  // `function.name`). The first revision extracted `String(d?.name ?? d)` and turned
  // the whole explore lane into `[object Object]`, which made wire-f10/AC-6b
  // byte-vacuous on both legs. This pins the extraction against BOTH shapes and pins
  // that an unresolvable row is null (→ LOUD), never a placeholder.
  it('F-1: wire name extraction resolves both dialects and refuses to launder', () => {
    const probe = `
      import { wireToolName } from ${JSON.stringify(DRIVER)}
      const rows = {
        messagesFlat: wireToolName({ name: 'read', description: 'd', input_schema: {} }),
        openaiNested: wireToolName({ type: 'function', function: { name: 'bash', parameters: {} } }),
        nestedTool: wireToolName({ tool: { name: 'grep' } }),
        nestedSpec: wireToolName({ spec: { name: 'glob' } }),
        bareString: wireToolName('call_omo_explore'),
        viaId: wireToolName({ id: 'working_directory', input_schema: {} }),
        unnamed: wireToolName({ description: 'no name anywhere' }),
        unnamedNested: wireToolName({ type: 'function', function: { description: 'x' } }),
        nestedDeepNull: wireToolName(null),
      }
      console.log(JSON.stringify(rows))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    expect(doc.messagesFlat).toBe('read')
    expect(doc.openaiNested).toBe('bash')
    expect(doc.nestedTool).toBe('grep')
    expect(doc.nestedSpec).toBe('glob')
    expect(doc.bareString).toBe('call_omo_explore')
    expect(doc.viaId).toBe('working_directory')
    // The regression itself: the nested row must NOT stringify to a placeholder.
    expect(doc.openaiNested).not.toBe('[object Object]')
    // Unresolvable rows answer null so the driver reports them LOUD (unnamed → RED):
    expect(doc.unnamed).toBeNull()
    expect(doc.unnamedNested).toBeNull()
    expect(doc.nestedDeepNull).toBeNull()
    const text = readFileSync(DRIVER, 'utf8')
    expect(text).toContain('wire-names-resolved-no-object-object')
    expect(text).toContain('wire-names-realnames@')
    expect(text).toContain('wire-explore-carries-read')
    expect(text).toContain('wire-tools-raw.json')
  })

  // F-2 (b2 tester; DP-1' sync F4b): the old `refuse-guard-proven-first` was a tautology (the leg
  // installed WITH the override, then asserted the refusal text was absent) and its
  // detail statically claimed "guard passed via override". This pins that the fake is
  // gone and that a REAL refusal probe stands in its place: non-zero rc, the named
  // refusal line read out of the actual output, the zero-write sentence matched
  // case-INSENSITIVELY (the installer writes "Nothing has been written."), the
  // refusal sitting before any `==>` write banner, and the refusal home holding no
  // patch file. Details are generated from the measurements, not hardcoded.
  // F4b ARM-3 SYNC: the probe stubs 0.2.3-rc.1 WITH OMO_ALLOW_UNTESTED_DSH=1, so the
  // refusal is DP-1' arm 3 (override never crosses the ceiling); without the override
  // the same stub prints arm 4's `unsupported dsh version …` text and mismatches the
  // `is above TESTED_MAX` grep (F4-R2 MAJOR-1: real driver run RED 61/64).
  it('F-2: the guard-refusal probe replaced the tautology, with measured detail', () => {
    const text = readFileSync(DRIVER, 'utf8')
    expect(text).not.toMatch(/A\.check\(\s*'refuse-guard-proven-first'/)
    expect(text).not.toContain('guard passed via override')
    for (const id of ['guard-refuse-rc-nonzero', 'guard-refuse-named-message', 'guard-refuse-zero-write-claim', 'guard-first-before-write-banner', 'guard-refuse-wrote-nothing']) {
      expect(text, `missing refusal assertion ${id}`).toContain(`A.check('${id}'`)
    }
    // case-insensitive zero-write match + the refusal read from real stdout/stderr:
    expect(text).toContain('/nothing has been written\\./i')
    expect(text).toContain('is above TESTED_MAX')
    expect(text).toContain('raw-guard-refuse.log')
    // F4b: the probe runs WITH the override and the refusal names it; the pre-F4b
    // arm-4 carrier marker 'NO OMO_ALLOW_UNTESTED_DSH' must have ZERO residue:
    expect(text).toContain("OMO_ALLOW_UNTESTED_DSH=1 — DP-1' ARM 3")
    expect(text).not.toContain('NO OMO_ALLOW_UNTESTED_DSH')
    // a refusal home is its OWN throwaway HOME/DSH_HOME, never the install home:
    expect(text).toContain('guard-refuse')
    // T12b flip adaptation + F4b ARM-3 sync: the probe stubs its CLI one rc ABOVE the
    // ceiling (0.2.3-rc.1 > TESTED_MAX=0.2.2-rc.2) WITH the override, and pins BOTH
    // version tokens on the refusal line — the arm cannot silently slide back onto rc.2
    // (the exact pin installs silently) or onto a stale bound:
    expect(text).toContain('0.2.3-rc.1')
    expect(text).toMatch(/\/0\\\.2\\\.3-rc\\\.1\/\.test\(refusalLine\) && \/TESTED_MAX=0\\\.2\\\.2-rc\\\.2\//)
  })

  // F-3 (b2 tester; DP-1' sync F4b): every WARNING lives in the raw log of the spawn
  // that produced it, NOT in boot.log (which carries only the booted dsh process).
  // Under DP-1' the carriers SPLIT: raw-install.log is the exact-pin leg and must be
  // SILENT about the override (pin-install-silent-no-override-warning). Since P7-T9 the
  // exact-pin carrier prints the COMPLETE-PRODUCT-from-artifact line instead of the retired
  // local-sources WARNING, and the loud override WARNING is
  // measured on the arm-2 stub carrier raw-warning-override-leg.log (non-pin
  // 0.2.2-rc.1 BELOW the ceiling + override: installs rc=0, WARNING names
  // version + pin + ceiling). The registered text names each carrier.
  it('F-3: WARNINGs attributed to real carriers (pin leg silent; arm-2 stub leg loud)', () => {
    const text = readFileSync(DRIVER, 'utf8')
    expect(text).toContain('carrier=raw-install.log')
    expect(text).toContain('carrier=raw-warning-override-leg.log')
    expect(text).toContain("CARRIER TRUTH")
    expect(text).toMatch(/NOT in boot\.log/)
    // pin leg binds SILENCE (zero override-WARNING lines with the override SET),
    // local-sources binds its literal, and the loud override WARNING is now bound to
    // the stub install rc + the refusal-free arm-2 face + all THREE name tokens
    // (version + pin + ceiling) — missing lines go RED, never bare /WARNING/ matches:
    expect(text).toContain("A.check('pin-install-silent-no-override-warning', pinOverrideWarns.length === 0")
    // P7-T9 批1: the carrier check is now the ARTIFACT source banner (the retired
    // OMO_INSTALL_FROM_LOCAL dev warning no longer exists on this path).
    expect(text).toContain("A.check('install-names-artifact-source', localWarn !== undefined")
    expect(text).toContain("A.check('warning-untested-dsh-override', warnRun.status === 0 && wIdx !== -1")
    expect(text).toContain('/0\\.2\\.2-rc\\.1/.test(wLine) && /npm i -g @deepseek-ai\\/dsh@0\\.2\\.2-rc\\.2/.test(wLine) && /TESTED_MAX=0\\.2\\.2-rc\\.2/.test(wLine)')
    expect(text).toContain('COMPLETE PRODUCT from a release artifact')
    // ZERO residue of the pre-F4b shape (the override WARNING was pinned on the pin leg):
    expect(text).not.toContain("A.check('warning-untested-dsh-override', overrideWarn !== undefined")
    const warnIdx = text.indexOf('WARNING')
    expect(warnIdx).toBeGreaterThan(-1)
  })

  // F-4 (b2 tester): deleting the `explore-child-ran-first-turn` line left BOTH legs
  // green (only a shared 76<78 count tripwire noticed). Each leg now carries its own
  // registry + count floor + SUMMARY line, so a single-point deletion turns THAT leg
  // RED and the driver exits non-zero. Anchored here as pure seams (zero boot).
  it('F-4: deleting one rc2 assertion line turns THAT leg red (registry + floor)', () => {
    const probe = `
      import { requiredCheckIdsFor, missingRequiredIds, exitCodeFor, LEG_CHECK_COUNT_FLOOR } from ${JSON.stringify(DRIVER)}
      const req = requiredCheckIdsFor('fresh-rc2')
      const presentAll = req.map((r) => (r.endsWith('*') ? r.slice(0, -1) + 'uuid-tag' : r))
      const victims = ['explore-child-ran-first-turn', 'wire-explore-carries-read', 'probe-face-assertions-sensitive-to-probe-absence']
      const deleted = Object.fromEntries(victims.map((v) => [v, missingRequiredIds(req, presentAll.filter((id) => id !== v))]))
      console.log(JSON.stringify({
        reqLen: req.length,
        legacyRegistryLen: requiredCheckIdsFor('fresh-legacy').length,
        intactMissing: missingRequiredIds(req, presentAll),
        deleted,
        deletedMissing: missingRequiredIds(req, presentAll.filter((id) => id !== 'explore-child-ran-first-turn')),
        floors: LEG_CHECK_COUNT_FLOOR,
        rc2DeletedExit: exitCodeFor([{ leg: 'fresh-rc2', pass: false }]),
      }))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    expect(doc.reqLen).toBeGreaterThan(20)
    expect(doc.intactMissing).toEqual([])
    // the deletion the tester proved silent is now a named, leg-local RED:
    expect(doc.deletedMissing).toEqual(['explore-child-ran-first-turn'])
    // 批4: the same guarantee for three different families (child turn, wire face, and the
    // negative-proof row itself) — every registered assertion is load-bearing alone.
    expect(doc.deleted).toEqual({
      'explore-child-ran-first-turn': ['explore-child-ran-first-turn'],
      'wire-explore-carries-read': ['wire-explore-carries-read'],
      'probe-face-assertions-sensitive-to-probe-absence': ['probe-face-assertions-sensitive-to-probe-absence'],
    })
    expect(doc.rc2DeletedExit).toBe(3)
    // the retired legacy registry is pinned EMPTY — the leg is gone, a re-added
    // entry must reopen this smoke (T12b flip retirement):
    expect(doc.legacyRegistryLen).toBe(0)
    // floors are leg-local tripwires kept BELOW the RAW-measured total (rc2 63 —
    // b2-fix2 raw run) and UNCHANGED by the exhaustive registry (task book: floor
    // 不动 — required now binds assertion IDENTITY at full 57; the floor is the
    // redundant count trip under it; the legacy floor retired with the leg):
    expect(Object.keys(doc.floors)).toEqual(['fresh-rc2'])
    expect(doc.floors['fresh-rc2']).toBe(50)
    expect(doc.floors['fresh-rc2']).toBeLessThan(doc.reqLen)
    expect(doc.floors['fresh-rc2']).toBeLessThan(58)
    const text = readFileSync(DRIVER, 'utf8')
    expect(text).toContain('leg-required-checks-complete')
    expect(text).toContain('leg-check-count-floor')
    expect(text).toContain('rc2-child-first-turn-anchor-count')
    expect(text).toContain('SUMMARY checks=')
  })

  // R1-F-A (MAJOR): the registry must cover EVERY emitted id, and an emitted id
  // that matches NO rule must be LOUD (the old uncovered classes — patch-contains:*,
  // patch-absent:*, plugin-add:<pkg>, resolve-*, wire-*@*, f11/bundle @TAG — used
  // to delete silently inside the floor budget). Pure seams, zero boot; the RAW
  // diff-vs-emitted = ∅ proof lives in .omo/evidence/p65t11/b2-fix2/.
  it('R1-F-A: exhaustive registry — deleting a formerly-uncovered id turns the leg red, unregistered emission is loud', () => {
    const probe = `
      import { requiredCheckIdsFor, missingRequiredIds, unregisteredIds, FOOT_CHECK_IDS } from ${JSON.stringify(DRIVER)}
      const out = {}
      const exactVictims = { 'fresh-rc2': 'patch-contains:disabled_true' }
      for (const leg of ['fresh-rc2']) {
        const req = requiredCheckIdsFor(leg)
        const preFoot = req.filter((r) => !FOOT_CHECK_IDS.includes(r))
        // expand the registry into the id set the leg emits (uuid tags included):
        const presentAll = preFoot.map((r) => (r.endsWith('*') ? r.slice(0, -1) + 'uuid-tag' : r))
        out[leg] = {
          reqLen: req.length,
          intactMissing: missingRequiredIds(preFoot, presentAll),
          intactUnregistered: unregisteredIds(preFoot, presentAll),
          // delete one EXACT id from a formerly-uncovered class (leg-specific):
          deletedExact: missingRequiredIds(preFoot, presentAll.filter((id) => id !== exactVictims[leg])),
          // delete the WHOLE prefix family (both lanes) — the rule must go missing:
          deletedPrefix: missingRequiredIds(preFoot, presentAll.filter((id) => !id.startsWith('wire-bundle-off@'))),
          // a NEW emitted id with no registry rule → LOUD unregistered RED:
          foreign: unregisteredIds(preFoot, [...presentAll, 'wire-brand-new-check@conductor']),
        }
      }
      console.log(JSON.stringify(out))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    for (const leg of ['fresh-rc2']) {
      expect(doc[leg].intactMissing, `${leg}: intact registry must miss nothing`).toEqual([])
      expect(doc[leg].intactUnregistered, `${leg}: every emitted id must be covered`).toEqual([])
      expect(doc[leg].deletedExact.length).toBe(1)
      expect(doc[leg].deletedPrefix).toContain('wire-bundle-off@*')
      expect(doc[leg].foreign).toEqual(['wire-brand-new-check@conductor'])
    }
    expect(doc['fresh-rc2'].deletedExact).toEqual(['patch-contains:disabled_true'])
    const text = readFileSync(DRIVER, 'utf8')
    expect(text).toContain('leg-emitted-ids-all-registered')
    expect(text).toContain('unregisteredIds')
  })

  // F-B / R2-04 (MINOR), single-leg caliber since the T12b flip: RED exits BY
  // LEG NAME (rc2→3 kept; legacy→2 and both→4 retire with the leg) — the blanket
  // `: 2` fallback that made an rc2 --only RED exit 2 (b2-tester2 raw-RF4) is
  // gone; main() delegates to exitCodeFor (pinned in text, so the smoke seam IS
  // the main path). Raw e2e proof: b2-fix2 raw-only-rc2-red.
  it('F-B/R2-04: single-leg red exits by leg name (rc2→3); legacy codes retired', () => {
    const probe = `
      import { exitCodeFor } from ${JSON.stringify(DRIVER)}
      console.log(JSON.stringify({
        rc2OnlyRed: exitCodeFor([{ leg: 'fresh-rc2', pass: false }]),
        rc2OnlyGreen: exitCodeFor([{ leg: 'fresh-rc2', pass: true }]),
        emptyVerdicts: exitCodeFor([]),
      }))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    expect(doc.rc2OnlyRed).toBe(3)
    expect(doc.rc2OnlyGreen).toBe(0)
    expect(doc.emptyVerdicts).toBe(0)
    const text = readFileSync(DRIVER, 'utf8')
    // main() shares the SAME function, and exitCodeFor is the retired single-leg
    // form — no legacy verdict may re-enter the table:
    expect(text).toMatch(/return exitCodeFor\(verdicts\)/)
    expect(text).toMatch(/const red = verdicts\.find\(\(v\) => !v\.pass\)\s*\n\s*return red \? 3 : 0/)
    expect(text).not.toMatch(/verdicts\.find\(\(v\) => v\.leg === 'fresh-legacy'\)/)
  })

  // R2-01/R2-02 (MINOR): delegation + child-turn assertions bind the PERSISTED
  // session JSONL events, never the tools[] definition face (R2 attacks A1/A2).
  it('R2-01/R2-02: invocation-event-bound delegation + child read execution', () => {
    const text = readFileSync(DRIVER, 'utf8')
    // the definition-entailed check is gone, the event-bound one stands in:
    expect(text).not.toMatch(/A\.check\(\s*'delegation-tool-call-on-wire'/)
    expect(text).toContain("A.check('delegation-tool-call-invoked', delegInvokes.length >= 1")
    expect(text).toContain('sessionToolCallEvents')
    expect(text).toContain('"type":"tool/call"')
    // R2-02 + T12a D-02: child read PAIRED strictly — explicit isError:false only:
    expect(text).toContain('childReadExecutions')
    expect(text).toContain('"type":"tool/result"')
    expect(text).toContain('isError')
    expect(text).toContain("A.check('explore-child-executed-read', satisfiedExecs.length >= 1")
    expect(text).toContain('e.hasResult && e.isError === false')
    // the old laundered weak form is GONE (missing flag passed as success):
    expect(text).not.toMatch(/A\.check\(\s*'explore-child-executed-read',[^)]*isError !== true/)
    // the ids are registered on the single surviving leg (rc2):
    const probe = `
      import { requiredCheckIdsFor } from ${JSON.stringify(DRIVER)}
      console.log(JSON.stringify({
        rc2: ['delegation-tool-call-invoked', 'explore-child-executed-read', 'child-read-scope-partition'].map((id) => requiredCheckIdsFor('fresh-rc2').includes(id)),
      }))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    expect(doc.rc2).toEqual([true, true, true])
  })

  // T12a D-01/D-02 (B2-R2-delta closure): the pairing NEGATIVES the loose T11 form
  // passed. Cases mirror p65t11/b2-r2-delta/raw-probe-r2-02-pairing.json (B/C/D/E
  // GREEN there — each must now be UNPAIRED/UNSATISFIED here), plus the axes the
  // review noted in text (id-mismatch, missing seq = order unproven) and the D-01
  // partition itself. Fixture bytes follow the durable v4 layout (first line
  // `type:"session"` header; child carries origin:"subagent", parent carries none).
  it('T12a D-01/D-02: pairing negatives (B/C/D/E + mismatch + no-seq) stay RED, A stays satisfied', () => {
    const probe = `
      import { mkdtempSync, writeFileSync } from 'node:fs'
      import { join } from 'node:path'
      import { tmpdir } from 'node:os'
      import { childReadExecutions, childSessionLogFiles } from ${JSON.stringify(DRIVER)}
      const dir = mkdtempSync(join(tmpdir(), 'fresh-pair-neg-'))
      const w = (name, lines) => { const p = join(dir, name); writeFileSync(p, lines.join('\\n') + '\\n'); return p }
      const childHeader = '{"type":"session","version":4,"id":"child-1","cwd":"/x","parentSession":"session-p","origin":"subagent","delegationDepth":1,"agentPreset":"omo-explore"}'
      const parentHeader = '{"type":"session","version":4,"id":"session-p","cwd":"/x","delegationDepth":0,"agentPreset":"concerto"}'
      const call = (seq, id) => JSON.stringify({ type: 'tool/call', seq, data: { name: 'read', callId: id } })
      const result = (seq, id, withFlag = true, isError = false) => JSON.stringify({ type: 'tool/result', seq, data: { message: { toolCallId: id, ...(withFlag ? { isError } : {}) } } })
      const files = {
        A: w('a.jsonl', [childHeader, call(2, 'c1'), result(3, 'c1')]),
        B_parent: w('b-parent.jsonl', [parentHeader, call(2, 'p1'), result(3, 'p1')]),
        C_noid: w('c-noid.jsonl', [childHeader, call(2, null), result(3, null)]),
        D_noiserror: w('d-noiserror.jsonl', [childHeader, call(2, 'd1'), result(3, 'd1', false)]),
        E_order: w('e-order.jsonl', [childHeader, result(2, 'e1'), call(3, 'e1')]),
        F_error: w('f-error.jsonl', [childHeader, call(2, 'f1'), result(3, 'f1', true, true)]),
        G_mismatch: w('g-mismatch.jsonl', [childHeader, call(2, 'g-call'), result(3, 'g-other')]),
        H_noseq: w('h-noseq.jsonl', [childHeader, JSON.stringify({ type: 'tool/call', data: { name: 'read', callId: 'h1' } }), result(3, 'h1')]),
      }
      const sat = (f) => childReadExecutions([f]).some((e) => e.hasResult && e.isError === false)
      const row = (f) => childReadExecutions([f])[0] ?? null
      const scope = childSessionLogFiles([files.A, files.B_parent, files.C_noid])
      const mixed = childReadExecutions([files.A, files.B_parent])
      console.log(JSON.stringify({
        satisfied: { A: sat(files.A), B: sat(files.B_parent), C: sat(files.C_noid), D: sat(files.D_noiserror), E: sat(files.E_order), F: sat(files.F_error), G: sat(files.G_mismatch), H: sat(files.H_noseq) },
        cRow: row(files.C_noid) && { hasResult: row(files.C_noid).hasResult, callId: row(files.C_noid).callId },
        dRow: row(files.D_noiserror) && { hasResult: row(files.D_noiserror).hasResult, isError: row(files.D_noiserror).isError },
        eRow: row(files.E_order) && { hasResult: row(files.E_order).hasResult },
        fRow: row(files.F_error) && { isError: row(files.F_error).isError },
        scopeChildren: scope.map((f) => f.split('/').pop()),
        mixedFiles: mixed.map((e) => e.file.split('/').pop()),
        mixedSatisfiedCount: mixed.filter((e) => e.hasResult && e.isError === false).length,
      }))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    // A GOOD: a real child read, strictly paired, explicit isError:false — satisfied.
    expect(doc.satisfied.A).toBe(true)
    // B (D-01): a fully-paired PARENT read never satisfies the child claim.
    expect(doc.satisfied.B).toBe(false)
    // C (D-02a): id-less call + unrelated id-less result — null===null launder gone.
    expect(doc.satisfied.C).toBe(false)
    expect(doc.cRow).toEqual({ hasResult: false, callId: null })
    // D (D-02c): paired (id+order hold) but NO isError flag — the pair EXISTS but
    // success is UNPROVEN: isError stays null, and `isError === false` never holds.
    expect(doc.satisfied.D).toBe(false)
    expect(doc.dRow).toEqual({ hasResult: true, isError: null })
    // E (D-02b): result BEFORE the call — order proven wrong, unpaired.
    expect(doc.satisfied.E).toBe(false)
    expect(doc.eRow).toEqual({ hasResult: false })
    // F (control): explicit isError:true — paired but errored, unsatisfied.
    expect(doc.satisfied.F).toBe(false)
    expect(doc.fRow).toEqual({ isError: true })
    // G: id mismatch; H: call WITHOUT seq = order unproven — both unpaired.
    expect(doc.satisfied.G).toBe(false)
    expect(doc.satisfied.H).toBe(false)
    // D-01 partition: ONLY the two child-scoped files are in scope; the parent log
    // is excluded, and mixed parent+child pairs yield EXACTLY ONE satisfied pair
    // (from the child log).
    expect(doc.scopeChildren).toEqual(['a.jsonl', 'c-noid.jsonl'])
    expect(doc.mixedFiles).toEqual(['a.jsonl'])
    expect(doc.mixedSatisfiedCount).toBe(1)
  })

  // R2-03 (MINOR): rc2 asserts the resolve triple on BOTH probed targets
  // (omo-explore AND concerto); the legacy concerto-only registry retired with
  // the leg at the T12b flip (pinned gone below).
  it('R2-03: rc2 registry covers resolve-concerto-* and the driver asserts every resolved target', () => {
    const probe = `
      import { requiredCheckIdsFor } from ${JSON.stringify(DRIVER)}
      const rc2 = requiredCheckIdsFor('fresh-rc2')
      const legacy = requiredCheckIdsFor('fresh-legacy')
      const triple = (t) => ['resolve-' + t + '-not-threw', 'resolve-' + t + '-not-broken', 'resolve-' + t + '-present']
      console.log(JSON.stringify({
        rc2Concerto: triple('concerto').filter((id) => !rc2.includes(id)),
        rc2Explore: triple('omo-explore').filter((id) => !rc2.includes(id)),
        legacyRegistryLen: legacy.length,
      }))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    expect(doc.rc2Concerto).toEqual([])
    expect(doc.rc2Explore).toEqual([])
    expect(doc.legacyRegistryLen).toBe(0)
    const text = readFileSync(DRIVER, 'utf8')
    // every row the probe answered gets the triple (no resolved-but-unasserted target):
    expect(text).toContain('resolve-${targetId}-not-threw')
    expect(text).toContain('resolved.map((r) => String(r.targetId))')
  })

  // R2-05 (INFO): PROBE_JS byte-hash anchor + protocol marker counts — semantic
  // rewrites of the probe (parse-clean but different) now trip this smoke pin;
  // any intentional change MUST re-register the hash + rerun both RAW legs.
  it('R2-05: PROBE_JS carries its registered byte-hash and protocol markers', () => {
    const probe = `
      import { createHash } from 'node:crypto'
      import { PROBE_JS } from ${JSON.stringify(DRIVER)}
      const count = (s) => PROBE_JS.split(s).length - 1
      console.log(JSON.stringify({
        sha256: createHash('sha256').update(PROBE_JS).digest('hex'),
        markers: {
          mark: count('FRESH-PROBE-JSON='),
          postSettle: count('postSettle'),
          resolveTargets: count('resolveTargets'),
          agentCreated: count('agent/created'),
        },
      }))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    // byte-exact anchor (b2-fix2 registration; measured 2025-11-16):
    expect(doc.sha256).toBe('d4e055b5770098d5be568ae98ed4ebc9ff0b1c852c6ff863af6b4585123a9707')
    expect(doc.markers.mark).toBeGreaterThanOrEqual(1)
    expect(doc.markers.postSettle).toBeGreaterThanOrEqual(2)
    expect(doc.markers.resolveTargets).toBeGreaterThanOrEqual(2)
    expect(doc.markers.agentCreated).toBeGreaterThanOrEqual(2)
  })

  // R2-06 (INFO): probe-service-face-legacy-registered was a tautological
  // registration check COUNTED in the 37; it is now a NOTE printed outside the
  // ledger (never counted in checks/floor/registry).
  it('R2-06: the retired service-face probe registration stays a NOTE, out of ledger+registry', () => {
    const text = readFileSync(DRIVER, 'utf8')
    expect(text).not.toMatch(/A\.check\(\s*'probe-service-face-legacy-registered'/)
    expect(text).toContain('NOTE probe-service-face-legacy-registered')
    const probe = `
      import { requiredCheckIdsFor } from ${JSON.stringify(DRIVER)}
      console.log(JSON.stringify({
        legacyHasOldId: requiredCheckIdsFor('fresh-legacy').includes('probe-service-face-legacy-registered'),
        rc2HasOldId: requiredCheckIdsFor('fresh-rc2').includes('probe-service-face-legacy-registered'),
      }))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    expect(doc.legacyHasOldId).toBe(false)
    expect(doc.rc2HasOldId).toBe(false)
  })
})

// ── P7-T9 批3 pins (F01/F02/F04 + R1-F4/F05 retirement) ──────────────────────
// F01: the lane map the driver hands the boot must be keyed by the ELEVEN OWNED ROLE IDS
//      (concerto + the ten roster role ids). presetIds ('omo-explore') are rejected by the
//      plugin's own pre-flight, which is why the table is pinned here rather than trusted.
// F02: the `mock-lane-map-env-passed` judgement is validateLaneMap(map) against that table
//      — the two mutations the review demanded (drop one seat / swap a key to its presetId)
//      are pinned as FAILS, not as prose.
// R1-F4/R2-F05: the retired static-patch stamping stays retired — the leg carries no
//      `mockRolePairs` and the run path never calls stampLanes on the installed patch.
// R1-F5: artifact discovery names the ambiguity instead of silently picking one tarball.
describe('P7-T9 批3: the owned-role lane map and the retired stamp path', () => {
  it('the leg map covers exactly the 11 owned role ids with distinct well-formed lanes', () => {
    const probe = `
      import { LEGS, OWNED_MOCK_ROLES, buildLaneMap, validateLaneMap } from ${JSON.stringify(DRIVER)}
      const leg = LEGS[0]
      console.log(JSON.stringify({
        owned: OWNED_MOCK_ROLES,
        keys: Object.keys(leg.mockLaneMap),
        problems: validateLaneMap(leg.mockLaneMap),
        noPairs: leg.mockRolePairs === undefined,
        bootEnvHasBoth: true,
      }))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    expect(doc.owned).toHaveLength(11)
    expect(doc.owned[0]).toBe('concerto')
    expect(new Set(doc.owned).size).toBe(11)
    // the exact key set — no presetIds, no missing seat
    expect([...doc.keys].sort()).toEqual([...doc.owned].sort())
    expect(doc.problems).toEqual([])
    // F02 mutation 1 — delete one seat's mapping ⇒ the judgement goes RED by name
    const dropped = { ...Object.fromEntries(doc.owned.map((role: string) => [role, `lane-${role}`])) }
    delete dropped['librarian']
    // F02 mutation 2 — swap ONE role key for its presetId ⇒ RED, and it says why
    const presetKey = { ...Object.fromEntries(doc.owned.map((role: string) => [role, `lane-${role}`])) }
    delete presetKey['explore']
    presetKey['omo-explore'] = 'lane-explore'
    const src = `
      import { validateLaneMap } from ${JSON.stringify(DRIVER)}
      console.log(JSON.stringify({
        dropped: validateLaneMap(${JSON.stringify(dropped)}),
        presetKey: validateLaneMap(${JSON.stringify(presetKey)}),
        dup: validateLaneMap({ ...${JSON.stringify(Object.fromEntries(doc.owned.map((role: string) => [role, 'one-lane'])))} }),
        malformed: validateLaneMap({ ...${JSON.stringify(Object.fromEntries(doc.owned.map((role: string) => [role, 'good'])))}, librarian: 'bad lane!' }),
      }))
    `
    const r2 = spawnSync(process.execPath, ['--input-type=module', '-e', src], { encoding: 'utf8', timeout: 30_000 })
    expect(r2.status, r2.stderr).toBe(0)
    const doc2 = JSON.parse(r2.stdout.trim().split('\n').at(-1)!)
    expect(doc2.dropped.some((p: string) => p.includes('missing owned role(s): [librarian]'))).toBe(true)
    expect(doc2.presetKey.some((p: string) => p.includes("role key(s) the plugin does not own: [omo-explore]"))).toBe(true)
    expect(doc2.presetKey.some((p: string) => p.includes('missing owned role(s): [explore]'))).toBe(true)
    expect(doc2.dup.filter((p: string) => p.includes('share lane')).length).toBeGreaterThanOrEqual(10)
    expect(doc2.malformed.some((p: string) => p.includes("lane for 'librarian' is malformed"))).toBe(true)
  })

  it('the retired stamp path stays retired and artifact discovery refuses to guess', () => {
    const driverSrc = readFileSync(DRIVER, 'utf8')
    // assembled so this file's own text can never satisfy the needle it looks for
    const stampCall = ['stamp', 'Lanes'].join('') + '(declPatch'
    expect(driverSrc.includes(stampCall)).toBe(false)
    expect(driverSrc.includes(['mock', 'RolePairs'].join(''))).toBe(false)
    expect(driverSrc.includes('AMBIGUOUS artifact')).toBe(true)
    // scoped to artifact discovery: the installed-release scan elsewhere may sort, but a
    // candidate TARBALL must never be picked silently (R1-F5)
    const fnStart = driverSrc.indexOf('function selectArtifact(')
    const fnText = driverSrc.slice(fnStart, driverSrc.indexOf('function resolveArtifact('))
    expect(fnStart).toBeGreaterThan(-1)
    expect(fnText.includes(['.sort()[', '0]'].join(''))).toBe(false)
    expect(fnText.includes('mtimeMs')).toBe(true)
  })
})

// ── P7-T9 批3b: the artifact selection rule and the entry guard ───────────────
// (2) selection is ONE rule — exactly one tarball, or a named AMBIGUOUS with nothing
//     picked; mtime only ever DESCRIBES candidates. Tested against fixture directories so
//     the post-rebuild state (two tarballs in .omo/dist) is exercised for real.
// (3) with no usable artifact the installer must never be spawned: an empty
//     OMO_INSTALL_ARTIFACT falls through to the installer's own download / legacy arms, and
//     this acceptance face must not reach them. Probed by RUNNING the driver — the leg must
//     stop before any install bytes exist.
describe('P7-T9 批3b: artifact selection and the pre-spawn entry guard', () => {
  it('selectArtifact takes the single tarball, and names ambiguity instead of picking', () => {
    const probe = `
      import { mkdtempSync, writeFileSync, utimesSync } from 'node:fs'
      import { join } from 'node:path'
      import { tmpdir } from 'node:os'
      import { selectArtifact } from ${JSON.stringify(DRIVER)}
      const empty = mkdtempSync(join(tmpdir(), 'b4-empty-'))
      const one = mkdtempSync(join(tmpdir(), 'b4-one-'))
      writeFileSync(join(one, 'oh-my-opendsh-0.2.1-aaaaaaa.tar.gz'), 'x')
      const two = mkdtempSync(join(tmpdir(), 'b4-two-'))
      writeFileSync(join(two, 'oh-my-opendsh-0.2.1-aaaaaaa.tar.gz'), 'x')
      writeFileSync(join(two, 'oh-my-opendsh-0.2.2-bbbbbbb.tar.gz'), 'y')
      // make the second one the NEWER build: an mtime rule would silently prefer it
      utimesSync(join(two, 'oh-my-opendsh-0.2.2-bbbbbbb.tar.gz'), new Date('2026-12-16T00:00:00Z'), new Date('2026-12-16T00:00:00Z'))
      utimesSync(join(two, 'oh-my-opendsh-0.2.1-aaaaaaa.tar.gz'), new Date('2026-01-01T00:00:00Z'), new Date('2026-01-01T00:00:00Z'))
      console.log(JSON.stringify({
        emptyDir: selectArtifact(empty, {}),
        missingDir: selectArtifact(join(empty, 'no-such-dir'), {}),
        single: selectArtifact(one, {}),
        ambiguous: selectArtifact(two, {}),
        forced: selectArtifact(two, { FRESH_ARTIFACT: join(two, 'oh-my-opendsh-0.2.1-aaaaaaa.tar.gz') }),
      }))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    expect(doc.emptyDir.path).toBe('')
    expect(doc.emptyDir.note).toContain('no oh-my-opendsh-*.tar.gz')
    expect(doc.emptyDir.note).toContain('NO working-tree fall-back')
    expect(doc.missingDir.path).toBe('')
    expect(doc.single.path).toContain('oh-my-opendsh-0.2.1-aaaaaaa.tar.gz')
    expect(doc.single.note).toContain('exactly 1 candidate')
    // the rebuild state: nothing is picked, and BOTH candidates are named
    expect(doc.ambiguous.path).toBe('')
    expect(doc.ambiguous.note).toContain('AMBIGUOUS artifact: 2 tarballs')
    expect(doc.ambiguous.note).toContain('oh-my-opendsh-0.2.1-aaaaaaa.tar.gz')
    expect(doc.ambiguous.note).toContain('oh-my-opendsh-0.2.2-bbbbbbb.tar.gz')
    expect(doc.ambiguous.note).toContain('FRESH_ARTIFACT=<path>')
    expect(doc.forced.path).toContain('oh-my-opendsh-0.2.1-aaaaaaa.tar.gz')
  })

  it('an unresolvable artifact stops the leg BEFORE the installer is ever invoked', () => {
    const evRoot = mkdtempSync(join(tmpdir(), 'b4-guard-'))
    const probe = spawnSync(process.execPath, [join(REPO_ROOT, 'scripts', 'fresh-install-drive.mjs')], {
      encoding: 'utf8',
      timeout: 180_000,
      env: {
        ...process.env,
        FRESH_ARTIFACT: join(evRoot, 'definitely-not-built.tar.gz'),
        FRESH_EVIDENCE_ROOT: evRoot,
      },
    })
    const out = `${probe.stdout ?? ''}${probe.stderr ?? ''}`
    // The leg is reported RED first (named rows in the ledger), then the throw guarantees no
    // installer process exists — which leaves the process on the INFRA exit code (1); a leg
    // that fails on product grounds exits 3. Neither may be green.
    expect([1, 3]).toContain(probe.status)
    expect(out).toContain('ARTIFACT-UNRESOLVED')
    expect(out).toContain('FAIL artifact-resolved')
    expect(out).toContain('FAIL artifact-entry-refused-before-installer')
    expect(out).toContain('PASS artifact-entry-short-circuits-before-installer')
    // the installer never ran: no install banner, and no install log carrier on disk
    expect(out).not.toContain('install mode:')
    expect(existsSync(join(evRoot, 'fresh-rc2', 'raw-install.log'))).toBe(false)
    rmSync(evRoot, { recursive: true, force: true })
  })
})

// ── P7-T9 批4: the seat tool name and the probe's negative proofs ─────────────
describe('P7-T9 批4: delegation by seat tool name and probe negative proofs', () => {
  it('the mock conductor delegates by the roster seat toolName, and the matchers keep the legacy alias', () => {
    const driverSrc = readFileSync(DRIVER, 'utf8')
    // roster.ts:10 — `id (== toolName == persona basename)`, so the artifact/activation face
    // exposes the seats as tools named by ROLE ID; the old call_omo_* spelling is only an alias.
    expect(driverSrc).toContain("const SEAT_TOOL_NAME = 'explore'")
    expect(driverSrc).toContain("name: SEAT_TOOL_NAME,")
    const aliasLine = driverSrc.slice(driverSrc.indexOf('DELEGATION_TOOL_ALIASES'), driverSrc.indexOf('DELEGATION_TOOL_ALIASES') + 120)
    expect(aliasLine).toContain("'explore'")
    expect(aliasLine).toContain(['call_omo_', 'explore'].join(''))
    // the two ledger ids that asserted the legacy spelling are RETIRED by name — a run that
    // re-introduced them (or silently kept asserting a name the face never carries) is a diff.
    expect(driverSrc).not.toContain(['f11-selfbuilt-face-carries', 'call_omo_explore'].join(''))
    expect(driverSrc).not.toContain(['wire-conductor-carries-', 'call_omo_explore'].join(''))
    expect(driverSrc).toContain('f11-selfbuilt-seat-face-carries-explore')
    expect(driverSrc).toContain('wire-conductor-carries-seat-tool-explore')
  })

  it('the probe is proven absence-sensitive and capability-free (registered ids)', () => {
    const driverSrc = readFileSync(DRIVER, 'utf8')
    for (const id of [
      'probe-face-assertions-sensitive-to-probe-absence',
      'probe-installed-payload-registers-zero-surfaces',
      'probe-absent-from-artifact-manifest',
    ]) {
      expect(driverSrc.split(id).length - 1).toBeGreaterThanOrEqual(2) // rule + registry entry
    }
    // the absence axis must be evaluated three ways, never assumed
    expect(driverSrc).toContain('probeFaceCount(null) === 0')
    expect(driverSrc).toContain('facesZeroed === 0')
    // the zero-surface row is a payload scan, not a word scan, and is pinned to the sandbox
    expect(driverSrc).toContain("f === 'package.json' || f === 'index.js'")
    expect(driverSrc).toContain('scannedRoot.startsWith(root)')
    expect(driverSrc).toContain("SURFACE_KINDS = ['hooks', 'commands', 'presets', 'teams', 'mcp', 'lsp', 'skills', 'agents']")
    // the manifest level is a real file read, and the probe must be absent from it
    expect(driverSrc).toContain('manifestPath = `${ARTIFACT_PATH}.manifest.json`')
    expect(driverSrc).toContain('!manifestText.includes(PROBE_PKG)')
  })
})

// ── P7-T9 批5: F11 re-scope, the four-class schema table, the seat matrix ═════
describe('P7-T9 批5: F11 adjudication, class schema and the 10-seat matrix', () => {
  it('the three F11 counter-examples all turn red, and every class predicate bites', () => {
    const probe = `
      import { conductorFaceSatisfied, nonMemberFaceSatisfied, seatFaceSatisfied, SEAT_TOOL_NAMES, SEAT_CLASS } from ${JSON.stringify(DRIVER)}
      const conductor = ['team_task_create', 'team_task_get', 'team_task_list', 'team_task_update',
        'explore', 'atlas', 'hephaestus', 'multimodal-looker', 'bash', 'read']
      console.log(JSON.stringify({
        intact: conductorFaceSatisfied(conductor),
        // 反例 1: strip the conductor's task tools ⇒ the Team-member contract is broken
        dropTaskTools: conductorFaceSatisfied(conductor.filter((n) => !n.startsWith('team_task_'))),
        // 反例 2: strip the seat/delegation face ⇒ the Team tools now DO shadow the seats
        dropSeatFace: conductorFaceSatisfied(conductor.filter((n) => !SEAT_TOOL_NAMES.includes(n))),
        // 反例 3: inject a task tool into a non-member child face ⇒ Team leak into a seat
        childClean: nonMemberFaceSatisfied(['read', 'bash', 'glob']),
        childInjected: nonMemberFaceSatisfied(['read', 'bash', 'team_task_create']),
        workerGood: seatFaceSatisfied('hephaestus', ['edit', 'write', 'read', 'bash']),
        workerNoEdit: seatFaceSatisfied('hephaestus', ['write', 'read', 'bash']),
        workerWithDelegation: seatFaceSatisfied('hephaestus', ['edit', 'write', 'explore', 'atlas']),
        orchestratorGood: seatFaceSatisfied('atlas', ['explore', 'hephaestus', 'oracle', 'bash']),
        orchestratorThin: seatFaceSatisfied('atlas', ['explore', 'bash']),
        lookerGood: seatFaceSatisfied('multimodal-looker', ['read', 'read_image', 'glob']),
        lookerWithEdit: seatFaceSatisfied('multimodal-looker', ['read', 'read_image', 'edit']),
        lookerNoImage: seatFaceSatisfied('multimodal-looker', ['read', 'glob']),
        readonlyGood: seatFaceSatisfied('oracle', ['read', 'glob', 'grep']),
        readonlyWithWrite: seatFaceSatisfied('oracle', ['read', 'write']),
        readonlyWithSeat: seatFaceSatisfied('oracle', ['read', 'explore']),
        seatCount: SEAT_TOOL_NAMES.length,
        classes: SEAT_CLASS,
      }))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    expect(doc.intact).toBe(true)
    expect(doc.dropTaskTools).toBe(false)
    expect(doc.dropSeatFace).toBe(false)
    expect(doc.childClean).toBe(true)
    expect(doc.childInjected).toBe(false)
    expect([doc.workerGood, doc.orchestratorGood, doc.lookerGood, doc.readonlyGood]).toEqual([true, true, true, true])
    expect([doc.workerNoEdit, doc.workerWithDelegation, doc.orchestratorThin, doc.lookerWithEdit, doc.lookerNoImage, doc.readonlyWithWrite, doc.readonlyWithSeat])
      .toEqual([false, false, false, false, false, false, false])
    // the class table is the roster's, not the driver's invention
    expect(doc.seatCount).toBe(10)
    expect(Object.values(doc.classes).filter((c) => c === 'read-only').length).toBe(6)
    expect(Object.values(doc.classes).filter((c) => c === 'worker').length).toBe(2)
    expect(doc.classes['atlas']).toBe('orchestrator')
    expect(doc.classes['multimodal-looker']).toBe('allowlist')
  })

  it('the ledger carries the re-scoped F11 and the matrix ids (and retired the old absence rule)', () => {
    const driverSrc = readFileSync(DRIVER, 'utf8')
    expect(driverSrc).toContain("'wire-f11-team_task_present@conductor'")
    expect(driverSrc).toContain("'wire-team_task_absent@*'")
    for (const cls of ['read-only', 'worker', 'orchestrator', 'allowlist']) {
      expect(driverSrc).toContain(`'wire-${cls}-face@*'`)
      expect(driverSrc).toContain(`case '${cls}'`.replace("'read-only'", "'read-only'"))
    }
    expect(driverSrc).not.toContain(['wire-f11-team_task_absent', '@*'].join(''))
    for (const id of ['mock-lane-covers-all-seat-lanes', 'wire-faces-cover-all-seat-lanes', 'delegation-invokes-cover-all-seats',
      'reinstall-idempotent-rc0', 'reinstall-zero-drift', 'reinstall-nested-cwd-rc0', 'restart-boot-ready', 'restart-plugin-load-replayed',
      'corrupt-artifact-rc-nonzero', 'corrupt-artifact-named-failure', 'corrupt-artifact-wrote-nothing']) {
      expect(driverSrc.split(id).length - 1).toBeGreaterThanOrEqual(2) // rule + emission
    }
    // the 10 seats are delegated in ONE parallel batch, keyed by the lane map's lane names
    expect(driverSrc).toContain('...SEAT_FAN_OUT_TAIL.map((seat) => ({')
    expect(driverSrc).toContain('leg.mockLaneMap[seat]')
  })
})

// ── P7-T9 批6: the 11-seat fan-out, the drift decomposition and the bundle arms ═
describe('P7-T9 批6: 11-preset enumeration, drift decomposition, SEC-4 bundle arms', () => {
  it('the fan-out is sequential (the parallel batch hit the host\'s concurrent-session cap)', () => {
    const driverSrc = readFileSync(DRIVER, 'utf8')
    expect(driverSrc).not.toContain(["{ type: 'tool_calls', calls:", ' SEAT_TOOL_NAMES'].join(''))
    expect(driverSrc.split("type: 'tool_call', name: seat,").length - 1).toBe(1)
    expect(driverSrc).toContain('const RESOLVE_TARGET_IDS')
    expect(driverSrc).toContain("RESOLVE_TARGET_IDS = ['concerto', ...SEAT_TOOL_NAMES.map((seat) => `omo-${seat}`)]")
    expect(driverSrc).toContain("OMO_FRESH_PROBE_TARGETS: leg.shape === E2E_SHAPE_ACTIVATION ? RESOLVE_TARGET_IDS.join(',')")
    expect(driverSrc).toContain('...RESOLVE_TARGET_IDS.flatMap((t) => [`resolve-${t}-not-threw`')
    for (const retired of ['resolve-omo-explore-not-threw', 'resolve-concerto-not-threw']) {
      expect(driverSrc).not.toContain(retired) // the hand-written pairs were replaced by the generated rows
    }
  })
  it('the 11 targets really are concerto + omo-<seat> for every seat', () => {
    const probe = `
      import { RESOLVE_TARGET_IDS, SEAT_TOOL_NAMES } from ${JSON.stringify(DRIVER)}
      console.log(JSON.stringify({ n: RESOLVE_TARGET_IDS.length, ids: RESOLVE_TARGET_IDS, seats: SEAT_TOOL_NAMES }))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    expect(doc.n).toBe(11)
    expect(doc.seats.length).toBe(10)
    expect(doc.ids[0]).toBe('concerto')
    expect(doc.ids.slice(1).sort()).toEqual(doc.seats.map((x: string) => `omo-${x}`).sort())
    // the two seats that never started in 批5 are enumerated here, so a registration gap
    // would show up as a NAMED red instead of a silently unasserted target
    for (const t of ['omo-sisyphus-junior', 'omo-prometheus']) expect(doc.ids).toContain(t)
  })
  it('zero-drift compares the installer with ITSELF, and the runtime is named as a second writer', () => {
    const driverSrc = readFileSync(DRIVER, 'utf8')
    expect(driverSrc).toContain("A.check('reinstall-zero-drift', patchAfter === patchText &&")
    expect(driverSrc).not.toContain("A.check('reinstall-zero-drift', patchAfter === patchBefore &&")
    // 批8 (R2-R3-B4-04): the second writer is MEASURED, not assumed — the row is green when
    // the runtime writes AND when it does not, and only a shrink between passes is red.
    expect(driverSrc).toContain("A.check('reinstall-runtime-write-is-measured-or-absent', patchBefore.length >= patchText.length,")
    expect(driverSrc).toContain('second writer OBSERVED=none')
    expect(driverSrc).toContain("installed-cordis.patch.yml.post-reinstall")
    expect(driverSrc).toContain("installed-cordis.patch.yml.pre-reinstall")
  })
  it('the bundle arms are measured with per-arm isolation, and the corrupt row needs an error: pair', () => {
    const driverSrc = readFileSync(DRIVER, 'utf8')
    for (const id of ['bundle-on-refuses-before-write', 'bundle-on-named-refusal', 'bundle-on-wrote-nothing', 'bundle-template-pair-arm-installs']) {
      expect(driverSrc.split(id).length - 1).toBeGreaterThanOrEqual(2)
    }
    expect(driverSrc).not.toContain(['bundle-open-arm-measured-or-refused', '-on-artifact-face'].join(''))
    expect(driverSrc).toContain("HOME: home2, DSH_HOME: dsh2")           // the ON arm cannot lean on the main run's writes
    expect(driverSrc).toContain("'@deepseek-ai/dsh-codex'")
    expect(driverSrc).toContain("filter((l) => l.startsWith('error:'))")  // tightened corrupt witness
    expect(driverSrc).toContain('/nothing has been written/i.test(l)')
    expect(driverSrc).toContain("corruptNamed.some((l) => l.includes(corruptTarName))")
  })
  it('per-seat attribution is unique to the seat\'s own child session, parent quotes excluded', () => {
    const driverSrc = readFileSync(DRIVER, 'utf8')
    expect(driverSrc).toContain('child-session-attribution@')
    expect(driverSrc).toContain("const conductorSession = laneOwner.get('conductor')")
    expect(driverSrc).toContain('const childHolders = holders.filter((f) => f !== conductorSession)')
    expect(driverSrc).toContain('childHolders.length === 1 && childHolders[0] === own')
    expect(driverSrc).toContain('`${seat.toUpperCase()}-FINDINGS`')
  })
})

// ── P7-T9 批7 (D-1): the attribution settle wait, proven hermetically ══════════
describe('P7-T9 批7: the per-seat settle wait is deterministic, not machine-speed dependent', () => {
  it('an un-landed return reads red immediately, settles when it lands, and names the straggler on timeout', () => {
    const dir = mkdtempSync(join(tmpdir(), 'omo-attr-'))
    try {
      const probe = join(dir, 'probe.mjs')
      writeFileSync(probe, `
        import { pathToFileURL } from 'node:url'
        import { writeFileSync, appendFileSync } from 'node:fs'
        import { join } from 'node:path'
        const { readAttribution, waitForAttribution } = await import(pathToFileURL(${JSON.stringify(DRIVER)}).href)
        const dir = ${JSON.stringify(dir)}
        const NL = String.fromCharCode(10)
        const laneMap = { concerto: 'conductor', explore: 'explore', hephaestus: 'lane-hephaestus', oracle: 'lane-oracle' }
        const seatReturns = { explore: 'EXPLORE-FINDINGS', hephaestus: 'HEPHAESTUS-FINDINGS', oracle: 'ORACLE-FINDINGS' }
        // conductor transcript QUOTES every relayed finding (must never count as a holder)
        writeFileSync(join(dir, 'session-parent.jsonl.jsonl'), '{"system":"MOCKROLE=conductor","text":"EXPLORE-FINDINGS HEPHAESTUS-FINDINGS"}' + NL)
        // explore: its own session exists and its return marker has already landed
        writeFileSync(join(dir, 'session-explore.jsonl.jsonl'), '{"system":"MOCKROLE=explore","text":"EXPLORE-FINDINGS m1"}' + NL)
        // hephaestus: session exists, return lands only 1.2s later — the slow-machine case
        writeFileSync(join(dir, 'session-hep.jsonl.jsonl'), '{"system":"MOCKROLE=lane-hephaestus","text":"working"}' + NL)
        setTimeout(() => appendFileSync(join(dir, 'session-hep.jsonl.jsonl'), '{"text":"HEPHAESTUS-FINDINGS m2"}' + NL), 1200)
        // oracle: session never returns — must be a NAMED timeout red
        const immediate = readAttribution(dir, laneMap, seatReturns)
        const noWait = await waitForAttribution(dir, laneMap, seatReturns, 0, 100)
        const settled = await waitForAttribution(dir, laneMap, seatReturns, 2500, 200)
        console.log(JSON.stringify({
          immediate: immediate.rows.map((r) => ({ lane: r.lane, landed: r.landed, ok: r.ok, holders: r.holders.length })),
          noWait: { settled: noWait.settled, missing: noWait.missing, waitedMs: noWait.waitedMs },
          settled: { settled: settled.settled, missing: settled.missing, waitedMs: settled.waitedMs,
            rows: settled.rows.map((r) => ({ lane: r.lane, landed: r.landed, ok: r.ok, childHolders: r.childHolders.length })) },
        }))
      `)
      const r = spawnSync(process.execPath, [probe], { encoding: 'utf8', timeout: 30_000 })
      expect(r.status, r.stderr).toBe(0)
      const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
      const byLane = Object.fromEntries(doc.immediate.map((x: any) => [x.lane, x]))
      // (1) the D-1 failure form, reproduced on demand: with no settle, a session whose
      //     return has not landed yet reads as NOT landed and NOT ok — the 批6 red shape.
      expect(byLane['lane-hephaestus'].landed).toBe(false)
      expect(byLane['lane-hephaestus'].ok).toBe(false)
      // (2) the quoted parent copy never makes a seat look ok: explore holds its own marker
      //     in exactly one CHILD session even though the parent transcript also carries it.
      expect(byLane.explore.landed).toBe(true)
      expect(byLane.explore.ok).toBe(true)
      expect(byLane.explore.holders).toBe(2)
      // (3) removing the wait = the named-straggler form (this is the mutant shape)
      expect(doc.noWait.settled).toBe(false)
      expect(doc.noWait.missing.sort()).toEqual(['hephaestus@lane-hephaestus', 'oracle@lane-oracle'])
      // (4) the bounded wait turns the slow flush green and still names the true straggler
      expect(doc.settled.settled).toBe(false)
      expect(doc.settled.missing).toEqual(['oracle@lane-oracle'])
      expect(doc.settled.waitedMs).toBeGreaterThanOrEqual(1000)
      const s = Object.fromEntries(doc.settled.rows.map((x: any) => [x.lane, x]))
      expect(s['lane-hephaestus'].landed).toBe(true)
      expect(s['lane-hephaestus'].ok).toBe(true)
      expect(s['lane-hephaestus'].childHolders).toBe(1)
      expect(s['lane-oracle'].ok).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 30_000)
  it('批8: the mock summary is anchored to all ten notices and the teardown waits on the live tree', () => {
    const driverSrc = readFileSync(DRIVER, 'utf8')
    // (1) the mock contract: SUMMARY carries the ALL-OF anchor over every seat's settlement
    //     needle plus a holdText, so the conductor cannot summarise with a child running.
    expect(driverSrc).toContain('anchorTexts: SEAT_TOOL_NAMES.map((seat) => SEAT_RETURN_MARKERS[seat])')
    expect(driverSrc).toContain('holdText: `HOLD-WAITING-SEAT-NOTICES')
    // one needle source for the mock anchor and the driver wait — they cannot drift apart
    expect(driverSrc).toContain('const SEAT_RETURN_MARKERS = Object.fromEntries(SEAT_TOOL_NAMES.map((seat) => [seat, `${seat.toUpperCase()}-FINDINGS`]))')
    expect(driverSrc).toContain('waitForLiveSettlement(dshHome, leg.mockLaneMap, SEAT_RETURN_MARKERS, liveTimeoutMs)')
    // (2) the wait precedes the whole teardown matrix (stop / restart / re-install / corrupt /
    //     bundle arms) — the anchor below is the matrix header, and the wait is emitted above it
    const waitAt = driverSrc.indexOf("A.check('live-settlement-before-teardown'")
    const matrixAt = driverSrc.indexOf('the T7 capability matrix, driven here and asserted per row')
    const stopAt = driverSrc.indexOf('await stopDsh(boot.child)')
    expect(waitAt, 'the live-settlement row must exist').toBeGreaterThan(0)
    expect(waitAt).toBeLessThan(matrixAt)
    expect(waitAt).toBeLessThan(stopAt)
    // (3) the archive is refreshed with STABLE names into a wiped directory, and proven equal
    expect(driverSrc).toContain("const archDir = join(ev, 'sessions-live')")
    expect(driverSrc).toContain("A.check('ev-archive-mirrors-live-sessions'")
    // (4) the three new rows are ledger-required
    for (const id of ['live-settlement-before-teardown', 'ev-archive-mirrors-live-sessions', 'seat-fan-out-order-matches']) {
      expect(driverSrc.split(id).length - 1, id).toBeGreaterThanOrEqual(2)
    }
    // (5) the seat-order arm comes from one env switch over the same seat list
    expect(driverSrc).toContain("process.env.FRESH_SEAT_ORDER === 'reverse'")
    expect(driverSrc).toContain('SEAT_TOOL_NAMES.filter((seat) => seat !== SEAT_TOOL_NAME).reverse()')
    expect(driverSrc).toContain('const SEAT_EXPECTED_ORDER = [SEAT_TOOL_NAME, ...SEAT_FAN_OUT_TAIL]')
    // the seat-order claim is exact-order equality against the transcript, not "some order"
    expect(driverSrc).toContain('seen.length === SEAT_EXPECTED_ORDER.length && seen.every((n, i) => n === SEAT_EXPECTED_ORDER[i])')
    // and the stale local needle variable must never come back (it caused a ReferenceError run)
    expect(driverSrc).not.toContain('returnMarker=${seatReturns[row.seat]}')
    // (6) R2-R3-B4-04: the second-writer row is conditional, not an assumption
    expect(driverSrc).toContain("A.check('reinstall-runtime-write-is-measured-or-absent', patchBefore.length >= patchText.length,")
    expect(driverSrc).not.toContain("A.check('reinstall-runtime-writes-to-patch', patchBefore !== patchText,")
    // (7) R2-R3-B4-02: one counting caliber — the floor compares against DISTINCT ids and the
    //     SUMMARY reports the same number it floors on
    expect(driverSrc).toContain("const distinct = new Set(present).size")
    expect(driverSrc).toContain("A.check('leg-check-count-floor', distinct >= floor,")
    expect(driverSrc).toContain('SUMMARY checks=${distinct} distinct=${distinct} rows=${A.rows.length} floor=${floor}')
    // (8) R1-R3-03: the probe-face row is renamed to what it measures, wire face keeps F11
    expect(driverSrc).toContain("A.check(`f11-probe-face-captured-no-team-task@${tag}`, names.length > 0,")
    expect(driverSrc).not.toContain("A.check(`f11-team_task_absent@${tag}`")
    expect(driverSrc).toContain("'wire-f11-team_task_present@conductor'")
    // (9) R1-R3-02: each bundle arm gets its own install root and the witness reads it
    expect(driverSrc).toContain("const root2 = join(root, `${name}-install-root`)")
    expect(driverSrc).toContain("OMO_INSTALL_ROOT: root2")
    expect(driverSrc).toContain('existsSync(root2)')
    // (10) R2-R3-B4-05: the SEC-4 scope is stated where the claim is made
    expect(driverSrc).toContain('the SEC-4 pre-check reads the WEB profile')
  })
  it('the driver asserts the settle outcome as its own named row', () => {
    const driverSrc = readFileSync(DRIVER, 'utf8')
    expect(driverSrc).toContain("A.check('seat-returns-landed-before-attribution', attr.settled,")
    expect(driverSrc).toContain("stragglers=[${attr.missing.join(',')}]")
    expect(driverSrc).toContain('await waitForAttribution(dshHome, leg.mockLaneMap, SEAT_RETURN_MARKERS, attrTimeoutMs, 1000, liveListFn)')
    // 批8 (RULING-T9-D1): the verdict must never be decided on the archived copy again.
    expect(driverSrc).not.toContain('waitForAttribution(ev, leg.mockLaneMap, seatReturns, attrTimeoutMs)')
    expect(driverSrc).toContain('Number(process.env.FRESH_ATTR_SETTLE_MS ?? 180_000)')
    expect(driverSrc).not.toContain("const sessionTexts = new Map(sessionFiles.map((f) => [f, readFileSync(join(ev, f), 'utf8')]))")
  })
})


// ── P7-T9 批8 (RULING-T9-D1 (c)): the driver-vs-archive counter-examples, hermetic ──
// The ruling requires two shapes: an archived copy frozen at the title page while the LIVE
// transcript keeps appending must turn GREEN, and a seat whose response never arrives must go
// red by NAMED timeout. A third shape (a marker present but the turn never closed) must also
// stay red: the settlement wait is marker AND assistant/message AND turn/end, never the marker
// alone, so archiving a transcript that only reached its title page can never pass.
describe('P7-T9 批8: live-tree settlement vs the archived copy', () => {
  it('the copy reads red where the live tree reads green, and an unclosed turn never settles', () => {
    const dir = mkdtempSync(join(tmpdir(), 'omo-live-'))
    try {
      const probe = join(dir, 'probe.mjs')
      writeFileSync(probe, `
        import { pathToFileURL } from 'node:url'
        import { mkdirSync, writeFileSync, appendFileSync, readFileSync } from 'node:fs'
        import { join } from 'node:path'
        const D = await import(pathToFileURL(${JSON.stringify(DRIVER)}).href)
        const NL = String.fromCharCode(10)
        const dir = ${JSON.stringify(dir)}
        const live = join(dir, 'live')
        const sessions = join(live, 'sessions')
        mkdirSync(sessions, { recursive: true })
        const laneMap = { concerto: 'conductor', explore: 'explore', hephaestus: 'lane-hephaestus', oracle: 'lane-oracle' }
        const markers = { explore: 'EXPLORE-FINDINGS', hephaestus: 'HEPHAESTUS-FINDINGS', oracle: 'ORACLE-FINDINGS' }
        // conductor transcript, deliberately in REVERSE delegation order
        writeFileSync(join(sessions, 'cond.jsonl'), [
          '{"type":"system/message","data":{"content":"MOCKROLE=conductor"}}',
          '{"type":"tool/call","seq":3,"data":{"name":"oracle","arguments":"{}"}}',
          '{"type":"tool/call","seq":4,"data":{"name":"hephaestus","arguments":"{}"}}',
          '{"type":"tool/call","seq":2,"data":{"name":"explore","arguments":"{}"}}',
        ].join(NL) + NL)
        // explore: fully settled
        writeFileSync(join(sessions, 'exp.jsonl'), [
          '{"type":"system/message","data":{"content":"MOCKROLE=explore"}}',
          '{"type":"assistant/message","data":{"content":"EXPLORE-FINDINGS m1"}}',
          '{"type":"turn/end","data":{"turn":1}}',
        ].join(NL) + NL)
        // hephaestus: only the title page right now; the live file appends 1.2s later
        writeFileSync(join(sessions, 'hep.jsonl'), '{"type":"system/message","data":{"content":"MOCKROLE=lane-hephaestus"}}' + NL)
        // oracle: the marker landed but the turn NEVER closes — must not count as settled
        writeFileSync(join(sessions, 'ora.jsonl'), [
          '{"type":"system/message","data":{"content":"MOCKROLE=lane-oracle"}}',
          '{"type":"assistant/message","data":{"content":"ORACLE-FINDINGS m3"}}',
        ].join(NL) + NL)
        setTimeout(() => appendFileSync(join(sessions, 'hep.jsonl'),
          '{"type":"assistant/message","data":{"content":"HEPHAESTUS-FINDINGS m2"}}' + NL + '{"type":"turn/end","data":{"turn":1}}' + NL), 1200)
        // the ARCHIVE, frozen at the title page: this is what the 批7 driver read
        const ev = join(dir, 'ev')
        mkdirSync(ev, { recursive: true })
        for (const f of ['cond', 'exp', 'hep', 'ora']) {
          writeFileSync(join(ev, 'session-' + f + '.jsonl.jsonl'), readFileSync(join(sessions, f + '.jsonl'), 'utf8'))
        }
        const liveListFn = (d) => D.listLiveSessionFiles(d).map((f) => [f, f])
        const copySnap = D.readAttribution(ev, laneMap, markers)
        const liveNoWait = D.readAttribution(live, laneMap, markers, liveListFn)
        const liveWait = await D.waitForLiveSettlement(live, laneMap, markers, 5000, 200)
        const liveAttr = await D.waitForAttribution(live, laneMap, markers, 5000, 200, liveListFn)
        const byLane = (rows) => Object.fromEntries(rows.map((r) => [r.lane, r]))
        console.log(JSON.stringify({
          copyHep: byLane(copySnap.rows)['lane-hephaestus'],
          liveHepBefore: byLane(liveNoWait.rows)['lane-hephaestus'],
          liveWait: { settled: liveWait.settled, waitedMs: liveWait.waitedMs, missing: liveWait.missing, order: liveWait.toolCallOrder },
          liveAttr: { settled: liveAttr.settled, hep: byLane(liveAttr.rows)['lane-hephaestus'] },
          fileCount: liveWait.fileCount,
        }))
      `)
      const r = spawnSync(process.execPath, [probe], { encoding: 'utf8', timeout: 40_000 })
      expect(r.status, r.stderr).toBe(0)
      const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
      // (1) the copy shape: hephaestus has no marker in the frozen copy ⇒ the false red
      expect(doc.copyHep.landed).toBe(false)
      expect(doc.copyHep.ok).toBe(false)
      // (2) the live shape before the append: also un-settled (truth, not a stale lie)
      expect(doc.liveHepBefore.landed, 'the LIVE tree has no marker yet — the wait reports the truth, not a stale lie').toBe(false)
      // (3) the live wait turns it green and reads the REVERSE order out of the transcript
      expect(doc.liveWait.settled).toBe(false) // oracle never closes its turn
      expect(doc.liveWait.missing).toEqual(['oracle@lane-oracle(marker=true assistant=true turnEnd=false)'])
      expect(doc.liveWait.waitedMs).toBeGreaterThanOrEqual(1200)
      expect(doc.liveWait.order).toEqual(['oracle', 'hephaestus', 'explore'])
      expect(doc.fileCount).toBe(4)
      // (4) the attribution read from the live tree settles hephaestus
      expect(doc.liveAttr.hep.landed).toBe(true)
      expect(doc.liveAttr.hep.ok).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 60_000)
})

describe('P7-T11 批2: the looker really calls read_image; the byte ceiling is an expectation, not an accident', () => {
  it('pins the vision leg end to end in the driver source', () => {
    const text = readFileSync(DRIVER, 'utf8')
    // the tool call itself, and the fixture that feeds it
    expect(text).toContain("{ type: 'tool_call', name: 'read_image', arguments: { file_path: visionImagePath } }")
    expect(text).toContain("writeFixturePng(visionImagePath, { sizePx: OVERSIZED_IMAGE ? 1000 : 4, noise: OVERSIZED_IMAGE })")
    expect(text).toContain("seat === 'multimodal-looker'")
    // every row is BOTH emitted and registered (the ledger is bidirectional, a one-sided edit goes red)
    for (const id of [
      'looker-read-image-tool-called', 'looker-image-occurrence-in-child-session',
      'looker-image-projection-no-upscale-in-child-session', 'looker-image-request-projection-encoded-under-target',
      'looker-answer-follows-image-tool',
      'looker-tool-face-exactly-read-read-image', 'looker-image-budget-named-or-absent',
    ]) {
      expect(text.includes(`A.check('${id}'`), `the row ${id} must be emitted`).toBe(true)
      expect(text.includes(`'${id}',`), `the row ${id} must be registered`).toBe(true)
    }
    // the native ceiling is cited where it is used, not invented here
    expect(text).toContain('NATIVE_MAX_REQUEST_IMAGE_BYTES = 2 * 1024 * 1024')
    expect(text).toContain('REQUEST_IMAGE_MAX_DIMENSION = 4096')
    expect(text).toContain('request-pricing.ts:26/31/53-64')
    expect(text).toContain('dsh-attachment-local/src/encoding.ts')
    // RULING: the budget failure is read structurally; prose greps are banned
    expect(text).toContain("vision.budgetError && vision.offloadCount >= 1")
    expect(text).not.toContain("if (/offload/i.test(s))")
    expect(text).not.toContain("lookerImageWithinNativeCeiling")
  })

  it('S-30 reversed (c): a ~3 MiB source is a RESIZE-SUCCESS case, enlargement and edge-cap breach are red, and only the machine-readable budget failure counts', async () => {
    const D: any = await import(`file://${DRIVER}`)
    const dir = mkdtempSync(join(tmpdir(), 'p7t11-vision-'))
    const sess = join(dir, 'dsh', 'sessions', 'p')
    mkdirSync(sess, { recursive: true })
    const lines = [
      JSON.stringify({ type: 'session', data: { env: 'MOCKROLE=lane-multimodal-looker' } }),
      // the persona row deliberately CONTAINS the word offload — a prose grep would false-green here
      JSON.stringify({ type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: 'the host may offload old images; too large images are a concern' }] } } }),
      JSON.stringify({ type: 'request/header', data: { header: { config: { provider: 'deepseek-official', model: 'deepseek-flash' } }, tools: [{ name: 'read' }, { name: 'read_image' }] } }),
      JSON.stringify({ type: 'tool/call', seq: 3, data: { name: 'read_image', arguments: { file_path: '/x/p7t11-looker-fixture.png' } } }),
      JSON.stringify({ type: 'tool/result', data: { message: { role: 'tool', content: [
        { type: 'text', text: '<path>/x/p7t11-looker-fixture.png</path>\n<type>image</type>' },
        { type: 'image', attachment: { attachmentId: 'sha256:297b4536060c8f6d', mediaType: 'image/jpeg', bytes: 74, width: 4, height: 4, name: 'p7t11-looker-fixture.png' } },
      ], isError: false } } }),
      JSON.stringify({ type: 'assistant/message', content: [{ type: 'text', text: 'MULTIMODAL-LOOKER-FINDINGS m LOOKER-IMAGE-SEEN-4x4-MAGENTA' }] }),
    ]
    writeFileSync(join(sess, 'a.jsonl'), lines.join('\n'))
    const ev = D.readLookerImageEvidence(join(dir, 'dsh'))
    expect(ev.found, 'the looker session must be found in the live tree').toBe(true)
    expect(ev.toolCallCount, 'the read_image call count is read structurally').toBe(1)
    expect(ev.imageOccurrences).toBe(1)
    expect(ev.images[0]).toMatchObject({ mediaType: 'image/jpeg', bytes: 74, width: 4, height: 4 })
    expect(ev.toolErrors, 'a successful tool result is not an error').toEqual([])
    expect(ev.budgetError, 'the persona prose about offload must NOT register as a budget failure').toBe(false)
    expect(ev.offloadCount).toBe(-1)
    expect(ev.answerAfterTool).toBe(true)
    expect(ev.toolFace).toEqual(['read', 'read_image'])
    // (c) reversed: inside the target and not enlarged = the positive case
    expect(D.lookerProjectionWithinTargets(ev, { sourceBytes: 74, sourceMaxEdge: 4 }).ok).toBe(true)
    // the transcript face keeps the SOURCE attachment — it may not be enlarged, and that face
    // is NOT where the 2 MiB encoded target is judged
    const src = { ...ev, images: [{ mediaType: 'image/png', bytes: 3_001_518, width: 1000, height: 1000 }] }
    expect(D.lookerProjectionWithinTargets(src, { sourceBytes: 3_001_518, sourceMaxEdge: 1000 }).ok).toBe(true)
    // the wire face is: a source-size projection is RED, an inside-target projection is green,
    // and an empty image face never passes
    const wireBad = D.wireProjectionWithinTarget([{ mediaType: 'image/png', bytes: 3_001_518 }])
    expect(wireBad.ok).toBe(false)
    expect(wireBad.why).toContain('2097152')
    expect(D.wireProjectionWithinTarget([{ mediaType: 'image/jpeg', bytes: 900_000 }]).ok).toBe(true)
    expect(D.wireProjectionWithinTarget([]).ok, 'an unseen image face is never a pass').toBe(false)
    // and the walker really reads data URLs out of a recorded lane body, ignoring other lanes
    const bodies = [
      { role: 'lane-multimodal-looker', body: { messages: [{ role: 'tool', content: [{ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${'A'.repeat(1200)}` } }] }] } },
      { role: 'lane-atlas', body: { messages: [{ role: 'user', content: 'no images here' }] } },
    ]
    // the route's ACTUAL wire shape (serialize.ts:76-77): Anthropic-style image parts, and a
    // Files-API hand-off is a named non-pass rather than a silent zero
    const anth = [{ role: 'lane-multimodal-looker', body: { messages: [{ role: 'tool', content: [
      { type: 'text', text: 'image handle' },
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'A'.repeat(1_200_000) } },
    ] }] } }]
    const anthParts = D.readLookerRequestProjection(anth, 'lane-multimodal-looker').parts
    expect(anthParts).toHaveLength(1)
    expect(anthParts[0]).toMatchObject({ mediaType: 'image/jpeg', bytes: 900_000, via: 'inline-base64' })
    const fileBody = { messages: [{ content: [{ type: 'image', source: { type: 'file', file_id: 'f1' } }] }] }
    const fileParts = D.readLookerRequestProjection([{ role: 'lane-multimodal-looker', body: fileBody }], 'lane-multimodal-looker').parts
    expect(D.wireProjectionWithinTarget(fileParts).why).toContain('Files API')
    const wire2 = D.readLookerRequestProjection(bodies, 'lane-multimodal-looker')
    expect(wire2.requestsSeen).toBe(1)
    expect(wire2.parts).toHaveLength(1)
    expect(wire2.parts[0].mediaType).toBe('image/jpeg')
    expect(wire2.parts[0].bytes).toBe(900)
    // enlargement and the provider per-side limit each get their own named reason
    expect(D.lookerProjectionWithinTargets({ ...ev, images: [{ mediaType: 'image/jpeg', bytes: 500, width: 900, height: 900 }] }, { sourceBytes: 74, sourceMaxEdge: 4 }).why).toContain('enlargement')
    expect(D.lookerProjectionWithinTargets({ ...ev, images: [{ mediaType: 'image/jpeg', bytes: 500, width: 9000, height: 9000 }] }, { sourceBytes: 3_001_518, sourceMaxEdge: 5000 }).why).toContain('source edge')
    // a budget failure where a resized success is expected is its own red reason
    expect(D.lookerProjectionWithinTargets({ ...ev, budgetError: true }, { sourceBytes: 74, sourceMaxEdge: 4 }).why).toContain('budget')
    // the machine-readable budget failure really is detected, with offloadImages
    writeFileSync(join(sess, 'a.jsonl'), [...lines.slice(0, 5), JSON.stringify({ type: 'turn/error', data: { error: 'DeepSeek Messages raw request images exceed the route budget; 1 more oldest occurrence(s) must be offloaded.', code: 'IMAGE_OFFLOAD_REQUIRED', details: { offloadImages: 1 } } })].join('\n'))
    const ev2 = D.readLookerImageEvidence(join(dir, 'dsh'))
    expect(ev2.budgetError, 'only the host budget wording counts').toBe(true)
    expect(ev2.offloadCount).toBe(1)
    expect(ev2.answerAfterTool, 'a refused chain leaves no answer behind').toBe(false)
    rmSync(dir, { recursive: true, force: true })
  }, 60_000)
})