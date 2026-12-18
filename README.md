# oh-my-opendsh

> A complete OMO-style multi-agent engineering product running on DeepSeek Harness (DSH).

[![License: MIT OR SUL-1.0](https://img.shields.io/badge/license-MIT%20OR%20SUL--1.0-blue.svg)](./LICENSES/oh-my-openagent.LICENSE.md)
[![Framework: DSH MIT](https://img.shields.io/badge/framework-DSH%20MIT-green)](https://github.com/deepseek-ai/deepseek-harness)
[![Upstream OMO: SUL-1.0](https://img.shields.io/badge/upstream%20OMO-SUL--1.0-orange)](https://github.com/code-yeongyu/oh-my-openagent)

**Read first:** [User Guide & FAQ](./docs/user-guide.md) · [中文使用说明与 FAQ](./docs/user-guide_zh-CN.md) · [中文 README](./README_zh-CN.md).
The guide covers installation, all 22 route overrides, daily workflows, operations, recovery, and the [FAQ](./docs/user-guide.md#5-faq). This README is the product map, not a substitute for those procedures.

## Why oh-my-opendsh

No single model is best at retrieval, reasoning, implementation, visual inspection, and critical review at once. oh-my-opendsh makes a specialized agent team the default: a conductor delegates to narrowly scoped seats, each with an explicit provider/model route and tool boundary. The implementation uses DSH-native composition and activation surfaces plus four project plugins; it is not a standalone agent runtime.

The OMO semantic reference is **v4.19.4** (D14). Selected upstream source is vendored with license and attribution records; the product has no runtime dependency on an OMO npm package stream.

## What the complete product includes

- **11 presets:** the `concerto` conductor (`sisyphus` route) plus ten internal delegation presets: `explore`, `hephaestus`, `oracle`, `librarian`, `plan-consultant`, `plan-reviewer`, `atlas`, `multimodal-looker`, `sisyphus-junior`, and `prometheus`.
- **Four project plugins:** `omo-agents`, `omo-hooks`, `omo-commands`, and `omo-team`, with 14 ported hooks, six command faces, and 19 vendored skills.
- **Six command faces:** `/ulw-execute`, `/ulw-plan` (a native skill gesture), `/hyperplan`, `/stop-continuation`, `/handoff`, and `/remove-ai-slops`.
- **Team workflows:** two-worker membership, task dependencies, lead/member messaging, shutdown, deletion, restart recovery, and explicit best-effort delivery limits.
- **Engineering tools:** LSP over the DSH-bundled MCP client, pinned ast-grep 0.43.0 provisioning, Web search/fetch, native guarded editing, and image-aware inspection.
- **A verified release closure:** production `node_modules`, vendor links, plugin entry points, licenses/notices, and formal acceptance tools ship inside the candidate artifact (D35).

A name in the preset picker or a plausible model answer is not proof that the complete product is healthy. Use the [full-running checklist](./docs/user-guide.md) and inspect real child sessions, routes, tool calls, and results.

## Requirements

| Item | Supported installation baseline |
|---|---|
| DSH | **Exactly `0.2.2-rc.2`**; other rc/stable versions and `latest` are not supported installation targets |
| Node | `>=24.0.0` |
| pnpm | `>=9.0.0`; the installer runs only `pnpm --version` |
| Auxiliary tools | curl `>=7.66.0`, python3 `>=3.9.0`, PyYAML `>=6.0.0`, and POSIX tools including `mktemp`, `sed`, and `cut` |
| Credentials | Configure the providers you actually use; a typical DeepSeek deployment needs `DEEPSEEK_API_KEY`. Never print secret values |
| Platform | Linux x86_64 has the existing baseline. macOS remains a support target but needs its own final acceptance. Windows/WSL are unsupported (D9/D33) |

Install the exact runtime and inspect the dependency probes:

```bash
npm install --global @deepseek-ai/dsh@0.2.2-rc.2 \
  --before=2026-11-12T17:10:58.765Z
dsh --version
node --version
pnpm --version
curl --version
python3 -c 'import sys, yaml; print(sys.version.split()[0], yaml.__version__)'
```

The `--before` cutoff belongs to this verified pin; do not copy it blindly to a future runtime.

## Install the complete product

The complete-product entry is **`OMO_INSTALL_ARTIFACT` pointing to a built, candidate-keyed `.tar.gz`**. Obtain its matching `.manifest.json` and companion SHA-256 from the same immutable GitHub Release, verify the download, and keep the real asset names:

```bash
export DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
export OMO_INSTALL_ROOT="${OMO_INSTALL_ROOT:-$HOME/.omo/opendsh}"
export OMO_INSTALL_ARTIFACT=/absolute/path/to/oh-my-opendsh-<version>-<candidate>.tar.gz
export OMO_INSTALL_MANIFEST=/absolute/path/to/oh-my-opendsh-<version>-<candidate>.tar.gz.manifest.json
bash /absolute/path/to/install-concerto.sh
```

The installer checks the runtime, dependencies, artifact identity/hash, per-file manifest, frozen production dependencies, vendor links, and plugin exports. It stages before promotion, maintains a dedicated `releases/` root, and updates only product-owned profile faces. **It never runs npm/pnpm install/update, fetches missing production dependencies, or implicitly runs `pip install` (D35).**

This source tree does not claim that a Phase 7 Release is already published. For immutable-tag versus moving-alias rules, exact download commands, the pre-write checklist, and local-candidate instructions, follow [Installing the Complete Concerto Product](./docs/install-concerto.md) ([中文](./docs/install-concerto_zh-CN.md)).

The `v0.3` alias and online two-hop installation take effect only after formal release (T17); until then, use an immutable tag or a local artifact for installation.

## Start, configure, and use

```bash
dsh --profile web
```

Open the full authenticated Web URL, create a session, and select **`concerto`**. Ten internal `OMO <Seat>` presets may also be visible under the transitional D32 presentation; they are not ten separate products. Then ask for a read-only `explore` delegation and verify its real `read` evidence and route.

Each seat has an `OMO_<SEAT>_PROVIDER` / `OMO_<SEAT>_MODEL` pair. For example:

```bash
export OMO_SISYPHUS_PROVIDER=deepseek-official
export OMO_SISYPHUS_MODEL=deepseek-v4-pro
export OMO_EXPLORE_PROVIDER=deepseek
export OMO_EXPLORE_MODEL=deepseek-flash
```

Set overrides in the environment that launches DSH and restart. The complete `sisyphus` and `explore` provider+model pairs must differ (AC-5); `multimodal-looker` must remain image-capable. There is no automatic cross-seat or cross-provider fallback (D28). The full 11-seat/22-variable table, Web endpoints, LSP servers, ast-grep, and daily examples are in [User Guide §2–§3](./docs/user-guide.md).

`L2_SEAT_ROUTE_OVERRIDE`, `OMO_TEST_SEAT_ROUTE_OVERRIDE`, and `OMO_TEST_MOCKROLE*` are test-only controls, not production recommendations. In particular, `team_create` consumes seat overrides only behind the explicit D26 test gate.

## Telemetry, bundles, and platform boundaries

- **Telemetry has a measured host boundary (D31).** This product adds no analytics SDK or reporting call. The host nevertheless defaults to `FEEDBACK_ONLY` and the production collector `https://dsh-otel-collector.deepseeksvc.com/v1/logs`: ordinary activity is not continuously uploaded, but explicit feedback may send the preceding history prefix and context there if you have not set your own URL. Hard-disable with either `DSH_TELEMETRY_MODE=DISABLED` or any non-empty `DSH_TELEMETRY_DISABLED`. Deliberate opt-in requires both your own `DSH_TELEMETRY_OTLP_URL` and `DSH_TELEMETRY_MODE=FEEDBACK_ONLY`. Actual feedback/redaction/flush behavior remains T15 evidence; see the [telemetry configuration and limits](./docs/user-guide.md).
- **Bundle topology is deliberately narrow.** Only `@deepseek-ai/dsh-base` + `@deepseek-ai/dsh-web-app` is accepted. Other bundle combinations are refused by name before profile writes; the installer does not silently remove them or degrade to a partial product. Codex/Claude Code delegation bundles are outside the supported topology.
- **Release and platform evidence are separate (D33/D34).** Product payload comes from a candidate-keyed GitHub Release; immutable tags/assets precede moving `vX.Y` and Pages aliases. Linux evidence does not prove macOS, and a pure-JavaScript closure does not imply future native/platform support.

## Upgrade, uninstall, and recovery

Stop DSH before changing an installation. Reinstall or upgrade only with a verified artifact, the same intended `HOME`/`DSH_HOME`/profile, and the same install root. An existing release is re-verified rather than trusted; dependency changes require a new candidate.

For uninstall, preserve user configuration and use the installer's printed backup/undo paths: restore or merge the matching profile backups, remove only the product MANAGED SECTION and four product links, then remove the selected release/current pointer. Do not delete the whole profile patch or credentials.

A clean reverse-order failure recovery (`rc=1`) differs from **incomplete rollback (`rc=2`)**. On `rc=2`, preserve the scene and manually restore every named path before claiming recovery. Channel rollback and recovery of an already-upgraded local installation are separate operations. Follow [installation recovery](./docs/install-concerto.md), [User Guide operations](./docs/user-guide.md), and the [FAQ](./docs/user-guide.md#5-faq).

## Current Status

🟢 The complete-product implementation, artifact builder, installer, and tracked acceptance drivers are present. The **CI pin** is **0.2.2-rc.2**; the compat `tested` dsh upper bound is **0.2.2-rc.2**, and that exact version is the only supported default installation target.

The repository version is **0.3.0** and the current channel alias is **`v0.3`**. The candidate is frozen (**`e7a70ba`** / artifact SHA-256 **`f2a6539c…`**); this page still does not claim canonical L2 evidence (T15), macOS final acceptance evidence, or formal Phase 7 Release publication (T17). Historical 1+1/static-preset material is a migration or explicitly downgraded LKG input only, not the current product definition.

Existing mock e2e behavior references include `roster-parade`, `atlas-nested-delegation`, `explore-write-denied`, `host-global-restriction`, `team-create-and-message`, `team-task-claim`, `team-teardown-no-orphans`, `lsp-definition-double-roundtrip`, `ast-grep-sg-via-bash`, and `web-search-fetch-roundtrip`. These scenario names identify regression coverage; they are not substitutes for final live acceptance. See [Manual Testing](./docs/manual-testing.md) ([中文](./docs/manual-testing_zh-CN.md)).

## Project references

- Decisions and recorded differences: [English](./docs/decisions.md) / [中文](./docs/decisions_zh-CN.md)
- Compatibility matrix: [English](./docs/compat-matrix.md) / [中文](./docs/compat-matrix_zh-CN.md)
- Release process and evidence rules: [English](./docs/release-process.md) / [中文](./docs/release-process_zh-CN.md)
- Roadmap: [English](./docs/roadmap.md) / [中文](./docs/roadmap_zh-CN.md)
- Changelog: [CHANGELOG.md](./CHANGELOG.md)

## Acknowledgements and license

- [code-yeongyu/oh-my-openagent](https://github.com/code-yeongyu/oh-my-openagent) — OMO design and vendored semantic source.
- [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) — the DSH plugin host.
- [can1357/oh-my-pi](https://github.com/can1357/oh-my-pi) — origin of the hashline concept.
- [obra/superpowers](https://github.com/obra/superpowers) — inspiration for cross-harness skills.

Framework code is MIT; applicable vendored OMO source remains under SUL-1.0. The project is distributed under **MIT OR SUL-1.0**, preserves the [OMO license text](./LICENSES/oh-my-openagent.LICENSE.md) and [third-party notices](./THIRD_PARTY_NOTICES.md), and conducts no commercial distribution.
