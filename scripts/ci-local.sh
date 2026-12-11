#!/usr/bin/env bash
# scripts/ci-local.sh — local twin of .github/workflows/ci.yml (plan T22).
# Runs the exact same green-set gate chain, in the same order, and exits
# non-zero at the FIRST failing stage — no exceptions, all eight gates (the
# known-red waiver on gate 3 is RETIRED, owner ruling 2026-12-10, T12b-F8: the
# red set emptied itself — G-B1 fixed plugin-side at F2, G-B2 retired WITH its
# scenario and its hook at F7, G-B3 re-drawn green onto rc.2's real absent-tool
# face, G-B4 green at F7 with the honest fixture lane). Gate 3 is therefore back
# to ordinary first-failure semantics, identical to gates 1-2 and 4-8: the
# driver's own non-zero exit stops the chain HERE. What still runs right after
# it is the gate 3 VERIFICATION step — no longer the surviving half of a
# waiver, now an independent machine check of the FULL-GREEN contract: it parses
# the tee'd driver verdict and asserts 47 PASS / 0 RED / 47 with skipped 0 and an
# EMPTY red set (the G-family roster constant is kept as an EMPTY array, a
# retired name-list held as a drift pin — re-populating it takes an owner
# ruling, never a code edit). The check keeps the teeth it earned: an
# unparsable verdict tail (a truncated log) exits 2, a sealed sandbox-vanished
# skip is named and never counts as green, and the tally must agree with the
# FAIL rows. No `|| true` anywhere in this file.
#
# The workflow installs deps (`pnpm install --frozen-lockfile`) and the dsh
# binary (exact-pinned per D7) as setup steps before the chain; locally your
# node_modules and dsh install are assumed ready, so this script starts at
# gate 1. Keep the chain below byte-equivalent to the workflow's gate steps.
#
# Usage: scripts/ci-local.sh
# Exit:  0 = all gates green; N = the failing gate's own exit code.
#
# Gate chain (8 gates, byte-equivalent to the workflow's gate steps):
#   1. pnpm typecheck              2. pnpm vitest run (unit)
#   3. pnpm test:e2e (mock-LLM)    4. doctor-lite    5. license compliance
#   6. concerto static (AC-6/P-19 hardening of the shipped preset+plugin)
#   7. docs consistency (version tokens / matrix render / installer pin)
#   8. session-free proofs (T12 toolFilter / T13 maxDepth / T15 dual-route
#      logging / P3-T19 guardrail deny path + R-9 / P3-T19 C+E mode mechanisms
#      / N6 bump-dsh --self-test / P4-T16 command registry + handler-throw settle)
#      — added 2026-09-10 because these were manual-only and rotted; the
#      P3-T19 pair added 2026-09-20 (plan §4.7 门 8); the D7 two-token pin's
#      hermetic self-test added 2026-09-28 (PR #9 round 2, N6);
#      see docs/mvp-pitfalls.md §7 P-20.7

set -uo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

STAGE=0

run_gate() {
  local name="$1"
  shift
  STAGE=$((STAGE + 1))
  echo ""
  echo "=============================================================="
  echo "ci-local: gate ${STAGE}/8 — ${name}"
  echo "ci-local: \$ $*"
  echo "=============================================================="
  "$@"
  local rc=$?
  if [[ "$rc" != "0" ]]; then
    echo ""
    echo "ci-local: FAIL at gate ${STAGE}/8 (${name}) — exit ${rc}" >&2
    exit "$rc"
  fi
  echo "ci-local: gate ${STAGE}/8 (${name}) — PASS"
}

run_gate "typecheck"          pnpm typecheck
run_gate "unit tests"         pnpm vitest run
# Gate 3 ACTIVATION face (T12b-B1c DP-3: activation is the driver's OWN default
# now — the shape env knobs are gone, mirrors the workflow step).
# WAIVER RETIRED (owner ruling 2026-12-10, T12b-F8): the known-red waiver roster
# that used to sit on this gate is gone, so gate 3 runs through the SAME
# run_gate as every other gate — first-failure semantics restored, the driver's
# own non-zero exit stops the chain HERE, with the driver's own exit code.
# The tee log stays: not to excuse anything, but because the verification step
# right below re-reads the driver's own machine-readable verdict and asserts
# FULL GREEN (47 PASS / 0 RED / 47, skipped 0) — a driver that exits 0 on a log
# that disagrees is caught THERE, and a truncated log exits 2 there.
# REDIRECT, not pipe — load-bearing: the driver flushes its ~450KB verdict and
# then calls process.exit() (drive.mjs:34375); a pipe write is async and can be
# truncated at exit (observed ACT-D5 first run: log ended mid-verdict, no
# scenarioCounts), a regular-file write is synchronous and complete. The log is
# echoed back with cat so the console still shows everything, and `|| rc=`
# carries the driver's real exit code past the shell — run_gate then fails the
# chain on it, which is exactly what a retired waiver means.
# T12b-B1c (DP-3): activation is now the driver's OWN default face (legacy is
# deleted), so the shape env knobs are gone from this command — the driver reads
# one shape it cannot drift, and one fewer knob cannot disagree with the gate.
OMO_GATE3_LOG="$(mktemp "${TMPDIR:-/tmp}/ci-local-gate3.XXXXXX.log")"
gate3_drive() {
  echo "ci-local: \$ pnpm test:e2e > ${OMO_GATE3_LOG} 2>&1; cat ${OMO_GATE3_LOG}"
  local rc=0
  pnpm test:e2e > "$OMO_GATE3_LOG" 2>&1 || rc=$?
  cat "$OMO_GATE3_LOG"
  return "$rc"
}
run_gate "mock-LLM e2e (activation face — FULL GREEN required)" gate3_drive
# Gate 3 verification — the machine check of the FULL-GREEN contract (it is no
# longer the surviving half of a waiver; there is no waiver). Preflight first
# (cheap): the judgement block must be the SAME text in this file and in the
# workflow; then the tee'd verdict is parsed and asserted. Both files carry the
# block between the two anchored markers below.
echo "ci-local: gate ${STAGE}/8 verification — 47/47 FULL GREEN with an EMPTY red set"
OMO_G3_DIFF_SED='/^[[:space:]]*#[[:space:]]*: OMO-G3-VERIFY-BEGIN/,/^[[:space:]]*#[[:space:]]*: OMO-G3-VERIFY-END/p'
if ! diff -u \
     <(sed -n "$OMO_G3_DIFF_SED" .github/workflows/ci.yml | sed 's/^[[:space:]]*//') \
     <(sed -n "$OMO_G3_DIFF_SED" scripts/ci-local.sh | sed 's/^[[:space:]]*//') \
   > "${TMPDIR:-/tmp}/omo-g3-verify-drift.$$.diff" 2>&1; then
  echo "ci-local: FAIL — the gate 3 verification block has drifted between .github/workflows/ci.yml and scripts/ci-local.sh; the two are supposed to carry ONE judgement:" >&2
  cat "${TMPDIR:-/tmp}/omo-g3-verify-drift.$$.diff" >&2
  exit 2
fi
rm -f "${TMPDIR:-/tmp}/omo-g3-verify-drift.$$.diff"
#: OMO-G3-VERIFY-BEGIN — the judgement itself. Keep this block
#: D-accounting (T12b-F8 waiver retirement, owner ruling 2026-12-10): N=47 scenarios (48 minus D=1 — `empty-task-response-detector`'s e2e face retired WITH the hook, ARB-4 R2-三.2a/C4.1); pass=47, red=0, skipped=0 — FULL GREEN, no exceptions. The G-family roster is RETIRED, not transferred: G-B1 fixed plugin-side (ARB-4 C1), G-B2 retired WITH its scenario and its hook at F7, G-B3 re-drawn green onto rc.2's real absent-tool face (R2-三.2c), G-B4 green at F7 with the honest fixture lane. The roster below is therefore an EMPTY array kept as a drift pin — any red fails here, and re-populating it takes an owner ruling, never a code edit.
OMO_G_FAMILY_ROSTER='[]'
node --input-type=module -e '
  import { readFileSync } from "node:fs"
  const [logPath, rosterJson] = process.argv.slice(1)
  const roster = JSON.parse(rosterJson)
  let verdict = null
  for (const line of readFileSync(logPath, "utf8").split("\n")) {
    if (!line.includes(String.raw`"scenarioCounts"`)) continue
    try { verdict = JSON.parse(line) } catch {}
  }
  const problems = []
  if (verdict === null || !Array.isArray(verdict.scenarios) || typeof verdict.scenarioCounts !== "object" || verdict.scenarioCounts === null) {
    console.error(`gate3-verify: FAIL — no parsable drive verdict JSON carrying scenarioCounts in ${logPath}; a verdict nobody can parse is a RED gate, never a green one`)
    process.exit(2)
  }
  const sealedSkip = (s) => s.result === "SKIP" && s.skipReason === "sandbox-vanished"
    && typeof s.bonus?.sandboxVanishedMidScenario === "string"
  const reds = verdict.scenarios.filter((s) => s.result !== "PASS" && !sealedSkip(s)).map((s) => s.name)
  const c = verdict.scenarioCounts
  if (c.total !== 47) problems.push(`scenarioCounts.total=${c.total}, want 47 — the F7 scenario retirement moved the denominator; a fourth shape here is drift`)
  if (c.pass !== 47) problems.push(`scenarioCounts.pass=${c.pass}, want 47 — gate 3 requires FULL GREEN since the waiver retired (owner ruling 2026-12-10)`)
  if (c.red !== 0) problems.push(`scenarioCounts.red=${c.red}, want 0 — the roster is retired and EMPTY; any red at all is a hard RED`)
  if (c.skipped !== 0) problems.push(`scenarioCounts.skipped=${c.skipped}, want 0 — a skipped scenario never reached a verdict and is not a pass`)
  if (new Set(reds).size !== reds.length) problems.push(`duplicate scenario names among the reds: ${reds.join(", ")}`)
  if (reds.length !== verdict.scenarios.filter((s) => s.result === "FAIL").length) problems.push("the driver counted a red that is not a FAIL row — the tally and the rows disagree")
  const extras = reds.filter((n) => !roster.includes(n))
  const missing = roster.filter((n) => !reds.includes(n))
  if (extras.length > 0) problems.push(`red scenario(s) against a RETIRED and EMPTY roster — every red is hard RED: ${extras.join(", ")}`)
  if (missing.length > 0) problems.push(`roster entries that did NOT report red — the retired roster is an EMPTY array, so a name living there is itself drift (owner ruling territory, never a code edit): ${missing.join(", ")}`)
  if (verdict.result !== "PASS") problems.push(`the driver verdict itself reads ${verdict.result} while the gate 3 contract is FULL GREEN — one of the two moved`)
  if (problems.length > 0) {
    console.error(`gate3-verify: FAIL — gate 3 is not FULL GREEN (${reds.length} red reported: ${reds.join(", ")})`)
    for (const p of problems) console.error(`gate3-verify:   · ${p}`)
    process.exit(1)
  }
  console.log(`gate3-verify: PASS — ${c.pass} PASS / ${c.red} RED / ${c.total} total, skipped ${c.skipped}, red set EMPTY and equal to the retired (empty) roster — FULL GREEN, no exceptions`)
' "${OMO_GATE3_LOG:?gate3-verify needs the tee log written by the gate 3 step}" "$OMO_G_FAMILY_ROSTER"
#: OMO-G3-VERIFY-END
OMO_G3_VERIFY_RC=$?
if [[ "$OMO_G3_VERIFY_RC" != "0" ]]; then
  echo ""
  echo "ci-local: FAIL at gate ${STAGE}/8 verification (full-green check) — exit ${OMO_G3_VERIFY_RC}" >&2
  echo "ci-local: the gate 3 tee log is kept for forensics at ${OMO_GATE3_LOG}" >&2
  exit "$OMO_G3_VERIFY_RC"
fi
rm -f "$OMO_GATE3_LOG"
echo "ci-local: gate ${STAGE}/8 (mock-LLM e2e + full-green verification) — PASS"
run_gate "doctor-lite"        node scripts/doctor-lite.mjs --json
run_gate "license compliance" scripts/verify-licenses.sh
run_gate "concerto static"    node scripts/verify-concerto-static.mjs
run_gate "docs consistency"   node scripts/check-docs-consistency.mjs
# Gate 8 input, mirroring the workflow's 'resolve rc.2 install tree' step: the
# tree is RESOLVED through the same entry point run-proofs.sh:77-79 uses —
# doctor-lite's resolveDshNodeModules() (walks up from the `dsh` binary on
# PATH, read-only) — never hardcoded to any machine's layout; here that lands
# on the global install tree. Loud exit 2 when unresolvable, never a guessed
# /tmp path (BUMP-R2 F-1).
OMO_RC2_NODE_MODULES="$(node --input-type=module -e "
  import('./scripts/doctor-lite.mjs').then((m) => m.resolveDshNodeModules()).then((nm) => process.stdout.write(nm ?? ''))
" 2>/dev/null)"
if [[ -z "$OMO_RC2_NODE_MODULES" ]]; then
  echo "ci-local: FAIL — cannot resolve the installed dsh's node_modules from the dsh binary" >&2
  exit 2
fi
# T12b-B1c (DP-3): run-proofs is single-form child-preset by default, so only
# the activation-tree locator (OMO_RC2_NODE_MODULES) is passed — it is NOT a
# shape switch, it is the resolved rc.2 install tree the migrated legs mount.
run_gate "session-free proofs" env OMO_RC2_NODE_MODULES="$OMO_RC2_NODE_MODULES" scripts/run-proofs.sh

echo ""
# "all 8 gates green" is TRUE again, and says so: the gate 3 known-red waiver
# was RETIRED by owner ruling 2026-12-10 (T12b-F8). BUMP-R2 delta review R-1
# asked this line not to claim eight greens while gate 3 sat red by design —
# that condition no longer exists, so the honest closing line is the plain one.
echo "ci-local: DONE — all 8 gates green (same chain as .github/workflows/ci.yml)"
exit 0
