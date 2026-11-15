// tests/e2e/fresh-install-drive.test.ts — P6.5-T11-B2 smoke pins for
// scripts/fresh-install-drive.mjs (the REAL fresh-install driver). SMOKE level
// by design: the load-bearing judgment for this task is the two-leg RAW run
// (.omo/evidence/p65t11/b2/fresh-{legacy,rc2}/); this suite only pins that
// (a) the driver parses and its seams resolve, (b) the shape/leg config cannot
// drift silently, (c) the MOCKROLE stamping binds to the right anchors and
// goes LOUD on a missing one, (d) the exit-code convention is the one the
// header registers. ZERO boot, ZERO network, ZERO sandbox.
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
//   F-3 the rc.2 WARNING pair is attributed to raw-install.log, its real carrier.
//   F-4 every leg owns a registry + count floor, so deleting ONE assertion line
//       (explore 子会话首轮) yields missing=[that id] and exit 3 — not green.
//
// B2-FIX2 pins (closing the R1/R2 review findings, registered per finding):
//   R1-F-A the registry is EXHAUSTIVE (covers every emitted id per leg; the driver
//       foot adds leg-emitted-ids-all-registered). Smoke pins deletion of a
//       PREVIOUSLY-UNREGISTERED class (exact patch-contains:* / prefix @* family)
//       AND an unregistered emitted id, both LOUD. Raw diff=∅ at
//       .omo/evidence/p65t11/b2-fix2/raw-registry-diff.txt.
//   F-B/R2-04 --only single-leg RED exits BY LEG NAME (legacy→2, rc2→3); pinned
//       as pure seam + raw e2e self-test (--only=fresh-rc2 RED → EXIT=3).
//   R2-01/R2-02 delegation + child-turn assertions bind persisted session JSONL
//       EVENTS (tool/call, tool/result), never the tools[] definition face.
//   R2-03 rc2 asserts the resolve triple on omo-explore AND concerto.
//   R2-05 PROBE_JS byte-hash + protocol marker counts.
//   R2-06 probe-service-face-legacy-registered is a NOTE, out of the ledger/floor.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DRIVER = join(REPO_ROOT, 'scripts', 'fresh-install-drive.mjs')

describe('fresh-install-drive (T11-B2) smoke', () => {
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
          allGreen: exitCodeFor([{ leg: 'fresh-legacy', pass: true }, { leg: 'fresh-rc2', pass: true }]),
          legacyRed: exitCodeFor([{ leg: 'fresh-legacy', pass: false }, { leg: 'fresh-rc2', pass: true }]),
          rc2Red: exitCodeFor([{ leg: 'fresh-legacy', pass: true }, { leg: 'fresh-rc2', pass: false }]),
          bothRed: exitCodeFor([{ leg: 'fresh-legacy', pass: false }, { leg: 'fresh-rc2', pass: false }]),
        },
        pkg: PROBE_PKG,
      }
      console.log(JSON.stringify(out))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    expect(doc.legs.map((l: { name: string }) => l.name)).toEqual(['fresh-legacy', 'fresh-rc2'])
    expect(doc.legs[0].version).toBe('0.2.0-rc.2')
    expect(doc.legs[0].shape).toBe('legacy')
    expect(doc.legs[1].version).toBe('0.2.2-rc.2')
    expect(doc.legs[1].shape).toBe('activation')
    // The exit-code convention the header registers: 0 / 2 / 3 / 4.
    expect(doc.exit).toEqual({ allGreen: 0, legacyRed: 2, rc2Red: 3, bothRed: 4 })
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
    expect(text).toContain('OMO_INSTALL_FROM_LOCAL')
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

  // F-2 (b2 tester): the old `refuse-guard-proven-first` was a tautology (the leg
  // installed WITH the override, then asserted the refusal text was absent) and its
  // detail statically claimed "guard passed via override". This pins that the fake is
  // gone and that a REAL refusal probe stands in its place: non-zero rc, the named
  // refusal line read out of the actual output, the zero-write sentence matched
  // case-INSENSITIVELY (the installer writes "Nothing has been written."), the
  // refusal sitting before any `==>` write banner, and the refusal home holding no
  // patch file. Details are generated from the measurements, not hardcoded.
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
    expect(text).toContain('NO OMO_ALLOW_UNTESTED_DSH')
    // a refusal home is its OWN throwaway HOME/DSH_HOME, never the install home:
    expect(text).toContain('guard-refuse')
  })

  // F-3 (b2 tester): the rc.2 WARNING pair lives in raw-install.log (the installer's
  // own stdout, mirrored by the spawnSync that writes it), NOT in boot.log (which
  // carries only the booted dsh process). The registered text must name the carrier
  // the bytes were measured in.
  it('F-3: the two rc.2 WARNING lines are attributed to raw-install.log', () => {
    const text = readFileSync(DRIVER, 'utf8')
    expect(text).toContain('carrier=raw-install.log')
    expect(text).toContain("CARRIER TRUTH")
    expect(text).toMatch(/NOT in boot\.log/)
    // the carrier read is the installer spawn's own output, and each WARNING is bound
    // to its literal so a missing line goes RED (not a bare /WARNING/ match):
    expect(text).toContain("A.check('warning-untested-dsh-override', overrideWarn !== undefined")
    expect(text).toContain("A.check('warning-local-sources', localWarn !== undefined")
    expect(text).toContain('WARNING: OMO_INSTALL_FROM_LOCAL=1')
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
      const withoutChild = presentAll.filter((id) => id !== 'explore-child-ran-first-turn')
      console.log(JSON.stringify({
        reqLen: req.length,
        reqLenLegacy: requiredCheckIdsFor('fresh-legacy').length,
        intactMissing: missingRequiredIds(req, presentAll),
        deletedMissing: missingRequiredIds(req, withoutChild),
        floors: LEG_CHECK_COUNT_FLOOR,
        rc2DeletedExit: exitCodeFor([{ leg: 'fresh-legacy', pass: true }, { leg: 'fresh-rc2', pass: false }]),
      }))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    expect(doc.reqLen).toBeGreaterThan(20)
    expect(doc.intactMissing).toEqual([])
    // the deletion the tester proved silent is now a named, leg-local RED:
    expect(doc.deletedMissing).toEqual(['explore-child-ran-first-turn'])
    expect(doc.rc2DeletedExit).toBe(3)
    // floors are leg-local tripwires kept BELOW the RAW-measured totals (legacy
    // 38, rc2 63 — b2-fix2 raw run) and UNCHANGED by the exhaustive registry
    // (task book: floor 不动 — required now binds assertion IDENTITY at full
    // 36/57; the floor is the redundant count trip under it):
    expect(doc.floors['fresh-legacy']).toBe(32)
    expect(doc.floors['fresh-rc2']).toBe(50)
    expect(doc.floors['fresh-legacy']).toBeLessThan(doc.reqLenLegacy)
    expect(doc.floors['fresh-rc2']).toBeLessThan(doc.reqLen)
    expect(doc.floors['fresh-legacy']).toBeLessThan(37)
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
      const exactVictims = { 'fresh-legacy': 'patch-contains:{{cwd}}', 'fresh-rc2': 'patch-contains:disabled_true' }
      for (const leg of ['fresh-legacy', 'fresh-rc2']) {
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
    for (const leg of ['fresh-legacy', 'fresh-rc2']) {
      expect(doc[leg].intactMissing, `${leg}: intact registry must miss nothing`).toEqual([])
      expect(doc[leg].intactUnregistered, `${leg}: every emitted id must be covered`).toEqual([])
      expect(doc[leg].deletedExact.length).toBe(1)
      expect(doc[leg].deletedPrefix).toContain('wire-bundle-off@*')
      expect(doc[leg].foreign).toEqual(['wire-brand-new-check@conductor'])
    }
    expect(doc['fresh-legacy'].deletedExact).toEqual(['patch-contains:{{cwd}}'])
    expect(doc['fresh-rc2'].deletedExact).toEqual(['patch-contains:disabled_true'])
    const text = readFileSync(DRIVER, 'utf8')
    expect(text).toContain('leg-emitted-ids-all-registered')
    expect(text).toContain('unregisteredIds')
  })

  // F-B / R2-04 (MINOR): --only single-leg RED exits BY LEG NAME (legacy→2,
  // rc2→3) — the blanket `: 2` fallback that made an rc2 --only RED exit 2
  // (b2-tester2 raw-RF4) is gone; main() delegates to exitCodeFor (pinned in text,
  // so the smoke seam IS the main path). Raw e2e proof: b2-fix2 raw-only-rc2-red.
  it('F-B/R2-04: --only single-leg red exits by leg name (rc2→3, legacy→2)', () => {
    const probe = `
      import { exitCodeFor } from ${JSON.stringify(DRIVER)}
      console.log(JSON.stringify({
        rc2OnlyRed: exitCodeFor([{ leg: 'fresh-rc2', pass: false }]),
        legacyOnlyRed: exitCodeFor([{ leg: 'fresh-legacy', pass: false }]),
        rc2OnlyGreen: exitCodeFor([{ leg: 'fresh-rc2', pass: true }]),
        legacyOnlyGreen: exitCodeFor([{ leg: 'fresh-legacy', pass: true }]),
      }))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    expect(doc.rc2OnlyRed).toBe(3)
    expect(doc.legacyOnlyRed).toBe(2)
    expect(doc.rc2OnlyGreen).toBe(0)
    expect(doc.legacyOnlyGreen).toBe(0)
    const text = readFileSync(DRIVER, 'utf8')
    // the two-leg path is unchanged AND main() shares the SAME function:
    expect(text).toMatch(/return exitCodeFor\(verdicts\)/)
    expect(text).toMatch(/if \(legacy && rc2\) return legacy\.pass && rc2\.pass \? 0 : \(!legacy\.pass && !rc2\.pass \? 4 : \(rc2\.pass \? 2 : 3\)\)/)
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
    // R2-02: child read tool/call PAIRED with a non-error tool/result:
    expect(text).toContain('childReadExecutions')
    expect(text).toContain('"type":"tool/result"')
    expect(text).toContain('isError')
    expect(text).toContain("A.check('explore-child-executed-read', childExecs.some((e) => e.hasResult && e.isError !== true)")
    // both ids registered on BOTH legs:
    const probe = `
      import { requiredCheckIdsFor } from ${JSON.stringify(DRIVER)}
      console.log(JSON.stringify({
        legacy: ['delegation-tool-call-invoked', 'explore-child-executed-read'].map((id) => requiredCheckIdsFor('fresh-legacy').includes(id)),
        rc2: ['delegation-tool-call-invoked', 'explore-child-executed-read'].map((id) => requiredCheckIdsFor('fresh-rc2').includes(id)),
      }))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    expect(doc.legacy).toEqual([true, true])
    expect(doc.rc2).toEqual([true, true])
  })

  // R2-03 (MINOR): rc2 asserts the resolve triple on BOTH probed targets
  // (omo-explore AND concerto); legacy keeps its concerto triple.
  it('R2-03: rc2 registry covers resolve-concerto-* and the driver asserts every resolved target', () => {
    const probe = `
      import { requiredCheckIdsFor } from ${JSON.stringify(DRIVER)}
      const rc2 = requiredCheckIdsFor('fresh-rc2')
      const legacy = requiredCheckIdsFor('fresh-legacy')
      const triple = (t) => ['resolve-' + t + '-not-threw', 'resolve-' + t + '-not-broken', 'resolve-' + t + '-present']
      console.log(JSON.stringify({
        rc2Concerto: triple('concerto').filter((id) => !rc2.includes(id)),
        rc2Explore: triple('omo-explore').filter((id) => !rc2.includes(id)),
        legacyConcerto: triple('concerto').filter((id) => !legacy.includes(id)),
        legacyExtraResolve: legacy.filter((id) => id.startsWith('resolve-') && !triple('concerto').includes(id)),
      }))
    `
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status, r.stderr).toBe(0)
    const doc = JSON.parse(r.stdout.trim().split('\n').at(-1)!)
    expect(doc.rc2Concerto).toEqual([])
    expect(doc.rc2Explore).toEqual([])
    expect(doc.legacyConcerto).toEqual([])
    expect(doc.legacyExtraResolve).toEqual([])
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
  it('R2-06: the legacy service-face registration is a NOTE, out of ledger+registry', () => {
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
