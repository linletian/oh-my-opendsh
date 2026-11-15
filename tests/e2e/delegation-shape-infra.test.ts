// tests/e2e/delegation-shape-infra.test.ts — T7-B1 helper unit pins (node-level,
// ZERO boot).
//
// WHY THIS FILE EXISTS (and why it does not import drive.mjs). T7-B1 lays four
// channels — the OMO_E2E_SHAPE dispatch, the id-migration map, the dual-shape
// event-frame helpers, and the foreground negative-injection channel — and the
// task book requires them to be testable WITHOUT booting a dsh. `drive.mjs` is
// imported nowhere in this repo's TS suites as a module (it probes the runtime
// catalog at import time; `tests/omo-hooks/manifest-coverage-consistency.test.ts`
// reads it as TEXT for the same reason), so the pure frame machinery lives in
// `mock-llm-server.mjs` — a side-effect-free module the driver already imports —
// and this suite pins it there. `drive.mjs` keeps the env seal, the migration
// table and the cluster markers, and is asserted here as TEXT, which is the
// precedent this repo already set for that file.
//
// WHAT IS LOAD-BEARING: the CONTRAST legs. A dual-shape helper that returned the
// same frame for both shapes would pass every "does it produce a frame" test and
// still be decorative, so each legacy leg is asserted against its activation
// opposite, and the negative channel is asserted RED on the activation face and
// SILENT on legacy (the foreground 对照 that survives to T12b).
//
// ACCESS NOTE (updated by T7-B2): `mock-llm-server.d.mts` now declares the whole
// T7 seam — the shape tokens, `resolveE2eShape`, the frame helpers, the host notice
// prefix, `forgeForegroundMode`, `activationShapeProblems` and the `shape` option of
// `startMockLlmServer`. The namespace import stays narrowed by one cast ON PURPOSE:
// it is the falsifiable seam. If the .d.mts drifts from the .mjs (a dropped export,
// a renamed one), `tsc --noEmit` catches the declaration, and this cast + the legs
// below still catch the runtime, so neither channel can go quietly stale.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import * as mockLlm from "./mock-llm-server.mjs";

type DelegationShape = "legacy" | "activation";

interface T7ShapeApi {
  E2E_SHAPE_ENV: string;
  E2E_SHAPE_LEGACY: DelegationShape;
  E2E_SHAPE_ACTIVATION: DelegationShape;
  resolveE2eShape: (env: Record<string, string | undefined>) => DelegationShape;
  shapeDelegationToolArgs: (args: Record<string, unknown>, shape: DelegationShape) => Record<string, unknown>;
  delegationResultFrame: (input: {
    shape?: DelegationShape;
    childId?: string;
    name?: string;
    foregroundText?: string;
  }) => { kind: string; text: string; childId?: string; name?: string };
  NOTICE_SUBJECT_PREFIX: string;
  completionNoticeText: (input: { shape?: DelegationShape; childId?: string; name?: string }) => string;
  forgeForegroundMode: (
    events: Array<{ type: string; data?: Record<string, unknown> }>,
    options?: { types?: string[]; match?: (event: { type: string; data?: Record<string, unknown> }) => boolean },
  ) => number;
  activationShapeProblems: (input: {
    shape?: DelegationShape;
    events?: Array<{ type: string; data?: Record<string, unknown> }>;
    toolResult?: { kind: string; text: string; childId?: string; name?: string };
    noticeText?: string;
  }) => string[];
  startMockLlmServer: (options: {
    script: Record<string, unknown[]>;
    host?: string;
    shape?: DelegationShape;
  }) => Promise<{ baseUrl: string; port: number; shape: DelegationShape; close: () => Promise<void> }>;
}

const api = mockLlm as unknown as T7ShapeApi;
const DRIVER_SOURCE = readFileSync(new URL("./drive.mjs", import.meta.url), "utf8");

describe("T7-B1 shape dispatch — OMO_E2E_SHAPE", () => {
  it("defaults to legacy so CI's 0.2.0-rc.2 gate stays the measured default", () => {
    expect(api.resolveE2eShape({})).toBe("legacy");
    expect(api.resolveE2eShape({ OMO_E2E_SHAPE: "" })).toBe("legacy");
  });

  it("honours an explicit value instead of re-deciding it (T5 ruling ④)", () => {
    expect(api.resolveE2eShape({ OMO_E2E_SHAPE: "activation" })).toBe("activation");
    expect(api.resolveE2eShape({ OMO_E2E_SHAPE: "legacy" })).toBe("legacy");
  });

  it("THROWS on an invalid shape rather than defaulting it quietly", () => {
    // The load-bearing leg: `activaton` must not run 49 scenarios against the
    // wrong runtime face and print green.
    expect(() => api.resolveE2eShape({ OMO_E2E_SHAPE: "activaton" })).toThrow(/OMO_E2E_SHAPE/);
    expect(() => api.resolveE2eShape({ OMO_E2E_SHAPE: "ACTIVATION" })).toThrow(/valid delegation shape/);
    expect(() => api.resolveE2eShape({ OMO_E2E_SHAPE: "0.2.2-rc.2" })).toThrow(/OMO_E2E_SHAPE/);
  });

  it("rejects an unknown shape at the server boundary too", async () => {
    await expect(api.startMockLlmServer({ script: { sisyphus: [{ type: "text", text: "x" }] }, shape: "nope" as never }))
      .rejects.toThrow(/shape must be/);
  });

  it("carries the resolved shape into every spawned scenario via scenarioEnv (TEXT pin)", () => {
    // drive.mjs is asserted as text — the import-time catalog probe is exactly
    // why this suite does not import it.
    expect(DRIVER_SOURCE).toContain("env[E2E_SHAPE_ENV] = E2E_SHAPE");
    expect(DRIVER_SOURCE).toContain("export const E2E_SHAPE = resolveE2eShape(process.env)");
    expect(DRIVER_SOURCE).toContain("startMockLlmServer({ script: def.script(sandbox, setup), shape: E2E_SHAPE })");
    // ONE resolution point: the mock must not read the environment for the shape.
    expect(DRIVER_SOURCE).not.toMatch(/process\.env\.OMO_E2E_SHAPE/g);
  });
});

describe("T7-B1 dual-shape frame helpers", () => {
  it("keeps the legacy frame byte-shaped on the id face it still ships", () => {
    const frame = api.delegationResultFrame({ shape: "legacy", childId: "ses-legacy-child" });
    expect(frame.kind).toBe("continuable");
    expect(frame.childId).toBe("ses-legacy-child");
    // installed 0.2.0-rc.2 dsh-tool-subagent/lib/index.js:486 renders exactly this.
    expect(frame.text).toBe("started subagent ses-legacy-child");
    expect(frame.name).toBeUndefined();
  });

  it("builds the rc.2 activation face with a name and NO id", () => {
    const frame = api.delegationResultFrame({ shape: "activation", name: "lead/alpha" });
    expect(frame).toEqual({ kind: "activation", name: "lead/alpha", text: "started subagent lead/alpha" });
    expect("childId" in frame).toBe(false);
  });

  it("refuses an activation frame with no name (an unnamed activation is unpinnable)", () => {
    expect(() => api.delegationResultFrame({ shape: "activation" })).toThrow(/name is required/);
  });

  it("produces the two faces as CONTRASTING frames, not one shared shape", () => {
    const legacy = api.delegationResultFrame({ shape: "legacy", childId: "ses-1" });
    const activation = api.delegationResultFrame({ shape: "activation", name: "lead/one" });
    expect(legacy.kind).not.toBe(activation.kind);
    expect(legacy.text).not.toBe(activation.text);
    expect(legacy.childId).toBeDefined();
    expect(activation.name).toBeDefined();
  });

  it("delivers ONE notice on EACH face, keyed by the subject that shape's product uses (D3)", () => {
    // ARBITRATION D3 / R2-F3 OVERTURNS the earlier "legacy delivers none": installed
    // 0.2.0 @deepseek-ai/dsh-subagent/lib/index.js:613-616 builds the parent notice
    // from ${childId} (`function settlementSummary(childId, stopReason)` / \`const
    // subject = \`Background subagent ${childId}\`\` / the completed arm) and
    // :1253-1265 `notifySettlement()` DELIVERS it via `parent.inject(message)` or
    // `sendWaking(parent, message, "queue"|"steer")`; lib/types/
    // continuation-messages.js:58 spells the same sentence with ${childId}. rc.2
    // keeps the sentence and swaps the subject for the NAME (:434 + :436). A legacy
    // arm pinned to `undefined` would have made a REAL 0.2.0 capture falsely red.
    const legacyNotice = api.completionNoticeText({ shape: "legacy", childId: "ses-legacy-child" });
    expect(legacyNotice).toBe(
      "Background subagent ses-legacy-child finished and will do no further work unless you send it more.",
    );
    // T7B1-T-01 fix: the WHOLE rc.2 model-facing sentence, transcribed verbatim
    // from the installed 0.2.2-rc.2 tree — `const subject = \`Background subagent
    // ${childName}\`` at @deepseek-ai/dsh-subagent/lib/index.js:434, the
    // completed+continuable arm at :436, and the identical construction at
    // lib/types/continuation-messages.js:57. `toBe`, not `toContain`: the point of
    // the fix is that the prefix is part of the pinned bytes.
    const activationNotice = api.completionNoticeText({ shape: "activation", name: "lead/one" });
    expect(activationNotice).toBe(
      "Background subagent lead/one finished and will do no further work unless you send it more.",
    );
    // THE CONTRAST IS THE SUBJECT, NOT THE PRESENCE: same prefix, same predicate, id
    // versus name. Identical arms would make the notice face decorative; a legacy arm
    // that named the rc.2 seed would be the T12b false red this fix exists to stop.
    expect(legacyNotice).not.toBe(activationNotice);
    expect(legacyNotice.startsWith(api.NOTICE_SUBJECT_PREFIX)).toBe(true);
    expect(legacyNotice).not.toContain("lead/one");
    expect(activationNotice).not.toContain("ses-legacy-child");
    // Each arm refuses an unkeyed call: a notice with no subject cannot be pinned
    // against a real capture, so it must THREW rather than return a bare tail.
    expect(() => api.completionNoticeText({ shape: "legacy" })).toThrow(/keyed by childId/);
    expect(() => api.completionNoticeText({ shape: "activation" })).toThrow(/keyed by name/);
  });

  it("pins the host's subject prefix so the tail-only regression (T7B1-T-01) is a named red", () => {
    // Mutation self-proof: revert completionNoticeText to the B1 tail-only string
    // and the FIRST two legs below go red — the helper would no longer equal the
    // host's bytes, and the prefix leg names the defect it just re-opened.
    expect(api.NOTICE_SUBJECT_PREFIX).toBe("Background subagent ");
    const notice = api.completionNoticeText({ shape: "activation", name: "lead/one" });
    // Both arms now return a sentence (D3), so this is typed `string`, NOT
    // `string | undefined`: a vanished arm is a tsc error at the call site, and the
    // `toBeTypeOf` below is the runtime counterpart of that declaration.
    expect(notice).toBeTypeOf("string");
    expect(notice.startsWith(api.NOTICE_SUBJECT_PREFIX)).toBe(true);
    expect(notice).not.toBe("lead/one finished and will do no further work unless you send it more.");
    // The tail still carries the host's exact predicate — the fix adds a subject,
    // it does not paraphrase the sentence.
    expect(notice.endsWith(" finished and will do no further work unless you send it more.")).toBe(true);
  });

  it("drops the legacy run_in_background switch only on the activation face", () => {
    const legacyArgs = { description: "d", prompt: "p", run_in_background: true };
    // Same reference = the zero-byte guarantee the legacy lane rests on.
    expect(api.shapeDelegationToolArgs(legacyArgs, "legacy")).toBe(legacyArgs);
    const shaped = api.shapeDelegationToolArgs(legacyArgs, "activation");
    expect("run_in_background" in shaped).toBe(false);
    expect(shaped).toEqual({ description: "d", prompt: "p" });
    // A non-delegation call rides through untouched.
    const readArgs = { file_path: "/tmp/x" };
    expect(api.shapeDelegationToolArgs(readArgs, "activation")).toBe(readArgs);
  });

  it("reports an unknown shape loudly instead of picking a face", () => {
    expect(() => api.shapeDelegationToolArgs({}, "sideways" as never)).toThrow(/unknown shape/);
    expect(() => api.delegationResultFrame({ shape: "sideways" as never, name: "n" })).toThrow(/unknown shape/);
  });
});

describe("T7-B1 foreground negative-injection channel", () => {
  const events = () => [
    { type: "subagent/descriptor", data: { version: 3, mode: "continuable", label: "child" } },
    { type: "subagent/catalog", data: { childId: "ses-child", mode: "continuable", label: "team:t:child" } },
  ];

  it("forgeries LAND and are counted (an unlanded forgery makes every red claim vacuous)", () => {
    const log = events();
    expect(api.forgeForegroundMode(log)).toBe(2);
    expect(log.every((event) => event.data?.mode === "foreground")).toBe(true);
  });

  it("scopes a forgery by predicate, so a cluster can be hit without spraying", () => {
    const log = events();
    const forged = api.forgeForegroundMode(log, {
      types: ["subagent/catalog"],
      match: (event) => event.data?.childId === "ses-child",
    });
    expect(forged).toBe(1);
    expect(log[0].data?.mode).toBe("continuable");
    expect(log[1].data?.mode).toBe("foreground");
  });

  it("turns the activation assertion RED on a forged foreground surface, by name", () => {
    const log = events();
    api.forgeForegroundMode(log);
    const problems = api.activationShapeProblems({
      shape: "activation",
      events: log,
      toolResult: { kind: "continuable", text: "started subagent ses-child", childId: "ses-child" },
      noticeText: api.NOTICE_SUBJECT_PREFIX + "lead/child finished and will do no further work unless you send it more.",
    });
    expect(problems.some((p) => p.startsWith("forged-foreground-frame"))).toBe(true);
    expect(problems.some((p) => p.startsWith("tool-face-kind"))).toBe(true);
    expect(problems.some((p) => p.startsWith("tool-face-id"))).toBe(true);
  });

  it("stays SILENT on the legacy face — the same forgery is the T12b 对照", () => {
    expect(api.activationShapeProblems({ shape: "legacy", events: events() })).toEqual([]);
    expect(api.activationShapeProblems({
      shape: "legacy",
      toolResult: { kind: "continuable", text: "started subagent ses-child", childId: "ses-child" },
    })).toEqual([]);
  });

  it("reddens an id-bearing completion notice on the activation face", () => {
    const problems = api.activationShapeProblems({
      shape: "activation",
      noticeText: api.NOTICE_SUBJECT_PREFIX + "ses-child finished and will do no further work unless you send it more.",
    });
    expect(problems.some((p) => p.startsWith("notice-id"))).toBe(true);
  });

  it("passes a clean activation surface — the channel is a rule, not a constant red", () => {
    const problems = api.activationShapeProblems({
      shape: "activation",
      events: events(),
      toolResult: api.delegationResultFrame({ shape: "activation", name: "lead/child" }),
      noticeText: api.completionNoticeText({ shape: "activation", name: "lead/child" }),
    });
    expect(problems).toEqual([]);
  });
});

describe("T7-B1 id-migration map and T8 cluster isolation (TEXT pins on drive.mjs)", () => {
  it("names every T1-B1 measured legacy id field with a target and a reason", () => {
    const table = DRIVER_SOURCE.slice(
      DRIVER_SOURCE.indexOf("export const DELEGATION_ID_MIGRATION"),
      DRIVER_SOURCE.indexOf("T7_T8_OWNED_CLUSTERS = Object.freeze"),
    );
    expect(table.length).toBeGreaterThan(200);
    for (const field of ["childId", "childSessionId", "sessionId", "agentId", "agent_id"]) {
      expect(table).toMatch(new RegExp(`^  ${field}: \\{ target:`, "m"));
    }
    // The two retention verdicts must be NAMED, not implied.
    expect(table).toMatch(/sessionId:.*why: 'session domain/s);
    expect(table).toMatch(/agentId:.*why: 'seat domain/s);
    // No `subagentId` field is invented by the map (T1-B1: 0 hits in drive.mjs).
    expect(table).not.toContain("subagentId");
  });

  it("marks the SURVIVING T8-owned cluster and keeps the shape machinery out of it", () => {
    // T8-B1 discharged the forward anchor: `task-resume-info` was RETIRED, so its
    // cluster (marker, prompt, script, scenario, analyzer, fabricated legs) is gone
    // from the driver and this pin names the ONE cluster that survives. The retired
    // half is asserted too — `not.toContain` is the teeth that stop a future batch
    // from "migrating" a fixture that no longer exists.
    // Anchored by PROXIMITY, not by a raw count: each cluster's `const` must be
    // preceded by its own marker line within the marker block. A bare count of the
    // marker would drift with every legitimate citation (the driver's own
    // self-test names it too), and a drifting count is a false red.
    const marker = "T8-OWNED CLUSTER — DO NOT SHAPE-MIGRATE";
    for (const clusterConst of ["const EMPTY_TASK_PROMPT"]) {
      const constAt = DRIVER_SOURCE.indexOf(clusterConst);
      expect(constAt, clusterConst).toBeGreaterThan(-1);
      const markerAt = DRIVER_SOURCE.lastIndexOf(marker, constAt);
      expect(markerAt, `no marker above ${clusterConst}`).toBeGreaterThan(-1);
      expect(constAt - markerAt, `marker for ${clusterConst} is detached`).toBeLessThan(1500);
    }
    // The retired cluster leaves NO identifier behind (Q-7 §d verdict): a stale
    // prompt, analyzer or scenario name here would mean the retirement half-landed.
    for (const gone of ["TASK_RESUME_PROMPT", "taskResumeInfoScript", "analyzeTaskResumeInfoAppended", "task-resume-info-appended", "buildTaskResumeHint"]) {
      expect(DRIVER_SOURCE, `the retired ${gone} is still in the driver`).not.toContain(gone);
    }
    // Every slice anchor is searched FROM THE START ANCHOR ONWARD: the anchor also
    // occurs in this file's header, so an unanchored indexOf hands back an END
    // before the START and the slice is silently empty — a length assertion over an
    // empty slice is the vacuous green this repo exists to refuse.
    const emptyTaskStart = DRIVER_SOURCE.indexOf("const EMPTY_TASK_PROMPT");
    const emptyTask = DRIVER_SOURCE.slice(
      emptyTaskStart,
      DRIVER_SOURCE.indexOf("// ── P3-T15", emptyTaskStart),
    );
    expect(emptyTask.length).toBeGreaterThan(100);
    expect(emptyTask).not.toContain("activation");
    expect(emptyTask).not.toContain("shapeDelegationToolArgs");
  });

  it("wires every T7-B1 helper into the driver's --self-test path", () => {
    const selfTest = DRIVER_SOURCE.slice(
      DRIVER_SOURCE.indexOf("async function runAnalysisSelfTest"),
      DRIVER_SOURCE.indexOf("// Importing this module"),
    );
    for (const helper of ["resolveE2eShape", "delegationResultFrame", "completionNoticeText", "forgeForegroundMode", "activationShapeProblems", "DELEGATION_ID_MIGRATION", "T7_T8_OWNED_CLUSTERS"]) {
      expect(selfTest).toContain(helper);
    }
    // The driver also exposes the negative-injection channel for B2's scenarios.
    expect(DRIVER_SOURCE).toContain("export function injectForgedForeground");
  });
});

// ── T7-B2: the MIGRATED clusters, pinned at scenario level ────────────────────
// `drive.mjs` is read as TEXT (its import-time runtime-catalog probe is exactly
// why no TS suite imports it — the manifest-coverage-consistency precedent), and
// the frame/rule machinery is exercised through the real exports above.
describe("T7-B2 migrated delegation clusters", () => {
  const MIGRATED = [
    "analyzeHello",
    "analyzeDemo",
    "analyzeExploreWriteDenied",
    "analyzeExploreNestedDelegationDenied",
    "analyzeRosterParade",
    "analyzePlanReviewerWriteDenied",
    "analyzeAtlasNestedDelegation",
    "analyzeAgentUsageReminderAppended",
  ];

  it("wires the shape lane into EVERY migrated scenario, one call site per body", () => {
    // Per-body, not one global `includes`: in a 31k-line driver a single call site
    // anywhere would satisfy a global pin and every un-migrated scenario would ride
    // the registry as a fiction.
    for (const fnName of MIGRATED) {
      const at = DRIVER_SOURCE.indexOf(`export function ${fnName}`);
      expect(at, fnName).toBeGreaterThan(-1);
      const body = DRIVER_SOURCE.slice(at, at + 6000);
      expect(body, `${fnName} has no shape lane`).toContain("...scenarioShapeChecks({");
      // And the lane must be INSIDE this body, not in the next function's head.
      const nextFn = body.slice(25).search(/^export function /m);
      const laneAt = body.indexOf("...scenarioShapeChecks({");
      expect(laneAt, `${fnName} lane is missing`).toBeGreaterThan(-1);
      if (nextFn > -1) expect(laneAt, `${fnName} lane is outside the body`).toBeLessThan(nextFn + 25);
    }
  });

  it("keeps the migration scope honest: the T8 clusters and the team cluster stay out", () => {
    // R3-M-1 / this batch's forbidden list. The slices are the ones B1 anchored
    // (forward from each cluster's own `const`), so the pin cannot read the T7-B2
    // infrastructure block that sits BETWEEN the two clusters and call it a breach.
    const emptyTaskStart = DRIVER_SOURCE.indexOf("const EMPTY_TASK_PROMPT");
    const emptyTask = DRIVER_SOURCE.slice(emptyTaskStart, DRIVER_SOURCE.indexOf("// ── P3-T15", emptyTaskStart));
    expect(emptyTask.length).toBeGreaterThan(100);
    // T8-B1 discharged the retired half of this pin: the task-resume slice is
    // gone with the cluster (pinned by `not.toContain` in the T7-B1 block above),
    // so the surviving cluster is asserted directly, no loop over a phantom pair.
    expect(emptyTask, "empty-task absorbed the shape lane").not.toContain("scenarioShapeChecks");
    expect(emptyTask, "empty-task absorbed the activation token").not.toContain("activation");
    // The team cluster is B3's, not this batch's: no lane in its analyzers.
    for (const fnName of ["analyzeTeamCreateAndMessage", "analyzeTeamShutdownHandshake"]) {
      const at = DRIVER_SOURCE.indexOf(`export function ${fnName}`);
      expect(at, fnName).toBeGreaterThan(-1);
      expect(DRIVER_SOURCE.slice(at, at + 6000), `${fnName} must not carry a shape lane`).not.toContain("...scenarioShapeChecks({");
    }
  });

  it("reads bash's own run_in_background as NOT a delegation parameter", () => {
    // Anti-mechanical-replace (task ruling 4): the parameter belongs to two
    // different schemas. The lane takes an explicit delegation list, so the only
    // acceptable reading of the wire is through that list.
    const laneCalls = [...DRIVER_SOURCE.matchAll(/delegations:\s*(\[[^\n]*\])/g)].map((m) => m[1]);
    expect(laneCalls.length).toBeGreaterThanOrEqual(6);
    for (const list of laneCalls) {
      expect(list, `bash is not a delegation tool: ${list}`).not.toContain("'bash'");
    }
    // The scenarios that really delegate declare at least one tool name.
    expect(laneCalls.some((list) => list.includes("'explore'"))).toBe(true);
    expect(laneCalls.some((list) => list.includes("'plan-reviewer'"))).toBe(true);
    expect(DRIVER_SOURCE).toContain("seedName: `sisyphus/${agent}`");
    // Depth 2: atlas's own child is named by its position in the tree (T1 Q-17).
    expect(DRIVER_SOURCE).toContain("seedName: 'sisyphus/atlas/explore'");
  });

  it("cites the installed rc.2 tree for every literal the activation face asserts", () => {
    // Two independent sources of truth per task ruling 3: a helper that drifted from
    // rc.2 reddens here even though its own output would still match itself.
    const truthAt = DRIVER_SOURCE.indexOf("export const T7B2_RC2_TRUTH");
    expect(truthAt).toBeGreaterThan(-1);
    const truth = DRIVER_SOURCE.slice(truthAt, DRIVER_SOURCE.indexOf("function parsedToolArgs", truthAt));
    expect(truth.length).toBeGreaterThan(400);
    expect(truth).toContain("dsh-tool-subagent/lib/index.js:408-423");
    expect(truth).toContain("dsh-subagent/lib/index.js:434");
    expect(truth).toContain("dsh-tool-subagent-control/lib/index.js:257");
    // The literals themselves, spelled out — not built by the helper under test.
    expect(truth).toContain('started subagent ${name}');
    expect(truth).toContain("Background subagent ${name} finished and will do no further work unless you send it more.");
    expect(truth).toContain("legacyControlParam: 'agent_id'");
    // And they agree with the helper that the scenarios consume.
    expect(api.completionNoticeText({ shape: "activation", name: "lead/x" }))
      .toBe("Background subagent lead/x finished and will do no further work unless you send it more.");
    expect(api.delegationResultFrame({ shape: "activation", name: "lead/x" }).text)
      .toBe("started subagent lead/x");
  });

  it("declares the self-test FACE GUARD: the legacy corpus is never activation evidence", () => {
    expect(DRIVER_SOURCE).toContain("function t7b2ShapeSelfTest(problems, routes)");
    expect(DRIVER_SOURCE).toMatch(/t7b2ShapeSelfTest\(problems, routes\)\n\s*if \(E2E_SHAPE === E2E_SHAPE_ACTIVATION\)/);
    expect(DRIVER_SOURCE).toContain("SELF-TEST FACE — activation");
    // INFO-2 (arbitration): the STDOUT banner must say the same thing the guard said
    // on stderr. Before this round the activation run printed the FULL 48-scenario
    // "SELF-TEST OK" corpus banner right after skipping that corpus, so a gate that
    // greps stdout read a green claim about bytes it never checked.
    expect(DRIVER_SOURCE).toContain("SELF-TEST OK (shape legs only / legacy corpus skipped)");
    const activationBannerAt = DRIVER_SOURCE.indexOf("SELF-TEST OK (shape legs only / legacy corpus skipped)");
    const legacyBannerAt = DRIVER_SOURCE.indexOf("SELF-TEST OK: [${TOOL_RESULT_SHAPE_SELF_TEST_BANNER}]");
    expect(activationBannerAt).toBeGreaterThan(-1);
    expect(legacyBannerAt).toBeGreaterThan(activationBannerAt);
    // The two banners sit in ONE if/else on the resolved shape — a banner printed on
    // both faces would put the false claim back on stdout.
    expect(DRIVER_SOURCE.slice(activationBannerAt - 400, legacyBannerAt))
      .toMatch(/if \(E2E_SHAPE === E2E_SHAPE_ACTIVATION\) \{/);
  });

  it("gives the SURVIVING T8-owned cluster its slice and length guard (R1-F2, discharged by T8-B1)", () => {
    // R2/R1-F2 asked for symmetry across the two T8 clusters. T8-B1 retired
    // task-resume, so the symmetry collapses to ONE named pair — and the collapse
    // is asserted, not assumed: the unsuffixed names (the task-resume legs) must
    // be GONE, or the retirement would be a rename rather than a removal.
    for (const name of ["t8-cluster-slice-empty-task", "t8-cluster-contamination-empty-task"]) {
      expect(DRIVER_SOURCE).toContain(`T7-B1 ${name}:`);
    }
    expect(DRIVER_SOURCE).not.toContain("T7-B1 t8-cluster-slice:")
    expect(DRIVER_SOURCE).not.toContain("T7-B1 t8-cluster-contamination:")
    const emptySliceAt = DRIVER_SOURCE.indexOf("const emptyTaskBody = t8SourceText.slice(");
    expect(emptySliceAt).toBeGreaterThan(-1);
    // FORWARD anchor, and a length guard BEFORE the contamination read: an empty
    // slice is the vacuous green this repo exists to refuse.
    const emptyGuardWindow = DRIVER_SOURCE.slice(emptySliceAt, emptySliceAt + 900);
    expect(emptyGuardWindow).toContain("emptyTaskBody.length < 100");
    expect(emptyGuardWindow).toContain("emptyTaskBody.includes('shapeDelegationToolArgs')");
    expect(emptyGuardWindow).toContain("emptyTaskBody.includes('scenarioShapeChecks')");
  });
});

// ── T7-B2 / D1: the MERGE LAYER (scenarioShapeChecks) has BEHAVIOUR ────────────
// `scenarioShapeChecks` lives in drive.mjs, and no TS suite imports that file (its
// import-time runtime-catalog probe is the standing reason, stated in this file's
// header). So the load-bearing proof splits, and the split is stated rather than
// papered over:
//   * BEHAVIOUR of the merge layer = the `T7-B2 merge-layer-*` legs inside
//     `t7b2ShapeSelfTest`, which run on BOTH faces because the face guard sits
//     AFTER them, and which call the real merge layer through the driver's own
//     module scope. R2 proved the gap: mutation ③ (activation branch relaxed to
//     always true) and mutation ④ (the merge layer's shape default hard-wired to
//     legacy) both ran GREEN before this batch (r2-mut3-*.log, r2-mut4-*.log),
//     because nothing had ever called that function.
//   * THIS SUITE owns (a) the same forged input pushed through the seam it CAN
//     import, and (b) TEXT pins that the behavioural leg exists, calls the merge
//     layer more than once, and asserts the KEY SET — not merely a value — since
//     gate 3 consumes the keys by name.
describe("T7-B2 merge-layer behaviour pins (D1/R2-F1)", () => {
  const FORGED_DELEGATION_CALL = () => [{
    type: "tool/call",
    data: {
      name: "explore",
      arguments: JSON.stringify({ description: "forged", prompt: "forged", run_in_background: true }),
    },
  }];

  it("drops the forged switch on the importable seam and keeps it on legacy", () => {
    const args = { description: "forged", prompt: "forged", run_in_background: true };
    expect(api.shapeDelegationToolArgs(args, "activation")).not.toHaveProperty("run_in_background");
    // Same reference on legacy — the zero-byte guarantee gate 3 rests on.
    expect(api.shapeDelegationToolArgs(args, "legacy")).toBe(args);
    expect(api.shapeDelegationToolArgs(args, "activation")).toEqual({ description: "forged", prompt: "forged" });
    // The negative skeleton stays inert on legacy for the same forged bytes.
    expect(api.activationShapeProblems({ shape: "legacy", events: FORGED_DELEGATION_CALL() })).toEqual([]);
    // And the two shapes still differ on the notice the gate also reads (D3): the
    // merge layer's activation face names the seed, legacy names the id.
    expect(api.completionNoticeText({ shape: "activation", name: "sisyphus/explore" }))
      .toContain("sisyphus/explore");
    expect(api.completionNoticeText({ shape: "legacy", childId: "ses-merge-child" }))
      .toContain("ses-merge-child");
  });

  it("calls the merge layer on both faces in --self-test and asserts its KEY SET by name", () => {
    // The slice is EXACTLY the new leg: from the function's opening to the next
    // comment banner that used to be its first line. An unanchored pin over the
    // whole 32k-line driver would match prose and call it coverage.
    const legAt = DRIVER_SOURCE.indexOf("function t7b2ShapeSelfTest");
    expect(legAt).toBeGreaterThan(-1);
    const leg = DRIVER_SOURCE.slice(legAt, DRIVER_SOURCE.indexOf("the SHAPE LANE is WIRED", legAt));
    expect(leg.length).toBeGreaterThan(1500);
    // ① CALLED, and called three ways: default dispatch (the mutation ④ catcher),
    // explicit activation, explicit legacy contrast.
    expect([...leg.matchAll(/scenarioShapeChecks\(/g)].length).toBeGreaterThanOrEqual(3);
    // ② THE KEY SET is compared as a set, so a wrong-face answer is a red even when
    // every individual value happens to be true.
    for (const key of [
      "shapeActivationDelegationSeen",
      "shapeActivationSurfaceClean",
      "shapeLegacyArgsUntouched",
      "shapeLegacyChannelSilent",
    ]) {
      expect(leg, `the merge-layer leg never names ${key}`).toContain(key);
    }
    expect(leg).toContain("JSON.stringify(keyNames(");
    expect(leg).toContain("E2E_SHAPE === E2E_SHAPE_ACTIVATION ? ACTIVATION_KEYS : LEGACY_KEYS");
    // ③ THE VALUES the arbiter named: Seen must be TRUE, SurfaceClean must be FALSE
    // against a forged BOOLEAN run_in_background, and no legacy key may leak onto the
    // activation face.
    expect(leg).toContain("run_in_background: true");
    expect(leg).toContain("activationChecks.shapeActivationDelegationSeen !== true");
    expect(leg).toContain("activationChecks.shapeActivationSurfaceClean !== false");
    expect(leg).toContain("legacyKey in activationChecks");
    expect(leg).toContain("legacyChecks.shapeLegacyArgsUntouched !== true || legacyChecks.shapeLegacyChannelSilent !== true");
    // ④ EVERY failure path is NAMED, so a vanished leg shrinks a name, not a banner.
    for (const name of [
      "T7-B2 merge-layer-default-shape-keys",
      "T7-B2 merge-layer-activation-keys",
      "T7-B2 merge-layer-activation-seen",
      "T7-B2 merge-layer-activation-surface-clean-must-be-false",
      "T7-B2 merge-layer-activation-leaks-legacy-key",
      "T7-B2 merge-layer-legacy-keys",
      "T7-B2 merge-layer-legacy-true-keys",
      "T7-B2 merge-layer-legacy-coercion-red",
      "T7-B2 merge-layer-red-named",
      "T7-B2 merge-layer-notice-subjects",
    ]) {
      expect(leg, `the merge-layer leg has no named problem ${name}`).toContain(name);
    }
    // ⑤ The leg sits BEFORE the face guard — otherwise it never runs on activation,
    // which is the exact hole D1 closed.
    const guardAt = DRIVER_SOURCE.indexOf("if (E2E_SHAPE === E2E_SHAPE_ACTIVATION) {\n    process.stderr.write('drive: SELF-TEST FACE");
    expect(guardAt).toBeGreaterThan(legAt + 200);
  });
});

// ── T7-B3 / R1-F1 + R1-F3 ─────────────────────────────────────────────────────
// The dormant capture face (`toolResult` / `noticeText`) and the forger
// (`injectForgedForeground`) each had ZERO referents after B2 — ARBITRATION 8 and
// 10 assigned the disposition to B3: 接线 and a real caller, or delete. This
// describe pins the 接线 from the import seam (the rule bites an id-bearing
// captured face by name, and stays silent on legacy) AND pins that the drive now
// forwards both parameters and actually CALLS the forger, so a future re-dormancy
// reddens a name here instead of rotting quietly.
describe("T7-B3 — the dormant capture face and the forger have real wiring (R1-F1 / R1-F3)", () => {
  it("reddens an id-bearing captured face by name and stays silent on legacy", () => {
    const idFace = { kind: "activation", childId: "ses-captured-1", name: "sisyphus/explore", text: "started subagent sisyphus/explore" };
    const idNotice = "Background subagent ses-captured-1 finished and will do no further work unless you send it more.";
    const activation = mockLlm.activationShapeProblems({
      shape: "activation",
      events: [],
      toolResult: idFace,
      noticeText: idNotice,
    });
    expect(activation.some((p) => p.startsWith("tool-face-id"))).toBe(true);
    expect(activation.some((p) => p.startsWith("notice-id"))).toBe(true);
    // NOT kind: the capture is a genuine rc.2 kind, so kind must NOT be a red.
    expect(activation.some((p) => p.startsWith("tool-face-kind"))).toBe(false);
    expect(mockLlm.activationShapeProblems({ shape: "legacy", events: [], toolResult: idFace, noticeText: idNotice })).toEqual([]);
    const clean = mockLlm.activationShapeProblems({
      shape: "activation",
      events: [],
      toolResult: mockLlm.delegationResultFrame({ shape: "activation", name: "sisyphus/explore" }),
      noticeText: "Background subagent sisyphus/explore finished and will do no further work unless you send it more.",
    });
    expect(clean).toEqual([]);
  });

  it("pins that the drive forwards the capture face and calls the forger (TEXT)", () => {
    expect(DRIVER_SOURCE).toContain("activationShapeProblems({ shape, events, toolResult, noticeText })");
    for (const name of [
      "T7-B3 dormant-face-passthrough-tool-face-id",
      "T7-B3 dormant-face-passthrough-notice-id",
      "T7-B3 dormant-face-passthrough-legacy-silent",
      "T7-B3 dormant-face-passthrough-clean-arm-is-broken",
      "T7-B3 forged-foreground-count",
      "T7-B3 forged-foreground-named",
      "T7-B3 forged-foreground-legacy-contrast",
    ]) {
      expect(DRIVER_SOURCE, `the B3 leg ${name} is gone`).toContain(name);
    }
    // The forger has a real caller inside the self-test — and it is called TWICE
    // (activation + the legacy contrast), which is what makes the two shapes and
    // the per-call `shape` override falsifiable rather than asserted in prose.
    const forgeCalls = DRIVER_SOURCE.split("injectForgedForeground(").length - 1;
    expect(forgeCalls).toBeGreaterThanOrEqual(2);
  });
});
