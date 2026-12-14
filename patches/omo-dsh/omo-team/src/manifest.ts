// manifest.ts — Phase 5 SINGLE source of truth for the 24-row team-surface
// roster (docs/plans/phase5-dev/phase5-plan.md §4.2; task P5-T2; data tables
// docs/plans/phase5-dev/phase5-team.md §1 工具面对账 + §3 handoff 面 +
// fork 裁定书 .omo/evidence/p5t1/FORK.md §3.3 vendor 子集).
//
// 形态镜像 omo-hooks / omo-commands manifest 先例（P3-T2 / P4-T2 同款骨架）：
// 本文件在 P5-T2 阶段**不含任何上游代码**，只有声明式事实与注释。逐条行的
// 「上游源文件 tag 相对路径」在下面的行注释与 upstreamSources 数组里；引用
// 上游语义处只写 v4.19.4 tag 相对路径（anchor commit
// b072d279110bdda2c6ac2525d0d24dc54d16148a，PRE-1/PRE-3 冻结基线）。
//
// WHY THIS FILE EXISTS (plan §4.2). team 面知识——哪些 `team_*` 工具是移植、
// 哪些是 vendor、哪些记差异，上游哪个文件承载语义，(B) 形态落在哪个原生面，
// 哪个 e2e 场景证明它，是否已完成——在此**声明一次**。在此之前每个消费方都要
// 复述其中一片：T3 的 boot marker 需要逐行 id 与汇总计数；门 6 的静态门要拿
// manifest 对 `src/tools/`、`src/team/`、`vendor/team-core/` 文件集合做双向
// 核对（T14 扩展）；一致性单测要拿它对 phase5-team.md §1/§3 的终态表；e2e
// 套件按名字取场景。这是 omo-agents roster.ts / omo-hooks manifest.ts /
// omo-commands manifest.ts 的先例：一个手写表，所有消费方派生——本文件正是
// T3 boot marker、门 6 静态门、一致性单测与 e2e 场景名的**共同派生源**。
//
// DATA PROVENANCE — T1 实测证据包，非计划值。本表逐行数据来自三个已仲裁的
// 事实源（全部 2026-10-09 定稿，仲裁者亲核见 .omo/evidence/p5t1/ARBITRATION.md）：
//   ① `.omo/evidence/p5t1/`（Q1a/Q1b/Q2/Q3/Q4/Q6/Q7/Q8）——`upstreamSources`
//      的每个 tag 相对路径都出自 T1 调查员的只读命令族（本任务复跑核对）：
//        git -C <omo> ls-tree -r --name-only v4.19.4 -- packages/team-core/      # vendor 子集树
//        git -C <omo> ls-tree -r --name-only v4.19.4 -- packages/omo-opencode/src/features/team-mode/
//        git -C <omo> ls-tree -r --name-only v4.19.4 -- packages/omo-opencode/src/hooks/team-tool-gating/
//      注意两处实测事实：`features/team-mode/team-tasklist/*.ts` 只是
//      `@oh-my-opencode/team-core/team-tasklist/*` 的 re-export 壳（故任务板
//      行的语义源记 team-core 本尊）；`team-tool-gating/` 住在 `hooks/` 下而
//      不在 `features/team-mode/` 下（§1 表的简写 `team-tool-gating/hook.ts`
//      补全为 `packages/omo-opencode/src/hooks/team-tool-gating/hook.ts`）。
//   ② phase5-team.md（T1 实测终态覆盖基线）——§1 表逐行的「OMO v4.19.4 来源」
//      列 → upstreamSources；「处置（终态）」列 → disposition；「fork (B) 实现
//      面」列 → nativeFace。§3 表四行 → 接盘组。
//   ③ FORK.md（fork = (B) 裁定书）——§3.3 vendor 子集闭包 → vendor 组 7 行；
//      §3.2 成员创建 = startActivation（T12b-B1a 单形；旧臂 startContinuable 已删）、§3.4 协调 = 原生 sendMessage 相邻投递，
//      是 (B) 形态 nativeFace 的定形依据。**闭包经 T2 双评审 32 文件 import 全
//      分析更正（原 Q1b N6 三件闭包不完整）**——FORK.md §3.3 与计划书 §4.1 已按
//      终态更正（verbatim 补 session-client.ts；排除 reservation-reconciliation.ts；
//      deviation = active-resume.ts；外部依赖登记 zod 与 @oh-my-opencode/utils 两件），
//      本表随行同步。
//
// ONE-WAY SYNC DISCIPLINE. phase5-team.md 是人读覆盖基线，本文件是机器读的
// 那一份，二者携带**同一批事实**：行与基线 §1/§3 一一对应（每行注释点名其基线
// 行）。落地时的**编辑顺序**是：phase5-team.md（文档是可审计记录）→ 本 manifest
// （status/e2eScenario）→ 实现代码。绝不反过来：只改 manifest 会让派生门去核对
// 一份已与现实脱节的文档，正是计划书 §4.2 单一事实源规则要防的漂移。
//
// DISPOSITION 枚举 = T1 更正后的四值（计划书 §4.2 已改）：'native-adopt' /
// 'ported' / 'content-vendor' / 'recorded-difference'。映射按 §1/§3 表终态列：
// 语义移植→ported、内容 vendor(+接线)→content-vendor、记差异→recorded-difference、
// 原生采用→native-adopt。**'native-adopt' 今日零行是有意的**：§1 表在 fork (B)
// 下没有任何「零移植原生覆盖」的工具行（原生 9 scoped 工具整体不采用，D18），
// 原生覆盖的事实住在覆盖基线 §2（S-07/S-09）而非本表；若未来某行改判
// native-adopt，覆盖基线先行、本表随行，四值词表不变。
//
// STATUS 是**封闭**联合，镜像 omo-commands manifest 的状态纪律（数据先行、
// `(typeof X)[number]` 派生、闭合联合让笔误在本文件行里即编译错误）：
//   'pending'  — 已声明，交付面（代码 + 单测 + 该行点名的 e2e 场景）未齐；
//                T2 骨架阶段所有 ported / content-vendor 行都是这个值。
//   'ported'   — ported 与 content-vendor 两类的共同终态：该行的交付面（语义
//                移植代码，或 vendor 件 + 接线）+ 单测 + e2e 三者齐备。
//   'recorded' — recorded-difference 行的终态：**差异本身就是交付面**，已成文
//                于覆盖基线与本行注释，无代码交付物——所以 team_list / team_wait
//                两行在 T2 即诚实终态（'recorded'），不与 pending 混写。
// 与 omo-hooks 的开放字符串 status 不同是有意的（omo-hooks 的词汇嵌场景名，
// 闭合联合拼不出；本表词汇恰好三枚，同 omo-commands 情形）。
//
// P5-T15：`pending` 集合自本 commit 起为**空集**——六枚 `vendor-team-core-*`
// 行按 T5 refined 翻动规则翻 ported（字节 vendored at T8a、消费接线 at T8b、
// 行点名的 e2e 场景绿；仲裁裁定的终态读法），逐行理由在各行的行注里、不在这里
// 重述。空集**不是**词汇退役：`pending` 留在 TEAM_MANIFEST_STATUSES 里，因为
// 未来任何新增行仍从这里起步——一张没有起步态的名册会把「还没做」这件事变得
// 无法声明。新旧 census 不写进本注释（这里不是 census 的落点，boot-markers.ts
// 头部同款纪律）；机读落点是 tests/omo-team/manifest.test.ts 的逐行 split 与
// tests/omo-team/boot-markers.test.ts 的钉行。
//
// upstreamSources 的非空检查对 recorded-difference 行**显式豁免**（见
// validateManifest 检查 5 的注释）：team_wait 在 v4.19.4 的 12 工具名单中根本
// 不存在（Q-1 复核；v5 已删），一行「记差异」没有上游文件可指是事实，不是偷懒。
// 豁免只对 recorded-difference 开放——其余任何行空数组即 throw。
//
// e2e 场景名从 canonical 七名指派——**canonical 七名 = T1 仲裁定名，任务书
// P5-T2 条已登记全集、T7（team-shutdown-handshake）/T8（team-task-claim）/T14
// 同注册**：team-create-and-message / team-nested-create-denied /
// team-teardown-no-orphans / team-shutdown-handshake / team-task-claim /
// team-keyword-mode / stop-continuation-team。24 行对 7 名必然
// 多行共享一名（omo-commands 先例：无自有场景的行指最相关者）；唯一未被任何行
// 指用的 canonical 名是 `team-nested-create-denied`——它证明的是 team_create 行的
// 嵌套拒绝半边（T5），一行只有一个 e2eScenario 字段，主场景归
// team-create-and-message，嵌套半边由 T5 任务书与 drive.mjs 钉。
//
// TEMPLATE-LITERAL TYPES ARE LOAD-BEARING, NOT DECORATION.（沿用两包 manifest
// 头部同款纪律）`TeamManifestDisposition` / `TeamManifestStatus` 由下面的运行时
// 常量数组用 `(typeof X)[number]` 派生，不重打字面量列表——那会让两处「合法值」
// 漂移；运行时集合 `teamDispositionSet` / `teamStatusSet` 是 validateManifest
// 唯一核对的清单（负向单测因此必须加宽结构改写，见 tests/omo-team/
// manifest.test.ts 头部）。
//
// NO SEPARATE TYPES MODULE. 行接口需要 disposition/status 联合，而联合由本文件
// 的数组派生、数组的 satisfies 子句又需要接口——互相引用的声明序保持单文件
// 单遍；拆 `manifest-types.ts` 要么重打联合（两表可漂移）要么造 import 环。

/**
 * 每一行 `disposition` 可声明的处置词表（T1 更正后四值，计划书 §4.2）。
 * 顺序 = 覆盖基线处置枚举的读序（原生采用→移植→vendor→记差异）。
 */
export const TEAM_MANIFEST_DISPOSITIONS = [
  'native-adopt',
  'ported',
  'content-vendor',
  'recorded-difference',
] as const

/**
 * 每一行 `status` 可声明的状态词表——封闭三值，语义见本文件头部
 * 「STATUS 是**封闭**联合」段。
 */
export const TEAM_MANIFEST_STATUSES = ['pending', 'ported', 'recorded'] as const

/** 每一行 `disposition` 可声明的处置。 */
export type TeamManifestDisposition = (typeof TEAM_MANIFEST_DISPOSITIONS)[number]

/** 每一行 `status` 可声明的状态。 */
export type TeamManifestStatus = (typeof TEAM_MANIFEST_STATUSES)[number]

/**
 * 集合形态。导出的理由与两包先例的 manifestEventSet / commandStatusSet 相同：
 * validateManifest 需要集合对象，若在每个调用点重新 derive，两处「合法值」的
 * 写法就会各写各的（P2-T17 sentinel-list 先例）。
 */
export const teamDispositionSet: ReadonlySet<string> = new Set<string>(TEAM_MANIFEST_DISPOSITIONS)

/** 集合形态（见 teamDispositionSet）。 */
export const teamStatusSet: ReadonlySet<string> = new Set<string>(TEAM_MANIFEST_STATUSES)

/**
 * 一行 team 面声明（计划书 §4.2 行形状：id / upstreamSources / nativeFace /
 * disposition / e2eScenario / status / summary）。字段理由在本文件头部与各行
 * 注释里；接口导出，使行表与单测 fixture 共用**同一形状**。
 */
export interface TeamManifestEntry {
  /**
   * 行 id：工具行 = 上游工具名原样（`team_create` 等 snake_case——本仓工具
   * 契约基线 = omo-opencode 12 工具面，§1 头部钉死，工具名即契约名）；接盘行
   * 与 vendor 行 = kebab-case 语义 id（任务书 P5-T2 的命名）。
   */
  readonly id: string
  /**
   * 上游 v4.19.4 tag 相对路径，承载该行语义的文件（§1 表「OMO v4.19.4 来源」
   * 列的补全形态；不含 `AGENTS.md`——N-03 纪律；不含测试文件——本表的测试
   * 种子登记处是覆盖基线与各行注释，不是逐文件列）。recorded-difference 行
   * 可为空数组（显式豁免，见头部与 validateManifest 检查 5）。
   */
  readonly upstreamSources: readonly string[]
  /** fork (B) 形态落点（§1 表「fork (B) 实现面」列口径）——该行落在哪个原生面/自建面上。永不为空串。 */
  readonly nativeFace: string
  /** 处置枚举（四值，见头部 DISPOSITION 段）。 */
  readonly disposition: TeamManifestDisposition
  /** 计划 mock-LLM e2e 场景名（canonical 七名之一；多行可共享一名，见头部）。 */
  readonly e2eScenario: string
  /** 状态（封闭三值，见头部 STATUS 段）。 */
  readonly status: TeamManifestStatus
  /** 效果/处置摘要（phase5-team.md 终态列的机读浓缩）。 */
  readonly summary: string
}

/**
 * 本表行数 = 12 工具面行 + team_wait 差异行（§1 表展开，`team_task_list /
 * team_task_get` 合行拆两行）+ §3 接盘 4 行 + FORK.md §3.3 vendor 子集
 * 7 行 = 24。命名并导出，让这个期望值只写一次，validateManifest 据此拒绝
 * 被删行/超长行——「24 行真的存在」的守卫就是本常量（检查 0）加 id 唯一性。
 */
export const EXPECTED_TEAM_MANIFEST_COUNT = 24

/**
 * 24 行 team 面表，顺序 = phase5-team.md §1 表行序（12 工具 + team_wait）
 * → §3 表行序（4 接盘）→ FORK.md §3.3 子集序（7 vendor），使 boot marker 日志
 * 确定、与覆盖基线的逐行 diff 是一行一行的读法。
 * 展开规则：**合行拆两行按上游注册表序**（tool-registry-team-tools.ts 注册序：
 * team_task_create→team_task_list→team_task_update→team_task_get→team_status→
 * team_list，…list→update→get…，故 ⑩ 行 8 拆分之二 team_task_get 排在 ⑨ 行 9
 * team_task_update 之后；§1 行号序列 1..7,8,9,8,10.. 非单调是有意的，每行另有
 * 显式『§1 行 N』锚点，逐行 diff 无歧义）。
 *
 * `as const` STAYS ON THE AUTHORED TABLE; CONSUMERS GET THE DECLARED SHAPE.
 * （omo-hooks manifest :936-938 同款化解句——omo-commands/omo-hooks 现状同款，
 * 化解原「WIDENED, NOT `as const`」措辞与本表末尾 `as const satisfies` 子句的
 * 自相矛盾）`as const` **留在本作者表上**供编写期检查：`satisfies
 * readonly TeamManifestEntry[]` 子句检查形状与每个字面量（非法枚举值 / 错类型在
 * 这里即编译错误），字面量 id 推导喂给下方 `TEAM_IDS` 的派生行；**消费方拿的
 * 是声明形状**——导出的 `TEAM_MANIFEST: readonly TeamManifestEntry[]` 与
 * `TEAM_IDS: readonly string[]` 是刻意宽化，关键消费方 validateManifest **必须**
 * 能接受畸形行以便拒绝它们——导出侧若被窄化成字面量类型，「空 id / 非法
 * disposition」这些负向单测将无法书写。
 */
const MANIFEST_ROWS = [
  // ── §1 工具面对账组（12 工具 + team_wait）─────────────────────────────────
  // ① phase5-team.md §1 行 1。inline spec `{name, members:[{name, category|seat,
  // prompt?}]}`；`teamName` 命名 spec 注册表面与 `leadSessionId` override 两项
  // **记差异**（DSH 无 spec 注册表面；lead 恒为当前会话）——差异随本行落地成文。
  // gating 源在 `hooks/team-tool-gating/`（§1 简写的补全，实测路径）。
  {
    id: 'team_create',
    upstreamSources: [
      'packages/omo-opencode/src/features/team-mode/tools/lifecycle-create-tool.ts',
      'packages/omo-opencode/src/hooks/team-tool-gating/hook.ts',
    ],
    nativeFace: 'omo-team 工具层 → ctx.subagents.startActivation 逐成员扁平 activation（agentPreset 引用名册席，T12b-B1a 单形）',
    disposition: 'ported',
    e2eScenario: 'team-create-and-message',
    // P5-T5 翻行（pending→ported，交付面 = src/tools/team-create.ts +
    // src/team/{team-state,roster-seats}.ts + 单测三件 + e2e 两场景）：任务书
    // 把 boot marker 0/24→1/24 钉为本任务的同 commit 义务，而注册循环只注册
    // 'ported' 行——status 不翻则工具面永不挂载，marker 义务无法兑现。T4 曾
    // 把本行翻行记为「归 T6 的完整半段」，T5 任务文（更新裁决）先行落地组队
    // 半段；差异在交卷 NOTES 登记。
    status: 'ported',
    summary:
      '组建命令：inline spec 解析 + member-validator（T4）+ 逐成员路由（T5）；嵌套拒绝 = 成员工具面无 team_create + 服务具名拒绝（TEAM_LEAD_REQUIRED 语义族）；teamName/leadSessionId 记差异',
  },
  // ② §1 行 2。「活跃成员拒删，force:true 强删」纪律逐字对齐（DELETABLE_MEMBER_
  // STATUSES 语义）；orphaned/deleting 旁路 = (B) 状态机骨架承接（T7）。
  {
    id: 'team_delete',
    upstreamSources: [
      'packages/omo-opencode/src/features/team-mode/tools/lifecycle-shutdown-tools.ts',
      'packages/omo-opencode/src/features/team-mode/team-runtime/delete-team.ts',
    ],
    nativeFace: 'omo-team 工具层纪律 + 原生 interrupt（保 inbox）+ continuable drain/disposal 组合',
    disposition: 'ported',
    e2eScenario: 'team-teardown-no-orphans',
    // P5-T7 翻行（pending→ported，refined 规则：语义落地 + e2e 绿同 commit）：
    // 交付面 = src/tools/team-delete.ts（DELETABLE 门禁 `members still active`
    // 逐字 + force 旁路 + lead-only 具名拒 + 迁移序 active/shutdown_requested
    // →deleting→deleted + tombstone 留行）+ 单测 tests/omo-team/
    // team-delete.test.ts（门禁/旁路/迁移序/interrupt+drain 调用序）。
    // e2eScenario 行名**不动**（canonical 七名之一，T9 的 no-orphans 断言
    // 面归它）；T7 的拆除证据（interrupt 保 inbox + deleted 具名拒）落在
    // 同 commit 新增的 `team-shutdown-handshake` 场景里——两景共证一行的
    // 两个断言面，boot marker 已随本 commit 记 team_delete registered。
    status: 'ported',
    summary:
      '拆除命令：拒活跃除非 force 的纪律移植；底层 = 原生 interrupt 保 inbox + continuable drain/disposal（T7/T9 断言面 listDescendants 空 + roster 清空）',
  },
  // ③ §1 行 3。lead-only 为代码实证（lifecycle-shutdown-tools.ts:74）；握手
  // 语义源 = team-runtime/shutdown.ts:13-55；senpi 握手消息语义作参考
  // （senpi-task/src/team/shutdown.ts:72-101，两套面并存于 v4.19.4，§1 头部）。
  {
    id: 'team_shutdown_request',
    upstreamSources: [
      'packages/omo-opencode/src/features/team-mode/tools/lifecycle-shutdown-tools.ts',
      'packages/omo-opencode/src/features/team-mode/team-runtime/shutdown.ts',
      'packages/senpi-task/src/team/shutdown.ts',
    ],
    nativeFace: 'omo-team 握手状态机（vendored team-state-store 存 shutdownRequests）+ 询问消息经原生投递',
    disposition: 'ported',
    e2eScenario: 'team-shutdown-handshake',
    // P5-T7 翻行：交付面 = src/tools/team-shutdown.ts（lead-only 具名拒
    // `team_shutdown_request is lead-only` 逐字 + 幂等臂 + 询问帧经原生
    // sendMessage 承 'agent-message'，回复指引内嵌）+ src/team/team-state.ts
    // 握手账三段 + 单测四路 + e2e `team-shutdown-handshake`（request→
    // reject→存活→再 request→approve/delete 全链）。无自动超时 = 上游同构
    // （§5.4），超时语义由提示词承担（addendum :123 的代批准路由 approve
    // 的 lead 权限臂承载）。
    status: 'ported',
    summary:
      '关停请求（lead-only）：幂等、无自动超时——超时语义由提示词承担（上游同构，Q1a §5.4）；询问消息走原生 sendMessage（T7）',
  },
  // ④ §1 行 4。approve 路径：shutdown.ts:57-107 → interrupt + drain，
  // inbox 保留是 e2e 断言面（T7）。
  {
    id: 'team_approve_shutdown',
    upstreamSources: [
      'packages/omo-opencode/src/features/team-mode/tools/lifecycle-shutdown-tools.ts',
      'packages/omo-opencode/src/features/team-mode/team-runtime/shutdown.ts',
    ],
    nativeFace: '握手状态机：批准后 → 原生 interrupt + drain（inbox 保留断言）',
    disposition: 'ported',
    e2eScenario: 'team-shutdown-handshake',
    // P5-T7 翻行：交付面 = team-shutdown.ts approve 臂（无请求具名抛
    // `shutdown request missing for '<name>'` 逐字 + 已批幂等 + 成员翻
    // shutdown_approved 且 completed/errored 保留终态 + 结果帧发 lead）；
    // **interrupt+drain 的联动归属**：批准本身只翻账投帧，收停动作在
    // team_delete（本 commit）与 T9 拆除路径——上游 interrupt 联动本就住
    // 在 delete/拆除侧（delete-team.ts），任务书 P5-T7 判定同口径（差异
    // 成文于 team-shutdown.ts 文件头）。lead 代批准 = 第四路（e2e lead
    // 亲批 builder + 单测钉）。
    status: 'ported',
    summary: '关停批准（lead 或目标成员）：批准 → interrupt + drain，成员 inbox 保留（T7 单测四路之一）',
  },
  // ⑤ §1 行 5。reject 路径：shutdown.ts:109-148；reason 必填是上游 schema
  // 事实，随语义移植。
  {
    id: 'team_reject_shutdown',
    upstreamSources: [
      'packages/omo-opencode/src/features/team-mode/tools/lifecycle-shutdown-tools.ts',
      'packages/omo-opencode/src/features/team-mode/team-runtime/shutdown.ts',
    ],
    nativeFace: '握手状态机：拒绝（reason 必填）→ team 存活、成员不 interrupt',
    disposition: 'ported',
    e2eScenario: 'team-shutdown-handshake',
    // P5-T7 翻行：交付面 = team-shutdown.ts reject 臂（reason 必填 = 上游
    // zod min(1) 的运行时对应 + 同 reason 已拒幂等 + 成员 phase 不动、
    // 团队 status 不变 = team 存活语义）+ e2e `team-shutdown-handshake`
    // 的「成员拒 → team 存活」半边（状态 active + 成员仍跑 + 消息仍可投）。
    status: 'ported',
    summary: '关停拒绝（lead 或目标成员，reason 必填）：拒 → team 存活（T7 e2e「成员拒 → team 存活」半边）',
  },
  // ⑥ §1 行 6。fire-and-forget；to:"*" 广播 lead-only；MESSAGE_TOOL_KINDS =
  // message/announcement；correlationId/summary/references。错误族
  // （BroadcastNotPermittedError/PayloadTooLargeError/RecipientBackpressureError/
  // DuplicateMessageIdError）住 team-core/team-mailbox/send.ts——**mailbox 本体
  // 不 vendor**（FORK.md §3.3，原生 inbox 替代），错误族在工具层按上游语义重述。
  // `.delivering-` 预约/TTL **记差异**（原生 steer 推送无预约族，Q-5b 金丝雀）。
  {
    id: 'team_send_message',
    upstreamSources: [
      'packages/omo-opencode/src/features/team-mode/tools/messaging.ts',
      'packages/team-core/src/team-mailbox/send.ts',
    ],
    nativeFace: '原生 ctx.subagents.sendMessage 相邻投递（lead↔member 直通；member↔member 非相邻 → lead 中转，记差异）；广播 = 工具层「仅 lead」纪律',
    disposition: 'ported',
    e2eScenario: 'team-create-and-message',
    // P5-T6 翻行（refined 翻动规则：本行自身语义 + 全段场景绿）：交付面 =
    // src/tools/team-message.ts（team_send_message 双面 + 错误族 + R-6 去重
    // 账走 team-state.ts processedMessageIds）+ 单测 tests/omo-team/
    // team-message.test.ts + e2e `team-create-and-message` 全段（双向消息 +
    // 投递事件对 + 同 id 重投去重 + 离线唤醒金丝雀，Q-5b 模板）；boot
    // marker 1/24→2/24 同 commit（boot-markers.test.ts / manifest.test.ts）。
    status: 'ported',
    summary:
      '消息工具：帧格式 `Team message <id> from <name>:` 语义对齐；kind 载体——经原生投递承原生 \'agent-message\'，omo 自有帧 omo-team-*（Q-8）；同 id 重投去重 + 离线唤醒金丝雀（T6）；.delivering- 预约/TTL 记差异',
  },
  // ⑦ §1 行 7。`.highwatermark` 水位语义随 vendored store.ts 自然成立
  // （Q1b §C-4：瞬时锁目录 + ID 水位，原「不移植」草案作废）。
  {
    id: 'team_task_create',
    upstreamSources: [
      'packages/omo-opencode/src/features/team-mode/tools/tasks.ts',
      'packages/team-core/src/team-tasklist/store.ts',
    ],
    nativeFace: 'vendored team-tasklist（harness-neutral 子集）+ omo-team 工具薄壳',
    disposition: 'content-vendor',
    e2eScenario: 'team-task-claim',
    // P5-T8b 翻行（仲裁裁定后执行）：交付面 = src/tools/team-task.ts 的
    // create 薄壳（参数校验 + 参与者闸 + 上游 tasks.ts:84-90 写死形状
    // status:'pending'/blocks:[]）→ vendored createTask（高水位 + 锁 +
    // TaskSchema.parse）+ 单测 tests/omo-team/team-task.test.ts + e2e
    // `team-task-claim`。
    status: 'ported',
    summary:
      '任务创建：上游语义原样随 vendor（锁 + 锁内重读、无 revision-CAS、无 failed 态，Q1b N1/N2）；比原生弱的治理差异已在 T1 成文，v1 不增设失败终态',
  },
  // ⑧ §1 行 8（合行拆分之一）：tasks.ts:97-151 的 list 半边。
  {
    id: 'team_task_list',
    upstreamSources: ['packages/omo-opencode/src/features/team-mode/tools/tasks.ts'],
    nativeFace: 'vendored team-tasklist 读取 + 工具薄壳',
    disposition: 'content-vendor',
    e2eScenario: 'team-task-claim',
    // P5-T8b 翻行：list 薄壳 → vendored listTasks（过滤仅 status/owner，
    // 无 ready——上游事实）。
    status: 'ported',
    summary: '任务列表读取：随 vendored team-tasklist 语义（无 ready 派生——上游事实，不照抄原生 ready）',
  },
  // ⑨ §1 行 9。claim 路由：status:"claimed" → vendored claimTask；
  // AlreadyClaimedError/BlockedByError；claim 锁 300s；cross-owner 拒。
  // 上游「缺依赖视为可领」——e2e 断言按 vendored 语义钉（T8 判定原文）。
  {
    id: 'team_task_update',
    upstreamSources: [
      'packages/omo-opencode/src/features/team-mode/tools/tasks.ts',
      'packages/team-core/src/team-tasklist/claim.ts',
      'packages/team-core/src/team-tasklist/update.ts',
      'packages/team-core/src/team-tasklist/dependencies.ts',
    ],
    nativeFace: 'vendored team-tasklist claim/update + 工具薄壳',
    disposition: 'content-vendor',
    e2eScenario: 'team-task-claim',
    // P5-T8b 翻行：update 薄壳的 claimed 岔口直通 vendored claimTask，
    // 其余走 updateTaskStatus（owner 缺省 = senderName，上游 tasks.ts:130）。
    // **锁面精确化（双评审 NIT）**：锁 + 锁内重读 = claim 专属（vendored
    // claimTask 的 withLock 内 refreshedTask 重读，claim.ts:77-85）；update
    // 走**无锁 RMW**（getTask 读 → atomicWrite 写，上游 vendored update.ts
    // :43-70 事实）——防「锁+锁内重读」 blanket 措辞被误读为 update 面全
    // 覆盖；同一文件 team_task_create 行的 blanket 措辞指 create 自身
    // （store 层锁），与本行不冲突。
    status: 'ported',
    summary:
      '任务更新：claimed → vendored claimTask（owner/claimedAt 断言）；AlreadyClaimedError/BlockedByError 族随 vendor；依赖未就绪 BlockedByError 按 vendored 语义钉',
  },
  // ⑩ §1 行 8（合行拆分之二）：tasks.ts:97-151 的 get 半边。
  {
    id: 'team_task_get',
    upstreamSources: ['packages/omo-opencode/src/features/team-mode/tools/tasks.ts'],
    nativeFace: 'vendored team-tasklist 读取 + 工具薄壳',
    disposition: 'content-vendor',
    e2eScenario: 'team-task-claim',
    // P5-T8b 翻行：get 薄壳 → vendored getTask（畸形即抛，与 list 宽容不同）。
    status: 'ported',
    summary: '任务单读：随 vendored team-tasklist 语义（T8 claim 场景的读取半边）',
  },
  // ⑪ §1 行 10。(B) 无原生 projection——状态面 = vendored state-store +
  // 工具层聚合（覆盖基线 S-08 终态同口径：每轮状态注入 v1 不移植）。
  {
    id: 'team_status',
    upstreamSources: ['packages/omo-opencode/src/features/team-mode/tools/query.ts'],
    nativeFace: 'vendored team-state-store runtime state 读取 + 工具层聚合',
    disposition: 'ported',
    e2eScenario: 'team-create-and-message',
    // P5-T7 翻行（仲裁补位 2026-10-10）：交付面 = src/tools/team-status.ts
    // （聚合 runtime state：成员/状态/握手态投影/bounds + UNIVERSAL 双面
    // 分发 + 非参与者 gating 文案逐字）+ 单测聚合形状 + e2e 在两个 T7 已
    // 绿的场景里读它（shutdown-handshake 的存活/批准断言全走 team_status
    // 返回值——在场性由 boot registered 行与场景调用共证）。**tasks 段
    // T8b 起为真读**（vendored listTasks 直通，team-status.ts 文件头成文；
    // 聚合形状自 T7 稳定，T8b 只把 `readonly []` 放宽为具名 TeamStatusTask，
    // 不改键位）。
    status: 'ported',
    summary: '状态聚合：(B) 无 projection；聚合 runtime state（成员/任务/握手态）自 vendored state-store（T8/T10 probe marker 的在场性锚）',
  },
  // ⑫ §1 行 11。**记差异**：声明式命名团队 v1 不落地——spec 注册表是 OMO
  // 载体语义，本仓 team 恒 ephemeral-per-lead-session；活跃团队枚举由
  // vendored state-store 承接进 team_status。差异理由 = §1 表终态列逐字。
  {
    id: 'team_list',
    upstreamSources: ['packages/omo-opencode/src/features/team-mode/tools/query.ts'],
    nativeFace: 'vendored team-state-store → team_status 承接（活跃枚举）；声明式命名团队 v1 不落地',
    disposition: 'recorded-difference',
    e2eScenario: 'team-create-and-message',
    status: 'recorded',
    summary:
      '记差异：scope user/project/all 的声明式团队注册表不落地（team 恒 ephemeral-per-lead-session）；活跃枚举语义由 team_status 承接——差异成文于 §1 行 11',
  },
  // ⑬ §1 行 12。**记差异**：v4.19.4 的 12 工具名单**无 team_wait**（Q-1 复核
  // 逐字；v5 已删），所以本行 upstreamSources = []——upstreamSources 非空检查
  // 对 recorded-difference 行的显式豁免就是为这一行开的（validateManifest
  // 检查 5）。上游「等成员进展」的语义由 steer 投递续行 + 工具层引导覆盖。
  {
    id: 'team_wait',
    upstreamSources: [],
    nativeFace: '原生 steer 投递续行 + 工具层引导（无 wait 工具）',
    disposition: 'recorded-difference',
    e2eScenario: 'team-create-and-message',
    status: 'recorded',
    summary:
      '记差异：v4.19.4 12 工具名单无此件（v5 已删，Q-1）；等待语义 = steer 投递续行 + 离线唤醒（Q-5b 金丝雀 PIN-OK 25/25）——差异成文于 §1 行 12',
  },
  // ── §3 Phase 4 handoff 与关键词面（4 行）──────────────────────────────────
  // ⑭ §3 行 1。注入面 = omo-hooks keyword-detector（H-33）模块内演进：
  // TEAM_PATTERN 预留位已在（constants.ts:64，PRE-5 实测），T12 接 team 槽 →
  // pre-step 注入，source kind `omo-team-keyword`；**成员侧不放行**（Q-8 裁定，
  // 子会话过滤链六具名 skip）。内容 vendor 的载体（team.md + team-mode 模板）
  // 另见 vendor-team-prompts 行——一行一处置，不重复记账。
  {
    id: 'team-keyword-injection',
    upstreamSources: [
      'packages/omo-opencode/src/hooks/keyword-detector/constants.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/team/default.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/team/index.ts',
    ],
    nativeFace: 'omo-hooks keyword-detector 的 TEAM_PATTERN team 槽接线 → pre-step 注入（kind omo-team-keyword）；team 工具面在场是注入语义前提',
    disposition: 'ported',
    e2eScenario: 'team-keyword-mode',
    // P5-T12 翻行：team 槽已接线（constants.ts 的 TEAM_KEYWORD_INJECTION_KIND +
    // messages.ts 的 buildTeamMessage/表行 + keyword-detector.ts 的双面注入），
    // 注入 kind `omo-team-keyword`，成员侧不放行（SUBAGENT_ALLOWED_TYPES 不含
    // team + ⑥a/⑥' 整跳）；e2e 场景 team-keyword-mode 已在 drive.mjs。
    status: 'ported',
    summary:
      'team 关键词子模式：TEAM_PATTERN 命中 → 注入（H-33 模块内演进，不新增 hook 条目，EXPECTED_HOOK_COUNT 不变）；上游 team/default.ts 的 TEAM_MESSAGE=TEAM_MODE_PROMPT 载体随 vendor 行',
  },
  // ⑮ §3 行 2。降级形态已在位（P4 先例，hyperplan.ts DEGRADED 段）；完整
  // 对抗评审环在 team 工具在场时启用——**切换判据 = 运行时探测，不硬编码**
  // （T13 原文）。降级路径的反向场景不许因升级死掉（T13 判定）。
  // **P5-T13 翻 'ported'（refined 规则，任务书授权翻行）**：消费半 = omo-commands
  // hyperplan 模板双形态（完整环正文 + 降级正文，调用时刻按在场脸切换，惰性
  // ctx.get 不缓存）；提供半 = 本包 team/team-tool-presence.ts 的在场探测脸
  // （`omoTeamHyperplanTeamFace`，跨包零 import，服务名交叉等值由单测钉死）。
  // 在场判据从 TEAM_MANIFEST 派生（①–⑪ 全 ported 才在场），不硬编码。
  // 降级反向覆盖 = 单测探测缺席腿（沙箱 team 恒在场，e2e 判不了缺席——选一
  // 说明见 T13 交卷 NOTES）。
  {
    id: 'hyperplan-upgrade',
    upstreamSources: [
      'packages/omo-opencode/src/features/builtin-commands/templates/hyperplan.ts',
      'packages/omo-senpi/skills/hyperplan/SKILL.md',
    ],
    nativeFace: 'omo-commands hyperplan 模板 team 段升级（team 工具在场探测切换，不硬编码）',
    disposition: 'ported',
    e2eScenario: 'team-create-and-message',
    status: 'ported',
    summary:
      '/hyperplan 完整对抗评审环升级：降级文案 → 完整环（team 在场探测）；主场景取 team-create-and-message（team 在场前提），降级反向场景由 T13 自钉',
  },
  // ⑯ §3 行 3。上游 addendum 段 = REMOVE_AI_SLOPS_TEAM_MODE_ADDENDUM
  // （remove-ai-slops.ts:116，实测行号）；Phase 4 不移植段 D-03 的接续行。
  // **P5-T13 翻 'ported'（refined 规则）**：addendum 按 DSH 工具面移植
  // （inline_spec / quick+deep / 只读席 team 外委派 / 五值任务态含 N1 注记），
  // 在场探测走 `omoTeamSlopAddendumTeamFace`（与 ⑮ 同一枚快照的另一张脸，
  // 一行一处置）；缺席 = 保持 Phase 1-4 主段流程（降级路径不死）。
  {
    id: 'remove-ai-slops-team-addendum',
    upstreamSources: ['packages/omo-opencode/src/features/builtin-commands/templates/remove-ai-slops.ts'],
    nativeFace: 'omo-commands remove-ai-slops 模板 team-mode addendum 升级（同 team 在场探测）',
    disposition: 'ported',
    e2eScenario: 'team-create-and-message',
    status: 'ported',
    summary:
      'remove-ai-slops 的 team-mode addendum 段升级（Phase 4 D-03 不移植段的接续）：slop-squad 编排语义按 DSH 工具面重写，上游载体引用段（~/.omo/tmux）适配由工具层文案承担',
  },
  // ⑰ §3 行 4。(B) 形态 = continuable 子女树的 interrupt/drain 分支
  // （drainContinuableDescendants 族，FORK.md §2.4：成员与既有委派子女同族）；
  // guard 同步契约注意（Q-6 NOTES-7）。落点在 omo-hooks 的 guard 模块（T9）。
  // **P5-T9 翻 'ported'（任务书授权翻行）**：消费半 = omo-hooks guard 的
  // `stop()` 并联 team 分支（逐成员 interrupt 同步开火 → drain 只发起不
  // await，NOTES-7 的同步契约裁决 = 「同步 verdict + outcome.team.teamDrain
  // 可 join 异步出口 + `stop-continuation-guard team` 独立 marker 行族」，
  // 裁决全文在 stop-continuation-guard.ts §P5-T9 头注）；提供半 = omo-team
  // `team/team-stop-continuation.ts` 的只读成员查询面（跨包纪律：两侧零
  // import，服务名交叉等值由单测钉死），registrar 在本包 TEAM_REGISTRARS
  // 的 ⑰ 号位落账（census 11/24→12/24）。e2e 证据 = 同名场景
  // `stop-continuation-team`（drive.mjs）+ 无孤儿拆除场景
  // `team-teardown-no-orphans`（同一 marker 纪律的反向对照）。
  {
    id: 'stop-continuation-team',
    upstreamSources: [
      'packages/omo-opencode/src/hooks/stop-continuation-guard/hook.ts',
      'packages/omo-opencode/src/hooks/stop-continuation-guard/index.ts',
    ],
    nativeFace: 'omo-hooks stop-continuation guard 的 team 分支（continuable 子女树 interrupt/drain，与既有 jobs 级联并列）',
    disposition: 'ported',
    e2eScenario: 'stop-continuation-team',
    status: 'ported',
    summary:
      'stop-continuation 的 team 后代取消分支：成员树 drain + 独立降级 marker 可区分（Phase 4.5 金丝雀纪律）；guard 同步契约按 Q-6 NOTES-7',
  },
  // ── vendor 子集组（FORK.md §3.3 **T2 双评审后终态**，7 行）─────────────────
  // §3.3 终态（原 Q1b N6 三件闭包经 32 文件 import 全分析更正）：verbatim =
  // types / member-parser / config / logger / tolerant-fsync / session-client
  //（纯类型 15 行，评审发现补入）/ team-registry / team-tasklist（除
  // test-support）/ team-state-store（**除 reservation-reconciliation.ts**）；
  // vendor with deviation = active-resume.ts（删 `reconcileStaleReservationsForMember`
  // 导入与 `reconcileMemberReservations` 调用——其即 `.delivering-` 预约回收，
  // T1 已裁不移植）；排除 = reservation-reconciliation.ts（唯一带 team-mailbox
  // 运行时依赖的文件）；外部依赖 = `zod`（^4.4.3，T8 作 npm 依赖引入）+
  // `@oh-my-opencode/utils` **一件**（isPlainRecord，store.ts:1 唯一消费点；
  // isRecord 原消费点随 reservation-reconciliation 排除件出局；T8 二选一 vendor/
  // 语义移植，deviations 登记）；**不 vendor** team-mailbox（原生 inbox 替代）
  // 与 team-layout-tmux（D4）。落点 = patches/omo-dsh/vendor/team-core/。
  // vendor 纪律：上游版权内容逐字搬运、playbook 全套（NOTICES/VENDOR-MANIFEST/
  // deviations）归 T3–T8 落地任务；本表只钉**范围**，行序 = FORK.md 子集序。
  // 上游目录里的 `*.test.ts` **及 test-support 等测试夹具**不进 upstreamSources
  // （vendor payload 是实现文件；test-support.ts 是被 *.test.ts import 的夹具
  // 而非实现本体，规则显式覆盖它；测试种子的登记处是覆盖基线与 NOTICES playbook，
  // 同 omo-hooks 的列拆分理由）。
  {
    id: 'vendor-team-core-types',
    upstreamSources: ['packages/team-core/src/types.ts'],
    nativeFace: 'patches/omo-dsh/vendor/team-core/src/types.ts（逐字 vendor）',
    disposition: 'content-vendor',
    e2eScenario: 'team-create-and-message',
    // P5-T15 翻行（仲裁裁定：refined 翻动规则的终态读法——行自身语义落地 +
    // 其 e2e 场景绿即翻；六行的交付面在 T8a/T8b 已齐，pending 至此归零）：
    // **vendored at T8a** = `vendor/team-core/src/types.ts` 在册（VENDOR-MANIFEST
    // files[] 一枚，origin=modified——唯一的改动是 T8b import-wall 的 ESM 后缀
    // 补全，语义零改动、机器证）；**consumed at T8b** = team-tasklist /
    // team-state-store / team-registry 全树 `import … from './types.ts'` 直载它
    // （子集闭包的地基，Q1b N6），宿主 Node 24 直载由 run-proofs.sh 证 8 网住；
    // **scenario 绿** = 本行 e2eScenario `team-create-and-message`（T6 全段起、
    // T14 relay/broadcast 加固后仍绿，drive.mjs 实跑）——组建路径的每个成员载荷
    // 形状都是这张类型表的原生产物。行的可见半 = T15 的逐行守门 registrar
    // （src/team/team-core-vendor.ts：派生核验集 + sha 对账 + 档案脸）。
    status: 'ported',
    summary: 'vendor：team-core 域类型（成员/任务/状态形状）——子集闭包的地基，team-tasklist 全树 import 它（Q1b N6）',
  },
  {
    id: 'vendor-team-core-member-parser',
    upstreamSources: ['packages/team-core/src/member-parser.ts'],
    nativeFace: 'vendor/team-core/src/member-parser.ts（v1 消费面 = vendored team-registry/loader 闭包承重，命名 spec 加载 = 记差异未落地；team_create 工具面的 inline spec 解析 = src/team/team-spec.ts 手写收窄，非 vendor 消费）',
    disposition: 'content-vendor',
    e2eScenario: 'team-create-and-message',
    // P5-T15 翻行（仲裁裁定，与 ⑱ 同一批；逐行成文）：
    // **vendored at T8a** = `vendor/team-core/src/member-parser.ts` 在册
    // （origin=modified——T5 NOTES-6 的 strip-only 重写：`MemberValidationError`
    // 参数属性 → 声明字段 + post-`super()` 赋值，Node 24 type-stripping 的硬
    // 约束；deviation 已登记，构造探针实测 `memberName`/`issue` 保真）；
    // **consumed at T8b** = vendored `team-registry/loader.ts` 的成员归一闭包
    // 直载它（v1 消费面的承重边）。命名 spec 加载本身仍**记差异未落地**——那是
    // 本行 nativeFace 早已成文的诚实分层，不是翻行的缺口：行的交付面 = vendor
    // 字节 + 它在子集闭包里的真实消费；`team_create` 工具面的 inline spec 解析
    // 另有其人（src/team/team-spec.ts 手写收窄，T4；资格判定 = T4 移植面）；
    // **scenario 绿** = `team-create-and-message`（T6 全段 + T14 relay/broadcast）。
    // 行的可见半 = T15 逐行守门 registrar（src/team/team-core-vendor.ts）。
    status: 'ported',
    summary: 'vendor：成员 spec 解析（inline members[] 归一）——诚实分层：v1 消费面 = vendored team-registry/loader 闭包承重（命名 spec 加载 = 记差异未落地）；team_create 工具面的 inline spec 解析 = src/team/team-spec.ts 手写收窄（T4，上游语义对齐非 vendor 消费）；资格判定是移植面（T4 member-validator）',
  },
  {
    id: 'vendor-team-core-team-registry',
    upstreamSources: [
      'packages/team-core/src/team-registry/index.ts',
      'packages/team-core/src/team-registry/caller-team-lead.ts',
      'packages/team-core/src/team-registry/loader.ts',
      'packages/team-core/src/team-registry/paths.ts',
      'packages/team-core/src/team-registry/team-spec-input-normalizer.ts',
      'packages/team-core/src/team-registry/validator.ts',
    ],
    nativeFace: 'vendor/team-core/src/team-registry/（team 记录与路径/归一/校验；DSH 侧仅 ephemeral-per-lead-session 语义）',
    disposition: 'content-vendor',
    e2eScenario: 'team-create-and-message',
    // P5-T15 翻行（仲裁裁定，六行同批）：**vendored at T8a** = 目录 6 实现文件
    // 全在册（index/caller-team-lead/loader/paths/team-spec-input-normalizer/
    // validator；VENDOR-MANIFEST files[] 逐枚 sha + 上游 blob 双向锚 R-8）；
    // **consumed at T8b** = 这六枚是**闭包的中间层**——loader 载 types/member-
    // parser/validator，index 是目录的在册 barrel，被 state-store/tasklist 的
    // import 链真实穿过（T8a 评审的 32 文件 import 全分析在档），宿主 Node 直载
    // 由 run-proofs.sh 证 8 网住；**声明式命名团队面不激活** = 本行与 team_list
    // 记差异的**同一事实**（team 恒 ephemeral-per-lead-session），差异早已成文
    // 于 §1 行 11，不是本行的未竟项——行的交付面是**字节 + 闭包消费**，不是
    // 把注册表接成 DSH 的公开面（那是另一桩裁定）；**scenario 绿** =
    // `team-create-and-message`。行的可见半 = T15 逐行守门 registrar
    // （src/team/team-core-vendor.ts，6 文件逐枚 sha 对账）。
    status: 'ported',
    summary: 'vendor：team-registry 目录模块 6 实现文件（index/caller-team-lead/loader/paths/team-spec-input-normalizer/validator）——声明式命名团队面不激活（team_list 记差异的同一事实）',
  },
  {
    id: 'vendor-team-core-team-tasklist',
    upstreamSources: [
      'packages/team-core/src/team-tasklist/claim.ts',
      'packages/team-core/src/team-tasklist/dependencies.ts',
      'packages/team-core/src/team-tasklist/get.ts',
      'packages/team-core/src/team-tasklist/index.ts',
      'packages/team-core/src/team-tasklist/list.ts',
      'packages/team-core/src/team-tasklist/store.ts',
      'packages/team-core/src/team-tasklist/update.ts',
    ],
    nativeFace: 'vendor/team-core/src/team-tasklist/（T8 任务板消费层基座）',
    disposition: 'content-vendor',
    e2eScenario: 'team-task-claim',
    // P5-T15 翻行（仲裁裁定，六行同批；这行是六行里消费面最硬的一枚）：
    // **vendored at T8a** = 7 实现文件在册（claim/dependencies/get/index/list/
    // store/update，另 5 枚在册测试夹具随 test-support 边）；
    // **consumed at T8b** = `src/tools/team-task.ts` 四枚薄壳**直通**这七枚
    // （createTask/listTasks/getTask/claimTask/updateTaskStatus——T8b 的
    // import-wall 裁定就是为了让这条直通在宿主 Node 24 type-stripping 下真的
    // 解析得开，34 文件 / 141 specifier 补全、语义零改动机器证）；
    // **scenario 绿** = `team-task-claim`（T8 起全绿：lead 建任务 → 成员 claim
    // → owner/claimedAt 断言 + BlockedByError 按 vendored 语义钉 + 重启换装）；
    // 上游弱语义原样（锁 + 锁内重读、缺依赖可领、无 ready/无 failed，Q1b N1/N2）
    // 是**显式决策**不是缺口（§1 末段三条理由）。行的可见半 = T15 逐行守门
    // registrar（src/team/team-core-vendor.ts，7 文件逐枚 sha 对账）。
    status: 'ported',
    summary:
      'vendor：team-tasklist 7 实现文件——上游弱语义原样（锁+锁内重读、缺依赖可领、无 ready/无 failed，Q1b N1/N2；显式决策行：不照抄原生 CAS/DAG，§1 末段三条理由）',
  },
  // T2 双评审更正：13 → **12 文件 + 1 deviation + 1 excluded**。排除
  // reservation-reconciliation.ts（:5-6 运行时 import ../team-mailbox/{ack,
  // reservation}——唯一带 team-mailbox 运行时依赖的文件，其语义 = `.delivering-`
  // 预约回收 = T1 已裁不移植项，原生 inbox 无预约族）；active-resume.ts =
  // vendor with deviation（:5 同文件导入 + :12/:20/:56 调用链随删，T8 落法；
  // 并连删因此成孤儿的 `log` 导入——:28 唯一调用点随被删 helper 出局，
  // root tsconfig 无 noUnusedLocals 不会编译报错，死导入须靠本指令显式清除）。
  {
    id: 'vendor-team-core-team-state-store',
    upstreamSources: [
      'packages/team-core/src/team-state-store/active-resume.ts',
      'packages/team-core/src/team-state-store/creating-resume.ts',
      'packages/team-core/src/team-state-store/deleting-resume.ts',
      'packages/team-core/src/team-state-store/error-normalization.ts',
      'packages/team-core/src/team-state-store/index.ts',
      'packages/team-core/src/team-state-store/locks.ts',
      'packages/team-core/src/team-state-store/resume-report.ts',
      'packages/team-core/src/team-state-store/resume.ts',
      'packages/team-core/src/team-state-store/runtime-cleanup.ts',
      'packages/team-core/src/team-state-store/session-liveness.ts',
      'packages/team-core/src/team-state-store/store.ts',
      'packages/team-core/src/team-state-store/worker-resume-status.ts',
    ],
    nativeFace: 'vendor/team-core/src/team-state-store/ 12 文件（team_status 状态面 + shutdownRequests 持久化 + orphaned/deleting 旁路承接；active-resume.ts = vendor with deviation，reservation-reconciliation.ts = excluded 不落）',
    disposition: 'content-vendor',
    e2eScenario: 'team-shutdown-handshake',
    // P5-T15 翻行（仲裁裁定，六行同批；**deviation 与 excluded 两枚终态事实
    // 就是这行的交付面的一部分，早已成文并在册**）：
    // **vendored at T8a** = 12 实现文件在册（reservation-reconciliation.ts 按
    // T2 双评审终态**不落盘**——c27 的终态针逐枚钉：present 的 session-client、
    // absent 的 reservation-reconciliation）；deviation = active-resume.ts（删
    // `reconcileStaleReservationsForMember` 导入与 `reconcileMemberReservations`
    // 调用/helper + 随之成孤儿的 `log` 导入，T8 落法随 NOTICES/deviations 登记）；
    // **consumed at T8b** = `src/team/team-state.ts` 的持久化换装直通本目录
    // （store/locks/resume 族——重启恢复 durable 团队账/任务板/双账的断言面就是
    // `dualLedgerDurableAcrossReboot`，T14 已加固为结构化读账 + 非空成员集）；
    // **scenario 绿** = `team-shutdown-handshake`（T7 全链：request→reject→存活
    // →再 request→approve/delete，握手账的持久化即本目录）；resume 族的
    // TeamSessionContext harness 耦合面 = T8b 复核点（session-context-adapter.ts
    // 头注成文）。行的可见半 = T15 逐行守门 registrar（team-core-vendor.ts，
    // 12 文件逐枚 sha 对账；excluded 那枚不在核验集——它按裁定就不该存在）。
    status: 'ported',
    summary:
      'vendor：team-state-store 12 实现文件 + 1 deviation + 1 excluded（T2 双评审 32 文件 import 全分析终态）——deviation = active-resume.ts（删 reconcileStaleReservationsForMember 导入与 reconcileMemberReservations 调用/helper，T8 执行时落法；resume 族 TeamSessionContext harness 耦合面标 T8 复核点）；excluded = reservation-reconciliation.ts（唯一带 team-mailbox 运行时依赖 ../team-mailbox/{ack,reservation}，语义 = .delivering- 预约回收 = T1 已裁不移植，原生 inbox 无预约族）——(B) 状态机骨架的持久化基座；其余收窄处（如 session-liveness 对 (B) 的适配）进 deviations',
  },
  // T2 双评审更正：闭包补三件 → **四件**——session-client.ts 补入（纯类型
  // 零 import 15 行，state-store 族 **3 文件** type-only import 它（active-resume.ts:3 /
  // resume.ts:3 / session-liveness.ts:1；第 4 个消费者 reservation-reconciliation.ts:4
  // 随排除件出局——原「4 文件」计数沿用排除前 32 文件集，评审回落）；闭包
  // typecheck 完整性）。外部依赖从一件改**两件登记**：zod ^4.4.3（原缺口）+
  // @oh-my-opencode/utils。
  {
    id: 'vendor-team-core-closure',
    upstreamSources: [
      'packages/team-core/src/config.ts',
      'packages/team-core/src/logger.ts',
      'packages/team-core/src/session-client.ts',
      'packages/team-core/src/tolerant-fsync.ts',
    ],
    nativeFace: 'vendor/team-core/src/{config,logger,session-client,tolerant-fsync}.ts + 外部依赖 zod（^4.4.3，T8 作 npm 依赖引入）与 @oh-my-opencode/utils 一件（isPlainRecord，store.ts:1 唯一消费点；isRecord 原消费点随 reservation-reconciliation 排除件出局；T8 二选一 vendor/语义移植，deviations 登记）',
    disposition: 'content-vendor',
    e2eScenario: 'team-task-claim',
    // P5-T15 翻行（仲裁裁定，六行同批；这行的终态事实 = **闭包完整 + 两枚外部
    // 依赖都在册**，两者都已成立）：
    // **vendored at T8a** = 补四件全在册（config/logger/session-client/
    // tolerant-fsync；session-client 是 T2 双评审补进来的那枚——state-store 族
    // 3 文件 type-only import 它，缺它闭包 typecheck 断链）；
    // **外部依赖两件登记齐** = `zod ^4.4.3` 随 vendor 包 package.json 走
    // （锁解析 4.6.5，**不是移植 zod 校验器**，S-10 边界同 Phase 4）+
    // `@oh-my-opencode/utils` 的 `isPlainRecord` 以**一枚语义移植**落在
    // `vendor/team-core/src/plain-record.ts`（T8b import-wall 的执行面，署名头
    // 指 packages/utils/src/record-type-guard.ts，deviations 登记）；
    // **consumed at T8b** = 实测 import 链全通（tasklist → ../config/../logger/
    // ../types/../team-registry/../team-state-store/locks；state-store/locks →
    // ../tolerant-fsync；state-store/store → plain-record）；
    // **scenario 绿** = `team-task-claim`。行的可见半 = T15 逐行守门 registrar
    // （team-core-vendor.ts：四件 + **EXTRA 具名 plain-record.ts** 逐枚 sha 对账
    // ——闭包能不能在本仓跑，就看这枚 project-new 的移植件在不在册）。
    status: 'ported',
    summary:
      'vendor：子集闭包补四件（T2 双评审 32 文件 import 全分析更正，原 Q1b N6 三件闭包不完整）——config/logger/tolerant-fsync + session-client.ts（纯类型 15 行零 import，state-store 族 **3 文件** type-only import 它——active-resume.ts:3 / resume.ts:3 / session-liveness.ts:1，第 4 个消费者 reservation-reconciliation.ts:4 随排除件出局）；实测 import 链：team-tasklist import ../config/../logger/../types/../team-registry/../team-state-store/locks；state-store/locks import ../tolerant-fsync；state-store/store import @oh-my-opencode/utils 的 isPlainRecord。外部依赖登记两件：zod ^4.4.3（types.ts:1/config.ts:1 `import * as z`、loader.ts:3 `import { ZodError }` 三处运行时依赖；T8 作 npm 依赖引入——**非「移植 zod 校验器」**，S-10 先例管自家配置面新造校验器）与 @oh-my-opencode/utils **一件**（isPlainRecord，store.ts:1 唯一消费点；isRecord 原消费点随 reservation-reconciliation 排除件出局；T8 二选一 vendor/语义移植，deviations 登记）——两件外部依赖都不进 upstreamSources（非 packages/ 路径），但必须登记 NOTICES/VENDOR-MANIFEST，否则编译期断链',
  },
  {
    id: 'vendor-team-prompts',
    upstreamSources: [
      'packages/prompts-core/prompts/mode/team.md',
      'packages/skills-loader-core/src/features/builtin-skills/skills/team-mode.ts',
    ],
    nativeFace: 'vendor 两项文本（team.md 615B 关键词命中单段指令 + teamModeSkill.template 204 行真·lead 运行协议）→ T12 注入正文消费',
    disposition: 'content-vendor',
    e2eScenario: 'team-keyword-mode',
    // P5-T12 翻行：两项已落 `vendor/prompts-team/`（package.json SUL-1.0 +
    // NOTICE.md + VENDOR-MANIFEST.json 逐文件 sha256；team.md 615 B sha
    // 5e7ab939…、team-mode.ts 9450 B sha cc0607a9…，均 v4.19.4 blob 逐字）；
    // team.md 正文由 keyword-detector team 槽消费（注入面），team-mode 模板
    // 由 omo-team 的 vendor registrar 把门 + T13 升级面读取。
    status: 'ported',
    summary:
      'vendor：team.md + team-mode skill 模板两项（T1 Q1b N5 实证扩清单——真协议在 team-mode.ts 不在 team.md）；已知矛盾登记 N1（status:"failed" 空头指令）/ N9（delegate_task 名称漂移），正文保真、deviations 注记',
  },
] as const satisfies readonly TeamManifestEntry[]

/**
 * 24 行 team 面表，形态为 `readonly TeamManifestEntry[]`，顺序同 MANIFEST_ROWS。
 * 加宽理由同 MANIFEST_ROWS 的注释。
 */
export const TEAM_MANIFEST: readonly TeamManifestEntry[] = MANIFEST_ROWS

/**
 * 24 个行 id，按表顺序派生（所以 id 里的笔误无法悄悄扩大这份列表）。T3 的
 * boot marker 逐行打印的正是它们，顺序固定。
 */
export const TEAM_IDS: readonly string[] = MANIFEST_ROWS.map((entry) => entry.id)

/**
 * 校验一份 team 面表（计划书 §4.2 / P5-T2 判定）。在**第一个**问题上抛错而不是
 * 收集列表：这里每种失败都是编写错误，其消息点名肇事行，而抛错正是让 T3 的
 * `apply()` 落一条响亮但非致命的 boot 行、而不是静默通过的方式。
 *
 * 检查清单（**0 是循环前的守卫**，1…11 是逐行检查，顺序即代码顺序；一行有多处
 * 问题时报先命中的那处）：
 *   0. **循环前**：行数 == EXPECTED_TEAM_MANIFEST_COUNT——「24 行真的存在」的
 *      守卫，少一行与多一行都在此被拒（负向单测因此必须供给满长度或超长度表）；
 *   1. `id` 非空；
 *   2. `id` 全表唯一；
 *   3. `disposition` ∈ TEAM_MANIFEST_DISPOSITIONS——先于 upstreamSources 检查，
 *      使「非法处置 + 空来源」的双畸形行报处置错（豁免判断要求处置**已知合法**）；
 *   4. `status` ∈ TEAM_MANIFEST_STATUSES；
 *   5. `upstreamSources` 非空——**recorded-difference 行显式豁免**：记差异行
 *      可以没有上游文件可指（team_wait 在 v4.19.4 的 12 工具名单中根本不存在，
 *      Q-1 复核；这是事实不是偷懒），豁免只对 recorded-difference 开放，其余
 *      任何处置空数组即 throw；
 *   6. `nativeFace` 非空——(B) 形态落点是每行的实质交付面描述，「无落点」的
 *      行不存在（连记差异行也有「由谁承接」要写）；
 *   7. `summary` 非空；
 *   8. `e2eScenario` 非空；
 *   9. `status === 'recorded'` 仅允许 `disposition === 'recorded-difference'`
 *      的行——终态词与处置的耦合：一条有代码交付物的行不得用「差异已成文」
 *      冒充完成；
 *  10. 每个 `upstreamSources` 条目为 tag 相对路径（位于 `packages/` 命名空间下
 *      ——该前缀检查同时排除绝对路径与仓内相对路径）；
 *  11. basename 不是 `AGENTS.md`（N-03 纪律：上游文档不是语义源；匹配 basename
 *      而非后缀子串，`.../AGENTS.md.ts` 仍合法）。
 */
export function validateManifest(entries: readonly TeamManifestEntry[]): void {
  if (entries.length !== EXPECTED_TEAM_MANIFEST_COUNT) {
    throw new Error(
      `manifest: expected ${EXPECTED_TEAM_MANIFEST_COUNT} team entries, got ${entries.length}`,
    )
  }
  const seen = new Set<string>()
  for (const entry of entries) {
    if (entry.id === '') {
      throw new Error('manifest: entry with empty id')
    }
    if (seen.has(entry.id)) {
      throw new Error(`manifest: duplicate team id '${entry.id}'`)
    }
    seen.add(entry.id)
    if (!teamDispositionSet.has(entry.disposition)) {
      throw new Error(
        `manifest: team '${entry.id}' declares illegal disposition '${entry.disposition}'`,
      )
    }
    if (!teamStatusSet.has(entry.status)) {
      throw new Error(
        `manifest: team '${entry.id}' declares illegal status '${entry.status}'`,
      )
    }
    if (entry.upstreamSources.length === 0 && entry.disposition !== 'recorded-difference') {
      throw new Error(
        `manifest: team '${entry.id}' declares no upstreamSources`
        + " — only recorded-difference rows may declare none (e.g. team_wait does not exist at v4.19.4)",
      )
    }
    if (entry.nativeFace === '') {
      throw new Error(`manifest: team '${entry.id}' declares an empty nativeFace`)
    }
    if (entry.summary === '') {
      throw new Error(`manifest: team '${entry.id}' declares an empty summary`)
    }
    if (entry.e2eScenario === '') {
      throw new Error(`manifest: team '${entry.id}' declares an empty e2eScenario`)
    }
    if (entry.status === 'recorded' && entry.disposition !== 'recorded-difference') {
      throw new Error(
        `manifest: team '${entry.id}' declares status 'recorded' on a '${entry.disposition}' row`
        + " — 'recorded' is the terminal state of recorded-difference rows only",
      )
    }
    for (const file of entry.upstreamSources) {
      if (!file.startsWith('packages/')) {
        throw new Error(
          `manifest: team '${entry.id}' lists non-tag-relative source '${file}'`
          + ' — upstream paths are v4.19.4 tag-relative, e.g. packages/team-core/…',
        )
      }
      if (file.split('/').at(-1) === 'AGENTS.md') {
        throw new Error(
          `manifest: team '${entry.id}' lists AGENTS.md in upstreamSources`
          + ' — upstream documentation is not a semantic source (N-03)',
        )
      }
    }
  }
}

/**
 * 某一处置下的行，按表顺序——门 2 一致性单测的进度视图（「还剩哪些 ported？」）
 * 与 T3 汇总面的分组输入。空 `disposition` 匹配不到任何行而不是匹配全部：
 * 传进来一个未赋值的变量的调用方不该被告知整张表都处于该处置（两包先例同款）。
 */
export function teamsByDisposition(
  entries: readonly TeamManifestEntry[],
  disposition: TeamManifestDisposition,
): readonly TeamManifestEntry[] {
  return entries.filter((entry) => entry.disposition === disposition)
}

/**
 * 某一状态下的行，按表顺序——T3 boot marker 的汇总计数输入与「还剩哪些
 * pending？」的进度视图。空 `status` 匹配不到任何行（同款纪律）。
 */
export function teamsByStatus(
  entries: readonly TeamManifestEntry[],
  status: TeamManifestStatus,
): readonly TeamManifestEntry[] {
  return entries.filter((entry) => entry.status === status)
}

/**
 * 每一状态的行数（汇总计数），键集合恒等于 TEAM_MANIFEST_STATUSES 且按其声明
 * 顺序插入，使 T3 汇总行的 `(pending=<n>, ported=<n>, recorded=<n>)` 字段顺序
 * 确定、可跨启动 diff。**不存在的状态也出现在结果里（计数 0）**。
 *
 * 表外的状态（加宽 fixture 才能造出，validateManifest 会拒绝）不静默丢弃：它
 * 作为额外键追加（两包 boot-markers 的 `other=` 防御尾同款），让「计数之和 <
 * 行数」这件事在数据里看得见。
 */
export function countsByStatus(
  entries: readonly TeamManifestEntry[],
): Map<TeamManifestStatus, number> {
  const counts = new Map<TeamManifestStatus, number>(
    TEAM_MANIFEST_STATUSES.map((status) => [status, 0]),
  )
  for (const entry of entries) {
    counts.set(entry.status, (counts.get(entry.status) ?? 0) + 1)
  }
  return counts
}

/**
 * 每一处置的行数（分组计数），键集合恒等于 TEAM_MANIFEST_DISPOSITIONS 且按其
 * 声明顺序插入（门 2 一致性单测对覆盖基线 §1/§3 分组数字的派生输入；防御尾
 * 语义同 countsByStatus）。
 */
export function countsByDisposition(
  entries: readonly TeamManifestEntry[],
): Map<TeamManifestDisposition, number> {
  const counts = new Map<TeamManifestDisposition, number>(
    TEAM_MANIFEST_DISPOSITIONS.map((disposition) => [disposition, 0]),
  )
  for (const entry of entries) {
    counts.set(entry.disposition, (counts.get(entry.disposition) ?? 0) + 1)
  }
  return counts
}

/**
 * `[omo-team] loaded: manifest <N> entries (pending=<n>, ported=<n>,
 * recorded=<n>)` — P5-T3 boot marker 的汇总行派生（同款先例 = omo-commands
 * boot-markers.ts 的 formatLoadedSummaryLine；本函数住在 manifest.ts 是因为
 * P5-T2 还没有 boot-markers.ts，T3 若拆出该文件、把注册计数并入行格式，
 * 派生输入仍从这里取——**格式扩展在 probe 侧加，不在这里改**）。
 *
 * 每个数字都是派生的：`<N>` 与三个状态计数来自 `entries`（经由
 * countsByStatus，状态词表与其顺序只声明一次）。纯函数，单测可喂合成表观察
 * 派生计数，真表测试钉死 T2 时点的确切行。
 */
export function formatLoadedSummaryLine(entries: readonly TeamManifestEntry[]): string {
  const counts = countsByStatus(entries)
  const fields = TEAM_MANIFEST_STATUSES.map(
    (status) => `${status}=${counts.get(status) ?? 0}`,
  )
  return `[omo-team] loaded: manifest ${entries.length} entries (${fields.join(', ')})`
}
