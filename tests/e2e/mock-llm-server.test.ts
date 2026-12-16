// T17 (PRD §8 L2): vitest suite for the zero-dependency mock LLM server in
// ./mock-llm-server.mjs. Fires real OpenAI chat-completions-shaped requests
// over HTTP at an ephemeral port and asserts text replay, tool_call replay,
// sequential per-role playback, the hang primitive, and the unknown-role /
// malformed-request failure paths.
//
// T8c adds the dialect-rule guard: `isMessagesRequest` is the load-bearing
// decision that picks a wire dialect per request, and the facts it rests on are
// read out of installed packages, so they are asserted here as committed tests
// rather than demonstrated in a report.
import { describe, expect, it } from "vitest";
import {
  isMessagesRequest,
  startMockLlmServer,
  type MockLlmServer,
  type MockScript,
} from "./mock-llm-server.mjs";

interface WireToolCallDelta {
  index: number;
  id?: string;
  type?: string;
  function?: { name?: string; arguments?: string };
}

interface WireDelta {
  role?: string;
  content?: string;
  tool_calls?: WireToolCallDelta[];
}

interface WireChunk {
  id?: string;
  object?: string;
  created?: number;
  model?: string;
  choices?: Array<{
    index: number;
    delta?: WireDelta;
    finish_reason?: string | null;
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

interface SseCapture {
  raw: string;
  frames: WireChunk[];
  doneSentinel: boolean;
}

interface ErrorBody {
  error: { message: string; type: string; code?: string };
}

function openAiBody(system: string): Record<string, unknown> {
  return {
    model: "dsh-mock-model",
    stream: true,
    stream_options: { include_usage: true },
    messages: [
      { role: "system", content: system },
      { role: "user", content: "drive the script" },
    ],
  };
}

async function postChat(
  baseUrl: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<Response> {
  return fetch(`${baseUrl}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "text/event-stream",
      authorization: "Bearer dummy-e2e-key",
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
    signal,
  });
}

async function readSseFully(response: Response): Promise<SseCapture> {
  if (response.body === null) throw new Error("response has no body");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let raw = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    raw += decoder.decode(value, { stream: true });
  }
  raw += decoder.decode();
  return parseSse(raw);
}

function parseSse(raw: string): SseCapture {
  const frames: WireChunk[] = [];
  let doneSentinel = false;
  for (const block of raw.split("\n\n")) {
    const data = block
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .map((line) => line.slice("data: ".length))
      .join("\n");
    if (data.length === 0) continue;
    if (data === "[DONE]") {
      doneSentinel = true;
      continue;
    }
    frames.push(JSON.parse(data) as WireChunk);
  }
  return { raw, frames, doneSentinel };
}

function streamedContent(frames: WireChunk[]): string {
  return frames.map((frame) => frame.choices?.[0]?.delta?.content ?? "").join("");
}

describe("mock-llm-server anchor gate (T12b-D6)", () => {
  // The gate exists because a positional cursor hands a SPURIOUS lead wake turn
  // the scenario's next scripted turn (measured: ACT-D5 gate 3 run-2 burned the
  // team send batch 372ms before the builder's spawn turn closed, so the message
  // landed as a mid-turn steer at a resident member and three cold-wake checks
  // went red together). An anchored step may only replay once the verbatim text
  // that ASKS for it is already in the request body; until then the lane holds.
  const anchor = 'Message both team members now';
  // The cast is honest bookkeeping, not a hole: the runtime contract of the two
  // new fields is asserted by the replay below and by the startup refusals — the
  // JSDoc union in ./mock-llm-server.mjs carries them, this literal just names
  // them before tsc's union narrowing catches up with the authored shape.
  const anchoredScript = (): MockScript => ({
    lead: [
      { type: 'text', text: 'created' },
      {
        type: 'tool_call',
        name: 'team_send_message',
        arguments: { to: 'analyst', body: 'x' },
        anchorText: anchor,
        holdText: 'holding: no messaging turn yet',
      },
      { type: 'text', text: 'summary' },
    ],
  } as unknown as MockScript);

  it('holds an anchored step (inert text, cursor unmoved) until the anchor is in the body', async () => {
    const server = await startMockLlmServer({ script: anchoredScript() });
    try {
      const replayed: string[] = [];
      const toolCalls: unknown[] = [];
      for (const body of [
        openAiBody('MOCKROLE=lead'), // step 0 replays as authored
        openAiBody('MOCKROLE=lead'), // the anchored step: no anchor in the body…
        openAiBody('MOCKROLE=lead'), // …a SECOND spurious wake: the cursor is STILL there
        openAiBody(`MOCKROLE=lead ${anchor} — the scenario asked for this turn`),
      ]) {
        const capture = await readSseFully(await postChat(server.baseUrl, body));
        replayed.push(streamedContent(capture.frames));
        toolCalls.push(capture.frames.some((f) => (f.choices?.[0]?.delta?.tool_calls?.length ?? 0) > 0));
      }
      // Held twice, released once — and released ONLY on the anchored request.
      expect(replayed).toEqual([
        'created',
        'holding: no messaging turn yet',
        'holding: no messaging turn yet',
        '',
      ]);
      expect(toolCalls).toEqual([false, false, false, true]);
      // The held turns are real turns (finish_reason stop), never a hang: a hold
      // that kept the stream open would stall the scenario instead of ordering it.
      const third = await postChat(server.baseUrl, openAiBody('MOCKROLE=lead'));
      const tail = await readSseFully(third);
      expect(streamedContent(tail.frames)).toBe('summary'); // cursor sits exactly where it was authored
    } finally {
      await server.close();
    }
  });

  it('refuses a half-declared anchor at startup — never at replay time', async () => {
    await expect(
      startMockLlmServer({
        script: { lead: [{ type: 'tool_call', name: 't', arguments: {}, anchorText: 'x' }] } as unknown as MockScript,
      }),
    ).rejects.toThrow(/needs a non-empty holdText/);
    await expect(
      startMockLlmServer({
        script: { lead: [{ type: 'tool_call', name: 't', arguments: {}, holdText: 'x' }] } as unknown as MockScript,
      }),
    ).rejects.toThrow(/only meaningful together with anchorText/);
    await expect(
      startMockLlmServer({
        script: { lead: [{ type: 'tool_call', name: 't', arguments: {}, anchorText: '', holdText: 'h' }] } as unknown as MockScript,
      }),
    ).rejects.toThrow(/anchorText must be a non-empty string/);
  });

  it('leaves unanchored lanes byte-for-byte on the old sequential path', async () => {
    const server = await startMockLlmServer({
      script: { lead: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }] },
    });
    try {
      const bodies: string[] = [];
      for (let call = 0; call < 3; call += 1) {
        const capture = await readSseFully(await postChat(server.baseUrl, openAiBody('MOCKROLE=lead')));
        bodies.push(streamedContent(capture.frames));
      }
      expect(bodies).toEqual(['a', 'b', 'b']); // the pre-existing clamp, unchanged
    } finally {
      await server.close();
    }
  });
});

describe("mock-llm-server all-of anchor gate (RP-FIX / ARB-3 §Q2)", () => {
  // `anchorTexts` parks a step until EVERY needle is in the body — the parade
  // summary must not release until all ten native notice subjects have entered the
  // conductor's request. This mirrors the CI shape (one notice short = still held).
  const tenAnchors = Array.from({ length: 10 }, (_unused, i) => `NoticeSubjectAgent${i + 1}Reported`);
  const hold = 'MOCK-HOLD-not-yet';
  const allOfScript = (): MockScript => ({
    lead: [
      { type: 'text', text: 'dispatched' },
      { type: 'text', text: 'SUMMARY', anchorTexts: tenAnchors, holdText: hold },
    ],
  } as unknown as MockScript);

  it('holds until all-of, releases once when the last needle lands', async () => {
    const server = await startMockLlmServer({ script: allOfScript() });
    try {
      const replayed: string[] = [];
      // dispatch (unanchored, replays as authored)
      replayed.push(streamedContent((await readSseFully(await postChat(server.baseUrl, openAiBody('MOCKROLE=lead')))).frames));
      // nine of ten subjects present → still held, cursor unmoved (three wakes)
      const nine = openAiBody(`MOCKROLE=lead ${tenAnchors.slice(0, 9).join(' ')}`);
      const nineText = streamedContent((await readSseFully(await postChat(server.baseUrl, nine))).frames);
      replayed.push(nineText);
      replayed.push(streamedContent((await readSseFully(await postChat(server.baseUrl, nine))).frames));
      // all ten present → release exactly once
      const all = openAiBody(`MOCKROLE=lead ${tenAnchors.join(' ')}`);
      replayed.push(streamedContent((await readSseFully(await postChat(server.baseUrl, all))).frames));
      expect(replayed).toEqual(['dispatched', hold, hold, 'SUMMARY']);
      // the anchored tail step stays honest: it replays SUMMARY only while its
      // all-of needles are STILL present, and holds again the moment one is absent
      replayed.push(streamedContent((await readSseFully(await postChat(server.baseUrl, all))).frames));
      expect(replayed[replayed.length - 1]).toBe('SUMMARY');
      replayed.push(streamedContent((await readSseFully(await postChat(server.baseUrl, openAiBody('MOCKROLE=lead')))).frames));
      expect(replayed[replayed.length - 1]).toBe(hold);
    } finally {
      await server.close();
    }
  });

  it('refuses a malformed all-of anchor at startup, never at replay time', async () => {
    await expect(startMockLlmServer({
      script: { lead: [{ type: 'text', text: 'x', anchorTexts: [] }] } as unknown as MockScript,
    })).rejects.toThrow(/anchorTexts must be a non-empty array/);
    await expect(startMockLlmServer({
      script: { lead: [{ type: 'text', text: 'x', anchorTexts: ['a', ''], holdText: 'h' }] } as unknown as MockScript,
    })).rejects.toThrow(/anchorTexts\[1\] must be a non-empty string/);
    await expect(startMockLlmServer({
      script: { lead: [{ type: 'text', text: 'x', anchorTexts: ['a'] }] } as unknown as MockScript,
    })).rejects.toThrow(/anchorTexts needs a non-empty holdText/);
    // a holdText with NEITHER anchor stays refused with the pre-existing message
    await expect(startMockLlmServer({
      script: { lead: [{ type: 'text', text: 'x', holdText: 'h' }] } as unknown as MockScript,
    })).rejects.toThrow(/only meaningful together with anchorText/);
  });
});

describe("mock-llm-server (T17 L2 core)", () => {
  it("replays a text step as an OpenAI SSE completion (content delta, stop, usage, [DONE])", async () => {
    const script: MockScript = {
      lead: [{ type: "text", text: "hello from mock" }],
    };
    const server: MockLlmServer = await startMockLlmServer({ script });
    try {
      const response = await postChat(server.baseUrl, openAiBody("you are the lead.\nMOCKROLE=lead")) // R2-F03: the marker rides at a line start;
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("text/event-stream");

      const { frames, doneSentinel } = await readSseFully(response);
      expect(streamedContent(frames)).toBe("hello from mock");
      expect(frames.some((f) => f.choices?.[0]?.finish_reason === "stop")).toBe(true);
      expect(doneSentinel).toBe(true);

      // Chunk envelope fields both real adapters read (see evidence §1):
      // pi-ai records chunk.id / chunk.model; deepseek maps chunk.usage.
      for (const frame of frames) {
        expect(frame.id).toBeDefined();
        expect(frame.object).toBe("chat.completion.chunk");
        expect(frame.model).toBe("dsh-mock-model");
      }
      const usage = frames.find((f) => f.usage !== undefined)?.usage;
      expect(typeof usage?.prompt_tokens).toBe("number");
      expect(typeof usage?.completion_tokens).toBe("number");

      // Observation channel for T18/T20: the request payload is recorded per role.
      expect(server.requests).toHaveLength(1);
      expect(server.requests[0]?.role).toBe("lead");
      expect(server.requests[0]?.body.model).toBe("dsh-mock-model");
    } finally {
      await server.close();
    }
  });

  it("plays a role's steps sequentially across requests, clamping to the last step when exhausted", async () => {
    const script: MockScript = {
      lead: [
        { type: "text", text: "first" },
        { type: "text", text: "second" },
      ],
    };
    const server = await startMockLlmServer({ script });
    try {
      const bodies: string[] = [];
      for (let call = 0; call < 3; call += 1) {
        const response = await postChat(server.baseUrl, openAiBody("MOCKROLE=lead"));
        const capture = await readSseFully(response);
        bodies.push(streamedContent(capture.frames));
      }
      // One step per request (a real agent loop calls back after each tool
      // result); beyond the script tail the last step replays (OMO clamp).
      expect(bodies).toEqual(["first", "second", "second"]);
    } finally {
      await server.close();
    }
  });

  it("replays a tool_call step with the OpenAI tool_calls delta shape and finish_reason tool_calls", async () => {
    const script: MockScript = {
      lead: [
        {
          type: "tool_call",
          name: "read_file",
          arguments: { path: "/tmp/x" },
          id: "call_42",
        },
      ],
    };
    const server = await startMockLlmServer({ script });
    try {
      const response = await postChat(server.baseUrl, openAiBody("MOCKROLE=lead"));
      expect(response.status).toBe(200);
      const { frames, doneSentinel } = await readSseFully(response);

      const toolFrame = frames.find(
        (f) => (f.choices?.[0]?.delta?.tool_calls?.length ?? 0) > 0,
      );
      expect(toolFrame?.choices?.[0]?.delta?.tool_calls?.[0]).toEqual({
        index: 0,
        id: "call_42",
        type: "function",
        function: {
          name: "read_file",
          arguments: JSON.stringify({ path: "/tmp/x" }),
        },
      });
      expect(frames.some((f) => f.choices?.[0]?.finish_reason === "tool_calls")).toBe(true);
      expect(doneSentinel).toBe(true);
    } finally {
      await server.close();
    }
  });

  it("keeps the SSE stream open on a hang step (no finish, no [DONE]) until the client aborts", async () => {
    const script: MockScript = { lead: [{ type: "hang" }] };
    const server = await startMockLlmServer({ script });
    try {
      const controller = new AbortController();
      const response = await postChat(
        server.baseUrl,
        openAiBody("MOCKROLE=lead"),
        controller.signal,
      );
      expect(response.status).toBe(200);
      if (response.body === null) throw new Error("response has no body");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let received = "";
      const pump = (async () => {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) return;
          received += decoder.decode(value, { stream: true });
        }
      })();
      const verdict = await Promise.race([
        pump.then(() => "stream-ended" as const),
        new Promise<"still-open">((resolve) => {
          setTimeout(() => resolve("still-open"), 400);
        }),
      ]);
      // The async-observation primitive (report §14.4.3): the turn stays alive.
      expect(verdict).toBe("still-open");
      expect(received).toContain("chat.completion.chunk");
      expect(received).not.toContain("[DONE]");
      expect(received).not.toContain('"finish_reason":"stop"');
      expect(received).not.toContain('"finish_reason":"tool_calls"');

      controller.abort();
      await expect(pump).rejects.toThrow();
    } finally {
      await server.close();
    }
  });

  it("rejects an unknown MOCKROLE with a clear OpenAI-style 400 error (no hang, no crash)", async () => {
    const script: MockScript = { lead: [{ type: "text", text: "hi" }] };
    const server = await startMockLlmServer({ script });
    try {
      const unknown = await postChat(server.baseUrl, openAiBody("MOCKROLE=ghost"));
      expect(unknown.status).toBe(400);
      const unknownBody = (await unknown.json()) as ErrorBody;
      expect(unknownBody.error.type).toBe("invalid_request_error");
      expect(unknownBody.error.message).toContain("ghost");
      expect(unknownBody.error.message).toContain("lead");

      const missing = await postChat(server.baseUrl, openAiBody("no marker in this prompt"));
      expect(missing.status).toBe(400);
      const missingBody = (await missing.json()) as ErrorBody;
      expect(missingBody.error.message).toContain("MOCKROLE");
    } finally {
      await server.close();
    }
  });

  it("rejects malformed requests gracefully and keeps serving", async () => {
    const script: MockScript = { lead: [{ type: "text", text: "still alive" }] };
    const server = await startMockLlmServer({ script });
    try {
      const badJson = await postChat(server.baseUrl, "{not valid json");
      expect(badJson.status).toBe(400);
      const badBody = (await badJson.json()) as ErrorBody;
      expect(badBody.error.type).toBe("invalid_request_error");

      const get = await fetch(`${server.baseUrl}/v1/chat/completions`, { method: "GET" });
      expect(get.status).toBe(404);

      const ok = await postChat(server.baseUrl, openAiBody("MOCKROLE=lead"));
      expect(ok.status).toBe(200);
      const capture = await readSseFully(ok);
      expect(streamedContent(capture.frames)).toBe("still alive");
    } finally {
      await server.close();
    }
  });
});

// T8c: the wire-dialect rule. A concerto scenario puts seats on BOTH
// `deepseek` (@deepseek-ai/dsh-llm-pi-ai → openai-completions) and
// `deepseek-official` (@deepseek-ai/dsh-llm-deepseek → DeepSeek *Messages*)
// against this one port, so the dialect is chosen per request by
// isMessagesRequest(). Every case below pins a fact that was read out of an
// installed package, and each citation is the reason the case must hold:
//   · the path is decisive — installed dsh-llm-deepseek lib/index.js:2188
//     posts `${messagesApiRoot(baseURL)}/messages` (:557-559 append `/v1`),
//     while pi-ai posts /chat/completions (openai-completions.js via the
//     openai SDK; mistral-conversations.js:164) or /responses
//     (azure-openai-responses.js:157; openai-codex-responses.js:464-465);
//   · a Messages request may carry its persona as an IN-HISTORY system row
//     INSIDE messages[] and omit the top-level `system` entirely
//     (dsh-llm-deepseek :47 systemPromptUpdate "in-history", read at :1579,
//     rows built at :1653-1661, spliced at :1612-1615, field omitted at
//     :1701,:1709) — required shape for a loop-built request, since installed
//     dsh-agent-loop/lib/invariant.js:28 demands options.system be absent;
//   · `stream_options` is OpenAI-only (pi-ai openai-completions.js:582, and
//     dsh-v0.1.5-rc.1 serialize.ts:361; ZERO in the 0.2.x Messages adapter);
//   · `output_config` is Messages-only (dsh-llm-deepseek :1708; in pi-ai it
//     appears only in anthropic-messages.js / bedrock-converse-stream.js);
//   · `thinking` is NOT a Messages marker — pi-ai writes params.thinking onto
//     the OpenAI wire for compat.thinkingFormat "deepseek"
//     (openai-completions.js:666-671), which both installed deepseek rows set.
describe("wire-dialect rule (T8c)", () => {
  const inHistorySystemRow = {
    role: "system",
    content: [{ type: "text", text: "persona\n\nMOCKROLE=vision" }],
  };

  it("serves a Messages request whose persona rides an in-history system row", () => {
    // Review A's counterexample, and the reason the path is decisive: no
    // top-level `system` exists to key on, yet this IS a Messages request.
    expect(
      isMessagesRequest(
        { model: "deepseek-flash", stream: true, messages: [{ role: "user", content: "go" }, inHistorySystemRow] },
        "/v1/messages",
      ),
    ).toBe(true);
  });

  it("lets the path beat a top-level system that argues for Messages", () => {
    expect(
      isMessagesRequest(
        { model: "m", stream: true, messages: [{ role: "user", content: "go" }], system: "MOCKROLE=lead" },
        "/v1/chat/completions",
      ),
    ).toBe(false);
  });

  it("routes /responses to the OpenAI path", () => {
    expect(
      isMessagesRequest(
        { model: "m", stream: true, messages: [{ role: "user", content: "go" }], system: "MOCKROLE=lead" },
        "/v1/responses",
      ),
    ).toBe(false);
  });

  it("treats stream_options as an exclusive OpenAI marker on an unrecognised path", () => {
    // stream_options is 0 occurrences in the installed Messages adapter, so
    // even alongside a top-level `system` it must resolve to OpenAI.
    expect(
      isMessagesRequest(
        {
          model: "m",
          stream: true,
          stream_options: { include_usage: true },
          messages: [{ role: "user", content: "go" }],
          system: "MOCKROLE=lead",
        },
        "/unrecognised",
      ),
    ).toBe(false);
  });

  it("treats output_config as an exclusive Messages marker on an unrecognised path", () => {
    expect(
      isMessagesRequest(
        {
          model: "m",
          stream: true,
          messages: [{ role: "user", content: [{ type: "text", text: "go" }] }],
          system: "MOCKROLE=vision",
          output_config: { effort: "high" },
        },
        "/unrecognised",
      ),
    ).toBe(true);
  });

  it("does not mistake pi-ai's OpenAI `thinking` payload for a Messages marker", () => {
    // Regression guard for the marker that was tried and removed: pi-ai puts
    // params.thinking on the OpenAI wire for compat.thinkingFormat "deepseek".
    expect(
      isMessagesRequest(
        {
          model: "deepseek-flash",
          stream: true,
          stream_options: { include_usage: true },
          thinking: { type: "enabled" },
          messages: [{ role: "system", content: "MOCKROLE=lead" }, { role: "user", content: "go" }],
        },
        "/v1/chat/completions",
      ),
    ).toBe(false);
    // And on an unrecognised path `thinking` alone must not flip the decision.
    expect(
      isMessagesRequest(
        { model: "deepseek-flash", stream: true, thinking: { type: "enabled" }, messages: [{ role: "user", content: "go" }] },
        "/unrecognised",
      ),
    ).toBe(false);
  });

  it("never throws on a malformed body or an absent url and defaults to OpenAI", () => {
    for (const [body, url] of [
      [undefined, undefined],
      [null, undefined],
      ["not-an-object", undefined],
      [{}, undefined],
      [{ system: "" }, undefined],
      [{ system: [] }, undefined],
      [{ messages: "nope" }, undefined],
      [{ system: "MOCKROLE=lead" }, undefined],
      [{ model: "m", messages: [{ role: "user", content: "go" }] }, "/v1/messages"],
    ] as const) {
      expect(() => isMessagesRequest(body, url)).not.toThrow();
    }
    // Only a Messages-shaped body, or a /messages path, selects Messages.
    expect(isMessagesRequest({ system: "MOCKROLE=lead" }, undefined)).toBe(true);
    expect(isMessagesRequest({ model: "m", messages: [{ role: "user", content: "go" }] }, "/v1/messages")).toBe(true);
    expect(isMessagesRequest(undefined, undefined)).toBe(false);
    expect(isMessagesRequest({ model: "m", messages: [] }, "/v1/chat/completions")).toBe(false);
  });

  it("counts each dialect it actually served, over real HTTP", async () => {
    const script: MockScript = { lead: [{ type: "text", text: "openai lane" }], vision: [{ type: "text", text: "messages lane" }] };
    const server = await startMockLlmServer({ script });
    try {
      const messages = await fetch(`${server.baseUrl}/v1/messages`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "text/event-stream" },
        body: JSON.stringify({ model: "deepseek-flash", stream: true, messages: [{ role: "user", content: "go" }, inHistorySystemRow] }),
      });
      const messagesText = await messages.text();
      expect(server.modeCounts).toEqual({ openai: 0, messages: 1 });
      expect(messagesText).toContain("event: message_start");
      expect(messagesText).toContain('"stop_reason":"end_turn"');
      // The OpenAI control must not leak into the Messages counter, and
      // Messages framing must not carry OpenAI's [DONE] sentinel.
      const openai = await postChat(server.baseUrl, openAiBody("MOCKROLE=lead"));
      const capture = await readSseFully(openai);
      expect(streamedContent(capture.frames)).toBe("openai lane");
      expect(server.modeCounts).toEqual({ openai: 1, messages: 1 });
      expect(messagesText).not.toContain("[DONE]");
    } finally {
      await server.close();
    }
  });
});

// ── P5-T6 context capture: {{teamRunId}} in tool-call arguments ──────────────
// The team lanes address a runtime-born UUID they cannot know at authoring
// time; the capture reads it OUT OF THE REQUEST BODY (what a real model
// copies from its own context), and an unsatisfiable placeholder answers 500.
describe("P5-T6 mock context capture ({{teamRunId}})", () => {
  const RUN_ID = "0f0e0d0c-0b0a-4908-8706-050403020100";

  it("substitutes the placeholder from a teamRunId riding in a prior tool-result string", async () => {
    const script: MockScript = {
      lead: [
        {
          type: "tool_call",
          name: "team_send_message",
          arguments: { teamRunId: "{{teamRunId}}", to: "analyst", body: "hello" },
        },
      ],
    };
    const server = await startMockLlmServer({ script });
    try {
      // The request body carries the value where the real loop would carry
      // it: inside a prior tool-result text (a nested JSON string).
      const body = openAiBody("MOCKROLE=lead");
      (body as { messages: unknown[] }).messages.push({
        role: "tool",
        content: JSON.stringify({ teamRunId: RUN_ID, status: "active" }),
      });
      const response = await postChat(server.baseUrl, body);
      const capture = await readSseFully(response);
      const args = capture.frames
        .flatMap((frame) => frame.choices?.[0]?.delta?.tool_calls ?? [])
        .map((call) => call.function?.arguments ?? "")
        .join("");
      expect(args).toContain(`"teamRunId":"${RUN_ID}"`);
      expect(args).not.toContain("{{teamRunId}}");
    } finally {
      await server.close();
    }
  });

  it("answers 500 LOUD when the placeholder has no source in this request body", async () => {
    const script: MockScript = {
      lead: [
        { type: "tool_call", name: "team_send_message", arguments: { teamRunId: "{{teamRunId}}", to: "analyst", body: "x" } },
      ],
    };
    const server = await startMockLlmServer({ script });
    try {
      const response = await postChat(server.baseUrl, openAiBody("MOCKROLE=lead"));
      expect(response.status).toBe(500);
      const payload = await response.json();
      expect(String(JSON.stringify(payload))).toContain("mock_capture_failed");
      expect(String(JSON.stringify(payload))).toContain("teamRunId");
    } finally {
      await server.close();
    }
  });

  it("a step WITHOUT the placeholder replays byte-identical (capture is opt-in)", async () => {
    const script: MockScript = {
      lead: [{ type: "tool_call", name: "team_send_message", arguments: { teamRunId: "static-run-1", to: "lead" } }],
    };
    const server = await startMockLlmServer({ script });
    try {
      const response = await postChat(server.baseUrl, openAiBody("MOCKROLE=lead"));
      const capture = await readSseFully(response);
      const args = capture.frames
        .flatMap((frame) => frame.choices?.[0]?.delta?.tool_calls ?? [])
        .map((call) => call.function?.arguments ?? "")
        .join("");
      expect(args).toContain('"teamRunId":"static-run-1"');
    } finally {
      await server.close();
    }
  });

  it("the LAST teamRunId in the body wins (freshest copy, multi-team history)", async () => {
    const OTHER = "1a1a1a1a-2b2b-4c3c-4d4d-5e5e5e5e5e5e";
    const script: MockScript = {
      lead: [{ type: "tool_call", name: "team_send_message", arguments: { teamRunId: "{{teamRunId}}" } }],
    };
    const server = await startMockLlmServer({ script });
    try {
      const body = openAiBody("MOCKROLE=lead");
      (body as { messages: unknown[] }).messages.push(
        { role: "tool", content: JSON.stringify({ teamRunId: RUN_ID }) },
        { role: "tool", content: JSON.stringify({ teamRunId: OTHER }) },
      );
      const response = await postChat(server.baseUrl, body);
      const capture = await readSseFully(response);
      const args = capture.frames
        .flatMap((frame) => frame.choices?.[0]?.delta?.tool_calls ?? [])
        .map((call) => call.function?.arguments ?? "")
        .join("");
      expect(args).toContain(`"teamRunId":"${OTHER}"`);
      expect(args).not.toContain(RUN_ID);
    } finally {
      await server.close();
    }
  });
});

// ── R2-F03 (P7-T9 批3): the lane marker is line-START anchored ────────────────
// The seam (installed omo-agents/src/mock-lane-marker.ts) marks the FIRST line of a
// persona, so the server must honour exactly that rule. Before 批3 the matcher was
// unanchored: a persona that merely MENTIONS the marker claimed a lane, and the two
// sides could disagree about who owns a request.
describe('ROLE_MARKER is line-start anchored (R2-F03)', () => {
  it('a mid-line MOCKROLE mention claims no lane ⇒ LOUD 400 mock_role_missing', async () => {
    const server = await startMockLlmServer({ script: { lead: [{ type: 'text', text: 'never reached' }] } })
    try {
      const res = await postChat(server.baseUrl, openAiBody('the persona must never write MOCKROLE=lead inside its own body'))
      expect(res.status).toBe(400)
      const rej = (server as unknown as { rejections?: Array<{ reason: string }> }).rejections ?? []
      expect(rej.some((r) => r.reason === 'mock_role_missing')).toBe(true)
    } finally {
      await server.close()
    }
  })
  it('a marker at the head of a LATER line still routes (anchored, not string-start)', async () => {
    const server = await startMockLlmServer({ script: { lead: [{ type: 'text', text: 'routed' }] } })
    try {
      const res = await postChat(server.baseUrl, openAiBody('persona preamble line\nMOCKROLE=lead\nbody after'))
      expect(res.status).toBe(200)
    } finally {
      await server.close()
    }
  })
  it('marker plus same-line trailing text still routes (no end anchor)', async () => {
    const server = await startMockLlmServer({ script: { lead: [{ type: 'text', text: 'routed' }] } })
    try {
      const res = await postChat(server.baseUrl, openAiBody('MOCKROLE=lead — and the scenario asked for this turn'))
      expect(res.status).toBe(200)
    } finally {
      await server.close()
    }
  })
})
