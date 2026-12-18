# Installing the Complete Concerto Product

> Install the single **oh-my-opendsh** product on DeepSeek Harness. English primary; 中文：[安装协奏完整产品](./install-concerto_zh-CN.md).
>
> **Product entry:** the complete 11-preset/four-plugin installation is selected by `OMO_INSTALL_ARTIFACT`. A bare installer invocation is not the documented complete-product path. Daily configuration, usage, and troubleshooting live in the [User Guide & FAQ](./user-guide.md) ([中文](./user-guide_zh-CN.md)).

## 1. Supported target and prerequisites

The only supported default runtime is **dsh exactly `0.2.2-rc.2`**. Install and verify it explicitly:

```bash
npm install --global @deepseek-ai/dsh@0.2.2-rc.2 \
  --before=2026-11-12T17:10:58.765Z
dsh --version
```

Do not substitute `latest`, another rc/stable, an old 0.1.x runtime, or a version with an extra suffix. The `--before` cutoff was verified with this pin and moves only with a newly verified pin.

| Dependency | Installer requirement | How it is used |
|---|---|---|
| Node | `>=24.0.0` | Product runtime; never installed by this installer |
| pnpm | `>=9.0.0` | Presence/version probe only: `pnpm --version` |
| curl | `>=7.66.0` | Declared bootstrap/download auxiliary dependency and version probe |
| python3 | `>=3.9.0` | Manifest, closure, and profile-verification core |
| PyYAML | `>=6.0.0`, importable by that python3 | YAML parsing; check with `import yaml` |
| POSIX tools | `mktemp`, `sed`, `cut`, normal file/link utilities | Staging, output parsing, and filesystem operations |

Inspect the actual probes without printing credentials:

```bash
node --version
pnpm --version
curl --version
python3 -c 'import sys, yaml; print(sys.version.split()[0], yaml.__version__)'
```

Prepare provider credentials/endpoints for the routes you will use. A typical DeepSeek deployment needs `DEEPSEEK_API_KEY`; never echo its value. Linux x86_64 has the existing baseline. macOS remains a support target whose corresponding final acceptance is a release prerequisite; Windows/WSL are unsupported (D9/D33).

The artifact already carries production `node_modules`, the frozen `zod`/`undici` content, vendor links, plugin runtime files, licenses/notices, and acceptance tools. Installation **must not** run npm/pnpm install/update, supplement missing product dependencies from a registry, accept an `.ignored` dependency tree, or implicitly run `pip install` (D35). Install missing host prerequisites yourself, then rerun.

## 2. Acquire and verify one immutable candidate

A valid release supplies three assets from the **same version and candidate**:

```text
oh-my-opendsh-<version>-<candidate-short-sha>.tar.gz
oh-my-opendsh-<version>-<candidate-short-sha>.tar.gz.manifest.json
<the real companion SHA-256 asset name on that Release>
```

Use the real names on the Release page; do not rename bytes to fit an example. The immutable raw `vX.Y.Z` tag supplies the bootstrap installer only. The product payload is the corresponding candidate-keyed GitHub Release asset (D34). Moving `vX.Y` and Pages aliases are updated only after that immutable candidate passes real installation; this guide does not claim a Phase 7 Release is already published.

Example download shape, after replacing every placeholder with real release values:

```bash
VERSION='<X.Y.Z>'
CANDIDATE='<candidate-short-sha>'
ARTIFACT="oh-my-opendsh-${VERSION}-${CANDIDATE}.tar.gz"
SHA256_ASSET='<real companion SHA-256 asset name>'
RELEASE_BASE="https://github.com/linletian/oh-my-opendsh/releases/download/v${VERSION}"

curl -fLO "$RELEASE_BASE/$ARTIFACT"
curl -fLO "$RELEASE_BASE/$ARTIFACT.manifest.json"
curl -fLO "$RELEASE_BASE/$SHA256_ASSET"
curl -fsSL "https://raw.githubusercontent.com/linletian/oh-my-opendsh/v${VERSION}/scripts/install-concerto.sh" \
  -o install-concerto.sh
```

On Linux, for a conventional companion whose first field is the 64-character hash:

```bash
read -r EXPECTED_SHA256 _ < "$SHA256_ASSET"
printf '%s  %s\n' "$EXPECTED_SHA256" "$ARTIFACT" | sha256sum -c -
```

On macOS, use `shasum -a 256 "$ARTIFACT"` and compare the companion character for character. A companion check is an additional download check; the installer separately compares the actual artifact with the manifest's `artifactSha256` and validates the inner tar and every shipped file.

## 3. Invoke the complete-product entry

Keep the tarball and manifest together and use absolute paths:

```bash
export DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
export OMO_INSTALL_ROOT="${OMO_INSTALL_ROOT:-$HOME/.omo/opendsh}"
export OMO_INSTALL_ARTIFACT="$PWD/$ARTIFACT"
export OMO_INSTALL_MANIFEST="$PWD/$ARTIFACT.manifest.json"
bash "$PWD/install-concerto.sh"
```

`OMO_INSTALL_ARTIFACT` accepts a readable built `.tar.gz`, **not** a directory, checkout, `patches/` tree, or plugin source directory. `OMO_INSTALL_MANIFEST` defaults to `<artifact>.manifest.json` and normally need not be set separately.

The install root must be a dedicated canonical absolute path outside `DSH_HOME`, the source checkout, and the caller's current directory. Relative paths and paths carrying `..` are refused. The resulting layout is:

```text
$OMO_INSTALL_ROOT/releases/<version>-<candidate-short-sha>/   # immutable product root
$OMO_INSTALL_ROOT/releases/current                            # atomic text pointer to that release
$OMO_INSTALL_ROOT/.staging/                                   # temporary verification area
```

`releases/current` is a pointer file, not a second product installation. Do not run a package manager inside a release; a dependency change requires a newly prepared, built, and verified candidate.

## 4. What is checked before profile/release promotion

The installer fails closed. Before creating its staging area it checks:

1. the exact dsh pin and the absolute dev-override ceiling;
2. Node/pnpm/curl/python3/PyYAML floors and required POSIX tools;
3. artifact and manifest existence as regular files;
4. the canonical install-root boundary; and
5. the web profile's bundle declaration. Only the built-in `@deepseek-ai/dsh-base` + `@deepseek-ai/dsh-web-app` template pair is supported; other combinations are refused by name before this run writes profile content.

It then unpacks only into staging and verifies:

- required manifest fields, a 40-hex source commit, candidate-short-SHA naming, and the pinned vendor-gate hash;
- artifact SHA-256, inner-tar SHA-256, safe tar members, and exactly one expected top-level directory;
- bidirectional file inventory, per-file SHA-256/type/mode, manifest counts, and symlink targets;
- materialized third-party package names/versions/content hashes;
- all product-relative vendor links; and
- `exports["."]` for `omo-agents`, `omo-hooks`, `omo-commands`, and `omo-team`.

A missing, extra, modified, unsafe, or broken entry is a named failure. Verification failure removes this run's staging output and never promotes a partial release or writes a partial profile. If the versioned release already exists, re-entry re-verifies its installed bytes against the manifest; drift is refused rather than overwritten.

## 5. Managed profile changes and migration

After verification, the installer maintains only the product-owned faces in `$DSH_HOME/profiles/web/`:

- `package.json`: four `@oh-my-opendsh/omo-*` dependencies with `link:` values into the selected release;
- `node_modules/@oh-my-opendsh/`: four corresponding product symlinks, created directly rather than by a package manager; and
- `cordis.patch.yml`: one section bounded by `# ── BEGIN oh-my-opendsh MANAGED SECTION` and `# ── END oh-my-opendsh MANAGED SECTION ──`.

The MANAGED SECTION is rendered from the artifact's own composition. It carries the four-plugin composition, LSP MCP wiring with its cwd pinned to the product root, the selected Web provider override, and isolation of the native experimental Team face. Do not hand-edit inside the managed anchors. User-owned rows outside them are preserved with minimal text edits; an unowned conflicting dependency, link, or unrepresentable profile shape is refused rather than overwritten.

When upgrading a historical 1+1 installation, the installer removes only the old static/overlay byte shapes it can prove it owns. Similar-looking user rows are retained and reported. The dynamic `omo-agents` composition must be the single complete-product owner; duplicate static/dynamic owners are not a supported result.

Four `dsh.bundle` “plain dependency, not a profile layer” warnings are registered output at this pin. Do not add bundle metadata merely to silence them.

## 6. Backups, idempotence, and failure recovery

Before replacing an existing profile file, the installer prints a timestamped `.bak.<14-digit timestamp>` path and preserves the first original as `.bak.first`. It retains the newest three installer timestamped backups per profile file and never treats a user's unrelated backup name as its own. Backups may contain sensitive configuration: restrict access and redact before sharing.

Reinstalling the same verified artifact is idempotent: the existing release is re-verified, current links/faces are reconciled, and the managed section is replaced in place. Upgrades use the same controlled path with a new verified candidate.

A normal apply failure uses the installer's reverse-order recovery and exits **1** after reporting what was restored or revoked. If rollback itself cannot restore every named path, the installer exits **2**, says the rollback is **INCOMPLETE**, and deliberately preserves the release/scene for manual repair. Never describe `rc=2` as byte-for-byte recovery. Preserve the output, restore each named path from the matching `.bak.first` or timestamped backup, inspect all profile references, and only then consider removing the retained release/current.

The test-only `OMO_T7_FAIL_AT` and `OMO_T7_FAIL_ROLLBACK` controls exist for failure-matrix tests. Never use them in production.

### When the profile refuses a nested group row

If a `group:` row is **nested inside the `config:` list of a group row**, the Loader refuses the
composition: it prints `Duplicate agent preset: concerto` and **exits non-zero** before it touches
the profile, so a failed run of that shape leaves **not even a `.bak`** file behind. The three legal
group spellings are the short form `group: cordis:group`, the plugin-group form
`@deepseek-ai/cordis-plugin-group`, and a bare group id under `groups:`. Two other shapes look
scary but are ordinary plugin rows and never trigger the refusal: a row carrying `disabled: true`,
and a row that ships with its **own config id**. The fix is mechanical — **delete that nested row**.
The managed section writes group rows at the top level of the plugin list and never inside another
row's `config:` list, so the repaired file is produced by rerunning the installer, not by hand.

## 7. Successful output, first start, and health

Success output names the product root, `releases/current`, the two profile files, startup, routes, health/acceptance pointers, and undo guidance. Treat it as a map to the next checks, not as proof of a healthy model workflow; `exit 0` alone is insufficient.

Start with the same intended `HOME`, `DSH_HOME`, route environment, and web profile:

```bash
dsh --profile web
```

Open the full authenticated Web URL, create a session, and select **`concerto`**. Ten internal `OMO <Seat>` entries may also be visible under D32's transitional presentation; they are not separate products. Ask for a read-only `explore` delegation and verify the actual child route and `read` result.

`releases/current` is a text pointer, so resolve it before constructing the doctor path. The installed-artifact entry is `acceptance/doctor-lite.mjs`; the source-checkout entry is `scripts/doctor-lite.mjs`. These two entries have the same SHA-256 in the batch-4-tested candidate. Both accept `--cordis <path>` and `--json`, with `-h`/`--help` for usage; doctor-lite has **no `--profile` option**. Select a profile by passing its patch through `--cordis`:

```bash
CUR=$(cat "$OMO_INSTALL_ROOT/releases/current")
node "$OMO_INSTALL_ROOT/releases/$CUR/acceptance/doctor-lite.mjs" \
  --cordis "$DSH_HOME/profiles/web/cordis.patch.yml" --json
# Source-checkout equivalent:
node scripts/doctor-lite.mjs \
  --cordis "$DSH_HOME/profiles/web/cordis.patch.yml" --json
```

Within the installed-artifact closure, `subagent-config` is expected to SKIP (`validator imports impossible`) because the source `patches/` tree is not shipped; this is expected behavior, not a missing product capability. The source-checkout entry can perform that source-tree validation.

Confirm all 11 presets are free of `broken`; `[omo-agents]`, `[omo-hooks]`, `[omo-commands]`, `[omo-team]`, and `[lsp-mcp]` start; 14 hooks, six command faces, and 19 skills are present; required providers/models are registered and callable. Use the [full-running checklist](./user-guide.md) and [Manual Testing](./manual-testing.md), not a single boot marker.

## 8. Routes, telemetry, and production boundaries

Every seat has an `OMO_<SEAT>_PROVIDER` / `OMO_<SEAT>_MODEL` pair, listed in [User Guide §2](./user-guide.md). Set them in the environment launching DSH and restart. `sisyphus` and `explore` must have different complete provider+model pairs (AC-5), and `multimodal-looker` must remain image-capable. D28 keeps bounded same-route host retry; there is no automatic cross-seat/provider fallback.

`L2_SEAT_ROUTE_OVERRIDE`, `OMO_TEST_SEAT_ROUTE_OVERRIDE`, and `OMO_TEST_MOCKROLE*` are test-only, not installation recommendations. `OMO_ALLOW_UNTESTED_DSH=1` is a capped development experiment, never a production repair, and never crosses the tested ceiling.

The installer adds no telemetry SDK, reporting call, managed default-disable, or URL preflight (D31). The host defaults to `FEEDBACK_ONLY` and `https://dsh-otel-collector.deepseeksvc.com/v1/logs`: ordinary activity is not continuously uploaded, but explicit feedback without your own URL may send the preceding history prefix and context to that production collector. Hard-disable with either `DSH_TELEMETRY_MODE=DISABLED` or any non-empty `DSH_TELEMETRY_DISABLED` (including `0`/`false`). Deliberate opt-in requires both your own `DSH_TELEMETRY_OTLP_URL` and `DSH_TELEMETRY_MODE=FEEDBACK_ONLY`; authorized prefixes may be sent in periodic flushes or bounded shutdown drains. Dynamic destinations, body/redaction, flush/shutdown continuation, and zero upload after either hard disable remain T15 final-live items, not installation claims.

## 9. Upgrade, uninstall, LKG recovery, and channel rollback

- **Upgrade:** stop DSH; download and verify the new exact artifact; rerun with the same intended `HOME`, `DSH_HOME`, profile, and `OMO_INSTALL_ROOT`; inspect backups, pointer, links, managed rows, and a real boot.
- **Uninstall:** there is no separate declared uninstall command. Stop DSH and copy current user configuration first. Using the printed undo paths, restore the matching two profile backups or manually remove only the product MANAGED SECTION, four `link:` rows, and four product symlinks. After confirming no remaining profile reference, remove the selected version directory and `releases/current`. Never delete the whole patch, profile, or credentials. Merge later user edits instead of blindly overwriting them with an old backup.

Restoring the patch face can only ever select an **installer backup**: the pattern names the 14-digit timestamp the installer printed, never a bare wildcard.

```sh
cp "$(ls -1t "$DSH_HOME/profiles/<profile>/cordis.patch.yml.bak.[0-9]*" | head -n 1)" \
   "$DSH_HOME/profiles/<profile>/cordis.patch.yml"
```

Both sides of the copy are quoted because `DSH_HOME` may itself contain a space, while the glob metacharacters stay outside the quotes so the pattern still expands. Never restore from a `.bak` file the installer did not print, and prefer the newest installer backup over any older hand-made copy.
- **Recover an upgraded local installation:** rerun with the exact LKG artifact/manifest or restore verified matching backups, then verify pointer, four links/exports, user rows, and real behavior. A pointer change alone is not recovery.
- **Roll back the publication channel:** maintainers keep/restore moving `vX.Y` and Pages at LKG only after following the [release process](./release-process.md). Never rewrite an immutable `vX.Y.Z` tag or its assets. Channel rollback does not repair an already-upgraded local profile; perform local recovery separately.

If an explicitly chosen historical LKG is 1+1, record its reduced capabilities and ensure exactly one static/dynamic owner remains. Do not present that downgrade as the complete product.

## 10. Dry-run, network, offline, and local-source boundaries

- `install-concerto.sh` has **no installer `--dry-run` mode**. Its real artifact path performs verification and managed writes as described above.
- Downloading a published Release and its bootstrap installer requires network access. Once the exact tarball/manifest are local, the artifact installer does not download product files or need a checkout; curl remains a declared preflight dependency. This is not permission to delete the hash/manifest checks.
- Candidate preparation is maintainer work, not an end-user install path. T6's `node scripts/build-release-artifact.mjs --prepare-release X.Y.Z --dry-run` requires a git checkout/executable, writes nothing, and reports the pre-freeze parent plus a placeholder candidate name. It does not create a final commit/hash, run installation acceptance, publish, or prove remote assets exist. Real prepare requires a clean tracked tree and the same-source materialized pnpm store; missing store contents are not silently repaired by the installer.
- **`OMO_INSTALL_FROM_LOCAL` has different meanings on the two faces.** On the **complete-product artifact face** it is not a checkout/source selector: at most it is a redundant compatibility spelling beside a valid `OMO_INSTALL_ARTIFACT`, and it never turns a checkout into the product payload; use the artifact variable alone. On the **historical 1+1 declaration face**, the old development-only behavior still exists: `OMO_INSTALL_FROM_LOCAL=1` makes `stage_sources` copy `agent.cordis.yml` and `preset.yml` from `patches/omo-dsh/omo-agents-current/preset/` inside the current checkout instead of downloading them (installer source lines 27–35 and `stage_sources`, lines 2787–2802). That arm requires a checkout, cannot work through the curl one-liner, is only historical upgrade/test input, and must not be used to install or supplement the complete product artifact.

For command-by-command quickstart evidence and symptom→cause→recovery steps, continue to the [User Guide & FAQ](./user-guide.md). Release evidence and the distinction between dry-run and publication are defined in the [release process](./release-process.md).
