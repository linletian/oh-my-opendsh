# Compatibility Matrix

> Machine-rendered from [`.omo/compat.yaml`](../.omo/compat.yaml) — the single source of truth. Do not hand-edit this file: edit the YAML, then run `node scripts/render-compat-matrix.mjs` — the docs-consistency gate and `scripts/release.sh` re-render automatically.

## Three parties

| Party | Role | Version source | How it is probed |
|---|---|---|---|
| **our** — `oh-my-opendsh` | what we ship | git tags `vX.Y.Z` (immutable) + moving alias `vX.Y` (what the installer pins) | every release = one new ✅ row |
| **dsh** — `@deepseek-ai/dsh` | the runtime we run on | npm registry / git tags `dsh-v*` | locally via `scripts/compat-probe.sh` + weekly `compat-probe` workflow opens an issue |
| **omo** — `oh-my-openagent` | architecture blueprint (conductor/explore semantics) | npm registry | awareness only: weekly workflow flags new versions for review (no runtime coupling) |

Status legend: ✅ tested · 🔬 untested · ❌ broken · 🪦 dropped.
**Release gate: the row a release is made on must be ✅.**

## Tested combinations

| our | dsh | omo | date | evidence (local file) |
|---|---|---|---|---|
| unreleased | 0.2.2-rc.2 | 4.19.4 | 2026-12-06 | `.omo/evidence/p7-l2/canonical.md` |
| 0.2.1 | 0.1.5-rc.1 | 4.19.4 | 2026-09-10 | `.omo/evidence/concerto-verify-dsh-0.1.5-rc.1.md` |
| 0.2.0 | 0.1.5-rc.1 | 4.19.4 | 2026-09-10 | `.omo/evidence/concerto-verify-dsh-0.1.5-rc.1.md` |
| 0.1.1 | 0.1.0-rc.6 | 4.19.4 | 2026-09-04 | `.omo/evidence/concerto-current-dsh-verify.md` |
| 0.1.0 | 0.1.0-rc.6 | 4.19.4 (architecture reference) | 2026-09-04 | `.omo/evidence/concerto-current-dsh-verify.md` |

> unreleased — phase 6.5 target runtime — TESTED at the T12b activation flip; since DP-1' (ARB-4 D1-A, 2026-12-10) this row is also the installer's EXACT SUPPORT PIN: in the single-form child-preset world it is the ONLY version the installer installs on the default path, every other version is refused by name before any write (upgrade command printed), and the dev override (OMO_ALLOW_UNTESTED_DSH=1) admits only versions at/below the TESTED_MAX ceiling — which equals this pin — with a loud warning. Static review report: docs/dsh-0.2.2-rc.2-review_zh-CN.md; the T0 isolated probe tree / DSH_HOME evidence: .omo/evidence/p65t0/; The evidence column is the PLANNED Phase 7 canonical path, not a fresh-PASS claim: T15/T17 must create and source-bind it to the frozen candidate before release; the superseded 2026-12-06 Phase 6.5 record is .omo/evidence/p65t12b/l2-flip/l2-rc2.md. The global dsh is 0.2.2-rc.2 from this flip on (npm i -g, verified by `dsh --version`). npm next/latest (measured 2026-12-07) are 0.2.2-rc.5 — above the pin, refused by name at the gate even under the override; installing this row's supported target must name it explicitly (@deepseek-ai/dsh@0.2.2-rc.2). Dist-tag drift is registered weekly by the check-compat-probes sentinel; the auxiliary rows below are support-refused by default and watched by the same sentinel
> 0.2.1 — released v0.2 (release.sh)
> 0.2.0 — released 0.2.0 (v0.2 line; release.sh upgraded the develop row in place) — L2 real-model manual verification (17/17 from raw session logs) + L1 green (104 unit / doctor-lite 4-4 with 16 rows schema-checked / static 10-10 / docs 7-7 / e2e 4-4) — the 2026-09-10 upgrade. Verified on the released installer path (static preset in $DSH_HOME/.agent-presets, no plugin). Note: toolFilter/maxDepth are tool-layer guardrails, not a capability boundary — S3/S4 were bypassed through the explore child's own bash and ACCEPTED under the R5 threat model (mvp-pitfalls §8 P-21)
> 0.1.1 — released v0.1 (release.sh)
> 0.1.0 — current-DSH runtime re-verification: concerto_verify 22/22 PASS

## Untested (registered, awaiting probe)

| dsh | omo | since | note |
|---|---|---|---|
| 0.2.0-rc.2 | 4.19.4 | 2026-12-10 | DROPPED/BROKEN historical caliber — migrated out of `tested:` by F4 (ARB-4 R1-2/D1-A). It WAS tested at commit 2323658 (CI run 37476903377, 8/8 gates green — that record stays true FOR THE CODE AT THAT COMMIT, not for the single-form child-preset HEAD): on today's HEAD the runtime is single-form-incompatible since T12b (startActivation-only host; the legacy render path was deleted), and the installer REFUSES this version by name before any write — install dsh 0.2.2-rc.2 instead (`npm i -g @deepseek-ai/dsh@0.2.2-rc.2`). The former tested-row fields (our: unreleased, date: 2026-10-06, evidence: CI run 37476903377 / .omo/evidence/p45t13/T13-cleanup.md) are preserved here so the old evidence keeps pointing at the commit it proved |
| 0.1.2-rc.1 | 4.19.4 | 2026-09-05 | static review done (docs/archived/dsh-0.1.2-review); runtime probe pending via scripts/compat-probe.sh; gates the D7 CI pin flip (PRD §12) — SUPERSEDED by 0.1.5-rc.1, retained as the historical record |
| 0.2.2-rc.1 | 4.19.4 | 2026-11-12 | npm latest at T0 — an implicit-latest install lands HERE, not on the rc.2 target (plan §T0 第 1 条); registered for awareness, no adapt probe (T0 discipline: probe only in the isolated rc.2 tree). HISTORICAL QUALIFIER: the present-tense 'lands HERE' was true AT T0 (2026-11-12); since 2026-11-18 — 0.2.2-rc.5 published 2026-11-18T13:17:23.604Z — latest = next = 0.2.2-rc.5, ABOVE the tested bound, so an implicit-latest install is refused by name at the guard (rc=1, nothing written) and lands nowhere; raw npm view in .omo/evidence/p65t12b/flip-fix2/fix2-npm-disttags.raw |
| 0.2.2-alpha.3 | 4.19.4 | 2026-11-12 | npm alpha dist-tag at T0 — same 0.2.2 family below rc.1; registered for awareness, no adapt probe |
| 0.2.1-rc.5 | 4.19.4 | 2026-11-12 | historical /tmp/dsh021 install tree — replay reference only, no adapt probe (plan §T0 第 3 条) |

## How to update

1. Edit `.omo/compat.yaml` (probe passed → add a `tested` row; upstream published a new version → add `untested` rows; the weekly workflow will remind you).
2. Run `node scripts/render-compat-matrix.mjs`.
3. Full process: [release process](./release-process.md) / [发布流程](./release-process_zh-CN.md)
