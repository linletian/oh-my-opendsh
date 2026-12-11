#!/usr/bin/env node
// scripts/prove-guardrail-deny-path.mjs — P3-T19 (plan §4.7 门 8; R-9): the
// session-level proof that a Phase 3 B-mode guardrail really REFUSES, and that
// a throwing listener fails the ONE call without killing the pipeline.
//
// Precedent: scripts/prove-explore-toolfilter.mjs (T12). Same discipline — the
// INSTALLED dsh's own modules do the work, a real registry is built in-process,
// and only the leaves are stubs; no LLM, no network, no boot.
//
// What is REAL here:
//   * the materialized concerto composition (argv[2]) — the prometheus row's
//     OWN toolFilter is read from the file the installer ships;
//   * @deepseek-ai/dsh-tool-subagent applyChildComposition → tools.restrict,
//     i.e. the exact child-composition path a delegated subagent runs;
//   * @deepseek-ai/dsh-tools ToolRuntime.execute — the full staged scheduler:
//     prepareExecution → the real `tools/pre-execute` waterfall → deny
//     materialization (`Error: ${reason}`, isError, dsh-tools:3127-3140) →
//     dispatch → the real `tools/post-execute` waterfall → finalize;
//   * the plugin's OWN registrar `registerPrometheusMdOnly` (imported from
//     patches/omo-dsh/omo-hooks/src/hooks/prometheus-md-only.ts) driven through
//     the manifest row (HOOK_MANIFEST) — never a restated event literal;
//   * the plugin's OWN reason/reminder text and persona anchor constants, so a
//     wording drift fails this proof instead of passing a stale copy.
//
// What is stubbed (declared honestly): the tool BODIES (they only count calls),
// the agent identity leaf (`session.ownEvents()` → a descriptor carrying the
// `omo-prometheus` persona), and the `tools/pre-execute` / `tools/post-execute`
// observers the R-9 half registers.
//
// Parts:
//   ① the B-mode DENY decision is effective, at session level, in both filters:
//      ①a the prometheus row's OWN read-only class filter hides write/edit and
//          every delegation tool from the child scope (defence in depth: the
//          guard's own gate is structurally unreachable for a real prometheus
//          delegation);
//      ①b with the filter relaxed exactly the way the P3-T16 e2e relaxes it in
//          its sandbox preset (write/edit dropped from the deny list), the
//          listener itself refuses a non-.md write: isError, reason verbatim,
//          `Error: [prometheus-md-only] …`, body NEVER dispatched;
//      ①c control: the same relaxed child writing `.omo/plans/*.md` is ALLOWED
//          (body dispatched) and its D-half appends the workflow reminder;
//      ①d control: the same non-.md write from a child WITHOUT the prometheus
//          descriptor is allowed — the identity gate is not "everyone";
//   ② R-9 (listener throw semantics; the plan revision corrected the draft's
//      "freeze every tool call" wording to "this call only"):
//      ②a a throwing `tools/pre-execute` listener → that call is an isError
//          final-result and BYPASSES `tools/post-execute` entirely (the
//          dsh-tools prepareExecution catch);
//      ②b the next call succeeds and its post-execute listeners DO run (the
//          pipeline is alive — one bad listener is not a dead harness);
//      ②c a throwing `tools/post-execute` listener replaces an already
//          DISPATCHED successful result with an isError (the documented LOSSY
//          half of R-9; the body had already run);
//      ②d the call after that succeeds again;
//      ②e the REAL guard's own fail-open discipline: an execution whose
//          identity read throws (a `session` accessor that throws) is
//          ALLOWED, not blocked — a throw on pre-execute is fail-CLOSED, so a
//          guard that wants "no decision" must swallow its own errors
//          (discipline ② in index.ts).
//
// Usage:
//   node scripts/prove-guardrail-deny-path.mjs <dsh-node_modules> <agent.cordis.yml>
// Exit 0 = PASS, exit 1 = FAIL (with every failed assertion printed).

import { readFileSync } from 'node:fs'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const [nm, compositionPath] = process.argv.slice(2)
if (!nm || !compositionPath) {
  console.error('usage: prove-guardrail-deny-path.mjs <dsh-node_modules> <agent.cordis.yml>')
  process.exit(1)
}

const problems = []
const fail = (message) => problems.push(message)
const note = (message) => console.log(`P3T19-PROOF ${message}`)

const imp = (p) => import(pathToFileURL(`${nm}/${p}`).href)
const yaml = (await imp('js-yaml/dist/js-yaml.mjs')).default
const { Context } = await imp('@deepseek-ai/cordis/lib/index.js')
const SystemPrompt = (await imp('@deepseek-ai/dsh-system-prompt/lib/index.js')).default
const ToolRuntime = (await imp('@deepseek-ai/dsh-tools/lib/index.js')).default
const { createScope } = await imp('@deepseek-ai/dsh-scope/lib/index.js')
const { applyChildComposition } = await imp('@deepseek-ai/dsh-subagent/lib/index.js')
const llmForId = await imp('@deepseek-ai/dsh-llm/lib/index.js')
const CallIdCtor = llmForId.ToolCallId ?? llmForId.CallId

const hooksSrc = new URL('../patches/omo-dsh/omo-hooks/src/', import.meta.url)
const {
  registerPrometheusMdOnly,
  PROMETHEUS_PERSONA_ANCHOR,
  PROMETHEUS_WORKFLOW_REMINDER,
  PROMETHEUS_KNOWN_CHILD_PRESET_IDS,
  HOOK_NAME,
} = await import(new URL('hooks/prometheus-md-only.ts', hooksSrc).href)
// T9-B3 F-02 (R2-F-02): the identity read the GUARD performs is importable, so
// the child-preset arm pins it instead of only narrating it.
const {
  readChildIdentity,
  scanDescriptorPersona,
  narrowPresetProjections,
} = await import(new URL('child-identity.ts', hooksSrc).href)
const { HOOK_MANIFEST } = await import(new URL('manifest.ts', hooksSrc).href)
// The roster's delegation tool names: the read-only class filter denies them,
// and the stub palette must register them so tools.restrict() can validate the
// names (it rejects unknown global tools — T11's lazy validation).
const { DELEGATION_TOOL_NAMES } = await import(
  new URL('../patches/omo-dsh/omo-agents/src/roster.ts', import.meta.url).href
)

// ── SHAPE (T9-B2 / T12b-B1c single form) ──────────────────────────────────────
// child-preset (0.2.2-rc.2) is the only form: NO toolFilter exists on the row
// (rc.2 tool-subagent THROWS on it), the read-only surface is the CHILD PRESET's
// own rows, the child's identity comes from the EFFECTIVE PRESET
// (`header.agentPreset` → the REAL `agentPresetProjectionDefinition` →
// `presetForSession`, child-identity ③④), and dispatch goes through the REAL
// native tool executor. Every part ①a–①d and every R-9 half ②a–②e is asserted
// with the SAME constants; nothing here relaxes an assertion.
const SHAPE = 'child-preset'
note(`shape=${SHAPE}`)

const manifestRow = (id) => {
  const entry = HOOK_MANIFEST.find((row) => row.id === id)
  if (entry === undefined) throw new Error(`manifest row '${id}' not found`)
  return entry
}

// ── 1. The materialized row this proof is about ─────────────────────────────
const JsExpr = new yaml.Type('tag:yaml.org,2002:js', {
  kind: 'scalar',
  resolve: (d) => typeof d === 'string',
  construct: (d) => ({ __jsExpr: d }),
})
const rows = yaml.load(readFileSync(compositionPath, 'utf8'), { schema: yaml.JSON_SCHEMA.extend(JsExpr) })
const prometheusRows = []
const walk = (list) => {
  for (const row of list) {
    if (row && typeof row === 'object') {
      if (row.id === 'tool-subagent-prometheus') prometheusRows.push(row)
      if (Array.isArray(row.config)) walk(row.config)
    }
  }
}
walk(rows)
if (prometheusRows.length !== 1) {
  console.error(`P3T19-PROOF FAIL: expected exactly 1 tool-subagent-prometheus row, found ${prometheusRows.length}`)
  process.exit(1)
}
const rowCfg = prometheusRows[0].config ?? {}
const rowFilter = rowCfg.toolFilter
// child-preset row: no inline toolFilter/persona, agentPreset selects the read
// only child preset whose own rows carry the read-only surface.
if (SHAPE === 'child-preset' && (rowCfg.agentPreset === undefined || rowCfg.toolFilter !== undefined || rowCfg.persona !== undefined)) {
  console.error(`P3T19-PROOF FAIL: shape=child-preset wants agentPreset and no toolFilter/persona (got ${JSON.stringify(rowCfg)})`)
  process.exit(1)
}
note(`row: tool-subagent-prometheus agentPreset=${JSON.stringify(rowCfg.agentPreset)}`)


if (SHAPE === 'child-preset') {
  const fs = await import('node:fs')
  const { Context, Service } = await imp('@deepseek-ai/cordis/lib/index.js')
  const rcSubMod = await imp('@deepseek-ai/dsh-subagent/lib/index.js')
  const { applyChildComposition: applyRc2, buildPresetDefsUnused } = rcSubMod
  void buildPresetDefsUnused
  const { AgentPresetRegistry, agentPresetProjectionDefinition } = await imp('@deepseek-ai/dsh-agent-preset-registry/lib/index.js')
  const { buildChildPresetDefinitions } = await import(new URL('../patches/omo-dsh/omo-agents/src/child-presets.ts', import.meta.url).href)
  const { restrictionFor, DELEGATION_ENTRIES } = await import(new URL('../patches/omo-dsh/omo-agents/src/roster.ts', import.meta.url).href)
  const CallIdCtor = llmForId.ToolCallId ?? llmForId.CallId
  void CallIdCtor

  // A NON-activation tree mounted under this banner must fail BY NAME, not
  // with a raw module-not-found stack: every rc.2-only face is checked first.
  for (const face of ['dsh-tool-executor-native', 'dsh-fs-local', 'dsh-working-directory', 'dsh-agent-preset-registry']) {
    if (!existsSync(join(nm, '@deepseek-ai', face, 'lib', 'index.js'))) {
      console.error(`P3T19-PROOF FAIL [shape=child-preset]: the mounted tree at ${nm} has no @deepseek-ai/${face} — this is NOT a 0.2.2-rc.2 activation tree`)
      process.exit(1)
    }
  }
  const ctxR = new Context()
  await ctxR.plugin((await imp('@deepseek-ai/dsh-system-prompt/lib/index.js')).default, {})
  await ctxR.plugin((await imp('@deepseek-ai/dsh-tools/lib/index.js')).default, {})
  await ctxR.plugin((await imp('@deepseek-ai/dsh-llm/lib/index.js')).default)
  await ctxR.plugin((await imp('@deepseek-ai/dsh-session/lib/index.js')).default)
  await ctxR.plugin((await imp('@deepseek-ai/dsh-agent/lib/index.js')).default)
  // R2-H-5: the REAL sessionProjections registry — no stub in this arm.
  await ctxR.plugin((await imp('@deepseek-ai/dsh-session-projection/lib/index.js')).default)
  await ctxR.plugin((await imp('@deepseek-ai/dsh-fs-local/lib/index.js')).default, {})
  await ctxR.plugin((await imp('@deepseek-ai/dsh-working-directory/lib/index.js')).default, { defaultDirectory: process.cwd() })
  const persistR = await ctxR.plugin(await imp('@deepseek-ai/dsh-session-persistence-jsonl/lib/index.js'), { root: fs.mkdtempSync('/tmp/p3t19-rc2-'), compression: 'none', packChunks: false })
  await ctxR.plugin((await imp('@deepseek-ai/dsh-agent-loop/lib/index.js')).default, { agents: [] })
  await ctxR.plugin(await imp('@deepseek-ai/dsh-tool-executor-native/lib/index.js'))
  await ctxR.plugin(rcSubMod.default)
  await ctxR.plugin(await imp('@deepseek-ai/dsh-subagent-spawn-in-process/lib/index.js'), { providerName: 'spawn' })
  await ctxR.plugin((await imp('@deepseek-ai/cordis-plugin-loader/lib/index.js')).default, {})
  const promRow = rows.find((r) => r.id === 'tool-subagent-prometheus')
  void promRow
  const promPresetId = (yamlCfg) => yamlCfg.agentPreset
  const rc2Registry = await ctxR.plugin(AgentPresetRegistry, { default: promPresetId(rowCfg) ?? 'concerto' })
  void rc2Registry
  const defs = buildChildPresetDefinitions()
  const offs = []
  for (const d of defs) offs.push(await ctxR.get('agentPresets').register(d))
  // ①a' — the CHILD PRESET's own rows are the read-only composition fact.
  const presetDef = defs.find((d) => d.id === rowCfg.agentPreset)
  if (presetDef === undefined) { console.error(`P3T19-PROOF FAIL [child-preset]: no child preset ${JSON.stringify(rowCfg.agentPreset)}`); process.exit(1) }
  const fsRow = presetDef.plugins.find((r) => String(r.name).endsWith('dsh-tool-fs'))
  for (const knob of ['write', 'edit', 'applyPatch']) {
    if (fsRow?.config?.[knob] !== false) fail(`①a' child preset ${presetDef.id} tool-fs ${knob}=${JSON.stringify(fsRow?.config?.[knob])} (want false)`)
  }
  const seatEntry = DELEGATION_ENTRIES.find((e) => e.id === 'prometheus')
  const restriction = restrictionFor(seatEntry)
  note(`①a' child preset ${presetDef.id} tool-fs=${JSON.stringify(fsRow?.config)} restriction=${JSON.stringify(restriction)}`)

  const SHELL = process.platform === 'win32' ? 'pwsh' : 'bash'
  const bodyCallsR = new Map()
  const stubToolR = (name) => ({
    name,
    description: `probe stub for ${name}`,
    parameters: { type: 'object', properties: {} },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
    execute: () => { bodyCallsR.set(name, (bodyCallsR.get(name) ?? 0) + 1); return Promise.resolve(`ran:${name}`) },
  })
  // Host-global root layer (preset rows can never remove it) + roster restriction.
  for (const name of ['working_directory', ...DELEGATION_TOOL_NAMES, 'apply_patch', 'subagent', 'subagent_fork']) ctxR.tools.register(stubToolR(name))
  const { createScope } = await imp('@deepseek-ai/dsh-scope/lib/index.js')
  const parentKeyR = { id: 'p3t19-rc2-parent' }
  let parentScopeR
  await ctxR.plugin(Object.assign((inner) => { parentScopeR = createScope(inner, parentKeyR) }, { inject: ['tools', 'systemPrompt'] }))
  for (const name of ['write', 'edit', 'read', 'glob']) parentScopeR.ctx.tools.register(stubToolR(name))

  // EFFECTIVE-PRESET fixture: `header.agentPreset` is stamped by rc.2
  // childSessionMeta; the REAL projection definition derives the state from it
  // (`init: (header) => header.agentPreset ?? null`), and the guard reads it
  // through `presetForSession` / `stateOf` — the identity is NOT a hand-written
  // persona this time (Q-4: rc.2 descriptors carry no persona).
  // REAL sessions on the REAL store: `childSessionMeta` stamps origin +
  // agentPreset into the durable header at creation, and the REAL registry
  // derives the effective preset from that header (the projection above is the
  // registry's OWN definition, registered once by the registry itself — this
  // proof re-registers nothing).
  const makeSession = (id, agentPreset) => ctxR.sessions.create(id, {
    meta: { cwd: process.cwd(), origin: 'subagent', agentPreset },
  })
  if (typeof ctxR.get('agentPresets')?.presetForSession !== 'function' || typeof ctxR.sessions?.create !== 'function') {
    console.error('P3T19-PROOF FAIL [child-preset]: the real agentPresets/sessions faces are not observable — the effective-preset fixture would be a stub')
    process.exit(1)
  }
  const effectiveOf = (session) => ctxR.get('agentPresets').presetForSession(session)
  const childKeyWith = (id, session) => ({ id, session })
  const makeChildScope = async (key, restrict) => {
    let scope
    await ctxR.plugin(Object.assign((inner) => { scope = createScope(inner, key) }, { inject: ['tools', 'systemPrompt'] }))
    for (const name of ['read', 'glob', 'grep', SHELL]) scope.ctx.tools.register(stubToolR(name))
    if (restrict) scope.ctx.tools.restrict(restrict)
    return scope
  }
  const promChild = childKeyWith('p3t19-rc2-prom', makeSession('p3t19-rc2-prom', rowCfg.agentPreset))
  await makeChildScope(promChild, restriction)
  const relaxedChild = childKeyWith('p3t19-rc2-prom-relaxed', makeSession('p3t19-rc2-prom-relaxed', rowCfg.agentPreset))
  const relaxedScope = await makeChildScope(relaxedChild, null)
  // The relaxed arm mirrors the e2e sandbox preset: write/edit admitted, guard left armed.
  for (const name of ['write', 'edit']) relaxedScope.ctx.tools.register(stubToolR(name))
  relaxedScope.ctx.tools.register(stubToolR('probe_tool'))
  const plainChild = childKeyWith('p3t19-rc2-plain', makeSession('p3t19-rc2-plain', 'omo-explore'))
  const plainScope = await makeChildScope(plainChild, restriction)
  plainScope.ctx.tools.register(stubToolR('write'))

  // The real guard, registered from the plugin's own registrar + manifest row,
  // reading the effective preset through the REAL projections face.
  // No hand-written projection face: the registrar feature-detects the REAL
  // `agentPresets` service (presetForSession) that is already mounted here.
  registerPrometheusMdOnly(ctxR, manifestRow('prometheus-md-only'))
  // ── T9-B3 F-02 (R2-F-02): IDENTITY SOURCE, ASSERTED ───────────────────────
  // R2's mutation M-2b swapped this fixture back to a faithful LEGACY hand-
  // written persona session (no `agentPreset` in the header, persona in the
  // descriptor) and the arm stayed GREEN while its note printed
  // `prometheus child preset=null` — the guard was armed by the legacy persona
  // fallback (child-identity step ⑤), and the PASS banner still claimed the
  // EFFECTIVE PRESET. Three pins make that falsifiable, all through the faces
  // the guard itself uses (child-identity.ts:199-200 / :162-184 / :247-262):
  //   ⑴ `effectiveOf(promChild.session)` IS the rendered child preset,
  //   ⑵ that session carries NO descriptor persona,
  //   ⑶ `readChildIdentity` therefore resolves through the PRESET step
  //       (`{child:true, presetId}`), never `{legacyPersona}`/`{undecidable}`.
  // A THROW from the registry read is itself the signal that the session is not
  // an rc.2 header-agentPreset session (R2: a crash is not an assertion red), so
  // the F-02 preset read is narrowed and reported, never allowed to die raw.
  const effectiveSafe = (session) => {
    try {
      return { ok: true, value: effectiveOf(session) }
    } catch (error) {
      return { ok: false, value: undefined, threw: String(error?.message ?? error) }
    }
  }
  const promEffectiveRead = effectiveSafe(promChild.session)
  if (!promEffectiveRead.ok) {
    fail(`①b' F-02 effectiveOf(promChild.session) THREW (${JSON.stringify(promEffectiveRead.threw)}) — the prometheus child is not a REAL rc.2 session whose header stamps agentPreset, so the guard cannot be armed on the effective preset here`)
  }
  const promEffective = promEffectiveRead.value
  if (promEffectiveRead.ok && promEffective !== rowCfg.agentPreset) {
    fail(`①b' F-02 the prometheus child's EFFECTIVE preset is ${JSON.stringify(promEffective)} (want ${JSON.stringify(rowCfg.agentPreset)}) — the guard is not armed on the effective preset`)
  }
  const promPersona = scanDescriptorPersona(promChild.session)
  if (promPersona.persona !== undefined) {
    fail(`①b' F-02 the prometheus child's descriptor carries a persona (${JSON.stringify(String(promPersona.persona).slice(0, 60))}…) — rc.2 descriptors carry NO persona (Q-4); a hand-written legacy persona fixture is not this shape`)
  }
  const promIdentity = readChildIdentity(promChild.session, {
    knownChildPresetIds: PROMETHEUS_KNOWN_CHILD_PRESET_IDS,
    projections: narrowPresetProjections(ctxR.get('agentPresets')),
  })
  if (promIdentity.child !== true || promIdentity.presetId !== rowCfg.agentPreset) {
    fail(`①b' F-02 readChildIdentity on the prometheus child = ${JSON.stringify(promIdentity)} (want {child:true, presetId:${JSON.stringify(rowCfg.agentPreset)}} — resolved by the PRESET step, not {legacyPersona}/{undecidable})`)
  }
  const plainIdentity = readChildIdentity(plainChild.session, {
    knownChildPresetIds: PROMETHEUS_KNOWN_CHILD_PRESET_IDS,
    projections: narrowPresetProjections(ctxR.get('agentPresets')),
  })
  if (plainIdentity.presetId === rowCfg.agentPreset) {
    fail(`①d' F-02 the non-prometheus control resolves to the prometheus preset (${JSON.stringify(plainIdentity)}) — the identity read is not selective`)
  }
  note(`①b' real guard armed on the effective-preset face (prometheus child preset=${JSON.stringify(promEffectiveRead.ok ? promEffective : `THREW:${promEffectiveRead.threw}`)}, descriptor persona=${JSON.stringify(promPersona.persona)}, identity=${JSON.stringify(promIdentity)}; control identity=${JSON.stringify(plainIdentity)})`)

  const visibleR = (key) => ctxR.tools.schemas(key).map((t) => t.name).sort()
  const execAsR = async (agent, name, args) => {
    try {
      const r = await ctxR.tools.execute({ signal: new AbortController().signal, calls: [{ type: 'tool-call', id: `p3t19-${name}-${Math.random().toString(36).slice(2)}`, name, arguments: args }], agent })
      const entry = (r.results ?? [])[0]
      const res = entry?.result ?? entry
      return { text: res?.content?.[0]?.text ?? JSON.stringify(res), isError: res?.isError === true, contexts: r.additionalContexts }
    } catch (err) {
      return { text: `THREW: ${String(err?.message ?? err)}`, isError: true, contexts: [] }
    }
  }
  if (visibleR(promChild).includes('write') || visibleR(promChild).includes('explore')) {
    fail(`①a' the guarded child still sees write/edit/delegation (visible=${visibleR(promChild).join(',')})`)
  }
  if (!visibleR(relaxedChild).includes('write')) fail("①b' relaxed child does not see write — the B-gate would be untestable")

  bodyCallsR.clear()
  const deniedR = await execAsR(relaxedChild, 'write', { file_path: 'src/p3t19-evil.ts' })
  if (!deniedR.isError) fail(`①b' non-.md write was NOT denied on the child-preset arm (${JSON.stringify(deniedR.text.slice(0, 120))})`)
  if (!deniedR.text.startsWith(`Error: [${HOOK_NAME}]`)) fail(`①b' deny text=${JSON.stringify(deniedR.text.slice(0, 90))} (want the guard's own ${HOOK_NAME} prefix)`)
  if (!deniedR.text.includes('src/p3t19-evil.ts')) fail('①b' + ' deny reason does not name the attempted path')
  if ((bodyCallsR.get('write') ?? 0) !== 0) fail("①b' the write body RAN despite the deny")
  note(`①b' denied non-.md write on the effective-preset child: ${JSON.stringify(deniedR.text.slice(0, 110))}… body=${bodyCallsR.get('write') ?? 0}`)

  const allowedR = await execAsR(relaxedChild, 'write', { file_path: '.omo/plans/p3t19.md' })
  if (allowedR.isError) fail(`①c' allowed control FAILED (${JSON.stringify(allowedR.text.slice(0, 110))})`)
  if ((bodyCallsR.get('write') ?? 0) !== 1) fail(`①c' allowed control dispatched ${bodyCallsR.get('write') ?? 0} time(s) (want 1)`)
  const reminderMarker = PROMETHEUS_WORKFLOW_REMINDER.split('\n').map((l) => l.trim()).find((l) => l.length > 0)
  if (reminderMarker === undefined || !allowedR.text.includes(PROMETHEUS_WORKFLOW_REMINDER.trim())) {
    fail(`①c' the allowed plans write carries no D-half reminder (marker ${JSON.stringify(reminderMarker)})`)
  }
  note("①c' control: .omo/plans/*.md allowed, D-half reminder appended (child-preset arm)")

  const plainR = await execAsR(plainChild, 'write', { file_path: 'src/p3t19-evil.ts' })
  if (plainR.isError) fail(`①d' identity control FAILED: a child whose effective preset is omo-explore was denied (${JSON.stringify(plainR.text.slice(0, 110))})`)
  note(`①d' control: effective preset ${JSON.stringify(effectiveSafe(plainChild.session).value)} is not prometheus → allowed`)

  // R-9 half on the same real pipeline (throw = THIS call only).
  let postRunsR = 0
  ctxR.on('tools/pre-execute', (exec, next) => {
    if (exec.name === 'probe_tool' && exec.arguments?.preBoom === true) throw new Error('p3t19-pre-listener-boom')
    return next()
  })
  ctxR.on('tools/post-execute', (exec, result, next) => {
    if (exec.name === 'probe_tool') postRunsR += 1
    if (exec.name === 'probe_tool' && exec.arguments?.postBoom === true) throw new Error('p3t19-post-listener-boom')
    return next()
  })
  bodyCallsR.clear(); postRunsR = 0
  const preR = await execAsR(relaxedChild, 'probe_tool', { preBoom: true })
  if (!preR.isError) fail('②a (child-preset) a throwing pre-execute listener did NOT fail the call')
  if (!preR.text.includes('p3t19-pre-listener-boom')) fail(`②a (child-preset) failure text ${JSON.stringify(preR.text.slice(0, 90))}`)
  if (postRunsR !== 0) fail(`②a (child-preset) post-execute ran ${postRunsR}× on the failed call`)
  if ((bodyCallsR.get('probe_tool') ?? 0) !== 0) fail('②a (child-preset) the tool body ran')
  const normalR = await execAsR(relaxedChild, 'probe_tool', {})
  if (normalR.isError) fail('②b (child-preset) the following call did NOT succeed')
  if ((bodyCallsR.get('probe_tool') ?? 0) !== 1 || postRunsR !== 1) fail(`②b (child-preset) body=${bodyCallsR.get('probe_tool') ?? 0} post=${postRunsR} (want 1/1)`)
  const postR = await execAsR(relaxedChild, 'probe_tool', { postBoom: true })
  if (!postR.isError) fail('②c (child-preset) a throwing post-execute listener did NOT replace the result')
  if (!postR.text.includes('p3t19-post-listener-boom')) fail(`②c (child-preset) text ${JSON.stringify(postR.text.slice(0, 90))}`)
  if ((bodyCallsR.get('probe_tool') ?? 0) !== 2) fail(`②c (child-preset) body count ${bodyCallsR.get('probe_tool') ?? 0} (want 2)`)
  const afterR = await execAsR(relaxedChild, 'probe_tool', {})
  if (afterR.isError) fail('②d (child-preset) the call after the post-execute throw did NOT succeed')
  const boomChild = { id: 'p3t19-rc2-boom', get session() { throw new Error('p3t19-session-getter-boom') } }
  const boomScope = await makeChildScope(boomChild, restriction)
  boomScope.ctx.tools.register(stubToolR('write'))
  const failOpenR = await execAsR(boomChild, 'write', { file_path: 'src/p3t19-evil.ts' })
  if (failOpenR.isError) fail(`②e (child-preset) the guard did NOT fail open on a throwing identity read (${JSON.stringify(failOpenR.text.slice(0, 110))})`)
  note('②a–②e R-9 halves hold on the child-preset arm too (pre-throw this-call isError + post bypass, post-throw lossy, pipeline alive, guard fail-open)')

  for (const off of offs) await off()
  await persistR.dispose()
  if (problems.length > 0) { console.error(`P3T19-PROOF FAIL [shape=child-preset]: ${problems.join('; ')}`); process.exit(1) }
  console.log('P3T19-PROOF PASS [shape=child-preset]: the B-mode deny is effective on the 0.2.2-rc.2 face — read-only is the CHILD PRESET composition (tool-fs write/edit/applyPatch=false, no delegation rows) and the roster restriction closes the Host-global layer through the real tools.restrict; the guard arms off the EFFECTIVE PRESET (header.agentPreset → the real agentPresetProjectionDefinition, no descriptor persona), refuses a non-.md write with its own `Error: [prometheus-md-only] …` without dispatching the body, allows .omo/*.md with the D-half reminder, leaves a non-prometheus seat alone, and the R-9 throw halves behave identically on the real native executor pipeline')
  process.exit(0)
}
