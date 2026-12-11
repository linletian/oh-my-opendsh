#!/usr/bin/env bash
# scripts/ci-local.sh — local twin of .github/workflows/ci.yml (plan T22).
# Runs the exact same green-set gate chain, in the same order, and exits
# non-zero at the FIRST failing stage — with ONE registered exception, mirrored
# from the workflow (owner ruling 2026-12-08), and it is deliberately NOT a
# `|| true`: gate 3 (mock-LLM e2e) runs under the known-red waiver roster of
# record, so its own non-zero exit does not stop the chain here (the local
# twin of `continue-on-error`, whose only meaning is 'this step does not fail
# the job') and gates 4-8 still run. What DOES guard the red set is the gate 3
# VERIFICATION step right after it: it parses the tee'd driver verdict and
# asserts 46 PASS / 1 RED / 47 with the red set EQUAL to the one-name G-family
# roster (T12b-F7 sync: G-B1's two legs retired green at F2; G-B2's scenario
# retired WITH its hook at F7 — deletion, not a quiet green; G-B3 re-drawn green
# onto rc.2's real absent-tool face; the ledger batch owns the plans/ prose).
# Any 4th red, any roster drift,
# any skip, any other tally exits non-zero THERE and stops the chain. A
# continue-on-error whose verdict nobody reads would be a silent skip; this
# verdict is parsed and asserted, so the waiver stays auditable. Gates 1-2 and
# 4-8 keep first-failure semantics. No `|| true` anywhere in this file.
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
# now — the shape env knobs are gone, mirrors the workflow step). KNOWN-RED
# WAIVER ROSTER, not an effective exemption (owner ruling
# 2026-12-08, narrowed by the F2/F7 syncs): the driver is expected 46/47, so ITS OWN non-zero exit does not
# stop the chain here — that is the local twin of the workflow step's
# continue-on-error, whose only meaning is 'this step does not fail the job'.
# The step is not swallowed either: the exit code is printed, the full output
# is tee'd to a log, and the verification right below parses that log and IS
# the gatekeeper — a 2nd red, a roster drift, a skip or any other tally exits
# non-zero THERE and stops the chain before gate 4. Bump tool side is DONE;
# the waiver stands until upstream lands the fixes (ledger b2fix-d:76-80).
STAGE=$((STAGE + 1))
OMO_GATE3_LOG="$(mktemp "${TMPDIR:-/tmp}/ci-local-gate3.XXXXXX.log")"
echo ""
echo "=============================================================="
echo "ci-local: gate ${STAGE}/8 — mock-LLM e2e (known-red waiver roster, machine-checked next)"
echo "ci-local: \$ pnpm test:e2e > ${OMO_GATE3_LOG} 2>&1; cat ${OMO_GATE3_LOG}"
echo "=============================================================="
# REDIRECT, not pipe — load-bearing: the driver flushes its ~450KB verdict and
# then calls process.exit() (drive.mjs:34375); a pipe write is async and can be
# truncated at exit (observed ACT-D5 first run: log ended mid-verdict, no
# scenarioCounts), a regular-file write is synchronous and complete. The log is
# echoed back with cat so the console still shows everything, and `|| rc=`
# carries the driver's real exit code past the shell.
# T12b-B1c (DP-3): activation is now the driver's OWN default face (legacy is
# deleted), so the shape env knobs are gone from this command — the driver reads
# one shape it cannot drift, and one fewer knob cannot disagree with the roster.
OMO_GATE3_RC=0
pnpm test:e2e > "$OMO_GATE3_LOG" 2>&1 || OMO_GATE3_RC=$?
cat "$OMO_GATE3_LOG"
if [[ "$OMO_GATE3_RC" != "0" ]]; then
  echo "ci-local: gate ${STAGE}/8 (mock-LLM e2e) exited ${OMO_GATE3_RC} — under the registered waiver the chain continues; the verification below decides whether this is still the EXACT shape that was waived" >&2
else
  echo "ci-local: gate ${STAGE}/8 (mock-LLM e2e) exited 0 — 47/47 green against a live 1-name waiver roster is itself a drift, and the verification below fails on it" >&2
fi
# Gate 3 verification — the half of the waiver that is NOT waived. Preflight
# first (cheap): the judgement block must be the SAME text in this file and in
# the workflow; then the tee'd verdict is parsed and asserted. Both files carry
# the block between the two anchored markers below.
echo "ci-local: gate ${STAGE}/8 verification — 46/47 with the red set EXACTLY the G-family roster"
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
#: D-accounting (T12b-F7 sync): registered scenarios DELETED by name = D=1 (`empty-task-response-detector`'s e2e face retired WITH the hook, ARB-4 R2-三.2a/C4.1) — N=48-D=47; G-B3 RE-DRAWN green (rc.2 never admits `web_search` without a credential — the scenario now asserts tool-absent + UNKNOWN_TOOL, R2-三.2c, so its waiver leg leaves the roster); G-B4 stays on the roster RE-DRAWN-pending: its raw-arguments premise died when BOTH adapters began rejecting malformed arguments before dispatch (pi-ai stream.ts / deepseek lib:1983-1991), and the honest real-fixture lane (an MCP/fixture tool returning JSON error text) needs fixture files outside this batch's write set — keep red, do not fake green (p65t12b/f7). red=1 (the ONE G-family name below), pass=N-1=46, skipped=0; the waiver retires only by owner ruling.
OMO_G_FAMILY_ROSTER='["json-error-recovery-pi-ai-lane"]'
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
    console.error(`gate3-verify: FAIL — no parsable drive verdict JSON carrying scenarioCounts in ${logPath}; an unauditable waiver is a RED waiver, not a green one`)
    process.exit(2)
  }
  const sealedSkip = (s) => s.result === "SKIP" && s.skipReason === "sandbox-vanished"
    && typeof s.bonus?.sandboxVanishedMidScenario === "string"
  const reds = verdict.scenarios.filter((s) => s.result !== "PASS" && !sealedSkip(s)).map((s) => s.name)
  const c = verdict.scenarioCounts
  if (c.total !== 47) problems.push(`scenarioCounts.total=${c.total}, want 47 — the F7 scenario retirement moved the denominator; a fourth shape here is drift`)
  if (c.pass !== 46) problems.push(`scenarioCounts.pass=${c.pass}, want 46 — the waiver covers exactly one tally`)
  if (c.red !== 1) problems.push(`scenarioCounts.red=${c.red}, want 1 — the waiver covers exactly one red`)
  if (c.skipped !== 0) problems.push(`scenarioCounts.skipped=${c.skipped}, want 0 — a skipped scenario never reached a verdict and is not on the roster`)
  if (new Set(reds).size !== reds.length) problems.push(`duplicate scenario names among the reds: ${reds.join(", ")}`)
  if (reds.length !== verdict.scenarios.filter((s) => s.result === "FAIL").length) problems.push("the driver counted a red that is not a FAIL row — the tally and the rows disagree")
  const extras = reds.filter((n) => !roster.includes(n))
  const missing = roster.filter((n) => !reds.includes(n))
  if (extras.length > 0) problems.push(`red scenario(s) OUTSIDE the registered G-family roster (a 2nd red is hard RED): ${extras.join(", ")}`)
  if (missing.length > 0) problems.push(`registered G-family red(s) that did NOT report red — only upstream retiring them (ledger) moves this roster, never a quiet green: ${missing.join(", ")}`)
  if (verdict.result !== "FAIL") problems.push(`the driver verdict itself reads ${verdict.result} while 1 scenario is registered red — one of the two moved`)
  if (problems.length > 0) {
    console.error(`gate3-verify: FAIL — the gate 3 known-red waiver is not holding its exact shape (${reds.length} red reported: ${reds.join(", ")})`)
    for (const p of problems) console.error(`gate3-verify:   · ${p}`)
    process.exit(1)
  }
  console.log(`gate3-verify: PASS — ${c.pass} PASS / ${c.red} RED / ${c.total} total, skipped ${c.skipped}, red set EQUAL to the 1-name G-family waiver roster (order-insensitive set equality): ${reds.join(", ")}`)
' "${OMO_GATE3_LOG:?gate3-verify needs the tee log written by the gate 3 step}" "$OMO_G_FAMILY_ROSTER"
#: OMO-G3-VERIFY-END
OMO_G3_VERIFY_RC=$?
if [[ "$OMO_G3_VERIFY_RC" != "0" ]]; then
  echo ""
  echo "ci-local: FAIL at gate ${STAGE}/8 verification (known-red roster) — exit ${OMO_G3_VERIFY_RC}" >&2
  echo "ci-local: the gate 3 tee log is kept for forensics at ${OMO_GATE3_LOG}" >&2
  exit "$OMO_G3_VERIFY_RC"
fi
rm -f "$OMO_GATE3_LOG"
echo "ci-local: gate ${STAGE}/8 (mock-LLM e2e + known-red roster verification) — PASS"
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
# NOT "all 8 gates green" — gate 3 is red by design under a registered waiver
# and an honest closing line says so (BUMP-R2 delta review R-1).
echo "ci-local: DONE — 8 gates run; gate 3 sits under the registered G-family known-red waiver (46/47 machine-checked against the 1-name roster), gates 1-2 and 4-8 green (same chain as .github/workflows/ci.yml)"
exit 0
