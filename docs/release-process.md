# Release Process & Version Management

> Decision **D13** (2026-09-05), updated for the Phase 7 complete-product flow and **D34/D35** on 2026-12-17. Principles: **automation first**, **local-first cost**, and **the frozen candidate is the only thing that may be published**. 中文：[发布流程](./release-process_zh-CN.md)。

## 1. Parties, support, and source of truth

| Party | Role | Compatibility meaning | Version source |
|---|---|---|---|
| **our** — `oh-my-opendsh` | the single product | versioned, self-contained product artifact | immutable release tag and source commit |
| **dsh** — `@deepseek-ai/dsh` | runtime host | **runtime compatibility** | exact npm version and `dsh-v*` tag |
| **omo** — `oh-my-openagent` | semantic/vendor reference | **reference**, not a runtime dependency stream | frozen `v4.19.4` baseline under D14 |

The current exact runtime pin is **`0.2.2-rc.2`**. The CI installation also carries the bump-derived cutoff `--before=2026-11-12T17:10:58.765Z`; a future bump must regenerate and verify both tokens through `scripts/bump-dsh.sh`, not copy a historical cutoff. Windows/WSL remain excluded (D9). macOS remains a claimed target under D33 but requires its own real complete acceptance before release; Linux evidence cannot substitute for it.

[`.omo/compat.yaml`](../.omo/compat.yaml) is the sole matrix source. Run `node scripts/render-compat-matrix.mjs` after editing it; never hand-edit [`docs/compat-matrix.md`](./compat-matrix.md) or [`docs/compat-matrix_zh-CN.md`](./compat-matrix_zh-CN.md). A release requires the current row to be `tested`, but that label alone is not fresh live evidence.

The current row's evidence pointer, **`.omo/evidence/p7-l2/canonical.md`**, is a planned Phase 7 destination. Until T15 creates it, its absence is an expected release blocker, not a PASS. DP-4 freshness applies only to the **latest tested dsh row**; older tested rows are historical and freshness-exempt. The current `check-l2-evidence.mjs` checks existence, mtime freshness, and the canonical `**PASS — N passed, 0 failed` marker on that live row. Candidate commit/artifact/manifest/dsh equality is a separate mandatory source-binding check, not something to infer from mtime.

## 2. Version, artifact, and tag contract

- `package.json` carries full semver `X.Y.Z`; D13 chooses the version at release preparation.
- The implemented builder names its outputs **`oh-my-opendsh-<version>-<candidate-short-sha>.tar.gz`** and **`<artifact>.manifest.json`**. The manifest binds the full source commit, artifact/tar SHA-256, per-file inventory, dependency content hashes, lock stanzas, and the hash of the vendor-gate bytes that certified the candidate.
- Publication adds a companion SHA-256 file for the exact artifact bytes and a GitHub Release. The real candidate-keyed names and manifest are authoritative; documentation placeholders never justify rebuilding or renaming a certified artifact.
- The tarball contains the four `@oh-my-opendsh/omo-*` plugins, five consumed `@oh-my-opencode/*` vendor packages in the required sibling layout, materialized `node_modules`, licenses/notices, `cordis.yml`, and the formal `acceptance/` closure (fresh/full acceptance drivers, mock/fixtures, static gate, and doctor-lite). It does **not** contain `install-concerto.sh`; the bootstrap installer comes separately from the immutable raw tag. Unconsumed `hashline-core` is deliberately excluded.
- **D35:** installation verifies and links the bundled dependency closure. It must not run npm/pnpm install/update, fetch missing dependencies, or accept an `.ignored` tree. Dependency changes require a new prepare/build/verify cycle.
- **`vX.Y.Z` is immutable.** `vX.Y` and Pages are moving aliases. The immutable raw tag supplies only the bootstrap installer—not a copy inside the tarball; its embedded exact version resolves the matching Release payload. Aliases never select a different payload at runtime.
- **Order is normative:** immutable tag + artifact + SHA-256 + manifest + Release are installed and accepted first; only then may the minor alias and Pages move. Missing assets, stale content, timeout, or hash mismatch are failures, not warnings.

## 3. Vendor and upstream comparison

Every candidate build runs the vendor-integrity hook from the frozen source and records its byte hash. Release evidence must include:

1. `node scripts/vendor-manifest.mjs --json` for the repository inventory (the T12 reading: six packages, 454 files, zero violations);
2. the builder's five-package artifact inventory (425 files at the recorded baseline), keeping unconsumed `hashline-core` explicitly outside the product;
3. NOTICE/manifest agreement and declared secret-scan exceptions, with no post-candidate additions;
4. the fixed-tag OMO comparison. T12 recorded `v4.19.4`, commit/npm gitHead `b072d279110bdda2c6ac2525d0d24dc54d16148a`, and 321/321 verbatim upstream-tag files in `.omo/evidence/p7t12/`.

Vendored `AGENTS.md` relative-link defects are a verbatim boundary: do not repair upstream bytes or change manifest hashes to make the local link tree prettier. Explain the boundary to readers instead.

The weekly `check-compat-probes` sentinel reads **every dist-tag of both DSH and OMO**, compares the versions those tags point at with covered rows, and opens candidates only for uncovered newer versions. It does **not** read only `latest`, and it does **not** enumerate every historical published version. A frozen `--before` cutoff still needs deliberate bump review; the sentinel does not make a pin self-updating.

## 4. Gates and evidence layers

| Layer | Required content | When |
|---|---|---|
| L0/L1 | `scripts/ci-local.sh` eight gates, typecheck, unit, real-host mock e2e, doctor/license/static/docs/proofs | integrated candidate and every later recheck |
| Candidate artifact | build twice reproducibly where required; manifest/file/secret/vendor verification; candidate re-derivation | prepare and publish preflight |
| Fresh install | `scripts/fresh-install-drive.mjs` from the one named artifact, outside any checkout; full product, migration, rollback, cwd/restart/bundle cases | T14 and final release verification |
| Full mock | `scripts/full-acceptance-drive.mjs --mode mock …` with all registered IDs accounted for; no unexplained pending/red | T14 and final release verification |
| Final live | the same frozen candidate twice, with real models, real web/UI/platform legs, security scans, quickstart and FAQ evidence | **T15 only after T16 freezes the candidate** |
| Release recheck | `scripts/release-check.sh`, fresh-install, full mock, live evidence and source equality | T17 before any remote mutation |

Representative command shapes (replace placeholders with the actual frozen values):

```bash
FRESH_ARTIFACT=/absolute/path/to/<artifact>.tar.gz \
  node scripts/fresh-install-drive.mjs

node scripts/full-acceptance-drive.mjs \
  --mode mock \
  --candidate-artifact /absolute/path/to/<artifact>.tar.gz \
  --expect-artifact-sha <64-hex-sha256> \
  --evidence-root .omo/evidence/p7t14/full-mock

node scripts/full-acceptance-drive.mjs \
  --mode live \
  --candidate-artifact /absolute/path/to/<artifact>.tar.gz \
  --expect-artifact-sha <64-hex-sha256> \
  --evidence-root .omo/evidence/p7-l2/run1
```

Unknown arguments, missing modes/resources, empty check sets, and forged source inputs fail closed. Full-acceptance `--dry-run` validates the plan/registry/runtime faces; it does not certify a mock or live run. `--reanalyze --reanalyze-from <archive>` re-scores frozen evidence without turning a new candidate green.

Both final live runs must record the actual candidate commit, artifact SHA-256, manifest hash, and exact dsh. Any tracked change entering the artifact after the final live invalidates the runs: return to T16, refreeze, rebuild, and repeat both lives. A post-release closeout maintenance commit must not rebuild or replace the published artifact.

## 5. Prepare: freeze once, then build from that commit

The candidate primitive is `scripts/build-release-artifact.mjs`:

```bash
# Preview only; no file or git mutation.
node scripts/build-release-artifact.mjs --prepare-release X.Y.Z --dry-run

# Real prepare, after owner selection of X.Y.Z and a clean integrated tree.
node scripts/build-release-artifact.mjs --prepare-release X.Y.Z --out .omo/dist
```

Real prepare refuses a dirty tracked tree, changes **`package.json` only**, creates `release: X.Y.Z` with commit hooks honored, builds from that new commit, and writes the artifact/manifest plus `<artifact>.release.json`. The candidate short SHA in the artifact name is knowable only after that commit. The synchronized release-token set (compat, matrix, CHANGELOG, installer alias, Pages wrapper, and documentation) remains a release-owner checklist: this primitive does not run `release-bump.mjs`, and its dry-run does not certify those other tokens.

Prepare/build failure uses the guarded recovery path: before resetting to the parent it rechecks that HEAD is still the new candidate and no tracked bytes appeared during the freeze window. A moved HEAD or new tracked content is preserved for manual recovery; the tool must not swallow user work or bypass hooks.

Candidate verification commands are distinct:

```bash
node scripts/build-release-artifact.mjs --verify <manifest.json>
node scripts/build-release-artifact.mjs \
  --verify-candidate <manifest.json> --commit <full-candidate-sha>
node scripts/build-release-artifact.mjs --verify-publish <manifest.json>
```

`--verify` checks the artifact against its manifest. `--verify-candidate` re-derives from the frozen commit and checks source, gate bytes, store content, lock integrity, declared exceptions, and reproducibility; its default recheck uses a temporary directory. `--verify-publish` is **read-only verification**, not an upload: it requires HEAD == manifest source commit == release-sidecar candidate, a clean tracked tree, version agreement, ancestry, and unchanged artifact bytes. It cannot be combined with `--dry-run`.

The older `scripts/release.sh <version> --dry-run` separately previews `release-bump.mjs` and stops before gates/commit/tags/push/verification. Its normal pre-Phase-7 flow moves the alias before remote verification and has best-effort CDN/Pages warnings; that flow and `--no-push`/`--no-gh` are **not** substitutes for the Phase 7 immutable-candidate-first protocol. No single command currently proves the network publication steps below.

## 6. Publish: authorization and immutable candidate first

Only after the two final live runs and all T17 rechecks pass:

1. Confirm candidate HEAD, full commit, artifact SHA-256, manifest hash, exact dsh, and all tracked content are unchanged. Run the three verification commands above as applicable.
2. Obtain the owner's explicit real-release authorization. Do not run another bump and do not generate a replacement artifact.
3. On `main`, publish the already prepared candidate. Create immutable `vX.Y.Z`, upload the exact tarball/manifest/companion SHA-256, and create the GitHub Release. Keep `vX.Y` and Pages at LKG.
4. From the raw immutable-tag installer and exact Release assets, perform a real fresh install in a clean environment. Verify downloaded hashes and run fresh-install plus representative full acceptance. A marker-only check, `--no-push`, or `--no-gh` is not a release pass.
5. Only after that passes, move `vX.Y` and update Pages to the same candidate. Poll raw alias and `/install` within a bounded window; stale bytes, timeout, or missing assets fail the step.
6. Perform separate real installs through raw `vX.Y` and Pages `/install`; verify that both resolve the same installer bytes and candidate artifact hashes.
7. Merge the release commit back to `develop`. Make roadmap/task closeout a separate maintenance commit that does not rebuild the published artifact.

## 7. Two operational rollback paths

### A. Channel rollback to LKG

- If the immutable candidate fails **before** alias movement, leave `vX.Y` and Pages untouched at LKG and stop publication.
- If a moved alias/Pages fails, restore both to the prior LKG candidate under the same authorization and verify the restored real install. Never rewrite an immutable tag or overwrite its certified assets; a corrective release is a new version/candidate.
- If LKG is the historical 1+1 product, say explicitly that rollback is a capability downgrade. Remove the new managed composition so there is exactly one owner, retain user-owned rows, and do not present the rollback as the full Phase 7 product.

### B. Recovery of an already upgraded installation

- Keep the failed run's logs, manifest, backup paths, and named rollback failures; redact credentials before sharing evidence.
- Re-run the supported installer with the exact LKG artifact and manifest, or restore its verified backups. The installer's normal failure path rolls back pointer/package/links/profile changes in reverse order; an incomplete rollback exits distinctly and leaves named evidence for manual completion.
- Verify the `releases/current` pointer, four plugin links/exports or their intended LKG removal, profile composition, user-owned lines, and a real boot. Do not confuse moving a channel alias with repairing an already upgraded local profile; both require their own evidence.

## 8. Automation inventory and honest limits

| Tool | Actual role |
|---|---|
| `scripts/ci-local.sh` / `scripts/release-check.sh` | eight local gates; release-check adds the DP-4 latest-row L2 freshness/marker gate |
| `scripts/build-release-artifact.mjs` | reproducible artifact, candidate freeze/build, verification, guarded prepare recovery |
| `scripts/fresh-install-drive.mjs` | artifact-only clean installation and migration/rollback matrix |
| `scripts/full-acceptance-drive.mjs` | dry-run/mock/live/reanalyze acceptance with source-bound verdicts |
| `scripts/check-l2-evidence.mjs` | latest tested row freshness + canonical marker; older rows historical |
| `scripts/check-compat-probes.mjs` | all current dist-tags for DSH and OMO; not all historical versions |
| `scripts/bump-dsh.sh` | deliberate exact-version + verified-cutoff movement |

A green dry-run, a local marker, a stale matrix row, or a successful upload alone is never release authorization. The release unit is the same source commit and byte-identical artifact surviving preparation, two final lives, immutable installation, alias installation, and both rollback demonstrations.
