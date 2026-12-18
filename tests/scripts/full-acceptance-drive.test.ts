/**
 * tests/scripts/full-acceptance-drive.test.ts — P7-T13 driver self-tests (批1 + 批2).
 *
 * What is pinned is the fail-closed CONTRACT of scripts/full-acceptance-drive.mjs:
 *  - the 79 acceptance IDs / 14 families of phase7-tasks.md §6 are the authority, and the hand
 *    registry must agree with the parsed plan table in BOTH directions;
 *  - every acceptance ID needs an explicit SOURCE (t9 / static census / named vitest title /
 *    frozen log) and a witness that cannot be found is a named RED — placeholders never pass;
 *  - unknown argument / missing mode / live without source binding / a false SHA claim / empty
 *    check set ⇒ non-zero, named;
 *  - --reanalyze re-scores ONLY from archived logs and says so when an archive is missing;
 *  - the emitted-id vs registry diff must be empty in both directions.
 * The multi-minute mock run (spawning the frozen T9 driver + census gate + family suites) is NOT
 * run here; its reading lives in .omo/evidence/p7t13/b2/.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const REPO = new URL('../..', import.meta.url).pathname
// an injected archive must name the candidate it came from, so the tests need the same binding
// the driver measures: git HEAD of the repo + the installed dsh version
const GIT_HEAD = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).stdout.trim()
const DSH_VERSION = (() => {
  const root = (spawnSync('npm', ['root', '-g'], { encoding: 'utf8' }).stdout ?? '').trim()
  try { return JSON.parse(readFileSync(join(root, '@deepseek-ai/dsh/package.json'), 'utf8')).version as string } catch { return 'unknown' }
})()
const bindingBlock = (over: Record<string, string> = {}) => ({
  boundGitHead: GIT_HEAD, boundArtifactSha: 'ab'.repeat(32), boundDshVersion: DSH_VERSION, boundGeneratedAt: new Date().toISOString(), ...over,
})
const DRIVER = join(REPO, 'scripts', 'full-acceptance-drive.mjs')
// The binding tests need an artifact FILE, and the shipped dist tree is a moving target (a
// re-freeze prunes older artifacts — that deleted-file dependency was itself a test defect).
// The driver only hashes the file, so the fixture is a deterministic file the suite owns.
const FIXTURE_DIR = mkdtempSync(join(tmpdir(), 'p7t13-artifact-'))
const ARTIFACT = join(FIXTURE_DIR, 'oh-my-opendsh-0.0.0-fixture.tar.gz')
writeFileSync(ARTIFACT, 'P7-T13 binding fixture — deterministic bytes, never a shipped artifact\n')
afterAll(() => rmSync(FIXTURE_DIR, { recursive: true, force: true }))

const D: any = await import(pathToFileURL(DRIVER).href)
const T9: any = await import(pathToFileURL(join(REPO, 'scripts', 'fresh-install-drive.mjs')).href)
const PLAN = readFileSync(join(REPO, 'docs', 'plans', 'phase7-dev', 'phase7-tasks.md'), 'utf8')

function runDrive(args: string[], timeout = 180_000) {
  const res = spawnSync(process.execPath, [DRIVER, ...args], { cwd: REPO, encoding: 'utf8', timeout })
  return { rc: res.status ?? -1, out: `${res.stdout ?? ''}${res.stderr ?? ''}` }
}

describe('P7-T13: the acceptance-ID registry is the plan table, in both directions', () => {
  it('parses the locked 79 IDs across 14 families with the locked per-family counts', () => {
    const rows = D.parseAcceptanceTable(PLAN)
    expect(rows.length).toBe(79)
    expect(D.validateTable(rows)).toEqual([])
    expect(D.FAMILIES).toHaveLength(14)
    expect((Object.values(D.EXPECTED_FAMILY_COUNTS) as number[]).reduce((a, b) => a + b, 0)).toBe(79)
    const ins1 = rows.find((r: any) => r.id === 'INS-1')
    expect(ins1.family).toBe('INS')
    expect(ins1.level).toBe('L1')
    expect(ins1.owner).toContain('T7')
    expect(ins1.evidence).toContain('.omo/evidence/')
  })

  it('the hand registry covers every acceptance ID plus hygiene and family rollups', () => {
    expect(D.LOCKED_ACCEPTANCE_IDS).toHaveLength(79)
    expect(new Set(D.LOCKED_ACCEPTANCE_IDS).size).toBe(79)
    const registry = D.buildRegistry()
    expect(registry).toHaveLength(D.HYGIENE_ROWS.length + 79 + 14)
    expect(new Set(registry).size).toBe(registry.length)
    for (const id of D.LOCKED_ACCEPTANCE_IDS) expect(registry).toContain(`cov-${id}`)
    for (const fam of D.FAMILIES) expect(registry).toContain(`family-${fam}-coverage`)
    const planIds = D.parseAcceptanceTable(PLAN).map((r: any) => `cov-${r.id}`)
    const locked = D.LOCKED_ACCEPTANCE_IDS.map((id: string) => `cov-${id}`)
    expect(T9.missingRequiredIds(planIds, locked)).toEqual([])
    expect(T9.missingRequiredIds(locked, planIds)).toEqual([])
  })

  it('every mapped witness exists in the source it claims (fabrication is named)', () => {
    expect(D.mappingAgainstSourceRegistries()).toEqual([])
    for (const spec of Object.values(D.COVERAGE_MAP) as any[]) {
      // 'hygiene' joined the closed source set in P7-T15 批8 (SEC-5 is carried by this run's own
      // hygiene face); a mapping outside these five named faces is still refused.
      expect(['t9', 'static', 'vitest', 'log', 'e2e', 'hygiene']).toContain(spec.source)
    }
    const t9registry = T9.LEG_REQUIRED_CHECK_IDS['fresh-rc2']
    expect(t9registry).toContain('installer-rc0')
    // a forged t9 witness, a malformed census id and a missing suite dir must all be named
    const probe = {
      'X-1': { source: 't9', ids: ['totally-invented-check'] },
      'X-2': { source: 'static', ids: ['not-a-census-id'] },
      'X-3': { source: 'vitest', ids: ['tests/nope-such-dir', 'whatever'] },
      'X-4': { source: 'vitest', ids: ['tests/omo-hooks'] },
      'X-5': { source: 'nope', ids: ['x'] },
      // L15-16 (P7-T15 run1): a REAL suite dir whose title was never written. Before the fix the
      // validator stopped at the directory, so REL-2 carried a title no test ever had and the
      // discovery cost a whole live acceptance run.
      'X-6': { source: 'vitest', ids: ['tests/omo-hooks', 'a title no test ever wrote'] },
    }
    const bad = D.mappingAgainstSourceRegistries(probe)
    expect(bad.some((b: string) => b.includes('t9:totally-invented-check'))).toBe(true)
    expect(bad.some((b: string) => b.includes('static:not-a-census-id'))).toBe(true)
    expect(bad.some((b: string) => b.includes('vitest suite dir'))).toBe(true)
    expect(bad.some((b: string) => b.includes('vitest needs [suiteDir'))).toBe(true)
    expect(bad.some((b: string) => b.includes('nope'))).toBe(true)
    expect(bad.some((b: string) => b.includes('vitest title') && b.includes('a title no test ever wrote'))).toBe(true)
  })
})

describe('P7-T13: fail-closed contract', () => {
  it('unknown argument is refused by name', () => {
    const { rc, out } = runDrive(['--frobnicate', '--dry-run'])
    expect(rc).not.toBe(0)
    expect(out).toContain('unknown argument "--frobnicate"')
  })

  it('no mode selected is refused (the driver never guesses a channel)', () => {
    const { rc, out } = runDrive([])
    expect(rc).not.toBe(0)
    expect(out).toContain('no --mode given')
  })

  it('an invalid mode value is refused', () => {
    const { rc, out } = runDrive(['--mode=bogus', '--dry-run'])
    expect(rc).not.toBe(0)
    expect(out).toContain('--mode requires mock|live')
  })

  it('--reanalyze without an archive directory is refused', () => {
    const { rc, out } = runDrive(['--reanalyze', '--dry-run'])
    expect(rc).not.toBe(0)
    expect(out).toContain('--reanalyze requires --reanalyze-from')
  })

  it('live mode without source binding is refused, and a false SHA claim is named', () => {
    const unbound = runDrive(['--mode=live', '--dry-run'])
    expect(unbound.rc).not.toBe(0)
    expect(unbound.out).toContain('NOT_BOUND_FOR_MODE: no --candidate-artifact given')
    expect(unbound.out).toContain('live binding is mandatory')
    const wrongClaim = runDrive(['--mode=live', '--dry-run', `--candidate-artifact=${ARTIFACT}`, '--expect-artifact-sha=deadbeef'])
    expect(wrongClaim.rc).not.toBe(0)
    expect(wrongClaim.out).toContain('source-artifact-sha —')
    expect(wrongClaim.out).toContain('CLAIM MISMATCH')
    expect(wrongClaim.out).toMatch(/source-artifact-sha — [0-9a-f]{16}… /)
    expect(wrongClaim.out).toMatch(/CLAIM MISMATCH: claimed=deadbeef measured=[0-9a-f]{64}/)
  })

  it('the honest claim binds the CANDIDATE triple, and a HEAD ahead of the candidate stays a diagnostic', () => {
    // RULING (P7-T15 批3): the scored binding is candidateCommit + artifactSha + manifestSha + dsh,
    // read from the ARTIFACT'S OWN manifest. git HEAD is recorded but never the key, because a
    // frozen candidate is legitimately followed by docs/登记 commits. A candidate binding with HEAD
    // ahead of it must therefore stay GREEN — that is the core of the new semantics.
    const dir = mkdtempSync(join(tmpdir(), 'p7t13-bind-'))
    try {
      // a candidate commit that is provably BEHIND HEAD: the repository's root commit
      // (arbiter-ci-fresh R3, 2026-12-18): shallow checkouts (actions/checkout depth=1) collapse the
      // root commit onto HEAD, and the driver's diagnostic clause is keyed on
      // candidateCommit !== gitHead, so a synthetic 40-hex stands in for "a candidate the HEAD is
      // not equal to". It tests that BRANCH only — NOT ancestry, and it does not claim to verify a
      // real topological AHEAD relationship.
      const rootCommit = execFileSync('git', ['rev-list', '--max-parents=0', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim()
      const behindCommit = rootCommit !== GIT_HEAD ? rootCommit : '0'.repeat(40)
      const art = join(dir, 'oh-my-opendsh-0.0.0-cand.tar.gz')
      copyFileSync(ARTIFACT, art)
      writeFileSync(`${art}.manifest.json`, JSON.stringify({ product: { version: '0.0.0' }, source: { commit: behindCommit }, counts: {} }))
      const { out } = runDrive(['--mode=live', '--dry-run', `--candidate-artifact=${art}`, '--evidence-root', dir])
      expect(out).toMatch(/PASS source-artifact-sha — [0-9a-f]{16}… /)
      expect(out).toMatch(new RegExp(`PASS source-candidate-commit — candidateCommit ${behindCommit} from manifest.source.commit`))
      expect(out).toMatch(/PASS source-git-head-diagnostic — git HEAD [0-9a-f]{40} \(diagnostic only/)
      expect(out).toMatch(/it is AHEAD of the candidate/)
      expect(out).toMatch(/PASS source-dsh-version — dsh 0\.2\.2-rc\.2 from /)
      const verdict = JSON.parse(readFileSync(join(dir, 'verdict.json'), 'utf8'))
      expect(verdict.sourceBinding.artifactSha).toMatch(/^[0-9a-f]{64}$/)
      expect(verdict.sourceBinding.candidateCommit).toBe(behindCommit)
      expect(verdict.sourceBinding.manifestSha).toMatch(/^[0-9a-f]{64}$/)
      expect(verdict.sourceBinding.gitHead).toMatch(/^[0-9a-f]{40}$/)
      expect(verdict.sourceBinding.dshVersion).toBe('0.2.2-rc.2')
      // candidate-bound but HEAD ahead: the binding rows stay green (asserted on the emitted face
      // above), while the summary still counts the unrun sources as red — the new semantics bind
      // the candidate, they never paper over a missing leg. The verdict JSON's `rows` is the row
      // COUNT, and `reds` is the id list.
      expect(typeof verdict.rows).toBe('number')
      expect(verdict.reds.some((r: { id: string }) => r.id === 'source-t9-run')).toBe(true)
      expect(out).toContain('PASS source-binding-complete')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('candidate-triple claims are checked against the artifact manifest, not the worktree', () => {
    const dir = mkdtempSync(join(tmpdir(), 'p7t13-claims-'))
    try {
      const rootCommit = execFileSync('git', ['rev-list', '--max-parents=0', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim()
      const art = join(dir, 'oh-my-opendsh-0.0.0-claim.tar.gz')
      copyFileSync(ARTIFACT, art)
      const manifest = `${art}.manifest.json`
      writeFileSync(manifest, JSON.stringify({ product: { version: '0.0.0' }, source: { commit: rootCommit }, counts: {} }))
      const manifestSha = createHash('sha256').update(readFileSync(manifest)).digest('hex')
      const good = runDrive(['--mode=live', '--dry-run', `--candidate-artifact=${art}`, `--expect-candidate-commit=${rootCommit}`, `--expect-manifest-sha=${manifestSha}`, '--evidence-root', dir])
      expect(good.out).toMatch(/PASS source-candidate-commit-matches-claim —/)
      expect(good.out).toMatch(/PASS source-manifest-sha-matches-claim —/)
      const bad = runDrive(['--mode=live', '--dry-run', `--candidate-artifact=${art}`, `--expect-candidate-commit=${'f'.repeat(40)}`, '--evidence-root', dir])
      expect(bad.rc).not.toBe(0)
      expect(bad.out).toMatch(/CLAIM MISMATCH: claimed "f{40}" vs measured "[0-9a-f]{40}" \(the artifact's manifest is the authority, not the worktree\)/)
      // an artifact with NO manifest cannot name a candidate: live mode refuses it
      const naked = join(dir, 'oh-my-opendsh-0.0.0-naked.tar.gz')
      copyFileSync(ARTIFACT, naked)
      const nakedRun = runDrive(['--mode=live', '--dry-run', `--candidate-artifact=${naked}`, '--evidence-root', dir])
      expect(nakedRun.rc).not.toBe(0)
      expect(nakedRun.out).toMatch(/no manifest beside the artifact/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('a value-taking flag never swallows the flag that follows it (L15-9)', () => {
    // `--write-static-binding --dsh-home X` used to eat --dsh-home as a rejected value and then
    // treat X as a stray argument, so the run silently lost the real dsh-home binding.
    const dir = mkdtempSync(join(tmpdir(), 'p7t13-parse-'))
    try {
      const { out } = runDrive(['--mode=live', '--dry-run', '--write-static-binding', '--dsh-home', dir, '--evidence-root', dir])
      expect(out).toMatch(/--write-static-binding requires the static census log/)
      expect(out).not.toMatch(/unknown argument .*--dsh-home/)
      expect(out).toContain(`${dir}: `) // the digest row of the real home still runs: the flag survived
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('the canonical PASS marker is withheld while anything is red or unbound', () => {
    const { out } = runDrive(['--dry-run', '--mode=mock', `--evidence-root=${mkdtempSync(join(tmpdir(), 'p7t13-mark-'))}`])
    expect(out).toContain('FULL-ACCEPTANCE-CANDIDATE-RED')
    expect(out).not.toContain(D.CANONICAL_PASS_MARKER)
  })

  it('secret scan and real-home digest are their own named rows', () => {
    const { out } = runDrive(['--dry-run', '--mode=mock', `--evidence-root=${mkdtempSync(join(tmpdir(), 'p7t13-hyg-'))}`])
    expect(out).toContain('PASS hygiene-secret-scan')
    expect(out).toContain('FAIL hygiene-real-dsh-home-untouched — NOT_BOUND_FOR_MODE')
    expect(out).toContain('PASS hygiene-process-cleanup')
    // a home that does not exist cannot be certified
    const missing = runDrive(['--dry-run', '--mode=mock', '--dsh-home=/nonexistent-dsh-home', `--evidence-root=${mkdtempSync(join(tmpdir(), 'p7t13-hyg2-'))}`])
    expect(missing.out).toContain('digest mismatch or home unreadable')
  })

  it('an empty check set is refused', () => {
    const { rc, out } = runDrive(['--dry-run', '--mode=mock', '--only=NOSUCHID,NOSUCHFAMILY'])
    expect(rc).not.toBe(0)
    expect(out).toContain('check-set-non-empty')
    expect(out).toContain('selected 0/')
  })

  it('a truncated plan table is named by count AND by family drift', () => {
    const truncated = D.parseAcceptanceTable(PLAN).slice(0, 40)
    const fails = D.validateTable(truncated)
    expect(fails.some((f: string) => f.includes('locked count is 79'))).toBe(true)
    expect(fails.some((f: string) => f.startsWith('family '))).toBe(true)
    const dup = [...truncated, truncated[0]]
    expect(D.validateTable(dup).some((f: string) => f.includes('duplicated acceptance ID'))).toBe(true)
  })

  it('dry-run certifies only the plan/registry contract, and never claims coverage', () => {
    const dir = mkdtempSync(join(tmpdir(), 'p7t13-dry-'))
    try {
      const { rc, out } = runDrive(['--dry-run', '--mode=mock', `--evidence-root=${dir}`])
      expect(rc).toBe(0)
      expect(out).toContain('plan-table-id-count')
      expect(out).toContain('bidirectional emitted/registry diff is empty')
      expect(out).toContain('NOT_IMPLEMENTED')
      expect(out).toContain('dry-run: source=t9 witness=[installer-rc0')
      expect(out).toContain('FAIL source-t9-run — dry-run: no source executed')
      const verdict = JSON.parse(readFileSync(join(dir, 'verdict.json'), 'utf8'))
      expect(verdict.dryRun).toBe(true)
      expect(verdict.acceptanceIdsParsed).toBe(79)
      expect(verdict.rows).toBe(D.buildRegistry().length)
      expect(verdict.reds.some((r: any) => r.id === 'cov-HOOK-1' && r.detail.startsWith('NOT_IMPLEMENTED'))).toBe(false)
      // a mapped ID is NOT green when its source did not run: the wiring is named, evidence absent
      expect(verdict.reds.some((r: any) => r.id === 'cov-HOOK-1' && r.detail.startsWith('dry-run:'))).toBe(true)
      // P7-T15 批8 wired TEAM-9 to a real log witness, so the placeholder expectation moved to a
      // row the ruling left un-wired (REL-5, T17 release scope); the mapped row now shows wiring.
      expect(verdict.reds.some((r: any) => r.id === 'cov-REL-5' && r.detail.startsWith('NOT_IMPLEMENTED'))).toBe(true)
      // P7-T15 批10: the plan table's owner column is what grades release scope, so the exemption
      // count is pinned here — REL-5/6/7 plus REL-8 (owner T16/T17 was split to T17 at 7f735d4).
      // Re-adding a live-scope owner token to any of these rows changes this number and fails.
      const marker = verdict.reds.find((r: any) => r.id === 'canonical-verdict-marker') as any
      expect(marker.detail).toContain('release-scope placeholders excluded=4')
      expect(verdict.reds.some((r: any) => r.id === 'cov-TEAM-9' && r.detail.startsWith('dry-run:'))).toBe(true)
      expect(verdict.reds.some((r: any) => r.id === 'cov-SEC-5' && r.detail.startsWith('dry-run:'))).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('without sources the mapped IDs are NOT silently green (skip-mock-subrun is red)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'p7t13-norun-'))
    try {
      const { rc, out } = runDrive(['--mode=mock', '--skip-mock-subrun', '--only=INS-1', `--evidence-root=${dir}`])
      expect(rc).not.toBe(0)
      expect(out).toContain('--skip-mock-subrun: no source executed')
      expect(out).toContain('NOT scored, NOT green')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('reanalyze re-scores only from archived logs, and a missing archive is named', () => {
    const dir = mkdtempSync(join(tmpdir(), 'p7t13-rean-'))
    try {
      writeFileSync(join(dir, 't9-driver.log'), ['[fresh-rc2] PASS installer-rc0 — rc=0', '[fresh-rc2] PASS artifact-resolved — x', '[fresh-rc2] PASS artifact-release-root-exists — x', '[fresh-rc2] PASS install-mode-complete-product — x', '[fresh-rc2] PASS child-session-attribution@omo:explore — y', '[fresh-rc2] PASS seat-returns-landed-before-attribution — z', '[fresh-rc2] PASS seat-fan-out-order-matches — z'].join('\n') + '\n')
      writeFileSync(join(dir, 'static.log'), 'PASS c13 — manifest ↔ src/hooks file set: 14 ↔ 14\n')
      writeFileSync(join(dir, 'vitest.json'), JSON.stringify({ testResults: [{ assertionResults: [{ title: '② fires for EVERY DSH target tool and for NO other tool', status: 'passed' }, { title: '① appends the reminder VERBATIM to a target tool result', status: 'failed' }] }] }))
      const full = runDrive(['--reanalyze', `--reanalyze-from=${dir}`, '--only=INS-1,HOOK-1,HOOK-3,HOOK-4', `--evidence-root=${join(dir, 'out')}`], 120_000)
      expect(full.out).toContain('PASS cov-INS-1 — source=t9 green')
      expect(full.out).toContain('PASS cov-HOOK-1 — source=static green')
      expect(full.out).toContain('PASS cov-HOOK-3 — source=vitest green')
      // a named vitest title that did NOT pass must not be counted
      expect(full.out).toMatch(/FAIL cov-HOOK-4 . vitest witnesses missing=\[title "appends the reminder VERBATIM"]/)
      rmSync(join(dir, 'static.log'), { force: true })
      const missing = runDrive(['--reanalyze', `--reanalyze-from=${dir}`, '--only=INS-1,HOOK-1', `--evidence-root=${join(dir, 'out2')}`], 120_000)
      expect(missing.rc).not.toBe(0)
      expect(missing.out).toContain('FAIL source-static-run — REANALYZE_ARCHIVE_MISSING')
      expect(missing.out).toMatch(/FAIL cov-HOOK-1 — static witnesses missing=\[static source did not run \(REANALYZE_ARCHIVE_MISSING/)
      expect(missing.out).toContain('PASS cov-INS-1')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('the emitted-row readers separate PASS from FAIL (the scoring input is not guesswork)', () => {
    const { passed, failed } = D.readEmittedRows([
      '[fresh-rc2] PASS installer-rc0 — rc=0',
      '[fresh-rc2] FAIL corrupt-artifact-rc-nonzero — rc=0 expected non-zero',
      '[fresh-rc2] SUMMARY checks=1',
    ].join('\n'))
    expect([...passed]).toEqual(['installer-rc0'])
    expect([...failed]).toEqual(['corrupt-artifact-rc-nonzero'])
    expect([...D.readStaticRows('PASS c13 — x\nFAIL c14 — y\nverify-concerto-static: 1/2').passed]).toEqual(['c13'])
    const v = D.readVitestTitles('not json')
    expect(v.ok).toBe(false)
  })

  it('the driver output carries no secret-shaped strings', () => {
    expect(D.secretScan('nothing sensitive here')).toEqual([])
    expect(D.secretScan('x sk-ABCDEFGHIJKLMNOPQRST y').length).toBe(1)
    expect(D.secretScan('Authorization: Bearer abcdefghijklmnopqrstuvwxyz01').length).toBe(1)
  })

  it('the verdict does not leak machine paths in the binding face beyond the installed dsh path', () => {
    const dir = mkdtempSync(join(tmpdir(), 'p7t13-hyg3-'))
    try {
      runDrive(['--dry-run', '--mode=mock', `--evidence-root=${dir}`])
      expect(existsSync(join(dir, 'verdict.json'))).toBe(true)
      const text = readFileSync(join(dir, 'verdict.json'), 'utf8')
      expect(/(api[_-]?key|token|secret)\s*[:=]/i.test(text)).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

  describe('the sanitized e2e sample never certifies an acceptance ID (arbitration RULING.md)', () => {
    const SAMPLE = join(REPO, 'tests', 'e2e', 'fixtures', 'e2e-verdict-sanitized-sample.json')
    const run = (args: string[]) => runDrive(['--mode=mock', '--skip-mock-subrun', '--only=TEAM-3,WEB-1,SKILL-3', ...args], 60_000)

    it('the sample is read for structure and announces itself as not current evidence', () => {
      const { out } = run([])
      expect(out).toContain('PASS source-e2e-scenarios — structural sample parsed')
      expect(out).toContain('PASS e2e-sample-flagged-not-current')
    })

    it('without this run fresh verdict the mapped IDs are NO_RUN red, not green', () => {
      const { out } = run([])
      expect(out).toMatch(/FAIL cov-TEAM-3 — NO_RUN: SOURCE=e2e-scenarios needs the fresh verdict/)
      expect(out).not.toContain('PASS cov-TEAM-3')
      expect(out).not.toContain('PASS cov-WEB-1')
    })

    it('pointing --e2e-verdict at the sample or at the old archive is refused by name', () => {
      const asSample = run([`--e2e-verdict=${SAMPLE}`])
      expect(asSample.out).toMatch(/--e2e-verdict points at the structural sample/)
      const asArchive = run(['--e2e-verdict=.omo/evidence/p5t12/e2e-verdict-final.json'])
      expect(asArchive.out).toMatch(/points at the archived \.omo\/evidence\/p5t12\/e2e-verdict-final\.json/)
    })

    it('a fresh verdict from this run does score the mapped IDs, and a flagged file inside it does not', () => {
      const dir = mkdtempSync(join(tmpdir(), 'p7t13-fresh-'))
      try {
        const fresh = join(dir, 'fresh-verdict.json')
        // P7-T14 批2 (D3): WEB-1 is scored on the search round-trip scenario now, so the crafted
        // fresh verdict must carry that name (the private-target refusal stays for SEC-2/WEB-4).
        writeFileSync(fresh, JSON.stringify({ ...bindingBlock(), result: 'PASS', scenarios: [{ name: 'team-create-and-message', result: 'PASS' }, { name: 'webfetch-private-target-unprobed', result: 'PASS' }, { name: 'web-search-fetch-roundtrip', result: 'PASS' }] }))
        const good = run([`--e2e-verdict=${fresh}`])
        expect(good.out).toContain('PASS cov-TEAM-3 — source=e2e green')
        expect(good.out).toContain('PASS cov-WEB-1 — source=e2e green')
        expect(good.out).toMatch(/FAIL cov-SKILL-3 — e2e witnesses missing=\[scenario "skills-catalog-visible" absent from the fresh verdict]/)
        const flagged = join(dir, 'flagged.json')
        writeFileSync(flagged, JSON.stringify({ notCurrentEvidence: true, result: 'PASS', scenarios: [{ name: 'team-create-and-message', result: 'PASS' }] }))
        expect(run([`--e2e-verdict=${flagged}`]).out).toMatch(/carries notCurrentEvidence=true: it is a sample, not this run's verdict/)
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('--sources selects which sources run, and process hygiene stays hermetic', () => {
    it('a static-only run scores the static mappings and names the un-run sources', () => {
      const dir = mkdtempSync(join(tmpdir(), 'p7t13-src-'))
      try {
        const { out } = runDrive(['--mode=mock', '--sources=static', '--only=HOOK-1,INS-1', `--evidence-root=${dir}`], 180_000)
        expect(out).toContain('PASS source-static-run')
        expect(out).toContain('PASS cov-HOOK-1 — source=static green')
        expect(out).toMatch(/FAIL cov-INS-1 — t9 witnesses missing=\[t9 source did not run \(NOT_SELECTED/)
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })

    it('an invalid --sources list is refused by name', () => {
      const { rc, out } = runDrive(['--mode=mock', '--sources=static,bogus', '--dry-run'])
      expect(rc).not.toBe(0)
      expect(out).toContain('--sources takes a comma list of t9,static,vitest,log')
    })

    it('the cleanup row judges only this run, never the global process table', () => {
      const { out } = runDrive(['--dry-run', '--mode=mock', `--evidence-root=${mkdtempSync(join(tmpdir(), 'p7t13-pid-'))}`])
      expect(out).toContain('PASS hygiene-process-cleanup — hermetic: this run started 0 subprocess(es)')
      expect(out).not.toContain('pgrep')
    })
  })

  describe('SOURCE=static inside an artifact is a designed NOT_RUN owned by T14 ci-local (arbitration C)', () => {
    // a minimal UNPACKED face: no patches/, no tests/, no dev-time typescript -> exactly what a
    // release artifact looks like to this driver
    const face = mkdtempSync(join(tmpdir(), 'p7t13-face-'))
    const faceDir = join(face, 'acceptance')
    mkdirSync(faceDir, { recursive: true })
    const cp = (from: string, to: string, rewrite?: [string, string]) => {
      let text = readFileSync(from, 'utf8')
      if (rewrite) text = text.split(rewrite[0]).join(rewrite[1])
      writeFileSync(join(faceDir, to), text)
    }
    cp(join(REPO, 'scripts', 'full-acceptance-drive.mjs'), 'full-acceptance-drive.mjs')
    cp(join(REPO, 'scripts', 'fresh-install-drive.mjs'), 'fresh-install-drive.mjs', ["'../tests/e2e/mock-llm-server.mjs'", "'./mock-llm-server.mjs'"])
    cp(join(REPO, 'tests', 'e2e', 'mock-llm-server.mjs'), 'mock-llm-server.mjs')
    cp(join(REPO, 'docs', 'plans', 'phase7-dev', 'phase7-tasks.md'), 'phase7-tasks.md')
    cp(join(REPO, 'tests', 'e2e', 'fixtures', 'e2e-verdict-sanitized-sample.json'), 'e2e-verdict-sanitized-sample.json')
    const runFace = (args: string[]) => {
      const out = spawnSync(process.execPath, [join(faceDir, 'full-acceptance-drive.mjs'), ...args], { cwd: face, encoding: 'utf8', timeout: 120_000 })
      return { rc: out.status ?? -1, text: (out.stdout ?? '') + (out.stderr ?? '') }
    }

    afterAll(() => rmSync(face, { recursive: true, force: true }))

    it('dry-run annotates the static source as a designed NOT_RUN instead of launching a doomed gate', () => {
      const { rc, text } = runFace(['--dry-run', '--mode=mock', `--evidence-root=${join(face, 'dry')}`])
      expect(rc).toBe(0)
      expect(text).toContain('FAIL source-static-run — NO_RUN: REPOSITORY_SOURCE_FACE_NOT_IN_ARTIFACT (owner=T14 ci-local)')
    })

    it('scored mode without this candidate census log exits non-zero and withholds the canonical PASS', () => {
      const { rc, text } = runFace(['--mode=mock', '--sources=static', '--only=HOOK-1,SG-1', `--evidence-root=${join(face, 'sc')}`])
      expect(rc).not.toBe(0)
      expect(text).toContain('FAIL source-static-run — REPOSITORY_SOURCE_FACE_NOT_IN_ARTIFACT')
      expect(text).toMatch(/FAIL cov-HOOK-1 — static witnesses missing=\[static source did not run \(REPOSITORY_SOURCE_FACE_NOT_IN_ARTIFACT/)
      expect(text).not.toContain('PASS canonical-verdict-marker')
    })

    it('a fresh census log for this candidate (injected by T14 ci-local) does score the mappings', () => {
      const log = join(face, 'fresh-static.log')
      writeFileSync(log, 'PASS c13 — listener census\nPASS c29 — sg provisioning layer\n')
      writeFileSync(`${log}.binding.json`, JSON.stringify(bindingBlock()))
      const { text } = runFace(['--mode=mock', '--sources=static', '--only=HOOK-1,SG-1', '--static-archive=fresh-static.log', `--evidence-root=${join(face, 'inj')}`])
      expect(text).toContain('PASS source-static-run — injected static census log')
      expect(text).toContain('PASS cov-HOOK-1 — source=static green')
      expect(text).toContain('PASS cov-SG-1 — source=static green')
    })

    it('a forged or stale census log is refused: the witness is named missing, never green', () => {
      const bogus = join(face, 'stale-static.log')
      writeFileSync(bogus, 'PASS c99 — unrelated row\nFAIL c98 — unrelated failing row\n')
      const { rc, text } = runFace(['--mode=mock', '--sources=static', '--only=HOOK-1,SG-1', '--static-archive=stale-static.log', `--evidence-root=${join(face, 'forge')}`])
      expect(rc).not.toBe(0)
      expect(text).toContain('STATIC_ARCHIVE_NOT_CURRENT: no binding sidecar')
      expect(text).toMatch(/FAIL cov-HOOK-1 — static witnesses missing=\[static source did not run \(STATIC_ARCHIVE_NOT_CURRENT/)
      expect(text).not.toContain('PASS cov-HOOK-1')
      // right row names, wrong provenance (repo face, where the commit can be compared):
      // the sidecar names a different candidate, and a stale one predates the candidate commit
      for (const [name, over] of [['wrongcommit', { boundGitHead: 'ffffffffffffffffffffffffffffffffffffffff' }], ['stalecommit', { boundGeneratedAt: '2000-01-01T00:00:00Z' }]] as [string, Record<string, string>][]) {
        const log2 = join(face, `${name}.log`)
        writeFileSync(log2, 'PASS c13 — listener census\nPASS c29 — sg provisioning layer\n')
        writeFileSync(`${log2}.binding.json`, JSON.stringify(bindingBlock(over)))
        const bad = runDrive(['--mode=mock', '--sources=static', '--only=HOOK-1,SG-1', `--static-archive=${log2}`, `--evidence-root=${join(face, name)}`], 180_000)
        expect(bad.out).toContain(`STATIC_ARCHIVE_NOT_CURRENT: ${name === 'wrongcommit' ? 'commit mismatch' : 'stale'}`)
        expect(bad.out).not.toContain('PASS cov-HOOK-1')
        expect(bad.out).not.toContain('PASS canonical-verdict-marker')
      }
    })
  })

  describe('the sanitized sample is integrity-checked: tampering, deletion, renaming go red (R1-5)', () => {
    const SAMPLE = join(REPO, 'tests', 'e2e', 'fixtures', 'e2e-verdict-sanitized-sample.json')
    const dir = mkdtempSync(join(tmpdir(), 'p7t13-tamper-'))
    afterAll(() => rmSync(dir, { recursive: true, force: true }))
    const tampered = (name: string, mutate: (j: any) => void) => {
      const j = JSON.parse(readFileSync(SAMPLE, 'utf8'))
      mutate(j)
      const f = join(dir, name)
      writeFileSync(f, JSON.stringify(j))
      return f
    }
    const probe = (file: string) => runDrive(['--dry-run', '--mode=mock', '--only=TEAM-3', `--e2e-sample=${file}`, `--evidence-root=${join(dir, 'ev')}`], 60_000)
    // P7-T14 批2 (D3): the sample is REGENERATED from a real mock-LLM run (scripts/sanitize-e2e-verdict.mjs),
    // so the integrity pins read the fixture's own declared count instead of a hand-typed 41 —
    // the pins guard the COUNT-vs-CONTENT relationship, not one frozen run's scenario total.
    const SAMPLE_TOTAL = (JSON.parse(readFileSync(join(REPO, 'tests', 'e2e', 'fixtures', 'e2e-verdict-sanitized-sample.json'), 'utf8')).scenarios as any[]).length
    expect(SAMPLE_TOTAL).toBeGreaterThan(0)

    it('the untouched sample passes integrity and flags itself as not current evidence', () => {
      const { out } = runDrive(['--dry-run', '--mode=mock', `--evidence-root=${join(dir, 'clean')}`])
      expect(out).toContain(`PASS e2e-sample-internally-consistent — sample integrity ok: ${SAMPLE_TOTAL} scenarios, scenarioCounts total=${SAMPLE_TOTAL}`)
    })
    it('a flipped scenario status against a PASS top level is tampering', () => {
      const f = tampered('flip.json', (j) => { j.scenarios[0].result = 'FAIL' })
      expect(probe(f).out).toMatch(/FAIL e2e-sample-internally-consistent — tampered: top-level result=PASS while \d+ scenario\(s\) are not PASS/)
    })
    it('a deleted scenario breaks the declared counts', () => {
      const f = tampered('delete.json', (j) => { j.scenarios.splice(3, 5) })
      expect(probe(f).out).toMatch(new RegExp(`scenarioCounts\\.total=${SAMPLE_TOTAL} but ${SAMPLE_TOTAL - 5} scenarios are present`))
    })
    it('a renamed scenario leaves a mapping naming a scenario that does not exist', () => {
      const f = tampered('rename.json', (j) => { const s = j.scenarios.find((x: any) => x.name === 'team-create-and-message'); s.name = 'team-create-and-message-v2' })
      expect(probe(f).out).toMatch(/mapped scenario names not present in the sample: team-create-and-message/)
    })
    it('a raw verdict with run-specific fields is refused as a structural stand-in', () => {
      const f = tampered('raw.json', (j) => { j.scenarios[0].sessionId = 'session-123'; j.scenarios[0].logPath = '/home/someone/.dsh/run.log' })
      expect(probe(f).out).toMatch(/run-specific field\(s\) reappeared in the sample \(sessionId, logPath\)/)
    })
    it('dropping the declared counts or the flag is refused', () => {
      const noCounts = tampered('nocounts.json', (j) => { delete j.scenarioCounts })
      expect(probe(noCounts).out).toMatch(/sample\.scenarioCounts is missing/)
      const noFlag = tampered('noflag.json', (j) => { delete j.notCurrentEvidence })
      expect(probe(noFlag).out).toContain('FAIL e2e-sample-flagged-not-current — the sanitized sample must carry notCurrentEvidence=true')
    })
    it('a stripped copy of the sample used as a fresh verdict is red on binding, not green on names', () => {
      const f = tampered('stripped.json', (j) => { delete j.notCurrentEvidence })
      const { out } = runDrive(['--mode=mock', '--skip-mock-subrun', '--only=TEAM-3', `--e2e-verdict=${f}`, `--evidence-root=${join(dir, 'stripped')}`], 60_000)
      expect(out).toMatch(/E2E_VERDICT_NOT_CURRENT: missing binding field\(s\) \[boundGitHead, boundDshVersion, boundGeneratedAt\]/)
      expect(out).not.toContain('PASS cov-TEAM-3')
    })
    it('a bound verdict of a foreign single scenario scores only the mappings it really names', () => {
      const f = join(dir, 'foreign.json')
      writeFileSync(f, JSON.stringify({ ...bindingBlock(), result: 'PASS', scenarios: [{ name: 'team-create-and-message', result: 'PASS' }] }))
      const { out } = runDrive(['--mode=mock', '--skip-mock-subrun', '--only=TEAM-3,WEB-1', `--e2e-verdict=${f}`, `--evidence-root=${join(dir, 'foreign')}`], 60_000)
      expect(out).toContain('PASS cov-TEAM-3 — source=e2e green')
      // P7-T14 批2 (D3): WEB-1 was re-pointed to the scenario its row actually names
      // (web-search-fetch-roundtrip); the refusal face lives in SEC-2/WEB-4.
      expect(out).toMatch(/FAIL cov-WEB-1 — e2e witnesses missing=\[scenario "web-search-fetch-roundtrip" absent from the fresh verdict\]/)
    })
  })

describe('P7-T14 批2: per-suite vitest scoring, the e2e binding, and sample drift', () => {
  const dir = mkdtempSync(join(tmpdir(), 'p7t14-b2-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  // D1 — the defect: one suite exiting non-zero at PROCESS level (archive says every file
  // passed, zero failed assertions) reddened EVERY vitest-mapped row. Each row is now judged by
  // the suite it claims, and the reason names that suite.
  it('a sibling suite’s process-level failure reddens only its own rows, by name', () => {
    const hookNeedles = D.COVERAGE_MAP['HOOK-3'].ids.slice(1) as string[]
    writeFileSync(join(dir, 'vitest.json'), JSON.stringify({
      suites: ['tests/omo-hooks', 'tests/scripts'],
      suitesDetail: {
        'tests/omo-hooks': { ok: true, titles: hookNeedles, why: 'rc=0, 1 green title(s)' },
        'tests/scripts': { ok: false, titles: [], why: 'process rc=1 with 0 failed assertion(s) and 105 green title(s) — a process-level exit, not a test failure' },
      },
      testResults: [{ name: 'hooks.test.ts', assertionResults: hookNeedles.map((title) => ({ title, status: 'passed' })) }],
    }))
    const { out } = runDrive(['--reanalyze', `--reanalyze-from=${dir}`, '--only=HOOK-3,REL-2', `--evidence-root=${join(dir, 'out')}`], 120_000)
    expect(out).toContain('PASS cov-HOOK-3 — source=vitest green')
    expect(out).toMatch(/FAIL cov-REL-2 — vitest witnesses missing=\[suite tests\/scripts did not report success: process rc=1/)
  })
  it('a witness cannot be borrowed across suites', () => {
    const dir2 = join(dir, 'borrow')
    mkdirSync(dir2, { recursive: true })
    writeFileSync(join(dir2, 'vitest.json'), JSON.stringify({
      suites: ['tests/omo-hooks', 'tests/scripts'],
      suitesDetail: {
        'tests/omo-hooks': { ok: false, titles: [], why: 'not run clean' },
        'tests/scripts': { ok: true, titles: D.COVERAGE_MAP['REL-2'].ids.slice(1) as string[], why: 'rc=0' },
      },
      testResults: [],
    }))
    const { out } = runDrive(['--reanalyze', `--reanalyze-from=${dir2}`, '--only=HOOK-3,REL-2', `--evidence-root=${join(dir, 'out2')}`], 120_000)
    expect(out).toContain('PASS cov-REL-2 — source=vitest green')
    expect(out).toMatch(/FAIL cov-HOOK-3 — vitest witnesses missing=\[suite tests\/omo-hooks did not report success/)
  })
  it('a suite the run never produced is named, not silently green', () => {
    const dir3 = join(dir, 'no-scripts-suite')
    mkdirSync(dir3, { recursive: true })
    writeFileSync(join(dir3, 'vitest.json'), JSON.stringify({
      suites: ['tests/omo-hooks'],
      suitesDetail: { 'tests/omo-hooks': { ok: true, titles: D.COVERAGE_MAP['HOOK-3'].ids.slice(1) as string[], why: 'rc=0' } },
      testResults: [],
    }))
    const { out } = runDrive(['--reanalyze', `--reanalyze-from=${dir3}`, '--only=HOOK-3,REL-2', `--evidence-root=${join(dir, 'out3')}`], 120_000)
    expect(out).toContain('PASS cov-HOOK-3 — source=vitest green')
    expect(out).toMatch(/FAIL cov-REL-2 — vitest witnesses missing=\[suite tests\/scripts was not run in this mode/)
  })

  // D3 — fixture drift pin: a mapped e2e witness that the tracked sample does not carry is a
  // stale mapping (this is exactly how SG-2/WEB-3/LSP-2 were unreachable for two phases).
  it('every SOURCE=e2e witness name exists in the tracked sanitized sample', () => {
    const sample = JSON.parse(readFileSync(join(REPO, 'tests', 'e2e', 'fixtures', 'e2e-verdict-sanitized-sample.json'), 'utf8'))
    const names = new Set((sample.scenarios ?? []).map((s: any) => s.name))
    expect(names.size).toBeGreaterThan(0)
    for (const [id, spec] of Object.entries(D.COVERAGE_MAP)) {
      if ((spec as any).source !== 'e2e') continue
      for (const name of (spec as any).ids.slice(1) as string[]) {
        expect(names.has(name), `${id} maps e2e scenario "${name}" that the tracked sample does not carry — regenerate it with scripts/sanitize-e2e-verdict.mjs from a fresh verdict`).toBe(true)
      }
    }
  })

  // D2 — the producer side of the binding the drive’s bindingCheck consumes.
  it('the e2e driver publishes the four binding fields and the sanitizer never carries them', () => {
    const driver = readFileSync(join(REPO, 'tests', 'e2e', 'drive.mjs'), 'utf8')
    for (const key of ['boundGitHead', 'boundArtifactSha', 'boundDshVersion', 'boundGeneratedAt']) {
      expect(driver, `tests/e2e/drive.mjs must publish ${key} in its verdict`).toContain(key)
    }
    expect(driver).toContain('...verdictBinding,')
    const out = join(dir, 'sanitized.json')
    const run = spawnSync(process.execPath, [join(REPO, 'scripts', 'sanitize-e2e-verdict.mjs'), `--from=${join(REPO, 'tests', 'e2e', 'fixtures', 'e2e-verdict-sanitized-sample.json')}`, `--out=${out}`], { cwd: REPO, encoding: 'utf8', timeout: 60_000 })
    expect(run.status, run.stderr).toBe(0)
    const sample = JSON.parse(readFileSync(out, 'utf8'))
    expect(sample.notCurrentEvidence).toBe(true)
    expect(sample.scenarioCounts.total).toBe(sample.scenarios.length)
    for (const key of ['boundGitHead', 'boundArtifactSha', 'boundArtifactPath', 'boundDshVersion', 'boundGeneratedAt']) {
      expect(sample[key], `the sanitized sample must never carry ${key}: a stale binding would let an archived verdict score`).toBeUndefined()
    }
    const empty = join(dir, 'empty-verdict.json')
    writeFileSync(empty, JSON.stringify({ result: 'PASS', scenarios: [] }))
    const refused = spawnSync(process.execPath, [join(REPO, 'scripts', 'sanitize-e2e-verdict.mjs'), `--from=${empty}`, `--out=${join(dir, 'never.json')}`], { cwd: REPO, encoding: 'utf8', timeout: 60_000 })
    expect(refused.status).toBe(1)
    expect(`${refused.stdout}${refused.stderr}`).toContain('REFUSED')
  })
})
describe('P7-T14 批3: sanitizer residue guard, per-suite judgement, sidecar generator', () => {
  const dir = mkdtempSync(join(tmpdir(), 'p7t14-b3-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  const cleanSample = () => ({
    notCurrentEvidence: true,
    scenarioCounts: { total: 1, pass: 1, skipped: 0, red: 0 },
    result: 'PASS',
    sanitizer: { droppedPerScenario: ['sessionId', 'logPath', 'childLogPath', 'timeline', 'composedLlmWiring'] },
    scenarios: [{ name: 'hello', result: 'PASS', assertions: ['turn end recorded'], checks: { pluginLoaded: true }, failed: [] }],
  })

  it('the sample guard sees residue the key-name check could not (批3 R1-01/R2-F-02)', () => {
    expect(D.sampleIntegrity(cleanSample()).ok).toBe(true)
    const uuid = '512c8480-af4f-4e0c-acdb-1b934adab152'
    for (const [label, mutation] of [
      ['absolute path inside detail', (j: any) => { j.scenarios[0].detail = 'wrote /home/linletian/.dsh/profile.yml' }],
      ['sandbox tmp path', (j: any) => { j.scenarios[0].detail = 'sandbox /tmp/omo-dsh-e2e-GVfKgC' }],
      ['session dump name', (j: any) => { j.scenarios[0].detail = `see ${uuid}.jsonl` }],
      ['bare UUID', (j: any) => { j.scenarios[0].assertions = [`session ${uuid} settled`] }],
      ['childLogPath key back', (j: any) => { j.scenarios[0].childLogPath = '/tmp/x/child.jsonl' }],
      ['duplicated drop list', (j: any) => { j.sanitizer.droppedPerScenario = ['sessionId', 'sessionId', 'logPath'] }],
    ] as [string, (j: any) => void][]) {
      const j = cleanSample()
      mutation(j)
      const r = D.sampleIntegrity(j)
      expect(r.ok, `residue guard must redden: ${label}`).toBe(false)
      expect(typeof r.why).toBe('string')
    }
  })

  it('the TRACKED fixture itself is residue-free and its provenance is repo-relative', () => {
    const text = readFileSync(join(REPO, 'tests/e2e/fixtures/e2e-verdict-sanitized-sample.json'), 'utf8')
    const parsed = JSON.parse(text)
    const hits = [...text.matchAll(/\/tmp\/[A-Za-z0-9._-]*|\/home\/[A-Za-z0-9._/-]*|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[A-Za-z0-9._/-]*\.jsonl/gi)].map((m) => m[0])
    expect(hits, `fixture carries run-identity residue: ${hits.slice(0, 3).join(', ')}`).toEqual([])
    expect(String(parsed.sanitizedFrom ?? '')).not.toMatch(/^\//)
    // R2-F-02 (批4): run-varying VALUE forms must not survive into a tracked fixture either —
    // they are what made two runs of the same scenario set differ (epoch stamps, session ids).
    const runVarying = [...text.matchAll(/at=\d{10,}|sessionId=(?!<)[^\s;,')\]}]+|session-[0-9a-z-]{6,}/g)].map((m) => m[0])
    expect(runVarying, `fixture carries run-varying values: ${runVarying.slice(0, 3).join(', ')}`).toEqual([])
    expect(D.sampleIntegrity(parsed).ok).toBe(true)
    // a provenance line carrying an absolute path is reddened by the same guard
    const j = { ...parsed, sanitizedFrom: '/home/someone/.omo/evidence/x/e2e-verdict.json' }
    expect(D.sampleIntegrity(j).ok).toBe(false)
  })

  it('the per-suite judgement states real assertion counts (批3 R1-03)', () => {
    const okRun = D.perSuiteRecord(0, { ok: true, why: '3 test(s)', passed: ['a', 'b', 'c'], failed: [] })
    expect(okRun.ok).toBe(true)
    expect(okRun.why).toBe('rc=0, 3 green title(s)')
    const realFailures = D.perSuiteRecord(1, { ok: true, why: '5 test(s)', passed: ['a', 'b', 'c'], failed: ['d', 'e'] })
    expect(realFailures.ok).toBe(false)
    expect(realFailures.why).toBe('2 failed assertion(s)')
    expect(realFailures.why).not.toContain('undefined')
    const processOnly = D.perSuiteRecord(1, { ok: true, why: '3 test(s)', passed: ['a', 'b', 'c'], failed: [] })
    expect(processOnly.ok).toBe(false)
    expect(processOnly.why).toContain('process rc=1 with 0 failed assertion(s) and 3 green title(s)')
    expect(processOnly.why).not.toContain('undefined')
    const unreadable = D.perSuiteRecord(1, { ok: false, why: 'vitest json output unparsable', passed: [], failed: [] })
    expect(unreadable.ok).toBe(false)
    expect(unreadable.why).toContain('archive unreadable')
  })

  it('--write-static-binding produces the sidecar the scored run demands, or refuses by name', () => {
    const log = join(dir, 'static.log')
    writeFileSync(log, 'PASS c13 — manifest ↔ src/hooks file set: 14 ↔ 14\nverify-concerto-static: 44/44 PASS\n')
    const artifact = join(dir, 'candidate.tar.gz')
    writeFileSync(artifact, 'not-a-real-artifact-but-a-fixed-byte-source')
    // the census sidecar binds the CANDIDATE named by the artifact's own manifest, not the moving HEAD
    const candCommit = execFileSync('git', ['rev-list', '--max-parents=0', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim()
    writeFileSync(`${artifact}.manifest.json`, JSON.stringify({ product: { version: '0.0.0' }, source: { commit: candCommit }, counts: {} }))
    const run = runDrive(['--write-static-binding=' + log, '--candidate-artifact=' + artifact], 60_000)
    expect(run.rc).toBe(0)
    expect(run.out).toContain('PASS static-binding-written')
    const sidecar = JSON.parse(readFileSync(`${log}.binding.json`, 'utf8'))
    expect(sidecar.boundCandidateCommit).toBe(candCommit)
    expect(sidecar.boundManifestSha).toMatch(/^[0-9a-f]{64}$/)
    expect(sidecar.boundGitHead).toBe(GIT_HEAD)
    expect(sidecar.boundDshVersion).toBe(DSH_VERSION)
    expect(typeof sidecar.boundGeneratedAt).toBe('string')
    const measured = spawnSync('sha256sum', [artifact], { encoding: 'utf8' }).stdout.trim().split(' ')[0]
    expect(sidecar.boundArtifactSha).toBe(measured)
    const noArtifact = runDrive(['--write-static-binding=' + log], 60_000)
    expect(noArtifact.rc).not.toBe(0)
    expect(noArtifact.out).toContain('REFUSED: --write-static-binding requires --candidate-artifact')
    const missingLog = runDrive(['--write-static-binding=' + join(dir, 'nope.log'), '--candidate-artifact=' + artifact], 60_000)
    expect(missingLog.rc).not.toBe(0)
    expect(missingLog.out).toContain('REFUSED: the census log')
  })

  it('a live witness PATH is a per-run flag while its LABEL SET stays tracked (P7-T15 批14 cycle fix)', () => {
    // Why this leg exists: the witness FILE PATH used to be baked into COVERAGE_MAP, so certifying
    // a second live run required editing tracked content, which forced a re-freeze and invalidated
    // the very pair being certified. The path is now `--team-witness/--ui-witness/
    // --tool-face-witness/--boot-witness`; what stays pinned here is that the labels — the
    // load-bearing half — come from the tracked mapping and are enforced fail-closed.
    const dir = mkdtempSync(join(tmpdir(), 'b14-witness-'))
    try {
      const map = (D as any).COVERAGE_MAP
      const team9 = join(dir, 'team9-witness.log')
      const tools = join(dir, 'tool-face.log')
      // the fixture is GENERATED from the tracked label set: change a label in the mapping and the
      // fixture stops matching, so this leg cannot drift into approving a weakened witness
      writeFileSync(team9, map['TEAM-9'].ids.slice(1).join('\n') + '\n')
      const sgLabels: string[] = map['SG-4'].ids.slice(1)
      const token: string = (sgLabels.join('\n').match(/\{([A-Z][A-Z0-9_]*)\}/g) ?? [''])[0]
      expect(token, 'the SG-4 mapping is expected to carry a named parameter token').not.toBe('')
      // every cited label is written into the fixture, token substituted — a label added to the
      // tracked mapping without the fixture knowing about it turns this leg red
      writeFileSync(tools, sgLabels.map((l) => l.split(token).join('b14-probe-value')).join('\n') + '\n')
      const sgLabel: string = sgLabels.find((l) => l.includes(token)) ?? ''
      expect(sgLabel).not.toBe('')
      const base = ['--mode=live', '--sources=log', '--only=TEAM-9,SG-4', `--evidence-root=${join(dir, 'ev')}`]

      // (1) the flag is missing ⇒ named red, and the name says which flag to pass
      const noFlag = runDrive(base, 120_000)
      expect(noFlag.out).toContain('WITNESS_PATH_NOT_SUPPLIED: SOURCE=log key team9 (TEAM-9) needs --team-witness <path>')
      expect(noFlag.out).toContain('WITNESS_PATH_NOT_SUPPLIED: SOURCE=log key tools (SG-4 / WEB-6 / EDIT-4 / LSP-5) needs --tool-face-witness <path>')

      // (2) the flag is there and the tracked labels are in the file ⇒ green, with no path in tracked content
      const withFlag = runDrive([...base, `--team-witness=${team9}`, `--tool-face-witness=${tools}`, '--witness-param', 'SANDBOX_HOME=b14-probe-value'], 120_000)
      expect(withFlag.out).toContain('PASS cov-TEAM-9 — source=log green: 10 witness(es)')
      expect(withFlag.out).toContain('PASS cov-SG-4 — source=log green: 3 witness(es)')
      const raw = readFileSync(join(REPO, 'scripts', 'full-acceptance-drive.mjs'), 'utf8')
      for (const stale of ['.omo/evidence/p7t15/pair1/team9-witness.log', '.omo/evidence/p7t15/pair1/ui-witness.log', '.omo/evidence/p7t15/pair1/live-tool-face.log', '.omo/evidence/p7t15/pair1/live-web-profile-boot.log']) {
        expect(raw, `a per-run witness path must not be baked into the mapping again: ${stale}`).not.toContain(stale)
      }

      // (3) a named parameter left unset is a named red — the mapping never loosens into a prefix match
      const noParam = runDrive([...base, `--team-witness=${team9}`, `--tool-face-witness=${tools}`], 120_000)
      expect(noParam.out).toContain(`WITNESS_PARAM_NOT_SUPPLIED: --witness-param SANDBOX_HOME=<value> is needed for label "${sgLabel}"`)

      // (4) direction test: a parameter value the witness never printed is red by name
      const wrongParam = runDrive([...base, `--team-witness=${team9}`, `--tool-face-witness=${tools}`, '--witness-param', 'SANDBOX_HOME=b14-WRONG-value'], 120_000)
      expect(wrongParam.out).toContain(`witness "${sgLabel.split(token).join('b14-WRONG-value')}" in ${tools}`)

      // (5) the static self-check still has teeth for the parameterized rows: an unregistered key
      // and a malformed token are named without running anything
      const badMap = { 'ZZ-1': { source: 'log', ids: ['@witness:nosuchkey', 'LABEL'] }, 'ZZ-2': { source: 'log', ids: ['@witness:team9', 'x {lower} y'] } }
      const problems = (D as any).mappingAgainstSourceRegistries(badMap) as string[]
      expect(problems.some((p) => p.includes('ZZ-1 -> @witness:nosuchkey is not a registered WITNESS_KEYS entry')), JSON.stringify(problems)).toBe(true)
      expect(problems.some((p) => p.includes('malformed parameter token')), JSON.stringify(problems)).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('a pair first run may serve as the prior of its pair — and only for that (P7-T15 批14, L15-21)', () => {
    // The pairing face used to demand `prior.red === 0`. A pair FIRST run is red on exactly two
    // rows by construction — hygiene-prior-run-consistency (no prior exists yet) and cov-REL-4
    // (carried by it) — so no first run could ever be accepted as a prior and the pair could never
    // close. The replacement rule grades the prior by its recorded BLOCKING set and keeps the
    // candidate-triple equality, which is what the row was always meant to prove.
    const dir = mkdtempSync(join(tmpdir(), 'b14-prior-'))
    try {
      const artifact = join(dir, 'candidate.tar.gz')
      writeFileSync(artifact, 'pairing-face-fixture-bytes')
      const candCommit = execFileSync('git', ['rev-list', '--max-parents=0', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim()
      writeFileSync(`${artifact}.manifest.json`, JSON.stringify({ product: { version: '0.0.0' }, source: { commit: candCommit } }))
      const sha = (f: string) => createHash('sha256').update(readFileSync(f)).digest('hex')
      const artSha = sha(artifact), manSha = sha(`${artifact}.manifest.json`)
      const priorFile = (blocking: string[], artifactSha = artSha) => {
        const f = join(dir, `prior-${blocking.length}-${artifactSha.slice(0, 6)}.json`)
        writeFileSync(f, JSON.stringify({
          generatedAt: 'fixture', mode: 'live', rows: 124, green: 116, red: 8, reds: [],
          sourceBinding: { artifactSha, manifestSha: manSha, candidateCommit: candCommit, dshVersion: DSH_VERSION },
          scopeRuling: { blockingRedIds: blocking },
        }))
        return f
      }
      const mkdir = join(dir, 'dsh-home'); mkdirSync(mkdir, { recursive: true })
      const base = ['--mode=live', '--sources=log', `--candidate-artifact=${artifact}`, `--expect-candidate-commit=${candCommit}`,
        `--expect-manifest-sha=${manSha}`, `--expect-artifact-sha=${artSha}`, `--dsh-home=${mkdir}`, `--evidence-root=${join(dir, 'ev')}`]

      const paired = runDrive([...base, `--prior-verdict=${priorFile(['hygiene-prior-run-consistency', 'cov-REL-4'])}`], 120_000)
      expect(paired.out).toContain('PASS hygiene-prior-run-consistency —')
      expect(paired.out).toContain('PASS cov-REL-4 —')

      // a prior blocked by anything else is still refused, by name
      const foreign = runDrive([...base, `--prior-verdict=${priorFile(['hygiene-prior-run-consistency', 'cov-REL-4', 'cov-INS-1'])}`], 120_000)
      expect(foreign.out).toContain('the prior run was blocked by reds outside the pairing rows themselves: cov-INS-1')

      // and the candidate triple must still be identical — the pairing face keeps its real teeth
      const other = runDrive([...base, `--prior-verdict=${priorFile(['hygiene-prior-run-consistency', 'cov-REL-4'], createHash('sha256').update('other candidate').digest('hex'))}`], 120_000)
      expect(other.out).toContain('PRIOR_RUN_MISMATCH: artifactSha')
      expect((D as any).PAIRING_SELF_ROWS).toEqual(new Set(['hygiene-prior-run-consistency', 'cov-REL-4']))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('the real-home hygiene digest is config-scope, with the exclusion named and the teeth kept (L15-20 ruling C, 批15)', () => {
    // Ruling C pair of proofs: the e2e scenario guard runs against an isolated digest target, and the
    // run-level hygiene face digests the REAL home over its config face, excluding runtime/session
    // state that a live workstation writes by itself. This leg pins both halves of that claim: the
    // excluded entries must not flip the digest, and a rewritten config file MUST flip it.
    const dir = mkdtempSync(join(tmpdir(), 'b15-digest-'))
    try {
      const runtime = (D as any).DSH_HOME_CONFIG_EXCLUSIONS as string[]
      expect(runtime.length).toBeGreaterThan(0)
      for (const n of [...runtime, 'profiles', 'patches']) mkdirSync(join(dir, n))
      writeFileSync(join(dir, 'profiles', 'cordis.patch.yml'), 'one')
      writeFileSync(join(dir, 'patches', 'x.yml'), 'one')
      writeFileSync(join(dir, runtime[0], 'a.jsonl'), 'one')
      const before = (D as any).realDshHomeDigest(dir)
      expect(before.digest).toMatch(/^[0-9a-f]{64}$/)
      expect([...before.skipped].sort()).toEqual([...runtime].sort())

      // runtime/session state churn does not flip a config-scope claim
      writeFileSync(join(dir, runtime[0], 'b.jsonl'), 'churn')
      expect((D as any).realDshHomeDigest(dir).digest).toBe(before.digest)

      // and a rewritten config file does — the narrowing did not disarm the check.
      // DETERMINISM (CI run 50238117709): realDshHomeDigest fingerprints `name|size|mtimeMs`, so an
      // EQUAL-LENGTH rewrite moves the digest only through mtime — and where mtime resolution is
      // coarse (both writes landing in the same millisecond, as measured on the CI runner; the dev
      // face with ns-resolution ext4 always moved it) the digest stayed byte-identical and this leg
      // went red. A SIZE change is the deterministic tooth; the mtime path stays a secondary signal
      // the leg must not rely on.
      writeFileSync(join(dir, 'profiles', 'cordis.patch.yml'), 'two-two')
      expect((D as any).realDshHomeDigest(dir).digest).not.toBe(before.digest)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('P7-T13 fresh-checkout face: preflight shape teeth vs scoring authority, and the e2e refusal order (arbiter-ci-fresh R1/R2, 2026-12-18)', () => {
  // Why this group exists: PR #29 (feature/phase7-dev -> develop) CI gate 2 ran in a FRESH checkout
  // (GitHub Actions run 50230533222 / job 154919224951) where the gitignored `.omo/evidence/` tree
  // does not exist. Two tracked self-checks went red there for the WRONG reason: the log preflight
  // demanded the presence of frozen evidence it cannot see in a fresh clone (SEC-1/REL-3), and the
  // `--e2e-verdict` refusal against the frozen archive sat behind an existence test, so an absent
  // archive degraded into a generic "fresh verdict absent" line instead of the named refusal.
  // HERMETIC RULE (R4): no leg here renames, hides, or mutates the real `.omo/evidence/` tree. The
  // fresh face is reproduced the way the artifact-face group already does it — a tmpdir face with
  // copied drivers, whose REPO_ROOT simply carries no evidence tree — and everything else is a
  // pure-function probe or a tmpdir path.
  const sec1 = D.COVERAGE_MAP['SEC-1'] as { source: string; ids: string[] }
  const rel3 = D.COVERAGE_MAP['REL-3'] as { source: string; ids: string[] }
  expect(sec1.source).toBe('log')
  expect(rel3.source).toBe('log')
  const sec1Path = sec1.ids[0]
  const rel3Path = rel3.ids[0]

  // A tmpdir "face" = the same driver the CI runs, but rooted where nothing frozen exists.
  const makeFace = (name: string) => {
    const face = mkdtempSync(join(tmpdir(), `p7t13-fresh-${name}-`))
    const faceDir = join(face, 'acceptance')
    mkdirSync(faceDir, { recursive: true })
    const cp = (from: string, to: string, rewrite?: [string, string]) => {
      let text = readFileSync(from, 'utf8')
      if (rewrite) text = text.split(rewrite[0]).join(rewrite[1])
      writeFileSync(join(faceDir, to), text)
    }
    cp(join(REPO, 'scripts', 'full-acceptance-drive.mjs'), 'full-acceptance-drive.mjs')
    cp(join(REPO, 'scripts', 'fresh-install-drive.mjs'), 'fresh-install-drive.mjs', ["'../tests/e2e/mock-llm-server.mjs'", "'./mock-llm-server.mjs'"])
    cp(join(REPO, 'tests', 'e2e', 'mock-llm-server.mjs'), 'mock-llm-server.mjs')
    cp(join(REPO, 'docs', 'plans', 'phase7-dev', 'phase7-tasks.md'), 'phase7-tasks.md')
    cp(join(REPO, 'tests', 'e2e', 'fixtures', 'e2e-verdict-sanitized-sample.json'), 'e2e-verdict-sanitized-sample.json')
    return face
  }
  const runFace = (face: string, args: string[]) => {
    const res = spawnSync(process.execPath, [join(face, 'acceptance', 'full-acceptance-drive.mjs'), ...args], { cwd: face, encoding: 'utf8', timeout: 120_000 })
    return { rc: res.status ?? -1, text: (res.stdout ?? '') + (res.stderr ?? '') }
  }

  it('an absent plain log mapping is NOT a preflight red; an absolute path, a `..` escape, a sibling prefix, a missing path and an empty label all are', () => {
    // R1: the mapping is checked against the SOURCE REGISTRIES, not against this checkout. A legal
    // frozen-log row pointing at evidence a fresh clone does not carry must stay silent here — the
    // existence tooth belongs to scoring, where a green would otherwise be unfounded.
    const absent = { 'SIM-OK': { source: 'log', ids: ['.omo/evidence/p7t99/nonexistent-sim.log', 'SIM-LABEL-THAT-NOBODY-PRINTED-YET'] } }
    expect(D.mappingAgainstSourceRegistries(absent)).toEqual([])
    const probe = {
      'SIM-ABS': { source: 'log', ids: ['/etc/passwd', 'x'] },
      'SIM-ESCAPE': { source: 'log', ids: ['.omo/evidence/../secrets.log', 'x'] },
      'SIM-SIBLING': { source: 'log', ids: ['.omo/evidence-evil/x.log', 'x'] },
      'SIM-OUTSIDE': { source: 'log', ids: ['tests/e2e/fixtures/e2e-verdict-sanitized-sample.json', 'x'] },
      'SIM-NOLABEL': { source: 'log', ids: ['.omo/evidence/p7t99/sim.log'] },
      'SIM-EMPTYLABEL': { source: 'log', ids: ['.omo/evidence/p7t99/sim.log', ''] },
      'SIM-NONSTRINGLABEL': { source: 'log', ids: ['.omo/evidence/p7t99/sim.log', 42 as any] },
      'SIM-EMPTYIDS': { source: 'log', ids: [] as any },
      'SIM-NOTARRAY': { source: 'log', ids: '.omo/evidence/p7t99/sim.log' as any },
    }
    const bad = D.mappingAgainstSourceRegistries(probe) as string[]
    // never a throw: a malformed row is a named problem, it does not crash the self-check
    expect(bad.some((b) => b.includes('SIM-ABS') && b.includes('is not a repo-relative path under .omo/evidence/')), JSON.stringify(bad)).toBe(true)
    expect(bad.some((b) => b.includes('SIM-ESCAPE') && b.includes('is not a repo-relative path under .omo/evidence/')), JSON.stringify(bad)).toBe(true)
    expect(bad.some((b) => b.includes('SIM-SIBLING') && b.includes('is not a repo-relative path under .omo/evidence/')), JSON.stringify(bad)).toBe(true)
    expect(bad.some((b) => b.includes('SIM-OUTSIDE') && b.includes('is not a repo-relative path under .omo/evidence/')), JSON.stringify(bad)).toBe(true)
    expect(bad.some((b) => b.includes('SIM-NOLABEL') && b.includes('cites no label')), JSON.stringify(bad)).toBe(true)
    expect(bad.some((b) => b.includes('SIM-EMPTYLABEL') && b.includes('cites an empty label')), JSON.stringify(bad)).toBe(true)
    expect(bad.some((b) => b.includes('SIM-NONSTRINGLABEL') && b.includes('cites an empty label')), JSON.stringify(bad)).toBe(true)
    expect(bad.some((b) => b.includes('SIM-EMPTYIDS') && b.includes('log needs [witness key')), JSON.stringify(bad)).toBe(true)
    expect(bad.some((b) => b.includes('SIM-NOTARRAY') && b.includes('log needs [witness key')), JSON.stringify(bad)).toBe(true)
    // and the tracked map itself stays clean on this face (no frozen log is demanded by name)
    expect(D.mappingAgainstSourceRegistries()).toEqual([])
    expect(D.mappingAgainstSourceRegistries(probe).some((b: string) => /SEC-1|REL-3/.test(b))).toBe(false)
  })

  it('the evidence directory itself is never a legal witness path — bare, trailing slash, or dot segment', () => {
    // rev1a follow-up (2026-12-18): the containment tooth is a STRICT prefix test. resolve() turns
    // `.omo/evidence`, `.omo/evidence/` and `.omo/evidence/.` into the evidence root itself, and a
    // row that points at the tree rather than at a file under it is named — the previous form
    // accepted the bare directory. A row one level deeper stays clean, so the tooth is the tree
    // itself and not nesting depth.
    const probe = {
      'SIM-EVDIR': { source: 'log', ids: ['.omo/evidence', 'l'] },
      'SIM-EVDIR-SLASH': { source: 'log', ids: ['.omo/evidence/', 'l'] },
      'SIM-EVDIR-DOT': { source: 'log', ids: ['.omo/evidence/.', 'l'] },
      'SIM-LEGAL-NESTED': { source: 'log', ids: ['.omo/evidence/p7t99/sim/nested-absent-sim.log', 'l'] },
    }
    const bad = D.mappingAgainstSourceRegistries(probe) as string[]
    for (const id of ['SIM-EVDIR', 'SIM-EVDIR-SLASH', 'SIM-EVDIR-DOT']) {
      expect(bad.some((b) => b.startsWith(`${id} -> log witness path`) && b.includes('is not a repo-relative path under .omo/evidence/')), JSON.stringify(bad)).toBe(true)
    }
    expect(bad.some((b) => b.startsWith('SIM-LEGAL-NESTED')), JSON.stringify(bad)).toBe(false)
  })

  it('a malformed @witness: label is a named problem and never crashes the self-check (key registration and {PARAM} semantics untouched)', () => {
    // rev1a follow-up (2026-12-18): the keyed branch called label.trim()/label.match() on whatever
    // the row carried, so a non-string label threw and took the whole preflight down with it. The
    // guard makes it a NAMED problem; what must NOT change is the key-registration tooth, the flag
    // names, and the {PARAM} token well-formedness check.
    const probe = {
      'SIM-W-NUM': { source: 'log', ids: ['@witness:team9', 42 as any] },
      'SIM-W-NULL': { source: 'log', ids: ['@witness:team9', null as any] },
      'SIM-W-GOOD': { source: 'log', ids: ['@witness:team9', 'TEAM9DONE'] },
      'SIM-W-TOKEN': { source: 'log', ids: ['@witness:team9', 'x {lower} y'] },
    }
    let bad: string[] = []
    expect(() => { bad = D.mappingAgainstSourceRegistries(probe) }).not.toThrow()
    expect(bad.some((b) => b.includes('SIM-W-NUM -> @witness:team9 cites an empty label')), JSON.stringify(bad)).toBe(true)
    expect(bad.some((b) => b.includes('SIM-W-NULL -> @witness:team9 cites an empty label')), JSON.stringify(bad)).toBe(true)
    expect(bad.some((b) => b.startsWith('SIM-W-GOOD')), JSON.stringify(bad)).toBe(false)
    expect(bad.some((b) => b.includes('SIM-W-TOKEN') && b.includes('malformed parameter token')), JSON.stringify(bad)).toBe(true)
  })

  it('a checkout that carries no frozen evidence scores those rows red by name and never green (fresh face)', () => {
    // This is the CI face: the tracked mapping names `.omo/evidence/...` logs that a fresh clone
    // never has. Preflight stays quiet about them; scoring names the absence — the pairing that
    // makes the preflight relaxation safe (no fake-green path exists).
    const face = makeFace('absent')
    try {
      const { text } = runFace(face, ['--mode=mock', '--sources=log', '--only=SEC-1,REL-3', `--evidence-root=${join(face, 'ev')}`])
      expect(text).toMatch(new RegExp(`FAIL cov-SEC-1 — log witnesses missing=\\[frozen log absent: ${sec1Path.replace(/[/.]/g, '\\$&')}\\]`))
      expect(text).toMatch(new RegExp(`FAIL cov-REL-3 — log witnesses missing=\\[frozen log absent: ${rel3Path.replace(/[/.]/g, '\\$&')}\\]`))
      expect(text).not.toMatch(/PASS cov-SEC-1/)
      expect(text).not.toMatch(/PASS cov-REL-3/)
      expect(text).not.toMatch(/PASS canonical-verdict-marker/)
      // the retired message is gone from the whole emitted face, and the preflight row does not
      // name the two absent frozen logs. (That row is itself red on an unpacked face for the
      // already-registered reason — the dev-only suite dirs and the tests/-face sample — which is
      // exactly why the pin here is "no log witness is named at all", not "the row is green".)
      expect(text).not.toContain('does not exist in this checkout')
      const preflight = text.split('\n').find((l) => l.includes('coverage-ids-exist-in-source-registry')) ?? ''
      expect(preflight, `preflight must not name absent frozen logs: ${preflight}`).not.toMatch(/SEC-1|REL-3/)
      expect(preflight, `preflight must not name any log witness in a face with no evidence tree: ${preflight}`).not.toMatch(/log witness/)
    } finally {
      rmSync(face, { recursive: true, force: true })
    }
  })

  it('a frozen log that IS present still gets its labels checked — an invented label is named twice (preflight + scoring)', () => {
    // The anti-fabrication tooth from P7-T15 批9 survives the fresh-checkout relaxation: on a face
    // that carries the file, a label the file never printed is a named preflight red AND a named
    // scoring red. The face is a tmpdir copy, so no real evidence file is touched.
    const face = makeFace('present')
    try {
      const log = join(face, sec1Path)
      mkdirSync(join(log, '..'), { recursive: true })
      const [keep, invented] = sec1.ids.slice(1)
      writeFileSync(log, `${keep}\n(this face carries one of the two labels)\n`)
      const { text } = runFace(face, ['--mode=mock', '--sources=log', '--only=SEC-1', `--evidence-root=${join(face, 'ev')}`])
      expect(text).toMatch(new RegExp(`coverage-ids-exist-in-source-registry .*log witness ${JSON.stringify(sec1Path).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} never contains the label`))
      expect(text).toMatch(new RegExp(`FAIL cov-SEC-1 — log witnesses missing=\\[witness "${invented}" in ${sec1Path.replace(/[/.]/g, '\\$&')}\\]`))
      expect(text).not.toMatch(/PASS cov-SEC-1/)
    } finally {
      rmSync(face, { recursive: true, force: true })
    }
  })

  it('the frozen-archive refusal is named on a face that carries no evidence tree at all (hermetic R2 pin)', () => {
    // rev2 MINOR-1 (2026-12-18): the repo-face leg below points at the archive path as it exists in
    // THIS checkout. The guarantee must not depend on that. On a tmpdir face whose REPO_ROOT carries
    // no `.omo/evidence/`, the tracked relative form `E2E_FROZEN_ARCHIVE` resolves (lexically, which
    // is what R2 requires) onto a file the face does not have — and the refusal is still named,
    // never degraded into "fresh verdict absent". This is exactly the CI / fresh-checkout shape of
    // PR #29 run 50230533222, reproduced without touching the real evidence tree.
    const face = makeFace('e2erefusal')
    try {
      const { text } = runFace(face, ['--mode=mock', '--skip-mock-subrun', '--only=TEAM-3', `--e2e-verdict=${D.E2E_FROZEN_ARCHIVE}`, `--evidence-root=${join(face, 'ev')}`])
      expect(text).toMatch(/FAIL cov-TEAM-3 — e2e witnesses missing=\[--e2e-verdict points at the archived \.omo\/evidence\/p5t12\/e2e-verdict-final\.json; an archive from an earlier run cannot certify\]/)
      expect(text).not.toContain('fresh verdict absent')
      expect(text).not.toMatch(/PASS cov-TEAM-3/)
      expect(text).not.toMatch(/PASS canonical-verdict-marker/)
    } finally {
      rmSync(face, { recursive: true, force: true })
    }
  })

  it('--e2e-verdict is refused for the sample and for the frozen archive BEFORE any existence test (R2)', () => {
    // On the dev face the archive exists, so the old order still named it. On the CI/fresh face it
    // does NOT exist, and there the old order reported only "fresh verdict absent" — the refusal
    // vanished exactly where the guarantee mattered. Both faces are pinned here without touching
    // the real tree: the relative form resolves against REPO and hits the archived path lexically.
    const dir = mkdtempSync(join(tmpdir(), 'p7t13-refusal-'))
    try {
      const run = (args: string[]) => runDrive(['--mode=mock', '--skip-mock-subrun', '--only=TEAM-3', `--evidence-root=${join(dir, 'ev')}`, ...args], 60_000)
      const archiveRel = run([`--e2e-verdict=${D.E2E_FROZEN_ARCHIVE}`])
      expect(archiveRel.out).toMatch(new RegExp(`--e2e-verdict points at the archived ${D.E2E_FROZEN_ARCHIVE.replace(/[/.]/g, '\\$&')}; an archive from an earlier run cannot certify`))
      expect(archiveRel.out).not.toContain('fresh verdict absent')
      const archiveAbs = run([`--e2e-verdict=${join(REPO, D.E2E_FROZEN_ARCHIVE)}`])
      expect(archiveAbs.out).toMatch(/points at the archived \.omo\/evidence\/p5t12\/e2e-verdict-final\.json/)
      const sample = run([`--e2e-verdict=${join(REPO, 'tests/e2e/fixtures/e2e-verdict-sanitized-sample.json')}`])
      expect(sample.out).toMatch(/--e2e-verdict points at the structural sample/)
      const viaSampleFlag = run(['--e2e-sample', join(dir, 'my-sample.json'), `--e2e-verdict=${join(dir, 'my-sample.json')}`])
      expect(viaSampleFlag.out).toMatch(/--e2e-verdict points at the structural sample/)
      // a path that is merely not there keeps its own named red — the refusal order did not
      // swallow the ordinary missing-file case
      const absent = run([`--e2e-verdict=${join(dir, 'never-written-verdict.json')}`])
      expect(absent.out).toMatch(/fresh verdict absent: [^\]]*never-written-verdict\.json/)
      expect(absent.out).not.toMatch(/points at the archived|points at the structural sample/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
