// P4-T12 — the keyword-detector listener (manifest H-33, Phase 3 S-06;
// coverage row docs/plans/phase4-dev/phase4-commands.md §1.2 H-33).
//
// SEED PROVENANCE. The 7 upstream test files at packages/omo-opencode/src/hooks/
// keyword-detector/ @ v4.19.4 (commit b072d279110bdda2c6ac2525d0d24dc54d16148a)
// are the seeds; this suite is a **语义移植（非逐字复制）** of their 89 cases,
// regrouped by the decision surface rather than copied case-for-case:
//
//   index.test.ts (47)                    → ①③ pattern anchors · ② shell/slash
//                                            · ④ default config · ⑤ idempotency
//   hyperplan.test.ts (14)                → ① #4215 lookbehind + banner anchors
//   hyperplan-ultrawork.test.ts (10)      → ① strict adjacency · ⑤ combo suppression
//   ultrawork-edge-trigger.test.ts (4)    → ⑤ message-level idempotency
//   ultrawork-source-routing.test.ts (1) → ③ isPlannerAgent / isNonOmoAgent
//   hook-ralph-loop.test.ts (11)          → SKIP (no ralph feature on DSH; its
//                                            defensive assertion is covered by ⑤'s
//                                            two independent gates — see
//                                            ../keyword-detector.ts S-9)
//   ultrawork-runtime-variant.test.ts (2) → SKIP (model-variant routing collapsed
//                                            to one roster-aware body — S-2)
//
// Dropped by narrowing, not by oversight: upstream's toast assertions (no DSH
// equivalent, S-8) and its default-mode assertions (not in this task's config
// surface, S-6).
//
// WHAT THIS SUITE IS FOR. The hook's whole job is a chain of DISCRIMINATIONS:
// which text counts as a human asking for a mode, and which keyword arms which
// one. Every one of those is a place where a plausible-looking simplification
// silently changes behaviour (strip the code fence and the user writing about
// `ulw` gets the 30 KB directive; drop a gate and the system arms the mode off
// its own reminder). So the suite is organised as: recognition → the six input
// gates → the config rules → the message-level idempotency guard → the batch
// and identity faces → the injection surface.
//
// IDEMPOTENCY IS **ONE** GATE NOW. The suite used to assert two (message-level
// + a session-level one-shot, S-6). PR #10's review falsified the second one's
// premise — `inbox.claim` splices the batch out destructively, so one user
// message is visible in exactly one pre-step (dsh-agent-loop/lib/index.js:104-111)
// — and the gate was deleted to match upstream, which has no session gate on
// the keyword path at all. Test ⑤ now asserts the **upstream-parity re-arm**
// instead: a second `ulw` in the same session injects again.
//
// WHY THE EXPECTATIONS ARE HARD-CODED, in the same spirit as manifest.test.ts:
// a test that re-derives its expectation from the module under test agrees
// with ANY drift in it. The regex sources below are the upstream ones, and
// tests ① deliberately re-assert them as LITERALS so a "simplification"
// (dropping the `(?<![\w.])` lookbehind, say) is a red test rather than a
// silent behaviour change. See tests ① and ② for the verbatim anchors.
//
// THE VENDOR BODY IS NOT FAKE-FILLED. The injected text is the P4-T4 vendored
// `ultrawork/SKILL.md` / `hyperplan/SKILL.md` body, read from disk at apply
// time. These tests read the SAME real files (tests ⑦) and assert that the
// anchor sentences and the `momus`/`metis` reviewer literals really are in
// there — so "the injection carries the vendored instruction" is a checked
// fact, not a comment.
//
// The `.ts` extension in the import paths is load-bearing (Node 24
// type-stripping does no specifier resolution; see index.ts's header).
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
// S-12：命令扩展消息由 omo-commands 的**真实渲染器**产出，不在本测试里手抄外框。
// 走的就是 handler 自己那两行（`createFrame()` → `formatCommandTemplate`），
// 所以测试与实机发到会话里的那条消息是同一条构造路径。
const renderPort = await import('../../patches/omo-dsh/omo-commands/src/templates/render.ts')
const ulwCommand = await import('../../patches/omo-dsh/omo-commands/src/commands/ulw-execute.ts')
// 模板常量本身在 templates/ 下；commands/ulw-execute.ts 只是 import 它（不 re-export），
// 所以取模板要从模板模块取，与 handler 内部引用的是同一个对象。
const ulwTemplate = await import('../../patches/omo-dsh/omo-commands/src/templates/ulw-execute.ts')
const hyperplanTemplate = await import('../../patches/omo-dsh/omo-commands/src/templates/hyperplan.ts')
const hyperplanCommand = await import('../../patches/omo-dsh/omo-commands/src/commands/hyperplan.ts')

/** 走 handler 自己那两行：`renderCommandTemplate` + `formatCommandTemplate`。 */
function buildFollowup(
  name: string,
  description: string,
  template: string,
  args: string,
): string {
  return renderPort.formatCommandTemplate({
    name,
    description,
    scope: 'builtin',
    arguments: args,
    template,
    content: renderPort.renderCommandTemplate(template, { arguments: args, sessionId: 'agent-proof' }),
  })
}
const renderUlwExecuteFollowup = (args: string): string => buildFollowup(
  'ulw-execute', ulwCommand.ULW_EXECUTE_DESCRIPTION, ulwTemplate.ULW_EXECUTE_COMMAND_TEMPLATE, args)
const renderHyperplanFollowup = (args: string): string => buildFollowup(
  'hyperplan', hyperplanCommand.HYPERPLAN_DESCRIPTION, hyperplanTemplate.HYPERPLAN_COMMAND_TEMPLATE, args)

// ⚠️ Test ① asserts these patterns' `.source` against UPSTREAM LITERALS, so the
// import must be the module's OWN constants — never a re-declared copy in this
// file (a local copy would assert nothing about the code under test).
import {
  CODE_BLOCK_PATTERN,
  COMBO_BANNER_LINE,
  COMBO_BANNER_PREFIX,
  HYPERPLAN_BANNER_LINE,
  HYPERPLAN_PATTERN,
  HYPERPLAN_ULTRAWORK_PATTERN,
  INLINE_CODE_PATTERN,
  OMO_ROSTER_AGENT_IDS,
  SLASH_COMMAND_LEAD_PATTERN,
  SUBAGENT_ALLOWED_TYPES,
  SYSTEM_DIRECTIVE_PREFIX,
  TEAM_KEYWORD_INJECTION_KIND,
  TEAM_PATTERN,
  ULTRAWORK_BANNER_LINE,
  ULTRAWORK_PATTERN,
  UNMAPPED_REVIEWER_LITERALS,
  type KeywordType,
} from '../../patches/omo-dsh/omo-hooks/src/hooks/keyword-detector/constants.ts'
import {
  KEYWORD_DETECTORS,
  ROSTER_TAIL_NOTE,
  WIRED_KEYWORD_TYPES,
  TEAM_CARRIER_NOTE,
  ULTRAWORK_CARRIER_NOTE,
  ULTRAWORK_TEAM_CARRIER_NOTE,
  buildHyperplanMessage,
  buildHyperplanUltraworkMessage,
  buildUltraworkMessage,
  describeInstructionTexts,
  keywordActivationCopy,
  loadInstructionTexts,
  needsRosterNote,
  stripFrontmatter,
} from '../../patches/omo-dsh/omo-hooks/src/hooks/keyword-detector/messages.ts'
import {
  DEFAULT_KEYWORD_DETECTOR_CONFIG,
  detectKeywordsWithMessages,
  effectiveDisabledTypes,
  filterAlreadyInjectedKeywords,
  looksLikeSlashCommand,
  removeCodeBlocks,
  resolveConfig,
  suppressComboStandalones,
} from '../../patches/omo-dsh/omo-hooks/src/hooks/keyword-detector/detector.ts'
import {
  hasForeignOmoSelfName,
  isBackgroundSession,
  isForeignAgentSession,
  isNonOmoAgent,
  isPlannerAgent,
  isSeatIdentityUndecidable,
  isSubagentIdentityUndecidable,
  isSubagentSession,
  isUserAuthoredMessage,
  readCurrentUserTextsDetail,
  readRosterSeatIdentity,
  resolveRosterSeatByIdentity,
  ROSTER_CHILD_PRESET_IDS,
  readSessionOrigin,
  isSystemDirective,
  readSessionDescriptor,
  removeSystemReminders,
  resolveRosterSeat,
  type SessionDescriptor,
} from '../../patches/omo-dsh/omo-hooks/src/hooks/keyword-detector/filters.ts'
import type { ChildIdentityVerdict, PresetProjectionsLike } from '../../patches/omo-dsh/omo-hooks/src/child-identity.ts'
import {
  KEYWORD_DETECTOR_ID,
  KEYWORD_DETECTOR_PLUGIN,
  INJECTION_SEPARATOR,
  buildInjectionMessage,
  buildTeamInjectionMessage,
  createKeywordDetectorListener,
  decideKeywordInjection,
  formatKeywordDetectorDegradedLine,
  formatKeywordDetectorLine,
  readConfigOverride,
  sanitizeDiagnosticLabel,
  type InjectedUserMessage,
  type KeywordStepFacts,
} from '../../patches/omo-dsh/omo-hooks/src/hooks/keyword-detector.ts'
import { HOOK_MANIFEST } from '../../patches/omo-dsh/omo-hooks/src/manifest.ts'
import { ROSTER } from '../../patches/omo-dsh/omo-agents/src/roster.ts'
import { NOTEPAD_DIR_SEGMENTS } from '../../patches/omo-dsh/omo-hooks/src/hooks/ulw-execute/constants.ts'

// ── the vendored bodies (the real files, not fixtures) ──────────────────────

const ULTRAWORK_VENDOR_PATH = new URL(
  '../../patches/omo-dsh/vendor/shared-skills/skills/ultrawork/SKILL.md',
  import.meta.url,
)
const HYPERPLAN_VENDOR_PATH = new URL(
  '../../patches/omo-dsh/vendor/shared-skills/skills/hyperplan/SKILL.md',
  import.meta.url,
)
/** P5-T12：team 槽的 vendored 正文（prompts-team 包，逐字 = v4.19.4 blob）。 */
const TEAM_VENDOR_PATH = new URL(
  '../../patches/omo-dsh/vendor/prompts-team/prompts/mode/team.md',
  import.meta.url,
)
const ultraworkVendor = readFileSync(ULTRAWORK_VENDOR_PATH, 'utf8')
/**
 * The messages module's own source, read to assert the falsifier clause in its
 * doc comment. Reading a source file from a test is unusual, but it is the only
 * hermetic way to check a comment — shelling out to `man` would make this suite
 * depend on a host toolchain, and the suite is otherwise pure.
 */
const MESSAGES_SOURCE = readFileSync(
  new URL('../../patches/omo-dsh/omo-hooks/src/hooks/keyword-detector/messages.ts', import.meta.url),
  'utf8',
)
const hyperplanVendor = readFileSync(HYPERPLAN_VENDOR_PATH, 'utf8')
const teamVendor = readFileSync(TEAM_VENDOR_PATH, 'utf8')

/** The real loader result — the bodies these tests inject are the vendor ones. */
const loaded = loadInstructionTexts()
if (!loaded.ok) throw new Error(`vendored instruction texts unavailable: ${JSON.stringify(loaded.failures)}`)
const TEXTS = loaded.texts
// F1 (ARB-4 C2) 单形：buildXxxMessage 恒过 activation 表（无 verdict 可等），
// 所以注入面的锚点 = `keywordActivationCopy(vendor)`；盘上 vendor 仍是原文
// （TEXTS.*），两把尺各自钉——表若空转，anchor 与 TEXTS 相等即红。
const COPY = {
  ultrawork: keywordActivationCopy(TEXTS.ultrawork),
  hyperplan: keywordActivationCopy(TEXTS.hyperplan),
  team: keywordActivationCopy(TEXTS.team),
}

// ── fixtures ────────────────────────────────────────────────────────────────

/** A user-authored DSH message (the `source.kind === 'user'` shape). */
function userMessage(text: string): unknown {
  return { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text }] }
}

/** A pre-step payload carrying ONE user message. */
function payloadWith(text: string): unknown {
  return { messages: [userMessage(text)] }
}

/** A pre-step payload carrying a BATCH of user messages (claim-batch shape). */
function payloadWithBatch(...texts: readonly string[]): { messages: unknown[] } {
  return { messages: texts.map((text) => userMessage(text)) }
}

const NO_DESCRIPTOR: SessionDescriptor = { found: false, mode: undefined, persona: undefined, label: undefined }

/**
 * A delegated child session descriptor (persona = the seat's real self-name).
 *
 * ⚠️ `mode` 的取值就是 S-13 的判据面，单测必须**显式**给：
 *   * `'continuable'` —— descriptor 在 setup 期落盘且**带 persona**，所以 ④/⑤ 可
 *     判定、⑥a 整跳（主部署里 concerto 委派的真实形态）。
 *   * `'one-shot'` —— descriptor **不带 persona**（宿主按格式就不落），身份不可
 *     判定 → 整跳。
 *   * `undefined` —— 残余形态（descriptor 有、mode 不可识别），只有它能走到 ⑥b
 *     的类型过滤；那道过滤今天按**防御层**保留（S-13 ④）。
 */
function childDescriptor(
  seat: string | undefined,
  mode: 'continuable' | 'one-shot' | undefined,
): SessionDescriptor {
  return {
    found: true,
    mode,
    persona: seat === undefined ? undefined : `You are **omo-${seat}**, a teammate.`,
    label: `${seat ?? 'child'}-1`,
  }
}

/** A child session object whose `header.origin` says 'subagent' (S-13 ①). */
function subagentSession(events: readonly unknown[]): object {
  return { header: { origin: 'subagent' }, ownEvents: () => [...events] }
}

/** The facts for a main-session turn whose user text is `text`. */
function mainFacts(text: string, overrides: Partial<KeywordStepFacts> = {}): KeywordStepFacts {
  return {
    hasInject: true,
    texts: TEXTS,
    promptTexts: [text],
    sessionOrigin: undefined,
    descriptor: NO_DESCRIPTOR,
    config: resolveConfig(),
    // P5-T16（评审 MAJOR-4）：team 槽的**在场闸**。默认 = 载体在场（team
    // 工具面注册成功），与生产面的常态一致；载体缺席的腿单独覆写
    // （`teamSurfacePresent: false`）。
    teamSurfacePresent: true,
    ...overrides,
  }
}

/** The facts for a main-session batch whose user texts are `texts`. */
function batchFacts(texts: readonly string[], overrides: Partial<KeywordStepFacts> = {}): KeywordStepFacts {
  return mainFacts('', { promptTexts: [...texts], ...overrides })
}

/**
 * Runs the pure decision. The second argument is a **partial override of the
 * facts** (the production function takes one argument — see the single-source
 * note on {@link decideKeywordInjection}), so a case can vary just the config or
 * just the descriptor without rebuilding the whole facts object.
 */
function decide(facts: KeywordStepFacts, override: Partial<KeywordStepFacts> = {}) {
  return decideKeywordInjection({ ...facts, ...override })
}

// ═══════════ ① 逐字锚点：模式与 banner ═══════════════════════════════════════

describe('P4-T12 ① the patterns and banner lines are the upstream literals', () => {
  // These are asserted as literal sources, not as behaviour, so that a
  // well-meaning edit to a regex is a RED test. Upstream citations:
  // constants.ts:1-2/14-15/36, detector.ts:18, hyperplan/default.ts:20,
  // team/default.ts:10, shared/system-directive.ts:5/11.
  it('every shell/keyword pattern has the upstream source verbatim', () => {
    expect(CODE_BLOCK_PATTERN.source).toBe('```[\\s\\S]*?```')
    expect(CODE_BLOCK_PATTERN.flags).toBe('g')
    expect(INLINE_CODE_PATTERN.source).toBe('`[^`]+`')
    expect(INLINE_CODE_PATTERN.flags).toBe('g')
    expect(SLASH_COMMAND_LEAD_PATTERN.source).toBe('^\\s*\\/[a-zA-Z][\\w-]*(?:\\s|$)')
    expect(ULTRAWORK_PATTERN.source).toBe('\\b(ultrawork|ulw)\\b')
    expect(ULTRAWORK_PATTERN.flags).toBe('i')
    expect(HYPERPLAN_PATTERN.source).toBe('\\bhyperplan\\b|(?<![\\w.])hpp\\b')
    expect(HYPERPLAN_PATTERN.flags).toBe('i')
    expect(HYPERPLAN_ULTRAWORK_PATTERN.source)
      .toBe('\\b(?:hpp|hyperplan)\\s+(?:ulw|ultrawork)\\b|\\b(?:ulw|ultrawork)\\s+(?:hpp|hyperplan)\\b')
    expect(TEAM_PATTERN.source).toBe('\\bteam[\\s_-]?mode\\b')
    expect(SYSTEM_DIRECTIVE_PREFIX).toBe('[SYSTEM DIRECTIVE: OH-MY-OPENCODE')
  })

  it('the #4215 lookbehind survives: `.hpp` is NOT hyperplan, `hpp` IS', () => {
    // Upstream issue #4215 verbatim: `\b` alone would match the `.hpp` file
    // extension because a dot is a non-word character.
    const text = (body: string) => removeCodeBlocks(body)
    expect(HYPERPLAN_PATTERN.test(text('src/buffer.hpp'))).toBe(false)
    expect(HYPERPLAN_PATTERN.test(text('include/vector.hpp'))).toBe(false)
    expect(HYPERPLAN_PATTERN.test(text('run hpp please'))).toBe(true)
    expect(HYPERPLAN_PATTERN.test(text('switch to hyperplan'))).toBe(true)
    // The lookbehind is a NEGATIVE one on `[\w.]`, so a dotted bare token is
    // excluded but a following dot is fine.
    expect(HYPERPLAN_PATTERN.test(text('hpp.'))).toBe(true)
  })

  it('the combo is STRICT ADJACENCY, in both word orders', () => {
    // Upstream: "hyperplan ulw" / "hpp ultrawork" / "ulw hpp" / "ultrawork
    // hyperplan" — and nothing with anything in between.
    for (const text of ['hyperplan ulw', 'hpp ultrawork', 'ulw hpp', 'ultrawork hyperplan', 'HYPERPLAN ULW']) {
      expect(HYPERPLAN_ULTRAWORK_PATTERN.test(text), text).toBe(true)
    }
    for (const text of [
      'hyperplan, then ulw',
      'hyperplan and also ulw',
      'hyperplan please run ulw',
      'hyperplanulw',
      'hyperplan.ulw',
      'hpp,ulw',
    ]) {
      expect(HYPERPLAN_ULTRAWORK_PATTERN.test(text), text).toBe(false)
    }
    // One upstream quirk worth pinning, because it looks like a bug and is not:
    // the lookbehind only guards the base keyword, so a dotted `.hpp` FOLLOWED by
    // the adjacent combo partner DOES match (`.hpp ulw` — the base `hpp` here is
    // preceded by a dot, which the combo pattern does not look behind for).
    // Recorded rather than "fixed": the combo pattern is verbatim upstream, and
    // a user typing `x.hpp ulw` is asking for the combo anyway.
    expect(HYPERPLAN_ULTRAWORK_PATTERN.test('x.hpp ulw')).toBe(true)
  })

  it('the three banner lines are the exact user-visible strings', () => {
    // The first-line banners are the most silently-breakable product of this
    // hook: they are what the model must SAY, and the vendored bodies name
    // them literally. Pinned here and re-checked against the vendor text in ⑦.
    expect(ULTRAWORK_BANNER_LINE).toBe('ULTRAWORK MODE ENABLED!')
    expect(HYPERPLAN_BANNER_LINE).toBe('HYPERPLAN MODE ENABLED!')
    expect(COMBO_BANNER_LINE).toBe('HYPERPLAN ULTRAWORK MODE ENABLED!')
    // The combo wrapper is upstream constants.ts:22-26 VERBATIM, including its
    // "do NOT say the standalone banners" clause (the text-side half of the
    // combo suppression) and the hyperplan load instruction.
    expect(COMBO_BANNER_PREFIX).toBe(
      '<hyperplan-ultrawork-mode>\n'
      + '**MANDATORY**: Say "HYPERPLAN ULTRAWORK MODE ENABLED!" exactly once as your first '
      + 'response. Do NOT say the standalone "ULTRAWORK MODE ENABLED!" or '
      + '"HYPERPLAN MODE ENABLED!" banners.\n'
      + '\n'
      + 'Apply the ultrawork protocol below as your execution framework. You MUST ALSO load '
      + 'the hyperplan skill immediately via `skill(name="hyperplan")` and follow its full '
      + 'adversarial workflow — do NOT improvise, do NOT skip rounds, do NOT write the plan '
      + 'yourself.\n'
      + '</hyperplan-ultrawork-mode>',
    )
  })

  it('the wired table is exactly the four types — team was wired at P5-T12', () => {
    // P4-T12 S-3 的「三类型 + team 预留」在 P5-T12 翻行：team 的消息工厂
    // （vendored team.md）就位，四类型全接线。第五个条目出现而载体缺席 =
    // 有人接线了没有载体的关键词——这张表 + ⑦ 段的 loader 断言一起守。
    expect(WIRED_KEYWORD_TYPES).toEqual(['ultrawork', 'hyperplan', 'hyperplan-ultrawork', 'team'])
    expect(KEYWORD_DETECTORS.map((detector) => detector.type)).toEqual([...WIRED_KEYWORD_TYPES])
    // P5-T12：team 在枚举、模式与表三面都在场。
    const teamAsKeyword: KeywordType = 'team'
    expect(TEAM_PATTERN.test('team mode')).toBe(true)
    expect(WIRED_KEYWORD_TYPES).toContain(teamAsKeyword)
    // ⚠️ 非主会话仍只保留 ultrawork + combo（上游 hook.ts:150-152 逐字）——
    // **team 接线后仍不进此表**（Q-8 成员侧不放行；Q-8 的裁定面就是这一行）。
    expect([...SUBAGENT_ALLOWED_TYPES]).toEqual(['ultrawork', 'hyperplan-ultrawork'])
  })
})

// ═══════════ ② 剥壳与 slash 闸 ═══════════════════════════════════════════════

describe('P4-T12 ② the code shell is removed before matching', () => {
  it('a keyword inside a fence or inline code does not arm the mode', () => {
    // Upstream detector.ts:14-16. The realistic case: a user pasting a snippet
    // that MENTIONS ulw must not get the 30 KB ultrawork directive.
    for (const text of [
      'my config has `ulw` in it',
      '```js\n// run ulw here\nultrawork("x")\n```',
      'before ```\nhyperplan\n``` after',
      'and `hyperplan ulw` in this snippet',
    ]) {
      expect(removeCodeBlocks(text), text).not.toMatch(/\b(ultrawork|ulw|hyperplan)\b/i)
    }
    // …and the boundary of the narrowing: upstream strips fences and INLINE code
    // only. A keyword in bare quoted prose is still a keyword — the gate is about
    // code, not about quotation marks.
    expect(removeCodeBlocks('the word "ultrawork" appears in this log line'))
      .toMatch(/\bultrawork\b/i)
    // …and the same keyword OUTSIDE a shell still arms it, so the strip is not
    // simply eating the whole message.
    expect(removeCodeBlocks('```\nnoise\n```\nnow run ulw')).toMatch(/\bulw\b/i)
    expect(removeCodeBlocks('use `x` then ulw')).toMatch(/\bulw\b/i)
  })

  it('a leading slash command is a command, not free text', () => {
    // Upstream detector.ts:18-22 — gate ③.
    for (const text of ['/ulw-execute do the thing', '  /hyperplan now', '/go', '/a-b_c rest']) {
      expect(looksLikeSlashCommand(text), text).toBe(true)
    }
    for (const text of ['run /ulw-execute for me', 'ulw /go', 'no leading slash', '/', '5 / 2 ulw']) {
      expect(looksLikeSlashCommand(text), text).toBe(false)
    }
  })
})

// ═══════════ ③ 六级输入过滤 ═════════════════════════════════════════════════

describe('P4-T12 ③ the six input gates, one DSH mapping each', () => {
  it('① synthetic/internal: only a real user turn is judged at all', () => {
    // Gate ①. DSH shape: every user-authored message with text in the CLAIMED
    // BATCH. A plugin injection (source.kind !== 'user'), a synthetic flag, a
    // non-user role, and an empty text are all excluded.
    expect(readCurrentUserTextsDetail(payloadWith('ulw go'))).toEqual({
      texts: ['ulw go'],
      commandExpansionSkipped: false,
    })
    expect(readCurrentUserTextsDetail({ messages: [] })).toEqual({
      texts: [],
      commandExpansionSkipped: false,
    })
    expect(readCurrentUserTextsDetail({})).toEqual({ texts: [], commandExpansionSkipped: false })
    expect(readCurrentUserTextsDetail('not a payload')).toEqual({
      texts: [],
      commandExpansionSkipped: false,
    })
    // The three exclusions are asserted on `texts`, i.e. on the whole-batch
    // reader the decision actually consumes. (PR #10 n-7c: the single-value
    // wrappers `readCurrentUserText*` / `isSyntheticOrInternalPayload` were
    // deleted as dead code — an unused read face is worse than none, because it
    // looks like it is working.)
    expect(readCurrentUserTextsDetail({
      messages: [{ role: 'user', content: [{ type: 'text', text: 'ulw' }] }],
    }).texts).toEqual([]) // no `source` = hand-built/foreign payload, not a user turn
    expect(readCurrentUserTextsDetail({
      messages: [{ role: 'user', source: { kind: 'user' }, synthetic: true, content: [{ type: 'text', text: 'ulw' }] }],
    }).texts).toEqual([])
    expect(readCurrentUserTextsDetail({
      messages: [{ role: 'assistant', source: { kind: 'user' }, content: [{ type: 'text', text: 'ulw' }] }],
    }).texts).toEqual([])
    // ⚠️ The payload is the CLAIMED BATCH, not the session history (PR #10 A-5:
    // `inbox.claim` destructively splices the batch out, dsh-agent-loop
    // lib:104-111), so "the last user message wins" was never a rule about
    // history — it was a rule about a batch, and it dropped arming when the
    // batch held more than one message. Every candidate is now collected, in
    // batch order (the F-3 regression).
    expect(readCurrentUserTextsDetail(payloadWithBatch('ulw earlier', 'now something else'))).toEqual({
      texts: ['ulw earlier', 'now something else'],
      commandExpansionSkipped: false,
    })
    // Gate ①'s PREDICATE — "is there any judgeable user prose at all?" — is
    // `texts.length > 0` on the very reader the decision consumes (upstream's
    // named `isSyntheticOrInternalOnlyTextParts` keeps no separate export here;
    // it went with the other two single-value readers, n-7c). The decision
    // short-circuits on it with its own named reason rather than falling
    // through to 'no-keyword'.
    expect(readCurrentUserTextsDetail(payloadWith('ulw go')).texts.length > 0).toBe(true)
    expect(readCurrentUserTextsDetail({ messages: [] }).texts.length > 0).toBe(false)
    expect(readCurrentUserTextsDetail({}).texts.length > 0).toBe(false)
    expect(decide(mainFacts('ulw go', { promptTexts: [] }))).toEqual({
      kind: 'skip',
      reason: 'synthetic-internal',
    })
  })

  it('② system directive: OMO’s own messages cannot trigger a mode', () => {
    // Gate ②, upstream shared/system-directive.ts verbatim — INCLUDING the
    // leading-keyword allowance, which exists so a text like
    // "ulw [SYSTEM DIRECTIVE: OH-MY-OPENCODE - TODO CONTINUATION]" is skipped.
    expect(isSystemDirective('[SYSTEM DIRECTIVE: OH-MY-OPENCODE - TODO CONTINUATION] do ulw')).toBe(true)
    expect(isSystemDirective('ulw [SYSTEM DIRECTIVE: OH-MY-OPENCODE - TODO CONTINUATION]')).toBe(true)
    expect(isSystemDirective('  [SYSTEM DIRECTIVE: OH-MY-OPENCODE - RALPH LOOP] ulw')).toBe(true)
    expect(isSystemDirective('please run ulw')).toBe(false)
    expect(isSystemDirective('mentioning [SYSTEM DIRECTIVE: OH-MY-OPENCODE] in prose')).toBe(false)
    // `<system-reminder>` content is removed, not rejected (upstream
    // removeSystemReminders: the message still gets judged on its own text).
    expect(removeSystemReminders('<system-reminder>ulw</system-reminder> do the thing'))
      .toBe('do the thing')
    expect(removeSystemReminders('ulw <system-reminder>noise</system-reminder> please'))
      .toBe('ulw  please')
    // A keyword carried ONLY by the reminder is not the user's ask: the
    // reminder block is removed and the remaining text is judged on its own.
    expect(decide(mainFacts('<system-reminder>ulw</system-reminder> build the thing')))
      .toEqual({ kind: 'skip', reason: 'no-keyword' })
    // A keyword in the user's own words, alongside a reminder, still arms.
    expect(decide(mainFacts('<system-reminder>some context</system-reminder> now run ulw')).kind)
      .toBe('inject')
  })

  // ── S-12：命令扩展消息不是用户散文 ────────────────────────────────────────
  //
  // L4 真模型冒烟实证的移植分歧。`/ulw-execute alpha` 准入后，omo-commands 把命令
  // 模板作为一条 source.kind==='user' 的 followup 消息投进会话，keyword-detector
  // 把它当成本轮用户散文 → 模板里的 `ulw` 命中 → turn 2 就喊
  // ULTRAWORK MODE ENABLED!。上游的检测面是原始输入行（slash 前导已剥离），因此
  // 永不自触发。
  //
  // ①/② 用 **omo-commands 的真实渲染器**产出命令扩展消息，而不是在这里手抄一段
  // 假的外框：锚 `<command-instruction>` 是那条渲染路径产出的，手抄一份就等于把
  // 「锚变了」这件事从本测试的视野里拿掉——而那正是 S-12 最需要被看见的失效。
  describe('S-12 command-expansion messages are not user prose', () => {
    it('① a /ulw-execute followup template carrying `ulw` produces no detection at all', () => {
      const template = renderUlwExecuteFollowup('alpha')
      // 前置事实：这条消息**确实是** user 源、role 也是 'user'，两条既有过滤都
      // 放它过——这正是它曾经能自触发的原因。
      const message = { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: template }] }
      expect(isUserAuthoredMessage(message)).toBe(true)
      // 正文形态核对：真实模板里确实带着触发词与包裹标记。
      expect(template).toContain('<command-instruction>')
      expect(template).toMatch(/\bulw\b/)
      // MINOR-9 **正向前提**：同一条消息若无 S-12，判定确实会注入。这一条才是本次
      // 修复针对的那个回归的承担者——只断言「现在不注入」的话，一个恒不注入的实现
      // 也能通过（恒 false 的守卫与恒 true 的守卫在结果上不可区分）。
      const withoutS12 = decide(mainFacts(template, { texts: { ...TEXTS, ultrawork: template } }))
      expect(withoutS12.kind).toBe('inject')
      // 判据：读不出可判别的用户散文 → ① 号闸关 → 零注入。
      // MINOR-7：S-12 有自己的具名 reason，不再并进 synthetic-internal——所以这条
      // 消息不产出 `texts`，而是产出 `commandExpansionSkipped: true`（n-7c：改用
      // `readCurrentUserTextsDetail` 的整个结果断言，比单值读面更强）。
      expect(readCurrentUserTextsDetail({ messages: [message] }))
        .toEqual({ texts: [], commandExpansionSkipped: true })
      // promptTexts 必须真是空数组才会走到那两闸；塞一条散文会落到 no-keyword。
      expect(decide(mainFacts('unused', { promptTexts: [], commandExpansionSkipped: true })))
        .toEqual({ kind: 'skip', reason: 'command-expansion' })
    })

    it('② a /hyperplan followup template carrying `hyperplan` produces no match either', () => {
      const template = renderHyperplanFollowup('把用户登录改造成支持单点登录')
      expect(template).toContain('<command-instruction>')
      expect(template).toContain('hyperplan')
      const message = { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: template }] }
      // MINOR-9：hyperplan 侧的正向前提。
      expect(decide(mainFacts(template, { texts: { ...TEXTS, hyperplan: template } })).kind).toBe('inject')
      expect(readCurrentUserTextsDetail({ messages: [message] }).texts).toEqual([])
    })

    it('③ user prose containing ulw still arms — the filter is not a blanket relaxation', () => {
      expect(decide(mainFacts('please run ulw for the migration')).kind).toBe('inject')
      expect(readCurrentUserTextsDetail(payloadWith('just ulw please')).texts).toEqual(['just ulw please'])
    })

    it('④ user prose containing the marker is skipped — the anchor\'s false-positive face, pinned', () => {
      // 锚的**误判面**：用户在自己的散文里提到/粘贴了 `<command-instruction>`。
      // S-12 的判据是「文本含该标记」，不看它是不是正文——所以这一条会**被跳过**。
      //
      // MINOR-8 更正：第一版把这行标题写成「围栏代码块内仍应命中」，而夹具里根本没有
      // 围栏、断言也是「读不出散文」（`texts` 为空）——标题与断言相反。标题现在只说
      // 夹具真正做的事。n-7c 把断言从 `readCurrentUserText(...)` 的 `toBeUndefined`
      // 换成 `readCurrentUserTextsDetail(...).texts` 的 `toEqual([])`，语义不变。
      //
      // 有意如此，理由：为了一个只在用户刻意粘贴命令模板原文时才出现的场景，去做
      // 「标记是否在代码块内 / 是否在首行 / 是否成对」的解析，会引入一个**更糟**
      // 的东西——一个可被构造绕过的启发式（把标记拆开就能重新触发）。而上游对齐
      // 的方向是「派生产物不参与检测」，不是「精确识别派生产物」。这条断言把
      // 误判面**钉成已知行为**而不是让它潜伏：将来若要改判据，这条会先红。
      const prose = 'please run ulw — here is the template that fires it:\n<command-instruction>\nrun ulw\n</command-instruction>'
      expect(readCurrentUserTextsDetail(payloadWith(prose)).texts).toEqual([])
    })

    it('⑤ a command-expansion message does not mask a REAL user message in the same batch', () => {
      // `continue` 而非放弃整批：判据是「这条不是散文」，不是「本批不可判」。
      const expansion = { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '<command-instruction># /ulw-execute Command\nbody\n</command-instruction>' }] }
      expect(readCurrentUserTextsDetail({ messages: [expansion, userMessage('run ulw now')] }))
        .toEqual({ texts: ['run ulw now'], commandExpansionSkipped: true })
    })
  })

  it('③ slash lead, ④ foreign agent, ⑤ planner, ⑥ background/非主', () => {
    // ③ — reached through the decision, not the raw predicate (② has its own).
    expect(decide(mainFacts('/ulw-execute now'))).toEqual({ kind: 'skip', reason: 'slash-command' })
    // …per CANDIDATE, not per batch: a slash line in the batch must not veto
    // another candidate's real prose (upstream judges每条 message 独立).
    expect(decide(batchFacts(['/ulw-execute now', 'actually, run ulw'])).kind).toBe('inject')

    // ④ — a persona self-naming an agent OUTSIDE the Phase 2 roster is a
    // foreign agent; the upstream builder/plan literals are kept for parity.
    expect(hasForeignOmoSelfName('You are **omo-experiment**, an experiment.')).toBe(true)
    expect(hasForeignOmoSelfName('You are **omo-atlas**, the orchestrator.')).toBe(false)
    expect(isForeignAgentSession('You are **omo-experiment**')).toBe(true)
    expect(isForeignAgentSession(undefined)).toBe(false)
    expect(isNonOmoAgent('builder')).toBe(true)
    expect(isNonOmoAgent('plan')).toBe(true)
    expect(isNonOmoAgent('sisyphus')).toBe(false)
    // persona 只在 continuable descriptor 里落盘，所以 ④ 的可达形态**必须**是它
    // （one-shot persona 不可得 → S-13 的「身份不可判定」先一步整跳）。
    expect(decide(mainFacts('ulw go', {
      sessionOrigin: 'subagent',
      descriptor: childDescriptor('experiment', 'continuable'),
    }))).toEqual({ kind: 'skip', reason: 'foreign-agent' })

    // ⑤ — the upstream predicate covers all three DSH planning seats as-is
    // (S-5): prometheus by name; plan-consultant / plan-reviewer by `\bplan\b`
    // after [_-] → space normalization.
    for (const seat of ['prometheus', 'plan-consultant', 'plan-reviewer']) {
      expect(isPlannerAgent(seat), seat).toBe(true)
      expect(decide(mainFacts('ulw go', {
        sessionOrigin: 'subagent',
        descriptor: childDescriptor(seat, 'continuable'),
      })), seat).toEqual({ kind: 'skip', reason: 'planner-agent' })
    }
    expect(isPlannerAgent('sisyphus')).toBe(false)
    expect(isPlannerAgent('atlas')).toBe(false)

    // ⑥a — a background (continuable) delegation gets NO keyword mode, even
    // though its text is a real user-authored one and its persona IS readable
    // (④/⑤ above are what a continuable child's gates actually evaluate, and
    // they run BEFORE ⑥a — same position as upstream hook.ts:88-106).
    expect(isBackgroundSession(childDescriptor('explore', 'continuable'))).toBe(true)
    expect(isBackgroundSession(childDescriptor('explore', 'one-shot'))).toBe(false)
    expect(decide(mainFacts('ulw go', {
      sessionOrigin: 'subagent',
      descriptor: childDescriptor('explore', 'continuable'),
    }))).toEqual({ kind: 'skip', reason: 'background-session' })

    // ⑥b — a non-main session keeps ultrawork + combo but NOT standalone
    // hyperplan (upstream hook.ts:150-152).
    //
    // ⚠️ **可达性（S-13 ④）**：continuable 被 ⑥a 整跳、one-shot 被「身份不可判定」
    // 整跳，所以今天能走到这道过滤的只有 descriptor 有、mode 不可识别的残余形态。
    // 它按**防御层**保留（静默删除会改动上游对齐面的登记），所以这里用残余形态
    // 钉它的行为；`isSubagentSession` 的判定面本身已经是 header.origin。
    expect(isSubagentSession('subagent')).toBe(true)
    expect(isSubagentSession(undefined)).toBe(false)
    const residual = { sessionOrigin: 'subagent' as const, descriptor: childDescriptor('explore', undefined) }
    const hyperplanOnly = decide(mainFacts('hyperplan this', residual))
    expect(hyperplanOnly).toEqual({ kind: 'skip', reason: 'subagent-keyword-filtered' })
    const ultrawork = decide(mainFacts('ulw go', residual))
    expect(ultrawork.kind).toBe('inject')
    expect(ultrawork.kind === 'inject' && ultrawork.types).toEqual(['ultrawork'])
    const combo = decide(mainFacts('hyperplan ulw go', residual))
    expect(combo.kind === 'inject' && combo.types).toEqual(['hyperplan-ultrawork'])
  })

  // ── S-13：子会话身份面（PR #10 评审 A-1/A-2 采纳「选项甲」） ───────────────
  describe('S-13 the subagent identity face comes from header.origin, not from descriptor', () => {
    it('the origin reader is defensive on every layer, and has no timing window', () => {
      // 三层各自降级为 `undefined`（= 主会话面）而不是抛——这段跑在**每个** pre-step。
      expect(readSessionOrigin(undefined)).toBeUndefined()
      expect(readSessionOrigin('not a session')).toBeUndefined()
      expect(readSessionOrigin({})).toBeUndefined()
      expect(readSessionOrigin({ header: 'not an object' })).toBeUndefined()
      expect(readSessionOrigin({ header: {} })).toBeUndefined()
      expect(readSessionOrigin({ header: { origin: 'something-else' } })).toBeUndefined()
      expect(readSessionOrigin({ header: { origin: 'subagent' } })).toBe('subagent')
      // 主会话的 header 没有 origin，所以它在首个 pre-step 上就与被委派的子会话
      // 结构性地可分——这正是「读 descriptor」给不出的性质（那条路上有 268 步窗口）。
      expect(readSessionOrigin({ header: { id: 'ses_main' } })).toBeUndefined()
    })

    it('undecidable identity ⇒ the whole step skips, with a NAMED, logged reason', () => {
      // 形态 1：one-shot 的**首步**——descriptor 还没 append
      // （`attachDescriptorAppend` 在 `await next()` 之后 append，
      // dsh-subagent-in-process-driver/lib/index.js:139-149），而任务文本**恰好**
      // 只在这一批可见（inbox.claim 破坏性，dsh-agent-loop/lib/index.js:104-111）。
      expect(isSubagentIdentityUndecidable('subagent', NO_DESCRIPTOR)).toBe(true)
      // 形态 2：descriptor 在了，但**格式**不带 persona（`ONE_SHOT_DESCRIPTOR_KEYS`，
      // dsh-subagent descriptor.js:30-37）→ 没有任何闸可判 → 零注入。
      expect(isSubagentIdentityUndecidable('subagent', childDescriptor(undefined, 'one-shot'))).toBe(true)
      // …即使夹具**塞给**了 persona 也一样不信：真实的 one-shot descriptor 没有它，
      // 而信一个宿主不持久化的 persona 正是 A-1 说的那种失明。
      expect(isSubagentIdentityUndecidable('subagent', childDescriptor('prometheus', 'one-shot'))).toBe(true)
      // continuable 可判定（setup 期落盘且带 persona）——它就是仍会跑闸的那种委派，
      // 然后被 ⑥a 整跳。
      expect(isSubagentIdentityUndecidable('subagent', childDescriptor('explore', 'continuable'))).toBe(false)
      // 主会话永远不会「不可判定」：没有 origin 就不是子会话。
      expect(isSubagentIdentityUndecidable(undefined, NO_DESCRIPTOR)).toBe(false)
      // 判定面上，两种形态都给出具名 reason。
      for (const descriptor of [NO_DESCRIPTOR, childDescriptor('atlas', 'one-shot')]) {
        expect(decide(mainFacts('hyperplan this', { sessionOrigin: 'subagent', descriptor })), String(descriptor.mode))
          .toEqual({ kind: 'skip', reason: 'subagent-identity-undecidable' })
      }
      // ⚠️ A-1 回归的**反向前提**：身份**可**判定时，同一条输入确实会武装。否则
      // 「子会话从不注入」与「闸是对的」在结果上不可区分。用 `ulw` 而不是
      // `hyperplan`：后者会被 ⑥b 的类型过滤拦掉（`SUBAGENT_ALLOWED_TYPES`），
      // 那样这条断言就变成在测另一道闸。
      expect(decide(mainFacts('ulw go', {
        sessionOrigin: 'subagent',
        descriptor: childDescriptor('explore', undefined),
      })).kind).toBe('inject')
    })

    it('the cache never memoises `found:false`, and the main session never scans', async () => {
      // S-13 ② 对闭包缓存的两条要求：
      //   (a) `found:false` 在 one-shot 子会话首步上是**正常状态**，缓存它 = 把
      //       时序窗冻成永久误判（A-2 原缺陷）；
      //   (b) 主会话没有 origin，压根不扫 descriptor → 268 步热路径上
      //       `ownEvents()` 全副本调用为**零**（MINOR-5 的优化不能反过来变成
      //       每步一次全事件拷贝）。
      let ownEventsCalls = 0
      let landed = false
      const session = {
        header: { origin: 'subagent' as const },
        ownEvents: () => {
          ownEventsCalls += 1
          return landed ? [{ type: 'subagent/descriptor', data: { mode: 'one-shot', label: 'one-1' } }] : []
        },
      }
      const lines: string[] = []
      const listener = createKeywordDetectorListener({
        texts: TEXTS,
        config: resolveConfig(),
        log: (line) => lines.push(line),
      })
      const next = () => 'next'
      const payload = { messages: [userMessage('hyperplan this')], agent: { session, inject: () => undefined } }
      await listener(payload, next)
      await listener(payload, next)
      // T6-B2 计数口径（如实登记，不是回归）：一条 child 会话每步现在**两次**
      // `ownEvents()` —— 一次走 listener 的 descriptor 缓存，一次走 `readChildIdentity`
      // 的 legacy persona 腿（`scanDescriptorPersona`）。合并这两次需要 B1 数据层接受
      // 预读的 descriptor（本轮禁止改 `child-identity.ts`），故登记。**主会话仍是零次**
      // （下面那条断言不许动，它守的是 MINOR-5 的热路径）。
      expect(ownEventsCalls).toBe(4)
      // 除 ① 号外每个 skip 都记一行——这条正是「除 ① 号外每个 reason 一行」纪律
      // 的承担者：静默它等于把 30 KB 注入决策藏起来。
      expect(lines.filter((line) => line.includes('skipped: subagent-identity-undecidable'))).toHaveLength(2)
      landed = true
      await listener(payload, next)
      // descriptor 落地后：descriptor 缓存**不吃**这次的 found:false 记忆（约束 (a) 成立，
      // 首次 found:true 才入缓存），故这一步 = 缓存 miss 的 descriptor 读 1 次
      // + verdict 读 1 次 = +2。
      expect(ownEventsCalls).toBe(6)
      expect(lines.filter((line) => line.includes('skipped: subagent-identity-undecidable'))).toHaveLength(3)

      // 主会话一次 descriptor 都不读。
      let mainCalls = 0
      const mainSession = {
        header: { id: 'ses_main' },
        ownEvents: () => { mainCalls += 1; return [{ type: 'subagent/descriptor', data: { mode: 'one-shot' } }] },
      }
      lines.length = 0
      const mainPayload = {
        messages: [userMessage('hyperplan this')],
        agent: { session: mainSession, inject: () => undefined },
      }
      for (let step = 0; step < 5; step += 1) await listener(mainPayload, next)
      expect(mainCalls).toBe(0)
      expect(lines.filter((line) => line.includes('injected [hyperplan]'))).toHaveLength(5)
    })
  })

  it('the descriptor reader reads mode AND persona from the session log', () => {
    // The DSH-native "who am I" surface (S-4): the child's own durable
    // `subagent/descriptor` event. A one-shot descriptor has no persona (the
    // measured H-26/H-32 boundary), so the SEAT is unknown there — which is
    // exactly why gate ④ is written against the self-name rather than the id.
    const session = {
      ownEvents: () => [
        { type: 'other/event' },
        {
          type: 'subagent/descriptor',
          data: { version: 3, mode: 'continuable', provider: 'dsh-subagent', label: 'explore-1', persona: 'You are **omo-explore**.' },
        },
        { type: 'subagent/descriptor', data: { mode: 'one-shot' } },
      ],
    }
    expect(readSessionDescriptor(session)).toEqual({
      found: true,
      mode: 'continuable',
      persona: 'You are **omo-explore**.',
      label: 'explore-1',
    })
    // The function stays a PURE reader (no cache inside it) — the cache lives in
    // the listener closure, so two direct calls re-read. If this ever changes,
    // the pure-function seam the rest of the suite relies on is gone.
    let calls = 0
    const counting = { ownEvents: () => { calls += 1; return [] } }
    expect(readSessionDescriptor(counting).found).toBe(false)
    expect(readSessionDescriptor(counting).found).toBe(false)
    expect(calls).toBe(2)
    // The FIRST descriptor is authoritative (establishing provider writes it
    // once) — the second event above must not win.
    expect(readSessionDescriptor({ ownEvents: () => [{ type: 'subagent/descriptor', data: { mode: 'one-shot' } }] }))
      .toEqual({ found: true, mode: 'one-shot', persona: undefined, label: undefined })
    // Degenerate inputs are inert, never throwing (this runs on EVERY pre-step).
    expect(readSessionDescriptor(undefined).found).toBe(false)
    expect(readSessionDescriptor({}).found).toBe(false)
    expect(readSessionDescriptor({ ownEvents: () => { throw new Error('boom') } }).found).toBe(false)
    expect(readSessionDescriptor({ snapshotEvents: () => [] }).found).toBe(false)
  })

  it('the seat resolver is roster-exact — no prefix or generic-name false hits', () => {
    // `sisyphus-junior` must not be read as `sisyphus` (the trailing
    // `(?![a-z0-9-])` boundary), and `omo-agent` (explore's generic
    // self-reference) must not be read as a seat.
    expect(resolveRosterSeat('You are **omo-sisyphus-junior**.')).toBe('sisyphus-junior')
    expect(resolveRosterSeat('You are **omo-sisyphus**.')).toBe('sisyphus')
    expect(resolveRosterSeat('You are **omo-multimodal-looker**.')).toBe('multimodal-looker')
    expect(resolveRosterSeat('You are **omo-agent** of omo-opencode.')).toBeUndefined()
    expect(resolveRosterSeat('')).toBeUndefined()
    expect(resolveRosterSeat(undefined)).toBeUndefined()
    // Every roster seat resolves from its own real persona self-name.
    for (const id of OMO_ROSTER_AGENT_IDS) {
      expect(resolveRosterSeat(`You are **omo-${id}**.`), id).toBe(id)
    }
  })

  it('the roster snapshot in constants.ts has not drifted from the real roster', () => {
    // The snapshot is deliberate (no cross-plugin import — index.ts discipline),
    // so its drift guard is THIS assertion, against the live roster table.
    const realIds = ROSTER.map((row) => row.id).sort()
    expect([...OMO_ROSTER_AGENT_IDS].sort()).toEqual(realIds)
    expect(OMO_ROSTER_AGENT_IDS.length).toBe(11)
  })
})

// ═══════════ ④ 配置面（禁用 / allowlist / 交集禁用） ════════════════════════

describe('P4-T12 ④ the config rules, including the intersection rule', () => {
  it('the default is upstream’s: nothing disabled, no allowlist', () => {
    // Upstream detector.ts:52/58 — both fields optional, no defaults, so an
    // absent config means EVERY keyword is armed.
    expect(DEFAULT_KEYWORD_DETECTOR_CONFIG).toEqual({
      disabledKeywords: undefined,
      enabledExpansions: undefined,
    })
    expect(effectiveDisabledTypes(resolveConfig())).toEqual(new Set())
    const decision = decide(mainFacts('ulw go'))
    expect(decision.kind === 'inject' && decision.types).toEqual(['ultrawork'])
  })

  it('disabled_keywords removes a keyword from the table', () => {
    const config = resolveConfig({ disabledKeywords: ['ultrawork'] })
    expect(decide(mainFacts('ulw go'), { config }))
      .toEqual({ kind: 'skip', reason: 'no-keyword' })
    // …and only that one.
    expect(decide(mainFacts('hyperplan go'), { config }).kind).toBe('inject')
  })

  it('THE INTERSECTION RULE: disabling either base also disables the combo', () => {
    // Upstream detector.ts:53-56 verbatim. The combo needs BOTH bases; a user
    // who disabled hyperplan must not still get hyperplan by saying
    // "hyperplan ulw".
    // Disabling one base kills the combo but leaves the OTHER base armed — that
    // is upstream's shape too (each detector is filtered independently, and
    // `suppressComboStandalones` only runs when a combo actually survived).
    const intersectionCases: readonly (readonly [readonly KeywordType[], KeywordType])[] = [
      [['hyperplan'], 'ultrawork'],
      [['ultrawork'], 'hyperplan'],
    ]
    for (const [disabled, survivor] of intersectionCases) {
      const config = resolveConfig({ disabledKeywords: disabled })
      expect(effectiveDisabledTypes(config).has('hyperplan-ultrawork'), String(disabled)).toBe(true)
      const decision = decide(mainFacts('hyperplan ulw go'), { config })
      expect(decision.kind === 'inject' && decision.types, String(disabled)).toEqual([survivor])
    }
    // Disabling BOTH bases leaves nothing at all — the combo can only be reached
    // through the two of them.
    const both = resolveConfig({ disabledKeywords: ['hyperplan', 'ultrawork'] })
    expect(effectiveDisabledTypes(both).has('hyperplan-ultrawork')).toBe(true)
    expect(decide(mainFacts('hyperplan ulw go'), { config: both }))
      .toEqual({ kind: 'skip', reason: 'no-keyword' })
    // Disabling something UNRELATED leaves the combo armed.
    const unrelated = resolveConfig({ disabledKeywords: ['team'] })
    expect(effectiveDisabledTypes(unrelated).has('hyperplan-ultrawork')).toBe(false)
    expect(decide(mainFacts('hyperplan ulw go'), { config: unrelated }).kind).toBe('inject')
  })

  it('the ctx config reader goes through ctx.get, and is inert on a throwing ctx', () => {
    // ⚠️ The e2e found what this test now pins: `ctx.config` on a cordis ctx
    // with no injected `config` service **throws** `cannot get property "config"
    // without inject` (the ctx is a Proxy). The reader must go through
    // `ctx.get('config')`, and it must be the only thing it touches.
    const proxyCtx = new Proxy({}, {
      get(target, property) {
        if (property === 'get') {
          return (name: string) => (name === 'config' ? undefined : undefined)
        }
        throw new Error(`cannot get property "${String(property)}" without inject`)
      },
    })
    expect(readConfigOverride(proxyCtx as never)).toBeUndefined()

    // A ctx whose `get` itself throws must also degrade, not propagate — a
    // config read must never be able to fail hook registration.
    expect(readConfigOverride({ get: () => { throw new Error('service container exploded') } } as never))
      .toBeUndefined()
    expect(readConfigOverride({ get: 'not a function' } as never)).toBeUndefined()
    expect(readConfigOverride(undefined as never)).toBeUndefined()
    // …and `ctx.config` is NEVER read, even when the object happens to carry one:
    // reading it is the exact bug, so a fixture with the property must not change
    // the answer (the service channel is `get`, not the property).
    expect(readConfigOverride({ config: { keywordDetector: { disabledKeywords: ['team'] } }, get: () => undefined } as never))
      .toBeUndefined()

    // S-10: omo-hooks mounts no cordis Config, so the read is optional. What
    // matters is that a MISSING or malformed surface degrades to the default
    // rather than throwing — a bad config must not fail every pre-step.
    const withConfig = (value: unknown) => ({ get: (name: string) => (name === 'config' ? value : undefined) })
    expect(readConfigOverride(withConfig(undefined) as never)).toBeUndefined()
    expect(readConfigOverride(withConfig({}) as never)).toBeUndefined()
    expect(readConfigOverride(withConfig({ keywordDetector: 'nope' }) as never)).toBeUndefined()
    expect(readConfigOverride(withConfig({ keywordDetector: {} }) as never)).toEqual({})
    // camelCase (this package's convention) …
    expect(readConfigOverride(withConfig({
      keywordDetector: { disabledKeywords: ['team'], enabledExpansions: ['ultrawork'] },
    }) as never)).toEqual({ disabledKeywords: ['team'], enabledExpansions: ['ultrawork'] })
    // … and upstream's snake_case spellings, so a config carried over from an
    // opencode `oh-my-opencode.jsonc` is not silently ignored.
    expect(readConfigOverride(withConfig({
      keywordDetector: { disabled_keywords: ['hyperplan'], enabled_expansions: ['ultrawork'] },
    }) as never)).toEqual({ disabledKeywords: ['hyperplan'], enabledExpansions: ['ultrawork'] })
    // A field of the wrong TYPE is treated as absent (zod upstream would throw;
    // S-10 records why we chose the silent fallback).
    expect(readConfigOverride(withConfig({
      keywordDetector: { disabledKeywords: 'ultrawork' },
    }) as never)).toEqual({})
  })

  it('enabled_expansions is an allowlist, and the two lists compose', () => {
    const only = resolveConfig({ enabledExpansions: ['hyperplan'] })
    expect(decide(mainFacts('hyperplan go'), { config: only }).kind).toBe('inject')
    expect(decide(mainFacts('ulw go'), { config: only }))
      .toEqual({ kind: 'skip', reason: 'no-keyword' })
    // Both at once: the allowlist names the combo, but disabling `ultrawork`
    // takes it away through the intersection rule — and standalone `ultrawork`
    // was never allowlisted, so nothing at all fires.
    const both = resolveConfig({
      enabledExpansions: ['hyperplan', 'hyperplan-ultrawork'],
      disabledKeywords: ['ultrawork'],
    })
    expect(decide(mainFacts('hyperplan go'), { config: both }).kind).toBe('inject')
    const combo = decide(mainFacts('hyperplan ulw go'), { config: both })
    expect(combo.kind === 'inject' && combo.types).toEqual(['hyperplan'])
    // An allowlist naming ONLY the combo cannot be reached when a base is off.
    const comboOnly = resolveConfig({ enabledExpansions: ['hyperplan-ultrawork'] })
    expect(decide(mainFacts('hyperplan ulw go'), { config: comboOnly }).kind)
      .toBe('inject')
    expect(decide(mainFacts('ulw go'), { config: comboOnly }))
      .toEqual({ kind: 'skip', reason: 'no-keyword' })
  })
})

// ═══════════ ⑤ 组合抑制 + 幂等闸 + 批次逐条 ═════════════════════════════════════

describe('P4-T12 ⑤ the combo suppresses the standalones, and the idempotency gate is message-level', () => {
  it('a combo hit removes both standalone hits (upstream hook.ts:25-29)', () => {
    const hits = detectKeywordsWithMessages('hyperplan ulw now', { texts: TEXTS, agentName: undefined }, resolveConfig())
    expect(hits.map((hit) => hit.type)).toEqual(['hyperplan-ultrawork'])
    // The suppressed messages are not merely filtered from the list — the
    // injected text really carries neither standalone body.
    const text = hits.map((hit) => hit.message).join('\n\n')
    expect(text).toContain(COMBO_BANNER_PREFIX)
    expect(text).not.toContain('<hyperplan-mode>')
    expect(suppressComboStandalones([{ type: 'ultrawork', message: 'a' }, { type: 'hyperplan', message: 'b' }]))
      .toEqual([{ type: 'ultrawork', message: 'a' }, { type: 'hyperplan', message: 'b' }])
  })

  it('gate ① — message-level: text already carrying the body is not re-injected', () => {
    // Upstream hook.ts:31-36 verbatim: `!text.includes(keyword.message)`.
    const hits = detectKeywordsWithMessages('ulw', { texts: TEXTS, agentName: undefined }, resolveConfig())
    const message = hits[0]?.message ?? ''
    expect(filterAlreadyInjectedKeywords(hits, `please do this ulw ${message} thanks`)).toEqual([])
    expect(filterAlreadyInjectedKeywords(hits, 'please do this ulw thanks')).toHaveLength(1)
    // Through the decision: the exact injected text pasted back into a turn is
    // recognised and skipped rather than doubled.
    const pasted = decide(mainFacts(`ulw\n\n${message}`))
    expect(pasted).toEqual({ kind: 'skip', reason: 'already-injected-message' })
  })

  it('the session-level one-shot is GONE — a second `ulw` in one session re-arms (S-6)', async () => {
    // S-6 的**删除**（PR #10 评审 A-5）。初版有一道会话级一次性 WeakSet，理由是
    // 「同一条 ulw 消息会触发本会话的每一个 pre-step（268 步）」。该前提被宿主事实
    // 证伪：`payload.messages` 是 `inbox.claim(...)` 的返回值（dsh-agent-loop
    // lib:889,895），而 `claim`（lib:104-111）是破坏性 splice —— 一条用户消息**只
    // 在一个批次可见一次**。268 是单会话步数，不是同一条消息的重复可见次数。
    //
    // 上游 v4.19.4 hook.ts:23 的 `defaultModeUltraworkInjectedSessions` 只在
    // `detectedKeywords.length === 0` 的 default-mode 分支被读（hook.ts:120-121），
    // **关键词触发路径上上游没有任何会话闸**——删闸 = 对齐上游。
    //
    // 所以判定面**没有**任何会话级输入可传了：这不是「默认值恰好是 false」，而是
    // `KeywordStepFacts` 里那个字段已被删除。下面断言的是留下来的那个事实。
    expect(decide(mainFacts('ulw go')).kind).toBe('inject')
    expect(decide(mainFacts('ulw go')).kind).toBe('inject')
    // `KeywordStepFacts` 上再没有 `alreadyInjected` 这个键 —— 断言它的缺席，
    // 这样「有人又把会话闸加回来」会先红（TS 也会红，但运行期断言才是这条纪律）。
    expect(Object.keys(mainFacts('ulw go')).sort()).toEqual(
      ['config', 'descriptor', 'hasInject', 'promptTexts', 'sessionOrigin', 'teamSurfacePresent', 'texts'],
    )
    // 二次武装的**真实路径**：同一条 listener、同一个会话对象、两次 pre-step。
    // 这是评审点名要修的后果（初版把用户第二次敲的 ulw 静默吞掉了，只留一行 warn）。
    const injected: InjectedUserMessage[] = []
    const lines: string[] = []
    const listener = createKeywordDetectorListener({
      texts: TEXTS,
      config: resolveConfig(),
      log: (line) => lines.push(line),
    })
    const session = { header: { id: 'ses_main' } }
    const next = () => 'next'
    const inject = (m: InjectedUserMessage) => injected.push(m)
    await listener({ messages: [userMessage('ulw first')], agent: { session, inject } }, next)
    await listener({ messages: [userMessage('ulw again')], agent: { session, inject } }, next)
    expect(injected).toHaveLength(2)
    expect(injected[0]?.id).not.toBe(injected[1]?.id)
    expect(lines.filter((line) => line.includes('injected [ultrawork]'))).toHaveLength(2)
    // 旧闸留下的那条 skip 日志**不再存在**——「除 ① 号外每个 reason 一行」的纪律
    // 不会因为删闸而少一行可观测面（被删的是那条 reason 本身）。
    expect(lines.some((line) => line.includes('session-one-shot'))).toBe(false)
  })

  it('a batch is judged per message: an earlier keyword still arms under a later plain steer', () => {
    // PR #10 评审 A-7 的**原始场景**：用户先敲「ulw 做 X」，同批又追一句无关的
    // 「顺便做 Y」。claim 批次 = next-step 全部 + next-turn 一条，所以多条 user
    // 消息同批可达；旧实现倒序取**最后一条**即 return，于是这里漏武装。上游的
    // `chat.message` 是逐条触发的，所以逐条判定才是对齐面。
    const merged = decide(batchFacts(['ulw 做 X', '顺便做 Y']))
    expect(merged.kind).toBe('inject')
    expect(merged.kind === 'inject' && merged.types).toEqual(['ultrawork'])
    // 反向：后一条才是关键词时同样武装（旧实现在这里本来就是对的，回归要钉住）。
    expect(decide(batchFacts(['顺便做 Y', 'ulw 做 X'])).kind).toBe('inject')
    // 整批都没有关键词 → 仍然是 no-keyword（逐条不是「有一条就算」）。
    expect(decide(batchFacts(['顺便做 Y', '还有这个']))).toEqual({ kind: 'skip', reason: 'no-keyword' })
  })

  it('two candidates hitting DIFFERENT keywords merge into ONE injection, deduped by type', () => {
    const both = decide(batchFacts(['ulw 做 X', 'hyperplan 那个设计']))
    expect(both.kind).toBe('inject')
    if (both.kind !== 'inject') return
    expect(both.types).toEqual(['ultrawork', 'hyperplan'])
    // 一次注入、一份每个 type：正文里两个 tag 各出现一次。
    expect(both.text).toContain('<ultrawork-mode>')
    expect(both.text).toContain('<hyperplan-mode>')
    expect(both.text.match(/<ultrawork-mode>/g)).toHaveLength(1)
    expect(both.text.match(/<hyperplan-mode>/g)).toHaveLength(1)
    // 同 type 命中两条 → 只注入一份。
    const twice = decide(batchFacts(['ulw 做 X', '再 ulw 一次']))
    expect(twice.kind === 'inject' && twice.types).toEqual(['ultrawork'])
    expect(twice.kind === 'inject' && (twice.text.match(/<ultrawork-mode>/g) ?? []).length).toBe(1)
    // 跨条组合抑制：组合正文**逐字包含** ultrawork 正文，所以「一条命中 ultrawork、
    // 另一条命中组合」必须只剩组合，否则一次注入里会有两份 ultrawork 正文。
    const crossCombo = decide(batchFacts(['ulw 做 X', 'hyperplan ulw 一起']))
    expect(crossCombo.kind === 'inject' && crossCombo.types).toEqual(['hyperplan-ultrawork'])
    expect(crossCombo.kind === 'inject' && (crossCombo.text.match(/<ultrawork-mode>/g) ?? []).length).toBe(1)
  })

  it('the message-level gate applies per candidate — one pasted body does not veto another message', () => {
    // ① 号幂等逐字保留（上游 hook.ts:31-36），但**逐条**应用：一条消息里已带的
    // 正文只压制它自己那次命中，不连坐同批另一条散文触发的同 type 注入。
    const hits = detectKeywordsWithMessages('ulw', { texts: TEXTS, agentName: undefined }, resolveConfig())
    const message = hits[0]?.message ?? ''
    expect(filterAlreadyInjectedKeywords(hits, `please do this ulw ${message} thanks`)).toEqual([])
    expect(filterAlreadyInjectedKeywords(hits, 'please do this ulw thanks')).toHaveLength(1)
    // Through the decision: the exact injected text pasted back into a turn is
    // recognised and skipped rather than doubled.
    expect(decide(mainFacts(`ulw\n\n${message}`)))
      .toEqual({ kind: 'skip', reason: 'already-injected-message' })
    // …and the per-candidate form: the pasted body lives in candidate 1, candidate
    // 2 is fresh prose that also asks for ultrawork → it still arms, once.
    const perCandidate = decide(batchFacts([`ulw ${message}`, 'ulw again please']))
    expect(perCandidate.kind).toBe('inject')
    expect(perCandidate.kind === 'inject' && perCandidate.types).toEqual(['ultrawork'])
  })
})

// ═══════════ ⑥ 注入面 ═══════════════════════════════════════════════════════

describe('P4-T12 ⑥ the injected text is the vendored body, and the listener never blocks a step', () => {
  it('the ultrawork body carries the banner, the vendor text and the roster note', () => {
    const message = buildUltraworkMessage({ texts: TEXTS, agentName: 'sisyphus' })
    // Shape = 载体注记 + vendor 正文（+ 名册尾注）。The vendor body is delivered
    // AS-IS and is self-delimiting: it opens with `<ultrawork-mode>` and closes
    // with `</ultrawork-mode>` on its own. Adding another pair here (as an
    // earlier draft did) would nest two identically named tags in front of the
    // model, so the wrapper is deliberately absent — and these two assertions
    // are what notice if a vendor update drops it.
    expect(message.startsWith(ULTRAWORK_CARRIER_NOTE)).toBe(true)
    expect(TEXTS.ultrawork).toMatch(/^<ultrawork-mode>/)
    expect(TEXTS.ultrawork).toMatch(/<\/ultrawork-mode>\s*$/)
    // The body follows the note verbatim, and the tag pair is still unique to it.
    expect(message).toContain(COPY.ultrawork)
    expect(message.endsWith(`</ultrawork-mode>\n\n${ROSTER_TAIL_NOTE}`)).toBe(true)
    expect(message.split('</ultrawork-mode>')).toHaveLength(2)
    expect(message).toContain(ULTRAWORK_BANNER_LINE)
    expect(message).toContain(COPY.ultrawork)
    // The reviewer narrowing (S-2): the vendor body names two agents the roster
    // does not have, and the tail note maps them to the two that exist.
    for (const literal of UNMAPPED_REVIEWER_LITERALS) {
      expect(ultraworkVendor, literal).toContain(literal)
      expect(message, literal).toContain(literal)
    }
    expect(ROSTER_TAIL_NOTE).toContain('plan-consultant')
    expect(ROSTER_TAIL_NOTE).toContain('plan-reviewer')
    // No frontmatter leaked into the model-facing text.
    expect(message).not.toContain('short-description:')
    expect(message).not.toContain('metadata:')
  })

  it('the ultrawork carrier note registers all THREE notepad differences', () => {
    // MAJOR-3: the task book asks for the notepad / mktemp differences to be
    // **registered**. Each of the three is asserted against a fact that is
    // checkable, not just present — a note that merely *mentions* a difference
    // is not a registered difference.
    // (1) LOCATION — the vendor body writes to $TMPDIR; the durable convention
    //     here is the workspace-local notepad dir, same as the ulw-execute
    //     precedent. Assert the note names BOTH and the vendor line it corrects.
    expect(ultraworkVendor).toContain('mktemp -t ulw-')
    expect(ULTRAWORK_CARRIER_NOTE).toContain('$TMPDIR')
    expect(ULTRAWORK_CARRIER_NOTE).toContain('.omo/notepads/')
    expect(ULTRAWORK_CARRIER_NOTE).toContain('mkdir -p .omo/notepads')
    expect(ULTRAWORK_CARRIER_NOTE).toContain('mktemp -p .omo/notepads')
    // The workspace-local dir really is the convention (the precedent constant).
    expect(NOTEPAD_DIR_SEGMENTS).toEqual(['.omo', 'notepads'])
    // (2) READ-BACK — the note must route the notepad read through the read tool,
    //     because `cat` is what the guardrail advises against here.
    expect(ULTRAWORK_CARRIER_NOTE).toContain('bash-file-read-guard')
    expect(ULTRAWORK_CARRIER_NOTE).toContain('read(')
    expect(ULTRAWORK_CARRIER_NOTE).toContain('not `cat`')
    // …and the vendor body really does demand that read-back, which is the
    // workflow the note is protecting (the phrase wraps a line in the vendor
    // file too, hence `flat`).
    expect(flat(ULTRAWORK_CARRIER_NOTE)).toContain('"Read the WHOLE notepad"')
    expect(flat(ultraworkVendor)).toContain('read the WHOLE notepad FIRST before any other action')
    // (3) FORM — ⚠️ the first draft of this note claimed `mktemp -t` "fails with
    //     too few arguments" under GNU coreutils. That was FALSE: GNU keeps `-t`
    //     and marks it [deprecated]; the slash-free vendor template satisfies its
    //     constraint and it exits 0. Verified on this host:
    //       $ T=$(mktemp -t ulw-$(date +%Y%m%d-%H%M%S).XXXXXX.md); echo $? $T
    //       0 /tmp/ulw-20261001-030916.9gmSGQ.md
    //       $ man mktemp | grep -A2 '^ *-t'   →  … [deprecated]
    //     So the assertions below are (a) the true claim is present and (b) the
    //     false claim is GONE — the second half matters more, because a stale
    //     wrong statement in model-facing text is worse than no statement.
    expect(flat(ULTRAWORK_CARRIER_NOTE)).toContain('`mktemp -t` still works here')
    expect(flat(ULTRAWORK_CARRIER_NOTE)).toContain('[deprecated], not removed')
    expect(flat(ULTRAWORK_CARRIER_NOTE)).toContain('exits 0')
    expect(flat(ULTRAWORK_CARRIER_NOTE)).toContain('NOT a syntax error')
    // The real point of (3): `-t` cannot choose the destination, `-p` can.
    expect(flat(ULTRAWORK_CARRIER_NOTE)).toContain('cannot do is choose the destination')
    expect(flat(ULTRAWORK_CARRIER_NOTE)).toContain('`-p <dir>` is the form that takes a directory')
    for (const falseClaim of ['too few arguments', 'is BSD. Under GNU', 'does not exist', '`-t` 前缀形式在 GNU']) {
      expect(ULTRAWORK_CARRIER_NOTE, falseClaim).not.toContain(falseClaim)
    }
    // The note must therefore keep pointing (1) at `-p`, which is the fix for the
    // location difference rather than a syntax patch.
    expect(ULTRAWORK_CARRIER_NOTE).toContain('mktemp -p .omo/notepads')
    // …and every one of the three must carry its falsifier, so a future reader can
    // check the note instead of trusting it (the style rule the note states).
    for (const falsifier of ['man mktemp', 'echo $TMPDIR', 'bash-read-guard-warned', 'NOTEPAD_DIR_SEGMENTS']) {
      // The falsifiers live in the doc comment, not in the model-facing text.
      expect(flat(MESSAGES_SOURCE), falsifier).toContain(falsifier)
    }
    // The note is a declaration, not a rewrite: the vendor instruction is still
    // present verbatim in the delivered text.
    const delivered = buildUltraworkMessage({ texts: TEXTS, agentName: 'sisyphus' })
    expect(delivered).toContain('mktemp -t ulw-')
    // It rides on the ultrawork side only — the combo carries it too (same body),
    // and the hyperplan side is governed by its OWN note (team tools), not this one.
    //
    // P5-T19（第三轮评审 MAJOR-3）：本条**反转**——上一轮这里断言注记**不含**
    // `team_create`（P4 时代的分工：team 是 hyperplan 注记的事）。但 ultrawork
    // 的正文 `SKILL.md:373-393` 自己就教 team 词汇（`category | subagent_type`、
    // `task_send`、`team_run_id`、`task_create/...`），而 keyword 注入面此前
    // 没有翻译它。现在 ultrawork 注记自带一段 team 形状声明（与
    // `omo-commands` 的 `TEAM_SURFACE_SHAPES_NOTE` 逐字相同）。
    expect(ULTRAWORK_CARRIER_NOTE).toContain(ULTRAWORK_TEAM_CARRIER_NOTE)
    expect(ULTRAWORK_CARRIER_NOTE).toContain('`team_run_id` is spelled `teamRunId`')
    expect(buildHyperplanMessage({ texts: TEXTS, agentName: 'sisyphus' })).not.toContain(ULTRAWORK_CARRIER_NOTE)
  })

  it('the hyperplan body declares the carrier gap instead of naming a dead tool', () => {
    // S-7. The vendored hyperplan body is built on `team_create` / `task_send`,
    // which have no DSH equivalent. The body stays verbatim; a carrier note
    // states the mapping, and the upstream "enable team_mode.enabled in
    // ~/.config/opencode/…" tail is NOT reproduced (that config surface does not
    // exist in this deployment — P4-T1 flagged the path inconsistency).
    const message = buildHyperplanMessage({ texts: TEXTS, agentName: 'sisyphus' })
    expect(message).toContain(HYPERPLAN_BANNER_LINE)
    expect(message).toContain(COPY.hyperplan)
    expect(message).toContain('`team_create`')
    expect(message).toContain('`task_send`')
    expect(message).toContain('`team_delete`')
    // P5-T16（第二轮评审 MAJOR-4 同族）：注记里那句「NO equivalent in this
    // deployment」在 Phase 5 之后是**假话**——team 面已经落地，且 OMO 的
    // category 词表在本部署解析不出来。注记现在给出真实的词汇翻译。
    //
    // P5-T24（第六轮 MINOR-1 的同类漏网）：在场断言必须是**条件句**——这条 note
    // 在 team 面缺席的会话里也会被注入（keyword 闸只过滤 type='team'）。
    expect(message).toContain('IF THIS DEPLOYMENT HAS THE TEAM SURFACE')
    expect(message).not.toContain('THIS DEPLOYMENT HAS A TEAM SURFACE —')
    expect(message).toContain('team_send_message(teamRunId=<id>')
    expect(message).toContain('`team_run_id` becomes `teamRunId`')
    expect(message).toContain('`quick` and `deep` are the only two')
    expect(message).toContain('no `team_run_id`')
    expect(message).not.toContain('team_mode.enabled')
    expect(message).not.toContain('.config/opencode/')
    // The body really does name the team tools (that is why the note is needed).
    expect(hyperplanVendor).toContain('team_create')
  })

  it('the combo body is the verbatim wrapper + the ultrawork body only', () => {
    // Upstream getHyperplanUltraworkMessage = BANNER + "\n\n" + ultrawork.
    const message = buildHyperplanUltraworkMessage({ texts: TEXTS, agentName: 'sisyphus' })
    expect(message.startsWith(COMBO_BANNER_PREFIX)).toBe(true)
    expect(message).toContain(COPY.ultrawork)
    expect(message).not.toContain('<hyperplan-mode>')
    expect(message).not.toContain(COPY.hyperplan)
  })

  it('the roster tail note is suppressed inside a reviewer seat, added elsewhere', () => {
    // Inside plan-consultant/plan-reviewer the note would be self-referential
    // noise ("the reviewer seat is plan-consultant" said BY plan-consultant).
    expect(needsRosterNote('plan-consultant')).toBe(false)
    expect(needsRosterNote('plan-reviewer')).toBe(false)
    expect(needsRosterNote('sisyphus')).toBe(true)
    expect(needsRosterNote(undefined)).toBe(true)
    expect(buildUltraworkMessage({ texts: TEXTS, agentName: 'plan-reviewer' }))
      .not.toContain(ROSTER_TAIL_NOTE)
    expect(buildUltraworkMessage({ texts: TEXTS, agentName: 'plan-reviewer' }).endsWith('</ultrawork-mode>'))
      .toBe(true)
    // …and the hyperplan body, which this port DOES wrap (its vendor file has
    // no tag of its own), is wrapped exactly once.
    const hyperplan = buildHyperplanMessage({ texts: TEXTS, agentName: 'plan-reviewer' })
    expect(hyperplan.startsWith('<hyperplan-mode>')).toBe(true)
    expect(hyperplan.split('</hyperplan-mode>')).toHaveLength(2)
    expect(TEXTS.hyperplan).not.toContain('<hyperplan-mode>')
  })

  it('the injected text ends with the upstream separator, joined by blank lines', () => {
    const decision = decide(mainFacts('hyperplan ulw now'))
    expect(decision.kind).toBe('inject')
    if (decision.kind !== 'inject') return
    expect(decision.text.endsWith('\n\n---\n')).toBe(true)
    // ⚠️ A-4（PR #10）：组合模式也前置了载体注记（`ULTRAWORK_CARRIER_NOTE`，
    // messages.ts 的 `buildHyperplanUltraworkMessage`），所以 banner 与
    // `<ultrawork-mode>` 之间的**直接邻接**已被注记打断。断言写成从真实注记常量
    // 拼出来的形状，而不是硬编码 `banner\n\n<ultrawork-mode>`——后者会在注记存在
    // 时必然红，而它本来的用意只是「组合体是 banner + ultrawork 正文」。
    expect(decision.text.startsWith(`${COMBO_BANNER_PREFIX}\n\n${ULTRAWORK_CARRIER_NOTE}\n\n<ultrawork-mode>`))
      .toBe(true)
    // Only ONE body: the two standalone bodies are suppressed (⑤), and the
    // vendored ultrawork body is not double-wrapped.
    expect(decision.text.match(/<ultrawork-mode>/g)).toHaveLength(1)
    expect(decision.text).not.toContain('<hyperplan-mode>')
  })

  it('the listener injects ONCE per claimed BATCH, always calls next, and never throws', async () => {
    const lines: string[] = []
    const listener = createKeywordDetectorListener({ texts: TEXTS, config: resolveConfig(), log: (line) => lines.push(line) })
    const injected: InjectedUserMessage[] = []
    const session: object = {}
    const payload = {
      messages: [userMessage('ulw build the thing')],
      agent: { session, inject: (message: InjectedUserMessage) => { injected.push(message) } },
    }
    let nextCalls = 0
    const next = () => { nextCalls += 1; return 'next' }
    // ONE pre-step, ONE claimed batch → ONE injection. The real host cannot
    // deliver this batch twice: `inbox.claim` splices it out destructively
    // (dsh-agent-loop lib:104-111), so one user message is seen in exactly one
    // pre-step. That — not a session gate — is what makes "one message arms
    // once" true, and it is why S-6's gate could be deleted.
    expect(await listener(payload, next)).toBe('next')
    expect(nextCalls).toBe(1)
    expect(injected).toHaveLength(1)
    // …and ONE batch holding the SAME keyword three times is still ONE injection
    // (F-3 merges by type), so even a maximally redundant batch cannot multiply
    // the 30 KB body.
    const agent = { session, inject: (message: InjectedUserMessage) => { injected.push(message) } }
    for (let step = 0; step < 2; step += 1) {
      expect(await listener({ ...payloadWithBatch('ulw build the thing', 'ulw build it', 'now ulw please'), agent }, next))
        .toBe('next')
      expect(await listener({
        messages: [userMessage('ulw build the thing')],
        agent,
      }, next)).toBe('next')
    }
    expect(nextCalls).toBe(5)
    expect(injected).toHaveLength(5)
    // Every injection carries its own id, so the inbox's pending-uniqueness check
    // (BLOCKER-1 below) never fires on a re-arm.
    expect(new Set(injected.map((m) => m.id)).size).toBe(5)
    // ⚠️ BLOCKER-1: the payload is a **UserMessage object**, not a bare string.
    // dsh-agent's signature is `inject(message: UserMessage)`; dsh-agent-loop
    // reads `message.id` for pending uniqueness (lib:192-194), so a bare string
    // carries id `undefined` and the second injection throws
    // `message "undefined" is already pending`. Assert the whole shape.
    const message = injected[0]
    expect(message?.role).toBe('user')
    expect(message?.source).toEqual({ kind: 'omo-keyword-detector', plugin: KEYWORD_DETECTOR_PLUGIN, form: 'instructions' })
    // `source.plugin` is the PACKAGE name, not this hook's id (same as the
    // ulw-execute / guardrail carriers).
    expect(KEYWORD_DETECTOR_PLUGIN).toBe('omo-hooks')
    expect(KEYWORD_DETECTOR_ID).toBe('keyword-detector')
    expect(Array.isArray(message?.content)).toBe(true)
    expect(message?.content).toHaveLength(1)
    expect(message?.content[0]?.type).toBe('text')
    expect(message?.content[0]?.text.endsWith('\n\n---\n')).toBe(true)
    // A fresh, non-empty id per injection (uuid shape).
    expect(message?.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
    expect(typeof message?.id).not.toBe('undefined')
    expect(lines.filter((line) => line.includes('injected ['))).toHaveLength(5)
    // ⚠️ And the hook's OWN injected message, replayed back at it in the next
    // batch (which is exactly what the host does: `inject()` splices into
    // `next-step`, so the next pre-step claims it), is filtered out by the user
    // source gate — that is the other half of "no self-retrigger" (S-6 ①).
    lines.length = 0
    const echoed = injected[0]
    await listener({
      messages: [echoed, userMessage('nothing to see here')],
      agent: { session, inject: () => undefined },
    }, next)
    expect(lines.filter((line) => line.includes('injected ['))).toHaveLength(0)
    // …and that echo step logged nothing at all, because gate ① is the one reason
    // deliberately left unlogged (its "no user prose" case is the overwhelming
    // majority of pre-steps). The `'nothing to see here'` steer is real user
    // prose with no keyword, so the decision is `no-keyword`… which IS logged;
    // what must not appear is a second injection.

    // A throwing inject surface must NOT fail the step: fail open, still next().
    const boom = createKeywordDetectorListener({
      texts: TEXTS,
      config: resolveConfig(),
      log: (line) => lines.push(line),
    })
    const exploding = {
      messages: [userMessage('ulw go')],
      agent: { session: {}, inject: () => { throw new Error('inject exploded') } },
    }
    expect(await boom(exploding, next)).toBe('next')
    expect(lines.some((line) => line.includes('listener failed: Error: inject exploded'))).toBe(true)
  })

  it('two consecutive injections carry DISTINCT ids — the inbox uniqueness contract', () => {
    // The property the bare-string payload violated. dsh-agent-loop splices each
    // injected message into the inbox and then checks `message.id` against the
    // pending set (lib:192-194); a second injection with the same (or missing)
    // id throws `message "undefined" is already pending` and takes the step with
    // it. This test models that check rather than trusting the comment: it
    // simulates the host's pending set over a run with two different sessions and
    // asserts no id repeats.
    const seen = new Set<string>()
    const inject = (message: InjectedUserMessage) => {
      expect(seen.has(message.id)).toBe(false)
      seen.add(message.id)
    }
    for (let i = 0; i < 50; i += 1) inject(buildInjectionMessage(`body ${i}`))
    expect(seen.size).toBe(50)
    // …and the two-in-a-row case the hook actually produces (two batches, each
    // carrying its own `ulw` — upstream re-arms, so the hook may too): distinct
    // ids, so the inbox's pending-uniqueness check never throws.
    const first = buildInjectionMessage('same body')
    const second = buildInjectionMessage('same body')
    expect(first.id).not.toBe(second.id)
    // The text may repeat; only the id must not. (Both carry the same body, which
    // is exactly the shape that used to collide.)
    expect(first.content[0]?.text).toBe(second.content[0]?.text)
  })

  it('a FOUND descriptor is cached per session, and the seat matchers are prebuilt', async () => {
    // MINOR-5: pre-step fires per STEP (H-32 measured 268 steps in one session)
    // and `ownEvents()` returns a full copy of the event log each call, while the
    // identity face is constant for the life of the session. Assert the cache
    // actually bites — otherwise this is an optimisation nobody can regress.
    //
    // ⚠️ 前提（S-13 ②）：descriptor **只在 `header.origin === 'subagent'` 的会话
    // 上读**，所以夹具必须是子会话；主会话的零读断言在 S-13 的 describe 里。
    let ownEventsCalls = 0
    const session = subagentSession([{
      type: 'subagent/descriptor',
      data: { version: 3, mode: 'continuable', label: 'explore-1', persona: 'You are **omo-explore**.' },
    }])
    const countingSession = {
      ...session,
      ownEvents: () => { ownEventsCalls += 1; return (session as { ownEvents: () => unknown[] }).ownEvents() },
    }
    const lines: string[] = []
    const listener = createKeywordDetectorListener({ texts: TEXTS, config: resolveConfig(), log: (l) => lines.push(l) })
    const next = () => 'next'
    const payload = { messages: [userMessage('ulw go')], agent: { session: countingSession, inject: () => undefined } }
    for (let step = 0; step < 5; step += 1) await listener(payload, next)
    // T6-B2 计数口径：第一步 2 次（descriptor 缓存 miss 的 1 次 + `readChildIdentity`
    // 的 legacy persona 腿 1 次），两步之后**两条缓存都咬住** ⇒ 恒为 2。旧的 1 次是
    // 只有 descriptor 一条读面时的口径；新增的身份腿每会话读一次，正是这条缓存
    // （`seatIdentityCache`，只缓存 resolved）存在的理由——没有它这里是 1+5=6。
    expect(ownEventsCalls).toBe(2)
    // A second session gets its own read (the cache is keyed, not global-once).
    let otherCalls = 0
    const other = subagentSession([{ type: 'subagent/descriptor', data: { mode: 'continuable', label: 'other-1' } }])
    const countingOther = {
      ...other,
      ownEvents: () => { otherCalls += 1; return (other as { ownEvents: () => unknown[] }).ownEvents() },
    }
    for (let step = 0; step < 3; step += 1) {
      await listener({ messages: [userMessage('ulw go')], agent: { session: countingOther, inject: () => undefined } }, next)
    }
    // 这条 descriptor **没有 persona** ⇒ verdict 恒 `undecidable` ⇒ **按纪律不缓存**
    // 身份腿，每步重读一次（1 次 descriptor + 3 次身份腿）。这是**有意的**：
    // `undecidable` 可能是时序窗，缓存它就是把窗口冻成永久漏判。
    expect(otherCalls).toBe(4)
    // …and a payload with NO session object at all still works (main-session face).
    expect(await listener({ messages: [userMessage('ulw go')], agent: { inject: () => undefined } }, next)).toBe('next')
  })

  it('an agent without an inject surface skips with a NAMED reason, injects nothing', async () => {
    // MINOR-4: the reachability fix. `no-inject-surface` is a **reachable**
    // reason — a payload whose `agent` has no `inject` — and it is now covered
    // end-to-end through the listener, not just through the pure decision. The
    // non-object `inject` cases matter too: `inject: 'nope'` must read as absent,
    // not as a callable.
    const lines: string[] = []
    const listener = createKeywordDetectorListener({ texts: TEXTS, config: resolveConfig(), log: (l) => lines.push(l) })
    let nextCalls = 0
    const next = () => { nextCalls += 1; return 'next' }
    for (const agent of [{}, { session: {} }, { inject: 'not a function' }, { inject: null }]) {
      lines.length = 0
      expect(await listener({ messages: [userMessage('ulw go')], agent }, next)).toBe('next')
      expect(lines.filter((l) => l.includes('skipped: no-inject-surface')), JSON.stringify(agent)).toHaveLength(1)
      // Critically: a skipped-for-no-inject-surface step must NOT be recorded as
      // injected. If it were, the session would be marked done and a later
      // working step would silently never arm the mode.
      expect(lines.filter((l) => l.includes('injected ['))).toHaveLength(0)
    }
    expect(nextCalls).toBe(4)
  })

  it('a payload without an agent, or without an inject surface, injects nothing', () => {
    // The listener-level coverage of the no-inject path lives in
    // `an agent without an inject surface skips with a NAMED reason` above; this
    // one pins the *fact extraction* that feeds it — `inject` counts as present
    // only when it is a function, whatever the surrounding shape.
    for (const payload of [{}, { messages: [userMessage('ulw go')] }, { agent: {} }]) {
      expect(isInjectable(payload), JSON.stringify(payload)).toBe(false)
    }
    for (const agent of [
      { inject: () => undefined },
      { inject: () => undefined, session: {} },
      { inject: () => undefined, session: { ownEvents: () => [] } },
    ]) {
      expect(isInjectable({ agent }), JSON.stringify(agent)).toBe(true)
    }
    // A session alone is NOT an inject surface — the classic way to get this
    // wrong is to treat "we found the session" as "we can inject".
    expect(isInjectable({ agent: { session: { ownEvents: () => [] } } })).toBe(false)
    // …and the decision given those facts takes the named branch.
    expect(decide(mainFacts('ulw go', { hasInject: false })))
      .toEqual({ kind: 'skip', reason: 'no-inject-surface' })
    expect(decide(mainFacts('ulw go', { hasInject: true })).kind).toBe('inject')
  })
})

// ═══════════ ⑦ vendor 载体与降级 ═════════════════════════════════════════════

describe('P4-T12 ⑦ the vendor carrier is real, and a missing one degrades loudly', () => {
  it('the loader reads the REAL vendored bodies, frontmatter stripped (P5-T12: 三份)', () => {
    expect(loaded.ok).toBe(true)
    expect(TEXTS.ultraworkPath)
      .toBe('patches/omo-dsh/vendor/shared-skills/skills/ultrawork/SKILL.md')
    expect(TEXTS.hyperplanPath)
      .toBe('patches/omo-dsh/vendor/shared-skills/skills/hyperplan/SKILL.md')
    expect(TEXTS.teamPath)
      .toBe('patches/omo-dsh/vendor/prompts-team/prompts/mode/team.md')
    expect(TEXTS.ultrawork.length).toBeGreaterThan(1000)
    expect(TEXTS.hyperplan.length).toBeGreaterThan(1000)
    // team.md 是 615 B 的小正文（Q1b 实测锚），体量断言与两份 SKILL.md 分开。
    expect(TEXTS.team.length).toBeGreaterThan(300)
    // The body is the vendored file minus its frontmatter, trimmed.
    expect(TEXTS.ultrawork).toBe(stripFrontmatter(ultraworkVendor).trim())
    expect(TEXTS.hyperplan).toBe(stripFrontmatter(hyperplanVendor).trim())
    // team.md 无 frontmatter（首行 `[team-mode]`），stripFrontmatter 对它是
    // no-op；trim 剥尾部换行 = 上游 stripFinalLineFeed 同形。
    expect(TEXTS.team).toBe(stripFrontmatter(teamVendor).trim())
    expect(TEXTS.team.startsWith('[team-mode]')).toBe(true)
    expect(describeInstructionTexts(TEXTS))
      .toBe(`ultrawork=${TEXTS.ultraworkPath} (${TEXTS.ultrawork.length} chars) + `
        + `hyperplan=${TEXTS.hyperplanPath} (${TEXTS.hyperplan.length} chars) + `
        + `team=${TEXTS.teamPath} (${TEXTS.team.length} chars)`)
    // Frontmatter stripping is anchored to the LEADING block only.
    expect(stripFrontmatter('---\na: 1\n---\nbody\n---\nmore')).toBe('body\n---\nmore')
    expect(stripFrontmatter('no frontmatter here')).toBe('no frontmatter here')
  })

  it('the vendored files still carry the banner anchors this hook depends on', () => {
    // The drift guard for the whole narrowing: if a vendor update renames the
    // banner sentence, this test says so instead of the model silently
    // receiving a directive whose "first line must be X" no longer matches.
    expect(ultraworkVendor).toContain(`\`${ULTRAWORK_BANNER_LINE}\``)
    expect(hyperplanVendor).toContain(`"${HYPERPLAN_BANNER_LINE}"`)
    // P5-T12：team.md 的锚 = `[team-mode]` 标记行 + 它点名的工具面词。
    // `delegate_task`（N9 漂移）与 `completes or fails`（N1 空头指令）两串
    // **按逐字保真钉住**——漂移检测钉的是字节，这两串钉的是「已知矛盾仍在
    // deviations 的管辖内」：它们若从正文消失，说明正文被改写而非保真搬运。
    expect(teamVendor).toContain('[team-mode]')
    expect(teamVendor).toContain('NEVER substitute with delegate_task')
    expect(teamVendor).toContain('completes or fails a task')
  })

  it('a missing carrier degrades to a NAMED NOTE and injects nothing', () => {
    // The rule: never improvise instruction text. A missing vendor file means no
    // injection at all for the process lifetime, loudly.
    const decision = decide({ ...mainFacts('ulw go'), texts: undefined })
    expect(decision).toEqual({ kind: 'skip', reason: 'vendor-texts-unavailable' })
    const line = formatKeywordDetectorDegradedLine('missing vendor text X — no keyword will be injected')
    expect(line).toBe('[omo-hooks] keyword-detector: NOTE: keyword injection disabled — missing vendor text X — no keyword will be injected')
    // And the loader classifies the failure rather than throwing.
    const failure = loadInstructionTexts(() => { throw new Error('EACCES') })
    expect(failure.ok).toBe(false)
    if (failure.ok) return
    expect(failure.failures.every((entry) => entry.kind === 'unreadable' || entry.kind === 'missing')).toBe(true)
  })

  it('the diagnostic lines are greppable and carry the hook id', () => {
    expect(formatKeywordDetectorLine('injected [ultrawork] into explore-1 (12000 chars)'))
      .toBe('[omo-hooks] keyword-detector: injected [ultrawork] into explore-1 (12000 chars)')
    expect(KEYWORD_DETECTOR_ID).toBe('keyword-detector')
    // Every diagnostic the hook can emit names the hook — the cold-start /
    // probe greps anchor on this prefix.
    expect(formatKeywordDetectorLine('x').startsWith('[omo-hooks] keyword-detector: ')).toBe(true)
  })

  // ── A-8：诊断行里的调用方可控 label 必须剥控制字符 ────────────────────────
  //
  // `descriptor.label` 的来源是委派方的 `args.description`（dsh-tool-subagent 的
  // 工具入参）——**模型/用户可控的散文**。它曾经被逐字拼进 console.warn，于是
  // `\n` / `\x1b` 能伪造整行日志（下游 grep 锚 `[omo-hooks] keyword-detector:`
  // 会被骗）、把光标移到行首覆盖既有输出、用 CSI 改终端颜色。评审已逐条排除其他
  // 注入面：**只有这一行**。注入正文走 `agent.inject()` 的结构化载荷，不拼字符串。
  describe('A-8 a caller-controlled label cannot forge a diagnostic line', () => {
    it('the sanitizer strips C0/DEL and rewrites the 8-bit CSI introducer', () => {
      // undefined 透传（调用方据此打 'main session' 兜底标签）。
      expect(sanitizeDiagnosticLabel(undefined)).toBeUndefined()
      // 普通散文一个字符都不动——中文、空格、连字符、点号、引号全保留。
      expect(sanitizeDiagnosticLabel('explore-1')).toBe('explore-1')
      expect(sanitizeDiagnosticLabel('探查-只读 子会话')).toBe('探查-只读 子会话')
      expect(sanitizeDiagnosticLabel("it's fine")).toBe("it's fine")
      // 换行 / 回车 / 制表 / 退格 / ESC / DEL 全被摘掉。
      expect(sanitizeDiagnosticLabel('a\nb')).toBe('ab')
      expect(sanitizeDiagnosticLabel('a\r\nb')).toBe('ab')
      expect(sanitizeDiagnosticLabel('a\tb')).toBe('ab')
      expect(sanitizeDiagnosticLabel('a\x08b')).toBe('ab')
      expect(sanitizeDiagnosticLabel('a\x1bb')).toBe('ab')
      expect(sanitizeDiagnosticLabel('a\x00b')).toBe('ab')
      expect(sanitizeDiagnosticLabel('a\x7fb')).toBe('ab')
      // 8-bit 转义：`\x9b` 是 CSI 的等价写法，只删 C0 会漏掉它 → 换成一个可见
      // 中点，这样「这里曾经有过一个转义序列」在日志里仍看得见。
      expect(sanitizeDiagnosticLabel('a\x9b31mb')).toBe('a·31mb')
      // 整条都是控制字符 → undefined（而不是打出一串看不见的字符）。
      expect(sanitizeDiagnosticLabel('\n\r\x1b')).toBeUndefined()
      expect(sanitizeDiagnosticLabel('   ')).toBeUndefined()
      // 伪造的整行必须被压成单行：换行没了，所以下游日志里只剩**一行**，
      // 且那一行里除本 hook 自己的前缀外没有任何第二个锚点。
      const forged = '[omo-hooks] keyword-detector: injected [ultrawork] into ATTACKER'
      expect(sanitizeDiagnosticLabel(forged)).toBe(forged)
      expect(sanitizeDiagnosticLabel('x\n[omo-hooks] keyword-detector: injected [ultrawork] into ATTACKER'))
        .not.toContain('\n')
    })

    it('through the listener: the emitted line is ONE line with no escape sequences', async () => {
      const lines: string[] = []
      const listener = createKeywordDetectorListener({
        texts: TEXTS,
        config: resolveConfig(),
        log: (line) => lines.push(line),
      })
      const next = () => 'next'
      // 一个 continuable 子会话（身份可判定），label 来自调用方散文。
      const session = subagentSession([{
        type: 'subagent/descriptor',
        data: { version: 3, mode: 'continuable', label: 'evil\n\u001b[31mFAKE\u001b[0m', persona: 'You are **omo-explore**.' },
      }])
      // continuable 被 ⑥a 整跳 → 注入行不会出现。要看到注入行就得走能注入的
      // 形态：残余形态（descriptor 有、mode 不可识别，S-13 ④）。
      const residual = subagentSession([{
        type: 'subagent/descriptor',
        data: { version: 3, mode: 'not-a-mode', label: 'evil\n\u001b[31mFAKE\u001b[0m', persona: 'You are **omo-explore**.' },
      }])
      await listener({
        messages: [userMessage('ulw go')],
        agent: { session: residual, inject: () => undefined },
      }, next)
      const injected = lines.filter((line) => line.includes('injected ['))
      expect(injected).toHaveLength(1)
      const line = injected[0] ?? ''
      // 一行：无 \r / \n / ESC / 8-bit CSI。
      expect(line).not.toMatch(/[\r\n\u001b\u009b\u0000-\u001f\u007f]/)
      // 本 hook 自己的锚点只出现一次 —— 第二行/伪造段已被压平。
      expect(line.split('[omo-hooks] keyword-detector:')).toHaveLength(2)
      // 可读性：被剥掉 ESC 之后剩下的可打印字符仍在，读者知道是哪个会话
      // （`\u001b[31m` → `[31m`，因为被摘掉的只有那个转义**引导符**本身）。
      expect(line).toContain('evil')
      expect(line).toContain('FAKE')
      // 主会话的兜底标签仍然是 'main session'（label 缺席）。
      lines.length = 0
      await listener({ messages: [userMessage('ulw go')], agent: { inject: () => undefined } }, next)
      expect(lines.some((line) => line.includes('into main session ('))).toBe(true)
      // 顺带：continuable 子会话在 ⑥a 整跳时，label 根本不会被拼进任何行。
      lines.length = 0
      await listener({
        messages: [userMessage('ulw go')],
        agent: { session, inject: () => undefined },
      }, next)
      expect(lines.filter((line) => line.includes('skipped: background-session'))).toHaveLength(1)
      expect(lines.some((line) => line.includes('evil'))).toBe(false)
    })
  })
})

// ═══════════ ⑧ manifest 一致性 ══════════════════════════════════════════════

describe('P4-T12 ⑧ the manifest row describes exactly this implementation', () => {
  it('H-33 is the roster\'s keyword row, on the mode-A pre-step event', () => {
    const row = HOOK_MANIFEST.find((entry) => entry.id === 'keyword-detector')
    expect(row).toBeDefined()
    expect(row?.event).toBe('agent/pre-step')
    expect(row?.mode).toBe('A')
    // `ported` since P4-T13: listener + unit tests (P4-T12) + the e2e (P4-T13),
    // flipped as the 双侧同步 commit that also moves the coverage doc's §1.2
    // status cell. c14 fails in both directions if the two halves ever disagree.
    expect(row?.status).toBe('ported')
    // The scenario name, by contrast, IS settled: it points at the P4-T13
    // scenario that really exists. The pre-T13 forward promise
    // `keyword-mode-ultrawork` named a scenario that was never written.
    expect(row?.e2eScenario).toBe('ultrawork-keyword-injected')
  })

  it('the row counts 17 upstream files + 7 test files, and names no test as a source', () => {
    const row = HOOK_MANIFEST.find((entry) => entry.id === 'keyword-detector')
    expect(row?.upstreamFiles).toHaveLength(17)
    expect(row?.upstreamTestFiles).toHaveLength(7)
    // The N-03 rules the validator enforces, asserted here so the row's intent
    // is visible: no `.test.ts` in the source column, no `AGENTS.md` in either.
    expect(row?.upstreamFiles.filter((file) => file.endsWith('.test.ts'))).toEqual([])
    expect(row?.upstreamFiles.some((file) => file.endsWith('AGENTS.md'))).toBe(false)
    // The config schema (the KeywordType + config-field home) IS listed — it is
    // outside the hook directory but is genuinely part of this hook.
    expect(row?.upstreamFiles).toContain('packages/omo-opencode/src/config/schema/keyword-detector.ts')
    // …and the hyperplan directory files, so the six gates' provenance is whole.
    for (const file of [
      'packages/omo-opencode/src/hooks/keyword-detector/hook.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/detector.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/constants.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/ultrawork/source-detector.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/hyperplan/default.ts',
      'packages/omo-opencode/src/hooks/keyword-detector/team/default.ts',
    ]) {
      expect(row?.upstreamFiles, file).toContain(file)
    }
  })
})

// ═══════════ P5-T12 team 槽：命中 / 分面注入 / 成员侧不放行 / 幂等 / 配置 ══════

describe('P5-T12 team slot: the wired team keyword arms on the lead, verbatim', () => {
  it('a team-mode hit injects the vendored team.md verbatim, in its own face', () => {
    // 判定面的分面事实：纯 team 批次 `text` 为空串（不铸 detector 消息）、
    // `teamText` = 载体注记 + vendored 正文 + 分隔尾装置（Q-8 A1 的 kind 分面在
    // listener 段的注入断言里钉）。
    //
    // P5-T16（评审 MAJOR-4）：正文**逐字不变**，前面多一段**载体注记**
    // （TEAM_CARRIER_NOTE）——它就地拆弹 vendored 正文尾部那句指向本部署不存在的
    // 配置开关与宿主重启的死链。vendor 字节不动（注记在正文之外）。
    const decision = decide(mainFacts('please enter team mode now'))
    expect(decision.kind).toBe('inject')
    if (decision.kind !== 'inject') return
    expect(decision.types).toEqual(['team'])
    expect(decision.text).toBe('')
    expect(decision.teamText).toBe(`${TEAM_CARRIER_NOTE}\n\n${TEXTS.team}\n\n${INJECTION_SEPARATOR}\n`)
    // 逐字：vendored 正文原样在场（首行仍是 `[team-mode]` 标记行，无包装）。
    expect(decision.teamText?.includes(TEXTS.team)).toBe(true)
    expect(decision.teamText?.endsWith(`---\n`)).toBe(true)
  })

  it('P5-T16 the carrier note defuses the dead "team_mode.enabled + restart opencode" instruction', () => {
    // 评审 MAJOR-4 的核心诉求：vendored team.md 的最后一句指向本部署**没有**的
    // 配置键与宿主重启。注记必须就地回答那句死链，且**不得**再复述那个键名。
    expect(TEXTS.team).toContain('team_mode.enabled=true')
    expect(TEAM_CARRIER_NOTE).toContain('team_mode.enabled=true')
    expect(TEAM_CARRIER_NOTE).toContain('THE SWITCH IS THE TOOL SURFACE, NOT A FLAG')
    expect(TEAM_CARRIER_NOTE).toContain('The live `team_*` tool surface IS the switch')
    // N9 / N1 两条已登记 deviation 在注记里就地拆弹（vendor 正文保真不动）。
    expect(TEAM_CARRIER_NOTE).toContain('`delegate_task` IS NOT A TOOL NAME HERE')
    expect(TEAM_CARRIER_NOTE).toContain('`status:"failed"` IS NOT A TASK STATE HERE')
  })

  it('P5-T16 the presence gate: no team surface ⇒ the team body is NOT injected', () => {
    // 载体不在场（omo-team 未挂载 / 某枚工具行注册 FAILED）⇒ 撤掉 team 命中，
    // 不注入那段正文（否则就是一条死指令）。reason 独立于 `no-keyword`——
    // 「命中了但没有等价载体」与「压根没命中」是两回事，日志必须能分辨。
    const decision = decide(mainFacts('please enter team mode now', { teamSurfacePresent: false }))
    expect(decision).toEqual({ kind: 'skip', reason: 'team-surface-absent' })
    // 混合批次：team 撤掉，其余照常（不连坐）。
    const mixed = decide(mainFacts('ulw and team mode together', { teamSurfacePresent: false }))
    expect(mixed.kind).toBe('inject')
    if (mixed.kind !== 'inject') return
    expect([...mixed.types]).toEqual(['ultrawork'])
    expect(mixed.text.length).toBeGreaterThan(0)
    expect(mixed.teamText).toBeUndefined()
  })

  it('the pattern variants hit, and the near-misses do not', () => {
    for (const text of ['team mode', 'team_mode', 'team-mode', 'TEAM MODE', 'switch to Team_Mode please']) {
      expect(TEAM_PATTERN.test(text), text).toBe(true)
      expect(decide(mainFacts(text)).kind, text).toBe('inject')
    }
    for (const text of ['the team is here', 'team modes', 'modes', 'my team']) {
      expect(TEAM_PATTERN.test(text), text).toBe(false)
      expect(decide(mainFacts(text)), text).toEqual({ kind: 'skip', reason: 'no-keyword' })
    }
    // 剥壳闸同样管 team：代码壳里的关键词不武装（与 ultrawork 同一道闸）。
    expect(decide(mainFacts('run `team mode` inside a fence mention')))
      .toEqual({ kind: 'skip', reason: 'no-keyword' })
  })

  it('team + ultrawork in one prompt arm TWO faces: detector message + team message', () => {
    // 分面注入的判定面：types 全序保留、两段正文各自非空。
    const decision = decide(mainFacts('ulw and team mode together'))
    expect(decision.kind).toBe('inject')
    if (decision.kind !== 'inject') return
    expect([...decision.types].sort()).toEqual(['team', 'ultrawork'])
    expect(decision.text.length).toBeGreaterThan(0)
    expect(decision.text).toContain('<ultrawork-mode>')
    expect(decision.teamText).toBe(`${TEAM_CARRIER_NOTE}\n\n${TEXTS.team}\n\n${INJECTION_SEPARATOR}\n`)
    // 组合抑制不碰 team：combo + team 同臂，combo 吞掉独立 ultrawork 而已。
    const combo = decide(mainFacts('hyperplan ulw plus team mode'))
    expect(combo.kind === 'inject' && [...combo.types].sort()).toEqual(['hyperplan-ultrawork', 'team'])
    if (combo.kind === 'inject') {
      expect(combo.text.match(/<ultrawork-mode>/g) ?? []).toHaveLength(1)
    }
  })

  it('the listener stamps the two kinds apart and mints one fresh id per message', async () => {
    const injected: InjectedUserMessage[] = []
    const lines: string[] = []
    const listener = createKeywordDetectorListener({
      texts: TEXTS,
      config: resolveConfig(),
      log: (line) => lines.push(line),
      // P5-T16（评审 MAJOR-4）：载体在场 ⇒ team 槽放行。
      readTeamSurfacePresent: () => true,
    })
    const next = () => 'next'
    const session = { header: { id: 'ses_team_lead' } }
    const inject = (m: InjectedUserMessage) => injected.push(m)
    await listener({ messages: [userMessage('go ultrawork now')], agent: { session, inject } }, next)
    await listener({ messages: [userMessage('engage team mode')], agent: { session, inject } }, next)
    await listener({ messages: [userMessage('ulw + team mode in one go')], agent: { session, inject } }, next)
    // 三 turns → 4 条消息（1 detector + 1 team + 混合 turn 两条）。
    expect(injected).toHaveLength(4)
    const kinds = injected.map((m) => m.source.kind)
    expect(kinds).toEqual(['omo-keyword-detector', 'omo-team-keyword', 'omo-keyword-detector', 'omo-team-keyword'])
    // team 消息的正文带载体注记 + vendored 正文（首行仍是 `[team-mode]` 标记行）；
    // detector 消息永远不带它（分面干净）。
    expect(injected.filter((m) => m.source.kind === 'omo-team-keyword')
      .every((m) => m.content[0]?.text.includes(TEAM_CARRIER_NOTE)
        && m.content[0]?.text.includes(TEXTS.team))).toBe(true)
    expect(injected.filter((m) => m.source.kind === 'omo-keyword-detector')
      .every((m) => !m.content[0]?.text.includes('[team-mode]'))).toBe(true)
    // 每条新铸 id（宿主 pending 唯一性校验的生存面）。
    expect(new Set(injected.map((m) => m.id)).size).toBe(4)
    // 审计行：team-only 一行、混合一行（types 全序 ultrawork 在前，表序）；
    // char 数是两面之和（混合行的 char 必然 > team 正文自身长度）。
    expect(lines.filter((line) => line.includes('injected [team] into')).length).toBe(1)
    expect(lines.filter((line) => line.includes('injected [ultrawork, team]')
      || line.includes('injected [team, ultrawork]')).length).toBe(1)
  })

  it('P5-T16 the listener drops the team face when the carrier is absent', async () => {
    // 载体缺席 ⇒ 只铸 detector 消息；team 命中被撤掉（一条 `team-surface-absent`
    // 具名日志，不静默）。
    const injected: InjectedUserMessage[] = []
    const lines: string[] = []
    const listener = createKeywordDetectorListener({
      texts: TEXTS,
      config: resolveConfig(),
      log: (line) => lines.push(line),
      readTeamSurfacePresent: () => false,
    })
    const next = () => 'next'
    const session = { header: { id: 'ses_team_lead' } }
    const inject = (m: InjectedUserMessage) => injected.push(m)
    await listener({ messages: [userMessage('engage team mode')], agent: { session, inject } }, next)
    expect(injected).toHaveLength(0)
    expect(lines.some((line) => line.includes('team-surface-absent'))).toBe(true)
    // 对照：载体在场 ⇒ 铸一条 team 消息。
    const present: InjectedUserMessage[] = []
    const presentListener = createKeywordDetectorListener({
      texts: TEXTS,
      config: resolveConfig(),
      log: () => undefined,
      readTeamSurfacePresent: () => true,
    })
    await presentListener(
      { messages: [userMessage('engage team mode')], agent: { session, inject: (m: InjectedUserMessage) => present.push(m) } },
      next,
    )
    expect(present).toHaveLength(1)
    expect(present[0]!.source.kind).toBe('omo-team-keyword')
  })

  it('the member side is NOT released (Q-8): every child shape skips the team hit', async () => {
    // 六具名 skip 链的 team 面：continuable 成员 ⑥a、one-shot ⑥'、残余形态
    // ⑥b ——三种子会话形态，team 命中全部不武装。
    expect(decide(mainFacts('team mode', { sessionOrigin: 'subagent' })))
      .toEqual({ kind: 'skip', reason: 'subagent-identity-undecidable' })
    expect(decide(mainFacts('team mode', {
      sessionOrigin: 'subagent',
      descriptor: { found: true, mode: 'continuable', persona: 'You are **omo-atlas**, a teammate.', label: 'atlas-1' },
    }))).toEqual({ kind: 'skip', reason: 'background-session' })
    // 残余形态 = descriptor 在场而 mode 归一为 undefined（filters.ts:177 的
    // 归一化：非两个字面量的 mode 一律 undefined）——类型面如实取 undefined。
    expect(decide(mainFacts('team mode', {
      sessionOrigin: 'subagent',
      descriptor: { found: true, mode: undefined, persona: 'You are **omo-atlas**, a teammate.', label: 'atlas-1' },
    }))).toEqual({ kind: 'skip', reason: 'subagent-keyword-filtered' })
    // 对照：同一子会话形态命中 ultrawork 仍放行（⑥b 的白名单没被 team 接线碰坏）。
    expect(decide(mainFacts('ulw now', {
      sessionOrigin: 'subagent',
      descriptor: { found: true, mode: undefined, persona: 'You are **omo-atlas**, a teammate.', label: 'atlas-1' },
    })).kind).toBe('inject')
  })

  it('config disables the team slot through the same surface as the other types', () => {
    // disabled_keywords=team → 命中清空（no-keyword）；只禁 team 不伤 ultrawork。
    const teamDisabled = resolveConfig({ disabledKeywords: ['team'] })
    expect(decide(mainFacts('team mode', { config: teamDisabled })))
      .toEqual({ kind: 'skip', reason: 'no-keyword' })
    expect(decide(mainFacts('ulw go', { config: teamDisabled })).kind).toBe('inject')
    // 禁 ultrawork 不伤 team（分面对称）。
    const ulwDisabled = resolveConfig({ disabledKeywords: ['ultrawork'] })
    expect(decide(mainFacts('team mode', { config: ulwDisabled })).kind).toBe('inject')
    // snake_case 覆盖面在 readConfigOverride 归一（resolveConfig 只认驼峰——
    // 两枚各按各的契约，逐字对照上面的 readConfigOverride 实现）。
    expect(readConfigOverride({ get: () => ({ keywordDetector: { disabled_keywords: ['team'] } }) } as never)?.disabledKeywords)
      .toEqual(['team'])
  })

  it('message-level idempotency covers the team body: a pasted team.md does not re-arm', () => {
    const injectedOnce = decide(mainFacts('enter team mode'))
    expect(injectedOnce.kind === 'inject' && injectedOnce.teamText !== undefined).toBe(true)
    if (injectedOnce.kind !== 'inject') return
    // 把注入正文原样贴回下一条用户消息 → ① 号幂等逐条压制（teamText 命中
    // 自身的 message 级判据：正文已在文本里）。
    const pasted = decide(mainFacts(`previous turn said: ${injectedOnce.teamText} — continue`))
    expect(pasted).toEqual({ kind: 'skip', reason: 'already-injected-message' })
    // 但同批另一条没带正文的散文不连坐（逐条纪律，ultrawork 先例同形）。
    const batch = decide(batchFacts([`previous turn said: ${injectedOnce.teamText}`, 'also enter team mode']))
    expect(batch.kind).toBe('inject')
  })

  it('buildTeamInjectionMessage is the team face; buildInjectionMessage stays detector-only', () => {
    // tripwire 同族：detector builder 的 kind 不许被 team 接线碰坏。
    expect(buildTeamInjectionMessage('x').source.kind).toBe(TEAM_KEYWORD_INJECTION_KIND)
    expect(buildInjectionMessage('probe').source.kind).toBe('omo-keyword-detector')
    expect(buildTeamInjectionMessage('x').source.plugin).toBe(KEYWORD_DETECTOR_PLUGIN)
    expect(buildTeamInjectionMessage('x').source.form).toBe('instructions')
    expect(buildTeamInjectionMessage('a').id).not.toBe(buildTeamInjectionMessage('a').id)
  })
})

// ── helpers referenced by ⑥ ─────────────────────────────────────────────────

/**
 * Collapses all whitespace runs to single spaces. The carrier notes are
 * hard-wrapped arrays of lines (readability for the model), so a phrase that
 * spans a wrap boundary needs this to be matched on its words rather than on
 * the current line-wrapping choice — which is presentation, not contract.
 */
function flat(text: string): string {
  return text.replace(/\s+/g, ' ')
}

/** True when the payload carries a usable `agent.inject` surface. */
function isInjectable(payload: unknown): boolean {
  return typeof (payload as { agent?: { inject?: unknown } } | null)?.agent?.inject === 'function'
}

// ═══════════════════════════════════════════════════════════════════════════
// P6.5-T6-B2 — 席位判定迁移到 readChildIdentity（preset 正判 / legacy 回退 / 保守路）
// ═══════════════════════════════════════════════════════════════════════════

describe('P6.5-T6-B2 keyword-detector — 席位身份源 = readChildIdentity', () => {
  const registryFace = (preset: unknown): PresetProjectionsLike => ({
    presetForSession: () => preset,
  })
  const childOf = (preset: unknown, events: readonly unknown[] = []): ChildIdentityVerdict =>
    readRosterSeatIdentity({ header: { origin: 'subagent' }, ownEvents: () => [...events] }, registryFace(preset))

  it('⑰ effective-preset 席位正例：rc.2 child（**无 persona**）经 preset 腿拿到席位并注入', () => {
    // Q-4 §a/F-5：rc.2 的 descriptor 不带 persona。旧的 `resolveRosterSeat(persona)`
    // 在这里给不出席位 ⇒ 关键词面永远认不出这是 omo-explore 的会话（本轮修的漏判）。
    const verdict = childOf('omo-explore')
    expect(resolveRosterSeatByIdentity(verdict, undefined)).toBe('explore')
    expect(decide(mainFacts('ulw go', {
      sessionOrigin: 'subagent',
      descriptor: { found: false, mode: undefined, persona: undefined, label: undefined },
      seatIdentity: verdict,
    })).kind).toBe('inject')
  })

  it('⑰ foreign-child-by-preset 反例：不在 roster 派生集的 preset ⇒ 无席位 ⇒ 保守整跳', () => {
    const verdict = childOf('omo-forex-worker')
    // 不在派生集 ⇒ readChildIdentity 分流去 legacy ⇒ 无 persona ⇒ `undecidable`；
    // 也**不许**被剥前缀认成一家人（那正是 persona 侧长 id 纪律要防的方向）。
    expect(resolveRosterSeatByIdentity(verdict, undefined)).toBeUndefined()
    expect(isSeatIdentityUndecidable(verdict)).toBe(true)
    expect(decide(mainFacts('ulw go', { sessionOrigin: 'subagent', seatIdentity: verdict })))
      .toEqual({ kind: 'skip', reason: 'subagent-identity-undecidable' })
    // 派生集本身不含外来名（守卫，防名单漂移把外来者纳进来）。
    expect(ROSTER_CHILD_PRESET_IDS.has('omo-forex-worker')).toBe(false)
  })

  it('⑰ concerto 不是席位；顶层会话手选内部 child preset 也不是 child（H-2 两个反例）', () => {
    expect(resolveRosterSeatByIdentity(childOf('concerto'), undefined)).toBeUndefined()
    const top = readRosterSeatIdentity({ header: { id: 'ses_main' }, ownEvents: () => [] }, registryFace('omo-atlas'))
    expect(top).toEqual({ child: false })
    expect(resolveRosterSeatByIdentity(top, 'You are **omo-explore**.')).toBeUndefined()
  })

  it('⑰ legacy 真实形状仍识别：header=父 concerto + descriptor.persona 含席位自名', () => {
    const legacy = {
      header: { origin: 'subagent' },
      ownEvents: () => [{ type: 'subagent/descriptor', data: { version: 3, mode: 'one-shot', label: 'l', persona: 'You are **omo-explore**.' } }],
    }
    const verdict = readRosterSeatIdentity(legacy, registryFace('concerto'))
    expect(resolveRosterSeatByIdentity(verdict, undefined)).toBe('explore')
    expect(isSeatIdentityUndecidable(verdict)).toBe(false)
  })

  it('⑰ 无 face 无 persona ⇒ undecidable 整跳（保守语义零放宽）；晚到的 face 才翻案', () => {
    const session = { header: { origin: 'subagent' }, ownEvents: () => [{ type: 'subagent/descriptor', data: { version: 3, mode: 'one-shot', label: 'x' } }] }
    expect(isSeatIdentityUndecidable(readRosterSeatIdentity(session, undefined))).toBe(true)
    const withFace = readRosterSeatIdentity(session, registryFace('omo-oracle'))
    expect(isSeatIdentityUndecidable(withFace)).toBe(false)
    expect(resolveRosterSeatByIdentity(withFace, undefined)).toBe('oracle')
  })
})
