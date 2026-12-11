#!/usr/bin/env node
// scripts/fresh-install-drive.mjs — P6.5-T11-B2: the REAL fresh-install driver.
// cold-start.sh only does `dsh plugin add` and cannot substitute (R2-M-4):
// this driver runs the REAL installer (scripts/install-concerto.sh with
// OMO_INSTALL_FROM_LOCAL=1, T11-B1 ruling 6) into a THROWAWAY HOME+DSH_HOME per
// dsh version, boots, creates a concerto session, completes the first prompt,
// performs ONE REAL explore delegation, and asserts the tool face + per-row
// preset resolution POST-BOOT from an in-plugin probe (T1-B2b post-settle).
//
// LEGS (own mktemp HOME + DSH_HOME each; never reused) — SINGLE-LEG since the
// T12b activation flip (retirement INDEX: .omo/evidence/p65t12b/act-b2/INDEX.md):
//   fresh-rc2     0.2.2-rc.2  = the machine's GLOBAL dsh CLI, resolved through the
//                 PATH the installer sees (command -v + realpath). The global
//                 install IS 0.2.2-rc.2 since the flip (`dsh --version` verified);
//                 the pre-flip /tmp/dsh-0.2.2-rc.2 isolated tree is gone, so this
//                 leg rides the global bin — never a hardcoded user path.
//   RETIRED AT THE FLIP: fresh-legacy (the real 0.2.0-rc.2 machine leg). Its
//   premise — a global dsh 0.2.0-rc.2 under TESTED_MAX=0.2.0-rc.2 — vanished when
//   compat/TESTED_MAX/global all moved to 0.2.2-rc.2; a leg that CANNOT run is
//   retired, never faked (raw of the failing premise: this tree's predecessor run
//   .omo/evidence/p65t12b/act-b/07-fresh-two-leg.raw, version-is-0.2.0-rc.2 FAIL
//   out='0.2.2-rc.2'). Legacy-SHAPE coverage survives hermetically: the
//   verify-concerto-static c41 legacy arm (STUBBED `dsh --version`, byte-level
//   legacy assertions) plus T12b-B1 driving the legacy-form census to zero.
//
// LLM: tests/e2e/mock-llm-server.mjs (both wire dialects), ZERO external routes
// (real LLM = T12a L2). MOCKROLE lanes are stamped INTO the INSTALLED
// profiles/web/cordis.patch.yml before boot — the declaration face, where the
// installer writes persona bytes inline and dsh 0.2.x reads exactly that file.
// An unstamped lane answers 4xx LOUDLY (mock contract), never silently.
//
// REGISTERED TRADE-OFF (bundle two-state): bundle-OFF (subagent_codex /
// subagent_claude_code ABSENT from every captured face) is measured on BOTH
// legs; bundle-ON (named WARNING) needs the Codex/Claude product bundles, NOT
// installable in this offline sandbox — registered NOT RUN per the
// host-global-probe precedent, never faked.
//
// Turn completion = `turn/end` on the PLAINTEXT session JSONL (persistence
// overlay in fresh-overlay.yml, T15 layout). On the activation face the
// delegation turn ENDS at `started subagent <name>` and the summary rides the
// completion-notice-triggered follow-up turn — the driver waits on CONTENT
// markers (FIRST/FINDINGS/SUMMARY) across parent+child logs and counts turn/ends
// separately, never gating one on the other.
//
// Evidence: .omo/evidence/p65t11/b2/fresh-rc2/ (post-flip runs land under the
// FRESH_EVIDENCE_ROOT given at launch) — raw-install.log,
// installed-cordis.patch.yml, raw-plugin-add.log, boot.log, session.jsonl(s),
// mock-lane.json, tool-catalog-probe.json, wire-tools-raw.json, verdict.json.
//
// CARRIER TRUTH (F-3, p65t11 b2-tester; DP-1' sync F4b): installer WARNING lines
// live in the raw log of the spawn that produced them, captured at the spawnSync
// that writes that file. They are NOT in boot.log (boot.log carries the dsh
// process output only); every detail/registration text below names the real
// carrier, with the line number it was measured on. Under DP-1' the rc.2 PIN leg
// is SILENT about the override — raw-install.log carries
// `==> WARNING: OMO_INSTALL_FROM_LOCAL=1` but NEVER a `WARNING: OMO_ALLOW_UNTESTED_DSH`
// line (arm 1 fires first; asserted by pin-install-silent-no-override-warning);
// the loud override WARNING lives on its own stub carrier raw-warning-override-leg.log
// (stub dsh 0.2.2-rc.1 BELOW the ceiling + override = arm 2: installs, warns by name).
//
// F-2 (p65t11 b2-tester; DP-1' sync F4b): `refuse-guard-proven-first` used to be
// `!/nothing has been written/.test(stdout-before-first-banner)` on an install that
// CARRIED the override — always true, plus a detail statically claiming "guard passed
// via override". It is replaced by a REAL guard-refusal probe: a second installer run
// asserting rc!=0, the named refusal line taken from the actual
// output, the zero-write sentence case-insensitively (the installer prints
// "Nothing has been written."), the refusal sitting in segment[0] (before any
// `==>` write banner), and the refusal home holding NO patch file. Every detail is
// generated from those measurements. The install leg keeps
// `installer-rc0` (M3 proven: removing the override turns this leg RED).
// T12b FLIP ADAPTATION + F4b ARM-3 SYNC: the probe's CLI is a STUB answering
// `dsh --version` with 0.2.3-rc.1 — one rc ABOVE the ceiling TESTED_MAX=0.2.2-rc.2
// — and since F4b the probe runs WITH `OMO_ALLOW_UNTESTED_DSH=1`: under the DP-1'
// decision body an above-ceiling stub WITHOUT the override lands on arm 4
// (`unsupported dsh version … supports ONLY the exact version …`), whose text the
// driver's `is above TESTED_MAX` grep never sees (F4-R2 MAJOR-1: the real driver run
// went RED 61/64 on a CORRECT installer). WITH the override the same stub hits ARM 3
// — "even OMO_ALLOW_UNTESTED_DSH=1 never carries a version past the override
// ceiling" — and that ONE refusal line satisfies all three driver regexes at once
// (`is above TESTED_MAX=0.2.2-rc.2` + `OMO_ALLOW_UNTESTED_DSH=1` + `0.2.3-rc.1`;
// measured byte at f4-r2 §5.5). REGISTRATION: the probe now measures the
// OVERRIDE-ABOVE-CEILING refusal arm — the zero-write sentence, the refusal before
// any `==>` banner and the no-patch-file claims stay byte-for-byte the same three
// assertions. The guard reads `dsh --version` and refuses BEFORE any download,
// directory or file — the real runtime is never reached, so the stub answers exactly
// the question this arm asks.
//
// F-4 (p65t11 b2-tester): deleting one assertion line (explore 子会话首轮) left
// BOTH legs green — only a shared 76<78 count tripwire noticed. Each leg now owns
// LEG_REQUIRED_CHECK_IDS (registry; 'x@*' = prefix rule) + LEG_CHECK_COUNT_FLOOR
// + a per-leg SUMMARY line, so a single-point deletion turns THAT leg RED and the
// driver exits non-zero. tests/e2e/fresh-install-drive.test.ts pins the seams.
//
// R1-F-A (b2-r1 review, MAJOR): the F-4 registry was NOT exhaustive — 9 legacy /
// 16 rc2 emitted ids were uncovered, so deleting THOSE only burned floor budget
// while the leg stayed GREEN. The registry now covers EVERY emitted id per leg
// (exact id where the tag is stable; '@*' prefix rules only for uuid-tagged
// runtime faces) AND the leg foot adds 'leg-emitted-ids-all-registered': an
// emitted id matching NO registry rule is LOUD RED, so the registry can never
// lag behind the ledger again. Registry-vs-emitted diff = ∅ self-proved at
// .omo/evidence/p65t11/b2-fix2/raw-registry-diff.txt (same method as the review).
//
// Sandboxes (mktemp
// HOME/DSH_HOME/probe) are REMOVED at leg end; evidence dirs are kept and
// refreshed (rm+mkdir, never appended to stale bytes). Spawned dsh/mock are
// killed and the stray count is printed (must be 0).
//
// Exit codes (SINGLE-LEG caliber since the T12b flip): 0 all green; 1 infra
// error (no verdict / --only matched no leg); 3 fresh-rc2 RED — the leg keeps its
// by-leg-name code from the F-B/R2-04 convention; 2 (fresh-legacy RED) and 4
// (both RED) retire together with the legacy leg.
//
// Usage: node scripts/fresh-install-drive.mjs [--only=fresh-rc2]
//   FRESH_EVIDENCE_ROOT=<dir> redirects the evidence root (negative self-tests
//   run there; the default .omo/evidence/p65t11/b2 is unchanged).

import { spawn, spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { appendFileSync, chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { E2E_SHAPE_ACTIVATION, E2E_SHAPE_ENV, startMockLlmServer } from '../tests/e2e/mock-llm-server.mjs' // T12b-B1e monomorph: the stale note is corrected — the mock's legacy dialect is PHYSICALLY DELETED from mock-llm-server.mjs; activation is the only token the module accepts.

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const EVIDENCE_ROOT = process.env.FRESH_EVIDENCE_ROOT
  ? resolve(process.env.FRESH_EVIDENCE_ROOT)
  : join(REPO_ROOT, '.omo', 'evidence', 'p65t11', 'b2')
const MOCK_KEY = 'mock-fresh-e2e'
const BOOT_TIMEOUT_MS = Number(process.env.FRESH_BOOT_TIMEOUT_MS ?? 90_000)
const CONTENT_TIMEOUT_MS = Number(process.env.FRESH_CONTENT_TIMEOUT_MS ?? 150_000)
const RPC_TIMEOUT_MS = 30_000
// RC2_BIN retired with the T12b flip: the pre-flip /tmp/dsh-0.2.2-rc.2 isolated
// tree is gone and the fresh-rc2 leg rides the machine's global dsh (0.2.2-rc.2).

function realpathOf(p) {
  const r = spawnSync('readlink', ['-f', p], { encoding: 'utf8' })
  return (r.stdout ?? '').trim() || p
}
function which(cmd) {
  const r = spawnSync('bash', ['-c', `command -v ${cmd}`], { encoding: 'utf8' })
  return (r.stdout ?? '').trim()
}

// 0.2.0-rc.2 leg = the machine's global CLI, resolved THROUGH the PATH the
// installer sees (never hardcoded to a user).
const GLOBAL_DSH = which('dsh')
const GLOBAL_DSH_BINJS = GLOBAL_DSH ? realpathOf(GLOBAL_DSH) : ''

const LEGS = [
  {
    // T12b FLIP RETIREMENT: the fresh-legacy leg (real 0.2.0-rc.2 machine CLI)
    // is REMOVED here — see the LEGS header block; its registry entry, count
    // floor, --only mapping and exit code 2/4 retired in the same edit.
    name: 'fresh-rc2',
    version: '0.2.2-rc.2',
    shape: E2E_SHAPE_ACTIVATION,
    binJs: GLOBAL_DSH_BINJS, // = the machine's global dsh CLI, 0.2.2-rc.2 since the flip (command -v + realpath — never a hardcoded user path)
    binJsClaim: 'global dsh on PATH (resolved via command -v + realpath) — 0.2.2-rc.2 since the T12b flip',
    pathPrepend: [], // the global bin IS rc.2 now; the retired pre-flip /tmp/dsh-0.2.2-rc.2 tree is gone
    installerEnv: { OMO_ALLOW_UNTESTED_DSH: '1' }, // M-1 dev override per task book — DP-1' FACT (F4b rewrite): the exact pin passes via ARM 1, so on this rc.2 leg the override is a SILENT no-op (pin-install-silent-no-override-warning asserts zero override-WARNING lines here); the override's loud-WARNING face is observed on the non-pin <=ceiling stub install (0.2.2-rc.1 + override, raw-warning-override-leg.log), and an override above the ceiling is REFUSED (arm 3, guard-refuse probe). Pin silent; override loud only off-pin; ceiling absolute.
    // F1 (ARB-4 C2): the OMO_RUNTIME_SHAPE knob is DELETED here — the fresh
    // install path must be the DEFAULT path: no env, probe settles the shape,
    // consumers no longer read it, team surfaces admit on the host face.
    expectPatchIncludes: ['id: preset-omo-explore', 'id: preset-concerto', 'disabled: true'],
    expectPatchExcludes: ['{{cwd}}'],
    mockRolePairs: [
      { sectionAnchor: '- id: preset-concerto', header: 'prefix', lane: 'conductor' },
      { sectionAnchor: '- id: preset-omo-explore', header: 'prefix', lane: 'explore' },
    ],
  },
]

// ── assertion ledger ───────────────────────────────────────────────────────────
function ledger(name) {
  const rows = []
  return {
    check(id, ok, detail = '') {
      rows.push({ id, ok: ok === true, detail: String(detail).slice(0, 400) })
      console.log(`[${name}] ${ok === true ? 'PASS' : 'FAIL'} ${id}${detail ? ` — ${String(detail).slice(0, 200)}` : ''}`)
      return ok === true
    },
    get rows() { return rows },
    get reds() { return rows.filter((r) => !r.ok).map((r) => r.id) },
  }
}

// ── wire tools[] name extraction (F-1) ─────────────────────────────────────────
// The two lanes speak DIFFERENT dialects against the same mock: the conductor rides
// the Messages dialect (tools[] rows are FLAT — {name, description, input_schema}),
// the explore children ride OpenAI chat-completions (tools[] rows are NESTED —
// {type:'function', function:{name, parameters}}). The first revision extracted
// `String(d?.name ?? d)`, which on a nested row stringifies to `[object Object]`:
// every wire-f10 / AC-6b absence check then compared literals against a placeholder
// and passed vacuously on BOTH legs (the conductor face was fine, which is exactly
// why the defect survived a green run). Extraction now walks every shape the two
// dialects emit and returns null for an unresolvable row — a null lands as a LOUD
// unnamed row (RED), never laundered into a name.
function wireToolName(d) {
  if (typeof d === 'string') return d.trim() === '' ? null : d.trim()
  if (d === null || typeof d !== 'object') return null
  for (const k of ['name', 'toolName', 'functionName', 'id']) {
    const v = d[k]
    if (typeof v === 'string' && v.trim() !== '') return v.trim()
  }
  for (const k of ['function', 'tool', 'spec', 'definition', 'schema']) {
    const nested = wireToolName(d[k])
    if (nested !== null) return nested
  }
  return null
}

// ── per-leg assertion registry (F-4, exhaustive per R1-F-A) ────────────────────
// The b2 tester deleted ONE assertion line (explore 子会话首轮) and both legs stayed
// green — only a shared 76<78 count tripwire outside the leg noticed. Each leg now
// owns its own minimum: every id below must appear in THIS leg's ledger, and the
// leg's total must sit at or above its floor. A single-point deletion therefore
// turns THAT leg RED and the driver exits non-zero (2 legacy / 3 rc2 / 4 both),
// instead of silently shrinking the ledger. 'rule@*' = prefix rule (≥1 match), for
// ids carrying a runtime uuid tag.
// R1-F-A (MAJOR): this list used to be NON-exhaustive (legacy 9 / rc2 16 emitted
// ids uncovered — deleting them stayed GREEN inside the floor budget). It is now
// the COMPLETE per-leg emitted-id set: exact ids wherever the tag is stable
// (incl. every patch-contains:*/patch-absent:*/plugin-add:*/resolve-*- triple and
// the guard/wire families), '@*' ONLY where the tag is a runtime uuid. The foot
// check 'leg-emitted-ids-all-registered' fails the leg LOUD if an id is ever
// emitted that no rule covers — registry lag can no longer hide uncovered checks.
const FOOT_CHECK_IDS = ['leg-required-checks-complete', 'leg-emitted-ids-all-registered', 'leg-check-count-floor']
// T12b FLIP RETIREMENT: the 'fresh-legacy' registry entry (and with it its
// legacy-only ids — version-is-0.2.0-rc.2, patch-contains:{{cwd}},
// patch-absent:id_preset-omo-explore, the concerto-only resolve triple) is
// REMOVED with the leg; the registry is single-leg by construction now, and the
// foot check 'leg-emitted-ids-all-registered' keeps it that way — a re-emerged
// legacy id with no rule lands LOUD RED.
const LEG_REQUIRED_CHECK_IDS = {
  'fresh-rc2': [
    'bin-resolved', 'version-is-0.2.2-rc.2', 'installer-rc0', 'installed-patch-exists',
    'warning-untested-dsh-override', 'warning-local-sources', 'pin-install-silent-no-override-warning',
    'guard-refuse-rc-nonzero', 'guard-refuse-named-message', 'guard-refuse-zero-write-claim',
    'guard-first-before-write-banner', 'guard-refuse-wrote-nothing',
    'patch-contains:id_preset-omo-explore', 'patch-contains:id_preset-concerto', 'patch-contains:disabled_true',
    'patch-absent:{{cwd}}',
    'plugin-add:omo-agents', 'plugin-add:omo-hooks', 'plugin-add:omo-commands', 'plugin-add:omo-team',
    'plugin-add:fresh-probe', 'mockrole-stamp', 'boot-ready', 'concerto-session-created',
    'first-prompt-turn-completed', 'delegation-tool-call-invoked', 'explore-child-ran-first-turn',
    'explore-child-executed-read', 'child-read-scope-partition',
    'rc2-activation-started-subagent-face', 'rc2-child-own-session-log', 'rc2-child-first-turn-anchor-count',
    'conductor-summary-closes-delegation', 'probe-fired-post-settle', 'probe-faces-captured>=2',
    'f11-selfbuilt-face-carries-call_omo_explore', 'child-face-captured',
    'f10-child-no-apply_patch@*', 'ac6b-child-no-delegation-face@*',
    'f11-team_task_absent@*', 'bundle-off@*',
    'resolve-omo-explore-not-threw', 'resolve-omo-explore-not-broken', 'resolve-omo-explore-present',
    'resolve-concerto-not-threw', 'resolve-concerto-not-broken', 'resolve-concerto-present',
    'wire-names-resolved-no-object-object', 'wire-names-realnames@conductor', 'wire-names-realnames@explore',
    'wire-explore-carries-read', 'wire-conductor-carries-call_omo_explore',
    'wire-f10-explore-no-apply_patch', 'wire-ac6b-explore-no-delegation-face',
    'wire-f11-team_task_absent@*', 'wire-bundle-off@*',
    ...FOOT_CHECK_IDS,
  ],
}
// Floors measured on this revision's RAW run (see the leg SUMMARY line it prints);
// they sit a few checks under the observed total so honest drift is tolerated while
// any deleted assertion trips the leg. (UNCHANGED per task book — the exhaustive
// registry binds assertion IDENTITY; the floor stays as the redundant count trip.
// T12b: the 'fresh-legacy' floor retired with the leg.)
const LEG_CHECK_COUNT_FLOOR = { 'fresh-rc2': 50 }

function requiredCheckIdsFor(legName) { return LEG_REQUIRED_CHECK_IDS[legName] ?? [] }
function matchesRule(id, rule) {
  return String(rule).endsWith('*')
    ? String(id).startsWith(String(rule).slice(0, -1))
    : String(id) === String(rule)
}
function missingRequiredIds(required, present) {
  return (required ?? []).filter((rule) => !(present ?? []).some((id) => matchesRule(id, rule)))
}
// R1-F-A exhaustiveness face: ids the ledger EMITTED that NO registry rule covers.
function unregisteredIds(required, present) {
  return (present ?? []).filter((id) => !(required ?? []).some((rule) => matchesRule(id, rule)))
}

// ── MOCKROLE stamping into the INSTALLED patch.yml (declaration face) ────────
// Inserts `MOCKROLE=<lane>` as the FIRST content line of the lane's block scalar.
// Idempotent; LOUD (throws) on any missing anchor — a silent miss would make the
// mock's 4xx look like a product bug.
function stampLanes(patchPath, pairs) {
  const lines = readFileSync(patchPath, 'utf8').split('\n')
  const stamped = []
  for (const { sectionAnchor, header, lane } of pairs) {
    const sectionIdx = lines.findIndex((l) => l.trim() === sectionAnchor)
    if (sectionIdx === -1) throw new Error(`stamp: section anchor '${sectionAnchor}' not found`)
    const sectionIndent = lines[sectionIdx].search(/\S/)
    let headerIdx = -1
    for (let i = sectionIdx + 1; i < lines.length; i++) {
      const line = lines[i]
      const t = line.trimStart()
      if ((t === `${header}: |-` || t.startsWith(`${header}: |-`) || t === `${header}: |`) && line.search(/\S/) > sectionIndent) { headerIdx = i; break }
      if (t.startsWith('- id: ') && line.search(/\S/) <= sectionIndent) break
    }
    if (headerIdx === -1) throw new Error(`stamp: '${header}: |-' not found under '${sectionAnchor}'`)
    const indent = ' '.repeat(lines[headerIdx].search(/\S/) + 2)
    const marker = `${indent}MOCKROLE=${lane}`
    if (lines[headerIdx + 1] === marker) { stamped.push(`${lane}:already`); continue }
    if ((lines[headerIdx + 1] ?? '').includes('MOCKROLE=')) throw new Error(`stamp: foreign MOCKROLE line under '${sectionAnchor}'`)
    lines.splice(headerIdx + 1, 0, marker)
    stamped.push(`${lane}@${headerIdx + 2}`)
  }
  writeFileSync(patchPath, lines.join('\n'))
  return stamped
}

// ── probe plugin (written INTO THE SANDBOX ONLY — never into the repo) ───────
// post-settle semantics: the RESOLVE pass fires only after the driver's sentinel
// appears (post-delegation-settle); tool faces accumulate at `agent/created`.
// Every service read is duck-typed; failures land as named ok:false rows, never
// laundered into an empty list. One protocol line: FRESH-PROBE-JSON= (last wins).
const PROBE_PKG = '@omo-e2e/fresh-probe-plugin'
const PROBE_JS = `// fresh-probe-plugin — GENERATED by scripts/fresh-install-drive.mjs into the sandbox
// only (never a tracked repo file). Read-only observation; protocol carrier: boot
// stdout, marker FRESH-PROBE-JSON= (last wins; the driver accepts ONLY the
// postSettle:true line). THIS revision is the run5-proven byte set (it emitted on
// BOTH generations); the run6-8 additions (layers walk / race / refire) broke the
// dsh import on rc.2 (failed-to-import SyntaxError, boot.log) and are reverted,
// registered. The wire tool[] faces (tool-catalog-wire.json) carry F-10/F-11/AC-6b
// on BOTH legs regardless — TRUE only as of F-1: the wire name extraction used to
// yield "[object Object]" for the nested OpenAI rows (the whole explore lane), which
// made those checks byte-vacuous; they now bind real tool names (driver wireToolName).
import { existsSync } from 'node:fs'
export const name = 'fresh-probe-plugin'
export const inject = ['agents', 'tools']
const log = (m) => console.log('[fresh-probe] ' + m)
const MARK = 'FRESH-PROBE-JSON='
const SENTINEL = process.env.OMO_FRESH_PROBE_SENTINEL || ''
const TARGET_IDS = (process.env.OMO_FRESH_PROBE_TARGETS || 'concerto,omo-explore').split(',').filter(Boolean)
const sorted = (defs) => (Array.isArray(defs) ? defs : []).map((d) => String((d && (d.name ?? d.id)) ?? d)).sort()
async function defsVia(tools, agent) {
  const attempts = []
  if (!tools) return { ok: false, names: [], via: null, attempts: ['TOOLS-SERVICE-MISSING'] }
  for (const m of (agent === undefined ? ['definitions', 'list', 'all'] : ['definitions', 'list'])) {
    if (typeof tools[m] !== 'function') { attempts.push(m + ':absent'); continue }
    try {
      let defs = agent === undefined ? tools[m]() : tools[m](agent)
      if (defs && typeof defs.then === 'function') defs = await defs
      if (Array.isArray(defs)) return { ok: true, names: sorted(defs), via: m, attempts }
      attempts.push(m + ':not-array')
    } catch (e) { attempts.push(m + ':THREW ' + String(e && e.message || e).slice(0, 140)) }
  }
  return { ok: false, names: [], via: null, attempts, note: 'NO-FACE-ANSWERED' }
}
async function resolveTargets(ctx) {
  const rows = []
  for (const id of TARGET_IDS) {
    const attempts = []
    let hit = null
    for (const svcName of ['agentPresets']) {
      let svc = null
      try { svc = ctx.get(svcName) } catch (e) { attempts.push(svcName + ':GET-THREW ' + String(e && e.message || e).slice(0, 90)); continue }
      if (!svc) { attempts.push(svcName + ':undefined'); continue }
      for (const m of ['resolve', 'get', 'read']) {
        if (typeof svc[m] !== 'function') continue
        try {
          let v = svc[m](id)
          if (v && typeof v.then === 'function') v = await v
          attempts.push(svcName + '.' + m + ':' + (v == null ? 'null' : 'HIT'))
          if (v != null && hit === null) hit = { via: svcName + '.' + m, value: v }
        } catch (e) { attempts.push(svcName + '.' + m + ':THREW ' + String(e && e.message || e).slice(0, 140)) }
      }
    }
    rows.push({
      targetId: id,
      resolved: hit !== null,
      via: hit ? hit.via : null,
      threw: hit === null ? 'ALL-FACES-THREW-or-ABSENT' : null,
      broken: hit && typeof hit.value === 'object' && 'broken' in hit.value ? hit.value.broken : null,
      attempts,
    })
  }
  return rows
}
export function apply(ctx) {
  log('loaded')
  const seen = []
  let fired = false
  let seq = 0
  const emit = async (trigger) => {
    let tools = null
    try { tools = ctx.get ? ctx.get('tools') : null } catch (e) { tools = null }
    const rootTools = await defsVia(tools, undefined)
    const postSettle = SENTINEL !== '' && existsSync(SENTINEL)
    for (const row of seen) {
      if (row.visibleNames === null) {
        const face = await defsVia(tools, row.agentRef)
        if (face.ok) { row.visibleNames = face.names; row.note = (face.via ?? '') + ' ok' }
      }
    }
    const value = {
      seq: ++seq,
      trigger: String(trigger),
      ts: Date.now(),
      postSettle,
      rootTools,
      agents: seen.map(function (r) { const c = {}; for (const k in r) if (k !== 'agentRef') c[k] = r[k]; return c }),
      resolved: postSettle ? await resolveTargets(ctx) : { pending: 'sentinel-not-yet' },
    }
    console.log(MARK + JSON.stringify(value))
  }
  ctx.on('agent/created', function (ev) {
    const agent = ev && ev.agent
    const row = { agentId: String((agent && agent.id) ?? 'NO-ID'), name: String((agent && agent.name) ?? ''), source: String((ev && ev.source) ?? 'none'), visibleNames: null, note: 'pending', agentRef: agent }
    seen.push(row)
    emit('agent/created:' + row.agentId)
  })
  const tick = function () {
    if (!fired && SENTINEL !== '' && existsSync(SENTINEL)) {
      fired = true
      setTimeout(function () { emit('post-settle-sentinel') }, 2500)
      return
    }
    setTimeout(tick, 700)
  }
  setTimeout(tick, 700)
  emit('boot')
}
`


// ── dsh boot / RPC (drive.mjs transport-adaptive discipline) ──────────────────
let rpcCounter = 0
async function rpc(boot, method, payload) {
  const res = await fetch(`http://127.0.0.1:${boot.port}/api/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(boot.cookie ? { cookie: boot.cookie } : {}) },
    body: JSON.stringify({ type: 'client-request', rpcId: `fresh-${method}-${++rpcCounter}`, method, payload }),
    signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
  })
  const text = await res.text()
  let body
  try { body = JSON.parse(text) } catch { throw new Error(`rpc ${method}: HTTP ${res.status} non-JSON: ${text.slice(0, 300)}`) }
  if (res.status !== 200) throw new Error(`rpc ${method}: HTTP ${res.status}: ${text.slice(0, 300)}`)
  if (!body.result || body.result.ok !== true) throw new Error(`rpc ${method} failed: ${JSON.stringify(body.result ?? body).slice(0, 300)}`)
  return body.result.value
}
async function mintCookie(port, token) {
  const res = await fetch(`http://127.0.0.1:${port}/?token=${encodeURIComponent(token)}`, { redirect: 'manual', signal: AbortSignal.timeout(RPC_TIMEOUT_MS) })
  await res.text()
  const cookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [res.headers.get('set-cookie') ?? '']
  const pair = cookies.map((c) => c.split(';', 1)[0]).find((c) => c.startsWith('dsh-auth-'))
  if (!pair) throw new Error('mintCookie: no dsh-auth-* cookie minted')
  return pair
}
function bootDsh(binJs, sandbox, env) {
  return new Promise((ok, bad) => {
    const child = spawn(process.execPath, [binJs, '--profile', 'web', '--patch', './fresh-overlay.yml', '--port', '0', '--no-open'], { cwd: sandbox.project, env })
    let log = ''
    let settled = false
    const onData = (chunk) => {
      log += chunk.toString('utf8')
      try { writeFileSync(join(sandbox.root, 'boot.log'), log) } catch { /* sandbox torn down: in-memory log stays truth */ }
      if (settled) return
      const m = /dsh web: http:\/\/127\.0\.0\.1:(\d+)(?:\/\?token=([A-Za-z0-9_-]+))?/.exec(log)
      if (!m) return
      settled = true
      const port = Number(m[1])
      if (!m[2]) return ok({ child, port, transport: 'rc6-flat', get log() { return log } })
      mintCookie(port, m[2]).then((cookie) => ok({ child, port, transport: 'web-remote', cookie, get log() { return log } }), bad)
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    child.once('error', bad)
    child.once('exit', (code) => { if (!settled) bad(new Error(`dsh exited ${code} before readiness (boot.log mirrored at ${join(sandbox.root, 'boot.log')})`)) })
    setTimeout(() => { if (!settled) bad(new Error(`no readiness line within ${BOOT_TIMEOUT_MS}ms`)) }, BOOT_TIMEOUT_MS)
  })
}
function stopDsh(child) {
  return new Promise((ok) => {
    if (child.exitCode !== null || child.signalCode !== null) return ok()
    const t = setTimeout(() => child.kill('SIGKILL'), 15_000)
    child.once('exit', () => { clearTimeout(t); ok() })
    child.kill('SIGTERM')
  })
}
const sessionCreate = (boot, request) => boot.transport === 'rc6-flat'
  ? rpc(boot, 'session.create', request)
  : rpc(boot, 'session/create', { args: { request } })
const sessionPrompt = (boot, request) => boot.transport === 'rc6-flat'
  ? rpc(boot, 'session.prompt', request)
  : rpc(boot, 'session/prompt', { args: { request: { requestId: randomUUID(), ...request } } })

// ── session JSONL: all plaintext logs, concatenated (parent + children) ───────
function allSessionLogs(dshHome) {
  const root = join(dshHome, 'sessions')
  if (!existsSync(root)) return []
  const out = []
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name)
      if (e.isDirectory()) walk(p)
      else if (/^session.*\.jsonl$/.test(e.name)) out.push(p)
    }
  }
  walk(root)
  return out
}
function corpusOf(dshHome) {
  const files = allSessionLogs(dshHome)
  return { corpus: files.map((f) => { try { return readFileSync(f, 'utf8') } catch { return '' } }).join('\n'), files }
}
async function awaitCorpus(dshHome, needles, timeoutMs = CONTENT_TIMEOUT_MS) {
  const deadline = Date.now() + timeoutMs
  let corpus = '', files = []
  for (;;) {
    ;({ corpus, files } = corpusOf(dshHome))
    if (needles.every((n) => corpus.includes(n))) return { corpus, files, satisfied: true }
    if (Date.now() >= deadline) return { corpus, files, satisfied: false }
    await new Promise((r) => setTimeout(r, 1000))
  }
}

// ── session JSONL event binding (R2-01 / R2-02, b2-r2 review) ──────────────────
// R2-01: the old `delegation-tool-call-on-wire` stringified server.request bodies,
// where the tools[] DEFINITION of call_omo_explore alone entails the literal — the
// R2 attack A1 (mock tool_call renamed to call_omo_bogus) stayed PASS. These
// helpers read the PERSISTED plaintext events instead: a `type:"tool/call"` row
// carrying `data.name` is the runtime INVOCATION, which definitions never produce.
function sessionToolCallEvents(files, name) {
  const hits = []
  for (const f of files) {
    let text = ''
    try { text = readFileSync(f, 'utf8') } catch { continue }
    for (const line of text.split('\n')) {
      if (!line.includes('"type":"tool/call"')) continue
      let ev = null
      try { ev = JSON.parse(line) } catch { continue }
      if (ev && ev.type === 'tool/call' && ev.data && ev.data.name === name) {
        hits.push({ file: f, seq: ev.seq ?? null, callId: ev.data.callId ?? null })
      }
    }
  }
  return hits
}
// R2-02 + T12a D-01/D-02 (B2-R2-delta 收紧): the child must have REALLY executed the
// read tool. T11-B2 left two tightening items registered (tasks.md T11⑥/T12a recipe ③),
// now closed:
//   D-01 — the scan is CHILD-SCOPED. Authority marker (登记选择): the first-line
//     `type:"session"` header's `origin:"subagent"` byte. Chosen over
//     agentPreset/delegationDepth because BOTH legs carry it verbatim (fresh-legacy
//     child header: origin=subagent + delegationDepth=1 but agentPreset=concerto —
//     legacy inherits the parent's preset, so agentPreset='omo-explore' would be a
//     rc2-only filter; fresh-rc2 child: origin=subagent + agentPreset=omo-explore);
//     parent headers carry NO origin at all. The partition is additionally asserted as
//     its own ledger row 'child-read-scope-partition' (both legs, registry-registered).
//   D-02 — pairing is strict, three conditions, each pinned by a negative fixture
//     (cases B/C/D/E of p65t11/b2-r2-delta/raw-probe-r2-02-pairing.json, now RED):
//     (a) call.callId AND result.toolCallId both non-empty strings AND equal — the
//         old `null === null` fallback paired an id-less call with unrelated results;
//     (b) the result sits in the SAME file with numeric seq STRICTLY after the call —
//         the old evs.find matched ANY hit, so a result before the call paired (E);
//         non-numeric seq on either side = order not proven = unpaired;
//     (c) a result WITHOUT an explicit isError=false is UNPROVEN success — the old
//         assertion `isError !== true` laundered the missing flag (D) into success.
//     The assertion now requires `hasResult && isError === false`.
function childSessionLogFiles(files) {
  const out = []
  for (const f of files) {
    let text = ''
    try { text = readFileSync(f, 'utf8') } catch { continue }
    for (const line of text.split('\n')) {
      const t = line.trim()
      if (!t.startsWith('{')) continue
      let h = null
      try { h = JSON.parse(t) } catch { continue }
      if (h && h.type === 'session') { if (h.origin === 'subagent') out.push(f); break }
    }
  }
  return out
}
function childReadExecutions(files) {
  const pairs = []
  // D-01: pair ONLY inside child-scoped logs — a parent-session read (call+result,
  // fully paired) must never satisfy the child claim (probe case B, was GREEN).
  for (const f of new Set(childSessionLogFiles(files))) {
    let text = ''
    try { text = readFileSync(f, 'utf8') } catch { continue }
    const evs = []
    for (const line of text.split('\n')) {
      const t = line.trim()
      if (!t.startsWith('{') || (!t.includes('"type":"tool/call"') && !t.includes('"type":"tool/result"'))) continue
      try { evs.push(JSON.parse(t)) } catch { /* unparseable frame: keep scanning */ }
    }
    for (const c of evs) {
      if (!c || c.type !== 'tool/call' || !c.data || c.data.name !== 'read') continue
      const cid = c.data.callId
      const cidOk = typeof cid === 'string' && cid.trim() !== ''
      const cseq = typeof c.seq === 'number' ? c.seq : null
      let res
      if (cidOk && cseq !== null) {
        res = evs.find((r) => {
          if (!r || r.type !== 'tool/result') return false
          const rid = (r.data && (r.data.toolCallId ?? (r.data.message && r.data.message.toolCallId))) ?? null
          if (!(typeof rid === 'string' && rid.trim() !== '') || rid !== cid) return false // D-02(a)
          const rseq = typeof r.seq === 'number' ? r.seq : null
          return rseq !== null && rseq > cseq // D-02(b)
        })
      }
      const flag = res === undefined ? null : ((((res.data && res.data.message) ? res.data.message.isError : undefined) ?? (res.data ? res.data.isError : undefined)))
      pairs.push({
        file: f, seq: cseq, callId: cidOk ? cid : null,
        hasResult: res !== undefined,
        isError: flag === true ? true : (flag === false ? false : null), // D-02(c): null = UNPROVEN
      })
    }
  }
  return pairs
}

// ── per-leg runner ─────────────────────────────────────────────────────────────
async function runLeg(leg) {
  const ev = join(EVIDENCE_ROOT, leg.name)
  rmSync(ev, { recursive: true, force: true })
  mkdirSync(ev, { recursive: true })
  const A = ledger(leg.name)
  const root = mkdtempSync(join(tmpdir(), `omo-fresh-${leg.name}-`))
  const home = join(root, 'home')
  const dshHome = join(root, 'dsh')
  const project = join(root, 'project')
  const probeDir = join(root, 'probe', 'fresh-probe-plugin')
  for (const d of [home, dshHome, project, probeDir]) mkdirSync(d, { recursive: true })
  const readmePath = join(project, 'README.md')
  const marker = randomUUID()
  writeFileSync(readmePath, `# fresh-install fixture ${leg.name}\nmarker=${marker}\n`)
  const sentinel = join(root, 'probe-scan.touch')
  const toolPnpm = which('pnpm')
  // PATH order is the whole version story: since the T12b flip the MACHINE'S
  // GLOBAL dsh bin IS 0.2.2-rc.2, so the installer's `command -v dsh` + the boot
  // CLI resolve to rc.2 straight off PATH (the retired pre-flip layout prepended
  // the /tmp/dsh-0.2.2-rc.2/.bin of the isolated tree, and fresh-legacy took the
  // global bin as 0.2.0-rc.2 — both gone).
  const globalDshDir = GLOBAL_DSH ? dirname(realpathOf(GLOBAL_DSH).includes('node_modules') ? GLOBAL_DSH : join(GLOBAL_DSH)) : ''
  const PATH = [...leg.pathPrepend, dirname(process.execPath), globalDshDir, toolPnpm ? dirname(realpathOf(toolPnpm)) : '', '/usr/local/bin', '/usr/bin', '/bin'].filter(Boolean).join(':')

  A.check('bin-resolved', Boolean(leg.binJs) && existsSync(leg.binJs), leg.binJsClaim)
  const ver = spawnSync(process.execPath, [leg.binJs, '--version'], { encoding: 'utf8', env: { PATH } })
  A.check(`version-is-${leg.version}`, (ver.stdout ?? '').trim() === leg.version, `rc=${ver.status} out='${(ver.stdout ?? '').trim()}'`)

  // 1) REAL installer run into the throwaway home (HOME/DSH_HOME explicit, LAST).
  const baseEnv = { PATH, HOME: home, USERPROFILE: home, DSH_HOME: dshHome, TMPDIR: root }
  const inst = spawnSync('bash', [join(REPO_ROOT, 'scripts', 'install-concerto.sh')], {
    cwd: REPO_ROOT, env: { ...baseEnv, OMO_INSTALL_FROM_LOCAL: '1', ...leg.installerEnv }, encoding: 'utf8', timeout: 180_000,
  })
  writeFileSync(join(ev, 'raw-install.log'), `# rc=${inst.status}\n$ bash scripts/install-concerto.sh  (cwd=${REPO_ROOT}, HOME=${home}, DSH_HOME=${dshHome}, OMO_INSTALL_FROM_LOCAL=1${leg.installerEnv.OMO_ALLOW_UNTESTED_DSH ? ', OMO_ALLOW_UNTESTED_DSH=1' : ''})\n--- stdout ---\n${inst.stdout ?? ''}--- stderr ---\n${inst.stderr ?? ''}`)
  A.check('installer-rc0', inst.status === 0, `rc=${inst.status}; see raw-install.log`)
  const declPatch = join(dshHome, 'profiles', 'web', 'cordis.patch.yml')
  A.check('installed-patch-exists', existsSync(declPatch), declPatch)
  const patchText = existsSync(declPatch) ? readFileSync(declPatch, 'utf8') : ''
  if (existsSync(declPatch)) copyFileSync(declPatch, join(ev, 'installed-cordis.patch.yml.pre-stamp'))
  for (const frag of leg.expectPatchIncludes) A.check(`patch-contains:${frag.trim().replace(/[^\w.{}-]+/g, '_')}`, patchText.includes(frag))
  for (const frag of leg.expectPatchExcludes) A.check(`patch-absent:${frag.trim().replace(/[^\w.{}-]+/g, '_')}`, !patchText.includes(frag))
  const installLog = `${inst.stdout ?? ''}${inst.stderr ?? ''}`
  if (leg.name === 'fresh-rc2') {
    // F-3: carrier = raw-install.log (this installer spawn's stdout+stderr, the file
    // written two lines above), NOT boot.log. Details quote the measured line number.
    // DP-1' FACT (F4b): this is the EXACT-PIN leg — arm 1 fires first, so the leg is
    // SILENT about the override even though installerEnv SETS OMO_ALLOW_UNTESTED_DSH=1
    // (pin-install-silent-no-override-warning binds the silence; the override's
    // loud-WARNING face is measured on the arm-2 stub carrier below).
    const warnLines = installLog.split('\n').map((l, i) => ({ l, i })).filter(({ l }) => /WARNING/.test(l))
    const localWarn = warnLines.find(({ l }) => /WARNING: OMO_INSTALL_FROM_LOCAL=1/.test(l))
    const pinOverrideWarns = installLog.split('\n').filter((l) => /WARNING: OMO_ALLOW_UNTESTED_DSH/.test(l))
    A.check('pin-install-silent-no-override-warning', pinOverrideWarns.length === 0,
      `carrier=raw-install.log (installer stdout, OMO_ALLOW_UNTESTED_DSH=1 SET) override-WARNING lines=${pinOverrideWarns.length} — DP-1' arm 1: exact pin installs silently, the override never speaks`)
    A.check('warning-local-sources', localWarn !== undefined,
      `carrier=raw-install.log (installer stdout) L${localWarn?.i ?? '-'} '${(localWarn?.l ?? '').trim().slice(0, 140)}'`)

    // F-2 + F4b ARM-3 SYNC: REAL guard-refusal probe — stub dsh `0.2.3-rc.1`
    // (one rc ABOVE the ceiling TESTED_MAX=0.2.2-rc.2) running WITH
    // OMO_ALLOW_UNTESTED_DSH=1, so the refusal is DP-1' ARM 3 ("even
    // OMO_ALLOW_UNTESTED_DSH=1 never carries a version past the override ceiling")
    // — the override never crosses the ceiling, refused BY NAME before a byte is
    // written. WITHOUT the override the same stub falls to arm 4 (`unsupported dsh
    // version …`), whose text carries no `is above TESTED_MAX` — that mismatch made
    // the first DP-1' driver run RED 61/64 on a CORRECT installer (F4-R2 MAJOR-1).
    // Separate throwaway home; nothing on the install path depends on it. Raw
    // mirrored to raw-guard-refuse.log. The guard runs `dsh --version` and refuses
    // BEFORE any download, directory or file (installer grep: `dsh` is never invoked
    // beyond version detection), so a stub answers the question the arm actually
    // asks; every measurement stays: rc!=0, the named refusal read from real output
    // (three regexes at once: above-ceiling + OMO_ALLOW_UNTESTED_DSH=1 named +
    // 0.2.3-rc.1), the zero-write sentence, refusal before the first `==>` banner,
    // no patch file in the refusal home.
    const refuseRoot = join(root, 'guard-refuse')
    const refuseHome = join(refuseRoot, 'home')
    const refuseDsh = join(refuseRoot, 'dsh')
    const refuseBin = join(refuseRoot, 'bin')
    mkdirSync(refuseHome, { recursive: true })
    mkdirSync(refuseDsh, { recursive: true })
    mkdirSync(refuseBin, { recursive: true })
    writeFileSync(join(refuseBin, 'dsh'), '#!/bin/sh\necho "0.2.3-rc.1"\n')
    chmodSync(join(refuseBin, 'dsh'), 0o755)
    const refuse = spawnSync('bash', [join(REPO_ROOT, 'scripts', 'install-concerto.sh')], {
      cwd: REPO_ROOT,
      env: { PATH: `${refuseBin}:${PATH}`, HOME: refuseHome, USERPROFILE: refuseHome, DSH_HOME: refuseDsh, TMPDIR: refuseRoot, OMO_INSTALL_FROM_LOCAL: '1', OMO_ALLOW_UNTESTED_DSH: '1' },
      encoding: 'utf8', timeout: 120_000,
    })
    const rOut = refuse.stdout ?? ''
    const rErr = refuse.stderr ?? ''
    const rBoth = `${rOut}${rErr}`
    const rLines = rBoth.split('\n')
    const refusalIdx = rLines.findIndex((l) => /is above TESTED_MAX/i.test(l))
    const refusalLine = refusalIdx === -1 ? '' : rLines[refusalIdx].trim()
    const bannerIdx = rLines.findIndex((l) => l.startsWith('==>'))
    const seg0 = rBoth.split('==>')[0] ?? ''
    const zeroWrite = /nothing has been written\./i.test(seg0)
    const refusePatch = join(refuseDsh, 'profiles', 'web', 'cordis.patch.yml')
    const refusePatchThere = existsSync(refusePatch)
    const refuseTree = spawnSync('bash', ['-c', `find ${JSON.stringify(refuseRoot)} -type f | head -20`], { encoding: 'utf8' })
    writeFileSync(join(ev, 'raw-guard-refuse.log'),
      `# rc=${refuse.status}\n$ bash scripts/install-concerto.sh  (cwd=${REPO_ROOT}, HOME=${refuseHome}, DSH_HOME=${refuseDsh}, OMO_INSTALL_FROM_LOCAL=1, OMO_ALLOW_UNTESTED_DSH=1 — DP-1' ARM 3: override never crosses the ceiling)\n--- stdout ---\n${rOut}--- stderr ---\n${rErr}--- files left under ${refuseRoot} ---\n${refuseTree.stdout ?? ''}`)
    A.check('guard-refuse-rc-nonzero', refuse.status !== 0,
      `refusal-probe rc=${refuse.status} (install-with-override leg rc=${inst.status}; DP-1' ARM 3 refuses the 0.2.3-rc.1 stub — one rc above the ceiling — even WITH OMO_ALLOW_UNTESTED_DSH=1 set)`)
    A.check('guard-refuse-named-message', refusalIdx !== -1 && /OMO_ALLOW_UNTESTED_DSH=1/.test(refusalLine) && /0\.2\.3-rc\.1/.test(refusalLine) && /TESTED_MAX=0\.2\.2-rc\.2/.test(refusalLine),
      `raw-guard-refuse.log L${refusalIdx} '${refusalLine.slice(0, 150)}'`)
    A.check('guard-refuse-zero-write-claim', zeroWrite,
      `segment[0] (before any '==>' banner) case-insensitive /nothing has been written\\./ → ${zeroWrite} (installer text ends 'Nothing has been written.')`)
    A.check('guard-first-before-write-banner', refusalIdx !== -1 && (bannerIdx === -1 || refusalIdx < bannerIdx),
      `refusal@L${refusalIdx} first '==>' write-banner@L${bannerIdx} (stdout bytes=${rOut.length} banners=${(rOut.match(/==>/g) ?? []).length}) → guard fired first`)
    A.check('guard-refuse-wrote-nothing', !refusePatchThere,
      `${refusePatch} exists=${refusePatchThere}; files under ${refuseRoot}: ${(refuseTree.stdout ?? '').trim().split('\n').filter(Boolean).join(' , ') || '(none)'}`)

    // DP-1' ARM 2 OBSERVATION MOVED HERE (F4b): the loud override WARNING cannot be
    // observed on the exact-pin leg anymore (arm 1 installs silently — see
    // pin-install-silent-no-override-warning above), so the driver runs a dedicated
    // STUB install: non-pin dsh 0.2.2-rc.1, BELOW the ceiling, WITH the override, in
    // its own throwaway HOME/DSH_HOME. Arm 2 installs it LOUDLY and the WARNING names
    // version + pin + ceiling; rc must be 0 (a failing install is not the observed
    // face). Raw mirrored to raw-warning-override-leg.log. The stub dsh is never
    // booted (the installer invokes `dsh` only for the version gate), and every byte
    // this install writes lands under the throwaway root, removed with it at leg end.
    const warnRoot = join(root, 'override-warn')
    const warnHome = join(warnRoot, 'home')
    const warnDsh = join(warnRoot, 'dsh')
    const warnBin = join(warnRoot, 'bin')
    mkdirSync(warnHome, { recursive: true })
    mkdirSync(warnDsh, { recursive: true })
    mkdirSync(warnBin, { recursive: true })
    writeFileSync(join(warnBin, 'dsh'), '#!/bin/sh\necho "0.2.2-rc.1"\n')
    chmodSync(join(warnBin, 'dsh'), 0o755)
    const warnRun = spawnSync('bash', [join(REPO_ROOT, 'scripts', 'install-concerto.sh')], {
      cwd: REPO_ROOT,
      env: { PATH: `${warnBin}:${PATH}`, HOME: warnHome, USERPROFILE: warnHome, DSH_HOME: warnDsh, TMPDIR: warnRoot, OMO_INSTALL_FROM_LOCAL: '1', OMO_ALLOW_UNTESTED_DSH: '1' },
      encoding: 'utf8', timeout: 120_000,
    })
    const wOut = `${warnRun.stdout ?? ''}${warnRun.stderr ?? ''}`
    const wLines = wOut.split('\n')
    const wIdx = wLines.findIndex((l) => /WARNING: OMO_ALLOW_UNTESTED_DSH=1/.test(l))
    const wLine = wIdx === -1 ? '' : wLines[wIdx].trim()
    const warnPatch = join(warnDsh, 'profiles', 'web', 'cordis.patch.yml')
    writeFileSync(join(ev, 'raw-warning-override-leg.log'),
      `# rc=${warnRun.status}\n$ bash scripts/install-concerto.sh  (cwd=${REPO_ROOT}, HOME=${warnHome}, DSH_HOME=${warnDsh}, OMO_INSTALL_FROM_LOCAL=1, OMO_ALLOW_UNTESTED_DSH=1 — DP-1' ARM 2 stub leg: non-pin 0.2.2-rc.1 <= TESTED_MAX installs LOUDLY)\n--- stdout ---\n${warnRun.stdout ?? ''}--- stderr ---\n${warnRun.stderr ?? ''}--- patch written under ${warnDsh}: ${existsSync(warnPatch)} ---`)
    A.check('warning-untested-dsh-override', warnRun.status === 0 && wIdx !== -1 && /0\.2\.2-rc\.1/.test(wLine) && /npm i -g @deepseek-ai\/dsh@0\.2\.2-rc\.2/.test(wLine) && /TESTED_MAX=0\.2\.2-rc\.2/.test(wLine), // F4b-R2 MINOR-1: the pin token is now pinned AS THE UPGRADE COMMAND (`npm i -g @deepseek-ai/dsh@<pin>`), not as a bare substring a second unrelated match could satisfy
      `carrier=raw-warning-override-leg.log (stub dsh 0.2.2-rc.1 + override, installer stdout) rc=${warnRun.status} L${wIdx} '${wLine.slice(0, 140)}' — DP-1' ARM 2: installs anyway, WARNING names version + pin + ceiling`)
  }

  // 2) `dsh plugin add` ×4 — the SAME four packages as cold-start.sh:73-87,
  // pointed at the LOCAL working tree (these plugins ship TS the host loads
  // directly — no build step; `plugin add` links them into the web profile).
  let addLog = ''
  for (const pkg of ['omo-agents', 'omo-hooks', 'omo-commands', 'omo-team']) {
    const r = spawnSync(process.execPath, [leg.binJs, 'plugin', '--profile', 'web', 'add', join(REPO_ROOT, 'patches', 'omo-dsh', pkg)], {
      cwd: project, env: { ...baseEnv }, encoding: 'utf8', timeout: 300_000,
    })
    addLog += `$ dsh plugin --profile web add patches/omo-dsh/${pkg}  rc=${r.status}\n${(r.stdout ?? '').split('\n').slice(-15).join('\n')}\n${(r.stderr ?? '').split('\n').slice(-15).join('\n')}\n`
    A.check(`plugin-add:${pkg}`, r.status === 0, `rc=${r.status}`)
  }

  // 3) probe plugin: sandbox-staged, installed AND mounted (two halves — a
  // missing half is a loud boot fail, never a silent absence).
  writeFileSync(join(probeDir, 'package.json'), JSON.stringify({ name: PROBE_PKG, version: '0.0.0', private: true, type: 'module', exports: { '.': './index.js' } }, null, 2) + '\n')
  writeFileSync(join(probeDir, 'index.js'), PROBE_JS)
  const probeAdd = spawnSync(process.execPath, [leg.binJs, 'plugin', '--profile', 'web', 'add', probeDir], { cwd: project, env: { ...baseEnv }, encoding: 'utf8', timeout: 300_000 })
  addLog += `$ dsh plugin --profile web add ${probeDir}  rc=${probeAdd.status}\n${(probeAdd.stdout ?? '').split('\n').slice(-10).join('\n')}\n`
  writeFileSync(join(ev, 'raw-plugin-add.log'), addLog)
  A.check('plugin-add:fresh-probe', probeAdd.status === 0, `rc=${probeAdd.status}`)

  // 4) MOCKROLE lanes into the INSTALLED patch (declaration face), then mock.
  try { A.check('mockrole-stamp', true, stampLanes(declPatch, leg.mockRolePairs).join(',')) }
  catch (e) { A.check('mockrole-stamp', false, e.message) }

  const FIRST = `FIRST-TURN-${leg.name}`
  const FINDINGS = `EXPLORE-FINDINGS ${marker}`
  const SUMMARY = `FINAL-SUMMARY ${marker}`
  const server = await startMockLlmServer({
    shape: leg.shape,
    script: {
      conductor: [
        { type: 'text', text: FIRST },
        { type: 'tool_call', name: 'call_omo_explore', arguments: { description: 'Read README', prompt: `Read ${readmePath} and report its marker line.`, run_in_background: false } },
        { type: 'text', text: `${SUMMARY}` },
      ],
      explore: [
        { type: 'tool_call', name: 'read', arguments: { file_path: readmePath } },
        { type: 'text', text: FINDINGS },
      ],
    },
  })

  // settings.yaml + overlay: BOTH LLM adapters pinned to the mock (the
  // installer's real-route defaults live only in this throwaway home and are
  // REPLACED here — a fresh-install sandbox speaks to the mock, zero egress).
  writeFileSync(join(dshHome, 'settings.yaml'), [
    'agent-default-model:',
    '  provider: deepseek-official',
    '  model: deepseek-v4-pro',
    'llm-deepseek:',
    '  apiKeyEnv: DEEPSEEK_API_KEY',
    `  baseURL: ${server.baseUrl}/v1`,
    'llm-pi-ai:',
    '  providers:',
    '    deepseek:',
    '      apiKeyEnv: DEEPSEEK_API_KEY',
    `      baseURL: ${server.baseUrl}/v1`,
    '',
  ].join('\n'))
  writeFileSync(join(project, 'fresh-overlay.yml'), [
    '# fresh-install-drive overlay (sandbox only; L2 mock wiring + plaintext JSONL + probe mount)',
    '- id: session-persistence-jsonl',
    "  name: '@deepseek-ai/dsh-session-persistence-jsonl'",
    '  config:',
    "    root: !!js dshHomePath('sessions')",
    '    compression: none',
    '    packChunks: false',
    '- id: agent-default-model',
    "  name: '@deepseek-ai/dsh-agent-default-model'",
    '  config:',
    '    provider: deepseek-official',
    '    model: deepseek-v4-pro',
    '- id: llm-deepseek',
    '  config:',
    '    apiKeyEnv: DEEPSEEK_API_KEY',
    `    baseURL: ${server.baseUrl}/v1`,
    '- id: llm-pi-ai',
    "  name: '@deepseek-ai/dsh-llm-pi-ai'",
    '  config:',
    '    providers:',
    '      deepseek:',
    '        apiKeyEnv: DEEPSEEK_API_KEY',
    `        baseURL: ${server.baseUrl}/v1`,
    '- insert:',
    '    - id: fresh-probe',
    `      name: '${PROBE_PKG}'`,
    '',
  ].join('\n'))

  // 5) boot → session → first prompt → real delegation → post-settle probe.
  const spawnEnv = {
    ...baseEnv,
    PATH,
    DSH_AGENTS_HOME: join(home, '.dsh-agents'),
    DEEPSEEK_API_KEY: MOCK_KEY,
    OMO_FRESH_PROBE_SENTINEL: sentinel,
    OMO_FRESH_PROBE_TARGETS: leg.shape === E2E_SHAPE_ACTIVATION ? 'omo-explore,concerto' : 'concerto',
    [E2E_SHAPE_ENV]: leg.shape,
    ...leg.spawnEnv,
  }
  delete spawnEnv.DEEPSEEK_BASE_URL
  delete spawnEnv.NODE_OPTIONS
  let boot = null
  let childTurnAnchors = null
  try {
    boot = await bootDsh(leg.binJs, { root, project }, spawnEnv)
    A.check('boot-ready', true, `transport=${boot.transport} port=${boot.port}`)

    const created = await sessionCreate(boot, { cwd: project, agentPreset: 'concerto' })
    const sessionId = created.sessionId ?? created.id
    A.check('concerto-session-created', Boolean(sessionId), `sessionId=${sessionId}`)

    await sessionPrompt(boot, { sessionId, mode: 'queue', content: [{ type: 'text', text: '首轮：用一句话确认 concerto 模式已安装可用。' }] })
    const c1 = await awaitCorpus(dshHome, [FIRST])
    A.check('first-prompt-turn-completed', c1.satisfied, c1.satisfied ? '' : `TIMEOUT waiting FIRST marker; ${c1.files.length} session logs`)

    await sessionPrompt(boot, { sessionId, mode: 'queue', content: [{ type: 'text', text: `请委派 explore 读取 ${readmePath} 并汇总其 marker 行。` }] })
    const c2 = await awaitCorpus(dshHome, [FINDINGS, SUMMARY])
    const exploreReqs = server.requests.filter((r) => r.role === 'explore')
    // R2-01: INVOCATION-bound — a persisted `tool/call name=call_omo_explore` event
    // in the session JSONL, never the tools[] definition face (A1-renamed call → RED).
    const delegInvokes = sessionToolCallEvents(allSessionLogs(dshHome), 'call_omo_explore')
    A.check('delegation-tool-call-invoked', delegInvokes.length >= 1,
      `session JSONL tool/call events name=call_omo_explore=${delegInvokes.length} (${delegInvokes.map((h) => `${basenameSafe(h.file)}#seq=${h.seq}`).join(' ').slice(0, 160)}); definition face excluded by construction`)
    A.check('explore-child-ran-first-turn', c2.satisfied && exploreReqs.length >= 1, `explore lane reqs=${exploreReqs.length}`)
    // R2-02 + T12a D-01/D-02: inside CHILD-scoped logs only (origin:"subagent"),
    // a read tool/call STRICTLY paired (id non-empty+equal, same file, seq strictly
    // after) with an EXPLICIT isError:false result — unproven (missing flag), errored
    // or unpaired never satisfies. Negative fixtures B/C/D/E: test.ts + raw replay.
    const legLogs = allSessionLogs(dshHome)
    const childExecs = childReadExecutions(legLogs)
    const satisfiedExecs = childExecs.filter((e) => e.hasResult && e.isError === false)
    A.check('explore-child-executed-read', satisfiedExecs.length >= 1,
      `T12a收紧: scope=header.origin==subagent(D-01) strict=id非空同值+同文件seq严格更晚+isError显式false(D-02) read pairs=${childExecs.length} satisfied=${satisfiedExecs.length} unprovenOrErred=${childExecs.length - satisfiedExecs.length} (${childExecs.map((e) => `${basenameSafe(e.file)}#seq=${e.seq}:id=${e.callId}:hasResult=${e.hasResult}:isError=${e.isError}`).join(' ').slice(0, 160)})`)
    // T12a D-01 own ledger row: the child/parent partition is computed independently
    // of the pairing loop and asserted — child logs (origin=subagent) >=1, parent
    // logs excluded >=1 (the filter has real material to exclude), and NO counted
    // pair sits outside the child scope. Teeth note: on a clean run no parent read
    // call exists, so the third conjunct's RED axis is fixture/probe-carried
    // (case B); this row keeps the partition itself honest.
    const childScope = childSessionLogFiles(legLogs)
    const parentScope = legLogs.filter((f) => !childScope.includes(f))
    A.check('child-read-scope-partition', childScope.length >= 1 && parentScope.length >= 1 && childExecs.every((e) => childScope.includes(e.file)),
      `child(origin=subagent)=${childScope.length} parent-excluded=${parentScope.length} pairsOutsideChildScope=${childExecs.filter((e) => !childScope.includes(e.file)).length} — 判据=header.origin=='subagent'(登记)`)
    A.check('conductor-summary-closes-delegation', c2.satisfied && c2.corpus.includes(SUMMARY), c2.satisfied ? '' : 'TIMEOUT waiting FINDINGS/SUMMARY')
    if (leg.shape === E2E_SHAPE_ACTIVATION) {
      const activationStarted = /started subagent/.test(c2.corpus)
      A.check('rc2-activation-started-subagent-face', activationStarted, 'rc.2 child launch renders `started subagent <name>` (no foreground id)')
      // rc.2 1+1: the child is its OWN session (own log, own first turn).
      const childLogs = c2.files.length
      A.check('rc2-child-own-session-log', childLogs >= 2, `session logs=${childLogs} (parent+child)`)
      // F-4 leg-local redundancy for the SAME claim (explore 子会话首轮): three
      // independent anchors measured apart, then counted together. Deleting any one
      // of the assertions above (or this one) trips this leg — the registry + floor
      // checks at the foot of runLeg catch a whole-line removal.
      const findingsLogs = c2.files.filter((f) => { try { return readFileSync(f, 'utf8').includes(FINDINGS) } catch { return false } })
      const anchors = {
        findingsInSessionLogs: findingsLogs.length,
        exploreLaneRequests: exploreReqs.length,
        sessionLogs: childLogs,
      }
      const anchorOk = anchors.findingsInSessionLogs >= 1 && anchors.exploreLaneRequests >= 1 && anchors.sessionLogs >= 2
      A.check('rc2-child-first-turn-anchor-count', anchorOk,
        `anchors findings>=1:${anchors.findingsInSessionLogs} exploreReqs>=1:${anchors.exploreLaneRequests} logs>=2:${anchors.sessionLogs} → ${anchorOk ? '3/3' : '<3/3'}`)
      childTurnAnchors = anchors
    }
    writeFileSync(join(ev, 'session-logs.manifest.json'), JSON.stringify(c2.files, null, 2) + '\n')
    for (const f of c2.files) copyFileSync(f, join(ev, `session-${basenameSafe(f)}`))

    // 6) post-settle probe (T1-B2b): sentinel → in-plugin resolve pass → JSON.
    // ONLY the postSettle:true line is accepted — an earlier pre-settle line
    // carries `resolved:{pending}` and must never satisfy a resolve assertion.
    writeFileSync(sentinel, String(Date.now()))
    let probe = null
    for (let i = 0; i < 60 && probe === null; i++) {
      await new Promise((r) => setTimeout(r, 1000))
      const lines = (boot.log ?? '').split('\n').filter((l) => l.includes('FRESH-PROBE-JSON=') && l.includes('"postSettle":true'))
      if (lines.length > 0) { try { probe = JSON.parse(lines[lines.length - 1].split('FRESH-PROBE-JSON=')[1]) } catch { /* parse next round */ } }
    }
    writeFileSync(join(ev, 'tool-catalog-probe.json'), JSON.stringify(probe ?? { error: 'PROBE-NEVER-FIRED-POST-SETTLE' }, null, 2) + '\n')
    A.check('probe-fired-post-settle', probe !== null)
    if (probe) {
      // SERVICE-face assertions run ONLY where the face EXISTS (rc.2: tools.definitions
      // answered — run3/run5 raw). On 0.2.0 the host's tools service exposes no
      // definitions/list/all face (run5 raw: NO-FACE-ANSWERED + service keys
      // archived in tool-catalog-probe.json) — REGISTERED, not faked: on that leg
      // the WIRE tools[] catalog (tool-catalog-wire.json, asserted by every wire-*
      // check below) is the authoritative model-facing face for F-10/F-11/AC-6b.
      const faces = []
      if (probe.rootTools?.ok) faces.push(['root', probe.rootTools.names])
      for (const row of probe.agents ?? []) if (Array.isArray(row.visibleNames)) faces.push([row.name || row.agentId, row.visibleNames])
      if (leg.shape === E2E_SHAPE_ACTIVATION) {
        A.check('probe-faces-captured>=2', faces.length >= 2, faces.map(([n, m]) => `${n}:${m.length}`).join(','))
        for (const [faceName, names] of faces) {
          const tag = String(faceName).replace(/[^\w.-]+/g, '_')
          A.check(`f11-team_task_absent@${tag}`, !names.some((n) => n.startsWith('team_task_')), names.filter((n) => n.startsWith('team_task_')).join(','))
          A.check(`bundle-off@${tag}`, !names.includes('subagent_codex') && !names.includes('subagent_claude_code'))
        }
        // conductor face = the captured row carrying the self-built delegation
        // tool; EVERY OTHER captured row is a child (explore) face.
        const conductorRow = (probe.agents ?? []).find((r) => Array.isArray(r.visibleNames) && r.visibleNames.includes('call_omo_explore'))
        A.check('f11-selfbuilt-face-carries-call_omo_explore', conductorRow !== undefined, '自建委派工具面在场，team_task_* 不遮蔽')
        const childRows = (probe.agents ?? []).filter((r) => r !== conductorRow && Array.isArray(r.visibleNames))
        A.check('child-face-captured', childRows.length >= 1, `childRows=${childRows.length}`)
        for (const row of childRows) {
          const tag = String(row.name || row.agentId).replace(/[^\w.-]+/g, '_')
          A.check(`f10-child-no-apply_patch@${tag}`, !row.visibleNames.includes('apply_patch'), row.visibleNames.join(','))
          A.check(`ac6b-child-no-delegation-face@${tag}`, !row.visibleNames.includes('call_omo_explore') && !row.visibleNames.some((n) => n.startsWith('subagent')), row.visibleNames.join(','))
        }
      } else {
        // R2-06 (b2-r2, INFO): this is a REGISTRATION NOTE, not a measured check —
        // renamed from `probe-service-face-legacy-registered` and moved OUT of the
        // ledger (console.log only, never counted in the leg total/floor). The
        // service keys are archived in tool-catalog-probe.json; F-10/F-11/AC-6b on
        // this leg are carried by the wire tools[] checks asserted below.
        console.log(`[${leg.name}] NOTE probe-service-face-legacy-registered — rootTools.ok=${probe.rootTools?.ok} faces=${faces.length} — 0.2.0 tools service 无 definitions/list/all 面（服务键归档 tool-catalog-probe.json）；F-10/F-11/AC-6b 由 wire tools[] 承担（wire-* checks）`)
      }
      const resolved = Array.isArray(probe.resolved) ? probe.resolved : []
      // shape-conditional: the delegation row's target id is `omo-explore` on the
      // NEW shape (child preset declared); on the legacy shape the row carries the
      // child INLINE and `concerto` is the resolvable target (T1-B2b: absent→THREW
      // red, broken present→red — against the target THIS shape must resolve).
      // R2-03 (b2-r2): the probe resolves EVERY target of the leg (rc2:
      // omo-explore AND concerto — b2-r2 INDEX §3) — assert the full triple on
      // EVERY row the probe answered, so a resolved-but-unasserted target cannot
      // sit unexamined. No row → the check still runs against NO-ROW and is RED.
      const shapeTarget = leg.shape === E2E_SHAPE_ACTIVATION ? 'omo-explore' : 'concerto'
      const targets = resolved.length > 0 ? resolved.map((r) => String(r.targetId)) : [shapeTarget]
      for (const targetId of targets) {
        const row0 = resolved.find((r) => String(r.targetId) === targetId)
        A.check(`resolve-${targetId}-not-threw`, row0 !== undefined && row0.threw === null, row0?.threw ?? row0?.via ?? 'NO-ROW')
        A.check(`resolve-${targetId}-not-broken`, row0 !== undefined && !(row0.broken !== null && row0.broken !== undefined && row0.broken !== false), `broken=${JSON.stringify(row0?.broken)}`)
        A.check(`resolve-${targetId}-present`, row0 !== undefined && row0.resolved === true)
      }
    }
    // WIRE tool faces (the authoritative model-facing catalog): the adapter's
    // POST carries `tools[]` — what the model can actually call. Archived and
    // asserted next to the service-face probe above.
    // F-1: names come out of wireToolName(), which resolves BOTH dialects
    // (Messages flat `name`, OpenAI chat-completions nested `function.name`). An
    // unresolvable row is kept OUT of the face and reported LOUD with its key set
    // (never as `[object Object]`); the raw first rows per lane are archived in
    // wire-tools-raw.json so the shape is auditable rather than asserted.
    const wireFaces = {}
    const wireUnnamed = []
    const wireRaw = {}
    for (const req of server.requests) {
      const defs = Array.isArray(req.body?.tools) ? req.body.tools : []
      if (defs.length === 0) continue
      if (wireRaw[req.role] === undefined) {
        const row0 = defs[0]
        wireRaw[req.role] = { firstRowKeys: row0 !== null && typeof row0 === 'object' ? Object.keys(row0).join('|') : typeof row0, nestedNamePath: wireToolName(row0) === null ? 'UNRESOLVED' : 'RESOLVED', firstRows: defs.slice(0, 2).map((d) => JSON.stringify(d).slice(0, 900)) }
      }
      if (wireFaces[req.role] === undefined) {
        const names = []
        defs.forEach((d, i) => {
          const n = wireToolName(d)
          if (n === null) wireUnnamed.push(`${req.role}[${i}]:keys=${d !== null && typeof d === 'object' ? Object.keys(d).join('|') : typeof d}`)
          else names.push(n)
        })
        wireFaces[req.role] = names.sort()
      }
    }
    writeFileSync(join(ev, 'tool-catalog-wire.json'), JSON.stringify(wireFaces, null, 2) + '\n')
    writeFileSync(join(ev, 'wire-tools-raw.json'), JSON.stringify(wireRaw, null, 2) + '\n')
    const wireJson = JSON.stringify(wireFaces)
    A.check('wire-names-resolved-no-object-object', wireUnnamed.length === 0 && !wireJson.includes('[object Object]'),
      `unnamed=[${wireUnnamed.slice(0, 4).join(' ')}] lanes=${Object.keys(wireFaces).join(',')} dumps=tool-catalog-wire.json+wire-tools-raw.json`)
    for (const [lane, names] of Object.entries(wireFaces)) {
      A.check(`wire-names-realnames@${lane}`, names.length > 0 && names.every((n) => /^[\w.-]+$/.test(n)), `${names.length} tools: ${names.join(',').slice(0, 180)}`)
      A.check(`wire-f11-team_task_absent@${lane}`, !names.some((n) => n.startsWith('team_task_')), names.filter((n) => n.startsWith('team_task_')).join(','))
      A.check(`wire-bundle-off@${lane}`, !names.includes('subagent_codex') && !names.includes('subagent_claude_code'))
      if (lane === 'conductor') A.check('wire-conductor-carries-call_omo_explore', names.includes('call_omo_explore'), names.join(',').slice(0, 180))
      if (lane === 'explore') {
        A.check('wire-f10-explore-no-apply_patch', !names.includes('apply_patch'), `real names, apply_patch absent: ${names.join(',').slice(0, 180)}`)
        A.check('wire-ac6b-explore-no-delegation-face', !names.includes('call_omo_explore') && !names.some((n) => n.startsWith('subagent')), names.join(','))
        // Positive anchor: the explore face is a REAL read-only tool set, not an
        // empty/placeholder list — `read` is what the child's first turn executed.
        A.check('wire-explore-carries-read', names.includes('read'), `explore face=${names.join(',').slice(0, 180)}`)
      }
    }
    writeFileSync(join(ev, 'mock-lane.json'), JSON.stringify({ requests: server.requests.map((r) => ({ role: r.role, at: r.receivedAt })), rejections: server.rejections ?? [] }, null, 2) + '\n')
  } catch (e) {
    A.check('leg-completed-without-driver-error', false, e.message)
  } finally {
    if (boot) {
      writeFileSync(join(ev, 'boot.log'), boot.log)
      await stopDsh(boot.child)
    }
    await server.close()
    rmSync(root, { recursive: true, force: true })
  }
  // F-4 leg-foot ledger integrity (runs on EVERY path, including a driver throw):
  // every registered assertion id must be present in THIS leg, and the leg's total
  // must sit at/above its floor. Single-point deletion → this leg RED → exit 2/3/4.
  // R1-F-A foot: the registry is EXHAUSTIVE — foot ids are structurally emitted by
  // these three lines (exempt from the pre-foot missing scan), and any OTHER emitted
  // id matching no registry rule turns this leg LOUD RED.
  const required = requiredCheckIdsFor(leg.name)
  const present = A.rows.map((r) => r.id)
  const missing = missingRequiredIds(required.filter((r) => !FOOT_CHECK_IDS.includes(r)), present)
  // the catch-path marker is exempt too: it is only ever emitted as a RED.
  const exempt = [...FOOT_CHECK_IDS, 'leg-completed-without-driver-error']
  const unregistered = unregisteredIds(required.filter((r) => !exempt.includes(r)), present.filter((id) => !exempt.includes(id)))
  const floor = LEG_CHECK_COUNT_FLOOR[leg.name] ?? 0
  A.check('leg-required-checks-complete', missing.length === 0, `missing=[${missing.join(',')}] required=${required.length} present=${present.length}`)
  A.check('leg-emitted-ids-all-registered', unregistered.length === 0, `unregistered=[${unregistered.join(',').slice(0, 240)}] required=${required.length} present=${present.length} — R1-F-A exhaustiveness`)
  A.check('leg-check-count-floor', A.rows.length >= floor, `checks=${A.rows.length} floor=${floor}`)
  console.log(`[${leg.name}] SUMMARY checks=${A.rows.length} floor=${floor} required=${required.length} missing=${missing.length} childTurnAnchors=${JSON.stringify(childTurnAnchors)}`)
  const verdict = { leg: leg.name, version: leg.version, shape: leg.shape, pass: A.rows.length > 0 && A.reds.length === 0, checks: A.rows.length, floor, requiredMissing: missing, reds: A.reds }
  writeFileSync(join(ev, 'verdict.json'), JSON.stringify(verdict, null, 2) + '\n')
  console.log(`[${leg.name}] ${verdict.pass ? 'GREEN' : 'RED'} ${A.rows.length - A.reds.length}/${A.rows.length}`)
  return verdict
}
function basenameSafe(f) {
  try { return `${statSync(f).size}b-${f.split('/').slice(-2).join('_')}.jsonl`.replace(/[^\w.(){}[\]-]+/g, '_') } catch { return 'session.jsonl' }
}

async function main() {
  mkdirSync(EVIDENCE_ROOT, { recursive: true })
  const only = (process.argv.find((a) => a.startsWith('--only=')) ?? '').split('=')[1]
  const legs = only ? LEGS.filter((l) => l.name === only) : LEGS
  if (legs.length === 0) { console.error(`--only matched no leg: ${only}`); return 1 }
  const verdicts = []
  for (const leg of legs) {
    console.log(`\n=== LEG ${leg.name} (${leg.version}, shape=${leg.shape}) bin=${leg.binJs} ===`)
    verdicts.push(await runLeg(leg))
  }
  writeFileSync(join(EVIDENCE_ROOT, 'verdict.json'), JSON.stringify({ legs: verdicts, exitHint: verdicts.every((v) => v.pass) ? 0 : 'see per-leg' }, null, 2) + '\n')
  // Stray face = booted dsh processes carrying THIS driver's overlay (bracketed
  // pattern so the pgrep query itself cannot self-match; the tee/driver pipeline
  // is alive here by definition and is not a stray).
  const stray = spawnSync('bash', ['-c', 'pgrep -af "[f]resh-overlay.yml" | wc -l'], { encoding: 'utf8' })
  console.log(`post-run stray processes (this driver face): ${(stray.stdout ?? '?').trim()}`)
  return exitCodeFor(verdicts)
}

// Testable seams (the vitest smoke imports these; the run only fires when the
// file is the entrypoint, never on import from the test).
export { LEGS, PROBE_JS, PROBE_PKG, stampLanes, exitCodeFor, wireToolName, requiredCheckIdsFor, missingRequiredIds, unregisteredIds, matchesRule, FOOT_CHECK_IDS, LEG_REQUIRED_CHECK_IDS, LEG_CHECK_COUNT_FLOOR, childSessionLogFiles, childReadExecutions }
function exitCodeFor(verdicts) {
  // T12b FLIP RETIREMENT — SINGLE-LEG caliber: fresh-legacy is gone (see LEGS
  // header), so the two-leg 0/2/3/4 table collapses to the rc2 face. The leg
  // KEEPS its by-leg-name code 3 from the F-B/R2-04 convention; codes 2 (legacy
  // RED) and 4 (both RED) retire with it. Any RED verdict here can only be the
  // rc2 leg — the registry + foot checks make a re-emerged legacy id LOUD before
  // it could ever borrow a retired code.
  const red = verdicts.find((v) => !v.pass)
  return red ? 3 : 0
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((code) => process.exit(code)).catch((e) => { console.error(`fresh-install-drive INFRA ERROR: ${e?.stack ?? e}`); process.exit(1) })
}
