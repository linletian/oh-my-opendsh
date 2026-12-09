// P5-T3 — the omo-team boot-marker formats + the registration loop's
// loud-but-non-fatal behaviour (plan §4.2; task P5-T3).
//
// WHY THE MARKER STRINGS BELOW ARE HARD-CODED. These lines are probe anchors:
// scripts/cold-start.sh and scripts/concerto-mode-probe.sh grep them out of a
// real boot log, and tests/e2e/drive.mjs's `pluginLoaded` analysis matches the
// prefix. A test that derived its expectation from the formatter would agree
// with ANY drift and prove nothing, so the exact summary line is transcribed by
// hand — exactly like tests/omo-commands/boot-markers.test.ts transcribes its
// `[omo-commands] loaded: manifest <N> entries (…)` line (whose `<N>` is left
// abstract THERE on purpose; the literal BELOW is this file's census, hand-placed
// precisely so that a flip has to turn it red in the same commit). The
// transcription doubles as the "counts are derived, not hard-coded" assertion: a
// hard-coded count INSIDE the plugin could not move at all.
//
// If a row flips status or a registrar lands, THIS file must be edited in the
// same commit — that is the intended friction. What IS an invariant and is
// therefore named: the status field ORDER is TEAM_MANIFEST_STATUSES =
// pending, ported, recorded (manifest.ts), so the line stays diffable across
// boots.
//
// The `.ts` extension in the import paths is load-bearing (Node 24
// type-stripping does no specifier resolution; see the plugin's index.ts).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  TEAM_MANIFEST,
  TEAM_MANIFEST_STATUSES,
  type TeamManifestEntry,
} from '../../patches/omo-dsh/omo-team/src/manifest.ts'
import {
  describeError,
  formatLoadedSummaryLine,
  formatManifestValidationFailedLine,
  formatTeamBootResumeLine,
  formatTeamSurfaceFailedLine,
  formatTeamSurfaceRegisteredLine,
} from '../../patches/omo-dsh/omo-team/src/boot-markers.ts'
import {
  runTeamRegistrations,
  TEAM_REGISTRARS,
  type TeamRegistrationContext,
} from '../../patches/omo-dsh/omo-team/src/index.ts'

/**
 * The exact summary line a real boot logs, transcribed by hand.
 *
 * WHY THE CENSUS IS NOT REPEATED IN PROSE. How the rows split between the three
 * statuses, and how many registrars landed, are DERIVED at boot — the first from
 * TEAM_MANIFEST (via manifest.ts's `formatLoadedSummaryLine`, consumed by
 * boot-markers.ts), the second from the registration loop's own outcome — and the
 * whole rendered line is re-derived from the plugin's own modules by
 * scripts/concerto-mode-probe.sh at probe time. The literal BELOW is the
 * census — hand-placed here so a flip turns it red in the same commit, while the
 * derivation it stands in for never needs an edit.
 */
const EXPECTED_SUMMARY_LINE =
  '[omo-team] loaded: manifest 24 entries (pending=0, ported=22, recorded=2) — 22/24 team surfaces registered'

/**
 * P5-T5 landed the FIRST registrar (`team_create`); P5-T6 added the second
 * (`team_send_message`); **P5-T7 adds five** — `team_delete`,
 * `team_shutdown_request`, `team_approve_shutdown`, `team_reject_shutdown`,
 * `team_status`; P5-T8b added the task-board quartet; **P5-T9 adds the
 * twelfth** — `stop-continuation-team` (manifest row ⑰: the read-only member
 * query surface the omo-hooks stop-continuation guard consumes; the row's
 * nativeFace — the guard's team branch — lives in omo-hooks and registers
 * nothing HERE, which is exactly why the row's omo-team-visible half IS this
 * registrar); **P5-T12 adds rows ⑭/㉔** — `team-keyword-injection` (the slot's
 * boot-time integrity gate + machine-readable registration contract face over the
 * vendored team.md; the injection itself is omo-hooks' nativeFace, registered
 * nowhere else — the row's omo-team-visible half IS this registrar, the same
 * split as row ⑰) and `vendor-team-prompts` (the vendor integrity gate over both
 * prompts-team files + the lead run-protocol archive face); **P5-T13 adds rows
 * ⑮/⑯** — `hyperplan-upgrade` and `remove-ai-slops-team-addendum` (the two
 * presence faces over the eleven tool rows that the omo-commands hyperplan /
 * remove-ai-slops handlers read lazily per invocation; the consumer text lives
 * in omo-commands and consumes nothing HERE — the rows' omo-team-visible half
 * IS these two registrars, the same split as rows ⑭/⑰); **P5-T15 adds rows
 * ⑱–㉓** — the six `vendor-team-core-*` vendor integrity gates (the rows whose
 * bytes landed at T8a and were consumed at T8b; their omo-team-visible half is
 * the per-row sha gate over `vendor/team-core/`, one face per row under six
 * distinct service names — the same split as row ㉔, one registrar per row so
 * the `<r>` half counts six and not one) — so the honest `<r>`
 * is 22 and the pinned line above carries
 * it, in MANIFEST ROSTER ORDER (the loop iterates the roster, not this list;
 * the list mirrors it so a reorder turns the boot-line test red). The flip of
 * this list and of the pinned line is the SAME-commit friction the T3 comment
 * predicted: the rows flipped status in manifest.ts, the registrars landed in
 * TEAM_REGISTRARS, and both halves meet in the line the probe re-derives
 * without an edit (scripts/concerto-mode-probe.sh). Ids are resolved through a
 * lookup that throws on a renamed id (a rename must fail HERE, not silently
 * register less).
 */
const REAL_REGISTERED_IDS: readonly string[] = [
  'team_create',
  'team_delete',
  'team_shutdown_request',
  'team_approve_shutdown',
  'team_reject_shutdown',
  'team_send_message',
  'team_task_create',
  'team_task_list',
  'team_task_update',
  'team_task_get',
  'team_status',
  'team-keyword-injection',
  'hyperplan-upgrade',
  'remove-ai-slops-team-addendum',
  'stop-continuation-team',
  'vendor-team-core-types',
  'vendor-team-core-member-parser',
  'vendor-team-core-team-registry',
  'vendor-team-core-team-tasklist',
  'vendor-team-core-team-state-store',
  'vendor-team-core-closure',
  'vendor-team-prompts',
]

function registeredRows(ids: readonly string[]): TeamManifestEntry[] {
  return ids.map((id) => {
    const found = TEAM_MANIFEST.find((entry) => entry.id === id)
    if (found === undefined) throw new Error(`no manifest row named ${id} — the id changed, update the pinned line`)
    return found
  })
}

/**
 * A legal manifest row with one field overridden — widened on purpose so these
 * tests can construct rosters the real table does not contain (mixed statuses, a
 * single-row roster). The shape mirrors tests/omo-team/manifest.test.ts's rows;
 * only the fields the formatter and the loop read matter here.
 */
function row(overrides: Partial<TeamManifestEntry> = {}): TeamManifestEntry {
  return {
    id: 'fixture-team-surface',
    upstreamSources: ['packages/team-core/src/fixture.ts'],
    nativeFace: 'fixture native face',
    disposition: 'ported',
    e2eScenario: 'team-create-and-message',
    status: 'pending',
    summary: 'fixture summary',
    ...overrides,
  }
}

/**
 * A roster validateManifest ACCEPTS: EXPECTED_TEAM_MANIFEST_COUNT unique-id
 * legal rows, with per-index overrides applied. The loop validates before it
 * registers (the omo-commands contract), so every loop test needs a
 * full-length table — which is also why the negative validation test feeds a
 * SHORT one and pins the withheld summary.
 */
function fullRoster(overrides: ReadonlyArray<Partial<TeamManifestEntry>> = []): TeamManifestEntry[] {
  return Array.from({ length: 24 }, (_, index) => {
    const override = overrides[index] ?? {}
    return row({ id: `fixture-surface-${index}`, ...override })
  })
}

/**
 * The loop's ctx stand-in. P5-T3 widened nothing (every member optional, the
 * registry empty); P5-T5 promoted `on` + `subagents` to REQUIRED (index.ts's
 * promotion pair); P5-T6 promoted `agents` and widened `subagents` with
 * `sendMessage` (the same pair, exercised a second time) — so the stand-in
 * carries inert stubs of exactly those: `on` records nothing and hands back a
 * disposer, `subagents` throws on any call, `agents.get` answers `undefined`
 * (a loop test that really resolved a live Agent would be the bug this stub
 * catches). Tests override either member when they need to observe more.
 */
const provided = new Map<string, unknown>()
function ctx(overrides: Partial<TeamRegistrationContext> = {}): TeamRegistrationContext {
  return {
    on: (_event, _listener) => () => {},
    subagents: {
      // T12b-B1a 单形：startContinuable/drainContinuableChildren 已随通道收窄删除。
      interrupt: () => {
        throw new Error('ctx-stub: interrupt must not be called by a registration-loop test')
      },
      startActivation: async () => {
        throw new Error('ctx-stub: startActivation must not be called by a registration-loop test')
      },
      drainDescendants: async () => {
        throw new Error('ctx-stub: drainDescendants must not be called by a registration-loop test')
      },
      sendMessage: async () => {
        throw new Error('ctx-stub: sendMessage must not be called by a registration-loop test')
      },
    },
    agents: {
      get: () => undefined,
    },
    // P5-T9: the `stop-continuation-team` registrar publishes through
    // ctx.provide — the fixture answers like a real fiber (the service lands
    // in a map a test can inspect; the disposer is the fiber's to collect).
    provide: (name: string, service: unknown) => {
      provided.set(name, service)
      return () => {
        provided.delete(name)
      }
    },
    ...overrides,
  }
}

// CI-TIMEOUT-MARGIN (CITO-1): these suites await REAL async dispatch (settle /
// claim / release / cold-resume). On the CI runner the same test that runs in
// hundreds of ms locally stalled past the 5000ms vitest default (push run
// 48305942456 gate 2: 10 red, 5001-6478ms). The ceiling is raised to 20_000ms
// = 4x the default on EVERY top-level suite here; ceilings only - no judgement,
// no assertion, no test name is touched. vitest 4.1.11 propagates a suite
// option to every test it collects (runner: inherit repeats, retry, timeout
// from suite), so one option per top-level describe covers the whole file.
describe('P5-T3 formatLoadedSummaryLine — the ONE summary line a boot logs', { timeout: 20_000 }, async () => {
  it('renders the REAL manifest as the hard-coded line above', async () => {
    // The single most load-bearing assertion in this file: it pins what
    // cold-start.sh and the probe will look for.
    expect(formatLoadedSummaryLine(TEAM_MANIFEST, registeredRows(REAL_REGISTERED_IDS))).toBe(EXPECTED_SUMMARY_LINE)
  })

  it('reports the loop outcome, never a rounding of the manifest statuses', async () => {
    // The `registered` half of the line comes from the loop's real output, not
    // from the manifest's statuses — so the REAL roster with NOTHING registered
    // reads `0/24` even though twenty-two rows are ported (the state between the
    // manifest flip and the loop's run is exactly this), and one registered row
    // reads `1/24`.
    const portedStandIn = registeredRows([]).concat(row({ id: 'team_send_message', status: 'ported' }))
    expect(formatLoadedSummaryLine(TEAM_MANIFEST, [])).toBe(
      '[omo-team] loaded: manifest 24 entries (pending=0, ported=22, recorded=2) — 0/24 team surfaces registered',
    )
    expect(formatLoadedSummaryLine(TEAM_MANIFEST, portedStandIn)).toBe(
      '[omo-team] loaded: manifest 24 entries (pending=0, ported=22, recorded=2) — 1/24 team surfaces registered',
    )
  })

  it('derives the status counts from the roster, in TEAM_MANIFEST_STATUSES order', async () => {
    const entries = [
      row({ id: 'a', status: 'ported' }),
      row({ id: 'b' }),
      row({ id: 'c', status: 'ported' }),
      row({ id: 'd', status: 'recorded', disposition: 'recorded-difference' }),
    ]
    expect(formatLoadedSummaryLine(entries, [])).toBe(
      '[omo-team] loaded: manifest 4 entries (pending=1, ported=2, recorded=1) — 0/4 team surfaces registered',
    )
  })

  it('reports the loop outcome as <r>/<N> — registered rows, never a hard-coded zero', async () => {
    const entries = [row({ id: 'a', status: 'ported' }), row({ id: 'b', status: 'ported' })]
    // A partial registration must be visible in the summary rather than hidden:
    // "<r> below the ported count" is how a 'ported' row with no registrar (or a
    // registrar that threw) reads in a boot log.
    expect(formatLoadedSummaryLine(entries, [entries[0]!])).toBe(
      '[omo-team] loaded: manifest 2 entries (pending=0, ported=2, recorded=0) — 1/2 team surfaces registered',
    )
    expect(formatLoadedSummaryLine(entries, entries)).toBe(
      '[omo-team] loaded: manifest 2 entries (pending=0, ported=2, recorded=0) — 2/2 team surfaces registered',
    )
  })

  it('renders an empty roster as all-zero counts, never as an empty field list', async () => {
    // The summary must stay diffable across boots: a zero roster line still
    // prints every status field, in order.
    expect(formatLoadedSummaryLine([], [])).toBe(
      `[omo-team] loaded: manifest 0 entries (`
      + `${TEAM_MANIFEST_STATUSES.map((status) => `${status}=0`).join(', ')})`
      + ' — 0/0 team surfaces registered',
    )
  })

  it('keeps the `[omo-team] loaded` prefix every consumer greps by', async () => {
    // cold-start.sh greps `\[omo-team\] loaded`; drive.mjs and smoke-real.mjs
    // match the same prefix inside their boot logs; the probe greps the whole
    // line with -F. The prefix is a contract, not decoration.
    expect(formatLoadedSummaryLine(TEAM_MANIFEST, [])).toMatch(/^\[omo-team\] loaded: /)
  })

  it('is pure — the same inputs render the same line and nothing is mutated', async () => {
    const entries = [row({ id: 'a', status: 'ported' }), row({ id: 'b' })]
    const snapshot = JSON.stringify(entries)
    const first = formatLoadedSummaryLine(entries, [entries[0]!])
    const second = formatLoadedSummaryLine(entries, [entries[0]!])
    expect(second).toBe(first)
    expect(JSON.stringify(entries)).toBe(snapshot)
  })
})

describe('P5-T3 per-surface and failure lines', { timeout: 20_000 }, async () => {
  it('renders one registered line per team surface id', async () => {
    expect(formatTeamSurfaceRegisteredLine('team_create')).toBe('[omo-team] team surface team_create registered')
    expect(formatTeamSurfaceRegisteredLine('team_send_message')).toBe('[omo-team] team surface team_send_message registered')
  })

  it('renders the FAILED line with the error name AND message', async () => {
    // `describeError`'s `${name}: ${message}` form is what makes a registration
    // failure diagnosable from a boot log alone.
    expect(formatTeamSurfaceFailedLine('team_create', new TypeError('boom'))).toBe(
      '[omo-team] team surface team_create FAILED: TypeError: boom',
    )
  })

  it('renders a non-Error throw through String() so it is still visible', async () => {
    expect(formatTeamSurfaceFailedLine('team_create', 'plain string failure')).toBe(
      '[omo-team] team surface team_create FAILED: plain string failure',
    )
    expect(formatTeamSurfaceFailedLine('team_create', undefined)).toBe(
      '[omo-team] team surface team_create FAILED: undefined',
    )
  })

  it('renders the manifest-validation failure line (the summary is withheld on that path)', async () => {
    const line = formatManifestValidationFailedLine(new Error('expected 24 team entries, got 23'))
    expect(line).toBe(
      '[omo-team] manifest validation FAILED: Error: expected 24 team entries, got 23',
    )
    // The two failure forms must never collide: the probe asserts BOTH are
    // absent from a healthy boot, so a renamed form could hide behind the other.
    expect(line).not.toContain('[omo-team] team surface ')
    expect(formatTeamSurfaceFailedLine('x', new Error('y'))).not.toContain('manifest validation')
  })

  it('describeError handles both throwable shapes', async () => {
    expect(describeError(new RangeError('r'))).toBe('RangeError: r')
    expect(describeError(42)).toBe('42')
    expect(describeError({ code: 'X' })).toBe('[object Object]')
  })
})

describe('P5-T3 runTeamRegistrations — the loop skeleton, loud-but-non-fatal', { timeout: 20_000 }, async () => {
  it('P5-T15: the real manifest + the real registry log the registered lines THEN the summary', async () => {
    // The mount-state proof cold-start.sh and the probe grep for: at P5-T3 the
    // registry was empty and the summary stood alone; with `team_create` landed
    // the honest boot was TWO lines at T6; P5-T7 landed five rows, P5-T8b the
    // task quartet, P5-T9 the query surface, P5-T12 rows ⑭/㉔, P5-T13 rows
    // ⑮/⑯; **P5-T15 lands rows ⑱–㉓** — the six `vendor-team-core-*` vendor
    // integrity gates (each one really hashes its derived file set against
    // VENDOR-MANIFEST.json right here, through the fake ctx's `provide`, so
    // this line list is the honest shape of a healthy boot: a drifted vendored
    // byte turns the row's line into a FAILED and the summary's `<r>` stops
    // short of 22). The honest boot is therefore exactly TWENTY-TWO per-surface
    // registered lines in roster order and the summary carrying `22/24` — still
    // no FAILED / validation line.
    const lines: string[] = []
    runTeamRegistrations(ctx(), TEAM_MANIFEST, TEAM_REGISTRARS, (line) => lines.push(line))
    expect(lines).toEqual([
      '[omo-team] team surface team_create registered',
      '[omo-team] team surface team_delete registered',
      '[omo-team] team surface team_shutdown_request registered',
      '[omo-team] team surface team_approve_shutdown registered',
      '[omo-team] team surface team_reject_shutdown registered',
      '[omo-team] team surface team_send_message registered',
      '[omo-team] team surface team_task_create registered',
      '[omo-team] team surface team_task_list registered',
      '[omo-team] team surface team_task_update registered',
      '[omo-team] team surface team_task_get registered',
      '[omo-team] team surface team_status registered',
      '[omo-team] team surface team-keyword-injection registered',
      '[omo-team] team surface hyperplan-upgrade registered',
      '[omo-team] team surface remove-ai-slops-team-addendum registered',
      '[omo-team] team surface stop-continuation-team registered',
      '[omo-team] team surface vendor-team-core-types registered',
      '[omo-team] team surface vendor-team-core-member-parser registered',
      '[omo-team] team surface vendor-team-core-team-registry registered',
      '[omo-team] team surface vendor-team-core-team-tasklist registered',
      '[omo-team] team surface vendor-team-core-team-state-store registered',
      '[omo-team] team surface vendor-team-core-closure registered',
      '[omo-team] team surface vendor-team-prompts registered',
      EXPECTED_SUMMARY_LINE,
    ])
    // 六枚守门面真的发布了（不是「跑过就算」）：每行一张脸、六个服务名、
    // 逐枚核验过的文件数与在册数相等——名字撞车、某行没发布、核验集缩水
    // 都在这三行里红。键序 = 名册行序（注册循环的迭代序，服务不覆盖）。
    expect([...provided.keys()]).toEqual([
      'omoTeamKeywordFace',
      'omoTeamHyperplanTeamFace',
      'omoTeamSlopAddendumTeamFace',
      'omoTeamMemberQuery',
      'omoTeamCoreVendorTypesFace',
      'omoTeamCoreVendorMemberParserFace',
      'omoTeamCoreVendorTeamRegistryFace',
      'omoTeamCoreVendorTeamTasklistFace',
      'omoTeamCoreVendorStateStoreFace',
      'omoTeamCoreVendorClosureFace',
      'omoTeamPromptsFace',
    ])
    const vendorFaces: ReadonlyArray<readonly [string, string, number]> = [
      ['vendor-team-core-types', 'omoTeamCoreVendorTypesFace', 1],
      ['vendor-team-core-member-parser', 'omoTeamCoreVendorMemberParserFace', 1],
      ['vendor-team-core-team-registry', 'omoTeamCoreVendorTeamRegistryFace', 6],
      ['vendor-team-core-team-tasklist', 'omoTeamCoreVendorTeamTasklistFace', 7],
      ['vendor-team-core-team-state-store', 'omoTeamCoreVendorStateStoreFace', 12],
      // 闭包行 = 派生四件 + 具名 EXTRA 的 plain-record.ts（第五枚）。
      ['vendor-team-core-closure', 'omoTeamCoreVendorClosureFace', 5],
    ]
    for (const [rowId, service, fileCount] of vendorFaces) {
      const face = provided.get(service) as { rowId?: string; verifiedCount?: number; fileCount?: number } | undefined
      expect(face, `${service} must be published by row ${rowId}`).toBeDefined()
      expect(face?.rowId, `${service} names its row`).toBe(rowId)
      expect(face?.fileCount, `${service} fileCount`).toBe(fileCount)
      expect(face?.verifiedCount, `${service} verifiedCount == fileCount (an unverified file does not enter the face)`).toBe(fileCount)
    }
  })

  it('the registry table is exactly the landed rows (T8+ must flip this red)', async () => {
    // Hand-placed pin, same intended friction as the summary line above: T5
    // landed `team_create`, T6 the message surface, T7 the delete + shutdown
    // trio + status, T8 the task rows, T9 the query surface; **P5-T12 lands
    // rows ⑭/㉔** (`team-keyword-injection` + `vendor-team-prompts`);
    // **P5-T13 lands rows ⑮/⑯** (`hyperplan-upgrade` +
    // `remove-ai-slops-team-addendum` — the two presence faces the upgraded
    // omo-commands handlers read per invocation); **P5-T15 lands rows ⑱–㉓**
    // (the six `vendor-team-core-*` vendor integrity gates — the flip's
    // same-commit half: a row that flips to 'ported' without its registrar is
    // the exact shape the probe reddens, so the six keys below ARE the flip) —
    // and this list flips red in the same commit — reviewed, not discovered.
    expect(Object.keys(TEAM_REGISTRARS)).toEqual([
      'team_create',
      'team_delete',
      'team_shutdown_request',
      'team_approve_shutdown',
      'team_reject_shutdown',
      'team_send_message',
      'team_task_create',
      'team_task_list',
      'team_task_update',
      'team_task_get',
      'team_status',
      'team-keyword-injection',
      'hyperplan-upgrade',
      'remove-ai-slops-team-addendum',
      'stop-continuation-team',
      'vendor-team-core-types',
      'vendor-team-core-member-parser',
      'vendor-team-core-team-registry',
      'vendor-team-core-team-tasklist',
      'vendor-team-core-team-state-store',
      'vendor-team-core-closure',
      'vendor-team-prompts',
    ])
  })

  it('a registrar that throws logs FAILED and the loop keeps going (P2-T16)', async () => {
    // The loud-but-non-fatal discipline: "one surface bad" must never mean "the
    // rest never registered". Row 0 throws, row 1 still registers, the summary
    // still prints — with the honest `1/24`.
    const roster = fullRoster([
      { id: 'team_create', status: 'ported' },
      { id: 'team_send_message', status: 'ported' },
    ])
    const lines: string[] = []
    runTeamRegistrations(ctx(), roster, {
      team_create: () => {
        throw new TypeError('boom')
      },
      team_send_message: () => {},
    }, (line) => lines.push(line))
    expect(lines).toEqual([
      '[omo-team] team surface team_create FAILED: TypeError: boom',
      '[omo-team] team surface team_send_message registered',
      '[omo-team] loaded: manifest 24 entries (pending=22, ported=2, recorded=0) — 1/24 team surfaces registered',
    ])
  })

  it("skips rows that are not 'ported' — a registrar on a pending row stays SILENT", async () => {
    // 'pending' rows have no delivery surface yet and 'recorded' rows deliver
    // prose (status/`disposition` coupling, manifest.ts check 9) — registering
    // either would print a success the tree has not earned.
    const roster = fullRoster([
      { id: 'team_status', status: 'pending' },
      { id: 'team_list', disposition: 'recorded-difference', status: 'recorded' },
    ])
    const lines: string[] = []
    runTeamRegistrations(ctx(), roster, {
      team_status: () => {},
      team_list: () => {},
    }, (line) => lines.push(line))
    expect(lines).toEqual([
      '[omo-team] loaded: manifest 24 entries (pending=23, ported=0, recorded=1) — 0/24 team surfaces registered',
    ])
  })

  it('a ported row with no registrar registers nothing and is NOT counted', async () => {
    // The honest `<r>`: the manifest claims the port, the registry cannot
    // register it, and the summary reads the gap instead of hiding it.
    const roster = fullRoster([{ id: 'team_create', status: 'ported' }])
    const lines: string[] = []
    runTeamRegistrations(ctx(), roster, {}, (line) => lines.push(line))
    expect(lines).toEqual([
      '[omo-team] loaded: manifest 24 entries (pending=23, ported=1, recorded=0) — 0/24 team surfaces registered',
    ])
  })

  it('a broken roster logs ONE validation line and WITHHOLDS the summary', async () => {
    // A count from an untrusted roster would read like a successful mount — so
    // the `[omo-team] loaded` marker must be ABSENT on this path (cold-start's
    // grep fails loudly, which is the point), and nothing registers.
    const truncated = fullRoster().slice(0, 23)
    const lines: string[] = []
    const registered: string[] = []
    runTeamRegistrations(ctx(), truncated, {
      'fixture-surface-0': () => {
        registered.push('called')
      },
    }, (line) => lines.push(line))
    expect(lines).toEqual([
      '[omo-team] manifest validation FAILED: Error: manifest: expected 24 team entries, got 23',
    ])
    expect(registered).toEqual([])
    expect(lines.join('\n')).not.toContain('[omo-team] loaded')
  })

  it('a returned disposer is REGISTERED, never invoked, at the fiber seam', async () => {
    // cordis runs the effect's execute callback immediately and collects its
    // RETURN value as the fiber's disposal (Fiber#_execute) — so the forwarding
    // arrow must return the disposer. Calling it at registration time would
    // dispose the row the moment it registered.
    let disposed = 0
    const effects: Array<() => (() => void) | void> = []
    const roster = fullRoster([{ id: 'team_create', status: 'ported' }])
    const lines: string[] = []
    runTeamRegistrations(
      ctx({ effect: (execute) => effects.push(execute) }),
      roster,
      { team_create: () => () => { disposed += 1 } },
      (line) => lines.push(line),
    )
    expect(effects).toHaveLength(1)
    expect(disposed).toBe(0)
    const collected = effects[0]!()
    expect(disposed).toBe(0)
    collected!()
    expect(disposed).toBe(1)
    expect(lines).toEqual([
      '[omo-team] team surface team_create registered',
      '[omo-team] loaded: manifest 24 entries (pending=23, ported=1, recorded=0) — 1/24 team surfaces registered',
    ])
  })
})

// ── P5-T10 — formatTeamBootResumeLine: the state machine's own boot answer ────
// The line is the probe's state-machine answerability anchor
// (scripts/concerto-mode-probe.sh → scripts/assert-team-probe-face.mjs present
// face): the validator derives its expected SHAPE from THIS formatter, so the
// transcription BELOW is the friction — it must move with the formatter in the
// same commit, and the probe never restates the format. index.ts logs this line
// exactly once per boot, ONLY after rebuildIndexes() + the vendored resume()
// resolve (the loud throw path is `boot resume FAILED` instead — the pair is
// what makes the probe's presence/absence faces honest).
describe('P5-T10 formatTeamBootResumeLine — the state-machine boot answer', { timeout: 20_000 }, () => {
  it('renders the hand-transcribed five-counter line, in order', () => {
    expect(formatTeamBootResumeLine({
      resumed: 0,
      marked_failed: 0,
      marked_orphaned: 0,
      cleaned: 0,
      errors: [],
    })).toBe('[omo-team] boot resume: resumed=0, failed=0, orphaned=0, cleaned=0, errors=0')
  })

  it('counts errors from the array length, never from a restated tally', () => {
    // The `errors=<n>` half is report.errors.length at render time — a caller
    // that dropped one error from the array lowers the printed count WITH it;
    // that is the upstream ResumeReport contract, and this pins the rendering
    // half of it (10 vs 2 use DISTINCT digit counts so a single-digit
    // hard-code cannot survive).
    expect(formatTeamBootResumeLine({
      resumed: 1,
      marked_failed: 2,
      marked_orphaned: 3,
      cleaned: 4,
      errors: [new Error('a'), new Error('b'), new Error('c'), new Error('d'),
        new Error('e'), new Error('f'), new Error('g'), new Error('h'),
        new Error('i'), new Error('j')],
    })).toBe('[omo-team] boot resume: resumed=1, failed=2, orphaned=3, cleaned=4, errors=10')
  })

  it('keeps the `[omo-team] boot resume` prefix the probe and drive grep by', () => {
    // team-task-claim greps the prefix (drive.mjs bootResumeLine); the probe's
    // presence face derives the WHOLE shape from this formatter — both anchors
    // start at this prefix, so a format change moves them together or goes red.
    const line = formatTeamBootResumeLine({ resumed: 0, marked_failed: 0, marked_orphaned: 0, cleaned: 0, errors: [] })
    expect(line).toMatch(/^\[omo-team\] boot resume: /)
    expect(line).not.toContain('FAILED')
  })
})

// ── P6.5-T10-B6 · readTeamCreateRuntimeShape 的优先级链（tester OBS-B1T-3）────
// WHY THIS BLOCK EXISTS (and why it lives HERE): `readTeamCreateRuntimeShape`
// (index.ts) is the ONLY shape verdict the production registrars hand
// `tools/team-create.ts`, and tester B1 registered it as having ZERO direct
// test reference — the fail-loud path was pinned through INJECTED readers
// (`resolveTeamCreateRuntimeShape`, tester M3 red), so the priority chain of
// the REAL reader (explicit row Config > settled `omoRuntimeShape` stash >
// undefined) was never read for itself. These legs read that reader directly.
//
// ZERO PRODUCTION TEST HOOK. `consumedRuntimeShape` has exactly one write point
// (apply → reportConsumedRuntimeShape), so the stash legs settle it through
// `apply()` with a host whose `omoRuntimeShape` service is already terminal —
// the same face a real rc.2 boot uses. Each leg runs on a FRESH module graph
// (`vi.resetModules()` + dynamic import) because the stash is module state with
// no unset face: a fresh graph is the honest start line of every leg, and it
// keeps the legs order-independent (the statically imported symbols above stay
// untouched — the fresh copies own their own singletons).
describe('P6.5-T10-B6 readTeamCreateRuntimeShape — explicit > stash > undefined', { timeout: 20_000 }, () => {
  const dirs: string[] = []
  const savedBaseDir = process.env.OMO_TEAM_BASE_DIR

  /** Fresh plugin graph: pristine stash + default row config, temp base_dir. */
  async function freshPlugin() {
    const dir = mkdtempSync(join(tmpdir(), 'omo-team-shape-reader-'))
    dirs.push(dir)
    process.env.OMO_TEAM_BASE_DIR = dir
    vi.resetModules()
    const index = await import('../../patches/omo-dsh/omo-team/src/index.ts')
    const rowConfig = await import('../../patches/omo-dsh/omo-team/src/team/team-row-config.ts')
    const teamCreate = await import('../../patches/omo-dsh/omo-team/src/tools/team-create.ts')
    return {
      index,
      rowConfig,
      teamCreate,
      lines,
      // apply 的宿主脸：`inject` 同步回调（q15 的实测形），shape 已终态。
      // config 原样交给 apply——apply 内 `reportConsumedRuntimeShape` 先落
      // stash、`setTeamRowConfig(config)` 后落 explicit，两次写点各自独立，
      // 于是同一枚 apply 就能造出「stash ≠ explicit」的对抗态。
      settle: (shape: string, source: string, config: unknown = {}) => {
        const from = lines.length
        index.apply(ctx({ inject: (_deps, cb) => cb({ omoRuntimeShape: { shape, source } }) }), config)
        return lines.slice(from).filter((l) => l.startsWith('[omo-team] runtime shape'))
      },
      dispose: () => {
        if (savedBaseDir === undefined) delete process.env.OMO_TEAM_BASE_DIR
        else process.env.OMO_TEAM_BASE_DIR = savedBaseDir
      },
    }
  }

  // apply() 的 boot resume pass 是 fire-and-forget：日志要在整块跑完之后再交还
  // console，否则 marker 在 spy 之后落喷，往全量日志里喷六行噪声。
  const lines: string[] = []
  beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => { lines.push(a.map(String).join(' ')) })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterAll(() => {
    vi.restoreAllMocks()
    // base_dir 的清理推迟到这里：apply() 的 boot resume pass 是 fire-and-forget，
    // 立刻删目录会让还在校验 run 的读者报 NO_SUCH_FILE——响亮不等于制造噪声。
    for (const d of dirs) rmSync(d, { recursive: true, force: true })
    dirs.length = 0
  })

  it('① explicit row Config wins, the ONE token, verbatim source=explicit (T12b-B1a 单形)', async () => {
    const p = await freshPlugin()
    try {
      // 前提自证：这是全新图——stash 与 explicit 皆缺（④ 的判据在此成立）。
      expect(p.index.consumedRuntimeShape).toBeUndefined()
      expect('runtimeShape' in p.rowConfig.currentTeamRowConfig()).toBe(false)
      p.rowConfig.setTeamRowConfig({ runtimeShape: 'child-preset' })
      expect(p.index.readTeamCreateRuntimeShape()).toEqual({ shape: 'child-preset', source: 'explicit' })
      // T12b-B1a：'legacy' 声明在写入点即具名拒（row Config 校验），reader 不被污染。
      expect(() => p.rowConfig.setTeamRowConfig({ runtimeShape: 'legacy' })).toThrow(/must be 'child-preset'/)
      expect(p.index.readTeamCreateRuntimeShape()).toEqual({ shape: 'child-preset', source: 'explicit' })
    } finally { p.dispose() }
  })

  it('② the settled stash answers when the row Config says nothing (source verbatim)', async () => {
    const p = await freshPlugin()
    try {
      // 生产唯一写点：apply() 消费 `omoRuntimeShape`；无 explicit 声明（config={}）。
      expect(p.settle('child-preset', 'probe')).toEqual(['[omo-team] runtime shape=child-preset (source=probe)'])
      expect(p.index.consumedRuntimeShape).toEqual({ shape: 'child-preset', source: 'probe' })
      expect(p.index.readTeamCreateRuntimeShape()).toEqual({ shape: 'child-preset', source: 'probe' })
      // 活绑定不是快照：stash 之后被更终的判定（explicit 来源同形）覆盖，reader 跟着翻。
      expect(p.settle('child-preset', 'explicit'))
        .toEqual(['[omo-team] runtime shape=child-preset (source=explicit)'])
      expect(p.index.readTeamCreateRuntimeShape()).toEqual({ shape: 'child-preset', source: 'explicit' })
      // T12b-B1a：已删的 'legacy' 经 stash 进来 = 非终态 → degraded、不落账、reader 不动。
      const legacyLines = p.settle('legacy', 'probe')
      expect(legacyLines).toEqual(['[omo-team] runtime shape degraded: omoRuntimeShape unresolved (shape=legacy source=probe) — nothing consumed; set OMO_RUNTIME_SHAPE=child-preset or await the settled probe'])
      expect(p.index.consumedRuntimeShape).toEqual({ shape: 'child-preset', source: 'explicit' })
      expect(p.index.readTeamCreateRuntimeShape()).toEqual({ shape: 'child-preset', source: 'explicit' })
    } finally { p.dispose() }
  })

  it('③ explicit BEATS a settled stash (the whole point of the chain)', async () => {
    const p = await freshPlugin()
    try {
      // 同一枚 apply 造对抗态：reportConsumedRuntimeShape 先落 stash=child-preset/probe，
      // setTeamRowConfig(config) 后落 explicit=child-preset——两个写点各自独立，
      // reader 读的是 explicit（链颠倒/回落 stash 即红，source 逐字分账）。
      expect(p.settle('child-preset', 'probe', { runtimeShape: 'child-preset' }))
        .toEqual(['[omo-team] runtime shape=child-preset (source=probe)'])
      expect(p.index.consumedRuntimeShape).toEqual({ shape: 'child-preset', source: 'probe' })
      expect(p.rowConfig.currentTeamRowConfig().runtimeShape).toBe('child-preset')
      expect(p.index.readTeamCreateRuntimeShape()).toEqual({ shape: 'child-preset', source: 'explicit' })
      // 反方向（T12b-B1a）：explicit='legacy' 在写入点即抛，apply 整块响亮中止，
      // stash 与 reader 都不被已删形污染。
      expect(() => p.settle('child-preset', 'probe', { runtimeShape: 'legacy' }))
        .toThrow(/must be 'child-preset'/)
      expect(p.index.consumedRuntimeShape).toEqual({ shape: 'child-preset', source: 'probe' })
      expect(p.index.readTeamCreateRuntimeShape()).toEqual({ shape: 'child-preset', source: 'explicit' })
    } finally { p.dispose() }
  })

  it('④ both absent → undefined, and the consumer fails loud ON THE REAL READER', async () => {
    const p = await freshPlugin()
    try {
      expect(p.index.consumedRuntimeShape).toBeUndefined()
      expect(p.index.readTeamCreateRuntimeShape()).toBeUndefined()
      // 钉在真 reader 上的 fail-loud（不是注入的假 reader）：不默认、不静默选臂。
      expect(() => p.teamCreate.resolveTeamCreateRuntimeShape(p.index.readTeamCreateRuntimeShape))
        .toThrow(/runtime shape unresolved \(reader returned null\)/)
      // 非终态的 stash 不落账 ⇒ reader 仍无判：pending/failed 永远不参与这条链。
      p.index.apply(ctx({ inject: (_deps, cb) => cb({ omoRuntimeShape: { shape: 'pending', source: 'pending' } }) }), {})
      expect(p.index.readTeamCreateRuntimeShape()).toBeUndefined()
      // 但落定的终态判定必须能覆盖上一刻的缺位（活绑定的另一半）。
      expect(p.settle('child-preset', 'probe')).toEqual(['[omo-team] runtime shape=child-preset (source=probe)'])
      expect(p.index.readTeamCreateRuntimeShape()).toEqual({ shape: 'child-preset', source: 'probe' })
    } finally { p.dispose() }
  })
})
