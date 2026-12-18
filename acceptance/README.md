# `acceptance/` — what ships, and what it can prove from inside a release

This directory is assembled by `scripts/build-release-artifact.mjs` (`ACCEPTANCE_CLOSURE`), not
hand-copied. It exists so an unpacked release can answer one narrow question without the
repository: **is the acceptance wiring intact?** — registry parses, plan table parses, mappings
name real witnesses, the sanitized sample parses, and the runtime faces still behave.

## Usage from an unpacked artifact

```sh
node acceptance/full-acceptance-drive.mjs --dry-run --mode=mock     # wiring check, rc 0
node acceptance/full-acceptance-drive.mjs --mode=mock \
  --sources=static --only=HOOK-1 --static-archive=<candidate log>   # scored ONLY with a bound archive
node acceptance/full-acceptance-drive.mjs --mode=mock --e2e-verdict=<candidate verdict> # scored ONLY with a bound verdict
```

Files shipped: `full-acceptance-drive.mjs` (the driver), `fresh-install-drive.mjs` (frozen T9
install driver), `mock-llm-server.mjs` (mock channel), `phase7-tasks.md` (the §6 ID authority the
driver parses), `e2e-verdict-sanitized-sample.json` (structural sample, `notCurrentEvidence=true`),
and the census gate with its import closure (`verify-concerto-static.mjs`, `doctor-lite.mjs`,
`doctor-lite-core.ts`, `ast-grep-module-specifiers.mjs`).

## Division of labour (registered in the driver, in `verdict.json`, and in the plan)

| Face | Authority | From inside the artifact |
| --- | --- | --- |
| `SOURCE=static` census (44 rows) | **T14 ci-local**, executed in the repository on the same candidate | `NO_RUN: REPOSITORY_SOURCE_FACE_NOT_IN_ARTIFACT` in dry-run; scored mode is RED unless this candidate's census log is injected with `--static-archive` |
| `SOURCE=e2e-scenarios` (16 mappings) | **T14**, the scenario set re-run on the final artifact | RED unless the fresh verdict is injected with `--e2e-verdict`; the sample and the archived P5 verdict never certify |
| `SOURCE=t9`, `SOURCE=vitest`, `SOURCE=log` | repository suites | runtime faces only; `--sources=` names what was not run |

A **green T14 run exists only in the repository**, on the candidate commit, with the census gate,
the family suites and the scenario set executed there. From an unpacked release this driver
reaches dry-run/NO_RUN plus the runtime faces — that is by design, and it is emitted as named
`NO_RUN`/red rows rather than a green shortcut.

## Injected archives must be bound

Both `--e2e-verdict <file>` and `--static-archive <file>` are compared field by field against this
run's own binding (`git rev-parse HEAD`, the measured artifact SHA-256, the installed dsh version):

```json
{ "boundGitHead": "<commit>", "boundArtifactSha": "<sha256>", "boundDshVersion": "<version>", "boundGeneratedAt": "<ISO8601>" }
```

The static census log cannot carry that header (its output format is pinned), so the binding lives
in a sidecar: `<archive>.binding.json`. Missing field, wrong commit, wrong artifact SHA, wrong dsh
version, or a timestamp older than the candidate commit ⇒ named red
(`E2E_VERDICT_NOT_CURRENT` / `STATIC_ARCHIVE_NOT_CURRENT`), the run exits non-zero and the
`canonical-verdict-marker` stays unissued. Row names alone are never accepted as evidence.
