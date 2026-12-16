# `tests/e2e/fixtures/e2e-verdict-sanitized-sample.json`

**What it is**: the sanitized *structural* sample of the frozen L2 scenario verdict
(`.omo/evidence/p5t12/e2e-verdict-final.json`, 41 scenarios), rewritten so it can be version
controlled: it keeps a legal verdict shape and the per-scenario `name / result / assertions /
checks / failed`, and it strips everything that is run- or machine-specific — per scenario
`sessionId`, `logPath`, `timeline`, `composedLlmWiring`; top level `digestTarget`,
`realDshUntouched`. The stripping is declared inside the file itself
(`sanitizedFrom`, `sanitizer.droppedTopLevel`, `sanitizer.droppedPerScenario`, `reason`).

**What it is NOT**: evidence. It carries `notCurrentEvidence: true`, and per the arbitration
(`RULING.md`, echoed in `docs/plans/phase7-dev/phase7-tasks.md` §6 and in `acceptance/README.md`):

- **T14 must re-run the scenario set on the same final artifact.** Neither the archived verdict
  nor this sample may fill the 16 `SOURCE=e2e-scenarios` mappings.
- `--e2e-verdict` pointing at this file (or at the archive) is refused **by name**, and an injected
  verdict must carry `boundGitHead / boundArtifactSha / boundDshVersion / boundGeneratedAt` that
  match the run's own binding — so a stripped copy of this sample used as a "fresh verdict" goes
  red on the binding check, not green on the row names.

**What it is for**: parsing, registry wiring and anti-forgery negative tests — the driver's
`source-e2e-scenarios`, `e2e-sample-flagged-not-current` and `e2e-sample-internally-consistent`
rows check that it parses, that the flag is present, that `scenarioCounts.total` equals the number
of scenarios present, that every scenario status is recognised and agrees with the top-level
`result`, that no run-specific field reappears, and that every mapped scenario name is a real
scenario name. Tampering (flip a status, delete a scenario, rename a mapped scenario, drop
`scenarioCounts`) is covered by red legs in `tests/scripts/full-acceptance-drive.test.ts` via
`--e2e-sample <tampered copy>`.

**Regenerating it**: derive it mechanically from the frozen archive with the same drop-lists; the
file must keep `notCurrentEvidence: true` and re-declare its own drop-lists. Verify with
`grep -n 'sessionId\|logPath\|timeline' tests/e2e/fixtures/e2e-verdict-sanitized-sample.json` —
the only allowed hits are the sanitizer's own dropped-key labels.
