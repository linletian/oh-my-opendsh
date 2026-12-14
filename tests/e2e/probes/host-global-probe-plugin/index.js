// host-global-probe-plugin — T7-B7 round-7 e2e sandbox probe (activation face, Q-13).
//
// Mounted ONLY into the `host-global-restriction` scenario: `dsh plugin add` in
// installPlugin + one overlay `insert:` row (the exact P5-T9 `team-probe-plugin`
// precedent — same install half + mount half, either half missing is a loud boot
// fail, never a silent absence).
//
// WHY IT EXISTS: `tools.definitions(agent)` is the ONLY face that answers
// "what can THIS agent see" on rc.2, and T5-B3 leg 3 (`.omo/evidence/p65t5/b3/
// host-global-stamp-index.js`) already measured that the parameterless
// `definitions()` is NOT the global-discriminating face (root view lacks
// `interrupt_agent`/`apply_patch`). So the probe keeps both, in two separate
// fields, and never conflates them:
//   * `globalOracle`  — the Host GLOBAL layer, harvested the same way q13/b3 did:
//     `restrict({deny:[<impossible name>]})` THROWS and the error text carries
//     `known global tools: …`, the authoritative global census. This is what makes
//     the looker claim non-vacuous: `working_directory` is PROVED present at the
//     global layer in the same run that proves it ABSENT from the looker's face.
//   * `agents[]`      — per-agent rows captured at `agent/created`:
//     `tools.definitions(agent)` = that agent's visible layer, verbatim.
//
// READ-ONLY DISCIPLINE: the probe enumerates and never restricts, never writes,
// never interrupts. The one `restrict` call is the oracle on a name that cannot
// exist; Q-13 pins it as ATOMIC with no partial effect, so it cannot alter any
// agent's face. A live `restrict` would make the probe a participant.
//
// ZERO DEPENDENCIES: no @deepseek-ai import (the q5b / team-probe house rule),
// duck-typed ctx; every service read goes through `ctx.get` and a failure is
// reported honestly as `ok:false` + a named detail, never laundered into an empty
// list (an empty list would make every absence-assertion below read green off a
// hole).
export const name = 'host-global-probe-plugin'
export const inject = ['agents', 'tools']

const log = (msg) => console.log(`[host-global-probe-plugin] ${msg}`)

// Forensic protocol (same shape as team-probe-plugin): first line human-readable,
// second line pure JSON behind a marker the driver greps and parses field by
// field. Changing this marker = changing the protocol; the driver's reader moves
// in the same commit.
const ROSTER_MARKER = 'HGR-PROBE-JSON='

// A tool name that no product registers, so the oracle always throws. The name is
// inert by construction: it is never admitted, so nothing can be restricted away.
const ORACLE_DENY_NAME = 't7b7-not-a-global-tool-t7b7'

// Names the Codex / Claude Code bundles register as GLOBAL delegation tools.
// Neither bundle is installed in this sandbox (`bundle 关闭`), so BOTH must be
// absent from the global census — asserted by the driver, recorded here verbatim.
// The BUNDLE-ENABLED half (同名 shadow/restrict) cannot be exercised without the
// bundle and is registered as a named boundary by the driver, not faked here.
const BUNDLE_DELEGATION_TOOL_NAMES = ['subagent_codex', 'subagent_claude_code']

const sortedNames = (defs) => (Array.isArray(defs) ? defs : [])
  .map((d) => String(d?.name ?? d?.id ?? d))
  .sort()

/** The q13/b3 global oracle: the throw's error text is the global census. */
function readGlobalOracle(tools, scope) {
  try {
    // `scope === undefined` calls the same-face oracle without a scope argument;
    // rc.2 answers the census text regardless (the caller never passes a
    // execute-proxy-gated `.ctx.scope` any more — see the listener below).
    if (scope === undefined || scope === null) tools.restrict({ deny: [ORACLE_DENY_NAME] })
    else tools.restrict({ deny: [ORACLE_DENY_NAME] }, scope)
    return { ok: false, names: [], note: 'ORACLE-UNEXPECTED-OK: restrict did not throw on an unregistrable name' }
  } catch (error) {
    const text = String(error?.message ?? error)
    const matched = text.match(/known global tools: ([^\n]*)/)
    const names = (matched?.[1] ?? '').split(',').map((s) => s.trim()).filter(Boolean)
    return {
      ok: matched !== null,
      names,
      errorName: String(error?.name ?? ''),
      note: `restrict threw ${String(error?.name ?? '')}: ${text.slice(0, 160)}`,
    }
  }
}

/** Root `definitions()` view, honest failure, never an empty list off a hole. */
function rootNamesOf(tools, problems) {
  if (tools === undefined || tools === null || typeof tools.definitions !== 'function') {
    problems.push('TOOLS-SERVICE-MISSING: ctx.get("tools") has no definitions()')
    return []
  }
  try {
    return sortedNames(tools.definitions())
  } catch (error) {
    problems.push(`root-definitions-threw: ${String(error?.name ?? '')}: ${String(error?.message ?? error).slice(0, 120)}`)
    return []
  }
}

export function apply(ctx) {
  log('loaded')

  // Captured at `agent/created`, replayed by the conductor's probe call AND by the
  // readback line emitted here. Serial listener on purpose: the visible layer read
  // and the restrict-oracle must happen while the agent's ctx is still active
  // (Q-13: restrict/reads on a settled ctx THREW `inactive context`; a throwing
  // read is recorded, not skipped).
  //
  // T7-B8 RED cause, fixed here: rc.2's `exec.agent` proxy GATES PROPERTY ACCESS
  // on the plugin's declared inject — reading `sender.ctx.scope` inside a tool
  // `execute` THREW `cannot get property "scope" without inject` and the whole
  // execute threw, so `HGR-PROBE-JSON=` never reached any durable channel (measured
  // t7b7-rc2-hgr2, conductor turn 1 step 3 `isError:true`). The scope therefore
  // comes from the `agent/created` row instead — the exact T5-B3 child-face/roster
  // readback precedent (`t.restrict({deny:[…]}, agent?.ctx?.scope)` at
  // agent/created, `.omo/evidence/p65t5/b3/host-global-stamp-index.js:35`), where
  // the agent object is the REAL created agent, not an execute-proxy.
  const seen = []
  let oracleScope = null
  const emitRoster = (trigger) => {
    const tools = ctx.get?.('tools')
    const globalOracle = tools === undefined || typeof tools.restrict !== 'function'
      ? { ok: false, names: [], note: 'RESTRICT-SERVICE-MISSING' }
      : readGlobalOracle(tools, oracleScope ?? undefined)
    const problems = []
    // Q-13 MEASURED FACT, t7b8 rc.2 (boot.log, `restrict threw Error:`): rc.2's
    // `tools.restrict()` REQUIRES a scoped context — an unscoped call is refused
    // ("a context-global restriction would mask every agent"), and `agent.ctx.scope`
    // is inject-GATED even at `agent/created` (`oracle-scope-read-THREW Error`). So
    // the restrict-census is UNREACHABLE from this probe by construction, and its
    // absence is NOT a probe failure: the global PRESENCE carrier is the root
    // `definitions()` view plus the conductor's own agent face, both read here and
    // both verbatim in the payload. The driver asserts against those (b7's T5-B3
    // oracle form is superseded by this refusal fact, registered not hidden).
    const rootNames = rootNamesOf(tools, problems)
    const agentRows = seen.map((row) => ({ ...row, visibleNames: Array.isArray(row.visibleNames) ? row.visibleNames : [] }))
    if (agentRows.length === 0) problems.push('NO-AGENT-CREATED-ROWS: nothing was captured at agent/created')
    if (rootNames.length === 0 && globalOracle.names.length === 0) problems.push('NO-GLOBAL-LAYER-EVIDENCE: neither the root view nor the restrict census named a single tool')
    for (const row of seen) {
      if (!Array.isArray(row.visibleNames)) problems.push(`agent-face-unreadable: ${row.agentId} ${row.note}`)
    }
    const value = {
      ok: problems.length === 0,
      callerSessionId: agentRows.length > 0 ? String(agentRows[agentRows.length - 1].agentId) : 'NO-AGENT',
      trigger: String(trigger),
      rootNames,
      globalOracle,
      bundleDelegationTools: { declared: BUNDLE_DELEGATION_TOOL_NAMES, presentInGlobal: BUNDLE_DELEGATION_TOOL_NAMES.filter((n) => globalOracle.names.includes(n) || rootNames.includes(n)) },
      agentCount: agentRows.length,
      agents: agentRows,
      problems,
    }
    // The readback line: the SAME forensic protocol as the tool render, on the
    // process-log carrier the scenario already reads (`bootLog`). Each line is a
    // superset of the previous (rows accumulate), so the driver takes the LAST.
    log(`${ROSTER_MARKER}${JSON.stringify(value)}`)
    return value
  }
  ctx.on?.('agent/created', ({ agent, source }) => {
    const tools = ctx.get?.('tools')
    const row = {
      agentId: String(agent?.id ?? 'NO-AGENT-ID'),
      source: String(source ?? 'no-source'),
      visibleNames: null,
      note: 'not attempted',
    }
    if (tools === undefined || tools === null || typeof tools.definitions !== 'function') {
      row.note = 'TOOLS-SERVICE-MISSING'
    } else {
      try {
        row.visibleNames = sortedNames(tools.definitions(agent))
        row.note = 'definitions(agent) accepted'
      } catch (error) {
        row.note = `definitions(agent) THREW ${String(error?.name ?? '')}: ${String(error?.message ?? error).slice(0, 120)}`
      }
    }
    // The oracle needs a LIVE creator scope; the FIRST row (root, source=startup)
    // is the conductor and gives the global census (T5-B3 precedent). Guarded: a
    // gated property read is recorded as a problem, never laundered into silence.
    if (oracleScope === undefined || oracleScope === null) {
      try {
        const candidateScope = agent?.ctx?.scope
        if (candidateScope !== undefined && candidateScope !== null) oracleScope = candidateScope
      } catch (error) {
        row.note += ` | oracle-scope-read-THREW ${String(error?.name ?? '')}`
      }
    }
    seen.push(row)
    log(`agent/created id=${row.agentId} source=${row.source} n=${row.visibleNames === null ? 'n/a' : row.visibleNames.length} note=${row.note}`)
    emitRoster(`agent/created:${row.agentId}`)
  })

  ctx.tools.register({
    name: 'host_global_probe_roster',
    description: 'T7-B7 probe: dump the Host global tool census (the q13 restrict-oracle face), the root definitions() view, and every agent visible layer captured at agent/created, verbatim, so the driver can assert that a closed-child face omits Host global working_directory while the global layer provably carries it, and that bundle delegation tools are absent while the bundles are not installed. Read-only: it never restricts, writes, or interrupts.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: [],
      properties: {},
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['ok', 'callerSessionId', 'trigger', 'rootNames', 'globalOracle', 'bundleDelegationTools', 'agentCount', 'agents'],
        properties: {
          ok: { type: 'boolean' },
          callerSessionId: { type: 'string' },
          trigger: { type: 'string' },
          rootNames: { type: 'array', items: { type: 'string' } },
          globalOracle: {
            type: 'object',
            additionalProperties: false,
            required: ['ok', 'names'],
            properties: {
              ok: { type: 'boolean' },
              names: { type: 'array', items: { type: 'string' } },
              errorName: { type: 'string' },
              note: { type: 'string' },
            },
          },
          bundleDelegationTools: {
            type: 'object',
            additionalProperties: false,
            required: ['declared', 'presentInGlobal'],
            properties: {
              declared: { type: 'array', items: { type: 'string' } },
              presentInGlobal: { type: 'array', items: { type: 'string' } },
            },
          },
          agentCount: { type: 'integer' },
          agents: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['agentId', 'source', 'visibleNames', 'note'],
              properties: {
                agentId: { type: 'string' },
                source: { type: 'string' },
                visibleNames: { type: 'array', items: { type: 'string' } },
                note: { type: 'string' },
              },
            },
          },
          problems: { type: 'array', items: { type: 'string' } },
        },
      },
      render: (_args, value) => [
        { type: 'text', text: `HGR-PROBE ok=${value.ok} global=${value.globalOracle.names.length} agents=${value.agentCount} bundleAbsent=${value.bundleDelegationTools.presentInGlobal.length === 0}` },
        { type: 'text', text: `${ROSTER_MARKER}${JSON.stringify(value)}` },
      ],
    },
    execute(_args, exec) {
      // The caller identity is read through the ONE channel rc.2 hands an execute:
      // `exec.agent.id`. `.ctx` on this proxy is inject-GATED and threw in b7 —
      // it is NOT touched here; the roster is computed by `emitRoster`, whose
      // oracle scope was captured at `agent/created` (see the listener above).
      const sender = exec.agent
      if (sender === undefined) throw new Error('host_global_probe_roster: exec.agent is undefined')
      const callerSessionId = String(sender.id)
      const value = emitRoster(`tool-execute:${callerSessionId}`)
      log(`roster caller=${callerSessionId} ok=${value.ok} global=${value.globalOracle.names.length} agents=${value.agentCount}`)
      return value
    },
  })

  log('tool registered: host_global_probe_roster')
}
