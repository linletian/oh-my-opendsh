#!/usr/bin/env node
// scripts/verify-concerto-static.mjs — zero-cost STATIC gate over the concerto
// layer (CI gate 6 / release-check gate 6). Asserts on the ARCHIVED artifacts
// under patches/omo-dsh/omo-agents-current/ — the exact files the installer
// ships into a user's DSH_HOME — so a PASS here means the shipped preset and
// plugin keep the AC-6 hardening and the P-19 lessons intact, without any
// harness or LLM. The real-model `concerto_verify` (22 checks) remains the
// local release gate (scripts/release-check.sh gate 8).
//
// Checks:
//   c01 preset YAML parses  (agent.cordis.yml + preset.yml, dsh dialect)
//   c02 explore binding     (provider spawn / toolName call_omo_explore /
//       backgroundMode one-shot / agentOptions = the pi-ai deepseek route /
//       toolFilter.deny ⊇ [write, edit, call_omo_explore] / maxDepth 1)
//   c03 single delegation path (no generic subagent/subagent_fork rows, no
//       codex/claude-code product rows; delegation group = exactly 3 rows)
//   c04 plugin parses as a function body (new Function — it is the verbatim
//       cordis_define code.host artifact, not a module)
//   c05 plugin markers      (READ_ONLY_FILTER triple deny, MAX_DEPTH 1,
//       registerProvider, defineTool, the 3 tool names)
//   c06 installer passes bash -n
//   c07 installer TAG pin equals .omo/compat.yaml tag_alias
//   c08 preset.yml identity (name + description non-empty)
//   c09 persona shadow      (hard-blocks section present, PLUS the anti-pattern
//       SECTION compared VERBATIM against the single source of truth
//       system-sections/anti-patterns.md at every persona site of the shipped
//       preset: its `- **Category**:` bullets bullet for bullet AND its whole
//       non-bullet body — the prose above the list — line for line, in order,
//       de-indented only, bidirectionally. Upgraded in FIX-C09 from the
//       inclusion-only arm `text.includes('## Anti-Patterns')`, which could not
//       see a dropped bullet or a changed word; the body-level arm and the
//       source-side dash SHAPE guard landed in FIX-C09-R2 (review B MAJOR-1 /
//       its B11 + B12 legs); see D19-REVIEW §3 行 A 尾注 + §5c ⑤)
//   c10 live path roster integrity (P2-T15; generalized into per-class
//       assertion records by P2-T20; T12b-B1d single-form retirement of the
//       LEGACY trio legs — see the c10 block): the child-preset live template
//       patches/omo-dsh/omo-agents/concerto/agent.cordis.child-preset.yml,
//       still the build/e2e/cold-start load target. FIVE records remain
//       (c10.1/.2/.7/.9/.10): ①a no generic spawn/fork rows, ①b no
//       product-provider rows, ③c orchestrator (atlas) NO toolFilter key,
//       ③e per-class row census over the roster-bound rows, ④ uniform roster
//       maxDepth on every row (target-row semantics, D-2026-09-13-01).
//       RETIRED at T12b (DP-1 (b), the block's own 'until T12b' banner):
//       c10.3 the 12-row legacy group census, c10.4 the per-row
//       backgroundMode/persona/agentOptions trio binding, c10.5/c10.6/c10.8
//       the legacy per-class deny/deny/allow filter shapes — the child
//       template carries no such trio, and the child composition face is
//       audited by c30 + c31.1…c31.6 + c32. Every expectation still derived
//       from roster.ts, never restated.)
//   c11 root cordis.yml mounts EXACTLY the plugin insert rows (P3-T19; two at
//       P3-T3 — omo-agents + omo-hooks; three since P4-T3 — plus omo-commands;
//       four since P5-T3 — plus omo-team; five since P6-T4 — plus omo-lsp,
//       mount order) plus EXACTLY ONE web fetch-provider override row (P7-T5,
//       RULING=B′). Both expectations are read from
//       doctor-lite-core's shared constants, never restated here.
//   c12 every src/hooks/**/*.ts implementation file carries the plan §4.9
//       signature header (upstream tag-relative path + @ v4.19.4 + the
//       semantic-port declaration)
//   c13 the manifest id set and the src/hooks/ file set agree in BOTH
//       directions; the ulw-execute/ submodule directory belongs to the
//       `ulw-execute` id and is never a separate entry
//   c15 every cordis.yml insert row RESOLVES to a real, distinct package
//       (c11 pins the ids/order/names; c15 adds that each row's `name`
//       really resolves — via the package.json `name` of some package under
//       patches/omo-dsh/ for @oh-my-opendsh/* rows, or from the INSTALLED
//       dsh's node_modules for the dsh-bundled @deepseek-ai/* rows (omo-lsp,
//       P6-T4) — and that no two rows land on one package. There is NO
//       `path` key: dsh resolves an insert row by `name` as a Node module
//       specifier from the profile directory)
//   c16 every omo-commands src/**/*.ts file carries the signature header
//       (upstream source path + @ v4.19.4 + semantic-port declaration), over
//       `commands/` and `templates/` as well as the top level
//   c17 the omo-commands manifest ids and the src/commands + src/templates file
//       sets agree in BOTH directions, and every manifest row DECLARES its
//       upstream sources (non-empty — these are paths in the UPSTREAM repo, which
//       this one does not vendor, so existence is not assertable)
//   c18 the omo-commands manifest ↔ phase4-commands.md §1 port group, with
//       `ulw-plan` as the ONE named permanent-`pending` exemption (Q-3)
//   c19 the vendored skills agree across the manifest, the vendor directory and
//       THIRD_PARTY_NOTICES.md in all three directions, AND no patches/*dsh-skill*
//       file exists (the vendored surface is upstream content, left faithful)
//   c21 the NOTICES / c13 hook+file counts are DERIVED from manifest.ts and the
//       filesystem and all three copies agree (the prose said 14/21 while the
//       tree held 15/26 for two port cycles; correcting a number does not stop it
//       re-breaking, a check does)
//   c20 rename consistency on the MACHINE-READABLE surfaces only: v5 bare names,
//       no `start-work` id and no `shared/` skill prefix (attribution comments
//       are exempt by construction, because that is what the notices are for)
//   c14 the PORTED manifest rows are the 已移植 port group the coverage
//       baseline UNION declares — 文档是人读的一半、manifest 是机读的一半，
//       本记录是两者之间的桥。基线自 P4-T12 起是两份文档的并集
//       （phase3-hooks.md §1 + phase4-commands.md §1.2），manifest 侧按
//       `status === 'ported'` 过滤；全量行数对 EXPECTED_HOOK_COUNT 与 c13 的
//       文件集核对都**不过滤**（演进理由见实现处注释）
//   c22 the coverage baseline's §1.1/§1.2/§2/§3 **状态列**是终态的——表格数据行
//       的最后一格不得含前瞻/未完成标记（📋 / ⏳ / 待 vendor / 待移植 / 待 P4-T …）。
//       c14 只核对**已翻好**的行，一行永远停在 pending 态它一声不响；PR #10 评审
//       A-3/B-MAJOR-2 的 19 行 `📋 待 vendor（P4-T4）` 就是这样漏过去的。判据是
//       负向的（不钉死终态措辞），作用域是**表格状态格**——§4 的「deferred → Phase 6」
//       是终态判定、§5 标题里的「待核清单」是历史散文，两者都刻意排除
//   c25 every omo-team src/**/*.ts file carries the signature header — either an
//       upstream `packages/…` path + @ v4.19.4 + a port declaration, or an explicit
//       「无上游对应物 / DSH 原生」declaration (c16's rule for the team package;
//       the native population is an explicit named list, cross-checked against the
//       manifest's upstreamSources so a real port cannot disguise itself as native)
//   c26 the omo-team manifest's 24 rows and the src/{tools,team} + vendor file set
//       (c17's rule for this package): forward, every row's declared target exists;
//       reverse, every .ts under src/tools and src/team is owned by a row or named
//       on the helper/infra list — an unexplained new file is a FAIL, not a skip
//   c27 the team vendors EXIST and their VENDOR-MANIFESTs are self-consistent:
//       vendor/team-core + vendor/prompts-team each carry NOTICE.md and
//       VENDOR-MANIFEST.json, every listed file is on disk, every excluded path is
//       NOT on disk, and the team-core subset's two terminal pins hold by name
//       (session-client.ts present, reservation-reconciliation.ts absent — the T8b
//       subset ruling's terminal face)
//   c28 the NOTICES MIRROR (P5-T15): THIRD_PARTY_NOTICES.md's team-core table is a
//       row-for-row mirror of the vendor manifest's `origin` face — same paths in
//       both directions, same origin per path (via the closed named disposition
//       table verbatim/已修改/本项目新增 → verbatim/modified/project-new), the row
//       numbering contiguous, and every count the prose prints re-read against the
//       tally this arm just counted (6 prose anchors + the Totals line + the
//       manifest's own counts block). The reason it exists is measured: the table
//       said verbatim 37 / 已修改 7 while the manifest had honestly flipped to
//       verbatim 7 / modified 37 at T8b, and no gate in this file could see it —
//       c27 checks the vendor tree against ITSELF, never against the notices.
//   c29 the ast-grep provisioning layer (P6-T6): src/ast-grep/ is the roster's
//       first NON-hook module directory — c12/c13 scan src/hooks/ only, so
//       without this record the whole provisioning side of the ast-grep-sg-
//       provision port unit (file set, signature headers, the barrel seam, the
//       manifest row's file arithmetic, and the NOTICES count + per-file table
//       mirrors) would drift unwatched. Same exclusion discipline as src/services/: it
//       never joins the c13 numbers; it gets its own counter instead.
//
// The record COUNT appears nowhere in this file or in ci-local.sh / ci.yml: the
// script derives its own total and prints `N/N PASS`, so there is no copy to go
// stale the way the NOTICES hook counts did (see c21). That is the whole reason
// adding seven records in P4-T16 required no edit outside this file — which is
// exactly the property worth stating, and the reason to not then quote the old
// and new totals in the next sentence as this paragraph used to.
//
// Usage: node scripts/verify-concerto-static.mjs [--json]
// Exit: 1 iff any check FAILs (a check that could not run is also a FAIL,
// with the reason — same honesty rule as doctor-lite).

import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { execFileSync, spawnSync } from 'node:child_process'
import { join, relative, basename } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { REPO_ROOT, loadYamlDialect, resolveDshNodeModules } from './doctor-lite.mjs'
// c11 复用 doctor-lite-core 自己的挂载序期望，而不是在本文件重抄插件清单
// （理由见 c11 块：引用同一事实源，另加 doctor-lite 2b 未覆盖的顶层 insert 行数断言）。
import { EXPECTED_INSERT_ROW_IDS, DSH_BUNDLED_INSERT_ROW_NAMES, EXPECTED_NATIVE_TEAM_DISABLE_ROWS, collectInsertRowIds, analyzePatchEntries, analyzeWebOverride, analyzeNativeTeamDisableRows } from './doctor-lite-core.ts'
import { collectModuleSpecifiers } from './ast-grep-module-specifiers.mjs'

/** Runtime shape of the static census. T12b-B1c/B1d: SINGLE FORM — 'child-preset'
 * is the only mountable shape and RUNTIME_SHAPE is a constant, never probed from
 * the environment (the old 'legacy' default and the OMO_RUNTIME_SHAPE env read are
 * both gone). 'legacy' survives ONLY as an explicit label argument, used by the
 * historical negative fixtures (CL-05/CL-06) so the old shape stays recognized. */
const RUNTIME_SHAPE = 'child-preset'

const PATCH_DIR = join(REPO_ROOT, 'patches', 'omo-dsh', 'omo-agents-current')
const AGENT_YML = join(PATCH_DIR, 'preset', 'agent.cordis.yml')
const PRESET_YML = join(PATCH_DIR, 'preset', 'preset.yml')
const PLUGIN_JS = join(PATCH_DIR, 'concerto-plugin.host.js')
const INSTALL_SH = join(REPO_ROOT, 'scripts', 'install-concerto.sh')
const COMPAT_YML = join(REPO_ROOT, '.omo', 'compat.yaml')

// ── FIX-C09 (D19-REVIEW §3 行 A 尾注 / §5c ⑤): c09 的真源面 ────────────────────
// `omo-agents/system-sections/anti-patterns.md` 是这段 prose 的**唯一真源**
// （`omo-agents/src/system-prompt.ts:16-21` 的不变量：the persona that boots IS
// this builder's output, so no second artifact can drift）。而上面那个 AGENT_YML
// (`omo-agents-current/`) 是**手工维护的第二工件**：`scripts/install-concerto.sh:1014`
// 直接 curl 它，`scripts/` 内没有任何脚本再生成它（D19-REVIEW §3 行 A 亲验）。
// 所以「第二工件不得漂移」这条不变量在本仓里**没有结构性保证**，只能由门守着——
// 旧 c09 只做 `text.includes('## Anti-Patterns')`，删一条 bullet、改一个词都看不见，
// c09 绿**不是**同步的证据。下面的逐字 bullet 集比对就是把这道门补上。
const SYSTEM_SECTIONS_DIR = join(REPO_ROOT, 'patches', 'omo-dsh', 'omo-agents', 'system-sections')
const ANTI_PATTERNS_MD = join(SYSTEM_SECTIONS_DIR, 'anti-patterns.md')

// P3-T19 c12–c14：omo-hooks 源码树、它的 manifest、以及 manifest 必须与之
// 一致的「人读」覆盖基线文档。
const HOOKS_SRC = join(REPO_ROOT, 'patches', 'omo-dsh', 'omo-hooks', 'src')
const HOOKS_DIR = join(HOOKS_SRC, 'hooks')
const HOOKS_MANIFEST_TS = join(HOOKS_SRC, 'manifest.ts')
// P6-T6 c29：ast-grep 供给层——roster 第一个挂在 listener 旁边的**非 hook 模块目录**。
// 它与 src/services/ 同一口径：不在 src/hooks/，因此 c12/c13 的任何臂都看不见它；
// c29 是它唯一的漂移探测器（文件集、署名头、接线、NOTICES 计数镜像）。
const AST_GREP_DIR = join(HOOKS_SRC, 'ast-grep')

/**
 * c14 的覆盖基线 —— **两文档并集**（P4-T12 演进，见 c14 的实现处注释）。
 * 保持为数组而不是 `A + B` 的字符串拼接：解析要逐文档报告行数与问题，
 * 拼成一段会让「哪一份文档没贡献任何行」不可见。
 */
const COVERAGE_BASELINE_MDS = [
  join(REPO_ROOT, 'docs', 'plans', 'phase3-dev', 'phase3-hooks.md'),
  join(REPO_ROOT, 'docs', 'plans', 'phase4-dev', 'phase4-commands.md'),
]

/**
 * c12 接受的「移植声明」措辞。中文形态是房屋体例；若干文件头部的上游逐文件
 * 处置表用英文 `PORTED` / `PARTIAL PORT`，故检查同时对 `ported` 做大小写不敏感匹配。
 */
const PORT_DECLARATIONS = ['语义移植', '逐字移植', '逐行移植', '照搬']

/**
 * c14 唯一一处手写映射：覆盖基线里的「模块名」不等于 listener id 的那一行。
 * H-32 的上游目录是 `start-work/`，而本移植的命名锚点是 v5 名 `ulw-execute`
 * （ROADMAP §2 规则 6；manifest.ts H-32 行注释）。其余 13 行归一化后即自身 id，
 * 所以本表出现第二条就说明基线与 manifest 在命名上分叉——正是本记录要暴露的漂移。
 */
const BASELINE_ID_RENAMES = new Map([['start-work', 'ulw-execute']])

// ── P4-T16: the omo-commands half. Same sources-of-truth discipline as the
// hooks constants above — every path is derived, none restated. ──
const OMO_PATCH_DIR = join(REPO_ROOT, 'patches', 'omo-dsh')
const COMMANDS_SRC = join(OMO_PATCH_DIR, 'omo-commands', 'src')
const COMMANDS_CMD_DIR = join(COMMANDS_SRC, 'commands')
const COMMANDS_TPL_DIR = join(COMMANDS_SRC, 'templates')
const COMMANDS_MANIFEST_TS = join(COMMANDS_SRC, 'manifest.ts')
const COMMANDS_SKILLS_TS = join(COMMANDS_SRC, 'skills.ts')
const VENDOR_SKILLS_DIR = join(OMO_PATCH_DIR, 'vendor', 'shared-skills', 'skills')
// ── P4-T18 (PR #10 review A-3 / B-MAJOR-2): c22 的覆盖基线终态性判据 ──────
// 与上面 c14 同一份 phase4-commands.md，但**另一张脸**：c14 核对「文档里的已移植
// 行 == manifest 的 ported 行」，它只看得见**已经翻好**的行；一行永远停在 pending
// 态，c14 一声不响。所以需要一张独立的脸，专看状态列本身。
const PHASE4_BASELINE_MD = COVERAGE_BASELINE_MDS[1]

/**
 * c22 判作用的四个表格。刻意排除 §4（deferred/排除表，无状态列，且「deferred →
 * Phase 6」本身是**终态判定**而非本阶段前瞻）与 §5/§6（散文——§5 标题本身就叫
 * 「P4-T1 待核清单（✅ 已闭环…）」，全文 grep 会当场误伤）。
 *
 * `label` 只用于报错与 detail，匹配用 `re`（对整行标题文本判定）。
 *
 * ⚠️ **门名里的「coverage baseline」只指 Phase 4 那一份，不是 c14 的并集**（评审
 * B mcode MINOR，仲裁者采纳）。c14 的基线是 `COVERAGE_BASELINE_MDS` 的**两文档
 * 并集**（phase3-hooks.md + phase4-commands.md），而 c22 只扫后者
 * （`PHASE4_BASELINE_MD = COVERAGE_BASELINE_MDS[1]`）——所以 phase3-hooks.md 里出现
 * 同类标记，本门**不会**捕获。范围是刻意的，依据三条：
 *
 *   1. **Phase 3 已结项**，其状态列不再变化：实测 §1 的 16 条 `| H-` 行前瞻标记
 *      **0 处**（14 条已移植 + H-08/H-09 两条「跳过」终态判定）。c22 要治的是
 *      「本该终态的行写着前瞻」，对一份冻结的文档它无处可治。
 *   2. **Phase 3 §1 的翻转纪律已被 c14 双向覆盖**：并集里 phase3 的行若从已移植
 *      退回待移植，manifest 侧的 ported id 立刻在文档端口组里找不到 → c14 的
 *      `missing` 报红（反向则是 `extra`）。真正没被任何门覆盖的只有「phase3 的
 *      一行从没翻过、也永远不翻」这一种，而那正是设计内跳过行的定义。
 *   3. **phase3 §2 是跳过/deferred/排除表**，与本门已排除的 phase4 §4 同构——
 *      「deferred → Phase N」在那里同样是终态判定，把它纳入判据是范畴错误。
 *
 * 扩展路径（登记在此，不必现在做）：若 phase3-hooks.md 重新打开（有行回到待移植态），
 * 把 `PHASE4_BASELINE_MD` 换成按文档逐个跑、每份配自己的 `C22_SECTIONS`——注意
 * phase3 的 §1 用的是 `### P0…P5` 小节标题而非 `### 1.1`，行 id 也只有 `H-\d+`
 * 没有 `C-`/`S4-`/`S5-`，两处都要另配，不能直接复用下面这张表。
 */
const C22_SECTIONS = [
  { label: '1.1', re: /^###\s+1\.1\b/ },
  { label: '1.2', re: /^###\s+1\.2\b/ },
  { label: '2', re: /^##\s+2\./ },
  { label: '3', re: /^##\s+3\./ },
]

/** 表格**数据行**的首格 id 形态（C-01 / H-33 / S4-01 / S5-01）。 */
const C22_ROW_ID = /^(?:C-\d+|H-\d+|S4-\d+|S5-\d+)$/

/**
 * 前瞻 / 未完成标记 —— **负向**判据，命中即 FAIL。
 *
 * 全部来自本仓自己的行文普查（不是凭空想的模式）：终态格一律写 ✅ / ⏭️ 配
 * 「已移植」「已 vendor」「已落地」「跳过成文」，而「还没做」一律写 📋 / ⏳ 配「待…」。
 * 逐条可用 grep 在 phase4-commands.md 里反证：
 *
 *   📋 / ⏳      计划书的「未开始 / 开放维度」emoji，文档内 **0 次**——所以它们是
 *                安全的模式集成员（出现了就说明有人把前瞻态写了回来）。
 *   待 vendor    §2/§3 在 P4-T4 之前的状态列原样。
 *   待移植       Phase 3 基线的 pending 词（phase3-hooks.md 的口径），跨文档沿用。
 *   待 P4-T      「待 P4-T4」式任务指针。
 *   待实施 / 待 e2e / 待评审 / 待补 / 待核 —— 计划书其余的「待」搭配。
 *
 * ⚠️ **刻意不写「待」这个单字**：那会把散文里合法的历史表述（§5 的「待核清单」）
 * 一并吞掉。判据要精确到搭配，不是精确到「有没有这个字」。
 */
const C22_FORWARD_MARKERS = [
  '📋',
  '⏳',
  '待 vendor',
  '待移植',
  '待 P4-T',
  '待实施',
  '待 e2e',
  '待评审',
  '待补',
  '待核',
]

/** c19：被判定为「重写了 dsh skill 装载面」的**基名**。P4-T16 评审 MINOR-8。 */
const SKILL_SURFACE_PATTERN = /^(?:skill|skills)-(?:loader|registry|cache|resolver)\b|^skill-loader\b/
/**
 * c19 零 patch 锚的**唯一**豁免：本仓自己的 `skills.ts`。
 *
 * P4-T16 再审 ⑤：此前写成前缀豁免 `!name.startsWith('skills')`，那会连带保护
 * `skills-loader.ts`——一个真正重写了 dsh 装载面的文件。豁免必须是**精确基名**。
 */
const DSH_OWN_SKILL_MODULES = new Set(['skills.ts'])

/**
 * c16 的上游路径针。omo-hooks 的署名头指向 `packages/omo-opencode/src/hooks/…`，
 * 而 omo-commands 的源散布在三个上游包里：内建命令模板（`templates/`）、
 * shared skills（`packages/shared-skills/skills/`）与 senpi 指令 skill
 * （`packages/omo-senpi/skills/`）。故这里收**三个**合法前缀，而不是拿 hooks 的
 * 那一个去套——后者会把每个正确的署名头都判成缺失。
 */
const COMMANDS_UPSTREAM_PATH_PATTERN =
  new RegExp('packages/(omo-opencode/src/(features/builtin-commands|hooks/auto-slash-command)'
    + '|shared-skills/skills|omo-senpi/skills)\\S*')

/**
 * c16 的第二个总体：**DSH 原生**模块——上游 v4.19.4 没有任何对应文件，因此它们
 * 既不能也不会写「语义移植」声明。
 *
 * 第一版 c16 要求 src 下每个 .ts 文件都带上游路径 + tag + 移植声明，于是这 6 个
 * 文件全部报红。它们报红不是缺陷，是**断言写错了**：让一个纯 DSH 侧的类型定义
 * 宣称自己语义移植自某个上游文件，正是 THIRD_PARTY_NOTICES 必须避免的假署名。
 *
 * 所以原生文件被要求写另一句话——「本文件无上游对应物」——它同样是声明，同样会因
 * 缺失而红，只是声明的**内容**不同。六个名字是**决定**（这个文件确实没有上游对应
 * 物）而不是计数；c16 会核对这份名单与 manifest 声明的 upstreamSources 完全不重叠，
 * 所以「把一个真有上游来源的文件塞进原生名单」当场报红。
 */
const COMMANDS_NATIVE_FILES = new Set([
  'boot-markers.ts',
  'index.ts',
  'skills.ts',
  'commands/command-types.ts',
  'commands/errors.ts',
  'commands/user-message.ts',
])

/** c16 接受的「本文件无上游对应物」措辞。 */
const NATIVE_DECLARATIONS = ['无上游对应', 'DSH 原生', 'dsh-native']

/** c19/c20 的 skill 名单：从 manifest 模块自己读，读不到就抛（由调用方判 FAIL）。 */
function listVendorSkillDirectoriesSafe(commandsSkills) {
  const list = commandsSkills.listVendorSkillDirectories?.(VENDOR_SKILLS_DIR)
  if (Array.isArray(list)) return [...list].sort()
  throw new Error('skills.ts exposes no listVendorSkillDirectories(VENDOR_SKILLS_DIR)')
}

/** `dir` 下全部 `*.ts`，以相对 `base` 的路径返回（递归、排序）。 */
function collectTsFiles(dir, base = dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) collectTsFiles(full, base, out)
    else if (entry.isFile() && entry.name.endsWith('.ts')) out.push(relative(base, full))
  }
  return out.sort()
}

/**
 * 文件开头的 `//` 注释块（即署名头）：去掉注释符、把空白折叠成单空格，使跨行
 * 折叠的 tag（多个 P3-T17 头部把 `@ v4.19.4` 折到下一行）仍能匹配。遇到第一行
 * 既非注释也非空行即停止——正文深处的溯源行不算署名头，因此不能满足 c12。
 */
function signatureHeader(text) {
  const header = []
  for (const line of text.split('\n')) {
    if (line.startsWith('//') || line.trim() === '') header.push(line)
    else break
  }
  return header.join('\n').replace(/^\/\/ ?/gm, '').replace(/\s+/g, ' ')
}

function check(id, name, pass, detail = '') {
  return { id, name, pass: Boolean(pass), detail: String(detail) }
}

function hasAll(haystack, needles) {
  return needles.map((n) => haystack.includes(n)).every(Boolean)
}

/**
 * T5B2-O02 (假绿面 closed): the shape argument is a FAIL-LOUD dispatch, not a
 * silent filter. The known labels are exactly {'legacy','child-preset'} and the
 * argument is REQUIRED (CL-05, T12b-B1d single form): there is no default any
 * more, so an OMITTED argument is itself an unknown label and THROWS. Any other
 * label — 'CHILD-PRESET', 'auto', a typo, '', a number — used to fall through
 * `shape !== 'child-preset' → []` and switch the F1 new-shape guard silently OFF
 * (tester T5B2-O02: unknown shape → guard OFF, no tooth); it now THROWS, the same
 * fail-loud style as this gate's other dispatches (unrecognised platform gate,
 * ledger miss, unimported manifest). Every live call site names 'child-preset';
 * 'legacy' is passed only by the historical-negative fixtures.
 */
export function newShapeAgentPresetProblems(rows, shape) {
  if (shape !== 'legacy' && shape !== 'child-preset') {
    throw new Error(`newShapeAgentPresetProblems: unknown shape label ${JSON.stringify(shape)} — the known labels are 'legacy' and 'child-preset'; a mislabelled shape must not silently switch the new-shape F1 guard off`)
  }
  if (shape !== 'child-preset') return []
  const problems = []
  for (const row of flatten(rows)) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue
    if (row.name !== '@deepseek-ai/dsh-tool-subagent') continue
    const cfg = (row.config && typeof row.config === 'object' && !Array.isArray(row.config)) ? row.config : {}
    const label = `row ${String(row.id ?? '(no id)')} (toolName=${String(cfg.toolName ?? '?')})`
    if (typeof cfg.agentPreset !== 'string' || cfg.agentPreset.length === 0) {
      problems.push(`${label}: agentPreset is ${cfg.agentPreset === undefined ? 'ABSENT' : JSON.stringify(cfg.agentPreset)} — a new-shape delegation row without agentPreset spawns unrestricted (F1 bypass)`)
    }
    for (const banned of ['persona', 'toolFilter', 'backgroundMode']) {
      if (cfg[banned] !== undefined) {
        problems.push(`${label}: carries the banned new-shape key ${banned}`)
      }
    }
  }
  return problems
}

/** Flattens a row list including nested rows inside cordis:group configs. */
function flatten(rows) {
  const out = []
  for (const r of rows ?? []) {
    out.push(r)
    if (r && Array.isArray(r.config)) out.push(...flatten(r.config))
  }
  return out
}

// ── T5-B2 c31 — NEW-shape VISIBLE-TOOL-FACE derivation (plan §4.3 F1 加固) ──
// The plan's words: 静态门读**组合后的 agent 树 + Host global 工具层 + restriction
// 层**，断言 read-only/worker 子 agent 的真实可见工具名集合不含 10 个委派名、
// atlas 含、multimodal-looker 只含 read/read_image（含 global working_directory
// 在内也不得出现）——**不是读行配置的 toolFilter 自述**. The three inputs are
// therefore separate and every assertion below is a SET computation over them:
//   scoped   = the model-facing tool names a child preset's OWN rows mount
//              (the composition tree from `buildChildPresetDefinitions()`),
//   globals  = `HOST_GLOBAL_TOOL_NAMES` (registration below),
//   closure  = `restrictionFor(entry)` — allow closes to the allow list, deny
//              subtracts from scoped ∪ globals, orchestrator carries no layer.
// NO per-class visible set is hand-written: expectations come from
// `CLASS_TOOL_FS_CONFIG` (the class table), the roster row's own `allowTools`
// and `DELEGATION_TOOL_NAMES`. An unledgerved row package is LOUD, not empty.

/**
 * REGISTERED FIXED LIST (mainline ruling T5-B2 §1). The Host-global tool layer
 * is RUNTIME data: `dsh-base` mounts it at root, so omitting a child preset row
 * never removes it (plan §4.3 H-3). The authoritative enumeration is a real-boot
 * dump, which belongs to T5-B3 (零真实 boot in this batch, by ruling); this
 * static face carries the measured, named list from T1-B4 / T4-B2a / T4-B2b:
 *   working_directory   the only default root leak at rc.2 (N-T1)
 *   send_message        tool-subagent-control
 *   list_agents         tool-subagent-control
 *   wait_agent         tool-subagent-control (rc.2 addition)
 *   interrupt_agent   tool-subagent-control (base default-hidden)
 *   apply_patch       tool-fs (rc.2 F-10)
 * BOUNDARY, registered not hidden: a NEW upstream global tool, or a bundle
 * (`subagent_codex`/`subagent_claude_code`) being enabled, is NOT caught here —
 * the bundle-enabled pin test and the real-boot tool enumeration are the runtime
 * authority (plan §4.3 bundle-enabled 钉测; T5-B3).
 */
export const HOST_GLOBAL_TOOL_NAMES = Object.freeze([
  'working_directory',
  'send_message',
  'list_agents',
  'wait_agent',
  'interrupt_agent',
  'apply_patch',
])
export const HOST_GLOBAL_TOOL_NAMES_NOTE = 'OPEN (R2B3-06): fixed static enumeration; the real-boot tool dump pin is NOT yet wired anywhere — runtime pin belongs to T7/T12a, not attained here (T5-B3)'

/**
 * Which package owns each global name — the SHADOW rule of plan §4.3 H-3
 * ("子 preset 里挂同名插件才会 shadow"): a child that mounts the SAME package
 * re-registers those tools itself, so the Host-global copy is replaced by the
 * child's OWN knobs (`tool-fs: { applyPatch: false }` therefore removes
 * `apply_patch` from that child, and the deny entry for it is defence in
 * depth — plan §4.3 rc.2 bullet "第二道防线"). A name whose owner the child
 * does NOT mount stays visible until the restriction layer closes it — that is
 * exactly why the allowlist seat needs `allow`, not row absence.
 */
export const HOST_GLOBAL_SOURCE_PACKAGE = Object.freeze({
  working_directory: '@deepseek-ai/dsh-tool-working-directory',
  send_message: '@deepseek-ai/dsh-tool-subagent-control',
  list_agents: '@deepseek-ai/dsh-tool-subagent-control',
  wait_agent: '@deepseek-ai/dsh-tool-subagent-control',
  interrupt_agent: '@deepseek-ai/dsh-tool-subagent-control',
  apply_patch: '@deepseek-ai/dsh-tool-fs',
})

/** `tool-fs` config knob → the model-facing tool name that knob gates (rc.2 face). */
export const FS_KNOB_TO_TOOL = Object.freeze({
  read: 'read',
  readImage: 'read_image',
  write: 'write',
  edit: 'edit',
  applyPatch: 'apply_patch',
})

/**
 * The 0.2.0 tool-fs face when a row carries NO knobs (the LEGACY template's
 * `- id: tool-fs` with no config): read / read_image / write / edit are all on
 * and `apply_patch` does not exist yet (rc.2 F-10 introduced it).
 * HONEST SCOPE, stated as the code really behaves (T5-B3 R2-F-06 doc fix):
 * `collectScopedToolNames` consults this list for EVERY omitted knob, on BOTH
 * shapes (see the `cfg[knob] === undefined ? LEGACY_FS_DEFAULT_KNOBS…` line
 * below) — a NEW-shape row that omits a knob DOES silently take this fallback
 * in the name derivation. What makes the new-shape face safe is NOT the
 * absence of the fallback: it is the explicit-knob PROBLEM emitted separately
 * by the MUTATION-knob guard above (`… not explicit — the host default decides
 * the mutation face`), which turns every omitted MUTATION knob into a loud
 * FAIL even though the name derivation already fell back to this list. An
 * omitted READ knob takes the fallback quietly on both shapes by design (a
 * read tool is not the F1 boundary). Behaviour registered, not a defect; the
 * previous wording ("a NEW-shape row that omits a knob does NOT get this
 * fallback") overstated the guard and is corrected here.
 */
export const LEGACY_FS_DEFAULT_KNOBS = Object.freeze(['read', 'readImage', 'write', 'edit'])

/**
 * The MUTATION knobs (everything the class table exposes except the two read
 * knobs) — derived from `FS_KNOB_TO_TOOL`, so adding a knob there adds it to
 * the explicit-knob requirement here. These are the knobs whose absence would
 * let a host default decide the F1 boundary, so the new-shape face requires
 * every one of them to be written explicitly.
 */
export const MUTATION_FS_KNOBS = Object.freeze(
  Object.entries(FS_KNOB_TO_TOOL).filter(([knob]) => knob !== 'read' && knob !== 'readImage'),
)

/**
 * Row package → model-facing tool names; `fn(cfg)` when knobs decide the names.
 * Name precedent: scripts/prove-explore-toolfilter.mjs CONCERTO_TOOLS plus the
 * T4-B2a measured parent row (`list_agents`/`wait_agent`/`send_message`/
 * `interrupt_agent`). A package neither listed here nor in
 * `ROW_NO_TOOL_PROVIDER` is a ledger miss reported LOUD by
 * `collectScopedToolNames` — never treated as mounting nothing.
 */
const ROW_TOOL_FACE = new Map([
  ['@deepseek-ai/dsh-tool-fs', (cfg) => Object.entries(FS_KNOB_TO_TOOL)
    .filter(([knob]) => cfg[knob] === true)
    .map(([, name]) => name)],
  ['@deepseek-ai/dsh-tool-fs-search', () => ['glob', 'grep']],
  ['@deepseek-ai/dsh-tool-bash', () => ['bash']],
  ['@deepseek-ai/dsh-tool-pwsh', () => ['pwsh']],
  ['@deepseek-ai/dsh-tool-jobs', () => ['job_list', 'job_output', 'job_kill']],
  ['@deepseek-ai/dsh-tool-skill', () => ['skill']],
  ['@deepseek-ai/dsh-tool-goal', () => ['create_goal', 'get_goal', 'update_goal']],
  ['@deepseek-ai/dsh-tool-ask-user', () => ['ask_user_question']],
  ['@deepseek-ai/dsh-tool-todo', () => ['todo_write']],
  ['@deepseek-ai/dsh-tool-web', (cfg) => (cfg.fetch === true ? ['web_search', 'web_fetch'] : ['web_search'])],
  ['@deepseek-ai/dsh-tool-present', () => ['present']],
  ['@deepseek-ai/dsh-tool-subagent-control', () => ['send_message', 'list_agents', 'wait_agent', 'interrupt_agent']],
  // LEGACY-ONLY subpath row (`tool-subagent-list-agents`): 0.2.0 mounts it, the
  // NEW shape dropped it (T4-B2a: rc.2 exports has no `./list-agents`, the
  // parent row above already carries `list_agents` — zero functional loss).
  ['@deepseek-ai/dsh-tool-subagent-control/list-agents', () => ['list_agents']],
])

/** Rows that register NO model-facing tool (commands / prompts / infrastructure). */
const ROW_NO_TOOL_PROVIDER = new Set([
  '@deepseek-ai/dsh-persona',
  '@deepseek-ai/dsh-agent-instructions',
  '@deepseek-ai/dsh-skill-filesystem',
  '@deepseek-ai/dsh-command-goal',
  '@deepseek-ai/dsh-command-compact',
  '@deepseek-ai/dsh-compaction-basic',
  '@deepseek-ai/dsh-compaction-tool-result-pruner',
  'cordis:group',
])

/**
 * R2-F-01 (T5-B3): INDEPENDENT NAME LEDGER — the anti-self-reference pin for
 * `ROW_TOOL_FACE`. Every c31 assertion derives its expected names from the
 * SAME ledger the derivation reads, so renaming a ledger value
 * (ask_user_question → ask_user) moved BOTH sides of every comparison and the
 * gate stayed green (measured: full suite green under the mis-map). This list
 * breaks the circle: it is a hand-maintained copy of the model-facing name
 * roster of tests/omo-agents/roster-toolfilter-mechanism.test.ts's
 * `CONCERTO_TOOLS` (its :48-59 list, minus the delegation names — those are
 * boundary names pinned by c31, not ledger names), and
 * tests/omo-agents/concerto-static-child-preset.test.ts pins this copy
 * against the test's list NAME BY NAME, so a mis-map must be made in two
 * hand-maintained places to survive.
 * OPEN (D2 / R2B3-06): the host-global fixed list has **no runtime comparison
 * wired anywhere yet**. scripts/concerto-mode-probe.sh (FACE B, T5-B3) covers the
 * LIVE CHILD document only — its :2607 is an open NOTE(I-9); the probe issues NO
 * `definitions(agent)` dump comparison against THIS list. The real-machine pin of
 * the host-global roster is **OPEN** and belongs to **T7** (Host-global/bundle
 * assertions, phase6.5-tasks.md:268) and **T12a** (双形全链, :364-380) — NOT T9,
 * and NOT closed by this static gate. The standalone
 * .omo/evidence/p65t5/b3/raw/host-global-dump.json is independent evidence whose
 * globalOracle=[] (restrict THREW without inject): it documents the open face, it
 * is not a wired-in authority leg. Do not claim Host-global DoD closed.
 * SANCTIONED_EXTRAS names ledger entries the snapshot predates; anything else
 * appearing or disappearing is a ledger miss, reported LOUD.
 */
export const INDEPENDENT_MODEL_FACING_NAMES = Object.freeze([
  'read', 'write', 'edit', 'read_image', // tool-fs
  'glob', 'grep', // tool-fs-search
  process.platform === 'win32' ? 'pwsh' : 'bash', // tool-bash / tool-pwsh (platform pair, same rule as the test's SHELL)
  'job_list', 'job_output', 'job_kill', // tool-jobs
  'skill', // tool-skill
  'create_goal', 'get_goal', 'update_goal', // tool-goal
  'ask_user_question', // tool-ask-user
  'todo_write', // tool-todo
  'web_search', // tool-web
])
/** Ledger names the roster-toolfilter snapshot predates — allowed extras, named. */
export const SANCTIONED_LEDGER_EXTRAS = Object.freeze(['pwsh', 'web_fetch', 'present'])

/** The two platform gates the composition authors actually use (exact match). */
function platformDisabledExpr(expr) {
  if (typeof expr === 'boolean') return expr
  const src = (expr && typeof expr === 'object') ? expr.__jsExpr : undefined
  if (src === "process.platform === 'win32'") return process.platform === 'win32'
  if (src === "process.platform !== 'win32'") return process.platform !== 'win32'
  return null // unknown gate: reported, never silently read as "enabled"
}

/**
 * The scoped tool names a definition's OWN rows mount, with provenance
 * (tool name → row ids) so a FAIL names the row that mounted the tool. Groups
 * recurse. Pure: no registry, no filesystem, no runtime.
 */
export function collectScopedToolNames(rows, label = 'definition', explicitFsKnobs = false) {
  const names = new Set()
  const provenance = new Map()
  const problems = []
  for (const row of flatten(rows ?? [])) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue
    const rowId = String(row.id ?? '(no id)')
    const gate = platformDisabledExpr(row.disabled)
    if (gate === true) continue
    if (gate === null && row.disabled !== undefined) {
      problems.push(`row ${rowId}: unrecognised platform gate ${JSON.stringify(row.disabled)} — counted as ENABLED, register it`)
    }
    const pkg = String(row.name ?? '')
    if (pkg === '@deepseek-ai/dsh-tool-subagent') {
      const toolName = row.config && row.config.toolName
      if (typeof toolName === 'string' && toolName.length > 0) {
        names.add(toolName)
        provenance.set(toolName, [...(provenance.get(toolName) ?? []), rowId])
      } else {
        problems.push(`row ${rowId}: dsh-tool-subagent row carries no toolName`)
      }
      continue
    }
    const face = ROW_TOOL_FACE.get(pkg)
    if (face === undefined) {
      if (!ROW_NO_TOOL_PROVIDER.has(pkg)) {
        problems.push(`row ${rowId}: package ${JSON.stringify(pkg)} is NOT in the gate's tool-name ledger — its model-facing tools may not be assumed empty`)
      }
      continue
    }
    const cfg = (row.config && typeof row.config === 'object' && !Array.isArray(row.config)) ? row.config : {}
    if (pkg === '@deepseek-ai/dsh-tool-fs') {
      // NEW-shape face (`explicitFsKnobs`): every MUTATION knob must be written
      // — an omitted knob would let the host default decide the F1 boundary.
      // T5B2-O01 wording fix (rc.2 实测事实, per T3-B1 裁定⑤ / plan F-10 DoD-d
      // 更正): the pre-rc.2 guide's claim of a TRUE default for `applyPatch` is
      // WRONG for rc.2 — measured there, the tool-fs SCHEMA default is
      // `applyPatch:false` AND the base/standard preset writes it explicitly
      // false (q16-delta-probe D-B4-1). OMO still WRITES the explicit
      // `applyPatch:false` on every class (child-presets.ts class table), so
      // this explicit-knob requirement is unchanged — corrected fact, same net.
      // READ knobs may stay implicit
      // (worker/orchestrator rows omit `readImage`; a read tool is not the F1
      // boundary), so an absent knob there means the 0.2.0 default — where
      // `apply_patch` does not exist yet.
      if (explicitFsKnobs) {
        const unset = MUTATION_FS_KNOBS
          .filter(([knob]) => cfg[knob] !== false && cfg[knob] !== true)
          .map(([knob]) => knob)
        if (unset.length > 0) problems.push(`row ${rowId}: tool-fs knob(s) ${unset.join(', ')} not explicit — the host default decides the mutation face`)
      }
      for (const [knob, name] of Object.entries(FS_KNOB_TO_TOOL)) {
        const on = cfg[knob] === undefined ? LEGACY_FS_DEFAULT_KNOBS.includes(knob) : cfg[knob] === true
        if (!on) continue
        names.add(name)
        provenance.set(name, [...(provenance.get(name) ?? []), rowId])
      }
      continue
    }
    for (const name of face(cfg)) {
      names.add(name)
      provenance.set(name, [...(provenance.get(name) ?? []), rowId])
    }
  }
  return { names, provenance, problems }
}

/**
 * The REAL visible tool-name set of one child (plan §4.3 F1 加固 wording):
 *   globalsInScope = Host-global names whose OWNING package the child does NOT
 *                    mount itself (same-package row shadows the global copy)
 *   allow → visible = allow ∩ (scoped ∪ globalsInScope)  (T1-B4: allow is the
 *                     closure, it also covers late-registered globals)
 *   deny  → visible = (scoped ∪ globalsInScope) − deny
 *   none  → visible = scoped ∪ globalsInScope           (orchestrator keeps delegating)
 */
export function deriveVisibleToolFace(def, restriction, explicitFsKnobs = true) {
  const scoped = collectScopedToolNames(def && def.plugins, `preset ${String((def && def.id) ?? '(no id)')}`, explicitFsKnobs)
  const mountedPackages = new Set(flatten((def && def.plugins) ?? [])
    .filter((r) => r && typeof r === 'object' && !Array.isArray(r))
    .filter((r) => platformDisabledExpr(r.disabled) !== true)
    .map((r) => String(r.name ?? '')))
  const globalsInScope = HOST_GLOBAL_TOOL_NAMES.filter((n) => !mountedPackages.has(HOST_GLOBAL_SOURCE_PACKAGE[n]))
  const visible = new Set([...scoped.names, ...globalsInScope])
  const allow = (restriction && Array.isArray(restriction.allow)) ? restriction.allow : undefined
  const deny = (restriction && Array.isArray(restriction.deny)) ? restriction.deny : undefined
  if (allow !== undefined) {
    for (const n of [...visible]) if (!allow.includes(n)) visible.delete(n)
  } else if (deny !== undefined) {
    for (const n of deny) visible.delete(n)
  }
  return {
    visible: [...visible].sort(),
    scoped: [...scoped.names].sort(),
    globalsInScope,
    provenance: scoped.provenance,
    problems: scoped.problems,
    restriction: restriction ?? null,
  }
}

/**
 * Per-seat assertions over the derived faces. Expectations are DERIVED, never
 * literals: mutation names from `classTable[class]` false knobs, delegation names
 * from `delegationNames`, the looker allow from the roster row's own
 * `allowTools`; a deny name must be justified by one of those or by
 * `rc2Deny`. Tampered input (delegation row re-added to a child, restriction
 * layer dropped) makes this list non-empty — the DoD negative arms.
 */
export function childSeatFaceProblems(defs, entries, tables = {}) {
  const classTable = tables.classTable ?? {}
  const rc2Deny = tables.rc2Deny ?? []
  const delegationNames = tables.delegationNames ?? []
  const problems = []
  for (const entry of entries ?? []) {
    const def = (defs ?? []).find((d) => d && d.id === entry.presetId)
    if (!def) { problems.push(`seat ${entry.id}: child preset definition ${entry.presetId} was not built`); continue }
    const face = deriveVisibleToolFace(def, entry.restriction ?? null)
    problems.push(...face.problems.map((p) => `seat ${entry.id}: ${p}`))
    const label = `seat ${entry.id} (${entry.class} / ${entry.presetId})`
    if (entry.class === 'orchestrator') {
      const missing = delegationNames.filter((n) => !face.visible.includes(n))
      if (missing.length > 0) problems.push(`${label}: the orchestrator is MISSING delegation tool(s) ${missing.join(', ')}`)
      if (face.restriction !== null) problems.push(`${label}: the orchestrator carries a restriction layer ${JSON.stringify(face.restriction)} (plan §4.3: none)`)
      continue
    }
    const leaked = delegationNames.filter((n) => face.visible.includes(n))
    if (leaked.length > 0) {
      problems.push(`${label}: delegation tool(s) VISIBLE ${leaked.join(', ')} `
        + `(mounted by row(s) ${leaked.map((n) => (face.provenance.get(n) ?? ['<host-global>']).join('+')).join(', ')}; `
        + `restriction=${JSON.stringify(face.restriction)}) — a child delegation row was re-added or the restriction layer was dropped`)
    }
    if (entry.class === 'read-only' || entry.class === 'worker') {
      const fsCfg = classTable[entry.class] ?? {}
      const offKnobNames = Object.entries(FS_KNOB_TO_TOOL).filter(([knob]) => fsCfg[knob] === false).map(([, n]) => n)
      const mutated = offKnobNames.filter((n) => face.visible.includes(n))
      if (mutated.length > 0) problems.push(`${label}: mutation tool(s) VISIBLE ${mutated.join(', ')} — the class table turns these knobs false`)
      const deny = face.restriction?.deny ?? []
      if (deny.length === 0) problems.push(`${label}: no restriction deny set — the Host global delegation layer is unrestricted`)
      // COVERAGE, in both directions: the deny layer must NAME the whole
      // delegation face (plan §4.3) and every rc.2 name (F-10); a name outside
      // the union of those roster-derived sets is an addition the roster never
      // authorised. (`write`/`edit` are legitimately absent here — the child's
      // OWN tool-fs row knobs close them, checked above.)
      const missingDelegation = delegationNames.filter((n) => !deny.includes(n))
      if (missingDelegation.length > 0) problems.push(`${label}: deny omits delegation name(s) ${missingDelegation.join(', ')}`)
      const missingRc2 = rc2Deny.filter((n) => !deny.includes(n))
      if (missingRc2.length > 0) problems.push(`${label}: deny omits rc.2 name(s) ${missingRc2.join(', ')}`)
      const outside = deny.filter((n) => !delegationNames.includes(n) && !rc2Deny.includes(n))
      if (outside.length > 0) problems.push(`${label}: deny name(s) ${outside.join(', ')} are in neither the delegation list nor RC2_DENY_TOOL_NAMES`)
    }
    if (entry.class === 'allowlist') {
      const want = [...(entry.allowTools ?? [])].sort()
      const extra = face.visible.filter((n) => !want.includes(n))
      const missing = want.filter((n) => !face.visible.includes(n))
      if (extra.length > 0 || missing.length > 0) {
        problems.push(`${label}: visible = [${face.visible.join(', ')}] (want exactly [${want.join(', ')}] = the roster row's own allowTools; `
          + `host-global leak among the extras: ${extra.filter((n) => HOST_GLOBAL_TOOL_NAMES.includes(n)).join(', ') || 'none'})`)
      }
    }
  }
  return problems
}

/**
 * Structural guard over the NEW-shape composition tree (the gate-6 side of the
 * T5-B2 negatives): every child carries its OWN persona row and a tool-fs row
 * that shadows the Host global one; delegation rows live ONLY on the orchestrator;
 * every delegation row binds a declared preset id and none of the banned keys.
 */
export function newShapeCompositionProblems(defs, entries) {
  const problems = []
  const declared = new Set((defs ?? []).map((d) => String(d && d.id)))
  for (const def of defs ?? []) {
    const label = `preset ${String(def && def.id)}`
    if (!def || !Array.isArray(def.plugins)) { problems.push(`${label}: no plugin rows`); continue }
    if (!def.plugins.some((r) => r && r.name === '@deepseek-ai/dsh-persona')) {
      problems.push(`${label}: no persona row — a child that inherits its persona is the F1 bypass`)
    }
    if (!def.plugins.some((r) => r && r.name === '@deepseek-ai/dsh-tool-fs')) {
      problems.push(`${label}: no tool-fs row — the Host global tool-fs is not shadowed (plan §4.3 H-3)`)
    }
    const seat = (entries ?? []).find((e) => e.presetId === def.id)
    for (const row of flatten(def.plugins)) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue
      if (row.name !== '@deepseek-ai/dsh-tool-subagent') continue
      const rowId = String(row.id ?? '(no id)')
      if (seat && seat.class !== 'orchestrator') {
        problems.push(`${label}: a ${seat.class} child mounts delegation row ${rowId} — the delegation tools come back (F1 bypass)`)
      }
      problems.push(...newShapeAgentPresetProblems([row], 'child-preset').map((p) => `${label} ${p}`))
      const target = row.config && row.config.agentPreset
      if (typeof target === 'string' && target.length > 0 && !target.startsWith('__OMO_') && !declared.has(target)) {
        problems.push(`${label} row ${rowId}: agentPreset ${target} is not a declared child preset id`)
      }
    }
  }
  return problems
}

/** The six c31 records — one per assertion of the new-shape visible-face family. */
export const C31_ASSERTIONS = [
  ['c31.1', 'new-shape composition tree: every child carries its own persona + tool-fs shadow, delegation rows only on the orchestrator, every target declared'],
  ['c31.2', 'derived read-only seats: no delegation tool, no mutation tool, the Host-global layer survives only through what the restriction deny does not name'],
  ['c31.3', 'derived worker seats: write/edit visible per the class table, no delegation tool survives'],
  ['c31.4', 'derived orchestrator (atlas): all delegation tools visible, no restriction layer applied'],
  ['c31.5', 'derived allowlist (multimodal-looker): visible face is EXACTLY the roster allowTools; the global working_directory is absent'],
  ['c31.6', 'the layers are live inputs: dropping the restriction layer or the Host-global layer flips the derived sets red (non-vacuous)'],
]
const C31_NAMES = new Map(C31_ASSERTIONS)

// ── FIX-C09: c09 的逐字比对机构 ────────────────────────────────────────────────
// 三条设计约束，都是为了让这道门**只会因真实漂移而红**：
//   1. **切块按标题行，绝不写死行号**——`-current/preset/agent.cordis.yml` 是
//      手工维护的归档，行号天然会位移（D19 那轮就位移过一次）；锚在标题上，
//      位移不打红门，内容漂移才打。
//   2. **归一化只剥行首空白**——缩进 0（源 markdown）/ 6（conductor block scalar）
//      / 10（explore block scalar）是 YAML 排版差异，不是内容差异；column 0 之后
//      的正文一个字符都不改，逐字节比。
//   3. **同一标题出现的每一块都比对**——复制一份第二块（无论源侧还是副本侧）都
//      必须同样逐字，否则那块未比对的副本就是静默漂移面。
const POLICY_HEADING_ANTI_PATTERNS = '## Anti-Patterns (BLOCKING violations)'

/** ATX 标题行（行首至多 3 空格才是标题；block scalar 里的更深缩进不是）。 */
const ATX_HEADING_RE = /^ {0,3}#{1,6}\s/

/**
 * Every slice of `text` sitting under a line whose TRIMMED content equals
 * `heading`, running to the next ATX heading (or end of text). Returns `[]`
 * when the heading never appears — the caller FAILs on empty, never skips.
 *
 * FIX-C09-R2 (评审 B NIT-3) — an ASYMMETRY, documented and NOT changed here:
 * the START match is trim-equality (any indentation of the section's own
 * heading is accepted), while the END match is the ATX rule `^ {0,3}#{1,6}\s`
 * (a heading indented 4+ spaces is NOT a heading). So a deeply-indented later
 * heading would end no slice, and the slice would run to the end of the text.
 * That is unreachable under today's premise, which the shipped archive holds:
 * every persona here arrives through a YAML block scalar, and the parser
 * removes the block's indentation indent, so every heading inside a rendered
 * persona sits at column 0 — matching both rules alike. If a future renderer
 * ever keeps indentation inside its strings, re-open this: the slices would
 * then swallow everything below the section and the body comparison would
 * report a divergence the fix has to locate in the renderer, not in the prose.
 */
function slicePolicySections(text, heading) {
  const lines = String(text ?? '').split('\n')
  const blocks = []
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() !== heading) continue
    let end = lines.length
    for (let j = i + 1; j < lines.length; j++) {
      if (ATX_HEADING_RE.test(lines[j])) { end = j; break }
    }
    blocks.push(lines.slice(i + 1, end))
  }
  return blocks
}

/** `- **Category**: description` — the ONE canonical bullet shape of this section. */
const POLICY_BULLET_RE = /^-\s*\*\*[^*]+\*\*:/

/**
 * A line that OPENS a dash list (`- …`, `-` alone, `-\t…`). Every bullet of
 * this section must additionally match POLICY_BULLET_RE; a line that matches
 * THIS one and not that one is shape drift. FIX-C09-R2 (评审 B 的 B12 腿实证过
 * 这个洞): the bullet arms only ever LOOK at canonical bullets, so a line of
 * shape `- Warning: …` added to the source is invisible to them — it is in no
 * bullet set on either side, so both sides still "match". Without a shape guard
 * such a line is silently dropped from every comparison, which is exactly the
 * quiet surface this gate exists to close, so the source side FAILs on it.
 */
const POLICY_DASH_ITEM_RE = /^-(?:\s|\t|$)/

/** `- **Category**: description` bullet lines, DE-INDENTED only (see above). */
function policyBullets(bodyLines) {
  return (bodyLines ?? [])
    .map((line) => line.replace(/^[ \t]+/, ''))
    .filter((line) => POLICY_BULLET_RE.test(line))
}

/**
 * FIX-C09-R2 (评审 B MAJOR-1，方案 (a)) — the COMPLEMENT of policyBullets:
 * every remaining line of a section body, DE-INDENTED only, IN ORDER. That is
 * the section's prose (the "Wording gradient: …" paragraph today) plus any dash
 * line that is not a canonical bullet. Before this round c09 compared the
 * bullet SETS only, so rewording, reflowing or deleting the prose left the
 * bullets untouched and the gate green (评审 B 的 B11 腿). The two arms now
 * partition the body with no line left unwatched: a line is either a canonical
 * bullet (comparePolicyBullets) or part of this rest (comparePolicyBody).
 *
 * ONE extra normalization beyond de-indent, stated here because it is the only
 * one: BLANK LINES AT THE VERY END OF THE BODY are trimmed from BOTH sides.
 * The source markdown file ends with a newline (so its split leaves one trailing
 * empty line) while the shipped personas carry `|-` block scalars, whose strip
 * chomping removes exactly that empty line — a container property, not content
 * (亲验：the only difference between the source and either persona today was
 * that trailing empty line).
 *
 * FIX-C09-R3 (评审 B MINOR-1) — the order of these two passes IS the contract,
 * and R2 had it backwards. R2 filtered the bullets out FIRST and trimmed the
 * tail SECOND, which dragged the blank line SEPARATING the prose from the first
 * bullet down to the end of the sequence and trimmed it away there. Consequence,
 * measured by 评审 B: a source that gains that one separator line against copies
 * that never moved stayed GREEN — the drift was swallowed by the normalization
 * that is supposed to be the only permitted one. Trimming the BODY first (so
 * the tail trim can only ever reach the EOF empty line, because the last element
 * it meets is a bullet) and filtering the bullets SECOND puts that separator
 * back inside the compared sequence, where it belongs: it is paragraph structure,
 * not container layout. Blank lines INSIDE the prose keep participating exactly as
 * before; a trailing empty line at EOF stays permitted on the source side alone,
 * because that is the one difference YAML strip chomping erases.
 */
function policyBodyRest(bodyLines) {
  const body = (bodyLines ?? []).map((line) => line.replace(/^[ \t]+/, ''))
  while (body.length > 0 && body[body.length - 1] === '') body.pop()
  return body.filter((line) => !POLICY_BULLET_RE.test(line))
}

/**
 * Body-level verbatim comparison (FIX-C09-R2): the source's non-bullet lines
 * against one rendered block's, byte for byte and in order. Reports the FIRST
 * divergence only — located by non-bullet body line number, then named: a
 * length difference quotes the substantive line(s) that are missing or extra
 * (blank lines aside, so an empty paragraph separator is never reported as
 * "the dropped line"), and an equal-length difference reuses the same
 * EXPECTED/ACTUAL character window the bullet arm uses. The FAIL banner thus
 * reads like the existing c09 output instead of dumping two whole sections.
 */
function comparePolicyBody(wantRest, gotRest, site, blockIndex, blockTotal) {
  if (wantRest.join('\n') === gotRest.join('\n')) return []
  const where = blockTotal > 1 ? `${site} — Anti-Patterns block ${blockIndex + 1}/${blockTotal}` : site
  const n = Math.max(wantRest.length, gotRest.length)
  let i = 0
  while (i < n && (wantRest[i] ?? null) === (gotRest[i] ?? null)) i++
  const head = `${where}: the NON-BULLET body (prose, plus any dash line outside the canonical "- **Category**:" shape) under its "${POLICY_HEADING_ANTI_PATTERNS}" heading is NOT verbatim against the single source of truth ${relative(REPO_ROOT, ANTI_PATTERNS_MD)} — first difference at non-bullet body line ${i + 1} (source ${wantRest.length} line(s), copy ${gotRest.length})`
  // The RAW slice is what every test in this function reads; JSON.stringify runs
  // ONLY at display time (FIX-C09-R3, 评审 B MINOR-2 — see the extra branch).
  const substantive = (lines, from) => lines.slice(from).filter((l) => l !== '').slice(0, 3)
  const quoted = (lines) => lines.map((l) => JSON.stringify(l))
  const shapeClause = (lines) => (lines.some((l) => POLICY_DASH_ITEM_RE.test(l))
    ? ' — and the copy renders it as a NON-CANONICAL dash line, outside the "- **Category**: description" shape this section is allowed to hold' : '')
  if (gotRest.length < wantRest.length) {
    const missing = substantive(wantRest, i)
    const named = missing.length > 0 ? `[${quoted(missing).join(', ')}]` : '[BLANK separator line(s) — the only thing there]'
    return [`${head} — the copy ENDS ${wantRest.length - gotRest.length} line(s) short of the source; the source has these there (blank separators aside): ${named}`]
  }
  if (gotRest.length > wantRest.length) {
    // FIX-C09-R3 (评审 B MINOR-2): the shape test reads `rawExtra`, the RAW
    // slice. R2 handed `shapeClause` the already-JSON.stringify'd output of
    // `substantive`, so every element began with a `"` character, `^-` could not
    // match, and the shape clause this branch exists to print was dead code: a
    // copy running ahead of the source with `- Warning: …` quoted the line but
    // never named its shape.
    const rawExtra = substantive(gotRest, i)
    // FIX-C09-R4 (评审 B MINOR-2): the copy side gets the SAME explicit fallback the missing side already carries — `substantive` filters blanks out, so when the one extra line IS that blank separator, `rawExtra` is empty and this message used to end with a bare `[]` (zero information at the exact moment the gate is right).
    const named = rawExtra.length > 0 ? `[${quoted(rawExtra).join(', ')}]` : '[BLANK separator line(s) — the only thing there]'
    return [`${head} — the copy carries ${gotRest.length - wantRest.length} line(s) the source never had: ${named}${shapeClause(rawExtra)}`]
  }
  return [`${head} — ${bulletDivergence(wantRest[i], gotRest[i])}${shapeClause([gotRest[i]])}`]
}

/** The `Category` of a normalized bullet, or `(uncategorised)` for the report. */
function bulletCategory(bullet) {
  const m = String(bullet).match(/^-\s*\*\*([^*]+)\*\*:/)
  return m ? m[1] : '(uncategorised)'
}

/** 期望/实际差异摘要：首个分歧字符位置 + 两侧窗口，不打印整条 bullet 以外的噪声。 */
function bulletDivergence(want, got) {
  let i = 0
  while (i < want.length && i < got.length && want[i] === got[i]) i++
  const cut = (s) => JSON.stringify(s.slice(Math.max(0, i - 20), i + 60))
  return `first difference at character ${i + 1} of the line — EXPECTED ${cut(want)} ACTUAL ${cut(got)} (expected ${want.length} chars, actual ${got.length} chars)`
}

/**
 * The verbatim comparison itself: ONE source bullet set against ONE rendered
 * block, reporting every problem as a named, localized string so the FAIL
 * banner says WHICH bullet at WHICH site and what the difference is.
 * Arms, strongest-first: a copy that changed a word (same category, different
 * body), a copy that dropped a bullet, a copy that added one the source never
 * had, and a copy whose bullets are all present but reordered.
 */
function comparePolicyBullets(want, got, site, blockIndex, blockTotal) {
  const problems = []
  const where = blockTotal > 1 ? `${site} — Anti-Patterns block ${blockIndex + 1}/${blockTotal}` : site
  if (got.length === 0) {
    return [`${where} carries 0 anti-pattern bullets under its "${POLICY_HEADING_ANTI_PATTERNS}" heading — the comparison would be vacuous, so an empty copy FAILs rather than passing empty`]
  }
  // Multiset diff, so a duplicated bullet cannot hide behind a matching first copy.
  const pool = [...got]
  const unmatchedWant = []
  for (const bullet of want) {
    const at = pool.indexOf(bullet)
    if (at < 0) unmatchedWant.push(bullet)
    else pool.splice(at, 1)
  }
  // A dropped bullet and a reworded bullet look identical until paired by
  // category: same category present on both sides = a WORD changed, not a line lost.
  const reworded = []
  const dropped = []
  for (const bullet of unmatchedWant) {
    const cat = bulletCategory(bullet)
    const at = pool.findIndex((x) => bulletCategory(x) === cat)
    if (at < 0) dropped.push(bullet)
    else reworded.push([bullet, pool.splice(at, 1)[0]])
  }
  for (const [want1, got1] of reworded) {
    problems.push(`${where}: bullet **${bulletCategory(want1)}** is NOT verbatim — ${bulletDivergence(want1, got1)}`)
  }
  for (const bullet of dropped) {
    problems.push(`${where}: the source bullet **${bulletCategory(bullet)}** is ABSENT from the rendered copy (${want.length} bullets expected in the source, ${got.length} present) — ${JSON.stringify(bullet)}`)
  }
  for (const bullet of pool) {
    problems.push(`${where}: bullet **${bulletCategory(bullet)}** exists in the rendered copy but NOT in the single source of truth ${relative(REPO_ROOT, ANTI_PATTERNS_MD)} (${got.length} present, ${want.length} in the source) — the hand-maintained copy has drifted ahead: ${JSON.stringify(bullet)}`)
  }
  if (reworded.length === 0 && dropped.length === 0 && pool.length === 0 && want.join('\n') !== got.join('\n')) {
    const at = want.findIndex((b, i) => b !== got[i])
    problems.push(`${where}: all ${want.length} source bullets are present verbatim but the ORDER differs — position ${at + 1} wants **${bulletCategory(want[at])}**, the copy renders **${bulletCategory(got[at] ?? '(absent)')}**`)
  }
  return problems
}

/**
 * The FIVE surviving c10 assertion records (P2-T20; T12b-B1d single-form
 * retirement): ONE result per DoD-c assertion class that survives the legacy
 * trio removal. RETIRED here as a batch, with the census re-pinned to prove
 * the deletion intentional (the census FAILs if a retired id re-emits, and
 * RE-T10-RETIRED below names each retired id at the census): c10.3 (12-row
 * legacy group census — the child group is 11 rows by design, audited by
 * c31.1), c10.4 (per-row backgroundMode=continuable / persona / agentOptions
 * trio binding — no child row carries that trio; agentPreset binding is c30),
 * c10.5 / c10.6 / c10.8 (legacy per-class deny/deny/allow filter shapes —
 * the child restriction face is c31.2…c31.5). The block's own pre-T12b
 * banner read 'until T12b'; T12b is now.
 */
export const C10_ASSERTIONS = [
  ['c10.1', 'live roster ①a: no generic delegation rows'],
  ['c10.2', 'live roster ①b: no product-provider rows'],
  ['c10.7', 'live roster ③c: orchestrator row carries NO toolFilter key'],
  ['c10.9', 'live roster ③e: per-class row census matches the roster'],
  ['c10.10', 'live roster ④: uniform roster maxDepth on every delegation row'],
]
const C10_NAMES = new Map(C10_ASSERTIONS)
// T12b-B1d: ids retired with the legacy trio. The census below FAILs if any
// of them re-appears in the emitted records — a half-revert cannot hide.
// Exported so the census companion test pins the list by name.
export const C10_RETIRED_IDS = Object.freeze(['c10.3', 'c10.4', 'c10.5', 'c10.6', 'c10.8'])

// ══ P7-T3 — c24's fixture-source readers and the child-lift write-face audit ══
//
// HOISTED OUT OF c24 as pure exports (no fs, no globals) so the gate's judgement
// and the vitest face in `tests/omo-agents/concerto-static-child-preset.test.ts`
// are literally the SAME code — the T5-B2 same-code discipline, applied to c24
// after p65t12b/del-r2 F-1 measured that "legal lift + a second undeclared write"
// stayed 44/44 GREEN with nothing but the static gate to catch it.
//   · stripJsComments — de-commenting, run BEFORE any structural read: a comment
//     can never satisfy a check and can never be counted as a write;
//   · jsFunctionBody — the brace/string-matched body c24 reads a fixture through;
//   · c24ChildLiftWriteFace — the child-face write accounting for ONE fixture
//     body: recognised worker-lift pair → one reconcilable write; unrecognised
//     child-face spelling → LOUD; recognised body with a SECOND `writeFileSync(`
//     → LOUD with the count named (the F-1 reversal).

/** Strip line and block comments; string contents are never touched. */
export function stripJsComments(src) {
  let out = ''
  let quote = null
  let inBlock = false
  for (let k = 0; k < src.length; k += 1) {
    const ch = src[k]
    const next = src[k + 1]
    if (inBlock) {
      if (ch === '*' && next === '/') { inBlock = false; k += 1 }
      else if (ch === '\n') out += '\n'
      continue
    }
    if (quote !== null) {
      out += ch
      if (ch === '\\') { out += next ?? ''; k += 1 }
      else if (ch === quote) quote = null
      continue
    }
    if (ch === '/' && next === '*') { inBlock = true; k += 1; continue }
    if (ch === '/' && next === '/') {
      while (k < src.length && src[k] !== '\n') k += 1
      out += '\n'
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') quote = ch
    out += ch
  }
  return out
}

/** The `{ … }` body of `function name(` — string-aware brace matching, or null. */
export function jsFunctionBody(src, name) {
  const start = src.indexOf(`function ${name}(`)
  if (start < 0) return null
  const open = src.indexOf('{', start)
  if (open < 0) return null
  let depth = 0
  let quote = null
  for (let k = open; k < src.length; k += 1) {
    const ch = src[k]
    if (quote !== null) {
      if (ch === '\\') k += 1
      else if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue }
    if (ch === '{') depth += 1
    else if (ch === '}') {
      depth -= 1
      if (depth === 0) return src.slice(open + 1, k)
    }
  }
  return null
}

/**
 * c24's child-carrier-LIFT accounting for ONE fixture body (the body may arrive
 * raw — it is de-commented here, so a comment-disguised write counts as nothing).
 * Returns `{ problems, writes, writeSyncCount }`:
 *  · the EXACT worker-lift spelling (`toolFsRow(entry.class)` → `entry.id ===
 *    'prometheus' ? 'worker' : entry.class`, written by a replace()+writeFileSync
 *    pair) contributes the single write c24 can reconcile 1:1 — `toolFilter.deny
 *    → null`. This recognition arm is byte-for-byte the T12b-B1e one;
 *  · P7-T3 (F-1 reversal): inside a RECOGNISED body every `writeFileSync(` is
 *    enumerated, and a count > 1 is LOUD — the extra child-face write cannot
 *    ride the recognised pair undeclared;
 *  · a body that touches the child face without the exact spelling stays LOUD
 *    (unchanged), which is also what reddens a lift that lost its write.
 * RESIDUAL BOUNDARY, stated not pretended away: the enumeration is the
 * `writeFileSync(` literal over the de-commented body, so a second write spelled
 * `appendFileSync`/`writeFile`/`createWriteStream`/`openSync`, or performed
 * inside a helper the fixture calls, is NOT counted here.
 */
export function c24ChildLiftWriteFace(body, fixtureName) {
  const clean = stripJsComments(body)
  const writeSyncCount = (clean.match(/writeFileSync\s*\(/g) ?? []).length
  const touchesChildFace = /child-presets\.ts/.test(clean)
  const recognised = touchesChildFace
    && writeSyncCount > 0
    && /toolFsRow\(entry\.class\)/.test(clean)
    && /entry\.id === 'prometheus' \? 'worker' : entry\.class/.test(clean)
  const problems = []
  const writes = []
  if (recognised) {
    writes.push({ key: 'toolFilter.deny', after: null })
    if (writeSyncCount > 1) {
      problems.push(`fixture \`${fixtureName}\` performs ${writeSyncCount} \`writeFileSync(\` call(s) in a recognised child-lift body — c24 reconciles ONLY the exact replace()+writeFileSync worker-lift pair against the declared \`toolFilter.deny → null\`, so ${writeSyncCount - 1} further write(s) in that body ride the recognised pair undeclared and uncompared — declare every write or split the fixture (p65t12b/del-r2 F-1)`)
    }
  } else if (touchesChildFace && (writeSyncCount > 0 || /toolFsRow\(/.test(clean))) {
    problems.push(`fixture \`${fixtureName}\` touches child-presets.ts / toolFsRow without the exact recognised worker-lift spelling — an unrecognized child-face write cannot be reconciled against a declaration`)
  }
  return { problems, writes, writeSyncCount }
}

async function run() {
  const results = []
  let agentRows = null
  let presetDoc = null
  let compat = null

  // c01 — both preset YAMLs parse in the dsh dialect.
  try {
    agentRows = await loadYamlDialect(AGENT_YML)
    presetDoc = await loadYamlDialect(PRESET_YML)
    results.push(check('c01', 'preset YAML parses', Array.isArray(agentRows) && presetDoc && typeof presetDoc === 'object',
      `${AGENT_YML.replace(REPO_ROOT + '/', '')} (${agentRows.length} rows) + preset.yml`))
  } catch (e) {
    results.push(check('c01', 'preset YAML parses', false, String(e.message ?? e)))
  }

  // c02 — the explore binding row keeps every guardrail (P-19 / AC-6).
  // (The row is nested inside the `delegation` cordis:group, hence flatten.)
  if (Array.isArray(agentRows)) {
    const flatRows = flatten(agentRows)
    const explore = flatRows.filter((r) => r && r.name === '@deepseek-ai/dsh-tool-subagent'
      && r.config && r.config.toolName === 'call_omo_explore')
    if (explore.length !== 1) {
      results.push(check('c02', 'explore binding row', false, `expected exactly 1 row, found ${explore.length}`))
    } else {
      const cfg = explore[0].config
      const deny = Array.isArray(cfg.toolFilter && cfg.toolFilter.deny) ? cfg.toolFilter.deny : []
      const problems = []
      if (cfg.provider !== 'spawn') problems.push(`provider=${cfg.provider} (want spawn)`)
      if (cfg.backgroundMode !== 'one-shot') problems.push(`backgroundMode=${cfg.backgroundMode} (want one-shot)`)
      if (!(cfg.agentOptions && cfg.agentOptions.provider === 'deepseek' && cfg.agentOptions.model === 'deepseek-flash')) {
        problems.push(`agentOptions=${JSON.stringify(cfg.agentOptions)} (want pi-ai deepseek route: provider deepseek, model deepseek-flash — the 0.2.x pi-ai catalog id; deepseek-v4-flash was the pre-T12b 0.1.x-era id)`)
      }
      for (const t of ['write', 'edit', 'call_omo_explore']) {
        if (!deny.includes(t)) problems.push(`toolFilter.deny missing "${t}"`)
      }
      if (cfg.maxDepth !== 1) problems.push(`maxDepth=${cfg.maxDepth} (want 1)`)
      results.push(check('c02', 'explore binding row', problems.length === 0, problems.join('; ') || 'spawn / one-shot / pi-ai route / deny [write, edit, call_omo_explore] / maxDepth 1'))
    }

    // c03 — call_omo_explore is the ONLY delegation path (AC-6 hardening).
    const toolNames = flatRows.map((r) => r && r.config && r.config.toolName).filter(Boolean)
    const ids = flatRows.map((r) => r && r.id).filter(Boolean)
    const banned = toolNames.filter((t) => t === 'subagent' || t === 'subagent_fork')
    const product = ids.filter((i) => i === 'tool-subagent-codex' || i === 'tool-subagent-claude-code')
    const delegation = agentRows.find((r) => r && r.id === 'delegation')
    const groupIds = delegation && Array.isArray(delegation.config) ? delegation.config.map((r) => r && r.id) : []
    const wantGroup = ['tool-subagent-control', 'tool-subagent-list-agents', 'tool-subagent-explore']
    const c03Problems = []
    if (banned.length > 0) c03Problems.push(`generic delegation tools present: ${banned.join(', ')}`)
    if (product.length > 0) c03Problems.push(`product rows present: ${product.join(', ')}`)
    if (JSON.stringify(groupIds) !== JSON.stringify(wantGroup)) c03Problems.push(`delegation group rows=${JSON.stringify(groupIds)} (want ${wantGroup.join(', ')})`)
    results.push(check('c03', 'single delegation path', c03Problems.length === 0, c03Problems.join('; ') || `delegation group = ${wantGroup.join(', ')}`))

    // c09 — persona shadow: hard blocks present, anti-patterns VERBATIM at every
    // rendered persona site of the shipped preset (today: two — conductor + explore).
    // The conductor's key is `prefix` (renamed from `text` at
    // dsh-v0.1.3-alpha.2 — docs/dsh-0.1.5-rc.1-review.md §2); reading the old
    // key here would have made this check silently vacuous rather than failing.
    //
    // FIX-C09 (D19-REVIEW §3 行 A 尾注：「c09 passing is NOT evidence of sync」
    // / §5c ⑤「verbatim-comparison gate remains open work」)：旧臂只做
    // `text.includes('## Anti-Patterns')`——删掉一条 bullet、把 `Never` 改成
    // `Never ever`，它照绿。真源是 `system-sections/anti-patterns.md`
    // （`system-prompt.ts:79-99` 在 apply 时现渲染，live 面天然同步），而
    // `-current/preset/agent.cordis.yml` 由 `install-concerto.sh:1014` 直接
    // curl 发出去、**没有任何脚本再生成它**——所以它是必须逐字钉住的第二工件。
    // 本臂因此是**双向**逐字比对：副本少一条红（源改了没跟上）、副本多一条红
    // （副本跑到源前面）、改一个词红、换顺序红。记录数不变：仍是这一条 c09，
    // 内部多断言全部汇入 c09Problems。
    //
    // FIX-C09-R2（评审 B MAJOR-1，方案 (a)）：上面那一轮把 body 一刀切成
    // 「bullet / 其余」两半，只有前半有门。于是源里改一个散文词（B 的 B11 腿）、
    // 加一条非规范 dash 行（B 的 B12 腿）都能穿过这道门而绿。本轮补上后半：
    // `policyBodyRest` 取「其余行」（去缩进、**先剥 body 末尾空行再滤 bullet**），
    // 〔R3 订正：次序已改为先剥尾再滤 bullet；R2 落地为相反次序〕
    // 逐字节、含行序地与源比对；源侧的非规范 dash 行由 SHAPE GUARD 当场具名红——它两半都不属于，
    // 不守就是静默蒸发面。记录数**仍不变**：新断言同样汇入 c09Problems。
    const conductor = agentRows.find((r) => r && r.id === 'persona')
    const exploreRow = flatRows.find((r) => r && r.config && r.config.toolName === 'call_omo_explore')
    const c09Problems = []

    // The single source of truth. Unreadable or bullet-less = FAIL, never skip:
    // a gate whose expectation is empty passes everything.
    let antiPatternsSource = ''
    try {
      antiPatternsSource = readFileSync(ANTI_PATTERNS_MD, 'utf8')
    } catch (e) {
      c09Problems.push(`the single source of truth ${relative(REPO_ROOT, ANTI_PATTERNS_MD)} could not be read: ${String(e.message ?? e)} — c09 has nothing to compare against, so it FAILs rather than falling back to the old inclusion-only arm`)
    }
    const sourceBlocks = antiPatternsSource === '' ? [] : slicePolicySections(antiPatternsSource, POLICY_HEADING_ANTI_PATTERNS)
    if (antiPatternsSource !== '' && sourceBlocks.length === 0) {
      c09Problems.push(`${relative(REPO_ROOT, ANTI_PATTERNS_MD)} carries no "${POLICY_HEADING_ANTI_PATTERNS}" heading — every expectation below would be empty, which is a vacuous PASS, so this FAILs`)
    }
    const want = sourceBlocks.length > 0 ? policyBullets(sourceBlocks[0]) : []
    if (antiPatternsSource !== '' && sourceBlocks.length > 0 && want.length === 0) {
      c09Problems.push(`${relative(REPO_ROOT, ANTI_PATTERNS_MD)}: its Anti-Patterns section holds 0 "- **Category**: description" bullets — the comparison would be vacuous`)
    }
    if (sourceBlocks.length > 1) {
      c09Problems.push(`${relative(REPO_ROOT, ANTI_PATTERNS_MD)} carries ${sourceBlocks.length} copies of "${POLICY_HEADING_ANTI_PATTERNS}" — the source itself has forked, so there is no longer ONE set to compare against`)
    }

    // FIX-C09-R2 (评审 B MAJOR-1): the source's non-bullet lines are the body
    // expectation, and the source's own SHAPES are guarded first. A dash line
    // outside the canonical bullet shape joins no bullet set, so no BULLET arm
    // can ever see it. The body arm CAN see it (it is one of the rest lines),
    // and today that is what fails a source-only shape edit — but only until a
    // copy mirrors the edit: a shape drift replicated on every face makes both
    // other arms green, which is exactly the silent surface the guard closes.
    // Named red, source side, before any site is compared.
    const wantRest = sourceBlocks.length > 0 ? policyBodyRest(sourceBlocks[0]) : []
    if (sourceBlocks.length > 0) {
      const sourceDeindented = sourceBlocks[0].map((line) => line.replace(/^[ \t]+/, ''))
      const shapeDrift = []
      sourceDeindented.forEach((line, i) => {
        if (POLICY_DASH_ITEM_RE.test(line) && !POLICY_BULLET_RE.test(line)) shapeDrift.push(`section body line ${i + 1}: ${JSON.stringify(line)}`)
      })
      if (shapeDrift.length > 0) {
        c09Problems.push(`${relative(REPO_ROOT, ANTI_PATTERNS_MD)}: its Anti-Patterns section holds ${shapeDrift.length} dash line(s) that do NOT match the canonical "- **Category**: description" shape [${shapeDrift.join(' | ')}] — no BULLET arm of this check can ever see such a line (it joins no bullet set on either side), and if the copies ever mirrored it the body arm would go green around it, so the SHAPE GUARD fails it HERE instead of letting the section quietly stop being a bullet list`)
      }
    }

    // Named sites: the two rendered blocks the installer ships, both REQUIRED.
    const c09Sites = [
      ['conductor persona prefix (row `persona` .config.prefix)', conductor && conductor.config && conductor.config.prefix],
      ['explore persona shadow (row `tool-subagent-explore` .config.persona)', exploreRow && exploreRow.config && exploreRow.config.persona],
    ]
    // Discovery arm: any OTHER row in the shipped preset whose config string
    // renders the same section (one level into `config`) is compared too, so a
    // third persona cannot join the shipped preset unsynced and unchecked.
    const namedRows = new Set([conductor, exploreRow])
    for (const r of flatRows) {
      const cfg = r && r.config
      if (!r || namedRows.has(r) || !cfg || typeof cfg !== 'object' || Array.isArray(cfg)) continue
      for (const [key, value] of Object.entries(cfg)) {
        if (typeof value === 'string' && value.includes(POLICY_HEADING_ANTI_PATTERNS)) {
          c09Sites.push([`row \`${r.id ?? '(no id)'}\` .config.${key}`, value])
        }
      }
    }

    const c09Compared = []
    for (const [site, text] of c09Sites) {
      if (typeof text !== 'string' || text.length === 0) {
        c09Problems.push(`${site} missing`)
        continue
      }
      if (!text.includes('## Hard Blocks')) {
        c09Problems.push(`${site} lacks the hard-blocks section`)
        continue
      }
      const blocks = slicePolicySections(text, POLICY_HEADING_ANTI_PATTERNS)
      if (blocks.length === 0) {
        c09Problems.push(`${site} lacks the "${POLICY_HEADING_ANTI_PATTERNS}" section`)
        continue
      }
      for (let bi = 0; bi < blocks.length; bi++) {
        const got = policyBullets(blocks[bi])
        // FIX-C09-R2: the bullet set and the rest of the body are compared by
        // two arms over a partition of the same slice — no line is unwatched.
        const gotRest = policyBodyRest(blocks[bi])
        c09Problems.push(...comparePolicyBullets(want, got, site, bi, blocks.length))
        c09Problems.push(...comparePolicyBody(wantRest, gotRest, site, bi, blocks.length))
        c09Compared.push(`${site.split(' (')[0]} block ${bi + 1}/${blocks.length} = ${got.length} bullets + ${gotRest.length} non-bullet line(s)`)
      }
    }
    results.push(check('c09', 'persona shadow — anti-pattern bullets VERBATIM against system-sections/anti-patterns.md at every rendered persona site', c09Problems.length === 0,
      c09Problems.length > 0
        ? c09Problems.join('; ')
        : `${want.length} anti-pattern bullets AND ${wantRest.length} non-bullet body line(s) (the prose of the section) of the single source of truth ${relative(REPO_ROOT, ANTI_PATTERNS_MD)} matched VERBATIM, bullet for bullet AND line for line AND in order, across ${c09Compared.length} rendered block(s) at ${c09Sites.length} persona site(s) of ${relative(REPO_ROOT, AGENT_YML)}: ${c09Compared.join('; ')} — bidirectional over BOTH halves of the body, which the two arms partition (an absent bullet, a copy that ran ahead of the source, a reworded bullet, a reordered bullet, a reworded / reflowed / DROPPED prose line and a copy carrying prose the source never had all FAIL here); normalization = DE-INDENT ONLY (layout 0/6/10 spaces is YAML block-scalar indentation, not content — every character after column 0 is compared unchanged), plus BLANK lines trimmed at the very END of the body on BOTH sides alike (the source .md ends with a newline while the personas are \`|-\` block scalars whose strip chomping drops exactly that empty line — container layout, not content); blank lines INSIDE the prose ARE compared, INCLUDING the blank line that SEPARATES the prose from the first bullet, and that holds only because the tail trim runs BEFORE the bullet filter (FIX-C09-R3: R2 filtered the bullets out first, which pulled that separator down to the end of the sequence and trimmed it as if it were container layout — a source gaining exactly that line against unmoved copies stayed green); interior blank lines are paragraph structure; blocks located by their "${POLICY_HEADING_ANTI_PATTERNS}" heading line, never by line number, and EVERY occurrence of that heading in a persona is compared; a dash line in the SOURCE that is not a canonical "- **Category**:" bullet FAILs on its own SHAPE GUARD, because it joins no bullet set and no bullet arm could ever see it; hard-blocks title containment retained as its own arm. RESIDUAL BOUNDARY, not claimed closed: this arm compares the IN-REPO shipped archive, not an installed profile (the installer curls a REMOTE tag — D19-REVIEW §3 行 A), the hard-blocks section stays title-inclusion-only, and the arm that DISCOVERS extra persona sites reads each row's \`config\` exactly ONE level deep (its own string values, NO recursion into nested objects or arrays), so a third copy rendered below that depth is outside its scan — today the heading occurs at exactly the two named sites`))
  }

  // c04 — the plugin artifact parses as a function body.
  let pluginSource = ''
  try {
    pluginSource = readFileSync(PLUGIN_JS, 'utf8')
  } catch (e) {
    results.push(check('c04', 'plugin parses', false, `cannot read ${PLUGIN_JS}: ${e.message}`))
  }
  if (pluginSource !== '') {
    try {
      // eslint-disable-next-line no-new-func
      new Function(pluginSource)
      results.push(check('c04', 'plugin parses (function body)', true, 'new Function() accepted the verbatim code.host artifact'))
    } catch (e) {
      results.push(check('c04', 'plugin parses (function body)', false, String(e.message ?? e)))
    }
    // c05 — structural markers that encode the guardrails.
    const markers = [
      "deny: ['write', 'edit', 'call_omo_explore']",
      'MAX_DEPTH = 1',
      'registerProvider(',
      'defineTool(',
      "'call_omo_explore'",
      "'concerto_verify'",
      "'concerto_demo'",
    ]
    const missing = markers.filter((m) => !pluginSource.includes(m))
    results.push(check('c05', 'plugin markers', missing.length === 0, missing.length === 0 ? 'triple-deny filter, depth cap, provider + 3 tool registrations' : `missing: ${missing.join(', ')}`))
  }

  // c06 — installer is valid bash.
  try {
    execFileSync('bash', ['-n', INSTALL_SH], { stdio: 'pipe' })
    results.push(check('c06', 'installer bash -n', true, 'scripts/install-concerto.sh parses'))
  } catch (e) {
    results.push(check('c06', 'installer bash -n', false, String(e.stderr || e.message || e)))
  }

  // c07 — installer TAG pin follows the compat matrix alias.
  try {
    compat = await loadYamlDialect(COMPAT_YML)
  } catch (e) {
    results.push(check('c07', 'installer TAG pin', false, `cannot read compat.yaml: ${e.message ?? e}`))
  }
  if (compat) {
    const installerText = readFileSync(INSTALL_SH, 'utf8')
    const m = installerText.match(/^TAG="\$\{CONCERTO_TAG:-([^}]+)\}"/m)
    const alias = compat.our && compat.our.tag_alias
    results.push(check('c07', 'installer TAG pin', Boolean(m && m[1] === alias),
      m ? `TAG=${m[1]} (compat alias ${alias})` : 'TAG= line not found'))
  }

  // c08 — preset identity.
  results.push(check('c08', 'preset identity', Boolean(presetDoc && presetDoc.name && presetDoc.description
    && String(presetDoc.name).length > 0 && String(presetDoc.description).length > 0),
    presetDoc ? `name="${presetDoc.name}"` : 'preset.yml unavailable (see c01)'))

  // ── c41/c42 — INSTALLER DP-1' EXACT-PIN GATE RENDER + NEGATIVE LEGS
  // (P6.5-T11-B1 §4.7 rulings 1–7; truth table RE-MIRRORED by F4 to DP-1',
  // ARB-4 D1-A owner ruling 2026-12-10). OFFLINE by construction:
  // OMO_INSTALL_FROM_LOCAL=1 (no network), stub `dsh --version` on PATH,
  // throwaway DSH_HOME under the system tmp, removed in the finally. Five arms,
  // the DP-1' truth table mirrored:
  //   exact-pin (0.2.2-rc.2, NO override): the ONLY default-path install —
  //     child row FIRST, concerto second; delegation row = exactly the five new
  //     keys; tool-fs applyPatch:false (F-10); MANAGED native-team overlay
  //     disabled:true ×2; zero prompt-variable bytes; boundary clauses on
  //     stdout (rulings 1/5); SILENT (no untested/override WARNING);
  //   refuse arms (0.2.0-rc.2 / 0.2.1-rc.5 / 0.2.2-stable / 0.2.9-rc.1, no
  //     override): named refusal — version + supported pin + the npm upgrade
  //     command — zero file written (DP-1' 全拒臂: 0.2.0-rc.x installs used to
  //     SUCCEED here; that was the ARB-4 R1-2 blocker);
  //   override-ceiling refusal (0.2.3-rc.1 + OMO_ALLOW_UNTESTED_DSH=1): even
  //     the override never passes TESTED_MAX — named refusal, zero writes;
  //   override green arm lives in c41.1 (0.2.2-rc.1 + override: installs the
  //     child shape LOUDLY, never legacy bytes).
  // c42 then MUTATES the rendered exact-pin text IN MEMORY and proves the SAME
  // checker goes red on every mutation — 负例腿必须能红, no installer byte moved.
  {
    const TMP = mkdtempSync(join(tmpdir(), 'p65t11-c41-'))
    let newShapeText = ''
    try {
      const runInstaller = (ver, label, allowUntested) => {
        const d = join(TMP, `stub-${label}`)
        mkdirSync(d, { recursive: true })
        writeFileSync(join(d, 'dsh'), '#!/bin/sh\necho "dsh ' + ver + '"\n')
        chmodSync(join(d, 'dsh'), 0o755)
        const home = join(TMP, `home-${label}`)
        const env = { ...process.env, HOME: home, DSH_HOME: join(home, '.dsh'),
          PATH: `${d}:${process.env.PATH}`, OMO_INSTALL_FROM_LOCAL: '1' }
        if (allowUntested) env.OMO_ALLOW_UNTESTED_DSH = '1'
        else delete env.OMO_ALLOW_UNTESTED_DSH
        const r = spawnSync('sh', [INSTALL_SH], { env, encoding: 'utf8', timeout: 120_000 })
        return { r, patchPath: join(home, '.dsh', 'profiles', 'web', 'cordis.patch.yml'),
          out: `${r.stdout ?? ''}${r.stderr ?? ''}` }
      }
      // The single checker — c41 runs it on the real file, c42 on mutations.
      const newShapeProblems = (text) => {
        const problems = []
        const iChild = text.indexOf('- id: preset-omo-explore')
        const iConcerto = text.indexOf('- id: preset-concerto')
        if (iChild < 0) problems.push('child preset row preset-omo-explore absent')
        if (iConcerto < 0) problems.push('preset-concerto row absent')
        if (iChild >= 0 && iConcerto >= 0 && iChild > iConcerto) problems.push('ROW ORDER: child preset must come BEFORE concerto')
        if (text.includes('{{')) problems.push('prompt-variable bytes {{ survive the new shape')
        if (/^[ \t]*toolFilter:/m.test(text)) problems.push('toolFilter key survives the new shape')
        if (/^[ \t]*backgroundMode:/m.test(text)) problems.push('backgroundMode key survives the new shape')
        if (/^[ \t]*suffix:/m.test(text)) problems.push('persona suffix key survives the new shape')
        // ZERO `persona:` KEYS anywhere — the persona lives in the child preset's
        // `prefix:` (its row is `id: persona`), and the delegation row must never
        // carry one back (ruling 1 / T4-B2b registration red). A re-injection is
        // named here at the static face.
        const personaKeys = text.match(/^[ \t]*persona:[ \t]*/gm) || []
        if (personaKeys.length !== 0) problems.push(`persona keys must number ZERO (persona rides the child preset's prefix), found ${personaKeys.length}`)
        if (!/^[ \t]*agentPreset:[ \t]*omo-explore[ \t]*$/m.test(text)) problems.push('agentPreset: omo-explore missing')
        if (!/^[ \t]*applyPatch:[ \t]*false[ \t]*$/m.test(text)) problems.push('tool-fs applyPatch:false missing (F-10)')
        if (!/^- id: agent-team\n {2}name: '@deepseek-ai\/dsh-agent-team'\n {2}disabled: true/m.test(text)) problems.push('MANAGED overlay agent-team disabled:true missing')
        if (!/^- id: tool-agent-team\n {2}name: '@deepseek-ai\/dsh-tool-agent-team'\n {2}disabled: true/m.test(text)) problems.push('MANAGED overlay tool-agent-team disabled:true missing')
        if ((text.match(/# OMO-INSTALLER:MANAGED native-team-disable/g) || []).length !== 2) problems.push('MANAGED overlay markers must number exactly 2')
        return problems
      }
      // Arm 1 — EXACT PIN, no override: the only default-path install (DP-1').
      const aExact = runInstaller('0.2.2-rc.2', 'exact', false)
      // Arms 2..4 — default-path named refusals (DP-1' 全拒臂): every non-pin
      // version, former-in-range or beyond, refused BEFORE any write. The
      // 0.2.0-rc.2 leg is the ARB-4 R1-2 version that used to INSTALL here.
      const refuseArms = ['0.2.0-rc.2', '0.2.1-rc.5', '0.2.2', '0.2.9-rc.1'].map(
        (v) => [v, runInstaller(v, `refuse-${v}`, false)])
      // Arm 5 — override above the ceiling: refuses even with the override set.
      const aOverRefuse = runInstaller('0.2.3-rc.1', 'override-above', true)
      const armProblems = []
      if (aExact.r.status !== 0) armProblems.push(`exact-pin arm exited ${aExact.r.status}: ${aExact.out.slice(-300)}`)
      if (/OMO_ALLOW_UNTESTED_DSH=1|dev override|not the exact-tested pin/.test(aExact.out)) armProblems.push("exact-pin arm printed an untested/override WARNING — the tested combination installs SILENTLY under DP-1'")
      for (const [v, a] of refuseArms) {
        if (a.r.status === 0) armProblems.push(`${v}: default arm INSTALLS but DP-1' REFUSES every non-pin version`)
        if (!a.out.includes(v)) armProblems.push(`${v}: refusal does not name the version`)
        if (!/npm i -g @deepseek-ai\/dsh@0\.2\.2-rc\.2/.test(a.out)) armProblems.push(`${v}: refusal missing the upgrade command npm i -g @deepseek-ai/dsh@0.2.2-rc.2`)
        if (!/nothing has been written/i.test(a.out)) armProblems.push(`${v}: refusal missing the zero-write sentence`)
        if (existsSync(a.patchPath)) armProblems.push(`${v}: refusal wrote cordis.patch.yml — refusal must write nothing`)
      }
      if (aOverRefuse.r.status === 0) armProblems.push('override-above arm installs but 0.2.3-rc.1 is above TESTED_MAX — the ceiling is absolute')
      if (!/above TESTED_MAX=0\.2\.2-rc\.2/.test(aOverRefuse.out)) armProblems.push('override-above: named refusal (above TESTED_MAX) not printed')
      if (existsSync(aOverRefuse.patchPath)) armProblems.push('override-above wrote cordis.patch.yml — refusal must write nothing')
      if (existsSync(aExact.patchPath)) {
        newShapeText = readFileSync(aExact.patchPath, 'utf8')
        armProblems.push(...newShapeProblems(newShapeText).map((p) => `exact-pin: ${p}`))
        for (const clause of ['NO restriction owner', 'apply_patch ABSENT', 'agent-team / tool-agent-team NOT adopted', 'bundle OPEN = NOT SUPPORTED']) {
          if (!aExact.out.includes(clause)) armProblems.push(`boundary clause missing from installer output: "${clause}"`)
        }
      } else armProblems.push('exact-pin arm produced no cordis.patch.yml')
      results.push(check('c41', "installer DP-1' exact-pin render + named refusals + override ceiling", armProblems.length === 0,
        armProblems.length === 0
          ? 'arms green: exact-pin(0.2.2-rc.2, silent) child-before-concerto + applyPatch:false + overlay disabled ×2 + boundary clauses / default refuses 0.2.0-rc.2+0.2.1-rc.5+0.2.2-stable+0.2.9-rc.1 by name (version+pin+npm upgrade, zero writes) / override-above 0.2.3-rc.1 refused at ceiling TESTED_MAX=0.2.2-rc.2'
          : armProblems.join('; ').slice(0, 800)))

      // c41.1 — the OVERRIDE GREEN arm, REWRITTEN by F4 (登记: its DP-1-era
      // mission "in-bound non-pin installs child + warning" retired with the
      // in-range auto-allow at DP-1'; the leg survives re-pointed at what the
      // override still owes: a non-pin dev-override AT/BELOW the ceiling installs
      // the single CHILD-PRESET shape LOUDLY — never the deleted legacy bytes
      // ({{cwd}} suffix ABSENT · preset-omo-explore PRESENT · MANAGED overlay
      // rows = 2) — with the dev-experiment WARNING naming version+pin+ceiling.)
      const aOverrideRc1 = runInstaller('0.2.2-rc.1', 'override-rc1', true)
      const rc1Problems = []
      if (aOverrideRc1.r.status !== 0) rc1Problems.push(`override-rc1 arm exited ${aOverrideRc1.r.status} but a non-pin version at/below the ceiling installs via the override: ${aOverrideRc1.out.slice(-300)}`)
      if (/above TESTED_MAX/.test(aOverrideRc1.out)) rc1Problems.push('override-rc1 hit the TESTED_MAX ceiling refusal — 0.2.2-rc.1 is BELOW the override ceiling and must install')
      if (!/OMO_ALLOW_UNTESTED_DSH=1/.test(aOverrideRc1.out)) rc1Problems.push('override-rc1: the dev-override WARNING is missing — the override installs LOUDLY')
      if (!/child-preset shape WITHOUT an exact-pin test/.test(aOverrideRc1.out)) rc1Problems.push("override-rc1: the child-shape-not-tested-pin WARNING is missing — a non-exact-pin dev override installs the child-preset shape and must say it is untested on this version")
      if (!/npm i -g @deepseek-ai\/dsh@0\.2\.2-rc\.2/.test(aOverrideRc1.out)) rc1Problems.push('override-rc1: the WARNING must carry the upgrade command to the supported pin')
      if (existsSync(aOverrideRc1.patchPath)) {
        const rc1Text = readFileSync(aOverrideRc1.patchPath, 'utf8')
        if (/Your working directory is \{\{cwd\}\}\./.test(rc1Text)) rc1Problems.push('override-rc1 carried the deleted legacy {{cwd}} suffix')
        if (!rc1Text.includes('preset-omo-explore')) rc1Problems.push('override-rc1 did NOT render the child-preset shape — child-preset is the only shipped form')
        if (!/^- id: agent-team\b/m.test(rc1Text)) rc1Problems.push('override-rc1 missing the child-preset native-team overlay')
        const rc1Managed = (rc1Text.match(/# OMO-INSTALLER:MANAGED native-team-disable/g) || []).length
        if (rc1Managed !== 2) rc1Problems.push(`override-rc1 MANAGED overlay rows = ${rc1Managed}, must be 2 (child-preset overlay)`)
      } else if (aOverrideRc1.r.status === 0) rc1Problems.push('override-rc1 installed (rc=0) but wrote no cordis.patch.yml')
      results.push(check('c41.1', 'installer override arm renders child-preset + loud WARNING (single form)', rc1Problems.length === 0,
        rc1Problems.length === 0
          ? '0.2.2-rc.1 + OMO_ALLOW_UNTESTED_DSH=1 -> rc=0 + child-preset (legacy-suffix ABSENT, preset-omo-explore PRESENT, MANAGED overlay = 2) + dev-experiment WARNING named by version+pin+ceiling — the in-range auto-allow retired at DP-1\', this arm now guards only what the override still owes'
          : rc1Problems.join('; ').slice(0, 800)))

      // c42 — negative legs IN MEMORY (ruling 5). Each mutation must light the
      // SAME checker red; a mutation the checker sleeps through = toothless = RED.
      if (newShapeText === '') {
        results.push(check('c42', 'installer new-shape negative legs', false, 'c41 produced no new-shape text to mutate — legs cannot self-prove'))
      } else {
        const mutations = [
          ['persona re-injected into the delegation row',
            (t) => t.replace(/([ \t]*)agentPreset: omo-explore/, '$1persona: x\n$1agentPreset: omo-explore')],
          ['row order swapped (concerto child id renamed ahead)',
            (t) => t.replace('- id: preset-omo-explore', '- id: preset-concerto-SWAPPED')],
          ['applyPatch knob removed from child tool-fs',
            (t) => t.replace(/^ {14}applyPatch: false\r?\n/m, '')],
          ['overlay agent-team re-enabled',
            (t) => t.replace("- id: agent-team\n  name: '@deepseek-ai/dsh-agent-team'\n  disabled: true", "- id: agent-team\n  name: '@deepseek-ai/dsh-agent-team'")],
          ['prompt variable re-injected as a comment',
            (t) => t.replace('- insert:', '# {{cwd}}\n- insert:')],
        ]
        const toothless = []
        for (const [name, mut] of mutations) {
          const t = mut(newShapeText)
          if (t === newShapeText) { toothless.push(`${name}: mutation was a NO-OP (checker not exercised)`); continue }
          if (newShapeProblems(t).length === 0) toothless.push(`${name}: checker stayed GREEN on a mutated block`)
        }
        results.push(check('c42', 'installer new-shape negative legs', toothless.length === 0,
          toothless.length === 0 ? `${mutations.length} in-memory mutations all caught by the c41 checker` : toothless.join('; ')))
      }
    } catch (e) {
      results.push(check('c41', 'installer dual-shape render', false, `c41 crashed: ${e.message ?? e}`))
      results.push(check('c42', 'installer new-shape negative legs', false, 'c41 crashed — legs not exercised'))
    } finally {
      try { rmSync(TMP, { recursive: true, force: true }) } catch { /* tmp hygiene is best-effort */ }
    }
  }

  // c10 — LIVE path roster integrity (P2-T15; per-class records by P2-T20;
  // origin: PR #1 review F1 hardening, 2026-09-04; T12b-B1d single-form
  // retirement): the child-preset live template (still the load target of
  // build / e2e / cold-start / manual-testing) is audited for the FIVE faces
  // no other arm covers — ①a/①b generic + product row refusal, ③c atlas
  // carries NO toolFilter, ③e per-class bound-row census, ④ uniform maxDepth.
  // The LEGACY trio legs (c10.3 12-row group census / c10.4 per-row
  // backgroundMode+persona+agentOptions binding / c10.5+c10.6+c10.8 per-class
  // deny/deny/allow filter shapes) are RETIRED here at T12b, the deadline the
  // block's own banner named ('until T12b'): the child template carries no
  // such trio, and the child composition + restriction faces are audited by
  // c30 (agentPreset binding) + c31.1…c31.6 (derived seat restriction sets)
  // + c32 (independent ledger). The census below re-pins the record count and
  // FAILs by name if a retired id re-emits — the deletion is intentional and
  // a half-revert is red, not green-by-silence.
  try {
    const { DELEGATION_ENTRIES } = await import(
      pathToFileURL(join(REPO_ROOT, 'patches', 'omo-dsh', 'omo-agents', 'src', 'roster.ts')).href
    )
    const c10 = (id, pass, detail) => results.push(check(id, C10_NAMES.get(id), pass, detail))

    // T12b-B1c/B1d: single form — c10 audits the CHILD-PRESET live template
    // (the legacy template file is deleted; the child group is 11 rows —
    // control + the 10 roster agents — by design, pinned by c31.1).
    const childTemplatePath = join(REPO_ROOT, 'patches', 'omo-dsh', 'omo-agents', 'concerto', 'agent.cordis.child-preset.yml')
    const childRows = await loadYamlDialect(childTemplatePath)
    const childFlat = flatten(childRows)

    // ①a — no generic spawn/fork delegation tools anywhere (F1 hardening).
    const childToolNames = childFlat.map((r) => r && r.config && r.config.toolName).filter(Boolean)
    const childBanned = childToolNames.filter((t) => t === 'subagent' || t === 'subagent_fork')
    c10('c10.1', childBanned.length === 0,
      childBanned.length === 0
        ? 'no `subagent`/`subagent_fork` toolName anywhere in the live child-preset template'
        : `generic delegation tools present: ${childBanned.join(', ')}`)

    // ①b — no product-provider delegation rows (codex / claude-code).
    const childProduct = childFlat
      .map((r) => r && r.id)
      .filter((i) => i === 'tool-subagent-codex' || i === 'tool-subagent-claude-code')
    c10('c10.2', childProduct.length === 0,
      childProduct.length === 0
        ? 'no tool-subagent-codex / tool-subagent-claude-code row in the live child-preset template'
        : `product rows present: ${childProduct.join(', ')}`)

    // Per-row traversal shared by the ③c/③e/④ records below. Binding here is
    // what the child form actually carries: a @deepseek-ai/dsh-tool-subagent
    // row per roster entry, its row id, provider=spawn and its maxDepth. The
    // retired trio (backgroundMode/persona/agentOptions/toolFilter) is NOT
    // re-audited here — that surface no longer exists in the live template.
    const rowsByTool = new Map(
      childFlat
        .filter((r) => r && r.name === '@deepseek-ai/dsh-tool-subagent' && r.config && r.config.toolName)
        .map((r) => [r.config.toolName, r]),
    )
    const entriesByClass = new Map()
    for (const entry of DELEGATION_ENTRIES) {
      if (!entriesByClass.has(entry.class)) entriesByClass.set(entry.class, [])
      entriesByClass.get(entry.class).push(entry)
    }
    const classOf = (cls) => entriesByClass.get(cls) ?? []
    const bindingProblems = []
    const filterProblems = new Map()
    const depthProblems = []
    const liveRowsByClass = new Map()
    for (const entry of DELEGATION_ENTRIES) {
      const label = `live ${entry.id}`
      if (!filterProblems.has(entry.class)) filterProblems.set(entry.class, [])
      const classProblems = filterProblems.get(entry.class)
      const row = rowsByTool.get(entry.id)
      if (row === undefined) {
        bindingProblems.push(`no dsh-tool-subagent row for roster entry '${entry.id}'`)
        continue
      }
      liveRowsByClass.set(entry.class, (liveRowsByClass.get(entry.class) ?? 0) + 1)
      const cfg = row.config
      if (row.id !== `tool-subagent-${entry.id}`) {
        bindingProblems.push(`${label}: row id=${JSON.stringify(row.id)} (want tool-subagent-${entry.id})`)
      }
      if (cfg.provider !== 'spawn') {
        bindingProblems.push(`${label}: provider=${JSON.stringify(cfg.provider)} (want spawn)`)
      }
      // ③c — an orchestrator row carries NO filter key of any shape.
      if (entry.class === 'orchestrator' && cfg.toolFilter !== undefined) {
        classProblems.push(
          `${label}: toolFilter present (${JSON.stringify(cfg.toolFilter)}) — an orchestrator row carries NO filter key`,
        )
      }
      // ④ maxDepth: the row carries its own roster entry's value.
      if (cfg.maxDepth !== entry.maxDepth) {
        depthProblems.push(
          `${label}: maxDepth=${JSON.stringify(cfg.maxDepth)} `
          + `(want ${JSON.stringify(entry.maxDepth)} — roster value for ${entry.id})`,
        )
      }
    }

    // ③c — orchestrator: NO filter key at all.
    const orchestrator = classOf('orchestrator')
    const orchestratorProblems = filterProblems.get('orchestrator') ?? []
    c10('c10.7', orchestrator.length > 0 && orchestratorProblems.length === 0 && bindingProblems.length === 0,
      orchestratorProblems.length > 0
        ? orchestratorProblems.join('; ')
        : bindingProblems.length > 0
          ? bindingProblems.join('; ')
          : `${orchestrator.map((entry) => entry.id).join(', ')} carr${orchestrator.length === 1 ? 'ies' : 'y'} `
            + 'NO toolFilter key (delegation tools kept; maxDepth is the structural cap)')

    // ③e — class census: every class the roster declares has exactly its own
    // number of roster-bound live rows (a silently dropped row, or a whole
    // class, is loud here; a mis-bound row is named by bindingProblems).
    const censusProblems = [...bindingProblems]
    for (const [cls, entries] of entriesByClass) {
      const observed = liveRowsByClass.get(cls) ?? 0
      if (observed !== entries.length) {
        censusProblems.push(`class ${cls}: ${observed} bound live row(s) (roster declares ${entries.length})`)
      }
    }
    c10('c10.9', DELEGATION_ENTRIES.length > 0 && censusProblems.length === 0,
      censusProblems.length > 0
        ? censusProblems.join('; ')
        : `${[...entriesByClass].map(([cls, entries]) => `${cls}=${entries.length}`).join(', ')} `
          + `(all ${entriesByClass.size} roster classes present, each row bound id/name/provider=spawn to its roster entry)`)

    // ④ — uniform roster maxDepth on every delegation row. The uniform maxDepth=2 binding is DELIBERATE design (arbiter decision D-2026-09-13-01), not an accident a future edit should casually relax: the dsh depth gate reads the INVOKED row's config.maxDepth → request.maxDepth → resolveChildDepth (childDepth = parent.depth + 1 > maxDepth → SubagentDepthError), so a uniform 2 caps every delegation chain at 2 levels and makes depth-3 structurally impossible.
    const uniformDepths = [...new Set(DELEGATION_ENTRIES.map((entry) => entry.maxDepth))]
    c10('c10.10', depthProblems.length === 0 && uniformDepths.length === 1,
      depthProblems.length === 0 && uniformDepths.length === 1
        ? `maxDepth == entry.maxDepth on all ${DELEGATION_ENTRIES.length} rows; `
          + `the roster maxDepth is uniform (${uniformDepths[0]}) — target-row semantics D-2026-09-13-01`
        : [
          ...depthProblems,
          ...(uniformDepths.length === 1 ? [] : [`roster maxDepth is NOT uniform: ${JSON.stringify(uniformDepths)}`]),
        ].join('; '))
  } catch (e) {
    // A c10 record that could not run is a FAIL with the reason (same honesty
    // rule as doctor-lite) — one record per assertion, not one lump.
    const reason = `could not evaluate the live-path roster assertions: ${String(e.message ?? e)}`
    for (const [id] of C10_ASSERTIONS) results.push(check(id, C10_NAMES.get(id), false, reason))
  }

  // ── c11 — the root overlay mounts exactly the plugin insert rows (3 → 4 → 5) ───
  //
  // 与 doctor-lite check 2b（gate 4）的关系：那是本事实的既有断言，本记录**引用**
  // 它而不是平行重抄插件清单——期望值直接取自 doctor-lite-core 的
  // EXPECTED_INSERT_ROW_IDS + collectInsertRowIds（与 2b 同一事实源），故「挂哪些
  // 插件」只有一处定义。两条记录并不等价：2b 汇总比较每个 insert 条目里的 mapping
  // id（一个 insert 行塞两个 id 也通过），且 dsh/parser 缺席时 cascade 成 SKIP；
  // 本记录零成本、永远运行，并额外断言 (a) 顶层 patch 条目恰好与期望行数相等
  // （P5-T3 起 = 4：新增 omo-team 行时本条随共享常量自动加严，无需改动本文件
  // 的断言逻辑）、(b) 顶层条目只允许两种形态——插件 insert 行，或**恰一枚**被
  // doctor-lite-core 严格识别的 web fetch-provider override 行（P7-T5 RULING=B′）。
  // P-8 的旧措辞「非 insert 顶层条目会被 dsh 静默跳过」范围已在 P7-T5 探针中收窄：
  // 普通行是「按 id 定向覆盖」，目标不存在（空 profile 根 / 挂新插件）才被跳过；
  // rc.2 对 bundle 层已存在的 `web` 行覆盖**生效**（probes/REPORT.md §2 实测），
  // 而 insert 形态反而会与 base 行**并存两行**。所以豁免只给那一行、且由
  // analyzeWebOverride 反向把守（缺行/漂移/重复/insert 形态的 web 行都红），
  // 其余非 insert 行照旧报错。
  // (c) 每行的 `name` 就是 `@oh-my-opendsh/<id>`（2b 只比 id，name 对调它看不见）。只加严，不放松。
  try {
    const cordisRows = await loadYamlDialect(join(REPO_ROOT, 'cordis.yml'))
    const expectedIds = [...EXPECTED_INSERT_ROW_IDS]
    const problems = []
    let passDetail = ''
    if (!Array.isArray(cordisRows)) {
      problems.push('cordis.yml is not a top-level array of patch entries')
    } else {
      const insertEntries = cordisRows.filter((row) => row && Array.isArray(row.insert))
      const observedIds = collectInsertRowIds(cordisRows)
      // P7-T5 (RULING=B′) — the top-level shape is「5 枚插件 insert 行 + 恰一枚 web fetch-provider
      // override 行」. The exemption is granted ONLY to the row doctor-lite-core identifies
      // strictly (id + name + the complete config, values included) — never to the
      // non-insert form in general, and the exemption is policed from the other side by
      // analyzeWebOverride: a missing override (default silently back to native `http`),
      // a drifted config, a duplicated override, or a web row expressed as `insert:`
      // (measured on rc.2: an inserted web row COEXISTS with the base row) each turn this
      // gate red. Nothing here loosens the P-8 rule for every other plain row.
      const shape = analyzePatchEntries(cordisRows)
      const override = analyzeWebOverride(cordisRows)
      // P7-T7 (T7-6) — the third recognized non-insert form: the native-team disable
      // rows the complete product must declare itself (expectation imported from
      // doctor-lite-core, never restated here). Missing / duplicated / drifted rows
      // go red by name; any FOURTH top-level form still falls into `unexpected`.
      const disable = analyzeNativeTeamDisableRows(cordisRows)
      problems.push(...override.problems)
      problems.push(...disable.problems)
      if (insertEntries.length !== expectedIds.length) {
        problems.push(`${insertEntries.length} top-level insert entr${insertEntries.length === 1 ? 'y' : 'ies'} (want exactly ${expectedIds.length})`)
      }
      const unexpected = cordisRows.length - insertEntries.length - shape.recognizedOverrides.length
      if (unexpected !== 0) {
        problems.push(`${unexpected} top-level entr${unexpected === 1 ? 'y is' : 'ies are'} neither insert-form, nor the recognized web fetch-provider override, nor a recognized native-team disable row (a plain row only overrides an existing row by id, and dsh skips it when that target is absent — P-8, scope corrected in P7-T5; third form added in P7-T7 T7-6)`)
      }
      if (JSON.stringify(observedIds) !== JSON.stringify(expectedIds)) {
        problems.push(`inserted ids [${observedIds.join(', ')}] (want [${expectedIds.join(', ')}] — mount order)`)
      }
      // 行 id ↔ 包名的耦合断言：doctor-lite 2b 只比 id，而 dsh 是按 `name` 解析
      // 模块的——把任意两行的 name 对调（或改成别的包）会让「omo-hooks」这个标签
      // 挂上别的代码，且现有门全部照绿。本记录把 `@oh-my-opendsh/<id>` 这一约定
      // 钉死（四个包的 package.json name 实测与之一致，P5-T3 新增的 omo-team
      // 同受此断言约束）。P6-T4 起有唯一的声明式例外：DSH_BUNDLED_INSERT_ROW_NAMES
      // （omo-lsp 挂 dsh 自带插件，不走本仓发布名）——例外是数据不是放松的规则，
      // 未登记的行名非 @oh-my-opendsh/* 依旧 FAIL。
      const nameProblems = []
      for (const row of cordisRows) {
        if (!row || !Array.isArray(row.insert)) continue
        for (const inserted of row.insert) {
          if (!inserted || typeof inserted !== 'object') continue
          const id = inserted.id
          if (typeof id !== 'string' || id.length === 0) continue
          const want = DSH_BUNDLED_INSERT_ROW_NAMES[id] ?? `@oh-my-opendsh/${id}`
          if (inserted.name !== want) {
            nameProblems.push(`${id}: name=${JSON.stringify(inserted.name)} (want ${want})`)
          }
        }
      }
      if (nameProblems.length > 0) problems.push(`insert row id/name mismatch: ${nameProblems.join('; ')}`)
      passDetail = `${insertEntries.length} insert rows [${observedIds.join(', ')}], mount order, each id ↔ @oh-my-opendsh/<id> (declared dsh-bundled exceptions honoured), plus exactly ${override.found} recognized web fetch-provider override row and ${disable.found}/${EXPECTED_NATIVE_TEAM_DISABLE_ROWS.length} recognized native-team disable rows — `
        + 'expectation from doctor-lite-core.EXPECTED_INSERT_ROW_IDS and EXPECTED_WEB_OVERRIDE_ROW (not restated), plus the top-level entry count and the two-form shape (P7-T5 RULING=B′)'
    }
    // The NAME is count-derived too: restating "2" here would be a fourth copy
    // of the row count to forget (it went stale the moment P4-T3 added the
    // omo-commands row, while the assertion itself stayed green).
    results.push(check('c11', `root cordis.yml mounts exactly the ${expectedIds.length} insert rows in EXPECTED_INSERT_ROW_IDS + exactly one web fetch-provider override row + the ${EXPECTED_NATIVE_TEAM_DISABLE_ROWS.length} native-team disable rows of EXPECTED_NATIVE_TEAM_DISABLE_ROWS`, problems.length === 0, problems.join('; ') || passDetail))
  } catch (e) {
    results.push(check('c11', 'root cordis.yml mounts exactly the insert rows in EXPECTED_INSERT_ROW_IDS', false,
      `cordis.yml could not be read/parsed: ${String(e.message ?? e)}`))
  }

  // ── c12 — plan §4.9 signature header on every implementation file ─────────
  //
  // 扫 src/hooks/**/*.ts（含 ulw-execute/ 子模块；递归，将来更深的子目录同样受
  // 约束）。署名头 = 文件开头的注释块，必须同时含：上游 tag 相对路径
  // `packages/omo-opencode/src/hooks/…`、冻结 tag `v4.19.4`、以及一句移植声明。
  // 三者在折叠空白后匹配，故跨行折行的 tag 不会造成误报。
  try {
    const files = collectTsFiles(HOOKS_DIR)
    const offenders = []
    for (const rel of files) {
      const header = signatureHeader(readFileSync(join(HOOKS_DIR, rel), 'utf8'))
      const problems = []
      if (!header.includes('packages/omo-opencode/src/hooks/')) problems.push('no upstream tag-relative path')
      if (!/v4\.19\.4/.test(header)) problems.push('no @ v4.19.4 frozen-baseline tag')
      if (!PORT_DECLARATIONS.some((token) => header.includes(token)) && !/ported/i.test(header)) {
        problems.push('no semantic-port declaration')
      }
      if (problems.length > 0) offenders.push(`${rel} (${problems.join(', ')})`)
    }
    const nonVacuous = files.length > 0
    results.push(check('c12', 'src/hooks signature headers', nonVacuous && offenders.length === 0,
      offenders.length > 0
        ? offenders.join('; ')
        : nonVacuous
          ? `${files.length} .ts implementation files carry "upstream path + @ v4.19.4 + semantic-port declaration" in their leading comment block`
          : `no .ts implementation file under ${relative(REPO_ROOT, HOOKS_DIR)}/ — assertion would be vacuous`))
  } catch (e) {
    results.push(check('c12', 'src/hooks signature headers', false,
      `src/hooks/**/*.ts could not be scanned: ${String(e.message ?? e)}`))
  }

  // ── c13/c14 — the source tree ↔ manifest ↔ coverage baseline triangle ─────
  let hooksManifest = null
  try {
    hooksManifest = await import(pathToFileURL(HOOKS_MANIFEST_TS).href)
  } catch (e) {
    const reason = `manifest.ts could not be imported: ${String(e.message ?? e)}`
    results.push(check('c13', 'manifest ↔ src/hooks file set', false, reason))
    results.push(check('c14', 'manifest ↔ coverage baseline port group', false, reason))
  }
  if (hooksManifest !== null) {
    const manifestIds = hooksManifest.HOOK_MANIFEST.map((entry) => entry.id)
    const wantIds = [...manifestIds].sort()

    // c13 — 双向集合一致 + 子模块目录归属规则。
    // 归属规则（按实际形态）：顶层 `src/hooks/<id>.ts` 是 manifest 条目；`ulw-execute/`
    // 这样的子目录是**某个 id 的子模块目录**，其 basename 必须同时满足「有 manifest
    // 条目」与「有同名顶层 listener 文件」，绝不单独成为一个条目；`src/hooks/` 下任何
    // 不属于任何 id 的 .ts 都是孤儿。
    try {
      const entries = readdirSync(HOOKS_DIR, { withFileTypes: true })
      const topLevelIds = entries
        .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
        .map((entry) => entry.name.slice(0, -'.ts'.length))
        .sort()
      const subdirs = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort()
      const allTs = collectTsFiles(HOOKS_DIR)
      const problems = []
      const missing = wantIds.filter((id) => !topLevelIds.includes(id))
      const extra = topLevelIds.filter((id) => !wantIds.includes(id))
      if (missing.length > 0) problems.push(`manifest ids with no src/hooks/<id>.ts: ${missing.join(', ')}`)
      if (extra.length > 0) problems.push(`src/hooks/<id>.ts with no manifest entry: ${extra.join(', ')}`)
      for (const dir of subdirs) {
        if (!wantIds.includes(dir)) problems.push(`submodule directory '${dir}/' has no manifest entry with that id`)
        else if (!topLevelIds.includes(dir)) problems.push(`submodule directory '${dir}/' has no owning src/hooks/${dir}.ts listener`)
      }
      const orphans = allTs.filter((rel) => {
        const owner = rel.includes('/') ? rel.split('/')[0] : rel.slice(0, -'.ts'.length)
        return !wantIds.includes(owner)
      })
      if (orphans.length > 0) problems.push(`.ts files belonging to no manifest id: ${orphans.join(', ')}`)
      if (wantIds.length === 0 || topLevelIds.length === 0) problems.push('empty manifest id set or empty src/hooks file set — assertion would be vacuous')
      const subdirCensus = subdirs
        .map((dir) => `${dir}/ (${allTs.filter((rel) => rel.startsWith(`${dir}/`)).length} submodules)`)
        .join(', ')
      results.push(check('c13', 'manifest ↔ src/hooks file set', problems.length === 0,
        problems.length > 0
          ? problems.join('; ')
          : `${topLevelIds.length} top-level listener files ↔ ${manifestIds.length} manifest ids (both directions, no orphan .ts); `
            + `submodule dir(s): ${subdirCensus || 'none'}`))
    } catch (e) {
      results.push(check('c13', 'manifest ↔ src/hooks file set', false,
        `src/hooks/ could not be enumerated: ${String(e.message ?? e)}`))
    }

    // c14 — 覆盖基线 §1 的移植组 = manifest。文档是人读的一半、manifest 是机读的
    // 一半；本记录是桥。单向同步纪律（manifest.ts 头部同一口径）：落一个移植时先改
    // 覆盖基线文档（可审计的记录）→ 再改 manifest.ts（status/e2eScenario）→ 再落
    // listener 代码；绝不反向。解析不产出任何行 = 直接 FAIL（杜绝格式漂移后断言真空）。
    //
    // ══ P4-T12 演进：单文档 → 两文档并集 + manifest 侧 status 过滤 ══
    //
    // **为什么演进**。c14 原先把「移植组」定义为 phase3-hooks.md §1 一份文档的
    // 已移植行，与 manifest 的**全量** id 一一相等。P4-T12 落 H-33
    // `keyword-detector` 时这条等式第一次不再成立，且不是漂移：H-33 属于
    // Phase 4 的端口（H-33/H-34 是 Phase 4 拥有的新 H 号，见
    // phase4-commands.md §1.2 的编号声明），它的行在 phase4-commands.md §1.2 而
    // 不在 phase3-hooks.md §1；同时它的 manifest 状态是 **'pending'**（listener +
    // 单测已落，e2e 属 P4-T13，见 manifest.ts 该行注释①）。两侧因此**同时**需要
    // 一次口径调整：基线扩为并集，manifest 侧按 `status === 'ported'` 过滤。
    //
    // **两侧过滤为什么必须同时做，且语义对称**。「文档侧的『已移植』」与
    // 「manifest 侧的 `status === 'ported'`」是同一个状态的两份书写：某一行处于
    // 「已立项、未移植」时，两侧都必须把它排除。只过滤一侧会立刻破坏等式；而
    // 只在文档侧过滤会让 manifest 里一个 `pending` 行永久无人对账——**翻转
    // （pending → ported）就再也不会被任何断言看见**。对称过滤把「翻转」变成
    // 一个可观测事件：翻转的同一 commit 若只改一侧，门 6 立刻红。
    //
    // **仍然守住的强度**（演进没有削弱本记录）：
    //   ① 全量 manifest 的行数仍与 `EXPECTED_HOOK_COUNT` 相等（**不过滤**）——
    //      「15 行真的存在」这条守卫没有被 status 过滤掏空；
    //   ② c13 的双向文件集核对跑在**全量** manifest 上，因此新增 pending 行
    //      依然必须落成 `src/hooks/<id>.ts` 顶层 listener 文件；
    //   ③ 两侧都非空才允许通过（任一侧解析出 0 行即 FAIL，断言不会真空）。
    // 这三条合起来给出「pending 行存在于树里、但不参与移植组对账」的确切语义。
    //
    // **解析契约（两文档共用，phase4-commands.md §1.2 已按此布局）**：取 `## 1.`
    // 与 `## 2.` 之间、以 `| H-xx |` 开头的行，拆成单元格后**只对状态列**
    // （第 5 个数据格，下标 4）做「已移植」判定；模块列的第一个反引号 code span
    // 归一化为 id——去掉尾部 `.ts` / `/` / `-*`，再过 BASELINE_ID_RENAMES 的 v5
    // 改名表（仅 H-32）。两份文档的 §1 表格都是 6 列（`| # | 模块 | … | 状态 |`），
    // 故状态格下标一致。
    //
    // ══ P5-T14 仲裁成文：c14 **不**扩入 phase5-dev/phase5-team.md ══
    // 评审问过「Phase 5 的覆盖基线文档为什么不在并集里」。裁定：**不扩展**，
    // 理由是解析契约本身——c14 的行抽取只认 §1 表格里以 `| H-数字 |` 开头的行，
    // 而 phase5-team.md 通篇没有 H 号段（它按 T-号任务书与 ①-㉔ manifest 行
    // 对账，H 号是 hooks/commands 基线的编号词汇）。把一份 0 可解析行的文档
    // 塞进并集，只会让「两侧都非空才允许通过」的防真空条款当场红——那不是
    // 覆盖，是格式事故。Phase 5 的 manifest↔文档对账由 c22 与
    // tests/omo-team/manifest.test.ts 承担，各守各的编号词汇。
    // **活体针（裁决的可证伪面）**：下面紧邻的 try 块顺手读 phase5-team.md 并
    // 钉它的 `| H-\d+ |` 行数恒为 0——若哪天有人给它写上 H 号行，本记录当场红，
    // 逼一次重裁（并集是否该扩，那时才是活问题）。
    const arbitrationProblems = []
    try {
      const PHASE5_TEAM_MD = join(REPO_ROOT, 'docs', 'plans', 'phase5-dev', 'phase5-team.md')
      const phase5HRows = readFileSync(PHASE5_TEAM_MD, 'utf8').split('\n').filter((line) => /^\| H-\d+ \|/.test(line)).length
      if (phase5HRows > 0) {
        arbitrationProblems.push(`phase5-team.md now carries ${phase5HRows} '| H-NN |' row(s) — the P5-T14 ruling (c14 does NOT extend COVERAGE_BASELINE_MDS to it) is stale; re-arbitrate the union, do not just delete this pin`)
      }
    } catch (e) {
      arbitrationProblems.push(`phase5-team.md could not be read for the P5-T14 arbitration pin: ${String(e.message ?? e)}`)
    }
    try {
      const portedRows = []
      const nonPortedRows = []
      const perDocument = []
      for (const baseline of COVERAGE_BASELINE_MDS) {
        const label = relative(REPO_ROOT, baseline)
        const lines = readFileSync(baseline, 'utf8').split('\n')
        let inSectionOne = false
        let found = 0
        let total = 0
        for (const line of lines) {
          if (/^## 1\./.test(line)) { inSectionOne = true; continue }
          if (/^## 2\./.test(line)) { inSectionOne = false; continue }
          if (!inSectionOne) continue
          const row = line.match(/^\|\s*(H-\d+)\s*\|(.*)$/)
          if (row === null) continue
          // 单元格切分：heading 匹配吃掉了第 1 格与分隔 `|`，故
          // cells = [模块, 形态, 模式, 语义摘要, 状态, '']（§1 表格六列固定）。
          const cells = row[2].split('|').map((cell) => cell.trim())
          const statusCell = cells[4] ?? ''
          total += 1
          if (!statusCell.includes('已移植')) {
            // 非已移植行 = 跳过行 + 待移植行。两类都收集：跳过行用于「文档多出
            // 一条非已移植行而 manifest 已翻」的检查（那是文档侧漏翻），待移植
            // 行用于 pending 行的翻转锚点守卫。
            nonPortedRows.push({ heading: row[1], cells: row[2], statusCell, doc: label })
            continue
          }
          found += 1
          portedRows.push({ heading: row[1], cells: row[2], statusCell, doc: label })
        }
        perDocument.push({ label, ported: found, total })
      }
      const problems = []
      // The arbitration pin above feeds THIS record (c14): a ruling about what
      // c14 must not read is c14's own falsifiable face, not a new check id.
      problems.push(...arbitrationProblems)
      if (portedRows.length === 0) {
        problems.push(`no 已移植 row parsed from ${COVERAGE_BASELINE_MDS.map((f) => relative(REPO_ROOT, f)).join(' + ')} §1 — the assertion would be vacuous (table format changed?)`)
      }
      // 逐文档非空：并集里一份文档贡献 0 行时，并集断言仍会被另一份撑住，
      // 于是「那份文档的表格漂移了」这件事会被静默吞掉。逐文档报数让漂移可见。
      //
      // ⚠️ 判据是**总行数**（已移植 + 非已移植）而不是已移植行数：P4-T12 之后
      // phase4-commands.md 的两条 H 行（H-33/H-34）都还在 pending，它合法地
      // 贡献 0 条已移植行。要求每份文档都贡献已移植行会在下一个纯 Phase 4 阶段
      // 误报；要求它贡献至少一条 `| H-xx |` 行则既能抓住表格漂移（真 0 行），
      // 又能让「整份文档暂时全是 pending」合法通过。
      for (const entry of perDocument) {
        if (entry.total === 0) problems.push(`${entry.label}: 0 — a baseline document in the union contributed no | H-xx | row at all (table format changed?)`)
      }
      const derived = []
      for (const row of portedRows) {
        const code = row.cells.match(/`([^`]+)`/)
        if (code === null) {
          problems.push(`${row.heading}: module cell carries no code span — cannot derive its listener id`)
          continue
        }
        const moduleName = code[1].replace(/\.ts$/, '').replace(/\/$/, '').replace(/-\*$/, '')
        derived.push({
          heading: row.heading,
          moduleName,
          id: BASELINE_ID_RENAMES.get(moduleName) ?? moduleName,
        })
      }
      const derivedIds = derived.map((row) => row.id)
      const derivedSet = new Set(derivedIds)
      // manifest 侧的「已移植」= `status === 'ported'`（与文档侧的状态格对称，
      // 见上方「两侧过滤为什么必须同时做」）。`pending` 行不进对账——但它仍在
      // c13 的文件集核对与 EXPECTED_HOOK_COUNT 里。
      const portedManifestIds = hooksManifest.HOOK_MANIFEST
        .filter((entry) => entry.status === 'ported')
        .map((entry) => entry.id)
      const pendingManifestIds = hooksManifest.HOOK_MANIFEST
        .filter((entry) => entry.status !== 'ported')
        .map((entry) => entry.id)
      const manifestSet = new Set(portedManifestIds)
      if (derivedSet.size !== derivedIds.length) {
        problems.push(`baseline yields duplicate listener ids: [${derivedIds.join(', ')}]`)
      }
      // FORKS.md §0-1: the c14 union is NOT extended this phase, so a Phase 6
      // row that flips to 'ported' has NO §1 row to be found in — and `missing`
      // would otherwise demand one and refuse the correct commit. The exemption is
      // a REGISTRY, not a free-form skip: the ids below are the same ids
      // PHASE6_ROSTER_ANCHORS registers in
      // tests/omo-hooks/manifest-coverage-consistency.test.ts, and the two faces
      // are asserted to agree right here, so the exemption list cannot grow in
      // silence on this side and cannot shrink in silence on that side. The row's
      // doc home is its ANCHOR line in phase6-mcp-editing.md, and the flip guard
      // that reads it lives in that unit test — c14 names the exemption and hands
      // the checking over, it does not waive it.
      const phase6AnchoredIds = ['ast-grep-sg-provision']
      {
        const testSrc = readFileSync(
          join(REPO_ROOT, 'tests', 'omo-hooks', 'manifest-coverage-consistency.test.ts'), 'utf8')
        // The block is cut by BRACKET DEPTH from the array's own `[` to its
        // matching `]`, not by "up to the next `const SCENARIO_TOKEN`". That
        // earlier form was quietly wrong in both directions: `SCENARIO_TOKEN` is
        // declared ABOVE this registry, so the comparison `indexOf(SCENARIO_TOKEN)
        // > indexOf(PHASE6_ROSTER_ANCHORS)` was FALSE and the ternary fell back
        // to `testSrc.length` — the "block" ran to END OF FILE, and any
        // `  id: '…',` line anywhere later in the test would have been read as a
        // registered anchor, widening the exemption without anyone registering it.
        // A registry whose parser can be widened by unrelated text exempts
        // nothing. Same depth-counter fragility note as drive.mjs's SCENARIO
        // extraction applies: this reads raw brackets and assumes no bracket
        // inside a string literal, and the registry's strings (a doc path and a
        // Chinese anchor phrase) carry none.
        const anchorStart = testSrc.indexOf('const PHASE6_ROSTER_ANCHORS')
        // The `[` is sought AFTER the `=`, not after the name: the declaration is
        // `const PHASE6_ROSTER_ANCHORS: readonly { … }[] = [`, and the first `[`
        // after the name belongs to the TYPE annotation's `}[]`. Taking that one
        // cut a block of literally `[]`, which parsed to zero ids and made this
        // gate cry "vacuous" about a registry that was perfectly populated — a
        // false alarm is still a false alarm, even one that fails safe.
        const anchorAssign = anchorStart === -1 ? -1 : testSrc.indexOf('=', anchorStart)
        const open = anchorAssign === -1 ? -1 : testSrc.indexOf('[', anchorAssign)
        let close = -1
        if (open !== -1) {
          let depth = 0
          for (let i = open; i < testSrc.length; i += 1) {
            const ch = testSrc[i]
            if (ch === '[') depth += 1
            else if (ch === ']') { depth -= 1; if (depth === 0) { close = i; break } }
          }
        }
        if (anchorStart === -1 || open === -1 || close === -1) {
          problems.push('c14 exemption registry: PHASE6_ROSTER_ANCHORS is absent or its array literal never closes — the registry cannot be read, so the §0-1 exemption cannot be checked')
        }
        const block = open !== -1 && close !== -1 ? testSrc.slice(open, close) : ''
        const registered = [...block.matchAll(/^\s+id: '([^']+)',$/gm)].map((m) => m[1])
        if (registered.length === 0) {
          problems.push('c14 exemption registry: no ids parsed out of PHASE6_ROSTER_ANCHORS — the registry went vacuous, so this exemption would exempt anything')
        }
        if ([...phase6AnchoredIds].sort().join(',') !== [...registered].sort().join(',')) {
          problems.push(`c14's phase6 exemption [${[...phase6AnchoredIds].sort().join(', ')}] disagrees with PHASE6_ROSTER_ANCHORS [${[...registered].sort().join(', ')}] — the two faces of the §0-1 split must move together`)
        }
      }
      const missing = portedManifestIds.filter((id) => !derivedSet.has(id)
        && !phase6AnchoredIds.includes(id))
      const extra = derivedIds.filter((id) => !manifestSet.has(id))
      const union = COVERAGE_BASELINE_MDS.map((f) => relative(REPO_ROOT, f)).join(' + ')
      if (missing.length > 0) problems.push(`ported manifest ids absent from the ${union} §1 port group: ${missing.join(', ')}`)
      if (extra.length > 0) problems.push(`${union} §1 已移植 rows with no ported manifest entry: ${extra.join(', ')}`)
      // 守卫 ①：**全量**行数仍对 EXPECTED_HOOK_COUNT（不过滤 status）。
      if (manifestIds.length !== hooksManifest.EXPECTED_HOOK_COUNT) {
        problems.push(`manifest carries ${manifestIds.length} rows but EXPECTED_HOOK_COUNT is ${hooksManifest.EXPECTED_HOOK_COUNT}`)
      }
      // 翻转锚点守卫：**P4-T12 双评审后删除**（MAJOR-2）。它想守的是"两侧同改"
      // 这条纪律，但它把两类完全不同的行混进了一个判据：
      //   * phase3-hooks.md §1 里 H-08 / H-09 两条**设计内跳过**行（永不移植）；
      //   * phase4-commands.md §1.2 里"已移植但设计上不进入 e2e"的 pending 行。
      // P4-T13 交付 H-33/H-34 时两侧同改为 ported，`pendingManifestIds` 归零而
      // H-08/H-09 仍在文档里 —— 那个分支会**按设计报红**，把一次正确提交判成失败。
      //
      // 两个单侧变异各由既有断言承担，无需新分支（评审已在 /tmp 对两侧分别实证为红）：
      //   * 文档已移植、manifest 未翻 → `missing`（ported manifest id 不在文档端口组）；
      //   * manifest 已翻、文档未翻 → `extra`（文档已移植行没有 ported manifest 项）。
      // 另：脚本层与 `tests/omo-hooks/manifest-coverage-consistency.test.ts` 的
      // pending→ported 锚点测试互补——后者在单元层断言"pending 行确实带着
      // 它将来的 e2e 场景名"，双侧对账仍只由本处的 missing/extra 负责。
      const renames = derived
        .filter((row) => row.id !== row.moduleName)
        .map((row) => `${row.heading} ${row.moduleName} → ${row.id}`)
        .join(', ')
      results.push(check('c14', 'manifest ↔ coverage baseline port group', problems.length === 0,
        problems.length > 0
          ? problems.join('; ')
          : `${portedRows.length} 已移植 rows across ${union} §1 `
            + `(${perDocument.map((d) => `${d.label}: ${d.ported}/${d.total}`).join(', ')}) → ${derivedIds.length} ids `
            + `== the ${portedManifestIds.length} ported manifest ids of ${manifestIds.length} total`
            + (pendingManifestIds.length === 0
              ? ''
              : ` (not in the port group, flip both sides when ported: ${pendingManifestIds.join(', ')})`)
            + (renames === '' ? '' : ` (v5 rename: ${renames})`)))
    } catch (e) {
      results.push(check('c14', 'manifest ↔ coverage baseline port group', false,
        `${COVERAGE_BASELINE_MDS.map((f) => relative(REPO_ROOT, f)).join(' + ')} could not be read: ${String(e.message ?? e)}`))
    }
  }

  // ══ P4-T16 — the omo-commands half of the static gate ═══════════════════════
  //
  // c12/c13/c14 are the omo-HOOKS triangle. Phase 4 added a second package
  // (`omo-commands`) whose files, manifest, coverage baseline and vendored skills
  // had **no static anchor at all** — the command surface was checked only by unit
  // tests and e2e, neither of which fails when a file's signature header rots or a
  // manifest row loses its baseline. These records close that, mirroring c12/c13/
  // c14 one-for-one so the two packages read the same way.

  // c15 — every insert row resolves to a REAL, DISTINCT package, by ONE of two
  // resolution faces (P6-T4 widened it from the single repo-published face).
  //
  // c11 pins the ids, the mount order, and the `name` ↔ id coupling. What it
  // cannot see is whether the package that `name` refers to EXISTS. dsh resolves
  // an insert row's `name` as a Node module specifier from the PROFILE directory,
  // so a row naming a package nobody publishes fails at `dsh plugin add` —
  // visible in e2e (which installs every scenario) but invisible to a zero-cost
  // static gate, and the failure message is a module resolution error three files
  // away from the cause.
  //
  // TWO resolution faces, because the rows are different in kind since P6-T4:
  //   • `@oh-my-opendsh/<id>` rows are published BY THIS REPO — the name must be
  //     declared by a package.json under patches/omo-dsh/ (the original chain:
  //     `name` → a directory whose package.json declares that exact name).
  //   • `@deepseek-ai/*` rows mount a plugin BUNDLED with the installed dsh
  //     (omo-lsp → @deepseek-ai/dsh-mcp-client) — NO profile install, so there is
  //     nothing to find under patches/omo-dsh/; instead the name must resolve from
  //     the INSTALLED dsh's node_modules (resolveDshNodeModules, the same face
  //     doctor-lite's preset sweep uses). dsh unavailable → the row is reported
  //     unresolved (honest FAIL, not a silent pass — this repo's gate never
  //     upgrades a can't-check into a pass).
  // Uniqueness is checked across BOTH faces (two rows resolving to one package
  // is a conflict no matter which face each came from).
  //
  // NOTE the premise correction: the first draft of this record asserted an
  // `insert[].path` key. There is no such key — dsh resolves by `name` alone,
  // which is why the record went red on all three rows ("insert row has no
  // path") rather than passing vacuously. For the four repo-published plugin
  // rows the real chain remains `name` → a directory under patches/omo-dsh/
  // whose package.json declares that exact name.
  try {
    const cordisRows = await loadYamlDialect(join(REPO_ROOT, 'cordis.yml'))
    if (!Array.isArray(cordisRows)) throw new Error('cordis.yml is not a top-level array of patch entries')
    const problems = []
    // 本仓发布的包：扫 patches/omo-dsh/*/package.json，索引 package.json 的 name。
    const published = new Map()
    for (const entry of readdirSync(OMO_PATCH_DIR, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const manifestPath = join(OMO_PATCH_DIR, entry.name, 'package.json')
      if (!existsSync(manifestPath)) continue
      const parsed = JSON.parse(readFileSync(manifestPath, 'utf8'))
      if (typeof parsed?.name === 'string') {
        if (published.has(parsed.name)) {
          problems.push(`two packages publish the name '${parsed.name}' (${published.get(parsed.name)} and ${entry.name}) — dsh's resolution would be ambiguous`)
        }
        published.set(parsed.name, entry.name)
      }
    }
    if (published.size === 0) problems.push('no published package found under patches/omo-dsh/ — the assertion would be vacuous')
    // The dsh-bundled face: resolve the installed dsh's node_modules ONCE; a
    // bundled row's name must carry a package.json there.
    const dshNm = await resolveDshNodeModules()
    const seenResolutions = new Map()
    let bundledCount = 0
    for (const row of flatten(cordisRows)) {
      if (!row || !Array.isArray(row.insert)) continue
      for (const inserted of row.insert) {
        if (!inserted || typeof inserted !== 'object') continue
        const { id, name } = inserted
        if (typeof name !== 'string' || name.length === 0) {
          problems.push(`${id}: insert row has no name to resolve`)
          continue
        }
        let resolution
        if (DSH_BUNDLED_INSERT_ROW_NAMES[id] !== undefined) {
          // dsh-bundled face (declared exception, P6-T4): the name must be the
          // declared one and must resolve from the installed dsh.
          bundledCount += 1
          if (name !== DSH_BUNDLED_INSERT_ROW_NAMES[id]) {
            problems.push(`${id}: declared dsh-bundled as '${DSH_BUNDLED_INSERT_ROW_NAMES[id]}', the row names '${name}'`)
            continue
          }
          if (dshNm === null) {
            problems.push(`${id}: '${name}' names a dsh-bundled plugin but the installed dsh node_modules is unresolvable — cannot confirm it exists`)
            continue
          }
          const pkgName = name.startsWith('@') ? name.split('/').slice(0, 2).join('/') : name.split('/')[0]
          if (!existsSync(join(dshNm, pkgName, 'package.json'))) {
            problems.push(`${id}: '${name}' is not installed in the dsh node_modules (${dshNm}) — dsh would fail to resolve it`)
            continue
          }
          resolution = `${dshNm}/${pkgName}/`
        } else {
          const dir = published.get(name)
          if (dir === undefined) {
            problems.push(`${id}: '${name}' is not published by any package under patches/omo-dsh/ and is not a declared dsh-bundled row (dsh would fail to resolve it)`)
            continue
          }
          resolution = `${dir}/`
        }
        if (seenResolutions.has(resolution)) {
          problems.push(`insert rows ${seenResolutions.get(resolution)} and ${id} both resolve to '${resolution}'`)
        } else {
          seenResolutions.set(resolution, id)
        }
      }
    }
    // EXPECTED_INSERT_ROW_IDS: omo-* ids map to @oh-my-opendsh/<id>; any other
    // expected id must be a mounted row that resolved on the dsh-bundled face
    // (omo-lsp is mounted, not published — see cordis.yml header).
    for (const id of EXPECTED_INSERT_ROW_IDS) {
      const omoName = `@oh-my-opendsh/${id}`
      if (published.has(omoName)) continue
      const rowResolved = [...seenResolutions.values()].includes(id)
      if (!rowResolved) {
        problems.push(`EXPECTED_INSERT_ROW_IDS names ${id}: no package publishes ${omoName} and no insert row with id ${id} resolved on either face`)
      }
    }
    results.push(check('c15', 'every cordis.yml insert row resolves to a real, distinct package (repo-published or dsh-bundled face)',
      problems.length === 0,
      problems.length > 0
        ? problems.join('; ')
        : `${seenResolutions.size} insert rows each resolve to their own package `
          + `(${[...seenResolutions].map(([res, id]) => `${id}→${res.includes('node_modules') ? '<dsh-bundled>' : res}`).join(', ')}); `
          + `${published.size} repo-published packages indexed by package.json name; ${bundledCount} dsh-bundled row(s) confirmed against the installed dsh`))
  } catch (e) {
    results.push(check('c15', 'every cordis.yml insert row resolves to a real, distinct package (repo-published or dsh-bundled face)', false,
      `cordis.yml could not be read/parsed: ${String(e.message ?? e)}`))
  }

  // c16 — the omo-commands signature headers. c12's rule verbatim (upstream
  // tag-relative path + @ v4.19.4 + a semantic-port declaration), applied to
  // `src/**/*.ts` — which INCLUDES `commands/` and `templates/`, the two
  // subtrees c12 never looked at because they did not exist when it was written.
  // The upstream path needle differs: commands' sources are builtin-command
  // templates and shared/senpi skills, not `src/hooks/`.
  // The manifest is imported HERE, before c16, not at c17. P4-T16 review MAJOR-2:
  // c16's comment promised a cross-check against the manifest's `upstreamSources`
  // while the import sat two records later, so the check could not exist — adding
  // a genuinely-ported file (ulw-execute.ts) to the DSH-native list and rewriting
  // its header to "no upstream counterpart" left the gate 30/30 green. c16 needs
  // this fact; c17/c18/c19 need it too; one import serves all four.
  let commandsManifest = null
  let commandsSkills = null
  // P4-T16 再审 ①：导入失败时 catch 里 push 了一条 c16，而 c16 自己的扫描块随后
  // 仍然跑完（它不依赖 manifest，只依赖文件系统），又 push 了一条 —— 门因此打印
  // 31 条记录、id 重复成 {c16: 2}。本文件别处的诚实性规则是「跑不了的检查也是
  // FAIL」，但**同一条检查出现两次**不是诚实，是把分母改成了 31。
  let commandsImportFailed = false
  try {
    commandsManifest = await import(pathToFileURL(COMMANDS_MANIFEST_TS).href)
    // c19/c20 的 skill 名单来自 skills.ts（发现 + 解析），不是 manifest.ts ——
    // manifest 只导出 EXPECTED_VENDOR_SKILL_COUNT 一个数字。
    commandsSkills = await import(pathToFileURL(COMMANDS_SKILLS_TS).href)
  } catch (e) {
    commandsImportFailed = true
    const reason = `omo-commands manifest.ts could not be imported: ${String(e.message ?? e)}`
    results.push(check('c17', 'omo-commands manifest ↔ src file set', false, reason))
    results.push(check('c18', 'omo-commands manifest ↔ coverage baseline', false, reason))
    results.push(check('c19', 'vendor skills NOTICES/manifest/count agreement + zero dsh-skill patch', false, reason))
    results.push(check('c20', 'rename consistency: v5 bare names, no start-work/shared/ residue', false, reason))
  }

  try {
    const files = collectTsFiles(COMMANDS_SRC)
    const offenders = []
    let portedCount = 0
    let nativeCount = 0
    for (const rel of files) {
      const header = signatureHeader(readFileSync(join(COMMANDS_SRC, rel), 'utf8'))
      const problems = []
      if (COMMANDS_NATIVE_FILES.has(rel)) {
        nativeCount += 1
        if (!NATIVE_DECLARATIONS.some((token) => header.includes(token))) {
          problems.push('no "no upstream counterpart" declaration (this file is on the DSH-native list)')
        }
      } else {
        portedCount += 1
        if (!COMMANDS_UPSTREAM_PATH_PATTERN.test(header)) problems.push('no upstream tag-relative source path')
        if (!/v4\.19\.4/.test(header)) problems.push('no @ v4.19.4 frozen-baseline tag')
        if (!PORT_DECLARATIONS.some((token) => header.includes(token)) && !/ported/i.test(header)) {
          problems.push('no semantic-port declaration')
        }
      }
      if (problems.length > 0) offenders.push(`${rel} (${problems.join(', ')})`)
    }
    // ══ P4-T16 评审 MAJOR-1：这一段以前 push 进 `problems`，而 `problems` 声明在
    // 上面的**循环体内**。循环外引用它 = ReferenceError，被本记录的 catch 吞成
    // "src/**/*.ts could not be scanned"，于是名单完整性的诊断永远到不了输出，而
    // 同一段 catch 还会顺手把上面已经算好的 offenders 明细一起盖掉——c16 变成一个
    // 只说「扫不动」的黑盒。记录级列表是 `offenders`（和循环内推入的是同一个），
    // 下面两段一律 push 进它。
    //
    // 名单完整性：原生名单里的每个文件必须真的存在（改名/删除后名单会留孤儿）。
    for (const rel of COMMANDS_NATIVE_FILES) {
      if (!files.includes(rel)) offenders.push(`COMMANDS_NATIVE_FILES lists ${rel}, which is not a file under omo-commands/src/`)
    }
    if (portedCount === 0) offenders.push('every file was classified DSH-native — the ported population is vacuous')
    if (nativeCount === 0) offenders.push('no file is on the DSH-native list — the native population is vacuous')

    // ══ P4-T16 评审 MAJOR-2：注释承诺过、但当时**不存在**的交叉核对。评审实证：
    // 把真正移植的 ulw-execute.ts 塞进原生名单、头部改写为「无上游对应物」，
    // 30/30 全绿——因为原生名单此前只被自己校验，没有任何外部事实能推翻它。
    //
    // 两个方向，都从 manifest 的 upstreamSources 派生（事实源，22 条）：
    //   ① **名单 → 上游**（挡住上面那个变异）：`commands/<id>.ts` / `templates/<id>.ts`
    //      里的 <id> 若是带 upstreamSources 的 manifest 行，那它就是移植，不可能是原生。
    //   ② **上游 → 头部**（挡住相反的漂移）：每个非原生文件署名头里出现的
    //      `packages/…` 路径（排除尾随 `/` 的示例路径）必须被某行 upstreamSources 覆盖。
    //      这条是真的会红的：第一次跑就报出 4 个文件引用了 manifest 未列的上游文件，
    //      于是那 5 条被补进了 manifest（署名面本该如此），而不是把断言放宽。
    if (commandsManifest !== null) {
      const rowsById = new Map(commandsManifest.COMMAND_MANIFEST.map((row) => [row.id, row]))
      for (const rel of COMMANDS_NATIVE_FILES) {
        const owner = rel.match(/^(?:commands|templates)\/([^/]+)\.ts$/)
        if (owner === null) continue
        const row = rowsById.get(owner[1])
        if (row !== undefined && (row.upstreamSources ?? []).length > 0) {
          offenders.push(`${rel} is on COMMANDS_NATIVE_FILES, but manifest row '${row.id}' declares `
            + `${row.upstreamSources.length} upstream source(s) — a ported file cannot be declared native`)
        }
      }
      // 包级并集（含共享模块的归属）由 manifest 自己导出，门里不重抄。
      const allSources = commandsManifest.PACKAGE_UPSTREAM_SOURCES
        ?? commandsManifest.COMMAND_MANIFEST.flatMap((row) => row.upstreamSources ?? [])
      const covered = (path) => allSources.some(
        (source) => path === source || path.startsWith(`${source}:`) || source.startsWith(`${path}/`),
      )
      for (const rel of files) {
        if (COMMANDS_NATIVE_FILES.has(rel)) continue
        const header = signatureHeader(readFileSync(join(COMMANDS_SRC, rel), 'utf8'))
        // 尾随 `/` 的是**示例**目录（形如 `packages/…/hooks/`），不是一次具体引用。
        const cited = [...new Set([...header.matchAll(/packages\/[A-Za-z0-9._\/-]+/g)]
          .map((m) => m[0].replace(/:\d+/g, ''))
          .filter((path) => !path.endsWith('/')))]
        // P4-T16 评审 MINOR-5 之外的第二次收敛。判据是「**至少一条**被声明」，不是
        // 「每一条都被声明」——后者要求 manifest 是署名的穷尽清单，而它不是：
        // COMMAND_MANIFEST 的逐行 upstreamSources 是 phase4-commands.md §1.1 的镜子
        // （tests/omo-commands/manifest.test.ts 按 §1.1 逐条钉死），行级**模板**额外
        // 引用的上游文件（`commands/stop-continuation.ts` 的 `src/plugin/*.ts`、
        // `commands/ulw-execute.ts` 的 `start-work-agent.ts`、
        // `templates/stop-continuation.ts` 的上游 `.test.ts`）按设计不在行表里。
        //
        // 曾一度把 5 条补进 manifest 让穷尽判据变绿——那是越权：它让 manifest 不再
        // 镜像 §1.1，两个 plan-mirroring 测试立刻变红。docs/plans/ 不在本任务的写
        // 范围，所以正确做法是把判据降到 manifest 真正能证明的那一条，并把
        // 「行表不是穷尽清单」写成下面这句注释而不是伪装成覆盖。
        //
        // **仍然钉死的东西**：一个非原生文件若引用的上游路径**一条都不**在 manifest
        // 声明里（只有共享模块 render.ts 靠 PACKAGE_UPSTREAM_SOURCES 兜底），说明它
        // 与本包的归属体系无关——那正是「真移植伪装成原生」的反向形态。
        if (cited.length > 0 && !cited.some(covered)) {
          offenders.push(`${rel} cites upstream path(s) none of which any manifest row or `
            + `SHARED_UPSTREAM_SOURCES declares: ${cited.slice(0, 3).join(', ')}`)
        }
      }
    } else {
      // ①：不再把「manifest 不可用」重复计入 c16 —— 它已经由 c17/c18/c19/c20 的
      // 失败记录承担，c16 的**扫描**部分（署名头）仍然照常出结论，在 c16 自己的
      // 记录里报。跨检查的同一个事实不重复计数。
      void commandsImportFailed
    }
    const nonVacuous = files.length > 0
    results.push(check('c16', 'omo-commands src signature headers', nonVacuous && offenders.length === 0,
      offenders.length > 0
        ? offenders.join('; ')
        : nonVacuous
          ? `${portedCount} ported .ts files carry "upstream source + @ v4.19.4 + semantic-port declaration" and `
            + `${nativeCount} DSH-native ones carry an explicit "no upstream counterpart" declaration, `
            + `over ${files.length} files`
          : `no .ts file under ${relative(REPO_ROOT, COMMANDS_SRC)}/ — assertion would be vacuous`))
  } catch (e) {
    results.push(check('c16', 'omo-commands src signature headers', false,
      `${relative(REPO_ROOT, COMMANDS_SRC)}/**/*.ts could not be scanned: ${String(e.message ?? e)}`))
  }

  // c17 — the omo-commands manifest ↔ src file set, c13's rule for this package.
  // Every manifest id must have `src/commands/<id>.ts` AND `src/templates/<id>.ts`;
  // every file in either directory must belong to a manifest id. The template
  // half is the part that rots: a port that lands its handler and forgets its
  // template still boots, and no unit test imports the missing file.
  if (commandsManifest !== null) {
    try {
      const ids = commandsManifest.COMMAND_MANIFEST.map((entry) => entry.id).sort()
      const problems = []
      if (ids.length === 0) problems.push('COMMAND_MANIFEST is empty — the assertion would be vacuous')
      const commandFiles = readdirSync(COMMANDS_CMD_DIR)
        .filter((n) => n.endsWith('.ts'))
        .map((n) => n.slice(0, -'.ts'.length))
        .sort()
      const templateFiles = readdirSync(COMMANDS_TPL_DIR)
        .filter((n) => n.endsWith('.ts'))
        .map((n) => n.slice(0, -'.ts'.length))
        .sort()
      // Files that are infrastructure rather than per-command ports: they have no
      // manifest row by design (T3's registrar module, the renderer, the shared
      // types/errors helpers, the skill catalog reader). Named here rather than
      // pattern-matched so an unexplained new file is a FAIL, not a silent skip.
      const SHARED = ['command-types', 'errors', 'user-message', 'render', 'index']
      const commandOwners = commandFiles.filter((name) => !SHARED.includes(name))
      const templateOwners = templateFiles.filter((name) => !SHARED.includes(name))
      // Q-3 的同一个裁定：`ulw-plan` **没有** src 文件，因为注册它会遮蔽手势桥。
      // 把它写进豁免集而不是用 `pending` 过滤 —— 过滤会把"第二个漏翻转的行"一并
      // 藏起来，而豁免集会让它当场报红。
      const NO_CODE = new Set(['ulw-plan'])
      for (const id of ids) {
        if (NO_CODE.has(id)) {
          if (commandOwners.includes(id) || templateOwners.includes(id)) {
            problems.push(`'${id}' is the Q-3 gesture-bridge row and must have NO src/commands or src/templates file, but one exists`)
          }
          continue
        }
        if (!commandOwners.includes(id)) problems.push(`manifest id '${id}' has no src/commands/${id}.ts`)
        if (!templateOwners.includes(id)) problems.push(`manifest id '${id}' has no src/templates/${id}.ts`)
      }
      for (const name of commandOwners) {
        if (!ids.includes(name)) problems.push(`src/commands/${name}.ts has no manifest entry`)
      }
      for (const name of templateOwners) {
        if (!ids.includes(name)) problems.push(`src/templates/${name}.ts has no manifest entry`)
      }
      // 每一行都必须**声明**上游源（署名面的机读一半）。注意断言的是"非空"而不是
      // "文件存在"：这些是**上游仓库**里的路径（packages/…），本仓并不复制它们，
      // 第一次写成 existsSync(patches/omo-dsh/<upstream path>) 时 17 条全部报红 ——
      // 那是在断言一个从一开始就不成立的事实。
      const unattributed = commandsManifest.COMMAND_MANIFEST
        .filter((entry) => !Array.isArray(entry.upstreamSources) || entry.upstreamSources.length === 0)
        .map((entry) => entry.id)
      if (unattributed.length > 0) problems.push(`manifest rows declaring no upstream source: ${unattributed.join(', ')}`)
      results.push(check('c17', 'omo-commands manifest ↔ src file set', problems.length === 0,
        problems.length > 0
          ? problems.join('; ')
          : `${ids.length} manifest ids, each with both src/commands/<id>.ts and src/templates/<id>.ts; `
            + `${commandOwners.length + templateOwners.length} owner files all accounted for; every row declares its upstream sources`))
    } catch (e) {
      results.push(check('c17', 'omo-commands manifest ↔ src file set', false,
        `omo-commands src could not be scanned: ${String(e.message ?? e)}`))
    }

    // c18 — the omo-commands manifest ↔ phase4-commands.md §1. §1 is the
    // commands baseline, exactly as phase3-hooks.md §1 / phase4-commands.md §1.2
    // are the hooks baseline c14 reads. `ulw-plan` is the ONE row allowed to stay
    // `pending` forever (Q-3: registering it would shadow the gesture bridge), so
    // it is an EXPLICIT exemption rather than a filtered-out oddity — if a second
    // pending row ever appears, this record is what notices.
    try {
      const baseline = join(REPO_ROOT, 'docs', 'plans', 'phase4-dev', 'phase4-commands.md')
      const label = relative(REPO_ROOT, baseline)
      const lines = readFileSync(baseline, 'utf8').split('\n')
      let inSectionOne = false
      const docRows = []
      for (const line of lines) {
        if (/^## 1\./.test(line)) { inSectionOne = true; continue }
        if (/^## 2\./.test(line)) { inSectionOne = false; continue }
        if (!inSectionOne) continue
        const row = line.match(/^\|\s*(C-\d+)\s*\|(.*)$/)
        if (row === null) continue
        const cells = row[2].split('|').map((cell) => cell.trim())
        // §1 的命令面表格：`| C-0x | /命令 | 形态 | 状态 | 语义摘要 |`
        const commandCell = cells[0] ?? ''
        const statusCell = cells[2] ?? ''
        const id = commandCell.match(/`\/([^`]+)`/)
        if (id === null) continue
        docRows.push({ heading: row[1], id: id[1], statusCell, moduleCell: cells[1] ?? '' })
      }
      const problems = []
      if (docRows.length === 0) {
        problems.push(`no command row parsed from ${label} §1 — the assertion would be vacuous (table format changed?)`)
      }
      const manifestIds = commandsManifest.COMMAND_MANIFEST.map((entry) => entry.id)
      const ported = manifestIds.filter((id) =>
        commandsManifest.COMMAND_MANIFEST.find((entry) => entry.id === id).status === 'ported')
      const pending = manifestIds.filter((id) => !ported.includes(id))
      // Q-3 的永久豁免。写死不是"再抄一份名单"：它是**一条裁定**，不是一次同步
      // ——ulw-plan 永不注册，所以它的 pending 状态是设计而非漂移。与之相对，
      // 任何第二个 pending 行都是真的漏翻转。
      const FOREVER_PENDING = new Set(['ulw-plan'])
      const unexpectedPending = pending.filter((id) => !FOREVER_PENDING.has(id))
      if (unexpectedPending.length > 0) {
        problems.push(`manifest pending rows other than the Q-3 ${[...FOREVER_PENDING].join('/')} exemption: ${unexpectedPending.join(', ')} (each should have flipped to ported)`)
      }
      for (const id of FOREVER_PENDING) {
        if (!pending.includes(id)) {
          problems.push(`${id} is no longer pending — if it was registered, the Q-3 gesture-bridge exemption is void and c17 will say so`)
        }
      }
      // 移植组对账：文档标「移植」的行 ⇔ manifest 的 ported 行。
      // P4-T16 评审 MINOR-5：判据此前是 `/移植/`，而「待移植」「未移植」同样匹配
      // ——文档侧的单侧漏翻在这一侧**完全不可见**。
      //
      // 不能直接把判据换成 c14 的 `已移植`：phase4-commands.md §1 的命令面用的是
      // 另一套词（`**移植**` / `**移植（降级形态）**` / `**移植（收窄）**`），
      // docs/plans/ 不是本任务的写范围。改成**否定优先**：凡是以否定词开头的格一律
      // 排除，其余含「移植」即算已移植。既不假装文档用了 c14 的词，又让
      // 「已移植 → 待移植」的漏翻当场可见。
      const NOT_PORTED = /^(?:待|未|不|非|skip|defer)/
      // 单元格是 `**移植**` 这种带星号的 Markdown，第一版直接拿它去测 `^待` 永远
      // 不中——于是**待移植**仍被判成已移植，MINOR-5 的反跑随即全绿。先剥星号。
      const isPortedCell = (cell) => {
        const bare = cell.replace(/\*\*/g, '').trim()
        return bare.includes('移植') && !NOT_PORTED.test(bare)
      }
      const docPorted = docRows.filter((row) => isPortedCell(row.statusCell))
      const notPorted = docRows.filter((row) => !isPortedCell(row.statusCell))
      const docPortedIds = docPorted.map((row) => row.id).sort()
      const missing = ported.filter((id) => !docPortedIds.includes(id))
      const extra = docPortedIds.filter((id) => !manifestIds.includes(id))
      if (missing.length > 0) problems.push(`ported manifest ids absent from ${label} §1: ${missing.join(', ')}`)
      if (extra.length > 0) problems.push(`${label} §1 移植 rows with no manifest entry: ${extra.join(', ')}`)
      const renames = docRows
        .filter((row) => row.id !== row.heading)
        .map((row) => `${row.heading}/${row.moduleCell.slice(0, 28)}… → ${row.id}`)
        .join(', ')
      results.push(check('c18', 'omo-commands manifest ↔ coverage baseline', problems.length === 0,
        problems.length > 0
          ? problems.join('; ')
          // 不是等式，说人话：文档的「已移植」行里有一条（ulw-plan）被 Q-3 裁定永久
          // 豁免，manifest 侧它合法地停在 pending；其余行两侧相等。P4-T16 评审 MINOR-5
          // 指出此前打印的 `6 移植 rows == the 5 ported manifest ids` 是**假等式**——
          // 6 ≠ 5 却在说「==」。
          : `${docPorted.length} 移植 rows in ${label} §1; [${[...FOREVER_PENDING].filter((id) => docPortedIds.includes(id)).join(', ')}] `
            + `are exempt by the Q-3 ruling; the remaining ${docPorted.length - [...FOREVER_PENDING].filter((id) => docPortedIds.includes(id)).length} `
            + `are exactly the ${ported.length} ported manifest ids `
            + `of ${manifestIds.length} total; pending = [${pending.join(', ')}]; `
            + `non-ported §1 rows: [${notPorted.map((r) => `${r.heading}/${r.id}`).join(', ') || 'none'}]`
            + (renames === '' ? '' : ` (heading → id: ${renames})`)))
    } catch (e) {
      results.push(check('c18', 'omo-commands manifest ↔ coverage baseline', false,
        `phase4-commands.md §1 could not be read: ${String(e.message ?? e)}`))
    }

    // c19 — the vendored skills' three登记 surfaces, and the zero-patch anchor.
    // A vendored skill is declared in THREE places that no test cross-checked:
    // the manifest's `vendoredSkills`, the NOTICES table, and the license gate's
    // directory census. Any one of them can gain or lose a skill and the other
    // two keep passing. Plus: `dsh-skill*` must have NO patch under patches/ — the
    // vendored-skill surface is the upstream *content*, and patching dsh's own
    // skill loader would make "vendor faithful" false in a way nothing notices.
    try {
      const problems = []
      const names = listVendorSkillDirectoriesSafe(commandsSkills)
      if (!Array.isArray(names) || names.length === 0) {
        problems.push('could not read the vendored skill name set from the manifest module — the assertion would be vacuous')
      }
      const notices = readFileSync(join(REPO_ROOT, 'THIRD_PARTY_NOTICES.md'), 'utf8')
      const missingNotices = names.filter((name) => !notices.includes(`\`${name}\``))
      // P4-T16 评审 MINOR-4：这一段原先是**同源自比较**——`names` 来自
      // `listVendorSkillDirectories(VENDOR_SKILLS_DIR)`，而 `onDisk` 也是
      // `readdirSync(VENDOR_SKILLS_DIR)`，两者必然相等，`missingOnDisk` /
      // `undeclaredOnDisk` 永远为空，两个分支**不可达**。真正独立的第三个数是
      // `EXPECTED_VENDOR_SKILL_COUNT`（manifest 自己声明的常量，此前无人核对）。
      const onDisk = readdirSync(VENDOR_SKILLS_DIR).sort()
      const declared = [...names].sort()
      if (commandsSkills.EXPECTED_VENDOR_SKILL_COUNT !== declared.length) {
        problems.push(`manifest lists ${declared.length} vendored skills but EXPECTED_VENDOR_SKILL_COUNT is `
          + `${commandsSkills.EXPECTED_VENDOR_SKILL_COUNT} — the count nobody was checking`)
      }
      if (commandsSkills.EXPECTED_VENDOR_SKILL_COUNT !== onDisk.length) {
        problems.push(`${relative(REPO_ROOT, VENDOR_SKILLS_DIR)} holds ${onDisk.length} directories, `
          + `EXPECTED_VENDOR_SKILL_COUNT says ${commandsSkills.EXPECTED_VENDOR_SKILL_COUNT}`)
      }
      // NOTICES 面（真正的第三方，c19 的存在理由）仍然独立。
      if (missingNotices.length > 0) {
        problems.push(`vendored skills with no THIRD_PARTY_NOTICES.md entry: ${missingNotices.join(', ')}`)
      }
      // `dsh-skill*` 零 patch：本仓**不**给 dsh 自己的 skill 加载器打补丁。
      // P4-T16 评审 MINOR-8：原先只匹配**文件名**，评审实证
      // `patches/omo-dsh/omo-hooks/src/skill-loader.ts`（文件名里没有 dsh-skill）
      // 全绿漏放——那正是打补丁的真实形态：改本仓的某个文件去接管 dsh 的 skill 行为。
      // 现在按 **package.json 的 name** 判定（与 c15 同一判据），并额外把整条路径里
      // 出现 `dsh-skill` 的目录也计入。
      const dshSkillPatches = []
      const skillSurfacePatches = []
      const walk = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const full = join(dir, entry.name)
          if (entry.isDirectory()) { if (entry.name !== 'vendor') walk(full) }
          else if (!entry.isFile()) continue
          else if (entry.name === 'package.json') {
            try {
              const parsed = JSON.parse(readFileSync(full, 'utf8'))
              if (typeof parsed?.name === 'string' && parsed.name.includes('dsh-skill')) {
                dshSkillPatches.push(`${relative(REPO_ROOT, full)} (package name ${parsed.name})`)
              }
            } catch { /* a malformed package.json is not this check's business */ }
          } else if (SKILL_SURFACE_PATTERN.test(entry.name) && !DSH_OWN_SKILL_MODULES.has(entry.name)) {
            // 评审实证的漏放形态：`patches/omo-dsh/omo-hooks/src/skill-loader.ts`——
            // 手工重写的 skill 加载器，文件名里**没有** dsh-skill，于是两种按名的
            // 判据都看不见它。补一条按**基名**的判据，覆盖 dsh skill 面自己的
            // 入口名（skill-loader / skill-registry / skill-registry.ts…）。
            //
            // ⑤ 再审：豁免此前是 `!entry.name.startsWith('skills')`，前缀豁免顺带
            // 保护了 `skills-loader.ts` / `skills-registry.ts` 这类**真正**的替换物。
            // 收窄为精确基名清单 `DSH_OWN_SKILL_MODULES`：只有本仓自己的那一个
            // 模块名被豁免。
            skillSurfacePatches.push(relative(REPO_ROOT, full))
          } else if (/dsh-skill/.test(relative(REPO_ROOT, full))) {
            dshSkillPatches.push(relative(REPO_ROOT, full))
          }
        }
      }
      walk(join(REPO_ROOT, 'patches'))
      if (dshSkillPatches.length > 0) {
        problems.push(`patches touching dsh's own skill packages must not exist (the vendored surface is upstream content, left faithful): ${dshSkillPatches.join(', ')}`)
      }
      if (skillSurfacePatches.length > 0) {
        problems.push(`patches re-implementing dsh's skill loader surface must not exist: ${skillSurfacePatches.join(', ')}`)
      }
      // ── license 面（MINOR-9；再审 ② 改写）──
      //
      // 第一版的理由「vendor 目录没有独立的 package.json，license 事实只落在
      // NOTICES 上」是**反的**：`patches/omo-dsh/vendor/shared-skills/package.json`
      // 确实存在，且带 `license: "SUL-1.0"`。也就是说许可事实有两个落点，而当时
      // 没有任何断言把它们绑在一起——NOTICES 写错、package.json 写对，门照样绿。
      //
      // 现在的事实源是 package.json 的 `license` 字段，NOTICES 是必须**与之一致**
      // 的人类可读面。第二个断言不是「不许有 LICENSE 文件」，而是**单一事实源**：
      // 许可条款只允许由 package.json 声明一处；旁边再立一个 LICENSE 文件，等于给
      // 同一件事第二个可以各自漂移的来源。原来的措辞（「自带许可文件 = 违规」）
      // 把这个说成了「不得存在」，那是比真实规则更宽的禁止，理由也站不住。
      let vendorLicense = null
      const vendorPkgPath = join(OMO_PATCH_DIR, 'vendor', 'shared-skills', 'package.json')
      if (!existsSync(vendorPkgPath)) {
        problems.push(`${relative(REPO_ROOT, vendorPkgPath)} is missing: the vendored skills' licence has no field to read`)
      } else {
        try {
          const parsed = JSON.parse(readFileSync(vendorPkgPath, 'utf8'))
          vendorLicense = typeof parsed?.license === 'string' ? parsed.license : null
          if (vendorLicense === null) {
            problems.push(`${relative(REPO_ROOT, vendorPkgPath)} declares no \`license\` field — the licence surface is unstated`)
          }
        } catch (e) {
          problems.push(`${relative(REPO_ROOT, vendorPkgPath)} could not be parsed: ${String(e.message ?? e)}`)
        }
      }
      const licenseMentions = (notices.match(/SUL-1\.0/g) ?? []).length
      if (licenseMentions === 0) {
        problems.push('THIRD_PARTY_NOTICES.md declares no SUL-1.0 licence for the vendored content — the licence surface is unstated')
      } else if (vendorLicense !== null && !notices.includes(vendorLicense)) {
        problems.push(`the vendored package declares license=${JSON.stringify(vendorLicense)} but `
          + `THIRD_PARTY_NOTICES.md never states that identifier — the two licence surfaces disagree`)
      }
      // 单一事实源：package.json 已声明条款，目录里不得**另立**一个许可文件。
      for (const stray of ['LICENSE', 'LICENSE.md', 'LICENCE', 'COPYING']) {
        const strayPath = join(OMO_PATCH_DIR, 'vendor', 'shared-skills', stray)
        if (existsSync(strayPath)) {
          problems.push(`${relative(REPO_ROOT, strayPath)} stands alongside the package.json \`license\` field: `
            + `the terms must be declared in exactly one place, or the two drift`)
        }
      }
      results.push(check('c19', 'vendor skills NOTICES/manifest/count agreement + zero dsh-skill patch',
        problems.length === 0,
        problems.length > 0
          ? problems.join('; ')
          // MINOR-4：不再宣称「三方一致」——manifest 的名单与磁盘目录同源。
          // 真正的三方是 manifest 名单 / 磁盘目录 / **EXPECTED_VENDOR_SKILL_COUNT**
          // （独立的第三个数），NOTICES 是第四面且完全独立。
          : `${declared.length} vendored skills: manifest list == ${relative(REPO_ROOT, VENDOR_SKILLS_DIR)} == `
            + `EXPECTED_VENDOR_SKILL_COUNT (${commandsSkills.EXPECTED_VENDOR_SKILL_COUNT}), all named in `
            + `THIRD_PARTY_NOTICES.md, licence = ${JSON.stringify(vendorLicense)} from the vendor package.json `
            + `and stated in the notices (${licenseMentions} mention(s)), declared in exactly one place; `
            + `no patches/* package or path naming dsh-skill`))
    } catch (e) {
      results.push(check('c19', 'vendor skills NOTICES/manifest/count agreement + zero dsh-skill patch', false,
        `the vendored-skill census could not be read: ${String(e.message ?? e)}`))
    }

    // c20 — rename consistency. `start-work` and the `shared/` prefix are
    // UPSTREAM names; the v5 bare names (`ulw-execute`, bare kebab-case skill
    // names) are this repo's. A stale upstream name in a LOAD-BEARING position
    // — a command id, a skill name, a boot-marker line, a template file — is a
    // real bug, while the same string inside an attribution comment is exactly
    // what the notices are FOR. So the scan is over the machine-readable
    // surfaces only, never over comments.
    try {
      const problems = []
      const commandIds = commandsManifest.COMMAND_MANIFEST.map((entry) => entry.id)
      for (const id of commandIds) {
        if (id === 'start-work') problems.push("command id 'start-work' is the pre-v5 upstream name; the v5 anchor is 'ulw-execute'")
      }
      if (commandIds.includes('ulw-execute') === false) problems.push("'ulw-execute' is absent from the command manifest")
      for (const name of listVendorSkillDirectoriesSafe(commandsSkills)) {
        if (name.startsWith('shared/')) problems.push(`vendored skill registered under the 'shared/' prefix: ${name} (bare kebab-case only)`)
        if (name === 'start-work') problems.push("vendored skill 'start-work' is the pre-v5 name")
      }
      // 机器可读面：注册行与 manifest 行里不得出现旧名（署名注释除外）。
      const machineReadable = readFileSync(COMMANDS_MANIFEST_TS, 'utf8')
        .split('\n')
        .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
        .join('\n')
      const stale = machineReadable.match(/['"`]start-work['"`]/g)
      if (stale !== null) {
        problems.push(`${stale.length} quoted 'start-work' on non-comment manifest lines (attribution comments are exempt by construction)`)
      }
      // 裸名一致性：manifest 的 id 集合与 src 的文件集合必须都只有裸名。
      const prefixed = commandIds.filter((id) => /[/\s]/.test(id))
      if (prefixed.length > 0) problems.push(`command ids that are not bare names: ${prefixed.join(', ')}`)
      results.push(check('c20', 'rename consistency: v5 bare names, no start-work/shared/ residue',
        problems.length === 0,
        problems.length > 0
          ? problems.join('; ')
          : `${commandIds.length} bare command ids (incl. ulw-execute) + ${listVendorSkillDirectoriesSafe(commandsSkills).length} bare vendored skill names; `
            + "no 'start-work' or 'shared/' on any machine-readable surface (attribution comments exempt)"))
    } catch (e) {
      results.push(check('c20', 'rename consistency: v5 bare names, no start-work/shared/ residue', false,
        `the rename surfaces could not be read: ${String(e.message ?? e)}`))
    }
  }

  // c21 — the NOTICES counts are DERIVED, not transcribed.
  //
  // THIRD_PARTY_NOTICES.md is a legal artifact: a stale number in it is a wrong
  // statement to a user, and it stayed wrong for two port cycles. It said
  // "14 hook ids / 21 derived files" while the tree actually held 15 / 26 —
  // P4-T10's ulw-execute submodules and P4-T12's keyword-detector each moved it
  // and neither touched the prose. Correcting the number fixes this commit and
  // re-breaks two commits later, which is the whole failure mode: a count in a
  // document has no owner and no test.
  //
  // So this record recomputes the numbers from the two authorities that already
  // exist (manifest.ts and the filesystem) and requires the document to say the
  // same thing. The document stays the human-readable surface; the check is what
  // makes it unable to drift. A notices file cannot host executable assertions —
  // that is what this is.
  try {
    const notices = readFileSync(join(REPO_ROOT, 'THIRD_PARTY_NOTICES.md'), 'utf8')
    const hookTs = collectTsFiles(HOOKS_DIR)
    const topLevel = hookTs.filter((rel) => !rel.includes('/'))
    const submodules = hookTs.filter((rel) => rel.includes('/'))
    const derived = {
      ids: hooksManifest?.HOOK_MANIFEST.length,
      files: hookTs.length,
    }
    const problems = []
    if (derived.ids === undefined) throw new Error('the omo-hooks manifest was not imported, so the id count cannot be derived')
    const claimed = notices.match(/\*\*(\d+) hook ids \/ (\d+) derived files\*\*/)
    if (claimed === null) {
      problems.push('THIRD_PARTY_NOTICES.md carries no "**N hook ids / M derived files**" count line — the c21 anchor is gone')
    } else {
      const [, claimIds, claimFiles] = claimed
      if (Number(claimIds) !== derived.ids) {
        problems.push(`NOTICES claims ${claimIds} hook ids, the manifest has ${derived.ids}`)
      }
      if (Number(claimFiles) !== derived.files) {
        problems.push(`NOTICES claims ${claimFiles} derived files, ${relative(REPO_ROOT, HOOKS_DIR)} holds ${derived.files} (${topLevel.length} top-level + ${submodules.length} submodule)`)
      }
    }
    // 第二处：那条「计数不含它」的行必须说的是**同一个** ids/files 对，否则两段
    // 文字可以互相矛盾而门全绿。
    const exclusion = notices.match(/故 (\d+) ids \/ (\d+) files 的计数不含它/)
    if (exclusion === null) {
      // 第一次写成 `if (exclusion !== null) { … }`：锚点文本一旦漂移，这一条就
      // 变成**静默跳过**，而汇总行照旧打印 "the services-exclusion note …"，
      // 读起来像是核对过了。读不到锚点本身就是漂移，必须报红。
      problems.push('the src/services exclusion note carries no "故 N ids / M files 的计数不含它" anchor — the c21 cross-check is unreachable')
    } else {
      const [, exIds, exFiles] = exclusion
      if (Number(exIds) !== derived.ids || Number(exFiles) !== derived.files) {
        problems.push(`the src/services exclusion note says ${exIds}/${exFiles}, but the counts above it are ${derived.ids}/${derived.files}`)
      }
    }
    // 第三处：c13 自己打印的计数也必须是派生值，不是它自己的字面量。
    const c13 = results.find((r) => r.id === 'c13')
    if (c13 === undefined) {
      problems.push('c13 produced no result, so its file census could not be cross-checked')
    } else if (c13.pass) {
      const c13Top = c13.detail.match(/^(\d+) top-level listener files/)
      if (c13Top === null) {
        problems.push(`c13\'s detail no longer reports its top-level file count: ${c13.detail.slice(0, 60)}`)
      } else if (Number(c13Top[1]) !== topLevel.length) {
        problems.push(`c13 reports ${c13Top[1]} top-level listener files, the tree holds ${topLevel.length}`)
      }
    }
    results.push(check('c21', 'NOTICES / c13 counts are derived from manifest + filesystem, not transcribed',
      problems.length === 0,
      problems.length > 0
        ? problems.join('; ')
        : `NOTICES, the services-exclusion note and c13 all report ${derived.ids} hook ids / ${derived.files} derived files `
          + `(${topLevel.length} top-level + ${submodules.length} submodule), recomputed from manifest.ts + ${relative(REPO_ROOT, HOOKS_DIR)}`))
  } catch (e) {
    results.push(check('c21', 'NOTICES / c13 counts are derived from manifest + filesystem, not transcribed', false,
      `the count cross-check could not run: ${String(e.message ?? e)}`))
  }

  // ── c29 — the ast-grep provisioning layer: file set ↔ headers ↔ seam ↔ NOTICES ──
  //
  // WHY THIS RECORD EXISTS (P6-T6, fork G (G-A) 裁定对象的静态门之家，FORKS.md §2.7).
  // `ast-grep-sg-provision` 是 roster 第一个带**非 hook 供给层**的条目：供给层住在
  // src/ast-grep/，不在 src/hooks/——c12 的署名头扫描、c13 的文件集双向核对、c21 的
  // NOTICES 计数全部只覆盖 src/hooks/，于是整个移植单元的供给半边（6 个实现文件 +
  // 它们的上游归属 + hook↔barrel 的唯一接线 + manifest 行的文件算术）原本没有任何
  // 门能看见。src/services/ 的先例（P4-T8）立的是「不入 c13 计数」的规矩，但没有给
  // 它配计数器；这里补上，且把规矩本身也钉住：计数镜像漂移 = 本记录红。
  //
  // 九臂，全部独立于被检对象自身的自述：
  //   ① 文件集双向：磁盘 6 文件 ↔ 显式名册（增删改名都红）；
  //   ①b barrel 多重集臂：barrel 的**全部** `export * from '…'` 说明符（不限 `./`
  //      前缀）规范化后的**多重集** ↔ **显式名册去掉 index.ts 自身**（名册与磁盘的
  //      相等由 ① 单独钉；ARBITRATION-r1 B-MINOR-1 补——原 ① 只把磁盘与名册对齐，
  //      看不见「文件在、barrel 漏 re-export」的半存活；ARBITRATION-r3 B-MINOR-3a
  //      强化——原臂是单向**包含**而非多重集：重复 re-export 绿且 PASS 行自打
  //      「6 of 5」，而限 `./` 的正则对 `export * from '../hooks/…'` 整条失明）。
  //      现在：排序逐项 + 长度对账 + 重复项具名 + 越界说明符具名原文；成员集为空
  //      亦红，空集等于空集不是证明。
  //      RESIDUAL BOUNDARY, not claimed closed：**文本正则看不见注释形态**——
  //      `// export * from './x.ts'` 未锚行首的正则照中，本臂会打「5 of 5」而
  //      接线已死（ARBITRATION-r2 B-R2-MAJOR-1 亲验复现，钩子运行时
  //      `deps.findSgBinary is not a function`）。本臂保留，因为它是唯一能**具名
  //      缺谁**的臂。兜底是 ①c 的运行时臂——但**兜的是钩子实际经 barrel 消费的
  //      四个缝符号**（findSgBinarySync / provisionSgBinary / astGrepRuntimeDir /
  //      SG_PINNED_VERSION，与 hook 的 import 面逐字一致：ast-grep-sg-provision.ts
  //      :97-101 的四件运行时值；同一 import 块 :102-103 的 `type SgProvisionOptions`
  //      / `type SgResolverOptions` 是纯类型，Node strip-only 擦除后运行时根本不存在，
  //      ①c 结构上看不见它们）。**成员导出缺失方向，⊆ 不覆盖**：⊆ 是单向语义，少
  //      一个成员只会让 barrel 命名空间变小，永远不违反子集。本轮实测把两种形态
  //      分别钉死：把 `export * from './types.ts'` **整行删除** → 本臂红并具名
  //      types.ts（4 ≠ 5，长度对账）；**注释掉**同一行 → c29 仍 38/38 PASS（未锚
  //      行首的正则照收注释行，①b 亦绿，①c 的四符号与 ⊆ 均不受影响）。后者的门
  //      是**门 1 typecheck**，本轮实测红于 ast-grep-sg-provision.ts(102,8) 与
  //      (103,8)：TS2305 `has no exported member 'SgProvisionOptions' /
  //      'SgResolverOptions'`。属已知边界，不是这段散文（c23/c24/c25/c28 同款体例）。
  //   ①c barrel 运行时臂：真的 `await import()` 一次 barrel，断言钩子经 barrel
  //      消费的四个符号在运行时存在且 typeof 正确，缺员逐条具名；import 抛错
  //      也红，绝不回落到文本臂。派生断言（r3 B-MINOR-3b）：barrel 运行时命名空间
  //      ⊆ 五成员模块运行时导出之并——并集由代码 import 五成员算出，不手抄名字。
  //      RESIDUAL BOUNDARY：只证**接线在位**，不证语义；语义 stub（typeof 对、
  //      行为空）由单测的行为断言兜底（c23/c24/c25/c28 同款声明）。
  //   ② 署名头：每个供给层文件的上游 span `packages/utils/src/ast-grep/`、冻结版本
  //      `v4.19.4`、移植声明（PORT_DECLARATIONS，房屋体例中文）三件齐；
  //   ③ 接线：src/hooks/ast-grep-sg-provision.ts 必须 import barrel
  //      `../ast-grep/index.ts`（唯一入口），且不得更深挖单模块（半存活防线）；
  //   ④ manifest 行：id/event 钉死，行内 upstreamFiles/upstreamTestFiles 的文件
  //      算术（9 = hook 2 + 供给层 6 + which.ts 1；5 = hook 1 + 供给层 4）与磁盘、
  //      barrel 成员集三方对账；
  //   ④b upstreamFiles 全集臂：与一份显式 9 项常量做**多重集**比较（排序逐项 +
  //      长度对账，ARBITRATION-r1 B-MINOR-1 补——④ 钉的是数量，把第 9 项换成
  //      任意别的路径它仍绿；这里钉的是每一项的名字）。
  //   ④c upstreamTestFiles 全集臂：同法，显式 5 项常量多重集（hook 1 + 供给层
  //      4；ARBITRATION-r2 A-R2-NIT-2 补——④ 的 5 只是数量）。
  //   ⑤ NOTICES 镜像：THIRD_PARTY_NOTICES.md 的 `src/ast-grep/ 供给层 = N files`
  //      必须等于磁盘实测；⑤b 再把逐文件表的 derived 路径与磁盘双向对账，
  //      上游路径逐行等于 upstreamByDerived，并与 manifest 双向对账；处置列只接受
  //      semantic port only + 可选注记。
  if (hooksManifest === null) {
    results.push(check('c29', 'ast-grep provisioning layer ↔ seam wiring ↔ NOTICES', false,
      'manifest.ts could not be imported — the provisioning-layer cross-check would be vacuous'))
  } else try {
    const problems = []
    const layerFiles = collectTsFiles(AST_GREP_DIR)
    // ONE authored per-file attribution contract feeds the filesystem roster,
    // the manifest's expected upstream multiset, and each NOTICES row below.
    // In particular, sg-resolver has a second semantic source (whichOnPath).
    const upstreamByDerived = new Map([
      ['src/ast-grep/index.ts', ['packages/utils/src/ast-grep/index.ts']],
      ['src/ast-grep/install-script.ts', ['packages/utils/src/ast-grep/install-script.ts']],
      ['src/ast-grep/sg-manifest.ts', ['packages/utils/src/ast-grep/sg-manifest.ts']],
      ['src/ast-grep/sg-provisioner.ts', ['packages/utils/src/ast-grep/sg-provisioner.ts']],
      ['src/ast-grep/sg-resolver.ts', ['packages/utils/src/ast-grep/sg-resolver.ts', 'packages/utils/src/runtime/which.ts']],
      ['src/ast-grep/types.ts', ['packages/utils/src/ast-grep/types.ts']],
    ])
    const wantLayer = [...upstreamByDerived.keys()].map((derived) => derived.slice('src/ast-grep/'.length))
    const missingLayer = wantLayer.filter((rel) => !layerFiles.includes(rel))
    const extraLayer = layerFiles.filter((rel) => !wantLayer.includes(rel))
    if (missingLayer.length > 0) problems.push(`provisioning layer files missing: ${missingLayer.join(', ')}`)
    if (extraLayer.length > 0) problems.push(`provisioning layer files not in the ported-unit roster: ${extraLayer.join(', ')}`)
    for (const rel of layerFiles) {
      const header = signatureHeader(readFileSync(join(AST_GREP_DIR, rel), 'utf8'))
      if (!header.includes('packages/utils/src/ast-grep/')) problems.push(`${rel}: signature header names no upstream packages/utils/src/ast-grep/ span`)
      if (!header.includes('v4.19.4')) problems.push(`${rel}: signature header omits the frozen baseline tag v4.19.4`)
      if (!PORT_DECLARATIONS.some((word) => header.includes(word))) problems.push(`${rel}: signature header carries no port declaration`)
    }
    // TypeScript's full AST excludes comments and distinguishes strings from
    // syntax. The barrel is required on the static face; the deeper-module ban
    // covers static import/re-export, side-effect import, and dynamic import().
    const { staticSpecifiers: hookStaticSpecifiers, moduleSpecifiers: hookModuleSpecifiers, unresolvedDynamicImports } = collectModuleSpecifiers(join(HOOKS_DIR, 'ast-grep-sg-provision.ts'))
    if (unresolvedDynamicImports.length > 0) problems.push(`the hook has dynamic import(s) whose specifier cannot be statically determined — the barrel-only seam cannot be proven: ${unresolvedDynamicImports.join(' | ')}`)
    if (!hookStaticSpecifiers.includes('../ast-grep/index.ts')) problems.push('the hook does not import the provisioning barrel ../ast-grep/index.ts — the single-import seam is broken')
    for (const deeper of wantLayer.filter((rel) => rel !== 'index.ts').map((rel) => `../ast-grep/${rel}`)) {
      if (hookModuleSpecifiers.includes(deeper)) problems.push(`the hook reaches deeper than the barrel (${deeper}) — half-survival through a renamed module becomes possible`)
    }
    // ①b **barrel 多重集臂**（ARBITRATION-r1 B-MINOR-1，r3 B-MINOR-3 强化）：barrel
    // 的 re-export 说明符**多重集**必须恰等于显式名册去掉 index.ts 自身（名册与磁盘
    // 的相等由 ① 单独钉）。原 ① 只把**磁盘**与名册对齐——删掉一条
    // `export * from './sg-resolver.ts'`，磁盘仍是 6 文件、① 仍绿，而 hook 经
    // barrel 再也拿不到 resolver：这正是本记录要防的「文件在、接线断」半存活，
    // 此前只有 NOTICES 的一句话守着。成员名一个也不手抄进比较式以外的地方——
    // wantBarrel 从 wantLayer 派生，成员多重集从 barrel 正则读出，两边都是读出来的。
    // r3 补的两道（均亲验复现于修前）：
    //   * 重复 re-export 曾绿——missing/extra 是单向**包含**过滤，重复项既不在
    //     missing 也不在 extra，门还自打「barrel members (6 of 5)」把矛盾印在
    //     PASS 行上；这里 length 对账 + 重复项具名，两者都拦。
    //   * 非 `./` 前缀曾不可见——旧正则 `'\.\/([^']+\.ts)'` 只认相对本目录，
    //     `export * from '../hooks/ast-grep-sg-provision.ts'`（把 hook 本体拉进
    //     供给层，层级倒挂）整条消失；这里解析**全部** re-export 说明符，
    //     规范化后非层成员即具名红（报原文说明符，让读者看见越界的那一边）。
    const barrelSrc = readFileSync(join(AST_GREP_DIR, 'index.ts'), 'utf8')
    const barrelSpecifiers = [...barrelSrc.matchAll(/export\s+\*\s+from\s+['"]([^'"]+)['"]/g)].map((match) => match[1] ?? '')
    const barrelMembers = barrelSpecifiers.map((specifier) => specifier.replace(/^\.\//, ''))
    const wantBarrel = wantLayer.filter((rel) => rel !== 'index.ts')
    const wantBarrelSorted = [...wantBarrel].sort()
    const barrelSorted = [...barrelMembers].sort()
    const missingBarrel = wantBarrelSorted.filter((rel) => !barrelMembers.includes(rel))
    const extraBarrel = barrelSpecifiers.filter((specifier) => !wantBarrelSorted.includes(specifier.replace(/^\.\//, '')))
    const duplicateBarrel = barrelMembers.filter((rel, index) => barrelMembers.indexOf(rel) !== index)
    if (missingBarrel.length > 0) problems.push(`the provisioning barrel re-exports none of: ${missingBarrel.join(', ')} — the layer is on disk but invisible through the single import seam`)
    if (extraBarrel.length > 0) problems.push(`the provisioning barrel re-exports specifiers the layer does not hold: ${extraBarrel.join(', ')}${extraBarrel.some((spec) => spec.startsWith('../')) ? ' — a specifier escaping the provisioning directory turns the layer inside out (the hook re-entering the layer it consumes)' : ''}`)
    if (duplicateBarrel.length > 0) problems.push(`the provisioning barrel re-exports the SAME module more than once: ${[...new Set(duplicateBarrel)].join(', ')} — a one-way containment check cannot see a duplicate, and the seam would carry two bindings for one name`)
    if (barrelSorted.length !== wantBarrelSorted.length) problems.push(`the provisioning barrel re-exports ${barrelSorted.length} specifiers against the roster's ${wantBarrelSorted.length} — the multiset lengths differ, so no containment result can be trusted`)
    // 成员集自身也须非空：0 成员的 barrel 会让上面几条同时沉默（空集 == 空集）。
    if (barrelMembers.length === 0) problems.push('the provisioning barrel re-exports NOTHING — the barrel arm would be vacuous')
    // ①c **运行时臂**（ARBITRATION-r2 B-R2-MAJOR-1，阻断级）：文本臂读的是字节，
    // 而字节不是接线。仲裁员亲验、本轮复现：`// export * from './sg-resolver.ts'`
    // 一行注释掉，正则 `/export \* from '\.\/([^']+\.ts)'/` 未锚行首 → 注释行照中
    // → ①b 仍打「barrel members (5 of 5)」PASS，而 hook 经 barrel 拿到的
    // findSgBinarySync 已是 undefined，钩子在运行时静默死掉
    // （`deps.findSgBinary is not a function`），单测 8/8 照绿、belt 照绿、探针照绿。
    // 所以这里**真的 import 一次**（本脚本 hooksManifest / commandsManifest / teamManifest
    // 三处 `await import(pathToFileURL(…))` 的同一先例——按**构造**点名而非行号：本记录
    // 每往自己头上加一行，同文件内的数字锚就集体漂移一次，本轮已有两个当场失效并更正），断言四个
    // 钩子实际消费的导出在**运行时**存在——注释、改名、条件导出、循环依赖，任何
    // 让字节看着对而模块面缺员，都只能在这里红。缺员逐条具名。
    // RESIDUAL BOUNDARY, not claimed closed：**本臂只证明接线在位**——四符号非
    // undefined 且 typeof 正确，即「hook 拿得到东西、形状对」；它**不证明语义**：
    // 一个 `export function findSgBinarySync(){return null}` 的语义 stub，typeof 仍
    // 是 function，本臂照绿。语义由 tests/omo-hooks/ast-grep-sg-provision.test.ts
    // 的行为断言兜底（同一 seam 的第二个读者，门 2），不是由这段注释兜底
    // （c23/c24/c25/c28 同款声明）。
    try {
      const barrelRuntime = await import(pathToFileURL(join(AST_GREP_DIR, 'index.ts')).href)
      // 名字与期望的 typeof 都是手写的——但它们是**契约**而非被测对象的自述：
      // 这四个符号是 src/hooks/ast-grep-sg-provision.ts 经 barrel 唯一要用的面。
      for (const [symbolName, wantKind] of [['findSgBinarySync', 'function'], ['provisionSgBinary', 'function'], ['astGrepRuntimeDir', 'function'], ['SG_PINNED_VERSION', 'string']]) {
        const got = barrelRuntime[symbolName]
        if (got === undefined) problems.push(`the provisioning barrel exports NO '${symbolName}' at RUNTIME — the hook reaches it through this barrel and would die at boot with "is not a function"; a commented-out re-export passes every textual arm and is caught only here`)
        else if (typeof got !== wantKind) problems.push(`the provisioning barrel's '${symbolName}' is a ${typeof got} at runtime, the seam wants ${wantKind}`)
      }
      // ①c 派生断言（ARBITRATION-r3 B-MINOR-3b）：**barrel 运行时命名空间 ⊆ 五个
      // 层成员模块运行时导出的并集**。并集是**代码 import 五个成员算出来的**，不是
      // 手抄的名字——成员名册来自 wantBarrel（① 的派生），所以这条断言没有第三个
      // 事实源可漂移。并集外的符号只有一个来源：barrel 自己加了层外的出口（手写的
      // 具名 export，或 ①b 抓到的那种越界 re-export 在运行时真的把外面拉了进来）。
      // `export *` 不转发 default，故两侧同剔。
      const memberExports = new Set()
      for (const rel of wantBarrel) {
        const memberRuntime = await import(pathToFileURL(join(AST_GREP_DIR, rel)).href)
        for (const key of Object.keys(memberRuntime)) if (key !== 'default') memberExports.add(key)
      }
      const strayExports = Object.keys(barrelRuntime).filter((key) => key !== 'default' && !memberExports.has(key))
      if (strayExports.length > 0) problems.push(`the provisioning barrel's runtime namespace carries symbols NO layer member exports: ${strayExports.join(', ')} — the barrel is adding an exit the provisioning layer does not own`)
    } catch (importError) {
      problems.push(`the provisioning barrel could not be imported for the runtime arm: ${String(importError.message ?? importError)} — the seam cannot be proven live, so this FAILs rather than falls back to the textual arms`)
    }
    const wantUpstream = [
      'packages/omo-opencode/src/hooks/ast-grep-sg-provision/hook.ts',
      'packages/omo-opencode/src/hooks/ast-grep-sg-provision/index.ts',
      ...[...upstreamByDerived.values()].flat(),
    ]
    const wantUpstreamTests = [
      'packages/omo-opencode/src/hooks/ast-grep-sg-provision/ast-grep-sg-provision.test.ts',
      'packages/utils/src/ast-grep/install-script.test.ts',
      'packages/utils/src/ast-grep/sg-manifest.test.ts',
      'packages/utils/src/ast-grep/sg-provisioner.test.ts',
      'packages/utils/src/ast-grep/sg-resolver.test.ts',
    ]
    const row = hooksManifest.HOOK_MANIFEST.find((entry) => entry.id === 'ast-grep-sg-provision')
    if (row === undefined) problems.push("manifest carries no row with id 'ast-grep-sg-provision' — the provisioning layer lost its owner")
    else {
      if (row.event !== 'session/created') problems.push(`the ast-grep-sg-provision row fires on '${row.event}', not the nailed seam event 'session/created'`)
      if (row.upstreamFiles.length !== wantUpstream.length) problems.push(`row upstreamFiles is ${row.upstreamFiles.length}, the authored upstream contract has ${wantUpstream.length} (hook 2 + provisioning ${wantUpstream.length - 2})`)
      if (row.upstreamTestFiles.length !== wantUpstreamTests.length) problems.push(`row upstreamTestFiles is ${row.upstreamTestFiles.length}, the authored test-seed contract has ${wantUpstreamTests.length}`)
      // ④b **upstreamFiles 全集臂**（ARBITRATION-r1 B-MINOR-1）：上面的算术只钉住**数量**——把
      // 第 9 项换成任意一条别的路径（`packages/utils/src/runtime/which.ts` →
      // `packages/utils/src/runtime/anything.ts`），9 仍是 9、④ 仍绿，而行从此
      // 为一个本移植单元从未碰过的上游文件背书。这里把 9 项写成显式常量并做
      // **多重集**比较（排序后逐项），所以换名、增删、重复都红。这份名单的第二
      // 个读者是 manifest.ts 的行本体；两处必须同 commit 动，正是本臂的目的。
      const gotUpstream = [...row.upstreamFiles].sort()
      const wantUpstreamSorted = [...wantUpstream].sort()
      const upstreamDiff = wantUpstreamSorted.filter((file) => !gotUpstream.includes(file))
      const upstreamExtra = gotUpstream.filter((file) => !wantUpstreamSorted.includes(file))
      if (upstreamDiff.length > 0) problems.push(`the manifest row's upstreamFiles no longer names: ${upstreamDiff.join(', ')}`)
      if (upstreamExtra.length > 0) problems.push(`the manifest row's upstreamFiles names files outside this ported unit: ${upstreamExtra.join(', ')}`)
      if (gotUpstream.length !== wantUpstreamSorted.length) problems.push(`the manifest row's upstreamFiles holds ${gotUpstream.length} entries against the ported unit's ${wantUpstreamSorted.length} — a duplicated path cannot hide behind the set comparison`)
      // ④c **upstreamTestFiles 全集臂**（ARBITRATION-r2 A-R2-NIT-2）：④ 那句
      // `!== 5` 只是数量；测试文件是移植的**种子**，把其中一项换成任意别的 5 项
      // 之一，计数仍绿而行替一个从未当过种子的文件背书。同一药方：显式 5 项常量
      // （hook 1 + 供给层 4，与上面的 9 项同一来源结构）+ 多重集 + 长度对账。
      const gotUpstreamTests = [...row.upstreamTestFiles].sort()
      const wantUpstreamTestsSorted = [...wantUpstreamTests].sort()
      const testsDiff = wantUpstreamTestsSorted.filter((file) => !gotUpstreamTests.includes(file))
      const testsExtra = gotUpstreamTests.filter((file) => !wantUpstreamTestsSorted.includes(file))
      if (testsDiff.length > 0) problems.push(`the manifest row's upstreamTestFiles no longer names the port seed: ${testsDiff.join(', ')}`)
      if (testsExtra.length > 0) problems.push(`the manifest row's upstreamTestFiles names seeds outside this ported unit: ${testsExtra.join(', ')}`)
      if (gotUpstreamTests.length !== wantUpstreamTestsSorted.length) problems.push(`the manifest row's upstreamTestFiles holds ${gotUpstreamTests.length} entries against the ported unit's ${wantUpstreamTestsSorted.length} — a duplicated seed cannot hide behind the set comparison`)
      for (const rel of layerFiles) {
        if (!row.upstreamFiles.some((file) => file.endsWith(`/ast-grep/${rel}`))) problems.push(`provisioning file ${rel} is not named by the manifest row's upstreamFiles`)
      }
    }
    const notices = readFileSync(join(REPO_ROOT, 'THIRD_PARTY_NOTICES.md'), 'utf8')
    const mirror = notices.match(/src\/ast-grep\/ 供给层 = (\d+) files/)
    if (mirror === null) problems.push('THIRD_PARTY_NOTICES.md lost the `src/ast-grep/ 供给层 = N files` count mirror')
    else if (Number(mirror[1]) !== layerFiles.length) problems.push(`NOTICES says the provisioning layer is ${mirror[1]} files, the filesystem says ${layerFiles.length}`)
    // ⑤b per-file NOTICES mirror (PR #18 MINOR-1). The count above cannot see a
    // deleted row, a false disposition, or an upstream path that drifted away
    // from the manifest. Parse ONLY this section's table, then reconcile both
    // directions: local rows ↔ disk files, and upstream cells ↔ manifest paths.
    const astGrepNoticesHeading = '### Phase 6 provisioning layer: `src/ast-grep/` (P6-T6, ast-grep-sg-provision)'
    const noticesHeadingAt = notices.indexOf(astGrepNoticesHeading)
    if (noticesHeadingAt < 0) problems.push(`THIRD_PARTY_NOTICES.md lost the ast-grep provisioning section (${astGrepNoticesHeading})`)
    const noticesRest = noticesHeadingAt < 0 ? '' : notices.slice(noticesHeadingAt + astGrepNoticesHeading.length)
    const nextNoticesHeading = noticesRest.search(/^###? /m)
    const noticesSection = nextNoticesHeading < 0 ? noticesRest : noticesRest.slice(0, nextNoticesHeading)
    const noticeRows = [...noticesSection.matchAll(/^\| `([^`]+)` \| ([^|]+) \| ([^|]+) \|\s*$/gm)]
      .map((match) => ({ derived: match[1], upstreamCell: match[2].trim(), disposition: match[3].trim() }))
    if (noticeRows.length === 0) problems.push('the ast-grep NOTICES table parsed 0 per-file rows — the mirror would be vacuous')
    const noticedDerived = new Set()
    const noticedUpstream = new Set()
    const declaredUpstream = new Set(Array.isArray(row?.upstreamFiles) ? row.upstreamFiles : [])
    for (const noticeRow of noticeRows) {
      if (noticedDerived.has(noticeRow.derived)) problems.push(`the ast-grep NOTICES table lists ${noticeRow.derived} more than once`)
      noticedDerived.add(noticeRow.derived)
      const rel = noticeRow.derived.replace(/^src\/ast-grep\//, '')
      if (!layerFiles.includes(rel) || noticeRow.derived !== `src/ast-grep/${rel}`) {
        problems.push(`the ast-grep NOTICES table names ${noticeRow.derived}, which is not a provisioning file on disk`)
      }
      if (!/^semantic port only(?:（.+）)?$/.test(noticeRow.disposition)) {
        problems.push(`${noticeRow.derived}: disposition ${JSON.stringify(noticeRow.disposition)} is outside the closed vocabulary [semantic port only] with an optional parenthesised explanation`)
      }
      const upstreamPaths = [...noticeRow.upstreamCell.matchAll(/`([^`]+)`/g)]
        .map((match) => match[1])
        // Inline semantic names such as `whichOnPath` are not file paths; every
        // actual upstream source in this table is a packages/**/*.ts path.
        .filter((path) => path.includes('/') || path.endsWith('.ts'))
      if (upstreamPaths.length === 0) problems.push(`${noticeRow.derived}: the upstream-source cell names no backtick-quoted path`)
      const expectedUpstreamPaths = upstreamByDerived.get(noticeRow.derived) ?? []
      const missingRowSources = expectedUpstreamPaths.filter((path) => !upstreamPaths.includes(path))
      const extraRowSources = upstreamPaths.filter((path) => !expectedUpstreamPaths.includes(path))
      if (missingRowSources.length > 0) problems.push(`${noticeRow.derived}: the row no longer attributes its own upstream source(s): ${missingRowSources.join(', ')}`)
      if (extraRowSources.length > 0) problems.push(`${noticeRow.derived}: the row attributes source(s) belonging to another derived file: ${extraRowSources.join(', ')}`)
      if (upstreamPaths.length !== expectedUpstreamPaths.length) problems.push(`${noticeRow.derived}: the row has ${upstreamPaths.length} upstream path(s), its per-file contract has ${expectedUpstreamPaths.length} — duplicates cannot hide behind a set comparison`)
      for (const upstreamPath of upstreamPaths) {
        noticedUpstream.add(upstreamPath)
        if (!declaredUpstream.has(upstreamPath)) problems.push(`${noticeRow.derived}: NOTICES names ${upstreamPath}, which the manifest row's upstreamFiles does not declare`)
      }
    }
    for (const rel of layerFiles) {
      const derived = `src/ast-grep/${rel}`
      if (!noticedDerived.has(derived)) problems.push(`provisioning file ${derived} has no per-file NOTICES row`)
    }
    for (const upstreamPath of declaredUpstream) {
      // This table owns every packages/utils source in the ported unit, not just
      // the same-named ast-grep files: runtime/which.ts is attributed on the
      // sg-resolver row and must participate in reverse coverage too.
      if (upstreamPath.startsWith('packages/utils/') && !noticedUpstream.has(upstreamPath)) {
        problems.push(`the manifest row declares ${upstreamPath}, which no ast-grep NOTICES row names`)
      }
    }
    if (layerFiles.length === 0) problems.push('empty provisioning layer — assertion would be vacuous')
    results.push(check('c29', 'ast-grep provisioning layer ↔ seam wiring ↔ NOTICES', problems.length === 0,
      problems.length > 0
        ? problems.join('; ')
        : `${layerFiles.length} provisioning files ↔ explicit roster ↔ barrel re-export MULTISET equal to the ${wantBarrel.length} roster members (no duplicate, no escaping specifier) ↔ row arithmetic (${wantUpstream.length}+${wantUpstreamTests.length}) ↔ upstreamFiles multiset-equal to the ${wantUpstream.length} contract paths ↔ upstreamTestFiles multiset-equal to the ${wantUpstreamTests.length} named seeds ↔ barrel-only hook import derived from that same roster, all quote styles + literal dynamic import + computed-dynamic REFUSAL ↔ barrel IMPORTED LIVE, 4 seam symbols present ↔ barrel namespace ⊆ union of the ${wantBarrel.length} member modules' exports ↔ NOTICES count + ${noticeRows.length} per-file rows, each row's upstream multiset equal to its derived-file contract, with all packages/utils sources reverse-covered and a closed disposition vocabulary`))
  } catch (e) {
    results.push(check('c29', 'ast-grep provisioning layer ↔ seam wiring ↔ NOTICES', false,
      `the provisioning-layer cross-check could not run: ${String(e.message ?? e)}`))
  }

  // c22 — the coverage baseline's STATUS CELLS are terminal.
  //
  // WHY THIS RECORD EXISTS (PR #10 review A-3 / B-MAJOR-2, both upheld). 19 rows of
  // phase4-commands.md §2/§3 still carried `📋 待 vendor（P4-T4）` while §1/§1.2 had
  // already been flipped — so the doc that c14 reads as "the 文档是人读的一半" was
  // asserting a claim about the port that the tree had long since outgrown, and
  // nothing was checking it: `grep "S4-|待 vendor"` against this file returned
  // zero hits. Every other count-copy in this gate got a record (c13, c21); the
  // status column was the one machine-readable-looking column with no record.
  //
  // THE JUDGEMENT IS **NEGATIVE** AND WORDING-FREE ON PURPOSE. Pinning the exact
  // terminal phrasing ("✅ 已移植（…）") would re-create the problem this record
  // exists to kill: the next honest rewording would go red and the fix would be
  // to widen the literal, not to fix the doc. So the rule is only "the status cell
  // must not carry a forward-looking / unfinished marker", and the marker set is a
  // named list derived by census of THIS REPO's own vocabulary — terminal cells
  // say ✅ / ⏭️ / 已移植 / 已 vendor / 已落地 / 跳过成文, and anything not yet done
  // is written 📋 / ⏳ / 待…
  //
  // SCOPE IS THE TABLE DATA ROWS' LAST CELL, in §1.1 / §1.2 / §2 / §3 only. Three
  // deliberate exclusions, each for a reason that would otherwise bite:
  //   * §4 (deferred / 排除) is EXCLUDED — it has no status column, and
  //     「deferred → Phase 6」is a **terminal verdict** about that row, not a
  //     promise about this phase; judging it by this rule would be a category error.
  //   * §5/§6 are PROSE. §5's heading is literally 「P4-T1 待核清单（✅ 已闭环…）」,
  //     where 待核清单 is a historical section title, and §5/§6 legitimately
  //     recount what was pending at the time. A whole-document grep would go red
  //     on those today.
  //   * non-data rows (the `| # | … | 状态 |` header and the `|---|` separator)
  //     are skipped by requiring the first cell to look like a row id.
  // A line's status cell is its LAST cell, so a literal `|` inside an earlier cell
  // cannot shift which cell is judged.
  try {
    const lines = readFileSync(PHASE4_BASELINE_MD, 'utf8').split('\n')
    const problems = []
    const perSection = new Map()
    let section = null
    for (const line of lines) {
      const heading = line.match(/^(#{2,3})\s+(.*)$/)
      if (heading !== null) {
        // A heading's own text is never a status cell: record the section, move on.
        section = C22_SECTIONS.find(({ re }) => re.test(line))?.label ?? null
        continue
      }
      if (section === null) continue
      if (!line.startsWith('|')) continue
      const cells = line.slice(1, line.endsWith('|') ? -1 : undefined).split('|').map((cell) => cell.trim())
      const id = cells[0] ?? ''
      if (!C22_ROW_ID.test(id)) continue
      const statusCell = cells[cells.length - 1] ?? ''
      perSection.set(section, (perSection.get(section) ?? 0) + 1)
      const hits = C22_FORWARD_MARKERS.filter((marker) => statusCell.includes(marker))
      if (hits.length > 0) {
        problems.push(`§${section} row ${id}: status cell still says ${hits.map((m) => `「${m}」`).join(' / ')} — ${statusCell.slice(0, 60)}`)
      }
    }
    // Non-vacuity, per section: a check that silently matches nothing is the
    // failure mode c14 already had to guard against ("the assertion would be
    // vacuous (table format changed?)"). Each of the four sections must
    // contribute at least one judged data row, so renaming a section or breaking
    // the table shape goes red instead of reporting a clean sweep over nothing.
    for (const { label } of C22_SECTIONS) {
      if ((perSection.get(label) ?? 0) === 0) {
        problems.push(`§${label} contributed 0 judged table rows (heading renamed, table shape changed, or the table is gone — the assertion would be vacuous)`)
      }
    }
    const judged = [...perSection.values()].reduce((a, b) => a + b, 0)
    if (judged === 0) problems.push('no table data row was judged anywhere in §1.1/§1.2/§2/§3 — the assertion would be vacuous')
    results.push(check('c22', 'coverage baseline §1.1/§1.2/§2/§3 status cells carry no forward-looking marker',
      problems.length === 0,
      problems.length > 0
        ? problems.join('; ')
        : `${judged} status cells across §1.1/§1.2/§2/§3 (${C22_SECTIONS.map(({ label }) => `${label}:${perSection.get(label) ?? 0}`).join(' ')}) are terminal — `
          + `none contains any of the ${C22_FORWARD_MARKERS.length} forward-looking markers (${C22_FORWARD_MARKERS.join(', ')}), `
          + `checked in ${relative(REPO_ROOT, PHASE4_BASELINE_MD)}`))
  } catch (e) {
    results.push(check('c22', 'coverage baseline §1.1/§1.2/§2/§3 status cells carry no forward-looking marker', false,
      `the status-cell check could not run: ${String(e.message ?? e)}`))
  }

  // c23 — the read-face validator's argument contract, pinned across EVERY
  // consumer it has — DISCOVERED by scanning the repo, not transcribed into a
  // list here. 规约⑭: when a shared API changes shape, every consumer must
  // change in the same round, and the consumer SET must be asserted statically.
  // Last round the validator grew a 6th parameter (`expected !!js count`) and
  // only the validator and the probe were updated; tests/e2e/drive.mjs kept
  // passing 5, so `Number(undefined)` = NaN tripped the validator's own integer
  // guard and the gate-3 read-face assertion was RED by construction — invisible
  // on a machine that cannot run gate 3. A comment claiming the consumers agree is
  // not evidence; this scan is.
  //
  // WHY the consumer list below is not hardcoded (MINOR-2, review A, measured):
  // with a hand-written two-item list, dropping a third consumer into the repo
  // with a wrong argument count left gate 6 at 32/32 PASS — the check silently
  // judged only its own list while its banner claimed 'every consumer'.
  //
  // SCAN SET: every top-level entry of the repo except installed dependencies
  // and git internals. An earlier revision scanned only scripts/ + tests/, which
  // let a consumer written into tools/ or .github/ vanish from the scan entirely
  // (review B attack 3, review A A2c — measured invisible). Two directories are
  // excluded, and the exclusion is measured, not assumed:
  //   • node_modules / .git — installed and internal trees, never consumers here.
  //   • .omo/ — the EVIDENCE archive. It stores verbatim copies of consumers at
  //     OLDER revisions (`review-B/probes/drive.orig`, `t6-controlflow-replay.sh`
  //     and friends), which by design cannot satisfy TODAY's arity; scanning it
  //     would either pin the gate red forever or force someone to rewrite
  //     archived evidence to silence it, and rewritten evidence is worthless.
  //     Measured: including .omo/ reports archived replay scripts at the
  //     pre-6-argument form (see the §10 ledger in .omo/evidence/wp2-fix1/).
  // EXECUTABLE SOURCES ONLY, so prose and archived logs cannot pose as consumers.
  // Classification of every non-comment mention of the validator's basename:
  //   • NAME=…assert-concerto-read-face.mjs (or = join(..., NAME)) → path binding;
  //   • [exec|eval|command] node|bun|npx … naming the validator, shell continuations
  //     joined first, argv arrays expanded through one variable hop → INVOCATION,
  //     argument count must equal the validator's own declared arity;
  //   • a JS spawn/exec call whose argv names the validator directly, through a
  //     bound path variable, or through a bound argv variable → INVOCATION;
  //   • anything else → PROBLEM, so a mention cannot hide outside the rule.
  // RESIDUAL ESCAPE BOUNDARY (stated, not claimed closed): argv assembled through
  // more than one indirection (a variable holding a variable past C23_ARGV_HOPS,
  // a computed string, `argv.push` after the call site, or a wrapper script that
  // builds the argv itself) is NOT judged statically — AND, the part the previous
  // wording of this very comment got backwards, it is NOT NAMED EITHER. A span
  // whose argv chain never anchors to this validator is dropped BEFORE
  // classification (`if (!resolved.anchored) continue`), so it leaves no trace in
  // the counts and no line in the report: measured, review B round 3's A2/A4/A9d
  // each printed `0 unclassified mention(s)` and A4's file was not even listed as
  // a consumer. What IS named is the narrower ANCHORED case — a span whose chain
  // does reach this validator but reaches no countable literal is counted AND
  // pushed as a PROBLEM, so it surfaces site-by-site in this check's FAIL detail.
  // Consequence, stated because the banner is a reader's only view of this: each
  // `unclassified`/`unresolvedArgvSites` increment below is paired with its own
  // c23Problems.push, so on any PASS run those counters read 0 BY CONSTRUCTION —
  // a zero there is arithmetic, not evidence about the repository. That is why
  // NEITHER counter is printed on the PASS side any more: a green banner that
  // printed `0 unclassified mention(s)` in the same sentence in which it claimed
  // it carried no such count contradicted its own output (review B round 4,
  // N-1). Both numbers now live on the FAIL branch only, the one branch where
  // they can be non-zero. The PASS banner still names what it DOES measure —
  // invocations, consumers, bindings, source-reads — and says where the
  // unresolvable-site list is to be found; do not re-widen this comment past it.
  try {
    const C23_VALIDATOR = join(REPO_ROOT, 'scripts', 'assert-concerto-read-face.mjs')
    const C23_BASENAME = 'assert-concerto-read-face.mjs'
    const C23_ESCAPED = C23_BASENAME.replace(/\./g, '\\.')
    const C23_SKIP_DIRS = new Set(['node_modules', '.git', '.omo'])
    const C23_EXT = ['.sh', '.bash', '.mjs', '.cjs', '.js', '.mts', '.cts', '.ts']
    // The consumers that MUST exist whatever the scan finds: deleting or
    // renaming one is a change to this contract, not a way to satisfy it.
    const C23_REQUIRED = ['scripts/concerto-mode-probe.sh', 'tests/e2e/drive.mjs']
    // How far a JS argv may hide behind variable bindings and still be COUNTED
    // here. 2 covers `spawn(node, ARGS)` and `const ARGS = MORE`.
    const C23_ARGV_HOPS = 2
    const c23IsShell = (name) => name.endsWith('.sh') || name.endsWith('.bash')
      || (!name.includes('.') && name !== '')
    const c23AcceptFile = (full, name) => {
      if (C23_EXT.some((suffix) => name.endsWith(suffix))) return true
      if (c23IsShell(name)) {
        // Extension-less launchers (the repo has `install`) are consumers too;
        // a shebang is what makes them executable source.
        const head = (readFileSync(full, 'utf8').split('\n', 1)[0] ?? '').trim()
        return /^#!\s*(?:\/usr\/bin\/env\s+)?(?:\/\S*\/)?(?:node|bun|npx|bash|sh)\b/.test(head)
      }
      return false
    }
    const c23Walk = (dir, out = []) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name)
        if (entry.isDirectory()) {
          if (C23_SKIP_DIRS.has(entry.name)) continue
          c23Walk(full, out)
        } else if (!entry.isFile()) {
          continue
        } else if (c23AcceptFile(full, entry.name)) {
          out.push(full)
        }
      }
      return out
    }
    const c23IsComment = (line) => {
      const t = line.trim()
      return t.startsWith('#') || t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')
    }
    // Shell continuation lines are ONE logical line: `node "$NAME" \` + the next
    // line was previously invisible to the interpreter-word test, so a consumer
    // that wraps its call was counted as no call at all (review A A2a).
    const c23LogicalLines = (lines) => {
      const out = []
      let buf = ''
      let start = -1
      let end = -1
      let pending = false
      const flush = () => {
        if (buf !== '') out.push({ start, end, text: buf })
        buf = ''
        start = -1
        end = -1
        pending = false
      }
      for (let i = 0; i < lines.length; i += 1) {
        const raw = lines[i]
        const opensOperator = /^\s*(?:\|\||&&|[|;&])/.test(raw)
        if (pending && opensOperator) flush() // `|| fail "…"` is the NEXT statement
        if (start < 0) start = i
        end = i
        const trimmed = raw.replace(/\s+$/, '')
        buf += (buf === '' ? '' : ' ') + trimmed.replace(/(?:^|[^\\])(?:\\\\)*\\$/, '').replace(/\\$/, '')
        pending = /(?:^|[^\\])(?:\\\\)*\\$/.test(trimmed) && !c23IsComment(trimmed)
        if (!pending) flush()
      }
      flush()
      return out
    }
    // Shell args: quote-aware whitespace tokens after the interpreter word. A
    // token that expands an array (`"$ARGS[@]"`) is resolved through the array's
    // own assignment in the same file — one hop, named if unresolvable.
    const c23ShellArgs = (text, fileText) => {
      const after = text.replace(/^\s*(?:(?:exec|eval|command)\s+)?(?:node|bun|npx)\s+/, '').replace(/\\\s*$/, '')
      const tokens = after.match(/"[^"]*"|'[^']*'|\S+/g) ?? []
      let count = -1 // the script path token itself
      for (const token of tokens) {
        // `2>…`, `2>&1`, `>/dev/null` are redirections, not arguments.
        if (/^\d*[<>]/.test(token) || token === '2>&1' || /^\d*>&\d+$/.test(token)) continue
        const spread = token.match(/^"?\$\{?(\w+)\[@\]\}?"?$/)
        if (spread !== null) {
          const size = c23ShellArraySize(fileText, spread[1])
          if (size === null) {
            c23Problems.push(`a shell call expands \`${spread[0]}\` but \`${spread[1]}=(…)\` is not resolvable in this file — the argv count cannot be judged, so the arity check cannot be trusted here`)
            continue
          }
          count += size
          continue
        }
        count += 1
      }
      return count
    }
    const c23ShellArraySize = (fileText, name) => {
      const m = fileText.match(new RegExp(`\\b${name}=\\(([\\s\\S]*?)\\)\\s*(?:$|\\n)`, 'm'))
      if (m === null) return null
      const body = m[1].replace(/\\\s*\n/g, ' ')
      const tokens = body.match(/"[^"]*"|'[^']*'|\S+/g) ?? []
      return tokens.length
    }
    // JS argv arrays: top-level commas, quote- and bracket-aware, so nested
    // `join(a, b)` and template literals cannot masquerade as extra elements.
    const c23ArrayElements = (text) => {
      let depth = 0
      let quote = null
      let seen = false
      let commas = 0
      for (const ch of text) {
        if (quote !== null) {
          if (ch === quote) quote = null
          seen = true
          continue
        }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; seen = true; continue }
        if (ch === '(' || ch === '[' || ch === '{') { depth += 1; continue }
        if (ch === ')' || ch === ']' || ch === '}') { depth -= 1; continue }
        if (ch === ',' && depth === 0) { if (seen) commas += 1; seen = false; continue }
        if (!/\s/.test(ch)) seen = true
      }
      // A trailing comma has already retired the last element via `seen`, so
      // the element count is commas + (one if a token is still open).
      return commas + (seen ? 1 : 0)
    }
    const insideQuotes = (line, index) => {
      let quote = null
      for (let k = 0; k < index; k += 1) {
        const ch = line[k]
        if (quote !== null) {
          if (ch === '\\') k += 1
          else if (ch === quote) quote = null
        } else if (ch === '"' || ch === "'" || ch === '`') quote = ch
      }
      return quote !== null
    }
    const vSrc = readFileSync(C23_VALIDATOR, 'utf8')
    const destructure = vSrc.match(/const \[([^\]]*)\] = process\.argv\.slice\(2\)/)
    const c23Problems = []
    if (!destructure) {
      c23Problems.push('cannot find the `const [...] = process.argv.slice(2)` signature in the validator')
    }
    const arity = destructure ? destructure[1].split(',').map((s) => s.trim()).filter(Boolean).length : -1

    const consumers = []
    let invocations = 0
    let bindings = 0
    let unclassified = 0
    let sourceReads = 0
    // Anchored invocation spans whose argv c23 cannot count. They are counted in
    // `unclassified` AND named individually in the FAIL banner, so that banner's
    // residual boundary is a list of real sites rather than a promise.
    const unresolvedArgvSites = []
    const topLevelEntries = readdirSync(REPO_ROOT, { withFileTypes: true })
    const scanRoots = topLevelEntries
      .filter((entry) => entry.isDirectory() && !C23_SKIP_DIRS.has(entry.name))
      .map((entry) => join(REPO_ROOT, entry.name))
    // Root-level FILES are consumers too — the `install` launcher lives there,
    // and a directory-only scanRoots let a wrong-arity consumer sit at the repo
    // root forever: the escape hatch was exactly where this check's own comment
    // pointed (PR #12, kimi round 1 — a planted root consumer stayed green).
    const rootFiles = topLevelEntries
      .filter((entry) => entry.isFile())
      .map((entry) => join(REPO_ROOT, entry.name))
      .filter((full) => c23AcceptFile(full, basename(full)))
    for (const file of [...rootFiles, ...scanRoots.flatMap((dir) => c23Walk(dir))]) {
      const rel = relative(REPO_ROOT, file)
      if (rel === relative(REPO_ROOT, C23_VALIDATOR)) continue
      const text = readFileSync(file, 'utf8')
      const lines = text.split('\n')
      const shell = c23IsShell(file.slice(file.lastIndexOf('/') + 1))
      const bindingRe = new RegExp(`([A-Za-z_][A-Za-z0-9_]*)\\s*=\\s*[^\\n]*${C23_ESCAPED}`)
      const boundVars = new Set()
      for (const line of lines) {
        if (c23IsComment(line)) continue
        const m = line.match(bindingRe)
        if (m) boundVars.add(m[1])
      }
      // A bound variable may be referenced shell-style (`$NAME`) or JS-style
      // (bare `NAME`). Matching only the shell form left a real JS consumer
      // invisible: tests/omo-agents/read-face-contract.test.ts spawns the
      // validator as `[VALIDATOR, …]`.
      const mentionsValidator = (line) => line.includes(C23_BASENAME)
        || [...boundVars].some((name) => new RegExp(`\\b${name}\\b`).test(line))
      // JS: the argv is the invocation's SECOND argument. It may be an inline
      // array literal, a variable holding one, or a variable holding a variable
      // that holds one; the chain is followed through at most C23_ARGV_HOPS
      // bindings and the count is taken from the literal the chain ends at
      // (minus that literal's own element 0, the validator path itself).
      // `anchored` answers what the SPAN ALONE cannot answer: does this argv
      // reach this validator? It is true when the span, or any hop of the
      // chain, names the validator's path or a path variable bound to it —
      // which is what keeps the report about THIS gate instead of about every
      // spawn in the repository. A chain that is anchored and reaches no literal
      // is reported with the chain in the message, never skipped silently.
      const resolveJsArgv = (spanText) => {
        const anchoredBySpan = mentionsValidator(spanText)
        const open = spanText.indexOf('[')
        if (open >= 0) {
          let arrayDepth = 0
          for (let k = open; k < spanText.length; k += 1) {
            const ch = spanText[k]
            if (ch === '[') arrayDepth += 1
            else if (ch === ']') {
              arrayDepth -= 1
              if (arrayDepth === 0) return { count: c23ArrayElements(spanText.slice(open + 1, k)) - 1, anchored: anchoredBySpan }
            }
          }
          return { unresolved: 'an unterminated array literal', anchored: anchoredBySpan }
        }
        // `spawn(node, argv)` / `spawn(node, ARGS)` — the argv is held in a
        // binding, so it is resolved THROUGH that binding, hop after hop.
        const argWord = spanText.match(/(?:spawnSync|spawn|execFileSync|execFile|execSync)\s*\(\s*[^,(]+,\s*([A-Za-z_$][\w$]*)\s*[,)]/)
        if (!argWord) return { unresolved: 'an argv built without a literal c23 can read', anchored: anchoredBySpan }
        let name = argWord[1]
        const chain = [name]
        let anchored = anchoredBySpan
        for (let hop = 0; hop < C23_ARGV_HOPS; hop += 1) {
          const lit = text.match(new RegExp(`(?:const|let|var)\\s+${name}\\s*=\\s*(\\[[\\s\\S]*?\\])`))
          if (lit) {
            anchored = anchored || mentionsValidator(lit[0])
            return { count: c23ArrayElements(lit[1].slice(1, -1)) - 1, anchored, via: chain.join(' -> ') }
          }
          const bare = text.match(new RegExp(`(?:const|let|var)\\s+${name}\\s*=\\s*([A-Za-z_$][\\w$]*)\\s*(?:[;,)]|[\\r\\n])`))
          if (bare) {
            anchored = anchored || mentionsValidator(bare[0])
            chain.push(bare[1])
            name = bare[1]
            continue
          }
          const rhs = text.match(new RegExp(`(?:const|let|var)\\s+${name}\\s*=\\s*([^\\n]{0,60})`))
          if (!rhs) return { unresolved: `argv variable \`${chain[0]}\` has no declaration in this file`, anchored, via: chain.join(' -> ') }
          anchored = anchored || mentionsValidator(rhs[0])
          return { unresolved: `argv variable \`${chain[0]}\` is bound to \`${rhs[1].trim()}\`, not to an array literal c23 can count`, anchored, via: chain.join(' -> ') }
        }
        return { unresolved: `argv held by \`${chain[0]}\` is still indirect after ${C23_ARGV_HOPS} variable hops (chain ${chain.join(' -> ')})`, anchored, via: chain.join(' -> ') }
      }
      // Classify invocation spans first, so their inner mention lines are not
      // later mistaken for unclassified ones.
      const covered = new Set()
      const sites = []
      if (shell) {
        for (const logical of c23LogicalLines(lines)) {
          if (c23IsComment(logical.text)) continue
          if (!/^\s*(?:(?:exec|eval|command)\s+)?(?:node|bun|npx)\b/.test(logical.text)) continue
          if (!mentionsValidator(logical.text)) continue
          sites.push({ start: logical.start, end: logical.end, passed: c23ShellArgs(logical.text, text) })
        }
      } else {
        for (let i = 0; i < lines.length; i += 1) {
          const line = lines[i]
          if (c23IsComment(line)) continue
          if (!/\b(?:spawnSync|spawn|execFileSync|execFile|execSync)\s*\(/.test(line)) continue
          let depth = 0
          let spanText = ''
          let end = -1
          for (let k = i; k < lines.length && end < 0; k += 1) {
            spanText += `${lines[k]}\n`
            for (const ch of lines[k]) {
              if (ch === '(') depth += 1
              else if (ch === ')') {
                depth -= 1
                if (depth === 0) { end = k; break }
              }
            }
          }
          if (end < 0) continue
          // The SPAN is the unit of detection, not the span's own text: a
          // consumer whose argv sits in a variable (`spawnSync(process.execPath,
          // ARGS)`) names neither the basename nor a bound path variable inside
          // the span, so gating on the span text here skipped it BEFORE
          // resolveJsArgv ever ran — the one indirection the comment above
          // claims to resolve was the one that escaped. The span is therefore
          // resolved first, and only a span whose chain is not anchored to this
          // validator at all drops out.
          const resolved = resolveJsArgv(spanText)
          if (!resolved.anchored) continue
          if (resolved.unresolved !== undefined) {
            unclassified += 1
            const where = `${rel}:${i + 1} spawns something naming ${C23_BASENAME} through ${resolved.unresolved} (argv chain ${resolved.via ?? 'the inline literal'})`
            unresolvedArgvSites.push(where)
            c23Problems.push(`${where} — c23 cannot count its arguments, so this call is unchecked`)
            sites.push({ start: i, end, passed: -1 })
            continue
          }
          sites.push({ start: i, end, passed: resolved.count })
        }
      }
      for (const site of sites) for (let k = site.start; k <= site.end; k += 1) covered.add(k)
      bindings += lines.filter((line, index) => !c23IsComment(line) && bindingRe.test(line) && !covered.has(index)).length
      // The net: every NON-comment line naming the validator's own path that is
      // neither a path binding nor part of a classified invocation. A line that
      // merely names a bound VARIABLE (`[[ -f "$X" ]]`, a fail message) is not a
      // consumer and not a hole, so it is not swept in here — an earlier draft
      // swept them and reported the probe's existence test as a violation.
      for (let k = 0; k < lines.length; k += 1) {
        if (c23IsComment(lines[k]) || covered.has(k)) continue
        const line = lines[k]
        if (!line.includes(C23_BASENAME)) continue
        if (bindingRe.test(line)) continue
        // Reading the validator's SOURCE is reconciliation, not running it.
        if (/(?:readFileSync|readFile|existsSync|pathToFileURL|import)\s*\(/.test(line)) {
          sourceReads += 1
          continue
        }
        unclassified += 1
        const inString = insideQuotes(line, line.indexOf(C23_BASENAME))
        c23Problems.push(`${rel}:${k + 1} names ${C23_BASENAME} ${inString ? 'inside a string literal' : 'outside any invocation c23 can classify'} — a mention that is not a path binding, a source read, or a classified invocation is an unchecked consumer: route it through one, or move it into a comment`)
      }
      if (sites.length === 0) continue
      invocations += sites.length
      consumers.push(rel)
      for (const site of sites) {
        if (site.passed !== arity) {
          c23Problems.push(`${rel}:${site.start + 1} passes ${site.passed} argument(s) but the validator declares ${arity}`)
        }
      }
    }
    for (const required of C23_REQUIRED) {
      if (!consumers.includes(required)) {
        c23Problems.push(`${required} is a REQUIRED consumer of ${C23_BASENAME} and the scan found no invocation there — the consumer set shrank; the contract has one fewer consumer than the plan assumes`)
      }
    }
    if (arity < 6) {
      c23Problems.push(`the validator declares only ${arity} parameters — the \`!!js\` expectation argument is gone`)
    }
    if (invocations === 0) {
      c23Problems.push(`the scan found ZERO invocations of ${C23_BASENAME} — the check would be vacuous`)
    }
    results.push(check('c23', 'read-face validator arity matches every DISCOVERED consumer',
      c23Problems.length === 0,
      c23Problems.length > 0
        // FAIL detail: the argv-unresolvable sites are named here, where they
        // actually exist. The count lives on THIS branch only — `unresolvedArgvSites.push`
        // and `c23Problems.push` fire in the SAME branch (:2048 then :2049), so
        // any N > 0 routes the check to FAIL and the PASS banner never prints:
        // printing that number there would mean printing a value pinned to 0 by
        // structure, which tells a reader of a green banner nothing (review A
        // round 3, NIT-1 — measured, the PASS banner read "(0 such site(s) right
        // now)" on every green run of three reviews). The same arithmetic holds
        // for `unclassified` — its two increments (:2046, :2073) sit beside
        // their own c23Problems.push (:2049, :2075) — so it was dropped from the
        // PASS banner too — which used to print `0 unclassified mention(s)` in
        // the very sentence claiming a green banner carried no such count (review
        // B round 4, N-1) — and is printed on THIS branch instead, the only one
        // on which it can ever be anything but zero.
        ? `${c23Problems.join('; ')} — ${unresolvedArgvSites.length} of the above are argv-unresolvable sites${unresolvedArgvSites.length > 0 ? ` [${unresolvedArgvSites.join('; ')}]` : ' (this FAIL came from another clause)'}; ${unclassified} of the above are unclassified mentions, each named on its own line above — an argv-unresolvable invocation, or a mention outside every rule`
        : `validator declares ${arity} parameters; the scan of ${scanRoots.length} top-level dir(s) [${scanRoots.map((d) => relative(REPO_ROOT, d)).join(', ')}] PLUS ${rootFiles.length} root-level file(s) (excluding node_modules, .git and the .omo evidence archive) found ${invocations} invocation(s) in ${consumers.length} consumer(s) (${consumers.join(', ')}), each passing exactly ${arity}; ${bindings} path-variable binding(s), ${sourceReads} source-read(s) (reconciliation, not execution) — a new consumer with a wrong arity, a renamed required consumer, a wrapped or continued call, or a mention outside the rule fails HERE at gate 6. RESIDUAL BOUNDARY, not claimed closed: an argv is resolved through at most ${C23_ARGV_HOPS} variable hops and counted from the array literal that chain ENDS at, so a longer chain, a chain whose every hop names neither ${C23_BASENAME} nor a variable bound to it, and an \`argv.push\` that runs after the literal are all invisible to this count. What is NOT skipped: an invocation whose argv chain DOES reach ${C23_BASENAME} but reaches no array literal is named site-by-site — file, line and argv chain — in this check's FAIL detail, and that FAIL detail is the ONLY place this gate names such sites: the counter that records one and the \`c23Problems.push\` that fails this check fire in the same branch, so a run that holds such a site is never green and this PASS banner prints neither that count nor those names — a reader who wants the list reads this check's FAIL banner`))
  } catch (e) {
    results.push(check('c23', 'read-face validator arity matches every DISCOVERED consumer', false,
      `the arity check could not run: ${String(e.message ?? e)}`))
  }

  // c24 — the `sandboxEdits` contract, pinned across the validator and BOTH of
  // its consumers in the same breath (规约⑭ again). WP2 MAJOR-1 was a cross-face
  // same-source assumption: 0.1.5 answers `agentPresets/read` from FILE
  // DISCOVERY (a scenario's sandbox edit IS on the face), 0.2.x answers it from
  // register() (the edit is NOT). The fix is a declared (row, leaf key, after)
  // list that turns one roster expectation into a two-value accepted set for
  // exactly those cells. A declaration any consumer drops reopens the hole, so
  // every side is asserted here — STRUCTURALLY: fixture returns are parsed out
  // of the function body (a bare substring match on 'return [' was measured
  // green with the real return deleted and a comment left mentioning it — review
  // B MAJOR-3 / review A MINOR-B), and each declared `after` is reconciled
  // against what the fixture body actually WRITES (review A M6).
  try {
    const c24Validator = readFileSync(join(REPO_ROOT, 'scripts', 'assert-concerto-read-face.mjs'), 'utf8')
    const c24Drive = readFileSync(join(REPO_ROOT, 'tests', 'e2e', 'drive.mjs'), 'utf8')
    const c24Probe = readFileSync(join(REPO_ROOT, 'scripts', 'concerto-mode-probe.sh'), 'utf8')
    const c24Problems = []
    // (1) the validator requires the field and owns a closed, LEAF-only vocabulary
    if (!/Array\.isArray\(expectations\.sandboxEdits\)/.test(c24Validator)) {
      c24Problems.push('the validator no longer REQUIRES `expectations.sandboxEdits` — an absent field would silently mean ' + "'nothing was edited' on a face where something was")
    }
    const vocabOf = (src) => {
      const parsed = []
      for (const name of ['COMPARED_KEY_PATHS', 'DECLARED_NOT_COMPARED_KEYS']) {
        const m = src.match(new RegExp(`const ${name} = \\[([^\\]]*)\\]`))
        if (!m) return null
        parsed.push(...(m[1].match(/'[^']*'/g) ?? []).map((s) => s.replace(/'/g, '')))
      }
      if (!/const DECLARATION_KEYS = \[/.test(src)) return null
      return parsed
    }
    const c24Vocab = vocabOf(c24Validator)
    if (c24Vocab === null) {
      c24Problems.push('the validator no longer declares its key vocabulary in the shape c24 can parse (`COMPARED_KEY_PATHS` + `DECLARED_NOT_COMPARED_KEYS` + `DECLARATION_KEYS`) — a junk or container edit key would then go unjudged')
    }
    const c24Containers = c24Vocab === null ? [] : c24Vocab.filter((k) => c24Vocab.some((other) => other !== k && other.startsWith(`${k}.`)))
    if (c24Containers.length > 0) {
      c24Problems.push(`the validator's vocabulary contains CONTAINER key(s) [${c24Containers.join(', ')}] — one container declaration exempts every cell beneath it; declare leaves`)
    }
    // (2) drive carries the scenario's declaration into the expectations file…
    if (!/sandboxEdits: declaredEdits,/.test(c24Drive)) {
      c24Problems.push('tests/e2e/drive.mjs no longer passes `sandboxEdits: declaredEdits` into the read-face expectations')
    }
    // …and captures what each fixture changed instead of dropping it
    if (!/declaredSandboxEdits\(\s*def,\s*def\.augmentMaterialized\(sandbox\)\s*\)/.test(c24Drive)) {
      c24Problems.push('tests/e2e/drive.mjs no longer CAPTURES the return value of `def.augmentMaterialized(sandbox)` through `declaredSandboxEdits` — the edit would be undeclared again')
    }
    // Comment-free source, so a comment can never satisfy a structural check and
    // can never be counted as a write. The stripper is the module-level export
    // `stripJsComments` (P7-T3 hoist: c24 and the vitest face in
    // tests/omo-agents/ judge through the SAME function).
    // Complete string literals only — prose inside a longer literal (an error
    // message quoting `'        toolFilter:'`) is not an edit locator.
    const literalsOf = (src) => {
      const out = []
      let quote = null
      let buf = ''
      for (let k = 0; k < src.length; k += 1) {
        const ch = src[k]
        if (quote === null) {
          if (ch === '"' || ch === "'" || ch === '`') { quote = ch; buf = '' }
          continue
        }
        if (ch === '\\') { buf += src[k + 1] ?? ''; k += 1; continue }
        if (ch === quote) { out.push(buf); quote = null; continue }
        buf += ch
      }
      return out
    }
    // The body reader is the module-level export `jsFunctionBody` (P7-T3 hoist,
    // same-code discipline with the vitest face).
    const constOf = (src, name) => {
      const m = src.match(new RegExp(`(?:const|let|var)\\s+${name}\\s*=\\s*'([^']*)'`))
      return m === null ? null : m[1]
    }
    const fixtureNames = [...c24Drive.matchAll(/augmentMaterialized:\s*([A-Za-z_][A-Za-z0-9_]*)/g)].map((m) => m[1])
    if (fixtureNames.length === 0) {
      c24Problems.push('no scenario declares `augmentMaterialized` — either the fixtures were removed (then c24 is stale) or the key was renamed (then the call site is dead)')
    }
    const c24DriveClean = stripJsComments(c24Drive)
    // P7-T3: the recognised child-lift bodies and how many `writeFileSync(` each
    // one performs, collected for the PASS banner — "green" must name what it
    // counted. (The FIX-C24-D2 line this replaced tracked fixtures answering ZERO
    // behind a shape gate; that gate died with the legacy shape in T12b-B1e, so
    // there are no sanctioned zeros left to count.)
    const childLiftWriteCounts = []
    for (const fixtureName of fixtureNames) {
      // stripJsComments FIRST: an apostrophe in a comment (`dsh's`) otherwise opens a
      // phantom string, the brace counter loses the function's real close, and
      // the 'body' runs into the next function — measured: it picked up an
      // unrelated `'Error: …'` literal and reported a write that does not exist.
      const body = jsFunctionBody(c24DriveClean, fixtureName)
      if (body === null) {
        c24Problems.push(`could not parse the body of fixture \`${fixtureName}\` to check its return`)
        continue
      }
      // (a) a REAL, REACHABLE return statement whose expression is a non-empty
      // array literal. Reachability is judged as far as a LITERAL lies, and no
      // further: a `return` sitting under a literal-false guard (`if (false)
      // return […]`) never runs, and a `return` nested inside a block is not
      // the fixture's exit — the contract is that the body RETURNS its triples
      // at its own top level. A guard that is a real runtime condition is NOT
      // evaluated here (c24 does not interpret the fixture); if such a guard
      // never holds, declaredSandboxEdits receives `undefined`, throws, and gate
      // 3 aborts LOUDLY — the residual is a red gate, not a silent pass.
      const topReturnSitesOf = (src) => {
        const out = []
        let depth = 0
        let quote = null
        for (let k = 0; k < src.length; k += 1) {
          const ch = src[k]
          if (quote !== null) {
            if (ch === '\\') k += 1
            else if (ch === quote) quote = null
            continue
          }
          if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue }
          if (ch === '{') { depth += 1; continue }
          if (ch === '}') { depth -= 1; continue }
          if (depth !== 0) continue
          const m = /^return\b/.exec(src.slice(k, k + 8))
          if (m === null) continue
          if (k > 0 && /[\w$.]/.test(src[k - 1])) continue
          const prefix = src.slice(Math.max(0, k - 160), k)
          out.push({
            at: k,
            falseGuard: /\b(?:if|while)\s*\(\s*(?:false|0|null|undefined|NaN)\s*\)\s*$/.test(prefix),
            // T12b-B1e MONOMORPH: the FIX-C24-D2 shape gate is DELETED with the
            // shape dispatch it served — there is no second face to answer ZERO on.
            // The only recognised live return is the top-level editing triple.
          })
          k += 'return'.length - 1
        }
        return out
      }
      const topReturns = topReturnSitesOf(body)
      const liveReturns = topReturns.filter((r) => !r.falseGuard)
      // T12b-B1e MONOMORPH: every live top-level return MUST declare triples.
      // `zeroExpression` + the push below do the OPPOSITE of what FIX-C24-D2 used
      // them for — a top-level `return []` is a PROBLEM now, not a sanctioned zero:
      // with one face left, a fixture attached to a scenario always edits, so it
      // declares its triples or fails here. The attack FIX-C24-D2 closed (an
      // unconditional `writeFileSync` above a "this face edits nothing" gate, then
      // `return []` under it) survives as history; on the single child-preset face
      // the same shape is caught twice — by this line and, for the child face, by
      // the P7-T3 `writeFileSync` count arm below.
      const zeroExpression = (r) => {
        const tail = body.slice(r.at + 'return'.length).replace(/^[ \t]*/, '')
        return /^\[\s*\](?=$|[;\n])/.test(tail) ? tail.slice(0, tail.indexOf(']') + 1) : null
      }
      const editingReturns = liveReturns
      if (editingReturns.some((r) => zeroExpression(r) !== null)) {
        c24Problems.push(`fixture \`${fixtureName}\` returns \`[]\` at the top level — T12b-B1e monomorph deleted the shape-gated zero: a fixture attached to a scenario MUST declare its \`[{ row, key, after }]\` triples`)
      }
      if (liveReturns.length === 0) {
        if (topReturns.length > 0) {
          c24Problems.push(`fixture \`${fixtureName}\` returns its declared edits ONLY under a literal-false guard (\`if (false) return […]\`) — that statement never runs, so declaredSandboxEdits gets \`undefined\` and throws; gate 3 aborts`)
        } else if (/\breturn\b/.test(body)) {
          c24Problems.push(`fixture \`${fixtureName}\` has \`return\` statements but NONE at the top level of its body — c24 does not treat a nested return as the fixture's exit; return the \`[{ row, key, after }]\` triples at the body's top level`)
        } else {
          c24Problems.push(`fixture \`${fixtureName}\` edits the sandbox preset and has NO \`return\` statement in its body — declaredSandboxEdits throws at runtime, so gate 3 aborts; declare the edit`)
        }
        continue
      }
      if (editingReturns.length === 0) continue
      const returnAt = editingReturns[0].at
      const afterReturn = body.slice(returnAt + 'return'.length).replace(/^\s+/, '')
      if (!afterReturn.startsWith('[')) {
        c24Problems.push(`fixture \`${fixtureName}\` returns \`${afterReturn.slice(0, 24)}…\` instead of an array literal of \`{ row, key, after }\` triples`)
        continue
      }
      let depth = 0
      let close = -1
      for (let k = 0; k < afterReturn.length; k += 1) {
        const ch = afterReturn[k]
        if (ch === '[') depth += 1
        else if (ch === ']') {
          depth -= 1
          if (depth === 0) { close = k; break }
        }
      }
      if (close < 0) {
        c24Problems.push(`fixture \`${fixtureName}\` has an unterminated return array literal`)
        continue
      }
      const elements = [...afterReturn.slice(1, close).matchAll(/\{[^{}]*\}/g)].map((m) => m[0])
      if (elements.length === 0) {
        c24Problems.push(`fixture \`${fixtureName}\` returns an EMPTY array — it edits the materialized preset and declares nothing`)
        continue
      }
      const declared = []
      for (const element of elements) {
        const rowM = element.match(/\brow:\s*([A-Za-z_$][\w$]*|'[^']*')/)?.[1] ?? null
        const keyM = element.match(/\bkey:\s*'([^']*)'/)?.[1] ?? null
        const afterM = element.match(/\bafter:\s*(null|'[^']*'|[^\s},]+)/)?.[1] ?? null
        if (rowM === null || keyM === null || afterM === null) {
          c24Problems.push(`fixture \`${fixtureName}\` returns \`${element}\` — not a complete \`{ row, key, after }\` triple`)
          continue
        }
        const row = rowM.startsWith("'") ? rowM.slice(1, -1) : constOf(c24DriveClean, rowM)
        if (row === null) {
          c24Problems.push(`fixture \`${fixtureName}\` declares row \`${rowM}\`, which c24 cannot resolve to a literal — the declaration is unverifiable`)
          continue
        }
        declared.push({ row, key: keyM, after: afterM === 'null' ? null : afterM.replace(/^'|'$/g, '') })
      }
      // (b) vocabulary: every declared key must be one the validator owns, leaf-only
      if (c24Vocab !== null) {
        for (const d of declared) {
          if (!c24Vocab.includes(d.key)) {
            c24Problems.push(`fixture \`${fixtureName}\` declares key ${JSON.stringify(d.key)}, outside the validator's parsed vocabulary [${c24Vocab.join(', ')}]`)
          }
        }
      }
      // (c) declared-vs-WRITTEN reconciliation, both directions — over the
      // RECOGNISED WRITE SHAPES ONLY (P7-T3 wording): the shapes counted below are
      // all c24 can see, which is exactly why an unrecognised child-face spelling
      // and — since P7-T3 — a SECOND `writeFileSync(` inside a recognised lift are
      // LOUD instead of silently outside the set.
      // removal shape: a `.splice(` plus the locator literals it navigated by
      const writes = []
      const locators = literalsOf(body)
        .map((lit) => lit.match(/^(\s*)([A-Za-z_][\w.]*):(?:\s*(.*))?$/))
        .filter((m) => m !== null)
        .map((m) => ({ indent: m[1].length, key: m[2], value: (m[3] ?? '').trim() }))
      if (/\.splice\s*\(/.test(body)) {
        const stack = []
        for (const loc of locators) {
          while (stack.length > 0 && stack[stack.length - 1].indent >= loc.indent) stack.pop()
          stack.push(loc)
          writes.push({ key: stack.map((s) => s.key).join('.'), after: null })
        }
      }
      // assignment shape: `lines[i] = '        key: value'`
      for (const m of body.matchAll(/lines\[[^\]]*\]\s*=\s*'([^']*)'/g)) {
        const asgn = m[1].match(/^\s*([A-Za-z_][\w.]*):\s*(.*)$/)
        if (asgn) writes.push({ key: asgn[1], after: asgn[2].trim() })
      }
      // T12b-B1e CHILD-CARRIER LIFT shape (monomorph) + P7-T3 COUNT ARM: the
      // fixture rewires the `toolFsRow(entry.class)` call of the sandbox copy's
      // child-presets.ts to `entry.id === 'prometheus' ? 'worker' : entry.class` —
      // for prometheus the read-only deny set disappears (worker knobs
      // write/edit=true). The write is the replace()+writeFileSync PAIR spelled
      // exactly; it maps 1:1 onto the declared `prometheus.toolFilter.deny → null`.
      // The accounting is the exported pure function `c24ChildLiftWriteFace`, so
      // the vitest negatives in tests/omo-agents/ exercise the SAME code the gate
      // runs. P7-T3 closes p65t12b/del-r2 F-1 ("legal lift + a second undeclared
      // write stayed 44/44 GREEN"): inside a RECOGNISED body EVERY `writeFileSync(`
      // of the de-commented text is enumerated, and a count > 1 fails HERE by name —
      // the extra child-face write can no longer ride the recognised pair.
      // RESIDUAL, stated not hidden: the enumeration is that literal, so a second
      // write spelled `appendFileSync`/`writeFile`/`createWriteStream`/`openSync`,
      // or one performed inside a helper the fixture calls, is not counted here.
      const childFace = c24ChildLiftWriteFace(body, fixtureName)
      c24Problems.push(...childFace.problems)
      writes.push(...childFace.writes)
      if (childFace.writes.length > 0) childLiftWriteCounts.push(`${fixtureName}=${childFace.writeSyncCount}`)
      const leafWrites = writes.filter((w) => !writes.some((other) => other !== w && other.key.startsWith(`${w.key}.`)))
      if (leafWrites.length === 0) {
        c24Problems.push(`fixture \`${fixtureName}\` declares ${declared.length} edit(s) but c24 cannot see a single write in its body (no \`.splice(\` with locators, no \`lines[i] = 'key: value'\`, no exact child-lift \`replace()+writeFileSync\` pair) — an unverifiable declaration`)
      }
      for (const d of declared) {
        const hit = leafWrites.find((w) => w.key === d.key)
        if (hit === undefined) {
          c24Problems.push(`fixture \`${fixtureName}\` declares ${d.row}.${d.key}→${JSON.stringify(d.after)} but its body writes no such key (it writes [${leafWrites.map((w) => `${w.key}→${JSON.stringify(w.after)}`).join(', ') || 'nothing'}]) — a declaration of an edit the fixture never performs`)
          continue
        }
        if (hit.after !== d.after) {
          c24Problems.push(`fixture \`${fixtureName}\` declares ${d.key}→${JSON.stringify(d.after)} but its body writes ${d.key}→${JSON.stringify(hit.after)} — the declared post-edit value and the written value disagree`)
        }
      }
      for (const w of leafWrites) {
        if (!declared.some((d) => d.key === w.key)) {
          c24Problems.push(`fixture \`${fixtureName}\` writes ${w.key}→${JSON.stringify(w.after)} but declares no such edit — undeclared edits are exactly the cross-face coin toss this contract removed`)
        }
      }
    }
    // (3) the probe declares [] AND really edits nothing on that face.
    // ALLOWLIST, not a denylist: every non-comment line that touches
    // `$materialized` (directly, or through a one-hop variable alias) must be a
    // recognisable READ. Anything else is a problem — a denylist of `>>`/`tee`/
    // `sed -i` was measured bypassable by `cp`, `install`, `mv`, `dd of=` and
    // `node -e 'fs.writeFileSync'` (review B MAJOR-3 / review A M5).
    if (!/sandboxEdits: \[\]/.test(c24Probe)) {
      c24Problems.push('scripts/concerto-mode-probe.sh no longer serializes `sandboxEdits: []` — the validator would reject its expectations file')
    }
    // Aliases resolved to a FIXED POINT, not one hop: `a="$materialized"` then
    // `b="$a"` then a write to `b` used to be invisible.
    const probeAlias = new Set(['materialized'])
    const probeLines = c24Probe.split('\n')
    for (let pass = 0; pass < 4; pass += 1) {
      let grew = false
      for (const line of probeLines) {
        const t = line.trim()
        if (t.startsWith('#') || t.startsWith('//')) continue
        const m = t.match(/(?:local\s+|export\s+)?(\w+)=["']?\$\{?(\w+)\}?["']?/)
        if (m && probeAlias.has(m[2]) && !probeAlias.has(m[1])) { probeAlias.add(m[1]); grew = true }
      }
      if (!grew) break
    }
    const namesFace = (t) => [...probeAlias].some((name) => new RegExp(`\\$\\{?${name}\\b`).test(t))
    // WRITE detection: operators and verbs that put bytes somewhere. A denylist
    // of three literals (>> / tee / sed -i) was measured bypassable by `cp`,
    // `install`, `mv`, `dd of=` and `node -e 'fs.writeFileSync(…)' (review B
    // MAJOR-3, review A M5), so the set is broad and the residual boundary is
    // stated in the banner instead of pretend-covered.
    const WRITE_SHAPES = [
      /[12]?>>?\s*"?(?:\$\{?\w+\}?|\/)/, // any redirection into a path or variable
      // tee/dd WHEREVER they sit: the old pattern required a pipe BEFORE them,
      // so `tee -a "$face" <<<text` and `dd of=… conv=…` written as the first
      // command of the line were read shapes to it (review B, round 2).
      /(?:^|[|;&])\s*(?:command\s+)?(?:tee|dd)\s/,
      // An in-place flag CLUSTER, not just a lone `-i`: `perl -pi -e`, `sed -i`,
      // `sed -i.bak`. The old pattern required whitespace directly before `-i`,
      // so `perl -pi` was invisible (review B, round 2).
      /\b(?:sed|perl)\b[^|;]*\s-\w*i\b/,
      /\b(?:sed|perl)\b[^|;]*--in-?place\b/, // the long form of the same flag
      /\bof=/,
      /^\s*(?:cp|mv|install|rsync|ln|truncate|touch)\b/,
      /\b(?:writeFileSync|appendFileSync|writeFile|appendFile|createWriteStream|openSync)\b/,
      // `\\?` before the quote class: inside a DOUBLE-QUOTED shell string the
      // natural spelling of the mode quote is backslash-escaped, so the first
      // byte after the comma is `\` and a pattern that demanded a quote THERE
      // let `python3 -c "open(\"$face\",\"w\")"` walk straight past this shape
      // while every unescaped form was caught by it (review B round 3, B8b
      // GREEN vs B8a/B8c/B8e RED — measured; recomputed green→red here with
      // `.omo/evidence/wp2-fix4/mut/regex-ab.mjs` and the four real probe runs).
      /\bopen\s*\([^)]*,\s*\\?['"][wax]/,
      /\bexecSync\b[^\n]*>/,
    ]
    const touching = probeLines.filter((line) => {
      const t = line.trim()
      if (t.startsWith('#') || t.startsWith('//')) return false
      return namesFace(t)
    })
    const probeWrites = touching.filter((line) => {
      const t = line.trim()
      // Naming the face as a variable ALIAS definition, or as a plain argument to
      // a read command, is not a write.
      if (/^(?:local\s+|export\s+)?\w+=["']?\$\{?materialized\}?["']?$/.test(t)) return false
      if (/^\[\[?/.test(t)) return false // [[ -f "$f" ]]
      if (/^:\s+/.test(t)) return false // : "${VAR+x}"
      const offending = WRITE_SHAPES.find((re) => re.test(t))
      return offending !== undefined
    })
    if (probeWrites.length > 0) {
      c24Problems.push(`scripts/concerto-mode-probe.sh WRITES the materialized face in ${probeWrites.length} place(s) while declaring \`sandboxEdits: []\` (first: ${probeWrites[0].trim().slice(0, 90)}) — declare the edits or keep the face read-only`)
    }
    results.push(check('c24', 'sandboxEdits declaration contract holds across validator, drive and probe',
      c24Problems.length === 0,
      c24Problems.length > 0
        ? c24Problems.join('; ')
        : `validator REQUIRES expectations.sandboxEdits over a parsed LEAF vocabulary [${(c24Vocab ?? []).join(', ')}] with no container key; drive captures \`def.augmentMaterialized(sandbox)\` and passes \`sandboxEdits: declaredEdits\`; ${fixtureNames.length} fixture(s) (${fixtureNames.join(', ')}) each parsed to a non-empty \`return [{ row, key, after }]\` AT THE TOP LEVEL of its body — no \`return\` under a literal-false guard, none nested in a block — whose keys sit inside that vocabulary AND whose \`after\` matches what the body writes, in both directions FOR THE RECOGNISED WRITE SHAPES ONLY — the locator \`.splice(\` set, the \`lines[i] = 'key: value'\` assignment set, and the exact child-lift \`replace()+writeFileSync\` pair; c24 does NOT claim the child face write-face-closed, and what P7-T3 adds on top of that coverage is a count: the ${childLiftWriteCounts.length} recognised child-lift body/bodies each perform EXACTLY ONE \`writeFileSync(\` (${childLiftWriteCounts.join(', ') || 'none'}), so a SECOND write anywhere in a recognised child-lift body can no longer ride the recognised lift, and a child-face write in any other spelling THAT STILL USES \`writeFileSync(\` or \`toolFsRow(\` is named a problem instead of reconciled — a child-face write spelled \`appendFileSync\`/\`writeFile\`/\`createWriteStream\`/\`openSync\` is NOT counted (RESIDUAL, restated below), it is not named here; the probe declares [] and of the ${touching.length} line(s) that touch the materialized face (aliases [${[...probeAlias].join(', ')}]) 0 match any write shape. RESIDUAL BOUNDARY, not claimed closed: c24 reads TEXT, it does not execute — a \`return\` guarded by a runtime condition that happens never to hold is not evaluated here (it fails closed at gate 3, where declaredSandboxEdits throws), and the write net is this fixed pattern set over the lines that name the face, so a write performed inside a helper the probe calls, or by a command whose name arrives through a variable, is not a shape matched here. The SAME fixed pattern set bounds the FIXTURE side: a child-face write spelled \`appendFileSync\`/\`writeFile\`/\`createWriteStream\`/\`openSync\`, or performed inside a helper the fixture calls, sits outside both the \`writeFileSync(\` count and the reconciliation — such a write is NOT counted here, and whether the e2e read-face gate (gate 3) surfaces it is out of this check's scope (UNVERIFIED; c24 claims nothing about it). T12b-B1e MONOMORPH: the shape-gated ZERO (FIX-C24-D2) is DELETED — there is one face, and a fixture that edits declares triples or fails closed here.`))
  } catch (e) {
    results.push(check('c24', 'sandboxEdits declaration contract holds across validator, drive and probe', false,
      `the sandboxEdits contract check could not run: ${String(e.message ?? e)}`))
  }

  // ══ P5-T14 — the omo-team half of the static gate (c25–c27) ═════════════════
  //
  // c12/c13/c14 are the omo-hooks triangle, c16–c20 the omo-commands half. The
  // team package (mounted since P5-T3) had **no static anchor of its own** — its
  // files, manifest↔file ownership and vendored vendors were covered only by unit
  // tests and e2e. These three records close that, mirroring c16/c17/c19 one-for-
  // one so the third package reads the same way as the other two.

  const TEAM_SRC = join(OMO_PATCH_DIR, 'omo-team', 'src')
  const TEAM_TOOLS_DIR = join(TEAM_SRC, 'tools')
  const TEAM_TEAM_DIR = join(TEAM_SRC, 'team')
  const VENDOR_TEAM_CORE = join(OMO_PATCH_DIR, 'vendor', 'team-core')
  const VENDOR_PROMPTS_TEAM = join(OMO_PATCH_DIR, 'vendor', 'prompts-team')

  // c25 — omo-team src signature headers (c16's rule, third package).
  // Classification is by EXPLICIT named lists, never by regex inference: the same
  // discipline that made c16 survive its MAJOR-2 review (a real port dressed as
  // native must have an external fact that catches it — here, a native-list file
  // may not cite a manifest-declared upstream port, and a non-native file's cited
  // upstream paths must be covered by the manifest's upstreamSources union).
  //
  // The native population is every DSH-native module of the package (assembly,
  // boot markers, the presence/query/keyword service faces, the row Config, the
  // vendored-config constructor, the seat table, the session adapter). manifest.ts
  // is the RECORDING face — its attribution is per-row `upstreamSources`, owned by
  // c26 and tests/omo-team/manifest.test.ts; naming it INFRA here is the honest
  // classification, not a dodge (it was not edited in P5-T14, by task 铁律).
  const TEAM_NATIVE_FILES = new Set([
    'index.ts',
    'boot-markers.ts',
    'team/roster-seats.ts',
    'team/session-context-adapter.ts',
    'team/team-config.ts',
    'team/team-core-vendor.ts',
    'team/team-keyword-slot.ts',
    'team/team-prompts-vendor.ts',
    'team/team-registration-outcome.ts',
    'team/team-row-config.ts',
    'team/team-stop-continuation.ts',
    'team/team-tool-presence.ts',
  ])
  const TEAM_INFRA_FILES = new Set(['manifest.ts'])
  let teamManifest = null
  let teamManifestFailed = ''
  try {
    teamManifest = await import(pathToFileURL(join(TEAM_SRC, 'manifest.ts')).href)
  } catch (e) {
    teamManifestFailed = String(e.message ?? e)
  }
  try {
    const teamFiles = collectTsFiles(TEAM_SRC).sort()
    const c25Problems = []
    let portedCount = 0
    let nativeCount = 0
    for (const rel of teamFiles) {
      if (TEAM_INFRA_FILES.has(rel)) continue
      const header = signatureHeader(readFileSync(join(TEAM_SRC, rel), 'utf8'))
      if (TEAM_NATIVE_FILES.has(rel)) {
        if (!NATIVE_DECLARATIONS.some((d) => header.includes(d))) {
          c25Problems.push(`${rel} is on TEAM_NATIVE_FILES but its header carries no "无上游对应物 / DSH 原生" declaration`)
        }
        nativeCount += 1
        continue
      }
      // Tag pattern follows the c12/c16 precedent (`/v4\.19\.4/`, no `@ ` prefix
      // required — headers spell it as `OMO tag v4.19.4`, and the earlier
      // `@ v4.19.4` form of this very record was the gate lying about its own
      // house rule, not the files lying about theirs).
      const citesUpstream = /packages\/[A-Za-z0-9._\/-]+/.test(header)
      const carriesTag = /v4\.19\.4/.test(header)
      const carriesPort = PORT_DECLARATIONS.some((d) => header.includes(d))
      if (!citesUpstream || !carriesTag || !carriesPort) {
        c25Problems.push(`${rel} is neither on the native list nor carries "upstream packages/… path + @ v4.19.4 + port declaration" in its signature header`)
      } else {
        portedCount += 1
      }
    }
    // List integrity: no orphans on the named lists (a renamed file leaves the
    // list claiming a file that is gone — the census then silently shrinks).
    const teamFileSet = new Set(teamFiles)
    for (const rel of [...TEAM_NATIVE_FILES, ...TEAM_INFRA_FILES]) {
      if (!teamFileSet.has(rel)) c25Problems.push(`c25 lists ${rel}, which is not a file under omo-team/src/`)
    }
    if (teamFiles.length === 0) c25Problems.push('no .ts files under omo-team/src/ — the assertion would be vacuous')
    if (portedCount === 0) c25Problems.push('no ported file classified — the ported population is vacuous')
    if (nativeCount === 0) c25Problems.push('no native file classified — the native population is vacuous')
    // Reverse cross-check (c16 direction ②): a non-native file's cited upstream
    // paths must sit inside the manifest's upstreamSources universe — at least
    // ONE citation covered (the row tables are not exhaustive by design, the
    // same ruling c16 records). None covered = the file belongs to no attribution
    // system = the port-disguised-as-native shape, caught from the other side.
    if (teamManifest !== null) {
      const allSources = teamManifest.TEAM_MANIFEST.flatMap((row) => row.upstreamSources ?? [])
      const covered = (p) => allSources.some((s) => p === s || p.startsWith(`${s}/`) || s.startsWith(`${p}`))
      for (const rel of teamFiles) {
        if (TEAM_NATIVE_FILES.has(rel) || TEAM_INFRA_FILES.has(rel)) continue
        const header = signatureHeader(readFileSync(join(TEAM_SRC, rel), 'utf8'))
        const cited = [...new Set([...header.matchAll(/packages\/[A-Za-z0-9._\/-]+/g)]
          .map((m) => m[0].replace(/:\d+/g, '')).filter((p) => !p.endsWith('/')))]
        if (cited.length > 0 && !cited.some(covered)) {
          c25Problems.push(`${rel} cites upstream path(s) no manifest row declares: ${cited.slice(0, 3).join(', ')}`)
        }
      }
    }
    results.push(check('c25', 'omo-team src signature headers', c25Problems.length === 0,
      c25Problems.length > 0
        ? c25Problems.join('; ')
        : `${portedCount} ported .ts files carry "upstream packages/… + v4.19.4 + port declaration", ${nativeCount} DSH-native ones carry an explicit "无上游对应物" declaration (named list), manifest.ts is the recording face (INFRA, row-attributed by c26) — over ${teamFiles.length} files. RESIDUAL BOUNDARY, not claimed closed: native-list membership is pinned by name + declaration, but no per-file upstream pin exists (manifest rows attribute semantics, not files) — c26's ownership map is what keeps the file set itself honest`))
  } catch (e) {
    results.push(check('c25', 'omo-team src signature headers', false,
      `omo-team/src/**/*.ts could not be scanned: ${String(e.message ?? e)}`))
  }

  // c26 — the omo-team manifest ↔ src/vendor file set (c17's rule, third
  // package). Forward: every row's declared target exists; reverse: every .ts
  // under src/tools and src/team and every vendor path is owned. Many-to-one is
  // legal HERE and spelled out (team-shutdown.ts owns three rows, team-task.ts
  // four) — c17's one-id-one-file does not transfer blindly; the ownership map
  // is the single place that states it.
  const TEAM_ROW_OWNERS = new Map([
    ['team_create', ['tools/team-create.ts']],
    ['team_delete', ['tools/team-delete.ts']],
    ['team_shutdown_request', ['tools/team-shutdown.ts']],
    ['team_approve_shutdown', ['tools/team-shutdown.ts']],
    ['team_reject_shutdown', ['tools/team-shutdown.ts']],
    ['team_send_message', ['tools/team-message.ts']],
    ['team_task_create', ['tools/team-task.ts']],
    ['team_task_list', ['tools/team-task.ts']],
    ['team_task_update', ['tools/team-task.ts']],
    ['team_task_get', ['tools/team-task.ts']],
    ['team_status', ['tools/team-status.ts']],
    ['team-keyword-injection', ['team/team-keyword-slot.ts']],
    ['hyperplan-upgrade', ['team/team-tool-presence.ts']],
    ['remove-ai-slops-team-addendum', ['team/team-tool-presence.ts']],
    ['stop-continuation-team', ['team/team-stop-continuation.ts']],
    ['vendor-team-prompts', ['__vendor_prompts_team__']],
    ['vendor-team-core-types', ['__vendor_core__/src/types.ts']],
    ['vendor-team-core-member-parser', ['__vendor_core__/src/member-parser.ts']],
    ['vendor-team-core-team-registry', ['__vendor_core__/src/team-registry']],
    ['vendor-team-core-team-tasklist', ['__vendor_core__/src/team-tasklist']],
    ['vendor-team-core-team-state-store', ['__vendor_core__/src/team-state-store']],
    ['vendor-team-core-closure', ['__vendor_core__/src']],
  ])
  // Helper modules with no manifest row of their own — named, not pattern-matched
  // (an unexplained new file stays a FAIL). Each pointer names the row(s) served.
  const TEAM_HELPER_FILES = new Set([
    'team/team-spec.ts', // team_create 的解析器（行 ① 交付面的一部分）
    'team/member-validator.ts', // 行 ① 的资格校验
    'team/team-state.ts', // 状态机骨架（多行共享：①③④⑤⑥⑦…）
    'team/team-config.ts', // vendored config 构造点（T8b）
    'team/roster-seats.ts', // 行 ① 的席值表
    'team/session-context-adapter.ts', // resume 适配器（closure 行的宿主臂）
    'team/team-row-config.ts', // 门 4 row Config（apply 消费，注册循环的门槛参数）
    'team/team-prompts-vendor.ts', // 行 ㉔ 的启动守门人（字节的家在 vendor/prompts-team）
    'team/team-core-vendor.ts', // 行 ⑱–㉓ 六枚 vendor 行的启动守门人（字节的家在 vendor/team-core；P5-T15）
    'team/team-registration-outcome.ts', // 行 ⑭/⑮/⑯ 的在场事实来源（注册循环逐行记账；P5-T16 评审 MINOR-7）
  ])
  const TEAM_INFRA_ROOT_FILES = new Set(['index.ts', 'manifest.ts', 'boot-markers.ts'])
  if (teamManifest !== null) {
    try {
      const rows = teamManifest.TEAM_MANIFEST
      const c26Problems = []
      if (rows.length !== teamManifest.EXPECTED_TEAM_MANIFEST_COUNT) {
        c26Problems.push(`TEAM_MANIFEST has ${rows.length} rows, EXPECTED_TEAM_MANIFEST_COUNT says ${teamManifest.EXPECTED_TEAM_MANIFEST_COUNT}`)
      }
      const resolveTarget = (t) => t === '__vendor_prompts_team__'
        ? VENDOR_PROMPTS_TEAM
        : t.startsWith('__vendor_core__/')
          ? join(VENDOR_TEAM_CORE, t.slice('__vendor_core__/'.length))
          : join(TEAM_SRC, t)
      const owned = new Set()
      for (const row of rows) {
        const targets = TEAM_ROW_OWNERS.get(row.id)
        if (targets === undefined) {
          if (row.status === 'recorded') {
            // recorded 行 = 记差异、零代码（team_list/team_wait）——反向针在下面
            // 钉它们不得长出 tools 文件；正向无目标可查是语义，不是漏。
            continue
          }
          c26Problems.push(`manifest row '${row.id}' has no entry in TEAM_ROW_OWNERS and is not 'recorded'`)
          continue
        }
        for (const t of targets) {
          if (!existsSync(resolveTarget(t))) c26Problems.push(`manifest row '${row.id}' targets ${t}, which does not exist`)
          if (!t.startsWith('__vendor')) owned.add(t)
        }
      }
      // Reverse: every tools/ file must be owned by a row.
      for (const name of readdirSync(TEAM_TOOLS_DIR).filter((n) => n.endsWith('.ts'))) {
        const rel = `tools/${name}`
        if (!owned.has(rel)) c26Problems.push(`${rel} has no owning manifest row`)
      }
      // Reverse: every team/ file is row-owned, a named helper, or FAIL.
      for (const name of readdirSync(TEAM_TEAM_DIR).filter((n) => n.endsWith('.ts'))) {
        const rel = `team/${name}`
        const isOwned = [...TEAM_ROW_OWNERS.values()].some((ts) => ts.includes(rel))
        if (!isOwned && !TEAM_HELPER_FILES.has(rel)) c26Problems.push(`${rel} is owned by no manifest row and named on no helper list`)
      }
      for (const name of readdirSync(TEAM_SRC).filter((n) => n.endsWith('.ts'))) {
        if (!TEAM_INFRA_ROOT_FILES.has(name)) c26Problems.push(`src/${name} is not a recognized infrastructure root file`)
      }
      // The recorded rows' negative pin: no code for the recorded face.
      for (const ghost of ['tools/team-list.ts', 'tools/team-wait.ts']) {
        if (existsSync(join(TEAM_SRC, ghost))) c26Problems.push(`${ghost} exists, but team_list/team_wait are 'recorded' rows — recorded means zero code`)
      }
      results.push(check('c26', 'omo-team manifest ↔ src/vendor file set', c26Problems.length === 0,
        c26Problems.length > 0
          ? c26Problems.join('; ')
          : `${rows.length} manifest rows (== EXPECTED_TEAM_MANIFEST_COUNT); forward, every row's target exists (${owned.size} src files + 7 vendor targets resolved); reverse, every src/tools and src/team .ts is row-owned or a named helper, the two 'recorded' rows carry zero code`))
    } catch (e) {
      results.push(check('c26', 'omo-team manifest ↔ src/vendor file set', false,
        `omo-team manifest/file set could not be scanned: ${String(e.message ?? e)}`))
    }
  } else {
    results.push(check('c26', 'omo-team manifest ↔ src/vendor file set', false,
      `omo-team/src/manifest.ts could not be imported: ${teamManifestFailed}`))
  }

  // c27 — the team vendors exist and their manifests are self-consistent.
  // This is c19's rule for the team-side vendors: NOTICE + VENDOR-MANIFEST on
  // disk, every listed file present, every excluded path ABSENT, and the two
  // terminal pins of the team-core subset ruling held BY NAME — the T8b wall
  // ruling's boundary is only real if a file crossing it turns the gate red.
  //
  // P5-T14 review round (mcode MAJOR-1): the excluded-face ran existsSync on
  // the RAW token, so the three `dir/**` glob entries resolved to literal paths
  // ending in `/**` — absent by CONSTRUCTION, an always-green arm inside a
  // banner that claimed all 8 checked. Glob entries now resolve to their PREFIX
  // DIRECTORY (`split('/**')[0]`; the directory existing at all = the excluded
  // face was crossed), and the banner reports declared / really-checked /
  // vacuous as three separate numbers with vacuous FORCED to 0 — "reported but
  // never checked" is a MAJOR-class lie in this repo, so it fails the gate.
  //
  // P5-T14 review round (mcode MAJOR-2): the reverse pins stopped at omo-team's
  // src/tools + src/team + src root — the vendor trees had ZERO reverse
  // coverage, so a file creeping back onto disk under vendor/** with no files[]
  // row stayed green forever (exactly the 'carved-out file creeping back' class
  // the subset ruling exists to police). Now every file on disk under
  // vendor/team-core/src and vendor/prompts-team must be registered in its
  // manifest's files[]; exemptions are explicit named lists, nothing inferred.
  //
  // P5-T14 DELTA round (both channels APPROVE; minors upheld in arbitration):
  //   ① the team-core reverse scan root was `src/` while prompts-team was
  //     already whole-tree — an unregistered stray at the vendor ROOT (a
  //     README.md, an .npmrc, any carrier file) stayed invisible. Both scan
  //     roots are now the WHOLE vendor tree, symmetric; package.json and
  //     tsconfig.json were already files[] rows, so the wider scan adds no
  //     new exemption (measured: 45 whole-tree reverse-pinned files, zero
  //     unregistered).
  //   ② the excluded-face arm is fail-closed on its prefix: a non-
  //     'packages/team-core/' entry counts VACUOUS (red at > 0) instead of
  //     silently continuing, and declared is pinned to a named CONSTANT —
  //     adding or dropping an excluded path is a ruling change that must
  //     re-pin the constant. prompts-team's excluded entries are upstream-
  //     root-shaped paths with no single on-disk target in this repo — the
  //     asymmetry is NAMED in the green banner, not silently skipped
  //     (opencode NIT-2).
  //   ③ the exempt-dir check runs BEFORE the isDirectory()/isFile() branch,
  //     so a symlinked node_modules is pruned by name, not counted as a
  //     stray file (mcode MINOR-1). Exemption set stays minimal BY RULING:
  //     no .DS_Store/.gitkeep entries — the discipline is 'build artifacts
  //     and OS metadata do not land under vendor/**'; anything that must
  //     live there gains a files[] row, not an exemption.
  try {
    const c27Problems = []
    for (const dir of [VENDOR_TEAM_CORE, VENDOR_PROMPTS_TEAM]) {
      for (const required of ['NOTICE.md', 'VENDOR-MANIFEST.json']) {
        if (!existsSync(join(dir, required))) c27Problems.push(`${relative(REPO_ROOT, dir)}/${required} is missing`)
      }
    }
    if (c27Problems.length === 0) {
      const coreVm = JSON.parse(readFileSync(join(VENDOR_TEAM_CORE, 'VENDOR-MANIFEST.json'), 'utf8'))
      const listed = Array.isArray(coreVm.files) ? coreVm.files : []
      if (listed.length === 0) c27Problems.push('team-core VENDOR-MANIFEST lists no files — the assertion would be vacuous')
      if (typeof coreVm.counts?.total === 'number' && coreVm.counts.total !== listed.length) {
        c27Problems.push(`team-core VENDOR-MANIFEST counts.total=${coreVm.counts.total} disagrees with files[] length ${listed.length}`)
      }
      for (const f of listed) {
        if (typeof f?.path === 'string' && !existsSync(join(VENDOR_TEAM_CORE, f.path))) {
          c27Problems.push(`team-core VENDOR-MANIFEST lists ${f.path}, which is not on disk`)
        }
      }
      // Excluded-face arm, glob-aware (MAJOR-1 fix). Each entry resolves to
      // exactly ONE honest path target: file form → the file; `dir/**` form →
      // the prefix DIRECTORY (dir existing at all crosses the ruling). Any
      // other glob shape (residual `*` after the prefix, or an empty prefix)
      // has no single-path check — it is counted VACUOUS, and vacuous > 0 is
      // red: a count in a green banner must name only arms that really checked.
      // DELTA round (upheld): a non-'packages/team-core/' prefix ALSO lands in
      // exVacuous — the old silent `continue` deleted typo'd/misrooted entries
      // from every count, shrinking the declared face with a green banner; and
      // exDeclared is pinned to a CONSTANT, so adding or dropping an excluded
      // path is a ruling change that must re-pin this number (c26's
      // EXPECTED_TEAM_MANIFEST_COUNT precedent).
      const EXPECTED_TEAM_CORE_EXCLUDED_DECLARED = 8
      const TEAM_CORE_UPSTREAM_PREFIX = 'packages/team-core/'
      let exDeclared = 0
      let exChecked = 0
      const exVacuous = []
      for (const ex of coreVm.subset?.excludedUpstreamPaths ?? []) {
        exDeclared += 1
        const firstToken = String(ex).split(' ')[0]
        if (!firstToken.startsWith(TEAM_CORE_UPSTREAM_PREFIX)) {
          exVacuous.push(`${firstToken} (prefix is not '${TEAM_CORE_UPSTREAM_PREFIX}' — no honest target resolves under vendor/team-core)`)
          continue
        }
        const localRel = firstToken.slice(TEAM_CORE_UPSTREAM_PREFIX.length)
        const globMark = localRel.indexOf('/**')
        let target = null
        if (globMark >= 0) {
          const prefix = localRel.slice(0, globMark)
          const rest = localRel.slice(globMark + 3)
          if (prefix !== '' && !rest.includes('*')) target = join(VENDOR_TEAM_CORE, prefix)
        } else if (!localRel.includes('*')) {
          target = join(VENDOR_TEAM_CORE, localRel)
        }
        if (target === null) {
          exVacuous.push(firstToken)
          continue
        }
        exChecked += 1
        if (existsSync(target)) c27Problems.push(`excluded path ${firstToken} EXISTS at ${relative(REPO_ROOT, target)} — the subset ruling was crossed`)
      }
      if (exDeclared !== EXPECTED_TEAM_CORE_EXCLUDED_DECLARED) {
        c27Problems.push(`team-core excludedUpstreamPaths declares ${exDeclared} entries, the pinned constant EXPECTED_TEAM_CORE_EXCLUDED_DECLARED says ${EXPECTED_TEAM_CORE_EXCLUDED_DECLARED} — the declared face is pinned; adding or dropping an excluded path is a ruling change and must re-pin the constant (was: silent drift of the excluded face behind a green banner)`)
      }
      if (exVacuous.length > 0) c27Problems.push(`${exVacuous.length} excluded path(s) reported but NOT checked (no honest single-path resolves from the entry): ${exVacuous.join(', ')} — vacuous arms are a MAJOR-class lie; fix the entry form or the arm`)
      // Terminal pins by NAME (independent of the excluded-list parse above).
      if (!existsSync(join(VENDOR_TEAM_CORE, 'src', 'session-client.ts'))) {
        c27Problems.push('terminal pin broken: src/session-client.ts is ABSENT — the T8b subset keeps it')
      }
      if (existsSync(join(VENDOR_TEAM_CORE, 'src', 'team-state-store', 'reservation-reconciliation.ts'))) {
        c27Problems.push('terminal pin broken: src/team-state-store/reservation-reconciliation.ts EXISTS — the T8b ruling excluded it (mailbox dependency, T1 ruling)')
      }
      const promptsVm = JSON.parse(readFileSync(join(VENDOR_PROMPTS_TEAM, 'VENDOR-MANIFEST.json'), 'utf8'))
      const promptsListed = Array.isArray(promptsVm.files) ? promptsVm.files : []
      if (promptsListed.length === 0) c27Problems.push('prompts-team VENDOR-MANIFEST lists no files — the assertion would be vacuous')
      for (const f of promptsListed) {
        if (typeof f?.path === 'string' && !existsSync(join(VENDOR_PROMPTS_TEAM, f.path))) {
          c27Problems.push(`prompts-team VENDOR-MANIFEST lists ${f.path}, which is not on disk`)
        }
      }
      // prompts-team excluded face (opencode NIT-2, delta round): these entries
      // are UPSTREAM-ROOT-shaped paths (packages/prompts-core/**, …) — the
      // vendor tree mirrors two carried files, not the upstream roots, so no
      // honest single-path disk target resolves from them (and the third, the
      // omo-opencode re-export shim, would FALSE-RED if naively prefix-mapped:
      // its tail path is the vendored team-mode.ts itself). They are therefore
      // NOT run through the checked arm above — the asymmetry is NAMED in the
      // green banner, which is the honest shape: declared, not checked, said.
      const promptsExTokens = (Array.isArray(promptsVm.subset?.excludedUpstreamPaths) ? promptsVm.subset.excludedUpstreamPaths : []).map((ex) => String(ex).split(' ')[0])
      // Reverse pins over the vendor trees (MAJOR-2 fix): disk → files[], the
      // direction c26 already holds for omo-team's src and c19 holds for the
      // other vendors. Exemptions are EXPLICIT named lists — nothing inferred:
      //   VENDOR_REVERSE_EXEMPT_DIRS — pruned ANYWHERE in the scan, checked
      //     BEFORE the isDirectory()/isFile() branch (delta round, mcode
      //     MINOR-1): 'node_modules' is the pnpm-workspace install face
      //     (measured: vendor/team-core/node_modules/zod is a workspace
      //     symlink); install artifacts are not carriage bytes. The order is
      //     load-bearing: readdirSync({withFileTypes}) reports a SYMLINKED
      //     node_modules as a symlink, not a directory — an after-the-branch
      //     check would count it as a stray file, so the name check precedes
      //     every type branch and prunes every shape. The set stays MINIMAL
      //     BY RULING (delta round, either/or → discipline chosen): NO
      //     .DS_Store/.gitkeep entries — build artifacts and OS metadata do
      //     not land under vendor/**; anything that must live there gains a
      //     files[] row, not an exemption.
      //   VENDOR_REVERSE_EXEMPT_ROOT_FILES — the recorded-files face at a scan
      //     root: the gate's own records, presence pinned by the required loop
      //     above (the manifest's own hash is self-referential — omitted).
      // Everything else on disk must carry a files[] row or FAIL.
      const VENDOR_REVERSE_EXEMPT_DIRS = new Set(['node_modules'])
      const VENDOR_REVERSE_EXEMPT_ROOT_FILES = new Set(['NOTICE.md', 'VENDOR-MANIFEST.json'])
      const walkVendorFiles = (scanRoot, relRoot) => {
        const found = []
        const walk = (dir) => {
          for (const ent of readdirSync(dir, { withFileTypes: true })) {
            if (VENDOR_REVERSE_EXEMPT_DIRS.has(ent.name)) continue
            if (ent.isDirectory()) {
              walk(join(dir, ent.name))
            } else if (ent.isFile() || ent.isSymbolicLink()) {
              const rel = relative(relRoot, join(dir, ent.name))
              if (!VENDOR_REVERSE_EXEMPT_ROOT_FILES.has(rel)) found.push(rel)
            }
          }
        }
        walk(scanRoot)
        return found.sort()
      }
      const coreListedPaths = new Set(listed.filter((f) => typeof f?.path === 'string').map((f) => f.path))
      const promptsListedPaths = new Set(promptsListed.filter((f) => typeof f?.path === 'string').map((f) => f.path))
      // Delta round ①: BOTH scan roots are the whole vendor tree — symmetric.
      // The team-core root files (package.json, tsconfig.json) were already
      // files[] rows, so widening src → whole tree adds coverage, not
      // exemptions; the recorded-face exemption still applies at the root.
      const coreRevFiles = walkVendorFiles(VENDOR_TEAM_CORE, VENDOR_TEAM_CORE)
      const promptsRevFiles = walkVendorFiles(VENDOR_PROMPTS_TEAM, VENDOR_PROMPTS_TEAM)
      if (coreRevFiles.length === 0) c27Problems.push('reverse pin scanned 0 files under vendor/team-core (whole tree) — the pin would be vacuous')
      if (promptsRevFiles.length === 0) c27Problems.push('reverse pin scanned 0 files under vendor/prompts-team (whole tree) — the pin would be vacuous')
      for (const rel of coreRevFiles) {
        if (!coreListedPaths.has(rel)) c27Problems.push(`vendor/team-core/${rel} is on disk but carries no team-core VENDOR-MANIFEST files[] row — a carved-out or creeping-back file`)
      }
      for (const rel of promptsRevFiles) {
        if (!promptsListedPaths.has(rel)) c27Problems.push(`vendor/prompts-team/${rel} is on disk but carries no prompts-team VENDOR-MANIFEST files[] row — a carved-out or creeping-back file`)
      }
      results.push(check('c27', 'team vendors exist, manifests self-consistent, subset terminal pins hold', c27Problems.length === 0,
        c27Problems.length > 0
          ? c27Problems.join('; ')
          : `vendor/team-core + vendor/prompts-team each carry NOTICE.md + VENDOR-MANIFEST.json; ${listed.length} team-core files and ${promptsListed.length} prompts-team files all on disk; excluded face: ${exDeclared} declared (== pinned constant EXPECTED_TEAM_CORE_EXCLUDED_DECLARED) / ${exChecked} really checked / ${exVacuous.length} vacuous (glob arms checked by prefix directory — a literal \`/**\` token is absent by construction; a non-'packages/team-core/' prefix counts vacuous, never silently skipped); prompts-team excluded face: ${promptsExTokens.length} declared upstream-root paths (${promptsExTokens.join(', ')}) — no single on-disk target in this repo, asymmetry NAMED not skipped (opencode NIT-2); reverse pins (whole tree, both scan roots symmetric): ${coreRevFiles.length} files on disk under vendor/team-core + ${promptsRevFiles.length} under vendor/prompts-team all registered in files[] (exemptions named: node_modules pruned by name before any type branch, recorded-face [${[...VENDOR_REVERSE_EXEMPT_ROOT_FILES].join(', ')}]); terminal pins: session-client.ts present, reservation-reconciliation.ts absent`))
    } else {
      results.push(check('c27', 'team vendors exist, manifests self-consistent, subset terminal pins hold', false, c27Problems.join('; ')))
    }
  } catch (e) {
    results.push(check('c27', 'team vendors exist, manifests self-consistent, subset terminal pins hold', false,
      `the team vendor check could not run: ${String(e.message ?? e)}`))
  }

  // ══ P5-T15 — the NOTICES mirror (c28) ═══════════════════════════════════════
  //
  // c27 proves the vendor tree and its VENDOR-MANIFEST agree with EACH OTHER. The
  // human-readable face of the same fact — THIRD_PARTY_NOTICES.md's team-core
  // table — had no reader at all, and the T15 close-up found exactly what that
  // costs: the table said verbatim **37** / 已修改 **7** while the manifest had
  // honestly flipped to verbatim 7 / modified 37 at T8b (the import-wall ESM
  // completion). Four commits lived with a NOTICE that misdescribed its own
  // vendor tree, and every gate in this file stayed green. c28 is the arm that
  // cannot be green over that again: it reads BOTH faces and compares them
  // row-for-row, path-for-path, origin-for-origin.
  //
  // ONLY-TIGHTENING (the phase's standing rule): nothing here was relaxed to make
  // the current text pass — the notices table was re-read and corrected in the
  // same phase (CHANGELOG, `docs(notices)`), and this arm is what keeps it honest
  // from here on. The vocabulary mapping is a CLOSED named table: an unmapped
  // disposition token is a FAIL, never a silent skip (the c27 vacuous-arm ruling —
  // "reported but never checked" is a MAJOR-class lie).
  const TEAM_CORE_NOTICES_HEADING = '### Phase 5 vendored package: `@oh-my-opencode/team-core`'
  const NOTICES_ORIGIN_TOKENS = new Map([
    ['verbatim', 'verbatim'],
    ['已修改', 'modified'],
    ['本项目新增', 'project-new'],
  ])
  try {
    const noticesRaw = readFileSync(join(REPO_ROOT, 'THIRD_PARTY_NOTICES.md'), 'utf8')
    const c28Problems = []
    const headingAt = noticesRaw.indexOf(TEAM_CORE_NOTICES_HEADING)
    if (headingAt < 0) {
      c28Problems.push(`THIRD_PARTY_NOTICES.md carries no team-core section (${TEAM_CORE_NOTICES_HEADING}) — the mirror would have no table to read`)
    }
    const section = headingAt < 0 ? '' : (() => {
      const rest = noticesRaw.slice(headingAt + TEAM_CORE_NOTICES_HEADING.length)
      const next = rest.search(/^###? /m)
      return next < 0 ? rest : rest.slice(0, next)
    })()
    const sectionFlat = section.replace(/\s+/g, ' ')
    // Row parse over the table body only (the header row and the `|---|` separator
    // carry no `P5-n` marker, so they cannot enter the set).
    const rows = [...section.matchAll(/^\| P5-(\d+) \| `([^`]+)` \| `([^`]+)` \|/gm)]
      .map((m) => ({ n: Number(m[1]), path: m[2], token: m[3] }))
    if (rows.length === 0) c28Problems.push('the team-core notices table parsed 0 rows — the mirror would be vacuous')
    // Row-numbering integrity: contiguous 1..N in document order.
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].n !== i + 1) {
        c28Problems.push(`the notices table's row numbering breaks at position ${i + 1}: expected P5-${i + 1}, found P5-${rows[i].n} (${rows[i].path}) — a deleted or renumbered row silently shrinks the mirror`)
      }
    }
    let coreVmForMirror = null
    try {
      coreVmForMirror = JSON.parse(readFileSync(join(VENDOR_TEAM_CORE, 'VENDOR-MANIFEST.json'), 'utf8'))
    } catch (e) {
      c28Problems.push(`team-core VENDOR-MANIFEST.json could not be parsed for the mirror: ${String(e.message ?? e)}`)
    }
    const manifestFiles = coreVmForMirror !== null && Array.isArray(coreVmForMirror.files) ? coreVmForMirror.files : []
    const originByPath = new Map()
    for (const f of manifestFiles) {
      if (typeof f?.path !== 'string') continue
      originByPath.set(f.path, typeof f.origin === 'string' ? f.origin : '')
    }
    // Forward, row for row: every notices row has a manifest row, same origin.
    const seenPaths = new Set()
    const noticesTally = { verbatim: 0, modified: 0, 'project-new': 0 }
    for (const row of rows) {
      if (seenPaths.has(row.path)) c28Problems.push(`the notices table lists ${row.path} twice (P5-${row.n}) — two rows for one file is a table that can disagree with itself`)
      seenPaths.add(row.path)
      const mapped = NOTICES_ORIGIN_TOKENS.get(row.token)
      if (mapped === undefined) {
        c28Problems.push(`P5-${row.n} (${row.path}) declares disposition ${JSON.stringify(row.token)}, which is outside the closed vocabulary [${[...NOTICES_ORIGIN_TOKENS.keys()].join(', ')}] — an unmapped token is a FAIL, never a skip`)
        continue
      }
      noticesTally[mapped] += 1
      if (!originByPath.has(row.path)) {
        c28Problems.push(`P5-${row.n} lists ${row.path}, which carries no team-core VENDOR-MANIFEST files[] row — the notices describe a file the manifest does not register`)
        continue
      }
      if (originByPath.get(row.path) !== mapped) {
        c28Problems.push(`origin mismatch on ${row.path}: THIRD_PARTY_NOTICES.md P5-${row.n} says ${JSON.stringify(row.token)} (= ${mapped}), VENDOR-MANIFEST.json says ${JSON.stringify(originByPath.get(row.path))} — the human-readable face and the machine-readable face disagree about the same bytes`)
      }
    }
    // Reverse: every manifest file has a notices row (the table may not silently
    // shrink below the manifest it claims to mirror "one-to-one").
    for (const p of originByPath.keys()) {
      if (!seenPaths.has(p)) c28Problems.push(`team-core VENDOR-MANIFEST registers ${p}, which no THIRD_PARTY_NOTICES.md row names — the notices table is no longer a full mirror (it claims "one-to-one")`)
    }
    // The prose count anchors, derived and re-read (c21's rule for this table):
    // every number the prose prints must equal the tally this arm just counted.
    const proseAnchors = [
      ['`verbatim` (**N**)', /`verbatim` \(\*\*(\d+)\*\*\)/, noticesTally.verbatim],
      ['`已修改` → `modified` (**N**)', /`已修改` → `modified` \(\*\*(\d+)\*\*\)/, noticesTally.modified],
      ['`本项目新增` → `project-new` (**N**)', /`本项目新增` → `project-new` \(\*\*(\d+)\*\*\)/, noticesTally['project-new']],
      ['**N files** total', /\*\*(\d+) files\*\* total/, rows.length],
      ['files[] (N entries)', /`files\[\]` \((\d+) entries\)/, manifestFiles.length],
      ['deviations[], N entries', /`deviations\[\]`, (\d+) entries/, Array.isArray(coreVmForMirror?.deviations) ? coreVmForMirror.deviations.length : -1],
    ]
    for (const [label, re, derived] of proseAnchors) {
      const hit = sectionFlat.match(re)
      if (hit === null) c28Problems.push(`the team-core prose anchor ${label} is gone from THIRD_PARTY_NOTICES.md — the count nobody can re-read is a count nobody checks`)
      else if (Number(hit[1]) !== derived) c28Problems.push(`the team-core prose prints ${label} = ${hit[1]}, but the mirror derives ${derived} — prose and table disagree`)
    }
    const totalsHit = sectionFlat.match(/\*\*Totals:\*\* (\d+) `verbatim` \+ (\d+) `已修改` \+ (\d+) `本项目新增` = \*\*(\d+) files\*\*/)
    if (totalsHit === null) c28Problems.push('the team-core "**Totals:** …" line is gone from THIRD_PARTY_NOTICES.md — the mirror has no total to re-read')
    else {
      const totals = [Number(totalsHit[1]), Number(totalsHit[2]), Number(totalsHit[3]), Number(totalsHit[4])]
      const derivedTotals = [noticesTally.verbatim, noticesTally.modified, noticesTally['project-new'], rows.length]
      for (let i = 0; i < 4; i++) {
        if (totals[i] !== derivedTotals[i]) c28Problems.push(`the Totals line prints ${totals[i]} at position ${i + 1}, the mirror derives ${derivedTotals[i]} (verbatim/modified/project-new/total) — prose drifted off the table`)
      }
    }
    // The manifest's OWN declared class counts (its `counts.*` block) against the
    // same derived tally — the third copy of the number, third chance to drift.
    if (coreVmForMirror !== null) {
      const vmCounts = coreVmForMirror.counts ?? {}
      const countPairs = [['verbatim', noticesTally.verbatim], ['modified', noticesTally.modified], ['projectNew', noticesTally['project-new']], ['total', rows.length]]
      for (const [key, derived] of countPairs) {
        if (typeof vmCounts[key] === 'number' && vmCounts[key] !== derived) {
          c28Problems.push(`VENDOR-MANIFEST counts.${key}=${vmCounts[key]} disagrees with the mirror's tally ${derived} — the manifest's own census and the notices table cannot both be right`)
        }
      }
    }
    results.push(check('c28', 'THIRD_PARTY_NOTICES team-core table mirrors VENDOR-MANIFEST origin, row for row', c28Problems.length === 0,
      c28Problems.length > 0
        ? c28Problems.join('; ')
        : `${rows.length} notices rows (P5-1..P5-${rows.at(-1)?.n}, contiguous) ↔ ${manifestFiles.length} VENDOR-MANIFEST files[] rows, both directions, origin-for-origin; vocabulary = the closed named table [${[...NOTICES_ORIGIN_TOKENS.entries()].map(([t, o]) => `${t}→${o}`).join(', ')}] (an unmapped token FAILs, never skips); prose re-read against the derived tally at 6 anchors + the Totals line + the manifest's own counts.{verbatim,modified,projectNew,total} (tally verbatim=${noticesTally.verbatim} / modified=${noticesTally.modified} / project-new=${noticesTally['project-new']}). RESIDUAL BOUNDARY, not claimed closed: c28 reads TEXT — it proves the two faces AGREE, not that either matches the frozen upstream blob (that stays the tag-side operation of scripts/vendor-manifest.mjs --upstream and the R-8 anchors)`))
  } catch (e) {
    results.push(check('c28', 'THIRD_PARTY_NOTICES team-core table mirrors VENDOR-MANIFEST origin, row for row', false,
      `the NOTICES mirror could not run: ${String(e.message ?? e)}`))
  }

  // c30 — T4-B1a F1 double-form guard (plan §4.3 / phase6.5-tasks.md T4 断言):
  // the NEW-shape template (agent.cordis.child-preset.yml) must bind EVERY
  // dsh-tool-subagent delegation row to an agentPreset — at TEMPLATE level
  // (the PRESET_ID sentinel, name derived from roster + the renderer's own
  // agentSentinelName, never restated) and at RENDERED level (render through
  // the live outlet with the explicit shape parameter, parse in the loader
  // dialect, run the exported guard). LEGACY input must not trigger the
  // guard at all (0.2.0 status quo, no regression) — and to keep that arm
  // non-vacuous, the SAME legacy rows run under 'child-preset' MUST be red
  // (they carry no agentPreset; that is exactly what the guard is for).
  // R2-F1 (LOW): the problem list is declared OUTSIDE the try so the catch
  // branch can still name WHAT the guard had already collected when a later
  // step (roster import / render / parse) threw — a throw used to swallow the
  // whole table and leave "could not run" as the only clue. Fail-closed
  // verdict and exit code are unchanged: this sharpens diagnosis only.
  const c30Problems = []
  try {
    const { DELEGATION_ENTRIES } = await import(
      pathToFileURL(join(REPO_ROOT, 'patches', 'omo-dsh', 'omo-agents', 'src', 'roster.ts')).href
    )
    const cp = await import(
      pathToFileURL(join(REPO_ROOT, 'patches', 'omo-dsh', 'omo-agents', 'src', 'concerto-preset.ts')).href
    )
    const newPath = join(REPO_ROOT, 'patches', 'omo-dsh', 'omo-agents', 'concerto', cp.CONCERTO_CHILD_PRESET_TEMPLATE_FILE)
    const newRows = await loadYamlDialect(newPath)
    // ① template level: every delegation row carries its roster-derived sentinel.
    const newGroup = newRows.find((r) => r && r.id === 'delegation')
    const newGroupRows = newGroup && Array.isArray(newGroup.config) ? newGroup.config : []
    const seatRows = newGroupRows.filter((r) => r && r.name === '@deepseek-ai/dsh-tool-subagent')
    if (seatRows.length !== DELEGATION_ENTRIES.length) {
      c30Problems.push(`new-shape delegation group has ${seatRows.length} tool-subagent rows, roster has ${DELEGATION_ENTRIES.length}`)
    }
    for (const entry of DELEGATION_ENTRIES) {
      const row = seatRows.find((r) => r && r.config && r.config.toolName === entry.id)
      if (!row) {
        c30Problems.push(`no new-shape row for roster seat ${entry.id}`)
        continue
      }
      const want = cp.agentSentinelName(entry.id, 'PRESET_ID')
      if (row.config.agentPreset !== want) {
        c30Problems.push(`row ${entry.id}: template agentPreset=${JSON.stringify(row.config.agentPreset)} (want sentinel ${want})`)
      }
      for (const banned of ['persona', 'toolFilter', 'backgroundMode']) {
        if (row.config[banned] !== undefined) c30Problems.push(`row ${entry.id}: template carries banned new-shape key ${banned}`)
      }
    }
    // ② rendered level: the live outlet, explicit shape, loader-dialect parse.
    const renderedText = cp.renderConcertoComposition(
      join(REPO_ROOT, 'patches', 'omo-dsh', 'omo-agents', 'concerto'),
      undefined,
      {},
      { shape: 'child-preset' }, // c30 is the NEW-shape census — explicit, never probed (T4-B1b)
    )
    const tmp = mkdtempSync(join(tmpdir(), 'omo-c30-'))
    let renderedRows
    try {
      writeFileSync(join(tmp, 'agent.cordis.yml'), renderedText, 'utf8')
      renderedRows = await loadYamlDialect(join(tmp, 'agent.cordis.yml'))
    } finally {
      rmSync(tmp, { recursive: true, force: true })
    }
    c30Problems.push(...newShapeAgentPresetProblems(renderedRows, 'child-preset'))
    for (const row of flatten(renderedRows)) {
      if (!row || row.name !== '@deepseek-ai/dsh-tool-subagent') continue
      const entry = DELEGATION_ENTRIES.find((e) => e.id === (row.config && row.config.toolName))
      if (entry && row.config.agentPreset !== entry.presetId) {
        c30Problems.push(`rendered row ${entry.id}: agentPreset=${JSON.stringify(row.config.agentPreset)} (want roster presetId ${entry.presetId})`)
      }
    }
    // ③ EXPLICIT LEGACY NEGATIVE (CL-06): legacy-shaped input (the shipped archive,
    // trio-bearing, no agentPreset) must NOT trigger the guard when the label says
    // 'legacy' — and the same rows under 'child-preset' MUST (anti-vacuous shape
    // gate). The label is what is being tested, so it is never left to a default.
    // T12b-B1c: the shipped archive is the legacy-bytes carrier now that the legacy
    // template file is deleted.
    const legacyPath2 = AGENT_YML
    const legacyRowsForGuard = await loadYamlDialect(legacyPath2)
    if (newShapeAgentPresetProblems(legacyRowsForGuard, 'legacy').length !== 0) {
      c30Problems.push('the guard fired under the explicit LEGACY label — the historical-negative fixture must stay shape-sanctioned (the live shape is child-preset)')
    }
    const legacyRedUnderNewShape = newShapeAgentPresetProblems(legacyRowsForGuard, 'child-preset').length
    if (legacyRedUnderNewShape === 0) {
      c30Problems.push('legacy rows ran green under child-preset shape — the shape gate is vacuous (legacy rows carry NO agentPreset; this must be RED)')
    }
    results.push(check('c30', 'every NEW-shape dsh-tool-subagent row carries agentPreset; legacy input never triggers the F1 guard',
      c30Problems.length === 0,
      c30Problems.length > 0
        ? c30Problems.join('; ')
        : `${seatRows.length} template rows bind roster-derived PRESET_ID sentinels; rendered face re-checked through the live outlet (shape 'child-preset'); legacy input green-by-shape, red-if-relabeled (${legacyRedUnderNewShape} problems named)`))
  } catch (e) {
    // R2-F1: keep the original "could not run" prefix + the thrown error, then
    // append whatever the guard had already collected, so a throw mid-block
    // still names the offending row instead of hiding it.
    const collected = c30Problems.length > 0
      ? ` — problems collected before the throw (${c30Problems.length}): ${c30Problems.join('; ')}`
      : ''
    results.push(check('c30', 'every NEW-shape dsh-tool-subagent row carries agentPreset; legacy input never triggers the F1 guard', false,
      `the child-preset F1 guard could not run: ${String(e.message ?? e)}${collected}`))
  }

  // c31 — T5-B2 NEW-shape visible-tool-face family (plan §4.3 F1 加固; the
  // c10 replacement for the child-preset form, mainline ruling T5-B2 §2: the
  // c10 records above stay LEGACY-byte-unchanged until T12b, both forms are
  // accepted). Input = the COMPOSITION TREE (`buildChildPresetDefinitions()`),
  // the atlas delegation rows, `restrictionFor()` and the REGISTERED Host-global
  // fixed list — never the row's own toolFilter self-description. Emitted only
  // under OMO_RUNTIME_SHAPE=child-preset (zero new records on the legacy face,
  // 39/39 stays byte-behaviour identical). 零真实 boot: the Host-global names are
  // a registered fixed list here; the runtime authority is the T5-B3 boot dump.
  if (RUNTIME_SHAPE === 'child-preset') {
    const c31 = (id, pass, detail) => results.push(check(id, C31_NAMES.get(id), pass, detail))
    try {
      const roster = await import(
        pathToFileURL(join(REPO_ROOT, 'patches', 'omo-dsh', 'omo-agents', 'src', 'roster.ts')).href
      )
      const childPresets = await import(
        pathToFileURL(join(REPO_ROOT, 'patches', 'omo-dsh', 'omo-agents', 'src', 'child-presets.ts')).href
      )
      const defs = childPresets.buildChildPresetDefinitions({})
      // Seats carry their OWN restriction metadata (roster is the single source).
      const seats = roster.DELEGATION_ENTRIES.map((entry) => ({
        ...entry,
        restriction: roster.restrictionFor(entry) ?? null,
      }))
      const tables = {
        classTable: childPresets.CLASS_TOOL_FS_CONFIG,
        rc2Deny: roster.RC2_DENY_TOOL_NAMES,
        delegationNames: roster.DELEGATION_TOOL_NAMES,
      }
      const faces = new Map(seats.map((seat) => [seat.id, deriveVisibleToolFace(
        defs.find((d) => d.id === seat.presetId), seat.restriction)]))

      // c31.1 — composition-tree structure + template/rendered delegation rows.
      const compProblems = newShapeCompositionProblems(defs, seats)
      const newTemplatePath = join(REPO_ROOT, 'patches', 'omo-dsh', 'omo-agents', 'concerto',
        (await import(pathToFileURL(join(REPO_ROOT, 'patches', 'omo-dsh', 'omo-agents', 'src', 'concerto-preset.ts')).href)).CONCERTO_CHILD_PRESET_TEMPLATE_FILE)
      compProblems.push(...newShapeAgentPresetProblems(await loadYamlDialect(newTemplatePath), 'child-preset'))
      const declaredIds = defs.map((d) => d.id)
      const unresolvedTargets = roster.DELEGATION_ENTRIES
        .map((e) => e.presetId)
        .filter((id) => !declaredIds.includes(id))
      if (defs.length !== roster.DELEGATION_ENTRIES.length) {
        compProblems.push(`${defs.length} child definition(s) built, roster declares ${roster.DELEGATION_ENTRIES.length} delegation seats`)
      }
      if (unresolvedTargets.length > 0) compProblems.push(`delegation target(s) not declared: ${unresolvedTargets.join(', ')}`)
      c31('c31.1', compProblems.length === 0 && defs.length === roster.DELEGATION_ENTRIES.length,
        compProblems.length > 0
          ? compProblems.join('; ')
          : `${defs.length} definitions from buildChildPresetDefinitions() (${declaredIds.join(', ')}); every seat mounts its own persona + tool-fs shadow; delegation rows only on the orchestrator; every agentPreset target declared`)

      const classProblems = (cls) => childSeatFaceProblems(defs, seats.filter((s) => s.class === cls), tables)
      const shapeText = (cls) => {
        const list = seats.filter((s) => s.class === cls)
        return list.map((s) => `${s.id}[${faces.get(s.id).visible.join(', ')}]`).join(' ')
      }

      // c31.2 / c31.3 — read-only / worker derived visible faces.
      for (const [id, cls] of [['c31.2', 'read-only'], ['c31.3', 'worker']]) {
        const list = seats.filter((s) => s.class === cls)
        const p = classProblems(cls)
        const controlNames = ROW_TOOL_FACE.get('@deepseek-ai/dsh-tool-subagent-control')({})
        const survivingGlobals = [...new Set(list.flatMap((s) => faces.get(s.id).globalsInScope))]
        const controlPlane = survivingGlobals.filter((n) => controlNames.includes(n))
        c31(id, list.length > 0 && p.length === 0,
          p.length > 0 ? p.join('; ')
            : `${list.length} seats; no ${roster.DELEGATION_TOOL_NAMES.length} delegation name survives deny ${JSON.stringify(list[0].deny ?? list[0].restriction)} over scoped ∪ surviving host globals [${survivingGlobals.join(', ')}]; `
              + `control-plane survivors [${controlPlane.join(', ')}] are SANCTIONED by plan §4.3 控制/列席工具 (legacy parity, registered not tightened); ${shapeText(cls)}`)
      }

      // c31.4 — the orchestrator keeps all ten delegation tools, unrestricted.
      const atlasSeats = seats.filter((s) => s.class === 'orchestrator')
      const atlasProblems = classProblems('orchestrator')
      c31('c31.4', atlasSeats.length > 0 && atlasProblems.length === 0,
        atlasProblems.length > 0 ? atlasProblems.join('; ')
          : `${shapeText('orchestrator')} carries all ${roster.DELEGATION_TOOL_NAMES.length} delegation tools (composition tree rows, no restriction layer)`
            + `; surviving host globals [${faces.get(atlasSeats[0].id).globalsInScope.join(', ')}] (same-package rows shadow the rest)`)

      // c31.5 — the allowlist closes the whole face, global leak included.
      const lookerSeats = seats.filter((s) => s.class === 'allowlist')
      const lookerProblems = classProblems('allowlist')
      const lookerLeak = HOST_GLOBAL_TOOL_NAMES.filter((n) => lookerSeats.some((s) => faces.get(s.id).visible.includes(n)))
      c31('c31.5', lookerSeats.length > 0 && lookerProblems.length === 0 && lookerLeak.length === 0,
        lookerProblems.length > 0 ? lookerProblems.join('; ')
          : lookerLeak.length > 0 ? `host-global tool(s) survived the allow closure: ${lookerLeak.join(', ')}`
            : `${lookerSeats.map((s) => `${s.id} visible = [${faces.get(s.id).visible.join(', ')}] == allowTools ${JSON.stringify(s.allowTools)}`
              + `; NO host-global name survives (${HOST_GLOBAL_TOOL_NAMES.join(', ')} all absent, working_directory included)`).join('; ')}`)

      // c31.6 — non-vacuity: BOTH extra layers must actually MOVE a set, and
      // where one of them is redundant the gate SAYS so instead of pretending.
      const vacuity = []
      const atlas = seats.find((s) => s.class === 'orchestrator')
      let globalOnlyNames = []
      if (atlas && defs.some((d) => d.id === atlas.presetId)) {
        const scopedOnly = collectScopedToolNames(defs.find((d) => d.id === atlas.presetId).plugins, 'atlas (host globals withheld)')
        globalOnlyNames = faces.get(atlas.id).visible.filter((n) => !scopedOnly.names.has(n))
        if (globalOnlyNames.length === 0) {
          vacuity.push(`the Host-global layer is vacuous on ${atlas.id} — withholding it changes nothing, so the fixed list is not an input`)
        }
      } else {
        vacuity.push('no orchestrator seat to test the Host-global layer against')
      }
      // The allowlist is where the restriction layer is the ONLY closure: the
      // plan's own DoD wording (global `working_directory` must not appear) can
      // only fail here, so withholding `allow` must resurrect a banned name.
      const looker = seats.find((s) => s.class === 'allowlist')
      let lookerResurrected = []
      if (looker && defs.some((d) => d.id === looker.presetId)) {
        const closed = new Set(faces.get(looker.id).visible)
        const open = deriveVisibleToolFace(defs.find((d) => d.id === looker.presetId), null)
        const banned = [
          ...Object.entries(FS_KNOB_TO_TOOL).filter(([knob]) => childPresets.CLASS_TOOL_FS_CONFIG.allowlist[knob] === false).map(([, n]) => n),
          ...roster.DELEGATION_TOOL_NAMES,
          ...HOST_GLOBAL_TOOL_NAMES.filter((n) => !(looker.allowTools ?? []).includes(n)),
        ]
        lookerResurrected = open.visible.filter((n) => !closed.has(n) && banned.includes(n))
        if (lookerResurrected.length === 0) {
          vacuity.push(`withholding the allow closure on ${looker.id} resurrects no banned name — the restriction layer is not what closes the Host-global leak`)
        }
      } else {
        vacuity.push('no allowlist seat to test the restriction closure against')
      }
      // DEFENCE IN DEPTH, registered not hidden (plan §4.3 rc.2 "第二道防线"):
      // on read-only/worker every denied name is ALREADY absent — `apply_patch`
      // because the child mounts its own tool-fs row with applyPatch:false (the
      // same-package shadow), the seat names because no delegation row is mounted.
      const defenceInDepth = []
      for (const s of seats.filter((x) => x.class === 'read-only' || x.class === 'worker')) {
        const face = faces.get(s.id)
        const visibleWith = new Set(face.visible)
        const open = deriveVisibleToolFace(defs.find((d) => d.id === s.presetId), null)
        const resurrected = open.visible.filter((n) => !visibleWith.has(n))
        defenceInDepth.push(`${s.id}: deny of [${(s.restriction?.deny ?? []).filter((n) => resurrected.includes(n)).join(', ') || '—'}] bites; `
          + `[${(s.restriction?.deny ?? []).filter((n) => !resurrected.includes(n)).join(', ')}] is defence in depth (already absent by shadow/composition)`)
      }
      c31('c31.6', vacuity.length === 0,
        vacuity.length > 0 ? vacuity.join('; ')
          : `host globals are a live input (${atlas.id} gains ${globalOnlyNames.join(', ')} beyond its own rows); `
            + `the allow closure is a live input (withholding it on ${looker.id} resurrects ${lookerResurrected.join(', ')}); `
            + defenceInDepth.join('; '))
    } catch (e) {
      const reason = `could not evaluate the new-shape visible-tool-face assertions: ${String(e.message ?? e)}`
      for (const [id] of C31_ASSERTIONS) results.push(check(id, C31_NAMES.get(id), false, reason))
    }
  }

  // c32 — R2-F-01 (T5-B3): the ledger-vs-INDEPENDENT-list anti-self-reference
  // pin. Derivation input = the SAME rows c31 consumes (legacy conductor rows
  // + the child-preset composition tree); expectation = INDEPENDENT_MODEL_FACING
  // _NAMES, a hand-maintained copy of roster-toolfilter-mechanism.test.ts's
  // CONCERTO_TOOLS that does NOT read ROW_TOOL_FACE. A ledger mis-map drops a
  // name from `derived` while the independent list still demands it → RED.
  if (RUNTIME_SHAPE === 'child-preset') {
    const c32 = (pass, detail) => results.push(check('c32', 'ROW_TOOL_FACE ledger re-pinned against the INDEPENDENT name roster (R2-F-01 anti-self-reference)', pass, detail))
    try {
      const roster = await import(
        pathToFileURL(join(REPO_ROOT, 'patches', 'omo-dsh', 'omo-agents', 'src', 'roster.ts')).href
      )
      const childPresets = await import(
        pathToFileURL(join(REPO_ROOT, 'patches', 'omo-dsh', 'omo-agents', 'src', 'child-presets.ts')).href
      )
      const legacyRows = await loadYamlDialect(join(REPO_ROOT, 'patches', 'omo-dsh', 'omo-agents', 'concerto', 'agent.cordis.child-preset.yml')) // conductor+delegation live template (single form)
      const derived = collectScopedToolNames(
        [...(Array.isArray(legacyRows) ? legacyRows : []), ...childPresets.buildChildPresetDefinitions({}).flatMap((d) => d.plugins)],
        'c32 ledger face',
      )
      const missing = INDEPENDENT_MODEL_FACING_NAMES.filter((n) => !derived.names.has(n))
      const extras = [...derived.names].filter((n) => !INDEPENDENT_MODEL_FACING_NAMES.includes(n)
        && !roster.DELEGATION_TOOL_NAMES.includes(n)
        && !HOST_GLOBAL_TOOL_NAMES.includes(n)
        && !SANCTIONED_LEDGER_EXTRAS.includes(n))
      const problems = [
        ...missing.map((n) => `independent roster name ${JSON.stringify(n)} is NOT derivable from ROW_TOOL_FACE over the conductor+child rows — a ledger value was renamed or dropped`),
        ...extras.map((n) => `ledger derives ${JSON.stringify(n)}, outside the independent roster and outside SANCTIONED_LEDGER_EXTRAS — register it in both lists or revert the ledger`),
        ...derived.problems,
      ]
      c32(problems.length === 0, problems.length > 0 ? problems.join('; ')
        : `${INDEPENDENT_MODEL_FACING_NAMES.length} independent names all derivable from the ledger over conductor+child rows; extras beyond the snapshot are exactly the sanctioned [${SANCTIONED_LEDGER_EXTRAS.join(', ')}] plus boundary names pinned by c31`)
    } catch (e) {
      c32(false, `could not run the independent-ledger pin: ${String(e.message ?? e)}`)
    }
  }

  // Report.
  // R2-F-02 (T5-B2 review; pinned T5-B3): RECORD-COUNT + NAME CENSUS. Every
  // assertion above emits its record, but nothing counted them — deleting a
  // `results.push` (measured: dropping the c31.6 emit) shrank the tally and the
  // gate printed n/n PASS anyway. The census is the count钉.
  // T12b-B1d single-form re-pin: 44 = the pre-T12b 49 minus the five RETIRED
  // legacy-trio legs of c10 (c10.3/c10.4/c10.5/c10.6/c10.8, DP-1 (b) — their
  // faces live on in c30 + c31.1…c31.6 + c32, and c41/c41.1 stay as the
  // child-only installer legs of rulings 2 / D-P65T11-B1-01). The retired ids
  // are named at the census: if any re-emits, this FAILs HERE — the deletion
  // was intentional and a half-revert cannot hide green.
  // A missing record fails here BEFORE the report, exit 1, by name.
  {
    const census = []
    const expectedTotal = 44
    if (results.length !== expectedTotal) {
      census.push(`emitted ${results.length} record(s), census pins ${expectedTotal} for the single child-preset form — a results.push was deleted or duplicated`)
    }
    const idCounts = new Map()
    for (const r of results) idCounts.set(r.id, (idCounts.get(r.id) ?? 0) + 1)
    for (const [id, n] of idCounts) if (n !== 1) census.push(`record id ${id} emitted ${n}× (must be exactly once)`)
    for (const id of C10_RETIRED_IDS) {
      if (idCounts.has(id)) census.push(`${id} RE-T10-RETIRED — the id was retired at T12b with the legacy trio (see the c10 block); it re-emitted — this census names the deletion so a half-revert is LOUD, not silently green`)
    }
    for (const [id] of C31_ASSERTIONS) {
      if ((idCounts.get(id) ?? 0) !== 1) census.push(`${id} ${idCounts.has(id) ? `emitted ${idCounts.get(id)}×` : 'MISSING'} — the c31 family census names c31.1…c31.6, each exactly once`)
    }
    if (census.length > 0) {
      console.error(`verify-concerto-static: CENSUS FAIL — ${census.join('; ')}`)
      process.exit(1)
    }
  }
  const json = process.argv.includes('--json')
  if (json) {
    console.log(JSON.stringify(results, null, 2))
  } else {
    for (const r of results) {
      console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.id} — ${r.name}${r.detail ? `: ${r.detail}` : ''}`)
    }
    const failed = results.filter((r) => !r.pass).length
    console.log(`verify-concerto-static: ${results.length - failed}/${results.length} PASS${failed > 0 ? ` — ${failed} FAIL` : ''}`)
  }
  process.exit(results.some((r) => !r.pass) ? 1 : 0)
}

// T4-B1a: import-safe self-run guard. The gate RUNS when invoked as a
// script (`node scripts/verify-concerto-static.mjs` — the CI gate-6 face,
// byte-unchanged behaviour); importing the module for its exported F1 guard
// (tests/omo-agents/concerto-preset.test.ts) must NOT run it and must not
// call process.exit from an importer's turn. Identity is argv[1] realpath vs
// this module's own URL — the exact comparison, not a basename guess.
const invokedDirectly = (() => {
  const entry = process.argv[1]
  if (typeof entry !== 'string' || entry.length === 0) return false
  try {
    return realpathSync(entry) === fileURLToPath(import.meta.url)
  } catch {
    return false
  }
})()
if (invokedDirectly) await run()
