// roster-seats.ts — P5-T5 · 名册席位声明表（hephaestus / sisyphus-junior 两席；
// 纯声明 + 纯函数，零 ctx / 零副作用 / 运行时零 io）。
// P6.5-T12b-B1a 单形化：P5 的 legacy 三件套（TEAM_ROSTER_SEATS / TeamSeatTrio
// / resolveTeamSeat / 内嵌 persona 字节 / OMO_TEAM_DELEGATION_TOOL_NAMES）已随
// legacy 通道整体删除——本文件只剩 T10-B1 的新形席位行
// TEAM_ROSTER_SEAT_ACTIVATIONS / resolveTeamSeatActivation（{agentPreset,
// agentOptions}，见下方裁定段）。
// 署名（c25）：**无上游对应物——DSH 原生面**。上游没有「名册席」概念（席值的
// 事实源在 omo-agents 名册，另一棵 DSH 树）；本表是声明式复制，不是移植。
//
// ── 声明式复制（禁止 import omo-agents；测试期逐字段对账）───────────────────
// omo-team 不 import 其他 omo 包（index.ts 边界纪律成文；member-validator.ts 的
// 「手抄声明式表 + 测试期对账」同款纪律）：本表的每一格都是
// patches/omo-dsh/omo-agents/src/roster.ts **同一知识的第二声明处**，事实源仍是
// roster.ts——ONE-WAY SYNC：roster 行变更必须同 commit 改三处（roster.ts →
// 本表 → tests/omo-team/roster-seats.test.ts 期望表）。对账面（单测逐项钉）：
//   * agentOptions.provider/model == roster 行 defaultRoute.provider/model
//     （hephaestus: deepseek-official/deepseek-v4-pro，roster.ts:152 STRONG 席
//       行；sisyphus-junior: deepseek/deepseek-flash，roster.ts:264 FAST 席行
//       注「deepseek-flash on the pinned 0.2.x pi-ai catalog」的目录真实性由
//       roster.ts:260-263 行注背书）；
//   * persona/deny 不在本表——事实源只剩 child preset 面（omo-agents
//     child-presets.ts personaRow + child-restriction.ts 的 restrict 层；
//     内嵌 persona 字节的旧裁定随 T12b-B1a 三件套删除而退役）。
//
// ── 席位解析复用 T4 ──────────────────────────────────────────────────────────
// resolveTeamSeatActivation 先过 member-validator.validateMemberSeat（资格 =
// worker 两席，覆盖基线 §4 终态矩阵），再查本表——资格表与 activation 表漂移
// （比如未来某席改了 class 而本表未动）在解析点响亮拒绝，纵深防御同
// resolveCategorySeat。

import { validateMemberSeat, type TeamAgentClass } from './member-validator.ts'

/** 可入队席的 class（恒 worker；保留查询面给 T6/T7 的文案层）。 */
export function teamSeatClass(seatId: string): TeamAgentClass | undefined {
  const verdict = validateMemberSeat(seatId)
  return verdict.ok ? verdict.seatClass : undefined
}

// ── T10-B1 · 席位（child-preset 单形）：{agentPreset, agentOptions} ────────
// T10-B1 裁定 ⑤（plan §4.6 WP-5）：
//   * 新形席位 = `{agentPreset, agentOptions}`——`agentPreset` 引用 T3/T4 已
//     注册的 child preset id（事实源 = omo-agents roster.ts 各行 presetId 的
//     **现有 roster 数据字面**：hephaestus→'omo-hephaestus' roster.ts:169、
//     sisyphus-junior→'omo-sisyphus-junior' roster.ts:294；**引用 id，零
//     resolve、不新建 preset**——引用等值由 tests/omo-team/roster-seats 族
//     与 team-channel-shape.test.ts 交叉对账钉死）；
//   * **persona 文本**：child preset 面已含（omo-agents child-presets.ts 的
//     personaRow/`buildAgentPersona(id)` 逐字节承载同款 roster persona），
//     故新形席位只**删除 persona 字段**——文本已在它该在的地方，不复制；
//   * **toolFilter.deny**：新形删除——委派工具在 child preset 的工具面**结构
//     缺席**（T3 restrict 层），deny 列表由"工具不在场"替代（plan §4.6）；
//   * T12b-B1a：旧形三件套（TEAM_ROSTER_SEATS + TeamSeatTrio +
//     resolveTeamSeat + 内嵌 persona 字节 + OMO_TEAM_DELEGATION_TOOL_NAMES）
//     已随 legacy 通道整体删除——本表是席位内容的唯一运行时载体，persona 与
//     deny 的事实源只剩 child preset 面（omo-agents child-presets.ts +
//     child-restriction.ts）。
// agentOptions 同一 roster defaultRoute 事实；漂移由单测逐字段钉。

/** 新形席位行：child-preset 引用 + host-Agent 路由覆盖（rc.2 扁平形消费）。 */
export interface TeamSeatActivationRow {
  /** T3/T4 已注册 child preset id（引用，不新建）。 */
  readonly agentPreset: string
  readonly agentOptions: { readonly provider: string; readonly model: string }
}

/**
 * 席位总表——key = 可入队席集合（eligibility 与本表两张表防漂移，单测逐位
 * 对账）。
 */
export const TEAM_ROSTER_SEAT_ACTIVATIONS: Readonly<Record<string, TeamSeatActivationRow>> = {
  hephaestus: {
    // 引用 roster.ts:169 presetId 'omo-hephaestus'；agentOptions = roster.ts:152
    // defaultRoute 逐字。
    agentPreset: 'omo-hephaestus',
    agentOptions: { provider: 'deepseek-official', model: 'deepseek-v4-pro' },
  },
  'sisyphus-junior': {
    // 引用 roster.ts:294 presetId 'omo-sisyphus-junior'；agentOptions =
    // roster.ts:264 defaultRoute 逐字。
    agentPreset: 'omo-sisyphus-junior',
    agentOptions: { provider: 'deepseek', model: 'deepseek-flash' },
  },
}

/** 席位解析的失败形状（判别联合；不 throw）。 */
export type TeamSeatActivationResolution =
  | { readonly ok: true; readonly seat: string; readonly activation: TeamSeatActivationRow }
  | { readonly ok: false; readonly seat: string; readonly reason: string }

/**
 * 席 id → 席位行。先资格（T4 判定核）后查表；两表（eligibility / activation）
 * 漂移具名拒绝——ONE-WAY SYNC 的读点，拒绝文案由调用方（team-create.ts）原文
 * 冒泡。
 */
export function resolveTeamSeatActivation(seatId: string): TeamSeatActivationResolution {
  const verdict = validateMemberSeat(seatId)
  if (!verdict.ok) {
    return { ok: false, seat: seatId, reason: verdict.reason }
  }
  const activation: TeamSeatActivationRow | undefined = TEAM_ROSTER_SEAT_ACTIVATIONS[seatId]
  if (activation === undefined) {
    return {
      ok: false,
      seat: seatId,
      reason: `seat '${seatId}' passes eligibility but has no activation row in roster-seats.ts — the `
        + 'eligible-seat table and the child-preset activation table have drifted; fix in the same commit '
        + '(ONE-WAY SYNC: agentPreset must reference an existing T3/T4 child preset id, no new preset here)',
    }
  }
  return { ok: true, seat: seatId, activation }
}
