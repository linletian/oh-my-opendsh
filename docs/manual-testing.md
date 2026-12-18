# Manual Testing Guide — Complete Concerto Product

> **Primary document (English).** 中文：[手工测试验证指南](./manual-testing_zh-CN.md).
>
> This guide tests the artifact-only, complete product. Use it with [User Guide & FAQ](./user-guide.md) and [Installing the Complete Concerto Product](./install-concerto.md). It is a procedure, not a claim that a final candidate, fresh canonical L2, macOS acceptance, or a Phase 7 Release already exists. Phase 7 remains open until T17.

## 1. Identify the product under test

A valid candidate installs:

- `concerto` plus ten internal child presets (11 total), each with its roster route and tool restriction;
- four project plugins: `omo-agents`, `omo-hooks`, `omo-commands`, and `omo-team`;
- 14 ported hooks, six command faces (five built-in commands plus the `/ulw-plan` skill gesture), and 19 vendored skills;
- self-built Team, LSP over the DSH-bundled MCP client, pinned ast-grep provisioning, native Web search/fetch, native edit, and image-aware inspection;
- all production dependencies inside the verified artifact, including frozen third-party content and vendor links, plus the formal `acceptance/` tools.

The historical 1+1/static-preset shape is only a migration or explicitly downgraded LKG input. Never mount plugins from a checkout to make artifact acceptance pass.

For every exercise, record both the requested action and durable evidence: actual provider/model, parent/child session, tool call/result, file bytes read back, expected named refusal, and cleanup. A preset name, model summary, or boot marker alone is not behavioral proof.

## 2. Prerequisites, exact runtime, and test-only environment

Use the dependency floors and preflight probes in the [installation guide](./install-concerto.md): Node `>=24.0.0`, pnpm `>=9.0.0` (version probe only), curl `>=7.66.0`, python3 `>=3.9.0`, PyYAML `>=6.0.0`, and POSIX tools including `mktemp`, `sed`, and `cut`.

PATH must resolve to **exactly dsh `0.2.2-rc.2`**:

```bash
npm install --global @deepseek-ai/dsh@0.2.2-rc.2 \
  --before=2026-11-12T17:10:58.765Z
dsh --version
```

The cutoff belongs to this pin. A future pin change must use the deliberate bump/adaptation flow and replace version and cutoff together; never substitute `latest` or another rc/stable in an acceptance run.

Use real provider credentials/endpoints only for explicitly authorized live legs, and keep secret values out of output and evidence. Platform evidence must match the claim: Linux results do not prove macOS; Windows/WSL are excluded (D9/D33).

### Test-only controls are not production recommendations

| Variable | Permitted test meaning and boundary |
|---|---|
| `L2_SEAT_ROUTE_OVERRIDE` | Controlled L2 real-model route mapping for the nine non-protected seats. `sisyphus` and `multimodal-looker` remain protected; preserve AC-5 and image capability |
| `OMO_TEST_SEAT_ROUTE_OVERRIDE=1` | Explicit D26 gate allowing `team_create` member spawns to consume the seat env pairs during tests. Without exactly `1`, that face uses its static table. Never enable it for production |
| `OMO_TEST_MOCKROLE=1` | D27 master gate for mock-LLM lane markers; absent means production persona bytes remain unchanged |
| `OMO_TEST_MOCKROLE_MAP` | JSON map from registered role id (not preset id) to unique mock lane; consumed only with the master gate and validated before registration |
| `OMO_ALLOW_UNTESTED_DSH=1` | Capped development experiment only. It does not widen support and never admits a version above the tested ceiling |
| `OMO_T7_FAIL_AT`, `OMO_T7_FAIL_ROLLBACK` | Installer forward-failure and incomplete-rollback injection for the failure matrix only |

Do not use mock roles, route overrides, failure injection, or the untested-runtime override to “repair” a real installation. Production defaults must remain unchanged.

## 3. Select exactly one source-bound candidate

Build from a frozen commit or select an already prepared artifact. Do not build a release candidate from a dirty tracked tree:

```bash
node scripts/build-release-artifact.mjs \
  --commit <full-candidate-sha> --out .omo/dist
node scripts/build-release-artifact.mjs \
  --verify .omo/dist/<artifact>.tar.gz.manifest.json
```

The builder requires git and the same-source materialized pnpm store. It verifies and packages the shipped closure; the installer does not fetch missing dependencies later.

Record the full candidate commit, artifact SHA-256, manifest SHA-256, actual asset names, and `dsh --version`. If `.omo/dist` contains multiple tarballs, name one explicitly with `FRESH_ARTIFACT` or `--candidate-artifact`; never let recency or alphabetical order select the candidate. Bind every verdict, screenshot, log, and canonical marker to that same source set.

Naming one candidate is not enough for the acceptance drive: the drive spawns the frozen install driver, and that driver resolves the artifact from `.omo/dist` on its own and **refuses an ambiguous directory** (`AMBIGUOUS artifact: 2 tarballs`, fail-closed). So before any install or acceptance run, keep exactly one candidate — the tarball plus its manifest and release sidecar — in `.omo/dist`, and move superseded candidates to `.omo/dist-archive/`.

## 4. L0/L1 automated gates and content anchors

Run the complete local chain without paid model calls:

```bash
scripts/ci-local.sh
```

The eight gates are:

| Gate | Actual content | Evidence to inspect |
|---|---|---|
| 1 | `pnpm typecheck` | Explicit exit 0; no hidden type-error output |
| 2 | `pnpm vitest run` | Final test/file counts and zero failures; derive counts from this run |
| 3 | `pnpm test:e2e` (mock-LLM), then machine verification | Current contract is 47 PASS / 0 RED / 47 total / 0 skipped; the verdict and `gate3-verify: PASS` must agree, with an empty red set |
| 4 | `node scripts/doctor-lite.mjs --json` | Machine-readable checks all pass; no unresolved plugin/composition face |
| 5 | `scripts/verify-licenses.sh` | License/notice inventory has zero violations |
| 6 | `node scripts/verify-concerto-static.mjs` | Current static census passes; no waived or removed assertion is hidden by the summary |
| 7 | `node scripts/check-docs-consistency.mjs` | All 12 consistency checks pass, including current alias/wrapper, tested bound, CI pin, and matrix freshness of rendering |
| 8 | `scripts/run-proofs.sh` with the resolved pinned DSH tree | All registered session-free proofs pass |

Use content/symbol anchors, not historical source-line numbers. The success anchor for the whole chain is the exact closing content:

```text
ci-local: DONE — all 8 gates green (same chain as .github/workflows/ci.yml)
```

Other useful anchors are `scenarioCounts`, `gate3-verify: PASS`, and `check-docs-consistency: 12/12 PASS`. Keep raw output and explicit exit codes; a hand-copied marker without its command log is not evidence.

Run the focused documentation/render checks as well when docs change:

```bash
node scripts/check-docs-consistency.mjs
node scripts/render-compat-matrix.mjs --check
```

Then run:

```bash
scripts/release-check.sh
```

`release-check` also enforces DP-4 freshness/marker rules on the **latest tested row**, not every historical tested row. Before T15 writes the planned `.omo/evidence/p7-l2/canonical.md`, a missing or stale live-row failure is an expected release blocker and must not be bypassed.

`scripts/cold-start.sh` and `scripts/concerto-mode-probe.sh` are useful supplementary probes. Their markers do not replace artifact-isolated fresh/full acceptance.

## 5. Use real e2e scenario names as behavior references

Run the full mock suite through the package face:

```bash
pnpm test:e2e
```

For development diagnosis only, `DSH_E2E_ONLY` accepts a comma-separated subset. A focused run never substitutes for gate 3's full-suite verdict.

The authoritative registry is the `SCENARIOS` symbol in [tests/e2e/drive.mjs](../tests/e2e/drive.mjs). Use these existing names when annotating manual evidence; do not invent paraphrased scenario ids:

| Behavior | Existing scenario references |
|---|---|
| Basic answer and delegation | `hello`, `concerto-delegation-demo`, `roster-parade`, `atlas-nested-delegation` |
| Roster/tool negatives and host-global boundary | `explore-write-denied`, `explore-nested-delegation-denied`, `plan-reviewer-write-denied`, `host-global-restriction` |
| Hook delivery/recovery | `bash-read-guard-warned`, `todo-continuation-enforced`, `session-notification-log`, `background-notification-log`, `edit-error-recovery-reminder`, `json-error-recovery-reminder`, `json-error-recovery-pi-ai-lane`, `tool-output-truncated`, `directory-readme-injected`, `agent-usage-reminder-appended`, `webfetch-private-target-unprobed`, `prometheus-md-only-denied` |
| Commands, skills, and keywords | `ulw-execute-activated`, `ulw-execute-no-intent`, `ulw-execute-command-activates-atlas`, `ulw-plan-loads-prometheus-skill`, `hyperplan-team-mode-full-ring`, `stop-continuation-halts-todo`, `handoff-summary-driven`, `remove-ai-slops-driven`, `skills-catalog-visible`, `ultrawork-keyword-injected`, `keyword-negative-controls`, `hyperplan-keyword-injected`, `combo-keyword-injected`, `team-keyword-mode` |
| Team lifecycle | `team-create-and-message`, `team-nested-create-denied`, `team-shutdown-handshake`, `team-task-claim`, `team-teardown-no-orphans`, `stop-continuation-team` |
| LSP / ast-grep / Web | `lsp-definition-double-roundtrip`, `lsp-missing-server-named-failure`, `ast-grep-sg-via-bash`, `ast-grep-sg-absent-named-failure`, `web-search-fetch-roundtrip`, `web-search-credential-missing`, `web-search-endpoint-unreachable` |

These are regression references, not proof that the equivalent final live behavior passed. Live evidence must name the same behavior and show its real provider/tool/UI result.

## 6. Fresh-install matrix — mock, artifact-only

```bash
FRESH_ARTIFACT="$PWD/.omo/dist/<artifact>.tar.gz" \
FRESH_EVIDENCE_ROOT="$PWD/.omo/evidence/p7t14/fresh" \
  node scripts/fresh-install-drive.mjs
```

Review the verdict and raw logs, not only the exit code. The matrix must prove:

- installation from the named tarball in a clean HOME/DSH_HOME, outside the checkout;
- companion/manifest binding, per-file hashes, frozen dependency content, vendor links, and all four plugin exports;
- all 11 presets healthy, four plugins loaded, ten seat calls, correct per-class request tool schemas, and no repository-supplied production plugin;
- historical 1+1 migration, complete-product upgrade, idempotent reinstall, reverse-order failure recovery, arbitrary cwd, restart, literal uninstall, and LKG restoration;
- unsupported bundle combinations refused before profile writes, with the supported base+web-app composition verified;
- no orphaned test processes and no secret values in retained evidence.

The T14 **237/237** value is a dated development baseline. Rerun the final candidate; never inherit that number as a current PASS.

## 7. Full acceptance — dry-run, mock, and reanalyze

```bash
node scripts/full-acceptance-drive.mjs --dry-run

node scripts/full-acceptance-drive.mjs \
  --mode mock \
  --candidate-artifact "$PWD/.omo/dist/<artifact>.tar.gz" \
  --expect-artifact-sha <64-hex-sha256> \
  --evidence-root "$PWD/.omo/evidence/p7t14/full-mock"

node scripts/full-acceptance-drive.mjs \
  --reanalyze --reanalyze-from "$PWD/.omo/evidence/p7t14/full-mock"
```

Dry-run validates argument, registry, and runtime-face wiring only. It does not install the product, execute a mock/live scenario, or prove a Release exists. Mock must account for every registered acceptance ID with no unexplained pending/red. Reanalysis reads archived sources and cannot bind a different artifact or turn new behavior green.

The earlier **60/79** mock coverage with **19 explicitly owned placeholders** is not final full acceptance. The final candidate needs complete registered coverage and source binding.

## 8. Interactive smoke from the installed artifact

Follow the [User Guide quickstart and daily-use examples](./user-guide.md) rather than a separate improvised workflow:

1. Start the intended web profile with the same HOME/DSH_HOME/route environment used for installation.
2. Open the full authenticated URL and select `concerto`; inspect the transitional `OMO <Seat>` entries under D32 without treating visibility as health.
3. Exercise one direct answer, an `explore` read-only delegation, an `atlas` nested workflow, a `multimodal-looker` image, and a worker implementation.
4. Exercise the six command faces and representative skills, including stop/handoff behavior.
5. Run a real Team create→task→message→shutdown/delete→restart sequence; inspect recipient logs and message ids, not only send return values.
6. Run LSP definition/diagnostics, a real `sg` structural query, Web search plus public fetch, and native edit with read-back.
7. Run the artifact doctor using `acceptance/doctor-lite.mjs --cordis ... --json`, then inspect four-plugin/LSP boot lines and all 11 preset health records.

Expected denials must remain side-effect free and named. Missing provider/tool/language server/`sg` errors must be actionable. Never “fix” an artifact failure by mounting checkout code, using `fake-sg`, disabling SSRF protection, or enabling a test-only env in production.

## 9. Final live runs — only after T16 candidate freeze

T15 performs **two independent, consecutive** live runs against the same candidate commit/artifact/manifest/dsh:

```bash
node scripts/full-acceptance-drive.mjs \
  --mode live \
  --candidate-artifact "$PWD/.omo/dist/<artifact>.tar.gz" \
  --expect-artifact-sha <64-hex-sha256> \
  --evidence-root "$PWD/.omo/evidence/p7-l2/run1"
```

Repeat with an independent `run2` evidence root and fresh process/session state. Each run includes the documented quickstart, every real seat, representative hooks/commands/skills, real Team collaboration/recovery, LSP/sg/Web/edit, security negatives, browser UI, and platform-specific evidence.

Specifically verify:

- AC-5 distinct sisyphus/explore route pairs and the protected image-capable looker route;
- looker actually calls `read_image`, answers visible image content, and exposes exactly `read`/`read_image`;
- native resize quality/readability, actual request projection, image-blob retention, and real bounded same-route 429/5xx retry without cross-route fallback;
- authenticated Web selector wording/order/usability for internal presets plus `concerto`;
- Team stalled/quarantine diagnostics, MU-1 recovery, and the disclosed two-way host-clock risk; never claim exactly-once or at-least-once delivery;
- telemetry pending checks, without pre-writing results: retain the static no-added-SDK/reporting-call baseline and reproduce zero ordinary-activity external hits; exercise explicit `FEEDBACK_ONLY` feedback with both the default production collector and a user `DSH_TELEMETRY_OTLP_URL` and record actual destinations, history-prefix/context bodies and redaction; observe periodic flush and bounded shutdown continuation of authorized batches; then verify zero upload after each alternative hard disable (`DSH_TELEMETRY_MODE=DISABLED` and non-empty `DSH_TELEMETRY_DISABLED`). The default endpoint is `https://dsh-otel-collector.deepseeksvc.com/v1/logs`; ordinary chat is not continuous upload, but feedback without a user URL may send its history prefix and context there;
- real `$HOME/.dsh` before/after digests, secret scans of logs/UI/screenshots, and zero leftover test processes.

Write `.omo/evidence/p7-l2/canonical.md` only from actual passing live evidence. Any tracked product/document change after these runs returns to T16 for refreeze, rebuild, and two new lives. Linux success does not close the independent macOS leg.

### Face conventions inside a live leg

A live leg runs against a **sandboxed** `HOME`/`DSH_HOME`. Inside the session's own bash face, `$HOME` resolves to that process face rather than to the product home you exported, so a live script must use **absolute paths** — `<sandbox-home>/.omo/runtime/ast-grep/<platform>-<arch>/sg`, never `$HOME/.omo/...`. The same rule applies to availability claims: a `PATH` lookup alone never proves a tool is missing, because product-provisioned binaries live under the product runtime directory and are resolved by the provisioning hook (`session/created`) rather than by `PATH`. A "tool unavailable" finding therefore needs three witnesses: the runtime directory listing, the provisioning marker in the hook log, and one real failed invocation.

## 10. Recovery drills, evidence package, and cleanup

Test two recovery classes separately:

1. **Channel rollback:** before alias movement, a failed immutable candidate leaves aliases at LKG; after a bad alias move, restore raw/Pages to LKG and reinstall from the real entry. Never move an immutable tag or replace its assets.
2. **Upgraded-install recovery:** rerun with the exact LKG artifact/manifest or restore verified matching backups. Check `releases/current`, four links/exports, managed profile rows, user-owned lines, and a real boot. If the chosen LKG is historical 1+1, record reduced capabilities and ensure only one owner remains.

Retain the distinction between clean `rc=1` recovery and incomplete `rc=2` rollback. Preserve failure logs and named unrestored paths; never declare recovery from a pointer change alone.

For every final run retain:

- verdict JSON, canonical marker, and source binding;
- candidate commit, artifact/manifest hashes, exact dsh, and real asset names;
- install/apply output, backup/undo paths, boot logs, and doctor JSON;
- relevant session/transcript extracts and actual tool results;
- UI/platform evidence, security scans, rollback results, and cleanup counts.

Copy evidence into a dedicated directory and redact credentials, tokens, cookies, authenticated URLs, private endpoints, personal paths, proprietary code, and message bodies before sharing. `scripts/sanitize-e2e-verdict.mjs` creates one structural sample; it is not a general-purpose log sanitizer.

Cross-check the Phase 7 REL/UI/SEC rows and the [release process](./release-process.md). No historical PASS, dry-run, marker-only check, or screenshot by itself closes Phase 7. End each run by stopping only the processes it started and recording **0 leftover test processes** with the corresponding process/session evidence.
