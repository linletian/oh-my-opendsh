// P3-T16 — prometheus-md-only listener (plan §4.2 pattern B + D; task book
// WP-6 批 C). The listener is the semantic port of upstream
// packages/omo-opencode/src/hooks/prometheus-md-only/ @ v4.19.4:
//
//   upstream  `tool.execute.before` → identity gate → `throw` on a disallowed
//             path → `output.message += PROMETHEUS_WORKFLOW_REMINDER` on an
//             allowed `.omo/plans/` write
//   this port `tools/pre-execute`   → `{ kind: 'deny', reason }` (same message,
//             no throw) and `tools/post-execute` → append the reminder to the
//             allowed write's result
//
// The PATH-POLICY cases below are transcribed by hand from upstream's
// index.test.ts / path-policy.ts, and the denial text is the upstream string;
// a test that derived them from the module under test would agree with any
// drift, which is exactly what this suite exists to catch.
//
// THE IDENTITY CASES are the part with no upstream analog: upstream resolved
// the agent through its own session map / boulder state / message files, none
// of which exists on DSH. This port reads the child's own durable
// `subagent/descriptor.persona` (see the module header) — and case ⑥ below
// drift-guards the `omo-prometheus` anchor against the REAL persona file set,
// because that anchor IS the identity contract.
//
// The `.ts` extension in the import paths is load-bearing (Node 24
// type-stripping does no specifier resolution; see the plugin's index.ts).
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HOOK_MANIFEST, type HookManifestEntry } from '../../patches/omo-dsh/omo-hooks/src/manifest.ts'
import type { HooksRegistrationContext } from '../../patches/omo-dsh/omo-hooks/src/index.ts'
import {
  ALLOWED_EXTENSIONS,
  ALLOWED_PATH_PREFIX,
  BLOCKED_TOOLS,
  HOOK_NAME,
  PROMETHEUS_MD_ONLY_EVENT,
  PROMETHEUS_MD_ONLY_ID,
  PROMETHEUS_MD_ONLY_SECONDARY_EVENT,
  PROMETHEUS_PERSONA_ANCHOR,
  PROMETHEUS_PERSONA_FILE,
  PROMETHEUS_WORKFLOW_REMINDER,
  UPSTREAM_BLOCKED_TOOLS,
  WORKING_DIRECTORY_MISSING_NOTE,
  PRESET_PROJECTIONS_MISSING_NOTE,
  buildPrometheusDenyReason,
  decidePrometheusMdOnlyDeny,
  decidePrometheusWorkflowReminder,
  handlePrometheusMdOnlyPostExecute,
  handlePrometheusMdOnlyPreExecute,
  isAllowedFile,
  isPlansPath,
  isPrometheusAgentName,
  isPrometheusSession,
  isWriteClassExecution,
  readChildPersona,
  readExecutionSession,
  readSessionCwd,
  resolveEffectiveCwd,
  type WorkingDirectorySurface,
  readWriteTargetPath,
  registerPrometheusMdOnly,
  PROMETHEUS_CHILD_PRESET_ID,
  PROMETHEUS_KNOWN_CHILD_PRESET_IDS,
  type CachedIdentity,
} from '../../patches/omo-dsh/omo-hooks/src/hooks/prometheus-md-only.ts'
import type {
  ChildIdentityDeps,
  PresetProjectionsLike,
} from '../../patches/omo-dsh/omo-hooks/src/hooks/child-identity.ts'

/** One recorded `ctx.on` call — the registration observable. */
interface OnCall {
  readonly event: string
  readonly listener: (...args: readonly unknown[]) => unknown
}

/** The decision shapes this listener may return, widened for inspection. */
interface PreDecision {
  kind: string
  reason?: string
}

interface PostDecision {
  kind: string
  content?: Array<{ type: string; text: string }>
}

/** A fake cordis context that records registrations. */
function fakeContext(): { ctx: HooksRegistrationContext; onCalls: OnCall[] } {
  const onCalls: OnCall[] = []
  return {
    ctx: {
      on(event, listener) {
        onCalls.push({ event, listener })
        return () => {}
      },
    },
    onCalls,
  }
}

/** The real manifest row — the registrar must read its primary event from the row. */
function prometheusRow(): HookManifestEntry {
  const row = HOOK_MANIFEST.find((entry) => entry.id === PROMETHEUS_MD_ONLY_ID)
  if (row === undefined) throw new Error('manifest is missing the prometheus-md-only row')
  return row
}

/** Registers the real registrar and returns the captured listeners by event. */
function registerAndCapture(): { onCalls: OnCall[]; listenerFor: (event: string) => OnCall } {
  const { ctx, onCalls } = fakeContext()
  registerPrometheusMdOnly(ctx, prometheusRow())
  return {
    onCalls,
    listenerFor: (event: string) => {
      const call = onCalls.find((candidate) => candidate.event === event)
      if (call === undefined) throw new Error(`registrar did not wire ${event}`)
      return call
    },
  }
}

/**
 * A fake live session: `ownEvents()` returns the descriptor log the real
 * `Session` would, `header.cwd` is the workspace root. `persona === null` means
 * "a descriptor exists but carries no persona"; `persona === undefined` means
 * "no descriptor at all" (a top-level conductor session).
 *
 * T6-B1 (Q-4 real shapes): `origin` pins `header.origin`; the default follows
 * the presence of a descriptor (delegation child ⇔ descriptor authored), and
 * `origin: null` authors NO origin field (top-level session shape).
 * `agentPreset` pins the creation-time `header.agentPreset`; `agentPreset:
 * null` authors no field (the Q-4 §c "header 不写字段" shape).
 */
function fakeSession(options: {
  cwd?: string
  persona?: string | null
  origin?: string | null
  agentPreset?: string | null
  extraEvents?: readonly unknown[]
} = {}): Record<string, unknown> {
  const events: unknown[] = [...(options.extraEvents ?? [])]
  if (options.persona !== undefined) {
    events.unshift({
      type: 'subagent/descriptor',
      data: {
        version: 3,
        mode: 'continuable',
        provider: 'spawn',
        label: 'plan the work',
        ...(options.persona === null ? {} : { persona: options.persona }),
      },
    })
  }
  events.push({ type: 'turn/start', data: {} })
  const origin = options.origin === undefined
    ? (options.persona !== undefined ? 'subagent' : undefined)
    : (options.origin === null ? undefined : options.origin)
  const header: Record<string, unknown> = { cwd: options.cwd ?? '/workspace', id: 'ses_child' }
  if (origin !== undefined) header.origin = origin
  if (options.agentPreset !== null && options.agentPreset !== undefined) {
    header.agentPreset = options.agentPreset
  }
  return {
    header,
    ownEvents: () => events,
  }
}

/**
 * A projections double pinned to the Q-4 semantics P = f(header, selected
 * events) (registry `session.ts:40-42`): init from `headerAgentPreset`, then
 * advance by each `agent-preset/selected` event; NO selected events → the
 * header value stands (the inheritance-leg shape). `face` picks the version's
 * read face: 'registry' = rc.2 `presetForSession`, 'stateOf' = 0.2.0
 * `stateOf(session,'agentPreset')`, 'both' verifies the pinned dispatch order.
 */
function projectionsDouble(options: {
  headerAgentPreset?: string
  selected?: readonly string[]
  face?: 'registry' | 'stateOf' | 'both'
  throws?: boolean
} = {}): PresetProjectionsLike {
  const face = options.face ?? 'registry'
  const effective = (options.selected ?? []).length > 0
    ? (options.selected as readonly string[])[(options.selected as readonly string[]).length - 1]
    : options.headerAgentPreset
  const read = (): unknown => {
    if (options.throws === true) throw new Error('fixture: projection unreadable')
    return effective ?? null
  }
  const surface: {
    presetForSession?: () => unknown
    stateOf?: (_session: unknown, key: string) => unknown
  } = {}
  if (face === 'registry' || face === 'both') surface.presetForSession = () => read()
  if (face === 'stateOf' || face === 'both') {
    surface.stateOf = (_session: unknown, key: string) => (key === 'agentPreset' ? read() : null)
  }
  return surface
}

/** A prometheus child session whose persona text carries the anchor. */
function prometheusSession(cwd = '/workspace'): Record<string, unknown> {
  return fakeSession({
    cwd,
    persona: `# Prometheus: Interview-Style Strategic Planner\nYou are **${PROMETHEUS_PERSONA_ANCHOR}**, a planning consultant.\n`,
  })
}

/** A non-prometheus delegation child (a sibling roster row's persona). */
function siblingSession(cwd = '/workspace'): Record<string, unknown> {
  return fakeSession({ cwd, persona: 'You are **omo-explore**, a fast codebase search agent.\n' })
}

/** A write-class execution payload shaped like the dsh `ToolExecution` leaves. */
function writeExec(
  name: string,
  args: Record<string, unknown>,
  session: unknown,
): Record<string, unknown> {
  return { name, arguments: args, callId: 'call-1', token: 'tok-1', agent: { session } }
}

/** The value `next()` resolves to — a sentinel so "delegated verbatim" is checkable. */
const NEXT_RESULT = Object.freeze({ kind: 'accept' })

/** A `next` double that records calls and resolves to the sentinel. */
function nextDouble(): { next: () => Promise<unknown>; calls: () => number } {
  const calls: number[] = []
  return {
    next: async () => {
      calls.push(1)
      return NEXT_RESULT
    },
    calls: () => calls.length,
  }
}

/** A fresh identity cache, the way the registrar owns one per registration. */
/** T2a: every fixture here runs WITHOUT the rc.2 `workingDirectory` service, so
 * the cwd the listeners hand the decide functions is the legacy `header.cwd` —
 * `cwdOf` reproduces exactly that read so the pre-T2a assertions stay honest. */
function cwdOf(exec: unknown): string | undefined {
  return readSessionCwd(readExecutionSession(exec))
}

function cwdResolver(exec: unknown): () => Promise<string | undefined> {
  return async () => cwdOf(exec)
}

function cache(): WeakMap<object, CachedIdentity> {
  return new WeakMap<object, CachedIdentity>()
}

describe('P3-T16 prometheus-md-only — upstream constant fidelity (v4.19.4)', () => {
  it('① keeps the upstream hook name, extension and workspace subtree', () => {
    expect(HOOK_NAME).toBe('prometheus-md-only')
    expect(ALLOWED_EXTENSIONS).toEqual(['.md'])
    expect(ALLOWED_PATH_PREFIX).toBe('.omo')
  })

  it('① maps upstream’s four-name tool list onto DSH’s two canonical ids', () => {
    // Upstream enumerated both casings because opencode registers both; DSH's
    // registry is canonically lowercase (dsh-tool-fs:597/:742).
    expect(UPSTREAM_BLOCKED_TOOLS).toEqual(['Write', 'Edit', 'write', 'edit'])
    expect(BLOCKED_TOOLS).toEqual(['write', 'edit'])
    expect(isWriteClassExecution({ name: 'write' })).toBe(true)
    expect(isWriteClassExecution({ name: 'edit' })).toBe(true)
    expect(isWriteClassExecution({ name: 'Write' })).toBe(false)
    expect(isWriteClassExecution({ name: 'read' })).toBe(false)
    expect(isWriteClassExecution(null)).toBe(false)
  })

  it('① keeps upstream’s substring matcher only as an audit function', () => {
    expect(isPrometheusAgentName('Prometheus - Plan Builder')).toBe(true)
    expect(isPrometheusAgentName('PROMETHEUS')).toBe(true)
    expect(isPrometheusAgentName('prometheus-junior')).toBe(true) // the false-positive upstream had
    expect(isPrometheusAgentName('sisyphus')).toBe(false)
    expect(isPrometheusAgentName(undefined)).toBe(false)
  })

  it('① reads the DSH argument name first, then upstream’s three', () => {
    expect(readWriteTargetPath({ file_path: 'a.md' })).toBe('a.md')
    expect(readWriteTargetPath({ filePath: 'b.md' })).toBe('b.md')
    expect(readWriteTargetPath({ path: 'c.md' })).toBe('c.md')
    expect(readWriteTargetPath({ file: 'd.md' })).toBe('d.md')
    // DSH's name wins when both are present.
    expect(readWriteTargetPath({ file_path: 'dsh.md', filePath: 'upstream.md' })).toBe('dsh.md')
    expect(readWriteTargetPath({})).toBeUndefined()
    expect(readWriteTargetPath({ file_path: '' })).toBeUndefined()
    expect(readWriteTargetPath(null)).toBeUndefined()
  })
})

describe('P3-T16 prometheus-md-only — the path policy (upstream path-policy.ts)', () => {
  const root = '/workspace'

  it('② allows `.md` inside a `.omo` segment, relative or absolute', () => {
    expect(isAllowedFile('.omo/plans/plan.md', root)).toBe(true)
    expect(isAllowedFile('/workspace/.omo/plans/plan.md', root)).toBe(true)
    expect(isAllowedFile('.omo/drafts/note.md', root)).toBe(true)
  })

  it('② allows Windows separators, mixed separators and an upper-case extension', () => {
    expect(isAllowedFile('.omo\\plans\\plan.md', root)).toBe(true)
    expect(isAllowedFile('.omo\\plans/plan.md', root)).toBe(true)
    expect(isAllowedFile('.omo/plans/PLAN.MD', root)).toBe(true)
  })

  it('② rejects a non-`.md` file inside `.omo`', () => {
    expect(isAllowedFile('.omo/plans/plan.txt', root)).toBe(false)
    expect(isAllowedFile('.omo/plans/plan', root)).toBe(false)
    expect(isAllowedFile('.omo/plans/plan.md.bak', root)).toBe(false)
  })

  it('② rejects an `.md` file outside `.omo`', () => {
    expect(isAllowedFile('notes.md', root)).toBe(false)
    expect(isAllowedFile('/workspace/README.md', root)).toBe(false)
  })

  it('② rejects a path that escapes the workspace root', () => {
    expect(isAllowedFile('../.omo/plan.md', root)).toBe(false)
    expect(isAllowedFile('/tmp/.omo/plan.md', root)).toBe(false)
  })

  it('② requires a real `.omo` SEGMENT, not a substring', () => {
    expect(isAllowedFile('.omo-backup/plan.md', root)).toBe(false)
    expect(isAllowedFile('x.omo/plan.md', root)).toBe(false)
    expect(isAllowedFile('nested/.omo.md', root)).toBe(false)
  })
})

describe('P3-T16 prometheus-md-only — the identity surface', () => {
  it('③ reads the persona off the child’s own descriptor', () => {
    expect(readChildPersona(prometheusSession())).toContain(PROMETHEUS_PERSONA_ANCHOR)
    expect(readChildPersona(siblingSession())).toContain('omo-explore')
    expect(readChildPersona(fakeSession({ persona: null }))).toBeUndefined()
    expect(readChildPersona(fakeSession())).toBeUndefined()
    expect(readChildPersona(null)).toBeUndefined()
    // A session with no in-memory log at all is simply "not identifiable".
    expect(readChildPersona({ header: { cwd: '/w' } })).toBeUndefined()
  })

  it('③ identifies ONLY the prometheus persona, caching a found legacy persona', () => {
    const identityCache = cache()
    const child = prometheusSession()
    expect(isPrometheusSession(child, identityCache)).toBe(true)
    // T6-B1 cache shape: the durable legacy persona is cached (no preset face
    // in the default deps → the legacy arm resolved the identity).
    expect(identityCache.get(child)).toEqual({ legacyPersona: expect.stringContaining(PROMETHEUS_PERSONA_ANCHOR) })
    const sibling = siblingSession()
    expect(isPrometheusSession(sibling, identityCache)).toBe(false)
    expect(identityCache.get(sibling)).toEqual({ legacyPersona: expect.stringContaining('omo-explore') })
    expect(isPrometheusSession(null, identityCache)).toBe(false)
  })

  it('③ stays SILENT for a one-shot child (the measured descriptor carries no persona)', () => {
    // dsh-subagent/lib/index.js:3150-3154 builds the foreground descriptor as
    // `snapshotSubagentDescriptor({mode:'one-shot', provider, label})` — the
    // one-shot schema has NO persona field, so a foreground prometheus
    // delegation cannot be identified. This is the measured coverage boundary
    // recorded in the module header, pinned here so it cannot be mistaken for
    // "identity always works".
    const oneShot = {
      header: { cwd: '/workspace', origin: 'subagent' },
      ownEvents: () => [
        {
          type: 'subagent/descriptor',
          data: { version: 3, mode: 'one-shot', provider: 'spawn', label: 'Draft the plan' },
        },
      ],
    }
    expect(readChildPersona(oneShot)).toBeUndefined()
    expect(isPrometheusSession(oneShot, cache())).toBe(false)
    expect(decidePrometheusMdOnlyDeny(
      writeExec('write', { file_path: 'src/index.ts' }, oneShot),
      cache(),
      cwdOf(writeExec('write', { file_path: 'src/index.ts' }, oneShot))
    )).toBeUndefined()
  })

  it('③ does NOT cache an UNDECIDABLE child (it may gain its legacy carrier)', () => {
    // T6-B1: a `header.origin==='subagent'` session inside its creation
    // window can legitimately have neither a known preset (no projections face
    // here) nor a descriptor yet. The verdict is undecidable → fail-open AND
    // not cached, so the descriptor that lands later is still observed.
    const identityCache = cache()
    const late: { header: { cwd: string; origin: string }; events: unknown[]; ownEvents?: () => readonly unknown[] } = {
      header: { cwd: '/workspace', origin: 'subagent' },
      events: [],
    }
    late.ownEvents = () => late.events
    expect(isPrometheusSession(late, identityCache)).toBe(false)
    expect(identityCache.has(late)).toBe(false)
    late.events.push({
      type: 'subagent/descriptor',
      data: { version: 3, mode: 'continuable', provider: 'spawn', label: 'x', persona: PROMETHEUS_PERSONA_ANCHOR },
    })
    expect(isPrometheusSession(late, identityCache)).toBe(true)
    expect(identityCache.get(late)).toEqual({ legacyPersona: PROMETHEUS_PERSONA_ANCHOR })
  })

  it('③ caches the settled NOT-A-CHILD answer (origin is durable)', () => {
    const identityCache = cache()
    const conductor = fakeSession({ agentPreset: PROMETHEUS_CHILD_PRESET_ID }) // origin absent — top-level
    expect(isPrometheusSession(conductor, identityCache)).toBe(false)
    expect(identityCache.get(conductor)).toEqual({})
    expect(isPrometheusSession(conductor, identityCache)).toBe(false) // cached hit stays false
  })
})

describe('T6-B1 prometheus-md-only — new identity source canaries (plan §4.4, Q-4 shapes)', () => {
  /** Q-4 §a verbatim shape: child header carries the CHILD preset id, the
   * descriptor carries NO persona and NO toolFilter. */
  const knownDeps = (projections?: PresetProjectionsLike): ChildIdentityDeps => ({
    knownChildPresetIds: PROMETHEUS_KNOWN_CHILD_PRESET_IDS,
    ...(projections === undefined ? {} : { projections }),
  })

  it('CANARY+ preset identity WITHOUT persona (rc.2 new child) → deny fires, {presetId} cached', () => {
    const identityCache = cache()
    const session = fakeSession({
      origin: 'subagent',
      agentPreset: PROMETHEUS_CHILD_PRESET_ID,
      persona: null, // descriptor exists, NO persona (F-5 measured shape)
    })
    const projections = projectionsDouble({ headerAgentPreset: PROMETHEUS_CHILD_PRESET_ID, selected: ['omo-prometheus'] })
    expect(isPrometheusSession(session, identityCache, knownDeps(projections))).toBe(true)
    expect(identityCache.get(session)).toEqual({ presetId: PROMETHEUS_CHILD_PRESET_ID })
    const exec = writeExec('write', { file_path: 'src/index.ts' }, session)
    expect(decidePrometheusMdOnlyDeny(exec, identityCache, cwdOf(exec), knownDeps(projections))?.kind).toBe('deny')
  })

  it('CANARY+ legacy REAL shape header=concerto + descriptor persona → still fires (H-2)', () => {
    const identityCache = cache()
    // 0.2.0 REAL shape: header.agentPreset is the PARENT conductor preset.
    const session = fakeSession({
      origin: 'subagent',
      agentPreset: 'concerto',
      persona: `# Prometheus: Interview-Style Strategic Planner\nYou are **${PROMETHEUS_PERSONA_ANCHOR}**, a planning consultant.\n`,
    })
    const projections = projectionsDouble({ headerAgentPreset: 'concerto', face: 'stateOf' })
    expect(isPrometheusSession(session, identityCache, knownDeps(projections))).toBe(true)
    expect(identityCache.get(session)).toEqual({ legacyPersona: expect.stringContaining(PROMETHEUS_PERSONA_ANCHOR) })
  })

  it('CANARY− selected覆盖header: P wins over header, no header short-circuit', () => {
    const identityCache = cache()
    // header says prometheus at creation; a later `agent-preset/selected`
    // advanced the projection to a sibling → P胜, the gate must go quiet.
    const session = fakeSession({ origin: 'subagent', agentPreset: PROMETHEUS_CHILD_PRESET_ID, persona: null })
    const projections = projectionsDouble({ headerAgentPreset: PROMETHEUS_CHILD_PRESET_ID, selected: ['omo-explore'] })
    expect(isPrometheusSession(session, identityCache, knownDeps(projections))).toBe(false)
    expect(identityCache.get(session)).toEqual({ presetId: 'omo-explore' })
  })

  it('CANARY− top-level session SELECTING an internal child preset is not a child (H-2)', () => {
    const identityCache = cache()
    // origin absent — a conductor that picked `omo-prometheus` by hand. The
    // child verdict short-circuits BEFORE any preset read.
    const session = fakeSession({ origin: null, agentPreset: PROMETHEUS_CHILD_PRESET_ID })
    const projections = projectionsDouble({ headerAgentPreset: PROMETHEUS_CHILD_PRESET_ID })
    expect(isPrometheusSession(session, identityCache, knownDeps(projections))).toBe(false)
    expect(identityCache.get(session)).toEqual({})
    const exec = writeExec('write', { file_path: 'src/index.ts' }, session)
    expect(decidePrometheusMdOnlyDeny(exec, identityCache, cwdOf(exec), knownDeps(projections))).toBeUndefined()
  })

  it('CANARY undecidable: child + concerto projection + no persona → silent, uncached', () => {
    const identityCache = cache()
    const session = fakeSession({ origin: 'subagent', agentPreset: 'concerto', persona: null })
    const projections = projectionsDouble({ headerAgentPreset: 'concerto' })
    expect(isPrometheusSession(session, identityCache, knownDeps(projections))).toBe(false)
    expect(identityCache.has(session)).toBe(false) // nothing durable → re-read next call
  })

  it('fail-open ②: an unreadable projections face never throws and never denies', () => {
    const identityCache = cache()
    const session = fakeSession({ origin: 'subagent', agentPreset: PROMETHEUS_CHILD_PRESET_ID, persona: null })
    const throwing = projectionsDouble({ throws: true })
    expect(isPrometheusSession(session, identityCache, knownDeps(throwing))).toBe(false)
    expect(identityCache.has(session)).toBe(false)
  })

  it('warm AND cold (Q-4 §d): the same durable store shape re-asserts identically', () => {
    // WARM: one live session object, two reads — the second is served by the
    // cache and must carry the SAME answer.
    const warmCache = cache()
    const projections = projectionsDouble({ headerAgentPreset: PROMETHEUS_CHILD_PRESET_ID, selected: ['omo-prometheus'] })
    const warm = fakeSession({ origin: 'subagent', agentPreset: PROMETHEUS_CHILD_PRESET_ID, persona: null })
    expect(isPrometheusSession(warm, warmCache, knownDeps(projections))).toBe(true)
    expect(isPrometheusSession(warm, warmCache, knownDeps(projections))).toBe(true) // cache hit, same answer
    // COLD: a fresh session object rebuilt from the SAME durable header shape
    // (Q-4 §d: origin/agentPreset/descriptor all readable after restart) with
    // a fresh cache → the same assertion repeats.
    const coldCache = cache()
    const cold = fakeSession({ origin: 'subagent', agentPreset: PROMETHEUS_CHILD_PRESET_ID, persona: null })
    expect(isPrometheusSession(cold, coldCache, knownDeps(projections))).toBe(true)
    expect(coldCache.get(cold)).toEqual({ presetId: PROMETHEUS_CHILD_PRESET_ID })
  })

  it('③ reads the workspace root from the session header', () => {
    expect(readSessionCwd(prometheusSession('/w2'))).toBe('/w2')
    expect(readSessionCwd({ header: {} })).toBeUndefined()
    expect(readSessionCwd({})).toBeUndefined()
    expect(readSessionCwd(null)).toBeUndefined()
  })

  it('⑥ DRIFT GUARD: the anchor appears in exactly one shipped persona file', () => {
    const personaDir = join(
      process.cwd(),
      'patches/omo-dsh/omo-agents/system-sections',
    )
    const files = readdirSync(personaDir).filter((name) => name.endsWith('-persona.md'))
    expect(files.length).toBeGreaterThanOrEqual(10)
    const carriers = files.filter((name) =>
      readFileSync(join(personaDir, name), 'utf8').includes(PROMETHEUS_PERSONA_ANCHOR))
    expect(carriers).toEqual(['prometheus-persona.md'])
    // …and the constant really points at that file.
    expect(PROMETHEUS_PERSONA_FILE.endsWith('prometheus-persona.md')).toBe(true)
    expect(readFileSync(join(process.cwd(), PROMETHEUS_PERSONA_FILE), 'utf8'))
      .toContain(PROMETHEUS_PERSONA_ANCHOR)
  })
})

describe('P3-T16 prometheus-md-only — the B deny decision', () => {
  it('④ denies a non-.md write from the prometheus child with upstream’s message', () => {
    const session = prometheusSession()
    const exec = writeExec('write', { file_path: 'src/index.ts' }, session)
    const decision = decidePrometheusMdOnlyDeny(
      exec,
      cache(),
      cwdOf(exec)
    ) as PreDecision | undefined
    expect(decision?.kind).toBe('deny')
    expect(decision?.reason).toBe(
      `[${HOOK_NAME}] Prometheus is a planning agent. File operations restricted to `
      + '.omo/*.md plan files only. '
      + 'Do NOT route this change through a subagent either - delegated implementation is still '
      + 'implementation. '
      + 'Record the intended change as a todo in the plan; implementation starts only in a '
      + 'separate execution session the caller opens. '
      + 'Attempted to modify: src/index.ts.',
    )
    // DSH materializes `Error: ${reason}`; the reason must not pre-empt that.
    expect(decision?.reason?.startsWith('Error: ')).toBe(false)
    expect(decision?.reason).toContain(`[${HOOK_NAME}]`)
  })

  it('④ denies an `edit` too, and an `.md` outside `.omo`', () => {
    expect(decidePrometheusMdOnlyDeny(
      writeExec('edit', { file_path: 'README.md' }, prometheusSession()),
      cache(),
      cwdOf(writeExec('edit', { file_path: 'README.md' }, prometheusSession()))
    )?.kind).toBe('deny')
    expect(decidePrometheusMdOnlyDeny(
      writeExec('write', { path: 'notes.md' }, prometheusSession()),
      cache(),
      cwdOf(writeExec('write', { path: 'notes.md' }, prometheusSession()))
    )?.kind).toBe('deny')
  })

  it('④ passes an allowed `.omo/*.md` write', () => {
    expect(decidePrometheusMdOnlyDeny(
      writeExec('write', { file_path: '.omo/plans/plan.md' }, prometheusSession()),
      cache(),
      cwdOf(writeExec('write', { file_path: '.omo/plans/plan.md' }, prometheusSession()))
    )).toBeUndefined()
    expect(decidePrometheusMdOnlyDeny(
      writeExec('edit', { file_path: '.omo/plans/plan.md' }, prometheusSession('/workspace')),
      cache(),
      cwdOf(writeExec('edit', { file_path: '.omo/plans/plan.md' }, prometheusSession('/workspace')))
    )).toBeUndefined()
  })

  it('④ passes every other agent: a sibling child, the conductor, a foreign session', () => {
    expect(decidePrometheusMdOnlyDeny(
      writeExec('write', { file_path: 'src/index.ts' }, siblingSession()),
      cache(),
      cwdOf(writeExec('write', { file_path: 'src/index.ts' }, siblingSession()))
    )).toBeUndefined()
    expect(decidePrometheusMdOnlyDeny(
      writeExec('write', { file_path: 'src/index.ts' }, fakeSession()),
      cache(),
      cwdOf(writeExec('write', { file_path: 'src/index.ts' }, fakeSession()))
    )).toBeUndefined()
    expect(decidePrometheusMdOnlyDeny(
      { name: 'write', arguments: { file_path: 'src/index.ts' } },
      cache(),
      cwdOf({ name: 'write', arguments: { file_path: 'src/index.ts' } })
    )).toBeUndefined()
  })

  it('④ passes non-write tools and a missing path (upstream’s early returns)', () => {
    expect(decidePrometheusMdOnlyDeny(
      writeExec('read', { file_path: 'src/index.ts' }, prometheusSession()),
      cache(),
      cwdOf(writeExec('read', { file_path: 'src/index.ts' }, prometheusSession()))
    )).toBeUndefined()
    expect(decidePrometheusMdOnlyDeny(
      writeExec('write', {}, prometheusSession()),
      cache(),
      cwdOf(writeExec('write', {}, prometheusSession()))
    )).toBeUndefined()
    // No cwd → the policy cannot be applied → delegate rather than guess.
    expect(decidePrometheusMdOnlyDeny(
      writeExec('write', { file_path: 'src/index.ts' }, fakeSession({ persona: PROMETHEUS_PERSONA_ANCHOR, cwd: '' })),
      cache(),
      cwdOf(writeExec('write', { file_path: 'src/index.ts' }, fakeSession({ persona: PROMETHEUS_PERSONA_ANCHOR, cwd: '' })))
    )).toBeUndefined()
  })

  it('④ buildPrometheusDenyReason is stable', () => {
    expect(buildPrometheusDenyReason('a/b.ts')).toBe(buildPrometheusDenyReason('a/b.ts'))
    expect(buildPrometheusDenyReason('a/b.ts')).toContain('Attempted to modify: a/b.ts.')
  })
})

describe('P3-T16 prometheus-md-only — the D workflow reminder', () => {
  function result(text: string, isError = false): { isError: boolean; content: Array<{ type: string; text: string }> } {
    return { isError, content: [{ type: 'text', text }] }
  }

  it('⑤ appends the reminder after an allowed `.omo/plans/` write', () => {
    const exec = writeExec('write', { file_path: '.omo/plans/plan.md' }, prometheusSession())
    const decision = decidePrometheusWorkflowReminder(
      exec,
      result('wrote 12 bytes'),
      cache(),
      cwdOf(exec)
    ) as PostDecision | undefined
    expect(decision?.kind).toBe('accept')
    expect(decision?.content?.[0]?.text).toBe(`wrote 12 bytes${PROMETHEUS_WORKFLOW_REMINDER}`)
    expect(PROMETHEUS_WORKFLOW_REMINDER).toContain('PROMETHEUS MANDATORY WORKFLOW REMINDER')
    // The Phase-4 command face and the delegation steps are NOT in the live text.
    expect(PROMETHEUS_WORKFLOW_REMINDER).not.toContain('/start-work')
    expect(PROMETHEUS_WORKFLOW_REMINDER).not.toContain('task(agent=')
  })

  it('⑤ appends it also to a FAILED allowed write (upstream attached pre-outcome)', () => {
    const exec = writeExec('write', { file_path: '.omo/plans/plan.md' }, prometheusSession())
    const decision = decidePrometheusWorkflowReminder(
      exec,
      result('Error: disk full', true),
      cache(),
      cwdOf(exec)
    )
    expect(decision?.content?.[0]?.text).toContain('Error: disk full')
  })

  it('⑤ leaves a non-plans `.omo` write, another agent and a non-write tool alone', () => {
    expect(decidePrometheusWorkflowReminder(
      writeExec('write', { file_path: '.omo/drafts/note.md' }, prometheusSession()),
      result('ok'),
      cache(),
      cwdOf(writeExec('write', { file_path: '.omo/drafts/note.md' }, prometheusSession()))
    )).toBeUndefined()
    // A path the B half DENIES (`.omo/plans/` but not `.md`) must not carry the
    // reminder either: upstream's policy check THREW before its reminder line, so
    // `isPlansPath` alone is not the gate. Without the path-policy re-check the D
    // half would append the reminder to its OWN deny text here.
    expect(isAllowedFile('.omo/plans/x.txt', '/workspace')).toBe(false)
    expect(decidePrometheusWorkflowReminder(
      writeExec('write', { file_path: '.omo/plans/x.txt' }, prometheusSession()),
      result(`Error: ${buildPrometheusDenyReason('.omo/plans/x.txt')}`, true),
      cache(),
      cwdOf(writeExec('write', { file_path: '.omo/plans/x.txt' }, prometheusSession()))
    )).toBeUndefined()
    expect(decidePrometheusWorkflowReminder(
      writeExec('write', { file_path: '.omo/plans/plan.md' }, siblingSession()),
      result('ok'),
      cache(),
      cwdOf(writeExec('write', { file_path: '.omo/plans/plan.md' }, siblingSession()))
    )).toBeUndefined()
    expect(decidePrometheusWorkflowReminder(
      writeExec('read', { file_path: '.omo/plans/plan.md' }, prometheusSession()),
      result('ok'),
      cache(),
      cwdOf(writeExec('read', { file_path: '.omo/plans/plan.md' }, prometheusSession()))
    )).toBeUndefined()
    expect(decidePrometheusWorkflowReminder(
      writeExec('write', { file_path: '.omo/plans/plan.md' }, prometheusSession()),
      { isError: false, content: [] },
      cache(),
      cwdOf(writeExec('write', { file_path: '.omo/plans/plan.md' }, prometheusSession()))
    )).toBeUndefined()
  })

  it('⑤ is idempotent: an already-reminded result is left alone', () => {
    const exec = writeExec('write', { file_path: '.omo/plans/plan.md' }, prometheusSession())
    expect(decidePrometheusWorkflowReminder(
      exec,
      result(`ok${PROMETHEUS_WORKFLOW_REMINDER}`),
      cache(),
      cwdOf(exec)
    )).toBeUndefined()
  })

  it('⑤ normalizes backslashes and case for the plans test (upstream verbatim)', () => {
    expect(isPlansPath('.omo/plans/x.md')).toBe(true)
    expect(isPlansPath('.OMO\\PLANS\\X.MD')).toBe(true)
    expect(isPlansPath('.omo/drafts/x.md')).toBe(false)
  })
})

describe('P3-T16 prometheus-md-only — listener bodies + registration', () => {
  it('⑥ the B listener returns an explicit deny (never a throw) and delegates otherwise', async () => {
    const identityCache = cache()
    const denied = nextDouble()
    const deny = await handlePrometheusMdOnlyPreExecute(
      writeExec('write', { file_path: 'src/index.ts' }, prometheusSession()),
      denied.next,
      identityCache,
      cwdResolver(writeExec('write', { file_path: 'src/index.ts' }, prometheusSession()))
    )
    expect((deny as PreDecision).kind).toBe('deny')
    expect(denied.calls()).toBe(0)

    const allowed = nextDouble()
    const pass = await handlePrometheusMdOnlyPreExecute(
      writeExec('write', { file_path: '.omo/plans/plan.md' }, prometheusSession()),
      allowed.next,
      identityCache,
      cwdResolver(writeExec('write', { file_path: '.omo/plans/plan.md' }, prometheusSession()))
    )
    expect(pass).toBe(NEXT_RESULT)
    expect(allowed.calls()).toBe(1)
  })

  it('⑥ FAILS OPEN on a throwing payload accessor instead of propagating (discipline ②)', async () => {
    const hostile = {
      get name(): string {
        throw new Error('boom')
      },
      arguments: {},
    }
    const pre = nextDouble()
    expect(await handlePrometheusMdOnlyPreExecute(
      hostile,
      pre.next,
      cache(),
      cwdResolver(hostile)
    )).toBe(NEXT_RESULT)
    expect(pre.calls()).toBe(1)
    const post = nextDouble()
    expect(await handlePrometheusMdOnlyPostExecute(
      hostile,
      { isError: false, content: [] },
      post.next,
      cache(),
      cwdResolver(hostile)
    ))
      .toBe(NEXT_RESULT)
    expect(post.calls()).toBe(1)
  })

  it('⑥ wires BOTH decision surfaces plus the identity-cache reset', () => {
    const { onCalls } = registerAndCapture()
    expect(onCalls.map((call) => call.event)).toEqual([
      PROMETHEUS_MD_ONLY_EVENT,
      PROMETHEUS_MD_ONLY_SECONDARY_EVENT,
      'session/disposed',
    ])
    expect(prometheusRow().event).toBe(PROMETHEUS_MD_ONLY_EVENT)
    expect(prometheusRow().e2eScenario).toBe('prometheus-md-only-denied')
    expect(prometheusRow().status).toBe('ported')
  })

  it('⑥ the session/disposed listener resets the cache and swallows odd payloads', () => {
    const { listenerFor } = registerAndCapture()
    const dispose = listenerFor('session/disposed').listener
    const root = listenerFor(PROMETHEUS_MD_ONLY_EVENT).listener
    expect(typeof root).toBe('function')
    expect(() => dispose(null)).not.toThrow()
    expect(() => dispose('not-a-session')).not.toThrow()
    expect(() => dispose(prometheusSession())).not.toThrow()
  })
})

// ═══════════════════════════════════════════════════════════════════════════
// T2a-B2 — B/D 两半的策略根 = effective cwd（rc.2 `workingDirectory.ensure`）
// 语义锚：q9-workingdir-probe.md §(a)/(d)：读 ensure 返回值，不等 change 事件；
// 服务缺席（当前 pin 的 0.2.0-rc.2 就没有）→ 回退 header.cwd。纯夹具，零 boot。
// ═══════════════════════════════════════════════════════════════════════════

describe('T2a-B2 prometheus-md-only — 策略根跟随 effective cwd', () => {
  const ROOT_A = '/root-a'
  const ROOT_B = '/root-b'
  const PLAN_IN_A = '/root-a/.omo/plans/p.md'

  function wdSurface(state: { cwd: string; failure?: string }): WorkingDirectorySurface {
    return {
      ensure: async (_agent: unknown, signal: AbortSignal) => {
        expect(signal).toBeInstanceOf(AbortSignal) // 永不裸传 undefined
        if (state.failure !== undefined) throw new Error(state.failure)
        return state.cwd
      },
    }
  }

  /** Register through the REAL registrar with a `workingDirectory` service (or none). */
  function registerWith(surface?: WorkingDirectorySurface): {
    pre: (exec: unknown, next: () => Promise<unknown>) => Promise<unknown>
    post: (exec: unknown, result: unknown, next: () => Promise<unknown>) => Promise<unknown>
  } {
    const onCalls: OnCall[] = []
    const ctx: HooksRegistrationContext = {
      on(event, listener) {
        onCalls.push({ event, listener })
        return () => {}
      },
      get: (name: string) => (name === 'workingDirectory' ? surface : undefined),
      effect: () => () => {},
    }
    registerPrometheusMdOnly(ctx, prometheusRow())
    const pre = onCalls.find((c) => c.event === PROMETHEUS_MD_ONLY_ID)
      ?? onCalls.find((c) => c.event === 'tools/pre-execute')
    const post = onCalls.find((c) => c.event === PROMETHEUS_MD_ONLY_SECONDARY_EVENT)
    if (pre === undefined || post === undefined) throw new Error('registrar wiring incomplete')
    return {
      pre: (exec, next) => pre.listener(exec, next) as Promise<unknown>,
      post: (exec, result, next) => post.listener(exec, result, next) as Promise<unknown>,
    }
  }

  function execIntoA(signal?: AbortSignal): Record<string, unknown> {
    const exec = writeExec('write', { file_path: PLAN_IN_A }, prometheusSession(ROOT_A))
    return signal === undefined ? exec : { ...exec, signal }
  }

  it('① ensure 返回初值（=header.cwd）→ 允许的 plans 写入照旧通行', async () => {
    const { pre, post } = registerWith(wdSurface({ cwd: ROOT_A }))
    const next = nextDouble()
    expect(await pre(execIntoA(), next.next)).toBe(NEXT_RESULT)
    expect(next.calls()).toBe(1)
    const appended = await post(execIntoA(), { isError: false, content: [{ type: 'text', text: 'wrote' }] }, next.next)
    expect((appended as PostDecision).content?.[0]?.text).toContain('wrote')
  })

  it('② cd 后 ensure 返回新 cwd → 同一绝对路径对新根重估＝deny', async () => {
    const state = { cwd: ROOT_A }
    const { pre } = registerWith(wdSurface(state))
    const next = nextDouble()
    expect(await pre(execIntoA(), next.next)).toBe(NEXT_RESULT) // 旧根：允许
    state.cwd = ROOT_B // `working_directory({cd})` 之后
    const denied = await pre(execIntoA(), next.next) as PreDecision | undefined
    expect(denied?.kind).toBe('deny')
    expect(denied?.reason).toContain(PLAN_IN_A)
  })

  it('③ 服务缺席 → 回退 header.cwd（0.2.0-rc.2 现状，不 deny）', async () => {
    const { pre } = registerWith(undefined)
    const next = nextDouble()
    expect(await pre(execIntoA(), next.next)).toBe(NEXT_RESULT)
  })

  it('④ ensure 抛错 → fail-open：按 header.cwd 通行 + 一行 NOTE（纪律②）', async () => {
    const warnings: string[] = []
    const originalWarn = console.warn
    console.warn = (line: unknown) => { warnings.push(String(line)) }
    try {
      const { pre } = registerWith(wdSurface({ cwd: ROOT_B, failure: 'WORKING_DIRECTORY_UNAVAILABLE' }))
      const next = nextDouble()
      // 服务坏了：回退 header.cwd=/root-a ⇒ 这条 .omo/plans/*.md 仍然允许，绝不抛。
      expect(await pre(execIntoA(), next.next)).toBe(NEXT_RESULT)
      expect(warnings.filter((line) => line.includes('workingDirectory.ensure failed'))).toHaveLength(1)
    } finally {
      console.warn = originalWarn
    }
  })

  // R1-M2（失败路径收口）：abort 类抛错＝fiber teardown 瞬间，绝不回退 header.cwd
  // （陈旧根）——resolveEffectiveCwd 返回 undefined，`decidePrometheusMdOnlyDeny`
  // 走现成的 cwd===undefined 短路放行；post 半区同理（append 决策 undefined）。
  it('④b abort 类抛错 → cwd 不可得 → 决策按 cwd===undefined 短路（不回退陈旧根）', async () => {
    const warnings: string[] = []
    const originalWarn = console.warn
    console.warn = (line: unknown) => { warnings.push(String(line)) }
    try {
      const abortErr = new Error('The operation was aborted')
      abortErr.name = 'AbortError'
      const { pre, post } = registerWith({ ensure: async () => { throw abortErr } })
      const next = nextDouble()
      expect(await pre(execIntoA(), next.next)).toBe(NEXT_RESULT)
      expect(await post(execIntoA(), { isError: false, content: [{ type: 'text', text: 'ok' }] }, next.next)).toBe(NEXT_RESULT)
      // NOTE 是 once-per-registration 旗标（registrar 的 note），abort 行恰好一条。
      expect(warnings.filter((line) => line.includes('workingDirectory.ensure aborted'))).toHaveLength(1)
      expect(warnings.filter((line) => line.includes('falling back to session.header.cwd'))).toHaveLength(0)
    } finally {
      console.warn = originalWarn
    }
  })

  it('⑤ 载荷自带 signal 被用于 ensure（优先于注册期 controller）', async () => {
    const ac = new AbortController()
    let seen: AbortSignal | undefined
    const surface: WorkingDirectorySurface = {
      ensure: async (_agent, signal) => { seen = signal; return ROOT_A },
    }
    const { pre } = registerWith(surface)
    await pre(execIntoA(ac.signal), nextDouble().next)
    expect(seen).toBe(ac.signal)
  })

  it('⑥ resolveEffectiveCwd 的叶子语义：ensure 值优先、非字符串回退 header.cwd', async () => {
    const session = prometheusSession('/workspace')
    const exec = { agent: { session }, signal: new AbortController().signal }
    const notes: string[] = []
    expect(await resolveEffectiveCwd(exec, { ensure: async () => '/elsewhere' }, new AbortController().signal, (l) => notes.push(l))).toBe('/elsewhere')
    expect(await resolveEffectiveCwd(exec, { ensure: async () => '' }, new AbortController().signal, (l) => notes.push(l))).toBe('/workspace')
    expect(notes.filter((l) => l.includes('returned no cwd'))).toHaveLength(1)
    expect(await resolveEffectiveCwd(exec, undefined, new AbortController().signal, () => {})).toBe('/workspace')
  })

  // R1-M2 叶子语义：abort 类失败（`AbortError` 名字 / 使用的 signal 已 abort 时的
  // 任何抛出）→ `undefined`（cwd 不可得），**绝不**回退 header.cwd 的陈旧根。
  it('⑥b abort 类 ensure 失败 → undefined（AbortError 与已 abort signal 两形态，无陈旧回退）', async () => {
    const session = prometheusSession('/workspace')
    const notes: string[] = []
    const abortErr = new Error('The operation was aborted')
    abortErr.name = 'AbortError'
    expect(await resolveEffectiveCwd(
      { agent: { session }, signal: new AbortController().signal },
      { ensure: async () => { throw abortErr } },
      new AbortController().signal,
      (l) => notes.push(l),
    )).toBeUndefined()
    const aborted = AbortSignal.abort()
    expect(await resolveEffectiveCwd(
      { agent: { session }, signal: aborted },
      { ensure: async () => { throw new Error('fiber gone') } },
      aborted,
      (l) => notes.push(l),
    )).toBeUndefined()
    expect(notes.filter((l) => l.includes('workingDirectory.ensure aborted'))).toHaveLength(2)
    expect(notes.filter((l) => l.includes('falling back to session.header.cwd'))).toHaveLength(0)
  })
})

// ═══════════════════ D-T2aB2-T1 — the absent-service registration NOTE ═══════
// never-fires 形态（0.2.0-rc.2 实测，raw
// .omo/evidence/p65t2a/b2/inject-absence-probe.out.txt）下注册末尾必须恰好一行
// WORKING_DIRECTORY_MISSING_NOTE；后续回调与每次读取都不许刷屏。
describe('D-T2aB2-T1 prometheus-md-only — workingDirectory absent NOTE (exactly once)', () => {
  it('never-fires inject → registration emits exactly one WORKING_DIRECTORY_MISSING_NOTE; later callbacks and reads add none', async () => {
    const warnings: string[] = []
    const originalWarn = console.warn
    console.warn = (line: unknown) => { warnings.push(String(line)) }
    const injectCallbacks: Array<(injected: { readonly [name: string]: unknown }) => unknown> = []
    const onCalls: OnCall[] = []
    const ctx: HooksRegistrationContext = {
      on(event, listener) {
        onCalls.push({ event, listener })
        return () => {}
      },
      get: () => undefined,
      // NEVER-FIRES: the pinned cordis never runs this callback for an absent
      // service (probe FACT(2b): fired=false after ≥1000ms).
      inject: (_deps, callback) => {
        injectCallbacks.push(callback)
        return () => {}
      },
      effect: () => () => {},
    }
    try {
      registerPrometheusMdOnly(ctx, prometheusRow())
      const hits = () => warnings.filter((line) => line.includes(WORKING_DIRECTORY_MISSING_NOTE)).length
      expect(hits()).toBe(1)
      // A LATER fires-but-absent callback must not add a second line.
      for (const callback of injectCallbacks) callback({})
      expect(hits()).toBe(1)
      // A tool call must not spam: the absent surface falls back to header.cwd
      // silently (a bare non-descriptor session — this step only proves that the
      // fallback path adds no NOTE).
      const pre = onCalls.find((call) => call.event === 'tools/pre-execute')
      if (pre === undefined) throw new Error('registrar did not wire tools/pre-execute')
      const exec = {
        name: 'write',
        arguments: { file_path: 'notes.md' },
        agent: { session: { header: { cwd: '/wd-absent-probe' } } },
      }
      expect(await pre.listener(exec, async () => NEXT_RESULT)).toBe(NEXT_RESULT)
      expect(hits()).toBe(1)
    } finally {
      console.warn = originalWarn
    }
  })
})

// ═══════════════════════════════════════════════════════════════════════════
// T6-B2 — registrar 的 effective-preset 获面改延迟注入（B1 遗留收口）
// 缺陷类：`ctx.get` 是严格读，`agentPresets` 晚于本 hook 变 ACTIVE 时注册期读到
// undefined；一次性获面 ⇒ 整个生命周期只剩 legacy persona 腿 ⇒ rc.2 的 child
// descriptor 不带 persona（Q-4 §a/F-5）⇒ **deny 闸永久漏判且静默**。
// ═══════════════════════════════════════════════════════════════════════════

describe('T6-B2 prometheus-md-only — preset 面晚可见仍不降级（deferred inject）', () => {
  /** A ctx whose `get` MISSES both faces and whose `inject` records its arms. */
  function lateFaceContext(face: PresetProjectionsLike): {
    ctx: HooksRegistrationContext
    onCalls: OnCall[]
    arms: { deps: readonly string[]; callback: (injected: Record<string, unknown>) => unknown }[]
    fire: (name: string) => void
  } {
    const onCalls: OnCall[] = []
    const arms: { deps: readonly string[]; callback: (injected: Record<string, unknown>) => unknown }[] = []
    const ctx: HooksRegistrationContext = {
      on(event, listener) { onCalls.push({ event, listener }); return () => {} },
      get: () => undefined, // the strict read MISSES: the face is not ACTIVE yet.
      inject: (deps, callback) => {
        arms.push({ deps, callback: callback as (injected: Record<string, unknown>) => unknown })
        return () => {}
      },
    }
    return {
      ctx,
      onCalls,
      arms,
      fire: (name: string) => {
        const arm = arms.find((candidate) => candidate.deps.includes(name))
        if (arm === undefined) throw new Error(`no inject armed for "${name}"`)
        arm.callback({ [name]: face, get: () => face })
      },
    }
  }

  it('both faces armed as SEPARATE inject arms (a merged list would never fire)', () => {
    const harness = lateFaceContext(projectionsDouble({ headerAgentPreset: PROMETHEUS_CHILD_PRESET_ID }))
    registerPrometheusMdOnly(harness.ctx, prometheusRow())
    // 身份面两条臂；`workingDirectory` 那条是 T2a 的，不算在这里。
    const identityArms = harness.arms
      .flatMap((arm) => arm.deps)
      .filter((name) => name === 'agentPresets' || name === 'sessionProjections')
      .sort()
    expect(identityArms).toEqual(['agentPresets', 'sessionProjections'])
    // **绝不能**是合成的一条 `agentPresets+sessionProjections`：inject 要求列出的
    // 依赖全部在场，两版本各只有一个面 ⇒ 合成臂永不触发。
    expect(harness.arms.some((arm) => arm.deps.includes('agentPresets') && arm.deps.includes('sessionProjections'))).toBe(false)
  })

  it('a face that arrives AFTER registration reaches the live gate: deny fires, NOTE stays at one', async () => {
    const session = fakeSession({ origin: 'subagent', agentPreset: PROMETHEUS_CHILD_PRESET_ID, persona: null })
    const exec = writeExec('write', { file_path: 'src/index.ts' }, session)
    const harness = lateFaceContext(projectionsDouble({ headerAgentPreset: PROMETHEUS_CHILD_PRESET_ID }))
    const warns: string[] = []
    const originalWarn = console.warn
    console.warn = (line: unknown) => { warns.push(String(line)) }
    try {
      registerPrometheusMdOnly(harness.ctx, prometheusRow())
      // 注册末尾：面不可观测 ⇒ 恰好一行具名 NOTE（静默的 fail-open 不允许）。
      const noteHits = () => warns.filter((line) => line.includes(PRESET_PROJECTIONS_MISSING_NOTE)).length
      expect(noteHits()).toBe(1)
      const pre = harness.onCalls.find((call) => call.event === PROMETHEUS_MD_ONLY_EVENT)
      if (pre === undefined) throw new Error('registrar wiring incomplete')
      const next = nextDouble()
      // 面缺席时的降级形态：child 无 persona ⇒ undecidable ⇒ **不 deny**（fail-open）。
      const before = await (pre.listener as (exec: unknown, next: unknown) => Promise<unknown>)(exec, next.next)
      // 不 deny ⇒ 原样 `next()`，哨兵值 `accept` 就是「本步照常放行」的证据。
      expect(before).toBe(NEXT_RESULT)
      expect(next.calls()).toBe(1)
      // 晚到的面落地（inject 回调刷新同一个 deps 对象——getter 的作用域）。
      harness.fire('agentPresets')
      const lateNext = nextDouble()
      const after = await (pre.listener as (exec: unknown, next: unknown) => Promise<unknown>)(exec, lateNext.next)
      expect((after as { kind?: string }).kind).toBe('deny')
      expect(lateNext.calls()).toBe(0)
      // NOTE 仍是恰好一行：晚到的面不追发、也不回收它。
      expect(noteHits()).toBe(1)
    } finally {
      console.warn = originalWarn
    }
  })
})
