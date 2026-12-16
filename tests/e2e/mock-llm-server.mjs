#!/usr/bin/env node
// tests/e2e/mock-llm-server.mjs — T17 (MVP PRD §8, L2 core): a mock LLM
// server for zero-cost e2e that serves TWO wire dialects, chosen per request
// (see WIRE DIALECT SELECTION below). Zero npm dependencies (node:http only)
// so vitest (or the T18 driver) can spawn it in-process on an ephemeral port
// and point dsh's REAL LLM adapters at it with dummy keys.
//
// WIRE DIALECT SELECTION (T8c): a concerto scenario puts seats on BOTH LLM
// providers against this one port — `deepseek` (@deepseek-ai/dsh-llm-pi-ai →
// @earendil-works/pi-ai openai-completions, chat-completions) and
// `deepseek-official` (@deepseek-ai/dsh-llm-deepseek, the DeepSeek *Messages*
// / Anthropic dialect on dsh 0.2.0-rc.2). So the mode is a property of the
// request — its path first, then its body — never of configuration or
// environment: isMessagesRequest(body, requestUrl) keys on the endpoint the
// client posted to (`/messages` vs `/chat/completions`) and falls back to body
// markers (the signature order here once read `(url, body)` — backwards;
// the implementation is `(body, requestUrl)`. PR #12 round 4, kimi). The path
// is decisive because the persona can ride EITHER face of a
// Messages request: dsh-llm-deepseek writes a top-level `system`
// (installed lib/index.js:1701,:1709) but also splices `role:"system"` rows
// INSIDE `messages[]` for a model whose catalog row declares
// systemPromptUpdate "in-history" (:47 deepseek-flash, read at :1579, built at
// :1653-1661, spliced at :1612-1615) — and then omits `system` altogether,
// which is the required shape for a loop-built request (installed
// @deepseek-ai/dsh-agent-loop/lib/invariant.js:28 demands options.system be
// absent). OpenAI-dialect requests take the pre-existing writeCompletion() path
// unchanged; Messages-dialect requests take writeMessagesCompletion().
// modeCounts records which path each request took and is exposed on the
// returned server object.
//
// SEMANTIC SOURCE (read-only reference; this file is a fresh implementation,
// no code copied): OMO's e2e mock-provider pattern —
//   oh-my-openagent/packages/omo-senpi/scripts/qa/team-e2e-mock-provider.ts
//     :40-46  MockStep union {text | tool_call | hang | wait_for_liveness}
//     :110-114 MOCKROLE=<role> spawn-prompt marker selects the sub-script
//     :207,236-240 per-role sequential playback (roleCallCounts), clamped to
//              the script tail; hang keeps the turn alive (report §14.4.3)
//   oh-my-openagent/packages/omo-senpi/scripts/qa/mock-completions-server.mjs
//     one-step-per-request SSE replay with `data:` framing + `[DONE]` sentinel
// Deliberate MVP deltas: NO wait_for_liveness (no Team Mode in the MVP), and
// an unknown/missing MOCKROLE is a 4xx error instead of OMO's
// default-to-`lead` fallback — a silent wrong-role replay would corrupt e2e
// assertions.
//
// WIRE FIDELITY (verified read-only against the globally installed dsh
// adapters; line citations in .omo/evidence/task-17-mvp-implementation.log,
// and re-verified per generation in .omo/evidence/p45t8/T8c-mock-messages-mode.md):
//   * dsh-llm-deepseek on dsh 0.1.5-rc.1 (git source tree ~/GithubRepo/
//     deepseek-harness, tag dsh-v0.1.5-rc.1): OpenAI chat-completions. POSTs
//     `${baseURL}/chat/completions` (packages/llm/llm-deepseek/src/adapter.ts
//     :651) with `stream: true` + `stream_options.include_usage` (src/
//     serialize.ts:360-361), and the persona is a `messages[]` row with
//     `role: "system"` (src/serialize.ts:386-387). Parses SSE `data:` payloads
//     via eventsource-parser and REQUIRES a terminal `[DONE]` (else
//     STREAM_CLOSED); reads choices[].delta.{content,tool_calls},
//     choices[].finish_reason ("stop"|"tool_calls"|"length"), chunk.usage
//     {prompt_tokens, completion_tokens}; on !response.ok reads
//     body.error.message — hence the {error:{message,type,code}} shape here.
//   * dsh-llm-deepseek on dsh 0.2.0-rc.2 (installed npm package
//     ~/.npm-global/lib/node_modules/@deepseek-ai/dsh/node_modules/
//     @deepseek-ai/dsh-llm-deepseek/lib/index.js): DeepSeek *Messages*. The
//     protocol "is not configurable" (:392) and POSTs
//     `${messagesApiRoot(baseURL)}/messages` (:2188; messagesApiRoot appends
//     `/v1` unless the path already ends with it, :557-559). The persona is a
//     TOP-LEVEL `system` string (:1701, emitted only when non-empty, :1709)
//     and `stream: true` is hardcoded (:1704 — the only `stream` key the
//     serializer writes, so this adapter never sends a non-streaming request).
//     Required reply grammar, all from that one file:
//       - every frame that arrives BEFORE `message_stop` must carry JSON in
//         `data` (:1780-1782) — the OpenAI `[DONE]` sentinel placed there is a
//         MALFORMED_RESPONSE (measured); translate() returns at :2003, so a
//         trailing `[DONE]` is never read. Messages replies therefore end at
//         `message_stop` with no sentinel;
//       - an `event:` line is optional but must equal `data.type` (:1785);
//       - `message_start` first and once (:1924-1925), carrying
//         `message.usage` as an object (:1926 → object() :1467-1469 and
//         updateUsage() :1808-1809);
//       - unknown event types between those are skipped (:1930-1936);
//       - `content_block_start` needs a unique non-negative `index` before any
//         stop reason (:1938-1940, indexOf() :1804-1807) and a
//         `content_block` object (:1823): `text` requires a string `text`
//         (:1830), `tool_use` requires non-empty `id`+`name` and an object
//         `input` (:1845-1851); anything else is UNSUPPORTED_CONTENT (:1854);
//       - delta type must match the open block's type (:1867-1899):
//         `text_delta{text}` on a text block, `input_json_delta{partial_json}`
//         on a tool_use block — a text delta on a tool_use block is
//         MALFORMED (:1899), hence one block per part;
//       - `content_block_stop` closes it, and accumulated `partial_json`
//         REPLACES the block's arguments when non-empty (:1967-1969);
//       - `message_delta.delta.stop_reason` ∈ {end_turn, stop_sequence,
//         tool_use, max_tokens} (:1978, stopReason() :1901-1909);
//       - `message_stop` requires a stop reason AND every block closed
//         (:1981), rejects a zero-block `end_turn` as EMPTY_RESPONSE (:1982),
//         and requires every tool_use `arguments` to parse as a JSON object
//         unless the reason is max_tokens (:1983-1992); ending the stream
//         without it is STREAM_CLOSED (:2006).
//     Hence writeMessagesCompletion() below.
//   * dsh-llm-pi-ai (@earendil-works/pi-ai openai-completions): official
//     OpenAI SDK client against `${baseUrl}/chat/completions`; reads
//     chunk.id, chunk.model, chunk.usage, delta.content (string),
//     delta.tool_calls[].{index,id,function.{name,arguments-string-fragments}},
//     and errors on "Stream ended without finish_reason" — so every
//     non-hang response sends exactly one finish_reason frame before [DONE].
//     Its request posts `${baseUrl}/chat/completions` — which is what keeps
//     this lane on the OpenAI path under the decisive path rule — and it never
//     sends a top-level `system` (installed @earendil-works/pi-ai@0.87.1
//     dist/api/openai-completions.js:571-582). The persona rides a `messages[]`
//     row whose role is "system", or "developer" when the model is
//     reasoning-capable AND the compat allows it (:896,:919); moot in this
//     deployment, where both deepseek catalog rows set
//     compat.supportsDeveloperRole false. A `developer` row would in any case
//     never reach the dialect rule: detectRole() scans only `role: "system"`
//     and would 400 the request first.
//
// SESSION MODEL: HTTP is stateless, so "per session" is scoped to the server
// INSTANCE: one `cursor` per role, advanced on every request whose system
// prompt carries that role's MOCKROLE marker — in either dialect, i.e. from a
// `messages[]` row with `role: "system"` or from a top-level `system` field
// (detectRole) — (`steps[min(i, len-1)]` — the
// OMO clamp: the tail step replays once the script is exhausted). This
// matches how dsh drives one agent loop per lane (one LLM request per agent
// step, exactly like OMO's "one step per request"). LIMIT: two concurrent
// agent loops sharing the same role on one server interleave on the same
// cursor — give each lane its own role (or its own server) if a scenario
// ever needs that.

import { createServer } from "node:http";

// ─────────────────────────────────────────────────────────────────────────────
// T7-B1 — DELEGATION-SHAPE INFRASTRUCTURE (通道, not assertions)
//
// Two shapes, selected by ONE explicit value, never probed (T5 ruling ④
// carried forward: an explicit input is honoured, a missing input falls back —
// nothing inspects the runtime to guess). `drive.mjs` resolves `OMO_E2E_SHAPE`
// once and passes the resolved value in as `shape`; this module never reads
// process.env, so the mock and the driver can never disagree by reading two
// different sources.
//
//   legacy     = the shipped 0.2.0-rc.2 face (CI's default; byte-identical).
//   activation = the 0.2.2-rc.2 face pinned by T1 Q-5/Q-17.
//
// FIELD FACTS the activation branch is built on (all read out of the installed
// trees, no invention):
//   * model-tool-face output schema = `{kind: "activation", name: string}` with
//     `additionalProperties:false` and `kind` a `const` — installed
//     /tmp/dsh-0.2.2-rc.2/node_modules/@deepseek-ai/dsh-tool-subagent/lib/index.js
//     :408-423; `execute()` returns exactly that pair (:466-473) and delegates
//     through `ctx.subagents.startActivation({provider,label,name?,…,
//     delivery:"parent"})` (:468-473);
//   * the tool RESULT text is `started subagent ${value.name}` (:424-426) and
//     `presentationMeta` is `{kind,name}` (:427-430) — the name, never an id;
//   * the legacy contrast leg is installed 0.2.0-rc.2's own render
//     `started subagent ${value.subagentId}`
//     (~/.npm-global/lib/node_modules/@deepseek-ai/dsh-tool-subagent/lib/index.js
//     :486) — that is why the legacy branch keeps ids and keeps working;
//   * the parent completion notice is `${subject} finished and will do no
//     further work unless you send it more.` where subject is `Background
//     subagent ${NAME}` — the prefix is part of the host's sentence
//     (installed 0.2.2-rc.2 @deepseek-ai/dsh-subagent/lib/index.js:434 and
//     :436, T1 Q-5:
//     "parent 完成通知恰 1 条 name 化" + real wake turn);
//   * default names are `agent-N`; a reused name THREW `DUPLICATE_AGENT_NAME`
//     (T1 Q-5), and `list_agents` rows carry keys ⊆ {name,status,description}
//     with name = the root-absolute tree path, identical for every caller
//     (T1 Q-17).
//
// SCOPE DISCIPLINE (T7-B1): this section only LAYS the channels. No scenario's
// assertion semantics change here (B2 onward).
// T12b-B1e MONOMORPH: the legacy token, its acceptance, and every legacy frame /
// notice / args arm are PHYSICALLY DELETED — the mock answers the activation face
// and nothing else. A caller passing any other token hits a named throw.
// ─────────────────────────────────────────────────────────────────────────────

/** The single accepted shape token (T12b-B1e monomorph). Anything else is author error, not a fallback. */
export const E2E_SHAPE_ACTIVATION = "activation";
/** The env var the DRIVER (not this module) reads; named here so both files cite one spelling. */
export const E2E_SHAPE_ENV = "OMO_E2E_SHAPE";

/**
 * Resolve the delegation shape LOUDLY. T12b-B1e MONOMORPH: `activation` is the
 * only accepted value — the legacy token is refused BY NAME, because the legacy
 * templates, trios, frames and notice arms are physically deleted and a run under
 * that token could mount no face at all. An absent value means activation; any
 * unrecognised value THROWS rather than silently defaulting — the T5-B2
 * fail-loud dispatch precedent: a typo must not quietly run the suite against a
 * face nobody can serve and print green.
 *
 * @param {Record<string, string | undefined>} env the env map to read (passed IN —
 *   this function never touches process.env, so it is unit-testable and cannot be
 *   fed a different environment than its caller asserts about)
 * @returns {"activation"}
 */
export function resolveE2eShape(env) {
  const raw = env?.[E2E_SHAPE_ENV];
  if (raw === undefined || raw === "") return E2E_SHAPE_ACTIVATION;
  if (raw === E2E_SHAPE_ACTIVATION) return raw;
  throw new Error(
    `${E2E_SHAPE_ENV}=${JSON.stringify(raw)} is not a valid delegation shape — the ONLY accepted value is `
    + `${JSON.stringify(E2E_SHAPE_ACTIVATION)} (the 0.2.2-rc.2 activation face; T12b-B1e monomorph). `
    + `${JSON.stringify("legacy")} is retired WITH its 0.2.0 face: no face descends from that token any more, `
    + `so refusing it is the only honest verdict — accepting it would print green for a runtime nothing can mount.`,
  );
}

/**
 * The delegation tool-call's ARGUMENTS seam (T12b-B1e monomorph: the legacy
 * same-reference arm is deleted — authors no longer spell the retired
 * `run_in_background` switch on delegation calls).
 *
 *  * activation: `run_in_background` is DROPPED, because the rc.2 delegation
 *    face has no such parameter (`dsh-tool-subagent/lib/index.js:408-423 fixes
 *    the child face; there is no foreground/background switch to send) and a
 *    leftover key is a schema violation at the real boundary. Everything else
 *    rides through untouched — this is a shape seam for B2's migrated scripts,
 *    not a rewriting engine.
 *
 * @param {Record<string, unknown>} args
 * @param {"activation"} shape
 * @param {string} [toolName] the tool the args belong to. When GIVEN, the drop
 *   applies ONLY to {@link ACTIVATION_DELEGATION_TOOL_NAMES}: `bash`'s own
 *   `run_in_background` is a different tool's schema and SURVIVES on rc.2
 *   (T8-B2, `dsh-tool-bash/lib/index.js:539`). When ABSENT the caller named no
 *   tool, and the historical drop-everywhere behaviour stands unchanged.
 * @returns {Record<string, unknown>}
 */
export function shapeDelegationToolArgs(args, shape = E2E_SHAPE_ACTIVATION, toolName) {
  if (shape !== E2E_SHAPE_ACTIVATION) {
    throw new Error(`shapeDelegationToolArgs: unknown shape ${JSON.stringify(shape)} — activation is the only face (T12b-B1e monomorph)`);
  }
  if (toolName !== undefined && !ACTIVATION_DELEGATION_TOOL_NAMES.includes(toolName)) return args;
  if (args === null || typeof args !== "object" || !("run_in_background" in args)) return args;
  const { run_in_background: _dropped, ...rest } = args;
  return rest;
}

/**
 * The delegation RESULT of ONE delegation (T12b-B1e monomorph — the legacy
 * id-frame arm is deleted).
 *
 * activation: `{kind:"activation", name}` + `started subagent <name>` — the
 *   pinned rc.2 pair; there is NO foreground result and NO id on the model face
 *   (rc.2 `execute()` returns the pair only, :466-473).
 *
 * @param {object} input
 * @param {"activation"} input.shape
 * @param {string} input.name the rc.2 activation name (root-absolute tree path)
 */
export function delegationResultFrame({ shape = E2E_SHAPE_ACTIVATION, name }) {
  if (shape !== E2E_SHAPE_ACTIVATION) {
    throw new Error(`delegationResultFrame: unknown shape ${JSON.stringify(shape)}`);
  }
  if (typeof name !== "string" || name.length === 0) {
    throw new Error("delegationResultFrame(activation): a name is required — the rc.2 model face carries no id");
  }
  return {
    kind: "activation",
    name,
    text: `started subagent ${name}`,
  };
}

/**
 * The notice SUBJECT prefix, read off BOTH installed trees — the prefix is the
 * SAME bytes on both shapes; only the SUBJECT differs.
 * rc.2 0.2.2: `grep -rn "Background subagent" /tmp/dsh-0.2.2-rc.2/node_modules/
 * @deepseek-ai/dsh-subagent` hits EXACTLY two places, both spelled with
 * ${childName} — lib/index.js:434 (`settlementSummary(childName, …)`, completed+
 * continuable arm at :436) and lib/types/continuation-messages.js:57.
 * legacy 0.2.0: the same grep hits the same two files, spelled with ${childId} —
 * lib/index.js:613-616 (`function settlementSummary(childId, stopReason)` /
 * \`const subject = \`Background subagent ${childId}\`\` / the completed arm) and
 * lib/types/continuation-messages.js:58.
 * So there is no variant prefix to hedge against, and this constant is the whole
 * difference between the host's sentence and the tail-only string B1 shipped.
 */
export const NOTICE_SUBJECT_PREFIX = "Background subagent ";

/** The predicate the host appends to its subject on the completed arm. VERBATIM
 * identical on both installed trees: rc.2 dsh-subagent/lib/index.js:436 (the
 * continuable arm) and legacy 0.2.0 dsh-subagent/lib/index.js:616. Split out so
 * the two shapes cannot drift apart in the PREDICATE while they differ —
 * legitimately — in the SUBJECT. */
const NOTICE_COMPLETED_TAIL = " finished and will do no further work unless you send it more.";

/**
 * The parent completion NOTICE, in both shapes.
 * activation: exactly one name-ified row — VERBATIM the rc.2 model-facing whole
 *   sentence `Background subagent <name> finished and will do no further work
 *   unless you send it more.` (installed rc.2
 *   @deepseek-ai/dsh-subagent/lib/index.js:434 `const subject = \`Background
 *   subagent ${childName}\`` + :436 `case "completed": return continuable ?
 *   \`${subject} finished and will do no further work unless you send it more.\``;
 *   same form in lib/types/continuation-messages.js:57; T1 Q-5 counts exactly one
 *   and asserts the subject is the NAME, not a session id).
 *   T7B1-T-01 (tester, major) — the `Background subagent ` prefix belongs to the
 *   host's sentence, it is not prose around it. Emitting the tail alone was a
 *   helper invention: a B2 scenario pinning this helper against a real rc.2
 *   capture would go FALSELY RED, and relaxing such a pin to `contains` would
 *   quietly destroy T1 Q-5's "exactly one name-ified row" discriminative power.
 *   Fixed at the single source so every consumer inherits the host's bytes.
 * T12b-B1e MONOMORPH: the legacy ID-subject arm (installed 0.2.0
 * @deepseek-ai/dsh-subagent/lib/index.js:613-616's ${childId} sentence) is
 * deleted with the 0.2.0 face — the name-ified subject above is the only
 * sentence the suite authors or asserts.
 */
export function completionNoticeText({ shape = E2E_SHAPE_ACTIVATION, name }) {
  if (shape !== E2E_SHAPE_ACTIVATION) {
    throw new Error(`completionNoticeText: unknown shape ${JSON.stringify(shape)}`);
  }
  if (typeof name !== "string" || name.length === 0) {
    throw new Error("completionNoticeText(activation): the notice is keyed by name");
  }
  // rc.2 dsh-subagent/lib/index.js:434 — the host builds the subject line from
  // this exact prefix; the notice is NOT the bare tail (T7B1-T-01).
  return `${NOTICE_SUBJECT_PREFIX}${name}${NOTICE_COMPLETED_TAIL}`;
}

/**
 * NEGATIVE-INJECTION CHANNEL (T7-B1 item 4) — the generalized form of the team
 * precedent at drive.mjs:22641-22647 (`row.data.mode = 'foreground'` /
 * `descriptor.data.mode = 'foreground'`), lifted out of the team cluster so ANY
 * scenario can forge the same thing.
 *
 * It MUTATES `events` in place (same discipline as the precedent: a mutant is a
 * fact about the captured log, not a re-authored fixture) and returns how many
 * frames it hit, so a caller can assert the forgery actually landed — a helper
 * that forged nothing would make every downstream "must be red" claim vacuous.
 *
 * @param {Array<{type: string, data?: {mode?: string}}>} events
 * @param {{types?: string[], match?: (event: object) => boolean}} [options]
 * @returns {number} frames forged
 */
export function forgeForegroundMode(events, options = {}) {
  const types = options.types ?? ["subagent/descriptor", "subagent/catalog"];
  let forged = 0;
  for (const event of events ?? []) {
    if (!types.includes(event?.type)) continue;
    if (options.match !== undefined && !options.match(event)) continue;
    event.data = { ...(event.data ?? {}), mode: "foreground" };
    forged += 1;
  }
  return forged;
}

/**
 * THE NEGATIVE ASSERTION SKELETON (B1 lays the logic; B2 wires it into the 49
 * scenarios). Under `activation` a foreground surface is a LIE: rc.2 has no
 * foreground delegation, so any `mode:"foreground"` frame, any id-bearing
 * delegation result, or any non-`activation` tool-face kind must turn the run
 * T12b-B1e MONOMORPH: the legacy 对照 arm is deleted — every forged
 * foreground/id surface is a named problem, because there is no retired face
 * left to tolerate one.
 *
 * @param {object} input
 * @param {"activation"} input.shape
 * @param {Array<object>} [input.events] session events (descriptor/catalog rows)
 * @param {object} [input.toolResult] a `delegationResultFrame()` product
 * @param {string} [input.noticeText] the parent completion notice text
 * @returns {string[]} named problems; empty = nothing to report
 */
export function activationShapeProblems({ shape = E2E_SHAPE_ACTIVATION, events = [], toolResult, noticeText }) {
  if (shape !== E2E_SHAPE_ACTIVATION) {
    throw new Error(`activationShapeProblems: unknown shape ${JSON.stringify(shape)} — activation is the only face (T12b-B1e monomorph)`);
  }
  const problems = [];
  for (const event of events) {
    if (event?.data?.mode === "foreground") {
      problems.push(`forged-foreground-frame: a ${event.type} row carries mode:"foreground" — rc.2 has no foreground delegation (T7 negative-injection red)`);
    }
  }
  if (toolResult !== undefined) {
    if (toolResult.kind !== "activation") {
      problems.push(`tool-face-kind: delegation result kind is ${JSON.stringify(toolResult.kind)}, rc.2 fixes it to "activation"`);
    }
    if (typeof toolResult.childId === "string" && toolResult.childId.length > 0) {
      problems.push(`tool-face-id: delegation result still carries childId ${JSON.stringify(toolResult.childId)} — the rc.2 model face carries name only`);
    }
    if (typeof toolResult.name !== "string" || toolResult.name.length === 0) {
      problems.push("tool-face-name: the rc.2 delegation result must name the activation");
    }
  }
  if (typeof noticeText === "string" && /subagent\/|ses[-_]/.test(noticeText)) {
    problems.push(`notice-id: the completion notice names an id, rc.2 names the activation: ${noticeText.slice(0, 80)}`);
  }
  return problems;
}

const TOOL_CALL_ID_PREFIX = "mock-llm-tool-";
// R2-F03 (P7-T9 批3): line-START anchored. The old unanchored rule let a persona that
// merely MENTIONS MOCKROLE=x claim lane x, and let the composition-owner seam (which marks
// the first line) and the server disagree about who owns a request. Anchoring at a line
// start keeps every authored lane working (both drivers put the marker at the head of a
// line) and makes a mid-line mention inert. Deliberately NO end anchor: scenario bodies
// put anchor text after the marker on the same line.
const ROLE_MARKER = /^MOCKROLE=([A-Za-z0-9_-]+)/m;
const CREATED = 0;
// Messages-dialect stop reasons. The adapter maps exactly these four and
// MALFORMEDs anything else (installed dsh-llm-deepseek lib/index.js:1901-1909);
// `max_tokens` would read as truncation and drop tool calls downstream
// (installed dsh-llm lib/index.js:1053), so the mock only ever uses the two
// that mean "this turn is finished": end_turn for text, tool_use for tools.
const STOP_END_TURN = "end_turn";
const STOP_TOOL_USE = "tool_use";

/**
 * @typedef {{ type: "text", text: string }}
 *        | {{ type: "tool_call", name: string, arguments: Record<string, unknown>, id?: string, anchorText?: string, anchorTexts?: string[], holdText?: string }}
 *        | {{ type: "tool_calls", calls: Array<{ name: string, arguments: Record<string, unknown>, id?: string }>, anchorText?: string, anchorTexts?: string[], holdText?: string }}
 *        | {{ type: "hang" }} MockStep
 *
 * `anchorText` (P6.5-T12b-D6, opt-in) parks a scripted turn: the step replays
 * ONLY once its verbatim text is already in the request body it is answering;
 * until then the lane replays its own `holdText` (a text turn) and the cursor
 * does NOT advance. It exists because a positional cursor hands a spurious wake
 * turn the scenario's NEXT scripted turn (measured red: the team messaging send
 * batch replayed 372ms before the recipient member's spawn turn ended, so the
 * lead's frame became a mid-turn steer instead of a cold wake). A step without
 * `anchorText` replays exactly as it always has.
 *
 * `tool_calls` (plural, P2-T18) is the PARALLEL-batch primitive: every call is
 * emitted inside ONE assistant delta with the OpenAI-mandated increasing
 * `index`, which is exactly what "the conductor fires N delegations in one
 * message" looks like on the wire. The singular `tool_call` step stays
 * byte-identical for every pre-existing scenario. Ids default to
 * `mock-llm-tool-<callIndex>-<i>`: the singular step's `<callIndex>` alone
 * would collide across the batch (one cursor advance, N calls).
 */

/**
 * Start the mock server.
 * @param {{ script: Record<string, MockStep[]>, host?: string,
 *   shape?: "legacy"|"activation" }} options
 *   `shape` (T7-B1) is the resolved delegation shape the CALLER already decided —
 *   this module never reads the environment to find out. Default `legacy`, which
 *   replays every authored step EXACTLY as before (zero bytes on the wire).
 *   `activation` routes delegation tool-call arguments through
 *   `shapeDelegationToolArgs()`, which drops the legacy `run_in_background`
 *   switch that the rc.2 delegation schema does not accept.
 * @returns {Promise<{ baseUrl: string, port: number,
 *   requests: Array<{ role: string, body: Record<string, unknown>, receivedAt: number }>,
 *   modeCounts: { openai: number, messages: number },
 *   shape: "activation",
 *   close: () => Promise<void> }>}
 */
export async function startMockLlmServer({ script, host = "127.0.0.1", shape = E2E_SHAPE_ACTIVATION }) {
  if (script === null || typeof script !== "object" || Array.isArray(script)) {
    throw new TypeError("mock-llm: script must be a Record<role, MockStep[]>");
  }
  if (shape !== E2E_SHAPE_ACTIVATION) {
    throw new TypeError(`mock-llm: shape must be ${JSON.stringify(E2E_SHAPE_ACTIVATION)} (monomorph, T12b-B1e), got ${JSON.stringify(shape)}`);
  }
  assertScriptShape(script);
  const cursors = new Map(); // role -> next step index (see SESSION MODEL above)
  const requests = []; // observation channel: T18/T20 assert on recorded payloads
  // T7-B5: refused requests (400s). A SEPARATE ledger by design — `requests` is
  // the accepted-call channel every pre-existing count assertion reads.
  const rejections = [];
  const startedAt = Date.now(); // mock-lifetime origin for `atMs`
  // Observation channel for T8c: how many requests each dialect path served.
  // Mutable and shared by reference, like `requests`, so a caller can read it
  // after the scenario to prove the Messages branch is not dead code.
  const modeCounts = { openai: 0, messages: 0 };

  const server = createServer((request, response) => {
    if (request.method !== "POST") {
      response.writeHead(404).end();
      return;
    }
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      let body;
      const rawText = Buffer.concat(chunks).toString("utf8");
      try {
        body = JSON.parse(rawText);
      } catch {
        sendError(response, 400, "mock-llm: request body is not valid JSON", "mock_bad_json");
        return;
      }
      const role = detectRole(body);
      if (role === undefined) {
        // T7-B5 OBSERVATION CHANNEL (activation diagnosis): a request the mock
        // refuses is NOT a request that never happened. `requests` stays exactly
        // what it always was (accepted, role-resolved calls — every pre-existing
        // count assertion reads it unchanged), and refusals land in a SEPARATE
        // ledger so a scenario can tell "the child never asked" from "the child
        // asked and the mock could not route it". Without this the two are
        // indistinguishable from the driver's side, which is what made the rc.2
        // child-session REDs ambiguous for two rounds.
        rejections.push({ reason: "mock_role_missing", path: request.url ?? null, model: body.model ?? null, atMs: Date.now() - startedAt, systemPreview: systemPreviewOf(body) });
        sendError(
          response,
          400,
          "mock-llm: no MOCKROLE=<role> marker found in any system message",
          "mock_role_missing",
        );
        return;
      }
      requests.push({ role, body, receivedAt: Date.now() });
      const steps = script[role];
      if (!Array.isArray(steps) || steps.length === 0) {
        const known = Object.keys(script).join(", ") || "<none>";
        rejections.push({ reason: "mock_role_unknown", role, path: request.url ?? null, model: body.model ?? null, atMs: Date.now() - startedAt });
        sendError(
          response,
          400,
          `mock-llm: unknown MOCKROLE '${role}' (script roles: ${known})`,
          "mock_role_unknown",
        );
        return;
      }
      const index = cursors.get(role) ?? 0;
      const rawStep = steps[Math.min(index, steps.length - 1)];
      // T12b-D6 ANCHOR GATE — a lane step may carry `anchorText`: the verbatim
      // text that MUST already be in the request body before that step may
      // replay. While the anchor is missing the lane answers with its own inert
      // `holdText` and the cursor DOES NOT ADVANCE — the scripted turn stays
      // parked until the scenario really asks for it.
      // WHY (measured red, ACT-D5 gate 3 run-2, sandbox /tmp/omo-dsh-e2e-3riTFd
      // kept on red): `team-create-and-message` parks its lead with an `await`
      // action, but a spurious lead wake — a member ack spliced into the lead's
      // log 15ms after the lead's create turn closed — runs a lead turn BEFORE
      // the park returns, and the positional cursor hands that turn the scripted
      // SEND batch. The message then reaches a still-resident member as a
      // mid-turn steer (`residentAtSend:true`; builder's spawn turn/end was
      // 372ms in the future), so the scenario's cold-wake shape is never born:
      // offlineWakeCanaryBuilder / builderWakeFrameOnChatSurface /
      // awaitTeamMessagingSettled all three went RED together, and the same
      // scenario PASSed 3/3 unloaded (and in run-1) — a load-only ordering flake,
      // the same family the lead-turn settle anchor fixed at T12a b2fix-e. The
      // anchor makes the order durable instead of lucky: the send replays only on
      // the turn whose own context carries the prompt that ASKS for it.
      // Scope: opt-in per step. Every step without `anchorText` replays EXACTLY
      // as before (no field read, no cursor change, byte-identical wire) — no
      // global default moved. A held step never fabricates a tool call: the
      // replay is a text turn, and the anchor's absence is reported on stderr so
      // a hold that never releases is loud in the log, not silent.
      const anchorText = typeof rawStep.anchorText === "string" ? rawStep.anchorText : undefined;
      // ARB-3 §Q2 ALL-OF ANCHOR (`anchorTexts`, opt-in, P6.5-T12b RP-FIX): a step
      // may ALSO carry a LIST of verbatim needles that must ALL be in the request
      // body before it may replay — the roster-parade summary must not release until
      // every child's native settlement notice subject has entered the conductor's
      // context (one short by CI load = the summary speaks with a child still
      // running). This is ADDITIVE: `anchorText` keeps its EXACT single-needle
      // meaning (the team/keyword lanes are untouched byte-for-byte), and a step may
      // carry either, or both — when both are present BOTH must hold to release. A
      // step with neither replays exactly as it always has (no field read, no cursor
      // change). This is a scenario-scoped opt-in, NOT a changed default.
      const anchorTexts = Array.isArray(rawStep.anchorTexts) ? rawStep.anchorTexts : undefined;
      const heldByAnchorText = anchorText !== undefined && !rawText.includes(anchorText);
      const heldByAnchorTexts = anchorTexts !== undefined
        && anchorTexts.some((needle) => !rawText.includes(needle));
      const held = heldByAnchorText || heldByAnchorTexts;
      if (held) {
        const missing = anchorTexts !== undefined
          ? anchorTexts.filter((needle) => !rawText.includes(needle)).length
          : 1;
        process.stderr.write(
          `mock-llm: anchor-held role=${role} step=${index} anchor=${JSON.stringify((anchorText ?? "").slice(0, 48))}`
          + (anchorTexts !== undefined
            ? ` all-of missing=${missing}/${anchorTexts.length}`
            : '')
          + ` (cursor unmoved)\n`,
        );
      } else {
        cursors.set(role, index + 1);
      }
      const gatedStep = held ? { type: "text", text: rawStep.holdText } : rawStep;

      // P5-T6 context capture: a lane step may spell a runtime value the
      // scenario cannot know at script-authoring time (team_run_ids are born
      // at runtime inside team_create) as {{teamRunId}}; the value is read
      // OUT of THIS request's body — exactly what a real model would copy
      // from its own context (the team_create tool result, or an injected
      // briefing frame). A placeholder with no capturable source fails LOUD
      // (500): a silently-unreplaced token would replay nonsense arguments.
      let step;
      try {
        step = materializeStep(gatedStep, body);
        // T7-B1 shape seam: the activation face re-shapes delegation ARGUMENTS
        // only (legacy returns the same reference — the wire bytes below are
        // byte-identical to every pre-existing run, which is gate 3's
        // non-regression floor). A bad shape surfaced here is a 500, never a
        // silently mis-shaped replay.
        if (shape === E2E_SHAPE_ACTIVATION) step = reshapeStepForActivationShape(step);
      } catch (captureErr) {
        sendError(response, 500, `mock-llm: ${captureErr.message}`, "mock_capture_failed");
        return;
      }
      if (isMessagesRequest(body, request.url)) {
        modeCounts.messages += 1;
        // One stderr line per Messages request: the driver runs this server
        // in-process, so it lands in the driver's own stderr and is the
        // direct evidence that a 0.2.x `deepseek-official` request reached
        // writeMessagesCompletion(). Nothing is written on the OpenAI path,
        // so the pre-existing path's output stays byte-identical.
        process.stderr.write(
          `mock-llm: messages-mode #${modeCounts.messages} role=${role} path=${request.url ?? "?"} model=${String(body.model ?? "?")}\n`,
        );
        writeMessagesCompletion(response, step, body, role, index + 1);
        return;
      }
      modeCounts.openai += 1;
      writeCompletion(response, step, body, role, index + 1);
    });
  });

  const baseUrl = await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, host, () => {
      resolve(`http://${host}:${server.address().port}`);
    });
  });
  // A listening socket is a live handle: never let a forgotten close() keep
  // the test process alive (OMO's server does the same).
  server.unref();

  let closed = false;
  return {
    baseUrl,
    port: server.address().port,
    requests,
    // T7-B5: 400-ledger (see the handler). The driver archives it so a scenario
    // that saw zero child requests can name the reason instead of speculating.
    rejections,
    modeCounts,
    shape,
    close: () =>
      new Promise((resolve) => {
        if (closed) {
          resolve();
          return;
        }
        closed = true;
        // Reap keep-alive/hanging sockets so close() settles immediately even
        // after a hang step left a stream open.
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

/**
 * P5-T6 CONTEXT CAPTURE — `{{teamRunId}}` in tool-call arguments.
 *
 * WHY THIS EXISTS (and why it is not a general templating engine). The
 * team scenarios drive `team_send_message` from a lane script, but the tool's
 * `teamRunId` is a runtime UUID born inside `team_create` — no author-time
 * script can name it. A REAL model copies the value out of its own context;
 * this is the mock's honest counterpart: the value is read OUT OF THE
 * REQUEST BODY THE LANE IS ANSWERING (a tool-result row carrying
 * `"teamRunId":"<uuid>"`, or the injected briefing frame that names the same
 * value), never from a counter, a constant, or the environment. LAST match
 * wins — the freshest team_run_id in the history is the live one.
 *
 * Rule:
 *  * tokens are replaced ONLY inside tool_call / tool_calls arguments
 *    (recursively through string values); text steps replay verbatim —
 *    laundering a text turn through a capture would hide authoring mistakes;
 *  * a token with NO capturable source in the body throws — the handler turns
 *    that into a 500 (`mock_capture_failed`), never a literal-token replay.
 *
 * @param {Record<string, unknown>} body the request being answered
 * @returns {string|undefined} the captured teamRunId, or undefined if absent
 */
function captureTeamRunId(body) {
  // Walk every string in the parsed body (messages content, tool results,
  // system rows — anywhere the value may ride as text) and keep the LAST
  // `"teamRunId":"<uuid>"` occurrence, the freshest copy the model would see.
  const UUID = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
  const pattern = new RegExp(`"teamRunId":"(${UUID})"`, "g");
  let found;
  const scan = (value) => {
    if (typeof value === "string") {
      for (const match of value.matchAll(pattern)) found = match[1];
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) scan(item);
      return;
    }
    if (value !== null && typeof value === "object") {
      for (const nested of Object.values(value)) scan(nested);
    }
  };
  scan(body);
  return found;
}

/**
 * Materialize one step: substitute `{{teamRunId}}` inside tool-call argument
 * strings with the value captured from the request body. Non-tool steps pass
 * through untouched. Throws on an unsatisfiable placeholder (loud, never a
 * literal-token replay — an unreplaced `{{teamRunId}}` would reach the tool
 * as an unknown team and read like a scenario bug the suite cannot diagnose).
 *
 * @param {object} step the authored MockStep
 * @param {Record<string, unknown>} body the request being answered
 * @returns {object} the step to replay (same object when nothing changed)
 */
function materializeStep(step, body) {
  if (step.type !== "tool_call" && step.type !== "tool_calls") return step;
  const calls = step.type === "tool_calls" ? step.calls : [step];
  let captured; // undefined = no placeholder seen yet; null = seen, capture failed
  const substitute = (value) => {
    if (typeof value === "string") {
      if (!value.includes("{{teamRunId}}")) return value;
      if (captured === undefined) captured = captureTeamRunId(body) ?? null;
      if (captured === null) {
        throw new Error(
          "step asks for {{teamRunId}} but this request body carries no \"teamRunId\":\"<uuid>\" to copy — the lane is messaging before any team_run_id reached its context",
        );
      }
      return value.replaceAll("{{teamRunId}}", captured);
    }
    if (Array.isArray(value)) return value.map(substitute);
    if (value !== null && typeof value === "object") {
      const out = {};
      for (const [key, nested] of Object.entries(value)) out[key] = substitute(nested);
      return out;
    }
    return value;
  };
  if (step.type === "tool_call") {
    return { ...step, arguments: substitute(step.arguments ?? {}) };
  }
  return { ...step, calls: calls.map((call) => ({ ...call, arguments: substitute(call.arguments ?? {}) })) };
}

/**
 * The tool NAMES whose `run_in_background` the activation face does not carry —
 * the DELEGATION surface only (`dsh-tool-subagent/lib/index.js:408-423` fixes the
 * child face; there is no foreground/background switch to send). `bash` is NOT a
 * member and must never be reshaped: its OWN schema still carries the switch on
 * rc.2 (`dsh-tool-bash/lib/index.js:539`, `enableRunInBackground:
 * z.boolean().default(true)` at `:239`, `jobs.start({kind:'bash'})` at
 * `:408-418`), and T8-B2's background-notification leg rides exactly that
 * parameter. T7-B2's own comment already stated this boundary ("bash's OWN
 * `run_in_background` parameter is a different tool's schema and is deliberately
 * NOT part of this face"); T8-B2 is where the code catches up with it.
 */
export const ACTIVATION_DELEGATION_TOOL_NAMES = Object.freeze([
  'explore', 'hephaestus', 'oracle', 'librarian', 'plan-consultant',
  'plan-reviewer', 'atlas', 'multimodal-looker', 'sisyphus-junior', 'prometheus',
  'subagent', 'subagent_fork',
]);

/**
 * T7-B1 activation reshaping of ONE replayed step (see `shapeDelegationToolArgs`
 * for the field-level rule and its citation). Delegation calls are identified by
 * their TOOL NAME against {@link ACTIVATION_DELEGATION_TOOL_NAMES} — the face
 * disagreement is a property of the delegation tool, not of any step that happens
 * to carry a boolean — so a `bash` call (and every other non-delegation tool)
 * passes through by reference. Never called on the legacy lane.
 *
 * @param {object} step the materialized step
 * @returns {object} the step to replay on the activation face
 */
function reshapeStepForActivationShape(step) {
  if (step.type !== "tool_call" && step.type !== "tool_calls") return step;
  const shapeCall = (call) => ({
    ...call,
    arguments: shapeDelegationToolArgs(call.arguments ?? {}, E2E_SHAPE_ACTIVATION, call.name),
  });
  if (step.type === "tool_calls") return { ...step, calls: step.calls.map(shapeCall) };
  return shapeCall(step);
}

/**
 * Fail LOUD at startup on a malformed script step (P2-T18): a bad step is
 * author error in the scenario definition, and discovering it mid-stream would
 * either crash the request handler or replay a nonsense frame. An empty
 * `tool_calls` batch is the one shape that looks valid but produces a
 * `finish_reason: "tool_calls"` frame with zero calls — rejected here.
 */
function assertScriptShape(script) {
  for (const [role, steps] of Object.entries(script)) {
    if (!Array.isArray(steps)) {
      throw new TypeError(`mock-llm: script role '${role}' must map to MockStep[]`);
    }
    for (const [index, step] of steps.entries()) {
      const where = `script['${role}'][${index}]`;
      if (step === null || typeof step !== "object") {
        throw new TypeError(`mock-llm: ${where} must be a MockStep object`);
      }
      if (step.type === "tool_calls") {
        if (!Array.isArray(step.calls) || step.calls.length === 0) {
          throw new TypeError(`mock-llm: ${where} is a tool_calls step with no calls`);
        }
        for (const [callIndex, call] of step.calls.entries()) {
          if (typeof call?.name !== "string" || call.name.length === 0) {
            throw new TypeError(`mock-llm: ${where}.calls[${callIndex}] needs a non-empty name`);
          }
        }
      } else if (step.type === "tool_call") {
        if (typeof step.name !== "string" || step.name.length === 0) {
          throw new TypeError(`mock-llm: ${where} needs a non-empty tool name`);
        }
      } else if (step.type !== "text" && step.type !== "hang") {
        throw new TypeError(`mock-llm: ${where} has unknown step type '${String(step.type)}'`);
      }
      // T12b-D6 anchor gate validation — LOUD at startup, never at replay time:
      // an `anchorText` without its own `holdText` would make the held replay an
      // empty turn, and an `anchorText` with nothing to anchor on (empty string)
      // would hold nothing. Both are authoring mistakes, so they throw here.
      if (step.anchorText !== undefined) {
        if (typeof step.anchorText !== "string" || step.anchorText.length === 0) {
          throw new TypeError(`mock-llm: ${where}.anchorText must be a non-empty string`);
        }
        if (typeof step.holdText !== "string" || step.holdText.length === 0) {
          throw new TypeError(`mock-llm: ${where}.anchorText needs a non-empty holdText to replay while held`);
        }
      }
      // ARB-3 §Q2 all-of anchor — LOUD at startup, same discipline as `anchorText`:
      // a non-empty array of non-empty needles, each needing the held replay to carry
      // its own `holdText` (an empty needle would hold nothing, a missing holdText
      // would make the held turn an empty turn). An EMPTY array is author error too:
      // "wait for all zero of these" never parks a step — it would release instantly
      // and pretend the all-of gate exists.
      if (step.anchorTexts !== undefined) {
        if (!Array.isArray(step.anchorTexts) || step.anchorTexts.length === 0) {
          throw new TypeError(`mock-llm: ${where}.anchorTexts must be a non-empty array of non-empty strings`);
        }
        for (const [needleIndex, needle] of step.anchorTexts.entries()) {
          if (typeof needle !== "string" || needle.length === 0) {
            throw new TypeError(`mock-llm: ${where}.anchorTexts[${needleIndex}] must be a non-empty string`);
          }
        }
        if (typeof step.holdText !== "string" || step.holdText.length === 0) {
          throw new TypeError(`mock-llm: ${where}.anchorTexts needs a non-empty holdText to replay while held`);
        }
      }
      if (step.anchorText === undefined && step.anchorTexts === undefined && step.holdText !== undefined) {
        throw new TypeError(`mock-llm: ${where}.holdText is only meaningful together with anchorText`);
      }
    }
  }
}

/**
 * Extract the MOCKROLE marker from the request's system prompt, in either
 * dialect. The `messages[]` scan runs FIRST and unchanged, so a request that
 * carries the marker in a system row — every OpenAI chat-completions request,
 * on 0.1.5-rc.1 and on the pi-ai lane of 0.2.x — resolves exactly as before.
 * Only when that scan finds nothing does it look at a top-level `system`
 * field, which is where dsh 0.2.0-rc.2's dsh-llm-deepseek puts the persona
 * when it does not ride inside `messages[]` as an in-history system row
 * (installed lib/index.js:1701,:1709 for the top-level field; :1653-1661 with
 * :1612-1615 for the in-history rows, which the first scan already covers).
 * Same single ROLE_MARKER rule, no second rule. A request with neither still
 * returns undefined and is 400'd with the pre-existing message.
 */
/**
 * T7-B5 — WHY a request was unroutable, in bytes. Archived into the rejection
 * ledger only (never on the accepted path), so no pre-existing behaviour moves.
 * It answers the question a `mock_role_missing` 400 cannot answer alone: did the
 * persona ride a top-level `system`, an in-history `system` row, a `developer`
 * row (which detectRole deliberately does NOT scan), or nothing at all?
 */
function systemPreviewOf(body) {
  const flatten = (value) => (typeof value === "string"
    ? value
    : Array.isArray(value)
      ? value.map((block) => (typeof block === "string" ? block : block?.text ?? "")).join(" ")
      : "");
  const parts = [];
  if (body?.system !== undefined) parts.push(flatten(body.system));
  const messages = Array.isArray(body?.messages) ? body.messages : [];
  const systemish = messages.filter((m) => m?.role === "system" || m?.role === "developer");
  for (const message of systemish) parts.push(flatten(message.content));
  const text = parts.join(" ␤ ");
  return {
    hasSystemField: body?.system !== undefined,
    systemishRows: systemish.length,
    messageRoles: [...new Set(messages.map((m) => m?.role))].join(","),
    preview: text.slice(0, 240),
  };
}

function detectRole(body) {
  const messages = body !== null && typeof body === "object" ? body.messages : undefined;
  if (Array.isArray(messages)) {
    for (const message of messages) {
      if (message === null || typeof message !== "object" || message.role !== "system") continue;
      const match = ROLE_MARKER.exec(messageText(message.content));
      if (match !== null) return match[1];
    }
  }
  const systemMarker = ROLE_MARKER.exec(messageText(body?.system));
  return systemMarker !== null ? systemMarker[1] : undefined;
}

/**
 * Whether this request speaks the DeepSeek Messages (Anthropic) dialect rather
 * than OpenAI chat-completions. Derived from the request itself — its path and
 * its body — never from configuration, a flag, or the environment, so one server
 * serves both dialects on one port (the concerto scenario's seats are split
 * across `deepseek-official` and `deepseek`).
 *
 * Rule, in order:
 *  0. THE PATH IS DECISIVE. A POST to a path ending `/messages` is Messages; a
 *     POST to `/chat/completions` or `/responses` is OpenAI. Chosen because no
 *     body-only rule can be sound here: the persona may ride EITHER face.
 *     dsh-llm-deepseek writes the top-level `system` (installed lib/index.js
 *     :1701,:1709) but ALSO puts `role:"system"` rows INSIDE `messages[]` when
 *     the model's catalog row says systemPromptUpdate "in-history" (:47 for
 *     deepseek-flash; :1579 reads it; :1653-1661 builds the rows; :1612-1615
 *     splices them in) — and in that case `system` is omitted entirely
 *     (:1701,:1709). That is the NORMAL state of a loop-built request, not an
 *     exotic one: installed @deepseek-ai/dsh-agent-loop/lib/invariant.js:28
 *     REQUIRES `options.system === void 0` on every request the loop builds.
 *     Negative control — every OpenAI-dialect client installed here targets
 *     `/chat/completions` (@earendil-works/pi-ai dist/api/openai-completions.js
 *     via the openai SDK; dist/api/mistral-conversations.js:164) or `/responses`
 *     (dist/api/azure-openai-responses.js:157, dist/api/
 *     openai-codex-responses.js:464-465), never `/messages`. The one installed
 *     client that DOES POST `/messages` besides the Anthropic-dialect ones is
 *     pi-ai's own native API (dist/api/pi-messages.js:250), and it sends
 *     `{ model, context, options }` (:5) — no `messages[]`, no `system` — so
 *     detectRole() has already 400'd it before this function is consulted.
 *  1. body fallback, for an unrecognised path — EXCLUSIVE wire markers first:
 *     `stream_options` present is OpenAI-only (installed @earendil-works/pi-ai
 *     dist/api/openai-completions.js:582, and at the dsh-v0.1.5-rc.1 tag's
 *     packages/llm/llm-deepseek/src/serialize.ts:361; ZERO occurrences in the
 *     installed 0.2.x Messages adapter); `output_config` present is Messages-only
 *     (installed dsh-llm-deepseek lib/index.js:1708; in pi-ai it appears only in
 *     dist/api/anthropic-messages.js and dist/api/bedrock-converse-stream.js,
 *     never in openai-completions.js).
 *  2. a top-level `system` carrying text (a string, or an array of {text} parts)
 *     is Messages.
 *  3. otherwise OpenAI — the conservative legacy default. The only shape reaching
 *     here is a marker found in a `role:"system"` row by detectRole()'s first
 *     scan, which is the OpenAI face.
 *
 * `thinking` is deliberately NOT a marker: it looks Messages-only but is not —
 * pi-ai writes `params.thinking = { type: "enabled" | "disabled" }` on the
 * OpenAI wire for compat.thinkingFormat "deepseek" (dist/api/
 * openai-completions.js:666-671), which BOTH models of the installed deepseek
 * catalog declare, so it would mis-route an OpenAI request.
 *
 * There is deliberately NO `developer`-role arm: detectRole() scans only
 * `role: "system"` rows and runs FIRST, so a request carrying its persona in a
 * `developer` row is answered with the 400 before this function is reached, and
 * the arm could never fire. Making it fire would mean widening detectRole to
 * `developer` rows, which would change the pre-existing OpenAI path's behaviour
 * (400 → 200) — out of scope here. It is also moot in this deployment: both
 * models of the installed pi-ai deepseek catalog declare
 * compat.supportsDeveloperRole false, so openai-completions.js:896 selects
 * "system" as the instruction role for every lane.
 *
 * EXPORTED so the decision itself is testable: this rule is load-bearing for
 * every scenario's correctness, and the four facts it rests on are read out of
 * installed packages, so a committed guard is the only thing that would notice
 * if upstream changed one. Nothing else consumes the export; it changes no
 * runtime behaviour.
 */
export function isMessagesRequest(body, requestUrl) {
  const path = typeof requestUrl === "string" ? requestUrl : "";
  if (path.endsWith("/messages")) return true;
  if (path.endsWith("/chat/completions") || path.endsWith("/responses")) return false;
  const object = body !== null && typeof body === "object" ? body : {};
  if (object.stream_options !== undefined) return false;
  if (object.output_config !== undefined) return true;
  const system = object.system;
  if (typeof system === "string" && system.length > 0) return true;
  if (Array.isArray(system) && messageText(system).length > 0) return true;
  return false;
}

/** Content may be a plain string or an array of {type:"text", text} parts. */
function messageText(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  const parts = [];
  for (const part of content) {
    if (part !== null && typeof part === "object" && typeof part.text === "string") {
      parts.push(part.text);
    }
  }
  return parts.join("\n");
}

/** OpenAI-style error body — dsh-llm-deepseek surfaces body.error.message. */
function sendError(response, status, message, code) {
  const payload = JSON.stringify({
    error: { message, type: "invalid_request_error", code },
  });
  response.writeHead(status, { "content-type": "application/json" });
  response.end(payload);
}

/**
 * Stream one MockStep as one OpenAI chat-completion. Every non-hang response
 * ends with a finish_reason frame, a usage frame (adapters request
 * stream_options.include_usage), and the `[DONE]` sentinel.
 */
function writeCompletion(response, step, body, role, callIndex) {
  response.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache",
    connection: "keep-alive",
  });
  const model = typeof body.model === "string" ? body.model : "mock-llm";
  const id = `chatcmpl-mock-${role}-${callIndex}`;
  const send = (delta, finishReason = null) => {
    response.write(
      `data: ${JSON.stringify({
        id,
        object: "chat.completion.chunk",
        created: CREATED,
        model,
        choices: [{ index: 0, delta, finish_reason: finishReason }],
      })}\n\n`,
    );
  };

  send({ role: "assistant" });
  if (step.type === "hang") {
    // Async-observation primitive (report §14.4.3): the stream stays open and
    // never sends a finish frame; the client (or test) aborts when done.
    // closeAllConnections() in close() reaps the socket at teardown.
    return;
  }

  if (step.type === "text") {
    send({ content: step.text });
  } else {
    // Both the singular step (one call, index 0) and the plural batch (N calls,
    // indices 0..N-1, ONE delta) take this path: the wire shape is identical,
    // only the count differs. The adapters accumulate by `index`.
    const calls = step.type === "tool_calls"
      ? step.calls
      : [{ name: step.name, arguments: step.arguments, id: step.id }];
    send({
      tool_calls: calls.map((call, index) => ({
        index,
        id: call.id ?? (step.type === "tool_calls"
          ? `${TOOL_CALL_ID_PREFIX}${callIndex}-${index}`
          : `${TOOL_CALL_ID_PREFIX}${callIndex}`),
        type: "function",
        function: {
          name: call.name,
          arguments: JSON.stringify(call.arguments ?? {}),
        },
      })),
    });
  }
  send({}, step.type === "text" ? "stop" : "tool_calls");

  const outputTokens = step.type === "text"
    ? step.text.length
    : step.type === "tool_calls"
      ? step.calls.reduce((total, call) => total + JSON.stringify(call.arguments ?? {}).length, 0)
      : JSON.stringify(step.arguments ?? {}).length;
  response.write(
    `data: ${JSON.stringify({
      id,
      object: "chat.completion.chunk",
      created: CREATED,
      model,
      choices: [],
      usage: {
        prompt_tokens: 0,
        completion_tokens: outputTokens,
        total_tokens: outputTokens,
      },
    })}\n\n`,
  );
  response.write("data: [DONE]\n\n");
  response.end();
}

/**
 * Stream one MockStep as one DeepSeek Messages (Anthropic) SSE response — the
 * dialect dsh 0.2.0-rc.2's dsh-llm-deepseek adapter parses. Same scripted
 * content as writeCompletion(), different framing:
 *   message_start → (per part) content_block_start → content_block_delta →
 *   content_block_stop → message_delta(stop_reason) → message_stop
 * There is deliberately NO `[DONE]` sentinel: every frame that arrives before
 * `message_stop` is JSON-parsed, so the OpenAI terminator there is a
 * MALFORMED_RESPONSE (installed dsh-llm-deepseek lib/index.js:1780-1782, and
 * measured: a `[DONE]` placed before `message_stop` fails with "SSE contains
 * invalid JSON"). One placed after `message_stop` happens to be never read —
 * translate() returns at :2003 — but it is not part of this dialect, so the
 * Messages path ends at `message_stop`.
 * @param {import("node:http").ServerResponse} response
 * @param {MockStep} step the step selected by the per-role cursor
 * @param {Record<string, unknown>} body the parsed request body
 * @param {string} role the MOCKROLE the request carried
 * @param {number} callIndex 1-based, as in writeCompletion(): it seeds the
 *   default tool-call id, so a delegated call gets the same id whichever
 *   dialect carried it.
 */
function writeMessagesCompletion(response, step, body, role, callIndex) {
  response.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache",
    connection: "keep-alive",
  });
  const model = typeof body.model === "string" ? body.model : "mock-llm";
  const send = (type, fields) => {
    // An `event:` line is optional for this adapter but, when present, must
    // equal `data.type` (lib/index.js:1785); the Messages wire format sends it.
    response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...fields })}\n\n`);
  };

  send("message_start", {
    // `message` and `message.usage` must both be objects; they are the only
    // parts of this event the adapter reads (lib/index.js:1926 with
    // object() :1467-1469 and updateUsage() :1808-1809).
    message: {
      id: `msg_mock-${role}-${callIndex}`,
      type: "message",
      role: "assistant",
      model,
      content: [],
      usage: { input_tokens: 0, output_tokens: 0 },
    },
  });
  if (step.type === "hang") {
    // Same async-observation primitive as writeCompletion(): the stream stays
    // open after the opening frame and never settles, so translate() waits
    // instead of seeing STREAM_CLOSED (lib/index.js:2006).
    return;
  }

  // One block per part: a text delta addressed to a tool_use block is
  // MALFORMED (lib/index.js:1899), so text and tool calls never share an
  // index. A plural `tool_calls` step becomes N tool_use blocks, each with
  // its own start/delta/stop, under one stop_reason.
  const parts = step.type === "text"
    ? [{ kind: "text", text: step.text }]
    : (step.type === "tool_calls"
      ? step.calls
      : [{ name: step.name, arguments: step.arguments, id: step.id }]).map((call, index) => ({
        kind: "tool_use",
        id: call.id ?? (step.type === "tool_calls"
          ? `${TOOL_CALL_ID_PREFIX}${callIndex}-${index}`
          : `${TOOL_CALL_ID_PREFIX}${callIndex}`),
        name: call.name,
        input: call.arguments ?? {},
      }));

  let outputTokens = 0;
  for (const [index, part] of parts.entries()) {
    if (part.kind === "text") {
      // `text` is required and must be a string even when empty (:1830).
      send("content_block_start", { index, content_block: { type: "text", text: "" } });
      send("content_block_delta", { index, delta: { type: "text_delta", text: part.text } });
      outputTokens += part.text.length;
    } else {
      // `input` must be an object at block start (:1849); the arguments travel
      // as `input_json_delta`, and the adapter replaces the block's arguments
      // with the accumulated partial_json when it closes (:1969).
      send("content_block_start", {
        index,
        content_block: { type: "tool_use", id: part.id, name: part.name, input: {} },
      });
      const partialJson = JSON.stringify(part.input);
      send("content_block_delta", {
        index,
        delta: { type: "input_json_delta", partial_json: partialJson },
      });
      outputTokens += partialJson.length;
    }
    send("content_block_stop", { index });
  }

  // `end_turn` for a text turn, `tool_use` when tool calls are advertised:
  // those are the two accepted reasons that mean "settled" (stopReason()
  // :1901-1909). `max_tokens` would read as truncation and the assembler would
  // drop the tool calls (installed dsh-llm lib/index.js:1053).
  send("message_delta", {
    delta: { stop_reason: step.type === "text" ? STOP_END_TURN : STOP_TOOL_USE },
    usage: { input_tokens: 0, output_tokens: outputTokens },
  });
  send("message_stop", {});
  response.end();
}
