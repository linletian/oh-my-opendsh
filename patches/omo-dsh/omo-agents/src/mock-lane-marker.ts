/**
 * MOCKROLE lane marker — the controlled TEST seam for the e2e mock LLM (P7-T9 批2).
 *
 * WHY THIS EXISTS (plan §3 约束, P7-T9 做什么 2): a fresh-install acceptance run must
 * take EVERY production file from the release artifact, so the driver may no longer
 * stamp `MOCKROLE=<lane>` into a profile patch it built itself (the retired 1+1 dev
 * path stamped it into statically composed `preset-*` persona rows — rows that do not
 * exist once the artifact composes the presets dynamically). The marker therefore
 * belongs to the DYNAMIC COMPOSITION OWNER: the seat persona is generated inside this
 * plugin, so the lane can be prepended here, behind an explicit double opt-in.
 *
 * DOUBLE OPT-IN, modelled on the `L2_SEAT_ROUTE_OVERRIDE` precedent
 * (`omo-team/src/tools/team-create.ts:resolveMemberSeatRoute`):
 *   1. `OMO_TEST_MOCKROLE=1`      — the master switch. Anything other than exactly
 *                                    '1' (absent, 'true', '0', '') means OFF.
 *   2. `OMO_TEST_MOCKROLE_MAP`    — a JSON object `{ "<role>": "<lane>" }`, read ONLY
 *                                    when the switch is armed. The map keys are roster
 *                                    seat ids plus the conductor id ('concerto').
 *
 * OFF ⇒ byte-identical. The switch is checked FIRST and the map is never read, so a
 * stray map (or a production env carrying route overrides) cannot perturb a single
 * byte of a production persona. That is a negative pin, not a comment: the test feeds
 * an env object that THROWS when the map key is touched.
 *
 * ON ⇒ every registered persona must be marked, and any ambiguity fails BEFORE
 * registration: malformed lane, unknown role key in the map, a role with no mapping,
 * or a persona that already carries a line-anchored MOCKROLE marker (a foreign mark
 * would silently steal another seat's lane).
 */

import type { ModelRouteEnv } from './model-routes.ts'

/** master switch; the value must be exactly '1' (mirrors the OMO_* opt-in house style) */
export const MOCKROLE_ENV = 'OMO_TEST_MOCKROLE'
/** role → lane JSON map, consulted only while the switch is armed */
export const MOCKROLE_MAP_ENV = 'OMO_TEST_MOCKROLE_MAP'
/** the conductor's own lane role key (the child seats key by roster id) */
export const CONCERTO_MOCKROLE_ROLE = 'concerto'

/**
 * R2-F03 (批3): the mock server used to match MOCKROLE=<lane> ANYWHERE in the system text
 * (tests/e2e/mock-llm-server.mjs ROLE_MARKER), so a mid-line mention could claim a lane.
 * Since this批 the server matcher is line-START anchored (/^MOCKROLE=([A-Za-z0-9_-]+)/m) —
 * the same rule this seam applies — so the marker we prepend and the marker the server
 * honours are one and the same thing. (The 批2 wording said the server was already
 * line-anchored; it was not. Registered in .omo/evidence/p7t9/b3/REPORT.md.)
 */
const LANE_PATTERN = /^[A-Za-z0-9_-]+$/
/** line-START anchored — the shared rule with the server (note above) */
const MARKER_LINE_PATTERN = /^MOCKROLE=/

/** Is the test seam armed? Exact '1' only — anything else is OFF, byte-identically. */
export function mockLaneArmed(env: ModelRouteEnv = process.env): boolean {
  return env[MOCKROLE_ENV] === '1'
}

/**
 * Read and validate the map. ONLY called with the switch armed. Failures are named by
 * the env var involved, because the operator's only clue is the register-time error.
 */
export function readMockLaneMap(env: ModelRouteEnv = process.env): Record<string, string> {
  const raw = env[MOCKROLE_MAP_ENV]
  if (raw === undefined || raw.trim() === '') {
    throw new Error(
      `mock-lane: ${MOCKROLE_ENV}=1 is armed but ${MOCKROLE_MAP_ENV} is unset — refusing to register a preset with no lane map (set it to a JSON object keyed by OWNED ROLE IDS, e.g. {"concerto":"conductor","explore":"explore"}; presetIds like "omo-explore" are not role keys)`,
    )
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (e) {
    throw new Error(`mock-lane: ${MOCKROLE_MAP_ENV} is not valid JSON — ${String(e instanceof Error ? e.message : e)}`)
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`mock-lane: ${MOCKROLE_MAP_ENV} must be a JSON OBJECT of role→lane, got ${Array.isArray(parsed) ? 'an array' : typeof parsed}`)
  }
  const map: Record<string, string> = {}
  for (const [role, lane] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof lane !== 'string' || !LANE_PATTERN.test(lane)) {
      throw new Error(
        `mock-lane: ${MOCKROLE_MAP_ENV}['${role}'] must be a lane matching ${LANE_PATTERN} (letters, digits, '_' and '-'), got ${JSON.stringify(lane)}`,
      )
    }
    map[role] = lane
  }
  return map
}

/**
 * Pre-flight check (F04): with the seam armed the map must cover EVERY owned role, name no
 * role the plugin does not own, and give each role its own lane. All of it fails BEFORE any
 * registration: a partially marked roster would send one seat's request to the mock with no
 * marker (a 400 whose cause is invisible from the driver side), and an unowned key — the
 * usual mistake is a presetId like 'omo-explore' where the role id is 'explore' — would
 * silently leave that seat unmarked.
 */
export function validateMockLaneMap(
  map: Record<string, string>,
  ownedRoles: readonly string[],
): void {
  const owned = new Set(ownedRoles)
  const unknown = Object.keys(map).filter((role) => !owned.has(role))
  if (unknown.length > 0) {
    throw new Error(
      `mock-lane: ${MOCKROLE_MAP_ENV} names ${unknown.length} role(s) this plugin does not register: [${unknown.sort().join(', ')}] — owned roles are [${[...owned].sort().join(', ')}] (role ids, not presetIds)`,
    )
  }
  const missing = ownedRoles.filter((role) => map[role] === undefined)
  if (missing.length > 0) {
    throw new Error(
      `mock-lane: ${MOCKROLE_ENV}=1 is armed but ${MOCKROLE_MAP_ENV} covers ${ownedRoles.length - missing.length}/${ownedRoles.length} owned roles — missing [${missing.join(', ')}]; refusing to register a half-marked roster`,
    )
  }
  const seen = new Map<string, string>()
  for (const [role, lane] of Object.entries(map)) {
    const prior = seen.get(lane)
    if (prior !== undefined) {
      throw new Error(`mock-lane: roles '${prior}' and '${role}' map to the SAME lane '${lane}' — two seats on one mock lane is not a routable configuration`)
    }
    seen.set(lane, role)
  }
}

/**
 * The single persona hook. OFF ⇒ the persona string is returned untouched (same
 * reference-observable bytes; the map is never read). ON ⇒ `MOCKROLE=<lane>` becomes
 * the FIRST line, everything after it byte-identical.
 */
export function applyMockLanePersona(
  role: string,
  persona: string,
  env: ModelRouteEnv = process.env,
): string {
  if (!mockLaneArmed(env)) return persona
  const lane = readMockLaneMap(env)[role]
  if (lane === undefined) {
    throw new Error(
      `mock-lane: ${MOCKROLE_ENV}=1 is armed but ${MOCKROLE_MAP_ENV} has no lane for role '${role}' — refusing to register an unmarked seat`,
    )
  }
  const foreign = persona.split('\n').findIndex((line) => MARKER_LINE_PATTERN.test(line))
  if (foreign !== -1) {
    throw new Error(
      `mock-lane: the persona of role '${role}' already carries a line-anchored MOCKROLE marker at line ${foreign + 1} ('${persona.split('\n')[foreign].slice(0, 60)}') — refusing to double-mark a persona`,
    )
  }
  return `MOCKROLE=${lane}\n${persona}`
}
