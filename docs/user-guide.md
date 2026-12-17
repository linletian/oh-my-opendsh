# oh-my-opendsh User Guide & FAQ

> 中文对偶稿：[使用说明与 FAQ](./user-guide_zh-CN.md). This guide covers the complete **oh-my-opendsh** product, not the historical 1+1 preset.
>
> **Evidence status:** this batch checked the implementation and wrote the documents; it did not execute these commands. A “scenario” below is an existing automated regression reference, not proof that this guide has been run against the final release candidate. Every quickstart step and FAQ entry carries a basis line. All work still requiring a final-candidate or live-environment check is collected in [Pending live verification](#pending-live-verification-for-batch-3t15); none of it is claimed as PASS here.

## 1. Quickstart

### 1.1 Support boundary and prerequisites

| Item | Current requirement |
|---|---|
| Platform | **Linux x86_64 preferred**, with an existing complete-install baseline; macOS remains a support target but its corresponding final acceptance is a release blocker; Windows/WSL unsupported (D9, D33) |
| DSH | **Exactly `0.2.2-rc.2`**; no other rc, stable, `latest`, or old 0.1.x is a supported installation target |
| Node | `>=24.0.0`; the existing preflight baseline is 24.19.0 |
| pnpm | `>=9.0.0`; existing baseline 11.9.0, used only for the `pnpm --version` probe |
| Auxiliary dependencies | curl `>=7.66.0`, python3 `>=3.9.0`, PyYAML `>=6.0.0`, plus POSIX tools including `mktemp`, `sed`, and `cut` |
| Credentials | Configure for the actual providers; a typical DeepSeek deployment needs `DEEPSEEK_API_KEY`. Never print its value while checking |

The complete artifact already carries production `node_modules`, vendor links, and plugin runtime files. The installer **does not and must not** run npm/pnpm install/update, fetch missing dependencies from a registry, or implicitly run `pip install` (D35). Language servers and ast-grep are on-demand capabilities; see [Configuration](#2-configuration).

**Basis: implementation=`scripts/install-concerto.sh` pre-write preflight, D33/D35; scenario=`installer-artifact-face`; pending=`LIVE-QS-01` (repeat each item in a clean environment on the final candidate).**

### 1.2 Install the exact DSH and inspect dependencies

```bash
npm install --global @deepseek-ai/dsh@0.2.2-rc.2 \
  --before=2026-11-12T17:10:58.765Z
dsh --version
node --version
pnpm --version
curl --version
python3 -c 'import sys, yaml; print(sys.version.split()[0], yaml.__version__)'
```

The `--before` cutoff was verified with this pin; it is not a constant to reuse blindly for a future version. The output must show the exact DSH version and dependency versions satisfying the floors above.

Installing DSH and setting `DEEPSEEK_API_KEY` alone is **not sufficient** for the default routes. Before first start, configure `$DSH_HOME/settings.yaml` (normally `$HOME/.dsh/settings.yaml`) so the `llm-pi-ai` section registers the second provider, `deepseek`, used by `explore`, `librarian`, and `sisyphus-junior`:

```yaml
llm-pi-ai:
  providers:
    deepseek:
      apiKeyEnv: DEEPSEEK_API_KEY
```

Keep the credential itself in the environment and never print its value. See §1.5, §2.2, and Q4 for the startup and recovery checks.

**Basis: implementation=installer exact pin and dependency truth table, [installation guide](./install-concerto.md); scenario=`installer-artifact-face`; pending=`LIVE-QS-01`.**

### 1.3 Download the three assets of one immutable candidate

Create a download directory outside the source checkout. Replace every placeholder with the real release value, and **do not rename an artifact to fit an example**:

```bash
VERSION='<X.Y.Z>'
CANDIDATE='<candidate-short-sha>'
ARTIFACT="oh-my-opendsh-${VERSION}-${CANDIDATE}.tar.gz"
SHA256_ASSET='<real companion SHA-256 asset name on the Release page>'
RELEASE_BASE="https://github.com/linletian/oh-my-opendsh/releases/download/v${VERSION}"

curl -fLO "$RELEASE_BASE/$ARTIFACT"
curl -fLO "$RELEASE_BASE/$ARTIFACT.manifest.json"
curl -fLO "$RELEASE_BASE/$SHA256_ASSET"
curl -fsSL "https://raw.githubusercontent.com/linletian/oh-my-opendsh/v${VERSION}/scripts/install-concerto.sh" \
  -o install-concerto.sh
```

The immutable raw `vX.Y.Z` tag supplies only the installer; the product payload comes from the GitHub Release of the same version. The moving `vX.Y` and Pages `/install` entries become valid only after the immutable candidate passes real installation; this guide does not claim that a Phase 7 Release has already been published (D34).

**Basis: implementation=builder naming and D34; scenarios=artifact closure/`installer-artifact-face`; pending=`LIVE-QS-01` (real Release download and companion asset name).**

### 1.4 Verify SHA-256 before installation

On Linux, the following automates the comparison. For a conventional companion containing “hash + filename” or only a hash, the first field must be the 64-character hash:

```bash
read -r EXPECTED_SHA256 _ < "$SHA256_ASSET"
printf '%s  %s\n' "$EXPECTED_SHA256" "$ARTIFACT" | sha256sum -c -
```

On macOS, run `shasum -a 256 "$ARTIFACT"` and compare its output with the companion **character for character**. Then keep the tarball and manifest together and invoke the installer with absolute paths:

```bash
export DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
export OMO_INSTALL_ROOT="${OMO_INSTALL_ROOT:-$HOME/.omo/opendsh}"
export OMO_INSTALL_ARTIFACT="$PWD/$ARTIFACT"
export OMO_INSTALL_MANIFEST="$PWD/$ARTIFACT.manifest.json"
bash "$PWD/install-concerto.sh"
```

The installer independently compares the tarball SHA-256 with the manifest's `artifactSha256` and verifies the closure file by file. It unpacks into staging before promoting to:

```text
$OMO_INSTALL_ROOT/releases/<version>-<candidate-short-sha>/
$OMO_INSTALL_ROOT/releases/current
```

The install root must be a dedicated absolute directory outside `DSH_HOME`, the source checkout, and the caller's current directory. `OMO_INSTALL_ARTIFACT` accepts only a built `.tar.gz`, not a directory or checkout. Successful output names the product root, current pointer, profile rows, startup, routes, health check, and undo guidance.

**Basis: implementation=T7 staging/manifest/per-file verification and atomic pointer, D34/D35; scenario=`installer-artifact-face`; pending=`LIVE-QS-01`.**

### 1.5 Start DSH and select `concerto`

```bash
dsh --profile web
```

Before launching, confirm the §1.2 second-route row `llm-pi-ai.providers.deepseek` in `$DSH_HOME/settings.yaml`, then restart after any edit. Setting `DEEPSEEK_API_KEY` without that row still produces `route provider not registered: deepseek (agents: explore, librarian, sisyphus-junior)`; those three default routes are not usable until the provider is registered.

Open the **fully authenticated Web URL** printed by the launcher, create a session, and select **`concerto`**. The selector may also show ten internal `OMO <Seat>` presets. That presentation is accepted temporarily; these are not ten additional products (D32). Do not edit the `OMO-INSTALLER:MANAGED` section directly.

**Basis: implementation=T7 success output and dynamic composition; scenario=T7 real-host boot/dump; pending=`LIVE-QS-02` (real selector wording, ordering, and usability).**

### 1.6 Ask a first question with verifiable evidence

```text
Inspect the current project read-only: delegate to explore to locate the README,
summarize the project, and return the file path you actually read plus the key evidence.
Do not modify any file.
```

Ask for delegation rather than accepting an answer from the parent alone. Check for an explore child session, a real `read` result, an existing returned path, and the expected parent/child provider/model. Plausible prose is not evidence that a tool ran.

**Basis: implementation=explore read-only delegation face; scenarios=`concerto-delegation-demo`, `explore-write-denied`; pending=`LIVE-QS-02`, `LIVE-DELEGATION-01`.**

### 1.7 Run doctor-lite and inspect boot health

`releases/current` is a text pointer containing the release directory name, so resolve it before constructing the path. The doctor entry depends on the context: an installed artifact uses `acceptance/doctor-lite.mjs`, while a source checkout uses `scripts/doctor-lite.mjs`. The two entries have the same SHA-256 in the batch-4-tested candidate. Both accept `--cordis <path>` and `--json`, with `-h`/`--help` for usage. Doctor-lite has **no `--profile` option**; select a profile by passing its `cordis.patch.yml` through `--cordis`:

```bash
CUR=$(cat "$OMO_INSTALL_ROOT/releases/current")
node "$OMO_INSTALL_ROOT/releases/$CUR/acceptance/doctor-lite.mjs" \
  --cordis "$DSH_HOME/profiles/web/cordis.patch.yml"
node "$OMO_INSTALL_ROOT/releases/$CUR/acceptance/doctor-lite.mjs" \
  --cordis "$DSH_HOME/profiles/web/cordis.patch.yml" --json
# Source-checkout equivalent:
node scripts/doctor-lite.mjs \
  --cordis "$DSH_HOME/profiles/web/cordis.patch.yml"
```

The six checks are `dsh-version`, `cordis`, `cordis-plugins`, `llm-adapters`, `subagent-config`, and `lsp-runtime`. In the installed-artifact closure, `subagent-config` is expected to SKIP with `validator imports impossible`, because the source `patches/` tree is deliberately not shipped. This SKIP is expected behavior, not a missing product capability; the source-checkout entry can perform that source-tree validation.

Also confirm in the boot log:

- loaded lines for `[omo-agents]`, `[omo-hooks]`, `[omo-commands]`, and `[omo-team]`;
- `[lsp-mcp] stdio server starting`;
- all 11 presets free of `broken`, with 14 hooks, six command faces, and 19 skills registered. `/ulw-plan` is a skill gesture, so only the other five are built-in command registrations;
- the three LSP layers remain distinct: profile row present, product entry/four links resolvable, and language servers on PATH. A layer-3 miss is a per-language WARN/request-level `missing_dependency`, never proof that a server is installed.

Four `dsh.bundle` “plain dependency, not a profile layer” warnings are registered output at this pin. Do not add bundle metadata merely to silence them.

**Basis: implementation=`doctor-lite.mjs` six checks and T7/T8 output; scenarios=`lsp-definition-double-roundtrip`, `lsp-missing-server-named-failure`, T7/T8 boot matrices; pending=`LIVE-QS-02`.**

### 1.8 The definition of “fully running”

All of these facts must hold together: exact DSH and matching artifact hash; `releases/current` selecting the verified version; four plugins plus LSP started; 11 presets without broken; 14 hooks/six command faces/19 skills present; the first explore delegation returning real tool evidence; and required providers/models registered and callable. A Web page, the single name `concerto`, a doctor run without FAIL, or one model answer is insufficient on its own.

**Basis: implementation=T7/T8/T9 acceptance topology; scenarios=`roster-parade`, `host-global-restriction`; pending=`LIVE-QS-02`, `LIVE-DELEGATION-01`.**

## 2. Configuration

### 2.1 HOME, DSH_HOME, profile, and install root

| Path/variable | Purpose and boundary |
|---|---|
| `HOME` | Base for user-level defaults and Team persistence; installation and startup must use the intended same HOME |
| `DSH_HOME` | Defaults to `$HOME/.dsh`; DSH owns sessions, credentials, and profiles |
| `DSH_HOME/profiles/web/cordis.patch.yml` | Web profile composition; the product maintains only its named MANAGED SECTION and preserves user rows |
| `DSH_HOME/profiles/web/package.json` | Four product `link:` modules plus existing user dependencies |
| `DSH_HOME/.credentials.yaml` | Secret values behind credential references; never commit, print, or attach it to a public issue |
| `OMO_INSTALL_ROOT` | Defaults to `$HOME/.omo/opendsh`, outside both DSH_HOME and any checkout |
| `releases/<ver>-<sha>` | Immutable candidate directory; never upgrade dependencies inside it |
| `releases/current` | Atomic pointer selecting the current candidate |
| `$HOME/.omo/teams` | Team state, task board, and extension sidecar; copy and redact before troubleshooting with others |

Changing HOME, profile, or install root changes the actual read/write surface. Installation, startup, doctor, and recovery must use the same path set; otherwise a different profile may be mistaken for a healthy one.

### 2.2 Eleven default routes and 22 env overrides

| Seat | Class | Default provider / model | Env override pair |
|---|---|---|---|
| `sisyphus` | conductor | `deepseek-official` / `deepseek-v4-pro` | `OMO_SISYPHUS_PROVIDER` / `OMO_SISYPHUS_MODEL` |
| `explore` | read-only | `deepseek` / `deepseek-flash` | `OMO_EXPLORE_PROVIDER` / `OMO_EXPLORE_MODEL` |
| `hephaestus` | worker | `deepseek-official` / `deepseek-v4-pro` | `OMO_HEPHAESTUS_PROVIDER` / `OMO_HEPHAESTUS_MODEL` |
| `oracle` | read-only | `deepseek-official` / `deepseek-v4-pro` | `OMO_ORACLE_PROVIDER` / `OMO_ORACLE_MODEL` |
| `librarian` | read-only | `deepseek` / `deepseek-flash` | `OMO_LIBRARIAN_PROVIDER` / `OMO_LIBRARIAN_MODEL` |
| `plan-consultant` | read-only | `deepseek-official` / `deepseek-v4-pro` | `OMO_PLAN_CONSULTANT_PROVIDER` / `OMO_PLAN_CONSULTANT_MODEL` |
| `plan-reviewer` | read-only | `deepseek-official` / `deepseek-v4-pro` | `OMO_PLAN_REVIEWER_PROVIDER` / `OMO_PLAN_REVIEWER_MODEL` |
| `atlas` | orchestrator | `deepseek-official` / `deepseek-v4-pro` | `OMO_ATLAS_PROVIDER` / `OMO_ATLAS_MODEL` |
| `multimodal-looker` | allowlist: `read`, `read_image` | `deepseek-official` / `deepseek-flash` | `OMO_MULTIMODAL_LOOKER_PROVIDER` / `OMO_MULTIMODAL_LOOKER_MODEL` |
| `sisyphus-junior` | worker | `deepseek` / `deepseek-flash` | `OMO_SISYPHUS_JUNIOR_PROVIDER` / `OMO_SISYPHUS_JUNIOR_MODEL` |
| `prometheus` | read-only | `deepseek-official` / `deepseek-v4-pro` | `OMO_PROMETHEUS_PROVIDER` / `OMO_PROMETHEUS_MODEL` |

Set overrides in the **environment that launches DSH**, then restart, for example:

```bash
export OMO_SISYPHUS_PROVIDER=deepseek-official
export OMO_SISYPHUS_MODEL=deepseek-v4-pro
export OMO_EXPLORE_PROVIDER=deepseek
export OMO_EXPLORE_MODEL=deepseek-flash
```

After trimming, every value must be non-empty, the provider registered, and the model present in that provider's usable catalog. **AC-5 compares the complete provider+model pair: sisyphus and explore must differ.** `multimodal-looker` must retain image input and cannot be changed to a text-only model. Every delegation row has `maxDepth=2`: conductor→atlas→worker is permitted, while depth 3 is refused.

There is no automatic cross-seat or cross-provider fallback. D28 adopts the host's bounded same-route retry. Changing routes is an explicit human env edit plus restart, still constrained by AC-5 and vision capability.

**Production boundary (D26):** ordinary child-preset/resolver surfaces consume these env pairs. `team_create` member spawns use the static seat table by default and consume the pairs only when the test-only `OMO_TEST_SEAT_ROUTE_OVERRIDE=1` gate is also set. Never enable that test gate in production.

### 2.3 Web Search/Fetch credentials and endpoints

The `web-deepseek-api` fields name **environment variables**; they do not hold secret values in YAML. Back up the profile, then merge an existing `web-deepseek-api` row outside the MANAGED SECTION rather than mounting a duplicate:

```yaml
- id: web-deepseek-api
  config:
    searchBaseURL: https://api.deepseek.com/v1/tools
    searchApiKeyEnv: DEEPSEEK_API_KEY
```

`searchBaseURL` includes its path prefix; Search appends `/search`. If only one field is set, the other follows the DSH-native default. To pin Fetch independently, use `fetchBaseURL` / `fetchApiKeyEnv` on the same row. A custom endpoint must match its own credentials and backend capabilities. After restart, perform a real search and a public-URL fetch and verify that requests reach the intended service.

### 2.4 LSP language servers

The product ships the LSP MCP bridge, **not every language server**. Install the server required by the project, for example TypeScript:

```bash
npm install -g typescript-language-server typescript
command -v typescript-language-server
```

This is an explicit user installation of a system tool, not installer dependency repair inside the artifact. Ask the model to load `lsp-setup` when selecting a server. The vendored skill's upstream Bun helper scripts are not a prerequisite of this product's Node 24 quickstart. After restart, request diagnostics/definition on a target source file and inspect the real answer; doctor layer 3 names each missing server and its install hint.

### 2.5 ast-grep path and provisioning

Resolver order:

1. a usable binary named by `OMO_AST_GREP_SG_PATH`;
2. the provisioned runtimeDir;
3. `ast-grep` on PATH, then `sg`; bare `sg` is accepted only when its `--version` output contains `ast-grep`.

You may pre-seed pinned **ast-grep 0.43.0** and set before launch:

```bash
export OMO_AST_GREP_SG_PATH=/absolute/path/to/sg
"$OMO_AST_GREP_SG_PATH" --version
```

Automatic provisioning is triggered on demand by the ast-grep skill/use path, not as a global boot-time installation. It selects the 0.43.0 platform asset, verifies SHA-256, and installs atomically. Failure produces named guidance and a targetDir without killing the whole session. A hash mismatch, network failure, or `.partial` file is never success; never substitute the test fixture `fake-sg` for a production binary.

### 2.6 Telemetry: measured host default and explicit opt-in (D31)

This product adds no telemetry SDK or reporting call, and the installer does not add a managed default-disable or URL preflight. The host nevertheless defaults to native OTel `FEEDBACK_ONLY`: only an explicit feedback action authorizes capture, rather than continuous ordinary-chat upload. Batch B observed zero external hits for ordinary activity in both its default and user-URL configurations (`.omo/evidence/p7t2/otel/`).

The default exporter is the production collector **`https://dsh-otel-collector.deepseeksvc.com/v1/logs`**. If you submit feedback without setting your own `DSH_TELEMETRY_OTLP_URL`, the preceding history prefix and context may be sent there. `FEEDBACK_ONLY` is an on-demand feedback gate, not a guarantee that no data leaves the machine.

For the safest default, explicitly hard-disable host telemetry with **either** native control; the installer has not set either for you:

```bash
# Alternative 1: DISABLED constructs no transport.
export DSH_TELEMETRY_MODE=DISABLED

# Alternative 2: any non-empty value, including 0/false, disables the row.
export DSH_TELEMETRY_DISABLED=1
```

For deliberate opt-in to your own collector, set both your OTLP logs endpoint and the feedback-only mode:

```bash
export DSH_TELEMETRY_OTLP_URL='https://collector.example.com/v1/logs'
export DSH_TELEMETRY_MODE=FEEDBACK_ONLY
dsh --profile web
```

Feedback authorizes the relevant history prefix. Periodic flushing and bounded shutdown draining may continue sending already-authorized batches; the shutdown deadline can leave some records unsent. A user-initiated `web_fetch` is separate network activity. Actual default/user-URL destinations, prefix/body redaction, flush/shutdown continuation, and zero upload after either hard disable remain `LIVE-TELEMETRY-01`, not results claimed here.

### 2.7 Bundle and platform boundaries

Only the built-in template pair `@deepseek-ai/dsh-base` + `@deepseek-ai/dsh-web-app` is accepted. A profile with another bundle combination is refused by name before any write; the installer neither silently removes a bundle nor degrades to half a product (D34 installation boundary, D35 shipped closure). Additional delegation bundles such as Codex/Claude Code are outside the supported topology.

Linux x86_64 has the existing baseline; macOS requires its own final acceptance and cannot inherit Linux results; Windows/WSL are excluded. A pure-JS shipped dependency closure does not imply support for future native/platform dependencies.

### 2.8 Test-only env: not for production

| Variable | Exclusive purpose |
|---|---|
| `L2_SEAT_ROUTE_OVERRIDE` | Controlled nine-seat routes for L2 real-model testing; protected seats remain fixed |
| `OMO_TEST_SEAT_ROUTE_OVERRIDE=1` | team_create test gate used with the above and seat env pairs (D26) |
| `OMO_TEST_MOCKROLE=1`, `OMO_TEST_MOCKROLE_MAP` | Mock-LLM lane-marker injection (D27) |
| `OMO_ALLOW_UNTESTED_DSH=1` | Development experiment; does not widen support and never crosses the tested upper bound |
| `OMO_T7_FAIL_AT`, `OMO_T7_FAIL_ROLLBACK` | Installer failure injection and rollback tests |

None is a recommended production setting. In particular, do not use mock roles, failure injection, or an untested-DSH override to “repair” a real installation.

### 2.9 Backup, upgrade, uninstall, and rollback

**Backup:** after stopping DSH, preserve both profile files, the installer's `.bak.<14-digit timestamp>`/`.bak.first` paths, current pointer, and artifact/manifest/hash. Backups can contain sensitive configuration: restrict permissions and never upload raw credentials.

**Upgrade:** download and verify the new exact artifact, then rerun the installer with the same `DSH_HOME`, profile, and `OMO_INSTALL_ROOT`. Re-entry re-verifies an existing release and updates the managed section idempotently. Never run a package manager inside an existing release; a dependency change requires a new candidate.

**Uninstall:** stop DSH and make a separate copy of current user configuration. Using the undo paths printed by the installer, restore the two profile backups matching the target installation generation, or remove only the product MANAGED SECTION, four link faces, and product links targeting the install root; never delete the whole patch file. Then remove the corresponding `releases/current` and version directory. If the user edited files after a backup, overwriting would lose those edits: compare and merge by hand first.

**Rollback:** for an already-upgraded local installation, rerun with the exact LKG artifact/manifest or restore verified backups. Then inspect pointer, four links/exports, profile, user rows, and a real boot. A clean reverse-order rollback with `rc=1` differs from an **incomplete** rollback with `rc=2`: the latter deliberately preserves the release/scene, and each named path must be restored manually before claiming byte-for-byte recovery.

**Basis: implementation=T7 backup/idempotence/reverse recovery and [release process](./release-process.md); scenario=`installer-artifact-face` failure matrix; pending=`LIVE-OPS-01` (literal uninstall, LKG, and merging later user edits from this guide).**

## 3. Daily use

### 3.1 Delegation: request work and inspect child evidence

| Goal | Prompt you can send | How to verify |
|---|---|---|
| Fast read-only retrieval | “Delegate to explore to locate the auth configuration entry read-only. Return files, symbols, and evidence; do not edit.” | explore route on the child; real read/grep/glob; target unchanged |
| Orchestrated implementation | “Delegate this approved plan to atlas; let it delegate to workers when needed and read back each stage.” | atlas may have a second-level worker; no depth 3; final diff/read-back agree |
| Image inspection | “Delegate to multimodal-looker to read this image and describe visible text and layout without modifying files.” | real `read_image` call and image response; looker has only `read`/`read_image` |
| Focused implementation | “Delegate this explicit code slice to hephaestus and have it run the relevant tests.” | worker can edit; inspect actual tests/files, not only its summary |
| Planning/review | “Delegate to plan-consultant and plan-reviewer separately to find gaps and counterexamples, read-only.” | two read-only children; write tools absent; findings locate actual plan content |

Scenario references: `roster-parade`, `atlas-nested-delegation`, `plan-reviewer-write-denied`, `host-global-restriction`. Real calls on all ten targets, nested atlas, and image reading are `LIVE-DELEGATION-01`.

### 3.2 Six command faces and argument examples

| Command | Example | What the model should do | Verification / scenario |
|---|---|---|---|
| `/ulw-execute` | `/ulw-execute checkout-redesign --worktree /absolute/existing-worktree` | Start an Atlas work session from a plan; `--make-pr` and `--ship` are also supported, with their documented implied worktree/PR semantics | Instruction queued, then atlas delegated and marker activated next turn; inspect worktree/tests. Scenario `ulw-execute-command-activates-atlas` |
| `/ulw-plan` | `/ulw-plan Add offline export to the existing CLI; clarify constraints first` | Load the planning workflow through the native skill gesture | Expect `<skill_content>`; do **not** expect built-in `command/run`, because a same-name built-in is deliberately forbidden. Scenario `ulw-plan-loads-prometheus-skill` |
| `/hyperplan` | `/hyperplan Design a rollback-capable multi-tenant migration` | Run the full adversarial ring when team tools exist; otherwise declare degraded roster delegation | Inspect the FULL/DEGRADED form for this invocation, review findings, and synthesis. Scenario `hyperplan-team-mode-full-ring` |
| `/stop-continuation` | `/stop-continuation` | Stop todo continuation, pause an active goal, and cascade cancellation to stoppable jobs/Team activity | Inspect per-class results and failed job ids; a new explicit user prompt may still run, and the goal is not deleted. Scenarios `stop-continuation-halts-todo`, `stop-continuation-team` |
| `/handoff` | `/handoff Continue the remaining migration and verification in a new session` | Produce a handoff summary on the next turn | Summary includes done/remaining/risks/verification/paths; DSH has no ported `session_read` tool, so do not invent that call. Scenario `handoff-summary-driven` |
| `/remove-ai-slops` | `/remove-ai-slops` | Remove AI code smells and critically self-review; append the team workflow when the team face exists | Inspect actual diff, tests, and self-review, not generic advice alone. Scenario `remove-ai-slops-driven` |

`--make-pr`/`--ship` are delivery instructions to the model, not guarantees that a PR or merge must succeed. External push, review, and merge remain subject to permissions and explicit user authorization. Literal execution of all six is `LIVE-COMMANDS-01`.

### 3.3 Loading skills

The artifact registers 19 vendored skills: `ast-grep`, `coding-agent-sessions`, `data-scientist`, `debugging`, `frontend`, `git-master`, `hyperplan`, `init-deep`, `lsp-setup`, `programming`, `refactor`, `remove-ai-slops`, `review-work`, `ultimate-browsing`, `ultrawork`, `ulw-execute`, `ulw-plan`, `ulw-research`, `visual-qa`.

For example, enter `/debugging` or ask “load the `git-master` skill before reviewing this change.” Confirm a `<skill_content>` or successful `skill` result, then verify that subsequent behavior follows it. An unknown skill name must fail loudly. Scenarios: `skills-catalog-visible` and each relevant skill scenario. A skill is an instruction asset; loading it alone does not prove task completion.

### 3.4 Team: create, tasks, messages, stop, delete, and restart

The current lead plus two members forms a three-party collaboration. Only the worker seats `hephaestus` and `sisyphus-junior` are eligible members; category aliases are `deep`→hephaestus and `quick`→sisyphus-junior. Ask the lead to call:

```json
{
  "tool": "team_create",
  "arguments": {
    "inline_spec": {
      "name": "release-audit",
      "members": [
        { "name": "analyst", "seat": "hephaestus", "prompt": "Audit the implementation and report evidence." },
        { "name": "builder", "category": "quick", "prompt": "Prepare the focused fix and report the diff." }
      ]
    }
  }
}
```

Save the returned `teamRunId`; use `team_status` for members, tasks, and `messageLedger`. Task examples:

```json
{ "tool": "team_task_create", "arguments": { "teamRunId": "<id>", "subject": "Audit routes", "description": "Check every route and report evidence." } }
{ "tool": "team_task_create", "arguments": { "teamRunId": "<id>", "subject": "Apply fix", "description": "Fix after task 1 completes.", "blockedBy": ["1"] } }
{ "tool": "team_task_update", "arguments": { "teamRunId": "<id>", "taskId": "1", "status": "claimed" } }
{ "tool": "team_task_update", "arguments": { "teamRunId": "<id>", "taskId": "1", "status": "in_progress" } }
{ "tool": "team_task_update", "arguments": { "teamRunId": "<id>", "taskId": "1", "status": "completed" } }
```

`team_task_list` filters only by `status`/`owner`; `team_task_get` reads one item. Statuses are `pending/claimed/in_progress/completed/deleted`; there is no `failed` or `ready` field. Claim a dependent task only after its blocker completes, then read back owner/status/blockedBy with `team_task_get`/`team_status`.

Message example:

```json
{
  "tool": "team_send_message",
  "arguments": {
    "teamRunId": "<id>",
    "to": "analyst",
    "body": "Please audit the current route evidence and reply to lead.",
    "kind": "message",
    "correlationId": "11111111-1111-4111-8111-111111111111"
  }
}
```

`to` accepts a member name, `lead`, or `*`; only the lead may broadcast, and member-to-member traffic is relayed through the lead. `delivered:true` means this host call was accepted, not that the recipient model processed it. Verification requires the message id/body and subsequent reply in the recipient member log, not only the send return value.

**Three delivery contracts (D-A):** (1) same-correlationId deduplication applies only before reaching the host; (2) loss is possible, and `duplicate/inFlight/quarantined` have distinct meanings rather than proving this call delivered; (3) resending under a new correlationId may duplicate. The surface is neither exactly-once nor at-least-once.

**Stop and teardown:** `/stop-continuation` stops automatic continuation but does not block later explicit prompts. For graceful shutdown, the lead calls `team_shutdown_request({teamRunId,targetMemberName})`; a member calls `team_approve_shutdown({teamRunId,memberName})` or `team_reject_shutdown` with a `reason`. The lead may approve on the member's behalf after a reasonable window. Rejection does not interrupt the member; the team keeps working.

Once members are completed/shutdown_approved/errored, prefer non-force deletion:

```json
{ "tool": "team_delete", "arguments": { "teamRunId": "<id>" } }
```

If active work must be terminated, add `"force": true`. Successful teardown preserves the native inbox. The normal path disposes each activation precisely without a whole-tree drain, leaving the lead able to delegate. An `activation ledger GAP` invokes the whole-tree backstop and explicitly reports DRAINING plus effects on non-Team children; it must not then claim the lead can form another team.

**Restart:** wait for every lane's turns to become quiescent, stop/restart the host, and resume the **same lead session**. Use `team_status`, `team_task_list`, and a new message to verify state, task board, and cold recovery. An old member row in the append-only catalog does not prove residency. Scenarios: `team-create-and-message`, `team-task-claim`, `team-shutdown-handshake`, `team-teardown-no-orphans`, `stop-continuation-team`; the complete real flow is `LIVE-TEAM-01`.

### 3.5 LSP, ast-grep, Web, editing, and health checks

- **LSP:** ask “run diagnostics on `src/example.ts` and go to the named symbol definition.” Verify real `mcp__lsp__*` results, target file, and locations; install the named missing server and retry. Scenario `lsp-definition-double-roundtrip`.
- **ast-grep:** ask the model to load `ast-grep`, preview `sg run -p 'console.log($MSG)' --lang ts src/`, and apply only after reviewing matches in a second pass. Verify preview/apply separation and final read-back; do not confuse regex with AST patterns. Scenario `ast-grep-sg-via-bash`.
- **Web:** ask “search this topic, provide accessible sources, then fetch selected public pages and verify the original text.” Verify search sources and fetched URL/content; private-address refusal is expected. Scenario `web-search-fetch-roundtrip`; real public positive coverage is `LIVE-WEB-01`.
- **Editing:** require read before edit, a unique `old_string`, a minimal edit, and read-back. On `FS_AMBIGUOUS_EDIT`, widen context instead of blindly setting `replace_all:true`; inspect final bytes and tests. Scenario `edit-error-recovery-reminder`.
- **Logs/health:** inspect the four plugins, `[lsp-mcp]`, provider registration, and exact tool call/result. Rerun §1.7 doctor when needed. Model self-reports, stale log lines, and a single boot marker do not replace current results.

## 4. Operations & troubleshooting

### 4.1 Restart, repeated installation, and upgrade

1. Wait for Team/delegation/background work to become quiescent; record `teamRunId`, current session, and unfinished tasks.
2. Stop DSH; retain the same `HOME`, `DSH_HOME`, profile, and provider/web/ast-grep env.
3. Restart, resume the original lead session, run doctor, inspect four plugins/LSP, then read back Team state and tasks.
4. Reinstall only from a verified artifact. An existing release is re-verified against its manifest; drift is refused rather than overwritten.
5. Upgrade with a new candidate on the same managed root. Keep logs/backups and require a real boot; exit 0 alone is not success.

### 4.2 Installer failure and MU-1 recovery

**Installer:** normal failure restores pointer/package/links/profile in reverse order. Never conflate clean restoration with “incomplete rollback.” On `rc=2`, preserve the scene, manually restore each named path from the printed `.bak.first`/timestamped backup, verify the profile, and only then consider removing the retained release/current.

**Team teardown:** a dispose/interrupt fault leaves the run in `deleting`, retains the handle ledger, and does not automatically escalate to whole-tree shutdown. The host memoizes one close transaction, so MU-1 retry **does not await the same rejected dispose again**:

1. Restart the host and resume the same lead session; deletion needs a live lead as interrupt authority.
2. Rerun `team_delete` for the same `teamRunId`.
3. Close without drain only when the public survival face is observable and proves uncovered members cold (inactive row, or successful enumeration with no row). If still resident/unobservable, retain the named fault; the GAP backstop may cause DRAINING.

Basis: implementation `team-delete.ts` MU-1; regression `tests/omo-team/team-delete-mu1-recovery.test.ts`. Real fault recovery is `LIVE-TEAM-01`; mock recovery is not presented as live verification.

### 4.3 Team message audit and clock risk

Read `team_status.messageLedger` fields `delivered/inFlight/stalledInFlight/cap/remaining`, and retain `stalled-audit`/`AUDIT WARNING` lines. Fresh in-flight work may settle; a zero-delivery failure may release the same id; quarantine is not automatically reclaimed. Under C1, only the original owner with the same token can settle late and reclaim that id; otherwise `team_delete` is the remaining cleanup path. No authorized “clear ledger without deleting the team” tool exists.

**P8 remains OPEN:** a host clock step backward makes in-flight rows look new, blinding both stalled warnings and `stalledInFlight`; a step forward quarantines early. Keep the clock synchronized. After a step, do not infer “no stalled messages” from the ledger alone and do not automatically resend the same id.

### 4.4 Channel alias rollback ≠ upgraded-install recovery

- **Channel rollback:** maintainers keep/restore moving `vX.Y` and Pages at LKG; immutable `vX.Y.Z` and its assets are never rewritten. This does not change a user's already-upgraded local profile.
- **Local recovery:** rerun with the exact LKG artifact/manifest or restore backups, then verify pointer, links, profile, and boot.
- **1+1 LKG:** declare the capability loss and remove either the new managed owner or old static owner so exactly one remains. Channel switching and local deduplication require independent evidence (D34).

### 4.5 Evidence collection and safe redaction

Minimum useful set for maintainers:

| Evidence | Contents |
|---|---|
| Version/source | `dsh --version`, Node/pnpm, full candidate commit, artifact/manifest SHA-256, exact asset names |
| Install scene | Complete installer stdout/stderr, exit code, current pointer, named backup/rollback paths; no secrets |
| Health | doctor `--json`, four-plugin/LSP boot excerpts, failed preset/provider/tool names |
| Behavior | E2E scenario name, relevant lead/member session JSONL excerpts, actual tool call/result, Team `teamRunId`/message id |
| Acceptance verdict | `verdict.json` failed checks, scenarioCounts, sourceBinding (commit/artifactSha/dsh/generatedAt); never use stale or sanitized structural samples as current PASS |

Copy into a dedicated evidence directory first, then remove API keys, tokens, cookies, authenticated URLs, private keys, personal paths, private endpoints, proprietary code, and message bodies. `scripts/sanitize-e2e-verdict.mjs` creates one specific structural sample; it is **not a general-purpose log sanitizer**. Run secret scanning and a human review before sharing. Prefer minimal excerpts over packaging the whole `$HOME`.

### 4.6 Web security boundary

`web_fetch`/`webfetch` refuse private/loopback/link-local targets before native execution; zero requests is expected safety behavior. `web_search` itself does not traverse this guard; a private URL in results must be refused by the subsequent fetch. DNS-resolution failure is fail-closed, so proxy-only DNS environments may be unable to fetch.

The public→private DNS-rebinding residual is not fully closed: guard and native provider resolve the hostname separately. Do not “recover” by disabling the guard, selecting an unreviewed endpoint, or submitting internal credentials. Scenarios: `webfetch-private-target-unprobed`, `web-search-fetch-roundtrip`.

## 5. FAQ

### Q1. The installer rejects my DSH version

- **Symptom:** before any write, it reports a version mismatch and prints `npm i -g @deepseek-ai/dsh@0.2.2-rc.2`.
- **Likely cause:** latest, another rc/stable, old 0.1.x, or a non-exact string with an extra suffix.
- **Steps:** install the exact version per §1.2, open a fresh shell, and inspect `dsh --version`/PATH. Never set `OMO_ALLOW_UNTESTED_DSH=1` for production.
- **Confirm recovery:** version is exactly `0.2.2-rc.2`; preflight advances to dependencies/artifact without a version refusal.
- **Basis: implementation=D25 exact pin; scenario=`installer-artifact-face` unpinned-DSH three-state matrix; pending=`DOC-FAQ-01`.**

### Q2. Artifact download fails, an asset is missing, or hashes differ

- **Symptom:** 404/truncation, missing manifest, `artifact sha256 mismatch`, or inner-tar/per-file mismatch.
- **Likely cause:** wrong version/candidate, assets mixed across Releases, proxy truncation, wrong companion after renaming, or modified bytes.
- **Steps:** stop; redownload all three assets from the same immutable Release with their real names and repeat §1.4. Never remove checks, edit the manifest, or substitute checkout files.
- **Confirm recovery:** companion = actual tarball = manifest `artifactSha256`; per-file closure passes before staging is promoted.
- **Basis: implementation=D34/D35 and T7 verification; scenarios=`installer-artifact-face`/artifact mutations; pending=`LIVE-QS-01`, `DOC-FAQ-02`.**

### Q3. python3, PyYAML, curl, Node, or pnpm is missing/too old

- **Symptom:** preflight names the tool, floor, and tested version before writing an install root.
- **Likely cause:** incomplete PATH, macOS system python3 without PyYAML, or a version below the floor.
- **Steps:** install/fix PATH per §1.1 and rerun §1.2 probes. Do not expect the installer to repair dependencies through pip/npm/pnpm.
- **Confirm recovery:** every probe succeeds at or above the floor, and the installer prints the complete preflight OK rather than skipping an error.
- **Basis: implementation=T7 dependency truth table, D35; scenario=`installer-artifact-face`; pending=`DOC-FAQ-03`.**

### Q4. Provider unregistered, 401, or model-unavailable

- **Symptom:** boot reports `route provider not registered`, or delegation returns 401, UNKNOWN_MODEL/model-unavailable.
- **Likely cause:** missing provider row, including a missing second-route `llm-pi-ai.providers.deepseek` row in `$DSH_HOME/settings.yaml`; misspelled env, invalid credential, model outside the provider catalog, or text-only looker route; service throttling/failure is also possible.
- **Steps:** inspect the §2.2 pair, provider registration, and credential reference without printing secrets. If boot names `route provider not registered: deepseek` for `explore`, `librarian`, or `sisyphus-junior`, add or correct the §1.2 `llm-pi-ai.providers.deepseek` row in `$DSH_HOME/settings.yaml` and restart; `DEEPSEEK_API_KEY` alone cannot register that route. Update credentials for 401; choose a catalog model for model errors; retain looker image input. D28 retries only the same route with a bound and never switches provider automatically; change routes explicitly and restart when needed.
- **Confirm recovery:** no missing-provider boot line; target child descriptor matches the intended route; a real call succeeds with the required modality.
- **Basis: implementation=model-routes/D28; scenarios=`roster-parade`, `host-global-restriction`; pending=`LIVE-DELEGATION-01`, `LIVE-RETRY-01` (real 429/5xx), `DOC-FAQ-04`.**

### Q5. AC-5 says sisyphus and explore have the same route

- **Symptom:** apply-time `AC-5 precheck failed`; composition fails rather than warns.
- **Likely cause:** identical complete provider+model pairs, often after a bulk override collapsed every seat onto one route.
- **Steps:** select another registered usable pair for explore while retaining the strong conductor route; set both env values, remove blanks, and restart.
- **Confirm recovery:** resolved complete pairs differ, all 11 presets are healthy, and an actual explore child uses the new route.
- **Basis: implementation=AC-5 `resolveModelRoutes`; scenarios=AC-5 negative pins and `concerto-delegation-demo`; pending=`DOC-FAQ-05`.**

### Q6. `concerto`/an internal preset is broken, or a tool is unknown

- **Symptom:** broken in the selector, missing loaded lines, or unknown tool for an expected command/Team/LSP call.
- **Likely cause:** damaged profile rows, broken links, duplicate static/dynamic owners, wrong cwd/entry, incomplete artifact; alternatively, that seat intentionally lacks the tool.
- **Steps:** rule out Q7's expected limits; run §1.7 doctor and inspect current, four links, and MANAGED SECTION. Restore a matching backup or reinstall the same artifact if damaged; never invent tool names.
- **Confirm recovery:** 11 presets without broken, four plugins+LSP started, six command faces/19 skills/required Team/LSP tools visible, and one real call succeeds.
- **Basis: implementation=doctor/atomic child-preset health; scenarios=`host-global-restriction`, `team-nested-create-denied`; pending=`DOC-FAQ-06`.**

### Q7. Are denied writes, nested delegation, or Team fields always defects?

- **Symptom:** explore/plan-reviewer cannot write, looker has only two tools, depth 3 is refused, or `subagent_type`/read-only Team members/`team_list`/`team_wait` are unavailable.
- **Likely cause:** many are deliberate tool boundaries or recorded differences: read-only/allowlist, maxDepth=2, only two worker Team seats, and a closed inline_spec. Prompt wording should not bypass them.
- **Steps:** use the appropriate seat (atlas to orchestrate, worker to implement, looker to inspect images); use Team `seat` or quick/deep. If tools are missing across every seat, continue to Q6.
- **Confirm recovery:** the correct seat completes the target; expected denials have no file side effect; parent/child logs and allowlists agree.
- **Basis: implementation=roster/member-validator; scenarios=`explore-write-denied`, `explore-nested-delegation-denied`, `plan-reviewer-write-denied`, `team-nested-create-denied`; pending=`DOC-FAQ-07`.**

### Q8. A Team message seems delayed or returns an unexpected state

- **Symptom:** an offline member wakes later; `inFlight:true`, `deduplicated:true`, or a successful send has no immediate recipient answer.
- **Likely cause:** cold resume/model processing takes time; another call owns the same in-flight id; `duplicate` means an earlier call delivered; success means only host acceptance.
- **Steps:** record correlationId, then inspect `team_status.messageLedger` and recipient log after a reasonable interval. Wait for in-flight settlement; do not immediately flood new ids.
- **Confirm recovery:** recipient log contains the same message id/body and processing result, and the ledger reaches an explainable state. Without evidence, use Q9 rather than claiming delivery.
- **Basis: implementation=D-A three contracts; scenario=`team-create-and-message`; regression=`team-message-delivery-terminal`; pending=`LIVE-TEAM-01`, `DOC-FAQ-08`.**

### Q9. Messages stall, quarantine, or exhaust the budget

- **Symptom:** `quarantined:true`, `stalledInFlight>0`, or `MESSAGE_LEDGER_FULL`; the message may or may not have landed.
- **Likely cause:** sender passed reservation TTL without settling, process death, or a forward clock step; expiry does not transfer delivery rights automatically.
- **Steps:** audit member logs/ledger first. Only when loss is worse than duplication, resend best-effort under a **new correlationId**. The same id is not automatically taken over. Original-owner/same-token late settlement may release it; if owner/token is unavailable and cleanup is essential, C1 requires deleting the team and creating a fresh run. The ledger can be blind during a backward clock step.
- **Confirm recovery:** recipient-log evidence exists for the new message, budget movement is explainable, no same-id physical duplicate occurred, and cross-id duplicate risk was knowingly accepted or avoided.
- **Basis: implementation=D-A/D-B=C1/P8; regressions=`team-message-delivery-terminal`, `team-status`; pending=`LIVE-TEAM-01`, `DOC-FAQ-09`.**

### Q10. team_delete is stuck in deleting/dispose-retry, or delegation stops after teardown

- **Symptom:** `members still active`, `TEARDOWN_FAULT`, run remains deleting, or explicit DRAINING after GAP.
- **Likely cause:** members not deletable, interrupt/dispose fault, memoized close transaction, or activation-ledger GAP.
- **Steps:** use shutdown handshake for active members and force only when termination is intended. For MU-1 follow §4.2: restart/resume same lead→delete same teamRunId→use the survival face to distinguish cold/unobservable. After a GAP whole-tree backstop, do not assume the lead can delegate.
- **Confirm recovery:** run is deleted without faults/orphans and members inactive; on the normal precise-dispose path, a new explore delegation succeeds. If DRAINING, dispose of that root/session context instead of claiming recovery.
- **Basis: implementation=MU-1/D24; scenarios=`team-teardown-no-orphans`, `team-task-claim`; regression=`team-delete-mu1-recovery`; pending=`LIVE-TEAM-01`, `DOC-FAQ-10`.**

### Q11. LSP entry/language server missing, or startup fails outside a repository cwd

- **Symptom:** `MODULE_NOT_FOUND`, L2 entry/link failure, request-level `missing_dependency`, or works only inside a checkout.
- **Likely cause:** broken current/profile links, LSP cwd not anchored to the product root, or the target language server absent. A non-repository cwd alone is **not** an expected failure.
- **Steps:** reinstall the same artifact and inspect MANAGED SECTION for entry/link faults; install each server named by doctor; give the model absolute project/file paths and restart from two different cwds.
- **Confirm recovery:** L1 row present, L2 entry/four links green, required L3 server resolvable; real diagnostics/definition return target-project results outside a repository cwd.
- **Basis: implementation=T8 product-root anchor; scenarios=`lsp-definition-double-roundtrip`, `lsp-missing-server-named-failure`, T8 two-cwd matrix; pending=`LIVE-LSP-01`, `DOC-FAQ-11`.**

### Q12. `sg` missing, provisioning failed, or SHA-256 mismatch

- **Symptom:** guidance says no usable sg, download_failed/bad_checksum, or system `sg` is not ast-grep.
- **Likely cause:** no binary on PATH, unrelated Unix `sg`, restricted network, or wrong platform asset/download bytes.
- **Steps:** pre-seed pinned 0.43.0 with absolute `OMO_AST_GREP_SG_PATH` per §2.5, or retry provisioning using the returned targetDir. Never skip hash checks, use fake-sg, or mark failure as success.
- **Confirm recovery:** `--version` identifies ast-grep 0.43.0 and structural search returns real matches; no `.partial` is treated as complete, and the bad-hash control remains refused.
- **Basis: implementation=D21/T8 provisioning; scenarios=`ast-grep-sg-via-bash`, `ast-grep-sg-absent-named-failure`, T8 real-download/bad-hash legs; pending=`LIVE-SG-01`, `DOC-FAQ-12`.**

### Q13. Web has no key, endpoint unreachable, or SSRF refusal

- **Symptom:** search credential missing, connection failure, or `WEB_BLOCKED_URL`/non-public IP.
- **Likely cause:** `searchApiKeyEnv` names an absent variable, wrong `searchBaseURL`/backend, DNS/proxy restriction; private/loopback refusal is expected safety behavior.
- **Steps:** fix §2.3 endpoint/variable reference and restart; verify search and public fetch separately. Never bypass SSRF; proxy-only DNS may fail closed, and the rebinding residual is in §4.6.
- **Confirm recovery:** Search reaches the intended `/search`, public fetch returns source text, private targets still cause zero requests, and no credential value enters logs.
- **Basis: implementation=D22/web-deepseek-api; scenarios=`web-search-credential-missing`, `web-search-endpoint-unreachable`, `web-search-fetch-roundtrip`, `webfetch-private-target-unprobed`; pending=`LIVE-WEB-01`, `DOC-FAQ-13`.**

### Q14. A bundle-enabled profile is refused

- **Symptom:** pre-write unsupported-bundle error, or additional bundle delegation tools appear.
- **Likely cause:** only the base+web-app template pair is supported; extra bundles alter the global tool/owner topology.
- **Steps:** back up user rows and reinstall into a separate supported web profile. Never remove the check, add metadata to silence it, or expect silent degradation.
- **Confirm recovery:** profile contains only the supported pair, preflight passes, four plugins load, and the host-global tool census has no bundle delegation tools.
- **Basis: implementation=T7/T9 bundle preflight, D35; scenarios=`host-global-restriction`, fresh-install bundle negative; pending=`DOC-FAQ-14`.**

### Q15. Internal `OMO <Seat>` presets appear in the selector

- **Symptom:** ten internal entries in addition to `concerto`.
- **Likely cause:** D32 temporarily accepts visible internal child-preset names; this is not duplicate installation or ten standalone products.
- **Steps:** select `concerto` for daily use and do not replace the complete composition by launching internal seats individually. For broken/duplicate tools, use Q6/Q18.
- **Confirm recovery:** `concerto` handles the first question/delegation and all 11 presets are healthy; visible internal entries alone need no “fix.”
- **Basis: implementation=D32; scenario=T7 registration face; pending=`LIVE-QS-02` (real UI wording/order/distinction), `DOC-FAQ-15`.**

### Q16. What does the host telemetry default do, and how do I disable/opt in?

- **Symptom:** user sees OTel configuration or is unsure whether ordinary chat or feedback is uploaded.
- **Likely cause:** this product adds no reporting call, but the host defaults to `FEEDBACK_ONLY` and production collector `https://dsh-otel-collector.deepseeksvc.com/v1/logs`. Ordinary chat is not continuously captured; explicit feedback without a user URL may send the preceding history prefix and context to that address.
- **Steps:** for the safest default, set either `DSH_TELEMETRY_MODE=DISABLED` or any non-empty `DSH_TELEMETRY_DISABLED` (including `0`/`false`); do not assume the installer set one. For deliberate opt-in, set both your own `DSH_TELEMETRY_OTLP_URL` and `DSH_TELEMETRY_MODE=FEEDBACK_ONLY` exactly as §2.6. Authorized prefixes may flush periodically or during bounded shutdown draining.
- **Confirm recovery:** ordinary activity has no continuous upload; after opt-in, explicit feedback should reach only your collector. Without a user URL it may reach production instead. Actual destinations, prefix/body redaction, flush/shutdown continuation, and zero transmission after either hard disable are still T15 checks; zero ordinary-activity hits alone cannot confirm them.
- **Basis: implementation=D31; scenarios=T2 OTel default/optin-url/control-badurl; pending=`LIVE-TELEMETRY-01`, `DOC-FAQ-16`.**

### Q17. Can I use Windows, WSL, or macOS?

- **Symptom:** Windows paths/shell/provisioning fail, or macOS lacks corresponding final acceptance.
- **Likely cause:** Windows/WSL are explicitly excluded; macOS remains a target rather than being proved automatically by Linux evidence.
- **Steps:** use the Linux x86_64 baseline currently; on macOS wait for the corresponding complete-acceptance release conclusion rather than relabeling Linux logs. Never bypass the boundary with fake-sg/legacy 1+1.
- **Confirm recovery:** the same candidate completes installation, first question, and full acceptance on a declared-supported platform; macOS turns green only with independent canonical evidence.
- **Basis: implementation=D9/D33; scenarios=Linux fresh-install/T8; pending=`LIVE-MAC-01`, `DOC-FAQ-17`.**

### Q18. Capabilities shrink after a 1+1 rollback, or two owners appear

- **Symptom:** Team/LSP/four-plugin capabilities disappear, or duplicate preset ids, tools, notifications, and loaded lines appear.
- **Likely cause:** 1+1 is not the complete product; old static preset and new dynamic MANAGED SECTION coexist, or only the channel alias was rolled back without local recovery.
- **Steps:** choose a complete-product LKG or historical 1+1 explicitly. Back up and restore the corresponding profile/install root. For 1+1 remove the new managed composition; for the complete product remove the old static block, always preserving user rows. Perform channel rollback and local recovery separately.
- **Confirm recovery:** one owner and no duplicate ids/tools/notifications; the complete product satisfies every §1.8 fact, while 1+1 explicitly records its reduced capabilities instead of claiming full operation.
- **Basis: implementation=T7 migration/cleanup, D34; scenarios=installer migration/1+1 LKG dual-owner negatives; pending=`LIVE-OPS-01`, `DOC-FAQ-18`.**

### Pending live verification for batch 3/T15

Every item below is **pending, neither failed nor passed**. Bind execution to the final candidate commit, artifact/manifest SHA-256, and exact DSH:

| ID | Minimum acceptance to perform |
|---|---|
| `LIVE-QS-01` | Download three assets from a real immutable Release and execute §1.2–1.4 verbatim in a clean Linux environment, including hash verification |
| `LIVE-QS-02` | Start authenticated Web, select concerto, ask the first question, and verify doctor/UI/four plugins/LSP/full-running criteria plus internal-preset presentation |
| `LIVE-DELEGATION-01` | Real call on each of ten delegation seats, nested atlas, real looker image, routes, and tool faces |
| `LIVE-COMMANDS-01` | Execute all six command faces/arguments, load each of 19 skills and run representative workflows, including stop/notification/edit recovery |
| `LIVE-TEAM-01` | Real lead+two-member collaboration, tasks, bidirectional messages, stall/quarantine, stop, delete, restart, MU-1, and no orphans |
| `LIVE-LSP-01` | Real usable language server and diagnostics/definition under two non-repository cwds and restart |
| `LIVE-SG-01` | Real pinned sg 0.43.0 provisioning/path override, structural search, and bad-hash recovery |
| `LIVE-WEB-01` | Real Web key/endpoint and public search/fetch; local safety fixtures cannot replace the positive case |
| `LIVE-OPS-01` | Repeat install, upgrade, literal uninstall, local LKG recovery, channel rollback, 1+1 degradation, and dual-owner diagnosis |
| `LIVE-TELEMETRY-01` | Real feedback with default and user URLs: destinations, history-prefix/context body and redaction, periodic flush/shutdown continuation, and zero upload after either hard disable; zero ordinary activity is not a substitute |
| `LIVE-RETRY-01` | D28 bounded same-route retry on real 429/5xx and absence of cross-route fallback |
| `LIVE-MAC-01` | Corresponding complete acceptance on a macOS host/runner; unavailable resources require support re-ruling and candidate refreeze |
| `DOC-FAQ-01`…`DOC-FAQ-18` | For Q1–Q18, perform a real reproduction or bind one current-candidate regression/existing fault record, then execute the recovery confirmation |

See the [manual testing guide](./manual-testing.md) for hands-on steps and the [release process](./release-process.md) plus [decision record D28–D35](./decisions.md) for evidence constraints.
