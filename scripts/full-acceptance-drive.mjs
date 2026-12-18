#!/usr/bin/env node
/**
 * P7-T13 — tracked full-capability acceptance driver (segments 1–6).
 *
 * WHAT THIS FILE IS: the productised acceptance driver. It does NOT re-implement the
 * install/boot/roster/census assertions. Those live in the frozen T9 install driver
 * (scripts/fresh-install-drive.mjs), the static census gate (scripts/verify-concerto-static.mjs)
 * and the family suites under tests/. This driver answers one question per acceptance ID of
 * docs/plans/phase7-dev/phase7-tasks.md §6: "which emitted witness carries this ID, and did it
 * really pass?" — and refuses to answer at all when a source is missing.
 *
 * SCOPE OF AN UNPACKED RELEASE (registered, not implied): from inside an artifact this driver
 * reaches dry-run/NO_RUN plus the RUNTIME faces only (the installed tree, the mock channel, the
 * sanitized structural sample). A green T14 run exists only in the repository, on the candidate,
 * with the census gate, the family suites and the scenario set executed there - see acceptance/README.md.
 *
 * DESIGN CHOICES (reported, not hidden):
 *  - reuse-by-import over copy: missingRequiredIds/unregisteredIds/matchesRule/
 *    LEG_REQUIRED_CHECK_IDS are imported from the T9 driver; copying its 2 300 lines would
 *    fork the install face into two disagreeing truths.
 *  - SOURCES are explicit: 't9' (spawn the frozen install driver, mock channel), 'static'
 *    (spawn the census gate; its binding sidecar is produced by --write-static-binding), 'vitest'
 *    (spawn a targeted suite and require NAMED test titles to pass INSIDE THE SUITE THE ROW CLAIMS
 *    — per-suite attribution since P7-T14 批2, so a sibling suite cannot rescue or redden it),
 *    'log' (read a FROZEN evidence log and require named witnesses). A mapped witness
 *    that cannot be found is a FAIL naming it — never a pass-by-silence.
 *  - the acceptance ID authority is BOTH parsed from the plan table and pinned as LOCKED_*
 *    here; a plan edit that adds/renames an ID without registering it goes RED.
 *  - fail-closed: unknown argument, no mode, empty check set, missing source, count drift,
 *    unbound live source — all non-zero with a named reason.
 *  - --reanalyze re-scores ONLY from archived files in --reanalyze-from (no subprocess, no
 *    model); a source whose archive is absent is a named RED, not a skip.
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  LEG_REQUIRED_CHECK_IDS,
  LEG_CHECK_COUNT_FLOOR,
  missingRequiredIds,
  unregisteredIds,
  matchesRule,
} from './fresh-install-drive.mjs'

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
/** Dev face first, artifact face second: the acceptance driver runs the same way from an
 *  unpacked release (acceptance/) as it does from a repo checkout (scripts/). */
const findTool = (names) => names.map((n) => join(REPO_ROOT, n)).find((p) => existsSync(p)) ?? join(REPO_ROOT, names[0])
export const T9_DRIVER = findTool(['scripts/fresh-install-drive.mjs', 'acceptance/fresh-install-drive.mjs'])
export const STATIC_GATE = findTool(['scripts/verify-concerto-static.mjs', 'acceptance/verify-concerto-static.mjs'])
// the §6 acceptance-ID table is the registry authority: repo checkout face first,
// the artifact's acceptance/ copy second
export const PLAN_TABLE = findTool(['docs/plans/phase7-dev/phase7-tasks.md', 'acceptance/phase7-tasks.md'])
// Division of labour (arbitration C): T14 ci-local executes the SOURCE=static census gate
// authoritatively ON THE SAME CANDIDATE; the in-artifact acceptance tool covers runtime faces.
export const STATIC_AUTHORITY = 'T14 ci-local executes SOURCE=static authoritatively on the same candidate; the in-artifact acceptance tool covers runtime faces only'
// The census gate asserts against the repository dev face (patches/, tests/, the dev-time
// typescript API). A release artifact deliberately excludes exactly those, so its absence is a
// designed NOT_RUN, not a crash to be discovered by launching the gate.
export const REPO_SOURCE_FACE = existsSync(join(REPO_ROOT, 'patches')) && existsSync(join(REPO_ROOT, 'tests'))
export const FAMILIES = ['INS', 'BOOT', 'ROSTER', 'HOOK', 'CMD', 'SKILL', 'TEAM', 'LSP', 'SG', 'WEB', 'EDIT', 'SEC', 'UI', 'REL']
/** The T1-locked counts. A plan-table edit that changes them must go RED, never silently re-scope. */
export const EXPECTED_FAMILY_COUNTS = { INS: 8, BOOT: 5, ROSTER: 7, HOOK: 5, CMD: 4, SKILL: 4, TEAM: 9, LSP: 5, SG: 5, WEB: 6, EDIT: 4, SEC: 5, UI: 4, REL: 8 }
export const EXPECTED_TOTAL = 79
/**
 * The sanitized structural sample (tracked, version-controlled): it proves the verdict shape
 * and that every mapped scenario name is real. It is flagged notCurrentEvidence and is NEVER a
 * scoring source. Scoring SOURCE=e2e-scenarios consumes the FRESH verdict of the run being
 * certified (--e2e-verdict, injected by T14 on the final artifact). Old archives (the pre-fix
 * .omo/p5t12 file) are kept as a named negative example only.
 */
export const E2E_SAMPLE = ['tests/e2e/fixtures/e2e-verdict-sanitized-sample.json', 'acceptance/e2e-verdict-sanitized-sample.json']
  .map((n) => join(REPO_ROOT, n)).find((p) => existsSync(p)) ?? join(REPO_ROOT, 'tests/e2e/fixtures/e2e-verdict-sanitized-sample.json')
export const E2E_FROZEN_ARCHIVE = '.omo/evidence/p5t12/e2e-verdict-final.json'
/** repo-relative so the same map works from a checkout and from an unpacked artifact */
const E2E_SAMPLE_REL = 'tests/e2e/fixtures/e2e-verdict-sanitized-sample.json'
export const E2E_POLICY = 'T14 must re-run the scenario set on the SAME final artifact; neither an archived verdict nor the sanitized sample may fill the e2e-scenarios mappings'

export const CANONICAL_PASS_MARKER = 'FULL-ACCEPTANCE-CANDIDATE-PASS'
export const CANONICAL_RED_MARKER = 'FULL-ACCEPTANCE-CANDIDATE-RED'

/**
 * Acceptance ID -> the witness that carries it. `source` selects the scorer:
 *   t9     witness = an emitted check id of the frozen install driver (must exist in its registry)
 *   static witness = a cNN check id of scripts/verify-concerto-static.mjs (census faces)
 *   vitest witness = a test TITLE substring that must PASS in the named suite file
 *   log    witness = a substring that must appear in the named frozen evidence log
 * `note` marks a knowingly PARTIAL mapping: it covers part of the ID's criterion and the rest
 * is registered in the verdict, never counted as the whole.
 */
// WITNESS_KEYS — the per-run half of a log mapping (P7-T15 批14, structural-cycle fix).
// Until 批14 the FILE PATH of a live witness was baked into COVERAGE_MAP, so every live re-run
// had to edit tracked content (re-point pair1 -> pair2), which forced a re-freeze and thereby
// invalidated the very two-run pair it was certifying. The path is now a KEY resolved from a
// flag, while the source type and the label set — the load-bearing part — stay tracked:
//   ids[0] = '@witness:<key>'  ->  the path comes from opts.witness[key] (see parseArgs)
// A row whose flag was not supplied fails CLOSED with a named red (WITNESS_PATH_NOT_SUPPLIED):
// it never silently turns green, and it can never silently read the PREVIOUS run's witness.
// PAIRING_SELF_ROWS — the two rows a PAIR FIRST RUN is red on by construction (L15-21). They are
// the only reds a prior verdict may carry and still be accepted as a prior.
export const PAIRING_SELF_ROWS = new Set(['hygiene-prior-run-consistency', 'cov-REL-4'])

export const WITNESS_KEYS = {
  team9: { flag: '--team-witness', rows: 'TEAM-9' },
  ui: { flag: '--ui-witness', rows: 'UI-1 / UI-3 / UI-4' },
  tools: { flag: '--tool-face-witness', rows: 'SG-4 / WEB-6 / EDIT-4 / LSP-5' },
  boot: { flag: '--boot-witness', rows: 'BOOT-5' },
}
export const COVERAGE_MAP = {
  'INS-1': { source: 't9', ids: ['installer-rc0', 'artifact-resolved', 'artifact-release-root-exists', 'install-mode-complete-product'] },
  'INS-2': { source: 't9', ids: ['no-artifact-named-red', 'no-artifact-wrote-nothing', 'guard-refuse-rc-nonzero', 'guard-refuse-wrote-nothing', 'guard-first-before-write-banner'], note: 'covers the pre-write refusal half; the exact dependency roster is a T14 leg' },
  'INS-3': { source: 't9', ids: ['artifact-entry-short-circuits-before-installer', 'probe-not-in-artifact', 'probe-absent-from-artifact-manifest', 'probe-installed-payload-registers-zero-surfaces'] },
  'INS-4': { source: 't9', ids: ['reinstall-idempotent-rc0', 'reinstall-zero-drift'] },
  'INS-5': { source: 't9', ids: ['corrupt-artifact-rc-nonzero', 'corrupt-artifact-named-failure', 'corrupt-artifact-wrote-nothing', 'bundle-on-refuses-before-write', 'bundle-on-wrote-nothing'], note: 'covers refuse-before-write and zero-write; the full reverse-order rollback walk is a T14 leg' },
  'INS-8': { source: 't9', ids: ['reinstall-nested-cwd-rc0', 'restart-boot-ready', 'restart-plugin-load-replayed'] },
  'BOOT-1': { source: 't9', ids: ['plugin-load:omo-agents', 'plugin-load:omo-hooks', 'plugin-load:omo-commands', 'plugin-load:omo-team', 'dump-composition-health'], note: 'four project plugins asserted; the MCP client face is a T14 leg' },
  'BOOT-2': { source: 't9', ids: ['resolve-concerto-present', 'resolve-concerto-not-broken', 'resolve-concerto-not-threw'] },
  'BOOT-3': { source: 't9', ids: ['dump-no-unmatched-patch', 'patch-row:omo-agents', 'patch-row:omo-hooks', 'patch-row:omo-commands', 'patch-row:omo-team'], note: 'single-owner asserted through the patch roster; duplicate-owner negatives are a T14 leg' },
  'ROSTER-1': { source: 't9', ids: ['mock-lane-covers-all-seat-lanes', 'wire-faces-cover-all-seat-lanes', 'delegation-invokes-cover-all-seats'] },
  'ROSTER-2': { source: 't9', ids: ['child-session-attribution@*', 'seat-returns-landed-before-attribution', 'seat-fan-out-order-matches'] },
  'ROSTER-3': { source: 't9', ids: ['ac6b-child-no-delegation-face@*', 'wire-ac6b-explore-no-delegation-face', 'f10-child-no-apply_patch@*'], note: 'per-class tool restriction witnessed on the wire face for the explore/child classes; the remaining classes are a T15 leg' },
  'HOOK-1': { source: 'static', ids: ['c13'], note: 'census: 14 top-level listener files <-> 14 manifest ids (bidirectional)' },
  'HOOK-2': { source: 'static', ids: ['c12'], note: 'every listener carries the upstream provenance header' },
  'HOOK-3': { source: 'vitest', ids: ['tests/omo-hooks', 'fires for EVERY DSH target tool and for NO other tool'] },
  'HOOK-4': { source: 'vitest', ids: ['tests/omo-hooks', 'appends the reminder VERBATIM'] },
  'HOOK-5': { source: 'vitest', ids: ['tests/omo-hooks', 'the tool match is lowercase-normalized'] },
  'CMD-1': { source: 'static', ids: ['c17'], note: 'census: 6 manifest ids each with both src/commands faces' },
  'CMD-2': { source: 'static', ids: ['c18', 'c20'], note: 'manifest <-> coverage baseline rows plus rename consistency of the six bare command names' },
  'CMD-3': { source: 'vitest', ids: ['tests/omo-commands', 'renders the REAL manifest as the hard-coded line above'] },
  'CMD-4': { source: 'vitest', ids: ['tests/omo-commands', 'derives the status counts from the roster'] },
  'SKILL-1': { source: 'static', ids: ['c19'], note: 'census: 19 vendored skills, NOTICES/manifest/count agreement + zero dsh-skill patch' },
  'SKILL-2': { source: 'static', ids: ['c21'], note: 'counts are DERIVED from manifest + filesystem, not transcribed (anti fake-green)' },
  'TEAM-1': { source: 'static', ids: ['c26', 'c27'], note: 'team manifest <-> src/vendor file set and vendor self-consistency; live 3-member collaboration is a T15 leg' },
  'TEAM-2': { source: 't9', ids: ['f11-probe-face-captured-no-team-task@*', 'ac6b-child-no-delegation-face@*'], note: 'nesting/delegation refusal faces; the stop/delete/cold-recovery chain is a T15 leg' },
  'LSP-1': { source: 't9', ids: ['patch-absent:{{cwd}}', 'artifact-release-root-exists'], note: 'the installed patch carries no repo-cwd dependence; the live definition query from an outside cwd is a T14 leg' },
  'LSP-2': { source: 'e2e', ids: [E2E_SAMPLE_REL, 'lsp-definition-double-roundtrip'], note: 'P7-T14 批3 (R1-04) narrowed: carried by the scenario checks of the double round-trip (the installed MCP server answers a definition query twice against the hermetic double, and the scenario reads the request/response faces). NOT covered: a REAL language-server binary (LSP-4/T15); the install-root path layering of a missing entry/server (LSP-3); UI/log readability (LSP-5/T15)' },
  'LSP-4': { source: 'vitest', ids: ['tests/omo-lsp', 'initialize advertises the three load-bearing capabilities'], note: 'PARTIAL by mapping (P7-T14 批2 honesty fix): the row demands a REAL language server finishing definition + diagnostic queries; the canned server proves only the initialize handshake, so this row is claimed at the handshake layer and its binary face stays a T15 L2 leg (.omo/evidence/p7-l2/)' },
  'LSP-3': { source: 'vitest', ids: ['tests/omo-lsp', 'textDocument/didOpen PUSHES the canned diagnostic'], note: 'same canned-server caveat' },
  'SG-1': { source: 'static', ids: ['c29'], note: 'ast-grep provisioning layer <-> seam wiring <-> NOTICES; the pinned real sg hash is a T14 leg' },
  'SEC-1': { source: 'log', ids: ['.omo/evidence/p7t11/b4/budget/drive.log', 'PASS looker-image-budget-named-or-absent', 'budgetError=true offloadImages=1'], note: 'named structured route-budget failure on the request face; SSRF/rebinding is a T15 leg' },
  'EDIT-1': { source: 't9', ids: ['wire-f10-explore-no-apply_patch', 'f10-child-no-apply_patch@*'], note: 'native-edit tool-face restriction on the wire; the edit-then-read-back chain is a T15 leg' },
  'EDIT-2': { source: 'e2e', ids: [E2E_SAMPLE_REL, 'edit-error-recovery-reminder'], note: 'a failing edit produces the recovery reminder on the real profile; the read-back/undo chain is a T15 leg' },
  'TEAM-3': { source: 'e2e', ids: [E2E_SAMPLE_REL, 'team-create-and-message'], note: 'scored from the FRESH bound verdict of the run being certified (since P7-T14 批2 the e2e driver publishes boundGitHead/boundArtifactSha/boundDshVersion/boundGeneratedAt); the sanitized sample only proves the name is real, and an archived verdict whose binding does not match this candidate is refused by name' },
  'TEAM-4': { source: 'e2e', ids: [E2E_SAMPLE_REL, 'team-nested-create-denied'] },
  'TEAM-5': { source: 'e2e', ids: [E2E_SAMPLE_REL, 'team-shutdown-handshake'], note: 'stop path witnessed; cold-restart-after-stop is a T15 leg' },
  'TEAM-6': { source: 'e2e', ids: [E2E_SAMPLE_REL, 'team-teardown-no-orphans'] },
  'TEAM-7': { source: 'e2e', ids: [E2E_SAMPLE_REL, 'team-task-claim'] },
  'TEAM-8': { source: 'e2e', ids: [E2E_SAMPLE_REL, 'stop-continuation-team'] },

  // P7-T15 批8 (RULING A items 2-5): the four INS/SEC placeholders and the T15 live legs get
  // real, nameable witnesses instead of staying un-wired. PARTIAL is stated in the note, never
  // hidden: the row is green for what the cited witness actually carries, and the note names what
  // it still does not carry.
  'INS-6': { source: 'static', ids: ['c30', 'c41', 'c42'], note: 'PARTIAL by mapping (P7-T15 批8): the legacy 1+1 form is asserted statically (census c41 renders the exact-pin managed section and its named refusals; c42 catches 5 legacy/new-shape mutations; c30 shows a legacy input never triggers the NEW-shape agentPreset requirement, i.e. no silent/dynamic double owner on the upgraded roster). NOT carried here: the retired fresh-legacy MACHINE leg (a real 0.2.0-rc.2 box upgraded to 11 presets) — it was retired at the flip, so the upgrade-in-place half is carried by INS-7 t9 reinstall face instead' },
  'INS-7': { source: 't9', ids: ['reinstall-idempotent-rc0', 'reinstall-zero-drift', 'restart-boot-ready', 'restart-plugin-load-replayed', 'reinstall-runtime-write-is-measured-or-absent'], note: 'PARTIAL by mapping (P7-T15 批8): upgrading an already-complete install re-enters at rc=0 with zero config drift and the restart face replays the four plugin loads, so a failed upgrade leaves a complete prior state. NOT carried here: an uninstall-and-restore leg (no frozen driver check names one) — named as an open gap rather than claimed' },
  'SEC-5': { source: 'hygiene', ids: ['hygiene-real-dsh-home-untouched', 'hygiene-secret-scan', 'hygiene-process-cleanup'], note: 'carried by THIS run hygiene face: the real dsh home digest is identical before/after, the sensitive-value scan over sources/logs/verdict is clean, and the run leaves no live child process (resolved from the rows this run emitted, so a hygiene red drags this row red)' },
  'TEAM-9': { source: 'log', ids: ['@witness:team9', 'TEAM9-CREATE-3-MEMBER', 'TEAM9-TASKBOARD-CREATED', 'TEAM9-MSG-BIDIRECTIONAL-REAL-MODEL', 'TEAM9-NEST-CREATE-DENIED', 'TEAM9-STOP-HANDSHAKE', 'TEAM9-DELETE-OK', 'TEAM9-NO-ORPHAN-PROCESSES', 'TEAM9-DELEGATION-AFTER-TEARDOWN', 'TEAM9DONE'], note: 'live real-model leg (P7-T15 批8/9): scripts/live-team-rpc-witness.mjs drives the web profile own HTTP RPC with a conductor plus the two team-eligible seats (hephaestus, sisyphus-junior — the roster carries exactly two eligible members, so the 3-member face is lead+2); every message is answered by a real model call on the nine-seat override route. MEASURED FACE (批9): on dsh 0.2.2-rc.2 the endpoints are slash-namespaced with one args object — /api/session/create {args:{request:{cwd}}}, /api/session/prompt {args:{request:{requestId,sessionId,mode,content:[{type:text,text}]}}, /api/session/list {args:{_request:{}}}; dotted names answer HTTP 404 and a bare payload answers must contain exactly one plain-object args field' },
  'UI-1': { source: 'log', ids: ['@witness:ui', 'UI1-PRESET-PANEL-RENDERED', 'UI1-INTERNAL-CHILD-PRESET-NAMED'], note: 'live GUI leg (P7-T15 批8): the web profile UI is opened in the Orca embedded browser tab and the agent-preset panel is read from the accessibility snapshot, with the screenshot stored beside the witness log' },
  'UI-3': { source: 'log', ids: ['@witness:ui', 'UI3-NAMED-ERROR-ACTIONABLE'], note: 'live GUI leg: a deliberately named product error (the LSP missing-server wording) is surfaced in the UI face and the snapshot records both the name and the actionable recovery path' },
  'UI-4': { source: 'log', ids: ['@witness:ui', 'UI4-OPERATION-RECORD-BOUND'], note: 'live GUI leg: the operation record (snapshot + screenshot list, each named and hashed) is stored in this run evidence dir and bound to this run verdict by the drive static-archive/e2e-verdict binding' },
  // P7-T15 批9 items 3-4: the four remaining T15-scope placeholders get real carriers.
  'REL-1': { source: 'hygiene', ids: ['source-candidate-commit', 'source-candidate-commit-matches-claim', 'source-manifest-sha-matches-claim', 'source-artifact-sha-matches-claim', 'source-dsh-version', 'source-binding-complete'], note: 'the immutable-tag half of REL-1 is the binding contract this run already proves: the candidate commit, artifact SHA-256 and manifest SHA-256 are measured from the artifact and matched against the claimed triple, and the binding face is complete. The tag/alias publishing half is REL-5/REL-6 (T17 release scope)' },
  'REL-3': { source: 'log', ids: ['.omo/evidence/p7t14/frozen-cilocal-exit0.log', 'ci-local: DONE — all 8 gates green', 'verify-concerto-static: 44/44 PASS'], note: 'PARTIAL by mapping (P7-T15 批9): the frozen-tree ci-local log carries the eight-gate green run including the census gate. REGISTERED TIME POINT: that log was produced at 3352dc0; it MUST be re-produced against the final candidate HEAD and this mapping re-pointed when the new log lands, otherwise the row certifies a stale tree' },
  'REL-4': { source: 'hygiene', ids: ['hygiene-prior-run-consistency'], note: 'two-run cross-check: the row is carried by the drive comparing THIS run verdict with the --prior-verdict archive — same candidateCommit, same artifact SHA-256, same manifest SHA-256, and the prior run green. A missing archive or a different triple is named, never skipped' },
  'BOOT-5': { source: 'log', ids: ['@witness:boot', '[omo-agents] loaded', '[omo-hooks] loaded', '[omo-commands] loaded', '[omo-team] loaded'], note: 'PARTIAL by mapping (P7-T15 批9): the first-boot health layer is witnessed on the live web profile (four project plugins loaded on the installed candidate), and the install half is carried by the INS rows (APPLY_OK plus the artifact sha face in .omo/evidence/p7t15/runA/install-final-candidate.log) plus the health entry point (.omo/evidence/p7t15/runA/doctor-lite.log: 3 pass, 0 fail)' },
  // P7-T15 批10: the three tool-face placeholders get the real runA witnesses. The static log teeth
  // (file must exist AND every cited label must appear in it) mean these three mappings fail closed
  // the moment run-B re-produces a log without the labels — the note is an obligation, the validator
  // is the enforcement.
  'SG-4': { source: 'log', ids: ['@witness:tools', 'SGFACE: {SANDBOX_HOME}/.omo/runtime/ast-grep/linux-x64/sg — ast-grep 0.43.0', 'SGRUN: first two match lines:'], note: 'witnessed on the live session face: the runtime-resolved ast-grep binary answered `ast-grep 0.43.0` and a real pattern run returned match lines. RUN-B MUST re-produce these labels in its own tool-face log; a stale or relabelled log turns this row red by itself' },
  'WEB-6': { source: 'log', ids: ['@witness:tools', 'WEBSEARCH: {WEBSEARCH_HIT}', 'WEBFETCH: {WEBFETCH_SENTENCE}'], note: 'witnessed on the live session face: a real web search returned a titled hit plus URL and web_fetch read a verbatim sentence out of the fetched document. HONEST CAVEAT carried from runA: the top hit came from a third-party fork URL, which witnesses the tool face (search + fetch really executed) but not first-party index freshness' },
  'EDIT-4': { source: 'log', ids: ['@witness:tools', 'EDITWRITE: created {EDIT_PROBE_PATH}', 'EDITREAD: {EDIT_MARKER}'], note: 'witnessed on the live session face: the edit tool created the probe file and a later read-back returned the marker, i.e. the edit error-recovery path was exercised end to end rather than asserted. RUN-B MUST re-produce both labels' },
  'LSP-5': { source: 'log', ids: ['@witness:tools', 'LSPDEF: mappingAgainstSourceRegistries → {CANDIDATE_ROOT}/acceptance/full-acceptance-drive.mjs:{LSPDEF_LINE}', 'LSPDIAG: 0 (No diagnostics found)'], note: 'PARTIAL by mapping (P7-T15 批8): the LOG half of the row is witnessed for real — the live session log face carries the real definition hit, the diagnostic count, and the install-root/language-server state line. NOT carried: the UI half (this desktop exposes no accessibility subtree or screenshot face, see the GUI probe), so the row is claimed at the log layer and the UI layer stays a named gap' },
  'ROSTER-4': { source: 'e2e', ids: [E2E_SAMPLE_REL, 'roster-parade'], note: 'all eleven seats exercised in one scenario; per-seat real model calls are T15' },
  'SEC-2': { source: 'e2e', ids: [E2E_SAMPLE_REL, 'webfetch-private-target-unprobed'], note: 'the refusal half of the SSRF/rebinding face: a private target is never probed; the live rebinding probe is T15' },
  'SEC-3': { source: 'e2e', ids: [E2E_SAMPLE_REL, 'explore-write-denied', 'plan-reviewer-write-denied'], note: 'per-seat write refusal on the real profile' },
  'SKILL-3': { source: 'e2e', ids: [E2E_SAMPLE_REL, 'skills-catalog-visible'] },
  'SKILL-4': { source: 'e2e', ids: [E2E_SAMPLE_REL, 'ulw-plan-loads-prometheus-skill'] },
  // P7-T14 批2 (D3, honesty): UI-1 and UI-3 are L2/T15 rows whose witness names came from the
  // P5-era archive sample and do NOT exist in the live mock-LLM scenario set (the regenerated
  // sample names all 47 live scenarios, and the drive's fabrication check named them). The rows
  // ask for the BROWSER face, which no mock-lane scenario can certify, so they are back to being
  // placeholders (owner T15, evidence .omo/evidence/p7-l2/) instead of carrying invented names.
  'UI-2': { source: 'e2e', ids: [E2E_SAMPLE_REL, 'tool-output-truncated'], note: 'PARTIAL by mapping (R1-04 narrowed): carried only by the tool-output-truncated scenario checks — the truncation is observable in the session/read face of the installed profile. NOT covered: the browser-visible Team two-way message and member-session face the row actually asks for, which stays T15 with .omo/evidence/p7-l2/' },
  'WEB-1': { source: 'e2e', ids: [E2E_SAMPLE_REL, 'web-search-fetch-roundtrip'], note: 'P7-T14 批2 (D3): re-pointed to the scenario the row actually names — the search fixture round-trip (params, results, error mapping) on the installed profile. NOT covered: real credentials/endpoints (WEB-6, T15 live) and the SSRF refusal face, which is SEC-2/WEB-4' },
  // ── P7-T14 批1/批2/批3 wiring: rows whose witnesses ALREADY EXIST on a scoreable face.
  // Every note states what the mapping does NOT cover, so a green row never over-claims; 批3
  // (R1-04) rewrote the four notes that had drifted past what their scenario names prove.
  'WEB-2': { source: 'vitest', ids: ['tests/omo-hooks', 'declares the upstream hop cap and redirect-status set verbatim', 'the timeout budget is a named timeout, not transport noise', 'a DNS failure and an empty answer set stay named refusals (fail-closed)', 'resolves a relative Location against the CURRENT hop'], note: 'the fetch-fixture error matrix (redirect / timeout / DNS / empty-answer) on the pinned provider; the public-content positive is the classifier mirror rows, and the real public fetch is T15' },
  'WEB-4': { source: 'vitest', ids: ['tests/omo-hooks', 'a non-public LITERAL destination costs ZERO fetch calls and ZERO DNS lookups, and DENIES by name (F2)', 'a hostname that RESOLVES to a private address costs ZERO fetch calls and DENIES (F2)', 'the adjudicated-private refusals are kept, named, and zero-request', 'a private LITERAL through the provider keeps the adjudicated named refusal, zero request'], note: 'pre-execute named refusal + measured zero private requests on the fetch face; the live probe face is T15' },
  'WEB-5': { source: 'vitest', ids: ['tests/omo-hooks', 'a public→private rebinding still yields ZERO private hits', 'the pinned lookup serves ONLY the validated set', 'real undici Agent + real fetch dial ONLY the pinned set (loopback, no DNS)', 'resolvePublicAddresses rejects an empty answer set and returns the validated one'], note: 'rebinding is closed by pinning validation and dialing to the SAME validated address set; the public control positive is the loopback dial row' },
  'SG-3': { source: 'vitest', ids: ['tests/omo-hooks', 'returns null without throwing when nothing resolves', 'rejects a bad sha256 and leaves no binary behind', 'the failure is returned without throwing', 'the failure guidance names the skill, the pin, and the env override', 'uses the harness runtime directory before PATH'], note: 'named-failure faces for absent sg / bad hash / provision failure, PLUS only the priority half of the lookup order — the harness runtime directory is used before PATH (the `uses the harness runtime directory before PATH` title). NOT covered (R1-04 a): the ordering face against an unmanaged PATH entry — sg-resolver.ts:11-12,176-188 makes PATH the ③rd lookup source, so these witnesses never show an unmanaged PATH entry being ignored. The fake-sg positive chain is the separate SG-2 row (scored on the e2e lane since 批2)' },
  'SG-2': { source: 'e2e', ids: [E2E_SAMPLE_REL, 'ast-grep-sg-via-bash'], note: 'P7-T14 批3 (R1-04) narrowed: this row is carried ONLY by the scenario checks of ast-grep-sg-via-bash — a shell invocation of `sg` reaches the harness-confined fixture binary and the scenario reads back the named result face. NOT covered: the REAL pinned binary (SG-4/T15); the absent-sg named-failure face (the ast-grep-sg-absent-named-failure scenario is NOT scored by this row — SG-3 is scored on vitest titles); cross-cwd/restart equality (SG-5)' },
  'WEB-3': { source: 'e2e', ids: [E2E_SAMPLE_REL, 'web-search-credential-missing', 'web-search-endpoint-unreachable'], note: 'P7-T14 批3 (R1-04) narrowed: the two scenarios end in a refusal that the scenario checks read back by name (missing credential, unreachable endpoint). NOT covered: whether the refusal text is actionable beyond the named string; any real credential/endpoint (WEB-6/T15); the private-target SSRF face (SEC-2/WEB-4)' },
  'SG-5': { source: 't9', ids: ['patch-absent:{{cwd}}', 'reinstall-nested-cwd-rc0', 'restart-boot-ready', 'restart-plugin-load-replayed'], note: 'PARTIAL: the installed patch carries no checkout-relative path, a nested-cwd reinstall is clean and restart replays the load; the two-outside-cwd structural-search comparison on the frozen candidate is a later T14 leg' },
  'SEC-4': { source: 't9', ids: ['bundle-on-refuses-before-write', 'bundle-on-named-refusal', 'bundle-on-wrote-nothing', 'bundle-off@*'], note: 'the refuse-before-write + proven-zero-change half on the installed face; the precondition that bundle ON is only offered when the full restriction/delegation matrix is green is certified by the wire-face rows (ROSTER-5 / SEC-3)' },
  'ROSTER-5': { source: 't9', ids: ['wire-read-only-face@*', 'wire-worker-face@*', 'wire-f10-explore-no-apply_patch', 'ac6b-child-no-delegation-face@*'], note: 'request-face tool schemas for the read-only and worker classes under the composed preset PLUS the overreach negatives (no apply_patch, no delegation face); remaining classes are witnessed on the e2e lane (ROSTER-4) with per-seat live in T15' },
  'ROSTER-6': { source: 't9', ids: ['looker-tool-face-exactly-read-read-image', 'wire-orchestrator-face@*'], note: 'the looker tool face is EXACTLY read/read_image and the orchestrator face keeps its delegation capability on the mock request face; the real image read (L2 half) is T15' },
  'ROSTER-7': { source: 't9', ids: ['dump-composition-health', 'resolve-concerto-present', 'resolve-omo-atlas-present', 'leg-required-checks-complete', 'leg-check-count-floor'], note: 'PARTIAL (R1-04 b): roster health + route resolution for the TWO named seats only (resolve-concerto-present, resolve-omo-atlas-present) + the leg-level all-or-nothing gate (a missing route/tool check reddens the whole leg, it cannot part-green). NOT covered: the other 8 roster seats have no per-seat resolve-* check here, and the deliberately-broken-seat negatives on the frozen candidate are a later T14 leg' },
  'BOOT-4': { source: 't9', ids: ['probe-face-assertions-sensitive-to-probe-absence', 'dump-no-unmatched-patch', 'dump-composition-health'], note: 'PARTIAL (R1-04 c): what these witnesses actually measure is that the boot face is sensitive to an absent PROBE (probe-face-assertions-sensitive-to-probe-absence: deleting the probe reddens the face instead of staying silently healthy) plus a no-unmatched-patch / composition-health read. NOT covered: reaction to an absent REQUIRED PROJECT PLUGIN or the MCP entry — no witness here removes one; that deletion leg on the frozen candidate is still a later T14 item' },
  'EDIT-3': { source: 'vitest', ids: ['tests/omo-hooks', 'a non-text block anywhere makes the rewrite refuse (no block can be dropped)', 'the append preserves the original text', 'a JSON parse error on a non-excluded tool gets the reminder'], note: 'refusal-without-mutation and original-text preservation on the recovery path (no silent wrong write, no false success claim); the edit-then-read-back / undo chain is a T15 leg' },
  'REL-2': { source: 'vitest', ids: ['tests/scripts', 'the honest claim binds the CANDIDATE triple, and a HEAD ahead of the candidate stays a diagnostic', 'a clean candidate re-derives byte-identically, with store and gate digests reported', 'dry-run certifies only the plan/registry contract, and never claims coverage', 'reanalyze re-scores only from archived logs, and a missing archive is named', 'every mapped witness exists in the source it claims (fabrication is named)', 'a stripped copy of the sample used as a fresh verdict is red on binding, not green on names', 'an invalid --sources list is refused by name'], note: 'the driver-face contract (dry-run/mock/live/reanalyze/evidence-root + anti-fake-green mutations red + bidirectional witness checks); the eight-gate exit-0 set on the frozen candidate is REL-3, owned jointly with T17' },

}

/** The driver's own mechanical + hygiene rows. */
export const HYGIENE_ROWS = [
  'plan-table-parses',
  'plan-table-id-count',
  'plan-table-family-counts',
  'registry-matches-plan-table',
  'emitted-ids-all-registered',
  'registered-ids-all-emitted',
  'coverage-ids-exist-in-source-registry',
  't9-driver-present',
  'evidence-root-writable',
  'check-set-non-empty',
  'mode-is-known',
  'source-t9-run',
  'source-static-run',
  'source-vitest-run',
  'source-log-reads',
  'source-e2e-scenarios',
  'e2e-sample-flagged-not-current',
  'e2e-sample-internally-consistent',
  'source-artifact-sha',
  'source-git-head-diagnostic',
  'source-candidate-commit',
  'source-candidate-commit-matches-claim',
  'source-manifest-sha-matches-claim',
  'source-dsh-version',
  'source-binding-complete',
  'source-artifact-sha-matches-claim',
  'hygiene-secret-scan',
  'hygiene-real-dsh-home-untouched',
  'hygiene-process-cleanup',
  'hygiene-prior-run-consistency',
  'canonical-verdict-marker',
]

/**
 * The hand-maintained authority (the T1-locked 79 acceptance IDs). The plan table is parsed
 * separately and MUST agree with this list.
 */
export const LOCKED_ACCEPTANCE_IDS = ["INS-1", "INS-2", "INS-3", "INS-4", "INS-5", "INS-6", "INS-7", "INS-8", "BOOT-1", "BOOT-2", "BOOT-3", "BOOT-4", "BOOT-5", "ROSTER-1", "ROSTER-2", "ROSTER-3", "ROSTER-4", "ROSTER-5", "ROSTER-6", "ROSTER-7", "HOOK-1", "HOOK-2", "HOOK-3", "HOOK-4", "HOOK-5", "CMD-1", "CMD-2", "CMD-3", "CMD-4", "SKILL-1", "SKILL-2", "SKILL-3", "SKILL-4", "TEAM-1", "TEAM-2", "TEAM-3", "TEAM-4", "TEAM-5", "TEAM-6", "TEAM-7", "TEAM-8", "TEAM-9", "LSP-1", "LSP-2", "LSP-3", "LSP-4", "LSP-5", "SG-1", "SG-2", "SG-3", "SG-4", "SG-5", "WEB-1", "WEB-2", "WEB-3", "WEB-4", "WEB-5", "WEB-6", "EDIT-1", "EDIT-2", "EDIT-3", "EDIT-4", "SEC-1", "SEC-2", "SEC-3", "SEC-4", "SEC-5", "UI-1", "UI-2", "UI-3", "UI-4", "REL-1", "REL-2", "REL-3", "REL-4", "REL-5", "REL-6", "REL-7", "REL-8"]

/** Everything this driver may emit: hygiene rows + one coverage row per locked ID + family rollups. */
export function buildRegistry() {
  return [...HYGIENE_ROWS, ...LOCKED_ACCEPTANCE_IDS.map((id) => `cov-${id}`), ...FAMILIES.map((f) => `family-${f}-coverage`)]
}

/** Parse the §6 acceptance-ID table straight out of the plan (read-only). */
/** Every acceptance ID currently routed through SOURCE=e2e-scenarios. */
export const E2E_MAPPED_IDS = Object.keys(COVERAGE_MAP).filter((id) => COVERAGE_MAP[id].source === 'e2e')

export function parseAcceptanceTable(text) {
  const rows = []
  for (const line of text.split('\n')) {
    if (!line.startsWith('| ')) continue
    const cells = line.split('|').map((x) => x.trim())
    // the row's trailing pipe leaves an empty last cell; drop it before counting from the end
    if (cells.length > 1 && cells[cells.length - 1] === '') cells.pop()
    // | fam | ID | criteria | owner | evidence | level |  (cells[0] is empty before the first pipe;
    // the criteria cell may itself contain '|', so the trailing fields are counted from the end)
    if (cells.length < 7) continue
    const fam = cells[1]
    const id = cells[2]
    if (!FAMILIES.includes(fam) || !/^[A-Z]+-\d+$/.test(id)) continue
    rows.push({ family: fam, id, criteria: cells[3], owner: cells[cells.length - 3], evidence: cells[cells.length - 2], level: cells[cells.length - 1] })
  }
  return rows
}

export function validateTable(rows) {
  const fail = []
  if (rows.length !== EXPECTED_TOTAL) fail.push(`table has ${rows.length} acceptance IDs, the locked count is ${EXPECTED_TOTAL}`)
  const counts = {}
  for (const r of rows) counts[r.family] = (counts[r.family] ?? 0) + 1
  for (const fam of FAMILIES) {
    if ((counts[fam] ?? 0) !== EXPECTED_FAMILY_COUNTS[fam]) {
      fail.push(`family ${fam} has ${counts[fam] ?? 0} IDs, expected ${EXPECTED_FAMILY_COUNTS[fam]}`)
    }
  }
  const dupes = rows.length - new Set(rows.map((r) => r.id)).size
  if (dupes > 0) fail.push(`${dupes} duplicated acceptance ID(s)`)
  return fail
}

/** Argument parsing. Unknown flags and bad values are NAMED, never ignored. */
export function parseArgs(argv) {
  const opts = { witness: {}, witnessParams: {}, mode: null, dryRun: false, reanalyze: false, evidenceRoot: null, only: null, skipSubRun: false, reanalyzeFrom: null, candidateArtifact: null, expectArtifactSha: null, expectCandidateCommit: null, expectManifestSha: null, dshHome: null, e2eVerdict: null, sources: null, staticArchive: null, e2eSample: null, writeStaticBinding: null }
  const unknown = []
  // L15-9 (P7-T15 批3): a value-taking flag must never CONSUME the token that follows it when
  // that token is itself a flag. Before this, `--write-static-binding --dsh-home X` ate `--dsh-home`
  // as a rejected value and then treated X as a stray argument, so the run silently lost the real
  // dsh-home binding. Now the flag is left in place: the error is named AND the next flag still parses.
  const val = (i) => (argv[i].includes('=')
    ? { v: argv[i].slice(argv[i].indexOf('=') + 1), used: 0 }
    : (argv[i + 1] === undefined || String(argv[i + 1]).startsWith('--'))
      ? { v: argv[i + 1], used: 0 }
      : { v: argv[i + 1], used: 1 })
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const bare = a.split('=')[0]
    if (a === '--dry-run') opts.dryRun = true
    else if (a === '--reanalyze') opts.reanalyze = true
    // registry/self-test face: score the mappings against an EMPTY source set instead of
    // spending an install run. It never turns a mapped ID green — it says NO_RUN.
    else if (a === '--skip-mock-subrun') opts.skipSubRun = true
    else if (bare === '--mode') {
      const { v, used } = val(i); i += used
      if (v !== 'mock' && v !== 'live') unknown.push(`--mode requires mock|live, got ${JSON.stringify(v ?? '(missing)')}`)
      else opts.mode = v
    } else if (bare === '--evidence-root') {
      const { v, used } = val(i); i += used
      if (!v || v.startsWith('--')) unknown.push('--evidence-root requires a path')
      else opts.evidenceRoot = resolve(v)
    } else if (bare === '--reanalyze-from') {
      const { v, used } = val(i); i += used
      if (!v || v.startsWith('--')) unknown.push('--reanalyze-from requires a directory of archived source logs')
      else opts.reanalyzeFrom = resolve(v)
    } else if (bare === '--e2e-sample') {
      const { v, used } = val(i); i += used
      if (!v || v.startsWith('--')) unknown.push('--e2e-sample requires an alternative structural sample (for tamper and anti-forgery self-tests only)')
      else opts.e2eSample = resolve(v)
    } else if (bare === '--static-archive') {
      const { v, used } = val(i); i += used
      if (!v || v.startsWith('--')) unknown.push('--static-archive requires the fresh static census log of this candidate (injected by T14 ci-local)')
      else opts.staticArchive = resolve(v)
    } else if (bare === '--write-static-binding') {
      const { v, used } = val(i); i += used
      if (!v || v.startsWith('--')) unknown.push('--write-static-binding requires the static census log whose binding sidecar (<log>.binding.json) must be written')
      else opts.writeStaticBinding = resolve(v)
    } else if (bare === '--sources') {
      const { v, used } = val(i); i += used
      const list = (v ?? '').split(',').map((x) => x.trim()).filter(Boolean)
      const bad = list.filter((x) => !['t9', 'static', 'vitest', 'log'].includes(x))
      if (!list.length || bad.length) unknown.push(`--sources takes a comma list of t9,static,vitest,log (got ${JSON.stringify(v ?? '(missing)')})`)
      else opts.sources = list
    } else if (bare === '--e2e-verdict') {
      const { v, used } = val(i); i += used
      if (!v || v.startsWith('--')) unknown.push('--e2e-verdict requires the fresh verdict file of this run')
      else opts.e2eVerdict = resolve(v)
    } else if (bare === '--candidate-artifact') {
      const { v, used } = val(i); i += used
      if (!v || v.startsWith('--')) unknown.push('--candidate-artifact requires the artifact file to bind')
      else opts.candidateArtifact = resolve(v)
    } else if (bare === '--expect-artifact-sha') {
      const { v, used } = val(i); i += used
      if (!v || v.startsWith('--')) unknown.push('--expect-artifact-sha requires the claimed SHA-256')
      else opts.expectArtifactSha = v
    } else if (bare === '--expect-candidate-commit') {
      const { v, used } = val(i); i += used
      if (!v || v.startsWith('--')) unknown.push('--expect-candidate-commit requires the claimed candidate commit SHA (the artifact\'s own manifest.source.commit)')
      else opts.expectCandidateCommit = v
    } else if (bare === '--expect-manifest-sha') {
      const { v, used } = val(i); i += used
      if (!v || v.startsWith('--')) unknown.push('--expect-manifest-sha requires the claimed manifest SHA-256')
      else opts.expectManifestSha = v
    } else if (bare === '--prior-verdict') {
      const { v, used } = val(i); i += used
      if (!v || v.startsWith('--')) unknown.push('--prior-verdict requires a verdict.json archive from the previous live run')
      else opts.priorVerdict = resolve(v)
    } else if (bare === '--team-witness' || bare === '--ui-witness' || bare === '--tool-face-witness' || bare === '--boot-witness') {
      const { v, used } = val(i); i += used
      if (!v || v.startsWith('--')) unknown.push(`${bare} requires a witness path`)
      else {
        const key = { '--team-witness': 'team9', '--ui-witness': 'ui', '--tool-face-witness': 'tools', '--boot-witness': 'boot' }[bare]
        opts.witness[key] = resolve(REPO_ROOT, v)
      }
    } else if (bare === '--witness-param') {
      // a label tail that genuinely varies per run (a fetched sentence, a probe path, an install
      // root, a definition line) is a NAMED parameter. Leaving it unset fails the row closed; it
      // never loosens the mapping into a prefix match, so the witness keeps its teeth run to run.
      const { v, used } = val(i); i += used
      const eq = typeof v === 'string' ? v.indexOf('=') : -1
      if (eq <= 0) unknown.push('--witness-param requires NAME=VALUE')
      else opts.witnessParams[v.slice(0, eq)] = v.slice(eq + 1)
    } else if (bare === '--dsh-home') {
      const { v, used } = val(i); i += used
      if (!v || v.startsWith('--')) unknown.push('--dsh-home requires the real dsh home to digest')
      else opts.dshHome = resolve(v)
    } else if (bare === '--only') {
      const { v, used } = val(i); i += used
      if (!v || v.startsWith('--')) unknown.push('--only requires a family or ID list')
      else opts.only = v.split(',').map((x) => x.trim()).filter(Boolean)
    } else unknown.push(`unknown argument ${JSON.stringify(a)}`)
  }
  return { opts, unknown }
}

/** Read the emitted PASS/FAIL rows of a finished run out of its log text. */
export function readEmittedRows(logText) {
  const passed = new Set()
  const failed = new Set()
  for (const line of logText.split('\n')) {
    const m = /(?:^|\]) (PASS|FAIL) ([^\s—]+)/.exec(line)
    if (!m) continue
    if (m[1] === 'PASS') passed.add(m[2])
    else failed.add(m[2])
  }
  return { passed, failed }
}

/** The static census gate prints `PASS cNN — label`; ids are matched exactly. */
export function readStaticRows(logText) {
  const passed = new Set()
  const failed = new Set()
  for (const line of logText.split('\n')) {
    const m = /^(PASS|FAIL) (c[\d.]+) —/.exec(line)
    if (!m) continue
    if (m[1] === 'PASS') passed.add(m[2])
    else failed.add(m[2])
  }
  return { passed, failed }
}

/** the candidate commit's committer time (seconds), used to spot an archive older than the candidate */
export function commitTime(head, root = REPO_ROOT) {
  if (!head) return null
  const r = spawnSync('git', ['log', '-1', '--format=%ct', head], { cwd: root, encoding: 'utf8' })
  const n = Number.parseInt((r.stdout ?? '').trim(), 10)
  return Number.isFinite(n) ? n : null
}

/**
 * An injected archive (the e2e verdict, the static census log) must say WHICH run produced it,
 * otherwise it is only a text file that happens to contain the right row names. Compared field by
 * field against this run's binding; every problem is named so the red explains itself.
 */
export function bindingCheck(b, binding, label) {
  // RULING (P7-T15 批3): the binding key is the CANDIDATE commit read from the artifact's own
  // manifest (`manifest.source.commit`), not the working tree's HEAD — HEAD legitimately moves
  // ahead of a frozen candidate (docs/登记 commits), and scoring a run red for that would make
  // the live legs un-passable by construction. `boundGitHead` stays accepted for archives written
  // before this ruling, but it is a DIAGNOSTIC there, never the key.
  const commitKey = binding.candidateCommit ?? binding.gitHead
  const boundCommit = b?.boundCandidateCommit ?? b?.boundGitHead
  const missing = ['boundGitHead', 'boundDshVersion', 'boundGeneratedAt'].filter((k) => !b?.[k])
  if (missing.length) return `${label}: missing binding field(s) [${missing.join(', ')}] - an injected archive must state boundGitHead, boundArtifactSha, boundDshVersion and boundGeneratedAt of the run that produced it${boundCommit ? '' : ' (and under the candidate-binding ruling, boundCandidateCommit)'}`
  const t = Date.parse(b.boundGeneratedAt)
  if (!Number.isFinite(t)) return `${label}: boundGeneratedAt is not a parseable timestamp (${JSON.stringify(b.boundGeneratedAt)})`
  if (t > Date.now() + 15 * 60_000) return `${label}: boundGeneratedAt lies in the future (${b.boundGeneratedAt})`
  if (commitKey && boundCommit !== commitKey) return `${label}: commit mismatch on the CANDIDATE (the archive says ${boundCommit}, this run's candidate is ${commitKey}${binding.gitHead && binding.gitHead !== commitKey ? `; HEAD ${binding.gitHead} is diagnostic only` : ''})`
  if (binding.artifactSha && b.boundArtifactSha !== binding.artifactSha) return `${label}: artifactSha mismatch (the archive says ${JSON.stringify(b.boundArtifactSha ?? null)}, this run measured ${binding.artifactSha})`
  if (!binding.artifactSha && !b.boundArtifactSha) return `${label}: boundArtifactSha is absent while this run has no artifact SHA either, so the archive cannot prove which artifact it came from`
  if (binding.dshVersion && b.boundDshVersion !== binding.dshVersion) return `${label}: dsh mismatch (the archive says ${b.boundDshVersion}, this run is ${binding.dshVersion})`
  const ct = commitTime(commitKey)
  if (Number.isFinite(ct) && t / 1000 < ct) return `${label}: stale - the archive was generated at ${b.boundGeneratedAt}, before the candidate commit ${commitKey} (${new Date(ct * 1000).toISOString()})`
  return null
}
/**
 * The sanitized sample is only allowed to prove STRUCTURE, so its own consistency must be
 * checkable: a tampered, truncated, renamed or raw-substituted fixture has to go RED by name.
 */
export function sampleIntegrity(sample) {
  if (!sample || typeof sample !== 'object') return { ok: false, why: 'E2E_SAMPLE_UNPARSABLE: the sanitized sample is not a readable JSON object' }
  const sc = sample.scenarios ?? []
  const counts = sample.scenarioCounts
  if (!counts || typeof counts !== 'object') return { ok: false, why: 'sample.scenarioCounts is missing: without declared counts a deleted or duplicated scenario cannot be detected' }
  if (counts.total !== sc.length) return { ok: false, why: `sample scenarioCounts.total=${counts.total} but ${sc.length} scenarios are present: scenarios were added or removed after the sample was generated` }
  const tally = (counts.pass ?? 0) + (counts.skipped ?? 0) + (counts.red ?? 0)
  if (tally !== counts.total) return { ok: false, why: `sample scenarioCounts pass+skipped+red=${tally} does not equal total=${counts.total}` }
  const known = ['PASS', 'FAIL', 'SKIP', 'TIMEOUT', 'BLOCKED']
  const badStatus = sc.filter((x) => !known.includes(x?.result)).map((x) => x?.name ?? '(unnamed)')
  if (badStatus.length) return { ok: false, why: `${badStatus.length} scenario(s) lack a recognised status: ${badStatus.slice(0, 5).join(', ')}` }
  const names = sc.map((x) => x?.name)
  if (new Set(names).size !== names.length) return { ok: false, why: 'duplicate scenario names in the sample: a renamed scenario was re-added instead of renamed' }
  const notPass = sc.filter((x) => x?.result !== 'PASS').length
  if (sample.result === 'PASS' && notPass > 0) return { ok: false, why: `tampered: top-level result=PASS while ${notPass} scenario(s) are ${notPass ? 'not PASS' : ''}` }
  const dropped = sample?.sanitizer?.droppedPerScenario ?? []
  for (const key of ['sessionId', 'logPath', 'childLogPath', 'timeline']) if (!dropped.includes(key)) return { ok: false, why: `sanitizer.droppedPerScenario no longer declares ${key}: the fixture must state which run-specific fields it stripped` }
  const leaked = sc.flatMap((x) => Object.keys(x ?? {}).filter((k) => ['sessionId', 'logPath', 'childLogPath', 'timeline', 'composedLlmWiring'].includes(k)))
  if (leaked.length) return { ok: false, why: `run-specific field(s) reappeared in the sample (${[...new Set(leaked)].join(', ')}): the sanitized fixture was replaced by a raw verdict` }
  // R1-01/R2-F-02 (P7-T14 批3): naming the dropped KEYS is not enough — run identity also rides
  // inside free text (a scenario `detail`, an assertion message, a child dump path kept under
  // another key). The guard reads what the fixture actually contains: an absolute path, a session
  // dump name, or a UUID anywhere under scenarios[] is red, so a sanitizer regression cannot make
  // this guardrail blind again.
  const RESIDUE = [
    [/\/tmp\/[A-Za-z0-9._-]*/, '/tmp/… path'],
    [/\/home\/[A-Za-z0-9._/-]*/, '/home/… path'],
    [/[A-Za-z0-9._/-]*\.jsonl\b/, 'a *.jsonl dump name'],
    [/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/, 'a UUID'],
  ]
  const residueHits = []
  const proseKeys = new Set(['sanitizer', 'fixtureContract'])
  const walk = (v, where) => {
    if (residueHits.length >= 6) return
    if (Array.isArray(v)) { for (const x of v) walk(x, where); return }
    if (v && typeof v === 'object') { for (const [k, x] of Object.entries(v)) walk(x, `${where}.${k}`); return }
    if (typeof v !== 'string') return
    for (const [re, label] of RESIDUE) if (re.test(v)) residueHits.push(`${where}: ${label}`)
  }
  for (const x of sc) walk(x, `scenario ${x?.name ?? '(unnamed)'}`)
  // the envelope too: an absolute provenance path inside a TRACKED fixture is machine-specific
  // residue exactly like a dump path inside a scenario (R2-F-02)
  for (const [k, v] of Object.entries(sample)) if (!proseKeys.has(k) && k !== 'scenarioCounts') walk(v, `top-level ${k}`)
  if (residueHits.length) return { ok: false, why: `run-identity residue in the sample (${residueHits.slice(0, 6).join('; ')}): the fixture must carry no absolute path, dump name or UUID — regenerate it with scripts/sanitize-e2e-verdict.mjs` }
  if (Array.isArray(sample?.sanitizer?.droppedPerScenario) && new Set(sample.sanitizer.droppedPerScenario).size !== sample.sanitizer.droppedPerScenario.length) return { ok: false, why: 'sanitizer.droppedPerScenario repeats entries: the declared drop list must be a set' }
  return { ok: true, why: `sample integrity ok: ${sc.length} scenarios, scenarioCounts total=${counts.total} (pass=${counts.pass} skipped=${counts.skipped} red=${counts.red}), every status recognised, no run-specific field present, top-level result agrees with the scenario statuses` }
}
/**
 * R1-03 (P7-T14 批3): the per-suite verdict, as a pure function so a REAL failing assertion is
 * testable without spending a suite run. `v` is readVitestTitles(); note it returns ARRAYS —
 * `.size` on them read `undefined` and the reason line used to say so.
 */
export function perSuiteRecord(rc, v) {
  if (!v.ok) return { ok: false, titles: [], why: `archive unreadable: ${v.why}` }
  if (v.failed.length > 0) return { ok: false, titles: [...v.passed], why: `${v.failed.length} failed assertion(s)` }
  if (rc !== 0) return { ok: false, titles: [...v.passed], why: `process rc=${rc} with ${v.failed.length} failed assertion(s) and ${v.passed.length} green title(s) — a process-level exit, not a test failure (judged per suite; the archive carries the evidence)` }
  return { ok: true, titles: [...v.passed], why: `rc=0, ${v.passed.length} green title(s)` }
}

/** vitest --reporter=json gives titles + results; a named title must exist AND pass. */
export function readVitestTitles(jsonText) {
  let parsed
  try { parsed = JSON.parse(jsonText) } catch { return { ok: false, why: 'vitest json output unparsable', passed: [], failed: [] } }
  const titles = []
  for (const t of parsed.testResults ?? []) for (const a of t.assertionResults ?? []) titles.push(a)
  return {
    ok: true,
    why: `${titles.length} test(s)`,
    passed: titles.filter((a) => a.status === 'passed').map((a) => a.title),
    failed: titles.filter((a) => a.status !== 'passed').map((a) => a.title),
  }
}

/** A mapped witness is honoured only when the SOURCE registry can carry it at all. */
/** The title literals a vitest suite dir actually declares (recursive over its test files).
 *  Read from the sources, never from a run log: this is the free, pre-run half of the witness
 *  contract; the scored half stays in the live path so a renamed test still reddens there. */
const SUITE_TITLE_CACHE = new Map()
export function suiteTitleLiterals(dir) {
  if (SUITE_TITLE_CACHE.has(dir)) return SUITE_TITLE_CACHE.get(dir)
  const root = join(REPO_ROOT, dir)
  const out = []
  if (existsSync(root)) {
    const stack = [root]
    while (stack.length) {
      const d = stack.pop()
      for (const entry of readdirSync(d, { withFileTypes: true })) {
        const full = join(d, entry.name)
        if (entry.isDirectory()) stack.push(full)
        else if (/\.(test|spec)\.(ts|mjs|js)$/.test(entry.name)) {
          const text = readFileSync(full, 'utf8')
          for (const m of text.matchAll(/\b(?:it|test)(?:\.\w+)*\(\s*(['"`])((?:[^\\]|\\.)+?)\1/g)) out.push(m[2])
        }
      }
    }
  }
  SUITE_TITLE_CACHE.set(dir, out)
  return out
}

export function mappingAgainstSourceRegistries(map = COVERAGE_MAP) {
  const bad = []
  for (const [id, spec] of Object.entries(map)) {
    if (spec.source === 't9') {
      const registry = LEG_REQUIRED_CHECK_IDS['fresh-rc2']
      for (const c of spec.ids) if (!registry.some((r) => matchesRule(r, c) || r === c)) bad.push(`${id} -> t9:${c}`)
    } else if (spec.source === 'static') {
      for (const c of spec.ids) if (!/^c[\d.]+$/.test(c)) bad.push(`${id} -> static:${c} is not a census check id`)
    } else if (spec.source === 'log') {
      // A log witness cites a frozen evidence file plus the labels it must contain. The LABEL teeth
      // live here: a mapping written against a label nobody ever printed is named at preflight
      // instead of surfacing only at scoring time (P7-T15 批9: proved by mutation — adding an
      // invented label to a log mapping is named here).
      // arbiter-ci-fresh R1 (2026-12-18, PR #29 CI run 50230533222 / job 154919224951): the frozen
      // evidence tree `.omo/evidence/` is gitignored, so a FRESH checkout — CI, or any first clone —
      // does not carry it. Preflight is therefore a PRE-CHECK over the evidence that happens to be
      // present here: it validates the SHAPE of a plain log path (repo-relative AND strictly inside
      // `.omo/evidence/`, so no absolute path, no `..` escape, no `.omo/evidence-evil` sibling) plus
      // the non-empty-label tooth, and it pre-validates label CONTENT only when the file exists.
      // Existence and label content stay AUTHORITATIVE AT SCORING TIME (see the log scorer:
      // `frozen log absent` + the per-label witness check), where any green requires the file to be
      // present with every label — an absent frozen log is named there, so this relaxation cannot
      // produce a fake green.
      const ids = Array.isArray(spec.ids) ? spec.ids : []
      const [file, ...labels] = ids
      // 批14: a parameterized row cites a KEY instead of a path, so the file-existence teeth move
      // to scoring time (where the flag is known). What stays checked HERE, for free, is that the
      // key is registered, that the row cites at least one non-empty label, and that every
      // {PARAM} token is a well-formed name — a typo in a token would otherwise only surface live.
      if (typeof file !== 'string' || file === '') bad.push(`${id} -> log needs [witness key or repo-relative log path, ...labels]: no witness path given`)
      else if (file.startsWith('@witness:')) {
        const key = file.slice('@witness:'.length)
        if (!WITNESS_KEYS[key]) bad.push(`${id} -> ${file} is not a registered WITNESS_KEYS entry`)
        if (labels.length === 0) bad.push(`${id} -> ${file} cites no label: a witness with no label proves nothing`)
        for (const label of labels) {
          // rev1a follow-up (2026-12-18): a malformed row must never crash the self-check. A label
          // that is not a string (number, null, object…) is a NAMED problem, and its token scan is
          // skipped — the key registration, the flag names and the {PARAM} substitution semantics
          // stay exactly as they were.
          if (typeof label !== 'string' || !label.trim()) bad.push(`${id} -> ${file} cites an empty label`)
          else for (const token of label.match(/\{([^}]*)\}/g) ?? []) {
            if (!/^\{[A-Z][A-Z0-9_]*\}$/.test(token)) bad.push(`${id} -> label ${JSON.stringify(label)} has malformed parameter token ${JSON.stringify(token)}`)
          }
        }
      } else {
        // shape first, then (only when this checkout carries the file) the label content. The path is
        // resolved exactly like the scorer resolves it, so preflight and scoring see the same file.
        const evidenceRoot = resolve(REPO_ROOT, '.omo/evidence')
        const full = resolve(REPO_ROOT, file)
        // rev1a BLOCK-1 (2026-12-18): the evidence DIRECTORY itself is never a witness. resolve()
        // normalizes `.omo/evidence`, `.omo/evidence/` and `.omo/evidence/.` to the same directory,
        // so the containment is a strict prefix test only — a row is legal exactly when it points at
        // something UNDER `.omo/evidence/`.
        if (isAbsolute(file) || !full.startsWith(evidenceRoot + sep)) {
          bad.push(`${id} -> log witness path ${JSON.stringify(file)} is not a repo-relative path under .omo/evidence/`)
        } else {
          if (labels.length === 0) bad.push(`${id} -> log witness ${JSON.stringify(file)} cites no label: a witness with no label proves nothing`)
          for (const label of labels) if (typeof label !== 'string' || !label.trim()) bad.push(`${id} -> log witness ${JSON.stringify(file)} cites an empty label`)
          let text = null
          try { if (statSync(full).isFile()) text = readFileSync(full, 'utf8') } catch { text = null }
          if (text === null) {
            // present-but-unreadable (a directory, a permission hole) is a named problem; merely
            // ABSENT is not one — the scoring face names it (`frozen log absent`) and never greens it
            if (existsSync(full)) bad.push(`${id} -> log witness ${JSON.stringify(file)} exists in this checkout but is not a readable file`)
          } else for (const label of labels) if (typeof label === 'string' && !text.includes(label)) bad.push(`${id} -> log witness ${JSON.stringify(file)} never contains the label ${JSON.stringify(label)}`)
        }
      }
    } else if (spec.source === 'hygiene') {
      // the hygiene face is a fixed, registered set: citing a row outside it is a fabrication
      if (spec.ids.length < 1) bad.push(`${id} -> hygiene needs the hygiene row ids it cites`)
      else for (const hid of spec.ids) if (!HYGIENE_ROWS.includes(hid)) bad.push(`${id} -> hygiene witness ${JSON.stringify(hid)} is not a registered hygiene row`)
    } else if (spec.source === 'vitest') {
      if (spec.ids.length < 2) bad.push(`${id} -> vitest needs [suiteDir, title substring]`)
      else if (!existsSync(join(REPO_ROOT, spec.ids[0]))) bad.push(`${id} -> vitest suite dir ${spec.ids[0]} does not exist`)
      else {
        // L15-16 (P7-T15 run1): the scoring face matches a vitest witness by TITLE SUBSTRING, so a
        // title no test ever wrote is discovered only at live-scoring time — after a whole acceptance
        // run was spent (REL-2 carried exactly such a title). The mapping is now checked against the
        // claimed suite's own sources here, where a stale or borrowed title is named for free.
        const found = suiteTitleLiterals(spec.ids[0])
        if (found.length === 0) bad.push(`${id} -> vitest suite dir ${spec.ids[0]} yielded no test titles to check against`)
        else for (const needle of spec.ids.slice(1)) {
          if (!found.some((t) => t.includes(needle))) bad.push(`${id} -> vitest title ${JSON.stringify(needle)} is not a title of any test under ${spec.ids[0]}`)
        }
      }
    } else if (spec.source === 'log' || spec.source === 'e2e') {
      if (spec.ids.length < 2) bad.push(`${id} -> ${spec.source} needs [archive path, witness]`)
      else if (spec.source === 'e2e' && !existsSync(resolve(REPO_ROOT, spec.ids[0]))) bad.push(`${id} -> e2e archive ${spec.ids[0]} does not exist`)
    } else {
      bad.push(`${id} -> unknown source ${JSON.stringify(spec.source)} (t9|static|vitest|log only)`)
    }
  }
  return bad
}

export function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

export function gitHead(root = REPO_ROOT) {
  const res = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' })
  return res.status === 0 ? res.stdout.trim() : null
}

/** The exact dsh version the acceptance face runs against. No machine paths are baked in:
 *  DSH_ROOT (if exported) or the global npm root of this machine's prefix is asked for it. */
export function installedDshVersion() {
  const candidates = []
  if (process.env.DSH_ROOT) candidates.push(join(process.env.DSH_ROOT, 'package.json'))
  const gr = spawnSync('npm', ['root', '-g'], { encoding: 'utf8' })
  if (gr.status === 0 && gr.stdout.trim()) candidates.push(join(gr.stdout.trim(), '@deepseek-ai', 'dsh', 'package.json'))
  for (const p of candidates) {
    if (!existsSync(p)) continue
    try {
      const pkg = JSON.parse(readFileSync(p, 'utf8'))
      if (pkg?.name === '@deepseek-ai/dsh' && pkg.version) return { version: pkg.version, path: p }
    } catch { /* try next */ }
  }
  return null
}

/** Secret patterns over everything this driver writes/prints (paths + tokens, never values). */
export const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9]{16,}/,
  /api[_-]?key\s*[:=]\s*["']?[A-Za-z0-9+/_-]{12,}/i,
  /AKIA[0-9A-Z]{16}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /Bearer\s+[A-Za-z0-9._-]{20,}/,
]
export function secretScan(text) {
  return SECRET_PATTERNS.filter((re) => re.test(text)).map(String)
}

/** Digest of the REAL dsh home: name+size+mtime of its top-level entries. Read-only. */
// DSH_HOME_CONFIG_EXCLUSIONS — L15-20 ruling C (P7-T15 批15).
// The run-level hygiene face digests the REAL dsh home before/after the run to prove the run did
// not touch a user's dsh. A live workstation writes that home continuously (the user own sessions
// append to `sessions/`, caches, attachments, storages), so a whole-tree digest could only ever be
// green on an idle machine — the 47-scenario e2e driver hit exactly that (47/47 scenarios PASS yet
// the run verdict went FAIL). The fix keeps the teeth and narrows the CLAIM to its real subject:
// the config face. Entries in this list are runtime/session state, not configuration, and the
// exclusion is printed in the verdict detail so the narrower claim is never silently asserted.
// Anything that changes under profiles/, patches/, skills*/ or the settings files still goes red.
export const DSH_HOME_CONFIG_EXCLUSIONS = ['sessions', 'cache', 'attachments', 'storages']

export function realDshHomeDigest(home, exclusions = DSH_HOME_CONFIG_EXCLUSIONS) {
  if (!home || !existsSync(home)) return null
  const entries = []
  const skipped = []
  for (const name of readdirSync(home).sort()) {
    if (exclusions.includes(name)) { skipped.push(name); continue }
    try {
      const st = statSync(join(home, name))
      entries.push(`${name}|${st.size}|${Math.round(st.mtimeMs)}`)
      // depth 2 inside the config face: a top-level directory mtime alone does NOT move when a file
      // inside it is rewritten, so a content edit would slip through (proved by a temp-dir probe:
      // rewriting profiles/p.yml left the old digest untouched). Listing one level in is what makes
      // the config-scope claim actually mean "no config byte changed".
      if (st.isDirectory()) {
        for (const child of readdirSync(join(home, name)).sort()) {
          try {
            const cs = statSync(join(home, name, child))
            entries.push(`${name}/${child}|${cs.size}|${Math.round(cs.mtimeMs)}`)
          } catch { entries.push(`${name}/${child}|unreadable`) }
        }
      }
    } catch { entries.push(`${name}|unreadable`) }
  }
  return { digest: createHash('sha256').update(entries.join('\n')).digest('hex'), entries: entries.length, skipped }
}

export function run({ argv, log = console.log }) {
  const t0 = Date.now()
  const { opts, unknown } = parseArgs(argv)
  const rows = []
  const emit = (id, ok, detail) => {
    rows.push({ id, ok, detail })
    log(`[full-rc2] ${ok ? 'PASS' : 'FAIL'} ${id}${detail ? ` — ${detail}` : ''}`)
  }
  const sourceText = []

  for (const u of unknown) emit('mode-is-known', false, u)
  // R1-06 (P7-T14 批3): the static sidecar used to be written by hand in an evidence directory,
  // which is exactly the kind of step that drifts (a stale boundGeneratedAt or a sha that does not
  // match the candidate turns a real census log into a refused witness). The generator measures the
  // same four fields the scored run will demand, from the same code paths, and writes the sidecar.
  if (opts.writeStaticBinding) {
    if (!existsSync(opts.writeStaticBinding)) { emit('static-binding-written', false, `REFUSED: the census log ${opts.writeStaticBinding} does not exist`); return 1 }
    if (!opts.candidateArtifact || !existsSync(opts.candidateArtifact)) { emit('static-binding-written', false, 'REFUSED: --write-static-binding requires --candidate-artifact <file>, otherwise the sidecar would bind nothing'); return 1 }
    const sha = sha256File(opts.candidateArtifact)
    const head = (spawnSync('git', ['rev-parse', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' }).stdout ?? '').trim()
    const ver = installedDshVersion()
    if (!head || !ver?.version) { emit('static-binding-written', false, `REFUSED: cannot measure the binding (gitHead=${head || 'none'} dsh=${ver?.version ?? 'none'})`); return 1 }
    const sidecar = `${opts.writeStaticBinding}.binding.json`
    const mPath = `${opts.candidateArtifact}.manifest.json`
    let candCommit = null, manifestSha = null
    if (existsSync(mPath)) {
      manifestSha = sha256File(mPath)
      try { candCommit = JSON.parse(readFileSync(mPath, 'utf8'))?.source?.commit ?? null } catch { candCommit = null }
    }
    if (!candCommit) { emit('static-binding-written', false, `REFUSED: no candidateCommit readable from ${mPath} — the census sidecar must bind the candidate, not the moving git HEAD`); return 1 }
    writeFileSync(sidecar, JSON.stringify({ boundCandidateCommit: candCommit, boundManifestSha: manifestSha, boundGitHead: head, boundArtifactSha: sha, boundDshVersion: ver.version, boundGeneratedAt: new Date().toISOString() }, null, 1))
    emit('static-binding-written', true, `${sidecar.replace(REPO_ROOT + '/', '')} bound candidateCommit=${candCommit.slice(0, 12)} manifestSha=${(manifestSha ?? '').slice(0, 12)} gitHead(diagnostic)=${head.slice(0, 12)} artifactSha=${sha.slice(0, 16)}… dsh=${ver.version}`)
    emit('mode-is-known', true, `write-static-binding mode: the census log was NOT re-executed; run the census gate first, then this flag, then the scored run`)
    return 0
  }
  if (!opts.mode && !opts.dryRun && !opts.reanalyze) {
    emit('mode-is-known', false, 'no --mode given (mock|live) and no --reanalyze; refusing to guess')
  }
  if (unknown.length === 0 && (opts.mode || opts.dryRun || opts.reanalyze)) {
    emit('mode-is-known', true, `mode=${opts.mode ?? '(none)'} dryRun=${opts.dryRun} reanalyze=${opts.reanalyze}`)
  }
  if (opts.reanalyze && !opts.reanalyzeFrom) {
    emit('mode-is-known', false, '--reanalyze requires --reanalyze-from <dir of archived source logs>; refusing')
  }
  if (!opts.mode && !opts.dryRun && !opts.reanalyze) {
    // no channel was chosen: refuse BEFORE touching any source, and name every red so far
    return finish(rows, Date.now(), opts, log)
  }

  if (!existsSync(PLAN_TABLE)) {
    emit('plan-table-parses', false, `missing plan table at ${PLAN_TABLE}`)
    emit('check-set-non-empty', false, 'no acceptance IDs could be read')
    return finish(rows, t0, opts, log)
  }
  const table = parseAcceptanceTable(readFileSync(PLAN_TABLE, 'utf8'))
  const tableFails = validateTable(table)
  emit('plan-table-parses', table.length > 0, `parsed ${table.length} acceptance IDs from ${PLAN_TABLE.replace(REPO_ROOT + '/', '')}`)
  emit('plan-table-id-count', table.length === EXPECTED_TOTAL, `count=${table.length} locked=${EXPECTED_TOTAL}`)
  emit('plan-table-family-counts', tableFails.length === 0, tableFails.length ? tableFails.join('; ') : `${FAMILIES.length} families, per-family counts match the locked table`)

  const registry = buildRegistry()
  const planIds = table.map((r) => `cov-${r.id}`)
  const lockedIds = LOCKED_ACCEPTANCE_IDS.map((id) => `cov-${id}`)
  // (unscoped on purpose: --only narrows what is scored, never what is registered)
  const planDiff = [...missingRequiredIds(planIds, lockedIds), ...missingRequiredIds(lockedIds, planIds)]
  emit('registry-matches-plan-table', planDiff.length === 0, planDiff.length ? `drift=${planDiff.join(',')}` : `locked registry (${lockedIds.length} cov- ids) == plan §6 table (${planIds.length}); driver registry total ${registry.length} rows`)
  const mappingBad = mappingAgainstSourceRegistries()
  emit('coverage-ids-exist-in-source-registry', mappingBad.length === 0, mappingBad.length ? `mapped witness absent from its source registry: ${mappingBad.join(', ')}` : `t9 witness ids exist in LEG_REQUIRED_CHECK_IDS['fresh-rc2'] (${LEG_REQUIRED_CHECK_IDS['fresh-rc2'].length} ids, floor ${LEG_CHECK_COUNT_FLOOR['fresh-rc2']}); census ids are cNN; vitest suite dirs exist`)
  emit('t9-driver-present', existsSync(T9_DRIVER) && existsSync(STATIC_GATE), `${T9_DRIVER.replace(REPO_ROOT + '/', '')} + ${STATIC_GATE.replace(REPO_ROOT + '/', '')}`)

  const evidenceRoot = opts.evidenceRoot ?? join(REPO_ROOT, '.omo', 'evidence', 'p7t13', 'run')
  let writable = false
  try {
    mkdirSync(evidenceRoot, { recursive: true })
    writeFileSync(join(evidenceRoot, '.probe'), '')
    writable = true
  } catch (error) {
    log(`[full-rc2] evidence root not writable: ${error.message}`)
  }
  emit('evidence-root-writable', writable, evidenceRoot.replace(REPO_ROOT + '/', ''))

  const selected = opts.only
    ? table.filter((r) => opts.only.some((o) => r.id === o || r.family === o))
    : table
  emit('check-set-non-empty', selected.length > 0, `selected ${selected.length}/${table.length} acceptance IDs`)

  // ── sources ───────────────────────────────────────────────────────────────
  // live: the frozen T9 driver refuses to run against an unbound candidate; mock: spawn it.
  const needSources = !opts.dryRun && !opts.reanalyze && !opts.skipSubRun
  const realHomeBefore = opts.dshHome ? realDshHomeDigest(opts.dshHome) : null

  // hermetic process hygiene: THIS run records the pids it started; it never pattern-matches
  // the whole process table, so a concurrent run by someone else is not our red
  // what this run injected, so a reviewer can re-hash it independently
  const digests = {}
  const spawnedPids = []
  const notePid = (r) => { if (r && r.pid) spawnedPids.push(r.pid) }
  const sources = { e2e: { ran: false, why: 'frozen verdict archives are read per mapping' }, t9: { passed: new Set(), failed: new Set(), ran: false, why: 'NOT_RUN' }, static: { passed: new Set(), failed: new Set(), ran: false, why: 'NOT_RUN' }, vitest: { titles: [], failedTitles: [], ran: false, why: 'NOT_RUN' }, log: { texts: new Map(), ran: false, why: 'NOT_RUN' } }

  // ── source binding (live face) ─────────────────────────────────────────────
  // RULING (P7-T15 批3): the scored binding is the CANDIDATE triple — candidateCommit (from the
  // artifact's own manifest), artifactSha, manifestSha and the exact dsh version. `gitHead` is kept
  // as a DIAGNOSTIC: a frozen candidate is legitimately followed by docs/登记 commits, and scoring
  // that red would make the live legs un-passable by construction.
  const binding = { artifactSha: null, artifactPath: opts.candidateArtifact ?? null, candidateCommit: null, candidateCommitSource: null, manifestSha: null, manifestPath: null, releasePlanCandidateCommit: null, releasePlanPath: null, gitHead: null, dshVersion: null, dshVersionPath: null }
  if (opts.candidateArtifact) {
    if (!existsSync(opts.candidateArtifact)) emit('source-artifact-sha', false, `candidate artifact missing: ${opts.candidateArtifact}`)
    else {
      binding.artifactSha = sha256File(opts.candidateArtifact)
      emit('source-artifact-sha', true, `${binding.artifactSha.slice(0, 16)}… ${opts.candidateArtifact.replace(REPO_ROOT + '/', '')} (${statSync(opts.candidateArtifact).size} B)`)
    }
  } else emit('source-artifact-sha', opts.mode !== 'live', `NOT_BOUND_FOR_MODE: no --candidate-artifact given (mode=${opts.mode ?? 'none'}; live binding is mandatory)`)

  if (!opts.candidateArtifact) emit('source-candidate-commit', opts.mode !== 'live', `NOT_BOUND_FOR_MODE: no --candidate-artifact given, so no candidate commit can be named (mode=${opts.mode ?? 'none'}; live binding is mandatory)`)
  else if (!existsSync(opts.candidateArtifact)) emit('source-candidate-commit', false, `candidate artifact missing: ${opts.candidateArtifact}`)
  if (opts.candidateArtifact && existsSync(opts.candidateArtifact)) {
    binding.manifestPath = `${opts.candidateArtifact}.manifest.json`
    if (existsSync(binding.manifestPath)) {
      binding.manifestSha = sha256File(binding.manifestPath)
      try {
        const m = JSON.parse(readFileSync(binding.manifestPath, 'utf8'))
        binding.candidateCommit = m?.source?.commit ?? null
        binding.candidateCommitSource = m?.source?.commit ? 'manifest.source.commit' : 'manifest.source.commit MISSING'
      } catch (e) {
        emit('source-candidate-commit', false, `the manifest ${binding.manifestPath} is not parseable JSON: ${e instanceof Error ? e.message : e}`)
      }
    } else emit('source-candidate-commit', false, `no manifest beside the artifact (looked for ${binding.manifestPath}) — live mode cannot name a candidate commit without it`)
    // the release plan written by --prepare-release names the same candidate; disagreement is named
    for (const cand of [`${opts.candidateArtifact}.release.json`, `${opts.candidateArtifact}.manifest.json.release.json`]) {
      if (!existsSync(cand)) continue
      binding.releasePlanPath = cand
      try {
        const plan = JSON.parse(readFileSync(cand, 'utf8'))
        binding.releasePlanCandidateCommit = plan?.release?.candidateCommit ?? null
      } catch { binding.releasePlanCandidateCommit = '(unparseable release plan)' }
      break
    }
    const shape = /^[0-9a-f]{40}$/.test(String(binding.candidateCommit ?? ''))
    const plan = binding.releasePlanCandidateCommit
    // green requires: a full 40-hex candidate in the manifest, AND (no release plan beside the
    // artifact, or a parseable one naming the SAME commit). A plan naming a different commit —
    // or being unparseable — is a named red, never a silent pass.
    const commitOk = shape && (plan === null ? true : plan === binding.candidateCommit)
    emit('source-candidate-commit', commitOk, commitOk
      ? `candidateCommit ${binding.candidateCommit} from ${binding.candidateCommitSource}${binding.manifestSha ? `; manifest ${binding.manifestSha.slice(0, 16)}… (${binding.manifestPath.replace(REPO_ROOT + '/', '')})` : ''}${binding.releasePlanPath ? `; release plan ${binding.releasePlanPath.replace(REPO_ROOT + '/', '')} names the same candidate` : ''}`
      : `candidateCommit is not a full 40-hex SHA or disagrees with the release plan (manifest=${JSON.stringify(binding.candidateCommit ?? null)}, plan=${JSON.stringify(binding.releasePlanCandidateCommit ?? null)}) — refusing to score a live run against an unnamed candidate`)
  } else if (binding.candidateCommit === null && opts.candidateArtifact && !existsSync(opts.candidateArtifact)) {
    // already named above
  }
  binding.gitHead = gitHead()
  emit('source-git-head-diagnostic', !!binding.gitHead, binding.gitHead
    ? `git HEAD ${binding.gitHead} (diagnostic only under the candidate-binding ruling${binding.candidateCommit && binding.gitHead !== binding.candidateCommit ? `; it is AHEAD of the candidate ${binding.candidateCommit.slice(0, 12)} — not scored` : ''}) of ${REPO_ROOT}`
    : 'git rev-parse HEAD failed')

  const ver = installedDshVersion()
  binding.dshVersion = ver?.version ?? null
  binding.dshVersionPath = ver?.path ?? null
  emit('source-dsh-version', !!binding.dshVersion, binding.dshVersion ? `dsh ${binding.dshVersion} from ${binding.dshVersionPath}` : 'installed dsh version could not be read')

  const bound = !!(binding.artifactSha && binding.candidateCommit && binding.manifestSha && binding.dshVersion)
  emit('source-binding-complete', bound || opts.mode !== 'live', bound ? 'candidateCommit + artifact SHA + manifest SHA + dsh version all bound (git HEAD kept as a diagnostic)' : `NOT_BOUND_FOR_MODE: artifact sha missing (mode=${opts.mode ?? 'none'}; live requires all three values in the verdict)`)
  if (opts.expectArtifactSha) {
    const ok = !!binding.artifactSha && binding.artifactSha === opts.expectArtifactSha
    emit('source-artifact-sha-matches-claim', ok, ok ? `claimed SHA-256 ${opts.expectArtifactSha.slice(0, 16)}… equals the measured digest` : `CLAIM MISMATCH: claimed=${opts.expectArtifactSha} measured=${binding.artifactSha ?? '(none)'} — a live verdict may not be issued on a mismatched source`)
  } else emit('source-artifact-sha-matches-claim', opts.mode !== 'live', 'NOT_BOUND_FOR_MODE: no --expect-artifact-sha claim to check (live mode must supply the claim)')
  if (opts.expectCandidateCommit) {
    const ok = !!binding.candidateCommit && binding.candidateCommit === opts.expectCandidateCommit
    emit('source-candidate-commit-matches-claim', ok, ok ? `claimed candidate commit ${opts.expectCandidateCommit.slice(0, 12)}… equals the artifact manifest's own source.commit` : `CLAIM MISMATCH: claimed ${JSON.stringify(opts.expectCandidateCommit)} vs measured ${JSON.stringify(binding.candidateCommit ?? null)} (the artifact's manifest is the authority, not the worktree)`)
  } else emit('source-candidate-commit-matches-claim', opts.mode !== 'live', 'NOT_BOUND_FOR_MODE: no --expect-candidate-commit claim to check (live mode requires the candidate triple)')
  if (opts.expectManifestSha) {
    const ok = !!binding.manifestSha && binding.manifestSha === opts.expectManifestSha
    emit('source-manifest-sha-matches-claim', ok, ok ? `claimed manifest SHA-256 ${opts.expectManifestSha.slice(0, 16)}… equals the measured digest of ${binding.manifestPath?.replace(REPO_ROOT + '/', '')}` : `CLAIM MISMATCH: claimed ${JSON.stringify(opts.expectManifestSha)} vs measured ${JSON.stringify(binding.manifestSha ?? null)}`)
  } else emit('source-manifest-sha-matches-claim', opts.mode !== 'live', 'NOT_BOUND_FOR_MODE: no --expect-manifest-sha claim to check (live mode requires the candidate triple)')
  if (opts.reanalyze) {
    // re-analysis: ONLY archived files, no subprocess at all
    const from = opts.reanalyzeFrom
    const need = { t9: existsSync(join(from, 't9-driver.log')), static: existsSync(join(from, 'static.log')), vitest: existsSync(join(from, 'vitest.json')), log: true }
    for (const [name, present] of Object.entries(need)) {
      if (!present) continue
      sources[name].ran = true
      sources[name].why = 'archive'
    }
    if (need.t9) {
      const t = readFileSync(join(from, 't9-driver.log'), 'utf8')
      const e = readEmittedRows(t)
      sources.t9 = { ...e, ran: true, why: `archive ${join(from, 't9-driver.log')}` }
        sourceText.push(t)
      } else sources.t9.why = `REANALYZE_ARCHIVE_MISSING: ${join(from, 't9-driver.log')}`
      if (need.static) {
        const t = readFileSync(join(from, 'static.log'), 'utf8')
        const e = readStaticRows(t)
        sources.static = { ...e, ran: true, why: `archive ${join(from, 'static.log')}` }
        sourceText.push(t)
      } else sources.static.why = `REANALYZE_ARCHIVE_MISSING: ${join(from, 'static.log')}`
    if (need.vitest) {
      const t = readFileSync(join(from, 'vitest.json'), 'utf8')
      const v = readVitestTitles(t)
      // D1: the archive carries suitesDetail, so a reanalyze judges each row against the SAME
      // per-suite record the live run wrote (no global exit-code re-judgement after the fact).
      let detail = null
      try { detail = JSON.parse(t).suitesDetail ?? null } catch { detail = null }
      let suitesMap = detail && Object.fromEntries(Object.entries(detail).map(([d, r]) => [d, { ok: !!r.ok, titles: r.titles ?? [], why: r.why ?? '' }]))
      // An archive written before per-suite scoring has no suitesDetail: rebuild the per-suite
      // view from the file paths the json reporter recorded (testResults[].name), so a reanalyze
      // of an OLD archive judges each row by its own suite too. When a suite cannot be identified
      // at all (a hand-made archive with no file names), the titles fall back to the archive-wide
      // set — a witness still has to exist, it just cannot be attributed to a sibling suite.
      if (!suitesMap) {
        let parsed = null
        try { parsed = JSON.parse(t) } catch { parsed = null }
        // the suite dirs the registry claims — computed here (the mock branch’s own list is a
        // different scope), so a reanalyze needs no live run at all
        const vitestDirs = [...new Set(Object.values(COVERAGE_MAP).filter((sp) => sp.source === 'vitest').map((sp) => sp.ids[0]))]
        suitesMap = {}
        for (const dir of vitestDirs) {
          const own = (parsed?.testResults ?? []).filter((tr) => String(tr.name ?? '').includes(`/${dir}/`))
          if (own.length === 0) continue
          suitesMap[dir] = { ok: true, titles: own.flatMap((tr) => (tr.assertionResults ?? []).filter((a) => a.status === 'passed').map((a) => a.title ?? '')), why: `re-derived from ${own.length} archived file(s)` }
        }
      }
      // The archive-wide fallback applies ONLY to a legacy archive that has no per-suite record
      // at all. When suitesDetail IS present but omits a suite, that suite really was not run, and
      // naming it is the point — the titles of a sibling suite must not rescue the row.
      if (!detail) {
        for (const d of [...new Set(Object.values(COVERAGE_MAP).filter((sp) => sp.source === 'vitest').map((sp) => sp.ids[0]))]) {
          if (!suitesMap[d]) suitesMap[d] = { ok: v.ok, titles: v.passed, why: v.ok ? 'archive-wide titles (this archive carries no per-suite record)' : 'archive did not parse' }
        }
      }
      sources.vitest = { titles: v.passed, failedTitles: v.failed, suites: suitesMap, ran: v.ok, why: `${v.why} from archive; per-suite: ${Object.entries(suitesMap).map(([d, r]) => `${d} ${r.ok ? 'OK' : 'NOT-SUCCESS'}`).join('; ')}` }
      sourceText.push(t)
    } else sources.vitest.why = `REANALYZE_ARCHIVE_MISSING: ${join(from, 'vitest.json')}`
    sources.log.ran = true
    sources.log.why = 'archive files are read per mapping'
  } else if (needSources) {
    if ((opts.mode === 'mock' || opts.mode === 'live') && (!opts.sources || opts.sources.includes('t9'))) {
      const runDir = join(evidenceRoot, 't9')
      mkdirSync(runDir, { recursive: true })
      log(`[full-rc2] spawning the frozen T9 driver (mock channel) into ${runDir.replace(REPO_ROOT + '/', '')}`)
      const res = spawnSync(process.execPath, [T9_DRIVER], { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, FRESH_EVIDENCE_ROOT: runDir } })
      notePid(res)
      writeFileSync(join(evidenceRoot, 't9-driver.log'), res.stdout ?? '')
      const e = readEmittedRows(res.stdout ?? '')
      sources.t9 = { ...e, ran: res.status === 0, why: `subprocess rc=${res.status}, rows=${e.passed.size + e.failed.size}` }
      sourceText.push(res.stdout ?? '')
      log(`[full-rc2] T9 sub-run rc=${res.status} rows=${e.passed.size + e.failed.size}`)
    } else if (opts.mode === 'mock' || opts.mode === 'live') sources.t9.why = `NOT_SELECTED: --sources=${opts.sources.join(',')} excluded the T9 install sub-run`
    const want = (name) => !opts.sources || opts.sources.includes(name)
    if (want('static')) {
      if (opts.staticArchive) {
        const txt = existsSync(opts.staticArchive) ? readFileSync(opts.staticArchive, 'utf8') : ''
        const inj = readStaticRows(txt)
        writeFileSync(join(evidenceRoot, 'static.log'), txt)
        sourceText.push(txt)
        digests.staticArchive = existsSync(opts.staticArchive) ? sha256File(opts.staticArchive) : null
        const sidecarPath = `${opts.staticArchive}.binding.json`
        let side = null
        try { side = JSON.parse(readFileSync(sidecarPath, 'utf8')) } catch { side = null }
        // row names alone prove nothing: an archive must state the candidate that produced them
        const bprob = side === null
          ? `STATIC_ARCHIVE_NOT_CURRENT: no binding sidecar at ${sidecarPath.replace(REPO_ROOT + '/', '')} - the census rows must say which candidate (commit + artifact SHA + dsh + generatedAt) they came from`
          : bindingCheck(side, binding, 'STATIC_ARCHIVE_NOT_CURRENT')
        if (bprob) sources.static = { ...inj, ran: false, why: bprob }
        else sources.static = { ...inj, ran: inj.passed.size + inj.failed.size > 0, why: inj.passed.size + inj.failed.size > 0 ? `injected static census log ${opts.staticArchive.replace(REPO_ROOT + '/', '')} (${STATIC_AUTHORITY}); rows=${inj.passed.size + inj.failed.size} digest=${(digests.staticArchive ?? '').slice(0, 16)} bound=${side.boundGitHead} @${side.boundGeneratedAt}` : `static archive ${opts.staticArchive.replace(REPO_ROOT + '/', '')} carries no census rows` }
      } else if (!REPO_SOURCE_FACE) {
        // designed NOT_RUN, but fail-closed in scored mode: the detail does NOT carry a soft
        // prefix, so the run exits non-zero and withholds the canonical PASS marker
        sources.static = { passed: new Set(), failed: new Set(), ran: false, why: `REPOSITORY_SOURCE_FACE_NOT_IN_ARTIFACT: the SOURCE=static census gate reads the repository dev face (patches/, tests/, dev-time typescript API) that this artifact deliberately excludes. owner=T14 ci-local (${STATIC_AUTHORITY}); inject this candidate's log with --static-archive to score these mappings` }
      } else {
      const st = spawnSync(process.execPath, [STATIC_GATE], { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
    notePid(st)
    writeFileSync(join(evidenceRoot, 'static.log'), st.stdout ?? '')
    const e2 = readStaticRows(st.stdout ?? '')
    sources.static = { ...e2, ran: st.status === 0, why: `subprocess rc=${st.status}, rows=${e2.passed.size + e2.failed.size}` }
    sourceText.push(st.stdout ?? '')
        sources.static.why = `${sources.static.why} (${STATIC_GATE.replace(REPO_ROOT + '/', '')})`
      }
    } else sources.static.why = `NOT_SELECTED: --sources=${opts.sources.join(',')} excluded the static census gate`

    if (!want('vitest')) sources.vitest.why = `NOT_SELECTED: --sources=${opts.sources.join(',')} excluded the vitest suites`
    const suites = [...new Set(Object.values(COVERAGE_MAP).filter((s) => s.source === 'vitest').map((s) => s.ids[0]))]
    const titles = new Set()
    const failedTitles = new Set()
    // the archive MUST be re-readable by --reanalyze, so it is written in the SAME shape the
    // vitest json reporter produced (testResults[].assertionResults[]), not a summary.
    const rawResults = []
    // D1 (P7-T14 批2): scoring is PER SUITE, never one global exit code. A suite whose JSON
    // reports every file passed and zero failed assertions but whose PROCESS exited non-zero
    // (an unhandled worker/child exit) used to redden EVERY vitest-mapped row at once — 19 rows
    // on one unrelated process-level quirk. Each row is now judged by the suite IT CLAIMS, and
    // the reason is named per suite in the source row.
    const perSuite = {}
    for (const dir of (want('vitest') ? suites : [])) {
      // D1 residual (P7-T14 批2, root cause found): a suite that lets a CHILD process write to the
      // shared stdout (tests/scripts spawns the release builder, whose usage/help text leaks out)
      // corrupts the reporter's stdout JSON — which is exactly the historical "suite rc=1 with zero
      // failed assertions" and the unreadable archive. The report is therefore asked for as a FILE
      // (--outputFile.json), and stdout becomes noise instead of evidence.
      const reportFile = join(evidenceRoot, `vitest-${dir.replace(/[^a-z0-9]+/gi, '-')}.json`)
      const res = spawnSync('npx', ['vitest', 'run', dir, '--reporter=json', `--outputFile.json=${reportFile}`, '--silent'], { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 900_000 })
      notePid(res)
      let reportText = ''
      try { reportText = readFileSync(reportFile, 'utf8') } catch { reportText = res.stdout ?? '' }
      const v = readVitestTitles(reportText)
      for (const t of v.passed) titles.add(t)
      for (const t of v.failed) failedTitles.add(t)
      perSuite[dir] = perSuiteRecord(res.status, v)
      if (v.ok) { try { rawResults.push(...(JSON.parse(reportText).testResults ?? [])) } catch { /* counted via v.ok */ } }
    }
    writeFileSync(join(evidenceRoot, 'vitest.json'), JSON.stringify({ suites, suitesDetail: perSuite, numTotalTestSuites: rawResults.length, testResults: rawResults }, null, 1))
    if (want('vitest')) {
      const detail = suites.map((d) => `${d} ${perSuite[d]?.ok ? 'OK' : `NOT-SUCCESS(${perSuite[d]?.why ?? 'not run'})`}`).join('; ')
      sources.vitest = { titles: [...titles], failedTitles: [...failedTitles], suites: perSuite, ran: suites.some((d) => perSuite[d]?.ok), why: `${suites.length} suite(s): ${detail}; ${titles.size} green title(s), ${failedTitles.size} failed` }
    }
    if (want('log')) { sources.log.ran = true; sources.log.why = 'frozen evidence logs are read per mapping' }
    else sources.log.why = `NOT_SELECTED: --sources=${opts.sources.join(',')} excluded the frozen evidence logs`
  } else {
    const why = opts.dryRun ? 'dry-run: no source executed, no coverage claimed' : '--skip-mock-subrun: no source executed, mapped IDs are NOT green'
    for (const name of ['t9', 'static', 'vitest', 'log', 'e2e']) sources[name].why = why
    // arbitration C: in a release artifact the static source is a DESIGNED NOT_RUN (soft, named,
    // never a launch failure), because its subject faces are excluded by design
    if (!REPO_SOURCE_FACE) sources.static.why = `NO_RUN: REPOSITORY_SOURCE_FACE_NOT_IN_ARTIFACT (owner=T14 ci-local): the census gate reads the repository dev face (patches/, tests/, dev-time typescript API); the in-artifact tool covers runtime faces only, and T14 ci-local supplies this candidate's census log`
  }
  // SOURCE=e2e-scenarios face: the tracked sample certifies STRUCTURE only (it parses, its
  // scenario names are real, and it is flagged notCurrentEvidence). Scoring green needs the
  // fresh verdict of this run, which only T14 can produce on the final artifact.
  {
    const specs = Object.values(COVERAGE_MAP).filter((sp) => sp.source === 'e2e')
    let sample = null
    try { sample = JSON.parse(readFileSync(opts.e2eSample ?? E2E_SAMPLE, 'utf8')) } catch (e) { sample = null }
    const names = new Set((sample?.scenarios ?? []).map((sc) => sc.name ?? sc.id ?? ''))
    const unknown = [...new Set(specs.flatMap((sp) => sp.ids.slice(1)))].filter((n) => !names.has(n))
    sources.e2e.ran = !!sample && sample.result === 'PASS' && sample.notCurrentEvidence === true && unknown.length === 0
    sources.e2e.why = !sample ? `E2E_SAMPLE_UNPARSABLE: ${opts.e2eSample ?? E2E_SAMPLE}`
      : sample.result !== 'PASS' ? `sample top-level result=${sample.result}`
      : sample.notCurrentEvidence !== true ? 'sample is missing the notCurrentEvidence flag: it must announce that it is not current evidence'
      : unknown.length ? `mapped scenario names not present in the sample: ${unknown.join(', ')}`
      : `structural sample parsed (${names.size} scenarios, notCurrentEvidence=true): ${specs.length} mapping(s) name real scenarios; green scoring still needs this run's fresh verdict (${E2E_POLICY})`
    emit('e2e-sample-flagged-not-current', sample?.notCurrentEvidence === true, sample?.notCurrentEvidence === true
      ? `the sample at ${(opts.e2eSample ?? E2E_SAMPLE).replace(REPO_ROOT + '/', '')} carries notCurrentEvidence=true, so it can never certify an acceptance ID`
      : 'the sanitized sample must carry notCurrentEvidence=true; refusing to treat an unflagged file as a structural stand-in')
    const integrity = sampleIntegrity(sample)
    emit('e2e-sample-internally-consistent', integrity.ok, integrity.why)
  }
  // one emission block so the mode can never forget a registered row
  for (const [name, rowId] of [['t9', 'source-t9-run'], ['static', 'source-static-run'], ['vitest', 'source-vitest-run'], ['log', 'source-log-reads'], ['e2e', 'source-e2e-scenarios']]) {
    const src = sources[name]
    emit(rowId, src.ran, src.why)
  }


  // ── scoring ────────────────────────────────────────────────────────────────
  const byFamily = {}
  // P7-T15 批8: rows carried by this run own hygiene face are scored after that face has emitted.
  const hygieneCarried = []
  for (const row of selected) {
    const spec = COVERAGE_MAP[row.id]
    if (spec?.source === 'hygiene') { hygieneCarried.push(row); continue }
    let ok
    let detail
    if (!spec) {
      ok = false
      detail = `NOT_IMPLEMENTED family=${row.family} owner=${row.owner} plannedEvidence=${row.evidence} level=${row.level}`
    } else if (opts.dryRun || (opts.skipSubRun && spec.source !== 'e2e')) {
      // a mapped ID whose source did not execute is NOT green: the wiring is named, the
      // evidence is absent. (e2e is the exception: it scores from this run's fresh verdict,
      // which does not depend on the mock sub-run.)
      ok = false
      detail = `${opts.dryRun ? 'dry-run' : 'skip-subrun'}: source=${spec.source} witness=[${spec.ids.join(',')}]${spec.note ? ` (${spec.note})` : ''} — NOT scored, NOT green`
    } else {
      const miss = []
      if (spec.source === 't9' || spec.source === 'static') {
        const src = sources[spec.source]
        if (!src.ran) miss.push(`${spec.source} source did not run (${src.why})`)
        for (const id of spec.ids) {
          if (!src.ran) continue
          if (!(src.passed.has(id) || [...src.passed].some((p) => matchesRule(p, id)))) miss.push(id)
        }
      } else if (spec.source === 'vitest') {
        // D1: the row is scored against THE SUITE IT CLAIMS (ids[0]), not against a global
        // process exit code. Titles are matched inside that suite only, so a witness cannot be
        // borrowed from a different suite, and a sibling suite's process quirk cannot redden it.
        const src = sources.vitest
        const dir = spec.ids[0]
        const suite = src.suites ? src.suites[dir] : null
        if (!src.ran) miss.push('vitest source did not run')
        else if (!suite) miss.push(`suite ${dir} was not run in this mode (--sources / archive)`)
        else if (!suite.ok) miss.push(`suite ${dir} did not report success: ${suite.why}`)
        // the miss message keeps the T13 shape (`title "…"`), because the suite is already fixed
        // by ids[0]: a reader learns WHICH suite from the row, and a borrowed witness simply is
        // not present in the claimed suite’s title set.
        else for (const needle of spec.ids.slice(1)) {
          if (!(suite.titles ?? []).some((t) => t.includes(needle))) miss.push(`title "${needle}"`)
        }
      } else if (spec.source === 'e2e') {
        // arbitration (RULING.md): a sanitized sample or an archived verdict never certifies an
        // acceptance ID. Scoring needs the FRESH verdict of the run being certified.
        const [path, ...needles] = spec.ids
        const full = resolve(REPO_ROOT, path)
        // arbiter-ci-fresh R2 (2026-12-18): the refusal order is fixed = NO_RUN → forbidden path
        // (structural sample / --e2e-sample / the frozen archive) → file absent → parse+binding+
        // scenario scoring. The forbidden-path comparison is LEXICAL (resolve, never realpath) and
        // runs before any existence test. A fresh checkout (CI, PR #29 run 50230533222) has no
        // `.omo/evidence/` tree, so the frozen archive is ABSENT there; naming it first is what
        // keeps the refusal visible instead of degrading into a generic "fresh verdict absent" line.
        if (!opts.e2eVerdict) {
          miss.push(`NO_RUN: SOURCE=e2e-scenarios needs the fresh verdict of this run (--e2e-verdict, T14 on the final artifact); the structural sample at ${path} and any archived verdict cannot substitute (${E2E_POLICY})`)
        } else if (resolve(opts.e2eVerdict) === resolve(full) || (opts.e2eSample && resolve(opts.e2eVerdict) === resolve(opts.e2eSample))) miss.push(`--e2e-verdict points at the structural sample (${path}); that file is flagged notCurrentEvidence and cannot certify`)
        else if (resolve(opts.e2eVerdict) === resolve(REPO_ROOT, E2E_FROZEN_ARCHIVE)) miss.push(`--e2e-verdict points at the archived ${E2E_FROZEN_ARCHIVE}; an archive from an earlier run cannot certify`)
        else if (!existsSync(opts.e2eVerdict)) miss.push(`fresh verdict absent: ${opts.e2eVerdict}`)
        else {
          let fresh = null
          try { fresh = JSON.parse(readFileSync(opts.e2eVerdict, 'utf8')) } catch (e) { miss.push(`fresh verdict unparseable: ${opts.e2eVerdict} (${e.message})`) }
          const bprob = bindingCheck(fresh, binding, 'E2E_VERDICT_NOT_CURRENT')
          if (bprob) miss.push(bprob)
          digests.e2eVerdict = sha256File(opts.e2eVerdict)
          try { writeFileSync(join(evidenceRoot, 'e2e-verdict.json'), readFileSync(opts.e2eVerdict)) } catch { /* evidence copy is best-effort */ }
          if (fresh?.notCurrentEvidence === true) miss.push(`${opts.e2eVerdict} carries notCurrentEvidence=true: it is a sample, not this run's verdict`)
          if (fresh && fresh.result !== 'PASS') miss.push(`fresh verdict top-level result=${fresh.result}`)
          const freshNames = new Map((fresh?.scenarios ?? []).map((sc) => [sc.name ?? sc.id ?? '', sc.result ?? sc.status ?? '']))
          for (const n of needles) {
            const st = freshNames.get(n)
            if (st === undefined) miss.push(`scenario "${n}" absent from the fresh verdict`)
            else if (st !== 'PASS') miss.push(`scenario "${n}" result=${st} in the fresh verdict`)
          }
        }
        // the structural sample is still parsed here, but only to prove the map names real
        // scenarios; a name that does not exist in the sample is a named fabrication
        if (existsSync(full)) {
          let sample = null
          try { sample = JSON.parse(readFileSync(full, 'utf8')) } catch (e) { miss.push(`E2E_SAMPLE_UNPARSABLE: ${path} (${e.message})`) }
          const sampleNames = new Set((sample?.scenarios ?? []).map((sc) => sc.name ?? sc.id ?? ''))
          for (const n of needles) if (!sampleNames.has(n)) miss.push(`mapped scenario "${n}" is not a real scenario name (absent from ${path})`)
        }
      } else if (spec.source === 'log') {
        const [rawPath, ...needles] = spec.ids
        if (opts.sources && !opts.sources.includes('log')) miss.push(`log source not selected (--sources=${opts.sources.join(',')})`)
        let path = rawPath
        let pathOk = true
        if (rawPath.startsWith('@witness:')) {
          const key = rawPath.slice('@witness:'.length)
          const meta = WITNESS_KEYS[key]
          if (!meta) { miss.push(`WITNESS_KEY_UNKNOWN: ${rawPath} is not registered in WITNESS_KEYS`); pathOk = false }
          else if (!opts.witness[key]) { miss.push(`WITNESS_PATH_NOT_SUPPLIED: SOURCE=log key ${key} (${meta.rows}) needs ${meta.flag} <path> — the label set is tracked, the path belongs to THIS run`); pathOk = false }
          else path = opts.witness[key]
        }
        const full = resolve(REPO_ROOT, path)
        if (!pathOk) { /* the missing flag was already named above; no second red for the same cause */ }
        else if (!existsSync(full)) miss.push(`frozen log absent: ${path}`)
        else {
          const text = readFileSync(full, 'utf8')
          sourceText.push(text)
          for (const n of needles) {
            // resolve the {NAMED} tails of a tracked label; an unset parameter is a named red
            let resolved = n
            let unresolved = null
            for (const token of n.match(/\{([A-Z][A-Z0-9_]*)\}/g) ?? []) {
              const name = token.slice(1, -1)
              const val = opts.witnessParams[name]
              if (val === undefined) { unresolved = name; break }
              resolved = resolved.split(token).join(val)
            }
            if (unresolved) miss.push(`WITNESS_PARAM_NOT_SUPPLIED: --witness-param ${unresolved}=<value> is needed for label "${n}" of ${path}`)
            else if (!text.includes(resolved)) miss.push(`witness "${resolved}" in ${path}`)
          }
        }
      }
      ok = miss.length === 0
      // a NO_RUN placeholder keeps its own prefix so it classifies as an unscored placeholder
      if (!ok && spec.source === 'e2e' && miss.length === 1 && miss[0].startsWith('NO_RUN:')) detail = miss[0]
      else
      detail = ok
        ? `source=${spec.source} green: ${spec.ids.length} witness(es)${spec.note ? `; partial: ${spec.note}` : ''}`
        : `${spec.source} witnesses missing=[${miss.join(', ')}]`
    }
    emit(`cov-${row.id}`, ok, detail)
    byFamily[row.family] = byFamily[row.family] ?? { total: 0, green: 0 }
    byFamily[row.family].total++
    if (ok) byFamily[row.family].green++
  }
  for (const fam of FAMILIES) {
    const seen = byFamily[fam]
    emit(`family-${fam}-coverage`, !!seen && seen.green === seen.total && seen.total > 0,
      seen ? `${seen.green}/${seen.total} green${seen.green < seen.total ? ` — placeholders: ${selected.filter((r) => r.family === fam && !COVERAGE_MAP[r.id]).map((r) => r.id).join(',')}` : ''}` : 'no rows selected for this family')
  }

  // ── hygiene ────────────────────────────────────────────────────────────────
  const verdictPreview = JSON.stringify({ rows: rows.map((r) => `${r.id} ${r.detail ?? ''}`), binding })
  const hits = secretScan([verdictPreview, ...sourceText].join('\n'))
  emit('hygiene-secret-scan', hits.length === 0, hits.length ? `secret pattern(s) hit: ${hits.join(', ')}` : `${sourceText.length} source/log document(s) + the verdict preview scanned against ${SECRET_PATTERNS.length} patterns, zero hits`)

  if (opts.dshHome) {
    const after = realDshHomeDigest(opts.dshHome)
    const ok = !!realHomeBefore && !!after && realHomeBefore.digest === after.digest
    emit('hygiene-real-dsh-home-untouched', ok, ok ? `${opts.dshHome}: ${after.entries} config-scope top-level entries, digest ${after.digest.slice(0, 16)}… identical before/after the run (excluded as runtime/session state, L15-20 ruling C: ${(after.skipped ?? []).join(',') || 'none'})` : `digest mismatch or home unreadable (before=${realHomeBefore?.digest?.slice(0, 16) ?? 'none'} after=${after?.digest?.slice(0, 16) ?? 'none'})`)
  } else emit('hygiene-real-dsh-home-untouched', false, `NOT_BOUND_FOR_MODE: no --dsh-home digest was captured, so the run cannot prove the real dsh home was untouched`)

  // hermetic: judge only THIS run's own process tree. A global pattern match turned a
  // CONCURRENT run (or someone else's driver) into our red, which is not our mess to clean.
  const alive = spawnedPids.filter((pid) => { try { process.kill(pid, 0); return true } catch { return false } })
  // /proc gives our own children without spawning a probe (a probe would be its own child)
  let liveKids = []
  try { liveKids = readFileSync(`/proc/${process.pid}/task/${process.pid}/children`, 'utf8').trim().split(/\s+/).filter(Boolean) }
  catch {
    const kids = spawnSync('ps', ['--ppid', String(process.pid), '-o', 'pid='], { encoding: 'utf8' })
    liveKids = (kids.stdout ?? '').split('\n').map((x) => x.trim()).filter((x) => /^\d+$/.test(x))
  }
  emit('hygiene-process-cleanup', alive.length === 0 && liveKids.length === 0,
    alive.length === 0 && liveKids.length === 0
      ? `hermetic: this run started ${spawnedPids.length} subprocess(es), all exited; no live children of pid ${process.pid} (the process table is not pattern-matched, so a concurrent run by anyone else is not counted)`
      : `leftover processes from THIS run: still-alive started pids=[${alive.join(', ') || '-'}], live children of ${process.pid}=[${liveKids.join(', ') || '-'}]`)

  // P7-T15 批9 (REL-4): two-run consistency, computed here so the row cannot be satisfied by an
  // assertion nobody re-checks. The pair must carry the SAME candidate triple and the earlier run
  // must itself have been green.
  if (opts.priorVerdict) {
    let prior = null
    try { prior = JSON.parse(readFileSync(opts.priorVerdict, 'utf8')) } catch { prior = null }
    if (!prior) {
      emit('hygiene-prior-run-consistency', false, `PRIOR_VERDICT_UNPARSABLE: ${opts.priorVerdict} could not be read as a verdict.json archive`)
    } else {
      const pb = prior.sourceBinding ?? {}
      const diffs = []
      if (pb.artifactSha !== binding.artifactSha) diffs.push(`artifactSha ${String(pb.artifactSha).slice(0, 12)} vs ${String(binding.artifactSha).slice(0, 12)}`)
      if (pb.manifestSha !== binding.manifestSha) diffs.push(`manifestSha ${String(pb.manifestSha).slice(0, 12)} vs ${String(binding.manifestSha).slice(0, 12)}`)
      if (pb.candidateCommit !== binding.candidateCommit) diffs.push(`candidateCommit ${String(pb.candidateCommit).slice(0, 12)} vs ${String(binding.candidateCommit).slice(0, 12)}`)
      if ((prior.red ?? 1) !== 0 && !Array.isArray(prior.scopeRuling?.blockingRedIds)) diffs.push(`the prior run was not green (red=${prior.red}) and carries no scopeRuling.blockingRedIds to grade with`)
      if (Array.isArray(prior.scopeRuling?.blockingRedIds)) {
        // L15-21 (P7-T15 批14): the pair is SELF-REFERENTIAL. The first run of a pair is red on
        // exactly two rows — hygiene-prior-run-consistency (by definition there is no prior yet)
        // and cov-REL-4 (that row is carried by it). Grading the prior with `red === 0` therefore
        // made the pair impossible to close: no first run could ever be accepted as a prior, so the
        // cycle the 批14 parameterization was meant to break stayed closed. The rule keeps its
        // teeth elsewhere: the triple must match exactly, and the prior must carry NO blocking red
        // outside the two pairing rows themselves.
        const foreign = prior.scopeRuling.blockingRedIds.filter((b) => !PAIRING_SELF_ROWS.has(b))
        if (foreign.length) diffs.push(`the prior run was blocked by reds outside the pairing rows themselves: ${foreign.join(', ')}`)
      }
      emit('hygiene-prior-run-consistency', diffs.length === 0, diffs.length
        ? `PRIOR_RUN_MISMATCH: ${diffs.join('; ')}`
        : `this run and ${prior.generatedAt ?? 'the archived run'} carry the same candidate triple (artifact ${String(binding.artifactSha).slice(0, 12)}…, manifest ${String(binding.manifestSha).slice(0, 12)}…, candidate ${String(binding.candidateCommit).slice(0, 12)}…) and the prior run was blocked only by ${[...PAIRING_SELF_ROWS].join(' + ')} — the two rows a first run is red on by construction`)
    }
  } else {
    emit('hygiene-prior-run-consistency', false, 'NOT_BOUND_FOR_MODE: no --prior-verdict archive was supplied, so this run cannot prove the two live runs carry the same candidate triple')
  }

  // P7-T15 批8: score the rows carried by this run own hygiene face, resolved from what this run
  // actually emitted, so a hygiene red drags the coverage row red instead of a copy going stale.
  for (const row of hygieneCarried) {
    const spec = COVERAGE_MAP[row.id]
    const cited = spec.ids.map((id) => ({ id, r: rows.find((x) => x.id === id) }))
    const absent = cited.filter((c) => !c.r).map((c) => c.id)
    const failed = cited.filter((c) => c.r && !c.r.ok).map((c) => c.id)
    if (opts.dryRun) {
      emit(`cov-${row.id}`, false, `dry-run: source=hygiene witness=[${spec.ids.join(',')}] — carried by this run own hygiene face, which a dry run does not certify; NOT scored, NOT green`)
      continue
    }
    emit(`cov-${row.id}`, absent.length === 0 && failed.length === 0, absent.length
      ? `HYGIENE_WITNESS_NOT_EMITTED: ${absent.join(', ')} did not run in this mode, so ${row.id} cannot borrow it`
      : failed.length ? `HYGIENE_WITNESS_RED: ${failed.join(', ')}`
      : `carried by this run hygiene face: ${spec.ids.join(', ')} all PASS${spec.note ? ` (${spec.note})` : ''}`)
  }

  // the two diff rows score every OTHER row; they cannot be their own evidence
  const SELF_REFERENTIAL = ['emitted-ids-all-registered', 'registered-ids-all-emitted', 'canonical-verdict-marker']
  const scopedRegistry = opts.only
    ? [...HYGIENE_ROWS, ...selected.map((r) => `cov-${r.id}`), ...FAMILIES.map((f) => `family-${f}-coverage`)]
    : registry
  const scopeReg = scopedRegistry.filter((x) => !SELF_REFERENTIAL.includes(x))
  const emittedIds = rows.map((r) => r.id).filter((id) => !SELF_REFERENTIAL.includes(id))
  const unreg = unregisteredIds(scopeReg, emittedIds)
  const missing = missingRequiredIds(scopeReg, emittedIds)
  emit('emitted-ids-all-registered', unreg.length === 0, unreg.length ? `unregistered=${unreg.join(',')}` : `emitted ${emittedIds.length} ids, scoped registry ${scopeReg.length}`)
  emit('registered-ids-all-emitted', missing.length === 0, missing.length ? `missing=${missing.join(',')}` : 'bidirectional emitted/registry diff is empty')

  const redsBefore = rows.filter((r) => !r.ok)
  // P7-T15 批8 (RULING A, owner decision): the LIVE canonical face is graded by owner scope.
  // A row that is red ONLY because the plan table itself marks it NOT_IMPLEMENTED, and whose plan
  // table owner cell names the release task T17, is published but does not block the live marker:
  // those legs (immutable tag / raw alias / channel fallback / release终态) are executed by the
  // T17 release run, not by an acceptance live run. The exemption is (a) read off the plan table
  // owner cell, not a free floating list, (b) published in the verdict under `scopeRuling`, and
  // (c) paired with an explicit regression duty: the T17 release verdict MUST re-run this drive
  // with NO exemption and go green on the FULL table. Anything else that is red — a broken
  // witness, a missing face, a hygiene failure — still blocks.
  const RELEASE_SCOPE_TASK = 'T17'
  const releaseScopedReds = redsBefore.filter((r) => {
    const id = String(r.id).replace(/^cov-/, '')
    if (!/^[A-Z]+-\d+$/.test(id)) return false
    const planned = table.find((x) => x.id === id)
    return !!planned && (r.detail ?? '').startsWith('NOT_IMPLEMENTED')
      && planned.owner.split('/').every((tok) => tok.trim() === RELEASE_SCOPE_TASK)
  })
  const blockingReds = redsBefore.filter((r) => !releaseScopedReds.includes(r) && !String(r.id).startsWith('family-'))
  // a family rollup that is red ONLY because of release-scoped placeholders re-grades to green
  // with its exemption stated; any other red inside keeps it red.
  const famRegraded = []
  for (const fr of rows.filter((r) => String(r.id).startsWith('family-') && !r.ok)) {
    const fam = String(fr.id).replace(/^family-/, '').replace(/-coverage$/, '')
    const cov = rows.filter((r) => String(r.id).startsWith('cov-') && !r.ok
      && table.find((x) => x.id === String(r.id).replace(/^cov-/, ''))?.family === fam)
    const exempt = cov.filter((r) => releaseScopedReds.includes(r))
    if (cov.length > 0 && exempt.length === cov.length) {
      fr.ok = true
      fr.detail = `${fr.detail} — re-graded green under RULING A: every remaining red in this family is a ${RELEASE_SCOPE_TASK} release-scope placeholder [${exempt.map((r) => r.id).join(',')}]`
      famRegraded.push(fr.id)
    }
  }
  const canIssuePass = blockingReds.length === 0 && bound
  const scopeRuling = {
    ruling: `A (P7-T15 批8): live canonical is graded by plan-table owner scope; ${RELEASE_SCOPE_TASK}-owned NOT_IMPLEMENTED placeholders are published but do not block the live marker`,
    releaseScopedRedIds: releaseScopedReds.map((r) => r.id),
    blockingRedIds: blockingReds.map((r) => r.id),
    familyRowsRegraded: famRegraded,
    stillRequired: `the ${RELEASE_SCOPE_TASK} release verdict MUST re-run this drive with no owner-scope exemption and go green on the FULL table`,
  }
  emit('canonical-verdict-marker', canIssuePass, canIssuePass
    ? `${CANONICAL_PASS_MARKER} commit=${binding.gitHead} artifact=${binding.artifactSha} dsh=${binding.dshVersion} rows=${rows.length} scopeRuling=A releaseScoped=[${scopeRuling.releaseScopedRedIds.join(',') || '-'}]`
    : `${CANONICAL_RED_MARKER} reds=${blockingReds.length} (release-scope placeholders excluded=${releaseScopedReds.length}) bound=${bound} — no canonical PASS marker may be emitted; blocking=[${scopeRuling.blockingRedIds.join(',') || '-'}]`)

  return finish(rows, t0, opts, log, { evidenceRoot, injectedDigests: digests, byFamily, table: table.length, binding, scopeRuling, sources: { t9: sources.t9.why, static: sources.static.why, vitest: sources.vitest.why, log: sources.log.why } })
}

// NO_RUN = a mapping whose source face was not executed for this mode: red, counted, marker
// withheld — but it is an unscored placeholder, not a broken run (misusing the sample or an old
// archive does NOT carry this prefix and stays a hard failure)
const SOFT_PREFIXES = ['NO_RUN:', 'NOT_SELECTED:', 'NOT_IMPLEMENTED', 'NOT_BOUND_FOR_MODE', 'REANALYZE_ARCHIVE_MISSING', 'dry-run']

function finish(rows, t0, opts, log, extra = {}) {
  const reds = rows.filter((r) => !r.ok)
  const green = rows.length - reds.length
  log(`[full-rc2] SUMMARY rows=${rows.length} green=${green} red=${reds.length} mode=${opts.mode ?? '(none)'} dryRun=${opts.dryRun} reanalyze=${opts.reanalyze} elapsedMs=${Date.now() - t0}`)
  for (const r of reds) log(`[full-rc2] RED-REASON ${r.id}: ${r.detail}`)
  if (extra.evidenceRoot) {
    writeFileSync(join(extra.evidenceRoot, 'verdict.json'), JSON.stringify({
      generatedAt: new Date().toISOString(),
      mode: opts.mode ?? 'none',
      dryRun: opts.dryRun,
      reanalyze: opts.reanalyze,
      reanalyzeFrom: opts.reanalyzeFrom ?? null,
      rows: rows.length,
      green,
      red: reds.length,
      reds,
      families: extra.byFamily,
      acceptanceIdsParsed: extra.table,
      sourceBinding: extra.binding ?? null,
      sources: extra.sources ?? null,
      evidenceRoot: extra.evidenceRoot,
      staticSourceAuthority: STATIC_AUTHORITY,
      staticSourceFacePresent: REPO_SOURCE_FACE,
      e2ePolicy: E2E_POLICY,
      e2eFreshVerdict: opts.e2eVerdict ?? 'NOT_SUPPLIED_FOR_THIS_RUN',
      e2eMappedIds: E2E_MAPPED_IDS,
      scopeRuling: extra.scopeRuling ?? null,
    }, null, 1) + '\n')
    log(`[full-rc2] verdict JSON -> ${join(extra.evidenceRoot, 'verdict.json')}`)
  }
  // A dry-run certifies the plan/registry contract only; a scored mode must be fully covered.
  // family rollups and the canonical marker are derived statements, not independent evidence
  // a refused invocation (unknown argument, bad mode, empty check set) is fatal in EVERY mode
  const DRY_RUN_CONTRACT = new Set(['mode-is-known', 'check-set-non-empty', 'plan-table-parses', 'plan-table-id-count', 'plan-table-family-counts',
    'registry-matches-plan-table', 'emitted-ids-all-registered', 'registered-ids-all-emitted'])
  const hard = reds.filter((r) => !SOFT_PREFIXES.some((p) => (r.detail ?? '').startsWith(p)) && !r.id.startsWith('family-') && r.id !== 'canonical-verdict-marker' &&
    // in the dry form only the plan/registry contract is certified: a source face that is not
    // shipped (a repo-unpacked artifact has no tests/ tree, no git HEAD, no census gate) is
    // named but not scored. Every real mode keeps every one of those rows hard.
    !(opts.dryRun && !DRY_RUN_CONTRACT.has(r.id)))
  // live source binding is not optional: an unbound or falsely claimed live run never exits 0,
  // even in --dry-run form (the dry form only certifies the plan/registry contract)
  // candidate-binding ruling: live mode is unbound when the CANDIDATE triple is incomplete — a
  // moving git HEAD never makes a run unbound, and never rescues one.
  const liveUnbound = opts.mode === 'live' && (!extra.binding?.artifactSha || !extra.binding?.candidateCommit || !extra.binding?.manifestSha || !extra.binding?.dshVersion)
  const claimIds = new Set(['source-artifact-sha-matches-claim', 'source-candidate-commit-matches-claim', 'source-manifest-sha-matches-claim'])
  const claimMismatch = rows.some((r) => claimIds.has(r.id) && !r.ok && (r.detail ?? '').startsWith('CLAIM MISMATCH'))
  if (hard.length > 0 || liveUnbound || claimMismatch) return 1
  if (!opts.dryRun && !opts.skipSubRun && reds.length > 0) return 2
  return 0
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  process.exitCode = run({ argv: process.argv.slice(2) })
}
