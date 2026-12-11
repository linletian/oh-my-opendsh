// P5-T5 → P6.5-T12b-B1a — roster-seats.ts 席位声明表的测试期对账（ONE-WAY SYNC 的收口）。
//
// WHY THE SRC SIDE CANNOT SELF-CHECK. omo-team 禁止 import omo-agents（跨包
// 边界纪律，index.ts / member-validator.ts 头部成文），所以 roster-seats.ts 是
// roster.ts 同一知识的**第二声明处**，运行时无法自动对齐——对账只能在测试期：
// 本文件同时 import roster.ts（事实源）与 roster-seats.ts（声明表），逐格比。
// 这正是 member-validator.test.ts 的 ALL_AGENT_IDS 集合+序对账先例的延续。
//
// T12b-B1a 单形化：P5 的三件套对账面（agentOptions/persona/toolFilter 三张）
// 随 legacy 通道删除——persona/deny 的事实源只剩 child preset 面（omo-agents
// child-presets.ts personaRow + child-restriction.ts，对账在 child-presets 族）。
// 本文件只剩两张对账面：
//   1. agentOptions.provider/model == roster 行 defaultRoute.provider/model；
//   2. agentPreset == roster 行 presetId（引用既有 T3 child preset，零新建）。
// 任一漂移（有人改了 roster 没改席位表，或反之）在本文件响亮红。
//
// The `.ts` extension in the import paths is load-bearing: Node 24
// type-stripping does no specifier resolution (tsconfig.host.json header).
import { describe, expect, it } from 'vitest'
import {
  ROSTER,
  type RosterEntry,
} from '../../patches/omo-dsh/omo-agents/src/roster.ts'
import {
  TEAM_ROSTER_SEAT_ACTIVATIONS,
  resolveTeamSeatActivation,
  teamSeatClass,
} from '../../patches/omo-dsh/omo-team/src/team/roster-seats.ts'

function rosterRow(id: string): RosterEntry {
  const row = ROSTER.find((entry) => entry.id === id)
  if (row === undefined) throw new Error(`roster.ts has no row '${id}' — the seat moved, reconcile this test`)
  return row
}

describe('P5-T5 TEAM_ROSTER_SEAT_ACTIVATIONS — 表就是 v1 可入队两席', async () => {
  it('carries exactly hephaestus + sisyphus-junior, no more', async () => {
    expect(Object.keys(TEAM_ROSTER_SEAT_ACTIVATIONS).sort()).toEqual(['hephaestus', 'sisyphus-junior'])
  })
})

describe('P5-T5 field-wise reconciliation against roster.ts (ONE-WAY SYNC)', async () => {
  for (const seatId of ['hephaestus', 'sisyphus-junior']) {
    describe(seatId, () => {
      const activation = TEAM_ROSTER_SEAT_ACTIVATIONS[seatId]!
      const row = rosterRow(seatId)

      it('agentOptions.provider/model == roster defaultRoute', async () => {
        // 对账面 1：手抄的 defaultRoute 不许漂。
        expect(activation.agentOptions.provider).toBe(row.defaultRoute.provider)
        expect(activation.agentOptions.model).toBe(row.defaultRoute.model)
      })

      it('agentPreset == roster presetId (reference to the T3 child preset, no new preset)', async () => {
        // 对账面 2（T12b-B1a 唯一新增面）：席位引用 roster.ts presetId 同一字面。
        expect(activation.agentPreset).toBe(row.presetId)
      })
    })
  }
})

describe('P5-T5 resolveTeamSeatActivation — 先资格后查表，两关各自具名拒绝', async () => {
  it('resolves both eligible seats with their activation rows', async () => {
    const h = resolveTeamSeatActivation('hephaestus')
    expect(h.ok).toBe(true)
    if (h.ok) {
      expect(h.seat).toBe('hephaestus')
      expect(h.activation.agentOptions).toEqual({ provider: 'deepseek-official', model: 'deepseek-v4-pro' })
      expect(h.activation.agentPreset).toBe('omo-hephaestus')
    }
    const j = resolveTeamSeatActivation('sisyphus-junior')
    expect(j.ok).toBe(true)
    if (j.ok) {
      expect(j.activation.agentOptions).toEqual({ provider: 'deepseek', model: 'deepseek-flash' })
      expect(j.activation.agentPreset).toBe('omo-sisyphus-junior')
    }
  })

  it('rejects an ineligible roster seat by the validator reason (read-only)', async () => {
    const explore = resolveTeamSeatActivation('explore')
    expect(explore.ok).toBe(false)
    if (!explore.ok) {
      expect(explore.reason).toContain('read-only')
    }
  })

  it('rejects the conductor seat by structural-exclusion reason', async () => {
    const sisyphus = resolveTeamSeatActivation('sisyphus')
    expect(sisyphus.ok).toBe(false)
    if (!sisyphus.ok) {
      expect(sisyphus.reason).toContain('structurally excluded')
    }
  })

  it('rejects an unknown seat id with the available-seats list', async () => {
    const nope = resolveTeamSeatActivation('qixi-bot')
    expect(nope.ok).toBe(false)
    if (!nope.ok) {
      expect(nope.reason).toContain('unknown seat')
      expect(nope.reason).toContain('hephaestus, sisyphus-junior')
    }
  })

  it('teamSeatClass reports worker for eligible seats and undefined otherwise', async () => {
    expect(teamSeatClass('hephaestus')).toBe('worker')
    expect(teamSeatClass('sisyphus-junior')).toBe('worker')
    expect(teamSeatClass('explore')).toBeUndefined()
    expect(teamSeatClass('nope')).toBeUndefined()
  })
})
