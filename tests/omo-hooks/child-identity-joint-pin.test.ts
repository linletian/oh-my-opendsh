// T6-B3 — R1-F2 联合钉：omo-hooks `readChildIdentity`（child-identity.ts）与
// omo-agents `resolveChildPresetIdentity`（child-restriction.ts）在**共享输入**
// 上的重叠域矩阵钉。同一夹具喂两侧（一个 fixture → hooks 的 session 形 +
// agents 的 agent 形，逐字段同源），比对**重叠域**（child 子判定的 presetId 腿、
// 正判/保守终态），并对**具名分歧**如实登记——两层的裁定方向本就不同
// （T3-B2/T6 裁定：restriction 层对 legacy concerto 子 NOT-APPLIED，hooks 层
// 对 legacy persona 回退判定），本钉**不要求全行为等式**，只钉"同一输入在
// 重叠域不得产生未登记的静默分歧"。跨包 import：测试侧合法（plan §4.1）。
import { describe, expect, it } from 'vitest'
import {
  deriveChildPresetIds,
  readChildIdentity,
  type ChildIdentityDeps,
} from '../../patches/omo-dsh/omo-hooks/src/child-identity.ts'
import { OMO_ROSTER_AGENT_IDS } from '../../patches/omo-dsh/omo-hooks/src/hooks/keyword-detector/constants.ts'
import {
  resolveChildPresetIdentity,
  CONCERTO_PRESET_ID,
  type IdentityVerdict,
  type RestrictionAgentLike,
} from '../../patches/omo-dsh/omo-agents/src/child-restriction.ts'
import { ROSTER, isDelegationEntry } from '../../patches/omo-dsh/omo-agents/src/roster.ts'

const KNOWN = new Set(deriveChildPresetIds(OMO_ROSTER_AGENT_IDS))
const PROMETHEUS_PRESET = 'omo-prometheus'
const ATLAS_PRESET = 'omo-atlas'
const FOREIGN_PRESET = 'omo-not-in-roster'
const PERSONA_TEXT = 'You are omo-prometheus, the interview planner.'

/** ONE fixture object drives BOTH sides — the shared input of this joint pin. */
interface Fixture {
  name: string
  origin: 'subagent' | 'user' | undefined
  presetId: string | undefined
  persona: string | undefined
  /** which effective-preset read face answers (rc.2 registry face here). */
  face: 'registry' | 'none'
  diverges: boolean
}

function sessionOf(f: Fixture) {
  const header: Record<string, unknown> = { cwd: '/workspace', id: `ses_${f.name}` }
  if (f.origin !== undefined) header.origin = f.origin
  if (f.presetId !== undefined) header.agentPreset = f.presetId
  const events =
    f.persona === undefined
      ? []
      : [{ type: 'subagent/descriptor', seq: 0, data: { mode: 'continuable', persona: f.persona } }]
  return { header, ownEvents: () => events }
}

function depsOf(f: Fixture): ChildIdentityDeps {
  if (f.face === 'none') return { knownChildPresetIds: KNOWN }
  return {
    knownChildPresetIds: KNOWN,
    projections: { presetForSession: (s: unknown) => (s as { header?: { agentPreset?: string } }).header?.agentPreset },
  }
}

function agentOf(f: Fixture): RestrictionAgentLike {
  const header: Record<string, unknown> = {}
  if (f.origin !== undefined) header.origin = f.origin
  if (f.presetId !== undefined) header.agentPreset = f.presetId
  const session = { header }
  const presets =
    f.face === 'none'
      ? undefined
      : { presetForSession: (s: unknown) => (s as { header?: { agentPreset?: string } }).header?.agentPreset }
  return { id: `agent_${f.name}`, session, ctx: { get: (n: string) => (n === 'agentPresets' ? presets : undefined) } }
}

/** Overlap-domain projection: the presetId leg + a conservative-terminal flag. */
function hooksFace(session: ReturnType<typeof sessionOf>) {
  const v = readChildIdentity(session, depsOf(current))
  return {
    child: v.child,
    presetId: 'presetId' in v ? v.presetId : undefined,
    legacyPersona: 'legacyPersona' in v ? v.legacyPersona : undefined,
    undecidable: 'undecidable' in v ? true : false,
  }
}
function agentsFace(agent: RestrictionAgentLike): { presetId: string | undefined; outcome: IdentityVerdict['outcome'] } {
  const v = resolveChildPresetIdentity(agent)
  return { presetId: 'presetId' in v ? v.presetId : undefined, outcome: v.outcome }
}

let current: Fixture

const FIXTURES: Fixture[] = [
  // ── 重叠域正例：新形 rc.2 child，known preset ⇒ 两侧 presetId 必须同值 ──
  { name: 'new-child-prometheus', origin: 'subagent', presetId: PROMETHEUS_PRESET, persona: undefined, face: 'registry', diverges: false },
  { name: 'new-child-atlas', origin: 'subagent', presetId: ATLAS_PRESET, persona: undefined, face: 'registry', diverges: false },
  // ── foreign omo- preset：hooks ⇒ persona 无 ⇒ undecidable；agents ⇒ unknown-preset。双保守，语义一致 ──
  { name: 'foreign-child', origin: 'subagent', presetId: FOREIGN_PRESET, persona: undefined, face: 'registry', diverges: false },
  // ── 无 preset 无 persona：hooks undecidable / agents no-identity —— 同为终态保守，名异实同 ──
  { name: 'no-preset-no-persona', origin: 'subagent', presetId: undefined, persona: undefined, face: 'none', diverges: false },
  // ── 具名分歧（T3-B2/T6 裁定方向不同，登记不要求等式）────────────────
  { name: 'DIV-1 legacy concerto+persona', origin: 'subagent', presetId: CONCERTO_PRESET_ID, persona: PERSONA_TEXT, face: 'registry', diverges: true },
  { name: 'DIV-2 concerto no persona', origin: 'subagent', presetId: CONCERTO_PRESET_ID, persona: undefined, face: 'registry', diverges: true },
  { name: 'DIV-3 no preset + persona', origin: 'subagent', presetId: undefined, persona: PERSONA_TEXT, face: 'none', diverges: true },
  // ── H-2 反例（顶层手选内部 child preset）：hooks 拒判 child；restriction 层
  //    身份面不做 child 判定（其作用域由 agent/created 子事件界定，T3-B2）──
  { name: 'DIV-4 top-level hand-picked', origin: 'user', presetId: PROMETHEUS_PRESET, persona: undefined, face: 'registry', diverges: true },
]

describe('R1-F2 joint pin: readChildIdentity × resolveChildPresetIdentity（重叠域矩阵）', () => {
  it('派生集守卫：known 集 = roster **委派行** presetId 集（钉前置于比对；concerto 非委派行不入集）', () => {
    const rosterPresetIds = new Set(ROSTER.filter((r) => isDelegationEntry(r)).map((r) => (r as { presetId: string }).presetId))
    expect([...KNOWN].sort()).toEqual([...rosterPresetIds].sort())
  })

  it('重叠域正例逐条：known child preset ⇒ 两侧同 presetId、hooks child:true、agents seat', () => {
    for (const f of FIXTURES.filter((x) => !x.diverges && x.presetId !== undefined && x.presetId !== FOREIGN_PRESET)) {
      current = f
      const h = hooksFace(sessionOf(f))
      const a = agentsFace(agentOf(f))
      expect(h.child, `${f.name}: hooks child`).toBe(true)
      expect(h.presetId, `${f.name}: hooks presetId`).toBe(f.presetId)
      expect(a.presetId, `${f.name}: agents presetId`).toBe(f.presetId)
      expect(a.outcome, `${f.name}: agents outcome`).toBe('seat')
    }
  })

  it('foreign preset ⇒ 双保守一致（hooks 不 presetId 正判、agents unknown-preset）', () => {
    current = FIXTURES.find((x) => x.name === 'foreign-child')!
    const h = hooksFace(sessionOf(current))
    const a = agentsFace(agentOf(current))
    expect(h.presetId, 'hooks must not presetId-affirm a foreign preset').toBeUndefined()
    expect(h.undecidable).toBe(true)
    expect(a.outcome).toBe('unknown-preset')
    expect(a.presetId, 'overlap: same foreign presetId reported').toBe(FOREIGN_PRESET)
  })

  it('无 preset 无 persona ⇒ 双双终态保守（undecidable × no-identity，名异实同）', () => {
    current = FIXTURES.find((x) => x.name === 'no-preset-no-persona')!
    const h = hooksFace(sessionOf(current))
    const a = agentsFace(agentOf(current))
    expect(h.child && h.undecidable).toBe(true)
    expect(a.outcome).toBe('no-identity')
    expect(a.presetId).toBeUndefined()
  })

  it('具名分歧按登记钉死（不要求等式；方向=T3-B2/T6 裁定）', () => {
    // DIV-1/DIV-2 legacy concerto：agents=inherited-concerto（NOT-APPLIED，T3-B2
    // restriction 层不碰 conductor-preset 子），hooks=persona 回退/undecidable（T6
    // 判定序⑤）。DIV-3：agents 无 preset ⇒ no-identity 短路，hooks 仍扫 persona。
    // DIV-4：H-2 反例，hooks child:false；agents 身份面不判 child（作用域外置）。
    const expectDiv = (name: string, hPreset: string | undefined, aOut: IdentityVerdict['outcome']) => {
      current = FIXTURES.find((x) => x.name === name)!
      const h = hooksFace(sessionOf(current))
      const a = agentsFace(agentOf(current))
      expect(h.presetId, `${name}: hooks presetId 必须缺席（否则假等式）`).toBe(hPreset)
      expect(a.outcome, `${name}: agents outcome`).toBe(aOut)
    }
    expectDiv('DIV-1 legacy concerto+persona', undefined, 'inherited-concerto')
    current = FIXTURES[4]
    const div1 = hooksFace(sessionOf(current))
    expect(div1.legacyPersona, 'DIV-1: hooks legacy persona 回退命中（与 agents NOT-APPLIED 方向不同）').toBe(PERSONA_TEXT)
    expectDiv('DIV-2 concerto no persona', undefined, 'inherited-concerto')
    expectDiv('DIV-3 no preset + persona', undefined, 'no-identity')
    const div3 = hooksFace(sessionOf(FIXTURES[6]))
    expect(div3.legacyPersona, 'DIV-3: hooks 无 preset 仍 persona 回退').toBe(PERSONA_TEXT)
    expectDiv('DIV-4 top-level hand-picked', undefined, 'seat')
    const div4 = hooksFace(sessionOf(FIXTURES[7]))
    expect(div4.child, 'DIV-4: H-2 反例 hooks 必须 child:false').toBe(false)
  })

  it('矩阵自洽：diverges 标志与逐条断言分类一致（4 具名分歧 + 4 一致）', () => {
    expect(FIXTURES.filter((x) => x.diverges).map((x) => x.name)).toEqual([
      'DIV-1 legacy concerto+persona',
      'DIV-2 concerto no persona',
      'DIV-3 no preset + persona',
      'DIV-4 top-level hand-picked',
    ])
    expect(FIXTURES.filter((x) => !x.diverges)).toHaveLength(4)
  })
})
