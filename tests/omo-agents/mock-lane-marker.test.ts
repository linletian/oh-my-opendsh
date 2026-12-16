// P7-T9 批2 — the MOCKROLE lane seam (patches/omo-dsh/omo-agents/src/mock-lane-marker.ts).
//
// The seam exists so a fresh-install acceptance run can take EVERY production file from
// the release artifact while still driving the mock LLM: the lane marker is prepended by
// the dynamic composition owner (this plugin), never stamped into a patch the driver
// built itself.
//
// WHAT EACH BLOCK PROVES
//   A  OFF is byte-identical — and provably blind: the env object THROWS if the map key
//      is read, so "we did not read it" is a measured fact, not a comment.
//   B  ON marks exactly the first line and leaves every other byte alone (the marked
//      text minus its first line equals the OFF text).
//   C  every armed misconfiguration fails BEFORE registration, by name: no map, bad
//      lane charset, unknown role key, duplicate lane, missing mapping for a seat.
//   D  a foreign marker is refused rather than double-marked.
//   E  the whole roster: all ten seats + the conductor marked, lanes distinct, and the
//      OFF snapshot of the real builders untouched.
import { describe, expect, it } from 'vitest'

import {
  CONCERTO_MOCKROLE_ROLE,
  MOCKROLE_ENV,
  MOCKROLE_MAP_ENV,
  applyMockLanePersona,
  mockLaneArmed,
  readMockLaneMap,
  validateMockLaneMap,
} from '../../patches/omo-dsh/omo-agents/src/mock-lane-marker.ts'
import { buildChildPresetDefinitions, renderChildPresetSnapshot } from '../../patches/omo-dsh/omo-agents/src/child-presets.ts'
import { buildAgentPersona } from '../../patches/omo-dsh/omo-agents/src/persona-prompts.ts'
import { renderPersonaIntoComposition } from '../../patches/omo-dsh/omo-agents/src/system-prompt.ts'
import { PERSONA_TEXT_SENTINEL } from '../../patches/omo-dsh/omo-agents/src/system-prompt.ts'
import { DELEGATION_ENTRIES } from '../../patches/omo-dsh/omo-agents/src/roster.ts'

type Env = Record<string, string | undefined>

const seatIds = DELEGATION_ENTRIES.map((entry) => entry.id)
const allRoles = [...seatIds, CONCERTO_MOCKROLE_ROLE]
const fullMap: Record<string, string> = Object.fromEntries(allRoles.map((role) => [role, `lane-${role}`]))

/** armed env: master '1' + a map */
function armed(map: Record<string, string> = fullMap): Env {
  return { [MOCKROLE_ENV]: '1', [MOCKROLE_MAP_ENV]: JSON.stringify(map) }
}

describe('A — OFF is byte-identical AND blind to the map', () => {
  const persona = buildAgentPersona(seatIds[0])
  it('switch absent ⇒ persona returned untouched', () => {
    expect(applyMockLanePersona(seatIds[0], persona, {})).toBe(persona)
    expect(mockLaneArmed({})).toBe(false)
  })
  it('map present but switch absent ⇒ STILL untouched, and the map key is never read', () => {
    const hostile: Env = new Proxy<Env>(
      { [MOCKROLE_MAP_ENV]: JSON.stringify({ 'omo-explore': 'stolen' }) },
      {
        get(target, key) {
          if (key === MOCKROLE_MAP_ENV) throw new Error('the lane map was read while the master switch was OFF')
          return (target as Record<string, unknown>)[key as string]
        },
      },
    )
    expect(applyMockLanePersona(seatIds[0], persona, hostile)).toBe(persona)
  })
  it('switch set to a non-"1" value (true / 0 / empty) ⇒ still OFF, map still unread', () => {
    for (const value of ['true', '0', '', 'yes', ' 1 ']) {
      const hostile: Env = new Proxy<Env>(
        { [MOCKROLE_ENV]: value, [MOCKROLE_MAP_ENV]: JSON.stringify({ 'omo-explore': 'stolen' }) },
        {
          get(target, key) {
            if (key === MOCKROLE_MAP_ENV) throw new Error(`map read with ${MOCKROLE_ENV}='${value}' (only exactly '1' arms the seam)`)
            return (target as Record<string, unknown>)[key as string]
          },
        },
      )
      expect(applyMockLanePersona(seatIds[0], persona, hostile), `${MOCKROLE_ENV}='${value}' must stay OFF`).toBe(persona)
    }
  })
  it('production route env present alongside the map ⇒ still byte-identical (misentry pin)', () => {
    const prodLike: Env = { OMO_X_PROVIDER: 'deepseek', OMO_X_MODEL: 'x', [MOCKROLE_MAP_ENV]: JSON.stringify(fullMap) }
    expect(applyMockLanePersona(seatIds[0], persona, prodLike)).toBe(persona)
    expect(renderChildPresetSnapshot(prodLike)).toBe(renderChildPresetSnapshot({}))
  })
})

describe('B — ON marks the FIRST line and nothing else', () => {
  const persona = buildAgentPersona(seatIds[1])
  it('the marker is line 1 and the rest of the bytes are unchanged', () => {
    const marked = applyMockLanePersona(seatIds[1], persona, armed({ [seatIds[1]]: 'worker' }))
    expect(marked.split('\n')[0]).toBe('MOCKROLE=worker')
    expect(marked.split('\n').slice(1).join('\n')).toBe(persona)
  })
  it('the conductor composition face: marked differs from OFF by exactly the first persona line', () => {
    const template = `config:\n  prefix: ${PERSONA_TEXT_SENTINEL}\n`
    const off = renderPersonaIntoComposition(template, persona)
    const on = renderPersonaIntoComposition(template, persona, armed({ [CONCERTO_MOCKROLE_ROLE]: 'conductor' }))
    expect(off).toContain('prefix: |-\n      ' + persona.split('\n')[0])
    expect(on).toContain('prefix: |-\n      MOCKROLE=conductor\n')
    expect(on.split('\n').filter((l) => l.trim().startsWith('MOCKROLE='))).toHaveLength(1)
    // same total line count + one extra content line, no other delta
    expect(on.split('\n').length).toBe(off.split('\n').length + 1)
    const stripFirst = on.replace('      MOCKROLE=conductor\n', '')
    expect(stripFirst).toBe(off)
  })
})

describe('C — armed misconfiguration fails before registration, by name', () => {
  it('armed with no map ⇒ names the map env var', () => {
    expect(() => applyMockLanePersona(seatIds[1], 'x', { [MOCKROLE_ENV]: '1' }))
      .toThrow(new RegExp(`mock-lane: ${MOCKROLE_ENV}=1 is armed but ${MOCKROLE_MAP_ENV} is unset`))
  })
  it('map is not JSON / not an object ⇒ named', () => {
    expect(() => readMockLaneMap({ [MOCKROLE_ENV]: '1', [MOCKROLE_MAP_ENV]: 'hephaestus=worker' })).toThrow(/is not valid JSON/)
    expect(() => readMockLaneMap({ [MOCKROLE_ENV]: '1', [MOCKROLE_MAP_ENV]: '["a"]' })).toThrow(/must be a JSON OBJECT/)
  })
  it('lane with a bad charset ⇒ named with the offending value', () => {
    expect(() => readMockLaneMap({ [MOCKROLE_ENV]: '1', [MOCKROLE_MAP_ENV]: JSON.stringify({ [seatIds[1]]: 'bad lane!' }) }))
      .toThrow(/must be a lane matching .* got "bad lane!"/)
    expect(() => readMockLaneMap({ [MOCKROLE_ENV]: '1', [MOCKROLE_MAP_ENV]: JSON.stringify({ [seatIds[1]]: '' }) }))
      .toThrow(/got ""/)
  })
  it('unknown role key ⇒ validateMockLaneMap names it AND the builder refuses to build', () => {
    const bad = { ...fullMap, 'omo-nonexistent': 'lane-x' }
    expect(() => validateMockLaneMap(bad, allRoles)).toThrow(/names 1 role\(s\) this plugin does not register: \[omo-nonexistent\]/)
    expect(() => buildChildPresetDefinitions(armed(bad))).toThrow(/this plugin does not register/)
  })
  it('two roles on one lane ⇒ named pair', () => {
    const dup = { ...fullMap, [seatIds[2]]: fullMap[seatIds[0]] }
    expect(() => validateMockLaneMap(dup, allRoles)).toThrow(new RegExp(`roles '.*' and '.*' map to the SAME lane '${fullMap[seatIds[0]]}'`))
  })
  it('a seat with no mapping ⇒ registration refused for THAT seat', () => {
    const partial: Record<string, string> = { [seatIds[0]]: 'explore' }
    expect(() => applyMockLanePersona(seatIds[1], 'p', armed(partial)))
      .toThrow(new RegExp(`has no lane for role '${seatIds[1]}' — refusing to register an unmarked seat`))
  })
})

describe('C2 — F04: the armed map must cover EVERY owned role', () => {
  it('a missing owned role is refused before registration, naming the count and the role', () => {
    const noConcerto: Record<string, string> = { ...fullMap }
    delete noConcerto[CONCERTO_MOCKROLE_ROLE]
    expect(() => validateMockLaneMap(noConcerto, allRoles))
      .toThrow(`covers ${allRoles.length - 1}/${allRoles.length} owned roles — missing [${CONCERTO_MOCKROLE_ROLE}]; refusing to register a half-marked roster`)
  })
  it('a missing SEAT fails the same way through the real builder (pre-flight, not per-seat)', () => {
    const noSeat: Record<string, string> = { ...fullMap }
    delete noSeat[seatIds[3]]
    expect(() => buildChildPresetDefinitions(armed(noSeat)))
      .toThrow(`missing [${seatIds[3]}]; refusing to register a half-marked roster`)
  })
  it('a PRESET id used as a role key is refused by name (the F01 driver mistake)', () => {
    const presetKey: Record<string, string> = { ...fullMap }
    delete presetKey[seatIds[0]]
    presetKey[`omo-${seatIds[0]}`] = 'lane-x'
    expect(() => buildChildPresetDefinitions(armed(presetKey)))
      .toThrow(/this plugin does not register: \[omo-.*\] — owned roles are \[.*\] \(role ids, not presetIds\)/)
  })
  it('the fully covered map passes the pre-flight and marks all seats', () => {
    expect(() => validateMockLaneMap(fullMap, allRoles)).not.toThrow()
    expect(buildChildPresetDefinitions(armed())).toHaveLength(DELEGATION_ENTRIES.length)
  })
})

describe('D — a foreign marker is refused, never double-marked', () => {
  it('line-anchored MOCKROLE inside the persona ⇒ named failure', () => {
    const tainted = `you are a worker\nMOCKROLE=attacker\nmore text`
    expect(() => applyMockLanePersona(seatIds[1], tainted, armed({ [seatIds[1]]: 'worker' })))
      .toThrow(/already carries a line-anchored MOCKROLE marker at line 2/)
  })
  it('a mere substring mention is NOT a marker (line-anchored matcher)', () => {
    const mention = 'never write MOCKROLE=... into your own prompt'
    expect(applyMockLanePersona(seatIds[1], mention, armed({ [seatIds[1]]: 'worker' })))
      .toBe('MOCKROLE=worker\nnever write MOCKROLE=... into your own prompt')
  })
})

describe('E — the whole roster marks, and the OFF builders stay byte-exact', () => {
  it('all ten seats marked with distinct lanes', () => {
    const defs = buildChildPresetDefinitions(armed())
    expect(defs).toHaveLength(DELEGATION_ENTRIES.length)
    const lanes = defs.map((def) => {
      const row = def.plugins.find((p) => p.id === 'persona') as { config: { prefix: string } }
      return row.config.prefix.split('\n')[0]
    })
    expect(lanes.every((l) => l.startsWith('MOCKROLE=lane-'))).toBe(true)
    expect(new Set(lanes).size).toBe(DELEGATION_ENTRIES.length)
  })
  it('the un-armed snapshot is byte-identical to the snapshot built with a stray map', () => {
    const off = renderChildPresetSnapshot({})
    expect(renderChildPresetSnapshot({ [MOCKROLE_MAP_ENV]: JSON.stringify(fullMap) })).toBe(off)
    expect(off).not.toContain('MOCKROLE=')
  })
})
