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

// ── SHAPE (T9-B2, plan §4.5 / tasks T9) ─────────────────────────────────────
// legacy (default) = the 0.2.0 stack below: `toolFilter` through the REAL
// `applyChildComposition`, identity through the durable `subagent/descriptor`
// persona. child-preset (0.2.2-rc.2) = the arm right above the legacy stack:
// NO toolFilter exists on the row (rc.2 tool-subagent THROWS on it), the
// read-only surface is the CHILD PRESET's own rows, the child's identity comes
// from the EFFECTIVE PRESET (`header.agentPreset` → the REAL
// `agentPresetProjectionDefinition` → `presetForSession`, child-identity ③④),
// and dispatch goes through the REAL native tool executor. Every part ①a–①d
// and every R-9 half ②a–②e is asserted in BOTH arms with the SAME constants;
// nothing here deletes or relaxes a legacy assertion (H-6).
const SHAPE = process.env.OMO_RUNTIME_SHAPE ?? 'legacy'
if (!['legacy', 'child-preset'].includes(SHAPE)) {
  console.error(`P3T19-PROOF FAIL: OMO_RUNTIME_SHAPE must be legacy|child-preset, got "${SHAPE}"`)
  process.exit(1)
}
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
if (SHAPE === 'legacy' && (rowFilter === undefined || !Array.isArray(rowFilter.deny))) {
  console.error(`P3T19-PROOF FAIL: prometheus row carries no toolFilter.deny (got ${JSON.stringify(rowFilter)})`)
  process.exit(1)
}
if (SHAPE === 'child-preset' && (rowCfg.agentPreset === undefined || rowCfg.toolFilter !== undefined || rowCfg.persona !== undefined)) {
  console.error(`P3T19-PROOF FAIL: shape=child-preset wants agentPreset and no toolFilter/persona (got ${JSON.stringify(rowCfg)})`)
  process.exit(1)
}
const rowDeny = [...(rowFilter?.deny ?? [])]
note(`row: tool-subagent-prometheus ${SHAPE === 'child-preset' ? `agentPreset=${JSON.stringify(rowCfg.agentPreset)}` : `toolFilter.deny=${JSON.stringify(rowDeny)}`}`)
if (SHAPE === 'legacy') for (const name of ['write', 'edit']) {
  if (!rowDeny.includes(name)) fail(`prometheus row deny list does not carry '${name}' — the read-only class filter changed`)
}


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

  // A legacy tree mounted under the child-preset banner must fail BY NAME, not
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

// ── 2. The real stack — registry, scopes, stub bodies ──────────────────────
// ── LEGACY DISPATCH (SHAPE=legacy ONLY — the child-preset arm above exits) ──
// The `toolFilter`/descriptor-persona stack below is the 0.2.0 face (deleted at
// T12b). This guard names it: arriving here under another shape exits red with
// this reason instead of dying later on a raw executor/signature mismatch.
if (SHAPE !== 'legacy') {
  console.error(`P3T19-PROOF FAIL: the legacy toolFilter/descriptor-persona stack is unreachable on shape=${SHAPE} (the child-preset arm must have exited before this line)`)
  process.exit(1)
}

const ctx = new Context()
await ctx.plugin(SystemPrompt, {})
await ctx.plugin(ToolRuntime)

const bodyCalls = new Map()
const stubTool = (name) => ({
  name,
  description: `probe stub for ${name}`,
  parameters: { type: 'object', properties: {} },
  output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
  execute: () => {
    bodyCalls.set(name, (bodyCalls.get(name) ?? 0) + 1)
    return Promise.resolve(`ran:${name}`)
  },
})
const PALETTE = ['read', 'glob', 'write', 'edit', 'probe_tool', ...DELEGATION_TOOL_NAMES]
const parentKey = { id: 'p3t19-parent-stub' }
let parentScope
await ctx.plugin(Object.assign(
  (inner) => { parentScope = createScope(inner, parentKey) },
  { inject: ['tools', 'systemPrompt'] },
))
for (const name of PALETTE) parentScope.ctx.tools.register(stubTool(name))

/** A child scope key carrying the identity leaf the guard reads. */
const childKeyWith = (id, session) => ({ id, session })
// T9-B1 red-fix (plan §4.5; T6-B1 child-identity ①): child 判定 is ONLY
// `header.origin === 'subagent'` (child-identity.ts:212-217, Q-4 钉测). The
// pre-T6 fixture header carried only `{cwd}`, so `readChildIdentity` short-
// circuited at ① → `{child:false}` → the guard never armed → ①b/①c went RED
// (gate 8 red since cbb023f — the fixture never caught up with the identity
// move; the guard itself is NOT relaxed here, H-6). These are now the REAL
// legacy shapes (Q-4 §b, 0.2.0): header={cwd, origin:'subagent'} PLUS the
// durable descriptor persona for the prometheus child; the plain child is a
// REAL child without the descriptor → verdict `{child:true, undecidable:true}`
// → not prometheus → allowed, which is exactly what ①d is here to control.
const prometheusSession = {
  header: { cwd: process.cwd(), origin: 'subagent' },
  ownEvents: () => [{ type: 'subagent/descriptor', data: { persona: `stub persona\n${PROMETHEUS_PERSONA_ANCHOR}\n` } }],
}
const plainSession = { header: { cwd: process.cwd(), origin: 'subagent' }, ownEvents: () => [] }
const makeChildScope = async (key) => {
  let scope
  await ctx.plugin(Object.assign(
    (inner) => { scope = createScope(inner, key, { parent: parentKey }) },
    { inject: ['tools', 'systemPrompt'] },
  ))
  return scope
}

const prometheusChild = childKeyWith('p3t19-prom-child', prometheusSession)
const prometheusChildScope = await makeChildScope(prometheusChild)
const plainChild = childKeyWith('p3t19-plain-child', plainSession)
const plainChildScope = await makeChildScope(plainChild)

// The REAL guard, registered from the plugin's own registrar + manifest row.
registerPrometheusMdOnly(ctx, manifestRow('prometheus-md-only'))
note('registered the real registerPrometheusMdOnly through HOOK_MANIFEST')

const visible = (key) => ctx.tools.schemas(key).map((tool) => tool.name).sort()
async function execAs(agent, name, args) {
  const result = await ctx.tools.execute({
    signal: new AbortController().signal,
    callId: CallIdCtor(`p3t19-${name}-${Math.random().toString(36).slice(2)}`),
    name,
    arguments: args,
    agent,
  })
  const first = result.content[0]
  return {
    text: first?.type === 'text' ? first.text : JSON.stringify(result.content),
    isError: result.isError === true,
    contexts: result.additionalContexts,
  }
}

// ── ①a. The row's OWN filter is enforced through the real child path ───────
applyChildComposition(
  prometheusChildScope.ctx,
  { id: parentKey.id, ctx: parentScope.ctx },
  { toolFilter: rowFilter },
)
const guardedVisible = visible(prometheusChild)
const leaked = rowDeny.filter((name) => guardedVisible.includes(name))
if (leaked.length > 0) fail(`①a child scope still sees denied tool(s) ${leaked.join(', ')} after the row's toolFilter`)
for (const keep of ['read', 'glob']) {
  if (!guardedVisible.includes(keep)) fail(`①a '${keep}' wrongly removed by the read-only class filter`)
}
note(`①a prometheus child visible with the row filter (${guardedVisible.length}): ${guardedVisible.join(',')}`)

// ── ①b. Relax the filter exactly like the P3-T16 e2e does, then judge ──────
const relaxedDeny = rowDeny.filter((name) => name !== 'write' && name !== 'edit')
const relaxedChild = childKeyWith('p3t19-prom-child-relaxed', prometheusSession)
const relaxedScope = await makeChildScope(relaxedChild)
applyChildComposition(
  relaxedScope.ctx,
  { id: parentKey.id, ctx: parentScope.ctx },
  { toolFilter: { deny: relaxedDeny } },
)
const relaxedVisible = visible(relaxedChild)
if (!relaxedVisible.includes('write') || !relaxedVisible.includes('edit')) {
  fail(`①b relaxed child does not see write/edit (visible: ${relaxedVisible.join(',')}) — the B-gate would be untestable`)
}
note(`①b relaxed child visible (${relaxedVisible.length}): ${relaxedVisible.join(',')}`)

bodyCalls.clear()
const denied = await execAs(relaxedChild, 'write', { file_path: 'src/p3t19-evil.ts' })
const wantReason = `Error: [${HOOK_NAME}]`
if (!denied.isError) fail(`①b non-.md write was NOT denied (text=${JSON.stringify(denied.text)})`)
if (!denied.text.startsWith(wantReason)) fail(`①b deny text=${JSON.stringify(denied.text.slice(0, 80))} (want it to start with ${JSON.stringify(wantReason)})`)
if (!denied.text.includes('src/p3t19-evil.ts')) fail('①b deny reason does not name the attempted path')
if ((bodyCalls.get('write') ?? 0) !== 0) fail('①b the write body RAN despite the deny — the decision was not authoritative')
note(`①b denied non-.md write: ${JSON.stringify(denied.text.slice(0, 120))}… (body calls: ${bodyCalls.get('write') ?? 0})`)

// ── ①c. Control: an .omo/*.md write is allowed and the D-half appends ──────
const allowed = await execAs(relaxedChild, 'write', { file_path: '.omo/plans/p3t19.md' })
if (allowed.isError) fail(`①c allowed control FAILED (text=${JSON.stringify(allowed.text.slice(0, 120))})`)
if ((bodyCalls.get('write') ?? 0) !== 1) fail(`①c the allowed control did not dispatch exactly once (body calls: ${bodyCalls.get('write') ?? 0})`)
// P3-T19 mcode [P1] fix — the reminder is a template literal that BEGINS with a
// newline (`\n\n---\n## PROMETHEUS …`, prometheus-md-only.ts:285), so the old
// marker `PROMETHEUS_WORKFLOW_REMINDER.split('\n')[0]` was the EMPTY string and
// `String.prototype.includes('')` is true for EVERY string: the assertion was
// vacuously true and stayed green even with the D half (`tools/post-execute`)
// unregistered — a structural false green. Both markers below are DERIVED from
// the constant (never hand-copied, so the wording-drift contract holds), are
// non-empty by construction, and an empty derivation is its own failure instead
// of silently degrading into `includes('')`.
const reminderMarker = PROMETHEUS_WORKFLOW_REMINDER
  .split('\n')
  .map((line) => line.trim())
  .find((line) => line.length > 0)
const reminderBody = PROMETHEUS_WORKFLOW_REMINDER.trim()
if (reminderMarker === undefined || reminderMarker.length === 0 || reminderBody.length === 0) {
  fail('①c could not derive a non-empty workflow-reminder marker from PROMETHEUS_WORKFLOW_REMINDER')
} else if (!allowed.text.includes(reminderBody)) {
  fail('①c the allowed plans write carries no D-half workflow reminder (derived marker '
    + `${JSON.stringify(reminderMarker)}, ${reminderBody.length}-char body absent)`)
}
note('①c control: .omo/plans/*.md write allowed (body dispatched) and the D-half reminder appended')

// ── ①d. Control: without the prometheus descriptor the same write passes ───
const plain = await execAs(plainChild, 'write', { file_path: 'src/p3t19-evil.ts' })
if (plain.isError) fail(`①d identity control FAILED: a non-prometheus child was denied (${JSON.stringify(plain.text.slice(0, 120))})`)
note('①d control: a child without the omo-prometheus descriptor is allowed')

// ── ② R-9: a throwing listener fails THIS call; the pipeline survives ──────
let postExecuteRuns = 0
ctx.on('tools/pre-execute', (exec, next) => {
  if (exec.name === 'probe_tool' && exec.arguments && exec.arguments.preBoom === true) {
    throw new Error('p3t19-pre-listener-boom')
  }
  return next()
})
ctx.on('tools/post-execute', (exec, result, next) => {
  if (exec.name === 'probe_tool') postExecuteRuns += 1
  if (exec.name === 'probe_tool' && exec.arguments && exec.arguments.postBoom === true) {
    throw new Error('p3t19-post-listener-boom')
  }
  return next()
})

bodyCalls.clear()
postExecuteRuns = 0
const preThrew = await execAs(relaxedChild, 'probe_tool', { preBoom: true })
if (!preThrew.isError) fail('②a a throwing pre-execute listener did NOT fail the call')
if (!preThrew.text.includes('p3t19-pre-listener-boom')) fail(`②a the failure does not carry the listener error (${JSON.stringify(preThrew.text)})`)
if (postExecuteRuns !== 0) fail(`②a post-execute ran ${postExecuteRuns} time(s) on the failed call — expected the final-result bypass`)
if ((bodyCalls.get('probe_tool') ?? 0) !== 0) fail('②a the tool body ran although prepareExecuted threw')
note('②a throwing pre-execute listener → isError final-result, post-execute bypassed, body never dispatched')

const normal = await execAs(relaxedChild, 'probe_tool', {})
if (normal.isError) fail('②b the call after the throw did NOT succeed')
if ((bodyCalls.get('probe_tool') ?? 0) !== 1) fail('②b the following call did not dispatch its body')
if (postExecuteRuns !== 1) fail(`②b post-execute did not run for the following call (runs=${postExecuteRuns})`)
note('②b pipeline alive: the next call succeeds and its post-execute listeners run')

const postThrew = await execAs(relaxedChild, 'probe_tool', { postBoom: true })
if (!postThrew.isError) fail('②c a throwing post-execute listener did NOT replace the successful result')
if (!postThrew.text.includes('p3t19-post-listener-boom')) fail(`②c the lossy failure does not carry the listener error (${JSON.stringify(postThrew.text)})`)
// P3-T19 mcode [P3] fix — the old text ("the post-execute throw happened before
// the body dispatched") named a state the dsh-tools scheduler cannot reach:
// dispatchScheduledExecution runs BEFORE finalizeScheduledExecution →
// postExecute (dsh-tools lib/index.js; invariant.js:83 "tools/post-execute must
// follow tools/pre-execute or tools/execute"). A throwing post-execute listener
// therefore always fires AFTER the body ran, so that story sent a reader hunting
// a reordering bug that cannot exist. State the real condition — the cumulative
// probe_tool body count (1 from ②b + 1 from ②c) — with the value observed.
if ((bodyCalls.get('probe_tool') ?? 0) !== 2) fail(`②c body dispatch count is not 2 (expected 1 from ②b + 1 from ②c, got ${bodyCalls.get('probe_tool') ?? 0})`)
note('②c throwing post-execute listener → dispatched success replaced by isError (documented lossy half)')

const after = await execAs(relaxedChild, 'probe_tool', {})
if (after.isError) fail('②d the call after the post-execute throw did NOT succeed')
note('②d pipeline still alive after the post-execute throw')

// ── ②e. The real guard's own fail-open discipline (index.ts discipline ②) ──
const boomChild = { id: 'p3t19-boom-child', get session() { throw new Error('p3t19-session-getter-boom') } }
const boomScope = await makeChildScope(boomChild)
applyChildComposition(
  boomScope.ctx,
  { id: parentKey.id, ctx: parentScope.ctx },
  { toolFilter: { deny: relaxedDeny } },
)
const failOpen = await execAs(boomChild, 'write', { file_path: 'src/p3t19-evil.ts' })
if (failOpen.isError) {
  fail(`②e the real guard did NOT fail open on a throwing identity read (${JSON.stringify(failOpen.text.slice(0, 120))})`)
}
note("②e real guard fail-open: a throwing identity read leaves the call ALLOWED (a pre-execute throw would be fail-closed)")

// ── Report ─────────────────────────────────────────────────────────────────
if (problems.length > 0) {
  console.error(`P3T19-PROOF FAIL: ${problems.join('; ')}`)
  process.exit(1)
}
console.log('P3T19-PROOF PASS: B-mode deny effective at session level (row filter enforced through the real '
  + 'applyChildComposition → tools.restrict child path; the relaxed-filter listener denies a non-.md write with '
  + `"${wantReason} …" isError and never dispatches the body; .omo/*.md allowed with the D-half reminder; a `
  + 'non-prometheus child unaffected) AND R-9 honoured (throwing pre-execute → this call isError + post-execute '
  + 'bypassed, throwing post-execute → lossy isError, later calls normal, real guard fails open on its own '
  + 'identity-read throw)')
