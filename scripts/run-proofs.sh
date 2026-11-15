#!/usr/bin/env bash
# scripts/run-proofs.sh — run every session-free PROOF against the INSTALLED
# dsh, as one command, so they stop rotting.
#
# WHY THIS EXISTS (2026-09-10): the three prove-*.mjs scripts and
# concerto-mode-probe.sh were manual-only — named in the PRD's rc-bump chain,
# run by no chain — so nothing failed when they went stale. Two had already
# rotted silently: concerto-mode-probe.sh asserted `deny: [write, edit]` for
# six days after the F1 hardening changed the deny list to
# `[write, edit, explore]` (2026-09-04, 6203432), and prove-route-logging.mjs had three
# separate 0.1.5-rc.1 breaks. docs/mvp-pitfalls.md §7 P-20.7.
#
# P3-T19 added TWO proofs (stages 4 and 5) for the Phase 3 behaviour-guardrail
# layer — the plan §4.7 门 8 extension:
#   * prove-guardrail-deny-path.mjs — the B-mode DENY decision is effective at
#     session level (the prometheus row's own toolFilter through the real
#     applyChildComposition → tools.restrict child path, then the listener's
#     denial through the real pre-execute waterfall + deny materialization),
#     plus R-9: a throwing listener fails THAT call (pre-execute → isError
#     final-result, post-execute bypassed; post-execute → lossy isError) while
#     later calls keep succeeding, and the real guard fails OPEN on its own
#     identity-read throw;
#   * prove-guardrail-modes.mjs — the two remaining listener patterns: C mode
#     (`tools/post-execute` advisory ferried as additionalContexts, with a
#     non-trigger control) and E mode (`agent/turn-stopping` → the real
#     agentEvents dispatch → `agent.steer` continuation, with all-complete /
#     absent-projection / active-armed-goal controls).
#
# Zero LLM cost, no network, no boot: each proof builds its own cordis stack
# (or drives one real child-composition path) in-process and asserts on it.
# Total budget well under a minute.
#
# N6 (PR #9 round 2) added a SIXTH stage: `scripts/bump-dsh.sh --self-test` —
# the hermetic contract of the D7 TWO-token pin (safe-point cutoff math, the
# compute-before-write atomicity of the bump, the lockfile family assertion, the
# millisecond fallback). It was reachable only by hand, which is how a contract
# rots; it needs no dsh and no network. The script's `--online` half (a REAL
# `npm install --package-lock-only` verification) stays a manual opt-in — the
# ci-local chain is hermetic by design.
#
# Usage: scripts/run-proofs.sh
# Exit:  0 = all proofs PASS; non-zero = the first failing proof's exit code.

set -uo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

# The proof registry. The count is DERIVED from these parallel arrays
# (`${#PROOF_NAMES[@]}`), never hand-written: the stage banner, the failure line
# and the closing summary all read the same length, so adding a proof cannot
# leave the "/3" of a previous era behind, and forgetting to bump a literal
# cannot print "6/5" (the P3-T19 Kimi round-1 NIT-1). PROOF_COMMANDS is filled in
# below, once $NM and $RENDERED exist (bash expands the words at assignment
# time); two parallel arrays rather than one "name<TAB>command" array because
# each command is a multi-word argv.
PROOF_NAMES=(
  "T12 toolFilter enforced"
  "T13 maxDepth cap enforced"
  "T15 dual-route logging"
  "P3-T19 guardrail deny path + R-9 throw semantics"
  "P3-T19 guardrail C/E mode mechanisms"
  "bump-dsh --self-test (D7 two-token pin: safe-point cutoff + write atomicity)"
  "P4-T16 command registry in a real composition + handler-throw settle shape"
  "P5-T14 team runtime: vendored team-core host-Node loadability + manifest integrity + resume zero-shape + row Config"
)

if ! command -v dsh >/dev/null 2>&1; then
  echo "run-proofs: FAIL — dsh not on PATH (the proofs mount the INSTALLED dsh's own plugins)" >&2
  exit 2
fi

# The installed dsh's node_modules: every proof imports the RUNTIME's real
# plugins from here rather than a bundled copy, so the proof tests the dsh this
# repo is pinned to. doctor-lite owns that resolution (it already needed it for
# its own schema check) — reuse it instead of restating the walk.
NM="$(node --input-type=module -e "
  import('./scripts/doctor-lite.mjs').then((m) => m.resolveDshNodeModules()).then((nm) => process.stdout.write(nm ?? ''))
" 2>/dev/null)"
if [[ -z "$NM" ]]; then
  echo "run-proofs: FAIL — cannot resolve the installed dsh's node_modules from the dsh binary" >&2
  exit 2
fi
echo "run-proofs: dsh $(dsh --version) · node_modules $NM"

# The two row-level proofs read the RENDERED composition (the T11 sentinels
# resolved), not the raw template — the sentinel scalars are not the config a
# mount validates. Render with the plugin's OWN syncConcertoPreset so this
# shares the single source of truth the plugin uses at apply() time.
RENDERED="$(mktemp -d /tmp/omo-run-proofs.XXXXXX)"
trap 'rm -rf "$RENDERED"' EXIT
# T4-B1b: EXPLICIT shape for the render (default 'legacy' = the 0.2.0 bytes,
# zero behaviour change). OMO_RUNTIME_SHAPE=child-preset selects the new form.
# Unrecognized values are rejected LOUD (exit 2) — never a silent fallback.
SHAPE="${OMO_RUNTIME_SHAPE:-legacy}"
case "$SHAPE" in
  legacy|child-preset) ;;
  *) echo "run-proofs: FAIL — invalid OMO_RUNTIME_SHAPE='$SHAPE' (want legacy|child-preset)" >&2; exit 2 ;;
esac
node --experimental-strip-types -e "
  import('./patches/omo-dsh/omo-agents/src/concerto-preset.ts')
    .then((m) => { m.syncConcertoPreset(process.argv[1], undefined, undefined, {}, { shape: process.argv[2] }) })
" "$RENDERED" "$SHAPE" || { echo "run-proofs: FAIL — could not render the concerto template" >&2; exit 2; }

# T4-B1b (tester D-1): the render above must ACT on the shape, never swallow
# it. syncConcertoPreset is FIVE-parameter — (targetDir, templateDir,
# personaPrompt, inputs: ConcertoRenderInputs, opts: ConcertoRenderOptions),
# concerto-preset.ts:689-695 — and `shape` lives ONLY on the 5th (opts). A
# `{shape}` in the 4th slot lands in `inputs`, which has no shape key, so the
# request was dropped silently and every row proof read legacy bytes behind a
# green banner. This gate reads the RENDERED bytes, so the shape is verified
# where it is claimed: opt-in child-preset must show 10 `agentPreset` rows and
# ZERO banned trio rows; legacy must keep the trio and no agentPreset. Any
# mismatch is rc=2, not a silent fallback.
if [[ "$SHAPE" == "child-preset" ]]; then
  AGENT_PRESET_ROWS="$(grep -Ec '^[[:space:]]*agentPreset:' "$RENDERED/agent.cordis.yml" || true)"
  BANNED_ROWS="$(grep -Ec '^[[:space:]]*(persona|toolFilter|backgroundMode):' "$RENDERED/agent.cordis.yml" || true)"
  if [[ "$AGENT_PRESET_ROWS" != "10" || "$BANNED_ROWS" != "0" ]]; then
    echo "run-proofs: FAIL — OMO_RUNTIME_SHAPE=child-preset did not render the new form (agentPreset rows=$AGENT_PRESET_ROWS want 10; banned trio rows=$BANNED_ROWS want 0)" >&2
    exit 2
  fi
  echo "run-proofs: child-preset render verified — agentPreset rows=$AGENT_PRESET_ROWS banned trio rows=$BANNED_ROWS"
else
  AGENT_PRESET_ROWS="$(grep -Ec '^[[:space:]]*agentPreset:' "$RENDERED/agent.cordis.yml" || true)"
  BANNED_ROWS="$(grep -Ec '^[[:space:]]*(persona|toolFilter|backgroundMode):' "$RENDERED/agent.cordis.yml" || true)"
  if [[ "$AGENT_PRESET_ROWS" != "0" || "$BANNED_ROWS" == "0" ]]; then
    echo "run-proofs: FAIL — legacy render lost its 0.2.0 trio (agentPreset rows=$AGENT_PRESET_ROWS want 0; banned trio rows=$BANNED_ROWS want >0)" >&2
    exit 2
  fi
fi

# ── T9-B2: the PROOF LEGS dispatch by SHAPE (plan §4.5 / tasks T9) ──────────
# The render above is already shape-explicit. The LEGS now follow the same
# token: the four migrated proofs (T12 toolFilter / T13 maxDepth / T15 route
# logging / P3-T19 deny path) run against the tree the shape names — legacy
# against the INSTALLED dsh, child-preset against the rc.2 install tree the
# caller points at with OMO_RC2_NODE_MODULES (a read-only unpacked install;
# required when the shape is claimed, LOUD exit 2 when it is missing — never a
# silent fallback to the legacy bytes behind a child-preset banner).
# The remaining four legs (guardrail C/E mechanisms, bump-dsh pin contract,
# command registry, team runtime) are shape-neutral this round and keep running
# on the installed dsh in BOTH shapes, so the legacy chain stays 8/8 until
# T12b (plan §4.5 "两臂并存到 T12b"; tasks T9 完成判定 "门 8 在 0.2.0 与
# 0.2.2-rc.2 上都绿").
# NM_ACTIVE is the tree the migrated legs mount: the installed dsh for legacy,
# the verified rc.2 tree for child-preset (set inside the branch below).
NM_ACTIVE="$NM"
NM_RC2=""
if [[ "$SHAPE" == "child-preset" ]]; then
  NM_RC2="${OMO_RC2_NODE_MODULES:-/tmp/dsh-0.2.2-rc.2/node_modules}"
  if [[ ! -f "$NM_RC2/@deepseek-ai/dsh-subagent/lib/index.js" ]]; then
    echo "run-proofs: FAIL — shape=child-preset needs the 0.2.2-rc.2 install tree at OMO_RC2_NODE_MODULES (checked: $NM_RC2)" >&2
    exit 2
  fi
  if ! grep -q "startActivation" "$NM_RC2/@deepseek-ai/dsh-subagent/lib/index.js"; then
    echo "run-proofs: FAIL — $NM_RC2 has no startActivation; that is not a 0.2.2-rc.2 activation tree" >&2
    exit 2
  fi
  NM_ACTIVE="$NM_RC2"
  echo "run-proofs: shape=child-preset — activation legs mount $NM_RC2"
fi
# One argv per entry, in PROOF_NAMES order. Unquoted on purpose when expanded
# below: the entries are AUTHORED here (never user input) and must word-split
# into argv, which is exactly what a quoted "$cmd" would prevent. No `eval` —
# that would turn this registry into a shell-injection surface.
# The four migrated legs name their mounted tree through ONE placeholder token
# (`@NM_ROOT@`), expanded per shape below. An in-command `$NM` expansion at the
# END of a command cannot be swapped by a `${LEG/ $NM / …}` pattern (no trailing
# space to match), which is how the T15 leg once ran the legacy bytes behind a
# child-preset banner — the placeholder has no such positional dependency.
PROOF_COMMANDS=(
  "node scripts/prove-explore-toolfilter.mjs @NM_ROOT@ $RENDERED/agent.cordis.yml --expect denied"
  "node scripts/prove-explore-maxdepth.mjs @NM_ROOT@ $RENDERED/agent.cordis.yml --expect capped"
  "node scripts/prove-route-logging.mjs @NM_ROOT@"
  "node scripts/prove-guardrail-deny-path.mjs @NM_ROOT@ $RENDERED/agent.cordis.yml"
  "node scripts/prove-guardrail-modes.mjs $NM"
  "bash scripts/bump-dsh.sh --self-test"
  "node scripts/prove-command-registry.mjs $NM"
  "node scripts/prove-team-runtime.mjs"
)
TOTAL_PROOFS=${#PROOF_NAMES[@]}
if [[ "$TOTAL_PROOFS" != "${#PROOF_COMMANDS[@]}" ]]; then
  echo "run-proofs: FAIL — PROOF_NAMES (${#PROOF_NAMES[@]}) and PROOF_COMMANDS (${#PROOF_COMMANDS[@]}) disagree" >&2
  exit 2
fi

STAGE=0
# Each proof's own exit code governs the gate; the banner is cosmetic.
run_proof() {
  local name="$1"; shift
  STAGE=$((STAGE + 1))
  echo ""
  echo "--------------------------------------------------------------"
  echo "run-proofs: ${STAGE}/${TOTAL_PROOFS} — ${name}"
  echo "--------------------------------------------------------------"
  "$@"
  local rc=$?
  if [[ "$rc" != "0" ]]; then
    echo ""
    echo "run-proofs: FAIL at ${STAGE}/${TOTAL_PROOFS} (${name}) — exit ${rc}" >&2
    exit "$rc"
  fi
}

# The proof bodies, in registry order. The WHY of each proof lives here:
#   * T12 + F1: the child-composition path (applyChildComposition →
#     tools.restrict) must exclude write/edit/the delegation tool from the child's
#     model-facing list.
#   * T13: the real delegation start path must ADMIT a depth-1 parent's call (the
#     corrected atlas(1) → worker(2) path under target-row maxDepth 2,
#     D-2026-09-13-01) and reject a depth-2 parent's further attempt on BOTH the
#     foreground and continuable starts, with the tool still visible at the cap.
#   * T15 / AC-5: the session JSONL must record BOTH agents' resolved routes.
#   * P3-T19 / R-9: the Phase 3 B-mode guardrail's DENY is effective at session
#     level (row toolFilter via the real child-composition path, then the
#     listener's denial through the real pre-execute waterfall), and a throwing
#     listener fails only THAT call while the pipeline keeps working.
#   * P3-T19: the C-mode advisory (additionalContexts) and E-mode steer surfaces of
#     the guardrail layer, each with its non-trigger controls.
# N6 (PR #9 round 2): the D7 two-token pin's own contract had no gate — the
# bumped script's --self-test was reachable only by hand, which is exactly how
# the proof set above rotted before. It is hermetic (no network, no repo writes)
# and fast, so it belongs in this zero-cost chain. `--online` (the real
# resolution smoke) is NOT run here: ci-local gates stay hermetic.
#
# P5-T14: the team runtime joins the chain as the eighth proof. The T8b wall
# ruling (fork (B), FORK.md §3.3) decided the team state machine runs on the
# BYTE-FROZEN vendored team-core subset loaded by host Node through the `.ts`
# shim — and until this proof, NO gate executed those vendored bytes: unit
# tests and e2e reach them through package specifiers and the installed copy,
# so a drift back to bun-only extensionless imports, or a subset crossing (a
# carved-out file creeping back), would ride green through every other gate.
# The proof imports the vendor copy BY PATH, runs resumeAllTeams over a tmpdir
# teams face (terminal zero-report pinned field by field), re-checks manifest
# integrity in-process, and pins the gate-4 row Config's default/knob/refusal.
# Hermetic: no network, no boot, no repo writes (tmpdir only).
#
# P4-T16: the invocation list is now DERIVED from the two parallel arrays, one
# `run_proof` line per INDEX. It used to be six hand-written
# `run_proof "${PROOF_NAMES[N]}" ${PROOF_COMMANDS[N]}` lines — a THIRD copy of the
# roster, which the count guard above cannot see: adding a seventh entry to both
# arrays left six invocations, and the `STAGE != TOTAL_PROOFS` check at the bottom
# was the only thing that noticed. That guard is load-bearing and stays; deriving
# the loop means the failure cannot be reached in the first place.
for ((i = 0; i < TOTAL_PROOFS; i++)); do
  LEG="${PROOF_COMMANDS[$i]}"
  # Expand the placeholder to the tree THIS shape names; nothing else changes.
  LEG="${LEG//@NM_ROOT@/$NM_ACTIVE}"
  if [[ "$LEG" == *"@NM_ROOT@"* ]]; then
    echo "run-proofs: FAIL — leg $((i + 1)) still carries an unexpanded @NM_ROOT@ placeholder" >&2
    exit 2
  fi
  # shellcheck disable=SC2086  # authored argv, word-split intended (see above)
  run_proof "${PROOF_NAMES[$i]}" $LEG
done

if [[ "$STAGE" != "$TOTAL_PROOFS" ]]; then
  echo "run-proofs: FAIL — ran ${STAGE} proofs but the registry declares ${TOTAL_PROOFS}" >&2
  exit 2
fi

echo ""
# The roster is derived from PROOF_NAMES too, so this line cannot list a proof the
# registry does not have (or miss one it does) — the same anti-drift rule as the count.
PROOF_ROSTER="$(printf '%s · ' "${PROOF_NAMES[@]}")"
echo "run-proofs: PASS — ${TOTAL_PROOFS}/${TOTAL_PROOFS} (${PROOF_ROSTER% · }) on dsh $(dsh --version)"
