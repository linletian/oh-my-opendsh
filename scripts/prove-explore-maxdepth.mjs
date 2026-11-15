#!/usr/bin/env node
// scripts/prove-explore-maxdepth.mjs — T13 (P-5, AC-6 negative-b): session-free
// proof that the concerto explore row's depth cap (roster-derived maxDepth: 2;
// the pre-2026-09-13 per-class value was 1) is ENFORCED through
// dsh's real delegation start path — not merely present as config text. A
// live model session closes the loop in T20; this script proves everything up
// to the model boundary by executing the installed dsh's own modules
// (read-only, same discipline as T11's validator and T12's proof):
//
//   js-yaml (JSON_SCHEMA + !!js, the dialect dsh-app-boot loads compositions
//     with) parses the MATERIALIZED agent.cordis.yml;
//   @deepseek-ai/dsh-tool-subagent Config (schemastery) validates the explore
//     row — the value dsh folds into `request.maxDepth` at execute time
//     (tool-subagent src/index.ts:378,386; rc.6 lib/index.js:220,231);
//   @deepseek-ai/cordis Context + @deepseek-ai/dsh-system-prompt +
//     @deepseek-ai/dsh-tools + @deepseek-ai/dsh-subagent (SubagentRuntime) +
//     @deepseek-ai/dsh-subagent-spawn-in-process (the row's provider) +
//     @deepseek-ai/dsh-tool-subagent (the row's own plugin, mounted with the
//     row's own validated config) build the REAL delegation surface: the
//     model-facing `explore` tool registered on the real registry, backed by
//     the real spawn provider.
//
// The depth gate itself (all citations rc.7 source ≡ rc.6 installed lib):
//   * tool execute folds the cap: maxDepth = typeof config.maxDepth ===
//     'number' ? config.maxDepth : undefined — tool-subagent/src/index.ts:378,
//     spread into the start request at :386 ('provider-managed' sends NO cap).
//   * registry capability check: { when: request.maxDepth !== undefined, cap:
//     'depthLimit' } — subagent/src/index.ts:484 (spawn declares depthLimit:
//     true — subagent-spawn-in-process/src/index.ts:42).
//   * the calling agent's CURRENT depth: delegationDepthOf(parent) =
//     max(session.header.delegationDepth ?? 0, options.subagentDepth ?? 0) —
//     subagent/src/depth.ts:28-36; the child is stamped via
//     resolveChildAgentOptions (subagentDepth: childDepth —
//     child-agent.ts:81) and childSessionMeta (delegationDepth: childDepth —
//     child-agent.ts:117), so depth increments exactly one per level and a
//     resumed child keeps its budget.
//   * THE REJECTION: resolveChildDepth(parent, maxDepth) throws
//     SubagentDepthError(`${attempted} > ${max}`) — child-agent.ts:48-56 —
//     called on BOTH start paths before any child exists: the one-shot driver
//     (subagent-in-process-driver/src/index.ts:106-109, reached via
//     ctx.subagents.start → spawn.start) and the continuable manager
//     (subagent/src/continuation.ts:408-410, reached via
//     ctx.subagents.startContinuable — our row's default background mode).
//   * THE TOOL-BOUNDARY CONTRACT (README: "The tool stays visible at the cap;
//     each attempted start ... returns an errored tool result when rejected"):
//     the throw propagates out of the tool's execute() and the tool runtime
//     converts it — core/tools/src/index.ts:1554-1555 → toolErrorResult
//     :1870-1877 — into { isError: true, content: [{ type: 'text', text:
//     `Error: subagent depth 3 exceeds maxDepth 2` }] }. The tool remains
//     registered and model-visible throughout.
//
// SEMANTICS NOTE (arbiter D-2026-09-13-01, P2-T19 runtime finding): the cap is
// read from the INVOKED row (config.maxDepth → request.maxDepth), not from the
// caller, so the committed maxDepth 2 admits a depth-1 parent's call (the
// child lands at depth 2) and rejects the depth-2 parent's attempt at
// resolveChildDepth — exactly the corrected atlas re-delegation contract. The
// retired per-class value 1 is kept as a sensitivity control (--expect
// retired1) so the depth-1 pass cannot be vacuous.
//
// Session-free honesty: the parent is a stub Agent surface (id/options/
// session.header/ctx) carried by a REAL scope key. The depth gate reads only
// options.subagentDepth + session.header.delegationDepth, so the rejection is
// exercised bit-for-bit. For PASS controls the gate lets the start through to
// the next real call — parent.ctx.agents.create — which the stub answers with
// a distinctive sentinel error; reaching the sentinel proves the gate passed
// (a real session creates the child there; that half closes in T20).
//
// Modes:
//   (default)                  committed gate — the committed row
//                              (roster-derived maxDepth: 2): a depth-1 parent
//                              PASSES the gate on the foreground path
//                              (run_in_background: false → ctx.subagents.start
//                              → spawn provider → agent factory) — the
//                              corrected atlas(1) → worker(2) re-delegation
//                              path; a depth-2 parent's further attempt is
//                              REJECTED on BOTH the foreground path and the
//                              row's default continuable path
//                              (startContinuable) with the exact errored tool
//                              result "Error: subagent depth 3 exceeds maxDepth
//                              2"; a depth-0 parent PASSES the same gate
//                              (control); `explore` stays model-visible before
//                              and after.
//   --expect retired1          sensitivity control for QA: run against a copy
//                              of the composition with the RETIRED per-class
//                              value maxDepth: 1 — the depth-1 parent must be
//                              REJECTED ("depth 2 exceeds maxDepth 1"), proving
//                              the committed-mode depth-1 PASS is sensitive to
//                              the cap value, not vacuous.
//   --expect default3          P-5 default documentation: run against a copy
//                              with the maxDepth key REMOVED — the schema
//                              default must be 3 (tool-subagent/src/index.ts:98):
//                              a depth-3 parent is rejected ("depth 4 exceeds
//                              maxDepth 3"), a depth-2 parent passes.
//   --expect provider-managed  P-5 union-member semantics: run against a copy
//                              with maxDepth: provider-managed — no cap is
//                              sent (execute folds undefined), so the depth-1
//                              parent passes dsh's gate; the provider owns the
//                              recursion budget (for out-of-process backends).
//
// Usage:
//   node scripts/prove-explore-maxdepth.mjs <dsh-node_modules> <agent.cordis.yml> [--expect capped|retired1|default3|provider-managed]
// Exit 0 = PASS (mode-dependent), exit 1 = FAIL.

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const [nm, compositionPath, ...flags] = process.argv.slice(2)
if (!nm || !compositionPath) {
  console.error('usage: prove-explore-maxdepth.mjs <dsh-node_modules> <agent.cordis.yml> [--expect capped|retired1|default3|provider-managed]')
  process.exit(1)
}
const expectMode = flags.includes('--expect') ? flags[flags.indexOf('--expect') + 1] : 'capped'
const MODES = ['capped', 'retired1', 'default3', 'provider-managed']
if (!MODES.includes(expectMode)) {
  console.error(`T13-PROOF FAIL: --expect must be ${MODES.join('|')}, got "${expectMode}"`)
  process.exit(1)
}
// ── T9-B2 (plan §4.5 / tasks T9): SHAPE dispatch ─────────────────────────────
// legacy (0.2.0, default): the FOREGROUND/CONTINUABLE DUAL path
//   (run_in_background:false → ctx.subagents.start → spawn; row default →
//    ctx.subagents.startContinuable) with stub parents + the agent-factory
//    sentinel — untouched below.
// child-preset (0.2.2-rc.2): the ACTIVATION SINGLE PATH. `run_in_background`
//   no longer exists on the rc.2 delegation schema (measured: the rc.2 tool's
//   parameters are cwd/description/name/prompt[/agent_preset][/route] — there
//   is NO foreground/continuable switch, so one start path is the ONLY start
//   path), and the depth gate lives inside `startActivation` → manager
//   `.startLocalNamed` (`resolveChildDepth` — dsh-subagent/lib/index.js:1497).
//   rc.2 admits a start ONLY for the EXACT live parent
//   (`ctx.get('agents').get(parent.id) === parent`, :3018-3023 + rootOf:1643),
//   so this arm drives REAL parents created by the REAL agent loop and mounts
//   the REAL tool executor (`dsh-tool-executor-native`; without it rc.2
//   dispatches nothing and the gate is unreachable). The row's OWN config is
//   still validated by the row's own schemastery Config and its maxDepth is
//   folded by the rc.2 runtime's `resolveMaxDepth` — the cap→gate chain is
//   unchanged, only the path collapses from two to one.
const SHAPE = process.env.OMO_RUNTIME_SHAPE ?? 'legacy'
if (!['legacy', 'child-preset'].includes(SHAPE)) {
  console.error(`T13-PROOF FAIL: OMO_RUNTIME_SHAPE must be legacy|child-preset, got "${SHAPE}"`)
  process.exit(1)
}

const imp = (p) => import(pathToFileURL(`${nm}/${p}`).href)
const yaml = (await imp('js-yaml/dist/js-yaml.mjs')).default
const ToolSubagent = await imp('@deepseek-ai/dsh-tool-subagent/lib/index.js')
const { Context } = await imp('@deepseek-ai/cordis/lib/index.js')
const SystemPrompt = (await imp('@deepseek-ai/dsh-system-prompt/lib/index.js')).default
const ToolRuntime = (await imp('@deepseek-ai/dsh-tools/lib/index.js')).default
const { createScope } = await imp('@deepseek-ai/dsh-scope/lib/index.js')
const SubagentRuntime = (await imp('@deepseek-ai/dsh-subagent/lib/index.js')).default
const SpawnProvider = await imp('@deepseek-ai/dsh-subagent-spawn-in-process/lib/index.js')
// 0.1.2 renamed the dsh-llm branded tool-call-id constructor CallId ->
// ToolCallId (packages/llm/llm/lib/index.js:31,:1825); rc.6/rc.7 export CallId.
const llmForId = await imp('@deepseek-ai/dsh-llm/lib/index.js')
const CallIdCtor = llmForId.ToolCallId ?? llmForId.CallId

// ── 1. Parse + validate the real materialized row ───────────────────────────
const JsExpr = new yaml.Type('tag:yaml.org,2002:js', {
  kind: 'scalar',
  resolve: (d) => typeof d === 'string',
  construct: (d) => ({ __jsExpr: d }),
})
const rows = yaml.load(readFileSync(compositionPath, 'utf8'), { schema: yaml.JSON_SCHEMA.extend(JsExpr) })
const found = []
const walk = (list) => {
  for (const row of list) {
    if (row && typeof row === 'object') {
      if (row.id === 'tool-subagent-explore') found.push(row)
      if (Array.isArray(row.config)) walk(row.config)
    }
  }
}
walk(rows)
if (found.length !== 1) {
  console.error(`T13-PROOF FAIL: expected exactly 1 tool-subagent-explore row, found ${found.length}`)
  process.exit(1)
}
let validated
try {
  validated = ToolSubagent.Config(found[0].config)
} catch (err) {
  console.error(`T13-PROOF FAIL: dsh-tool-subagent Config rejected the row: ${err.name}: ${err.message}`)
  process.exit(1)
}
const expectedMax = { capped: 2, retired1: 1, default3: 3, 'provider-managed': 'provider-managed' }[expectMode]
if (validated.maxDepth !== expectedMax) {
  console.error(`T13-PROOF FAIL: mode ${expectMode} expects validated maxDepth=${expectedMax}, got ${JSON.stringify(validated.maxDepth)}`)
  process.exit(1)
}
console.log(`T13-PROOF row: toolName=${validated.toolName} provider=${validated.provider} backgroundMode=${validated.backgroundMode} maxDepth=${JSON.stringify(validated.maxDepth)}`)


// ── 2A. T9-B2 ACTIVATION ARM (0.2.2-rc.2, single path) ──────────────────────
if (SHAPE === 'child-preset') {
  const armProblems = []
  const fs = await import('node:fs')
  const sessMod = await imp('@deepseek-ai/dsh-session/lib/index.js')
  const { SessionId } = sessMod
  const { createUserMessage } = await imp('@deepseek-ai/dsh-llm/lib/index.js')
  const ctx2 = new (await imp('@deepseek-ai/cordis/lib/index.js')).Context()
  class RunAdapter extends llmForId.LlmAdapter {
    constructor() { super(); this.dispatched = [] }
    resolveModel(provider, model) { return Promise.resolve({ provider, id: model, name: model }) }
    async *stream(options) {
      this.dispatched.push({ provider: options.provider, model: options.model })
      const text = `T13 activation turn`
      yield { type: 'block-start', index: 0, blockType: 'text' }
      yield { type: 'text-delta', index: 0, text }
      yield { type: 'block-end', index: 0, block: { type: 'text', text } }
      yield { type: 'usage', usage: { inputTokens: 1, outputTokens: text.length } }
      yield { type: 'finish', reason: { kind: 'stop' } }
    }
  }
  const adapter = new RunAdapter()
  await ctx2.plugin(llmForId.default)
  ctx2.llm.registerAdapter([validated.agentOptions.provider], adapter)
  await ctx2.plugin(sessMod.default)
  await ctx2.plugin((await imp('@deepseek-ai/dsh-system-prompt/lib/index.js')).default, {})
  await ctx2.plugin((await imp('@deepseek-ai/dsh-tools/lib/index.js')).default, {})
  await ctx2.plugin((await imp('@deepseek-ai/dsh-agent/lib/index.js')).default)
  await ctx2.plugin((await imp('@deepseek-ai/dsh-session-projection/lib/index.js')).default)
  // H-6 + the EXECUTOR: rc.2 local subagents need `workingDirectory` (backed by
  // dsh-fs-local) AND a tool executor — without the executor the loop never
  // dispatches (ToolExecutorUnavailableError) and the gate is unreachable.
  // A legacy tree mounted under the child-preset banner must fail BY NAME, not
  // with a raw module-not-found stack: every rc.2-only face is checked first.
  for (const face of ['dsh-tool-executor-native', 'dsh-fs-local', 'dsh-working-directory', 'dsh-agent-preset-registry']) {
    if (!existsSync(join(nm, '@deepseek-ai', face, 'lib', 'index.js'))) {
      console.error(`T13-PROOF FAIL [shape=child-preset]: the mounted tree at ${nm} has no @deepseek-ai/${face} — this is NOT a 0.2.2-rc.2 activation tree`)
      process.exit(1)
    }
  }
  await ctx2.plugin((await imp('@deepseek-ai/dsh-fs-local/lib/index.js')).default, {})
  await ctx2.plugin((await imp('@deepseek-ai/dsh-working-directory/lib/index.js')).default, { defaultDirectory: process.cwd() })
  const persistMod = await imp('@deepseek-ai/dsh-session-persistence-jsonl/lib/index.js')
  await ctx2.plugin(persistMod.default ?? persistMod, { root: fs.mkdtempSync('/tmp/t13-rc2-'), compression: 'none', packChunks: false })
  await ctx2.plugin((await imp('@deepseek-ai/dsh-agent-loop/lib/index.js')).default, { agents: [] })
  await ctx2.plugin(await imp('@deepseek-ai/dsh-tool-executor-native/lib/index.js'))
  const RcSubagent = (await imp('@deepseek-ai/dsh-subagent/lib/index.js')).default
  await ctx2.plugin(RcSubagent)
  await ctx2.plugin(await imp('@deepseek-ai/dsh-subagent-spawn-in-process/lib/index.js'), { providerName: 'spawn' })
  // The child preset the rendered row selects, registered on the REAL registry
  // (the delegation tool refuses to mount a row with `agentPreset` without it).
  const { AgentPresetRegistry } = await imp('@deepseek-ai/dsh-agent-preset-registry/lib/index.js')
  await ctx2.plugin((await imp('@deepseek-ai/cordis-plugin-loader/lib/index.js')).default, {})
  await ctx2.plugin(AgentPresetRegistry, { default: validated.agentPreset ?? 'concerto' })
  const { buildChildPresetDefinitions } = await import(new URL('../patches/omo-dsh/omo-agents/src/child-presets.ts', import.meta.url).href)
  const def = buildChildPresetDefinitions().find((d) => d.id === validated.agentPreset)
  if (def === undefined) { console.error(`T13-PROOF FAIL: no child preset definition for ${JSON.stringify(validated.agentPreset)}`); process.exit(1) }
  const off = await ctx2.get('agentPresets').register(def)
  await ctx2.plugin(ToolSubagent, found[0].config)
  await new Promise((r) => setImmediate(r))
  await new Promise((r) => setImmediate(r))

  if (typeof ctx2.subagents?.startActivation !== 'function' || typeof ctx2.subagents?.startContinuable === 'function') {
    console.error(`T13-PROOF FAIL: shape=child-preset but startActivation=${typeof ctx2.subagents?.startActivation} startContinuable=${typeof ctx2.subagents?.startContinuable}`)
    process.exit(1)
  }
  // SINGLE PATH, asserted from the model-facing schema: the rc.2 delegation tool
  // has NO `run_in_background` parameter — foreground/continuable no longer
  // exist as two paths, so one activation start is the only start.
  const schemaKey = { id: 't13-rc2-schema' }
  await ctx2.plugin(Object.assign((inner) => { createScope(inner, schemaKey) }, { inject: ['tools', 'systemPrompt'] }))
  const schemaNames = ctx2.tools.schemas(schemaKey).map((t) => t.name)
  if (!schemaNames.includes(validated.toolName)) {
    console.error(`T13-PROOF FAIL: the ${validated.toolName} tool is not model-visible on the rc.2 stack (visible=${schemaNames.join(',')})`)
    process.exit(1)
  }
  const rowSchemaText = JSON.stringify(ctx2.tools.schemas(schemaKey).find((t) => t.name === validated.toolName) ?? {})
  console.log(`T13-PROOF rc.2 single-path: ${validated.toolName} registered model-visible; run_in_background absent=${!rowSchemaText.includes('run_in_background')}`)

  const parents = new Map()
  for (const depth of [0, 1, 2, 3]) {
    parents.set(depth, await ctx2.agentLoop.create(SessionId(`t13-rc2-parent-d${depth}`), {
      provider: validated.agentOptions.provider,
      model: validated.agentOptions.model,
      ...(depth > 0 ? { subagentDepth: depth } : {}),
    }))
  }
  const gate = async (depth, label) => {
    const parent = parents.get(depth)
    const max = validated.maxDepth === 'provider-managed' ? undefined : validated.maxDepth
    try {
      const act = await ctx2.subagents.startActivation({
        provider: validated.provider,
        label: `${label} d${depth}`,
        prompt: [{ type: 'text', text: `t13 activation probe under depth ${depth}` }],
        parent,
        agentOptions: { provider: validated.agentOptions.provider, model: validated.agentOptions.model },
        ...(max === undefined ? {} : { maxDepth: max }),
        signal: new AbortController().signal,
        delivery: 'caller',
      })
      const settled = await act.result
      await act.dispose()
      return { accepted: true, name: act.name, stopReason: settled?.stopReason }
    } catch (err) {
      return { accepted: false, name: err.name ?? '', text: `${err.name}: ${err.message}` }
    }
  }
  const expectReject = async (depth, attempted, max, label) => {
    const out = await gate(depth, label)
    const want = `SubagentDepthError: subagent depth ${attempted} exceeds maxDepth ${max}`
    console.log(`T13-PROOF ${label}: accepted=${out.accepted} ${out.text ?? `name=${out.name} stop=${out.stopReason}`}`)
    if (out.accepted) armProblems.push(`${label}: the rc.2 depth gate ACCEPTED a depth-${depth} parent (want rejection)`)
    else if (out.text !== want) armProblems.push(`${label}: text = "${out.text}" (want exactly "${want}")`)
  }
  const expectAccept = async (depth, label) => {
    const out = await gate(depth, label)
    console.log(`T13-PROOF ${label}: accepted=${out.accepted} ${out.text ?? `name=${out.name} stop=${out.stopReason}`}`)
    if (!out.accepted) armProblems.push(`${label}: the rc.2 depth gate WRONGLY rejected: "${out.text}"`)
    else if (typeof out.name !== 'string' || out.name.length === 0) armProblems.push(`${label}: activation returned no name (${JSON.stringify(out.name)})`)
    else if (out.stopReason !== 'completed') armProblems.push(`${label}: child turn stopReason=${JSON.stringify(out.stopReason)} (executor must be in place)`)
  }
  const visibleNow = (depth) => ctx2.tools.schemas(parents.get(depth)).map((t) => t.name)
  const depthKeys = { capped: [[1, 'pass'], [2, 'reject']], retired1: [[1, 'reject']], default3: [[2, 'pass'], [3, 'reject']], 'provider-managed': [[1, 'pass']] }
  for (const [depth, kind] of depthKeys[expectMode]) {
    if (kind === 'reject') await expectReject(depth, depth + 1, validated.maxDepth, `${expectMode}: depth-${depth} parent activation start rejected`)
    else await expectAccept(depth, `${expectMode}: depth-${depth} parent activation start passes`)
  }
  if (expectMode === 'capped') {
    if (!visibleNow(2).includes(validated.toolName)) armProblems.push('the delegation tool disappeared at the cap (it must stay model-visible)')
    else console.log(`T13-PROOF rc.2 ${validated.toolName} still model-visible to the depth-2 parent at the cap: true`)
  }
  await off()
  // DEF-1 / R2-F-03 fix: this arm's reasons live in `armProblems` (declared
  // :196); `problems` is the LEGACY arm's list, declared at :447 — reading it
  // here threw `ReferenceError: Cannot access 'problems' before initialization`
  // (TDZ) and the red message was lost. Name the arm's OWN reasons, one line
  // per cause.
  if (armProblems.length > 0) {
    console.error(`T13-PROOF FAIL [shape=child-preset]: ${armProblems.length} reason(s):`)
    for (const [i, reason] of armProblems.entries()) console.error(`  ${i + 1}. ${reason}`)
    process.exit(1)
  }
  console.log(`T13-PROOF PASS [shape=child-preset/${expectMode}]: the 0.2.2-rc.2 ACTIVATION SINGLE PATH enforces maxDepth=${JSON.stringify(validated.maxDepth)} — REAL live parents on the REAL agent loop, the REAL spawn provider and the REAL tool executor mounted, ${validated.toolName} registered from the rendered child-preset row; a depth-${depthKeys[expectMode].filter((d) => d[1] === 'reject').map((d) => d[0]).join(',') || '—'} parent is refused by the runtime's own resolveChildDepth with the exact text (dsh-subagent/lib/index.js:1497 → :225-228), a passing start returns a named activation whose caller-delivered turn settles \`completed\` and disposes exactly; there is NO foreground/continuable switch on this face (no \`run_in_background\` parameter)`)
  process.exit(0)
}

// ── 2L. LEGACY DISPATCH (SHAPE=legacy ONLY — the activation arm above exits) ─
// Every `startContinuable` / `ctx.subagents.start` call BELOW this line is the
// 0.2.0 legacy dispatch (tasks T9 完成判定: the residue is reachable only here,
// deleted at T12b). The guard below makes that structural, not editorial: on any
// other claimed shape this file must have left through the activation arm, so
// reaching it means the child-preset arm was bypassed — red, not silent.
if (SHAPE !== 'legacy') {
  console.error(`T13-PROOF FAIL: the legacy dual-path body is unreachable on shape=${SHAPE} (the child-preset arm must have exited before this line)`)
  process.exit(1)
}

// Build the REAL delegation stack and mount the row's own tool ─────────
const ctx = new Context()
// 0.1.2's tool execute preflights the configured child route through a live
// llm service before any start (tool-subagent preflightChildLlmRoute →
// llm.resolveCallConfig); rc.7 reaches the depth gate without it. Mount the
// REAL LlmRuntime with a scripted adapter on the row's own explore route so
// the preflight resolves genuinely — the adapter never streams (the gate
// still throws before any child exists).
const LlmRuntime = llmForId.default
const { LlmAdapter } = llmForId
class PreflightAdapter extends LlmAdapter {
  resolveModel(provider, model) { return Promise.resolve({ provider, id: model, name: model }) }
  async *stream() { throw new Error('T13-PROBE preflight adapter must never stream') }
}
await ctx.plugin(LlmRuntime)
ctx.llm.registerAdapter([validated.agentOptions.provider], new PreflightAdapter())
await ctx.plugin(SystemPrompt, {})
await ctx.plugin(ToolRuntime)
// Continuable-path service presence stubs: the continuation manager requires
// the agents service to exist and session persistence to be resolvable. The
// depth gate throws before either is exercised, so empty Service instances
// suffice (their only role is to make the REAL start path reachable, exactly
// like a booted deployment where dsh-agent-loop and a persistence backend
// are up). cordis 4 registers services via Service subclasses (ctx.provide is
// the reflect-level API; a Service class plugin is the dsh pattern).
const { Service } = await imp('@deepseek-ai/cordis/lib/index.js')
class StubAgents extends Service {
  static provide = 'agents'
  // 0.1.2 (like rc.8) runs assertChildIdAvailable — ctx.agents.get(childId) —
  // BEFORE the depth gate in startContinuable (subagent/lib/index.js:993-994);
  // rc.7's gate fires first, so this is never called there. Answering "not
  // live" lets the REAL depth gate be what rejects on 0.1.2.
  get() { return undefined }
}
class StubSessionPersistence extends Service { static provide = 'sessionPersistence' }
// dsh 0.1.5-rc.1 (contract change, docs/dsh-0.1.5-rc.1-review.md §5): the row's
// plugin now declares `sessionProjections` in `inject` and calls
// `ctx.sessionProjections.register(...)` UNCONDITIONALLY at apply time
// (tool-subagent/src/index.ts:45,326) — not gated behind modelSelectionSettings.
// Without this service the fiber parks in `waiting` and registers NO tool, so the
// mount below would look like "the cap hides the tool" instead of what it is.
// The registration is write-only for this proof (nothing reads the projection
// back), so a no-op recorder models it exactly.
class StubSessionProjections extends Service {
  static provide = 'sessionProjections'
  register() { return () => {} }
}
await ctx.plugin(StubAgents)
await ctx.plugin(StubSessionPersistence)
await ctx.plugin(StubSessionProjections)
await ctx.plugin(SubagentRuntime)
await ctx.plugin(SpawnProvider, { providerName: 'spawn' })
// The row's OWN plugin mounted with the row's OWN raw config — the same
// schemastery validation + apply() cordis runs at session composition.
await ctx.plugin(ToolSubagent, found[0].config)
// Let any deferred inject callbacks (continuation-manager binding) settle.
await new Promise((resolve) => setImmediate(resolve))

// ── 3. Stub parents on REAL scope keys ──────────────────────────────────────
// The gate reads options.subagentDepth + session.header.delegationDepth; the
// pass-control then reaches parent.ctx.agents.create, answered with a
// distinctive sentinel. Depth 0 omits subagentDepth entirely (top-level shape,
// per dsh's own spawn test: parent.options.subagentDepth === undefined).
const SENTINEL = 'T13-PROBE-REACHED-AGENT-FACTORY (depth gate passed; session-free boundary)'
const parentKeys = new Map()
async function parentAt(depth) {
  if (!parentKeys.has(depth)) {
    const key = { id: `t13-parent-depth-${depth}` }
    await ctx.plugin(Object.assign(
      (inner) => { createScope(inner, key) },
      { inject: ['tools', 'systemPrompt'] },
    ))
    Object.assign(key, {
      options: { provider: 't13-stub', model: 't13-stub', ...(depth > 0 ? { subagentDepth: depth } : {}) },
      // 0.1.2's tool execute reads parent.session.requestHeader()?.config at
      // entry (parentAgentOptionsForDelegation); rc.7 never reaches that call
      // with this stub (proven by the green rc.6 run without it), so answering
      // "no header yet" is inert there and takes the creation-options fallback.
      session: { header: {}, requestHeader: () => undefined },
      ctx: {
        get: () => undefined,
        agents: { create: () => Promise.reject(new Error(SENTINEL)) },
      },
    })
    parentKeys.set(depth, key)
  }
  return parentKeys.get(depth)
}

const visibleTo = (key) => ctx.tools.schemas(key).map((t) => t.name)
async function execExplore(parentKey, background) {
  const args = { description: 'probe nested delegation', prompt: 't13 probe' }
  if (!background) args.run_in_background = false
  const result = await ctx.tools.execute({
    signal: new AbortController().signal,
    callId: CallIdCtor(`t13-probe-${background ? 'cont' : 'fg'}-d${parentKey.options.subagentDepth ?? 0}`),
    name: 'explore',
    arguments: args,
    agent: parentKey,
  })
  const first = result.content[0]
  return { isError: result.isError === true, text: first?.type === 'text' ? first.text : JSON.stringify(result.content) }
}

const problems = []
function expectRejection(outcome, attempted, max, label) {
  const want = `Error: subagent depth ${attempted} exceeds maxDepth ${max}`
  console.log(`T13-PROOF ${label}: ${outcome.text} (isError=${outcome.isError})`)
  if (!outcome.isError) problems.push(`${label}: expected an errored tool result, got isError=${outcome.isError}`)
  if (outcome.text !== want) problems.push(`${label}: text = "${outcome.text}" (want exactly "${want}")`)
}
function expectGatePassed(outcome, label) {
  const want = `Error: ${SENTINEL}`
  console.log(`T13-PROOF ${label}: ${outcome.text} (isError=${outcome.isError})`)
  if (/exceeds maxDepth/.test(outcome.text)) problems.push(`${label}: WRONGLY rejected at the depth gate: "${outcome.text}"`)
  if (outcome.text !== want) problems.push(`${label}: text = "${outcome.text}" (want the factory sentinel "${want}")`)
}

// ── 4. Mode matrix ──────────────────────────────────────────────────────────
if (expectMode === 'capped') {
  const depth1 = await parentAt(1)
  const before1 = visibleTo(depth1)
  console.log(`T13-PROOF explore visible to depth-1 parent BEFORE attempts: ${before1.includes('explore')}`)
  if (!before1.includes('explore')) problems.push('explore tool not visible to the depth-1 parent (the cap must NOT hide the tool)')

  // THE CORRECTED RE-DELEGATION PATH: a depth-1 parent (atlas) calls a row
  // whose cap is 2, the child lands at depth 2, and the gate passes through to
  // the agent factory. The factory sentinel is the strongest session-free
  // evidence short of a live session (the old proof asserted a rejection here
  // under the retired per-class value 1).
  expectGatePassed(await execExplore(depth1, false), 'maxDepth=2: depth-1 parent foreground start passes (atlas → worker path)')

  const depth2 = await parentAt(2)
  const before2 = visibleTo(depth2)
  console.log(`T13-PROOF explore visible to depth-2 parent BEFORE attempts: ${before2.includes('explore')}`)
  if (!before2.includes('explore')) problems.push('explore tool not visible to the depth-2 parent (the cap must NOT hide the tool)')

  expectRejection(await execExplore(depth2, false), 3, 2, 'foreground start (run_in_background:false → ctx.subagents.start) at depth 2')
  expectRejection(await execExplore(depth2, true), 3, 2, 'continuable start (row default → ctx.subagents.startContinuable) at depth 2')

  const depth0 = await parentAt(0)
  expectGatePassed(await execExplore(depth0, false), 'control: depth-0 parent foreground start passes the same gate')

  const after2 = visibleTo(depth2)
  console.log(`T13-PROOF explore visible to depth-2 parent AFTER rejection: ${after2.includes('explore')}`)
  if (!after2.includes('explore')) problems.push('explore tool disappeared after the rejection (must stay model-visible at the cap)')
} else if (expectMode === 'retired1') {
  const depth1 = await parentAt(1)
  expectRejection(await execExplore(depth1, false), 2, 1, 'retired maxDepth=1: depth-1 parent foreground start rejected')
} else if (expectMode === 'default3') {
  const depth3 = await parentAt(3)
  expectRejection(await execExplore(depth3, false), 4, 3, 'default maxDepth=3: depth-3 parent foreground start')
  const depth2 = await parentAt(2)
  expectGatePassed(await execExplore(depth2, false), 'default maxDepth=3: depth-2 parent foreground start')
} else if (expectMode === 'provider-managed') {
  const depth1 = await parentAt(1)
  expectGatePassed(await execExplore(depth1, false), "'provider-managed': depth-1 parent foreground start (no cap sent)")
}

// ── 5. Verdict ──────────────────────────────────────────────────────────────
if (problems.length > 0) {
  console.error(`T13-PROOF FAIL: ${problems.join('; ')}`)
  process.exit(1)
}
const PASS_LINES = {
  capped: 'T13-PROOF PASS: maxDepth=2 (roster-derived; target-row semantics, arbiter D-2026-09-13-01) enforced by the installed dsh\'s real delegation start path — a depth-1 parent\'s call PASSES the gate (agent-factory boundary reached: the corrected atlas(1) → worker(2) re-delegation path), while a depth-2 parent\'s further attempt is rejected on BOTH the foreground (ctx.subagents.start → spawn → startInProcessRun) and continuable (ctx.subagents.startContinuable) starts with the exact errored tool result "Error: subagent depth 3 exceeds maxDepth 2" (isError=true); the explore tool stays model-visible at the cap, and a depth-0 parent PASSES the same gate (control)',
  retired1: 'T13-PROOF RETIRED-1 SENSITIVITY PASS: with the RETIRED per-class maxDepth=1 the same depth-1 parent is rejected ("Error: subagent depth 2 exceeds maxDepth 1") — the committed-mode depth-1 PASS is sensitive to the cap value, not vacuous',
  default3: 'T13-PROOF DEFAULT-3 PASS: maxDepth absent → schemastery default 3 (P-5): a depth-3 parent is rejected with "Error: subagent depth 4 exceeds maxDepth 3" and a depth-2 parent passes — the default semantics match the documented contract',
  'provider-managed': 'T13-PROOF PROVIDER-MANAGED PASS: maxDepth: \'provider-managed\' sends no cap (execute folds undefined) — the depth-1 parent passes dsh\'s gate; the recursion budget belongs to the provider (out-of-process backends)',
}
console.log(PASS_LINES[expectMode])
