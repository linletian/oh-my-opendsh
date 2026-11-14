// T6-B1 — child-identity data layer (phase6.5-plan.md §4.4 WP-3; 主线程裁定 1/2).
// Store-replay fixtures ONLY (fake sessions shaped from `.omo/evidence/p65t1/
// q4-identity-probe.md` verbatim shapes) — zero real boot.
//
// Coverage contract:
//   * 派生集守卫: `deriveChildPresetIds(OMO_ROSTER_AGENT_IDS)` === the REAL
//     roster's delegation-row `presetId` set (cross-package import is legal
//     TEST-SIDE only; production code never imports omo-agents);
//   * two-version dual-read-face dispatch (rc.2 `presetForSession` registry
//     face vs 0.2.0 `stateOf` projections face, fixed order, registered);
//   * the five positive/negative canary classes of the judgment order:
//     rc.2-new-child positive / legacy REAL shape positive / selected-covers-
//     header negative / top-level-selects-internal-preset negative (H-2) /
//     undecidable.
import { describe, expect, it } from 'vitest'
import {
  AGENT_PRESET_PROJECTION_KEY,
  CHILD_PRESET_ID_PREFIX,
  CONDUCTOR_SEAT_ID,
  deriveChildPresetIds,
  narrowPresetProjections,
  readChildIdentity,
  readEffectivePreset,
  scanDescriptorPersona,
  type ChildIdentityDeps,
  type PresetProjectionsLike,
} from '../../patches/omo-dsh/omo-hooks/src/hooks/child-identity.ts'
import { OMO_ROSTER_AGENT_IDS } from '../../patches/omo-dsh/omo-hooks/src/hooks/keyword-detector/constants.ts'
import { ROSTER, childPresetId, isDelegationEntry } from '../../patches/omo-dsh/omo-agents/src/roster.ts'

/** A store-replay session stub: header leaves + an in-memory event log. */
function stubSession(options: {
  origin?: string | null
  events?: readonly unknown[]
} = {}): Record<string, unknown> {
  const header: Record<string, unknown> = { cwd: '/workspace', id: 'ses_stub' }
  if (options.origin !== undefined && options.origin !== null) header.origin = options.origin
  const events = options.events ?? []
  return { header, ownEvents: () => events }
}

/** A Q-4 §a rc.2 descriptor (NO persona, NO toolFilter — F-5 measured keys). */
function rc2Descriptor(persona?: string): unknown {
  return {
    type: 'subagent/descriptor',
    data: {
      version: 3,
      mode: 'continuable',
      provider: 'spawn',
      label: 'b3b-probe-task',
      agentProvider: 'deepseek',
      agentModel: 'deepseek-flash-b',
      ...(persona === undefined ? {} : { persona }),
    },
  }
}

/** Projections double pinned to P = f(header, selected) (registry session.ts:40-42). */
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
    surface.stateOf = (_session: unknown, key: string) => (key === AGENT_PRESET_PROJECTION_KEY ? read() : null)
  }
  return surface
}

const KNOWN_CHILD_PRESET_IDS: ReadonlySet<string> = new Set(deriveChildPresetIds(OMO_ROSTER_AGENT_IDS))

const deps = (projections?: PresetProjectionsLike): ChildIdentityDeps => ({
  knownChildPresetIds: KNOWN_CHILD_PRESET_IDS,
  ...(projections === undefined ? {} : { projections }),
})

describe('T6-B1 child-identity — derived roster guard (NOT a second roster)', () => {
  it('派生集 === the REAL roster delegation presetId set (cross-package, test-side)', () => {
    const rosterChildPresetIds = ROSTER
      .filter(isDelegationEntry)
      .map((entry) => entry.presetId)
    expect(new Set(deriveChildPresetIds(OMO_ROSTER_AGENT_IDS))).toEqual(new Set(rosterChildPresetIds))
    // seat-by-seat against the roster's OWN derivation rule too.
    for (const entry of ROSTER.filter(isDelegationEntry)) {
      expect(deriveChildPresetIds([entry.id])).toEqual([childPresetId(entry.id)])
    }
  })

  it('the conductor maps to NOTHING: no omo-sisyphus, no concerto in the derived set', () => {
    expect(deriveChildPresetIds([CONDUCTOR_SEAT_ID])).toEqual([])
    const derived = deriveChildPresetIds(OMO_ROSTER_AGENT_IDS)
    expect(derived).not.toContain(`${CHILD_PRESET_ID_PREFIX}sisyphus`)
    expect(derived).not.toContain('concerto')
    expect(derived).toContain('omo-prometheus')
    expect(OMO_ROSTER_AGENT_IDS.length).toBe(derived.length + 1) // the ONE conductor row
    // and the roster itself pins childPresetId('sisyphus') to THROW — the same
    // "no phantom child preset" rule the derivation encodes by filtering.
    expect(() => childPresetId(CONDUCTOR_SEAT_ID)).toThrow(/conductor/)
  })

  it('empty ids produce nothing; a known child preset id is exactly `omo-<id>`', () => {
    expect(deriveChildPresetIds([])).toEqual([])
    expect(deriveChildPresetIds(['', 'prometheus'])).toEqual(['omo-prometheus'])
  })
})

describe('T6-B1 child-identity — dual-read-face dispatch (registered order)', () => {
  it('rc.2 registry face (`presetForSession`) is used when present', () => {
    const projections = projectionsDouble({ headerAgentPreset: 'omo-prometheus', selected: ['omo-prometheus'] })
    expect(readEffectivePreset({}, projections)).toBe('omo-prometheus')
  })

  it('0.2.0 face (`stateOf(session, "agentPreset")`) is used ONLY when the registry face is absent', () => {
    const calls: string[] = []
    const projections: PresetProjectionsLike = {
      stateOf: (_s, key) => {
        calls.push(key)
        return 'omo-atlas'
      },
    }
    expect(readEffectivePreset({}, projections)).toBe('omo-atlas')
    expect(calls).toEqual([AGENT_PRESET_PROJECTION_KEY])
  })

  it('BOTH faces present → the registry face wins (fixed dispatch order, never both)', () => {
    let registryCalls = 0
    let stateOfCalls = 0
    const projections: PresetProjectionsLike = {
      presetForSession: () => {
        registryCalls += 1
        return 'omo-oracle'
      },
      stateOf: () => {
        stateOfCalls += 1
        return 'omo-explore'
      },
    }
    expect(readEffectivePreset({}, projections)).toBe('omo-oracle')
    expect(registryCalls).toBe(1)
    expect(stateOfCalls).toBe(0)
  })

  it('no faces / absent projections / throws → no preset (legacy path), never a throw', () => {
    expect(readEffectivePreset({}, undefined)).toBeUndefined()
    expect(readEffectivePreset({}, {})).toBeUndefined()
    expect(readEffectivePreset({}, projectionsDouble({ throws: true }))).toBeUndefined()
    expect(readEffectivePreset({}, projectionsDouble({}))).toBeUndefined() // projection null → undefined
  })

  it('narrowPresetProjections accepts face-bearing surfaces only', () => {
    expect(narrowPresetProjections(undefined)).toBeUndefined()
    expect(narrowPresetProjections(null)).toBeUndefined()
    expect(narrowPresetProjections({})).toBeUndefined()
    expect(narrowPresetProjections({ stateOf: () => null })).toBeDefined()
    expect(narrowPresetProjections({ presetForSession: () => null })).toBeDefined()
  })
})

describe('T6-B1 child-identity — the five canary classes of the judgment order', () => {
  it('①+④ POSITIVE rc.2 new child: origin=subagent + preset∈known → presetId, NO persona needed', () => {
    // Q-4 §a verbatim: header carries the CHILD preset id; the descriptor
    // carries NO persona. The preset hit settles the identity (the canary gap
    // closed by B1 — descriptor.persona is no longer the sole identity source).
    const session = stubSession({ origin: 'subagent', events: [rc2Descriptor()] })
    expect(readChildIdentity(session, deps(projectionsDouble({ headerAgentPreset: 'omo-prometheus' }))))
      .toEqual({ child: true, presetId: 'omo-prometheus' })
  })

  it('⑤ POSITIVE legacy REAL shape: projection=concerto + descriptor persona → legacyPersona (H-2)', () => {
    // 0.2.0 real shape: header/projection is the PARENT conductor preset
    // `concerto`; ONLY the legacy persona names the seat — the preset step
    // must not short-circuit the fallback.
    const session = stubSession({
      origin: 'subagent',
      events: [rc2Descriptor('You are **omo-prometheus**, a planning consultant.')],
    })
    const verdict = readChildIdentity(session, deps(projectionsDouble({ headerAgentPreset: 'concerto', face: 'stateOf' })))
    expect(verdict).toEqual({ child: true, legacyPersona: 'You are **omo-prometheus**, a planning consultant.' })
  })

  it('③ NEGATIVE selected覆盖header: P=f(header,selected) wins; the header never short-circuits', () => {
    // Creation header said `omo-prometheus`; a later selection event advanced
    // P to `omo-oracle`. The verdict follows P, not H (Q-4 事件流边界).
    const session = stubSession({ origin: 'subagent', events: [rc2Descriptor()] })
    const verdict = readChildIdentity(session, deps(
      projectionsDouble({ headerAgentPreset: 'omo-prometheus', selected: ['omo-oracle'] }),
    ))
    expect(verdict).toEqual({ child: true, presetId: 'omo-oracle' })
    // And a fresh creation (selected=[{same-as-header}]) is P=H — the event is
    // NOT read as a re-selection; the read of P alone is authoritative.
    const fresh = readChildIdentity(session, deps(
      projectionsDouble({ headerAgentPreset: 'omo-oracle', selected: ['omo-oracle'] }),
    ))
    expect(fresh).toEqual({ child: true, presetId: 'omo-oracle' })
  })

  it('② NEGATIVE top-level session SELECTING an internal child preset is NOT a child (H-2)', () => {
    // origin ABSENT while the projection happily returns a child preset id:
    // the child decision runs FIRST and short-circuits before ③④⑤.
    const session = stubSession({ origin: null })
    expect(readChildIdentity(session, deps(projectionsDouble({ headerAgentPreset: 'omo-prometheus' }))))
      .toEqual({ child: false })
    // A descriptor on such a session changes nothing — it is auxiliary, never
    // a child criterion.
    const withDescriptor = stubSession({ origin: null, events: [rc2Descriptor('You are **omo-prometheus**.')] })
    expect(readChildIdentity(withDescriptor, deps(projectionsDouble({ headerAgentPreset: 'omo-prometheus' }))))
      .toEqual({ child: false })
  })

  it('⑤ UNDECIDABLE: child + projection ∉ known (concerto/unknown) + no persona', () => {
    const session = stubSession({ origin: 'subagent', events: [rc2Descriptor()] })
    expect(readChildIdentity(session, deps(projectionsDouble({ headerAgentPreset: 'concerto' }))))
      .toEqual({ child: true, undecidable: true })
    // unknown FOREIGN preset behaves the same
    expect(readChildIdentity(session, deps(projectionsDouble({ headerAgentPreset: 'my-custom-preset' }))))
      .toEqual({ child: true, undecidable: true })
  })

  it('fail-open ② end-to-end: unreadable projections + unreadable log → undecidable, never a throw', () => {
    const session = stubSession({ origin: 'subagent' })
    expect(() => readChildIdentity(session, deps(projectionsDouble({ throws: true })))).not.toThrow()
    expect(readChildIdentity(session, deps(projectionsDouble({ throws: true }))))
      .toEqual({ child: true, undecidable: true })
    expect(readChildIdentity(null, deps())).toEqual({ child: false })
    expect(readChildIdentity(undefined, deps())).toEqual({ child: false })
    // A session whose OWN event log throws is still readable identity-wise:
    // the scan is guarded (found=false), so the verdict stays undecidable.
    const angryLog = { header: { origin: 'subagent' }, ownEvents: () => { throw new Error('log gone') } }
    expect(readChildIdentity(angryLog, deps(projectionsDouble({ throws: true }))))
      .toEqual({ child: true, undecidable: true })
  })

  it('known-set is the gate: a FOREIGN preset id outside the set never yields a presetId verdict', () => {
    const session = stubSession({ origin: 'subagent', events: [] })
    // A foreign child preset on a BYO-deployment child: ∉ known → NO new
    // identity; no persona either → undecidable (conservative).
    expect(readChildIdentity(session, deps(projectionsDouble({ headerAgentPreset: 'someone-elses-preset' }))))
      .toEqual({ child: true, undecidable: true })
    // The same foreign id IN the consumer's injected set IS the consumer's
    // new identity — the set is the whole gate, not the id's shape.
    const foreignKnown: ChildIdentityDeps = {
      knownChildPresetIds: new Set(['someone-elses-preset']),
      projections: projectionsDouble({ headerAgentPreset: 'someone-elses-preset' }),
    }
    expect(readChildIdentity(session, foreignKnown)).toEqual({ child: true, presetId: 'someone-elses-preset' })
  })
})

describe('T6-B1 child-identity — descriptor scan semantics (unchanged from the old gate)', () => {
  it('the FIRST descriptor event is authoritative; later events are not consulted', () => {
    const session = stubSession({
      origin: 'subagent',
      events: [
        rc2Descriptor('first persona'),
        rc2Descriptor('second persona'),
      ],
    })
    expect(scanDescriptorPersona(session)).toEqual({ found: true, persona: 'first persona' })
  })

  it('descriptor without persona: found=true, persona undefined; no descriptor: found=false', () => {
    expect(scanDescriptorPersona(stubSession({ events: [rc2Descriptor()] }))).toEqual({ found: true, persona: undefined })
    expect(scanDescriptorPersona(stubSession({ events: [{ type: 'turn/start', data: {} }] }))).toEqual({ found: false, persona: undefined })
    expect(scanDescriptorPersona(null)).toEqual({ found: false, persona: undefined })
  })

  it('snapshotEvents() is the fallback log face', () => {
    const session = { header: {}, snapshotEvents: () => [rc2Descriptor('snap persona')] }
    expect(scanDescriptorPersona(session)).toEqual({ found: true, persona: 'snap persona' })
  })
})
