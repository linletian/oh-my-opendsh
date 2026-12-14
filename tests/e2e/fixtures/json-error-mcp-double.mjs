/**
 * T12b-F7 段2 — the honest fixture carrier for `json-error-recovery-pi-ai-lane`
 * (G-B4 re-draw, ARB-4 R2-三.2b; design registered at .omo/evidence/p65t12b/f7/ §2).
 *
 * WHAT THIS IS
 * ────────────
 * A minimal stdio MCP server that registers exactly ONE tool, `parse_error`,
 * whose real `tools/call` result is a provider-style JSON parse-error TEXT
 * (`GB4_JSON_ERROR_TEXT`). That is the lane G-B4 re-drew onto: the hook
 * `json-error-recovery` has NO isError gate and its blacklist is by tool
 * NAME (patches/omo-dsh/omo-hooks/src/hooks/json-error-recovery.ts
 * `decideJsonErrorRecovery`: blacklist → text-only → non-empty → marker →
 * regex table), so an ordinary/MCP tool that RETURNS JSON-error text is the
 * live, reachable trigger on the pinned runtime — the malformed-arguments
 * premise died when BOTH adapters began rejecting malformed arguments before
 * dispatch (pi-ai stream.ts:207-229; deepseek-official lib:1983-1991).
 * The name `mcp__gb4jsonerr__parse_error` (dsh-mcp-client publicToolName
 * form) is NOT on the blacklist — DEFAULT-INCLUDE, exactly what an unnamed
 * opencode tool got upstream.
 *
 * WHY IT IS REAL, NOT A REHEARSAL
 * ────────────────────────────────
 * It speaks the SAME wire the production mount speaks: it rides the vendored
 * `mcp-stdio-core` (`runJsonRpcStdioServer`) — the exact transport already
 * proven green against the installed dsh-mcp-client by the LSP row — and it
 * answers `server/discover`/`initialize`/`tools/list`/`tools/call` with the
 * SAME era-aware shapes the vendored lsp-core emits (modern 2026-07-28
 * `resultType`/`ttlMs`/`cacheScope` codec fields; answering -32601 here would
 * silently downgrade the era — FORKS.md §2.6 ⑤ precedent). Bytes really
 * traverse: mock → pi-ai adapter → registry → THIS process over stdio →
 * result text → post-execute waterfall → session log.
 *
 * WHAT IT DELIBERATELY DOES NOT PROVE
 * ─────────────────────────────────────
 * It is not a real parser failure. It cannot show any provider produces this
 * text; it proves the WIRING of the text-in → reminder-out contract, and
 * says plainly that it proves nothing else (same honesty boundary as
 * `web-search-double.mjs`).
 */
import {
  errorResponse,
  isPlainRecord,
  jsonRpcId,
  runJsonRpcStdioServer,
  successResponse,
} from '../../../patches/omo-dsh/vendor/mcp-stdio-core/src/index.ts'

export const GB4_MCP_SERVER_NAME = 'gb4jsonerr'
export const GB4_MCP_TOOL_NAME = 'parse_error'
/** The public registry name the model sees: `mcp__<serverName>__<rawName>`
 * (dsh-mcp-client publicToolName). NOT on the json-error blacklist. */
export const GB4_MCP_PUBLIC_TOOL_NAME = `mcp__${GB4_MCP_SERVER_NAME}__${GB4_MCP_TOOL_NAME}`
/** Provider-style parse-error text carried VERBATIM as the tool result. Hits
 * upstream regex #2 `/failed to parse json/i` of the shipped live table —
 * transcribed upstream semantics, not a DSH-native invention. */
export const GB4_JSON_ERROR_TEXT = 'Failed to parse json: unexpected token'

/** The stderr announcement the scenario greps the boot log for — same shape
 * as the vendored LSP server's `[lsp-mcp] stdio server starting` marker. */
export const GB4_MCP_BOOT_MARKER = `[${GB4_MCP_SERVER_NAME}-mcp] stdio server starting`
/** The seeded 对照 file: byte-identical carrier of the SAME text through a
 * BLACKLISTED tool (`read`) — the same-text-different-name control that
 * proves the blacklist, not a regex miss, decides. */
export const GB4_JSON_ERROR_TEXT_FILE_NAME = 'gb4-json-error-text.txt'

const MODERN_PROTOCOL_VERSION = '2026-07-28'
const SERVER_INFO_META_KEY = 'io.modelcontextprotocol/serverInfo'
// Honest cache values: the tool list is static for this fixture, but the
// modern codec requires the fields and the SDK defaults are the honest ones
// (same transcription as the vendored lsp-core, installed-client defaults).
const MODERN_LIST_CACHE_FIELDS = { resultType: 'complete', ttlMs: 0, cacheScope: 'private' }

function requestedProtocolVersion(params) {
  return isPlainRecord(params) && typeof params.protocolVersion === 'string'
    ? params.protocolVersion
    : '2024-11-05'
}

/**
 * The era-aware request handler — one era tracker per stdio connection,
 * flipped modern by `server/discover` (sibling probe), by an echoed modern
 * `initialize`, or by any `_meta`-stamped request (session process never
 * sees discover). Mirrors the vendored lsp-core handler method-for-method.
 */
export function createJsonErrorDoubleHandler(era = { modern: false }) {
  return async function handleRequest(request) {
    if (!isPlainRecord(request)) return undefined
    const id = jsonRpcId(request.id)
    const method = request.method
    if (isPlainRecord(request.params) && request.params._meta !== undefined) era.modern = true

    if (method === 'notifications/initialized') return undefined
    if (method === 'ping') return successResponse(id, era.modern ? { resultType: 'complete' } : {})
    if (method === 'initialize') {
      const protocolVersion = requestedProtocolVersion(request.params)
      if (protocolVersion === MODERN_PROTOCOL_VERSION) era.modern = true
      return successResponse(id, {
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: GB4_MCP_SERVER_NAME, version: '0.0.0' },
        protocolVersion,
      })
    }
    if (method === 'server/discover') {
      era.modern = true
      return successResponse(id, {
        ...MODERN_LIST_CACHE_FIELDS,
        supportedVersions: [MODERN_PROTOCOL_VERSION],
        capabilities: { tools: { listChanged: false } },
        _meta: { [SERVER_INFO_META_KEY]: { name: GB4_MCP_SERVER_NAME, version: '0.0.0' } },
      })
    }
    if (method === 'tools/list') {
      return successResponse(id, {
        ...(era.modern ? MODERN_LIST_CACHE_FIELDS : {}),
        tools: [{
          name: GB4_MCP_TOOL_NAME,
          title: 'Fixture parse error',
          description: 'Returns provider-style JSON parse-error text as its real result.',
          inputSchema: { type: 'object', properties: {}, additionalProperties: false },
        }],
      })
    }
    if (method === 'tools/call') {
      if (!isPlainRecord(request.params) || typeof request.params.name !== 'string') {
        return errorResponse(id, -32602, 'tools/call requires params.name')
      }
      if (request.params.name !== GB4_MCP_TOOL_NAME) {
        return errorResponse(id, -32602, `unknown tool: ${String(request.params.name)}`)
      }
      // isError FALSE by design: the upstream contract is DEFAULT-INCLUDE on
      // tool-result TEXT (hook.ts:62 tests the text, never an error status);
      // this carrier proves the gate is text, not error state.
      return successResponse(id, {
        ...(era.modern ? { resultType: 'complete' } : {}),
        content: [{ type: 'text', text: GB4_JSON_ERROR_TEXT }],
        isError: false,
      })
    }
    return errorResponse(id, -32601, `Method not found: ${String(method)}`)
  }
}

export async function runJsonErrorMcpDouble(input = process.stdin, output = process.stdout) {
  process.stderr.write(`${GB4_MCP_BOOT_MARKER} pid=${String(process.pid)}\n`)
  await runJsonRpcStdioServer({
    input,
    output,
    idleTimeoutMs: 0,
    parentWatchdog: {},
    handler: createJsonErrorDoubleHandler(),
    handlerOptions: undefined,
  })
}

// Direct invocation is how dsh-mcp-client spawns it (the patch row's command
// + args); the constant exports are how drive.mjs pins its face.
const isDirectRun = process.argv[1] !== undefined
  && import.meta.url === `file://${process.argv[1]}`
if (isDirectRun) {
  runJsonErrorMcpDouble().catch((error) => {
    process.stderr.write(`${error && error.stack ? error.stack : String(error)}\n`)
    process.exitCode = 1
  })
}
