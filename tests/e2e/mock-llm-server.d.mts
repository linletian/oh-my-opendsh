// Type declarations for ./mock-llm-server.mjs (zero-dependency runtime; the
// .mjs is intentionally not typechecked itself — tsc has no allowJs — so this
// .d.mts is the typed seam the vitest suite and the T18 driver import).
export type MockStep =
  | { type: "text"; text: string }
  | { type: "tool_call"; name: string; arguments: Record<string, unknown>; id?: string }
  // P2-T18 parallel-batch primitive: N calls inside ONE assistant delta
  // (OpenAI `index` 0..N-1). The singular step above is unchanged.
  | {
      type: "tool_calls";
      calls: Array<{ name: string; arguments: Record<string, unknown>; id?: string }>;
    }
  | { type: "hang" };

export type MockScript = Record<string, MockStep[]>;

export interface MockRequestRecord {
  role: string;
  body: Record<string, unknown>;
  receivedAt: number;
}

export interface MockLlmServer {
  baseUrl: string;
  port: number;
  requests: MockRequestRecord[];
  // T8c: how many requests each dialect path served. Mutable and shared by
  // reference, like `requests`, so a caller can read it after a scenario to
  // prove the Messages branch is not dead code.
  modeCounts: MockWireModeCounts;
  // T7-B1: the shape the CALLER passed in, echoed back so a scenario can assert
  // the server it started is the server it asked for (never re-read, never probed).
  shape: DelegationShape;
  close(): Promise<void>;
}

export interface MockWireModeCounts {
  openai: number;
  messages: number;
}

// ── T7 delegation SHAPE seam (T7-B1 channels, consumed by T7-B2 scenarios) ───
// Declared here so `tsc --noEmit` is the drift detector for the seam the whole T7
// migration rides on. The .mjs is not typechecked (no allowJs), so WITHOUT these
// lines a dropped or renamed export would only surface at runtime.

export type DelegationShape = "legacy" | "activation";

/** The two accepted shape tokens, and the ONE env var spelling the driver reads. */
export declare const E2E_SHAPE_LEGACY: DelegationShape;
export declare const E2E_SHAPE_ACTIVATION: DelegationShape;
export declare const E2E_SHAPE_ENV: "OMO_E2E_SHAPE";

/**
 * Resolve a shape LOUDLY from a map passed IN (this function never touches
 * `process.env`). Absent/empty ⇒ `legacy` (CI's 0.2.0-rc.2 default); any other
 * unrecognised value THROWS rather than silently defaulting.
 */
export declare function resolveE2eShape(env: Record<string, string | undefined>): DelegationShape;

/**
 * Dual-shape delegation ARGUMENTS seam. `legacy` returns the SAME reference
 * (the zero-byte guarantee gate 3 rests on); `activation` drops the legacy
 * `run_in_background` switch, which rc.2's delegation schema does not accept.
 */
export declare function shapeDelegationToolArgs(
  args: Record<string, unknown>,
  shape?: DelegationShape,
): Record<string, unknown>;

/** One delegation's RESULT, in both shapes. */
export interface DelegationResultFrame {
  kind: string;
  text: string;
  /** legacy only — the id the host rendered; rc.2 carries no id on the model face. */
  childId?: string;
  /** rc.2 — the root-absolute tree path the parent knows the child by. */
  name?: string;
}

export declare function delegationResultFrame(input: {
  shape?: DelegationShape;
  childId?: string;
  name?: string;
  foregroundText?: string;
}): DelegationResultFrame;

/**
 * The notice SUBJECT prefix, verbatim from BOTH installed trees — same bytes,
 * different subject (rc.2 dsh-subagent/lib/index.js:434 + lib/types/
 * continuation-messages.js:57 spell ${childName}; legacy 0.2.0 :613-616 and
 * :58 spell ${childId}). T7B1-T-01: the prefix is part of the host's sentence,
 * not prose around it.
 */
export declare const NOTICE_SUBJECT_PREFIX: "Background subagent ";

/**
 * The parent completion NOTICE — the WHOLE host sentence on BOTH shapes, keyed by
 * the subject the shape's product uses: the ID on legacy (installed 0.2.0
 * dsh-subagent/lib/index.js:613-616 `settlementSummary(childId, …)`, delivered to
 * the parent at :1253-1265 via `parent.inject()` / `sendWaking(… "queue"|"steer")`),
 * the NAME on rc.2 (:434 + :436). ARBITRATION D3/R2-F3 replaced the earlier
 * `undefined` legacy arm, which was a fact error about 0.2.0 and would have made a
 * real 0.2.0 capture falsely red. The return type is therefore `string`, not
 * `string | undefined`: an arm that vanished from this signature would now be a
 * `tsc` error at every call site instead of a silent `undefined`.
 */
export declare function completionNoticeText(input: {
  shape?: DelegationShape;
  /** legacy — the id the 0.2.0 host names the child by in its notice. */
  childId?: string;
  /** rc.2 — the root-absolute tree path the parent knows the child by. */
  name?: string;
}): string;

/**
 * NEGATIVE-INJECTION CHANNEL: mutates `events` IN PLACE to `mode:"foreground"`
 * and returns how many frames it hit — a forgery that lands nowhere would make
 * every downstream "must be red" claim vacuous.
 */
export declare function forgeForegroundMode(
  events: Array<{ type: string; data?: Record<string, unknown> }>,
  options?: {
    types?: string[];
    match?: (event: { type: string; data?: Record<string, unknown> }) => boolean;
  },
): number;

/**
 * THE NEGATIVE ASSERTION SKELETON: named problems on the activation face, and
 * `[]` on legacy (where a foreground row is the historical T12b 对照).
 */
export declare function activationShapeProblems(input: {
  shape?: DelegationShape;
  events?: Array<{ type: string; data?: Record<string, unknown> }>;
  toolResult?: DelegationResultFrame;
  noticeText?: string;
}): string[];

export interface StartMockLlmServerOptions {
  script: MockScript;
  host?: string;
  /**
   * T7-B1: the resolved shape the CALLER already decided; this module never reads
   * the environment to find out. Default `legacy` replays every authored step
   * byte-identically; `activation` routes delegation arguments through
   * `shapeDelegationToolArgs`.
   */
  shape?: DelegationShape;
}

export declare function startMockLlmServer(
  options: StartMockLlmServerOptions,
): Promise<MockLlmServer>;

/**
 * The wire-dialect decision, declared here so the vitest suite can assert the
 * rule directly (T8c). `body` is deliberately `unknown`: the rule guards its
 * own reads. See the rule and its citations in the .mjs.
 */
export declare function isMessagesRequest(
  body: unknown,
  requestUrl: unknown,
): boolean;
