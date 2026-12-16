# `tests/e2e/fixtures/e2e-verdict-sanitized-sample.json`

**What it is**: the sanitized *structural* sample of the **live mock-LLM scenario set** — currently
**47 scenarios**, regenerated from the verdict JSON the e2e driver printed for a real run (P7-T14 批2
regenerated it from `.omo/evidence/p7t14/b2/e2e-verdict.json`; the P5-era 41-scenario archive is no
longer the source). It keeps a legal verdict shape and the per-scenario
`name / result / assertions / checks / failed`, and it strips everything run- or machine-specific:
- per scenario: `sessionId`, `logPath`, `childLogPath` (added in 批3 — a child session dump path is
  just as run-specific as the parent's), `timeline`, `composedLlmWiring`, plus any nested key ending
  in `Path`/`Dir`;
- inside kept free text (`detail`, assertion messages, `summary`): session ids (`sessionId=…`,
  `session-…`) → `<session>`, epoch stamps `at=<digits>` → `at=<epoch>`, UUIDs → `<uuid>`, session
  dump names (`*.jsonl`) → `<log>`, absolute paths → `<path>` (批3: dropping a key was not enough —
  the run identity also rode inside the prose; 批4 added the epoch and session-id VALUE forms, which
  were still changing the sample between runs);
- top level: `digestTarget`, `realDshUntouched` and the four candidate-binding fields
  (`boundGitHead / boundArtifactSha / boundArtifactPath / boundDshVersion / boundGeneratedAt`), so a
  stale binding can never ride the fixture into a scored run.
The stripping is declared inside the file itself (`sanitizedFrom`, `sanitizer.tool`,
`sanitizer.droppedTopLevel`, `sanitizer.droppedPerScenario` as a de-duplicated set, `reason`).

**What it is NOT**: evidence. It carries `notCurrentEvidence: true`, and per the arbitration
(`RULING.md`, echoed in `docs/plans/phase7-dev/phase7-tasks.md` §6 and in `acceptance/README.md`):

- **T14 must re-run the scenario set on the same final artifact.** Neither the archived verdict
  nor this sample may fill the **17** `SOURCE=e2e-scenarios` mappings.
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

**Regenerating it** (the only sanctioned path, P7-T14 批3):

```
node tests/e2e/drive.mjs …                       # or: pnpm test:e2e — capture the verdict JSON
node scripts/sanitize-e2e-verdict.mjs --from=<verdict.json|e2e log>   # writes this fixture
node scripts/sanitize-e2e-verdict.mjs --from=<verdict.json|e2e log> --check   # idempotence/drift
```

`--check` compares the **certified content**, not the provenance line. Two runs of the same scenario
set sanitize to the same bytes because the sanitizer labels the run-varying **values**, not only the
run-varying keys — session ids (`sessionId=…`, `session-…`), epoch stamps (`at=<digits>` →
`at=<epoch>`; added in 批4 because `team-task-claim.detail` carried `at=1797454210657` and an
unlabelled `sessionId=` across runs), UUIDs, `*.jsonl` dump names and absolute paths. So a
regeneration from another run prints `content-identical … only the provenance line (sanitizedFrom)
differs` and exits 0 — verified against two real verdicts (`.omo/evidence/p7t14/b2` and
`p7t14/b3` runs, rc=0) — while a structural change prints
`DRIFT … absent-from-fixture/stale-in-fixture` (or `the diff is inside the kept fields`) and exits 1.
The guarantee is therefore about the scenario set and its assertion/check texts, not about wall
clocks or session identity. The sanitizer refuses an empty `scenarios[]`.

Verify the residue contract two ways:

```
grep -n 'sessionId\|logPath\|childLogPath\|timeline' tests/e2e/fixtures/e2e-verdict-sanitized-sample.json   # only sanitizer labels allowed
node scripts/full-acceptance-drive.mjs --dry-run --mode=mock --evidence-root=<dir> | grep e2e-sample-internally-consistent
```

The second command runs the driver's own guard, which since 批3 also fails on **any** `/tmp/…`,
`/home/…`, `*.jsonl` or UUID inside `scenarios[]` — that is the guardrail that was blind before
(19 dump names and 7 session UUIDs had survived the earlier drop-by-key sanitization).
