#!/usr/bin/env node
/**
 * scripts/sanitize-e2e-verdict.mjs — P7-T14 批2 (D3).
 *
 * Regenerates the TRACKED structural sample `tests/e2e/fixtures/e2e-verdict-sanitized-sample.json`
 * from a FRESH mock-LLM e2e verdict (the JSON object the e2e driver prints on stdout).
 *
 * Why this exists: the acceptance driver (`scripts/full-acceptance-drive.mjs`) proves that every
 * SOURCE=e2e-scenarios mapping names a REAL scenario by checking the name against this sample,
 * and the sample is the only e2e artefact that ships inside the release (the evidence tree is
 * gitignored). The sample was generated once in P5-T12 and never regenerated, so scenarios added
 * since then were absent — a mapped name for a real scenario was then refused as
 * "not a real scenario name". That is a fixture-drift defect, not a policy: the policy (RULING
 * RULING① / e2ePolicy) is unchanged — the sample is STRUCTURE ONLY, keeps
 * `notCurrentEvidence: true`, and NEVER scores an acceptance ID. Only the FRESH bound verdict of
 * the run being certified can score, and that path is `--e2e-verdict`.
 *
 * Sanitization contract (byte-for-byte the semantics recorded in the fixture's own
 * `sanitizer` block, plus the run-identity fields the D2 binding added):
 *   dropped top level : digestTarget, realDshUntouched, boundGitHead, boundArtifactSha,
 *                       boundArtifactPath, boundDshVersion, boundGeneratedAt
 *   dropped per scenario: sessionId, logPath, timeline, composedLlmWiring
 *   kept              : result, scenarioCounts, skippedSandboxVanished (names+paths only),
 *                       bootMirrorDrops, and per scenario name/result/assertions/checks/failed
 * The output is deterministic (sorted keys) so a regeneration with the same run data is diffable.
 *
 * Usage: node scripts/sanitize-e2e-verdict.mjs --from <verdict.json|log with the JSON tail>
 *        [--out tests/e2e/fixtures/e2e-verdict-sanitized-sample.json] [--check]
 *   --check  compare against the current fixture and exit 1 on drift (no write)
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const REPO = resolve(import.meta.dirname, '..')
const DEFAULT_OUT = 'tests/e2e/fixtures/e2e-verdict-sanitized-sample.json'
const DROP_TOP = ['digestTarget', 'realDshUntouched', 'boundGitHead', 'boundArtifactSha', 'boundArtifactPath', 'boundDshVersion', 'boundGeneratedAt', 'sanitizedFrom', 'sanitizer', 'notCurrentEvidence', 'schema', 'fixtureContract', 'scenarioCounts', 'skippedSandboxVanished', 'bootMirrorDrops']
// P7-T14 批3 (R1-01/R2-F-02): `childLogPath` joins the drop list — a child session's dump path is
// as run-specific as the parent's, and keeping it leaked an absolute /tmp path + a UUID.
const DROP_SCENARIO = ['sessionId', 'logPath', 'childLogPath', 'timeline', 'composedLlmWiring', 'sandboxVanishedMidScenario', 'bonus']
// A dropped KEY is not enough: run identity also rides inside free text (a scenario `detail`,
// an assertion message, a `summary`). Every kept string is therefore scrubbed, and the scrub list
// is the same set of shapes the fixture's own contract promises to have removed.
const DROP_NESTED_KEY = /(Path$|Dir$|^sessionId$|^timeline$|^composedLlmWiring$|^logPath$)/
// R2-F-02 (P7-T14 批4): the label-only scrub left two run-varying forms inside kept prose —
// `at=<epoch millis>` (13 digits, changes every run) and `sessionId=session-…` where only the UUID
// part had been labelled. Both break the promise that two runs of the SAME scenario set sanitize to
// the same content, so the value shapes themselves are labelled, not just their embedded UUIDs.
const SCRUB_PATTERNS = [
  [/\bsessionId=[^\s;,')\]}]+/gi, 'sessionId=<session>'],
  [/\bsess[-_]?[0-9a-z][0-9a-z-]{5,}\b/gi, '<session>'],
  [/\bat=\d{10,}/g, 'at=<epoch>'],
  [/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<uuid>'],
  [/\S*\.jsonl\b/gi, '<log>'],
  [/(?:\/[A-Za-z0-9._-]+){2,}/g, '<path>'],
]
const scrubStrings = (v) => (Array.isArray(v)
  ? v.map(scrubStrings)
  : v && typeof v === 'object'
    ? Object.fromEntries(Object.entries(v).filter(([k]) => !DROP_NESTED_KEY.test(k)).map(([k, val]) => [k, scrubStrings(val)]))
    : typeof v === 'string' ? SCRUB_PATTERNS.reduce((acc, [re, to]) => acc.replace(re, to), v)
      : v)

function readVerdict(path) {
  const text = readFileSync(path, 'utf8')
  try { return JSON.parse(text) } catch { /* fall through to the tail scan */ }
  const lines = text.split('\n')
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i].trim()
    if (!line.startsWith('{') || !line.endsWith('}')) continue
    try {
      const parsed = JSON.parse(line)
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.scenarios)) return parsed
    } catch { /* keep scanning upwards */ }
  }
  throw new Error(`no verdict JSON with a scenarios[] array found in ${path}`)
}

const sortDeep = (v) => (Array.isArray(v)
  ? v.map(sortDeep)
  : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortDeep(v[k])]))
    : v)

const args = process.argv.slice(2)
let from = null
let out = DEFAULT_OUT
let check = false
for (const a of args) {
  const eq = a.indexOf('=')
  const flag = eq === -1 ? a : a.slice(0, eq)
  const value = eq === -1 ? null : a.slice(eq + 1)
  if (flag === '--from') from = value
  else if (flag === '--out') out = value
  else if (flag === '--check') check = true
  else { console.error(`unknown argument: ${a}`); process.exit(2) }
  if ((flag === '--from' || flag === '--out') && !value) { console.error(`${flag} needs a value`); process.exit(2) }
}
if (!from) { console.error('usage: --from <verdict json or log> [--out <path>] [--check]'); process.exit(2) }

const verdict = readVerdict(from)
if (!Array.isArray(verdict.scenarios) || verdict.scenarios.length === 0) {
  console.error('REFUSED: the verdict carries no scenarios[] — a sanitized sample of an empty run would certify nothing')
  process.exit(1)
}
const scenarios = verdict.scenarios.map((sc) => {
  const kept = {}
  for (const [k, v] of Object.entries(sc)) if (!DROP_SCENARIO.includes(k)) kept[k] = v
  if (kept.checks && typeof kept.checks === 'object') {
    kept.checks = Object.fromEntries(Object.entries(kept.checks).filter(([k]) => !/path|dir|session|log$/i.test(k)))
  }
  return sortDeep(scrubStrings(kept))
})
const counts = verdict.scenarioCounts ?? {
  total: scenarios.length,
  pass: scenarios.filter((s) => s.result === 'PASS').length,
  skipped: scenarios.filter((s) => s.result === 'SKIP').length,
  red: scenarios.filter((s) => s.result !== 'PASS' && s.result !== 'SKIP').length,
}
let sample = sortDeep({
  schema: 'e2e-verdict-sanitized-sample/v1',
  notCurrentEvidence: true,
  fixtureContract: 'STRUCTURE ONLY. Names, results, assertion names and the check-name set of a real mock-LLM e2e run; run- and machine-specific values (session ids, absolute paths, model timelines, dump/digest targets, and the candidate binding fields) are dropped. This file can prove that a mapped scenario NAME is real; it can never score an acceptance ID — scoring reads the fresh bound verdict (--e2e-verdict).',
  // R2-F-02: the provenance line must not smuggle the operator's absolute path into a TRACKED
  // file — it is recorded repository-relative (or <outside>/basename when the verdict is elsewhere).
  sanitizedFrom: (from.startsWith(REPO + '/') ? from.slice(REPO.length + 1)
    : (from.startsWith('/') ? `<outside>/${from.split('/').pop()}` : from)),
  sanitizer: {
    tool: 'scripts/sanitize-e2e-verdict.mjs',
    droppedTopLevel: DROP_TOP.filter((k) => verdict[k] !== undefined || ['digestTarget', 'realDshUntouched'].includes(k)),
    // the union, de-duplicated: the list must state what was stripped, not repeat itself
    droppedPerScenario: [...new Set(DROP_SCENARIO.filter((k) => verdict.scenarios.some((sc2) => sc2?.[k] !== undefined)).concat(DROP_SCENARIO))],
    reason: 'session ids, absolute paths, model timelines, dump paths and the candidate-binding fields are run- and machine-specific; they are not stable and must not be version-controlled',
  },
  result: verdict.result ?? 'PASS',
  scenarioCounts: counts,
  skippedSandboxVanished: (verdict.skippedSandboxVanished ?? []).map((s) => sortDeep({ scenario: s.scenario })),
  bootMirrorDrops: verdict.bootMirrorDrops ?? 0,
  scenarios,
})
if (sample.scenarioCounts.total !== scenarios.length) {
  console.error(`REFUSED: declared total=${sample.scenarioCounts.total} but ${scenarios.length} scenarios were sanitized — the sample would fail its own integrity check`)
  process.exit(1)
}
const text = JSON.stringify(sample, null, 1) + '\n'
const outPath = resolve(REPO, out)
// The whole envelope is scrubbed too (not only scenarios[]): a prose field of a tracked fixture
// must not carry an absolute path, a dump name or a UUID either.
sample = sortDeep(scrubStrings(sample))

if (check) {
  const currentText = readFileSync(outPath, 'utf8')
  if (currentText === text) { console.log(`sample current: ${outPath} (${scenarios.length} scenarios), byte-identical`); process.exit(0) }
  // P7-T14 批3: `--check` answers "would a regeneration change the CERTIFIED content?", so the
  // provenance line (sanitizedFrom: which run/verdict this came from) is excluded from the
  // comparison — two runs of the same scenario set must compare content-identical, while a real
  // structural change still goes red. The wording says which case fired.
  const stripProvenance = (obj) => {
    const o = { ...(obj ?? {}) }
    delete o.sanitizedFrom
    if (o.sanitizer) o.sanitizer = { ...o.sanitizer }
    return sortDeep(o)
  }
  const a = JSON.stringify(stripProvenance(JSON.parse(currentText)))
  const b = JSON.stringify(stripProvenance(sample))
  if (a === b) {
    console.log(`content-identical: ${outPath} (${scenarios.length} scenarios) — only the provenance line (sanitizedFrom) differs, the certified content is the same`)
    process.exit(0)
  }
  const oldNames = new Set((JSON.parse(currentText).scenarios ?? []).map((x) => x.name))
  const newNames = new Set(scenarios.map((x) => x.name))
  const missing = [...newNames].filter((n) => !oldNames.has(n))
  const extra = [...oldNames].filter((n) => !newNames.has(n))
  console.log(`DRIFT ${outPath}: ${scenarios.length} vs ${(JSON.parse(currentText).scenarios ?? []).length}; absent-from-fixture=[${missing.join(', ')}]; stale-in-fixture=[${extra.join(', ')}]${missing.length === 0 && extra.length === 0 ? ' (names equal: the diff is inside the kept fields)' : ''}`)
  process.exit(1)
}
writeFileSync(outPath, text)
console.log(`wrote ${outPath}: ${scenarios.length} scenarios, counts=${JSON.stringify(sample.scenarioCounts)}, notCurrentEvidence=true`)
