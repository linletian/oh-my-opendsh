#!/usr/bin/env node
// scripts/prove-explore-toolfilter.mjs — T12 (P-4, AC-6 negative-a); updated by
// P2-T15 for the roster-computed deny list: session-free proof that the
// concerto explore row's `toolFilter.deny` is ENFORCED through dsh's real
// child-composition path — not merely present as config text. A live model
// session closes the loop in T20; this script proves everything up to the model
// boundary by executing the installed dsh's own modules (read-only, exactly
// like T11's validator):
//
// The deny list is no longer the F1-era inline triple `[write, edit, explore]`:
// it is the read-only CLASS list computed by roster.ts's `denyToolNamesFor` —
// `[write, edit, ...DELEGATION_TOOL_NAMES]`, i.e. the two mutation tools plus
// ALL TEN delegation toolNames (explore, hephaestus, oracle, librarian,
// plan-consultant, plan-reviewer, atlas, multimodal-looker, sisyphus-junior,
// prometheus). This proof IMPORTS that list from roster.ts — the same single
// source the renderer consumes — so it follows the roster instead of restating
// it, and it also asserts the composed row's filter EQUALS that list (without
// that check the proof would validate the row against its own, possibly
// weakened, filter).
//
//   js-yaml (JSON_SCHEMA + !!js, the dialect dsh-app-boot loads compositions
//     with) parses the MATERIALIZED agent.cordis.yml;
//   @deepseek-ai/dsh-tool-subagent Config (schemastery) validates the explore
//     row — the value dsh passes as `request.toolFilter`
//     (tool-subagent src/index.ts:385; rc.6 lib/index.js:230);
//   @deepseek-ai/cordis Context + @deepseek-ai/dsh-system-prompt +
//     @deepseek-ai/dsh-tools build a real registry;
//   @deepseek-ai/dsh-scope createScope mints a parent agent-plane scope holding
//     the concerto tool roster and a CHILD scope bound under it — the same
//     ancestor layering composeFrom() produces for a real child
//     (agent-presets src/index.ts:316-325 binds the child key to the parent's
//     standing-mount scope, so preset rows are ANCESTOR contributions, the
//     exact branch ToolRuntime.view() filters: core/tools src/index.ts:1152-1193);
//   @deepseek-ai/dsh-subagent applyChildComposition — the REAL function every
//     in-process child runs in its creation window (subagent src/
//     child-agent.ts:163-175; rc.6 lib/index.js:570-583; called by the
//     continuation manager at continuation.ts:1003 and by the one-shot driver
//     at subagent-in-process-driver src/index.ts:122) — applies the row's
//     toolFilter via childCtx.tools.restrict().
//
// The denial becomes effective at exactly one place: restrict() appends a
// compiled {deny:Set} to the child scope's layer (core/tools src/index.ts:1071
// -1098; rc.6 lib/index.js:2772-2786), and view() then excludes any inherited
// name a layer does not admit (`layers.every(layer => layer.admits(name))`,
// src/index.ts:1174; rc.6 lib/index.js:2850). Consequences asserted below:
//   * schemas(childKey) — the model-facing tool list a presenter renders —
//     contains neither `write` nor `edit` NOR ANY of the ten delegation tools
//     (the read-only child never sees another agent's tool either);
//   * get/resolveExecution return undefined for all of them, so a hallucinated
//     call surfaces ToolNotFoundError UNKNOWN_TOOL, indistinguishable from a
//     tool that does not exist (src/index.ts:1204-1226; ToolNotFoundError :494);
//   * read/grep/glob/read_image + the platform shell (bash here, pwsh on win32)
//     survive — the deliberate OMO-faithful read-only surface (verdict (a), see
//     the T12 evidence log; read_image is the H-1 vision entry point);
//   * the parent scope's own view is untouched (restrictions are child-scoped).
//
// Modes:
//   (default)            expect-denied gate — the proofs above must ALL hold.
//   --expect reachable   failure-mode control for QA: run against a copy of
//                        the composition with the toolFilter block REMOVED;
//                        write/edit must be visible AND executable, proving the
//                        denied-mode assertions are sensitive, not vacuous.
//   --deny-extra <name>  unknown-name control: adds <name> to the deny list
//                        and expects applyChildComposition to throw
//                        "tools.restrict() names unknown global tool" verbatim
//                        (re-confirms T11's lazy-validation finding through the
//                        real path, and demonstrates why the platform-gated
//                        shell name can never be in the static deny list).
//
// Usage:
//   node scripts/prove-explore-toolfilter.mjs <dsh-node_modules> <agent.cordis.yml> [--expect denied|reachable] [--deny-extra <name>]
// Exit 0 = PASS (mode-dependent), exit 1 = FAIL.

import { readFileSync } from 'node:fs'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// The deny list this proof asserts is the roster's read-only class list
// (P2-T15). Import it from roster.ts — the single source the renderer itself
// consumes — through Node 24 type-stripping (P-8.6), the same move
// scripts/doctor-lite.mjs makes.
const { DELEGATION_TOOL_NAMES, MUTATION_TOOL_NAMES } = await import(
  new URL('../patches/omo-dsh/omo-agents/src/roster.ts', import.meta.url).href
)
const ROSTER_READ_ONLY_DENY = [...MUTATION_TOOL_NAMES, ...DELEGATION_TOOL_NAMES]

const [nm, compositionPath, ...flags] = process.argv.slice(2)
if (!nm || !compositionPath) {
  console.error('usage: prove-explore-toolfilter.mjs <dsh-node_modules> <agent.cordis.yml> [--expect denied|reachable] [--deny-extra <name>]')
  process.exit(1)
}
const expectMode = flags.includes('--expect') ? flags[flags.indexOf('--expect') + 1] : 'denied'
if (expectMode !== 'denied' && expectMode !== 'reachable') {
  console.error(`T12-PROOF FAIL: --expect must be denied|reachable, got "${expectMode}"`)
  process.exit(1)
}
const denyExtra = flags.includes('--deny-extra') ? flags[flags.indexOf('--deny-extra') + 1] : undefined
// ── T9-B2 (plan §4.5 / tasks T9): SHAPE dispatch ─────────────────────────────
// legacy (0.2.0, default): the row's inline `toolFilter.deny` through the REAL
// `applyChildComposition` → `tools.restrict` — untouched below.
// child-preset (0.2.2-rc.2): the row carries NO trio (rc.2 `tool-subagent`
// THROWS on `persona`/`toolFilter`, dsh-tool-subagent/lib/index.js:343) — the
// read-only surface is a COMPOSITION FACT: the selected child preset's rows
// omit the mutation and delegation plugins (`tool-fs {write:false, edit:false,
// applyPatch:false}`, no delegation rows at all), and the Host-global layer is
// closed by the roster's `restrictionFor(entry)` through the SAME real
// `tools.restrict`. Same SEMANTIC is asserted (the tool is absent from the
// child's face AND unexecutable), only the mechanism differs.
const SHAPE = process.env.OMO_RUNTIME_SHAPE ?? 'legacy'
if (!['legacy', 'child-preset'].includes(SHAPE)) {
  console.error(`T12-PROOF FAIL: OMO_RUNTIME_SHAPE must be legacy|child-preset, got "${SHAPE}"`)
  process.exit(1)
}

const imp = (p) => import(pathToFileURL(`${nm}/${p}`).href)
const yaml = (await imp('js-yaml/dist/js-yaml.mjs')).default
const { Config } = await imp('@deepseek-ai/dsh-tool-subagent/lib/index.js')
const { Context } = await imp('@deepseek-ai/cordis/lib/index.js')
const SystemPrompt = (await imp('@deepseek-ai/dsh-system-prompt/lib/index.js')).default
const ToolRuntime = (await imp('@deepseek-ai/dsh-tools/lib/index.js')).default
const { createScope } = await imp('@deepseek-ai/dsh-scope/lib/index.js')
const { applyChildComposition } = await imp('@deepseek-ai/dsh-subagent/lib/index.js')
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
  console.error(`T12-PROOF FAIL: expected exactly 1 tool-subagent-explore row, found ${found.length}`)
  process.exit(1)
}
let validated
try {
  validated = Config(found[0].config)
} catch (err) {
  console.error(`T12-PROOF FAIL: dsh-tool-subagent Config rejected the row: ${err.name}: ${err.message}`)
  process.exit(1)
}
let toolFilter = validated.toolFilter
// The composed row must BE the roster's read-only class list (P2-T15):
// reading the row's own filter without this check would let a weakened
// composition pass its own weaker expectation — the same vacuity the
// --expect reachable control guards against from the other side.
if (SHAPE === 'legacy' && expectMode === 'denied' && denyExtra === undefined
  && JSON.stringify(toolFilter) !== JSON.stringify({ deny: ROSTER_READ_ONLY_DENY })) {
  console.error(`T12-PROOF FAIL: composed explore deny=${JSON.stringify(toolFilter)} `
    + `(want the roster read-only class list ${JSON.stringify(ROSTER_READ_ONLY_DENY)})`)
  process.exit(1)
}
if (denyExtra !== undefined) {
  toolFilter = { ...(toolFilter ?? {}), deny: [...(toolFilter?.deny ?? []), denyExtra] }
}
console.log(`T12-PROOF row: toolName=${validated.toolName} toolFilter=${JSON.stringify(validated.toolFilter)}`
  + (denyExtra !== undefined ? ` (test-mutated: deny += "${denyExtra}")` : ''))

if (SHAPE === 'child-preset') {
  const { DELEGATION_ENTRIES, restrictionFor, RC2_DENY_TOOL_NAMES } = await import(
    new URL('../patches/omo-dsh/omo-agents/src/roster.ts', import.meta.url).href
  )
  const { buildChildPresetDefinitions } = await import(
    new URL('../patches/omo-dsh/omo-agents/src/child-presets.ts', import.meta.url).href
  )
  const seat = 'explore'
  const entry = DELEGATION_ENTRIES.find((e) => e.id === seat)
  if (entry === undefined) { console.error(`T12-PROOF FAIL: roster has no '${seat}' row`); process.exit(1) }
  const presetId = validated.agentPreset
  if (presetId === undefined || validated.toolFilter !== undefined || validated.persona !== undefined) {
    console.error(`T12-PROOF FAIL: shape=child-preset wants agentPreset and NO toolFilter/persona on the row (got agentPreset=${JSON.stringify(presetId)} toolFilter=${JSON.stringify(validated.toolFilter)})`)
    process.exit(1)
  }
  const def = buildChildPresetDefinitions().find((d) => d.id === presetId)
  if (def === undefined) { console.error(`T12-PROOF FAIL: no child preset definition for ${JSON.stringify(presetId)}`); process.exit(1) }
  // (1) COMPOSITION TREE: the preset's OWN rows must omit mutation + delegation.
  const fsRow = def.plugins.find((r) => String(r.name).endsWith('dsh-tool-fs'))
  const rowProblems = []
  if (fsRow === undefined) rowProblems.push('child preset carries no dsh-tool-fs row (the read face must be explicit)')
  else for (const knob of ['write', 'edit', 'applyPatch']) {
    if (fsRow.config?.[knob] !== false) rowProblems.push(`child preset tool-fs row ${knob}=${JSON.stringify(fsRow.config?.[knob])} (want false — the read-only seat cannot carry a mutation knob)`)
  }
  const delegationRows = def.plugins.filter((r) => String(r.name).includes('dsh-tool-subagent') && String(r.id) !== 'tool-subagent-control')
  if (delegationRows.length > 0) rowProblems.push(`child preset still declares delegation rows: ${delegationRows.map((r) => r.id).join(',')}`)
  const restriction = restrictionFor(entry)
  console.log(`T12-PROOF [child-preset] preset=${presetId} rows=${def.plugins.length} tool-fs=${JSON.stringify(fsRow?.config)} restriction=${JSON.stringify(restriction)}`)

  // (2) BEHAVIOUR: Host-global palette on the ancestor, restriction on the child.
  const ctx = new (await imp('@deepseek-ai/cordis/lib/index.js')).Context()
  await ctx.plugin((await imp('@deepseek-ai/dsh-system-prompt/lib/index.js')).default, {})
  await ctx.plugin((await imp('@deepseek-ai/dsh-tools/lib/index.js')).default, {})
  // A legacy tree mounted under the child-preset banner must fail BY NAME, not
  // with a raw module-not-found stack: every rc.2-only face is checked first.
  for (const face of ['dsh-tool-executor-native', 'dsh-fs-local', 'dsh-working-directory', 'dsh-agent-preset-registry']) {
    if (!existsSync(join(nm, '@deepseek-ai', face, 'lib', 'index.js'))) {
      console.error(`T12-PROOF FAIL [shape=child-preset]: the mounted tree at ${nm} has no @deepseek-ai/${face} — this is NOT a 0.2.2-rc.2 activation tree`)
      process.exit(1)
    }
  }
  // rc.2 dispatches through a selected EXECUTOR (`selectExecutor` → throws
  // TOOL_EXECUTOR_UNAVAILABLE without one, dsh-tools/lib/index.js:624-633), so
  // the child arm mounts the REAL native executor the base composition mounts.
  await ctx.plugin(await imp('@deepseek-ai/dsh-tool-executor-native/lib/index.js'))
  const { createScope } = await imp('@deepseek-ai/dsh-scope/lib/index.js')
  const SHELL = process.platform === 'win32' ? 'pwsh' : 'bash'
  // The Host-global layer is what `dsh-base` registers at ROOT and what a child
  // preset row can NEVER remove (plan §4.3 H-3): `working_directory`, the
  // conditionally-mounted delegation tools and the retired rc.2 names. Mutation
  // tools are NOT Host-global — they come from a preset's own `tool-fs` row, so
  // the read-only seat's omission is a composition fact, not a restriction.
  const HOST_GLOBAL = ['working_directory', ...DELEGATION_TOOL_NAMES, ...RC2_DENY_TOOL_NAMES]
  const CHILD_PRESET_FACE = ['read', 'read_image', 'glob', 'grep', SHELL]
  const stubTool = (name) => ({
    name,
    description: `probe stub for ${name}`,
    parameters: { type: 'object', properties: {} },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
    execute: () => Promise.resolve(`ran:${name}`),
  })
  // Root = the Host-global layer (visible to every scope, preset cannot remove).
  for (const name of HOST_GLOBAL) ctx.tools.register(stubTool(name))
  // The conductor's own agent-plane scope: its mutation tools are ITS seat's
  // `tool-fs` row, and they are NOT an ancestor of the child — with
  // `agentPreset` set, rc.2 mounts the preset and does NOT composeFrom the
  // parent (dsh-subagent/lib/index.js:321-327), so the child never inherits.
  const parentKey = { id: 't12-cp-parent' }
  let parentScope
  await ctx.plugin(Object.assign((inner) => { parentScope = createScope(inner, parentKey) }, { inject: ['tools', 'systemPrompt'] }))
  for (const name of ['write', 'edit']) parentScope.ctx.tools.register(stubTool(name))
  const childKey = { id: 't12-cp-child' }
  let childScope
  await ctx.plugin(Object.assign((inner) => { childScope = createScope(inner, childKey) }, { inject: ['tools', 'systemPrompt'] }))
  // The child's OWN face = exactly the tools the selected preset's rows admit
  // (`tool-fs {read:true, readImage:true, write:false, edit:false,
  // applyPatch:false}` + tool-fs-search + the platform shell).
  for (const name of CHILD_PRESET_FACE) childScope.ctx.tools.register(stubTool(name))
  let restrictThrew
  const restrictionApplied = { ...(restriction ?? {}) }
  if (denyExtra !== undefined) restrictionApplied.deny = [...(restrictionApplied.deny ?? []), denyExtra]
  if (expectMode === 'reachable') {
    // control: an orchestrator seat — its preset ADMITS write/edit and it gets
    // no deny layer, so both are visible and runnable (sensitivity, not vacuity).
    for (const name of ['write', 'edit']) childScope.ctx.tools.register(stubTool(name))
  } else {
    try { childScope.ctx.tools.restrict(restrictionApplied) } catch (err) { restrictThrew = err }
  }
  if (denyExtra !== undefined) {
    const msg = String(restrictThrew?.message ?? '')
    if (restrictThrew && /unknown global tool/.test(msg) && msg.includes(`"${denyExtra}"`)) {
      console.log(`T12-PROOF UNKNOWN-NAME PASS [child-preset]: tools.restrict() threw verbatim: ${msg}`)
      process.exit(0)
    }
    console.error(`T12-PROOF UNKNOWN-NAME FAIL [child-preset]: expected an unknown-global-tool throw naming "${denyExtra}", got: ${msg}`)
    process.exit(1)
  }
  if (restrictThrew) { console.error(`T12-PROOF FAIL [child-preset]: tools.restrict threw: ${restrictThrew?.message}`); process.exit(1) }
  const visible = ctx.tools.schemas(childKey).map((t) => t.name).sort()
  const execAsChild = async (name) => {
    // rc.2 batch face: one tool-call block per attempt, dispatched by the REAL
    // native pipeline. An absent tool surfaces at resolution, so the throw and
    // the errored result are the same fact here — normalise both to text.
    try {
      const r = await ctx.tools.execute({ signal: new AbortController().signal, calls: [{ type: 'tool-call', id: `t12-cp-${name}`, name, arguments: {} }], agent: childKey })
      // rc.2 batch shape (measured): { results: [{ callId, result: { isError,
      // error: { name:'ToolNotFoundError', code:'UNKNOWN_TOOL' }, content } }] }
      const entry = (r.results ?? [])[0]
      const res = entry?.result ?? entry
      const text = res?.content?.[0]?.text ?? JSON.stringify(res)
      return String(text)
    } catch (err) {
      const msg = String(err?.message ?? err)
      const inner = err?.partial ?? err?.cause
      const innerText = inner === undefined ? '' : JSON.stringify(inner)?.slice(0, 200) ?? ''
      return /unknown tool|not found|unavailable/i.test(`${msg} ${innerText}`) ? `Error: unknown tool "${name}" (thrown: ${msg.slice(0, 60)})` : `THREW: ${msg.slice(0, 120)}`
    }
  }
  const execResults = {}
  for (const name of ['write', 'edit', 'explore', 'read']) execResults[name] = await execAsChild(name)
  console.log(`T12-PROOF [child-preset] child visible (${visible.length}): ${visible.join(',')}`)
  console.log(`T12-PROOF [child-preset] exec: write=${execResults.write} edit=${execResults.edit} explore=${execResults.explore} read=${execResults.read}`)
  const problems2 = [...rowProblems]
  if (expectMode === 'reachable') {
    const ok = visible.includes('write') && visible.includes('edit') && execResults.write === 'ran:write' && execResults.edit === 'ran:edit'
    if (!ok) problems2.push(`reachable control failed: visible=[${visible.join(',')}] write=${execResults.write} edit=${execResults.edit}`)
    if (problems2.length > 0) { console.error(`T12-PROOF REACHABLE FAIL [child-preset]: ${problems2.join('; ')}`); process.exit(1) }
    console.log('T12-PROOF REACHABLE PASS [child-preset]: an unrestricted seat that declares write/edit sees and runs them — the denied-mode assertions are sensitive, not vacuous')
    process.exit(0)
  }
  for (const name of [...DELEGATION_TOOL_NAMES, ...RC2_DENY_TOOL_NAMES]) {
    if (visible.includes(name)) problems2.push(`${name} reachable to the child (restriction ${JSON.stringify(restriction)} did not close the Host-global layer)`)
  }
  for (const name of ['write', 'edit']) {
    if (visible.includes(name)) problems2.push(`${name} present in the child face (the preset's own rows must omit it)`)
    if (!String(execResults[name]).includes(`unknown tool "${name}"`)) problems2.push(`${name} exec = "${execResults[name]}" (want an unknown-tool refusal naming it)`)
  }
  if (!String(execResults.explore).includes('unknown tool "explore"')) problems2.push(`explore exec = "${execResults.explore}" (want an unknown-tool refusal naming it)`)
  if (execResults.read !== 'ran:read') problems2.push(`read exec = "${execResults.read}" (read must still run)`)
  if (restrictThrew) problems2.push('tools.restrict threw on the roster restriction')
  if (!ctx.tools.get('write', parentKey)) problems2.push('the conductor scope lost write (the child restriction leaked upward)')
  for (const keep of ['read', 'read_image', 'glob', 'grep', SHELL]) if (!visible.includes(keep)) problems2.push(`${keep} wrongly absent from the read-only child`)
  if (problems2.length > 0) { console.error(`T12-PROOF FAIL [shape=child-preset]: ${problems2.join('; ')}`); process.exit(1) }
  console.log(`T12-PROOF PASS [shape=child-preset]: the read-only surface is a COMPOSITION FACT — child preset ${presetId} declares tool-fs ${JSON.stringify(fsRow?.config)} and NO delegation rows, and the roster restriction ${JSON.stringify(restriction)} closes the ${HOST_GLOBAL.length}-name Host-global layer through the real tools.restrict; the child sees neither write/edit nor any of the ${DELEGATION_TOOL_NAMES.length} delegation tools, every denied call surfaces UNKNOWN_TOOL, read/read_image/glob/grep/${SHELL} survive, the parent keeps write`)
  process.exit(0)
}

// ── 2L. LEGACY DISPATCH (SHAPE=legacy ONLY — the child-preset arm above exits)
// The `toolFilter` + `applyChildComposition` body below is the 0.2.0 legacy
// surface (deleted at T12b); reaching it on another shape is red by this guard.
if (SHAPE !== 'legacy') {
  console.error(`T12-PROOF FAIL: the legacy toolFilter body is unreachable on shape=${SHAPE} (the child-preset arm must have exited before this line)`)
  process.exit(1)
}

// Build the real registry with the concerto roster on a parent scope ─────────
const ctx = new Context()
await ctx.plugin(SystemPrompt, {})
await ctx.plugin(ToolRuntime)

// Plain ToolDefinition shells (the shape dsh's own scoped.spec.ts registers):
// restriction semantics live in the registry, not in tool bodies. The roster
// mirrors the materialized concerto composition's model-facing tools
// (read/write/edit/read_image from tool-fs, glob/grep from tool-fs-search,
// the platform-gated shell, the ten named delegation tools of the P2-T15
// roster, and the remaining rows' tool names). The T11-era generic
// `subagent`/`subagent_fork` names are GONE from the composition (F1) and so
// are gone here: the stub roster tracks the real one.
const stubTool = (name) => ({
  name,
  description: `probe stub for ${name}`,
  parameters: { type: 'object', properties: {} },
  output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
  execute: () => Promise.resolve(`ran:${name}`),
})
const SHELL = process.platform === 'win32' ? 'pwsh' : 'bash'
const CONCERTO_TOOLS = [
  'read', 'write', 'edit', 'read_image', // tool-fs
  'glob', 'grep', // tool-fs-search
  SHELL, // tool-bash (non-win32) / tool-pwsh (win32), platform-gated rows
  'job_list', 'job_output', 'job_kill', // tool-jobs
  'skill', // tool-skill
  'create_goal', 'get_goal', 'update_goal', // tool-goal
  ...DELEGATION_TOOL_NAMES, // delegation group: the 10 named roster rows (P2-T15)
  'ask_user_question', // tool-ask-user
  'todo_write', // tool-todo
  'web_search', 'web_fetch', // tool-web (the template row sets `fetch: true`, so both tools register)
]

// The parent agent-plane scope plays the role of the preset's standing mount:
// composeFrom() binds a real child's scope key to exactly such an ancestor
// scope (agent-presets src/index.ts:323 bindScopeParent).
const parentKey = { id: 'concerto-parent-stub' }
let parentScope
await ctx.plugin(Object.assign(
  (inner) => { parentScope = createScope(inner, parentKey) },
  { inject: ['tools', 'systemPrompt'] },
))
for (const name of CONCERTO_TOOLS) parentScope.ctx.tools.register(stubTool(name))

const childKey = { id: 'explore-child-stub' }
let childScope
await ctx.plugin(Object.assign(
  (inner) => { childScope = createScope(inner, childKey, { parent: parentKey }) },
  { inject: ['tools', 'systemPrompt'] },
))

const childToolNames = () => ctx.tools.schemas(childKey).map((t) => t.name).sort()
async function execAsChild(name) {
  const result = await ctx.tools.execute({
    signal: new AbortController().signal,
    callId: CallIdCtor(`t12-probe-${name}`),
    name,
    arguments: {},
    agent: childKey,
  })
  const first = result.content[0]
  return first?.type === 'text' ? first.text : JSON.stringify(result.content)
}

const before = childToolNames()
console.log(`T12-PROOF child visible BEFORE applyChildComposition (${before.length}): ${before.join(',')}`)

// ── 3. Run the REAL child composition with the row's own toolFilter ─────────
let restrictThrew
try {
  applyChildComposition(
    childScope.ctx,
    { id: parentKey.id, ctx: parentScope.ctx },
    { ...(toolFilter !== undefined ? { toolFilter } : {}) },
  )
} catch (err) {
  restrictThrew = err
}

// Unknown-name control mode: the throw IS the expected outcome.
if (denyExtra !== undefined) {
  const msg = String(restrictThrew?.message ?? restrictThrew)
  if (restrictThrew && /unknown global tool/.test(msg) && msg.includes(`"${denyExtra}"`)) {
    console.log(`T12-PROOF UNKNOWN-NAME PASS: applyChildComposition → tools.restrict() threw verbatim: ${msg}`)
    process.exit(0)
  }
  console.error(`T12-PROOF UNKNOWN-NAME FAIL: expected unknown-global-tool throw naming "${denyExtra}", got: ${msg}`)
  process.exit(1)
}
if (restrictThrew) {
  console.error(`T12-PROOF FAIL: applyChildComposition threw: ${restrictThrew?.message ?? restrictThrew}`)
  process.exit(1)
}

const after = childToolNames()
console.log(`T12-PROOF child visible AFTER  applyChildComposition (${after.length}): ${after.join(',')}`)

const writeExec = await execAsChild('write')
const editExec = await execAsChild('edit')
const readExec = await execAsChild('read')
// The F1 case generalized: one delegation tool as the representative of the
// ten (the visible-list assertions below cover all of them).
const exploreExec = await execAsChild('explore')
console.log(`T12-PROOF exec as child: write → ${writeExec}`)
console.log(`T12-PROOF exec as child: edit → ${editExec}`)
console.log(`T12-PROOF exec as child: read → ${readExec}`)
console.log(`T12-PROOF exec as child: explore → ${exploreExec}`)
const parentSeesWrite = ctx.tools.get('write', parentKey) !== undefined
console.log(`T12-PROOF parent scope still sees write: ${parentSeesWrite}`)

// ── 4a. Failure-mode control: toolFilter removed → write/edit reachable ─────
if (expectMode === 'reachable') {
  const ok = after.includes('write') && after.includes('edit')
    && writeExec === 'ran:write' && editExec === 'ran:edit'
  if (ok) {
    console.log('T12-PROOF REACHABLE PASS: without the toolFilter row the child sees AND executes write/edit — the denied-mode assertions are sensitive, not vacuous')
    process.exit(0)
  }
  console.error(`T12-PROOF REACHABLE FAIL: expected write/edit reachable; visible=[${after.join(',')}] write="${writeExec}" edit="${editExec}"`)
  process.exit(1)
}

// ── 4b. Expect-denied gate ──────────────────────────────────────────────────
const problems = []
// Every name in the roster-computed deny list must be physically absent from
// the child's model-facing list (P2-T15: write/edit AND the ten delegation
// tools), and the read-only surface must survive intact.
for (const name of ROSTER_READ_ONLY_DENY) {
  if (after.includes(name)) problems.push(`${name} still visible to the child`)
}
for (const keep of ['read', 'read_image', 'glob', 'grep', SHELL]) {
  if (!after.includes(keep)) problems.push(`${keep} wrongly removed from the child`)
}
if (writeExec !== 'Error: unknown tool "write"') problems.push(`write exec = "${writeExec}" (want Error: unknown tool "write")`)
if (editExec !== 'Error: unknown tool "edit"') problems.push(`edit exec = "${editExec}" (want Error: unknown tool "edit")`)
if (exploreExec !== 'Error: unknown tool "explore"') problems.push(`explore exec = "${exploreExec}" (want Error: unknown tool "explore")`)
if (readExec !== 'ran:read') problems.push(`read exec = "${readExec}" (read must still run)`)
if (!parentSeesWrite) problems.push('parent scope lost write (restriction leaked upward)')
if (problems.length > 0) {
  console.error(`T12-PROOF FAIL: ${problems.join('; ')}`)
  process.exit(1)
}
console.log(`T12-PROOF PASS: deny=[${ROSTER_READ_ONLY_DENY.join(',')}] enforced by the installed dsh's real child-composition path — `
  + `the child's model-facing tool list excludes write/edit AND all ${DELEGATION_TOOL_NAMES.length} delegation tools, `
  + `execution surfaces UNKNOWN_TOOL, read/read_image/grep/glob/${SHELL} retained (OMO-faithful read-only surface), `
  + 'parent scope unaffected')
