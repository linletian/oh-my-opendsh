// manifest.ts — Phase 3 SINGLE source of truth for the 16-hook port roster
// (16 = 14 through Phase 3 + `keyword-detector` at P4-T12 + `ast-grep-sg-provision`
// at P6-T6; the count's full lineage is on MANIFEST_ROWS below and is the authority
// for every other count comment in this file — ARBITRATION-r2 B-R2-MINOR-4)
// (docs/plans/phase3-dev/phase3-plan.md §4.1; task P3-T2; data table
// docs/plans/phase3-dev/phase3-hooks.md §1 移植组).
//
// WHY THIS FILE EXISTS (plan §4.1). The hook knowledge — which upstream module
// is ported, which files carry its semantics, which DSH event it lands on,
// which listener pattern (§4.2 A–F) it is, what effect it produces, which e2e
// scenario proves it, whether it is done yet — is declared ONCE here. Before
// this file every consumer would restate a slice of it: the T3 registration
// loop needs the id+event pairs, the T3 boot marker needs the ids, the T19
// static gate compares the manifest against the real `src/hooks/*.ts` file
// set, T20's coverage-list consistency test compares it against
// phase3-hooks.md §1, and the e2e suite reads the scenario names. This is the
// roster.ts precedent (patches/omo-dsh/omo-agents/src/roster.ts): one authored
// table, every consumer derives.
//
// DATA PROVENANCE — P3-T1 MEASURED, NOT PLANNED. Every `upstreamFiles` and
// `upstreamTestFiles` row below was produced by P3-T1's read-only survey of the
// frozen baseline tag, with the same command family recorded in the task
// book:
//
//   git -C <omo> ls-tree -r --name-only v4.19.4 \
//     packages/omo-opencode/src/hooks/<module>/        # directory modules
//   git -C <omo> ls-tree -r --name-only v4.19.4 \
//     packages/omo-opencode/src/hooks/<module>.ts      # single-file modules
//
// P4-T12 追加的一条口径：某个 hook 的**配置定义**可以住在 `hooks/<module>/`
// 之外，被该 hook 共同 import。此类文件登记在 `upstreamFiles` 里（本表目前
// 唯一一条 = `config/schema/keyword-detector.ts`），因为它承载被移植的类型与
// 字段；纯 `*.test.ts` 与 `AGENTS.md` 仍然两列都不进（N-03）。
//
// (baseline anchor commit b072d279110bdda2c6ac2525d0d24dc54d16148a; PRE-1).
// `*.test.ts` files go to `upstreamTestFiles` — they are the R-3 unit-test
// seeds — and `AGENTS.md` is excluded from both lists (N-03: that file
// disagrees with the code in several places). Among the port group's 15 rows (16 between P6-T6 and the T8-B1 retirement of H-23)
// (16 'ported' + 0 'pending' since P6-T7 flipped the last open row — the authority paragraph on MANIFEST_ROWS' count
// lineage), TWO upstream directories ship an `AGENTS.md` — H-03's
// `todo-continuation-enforcer/` (34 ls-tree entries = 17 实现 + 16 测试 +
// 1 AGENTS.md, so its "33 文件" count already excludes the doc) AND H-33's
// `keyword-detector/` (its own row below counts it: 目录 24 = 16 实现 + 7 测试
// + 1 `AGENTS.md`, N-03 excluded from both columns). This paragraph used to
// claim "exactly ONE" and named only H-03 (ARBITRATION-r2 B-R2-MINOR-4: the
// arbitrator re-ran `git ls-tree b072d279… -- …/hooks/keyword-detector/` and
// the blob be615cf5 is there; the contradiction was visible inside THIS file all
// along — H-33's row has counted that AGENTS.md since P4-T12). Both are
// excluded per N-03, exactly as this file's self-account already says (the H-33
// row's own arithmetic — cited BY ITS TEXT (`upstreamFiles 17 + upstreamTestFiles 7
// = 24 = 25 − 1 AGENTS.md`, and the 展开 line `上游**目录** = 24 条目 = 16 实现 +
// 7 测试 + 1 个 `AGENTS.md`）rather than by line number, because a self-anchor in a
// file that this very round keeps lengthening goes stale the moment it is written —
// two of them did, twice, and that is the failure this round's meta-discipline exists
// to kill),
// so no row COUNT moves; what moves is the factual claim about how many
// directories carry one.
// Reproduce the audit with
//   git -C <omo> ls-tree -r --name-only v4.19.4 packages/omo-opencode/src/hooks/ \
//     | grep -E 'hooks/[^/]+/AGENTS\.md$'
// → 12 hits repo-wide; inside the port group TWO of them, H-03 and H-33.
//
// H-01 REMOVED (P3-T5 / WP-2 开工仲裁, plan revision 2026-09-19). The
// `write-existing-file-guard/` row (H-01, formerly the first P0 row and the
// reason P3-T4 existed) is NOT in this roster: `dsh-fs-observation-policy` is
// mounted in the base composition (dsh-base:257-258) and already implements
// "refuse to overwrite an unread file" plus version CAS staleness detection
// (`FS_STALE_VERSION`, which OMO has no equivalent of — strictly stronger).
// OMO's residue (one-shot tickets, `.omo` exemption, overwrite stripping) has
// no port value. The port group was therefore 14 at that revision (16 as of
// P6-T6 — see the lineage on MANIFEST_ROWS), not 15, and the plan's B-mode
// pilot moved to T16.
//
// ONE-WAY SYNC DISCIPLINE. phase3-hooks.md §1 is the human-readable coverage
// baseline and this file is the machine-readable one; they carry the SAME
// facts. The 14 Phase-3 rows (15 rows now: all 'ported'; H-23 left the roster at T8-B1) are 1:1
// with the coverage baseline's H-02…H-32 port group
// (each row's comment names its baseline line), and the consistency test
// (P3-T20, phase3-plan.md §4.7 L1(③)) asserts the two agree. When a port
// lands, the EDIT ORDER IS: phase3-hooks.md (the doc is the auditable record)
// → this manifest (status/e2eScenario) → the listener code. Never the reverse:
// a manifest edited alone would make the doc-derived gate pass over a doc that
// no longer matches reality, which is exactly the roster drift the plan §4.1
// single-source rule exists to prevent.
//
// MODE/EVENT SEMANTICS. `mode` is the plan §4.2 A–F listener pattern and
// `event` is the DSH registration surface. They are one authored pair, not two
// independent facts: A → agent/pre-step, B → tools/pre-execute, C/D →
// tools/post-execute, E → agent/turn-stopping, F → session/event or
// agent/status — and, since P6-T6's ast-grep-sg-provision row, F also covers
// the seventh event `session/created` (a session lifecycle observer with an
// async provisioning side effect). A row's `event` is its PRIMARY decision
// surface, NOT its
// complete one: the B+D rows (H-24/H-26) additionally own a `tools/post-execute`
// half, H-21 `directory-readme-injector` owns `session/event` + `session/disposed`
// as well, H-22 `agent-usage-reminder` owns `session/disposed`, H-10
// `session-notification` also observes `agent/status`, and H-11
// `background-notification` additionally subscribes to the `ctx.jobs` service
// (which is not one of the six manifest events at all). Consuming code must
// therefore read `summary` (and the implementation) when it needs the full
// surface set — this field pair is a label, never a complete event map (see
// hooksByEvent's note). Registered as a correction at P3-T16: the original T2
// wording called the B+D rows "the one place a row covers TWO surfaces", which
// was already false when H-21/H-22 landed at P3-T15.
//
// TEMPLATE-LITERAL TYPES ARE LOAD-BEARING, NOT DECORATION. `HookMode` /
// `HookEvent` are derived from the runtime arrays below with
// `(typeof X)[number]`, the same "data first, type derived" trick as
// roster.ts's `AgentId`. A literal that is not in the array — a typo'd event,
// an accidental mode 'G' — becomes a compile error in this file's rows, before
// any runtime assertion is reached; the runtime sets remain the single list
// validateManifest checks (which is why the NEGATIVE tests mutate a widened
// structural shape instead of these narrowed rows — see the header of
// tests/omo-hooks/manifest.test.ts).
//
// NO SEPARATE TYPES MODULE. The row interface needs `HookEvent`/`HookMode`,
// which are derived from the arrays in THIS file, while the arrays' `satisfies`
// clause needs the interface — mutually referential. Declaring the interface
// after the arrays keeps that a single-file, single-pass dependency; a separate
// `manifest-types.ts` would either re-spell the unions (two lists that can
// drift) or create an import cycle.

/**
 * The six-event DSH face of Phase 3 (plan §4.2 event column, P3-T1 verified),
 * PLUS the seventh row of Phase 6: `session/created` — the native session
 * creation announcement the S-16 provisioning row registers on (P6-T6; seam
 * evidence in hooks/ast-grep-sg-provision.ts's header: emitted exactly once per
 * session at publication, early, async-safe — dsh-session/lib/index.js:1775,
 * :1789-1798; api-catalog dsh-tool-cordis/lib/types/api-catalog.js:4116-4120).
 * The vocabulary grows by rows, never silently: boot-markers.ts SUMMARY_EVENT_FIELDS
 * carries the matching summary field, registration.test.ts ③ pins the full list,
 * and validateManifest below keeps rejecting anything outside it.
 */
export const MANIFEST_EVENTS = [
  'agent/pre-step',
  'tools/pre-execute',
  'tools/post-execute',
  'agent/turn-stopping',
  'session/event',
  'agent/status',
  'session/created',
] as const

/** The plan §4.2 A–F listener patterns. */
export const MANIFEST_MODES = ['A', 'B', 'C', 'D', 'E', 'F'] as const

/** Every `event` a manifest row may declare. */
export type HookEvent = (typeof MANIFEST_EVENTS)[number]

/** Every `mode` a manifest row may declare. */
export type HookMode = (typeof MANIFEST_MODES)[number]

/**
 * The set form of MANIFEST_EVENTS, exported because the object form is what
 * `validateManifest` needs and re-deriving it at every call site would let two
 * spellings of "the legal events" drift apart (P2-T17 sentinel-list precedent).
 */
export const manifestEventSet: ReadonlySet<string> = new Set<string>(MANIFEST_EVENTS)

/** The set form of MANIFEST_MODES (see manifestEventSet). */
export const manifestModeSet: ReadonlySet<string> = new Set<string>(MANIFEST_MODES)

/**
 * `status` is an open string on purpose. Rows started flipping at P3-T7: H-02
 * (`bash-file-read-guard`) is now 'ported' because listener + unit test + e2e
 * have ALL landed (its e2e scenario is `bash-read-guard-warned`); after P3-T14
 * (the D-mode trio H-14/H-15/H-16), P3-T15 (the 批 B trio H-21/H-22/H-23),
 * P3-T16 (the B-mode pair H-24/H-26) and P3-T17 (H-32 `ulw-execute`) **ALL 14
 * Phase-3 rows read 'ported'** — that roster was complete (H-03/H-10/H-11 flipped at the
 * same time as their listeners, see their rows). The edit order is doc-first —
 * phase3-hooks.md reads ✅ 已移植 for a row before this row moves — with docs/
 * out of scope for the port tasks. A closed union could not spell the coverage
 * list's vocabulary: phase3-plan.md §4.8 words a flipped row as 已移植（场景 xxx）,
 * so the coverage-list status embeds the row's e2e scenario name. The T20
 * consistency test pins the actual vocabulary against the coverage list instead.
 */
export type HookManifestStatus = string

/**
 * One row of the port roster (plan §4.1). Field-by-field reasoning lives in
 * this file's header and in each row's comment; the interface is exported so
 * the row table and the test fixtures share ONE shape.
 */
export interface HookManifestEntry {
  /** kebab-case listener module id == `src/hooks/<id>.ts` basename (the v5 naming anchor where it applies). */
  readonly id: string
  /** Upstream tag-relative source files carrying this hook's semantics (no tests, no AGENTS.md). */
  readonly upstreamFiles: readonly string[]
  /** Upstream tag-relative test files — the R-3 unit-test seeds; [] when upstream has none. */
  readonly upstreamTestFiles: readonly string[]
  /** The DSH event the listener registers on (primary decision surface for B+D rows). */
  readonly event: HookEvent
  /** The plan §4.2 A–F listener pattern. */
  readonly mode: HookMode
  /** One-sentence effect summary (phase3-hooks.md §1 语义摘要 column). */
  readonly summary: string
  /** The planned mock-LLM e2e scenario name (phase3-plan.md §4.7 门 3 row). */
  readonly e2eScenario: string
  /** Port state; 'pending' until the listener+unit test+e2e land. */
  readonly status: HookManifestStatus
}

/**
 * The port count (phase3-hooks.md §5 移植组 = 14 — the P3-T1 "15" minus H-01,
 * which the WP-2 arbitration moved to DSH-native skip; plus **P4-T12's H-33
 * `keyword-detector`**, the first Phase 4 row = 15; plus **P6-T6's
 * `ast-grep-sg-provision`** (H-37 预分号在册、代码不写号——the manifest speaks
 * semantic ids, the H number lives in the arbitration record), the first Phase 6
 * row = 16). Named and exported so the
 * expectation is stated ONCE and `validateManifest` can reject a dropped or
 * duplicated row without a magic number in the middle of the checks — the
 * "N rows really exist" guard is this constant (check 5) plus the uniqueness
 * check.
 *
 * ⚠️ **P4-T12 加行的同步网（漏一处即 boot 红或门红）**：本常量 14→15、
 * tests/omo-hooks/manifest.test.ts 的三处硬编码、tests/omo-hooks/
 * registration.test.ts 的 `EXPECTED_SUMMARY_LINE`（pre-step 计数 1→2）、
 * registration.test.ts 的 onCalls / registered 断言各加一行、门 6 的 c13 自动
 * 跟随、c14 的基线扩为两文档并集且 manifest 侧按 `status === 'ported'` 过滤。
 * ⚠️ **P6-T6 加行的同一张网（15→16 + 事件表扩一员）**：本常量、
 * MANIFEST_EVENTS（+'session/created'）、boot-markers.ts SUMMARY_EVENT_FIELDS
 * （+'session-created' 字段）、manifest.test.ts 的 id 列表 / 计数 / 事件表、
 * registration.test.ts 的 EXPECTED_SUMMARY_LINE / ③ 事件表 / ⑦ 计数文案 /
 * apply() 的 registered 行与 onCalls、manifest-coverage-consistency.test.ts 的
 * pending 侧钉（pendingIds 从此不再为空——翻转锚点在 phase6-mcp-editing.md，
 * c14 并集按 FORKS.md §0-1 不扩，翻转时由文档侧同行）、THIRD_PARTY_NOTICES 的
 * c21 计数行与排除注记、门 6 新增 c29（src/ast-grep/ 供给层）。
 * concerto-mode-probe.sh **不在网内**——它 readdir src/hooks 派生全部计数与
 * registered 行（:493-527），派生自动跟随，手写数字反而是事故（R-11 在册）。
 */
export const EXPECTED_HOOK_COUNT = 14

// P6.5-T6-B3 (gate-6 fix round), CLOSED by the T6 micro-fix round — what this 16
// deliberately does NOT count, and why it cannot: `src/child-identity.ts` is the
// shared child-identity data layer
// consumed by `prometheus-md-only`, `ulw-execute` and `keyword-detector`. It registers
// no event, so it takes NO row here (validateManifest demands a non-empty
// `upstreamFiles` and a registration `event` on every row — this module has neither,
// and inventing either to satisfy a file-set census would be a false statement in the
// machine-readable roster). The precedent for a non-listener is placement, not a row:
// `src/dsh-runtime-shape.ts` lives at `src/` root and its header says the c12
// signature-header contract is "a rule about PORTED listeners, and this is not one";
// `src/services/stop-continuation-guard.ts` is recorded in THIRD_PARTY_NOTICES.md as
// 「无 manifest 条目 … 不入 c13 文件集核对」. `child-identity.ts` had been landed INSIDE
// `src/hooks/`, which is why c13's backward arm reported it as `extra` and gate 6 sat
// at 38/39; the T6 micro-fix round performed the terminal fix named by
// `.omo/evidence/p65t6/b3/gate-fix.md` §5 — relocation to `src/child-identity.ts`
// (this file's own directory, outside the arms of c12/c13/c21) + the 5 consumer
// specifiers + the test specifiers + the `strip-only.test.ts` census line. The only
// remaining leg of that fix — the NOTICES row and the two c21 count anchors returning
// to `16 / 27` — is OUTSIDE this round's write allowlist (THIRD_PARTY_NOTICES.md is
// not in it) and is handed to the main thread's same commit. No count in THIS file
// moves: the 16 ids never included it.

/**
 * The 15-row port roster, in ROADMAP priority order (P0 文件护栏 → P1 todo/goal
 * 执行器 → P3 会话通知 → P4 其余 → P5 ulw-execute → **P4 keyword-detector** →
 * **P6 ast-grep-sg-provision**) — the same order as
 * phase3-hooks.md §1, so the T3 boot-marker log is deterministic and the
 * coverage-list diff is a line-by-line read.
 *
 * 15, and the count has a history worth keeping (A-MINOR-T6-1: this line said
 * "15-row" while EXPECTED_HOOK_COUNT above said 16 — a stale hand-count, the same
 * failure NOTICES' counts had): 14 through Phase 3 → 15 at P4-T12
 * (`keyword-detector`) → 16 at P6-T6 (`ast-grep-sg-provision`, opened as
 * 'pending' with its e2e scenario promised to P6-T7) → **back to 15 at T8-B1**,
 * where `task-resume-info` (H-23) was RETIRED: the row, the listener file, the
 * unit suite, the `task-resume-info-appended` e2e scenario and the §1 status cell
 * all moved in ONE commit (Q-7 §d; the coverage baseline keeps H-23 as a
 * non-ported row so the audit trail survives, and c13's two-way file↔id arm is
 * what forces the file to leave with the row — a stub would be an `extra`) →
 * **down to 14 at T12b-F7**, where `empty-task-response-detector` (H-07) was
 * RETIRED on the SAME precedent (ARB-4 R2-三.2a/C4.1 VALID): rc.2's
 * `dsh-tool-subagent` activation receipt is `{kind:'activation', name}` rendered
 * `started subagent <name>` — non-empty by construction — and the detector's own
 * ACTIVATION ARM skipped exactly that frame, so NO triggerable positive existed on
 * the ONE runtime this repo ships. The row, the listener file, the unit suite and
 * the `empty-task-response-corrected` e2e scenario moved out in ONE commit; the
 * upstream-side fact of H-07 stays in the coverage baseline and in the F7 evidence
 * ledger (.omo/evidence/p65t12b/f7/) as the recorded upstream-behaviour
 * difference — a retired behaviour must never become a silently vanished row. The
 * phase3-hooks.md §1 H-07 status cell is ledger prose the MAIN thread owns
 * (docs/plans/* is outside F7's write set). All 14 remaining rows are 'ported'.
 * **This paragraph is the authority**: every other count comment in this file
 * (header line 1, the AGENTS.md audit, the H-01 removal note, the one-way-sync
 * note, the status note, validateManifest's step 5) belongs to the same lineage
 * and reads against it — a stale one there is a bug of the same class, not a
 * second opinion (ARBITRATION-r2 B-R2-MINOR-4).
 *
 * WIDENED, NOT `as const`, ON PURPOSE. roster.ts exports the narrowed literal
 * tuple because its consumers branch on optional keys; here every row declares
 * every field, and the consumer that matters (validateManifest) MUST accept
 * malformed rows to reject them — a literal-typed array would make the
 * "empty id" / "illegal mode" negative tests unwritable. The shape is still
 * checked at authoring time by the satisfies clause, and the ids are still
 * literal-typed where they are read (`HOOK_IDS` below).
 */
const MANIFEST_ROWS = [
  // H-02 — phase3-hooks.md §1 P0 行（单文件模块）。这是剔除 H-01 后的首行
  // （H-01/`write-existing-file-guard` 经 WP-2 仲裁改判 DSH 原生跳过，见本文件
  // 头部 "H-01 REMOVED" 段）。
  // ⚠️ 上游语义是**劝导非阻断**（`output.message = WARNING_MESSAGE`），而
  // DSH 的 pre-execute 无 advisory 形态（P3-T1 更正，计划书 §4.2 模式 C 行），
  // 故 event 落 tools/post-execute、以 accept+additionalContexts 把 warning
  // 送进下一请求——命令照常执行，这正是上游"不阻断"语义的等价落地。
  {
    id: 'bash-file-read-guard',
    upstreamFiles: ['packages/omo-opencode/src/hooks/bash-file-read-guard.ts'],
    upstreamTestFiles: [],
    event: 'tools/post-execute',
    mode: 'C',
    summary:
      '简单 cat/head/tail 读文件 → 劝导改用 read 工具；命令照执行，warning 经 additionalContexts 进下一请求',
    e2eScenario: 'bash-read-guard-warned',
    // P3-T7: flipped 'pending' → 'ported' on the WP-2 仲裁 ruling that the T6
    // e2e (scenario `bash-read-guard-warned`, landing in tests/e2e/drive.mjs)
    // passed — listener + unit test + e2e have all landed, which is the row-flip
    // condition the status-type comment states. The human-readable half is
    // already AHEAD of this row (phase3-hooks.md §1 H-02 reads ✅ 已移植（场景
    // bash-read-guard-warned，P3-T5 listener + P3-T6 e2e，commit 3e6903d+）), so
    // the doc → manifest edit order holds.
    status: 'ported',
  },
  // H-03 — phase3-hooks.md §1 P1 行。上游 33 文件 = 17 实现 + 16 测试（另
  // AGENTS.md 不计）。模式 E 是 P3-T1 更正后的口径：turn-stopping listener 的
  // **返回值被 driver 丢弃**，续行 = `agent.steer(createUserMessage(...))`
  // 写入 inbox 的副作用（dsh-hooks-claude-code 先例
  // lib/index.js:292-307），不是投票。
  // U-4 实测（P3-T7）：DSH **无 ctx.todo 服务**——`dsh-tool-todo` 是「工具 +
  // session projection」，原生读面 = `ctx.sessionProjections.stateOf(session,
  // 'todos')`（dsh-tool-todo/lib/types/index.d.ts:26-31；返回 TodoItem[] | null
  // | undefined）。R-8 实测（P3-T7）：`dsh-goal-round-driver` 只在「active 且
  // armed 的 goal」存在时续行，触发面是 agent/status(idle)+goal/changed+pre-step
  // 围栏（**不监听 turn-stopping**），且以**开新回合**续行——与「todo 未清 →
  // 同一回合 steer」互补不重叠；本 hook 在有活跃 armed goal 时让位（可选
  // ctx.get('goals')，缺席不报错）。
  {
    id: 'todo-continuation-enforcer',
    upstreamFiles: [
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/abort-detection.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/compaction-guard.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/constants.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/continuation-injection.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/countdown.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/handler.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/idle-event.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/index.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/message-directory.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/non-idle-events.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/pending-question-detection.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/resolve-message-info.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/session-state.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/stagnation-detection.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/todo.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/token-limit-detection.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/types.ts',
    ],
    upstreamTestFiles: [
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/compaction-guard.regression.test.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/continuation-injection-agent-name.test.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/continuation-injection-agent-resolution.test.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/continuation-injection.test.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/dispose.test.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/handler.test.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/idle-event.test.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/non-idle-events.test.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/opencode-overload-continuation.test.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/parent-wake-race.test.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/pending-question-detection.test.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/resolve-message-info.test.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/session-state.regression.test.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/session-state.test.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/stagnation-detection.test.ts',
      'packages/omo-opencode/src/hooks/todo-continuation-enforcer/todo-continuation-enforcer.test.ts',
    ],
    event: 'agent/turn-stopping',
    mode: 'E',
    summary:
      'todo 未清且回合将停 → agent.steer 注入续行上下文（副作用非投票），todo 状态源 = ctx.todo；R-8：与 dsh-goal-round-driver 的关系实施期记录',
    e2eScenario: 'todo-continuation-enforced',
    // P3-T17: flipped 'pending' → 'ported'. The listener landed at P3-T7 and its
    // e2e scenario (`todo-continuation-enforced`) at P3-T9; P3-T9's task book
    // named the scenario but not the row flip, so the flip was recorded as an
    // open item in the P3-T9/T14 reports. Closing it here so the roster carries
    // no row whose status disagrees with a landed listener (the P3-T20
    // consistency test's premise).
    status: 'ported',
  },
  // H-07 `empty-task-response-detector` — RETIRED at T12b-F7 (the row left the
  // roster in the SAME commit as src/hooks/empty-task-response-detector.ts, its
  // unit suite and the `empty-task-response-corrected` e2e scenario — the exact
  // task-resume-info shape above). 裁决理由（ARB-4 R2-三.2a/C4.1，VALID）：rc.2 的
  // `dsh-tool-subagent` 回执恒为 `{kind:'activation', name}` 并渲染 `started
  // subagent <name>`（dsh-tool-subagent/src/index.ts:261-270/:326-334），非空由
  // 构造保证；本仓 listener 的 ACTIVATION ARM（原 :288-307）又对该帧显式跳过——
  // 唯一运行时无可触发正例 ⇒ 沿 task-resume-info 先例退役，文件删除而非留死码。
  // G-B2 缺口台账：本行曾断言的 correction 行为在 rc.2 上游缺失（空回执面已被
  // name-ified 启动回执取代），场景退役后该行为失去被测对象——上游行为差异已记录
  // （本节 + p65t12b/f7/INDEX.md + p65t8/b1 的 activation lane），未来若要处理空
  // parent notice 须另立真实通知面需求与正例，不得用 fabricated activation frame
  // 冒充。委派工具名集合的手抄转由 json-error-recovery.ts 承接（唯一生产消费者，
  // 漂移守测同址迁移）；上游 OMO 侧仍是 ported 事实，记在覆盖基线，不是静默删除。
  // H-10 — phase3-hooks.md §1 P3 行。这是**文件族**而非目录模块：上游把这 16 个
  // 实现文件平铺在 hooks/ 顶层（ls-tree 实测 21 文件 = 16 实现 + 5 测试），故
  // upstreamFiles 用 `session-notification*.ts` 前缀枚举，而非某个目录。
  // 基线 N-04 的 helper `session-todo-status.ts` 语义并入本模块实施，但它不是
  // session-notification 前缀文件，故不在本行文件表内（记账见覆盖清单 §3）。
  // 后端口径（草案更正 C-3/C-12）：上游 = darwin / linux(notify-send) / win32
  // 三个后端，无 log 后端；Linux 为 CI 可验载体，Windows 不移植（D9）。
  {
    id: 'session-notification',
    upstreamFiles: [
      'packages/omo-opencode/src/hooks/session-notification-content.ts',
      'packages/omo-opencode/src/hooks/session-notification-event-properties.ts',
      'packages/omo-opencode/src/hooks/session-notification-formatting.ts',
      'packages/omo-opencode/src/hooks/session-notification-init.ts',
      'packages/omo-opencode/src/hooks/session-notification-linux.ts',
      'packages/omo-opencode/src/hooks/session-notification-log.ts',
      'packages/omo-opencode/src/hooks/session-notification-macos.ts',
      'packages/omo-opencode/src/hooks/session-notification-platform.ts',
      'packages/omo-opencode/src/hooks/session-notification-runner.ts',
      'packages/omo-opencode/src/hooks/session-notification-scheduler.ts',
      'packages/omo-opencode/src/hooks/session-notification-send.ts',
      'packages/omo-opencode/src/hooks/session-notification-sender.ts',
      'packages/omo-opencode/src/hooks/session-notification-sound.ts',
      'packages/omo-opencode/src/hooks/session-notification-utils.ts',
      'packages/omo-opencode/src/hooks/session-notification-windows.ts',
      'packages/omo-opencode/src/hooks/session-notification.ts',
    ],
    upstreamTestFiles: [
      'packages/omo-opencode/src/hooks/session-notification-content.test.ts',
      'packages/omo-opencode/src/hooks/session-notification-desktop-sidecar.test.ts',
      'packages/omo-opencode/src/hooks/session-notification-input-needed.test.ts',
      'packages/omo-opencode/src/hooks/session-notification-sender.test.ts',
      'packages/omo-opencode/src/hooks/session-notification.test.ts',
    ],
    // 主事件面 = session/event（turn/end + reason.kind 判完成/错误）；idle 侧
    // 走 agent/status(status==='idle')。一行只能记一个 event，故记主面，idle
    // 面在 summary 里点名（同 B+D 行的记录纪律）。
    event: 'session/event',
    mode: 'F',
    summary:
      '会话完成/错误的用户通知（turn/end + reason.kind；无 session.idle/session.error 类型——idle = agent/status）；后端 Linux notify-send（CI）/ macOS（L4），Windows 不移植',
    e2eScenario: 'session-notification-log',
    // P3-T17: flipped 'pending' → 'ported'. Listener + unit test + the
    // `session-notification-log` scenario all landed at P3-T12; the flip was an
    // open bookkeeping item recorded in that report (see H-03 above for why
    // P3-T17 closes these).
    status: 'ported',
  },
  // H-11 — phase3-hooks.md §1 P3 行。前置（U-8 之外的实施期项）：ctx.jobs 事件面
  // 核实（计划书 §6 开放问题，T12）；等价面未定型时按 DoD-d 记录降级。
  {
    id: 'background-notification',
    upstreamFiles: [
      'packages/omo-opencode/src/hooks/background-notification/hook.ts',
      'packages/omo-opencode/src/hooks/background-notification/index.ts',
      'packages/omo-opencode/src/hooks/background-notification/types.ts',
    ],
    upstreamTestFiles: [
      'packages/omo-opencode/src/hooks/background-notification/hook.test.ts',
    ],
    event: 'session/event',
    mode: 'F',
    summary:
      '后台任务完成通知；前置：ctx.jobs 事件面核实（T12），无对应面则按 DoD-d 记降级',
    e2eScenario: 'background-notification-log',
    // P3-T17: flipped 'pending' → 'ported'. Listener + unit test + the
    // `background-notification-log` scenario landed at P3-T12 (the P3-T13 fix
    // landed the `ctx.inject(['jobs'], …)` deferred acquisition); the flip was
    // an open bookkeeping item recorded in the T12/T13 reports.
    status: 'ported',
  },
  // H-14 — phase3-hooks.md §1 P4 行（批 A 首项：58 行零状态）。前置（T14 实施期
  // 逐字核实，**已闭合**）：DSH edit 工具错误文案 = `old_string and new_string
  // must differ`（dsh-tool-fs:713）/ `old_string was not found in "<path>"`
  // （dsh-fs-local:685）/ `old_string matched <N> times in "<path>"; provide a
  // more specific old_string or set replace_all to true`（dsh-fs-local:686）/
  // `old_string must be a non-empty string`（dsh-tool-fs:712 与 dsh-fs-local:682）。
  // 上游三条串（oldString 词汇）在 DSH 结果里**永不出现**，故错误串表按 DSH 实际
  // 文案重建（上游三条保留为审计参照 UPSTREAM_EDIT_ERROR_PATTERNS）；差异与
  // DSH-only 第 4 条的来由记在 listener 头部 前置①。
  {
    id: 'edit-error-recovery',
    upstreamFiles: [
      'packages/omo-opencode/src/hooks/edit-error-recovery/hook.ts',
      'packages/omo-opencode/src/hooks/edit-error-recovery/index.ts',
    ],
    upstreamTestFiles: ['packages/omo-opencode/src/hooks/edit-error-recovery/index.test.ts'],
    event: 'tools/post-execute',
    mode: 'D',
    summary:
      'edit 输出命中错误串表 → 尾部追加回读提醒（58 行零状态）；前置 T14：DSH 文案逐字核实通过，错误串表按 DSH 文案重建',
    e2eScenario: 'edit-error-recovery-reminder',
    // P3-T14: flipped 'pending' → 'ported' (listener + unit test + the
    // `edit-error-recovery-reminder` scenario all landed).
    status: 'ported',
  },
  // H-15 — phase3-hooks.md §1 P4 行（批 A）。含幂等哨兵 + 19 项排除表。
  // 前置（T14 实施期，**已闭合，结论双半**）：① 上游 8 条正则**全部不命中**
  // DSH 自身参数解析失败文案（DSH 的失败文本是 `invalid arguments: "arguments"
  // must be an object`，dsh-agent-loop:541-547 保留非法 JSON 原文 + dsh-tools:449
  // /:812-818 根值类型违例（NIT P3-T15：:449 是 `case "object"` 的非对象分支，
  // :423 是 lossless-object 分支，两者不同串）；全文无 "json" 字样），故 live 表 = 上游 8 条（逐字
  // 保留，provider/MCP 原文仍可能出现）+ 3 条 DSH 原生签名；② 19 项排除表按 DSH
  // 工具名空间重建：13 项映射、6 项无对应剔除（映射表与依据记在 listener 头部）。
  {
    id: 'json-error-recovery',
    upstreamFiles: [
      'packages/omo-opencode/src/hooks/json-error-recovery/hook.ts',
      'packages/omo-opencode/src/hooks/json-error-recovery/index.ts',
    ],
    upstreamTestFiles: ['packages/omo-opencode/src/hooks/json-error-recovery/index.test.ts'],
    event: 'tools/post-execute',
    mode: 'D',
    summary:
      '非排除工具输出命中 JSON 错误正则 → 追加提醒（含幂等哨兵 + 19 项排除表）；前置 T14：上游 8 条不命中 DSH 文案，追加 3 条 DSH 原生签名；排除表按 DSH 工具名映射（13 映射 / 6 剔除）',
    e2eScenario: 'json-error-recovery-reminder',
    // P3-T14: flipped 'pending' → 'ported' (listener + unit test + the
    // `json-error-recovery-reminder` scenario all landed).
    status: 'ported',
  },
  // H-16 — phase3-hooks.md §1 P4 行（批 A 末项）。单文件模块，但 hooks/ 顶层
  // 有 1 实现 + 1 测试且测试与实现同行：`tool-output-truncator.ts` +
  // `tool-output-truncator.test.ts`（后者即本行 upstreamTestFiles）。
  // ⚠️ 记账更正（P3-T2 实测）。可重跑证据（<omo> = 上游只读检出，PRE-5）：
  //   git -C <omo> ls-tree -r --name-only v4.19.4 \
  //     packages/omo-opencode/src/hooks/ | grep tool-output-truncator
  //     # → 恰 2 条：tool-output-truncator.ts + tool-output-truncator.test.ts
  //   git -C <omo> show v4.19.4:packages/omo-opencode/src/hooks/tool-output-truncator.ts
  //     # → 唯一 value import = `../shared/dynamic-truncator`
  //   git -C <omo> grep -n 'from "\./' v4.19.4 -- \
  //     packages/omo-opencode/src/shared/dynamic-truncator.ts \
  //     packages/omo-opencode/src/shared/dynamic-truncator-types.ts \
  //     packages/omo-opencode/src/shared/token-limit-truncator.ts \
  //     packages/omo-opencode/src/shared/context-window-usage.ts \
  //     packages/omo-opencode/src/shared/context-limit-resolver.ts \
  //     packages/omo-opencode/src/shared/logger.ts \
  //     packages/omo-opencode/src/shared/normalize-sdk-response.ts \
  //     packages/omo-opencode/src/shared/plugin-identity.ts
  //     # → 逐边核实下面的闭包
  // 覆盖基线 H-16 行写"1 + 4 shared 支撑文件"（§N-01 同），但实测：
  // （a）hooks/ 侧只有 1 个实现文件，其测试亦在 hooks/ 顶层（故登入
  // upstreamTestFiles）；
  // （b）它 value-import 的 dynamic-truncator 一族住在
  // `packages/omo-opencode/src/shared/`，**不在 hooks/**，也不属于
  // hooks/shared/（后者 ls-tree 恰 11 文件，无 truncator）；该族在 shared/ 侧的
  // import 闭包（value + type，不含 `@oh-my-opencode/*` 外部包）共 **8 个文件**：
  //   dynamic-truncator.ts → context-limit-resolver.ts / context-window-usage.ts
  //     / dynamic-truncator-types.ts / token-limit-truncator.ts
  //   context-window-usage.ts → logger.ts / normalize-sdk-response.ts
  //   logger.ts → plugin-identity.ts（经 logger 链到达的第 8 个）
  //   （context-limit-resolver.ts 是 `@oh-my-opencode/model-core` 的纯 re-export
  //   垫片、无自有实现：去掉垫片则是 7 实现 + 1 垫片。）
  // 另有 2 个 shared/ 测试文件（dynamic-truncator.test.ts /
  // dynamic-truncator-behavior.test.ts），不计入实现闭包。全传递闭包若把
  // tool-output-truncator.ts 的 type-only `../config/schema` 子树也算上则是另一
  // 数量级（47 路径），故"支撑文件 = N"依赖口径。本表按任务书的
  // "ls-tree hooks/<模块>" 口径只记 hooks/ 侧 2 文件（1 实现 + 1 测试），
  // shared/ 侧闭包的口径与最终计数以 T14 裁定为准，与覆盖清单修订一并落地。
  // 另注（P3-T14 裁定，闭合上一段的"以 T14 裁定为准"）：本行 upstreamFiles/
  // upstreamTestFiles 维持 "ls-tree hooks/<模块>" 口径 —— 1 实现 + 1 测试；shared/
  // 侧闭包（dynamic-truncator / dynamic-truncator-types /
  // token-limit-truncator / context-window-usage + logger/normalize-sdk-response/
  // context-limit-resolver 垫片/plugin-identity）在 listener 头部逐文件记账，其中
  // context-window-usage 的 191 行 opencode RPC 层**不移植**（DSH 无对应面）。
  // 前置（T14 实施期，**已闭合，结论为正向**）：DSH **有**剩余 token 暴露面 ——
  // `contextPressure` 会话投影的 **client wire view**
  // （dsh-session-projection `snapshot`:185 / impl index.js:142-156，值经
  // viewSchema 校验；token-meter 行在钉死基础组合 dsh-base/cordis.patch.yml:317），
  // 其形状 = dsh-token-meter projection.d.ts:28-46 的
  // {pressureTokens?, projectedTokens?, contextWindow?}，剩余 =
  // contextWindow − (projectedTokens ?? pressureTokens)，session 经
  // `exec.agent.session` 取（dsh-tools types:207-208）。
  // ⚠️ P3-T14 评审 MAJOR-1（本次修订修复）：**不能**用 `stateOf`
  // （types:175 / impl index.js:127-132）——它返回 host state
  // （token-meter contextPressureStateSchema，index.js:397-407：
  // contextWindow?/pressureTokens?/surfaceTokens/sampledSurfaceTokens?/claim?，
  // **无 projectedTokens**）；projectedTokens 仅由 wire view 的 view 产出
  // （index.js:509-516，:514 = Math.max(0, pressureTokens + surfaceTokens −
  // sampledSurfaceTokens)，且 pressureTokens 与 sampledSurfaceTokens 同在时才有）。
  // 读 stateOf 会使 projectedTokens 分支生产不可达、自适应预算恒退化为
  // pressureTokens（系统性少估占用）。故 min(剩余×0.5, 工具阈值) 自适应语义**照搬**，
  // 读取面固定为 wire view、无 stateOf 回退；上游自己的 `if (!usage)` 固定阈值回退
  // 保留为投影尚未有 provider usage 时的正常分支（首条工具结果即如此），非降级替代。
  // 上游 12 项工具白名单映射到 DSH = grep / glob / web_fetch 三项（映射表记在
  // listener 头部）；truncate_all 实验开关因 DSH registrar 无 config 通道而以模块
  // 常量承载（默认 false，与上游一致），接线留待后续。
  // 实测重叠（T14 e2e，须仲裁评估）：钉死基础组合还挂 `dsh-spill-policy`
  // （maxInlineBytes: 50000，listener prepend，dsh-base/cordis.patch.yml:383-386），
  // 它对链尾输出再做一次字节上限替换——e2e 里本 listener 的截断结果（含本模块尾注
  // `[90 more lines truncated due to context window limit]`）确实durable 落地，随后被
  // spill-policy 收到 50 000 字节并附它自己的 Omitted 提示。即：>50KB 的最终字节上限
  // 归 spill-policy；本模块仍贡献 token 预算感知（自适应预算低于该字节上限时才是约束
  // 方）与统一尾注。是否记"部分 DSH 原生覆盖"属仲裁项，见 T14 报告质疑节。
  {
    id: 'tool-output-truncator',
    upstreamFiles: ['packages/omo-opencode/src/hooks/tool-output-truncator.ts'],
    upstreamTestFiles: ['packages/omo-opencode/src/hooks/tool-output-truncator.test.ts'],
    event: 'tools/post-execute',
    mode: 'D',
    summary:
      '超长工具输出按 min(剩余上下文×0.5, 工具阈值) 截断；前置 T14 正向：剩余量取 contextPressure 投影的 client wire view（sessionProjections.snapshot → values.contextPressure 的 projectedTokens ?? pressureTokens；stateOf 是 host state、无 projectedTokens，不可用），自适应语义照搬（仅投影无 provider usage 时走上游自己的固定阈值回退）',
    e2eScenario: 'tool-output-truncated',
    // P3-T14: flipped 'pending' → 'ported' (listener + unit test + the
    // `tool-output-truncated` scenario all landed). The task book's "H-16 退化
    // 路径也要标" clause is moot on this runtime — the prerequisite measured
    // POSITIVE — so the row records the adaptive path rather than a degradation.
    status: 'ported',
  },
  // H-21 — phase3-hooks.md §1 P4 行（批 B）。上游 8 文件 = 6 实现 + 2 测试。
  // 与 dsh-agent-instructions 无重叠：其候选名 = AGENTS.md/CLAUDE.md，不含
  // README（覆盖基线 H-21 已核）。
  {
    id: 'directory-readme-injector',
    upstreamFiles: [
      'packages/omo-opencode/src/hooks/directory-readme-injector/constants.ts',
      'packages/omo-opencode/src/hooks/directory-readme-injector/finder.ts',
      'packages/omo-opencode/src/hooks/directory-readme-injector/hook.ts',
      'packages/omo-opencode/src/hooks/directory-readme-injector/index.ts',
      'packages/omo-opencode/src/hooks/directory-readme-injector/injector.ts',
      'packages/omo-opencode/src/hooks/directory-readme-injector/storage.ts',
    ],
    upstreamTestFiles: [
      'packages/omo-opencode/src/hooks/directory-readme-injector/finder.catch-fallbacks.test.ts',
      'packages/omo-opencode/src/hooks/directory-readme-injector/injector.test.ts',
    ],
    event: 'tools/post-execute',
    mode: 'D',
    summary:
      '读文件后把所在目录链 README 注入工具输出（上游 tool.execute.after 追加）；与 dsh-agent-instructions 无重叠（其候选名不含 README）',
    e2eScenario: 'directory-readme-injected',
    // P3-T15: flipped 'pending' → 'ported' (listener + unit test + the
    // `directory-readme-injected` scenario all landed). 实测要点记在 listener 头部：
    // ① 边界（H-21）实证 dsh-agent-instructions/lib/index.js:17-20 候选名 =
    //    AGENTS.md/CLAUDE.md + AGENTS.local.md/CLAUDE.local.md，无 README，无重叠；
    // ② D-mode 落点取 accept + content 替换（同批 A 三模块；`+=` 的等价物），
    //    非 additionalContexts；③ 走链 root = session.header.cwd（上游
    //    `ctx.directory` 的 DSH 等价物）；④ 去重键 = README 所在**目录**（上游
    //    injector.ts:48-49 语义，按 finder.ts 逐字复核）；⑤ 截断复用姊妹模块
    //    tool-output-truncator 的算法（同一上游 shared/dynamic-truncator.ts），
    //    预算默认 50 000 token / preserveHeaderLines 3；
    //    ⑥ 生命周期 = session/disposed（上游 session.deleted）+ session/event 的成功
    //    `compaction/end`（上游 session.compacted）；⑦ 未移植：上游磁盘
    //    injected-paths 存储（重启后首读会再注入一次，记降级）；⑧ 已仲裁（P3-T15）：
    //    `compaction/prune`（preset 挂了 tool-result-pruner）是 log-only 计量事件、
    //    不带 compaction/end，若它剪掉注入文本则目录集合仍武装、同目录下次 read 不再
    //    注入，待后续某次成功 `compaction/end` 清空集合后恢复——影响有界，接受；
    //    不追加 prune 触发（详见 listener 头部 KNOWN COMPOSITION SEMANTICS 段）。
    status: 'ported',
  },
  // H-22 — phase3-hooks.md §1 P4 行（批 B）。注入文本 apply 时一次构建
  // （计划书 §4.2 纪律④）。
  {
    id: 'agent-usage-reminder',
    upstreamFiles: [
      'packages/omo-opencode/src/hooks/agent-usage-reminder/constants.ts',
      'packages/omo-opencode/src/hooks/agent-usage-reminder/hook.ts',
      'packages/omo-opencode/src/hooks/agent-usage-reminder/index.ts',
      'packages/omo-opencode/src/hooks/agent-usage-reminder/storage.ts',
      'packages/omo-opencode/src/hooks/agent-usage-reminder/types.ts',
    ],
    upstreamTestFiles: [
      'packages/omo-opencode/src/hooks/agent-usage-reminder/index.test.ts',
      'packages/omo-opencode/src/hooks/agent-usage-reminder/storage.test.ts',
    ],
    event: 'tools/post-execute',
    mode: 'D',
    summary:
      '工具结果尾部追加 agent 使用提醒（上游 output.output += REMINDER_MESSAGE）',
    e2eScenario: 'agent-usage-reminder-appended',
    // P3-T15: flipped 'pending' → 'ported'. 实测要点记在 listener 头部：
    // ① 触发条件逐字对照上游 hook.ts:80-112 的顺序（orchestrator 门 → 委派工具
    //    置 agentUsed → TARGET_TOOLS 门 → 上限/已用门 → 追加）；MAX_REMINDERS=3；
    // ② orchestrator 门按 DSH 现实改写为「该 agent scope 是否看得见任一委派工具」
    //    （tools.get(name, exec.agent)；机制已由 scripts/prove-explore-toolfilter.mjs
    //    与 tests/omo-agents/roster-toolfilter-mechanism.test.ts:233-235 实证），
    //    因为 DSH 不落 roster 座位名（子会话 agentPreset 与父相同）；未知能力时
    //    按上游 unknown-agent 语义放行；③ TARGET_TOOLS 10 项 → DSH 4 项
    //    (grep/glob/web_fetch/web_search)，AGENT_TOOLS 2 项 → DSH 委派面 12 项；
    // ④ 提醒文案 5 处改写（OMO `task(...)` 签名 → DSH 名册工具 + description/prompt），
    //    上游原文逐字保留为 UPSTREAM_REMINDER_MESSAGE 审计；⑤ 状态 = WeakMap keyed
    //    session 对象（纪律⑤），session/disposed 重置；compaction **不**重置（上游
    //    测试钉死）；磁盘半未移植（记降级）。
    status: 'ported',
  },
  // H-23 `task-resume-info` — RETIRED at T8-B1 (the row left the roster in the
  // SAME commit as src/hooks/task-resume-info.ts, its unit suite, its e2e scenario
  // and phase3-hooks.md §1's H-23 status cell). 裁决理由（Q-7 §d + R2-M-3 登记）：
  // rc.2 上 parent 侧续聊指引已被**两处原生覆盖**——委派工具 description
  // （`Use \`send_message\` to steer it … or continue its conversation after it
  // finishes.`，dsh-tool-subagent/lib/index.js:208-216 逐字）与自动投递完成通知
  // （`… unless you send it more.`，Q-7 §a.1 live 实测恰 1 条 name 化）——本 hook
  // 只剩第三条**且参数名在 rc.2 已失效**（本模块产 `send_message(agent_id=…)`，
  // rc.2 以 name 指子）。零增益 + 错 API ⇒ 退役；上游 OMO 侧仍是 ported 事实，
  // 记在覆盖基线的第 4 格与 p65t8/b1 证据里，不是静默删除。
  // H-24 — phase3-hooks.md §1 P4 行（批 C）。**B + D 组合行**：event/mode 记主
  // 决策面（B 落 tools/pre-execute，deny reason 携带最终 URL 指引），D 段
  // （结果改写）在 summary 点名——两段共享 pre/post 配对，用 exec 对象（原生携带
  // callId/token）承载的 WeakMap 关联（计划书 §4.2 纪律⑤，不建裸 Map）。
  // P3-T16 实测要点（记在 listener 头部）：
  // ① **B 模式打样**：上游 before 半用 `fetch(redirect:'manual')` 真预解析后
  //    `replaceToolArgs` 改写 URL；DSH pre-execute **禁参数改写**（types:414-418
  //    "Input rewriting is excluded because arguments are already logged and
  //    presented" + 参数深冻结），故降级为「deny + reason 携带最终 URL」（P3-T1 §8
  //    建议形态，覆盖基线 H-24 记录在案）；deny 经 dsh-tools:3127-3140 物化为
  //    `Error: <reason>` 的 isError 结果。
  // ② 工具名实测 = `web_fetch`（dsh-tool-web/lib/index.js:737 defineTool），上游
  //    `webfetch` 作为第二匹配名保留。
  // ③ 预解析语义逐字照搬 redirect-resolution.ts（状态集 301/302/303/307/308、
  //    MAX=10、相对 Location 解析、超限 → exceeded）；`exec.signal` 与
  //    AbortSignal.timeout 合并，响应体每跳 best-effort cancel。
  // ④ D 段：上游 after 半的两条规则 → 本调用被自己 deny 的走配对跳过（那已是最终
  //    文案），其余 `isError` 且命中（上游 2 条 + DSH 原生 2 条实测）重定向封锁文案
  //    的结果改写为同一规范化文案；DSH 侧上限从错误串里**实测**（`exceeded the
  //    maximum of N redirects`）而非硬编码。
  // ⑤ R-8 原生覆盖面已实测并登记：DSH 原生**跟随同源重定向**（默认 5 跳，返回
  //    value.url），跨源封锁/超限封锁的文案清晰但**从不给出最终 URL**——后者正是
  //    本移植的残余价值。**SSRF 处置（PR #9 评审 F1）**：早前登记的「预解析请求
  //    绕过 DSH public-address 策略 = upstream parity」已被独立评审推翻并修复——
  //    每一跳请求前先做 `resolvePublicAddresses` 镜像校验（DNS → 逐个地址判定非公网
  //    → 终止链路）+ 原生同源约束；非公网目标绝不预解析。**F2（ARB-4 C1）退役本段
  //    的 fail open**：门裁定的拒绝（非公网目标/跨源跳/非法 URL）转为 pre-execute
  //    具名 DENY（reason 点名被拒 URL + 非公网事实），先于原生 dispatch——构造上
  //    零原生 dispatch、零请求；仍 fail open 的只剩 post-gate 传输噪声臂。原生
  //    二次解析（public→private rebinding）残面登记于 guard header RESIDUALS (ii)。
  //    回归：单测「私网目标零 fetch」+ e2e
  //    `webfetch-private-target-unprobed`（loopback fixture 观测到 0 次请求）。
  {
    id: 'webfetch-redirect-guard',
    upstreamFiles: [
      'packages/omo-opencode/src/hooks/webfetch-redirect-guard/constants.ts',
      'packages/omo-opencode/src/hooks/webfetch-redirect-guard/hook.ts',
      'packages/omo-opencode/src/hooks/webfetch-redirect-guard/index.ts',
      'packages/omo-opencode/src/hooks/webfetch-redirect-guard/redirect-resolution.ts',
    ],
    upstreamTestFiles: [
      'packages/omo-opencode/src/hooks/webfetch-redirect-guard/index.test.ts',
    ],
    event: 'tools/pre-execute',
    mode: 'B',
    summary:
      'webfetch 重定向护栏：B 段 deny（reason 携带最终 URL 指引，覆盖 H-24 的形态降级）+ D 段结果改写（含 D）；每跳预解析前做公网地址校验 + 同源约束（PR #9 F1 SSRF 修复）；pre/post 配对用 exec 对象承载的 WeakMap（callId/token 原生字段）',
    e2eScenario: 'webfetch-private-target-unprobed',
    // P3-T16: flipped 'pending' → 'ported' (listener + unit test + an e2e
    // scenario all landed). The scenario was RE-SCOPED from
    // `webfetch-redirect-denied` by PR #9 review F1: a hermetic loopback fixture
    // can no longer exercise the live deny (a private destination must not be
    // probed at all), so the scenario now asserts the SSRF boundary — the fixture
    // observes zero requests and the PLUGIN guard owns the refusal: F2 (ARB-4 C1)
    // denies every gate verdict pre-execute by name, BEFORE native dispatch (the
    // old fail-open that handed refusals to rc.2's unguarded provider is retired);
    // the rebinding residual is registered on the guard header's RESIDUALS (ii).
    status: 'ported',
  },
  // H-26 — phase3-hooks.md §1 P4 行（批 C）。**B + D 组合行**（同 H-24 记录纪律）：
  // B 段 deny 非 .md 写（上游 hook.ts:40-62 可 1:1），D 段劝导因注入警告段在 DSH
  // 无附言缝而改落 post-execute 追加。
  // P3-T16 实测要点（记在 listener 头部）：
  // ① **身份面核实结论**：exec.agent **没有** roster 座位标识——Agent 只暴露
  //    id/options/session/inbox/status/ctx（id 在基接口 dsh-agent types:11-13，
  //    其余五员在 runtime-types:139-149 的 declaration merge），
  //    session.header 只到 cwd/parentSession/origin/delegationDepth/agentPreset
  //    （dsh-session types:58-95）；T16 当时 legacy 子会话 agentPreset 与父相同
  //    （dsh-subagent:502-513 childSessionMeta）。⚠️ T6-B1 迁移注记（说明性元数据，
  //    判定逻辑在 listener/child-identity.ts）：「与父相同」只是 legacy（0.2.0）形态；
  //    rc.2 新形子会话该字段盖 CHILD preset id（Q-4 实测），本行身份面现为
  //    `readChildIdentity` 双读序 = effective preset → legacy descriptor.persona；
  //    委派工具名（座位名）不落任何持久面，
  //    descriptor 唯一的自由字段 label 是模型自填的 description。能力探针也不判别
  //    （prometheus 属 read-only 类，deny 与其他 5 个 read-only 行完全相同，
  //    roster.ts:361 denyToolNamesFor）。
  // ② **可用且可判别的面** = 子会话自有的持久 `subagent/descriptor` 事件里的
  //    `persona`（descriptor v3，"Per-child persona that shadows the deployment
  //    persona on resume"，dsh-subagent:1656-1666）：它就是该委派行的 persona 文本，
  //    而每份 system-sections/<id>-persona.md 恰好自称一次 `omo-<id>`——故
  //    `omo-prometheus` 是逐行唯一锚点（单测对真实 persona 文件集做漂移守测）。
  //    读取面 = session.ownEvents()（**内存**，非读盘；身份读取的唯一入口是
  //    ulw-execute/identity.ts 的 `readChildIdentity`，此处不再自造读取路径），descriptor 在子会话创建窗口
  //    内（首个请求之前）落地，故首个 write/edit 即已可见。
  //    ⚠️ **实测边界（T16 e2e 双向读回；P3-T16 在 0.2.0 的 startContinuable 臂上测得，
  //    T12b-B1a 后 background 委派走 startActivation，descriptor 面不变）**：该字段只在
  //    `mode:'continuable'` 的子会话上存在（background 委派 → 激活臂，descriptor 实测键 =
  //    version/mode/provider/label/agentProvider/agentModel/agentReasoningEffort/
  //    persona）；前台委派走 SubagentRuntime.start，descriptor 逐字构造为
  //    `{mode:'one-shot', provider, label}`（dsh-subagent:3150-3154），one-shot schema
  //    **无 persona 字段**（实测键 = version/mode/provider/label）。故**前台 prometheus
  //    委派不可识别、本门静默**（降级为"不触发"，绝不"对所有人触发"）——已登记为覆盖
  //    边界与仲裁项（备选：systemPrompt.assemble 读 persona 段 / 向运行时请求持久字段），
  //    详见 listener 头部与 T16 报告。
  // ③ B 段路径裁决 isAllowedFile 逐字照搬 path-policy.ts:14-39（resolve/relative/
  //    isAbsolute + `(^|[/\\])\.omo([/\\]|$)` 段正则 + 扩展名）；参数名以 DSH 实测
  //    `file_path` 起头（dsh-tool-fs:600/:745），上游 filePath/path/file 兜底。
  // ④ 上游第 2 段（task 工具 prompt 前置 PLANNING_CONSULT_WARNING）**不可移植**并
  //    已登记：其效果读者是**被委派子会话**，而 DSH 无 pre-execute 参数改写缝，
  //    post-execute 的 additionalContexts 只会送给父会话的下一请求（读者错位）；且在
  //    钉死组合里 prometheus 的委派工具本就被 deny，结构性不可达。
  // ⑤ 与 Phase 2 的关系：Phase 2「有意不镜像」是 persona/permission 层决策
  //    （persona ③ 段 + read-only 类 toolFilter deny），本 hook 在 listener 层补齐，
  //    层不冲突；roster 维持 deny 时本门不可达（纯纵深防御），e2e 以**沙盒内**预设
  //    编辑放开该行的 toolFilter 来证明监听器本身（P3-T13 先例）。
  {
    id: 'prometheus-md-only',
    upstreamFiles: [
      'packages/omo-opencode/src/hooks/prometheus-md-only/agent-matcher.ts',
      'packages/omo-opencode/src/hooks/prometheus-md-only/agent-resolution.ts',
      'packages/omo-opencode/src/hooks/prometheus-md-only/constants.ts',
      'packages/omo-opencode/src/hooks/prometheus-md-only/hook.ts',
      'packages/omo-opencode/src/hooks/prometheus-md-only/index.ts',
      'packages/omo-opencode/src/hooks/prometheus-md-only/path-policy.ts',
    ],
    upstreamTestFiles: ['packages/omo-opencode/src/hooks/prometheus-md-only/index.test.ts'],
    event: 'tools/pre-execute',
    mode: 'B',
    summary:
      'prometheus 仅可写 .omo/*.md：B 段 deny 非 .md 写（hook.ts:40-62 可 1:1，身份面 = readChildIdentity 双读序：effective preset ∈ roster 派生集 ⇒ presetId 新形正判，缺席 ⇒ legacy descriptor.persona 的 omo-prometheus 锚点回退——T6-B1，Q-4 实测）+ D 段劝导落 post-execute 追加（含 D）',
    e2eScenario: 'prometheus-md-only-denied',
    // P3-T16: flipped 'pending' → 'ported' (listener + unit test + the
    // `prometheus-md-only-denied` scenario all landed).
    status: 'ported',
  },
  // H-32 — phase3-hooks.md §1 P5 行。上游目录 20 文件 = **13 实现 + 7 测试**
  // （实测；覆盖基线 H-32 与计划书 §4.3 的"20 文件"含 AGENTS.md 之外无其他
  // 遗漏——13+7=20 恰好闭合，故此处**不需要**质疑计数，仅登记"20"的构成）。
  // 命名锚点：id 用 v5 名 `ulw-execute`（ROADMAP §2 规则 6），upstreamFiles 仍是
  // v4.19.4 的 `hooks/start-work/` 路径。模式 A/E：激活检测在 agent/pre-step
  // （A 段），Phase 4 命令模板 marker（`<session-context>` + "You are starting
  // an Atlas work session."）到期对接（R-10）；依赖 boulder-state 的部分
  // （session-plan-affinity 等）为登记在案的跳过段；脚手架/notepad 存储面用
  // ctx.jobs；`/ulw-execute` 命令引用一律不写（Phase 4）。
  {
    id: 'ulw-execute',
    upstreamFiles: [
      'packages/omo-opencode/src/hooks/start-work/context-info-builder.ts',
      'packages/omo-opencode/src/hooks/start-work/context-info-formatters.ts',
      'packages/omo-opencode/src/hooks/start-work/explicit-plan-context.ts',
      'packages/omo-opencode/src/hooks/start-work/index.ts',
      'packages/omo-opencode/src/hooks/start-work/notepad-scaffold.ts',
      'packages/omo-opencode/src/hooks/start-work/parse-user-request.ts',
      'packages/omo-opencode/src/hooks/start-work/plan-discovery-context.ts',
      'packages/omo-opencode/src/hooks/start-work/plan-selection.ts',
      'packages/omo-opencode/src/hooks/start-work/session-plan-affinity.ts',
      'packages/omo-opencode/src/hooks/start-work/start-work-hook.ts',
      'packages/omo-opencode/src/hooks/start-work/work-initializer.ts',
      'packages/omo-opencode/src/hooks/start-work/worktree-block.ts',
      'packages/omo-opencode/src/hooks/start-work/worktree-detector.ts',
    ],
    upstreamTestFiles: [
      'packages/omo-opencode/src/hooks/start-work/context-info-builder.test.ts',
      'packages/omo-opencode/src/hooks/start-work/index.test.ts',
      'packages/omo-opencode/src/hooks/start-work/notepad-scaffold.test.ts',
      'packages/omo-opencode/src/hooks/start-work/parse-user-request.test.ts',
      'packages/omo-opencode/src/hooks/start-work/session-plan-affinity.test.ts',
      'packages/omo-opencode/src/hooks/start-work/start-work-hook.test.ts',
      'packages/omo-opencode/src/hooks/start-work/worktree-detector.test.ts',
    ],
    event: 'agent/pre-step',
    mode: 'A',
    summary:
      '工作计划意图/显式委派 → 激活 atlas 并构建计划上下文/脚手架（A 段 pre-step + E 段 turn-stopping 补充 + ctx.jobs 存储面）；boulder-state 依赖段登记跳过',
    e2eScenario: 'ulw-execute-activated',
    // P3-T17: flipped 'pending' → 'ported' (listener + unit test + the
    // `ulw-execute-activated` scenario in tests/e2e/drive.mjs all landed). 实测要点
    // 记在 listener 头部（hooks/ulw-execute.ts）与本行注释：
    // ① **激活信号 = DSH 原生形态**（计划书 §4.5 更正口径）：上游只认命令模板
    //    marker（`<session-context>` + "You are starting an Atlas work session."），
    //    两个 marker 都是 Phase 4 模板产物；Phase 3 于是定义为「指挥显式委派
    //    atlas + 任务含工作计划意图」的 pre-step 检测。身份面 = 子会话
    //    身份面（T6-B2 迁移后，说明性元数据）= `readChildIdentity` 双读序：effective
    //    preset ∈ roster 派生集 ⇒ 新形正判（`omo-atlas` presetId；rc.2 activation
    //    descriptor 不带 persona，Q-4 §a/F-5），preset 不在集内 ⇒ legacy 回退扫
    //    descriptor.persona 的 `omo-atlas` 锚点（T16 先例；⚠️ T16 实测边界仍在 legacy
    //    腿上成立：只有 `run_in_background: true`（continuable）的委派会持久 persona，
    //    前台 one-shot 委派不可识别、静默）；意图面 = WORK_INTENT_MARKERS 表
    //    （含 Phase 4 模板 marker 语义 + 上游模板措辞 + `ultrawork|ulw`）。
    // ② **R-10 常量同步**：TEMPLATE_HEADER_MARKER / TEMPLATE_SESSION_CONTEXT_OPEN
    //    / ULW_EXECUTE_CONTEXT_MARKER 三常量是 Phase 4 的接口契约（constants.ts
    //    登记），单测逐字钉死作漂移哨兵。
    // ③ **跳过段（逐条，见 listener 头部 S-1/S-2/S-3）**：session-plan-affinity
    //    （opencode SDK `session.messages` 无 DSH 等价面 → preferredPlanPath 恒
    //    null，判定树走「自动选中唯一未完成计划 / 多计划询问」主干）；
    //    worktree-detector（git worktree 探测 → `--worktree` 校验改「非空即接受」，
    //    worktree-block 文案照搬）；index.test.ts 的集成组（输入是命令模板形状，
    //    Phase 4）。
    // ④ **脚手架/存储面 = ctx.jobs**：选中计划后注册一个 `kind: 'ulw-execute'`
    //    job（label 承载计划名 + output 承载 notepad 落地事实），notepad 四文件
    //    `wx` 幂等脚手架逐字保留；jobs 经 `ctx.inject(['jobs'], …)` 延迟获取
    //    （P3-T13 先例），**缺席 loud-but-non-fatal**（一行 NOTE + 脚手架照常）。
    // ⑤ 计划清单（`.omo/plans/*.md` 的 checkbox 进度）是唯一真实读盘输入：按
    //    会话 cwd 记忆化（每个工作区根首次现形读一次），pre-step 热路径不再触盘。
    //    **失效边界（PR #9 评审 F3）**：`session/disposed` 时按该会话 cwd 调
    //    `PlanInventoryReader.invalidate`，同一工作区根的下一次激活重新触盘
    //    （长命 dsh/web 进程里新建/改写的计划因此可见）。同一个 cwd 上若有多个活
    //    会话，其中一个 dispose 会让其余会话在**下一次 pre-step** 多读一次盘——
    //    这是**有意选择**（正确性优先于命中率）：失效按 cwd 而非 session，因为缓存
    //    的键就是 cwd；多读只影响「何时再读」，不影响读到什么，也不改变任何判定。
    // ⑥ **E 段（turn-stopping 续行）不在本行落地**：上游 start-work 本身没有
    //    turn-stopping 面——本行 summary 里的「E 段」是**目录级**标注（P3-T1
    //    的 A/E 记法），真正的续行机在 H-25 `atlas/`（60 文件，Phase 5 deferred）。
    //    T17 的实现只有 A 段（激活检测 + 注入 + 脚手架）；本行的 mode 记为 'A'，
    //    与实现的唯一事件面（agent/pre-step）一致。
    status: 'ported',
  },
  {
    // ── H-33 / keyword-detector（P4-T12 落地；Phase 3 的 S-06 收窄） ──────────
    //
    // ① **状态为 'pending' 的理由**：计划书 §「port 状态」把状态定义为
    //    「listener + 单测 + e2e 三者齐备才是 ported」。本任务交付前两者，
    //    e2e（P4-T13 的 `keyword-mode-*` 场景）属另一任务，故此处 'pending'。
    //    ⚠️ **翻转是同一 commit 的双改**：本行翻 'ported' 的同时，c14 基线文档
    //    `docs/plans/phase4-dev/phase4-commands.md` §1.2 的 H-33 状态格必须改成
    //    「✅ 已移植」——c14 的 manifest 侧按 `status === 'ported'` 过滤（见
    //    verify-concerto-static.mjs 的 c14 注释），两侧不同步即门 6 红。
    //    （`docs/plans/` 是仲裁侧文件，本任务只读不写。）
    // ② **模式 A**：与 H-32 同事件面（`agent/pre-step`），注入面是 `agent.inject()`。
    //    事件差异已登记在 listener 头部 S-1：上游触发面是**每消息一次**的
    //    `chat.message`，pre-step 是**每步一次**（H-32 实测一次会话 268 步）。
    //    初版据此补过一道会话级一次性守卫，PR #10 复核发现其必要性前提与宿主事实
    //    矛盾（`inbox.claim` 破坏性 → 一条用户消息只在一批可见）遂**删除**，
    //    对齐上游——完整链路见 listener 头部 S-6。残留的批次差异由判定面逐条处理
    //    （S-13），仍是**唯一**的幂等闸。
    // ③ **件数算术**（`git ls-tree -r v4.19.4` 逐条实测，两列合计写成显式等式）：
    //
    //        upstreamFiles 17 + upstreamTestFiles 7 = 24
    //                              = 25 − 1 (AGENTS.md，N-03 排除)
    //
    //    展开：上游**目录** = 24 条目 = 16 实现 + 7 测试 + 1 个 `AGENTS.md`。
    //    `AGENTS.md` 按 N-03 不入两列（N-03：它与代码多处不符，且不是 hook
    //    源），故 16 + 7 = 23；另加**目录之外**的
    //    `config/schema/keyword-detector.ts`（KeywordType 枚举 + 两个配置
    //    字段的定义处，被 constants.ts 与 hook.ts 共同 import）= 17 + 7 = 24。
    //    等式右侧的 25 就是覆盖文档那个数字的来源：目录 24 + 配置 schema 1，
    //    减去 N-03 排除的 `AGENTS.md` 才等于本行的 24。
    //    📌 **与覆盖文档的口径差**：覆盖文档 phase4-commands.md:34 的 H-33 行
    //    现措辞是「**24 文件** + 1 目录外配置文件 = 25 条 upstreamFiles，T12
    //    复核实测——P4-T1 的 25 把目录外 `config/schema/keyword-detector.ts`
    //    计入目录，测试 7 个不变」。该措辞与上面这串等式**已对齐**（T12 复跑后
    //    由仲裁者在文档侧更正）。本行的计数口径仍与其不同——本行按 **17 件**登记
    //    （= 两列之和），文档那 25 是 upstreamFiles 条目数（含 7 个测试文件）；
    //    两个数字分别对「实现件」和「上游文件条目」负责，不可互相替换。
    // ④ **注入文案不 vendor**：本行 `upstreamFiles` 不含 `prompts-core` 的 6 个
    //    prompt .md——注入正文改为引用 P4-T4 已 vendor 的
    //    `skills/{ultrawork,hyperplan}/SKILL.md`（listener 头部 S-2/S-7）。
    id: 'keyword-detector',
    upstreamFiles: [
      'packages/omo-opencode/src/config/schema/keyword-detector.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/constants.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/detector.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/hook.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/index.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/types.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/hyperplan/default.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/hyperplan/index.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/team/default.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/team/index.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/ultrawork/default.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/ultrawork/gemini.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/ultrawork/glm.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/ultrawork/gpt.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/ultrawork/planner.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/ultrawork/source-detector.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/ultrawork/index.ts',
    ],
    upstreamTestFiles: [
      'packages/omo-opencode/src/hooks/keyword-detector/index.test.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/hyperplan.test.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/hook-ralph-loop.test.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/hyperplan-ultrawork.test.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/ultrawork-edge-trigger.test.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/ultrawork-runtime-variant.test.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/ultrawork/ultrawork-source-routing.test.ts',
    ],
    event: 'agent/pre-step',
    mode: 'A',
    summary:
      '用户文本命中 ultrawork/ulw/hyperplan/hpp/组合词 → 六级输入过滤 + 消息级幂等后注入模式指令正文（正文 = P4-T4 vendor 的 ultrawork/hyperplan SKILL.md；5+1 模型变体收窄为单一名册感知文案；team 枚举位预留不接线；toast 收窄为审计行）',
    // The scenario name is the one P4-T13 actually ships. It was
    // `keyword-mode-ultrawork` while the row was `pending` — a name for a
    // scenario that did not exist yet. Four scenarios landed instead, one per
    // keyword type plus the negative controls; `ultrawork-keyword-injected` is
    // the primary one, and its second turn now pins the **re-arm** control
    // (upstream parity — the session one-shot S-6 once made "injected" and
    // "injected again" mutually exclusive in one session, but that gate was
    // removed in PR #10's review because its premise is false).
    e2eScenario: 'ultrawork-keyword-injected',
    // `ported` — flipped in P4-T13 as the **双侧同步** commit the coverage doc's
    // §1.2 H-33 status cell itself spells out (`ported 翻转随 P4-T13 e2e 与
    // manifest status 同 commit 双侧同步（c14 契约）`). The doc-side half of that
    // cell is the arbiter's, flipped in the same change; the gate that enforces
    // the pairing is c14 in `scripts/verify-concerto-static.mjs`, which fails in
    // BOTH directions — a ported id with no 已移植 baseline row, and a 已移植
    // row with no ported id.
    //
    // `HookManifestStatus`'s flip condition ("listener + unit test + e2e have all
    // landed") was met by: the listener and unit tests in P4-T12, and the e2e in
    // P4-T13 as four scenarios (`ultrawork-keyword-injected`,
    // `keyword-negative-controls`, `hyperplan-keyword-injected`,
    // `combo-keyword-injected`). The named checks and the fabricated-defect cases
    // are deliberately NOT counted here — `node tests/e2e/drive.mjs --self-test`
    // is the single source for both, and it re-renders its own banner from the
    // cases that actually ran. A count written into this comment goes stale the
    // next time a case is added, and a stale number inside a flip justification
    // is worse than no number at all: read the suite instead.
    //
    // S-11 (the injection's arrival on the wire is one step boundary LATER than
    // upstream, because dsh-agent-loop claims the inbox batch before the
    // waterfall) is a MAPPING property, not a defect, and is documented in full at
    // the hook's own header. The e2e asserts the late arrival — `banner on a
    // LATER request` — and must NOT be rewritten to assert the banner on the
    // FIRST request, which is upstream's timing and not this deployment's.
    status: 'ported',
  },
  // ── ast-grep-sg-provision / S-16（P6-T6 落地；H-37 预分号在册、代码不写号） ──
  //
  // fork G 终裁 (G-A) 单落地（FORKS.md §2.7）：(G-A) 之后 vendored ast-grep 技能
  // （已在服务，G-3/F-4）指导 agent 经 bash 真实调用 `sg`，「脚本化场景中被 agent
  // 真实使用」由 T7 e2e 证明；(G-B) 记「未来考虑」差异条目，不在本行。
  // ① **事件缝（钉死，非即兴）**：上游 `session.created`（hook.ts:63）→ DSH 原生
  //    `session/created`：每会话恰一次（dsh-session/lib/index.js:1775、派发点
  //    :1789-1791）、发表期早（api-catalog dsh-tool-cordis/lib/types/
  //    api-catalog.js:4116-4119；agent 工厂在 first prompt assembly 之前已组合
  //    dsh-agent/lib/types/index.d.ts:94-95）、异步安全（listener 的 rejected
  //    promise 被宿主 logger 吞下不可追溯否决——:4119 + dsh-session
  //    lib/index.js:1793-1798）；14+ 安装树包以完全相同形态注册（如
  //    dsh-session-projection-cache lib/index.js:313）。监听器本体在上游从不
  //    检视 payload（只看 event.type），DSH emit 直传 Session（api-catalog
  //    :4120）——类型门由注册名本身承担，逐字等价。
  // ② **双来源（T1 §3.2 已裁）**：钩层 provision（sg-provisioner，sha256 校验）
  //    = 权威来源；vendored 技能自带 install.sh（无校验和）= 已在树的技能文档/
  //    回退路径，保留不裁、不复制进钩。targetDir 约定 = `astGrepRuntimeDir`
  //    （install-script.ts 逐字 = 上游 :55-57）与技能 install.sh 经
  //    `OMO_AST_GREP_BIN_DIR`（上游 :135 注入；vendored install.sh:34 消费）
  //    honoured 的目录同源——同目录、两来源、校验位在权威侧。
  // ③ **CI/hermetic**：resolver 顺序 `OMO_AST_GREP_SG_PATH` env → runtimeDir →
  //    PATH（上游逐字，未发明新门）。密封面是**实测清单而非类别**（ARBITRATION-r2
  //    B-R2-MINOR-1 收窄，ARBITRATION-r3 B-MINOR-1 按面重列）：触到本缝需**同时**
  //    满足两件事——挂载 omo-hooks，且建 session。逐面：
  //    * **挂载 omo-hooks 且建 session：恰两个面，均以同款 floor 密封**——
  //      `tests/e2e/drive.mjs`（e2e/CI 面）`scenarioEnv` 全局 export（:4626，floor
  //      形，场景层可覆写/可置空重开门）；`scripts/smoke-real.mjs`（手动真模型面，
  //      需真 key、不入 CI；RPC 调用点 :790-791）以 `??=` 同款 floor 密封，操作员
  //      欲验真供给路径时可自带路径覆盖。
  //    * **boot 而不建 session：无需 floor**——`concerto-mode-probe.sh` 与
  //      `cold-start.sh` 全仓 grep 零命中建会话调用，从不触缝。
  //    * **建 session 但不挂 omo-hooks：触不到缝**——`scripts/prove-route-logging.mjs`
  //      经 `scripts/run-proofs.sh:104` 在 CI 门 8 跑，进程内经 dsh 自带 AgentLoop 建
  //      会话（`ctx.agentLoop.create(SessionId('t15-parent'), …)`；continuable child
  //      走 `ctx.subagents.startActivation` 并把 parent 传入——按符号引，不钉行号），但其插件面
  //      :287-299 只挂 dsh 自带十件、**无 omo-hooks**，listener 从未注册故缝从未触。
  //      它进清单是因为一份关于「建 session 的面」的清单漏掉它就是**假的**，纵使
  //      封网结论不变。
  //    * 单测亦不触（deps 注入 + 测试内显式预置闸 ①）。
  //    两个 floor 指向同一 committed `tests/e2e/fixtures/fake-sg.sh`（FORKS.md §5.1
  //    sg fixture，T7 预置方式在此成文）。本注记先后两处过宽措辞——r2 前的「GitHub
  //    下载永不调度」与 r3 前的「只有两个建 session 的面 / 唯一命中」（NOTICES 英文原文
  //    "the only `session.create` hits"，按原文点名而非行号——NOTICES 本轮亦在改，数字锚会脏）——诚实形态都是上面的按面清单。
  // ④ **失败形态**：异步 provision 失败 → LOUD 具名 marker
  //    `[omo-hooks] ast-grep-sg-provision PROVISION FAILED (<code>)` + 结构化
  //    指引（手动安装 / env override），经 console.warn（stop-continuation-guard
  //    降级注记先例），永不破会话与 boot（上游 hook.ts:33-41 的 best-effort
  //    语义等价）；「技能在场而二进制无保障 = 红」的不变量住在本响亮失败路径
  //    （G-3 空头指令纪律），非 boot 硬失败——单测钉技能前置（SKILL.md 在场 +
  //    教 `sg` + sgBinaryName("linux") === "sg" 与技能教的二进制名一致）。
  // ⑤ **D9 Windows 减项（逐条，代码内注记同步）**：types.ts win32 平台成员出
  //    union；sg-manifest win32 两行资产（sha256 `a519fdd9…`/`a4febbc8…`）与
  //    win32 normalize 分支出表；sgBinaryName 无 `sg.exe` 分支（恒 `sg`）；
  //    sg-provisioner 无 `.exe` 后缀分支、preferredNames 无 exe 变体；
  //    install-script 无 install.ps1 选择、无 pwsh/powershell.exe 回退（技能
  //    树内 install.ps1 作 payload 原样保留，本 runner 永不点名）。仅保
  //    darwin/linux 四 slug。install-script 的 `platform?`
  //    （实型 `AstGrepSkillInstallOptions`，install-script.ts:71；此前写的
  //    `AstGrepInstallOptions` 是个不存在的名字，A-R2-NIT-1）在此登记为
  //    **惰性透传数据**：runner 本体零读取
  //    （runAstGrepSkillInstall 只取 skillDir / targetDir / env / spawnProcess /
  //    fileExists / timeoutMs，`platform` 一次也不碰），它只随上游选项面保留，
  //    唯一读者是单测那条 win32-shaped 断言——该断言的注释自述 "inert
  //    pass-through data" 并指向本注记，而 ⑤ 此前未点名它（A-NIT-T6-2），自此
  //    自述与登记对上。
  // ⑥ **bunWhich 减项**：上游 resolver import `../runtime/which`（Bun.which 快
  //    路径 + 纯 PATH 扫描）；DSH 跑 Node 24 type-stripping，快路径删除、纯扫描
  //    以 `whichOnPath` 内联（候选序与守卫逐字，win32 PATHEXT 臂随 D9 出）——
  //    该上游件因此入本行 upstreamFiles 作语义出处（keyword-detector 的
  //    config/schema 先例：语义出处在目录外，登记在列）。
  // ⑦ **状态翻转已完成（P6-T7）**：listener + 单测随 P6-T6 落地；e2e 场景随
  //    P6-T7 落地 = `ast-grep-sg-via-bash`（正腿：技能送达 → bash → 富 fake sg
  //    真身 → 其字节骑链回会话日志）+ `ast-grep-sg-absent-named-failure`
  //    （§5.1 反向金丝雀：`sg` 缺席必响亮）；c14 并集按 §0-1 不扩 → 文档侧翻转
  //    锚 = phase6-mcp-editing.md §3 G-1/G-2b 行 + §6 S-16 行，已在同 commit 改
  //    「已移植」（T20 pending-配对纪律的 Phase 6 形态已闭合；守卫 =
  //    PHASE6_ROSTER_ANCHORS 翻转守卫，半翻即红）。改写腿取舍在册：任务书
  //    「搜索/改写」是析取，正腿以搜索满足，改写需副本+第二遍 --update-all 而
  //    证明的是同一条传输链——富 fake 因此对 `-r`/`--update-all` 具名拒绝而非静默接受。
  {
    id: 'ast-grep-sg-provision',
    upstreamFiles: [
      'packages/omo-opencode/src/hooks/ast-grep-sg-provision/hook.ts',
      'packages/omo-opencode/src/hooks/ast-grep-sg-provision/index.ts',
      'packages/utils/src/ast-grep/index.ts',
      'packages/utils/src/ast-grep/types.ts',
      'packages/utils/src/ast-grep/sg-manifest.ts',
      'packages/utils/src/ast-grep/sg-resolver.ts',
      'packages/utils/src/ast-grep/sg-provisioner.ts',
      'packages/utils/src/ast-grep/install-script.ts',
      'packages/utils/src/runtime/which.ts',
    ],
    upstreamTestFiles: [
      'packages/omo-opencode/src/hooks/ast-grep-sg-provision/ast-grep-sg-provision.test.ts',
      'packages/utils/src/ast-grep/install-script.test.ts',
      'packages/utils/src/ast-grep/sg-manifest.test.ts',
      'packages/utils/src/ast-grep/sg-provisioner.test.ts',
      'packages/utils/src/ast-grep/sg-resolver.test.ts',
    ],
    event: 'session/created',
    mode: 'F',
    summary:
      '会话发表 → 保障 `sg` 二进制在位：once-per-process 记忆 + resolver(env→runtimeDir→PATH) 短路 + 异步 provision（fetch 60s + sha256 校验 + 手写 zip + chmod 755 + 原子 rename）；失败 = LOUD 具名 marker + 结构化指引，永不破会话；双来源裁定（钩层权威 / 技能 install.sh 回退保留）、D9 Windows 减项逐条在册',
    e2eScenario: 'ast-grep-sg-via-bash',
    // 'ported' — P6-T7 closed this row in ONE commit, both sides together: the
    // e2e scenario `ast-grep-sg-via-bash` now exists in tests/e2e/drive.mjs
    // (forward leg: skill delivered → bash → the hermetic `sg` double → its bytes
    // back in the session log), the reverse canary
    // `ast-grep-sg-absent-named-failure` proves the absence is LOUD, and
    // phase6-mcp-editing.md §3 G-1 / §6 S-16 flipped to 已移植 in the same
    // commit (c14 union NOT extended per FORKS.md §0-1; the PHASE6_ROSTER_ANCHORS
    // guard in manifest-coverage-consistency.test.ts is what makes a half-flip
    // impossible). FORWARD_PROMISE_SCENARIOS self-clears: the promised scenario is
    // now DECLARED, so rule 1 has nothing left to demand.
    status: 'ported',
  },
] as const satisfies readonly HookManifestEntry[]

/**
 * The 15-row port roster as `readonly HookManifestEntry[]`, in priority order
 * (16 = 14 through Phase 3 + `keyword-detector` at P4-T12 + `ast-grep-sg-provision`
 * at P6-T6; the count's full history is on MANIFEST_ROWS above).
 * Widened for the same reason roster.ts widens ROSTER: `as const` is kept on
 * the authored table for literal id inference above, while consumers get the
 * declared shape.
 */
export const HOOK_MANIFEST: readonly HookManifestEntry[] = MANIFEST_ROWS

/**
 * The 16 port ids, in roster order, derived from the rows above (so a typo in
 * an `id` cannot silently widen the list). 16 = 15 'ported' + 1 'pending'
 * (`ast-grep-sg-provision`, P6-T6); the count is derived, never transcribed.
 * The T3 boot marker logs exactly
 * these, in this order.
 */
export const HOOK_IDS: readonly string[] = MANIFEST_ROWS.map((entry) => entry.id)

/**
 * Validates one roster (plan §4.1 / P3-T2 判定). Throws on the FIRST problem
 * instead of collecting a list: every failure mode here is an authoring error
 * whose message names the offending row, and a throw is what makes the T3
 * `apply()` call a loud-but-non-fatal boot line rather than a silent pass.
 *
 * Checks, in order per row (so a row with several problems reports its
 * structural one first):
 *   1. `id` non-empty, `upstreamFiles` non-empty, `summary` non-empty,
 *      `e2eScenario` non-empty;
 *   2. `event` ∈ MANIFEST_EVENTS, `mode` ∈ MANIFEST_MODES;
 *   3. no `upstreamFiles` entry ending in `.test.ts` (tests belong in
 *      `upstreamTestFiles`, which is the R-3 seed column) and none named
 *      `AGENTS.md` (N-03: not a hook source);
 *   4. `id` unique across the roster;
 *   5. the row count equals EXPECTED_HOOK_COUNT — the "15 rows really exist"
 *      assertion; without it a silently truncated table would validate.
 *
 * The AGENTS.md check matches on the path BASENAME, not a suffix substring, so
 * a hypothetical `.../AGENTS.md.ts` source is still legal.
 */
export function validateManifest(entries: readonly HookManifestEntry[]): void {
  if (entries.length !== EXPECTED_HOOK_COUNT) {
    throw new Error(
      `manifest: expected ${EXPECTED_HOOK_COUNT} hook entries, got ${entries.length}`,
    )
  }
  const seen = new Set<string>()
  for (const entry of entries) {
    if (entry.id === '') {
      throw new Error('manifest: entry with empty id')
    }
    if (seen.has(entry.id)) {
      throw new Error(`manifest: duplicate hook id '${entry.id}'`)
    }
    seen.add(entry.id)
    if (entry.upstreamFiles.length === 0) {
      throw new Error(`manifest: hook '${entry.id}' declares no upstreamFiles`)
    }
    if (entry.summary === '') {
      throw new Error(`manifest: hook '${entry.id}' declares an empty summary`)
    }
    if (entry.e2eScenario === '') {
      throw new Error(`manifest: hook '${entry.id}' declares an empty e2eScenario`)
    }
    if (!manifestModeSet.has(entry.mode)) {
      throw new Error(`manifest: hook '${entry.id}' declares illegal mode '${entry.mode}'`)
    }
    if (!manifestEventSet.has(entry.event)) {
      throw new Error(`manifest: hook '${entry.id}' declares illegal event '${entry.event}'`)
    }
    for (const file of entry.upstreamFiles) {
      if (file.endsWith('.test.ts')) {
        throw new Error(
          `manifest: hook '${entry.id}' lists test file '${file}' in upstreamFiles`
          + ' — tests belong in upstreamTestFiles',
        )
      }
      if (file.split('/').at(-1) === 'AGENTS.md') {
        throw new Error(
          `manifest: hook '${entry.id}' lists AGENTS.md in upstreamFiles`
          + ' — upstream documentation is not a hook source (N-03)',
        )
      }
    }
  }
}

/**
 * Groups a roster by target event — the T3 registration loop's input (one
 * listener batch per event) and the T3 static gate's expected boot-marker set.
 *
 * NOTE FOR THE T3 CONSUMER: this is a keyed-by-PRIMARY-event view — NOT the
 * full surface set. The B+D rows (webfetch-redirect-guard, prometheus-md-only)
 * also touch tools/post-execute; directory-readme-injector also registers
 * session/event and session/disposed; agent-usage-reminder also registers
 * session/disposed; session-notification also observes agent/status; and
 * background-notification additionally subscribes to the `ctx.jobs` service,
 * which is not one of the six manifest events. A registration loop that reads
 * ONLY this map would register every one of those halves nowhere. Derive the
 * full surface set from the listener implementations (or extend the rows with
 * an explicit secondary-event field) when T3 wires the loop — the map itself is
 * exact for what it claims: `entry.event` grouped, insertion order preserved.
 */
export function hooksByEvent(entries: readonly HookManifestEntry[]): Map<string, HookManifestEntry[]> {
  const grouped = new Map<string, HookManifestEntry[]>()
  for (const entry of entries) {
    const bucket = grouped.get(entry.event)
    if (bucket === undefined) {
      grouped.set(entry.event, [entry])
    } else {
      bucket.push(entry)
    }
  }
  return grouped
}

/**
 * The rows in a given status, in roster order — the T3/T19/T20 progress view
 * ("what is still 'pending'?"). An empty `status` matches nothing rather than
 * everything: a caller passing an unset variable must not be told the whole
 * roster is in that state.
 */
export function hooksByStatus(
  entries: readonly HookManifestEntry[],
  status: HookManifestStatus,
): readonly HookManifestEntry[] {
  return entries.filter((entry) => entry.status === status)
}
