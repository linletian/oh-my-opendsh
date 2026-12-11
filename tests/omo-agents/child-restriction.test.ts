// T3-B2 — the per-child restriction layer (phase6.5-plan.md §4.3 H-3/R2-H-3;
// phase6.5-tasks.md T3 "per-child restriction layer"; semantics pinned by
// .omo/evidence/p65t1/q13-restriction-probe.md).
//
// FAKE-BY-DESIGN (the brief: fake first, no real boot). The installed-suite
// sibling tests/omo-agents/roster-toolfilter-mechanism.test.ts DOES mount the
// installed runtime — it is the Q-3 `toolFilter` mechanism pin through cordis +
// dsh-tools + dsh-scope + `applyChildComposition`, and it stays the place where
// real `tools.restrict` behaviour is proven. This suite is its unit twin: the
// fake models exactly the semantics Q-13 MEASURED and nothing more, so a
// regression in the LAYER (not in dsh) turns this red:
//   * `admits()` is re-evaluated per view() ⇒ allow covers late registrations,
//     deny does not (probe §f, tester legs L30-31 / L53-55);
//   * restrict validates names against the scope-visible union and THREW
//     atomically, applying nothing (probe §c);
//   * restrict returns a disposer; layers intersect and dispose lifts exactly
//     one (probe §e);
//   * restrict/dispose emit a payload-less `tools/change` synchronously, so
//     the layer's recompute needs a reentry guard (probe §d/§e);
//   * restrict after the child settled THREW `cannot create effect on inactive
//     context` (probe §a/§e).
// Anything the fake would have to invent to pass is a bug in the layer.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DELEGATION_TOOL_NAMES,
  RC2_DENY_TOOL_NAMES,
  ROSTER,
} from '../../patches/omo-dsh/omo-agents/src/roster'
import { apply } from '../../patches/omo-dsh/omo-agents/src/index'
import {
  CHILD_RESTRICTION_EVENTS,
  RESTRICTION_FACE_MISSING_NOTE,
  failClosedFilter,
  hasDefinitionsFace,
  registerChildRestrictionLayer,
  resolveChildPresetIdentity,
  sanitizeFilterAgainstRootGlobals,
  type ChildRestrictionLayer,
} from '../../patches/omo-dsh/omo-agents/src/child-restriction'

/** The Host-global leak Q-13 measured in the real rc.2 shape (probe §f). */
/** The Host-global leak Q-13 measured, plus the bundle-enabled delegation
 * globals plan §4.3 §H-3 names (`subagent`/`subagent_fork` reach the root
 * view through `RC2_DENY_TOOL_NAMES`, which is what a deny seat intersects). */
const HOST_GLOBALS = ['working_directory', 'subagent', 'subagent_fork'] as const
/**
 * The bundle-enabled root view plan §4.3 H-3 names: the Codex/Claude-Code
 * bundles register delegation tools GLOBALLY, so they are part of
 * `toolsSvc.definitions()` and therefore part of a deny seat's sanitized set.
 * Without them the intersection is empty and the layer reports
 * `no-deny-names-in-root-view` — nothing to close, nothing closed.
 */
const BUNDLE_GLOBALS = [...DELEGATION_TOOL_NAMES] as string[]
const TEAM_GLOBALS = ['team_task_create', 'team_task_list', 'team_task_get', 'team_task_update'] as const

/** The scoped tools the looker's own preset row mounts (probe §b). */
const LOOKER_SCOPED = ['read', 'read_image'] as const
const WORKER_SCOPED = ['read', 'write', 'edit'] as const

/** A payload-less event bus mirroring cordis scope dispatch. */
function makeHost() {
  const listeners = new Map<string, Array<(payload?: any) => unknown>>()
  const emitted: string[] = []
  return {
    on(event: string, listener: (payload?: any) => unknown): () => void {
      const list = listeners.get(event) ?? []
      list.push(listener)
      listeners.set(event, list)
      return () => {
        listeners.set(event, (listeners.get(event) ?? []).filter((item) => item !== listener))
      }
    },
    emit(event: string, payload?: any): void {
      emitted.push(event)
      for (const listener of [...(listeners.get(event) ?? [])]) listener(payload)
    },
    listenerCount(event: string): number {
      return (listeners.get(event) ?? []).length
    },
    emitted,
  }
}

/**
 * The fake child tools face. `restrict` models the rc.2 contract:
 * atomic unknown-name validation against the CURRENT visible union, an
 * idempotent disposer that lifts exactly its own layer, and a synchronous
 * payload-less `tools/change` on both restrict and dispose (Q-13 §d/§e).
 */
function makeChildTools(options: {
  readonly host: ReturnType<typeof makeHost>
  readonly scoped?: readonly string[]
  /** LIVE root set — the SAME object the layer's root view reads, so a late
   * registration is one fact in one registry (rc.2 shape, Q-13 §d). */
  readonly rootGlobals?: Set<string> | readonly string[]
  /** Q-13 §a: restrict after the child settled THREW `inactive context`. */
  readonly settled?: boolean
  /** Unknown names pass the guard (only used to test the atomic throw). */
  readonly knownExtras?: readonly string[]
  /**
   * T4-B2b: the INSTALLED production shape. 0.2.0-rc.2's dsh-tools carries NO
   * `definitions` face at all (`register`/`restrict`/`view`/`admits` only —
   * verified against the install), so a faithful 0.2.0 fake must be able to
   * lose the face. `restoreDefinitionsFace()` puts it back to prove the
   * recovery arm.
   */
  readonly withoutDefinitionsFace?: boolean
}) {
  const scoped = new Set(options.scoped ?? [])
  const rootGlobals: Set<string> =
    options.rootGlobals instanceof Set
      ? options.rootGlobals
      : new Set(options.rootGlobals ?? HOST_GLOBALS)
  const knownExtras = new Set(options.knownExtras ?? [])
  let settled = options.settled ?? false
  /** Each entry is one applied restrict layer, in application order. */
  const layers: Array<{ allow?: readonly string[]; deny?: readonly string[] }> = []
  const restrictCalls: Array<{ allow?: readonly string[]; deny?: readonly string[] }> = []
  let disposeCount = 0
  let atomicThrowCount = 0

  const admitted = (name: string): boolean =>
    // One filter, rc.2 `admits()` shape (dsh-tools/lib/index.js:392): an
    // allow-list requires membership, a deny-list requires absence.
    layers.every((layer) =>
      layer.allow !== undefined ? layer.allow.includes(name) : !(layer.deny ?? []).includes(name))

  /** The model-facing schema face: globals + scoped, filtered per layer. */
  const view = (): string[] =>
    [...rootGlobals, ...scoped, ...knownExtras].filter((name) => admitted(name)).sort()

  /** The take-face implementation, kept addressable so the fake can lose and
   * regain the face (T4-B2b). */
  const definitions = (...args: unknown[]): Array<{ name: string }> => {
    // FAKE FIDELITY (arbitration D1, the real rc.2 shape at
    // dsh-tools/lib/index.js:579-581 → view(scope); types/index.d.ts:97-102
    // "omitted selects the global view"; Q-13 probe-b4/index.js:36-38 vs
    // :88-92 read the two faces separately):
    //   * NO scope argument  → the ROOT GLOBAL view (root globals only),
    //   * a scope (the agent) → that CHILD's visible union (root ∪ scoped).
    // A fake returning the union for BOTH faces is what made ⑦b a false
    // green: with the real arity the layer's failure rungs must pass the
    // agent, and this fake turns ⑦b red when they do not.
    const names = args.length === 0 ? [...rootGlobals] : [...rootGlobals, ...scoped]
    return (settled ? [] : names).map((name) => ({ name }))
  }

  const tools: any = {
    definitions,
    /** Late registration of a Host-global tool (Q-13 §d: emits tools/change). */
    registerGlobal(name: string): void {
      rootGlobals.add(name)
      options.host.emit(CHILD_RESTRICTION_EVENTS.toolsChange)
    },
    view,
    restrictCalls,
    disposeCalls: () => disposeCount,
    atomicThrows: () => atomicThrowCount,
    settle(): void {
      settled = true
    },
    restrict(filter: { allow?: readonly string[]; deny?: readonly string[] }): () => void {
      restrictCalls.push({ ...(filter.allow ? { allow: [...filter.allow] } : {}), ...(filter.deny ? { deny: [...filter.deny] } : {}) })
      if (settled) {
        // Q-13 §a/§e verbatim shape.
        throw new Error('cannot create effect on inactive context')
      }
      const names = filter.allow ?? filter.deny ?? []
      const known = new Set<string>([...rootGlobals, ...scoped, ...knownExtras])
      const unknown = names.filter((name) => !known.has(name))
      if (unknown.length > 0) {
        // Atomic, before applying anything (probe §c).
        atomicThrowCount++
        throw new Error(
          `tools.restrict() names unknown global tool "${unknown[0]}"; known global tools: ${[...known].sort().join(', ')}`,
        )
      }
      const layer = { ...(filter.allow ? { allow: [...filter.allow] } : {}), ...(filter.deny ? { deny: [...filter.deny] } : {}) }
      layers.push(layer)
      // restrict emits `tools/change` synchronously, payload-less (probe §d).
      options.host.emit(CHILD_RESTRICTION_EVENTS.toolsChange)
      let lifted = false
      return () => {
        if (lifted) return
        lifted = true
        disposeCount++
        const index = layers.indexOf(layer)
        if (index >= 0) layers.splice(index, 1)
        options.host.emit(CHILD_RESTRICTION_EVENTS.toolsChange)
      }
    },
  }
  // T4-B2b: the 0.2.0 shape is the face being ABSENT, not returning []. The
  // fake deletes the property so the layer's guard is the only thing standing
  // between it and the `TypeError: tools.definitions is not a function` the
  // real 0.2.0 boot produced (raw neg020-v2).
  if (options.withoutDefinitionsFace) {
    delete tools.definitions
    tools.restoreDefinitionsFace = (): void => {
      tools.definitions = definitions
    }
  }
  return tools
}

/** One fake child agent with the identity faces the layer is allowed to read. */
function makeAgent(
  host: ReturnType<typeof makeHost>,
  options: {
    readonly id: string
    readonly presetId?: string
    readonly origin?: 'subagent'
    readonly scoped?: readonly string[]
    /** A LIVE Set shared with `makeLayer` is the faithful shape: ONE root
     * registry, read by both sides (Q-13 §d). */
    readonly rootGlobals?: Set<string> | readonly string[]
    readonly settled?: boolean
    readonly knownExtras?: readonly string[]
    /** Present but without the preset faces = the identity-absent shape. */
    readonly withoutPresetFace?: boolean
    /** T4-B2b: the 0.2.0 tools face — `restrict` present, `definitions` NOT. */
    readonly withoutDefinitionsFace?: boolean
  },
) {
  const tools = makeChildTools({
    host,
    scoped: options.scoped,
    rootGlobals: options.rootGlobals,
    settled: options.settled,
    knownExtras: options.knownExtras,
    withoutDefinitionsFace: options.withoutDefinitionsFace,
  })
  const agentPresets = options.withoutPresetFace
    ? undefined
    : {
        composedPreset: () => options.presetId,
        presetForSession: () => options.presetId,
      }
  const agent = {
    id: options.id,
    session: {
      header: {
        ...(options.presetId ? { agentPreset: options.presetId } : {}),
        ...(options.origin ? { origin: options.origin } : {}),
      },
    },
    ctx: {
      get(name: string): any {
        if (name === 'tools') return tools
        if (name === 'agentPresets') return agentPresets
        return undefined
      },
    },
    tools,
  }
  return agent
}

/** Register the layer against a host plus the root tools view it reads.
 * `withoutDefinitionsFace` builds the INSTALLED 0.2.0-rc.2 root view — the
 * shape whose bare `rootTools.definitions()` call threw at :305 on the real
 * boot (raw neg020-v2); `restoreRootDefinitionsFace()` regains the face. */
function makeLayer(
  host: ReturnType<typeof makeHost>,
  rootDefs: ReadonlySet<string> | readonly string[],
  options?: { readonly withoutDefinitionsFace?: boolean },
): { layer: ChildRestrictionLayer; lines: string[]; restoreRootDefinitionsFace(): void } {
  const lines: string[] = []
  const definitions = (): Array<{ name: string }> =>
    (rootDefs instanceof Set ? [...rootDefs] : [...rootDefs]).map((name) => ({ name }))
  const rootView: any = { definitions }
  if (options?.withoutDefinitionsFace) delete rootView.definitions
  const layer = registerChildRestrictionLayer(host, rootView, (line) => lines.push(line))
  return {
    layer,
    lines,
    restoreRootDefinitionsFace: () => {
      rootView.definitions = definitions
    },
  }
}

const lookerEntry = ROSTER.find((row) => row.id === 'multimodal-looker')!
const exploreEntry = ROSTER.find((row) => row.id === 'explore')!

describe('T3-B2 pure helpers — sanitize + identity (Q-13 §c/§e)', () => {
  it('sanitize intersects a DENY filter with the ROOT GLOBAL view only (never the visible union)', () => {
    const deny = { deny: [...DELEGATION_TOOL_NAMES, ...RC2_DENY_TOOL_NAMES] }
    // Only the names that are really root globals survive; the seat's own
    // scoped tools are NOT in the root view, so they cannot be denied (the
    // §c over-closure RED example: denying scoped read/write → defs n=0).
    const sanitized = sanitizeFilterAgainstRootGlobals(deny, ['working_directory', 'subagent', 'team_task_create'])
    expect(sanitized.deny).toEqual(['subagent'])
    // An allow filter passes through untouched — allow IS the closure (§f).
    expect(sanitizeFilterAgainstRootGlobals({ allow: ['read', 'read_image'] }, [])).toEqual({
      allow: ['read', 'read_image'],
    })
  })

  it('failClosedFilter: allowlist seats collapse to allow:[]; deny seats to the delegation core', () => {
    expect(failClosedFilter(lookerEntry, ['read', 'read_image'])).toEqual({ allow: [] })
    expect(failClosedFilter(exploreEntry, ['explore', 'read', 'working_directory'])).toEqual({
      deny: ['explore'],
    })
  })

  it('identity resolves ONLY from the preset faces; a preset id outside the roster is never a seat', () => {
    expect(resolveChildPresetIdentity({
      id: 'c1',
      session: { header: { agentPreset: 'omo-multimodal-looker', origin: 'subagent' } },
    }).outcome).toBe('seat')
    // The conductor preset, no child origin ⇒ the conductor itself: never a seat.
    expect(resolveChildPresetIdentity({
      id: 'main',
      session: { header: { agentPreset: 'concerto' } },
    }).outcome).toBe('conductor')
    // 0.2.0-rc.2 MEASURED LIMIT: the child header carries the PARENT preset.
    expect(resolveChildPresetIdentity({
      id: 'c2',
      session: { header: { agentPreset: 'concerto', origin: 'subagent' } },
    }).outcome).toBe('inherited-concerto')
    // A foreign/unknown preset cannot be mapped to a class.
    expect(resolveChildPresetIdentity({
      id: 'c3',
      session: { header: { agentPreset: 'someone-elses-preset', origin: 'subagent' } },
    }).outcome).toBe('unknown-preset')
    expect(resolveChildPresetIdentity({ id: 'c4', session: { header: {} } }).outcome).toBe('no-identity')
    expect(resolveChildPresetIdentity({ id: 'c5' }).outcome).toBe('no-identity')
    // `omo-<not-a-seat>` looks like ours but is not in the roster ⇒ unknown.
    expect(resolveChildPresetIdentity({
      id: 'c6',
      session: { header: { agentPreset: 'omo-not-a-seat', origin: 'subagent' } },
    }).outcome).toBe('unknown-preset')
  })

  it('the registry face wins over the header, and a throwing face falls through, never throws', () => {
    const agent = {
      id: 'c7',
      session: { header: { agentPreset: 'concerto', origin: 'subagent' } },
      ctx: {
        get: (name: string) =>
          name === 'agentPresets'
            ? { composedPreset: () => { throw new Error('scope gone') }, presetForSession: () => 'omo-explore' }
            : undefined,
      },
    }
    const verdict = resolveChildPresetIdentity(agent)
    expect(verdict.outcome).toBe('seat')
    expect(verdict.outcome === 'seat' ? verdict.presetId : null).toBe('omo-explore')
  })
})

describe('T3-B2 the restriction layer (agent/created · tools/change · agent/disposed)', () => {
  it('① looker: allow closes the schema face to exactly read + read_image, LATE globals included', () => {
    const host = makeHost()
    const root = new Set<string>([...HOST_GLOBALS, ...TEAM_GLOBALS])
    const { layer, lines } = makeLayer(host, root)
    const agent = makeAgent(host, {
      id: 'child-looker',
      presetId: 'omo-multimodal-looker',
      origin: 'subagent',
      scoped: LOOKER_SCOPED,
      rootGlobals: root,
    })

    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent, source: 'startup' })

    // The Q-13 §b result re-proven at the schema level: the DEFAULT leak
    // (`working_directory`) and the defs-visible team tools are all gone.
    expect(agent.tools.view()).toEqual(['read', 'read_image'])
    expect(agent.tools.restrictCalls).toEqual([{ allow: ['read', 'read_image'] }])
    expect(layer.live().map((item) => item.seatId)).toEqual(['multimodal-looker'])
    expect(lines.some((line) => line.includes('child restriction APPLIED') && line.includes('seat=multimodal-looker'))).toBe(true)

    // allow covers LATE registrations (probe §f): the new global is emitted,
    // the layer recomputes, and the face still carries exactly the two names.
    agent.tools.registerGlobal('late_global_x')
    expect(agent.tools.view()).toEqual(['read', 'read_image'])
    expect(agent.tools.view().includes('late_global_x')).toBe(false)
    expect(layer.counters().recompute).toBeGreaterThanOrEqual(1)
    layer.dispose()
  })

  it('② read-only deny: deny ∩ root defs, recomputed on tools/change; deny does NOT cover late globals', () => {
    const host = makeHost()
    // The root view starts WITHOUT `subagent`: the authored deny set must be
    // sanitized down to names the root really lists (unknown names throw
    // atomically, §c), never passed through verbatim.
    // ONE live root registry for both sides.
    const root = new Set<string>(['working_directory', ...BUNDLE_GLOBALS])
    const { layer } = makeLayer(host, root)
    const agent = makeAgent(host, {
      id: 'child-explore',
      presetId: 'omo-explore',
      origin: 'subagent',
      scoped: WORKER_SCOPED,
      rootGlobals: root,
    })

    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent, source: 'startup' })

    const first = agent.tools.restrictCalls[0]
    expect(first.allow).toBeUndefined()
    // HONEST SET, stated rather than wished: the authored deny metadata for a
    // read-only seat (`roster.ts:restrictionFor`) names the 10 delegation
    // tools plus `RC2_DENY_TOOL_NAMES` — it does NOT name
    // `working_directory`. So the deny layer closes delegation names and the
    // cwd tool STAYS visible on deny seats; only the allowlist seat closes it
    // (test ①). Plan §4.3 assigns the cwd leak to the allowline, and this
    // asymmetry is reported upward as a T3-B2 finding, not hidden by a
    // friendlier assertion.
    expect(first.deny).toEqual([...DELEGATION_TOOL_NAMES])
    expect(first.deny).not.toContain('working_directory')
    expect(agent.tools.view()).toEqual(['edit', 'read', 'working_directory', 'write'])

    // A NEW root global that IS part of the authored deny set arrives late
    // (`RC2_DENY_TOOL_NAMES` names `subagent`): only the recompute closes it,
    // which is why the recompute exists (§d).
    agent.tools.registerGlobal('subagent')
    const second = agent.tools.restrictCalls.at(-1)!
    expect(second.deny).toContain('subagent')
    expect(second.deny).toContain('explore')
    expect(agent.tools.view().includes('subagent')).toBe(false)

    // A late global NOT in the deny set stays visible — deny does not cover
    // late registrations (§f tester leg T-DENY-does-not-cover-late, recorded
    // honestly rather than wished away; this is WHY allow is the primary
    // semantic and only the looker gets a true allowlist).
    root.add('late_not_denied')
    agent.tools.registerGlobal('late_not_denied')
    expect(agent.tools.view()).toContain('late_not_denied')
    expect(layer.counters().recompute).toBeGreaterThanOrEqual(2)
    layer.dispose()
  })

  it('③ per-agent disposer: a replacement disposes the previous layer first', () => {
    const host = makeHost()
    const { layer } = makeLayer(host, HOST_GLOBALS)
    const agent = makeAgent(host, {
      id: 'child-dispose',
      presetId: 'omo-hephaestus',
      origin: 'subagent',
      scoped: WORKER_SCOPED,
      rootGlobals: HOST_GLOBALS,
    })

    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent, source: 'startup' })
    expect(agent.tools.disposeCalls()).toBe(0)

    // Same agent, second application (a `tools/change` recompute): the old
    // layer must be lifted BEFORE the new one is pushed, or the stale filter
    // intersects forever (Q-13 §e stack semantics).
    host.emit(CHILD_RESTRICTION_EVENTS.toolsChange)
    expect(agent.tools.disposeCalls()).toBe(1)
    expect(agent.tools.restrictCalls.length).toBe(2)
    expect(layer.counters().dispose).toBe(1)

    // Idempotent: calling the application's disposer twice lifts once.
    const application = layer.live()[0]
    application.dispose()
    application.dispose()
    expect(agent.tools.disposeCalls()).toBe(2)
    expect(layer.live()).toHaveLength(0)
    layer.dispose()
  })

  it('④ reentry guard: restrict/dispose emitting tools/change does not recurse', () => {
    const host = makeHost()
    const root = new Set<string>(HOST_GLOBALS)
    const { layer } = makeLayer(host, root)
    const agent = makeAgent(host, {
      id: 'child-reentry',
      presetId: 'omo-explore',
      origin: 'subagent',
      scoped: WORKER_SCOPED,
      rootGlobals: root,
    })
    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent, source: 'startup' })
    const createdCalls = agent.tools.restrictCalls.length
    expect(createdCalls).toBe(1)

    // The restrict/dispose above ALREADY emitted `tools/change` re-entrantly
    // through the layer's own recompute; the guard must have blocked those
    // emissions, so exactly ONE recompute ran with exactly ONE re-restrict.
    // The application itself opens the guard, so the emissions it causes are
    // BLOCKED, not recomputed: one restrict, zero recomputes, blocked ≥1.
    const counters = layer.counters()
    expect(counters.recompute).toBe(0)
    expect(counters.recomputeBlocked).toBeGreaterThanOrEqual(1)
    expect(agent.tools.restrictCalls.length).toBe(createdCalls)

    // An EXTERNAL change (a real bundle landing later) does recompute once,
    // and that sweep's own emissions are blocked again.
    agent.tools.registerGlobal('subagent')
    const afterLate = layer.counters()
    expect(afterLate.recompute).toBe(1)
    expect(agent.tools.restrictCalls.length).toBe(createdCalls + 1)
    expect(afterLate.recomputeBlocked).toBeGreaterThanOrEqual(2)
    expect(host.emitted.filter((event) => event === CHILD_RESTRICTION_EVENTS.toolsChange).length)
      .toBeLessThan(20)
    layer.dispose()
  })

  it('⑤ agent/disposed clears the per-agent map; a later tools/change never touches it', () => {
    const host = makeHost()
    const { layer } = makeLayer(host, HOST_GLOBALS)
    const agent = makeAgent(host, {
      id: 'child-gone',
      presetId: 'omo-explore',
      origin: 'subagent',
      scoped: WORKER_SCOPED,
      rootGlobals: HOST_GLOBALS,
    })
    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent, source: 'startup' })
    expect(layer.live()).toHaveLength(1)

    host.emit(CHILD_RESTRICTION_EVENTS.disposed, { agent })
    expect(layer.live()).toHaveLength(0)
    expect(layer.degraded()).toHaveLength(0)

    const callsBefore = agent.tools.restrictCalls.length
    host.emit(CHILD_RESTRICTION_EVENTS.toolsChange)
    expect(agent.tools.restrictCalls.length).toBe(callsBefore)
    layer.dispose()
  })

  it('⑥ inactive context: loud marker + sanitized retry + fail-closed, never silent', () => {
    const host = makeHost()
    const { layer, lines } = makeLayer(host, [...HOST_GLOBALS, ...TEAM_GLOBALS])
    const agent = makeAgent(host, {
      id: 'child-settled',
      presetId: 'omo-multimodal-looker',
      origin: 'subagent',
      scoped: LOOKER_SCOPED,
      rootGlobals: [...HOST_GLOBALS, ...TEAM_GLOBALS],
      settled: true,
    })

    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent, source: 'startup' })

    const failed = lines.filter((line) => line.includes('child restriction FAILED'))
    expect(failed.length).toBeGreaterThanOrEqual(2)
    expect(failed.at(-1)).toContain('failClosed=true')
    expect(failed.at(-1)).toContain('inactive context')
    expect(layer.live()).toHaveLength(0)
    // Fail-closed bookkeeping: the seat is recorded as NOT closed, loudly and
    // permanently, until it recovers — never treated as restricted.
    expect(layer.degraded()).toEqual([{ agentId: 'child-settled', reason: expect.stringContaining('inactive context') }])
    layer.dispose()
  })

  it('⑥b empty deny list: NO restrict call, NO APPLIED marker, seat stays GOVERNED-watching, a late deny name flips it to APPLIED via tools/change', () => {
    // R2-02 / arbitration D2 — the tester's probe, promoted to a repo pin so
    // the branch cannot be removed in silence (R2's M4 removed it and the repo
    // suite stayed green). The empty-deny rung closes NOTHING, so the layer
    // must not call restrict and must not print APPLIED over an open leak; it
    // stays governed and the NEXT `tools/change` re-runs the intersection
    // (plan §4.3 "deny 名单 ∩ 当前已知 global + tools/change 重算").
    const host = makeHost()
    // ONE live root registry: it starts WITHOUT any deny name.
    const root = new Set<string>(['working_directory'])
    const { layer, lines } = makeLayer(host, root)
    const agent = makeAgent(host, {
      id: 'child-empty-deny',
      presetId: 'omo-explore',
      origin: 'subagent',
      scoped: WORKER_SCOPED,
      rootGlobals: root,
    })

    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent, source: 'startup' })

    // Nothing to close ⇒ no call at all, no APPLIED, nothing degraded, and the
    // SKIP names the reason plus what it is watching for.
    expect(agent.tools.restrictCalls).toHaveLength(0)
    expect(lines.some((line) => line.includes('APPLIED'))).toBe(false)
    expect(layer.live()).toHaveLength(0)
    expect(layer.degraded()).toHaveLength(0)
    const skip = lines.filter((line) => line.includes('child restriction SKIP'))
    expect(skip).toHaveLength(1)
    expect(skip[0]).toContain('seat=explore')
    expect(skip[0]).toContain('reason=no-deny-names-in-root-view')
    expect(skip[0]).toContain(`watching=${CHILD_RESTRICTION_EVENTS.toolsChange}`)
    // The leak stays OPEN and honest, but the child is still GOVERNED: an
    // unregistered delegation name has no layer, and the seat is not forgotten.
    expect(agent.tools.view()).toContain('working_directory')

    // The late bundle global that IS in the authored deny set lands → the
    // recompute intersects it into the filter and closes it for real.
    agent.tools.registerGlobal('subagent')

    expect(agent.tools.restrictCalls.length).toBe(1)
    expect(agent.tools.restrictCalls.at(-1)!.deny).toContain('subagent')
    const applied = lines.filter((line) => line.includes('child restriction APPLIED'))
    expect(applied).toHaveLength(1)
    expect(applied[0]).toContain('mode=deny')
    expect(applied[0]).toContain('seat=explore')
    expect(layer.live().map((item) => item.seatId)).toEqual(['explore'])
    expect(layer.degraded()).toHaveLength(0)
    expect(agent.tools.view().includes('subagent')).toBe(false)
    expect(layer.counters().recompute).toBeGreaterThanOrEqual(1)
    layer.dispose()
  })

  it('⑦ unknown names: the pre-intersection keeps the atomic throw from firing', () => {
    const host = makeHost()
    // The child sees ONLY `working_directory` as a global; the authored deny
    // set names 13 tools. Passing it verbatim would throw atomically (§c).
    const rootView = new Set<string>(['working_directory', 'explore', 'subagent'])
    const { layer, lines } = makeLayer(host, rootView)
    const agent = makeAgent(host, {
      id: 'child-unknown',
      presetId: 'omo-hephaestus',
      origin: 'subagent',
      scoped: WORKER_SCOPED,
      rootGlobals: rootView,
    })

    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent, source: 'startup' })

    expect(agent.tools.atomicThrows()).toBe(0)
    // The authored deny set names 13 tools; the root view lists two of them
    // (`explore` as a bundle-registered global delegation tool, `subagent`),
    // and exactly those two reach `restrict` — the other eleven never do,
    // which is precisely the atomic-throw prevention (§c).
    expect(agent.tools.restrictCalls[0].deny).toEqual(['explore', 'subagent'])
    expect(lines.filter((line) => line.includes('child restriction FAILED'))).toHaveLength(0)
    expect(layer.live()[0].seatId).toBe('hephaestus')
    layer.dispose()
  })

  it('⑦b a genuinely unknown name in the seat filter still fails closed, loudly', () => {
    const host = makeHost()
    const { layer, lines } = makeLayer(host, [])
    // read_image is NOT mounted (no attachments) ⇒ the authored allow throws
    // atomically; the sanitized retry keeps `read`, so the seat is still a
    // real allowlist rather than an unrestricted child.
    const agent = makeAgent(host, {
      id: 'child-no-image',
      presetId: 'omo-multimodal-looker',
      origin: 'subagent',
      scoped: ['read'],
      rootGlobals: ['working_directory'],
    })
    // D1 FAKE FIDELITY (rc.2 `dsh-tools/lib/index.js:579-581` + types
    // "omitted selects the global view"): the SAME fake answers the two faces
    // differently — no scope = ROOT GLOBALS only, the agent as scope = that
    // child's visible union. These two lines are why removing the `agent`
    // argument from `definitions?.(agent)` turns this test RED.
    expect(agent.tools.definitions().map((tool: { name: string }) => tool.name)).toEqual(['working_directory'])
    expect(agent.tools.definitions(agent).map((tool: { name: string }) => tool.name)).toEqual(['working_directory', 'read'])

    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent, source: 'startup' })

    expect(agent.tools.atomicThrows()).toBe(1)
    expect(agent.tools.restrictCalls.at(-1)).toEqual({ allow: ['read'] })
    expect(agent.tools.view()).toEqual(['read'])
    expect(lines.some((line) => line.includes('rung=allow'))).toBe(true)
    expect(lines.some((line) => line.includes('via=sanitized-retry'))).toBe(true)
    expect(layer.live()).toHaveLength(1)
    expect(layer.degraded()).toHaveLength(0)
    layer.dispose()
  })

  it('⑧ no preset identity: NOTHING is applied and the skip is loud', () => {
    const host = makeHost()
    const { layer, lines } = makeLayer(host, HOST_GLOBALS)
    const agent = makeAgent(host, {
      id: 'child-no-identity',
      origin: 'subagent',
      scoped: WORKER_SCOPED,
      withoutPresetFace: true,
    })
    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent, source: 'startup' })

    expect(agent.tools.restrictCalls).toHaveLength(0)
    expect(layer.live()).toHaveLength(0)
    const skip = lines.filter((line) => line.includes('child restriction SKIP'))
    expect(skip.at(-1)).toContain('reason=no-preset-identity')
    expect(skip.at(-1)).toContain('NOT-APPLIED')
    expect(layer.degraded()).toHaveLength(0)
    layer.dispose()
  })

  it('⑨ the concerto conductor is never restricted (and an inherited-concerto child is not guessed)', () => {
    const host = makeHost()
    const { layer, lines } = makeLayer(host, HOST_GLOBALS)
    const conductor = makeAgent(host, { id: 'conductor', presetId: 'concerto', scoped: WORKER_SCOPED })
    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent: conductor, source: 'startup' })
    expect(conductor.tools.restrictCalls).toHaveLength(0)
    const conductorSkip = lines.filter((line) => line.includes('reason=conductor'))
    expect(conductorSkip).toHaveLength(1)
    // R1-F3 / D4: every non-applying branch shares the `NOT-APPLIED` token, so
    // ONE grep over a boot log lists every seat the layer left open — the
    // conductor's by-design skip included (no silent asymmetry).
    expect(conductorSkip[0]).toContain('NOT-APPLIED')

    // 0.2.0-rc.2 measured limit: the child header answers the PARENT preset.
    const inherited = makeAgent(host, {
      id: 'child-inherited',
      presetId: 'concerto',
      origin: 'subagent',
      scoped: WORKER_SCOPED,
    })
    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent: inherited, source: 'startup' })
    expect(inherited.tools.restrictCalls).toHaveLength(0)
    expect(lines.some((line) => line.includes('reason=inherited-concerto') && line.includes('NOT-APPLIED'))).toBe(true)

    // An unknown foreign preset is likewise never guessed into a seat.
    const foreign = makeAgent(host, {
      id: 'child-foreign',
      presetId: 'some-third-party-preset',
      origin: 'subagent',
      scoped: WORKER_SCOPED,
    })
    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent: foreign, source: 'startup' })
    expect(foreign.tools.restrictCalls).toHaveLength(0)
    expect(lines.some((line) => line.includes('reason=preset-not-in-roster'))).toBe(true)
    layer.dispose()
  })

  it('the orchestrator seat gets NO layer (it keeps delegating, plan §4.3)', () => {
    const host = makeHost()
    const { layer, lines } = makeLayer(host, HOST_GLOBALS)
    const atlas = makeAgent(host, {
      id: 'child-atlas',
      presetId: 'omo-atlas',
      origin: 'subagent',
      scoped: [...WORKER_SCOPED, 'explore'],
      rootGlobals: HOST_GLOBALS,
    })
    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent: atlas, source: 'startup' })
    expect(atlas.tools.restrictCalls).toHaveLength(0)
    expect(layer.live()).toHaveLength(0)
    expect(lines.some((line) => line.includes('reason=no-layer-for-class'))).toBe(true)
    layer.dispose()
  })

  it('dispose lifts every live layer and removes every listener (cordis order)', () => {
    const host = makeHost()
    const { layer } = makeLayer(host, HOST_GLOBALS)
    expect(host.listenerCount(CHILD_RESTRICTION_EVENTS.created)).toBe(1)
    expect(host.listenerCount(CHILD_RESTRICTION_EVENTS.toolsChange)).toBe(1)
    expect(host.listenerCount(CHILD_RESTRICTION_EVENTS.disposed)).toBe(1)

    const a = makeAgent(host, { id: 'a', presetId: 'omo-explore', origin: 'subagent', scoped: WORKER_SCOPED })
    const b = makeAgent(host, { id: 'b', presetId: 'omo-multimodal-looker', origin: 'subagent', scoped: LOOKER_SCOPED })
    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent: a, source: 'startup' })
    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent: b, source: 'startup' })
    expect(layer.live()).toHaveLength(2)

    layer.dispose()
    expect(a.tools.disposeCalls()).toBe(1)
    expect(b.tools.disposeCalls()).toBe(1)
    expect(layer.live()).toHaveLength(0)
    expect(host.listenerCount(CHILD_RESTRICTION_EVENTS.created)).toBe(0)
    expect(host.listenerCount(CHILD_RESTRICTION_EVENTS.toolsChange)).toBe(0)
    // Idempotent second dispose: no double lift.
    layer.dispose()
    expect(a.tools.disposeCalls()).toBe(1)
    // And after dispose a late child creation is inert.
    const c = makeAgent(host, { id: 'c', presetId: 'omo-explore', origin: 'subagent', scoped: WORKER_SCOPED })
    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent: c, source: 'startup' })
    expect(c.tools.restrictCalls).toHaveLength(0)
  })

  it('no tools face on a governed seat fails closed loudly, not silently', () => {
    const host = makeHost()
    const { layer, lines } = makeLayer(host, HOST_GLOBALS)
    const agent: any = {
      id: 'child-no-tools',
      session: { header: { agentPreset: 'omo-explore', origin: 'subagent' } },
      ctx: { get: () => undefined },
    }
    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent, source: 'startup' })
    expect(layer.live()).toHaveLength(0)
    expect(layer.degraded()).toEqual([{ agentId: 'child-no-tools', reason: 'no-tools-face' }])
    expect(lines.some((line) => line.includes('reason=no-tools-face') && line.includes('failClosed=true'))).toBe(true)
    layer.dispose()
  })

  it('a degraded seat recovers on the next tools/change and stops being reported degraded', () => {
    const host = makeHost()
    const flakyRoot = new Set<string>(['working_directory', ...BUNDLE_GLOBALS])
    const { layer } = makeLayer(host, flakyRoot)
    const agent = makeAgent(host, {
      id: 'child-flaky',
      presetId: 'omo-explore',
      origin: 'subagent',
      scoped: WORKER_SCOPED,
      rootGlobals: flakyRoot,
      settled: true,
    })
    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent, source: 'startup' })
    expect(layer.degraded()).toHaveLength(1)

    // Nothing in the layer can conjure a live context, so the recovery path
    // asserted here is the AGENT-side one: a new child with the same seat id
    // (a resume) is governed normally.
    const resumed = makeAgent(host, {
      id: 'child-flaky',
      presetId: 'omo-explore',
      origin: 'subagent',
      scoped: WORKER_SCOPED,
      rootGlobals: flakyRoot,
    })
    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent: resumed, source: 'resume' })
    expect(layer.live().map((item) => item.agentId)).toEqual(['child-flaky'])
    expect(layer.degraded()).toHaveLength(0)
    // Same honest set as test ②: delegation names closed, `working_directory`
    // not part of the deny metadata.
    expect(resumed.tools.view()).toEqual(['edit', 'read', 'working_directory', 'write'])
    expect(resumed.tools.restrictCalls.at(-1)!.deny).toEqual([...DELEGATION_TOOL_NAMES])
    layer.dispose()
  })
})

// ── apply() wiring ───────────────────────────────────────────────────────────
// The unit tests above drive the layer by hand; this pair pins the WIRING —
// that `apply()` really registers the three listeners on the host it is given,
// that the registration is loud, and that a child flowing through the REAL
// apply()-registered listener is restricted. Hermetic the same way
// boot-markers.test.ts is: `DSH_HOME` points at a sandbox so the concerto
// preset sync never touches a developer's real ~/.dsh.
describe('T3-B2 apply() wiring registers the restriction layer', () => {
  let sandbox: string
  let logs: string[]

  beforeEach(() => {
    sandbox = mkdtempSync(join(tmpdir(), 'omo-child-restriction.'))
    vi.stubEnv('DSH_HOME', sandbox)
    logs = []
    vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
      logs.push(args.map((arg) => String(arg)).join(' '))
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.mocked(console.log).mockRestore()
    rmSync(sandbox, { recursive: true, force: true })
  })

  /** A fake cordis ctx able to answer inject(['tools']) + plain listeners. */
  function makeApplyCtx(root: Set<string>) {
    const injectCalls: string[][] = []
    const listeners = new Map<string, Array<(payload?: any) => unknown>>()
    let injectedDisposeCount = 0
    const tools = {
      definitions: () => [...root].map((name) => ({ name })),
    }
    const ctx: any = {
      on: (event: string, listener: (payload?: any) => unknown) => {
        listeners.set(event, [...(listeners.get(event) ?? []), listener])
        return () => {
          injectedDisposeCount++
          listeners.set(event, (listeners.get(event) ?? []).filter((item) => item !== listener))
        }
      },
      inject: (deps: readonly string[], cb: (injected: any) => unknown): void => {
        injectCalls.push([...deps])
        if (deps[0] !== 'tools') return
        cb({ tools })
      },
    }
    return {
      ctx,
      injectCalls,
      emit: (event: string, payload?: any): void => {
        for (const listener of [...(listeners.get(event) ?? [])]) listener(payload)
      },
      listenerCount: (event: string) => (listeners.get(event) ?? []).length,
      disposals: () => injectedDisposeCount,
    }
  }

  it('apply() registers the layer on all three events and prints the registration marker', () => {
    const root = new Set<string>(['working_directory'])
    const harness = makeApplyCtx(root)
    apply(harness.ctx)

    expect(harness.injectCalls).toContainEqual(['tools'])
    expect(harness.listenerCount(CHILD_RESTRICTION_EVENTS.created)).toBe(1)
    expect(harness.listenerCount(CHILD_RESTRICTION_EVENTS.toolsChange)).toBe(1)
    expect(harness.listenerCount(CHILD_RESTRICTION_EVENTS.disposed)).toBe(1)
    expect(
      logs.some((line) =>
        line.includes('child restriction layer registered on agent/created + tools/change + agent/disposed')),
    ).toBe(true)
  })

  it('a looker child created through the apply()-registered listener is allow-closed', () => {
    const root = new Set<string>(['working_directory', 'team_task_create'])
    const harness = makeApplyCtx(root)
    apply(harness.ctx)

    const inner = makeHost()
    const agent = makeAgent(inner, {
      id: 'wired-looker',
      presetId: 'omo-multimodal-looker',
      origin: 'subagent',
      scoped: LOOKER_SCOPED,
      rootGlobals: root,
    })
    harness.emit(CHILD_RESTRICTION_EVENTS.created, { agent, source: 'startup' })

    expect(agent.tools.restrictCalls).toEqual([{ allow: ['read', 'read_image'] }])
    expect(agent.tools.view()).toEqual(['read', 'read_image'])
    // The same host keeps its own listeners — apply() never removed anything.
    expect(harness.listenerCount(CHILD_RESTRICTION_EVENTS.created)).toBe(1)
  })
})

// ── T4-B2b: the 0.2.0 shape — `tools.definitions` is ABSENT ────────────────
// FAKE FIDELITY IS THE POINT (the defect that made this round exist): every
// fake above carries a `definitions` face, so the whole suite stayed green
// while a REAL 0.2.0 boot threw `TypeError: rootTools.definitions is not a
// function` out of the serial `agent/created` listener (raw
// `.omo/evidence/p65t4/b2b/raw/neg020-v2/b2b-boot.log`; the installed pin's
// dsh-tools has no such face — R1-delta already registered it). The fakes
// below delete the property, so ONLY the layer's face guard can keep the
// listener upright. SEMANTIC RULING (same fail-safe family as an
// undeterminable identity, header IDENTITY DECISION 不猜): face absent =
// this runtime cannot observe a tools view = the restriction layer does NOT
// apply, stated loudly once, with `RESTRICTION_FACE_MISSING_NOTE`.
describe('T4-B2b the 0.2.0 shape — definitions face absent → NOT-APPLIED, never a TypeError', () => {
  /** A child tools face with `restrict` and NO `definitions` at all. */
  function makeNoFaceChildTools(host: ReturnType<typeof makeHost>) {
    const restrictCalls: Array<{ allow?: readonly string[]; deny?: readonly string[] }> = []
    const tools: any = {
      restrict(filter: { allow?: readonly string[]; deny?: readonly string[] }): () => void {
        restrictCalls.push({ ...filter })
        return () => {}
      },
      restrictCalls,
    }
    void host
    return tools
  }

  /** A 0.2.0-shaped agent: identity faces present, tools face face-blind. */
  function makeNoFaceAgent(
    host: ReturnType<typeof makeHost>,
    options: { readonly id: string; readonly presetId: string; readonly origin?: 'subagent' },
  ) {
    const tools = makeNoFaceChildTools(host)
    return {
      id: options.id,
      session: {
        header: {
          agentPreset: options.presetId,
          ...(options.origin ? { origin: options.origin } : {}),
        },
      },
      ctx: {
        get(name: string): any {
          if (name === 'tools') return tools
          if (name === 'agentPresets') {
            return {
              composedPreset: () => options.presetId,
              presetForSession: () => options.presetId,
            }
          }
          return undefined
        },
      },
      tools,
    }
  }

  it('the guard itself: a face only counts when it is callable', () => {
    expect(hasDefinitionsFace(undefined)).toBe(false)
    expect(hasDefinitionsFace(null)).toBe(false)
    expect(hasDefinitionsFace({})).toBe(false)
    expect(hasDefinitionsFace({ definitions: undefined })).toBe(false)
    expect(hasDefinitionsFace({ definitions: 'nope' })).toBe(false)
    expect(hasDefinitionsFace({ definitions: () => [] })).toBe(true)
  })

  it('root view without the face: created → exactly one NOT-APPLIED + one NOTE, zero restrict', () => {
    const host = makeHost()
    const { layer, lines } = makeLayer(host, ['working_directory'], { withoutDefinitionsFace: true })
    const agent = makeNoFaceAgent(host, {
      id: '020-child-explore',
      presetId: 'omo-explore',
      origin: 'subagent',
    })

    // A deny seat is the leg that crashed on the real 0.2.0 boot (:305).
    expect(() => host.emit(CHILD_RESTRICTION_EVENTS.created, { agent, source: 'startup' })).not.toThrow()

    const notApplied = lines.filter((line) => line.includes('reason=definitions-face-absent'))
    const notes = lines.filter((line) => line.includes(RESTRICTION_FACE_MISSING_NOTE))
    expect(notApplied).toHaveLength(1)
    expect(notApplied[0]).toContain('NOT-APPLIED')
    expect(notApplied[0]).toContain('id=020-child-explore')
    expect(notes).toHaveLength(1)
    expect(agent.tools.restrictCalls).toEqual([])
    expect(layer.live()).toHaveLength(0)
    // NOT degraded: nothing was expected to close on a runtime that cannot
    // observe the face, so a retry could never succeed (0.2.0 = legacy
    // `toolFilter` carries the deny semantics instead).
    expect(layer.degraded()).toEqual([])
    expect(lines.some((line) => line.includes('APPLIED') && !line.includes('NOT-APPLIED'))).toBe(false)
    layer.dispose()
  })

  it('tools/change on a face-blind runtime re-checks quietly: no throw, no repeat, no restrict', () => {
    const host = makeHost()
    const { layer, lines } = makeLayer(host, ['working_directory'], { withoutDefinitionsFace: true })
    const agent = makeNoFaceAgent(host, { id: '020-child-quiet', presetId: 'omo-explore', origin: 'subagent' })

    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent, source: 'startup' })
    const beforeNotes = lines.filter((l) => l.includes(RESTRICTION_FACE_MISSING_NOTE)).length
    const beforeSkip = lines.filter((l) => l.includes('reason=definitions-face-absent')).length

    // Late globals + a plain sweep: the recompute path must stay upright.
    expect(() => {
      host.emit(CHILD_RESTRICTION_EVENTS.toolsChange)
      host.emit(CHILD_RESTRICTION_EVENTS.toolsChange)
    }).not.toThrow()

    expect(lines.filter((l) => l.includes(RESTRICTION_FACE_MISSING_NOTE))).toHaveLength(beforeNotes)
    expect(lines.filter((l) => l.includes('reason=definitions-face-absent'))).toHaveLength(beforeSkip)
    expect(agent.tools.restrictCalls).toEqual([])
    expect(layer.counters().recompute).toBe(2)
    expect(layer.live()).toHaveLength(0)
    layer.dispose()
  })

  it('face recovery: once BOTH faces exist again the same layer applies normally', () => {
    const host = makeHost()
    const root = new Set<string>(['working_directory', ...BUNDLE_GLOBALS])
    const { layer, lines, restoreRootDefinitionsFace } = makeLayer(host, root, {
      withoutDefinitionsFace: true,
    })
    const agent = makeNoFaceAgent(host, { id: '020-child-restore', presetId: 'omo-explore', origin: 'subagent' })

    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent, source: 'startup' })
    expect(agent.tools.restrictCalls).toEqual([])

    // Restore the CHILD face and let the next `tools/change` recompute find it.
    const restoredTools = makeChildTools({ host, scoped: WORKER_SCOPED, rootGlobals: root })
    ;(agent as any).ctx.get = (name: string): any =>
      name === 'tools' ? restoredTools : (name === 'agentPresets'
        ? { composedPreset: () => 'omo-explore', presetForSession: () => 'omo-explore' }
        : undefined)
    restoreRootDefinitionsFace()

    host.emit(CHILD_RESTRICTION_EVENTS.toolsChange)

    expect(restoredTools.restrictCalls.length).toBeGreaterThan(0)
    expect(restoredTools.restrictCalls[0].deny).toEqual([...DELEGATION_TOOL_NAMES])
    expect(layer.live().map((item) => item.agentId)).toEqual(['020-child-restore'])
    expect(lines.some((l) => l.includes('APPLIED') && !l.includes('NOT-APPLIED'))).toBe(true)
    layer.dispose()
  })

  it('allowlist seat on a face-blind runtime is NOT-APPLIED too (no silent allow:[] collapse)', () => {
    const host = makeHost()
    const { layer, lines } = makeLayer(host, ['working_directory'], { withoutDefinitionsFace: true })
    const agent = makeNoFaceAgent(host, {
      id: '020-child-looker',
      presetId: 'omo-multimodal-looker',
      origin: 'subagent',
    })

    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent, source: 'startup' })

    // The pre-fix shape read `definitions?.() ?? []` and would have narrowed a
    // failed rung to `allow:[]` — closing EVERYTHING from an empty observation.
    expect(agent.tools.restrictCalls).toEqual([])
    expect(lines.filter((l) => l.includes('reason=definitions-face-absent'))).toHaveLength(1)
    expect(layer.live()).toHaveLength(0)
    layer.dispose()
  })

  it('conductor + identity-absent children keep their own verdicts on a face-blind host', () => {
    const host = makeHost()
    const { layer, lines } = makeLayer(host, ['working_directory'], { withoutDefinitionsFace: true })
    const conductor = makeNoFaceAgent(host, { id: '020-conductor', presetId: 'concerto' })
    host.emit(CHILD_RESTRICTION_EVENTS.created, { agent: conductor, source: 'startup' })

    expect(lines.some((l) => l.includes('reason=conductor'))).toBe(true)
    expect(lines.filter((l) => l.includes('reason=definitions-face-absent'))).toHaveLength(0)
    expect(layer.live()).toHaveLength(0)
    layer.dispose()
  })
})
