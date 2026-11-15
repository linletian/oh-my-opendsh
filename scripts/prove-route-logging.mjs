#!/usr/bin/env node
// scripts/prove-route-logging.mjs — T15 (P-7, AC-5 observation half):
// does the DSH session log (JSONL) record each agent's RESOLVED route
// {provider, model}? Driven against the INSTALLED rc.6 modules (read-only),
// the FULL real stack — no session-free stubs on the write path:
//
//   @deepseek-ai/dsh-llm (LlmRuntime) + dsh-session (SessionStore) +
//   dsh-system-prompt + dsh-tools (ToolRuntime) + dsh-agent (AgentRegistry) —
//   the exact five mountAgentLoopTestDependencies mounts from dsh's own
//   subagent continuation tests — PLUS the real write path:
//   dsh-session-persistence-jsonl (JsonlSessionPersistence, plaintext,
//   unpacked) + dsh-agent-loop (AgentLoop) + dsh-subagent (SubagentRuntime) +
//   dsh-subagent-spawn-in-process (the explore row's provider).
//
// The model boundary is a scripted MockAdapter (dsh's own test pattern:
// packages/core/agent-loop/tests/mock-adapter.ts) registered on OUR REAL ROUTE
// NAMES from src/model-routes.ts (P-8.6 type-stripping, the single source of
// truth) — deepseek-official for the sisyphus parent, deepseek for the explore
// child — so no live model or API key is involved, while every module between
// the delegation call and the bytes on disk is dsh's own.
//
// P2-T20 EXTENSION: the proof drives TWO roster children, not just explore —
// explore (the T15 case) plus one more delegation entry chosen FROM roster.ts
// (the first non-explore row whose resolved route differs from BOTH the
// conductor's and explore's, so the logged child route is meaningfully
// distinct; first non-explore row as a fallback). A second child means the
// adapters are planned per provider route (the conductor's turn + every child
// riding that provider) and the boundary assertion compares the dispatch count
// of each resolved route instead of the old fixed "one request per adapter".
// The descriptor + request/header route records are asserted per child.
//
// What is asserted (all citations rc.7 source ≡ rc.6 installed lib):
//   * CHILD, declared route: the continuable start snapshots the RESOLVED
//     route — agentProvider = request.agentOptions?.provider ??
//     parent.options.provider, agentModel likewise (subagent/src/
//     continuation.ts:413-414 ≡ dsh-subagent/lib/index.js:779-780) — into the
//     durable `subagent/descriptor` event (descriptor.ts:71-83 ≡
//     lib/index.js:418-435), seeded into the child's initial log before its
//     first request (continuation.ts:437 → descriptor-seed.ts:23-31 ≡
//     lib/index.js:640). The snapshot precedence (request wins, else inherit
//     parent) is exactly resolveChildAgentOptions' merge order feeding
//     ctx.agents.create (child-agent.ts:68-83; continuation.ts:444), so the
//     descriptor values ARE the resolved child options.
//   * CHILD + PARENT, executed route: every agent loop appends
//     `request/header` with the full call config on its first request
//     (agent-loop/src/agent.ts:466 reason 'initial', :469 'change' ≡
//     dsh-agent-loop/lib/index.js:710-716); EpochHeader.config is the
//     LlmCallConfig {provider, model, …} (session/src/types.ts:201-210).
//     The MAIN agent's route record is this event — a subagent child gets one
//     too, so the child route is recorded twice (declared + executed).
//   * The bytes on disk: JSONL = one `type:"session"` header line then one
//     JSON event per line (session-persistence-jsonl/src/format.ts:51-64,
//     221-224); the coordinator persists the creation seed (which carries the
//     descriptor) on session/created and live events on session/event
//     (dsh-session-persistence/lib/index.js:1152-1158 installWritePath,
//     onCreated → appendCore(seed)).
//   * The route reaches the adapter boundary: the mock adapter records the
//     exact GenerateOptions.{provider,model} the loop dispatched with.
//
// Verdict logic (routeLogVerdict below) is the honest decision procedure the
// P-7 verdict rests on: child route observable (descriptor first, child
// request/header as fallback) AND parent route observable (request/header) →
// 'logged'; anything missing → 'self-listener-needed'. `--expect unlogged`
// feeds it fabricated logs LACKING route fields and asserts the fallback
// branch fires — proof the 'logged' verdict is earned, not hardcoded.
//
// Note on one-shot children (not our row): the one-shot descriptor schema
// omits agentProvider/agentModel (descriptor.ts:60-68; start path
// subagent/src/index.ts:419-423 ≡ lib/index.js:2509-2513) — a one-shot
// child's route is still recorded by its own request/header. Our explore row
// is backgroundMode: continuable (concerto/agent.cordis.yml), so the stronger
// pre-turn descriptor record applies.
//
// Modes:
//   (default | --expect logged)    full real-stack drive; the conductor route
//                                  plus EVERY driven roster child's route must
//                                  be found in the real JSONL artifacts
//                                  (descriptor + request/header), the conductor
//                                  and explore routes must differ (AC-5), and
//                                  each dispatch must match its adapter.
//   --expect unlogged              verdict-logic QA: fabricated route-less logs
//                                  MUST select 'self-listener-needed' (and a
//                                  fabricated complete log MUST select 'logged').
//
// Usage:
//   node scripts/prove-route-logging.mjs <dsh-node_modules> [--expect logged|unlogged]
// Exit 0 = PASS (mode-dependent), exit 1 = FAIL.

import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const [nm, ...flags] = process.argv.slice(2)
if (!nm) {
  console.error('usage: prove-route-logging.mjs <dsh-node_modules> [--expect logged|unlogged]')
  process.exit(1)
}
const expectMode = flags.includes('--expect') ? flags[flags.indexOf('--expect') + 1] : 'logged'
if (!['logged', 'unlogged'].includes(expectMode)) {
  console.error(`T15-PROOF FAIL: --expect must be logged|unlogged, got "${expectMode}"`)
  process.exit(1)
}
// ── T9-B2 (plan §4.5 / tasks T9): RUNTIME-SHAPE dispatch ─────────────────────
// `OMO_RUNTIME_SHAPE=legacy` (default) drives the 0.2.0 delegation face
// (`ctx.subagents.startContinuable`); `OMO_RUNTIME_SHAPE=child-preset` drives
// the 0.2.2-rc.2 FLAT activation face (`ctx.subagents.startActivation`). The
// shape is CLAIMED by the caller and VERIFIED against the mounted runtime
// below (a claimed shape the mounted lib does not implement is LOUD RED —
// never a silent fallback to the other arm; run-proofs.sh selects the mounted
// tree by the same token, so the rc.2 arm imports the rc.2 install tree).
// Both arms stay reachable until T12b (plan §4.5 "两臂并存到 T12b").
const SHAPE = process.env.OMO_RUNTIME_SHAPE ?? 'legacy'
if (!['legacy', 'child-preset'].includes(SHAPE)) {
  console.error(`T15-PROOF FAIL: OMO_RUNTIME_SHAPE must be legacy|child-preset, got "${SHAPE}"`)
  process.exit(1)
}

// The verdict decision procedure — pure, shared by the real run and the
// fabricated-log QA. childEvents are one subagent child's session events,
// parentEvents the delegating parent's.
function descriptorRoute(events) {
  const data = events.find((event) => event.type === 'subagent/descriptor')?.data
  return data !== undefined
    && typeof data.agentProvider === 'string' && data.agentProvider.length > 0
    && typeof data.agentModel === 'string' && data.agentModel.length > 0
    ? { provider: data.agentProvider, model: data.agentModel, via: 'subagent/descriptor' }
    : undefined
}
function lastRequestHeaderRoute(events) {
  let route
  for (const event of events) {
    if (event.type === 'request/header') {
      route = {
        provider: event.data.header.config.provider,
        model: event.data.header.config.model,
        via: 'request/header',
      }
    }
  }
  return route
}
function routeLogVerdict({ childEvents, parentEvents }) {
  const child = descriptorRoute(childEvents) ?? lastRequestHeaderRoute(childEvents)
  const parent = lastRequestHeaderRoute(parentEvents)
  return { verdict: child !== undefined && parent !== undefined ? 'logged' : 'self-listener-needed', child, parent }
}

// ── Failure-branch QA: the verdict logic must not lie ───────────────────────
if (expectMode === 'unlogged') {
  const problems = []
  // Fabricated child log: a descriptor WITHOUT route fields (e.g. a hypothetical
  // one-shot-only record) and NO request/header — nothing records the route.
  const bareChild = [
    { seq: 0, type: 'subagent/descriptor', data: { version: 2, mode: 'one-shot', provider: 'spawn', label: 'x' } },
    { seq: 1, type: 'user/message', data: { content: [{ type: 'text', text: 'x' }] } },
  ]
  const bareParent = [
    { seq: 0, type: 'user/message', data: { content: [{ type: 'text', text: 'y' }] } },
  ]
  const unlogged = routeLogVerdict({ childEvents: bareChild, parentEvents: bareParent })
  console.log(`T15-PROOF fabricated route-less logs → verdict: ${unlogged.verdict}`)
  if (unlogged.verdict !== 'self-listener-needed') {
    problems.push(`route-less fabricated logs must select 'self-listener-needed', got '${unlogged.verdict}'`)
  }
  // Child-only gap: descriptor carries the route but the PARENT log has no
  // request/header — AC-5 needs BOTH agents, so this too must fall back.
  const childOnly = routeLogVerdict({
    childEvents: [{ seq: 0, type: 'subagent/descriptor', data: { version: 2, mode: 'continuable', provider: 'spawn', label: 'x', agentProvider: 'deepseek', agentModel: 'deepseek-v4-flash' } }],
    parentEvents: bareParent,
  })
  console.log(`T15-PROOF fabricated parent-route-less logs → verdict: ${childOnly.verdict}`)
  if (childOnly.verdict !== 'self-listener-needed') {
    problems.push(`parent-route-less fabricated logs must select 'self-listener-needed', got '${childOnly.verdict}'`)
  }
  // Positive control: a fabricated COMPLETE pair must select 'logged' (the
  // fallback branch is selective, not constant).
  const complete = routeLogVerdict({
    childEvents: [{ seq: 0, type: 'subagent/descriptor', data: { version: 2, mode: 'continuable', provider: 'spawn', label: 'x', agentProvider: 'deepseek', agentModel: 'deepseek-v4-flash' } }],
    parentEvents: [{ seq: 0, type: 'request/header', data: { header: { config: { provider: 'deepseek-official', model: 'deepseek-v4-pro' } }, reason: 'initial' } }],
  })
  console.log(`T15-PROOF fabricated complete logs → verdict: ${complete.verdict}`)
  if (complete.verdict !== 'logged') problems.push(`complete fabricated logs must select 'logged', got '${complete.verdict}'`)
  if (problems.length > 0) {
    console.error(`T15-PROOF FAIL: ${problems.join('; ')}`)
    process.exit(1)
  }
  console.log("T15-PROOF VERDICT-LOGIC PASS: fabricated route-less logs select 'self-listener-needed' (both the child-gap and parent-gap forms), a fabricated complete log selects 'logged' — the real-run verdict is earned, not hardcoded")
  process.exit(0)
}

// ── Real-stack drive ────────────────────────────────────────────────────────
const imp = (p) => import(pathToFileURL(`${nm}/${p}`).href)
const { Context } = await imp('@deepseek-ai/cordis/lib/index.js')
const LlmRuntime = (await imp('@deepseek-ai/dsh-llm/lib/index.js')).default
const { LlmAdapter, createUserMessage } = await imp('@deepseek-ai/dsh-llm/lib/index.js')
const SessionStore = (await imp('@deepseek-ai/dsh-session/lib/index.js')).default
const { SessionId } = await imp('@deepseek-ai/dsh-session/lib/index.js')
const SystemPrompt = (await imp('@deepseek-ai/dsh-system-prompt/lib/index.js')).default
const ToolRuntime = (await imp('@deepseek-ai/dsh-tools/lib/index.js')).default
const AgentRegistry = (await imp('@deepseek-ai/dsh-agent/lib/index.js')).default
// 0.2.2-rc.2 ships persistence-jsonl as an `{ name, Config, apply }` MODULE
// plugin (measured: `export { Config, JsonlCompressionSchema, apply, name }`,
// NO default), where 0.2.0 ships a default-exported Service class. A
// `.default`-only read threw `invalid plugin … received undefined` on the
// rc.2 arm, so take whichever face the mounted tree offers.
const PersistenceMod = await imp('@deepseek-ai/dsh-session-persistence-jsonl/lib/index.js')
const JsonlSessionPersistence = PersistenceMod.default ?? PersistenceMod
const AgentLoop = (await imp('@deepseek-ai/dsh-agent-loop/lib/index.js')).default
// dsh 0.1.5-rc.1 added `sessionProjections` to agent-loop's `inject` (rc.6 did
// not have it — packages/core/agent-loop/src/index.ts:297 vs the installed
// static inject), and the loop READS it during a turn
// (`sessionProjections.stateOf(session, 'turnBoundary')?.lastTurn ?? 0`), so a
// no-op stub would be a wrong fixture rather than a minimal one. Mount the REAL
// registry: the same row the base composition carries, and the same service the
// shipped presets resolve. Without it the plugin parks in `waiting` and
// `ctx.agentLoop` is undefined.
// docs/dsh-0.1.5-rc.1-review.md §5 (same root cause as the tool-subagent case).
const SessionProjections = (await imp('@deepseek-ai/dsh-session-projection/lib/index.js')).default
const SubagentRuntime = (await imp('@deepseek-ai/dsh-subagent/lib/index.js')).default
// The descriptor schema version is detected from the runtime's OWN exported
// constant — 2 on rc.6/rc.7, 3 on 0.1.2 (the v3 descriptor schema bump).
const { SUBAGENT_DESCRIPTOR_VERSION } = await imp('@deepseek-ai/dsh-subagent/lib/index.js')
const SpawnProvider = await imp('@deepseek-ai/dsh-subagent-spawn-in-process/lib/index.js')

// The route values come from the plugin's own config module — the single
// source of truth (same Node type-stripping the probe uses, P-8.6).
const { resolveModelRoutes } = await import(new URL('../patches/omo-dsh/omo-agents/src/model-routes.ts', import.meta.url).href)
// P2-T20: the second child is chosen from the roster, never hardcoded.
const { DELEGATION_ENTRIES } = await import(new URL('../patches/omo-dsh/omo-agents/src/roster.ts', import.meta.url).href)
const routes = resolveModelRoutes()
const sameRoutePair = (a, b) => a.provider === b.provider && a.model === b.model
const exploreEntry = DELEGATION_ENTRIES.find((entry) => entry.id === 'explore')
if (exploreEntry === undefined) {
  console.error("T15-PROOF FAIL: roster.ts declares no delegation entry with id 'explore'")
  process.exit(1)
}
// Prefer a non-explore row on a route DISTINCT from BOTH the conductor's and
// explore's, so the logged child route is meaningfully different from every
// existing record; fall back to any non-explore row if the roster ever
// collapses seats.
const secondEntry = DELEGATION_ENTRIES.find(
  (entry) => entry.id !== 'explore'
    && !sameRoutePair(routes[entry.id], routes.sisyphus)
    && !sameRoutePair(routes[entry.id], routes.explore),
) ?? DELEGATION_ENTRIES.find((entry) => entry.id !== 'explore')
if (secondEntry === undefined) {
  console.error('T15-PROOF FAIL: roster.ts declares no delegation entry other than explore')
  process.exit(1)
}
/** The two roster children this proof drives: explore (T15) + one P2-T20 row. */
const children = [
  { id: 'explore', label: 't15 explore route probe', text: 't15 child route probe', route: routes.explore },
  { id: secondEntry.id, label: `t20 ${secondEntry.id} route probe`, text: `t20 ${secondEntry.id} child route probe`, route: routes[secondEntry.id] },
]
console.log(`T15-PROOF routes under test: sisyphus=${routes.sisyphus.provider}/${routes.sisyphus.model} explore=${routes.explore.provider}/${routes.explore.model}`)
console.log(`T20-PROOF second roster child: ${secondEntry.id} (${secondEntry.class}) → ${children[1].route.provider}/${children[1].route.model}`)

// Scripted adapter on each REAL route name (dsh's own MockAdapter pattern —
// packages/core/agent-loop/tests/mock-adapter.ts — reduced to the one shape
// this proof needs). Records every dispatched request for the boundary check.
function textResponse(text) {
  return [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text },
    { type: 'block-end', index: 0, block: { type: 'text', text } },
    { type: 'usage', usage: { inputTokens: 10, outputTokens: text.length } },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
}
// A scripted TURN is now `{ chunks, holdMs }`: `holdMs` keeps the turn OPEN on
// the wire (T9-B3 F-01 — a cleanup probe child must still be LIVE when the
// cleanup asserts on it, and the survival face only answers `running` while its
// Session is entered; measured: a settled activation is already `inactive`).
// `holdOpen` returns early when the caller cancels, so a dispose never waits on
// the hold.
function scriptedTurn(text, holdMs = 0) {
  return { chunks: textResponse(text), holdMs }
}
const holdOpen = (ms, signal) => new Promise((resolve) => {
  const timer = setTimeout(resolve, ms)
  signal?.addEventListener('abort', () => { clearTimeout(timer); resolve() }, { once: true })
})
class MockAdapter extends LlmAdapter {
  constructor(script) {
    super()
    this.script = [...script]
    this.requests = []
  }
  resolveModel(provider, model) {
    return Promise.resolve({ provider, id: model, name: model })
  }
  async *stream(options) {
    this.requests.push(options)
    const entry = this.script.shift()
    if (entry === undefined) throw new Error('MockAdapter: script exhausted')
    if (entry.holdMs > 0) await holdOpen(entry.holdMs, options.signal)
    for (const chunk of entry.chunks) {
      if (options.signal?.aborted) throw new Error('aborted')
      yield chunk
    }
  }
}
// ── T9-B3 F-01: the two CLEANUP-PROBE children (child-preset only) ───────────
// Why they exist: at natural settlement the manager ALREADY disposes a local
// activation (rc.2 dsh-subagent/lib/index.js watchLocalSettlement:2064 →
// close → finishDisposal:2117-2165, which disposes the handle, deletes the
// `resident` row and resolves `result`). So the roster children are inactive by
// the time the cleanup block runs, and a residue check over them cannot fail —
// it would be the same假绿 R2 reported, one layer up. Two extra children are
// therefore started AFTER the roster settles, each held open on the wire:
//   * `cleanup-exact`    — rides the exact-dispose loop; deleting THAT loop
//     (mutation M-1b) leaves it running and the residue assertion goes red.
//   * `cleanup-backstop` — its handle is NEVER disposed; only
//     `drainDescendants([lead])` may clear it, so deleting THAT call
//     (mutation M-1) leaves it running and the residue assertion goes red.
// They ride explore's resolved route, so the dispatch plan below counts them.
// The hold is released by the CANCEL signal (dispose / drain → `agent.cancel`
// → the turn's AbortSignal), with `PROBE_HOLD_MS` only as a hard cap so a
// broken cancel shows up as a named red instead of a hang.
const PROBE_HOLD_MS = 5_000
const cleanupProbes = SHAPE === 'child-preset'
  ? [{ id: 'cleanup-exact', disposed: true }, { id: 'cleanup-backstop', disposed: false }]
  : []
// ONE adapter per provider, scripted with exactly as many turns as that
// provider serves: the conductor's own turn plus every roster child whose
// resolved route rides the same provider (P2-T20 generalized the original
// fixed 1-turn parent/child pair), plus the held cleanup probes above.
// Dispatching more or fewer turns than planned is itself an assertion failure
// below.
const dispatchPlan = new Map()
for (const pair of [routes.sisyphus, ...children.map((child) => child.route)]) {
  dispatchPlan.set(pair.provider, (dispatchPlan.get(pair.provider) ?? 0) + 1)
}
const probeTurns = new Map()
for (const _probe of cleanupProbes) {
  probeTurns.set(routes.explore.provider, (probeTurns.get(routes.explore.provider) ?? 0) + 1)
  // The probes are REAL dispatched turns: they join the plan, they do not
  // replace a planned one (a negative `turns - held` once silently dropped the
  // explore child's scripted turn — measured in this round's own debug run).
  dispatchPlan.set(routes.explore.provider, (dispatchPlan.get(routes.explore.provider) ?? 0) + 1)
}
const adapters = new Map()
for (const [provider, turns] of dispatchPlan) {
  const held = probeTurns.get(provider) ?? 0
  adapters.set(provider, new MockAdapter([
    ...Array.from({ length: turns - held }, () => scriptedTurn(`${provider} turn`)),
    ...Array.from({ length: held }, () => scriptedTurn(`${provider} cleanup probe turn`, PROBE_HOLD_MS)),
  ]))
}

// The full real stack, in dsh's own test-mount order (continuation.spec.ts
// setupWith): the five testkit services, then persistence, loop, subagents.
const ctx = new Context()
await ctx.plugin(LlmRuntime)
await ctx.plugin(SessionStore)
await ctx.plugin(SystemPrompt, {})
await ctx.plugin(ToolRuntime, {})
await ctx.plugin(AgentRegistry)
await ctx.plugin(SessionProjections)
const root = mkdtempSync(join(tmpdir(), 't15-route-logging-'))
// Plaintext, unpacked artifacts: one JSON event per line, byte-identical to
// the pre-packing layout — the exact lines T20 will grep.
const persistenceFiber = await ctx.plugin(JsonlSessionPersistence, { root, compression: 'none', packChunks: false })
await ctx.plugin(AgentLoop, { agents: [] })
await ctx.plugin(SubagentRuntime)
await ctx.plugin(SpawnProvider, { providerName: 'spawn' })
// ── T9-B1 (plan §4.5 H-6): the workingDirectory service, mounted BY SHAPE ────
// 0.2.2-rc.2 LOCAL subagents REQUIRE the workingDirectory service (dsh-subagent
// there does `inject: ['workingDirectory', 'sessionProjections']`; Q-9 钉测
// `.omo/evidence/p65t1/q9-workingdir-probe.md`: base 默认挂载, face=
// get/ensure/set/…, ensure returns header.cwd). Without it a future rc.2 run
// of THIS proof parks the subagent row in `waiting`. The mount is therefore
// feature-detected on the install tree, and each shape mounts its own form:
//   * rc.2 form — the REAL @deepseek-ai/dsh-working-directory Service, plus
//     its own static inject dependency `fs` (dsh-fs-local, q9 probe §c: the
//     service's static inject is fs/sessionProjections/systemPrompt). This arm
//     only becomes live when the pin flips (activation arm, T9-B2's run
//     evidence); it fails LOUD (no catch) if the real mount breaks.
//   * 0.2.0 form — measured (2026-11-19, this tree): `dsh-working-directory`
//     does not exist in the 0.2.0 install tree and 0.2.0 dsh-subagent injects
//     only `agents`/`sessionProjections` (lib/index.js:2837-2854), so the
//     proof supplies a fixture exposing ONLY the faces consumers narrow to
//     (prometheus-md-only T2a: `ensure(agent, signal)` → cwd; `get(session)`),
//     header.cwd-backed — the same service-absent→header.cwd shape the T2a
//     fallback chain documents; consumers feature-detect and switch.
const wdReal = existsSync(join(nm, '@deepseek-ai/dsh-working-directory/lib/index.js'))
if (wdReal) {
  const FsLocal = (await imp('@deepseek-ai/dsh-fs-local/lib/index.js')).default
  await ctx.plugin(FsLocal, {})
  const WorkingDirectoryService = (await imp('@deepseek-ai/dsh-working-directory/lib/index.js')).default
  await ctx.plugin(WorkingDirectoryService, { defaultDirectory: process.cwd() })
  console.log('T15-PROOF workingDirectory: REAL dsh-working-directory + dsh-fs-local mounted (rc.2 form — activation arm live)')
} else {
  ctx.provide('workingDirectory', {
    ensure: (agent) => Promise.resolve(agent?.session?.header?.cwd ?? process.cwd()),
    get: (session) => session?.header?.cwd ?? process.cwd(),
  })
  console.log('T15-PROOF workingDirectory: proof fixture mounted (0.2.0 form — no dsh-working-directory in the install tree, measured; header.cwd-backed)')
}
for (const [provider, adapter] of adapters) ctx.llm.registerAdapter([provider], adapter)
// ── T9-B2: the TOOL EXECUTOR (rc.2 face). 0.2.2-rc.2 `dsh-tools` selects an
// executor AT DISPATCH (`selectExecutor` → `ToolExecutorUnavailableError`
// "The selected tool executor is unavailable", dsh-tools/lib/index.js:624-633;
// measured 2026-11-19 in /tmp/dsh-0.2.2-rc.2: WITHOUT an executor every turn
// ends `stopReason:"error"` and NO `request/header` lands — i.e. the executed
// route this proof asserts would silently disappear. 0.2.0 has no executor
// concept (its stack dispatched without one, measured). Mount the REAL
// `dsh-tool-executor-native` when the mounted tree ships it — the same plugin
// the rc.2 base composition loads — and pin that the selection now answers.
if (existsSync(join(nm, '@deepseek-ai/dsh-tool-executor-native/lib/index.js'))) {
  await ctx.plugin(await imp('@deepseek-ai/dsh-tool-executor-native/lib/index.js'))
  console.log('T15-PROOF toolExecutor: REAL dsh-tool-executor-native mounted (rc.2 face)')
}
// ── T9-B3 F-01 (R2-F-01): the SURVIVAL FACE for the cleanup assertion ───────
// The pre-T9-B3 residue check read `ctx.agents.get(childId)` — EMPTY BY
// CONSTRUCTION here: an rc.2 activation child is not in the root Agent registry
// (R2 measured `registryAgentIds=t15-parent` BEFORE dispose, raw/r2-inspect.log);
// it is resident in the subagent manager's own table (rc.2
// dsh-subagent/lib/index.js:1345 "Child session id → its live Activation",
// set at :1996, deleted at :2165) and published only into its own agent scope
// (dsh-agent-loop/lib/index.js:1588/1595 `sessions.enter` / `agents.enter`).
// The filter was therefore vacuous and the PASS banner printed unconditionally —
// deleting `drainDescendants` (M-1) or the exact `dispose()` (M-1b) stayed green.
// The residue is now read off the RUNTIME'S OWN survival face:
// `ctx.subagents.listDescendants(rootSessionId, signal)` (rc.2
// dsh-subagent/lib/index.js:3152 → listDescendants:2471) walks the parent's
// durable `subagent/catalog` and stamps every row
// `activity: sessions.get(entry.id) === void 0 ? "inactive" : "running"` (:2530)
// — a child is 活 exactly while the SessionStore still answers for it (the same
// liveness the manager itself checks before minting a duplicate id, :1802;
// `store.delete` on detach, dsh-session/lib/index.js:1977). That read REQUIRES
// the `sessionQuery` service (listChildren:2444-2447), so the REAL
// dsh-session-query mounts here — LOUD red when the mounted tree lacks it,
// never a silent downgrade back to the vacuous registry filter.
if (SHAPE === 'child-preset') {
  if (!existsSync(join(nm, '@deepseek-ai/dsh-session-query/lib/index.js'))) {
    console.error(`T15-PROOF FAIL [F-01]: shape=child-preset needs @deepseek-ai/dsh-session-query in the mounted tree (${nm}) — without it listDescendants has no survival face and the residue assertion cannot run`)
    process.exit(1)
  }
  const SessionQueryEngine = (await imp('@deepseek-ai/dsh-session-query/lib/index.js')).default
  await ctx.plugin(SessionQueryEngine)
  if (typeof ctx.subagents?.listDescendants !== 'function' || ctx.get('sessionQuery') === undefined) {
    console.error(`T15-PROOF FAIL [F-01]: the survival face is not observable (listDescendants=${typeof ctx.subagents?.listDescendants}, sessionQuery=${ctx.get('sessionQuery') === undefined ? 'absent' : 'present'})`)
    process.exit(1)
  }
  console.log('T15-PROOF F-01 survival face: REAL dsh-session-query mounted · ctx.subagents.listDescendants live (activity comes from the SessionStore, not the root Agent registry)')
}
// Claimed shape vs mounted face — the dispatch below is chosen by the RUNTIME,
// and the CLAIM must agree; a mismatch is red, not a fallback.
const activationFace = typeof ctx.subagents?.startActivation === 'function'
const legacyFace = typeof ctx.subagents?.startContinuable === 'function'
if (SHAPE === 'child-preset' && !activationFace) {
  console.error('T15-PROOF FAIL: OMO_RUNTIME_SHAPE=child-preset but the mounted dsh-subagent has no startActivation (legacy tree mounted?)')
  process.exit(1)
}
if (SHAPE === 'legacy' && !legacyFace) {
  console.error('T15-PROOF FAIL: OMO_RUNTIME_SHAPE=legacy but the mounted dsh-subagent has no startContinuable (rc.2 tree mounted?)')
  process.exit(1)
}
console.log(`T15-PROOF shape=${SHAPE} startActivation=${activationFace} startContinuable=${legacyFace} drainDescendants=${typeof ctx.subagents?.drainDescendants}`)

const problems = []

// Parent runs ONE real turn on the sisyphus route → its request/header lands
// in the parent log (the MAIN-agent route record AC-5 needs).
// `agentLoop.create` is ASYNC on 0.1.5-rc.1 (it returns Promise<Agent>;
// rc.6's was synchronous — packages/core/agent-loop/src/index.ts:589 vs the
// installed `async create(...)`). Without the await, `parent` is a Promise and
// `.followup` is undefined.
const parent = await ctx.agentLoop.create(SessionId('t15-parent'), {
  provider: routes.sisyphus.provider,
  model: routes.sisyphus.model,
})
parent.followup(createUserMessage({ content: [{ type: 'text', text: 't15 parent route probe' }], source: { kind: 'user' } }))
await parent.whenIdle()

// H-6 pin (T9-B1): whatever form was mounted above, the workingDirectory
// service must be OBSERVABLE in this stack and its `ensure` must answer with
// an absolute cwd for the live parent agent — the gap this round closes.
const wdService = ctx.get('workingDirectory')
if (wdService === undefined) {
  console.error('T15-PROOF FAIL: H-6 — workingDirectory service not observable after mount')
  process.exit(1)
}
const wdCwd = await wdService.ensure(parent, new AbortController().signal)
if (typeof wdCwd !== 'string' || !isAbsolute(wdCwd)) {
  console.error(`T15-PROOF FAIL: H-6 — workingDirectory.ensure(parent) returned ${JSON.stringify(wdCwd)} (want an absolute cwd)`)
  process.exit(1)
}
console.log(`T15-PROOF H-6: workingDirectory service observable · ensure(parent) = ${wdCwd}`)

// Park the parent afterwards (dsh's parkParent pattern): every child
// settlement wakes its parent, and the parked pre-step rejection keeps that
// wake from spending adapter script entries or masking the assertions.
ctx.on('agent/pre-step', async ({ agent: subject }, next) => {
  if (subject !== parent) return next()
  return { kind: 'reject' }
})

// ── T9-B3 F-01: the survival-face readers (child-preset only) ─────────────────
// `runningIds()` is the ONLY residue measure this proof trusts: rows the runtime
// itself stamps `activity:"running"` (rc.2 dsh-subagent/lib/index.js:2530,
// backed by `sessions.get`). It is read BEFORE and AFTER the cleanup so every
// "0 running" claim is a difference the cleanup produced, never an empty filter.
const runningIds = async () => {
  const rows = await ctx.subagents.listDescendants(parent.id, new AbortController().signal)
  return rows.filter((row) => row.kind === 'child' && row.activity === 'running').map((row) => String(row.id)).sort()
}

// The REAL delegation calls our roster rows make: continuable starts on the
// spawn provider with each row's agentOptions override (T11's binding). P2-T20
// drives BOTH roster children — explore (T15) and the second named row — so the
// descriptor + request/header route record is proven for a non-explore child
// too, not just the explore special case.
const startedChildren = []
const activations = []
for (const child of children) {
  if (SHAPE === 'child-preset') {
    // T1 Q-5 three premises, honoured: `prompt` is a CONTENT-BLOCK ARRAY (a
    // bare string is silently spread into single-char blocks by
    // withResultDeliveryGuidance), `label` is supplied, `signal` is supplied.
    // `delivery:'caller'` = the proof awaits `activation.result` itself (no
    // parent notice), the mode the plan §4.5 names for this proof.
    const activation = await ctx.subagents.startActivation({
      provider: 'spawn',
      label: child.label,
      prompt: [{ type: 'text', text: child.text }],
      parent,
      agentOptions: { provider: child.route.provider, model: child.route.model },
      delivery: 'caller',
      signal: new AbortController().signal,
    })
    // T1-B3a: the SERVICE handle owns {childId, dispose, messageId, name,
    // result} and has NO `kind` field (`{kind:'activation',name}` is the TOOL
    // face). Pin that here so a handle-shape drift fails loudly.
    const handleKeys = Object.keys(activation).sort().join(',')
    if ('kind' in activation) problems.push(`activation handle carries a \`kind\` field (${handleKeys}) — T1-B3a: the service face has none`)
    for (const key of ['childId', 'name', 'result', 'dispose']) {
      if (!(key in activation)) problems.push(`activation handle missing ${key} (keys=${handleKeys})`)
    }
    if (typeof activation.name !== 'string' || activation.name.length === 0) {
      problems.push(`${child.id} activation.name = ${JSON.stringify(activation.name)} (want a non-empty model-facing name, T1 Q-17)`)
    }
    if (typeof activation.dispose !== 'function') problems.push(`${child.id} activation.dispose is not a function`)
    console.log(`T15-PROOF activation child started: ${child.id} childId=${activation.childId} name=${JSON.stringify(activation.name)} handleKeys=${handleKeys}`)
    startedChildren.push({ ...child, childId: activation.childId, name: activation.name })
    activations.push(activation)
    // F-01 LIVE PIN (before `await activation.result`): the survival face must
    // see THIS child running WHILE it executes. Without this pin the post-cleanup
    // "0 running" could just mean the face never saw anything live.
    const liveAtStart = await runningIds()
    if (!liveAtStart.includes(String(activation.childId))) {
      problems.push(`F-01 survival face does not list ${child.id} (${activation.childId}) as a running child while it is mid-turn (running=[${liveAtStart.join(', ')}]) — the face is not observing live children, so the cleanup residue assertion would be vacuous`)
    } else {
      console.log(`T15-PROOF F-01 survival face (live, ${child.id}): running=[${liveAtStart.join(', ')}]`)
    }
    // caller delivery: the proof awaits the child's own settled result.
    const settled = await activation.result
    if (settled?.stopReason !== 'completed') {
      problems.push(`${child.id} activation.result.stopReason = ${JSON.stringify(settled?.stopReason)} (want "completed" — an executor-less rc.2 turn ends in error)`)
    }
    console.log(`T15-PROOF activation child settled: ${child.id} stopReason=${settled?.stopReason}`)
    continue
  }
  // LEGACY DISPATCH (the child-preset branch above `continue`s): every
  // `startContinuable` call is reachable only under SHAPE=legacy (deleted at
  // T12b). The guard makes that structural — arriving here on another shape is
  // red by name instead of a raw "startContinuable is not a function".
  if (SHAPE !== 'legacy') {
    console.error(`T15-PROOF FAIL: the legacy startContinuable path is unreachable on shape=${SHAPE}`)
    process.exit(1)
  }
  const started = await ctx.subagents.startContinuable({
    provider: 'spawn',
    label: child.label,
    request: {
      prompt: [{ type: 'text', text: child.text }],
      parent,
      agentOptions: { provider: child.route.provider, model: child.route.model },
    },
    signal: new AbortController().signal,
  })
  console.log(`T15-PROOF continuable child started: ${child.id} childId=${started.childId}`)
  startedChildren.push({ ...child, childId: started.childId })

  // Wait for the child's initial turn to settle and its Activation to release
  // (dsh's waitNoActivation pattern) — all local, mock streams instantly.
  const deadline = Date.now() + 10_000
  while (ctx.agents.get(started.childId) !== undefined) {
    if (Date.now() > deadline) {
      console.error(`T15-PROOF FAIL: ${child.id} child activation did not release within 10s`)
      process.exit(1)
    }
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

// ── T9-B3 F-01: start the two held cleanup probes (child-preset only) ────────
// Started AFTER the roster settles so every AC-5 record above stays exactly as
// proven. Their turns are HELD OPEN on the wire (`PROBE_HOLD_MS`), so both are
// still live when the cleanup below reads the survival face.
const probes = []
if (SHAPE === 'child-preset') {
  for (const probe of cleanupProbes) {
    const activation = await ctx.subagents.startActivation({
      provider: 'spawn',
      label: `t9 cleanup probe ${probe.id}`,
      prompt: [{ type: 'text', text: `t9 cleanup probe ${probe.id}` }],
      parent,
      agentOptions: { provider: routes.explore.provider, model: routes.explore.model },
      delivery: 'caller',
      signal: new AbortController().signal,
    })
    probes.push({ ...probe, childId: String(activation.childId), activation })
    // ONLY the `cleanup-exact` probe joins the exact-dispose loop. The backstop
    // probe's handle is deliberately dropped — drainDescendants([lead]) is the
    // only thing in this proof allowed to clear it.
    if (probe.disposed) activations.push(activation)
    const live = await runningIds()
    if (!live.includes(String(activation.childId))) {
      problems.push(`F-01 ${probe.id} probe is not running on the survival face right after start (running=[${live.join(', ')}]) — the cleanup assertion below would have nothing to clear`)
    } else {
      console.log(`T15-PROOF F-01 ${probe.id} probe live: childId=${activation.childId} running=[${live.join(', ')}]`)
    }
  }
}

// ── T9-B2 activation cleanup (new shape only): EXACT dispose, then the whole
// tree as the backstop. `activation.dispose()` releases ONE child; the plan
// §4.5/WP-5 face names `drainDescendants([lead])` as the tree backstop (rc.2
// dsh-subagent/lib/index.js:3131-3135 → manager.drainDescendants:1460-1469,
// which admits only live roots — `rootOf(root) === root`).
// T9-B3 F-01 (R2-F-01): both steps are asserted on the runtime's OWN survival
// face (see `runningIds` above) and the PASS banner is GENERATED from those
// assertions — the pre-T9-B3 `ctx.agents.get(childId)` filter was empty by
// construction (activation children are resident in the manager's own table,
// R2 raw/r2-inspect.log), so the old assertion AND its banner were
// unconditional. Step-by-step, every claim is a difference the call produced:
//   ① before: the face lists EXACTLY the two live probes,
//   ② after the exact-dispose loop: the exact probe left, the backstop probe is
//      STILL running (deleting the loop → ② red on the exact probe),
//   ③ after drainDescendants([lead]): 0 running children remain (deleting the
//      drain → ③ red on the backstop probe).
if (SHAPE === 'child-preset') {
  const exactProbe = probes.find((probe) => probe.disposed)
  const backstopProbe = probes.find((probe) => !probe.disposed)
  const wantBefore = probes.map((probe) => probe.childId).sort().join(',')
  const beforeRunning = await runningIds()
  let pinsOk = true
  if (beforeRunning.join(',') !== wantBefore) {
    pinsOk = false
    problems.push(`F-01 ① survival face before cleanup: running=[${beforeRunning.join(',')}] (want exactly [${wantBefore}] — the ${probes.length} held cleanup probes)`)
  } else {
    console.log(`T15-PROOF F-01 ① before cleanup: ${beforeRunning.length} running children on the survival face [${beforeRunning.join(',')}] (roster children already settled → inactive rows)`)
  }
  for (const activation of activations) {
    await activation.dispose()
    console.log(`T15-PROOF activation disposed: childId=${activation.childId} name=${JSON.stringify(activation.name)}`)
  }
  const afterDispose = await runningIds()
  const wantAfterDispose = backstopProbe === undefined ? '' : backstopProbe.childId
  if (afterDispose.join(',') !== wantAfterDispose) {
    pinsOk = false
    problems.push(`F-01 ② survival face after the exact dispose(): running=[${afterDispose.join(',')}] (want [${wantAfterDispose}] — ${exactProbe?.childId ?? 'the exact probe'} must leave by its own dispose(), ${backstopProbe?.childId ?? 'the backstop probe'} must NOT)`)
  } else {
    console.log(`T15-PROOF F-01 ② after exact dispose(): ${exactProbe?.childId} left the survival face, the never-disposed backstop probe is STILL running [${afterDispose.join(',')}]`)
  }
  await ctx.subagents.drainDescendants([parent])
  const residual = await runningIds()
  if (residual.length > 0) {
    pinsOk = false
    problems.push(`activation children still live after dispose()+drainDescendants([lead]) on the survival face: ${residual.join(', ')}`)
  }
  // The banner is GENERATED by the three pins above — it cannot print when any
  // of them is red (the pre-T9-B3 banner printed off an empty filter).
  if (pinsOk) {
    console.log(`T15-PROOF activation cleanup (F-01): ${beforeRunning.length} running children at ① → the exact dispose() loop removed ${beforeRunning.length - afterDispose.length} of them (leaving only the never-disposed backstop probe [${afterDispose.join(',')}]) → drainDescendants([lead]) removed the last ${afterDispose.length} → ${residual.length} running children remain on listDescendants`)
  }
}

// Flush the write-behind batcher deterministically: disposing the persistence
// fiber flushes every live session (installWritePath's effect disposer).
await persistenceFiber.dispose()

// Read the REAL artifacts from disk (recursive scan collecting EVERY session
// log; each header line carries the session id, origin, parentSession,
// delegationDepth).
function readSessionLogs(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      readSessionLogs(path, out)
    // Session format v3 (0.1.5-rc.1) names the artifact after its generation —
    // `session.v3.jsonl` — where rc.6 wrote a bare `session.jsonl`
    // (session-persistence-jsonl/src/format.ts:50-54). Match the GENERATION
    // PATTERN, not either literal: a hardcoded v3 name re-breaks at v4 exactly
    // as `session.jsonl` broke at v3.
    } else if (/^session(?:\.v\d+)?\.jsonl$/.test(entry.name)) {
      const text = readFileSync(path, 'utf8')
      const lines = text.split('\n').filter((line) => line.length > 0)
      out.push({ path, lines, header: JSON.parse(lines[0]), events: lines.slice(1).map((line) => JSON.parse(line)) })
    }
  }
  return out
}
const logs = new Map()
for (const found of readSessionLogs(root)) logs.set(found.header.id, found)
const parentLog = logs.get('t15-parent')
if (parentLog === undefined) problems.push('parent session.jsonl not found under the persistence root')
for (const child of startedChildren) {
  child.log = logs.get(String(child.childId))
  if (child.log === undefined) {
    problems.push(`${child.id} child session.jsonl (${child.childId}) not found under the persistence root`)
  }
}

let verdict
if (problems.length === 0) {
  console.log(`T15-PROOF parent log: ${parentLog.path}`)

  // Every roster child, explore included: the durable `subagent/descriptor`
  // (declared route, pre-turn) AND its own `request/header` (executed route)
  // must carry THAT child's resolved roster route (P2-T20 generalized the
  // T15 explore record to a second named row).
  const childHeaders = new Map()
  for (const child of startedChildren) {
    const childLog = child.log
    const want = `${child.route.provider}/${child.route.model}`
    console.log(`T15-PROOF child log (${child.id}): ${childLog.path}`)
    console.log(`T15-PROOF child header line (${child.id}): ${JSON.stringify(childLog.header)}`)
    if (childLog.header.origin !== 'subagent') {
      problems.push(`${child.id} header origin = ${JSON.stringify(childLog.header.origin)} (want "subagent")`)
    }
    if (childLog.header.parentSession !== 't15-parent') {
      problems.push(`${child.id} header parentSession = ${JSON.stringify(childLog.header.parentSession)} (want "t15-parent")`)
    }

    // Child: declared route in the durable descriptor (pre-turn record).
    const descriptorLine = childLog.lines.find((line) => line.includes('"subagent/descriptor"'))
    const descriptor = childLog.events.find((event) => event.type === 'subagent/descriptor')
    if (descriptorLine === undefined || descriptor === undefined) {
      problems.push(`${child.id} log has no subagent/descriptor event`)
    } else {
      console.log(`T15-PROOF child descriptor JSONL line (${child.id}, verbatim): ${descriptorLine}`)
      const d = descriptor.data
      // The emitted version must equal the runtime's OWN declared schema version
      // (SUBAGENT_DESCRIPTOR_VERSION: 2 on rc.6/rc.7, 3 on 0.1.2 — the 0.1.2 v3
      // bump). Stronger than a literal: it pins writer/constant agreement and is
      // never an open-ended range.
      if (d.version !== SUBAGENT_DESCRIPTOR_VERSION) {
        problems.push(`${child.id} descriptor version = ${d.version} (want ${SUBAGENT_DESCRIPTOR_VERSION}, this runtime's SUBAGENT_DESCRIPTOR_VERSION)`)
      }
      if (d.mode !== 'continuable') problems.push(`${child.id} descriptor mode = ${JSON.stringify(d.mode)} (want "continuable")`)
      if (d.provider !== 'spawn') problems.push(`${child.id} descriptor provider = ${JSON.stringify(d.provider)} (want "spawn")`)
      if (d.agentProvider !== child.route.provider) {
        problems.push(`${child.id} descriptor agentProvider = ${JSON.stringify(d.agentProvider)} (want "${child.route.provider}")`)
      }
      if (d.agentModel !== child.route.model) {
        problems.push(`${child.id} descriptor agentModel = ${JSON.stringify(d.agentModel)} (want "${child.route.model}")`)
      }
    }

    // Child: executed route in its own request/header; must equal the declared.
    const childHeader = lastRequestHeaderRoute(childLog.events)
    if (childHeader === undefined) {
      problems.push(`${child.id} log has no request/header event`)
    } else {
      childHeaders.set(child.id, childHeader)
      console.log(`T15-PROOF child request/header route (${child.id}): ${childHeader.provider}/${childHeader.model}`)
      if (childHeader.provider !== child.route.provider || childHeader.model !== child.route.model) {
        problems.push(`${child.id} request/header route = ${childHeader.provider}/${childHeader.model} (want "${want}")`)
      }
    }
  }

  // Parent: the MAIN agent's route record.
  const parentHeader = lastRequestHeaderRoute(parentLog.events)
  if (parentHeader === undefined) {
    problems.push('parent log has no request/header event')
  } else {
    console.log(`T15-PROOF parent request/header route: ${parentHeader.provider}/${parentHeader.model}`)
    if (parentHeader.provider !== routes.sisyphus.provider || parentHeader.model !== routes.sisyphus.model) {
      problems.push(`parent request/header route = ${parentHeader.provider}/${parentHeader.model} (want "${routes.sisyphus.provider}/${routes.sisyphus.model}")`)
    }
  }

  // Adapter boundary: the loop dispatched each planned turn on the resolved
  // route — one conductor turn plus one turn per roster child, counted per
  // provider route (P2-T20 replaced the fixed "parent adapter saw exactly 1"),
  // plus the held cleanup probes this shape started (F-01).
  const expectedCounts = new Map()
  for (const pair of [routes.sisyphus, ...children.map((child) => child.route), ...cleanupProbes.map(() => routes.explore)]) {
    const key = `${pair.provider}/${pair.model}`
    expectedCounts.set(key, (expectedCounts.get(key) ?? 0) + 1)
  }
  const observedCounts = new Map()
  for (const adapter of adapters.values()) {
    for (const request of adapter.requests) {
      const key = `${request.provider}/${request.model}`
      observedCounts.set(key, (observedCounts.get(key) ?? 0) + 1)
    }
  }
  for (const [key, want] of expectedCounts) {
    const got = observedCounts.get(key) ?? 0
    if (got !== want) problems.push(`adapter boundary: route ${key} dispatched ${got} time(s) (want ${want})`)
    else console.log(`T15-PROOF adapter boundary: ${key} dispatched ${got}×`)
  }
  for (const [key, got] of observedCounts) {
    if (!expectedCounts.has(key)) problems.push(`adapter boundary: unexpected route ${key} dispatched ${got} time(s)`)
  }

  // AC-5: the conductor's observed route must differ from the T15 explore
  // child's (the two-agent dual-model core the T15 verdict rests on).
  const exploreHeader = childHeaders.get('explore')
  if (exploreHeader !== undefined && parentHeader !== undefined
    && exploreHeader.provider === parentHeader.provider && exploreHeader.model === parentHeader.model) {
    problems.push(`AC-5 violated: parent and child observed on the SAME route ${parentHeader.provider}/${parentHeader.model}`)
  }

  verdict = routeLogVerdict({ childEvents: startedChildren[0].log.events, parentEvents: parentLog.events })
  console.log(`T15-PROOF verdict inputs: child route via ${verdict.child?.via ?? 'MISSING'} (${verdict.child?.provider ?? '?'}/${verdict.child?.model ?? '?'}), parent route via ${verdict.parent?.via ?? 'MISSING'} (${verdict.parent?.provider ?? '?'}/${verdict.parent?.model ?? '?'})`)
  if (verdict.verdict !== 'logged') problems.push(`routeLogVerdict selected '${verdict.verdict}' on the real logs (want 'logged')`)
  if (verdict.child?.via !== 'subagent/descriptor') problems.push(`child route must come from the descriptor (strongest pre-turn record), got via=${verdict.child?.via ?? 'MISSING'}`)
}

if (problems.length > 0) {
  console.error(`T15-PROOF FAIL: ${problems.join('; ')}`)
  process.exit(1)
}
console.log(`P-7 verdict: ${verdict.verdict} (shape=${SHAPE})`)
console.log(`T15-PROOF PASS [shape=${SHAPE}]: the installed dsh session JSONL records BOTH agents' RESOLVED routes — the ${SHAPE === 'child-preset' ? 'activation child\'s' : 'continuable child\'s'} declared route in \`subagent/descriptor\` (data.agentProvider/data.agentModel, resolved request-wins over parent at continuation.ts:413-414 ≡ lib/index.js:779-780) AND each agent's executed route in \`request/header\` (data.header.config.provider/model, agent-loop/src/agent.ts:466 ≡ dsh-agent-loop/lib/index.js:710-716); parent and child observed on two DIFFERENT routes (AC-5), and the dispatch reached the adapter boundary on those exact routes — no listener code needed`)

// P2-T20 — the generalization record, one line per roster child driven.
console.log(`T20-PROOF PASS: route logging holds for the non-explore roster child '${secondEntry.id}' too — descriptor ${children[1].route.provider}/${children[1].route.model} + its own request/header, plus the adapter-boundary dispatch count per resolved route (${children.length} roster children driven: ${children.map((child) => child.id).join(', ')})`)
