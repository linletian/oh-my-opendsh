// @oh-my-opendsh/omo-hooks — Phase 3 hook-listener plugin (plan §4.1).
//
// WHAT THIS PLUGIN IS: the OMO **行为护栏层** (behaviour-guardrail layer)
// reborn as DSH event listeners. Each ported upstream hook module becomes one
// listener here — the write-before-read file guard, the bash-read advisory, the
// todo continuation discipline, the session notifications, and the remaining
// in-scope hooks enumerated ONCE in src/manifest.ts. Nothing in this plugin is
// a slash command, a tool implementation, or an agent definition.
//
// BOUNDARY WITH omo-agents (plan §4.1, last bullet): the roster / persona /
// route / hard-blocks-injection responsibilities stay in
// @oh-my-opendsh/omo-agents; the behaviour guardrails move here. The two
// plugins have NO import of each other — each keeps its own boot markers, and
// each declares only the minimal structural types of the DSH surface it touches
// (the same discipline as omo-agents/src/hard-blocks-injection.ts, because this
// workspace has no dsh dependency to import types from). If a future change
// wants to share code across the two, that is a plan-level decision, not an
// import added here.
//
// WHY A SEPARATE PACKAGE AT ALL (plan §4.1): folding the hooks into omo-agents
// would turn a roster plugin into a junk drawer. The feasibility report §4.4
// topology already reserved patches/omo-dsh/omo-hooks/.
//
// P3-T2 delivered the package shape + manifest.ts; P3-T3 mounts it; P3-T5 landed
// the first implementation; P3-T7 landed the P1 todo/goal executor pair; P3-T12
// landed the P3 session-notification family; P3-T14 landed the WP-6 批 A D-mode
// trio; P3-T15 landed the 批 B injection/reminder trio; P3-T16 landed the 批 C
// **B-mode pair**; P3-T17 landed H-32
// **'ulw-execute'** (the start-work hook semantics: activation detection, plan
// discovery, work-context construction and the notepad/jobs scaffold);
// **P4-T12 lands the FIRST Phase 4 row, H-33
// **'keyword-detector'** (the ultrawork / hyperplan keyword modes: shell
// stripping, six input gates, dual idempotency and the vendored instruction
// bodies); **P6-T6 (this revision) lands the FIRST Phase 6 row,
// 'ast-grep-sg-provision'** (S-16 under the fork-G (G-A) ruling, FORKS.md
// §2.7 — the sg binary provisioning guarantee: the `session/created` seam, the
// once-per-process memory, the resolver short-circuit and the async
// sha256-verified provisioner under src/ast-grep/). apply()
// validates the manifest, logs the summary boot marker, and runs the per-hook
// registration loop; the loop's implementation registry (HOOK_REGISTRARS) now
// carries **FIFTEEN** entries — 'bash-file-read-guard' (the C-mode pilot),
// 'todo-continuation-enforcer' (E mode), 'empty-task-response-detector' (D
// mode), 'session-notification' (F mode, the completion/error observer + the
// platform backend abstraction), 'background-notification' (F mode, the
// `ctx.jobs.onJobDone` observer that REUSES session-notification's
// NotifierBackend), the P3-T14 D-mode trio 'edit-error-recovery' /
// 'json-error-recovery' / 'tool-output-truncator', the P3-T15 批 B pair
// 'directory-readme-injector' / 'agent-usage-reminder' (the trio's third row,
// 'task-resume-info', was RETIRED at T8-B1 — see its registry note below), the
// P3-T16 批 C B+D pair 'webfetch-redirect-guard' / 'prometheus-md-only', the
// P3-T17 A-mode row 'ulw-execute', the P4-T12 A-mode row
// 'keyword-detector', and the P6-T6 F-mode row
// 'ast-grep-sg-provision' — so exactly fifteen `registered` lines are logged after
// the summary.
//
// Two count notes, both historical. The roster was 14 rows until P4-T12: P3-T5's
// other half is the WP-2 arbitration that REMOVED H-01 (write-existing-file-guard)
// from the port group — dsh-fs-observation-policy already covers "overwrite an
// unread file" natively and strictly more (manifest.ts header; plan revision
// 2026-09-19). The roster's `pending` ledger is EMPTY today, and the two rows
// that ever sat there are closed the same way: 'keyword-detector' waited on its
// e2e `ultrawork-keyword-injected` (P4-T13 delivered it), and
// 'ast-grep-sg-provision' — opened 'pending' at P6-T6 — waited on
// `ast-grep-sg-via-bash` plus its reverse canary
// `ast-grep-sg-absent-named-failure`, which P6-T7 delivered together with the
// phase6-mcp-editing.md §3/§6 doc cells in ONE commit (the c14 union is NOT
// extended per FORKS.md §0-1, so the anchor is PHASE6_ROSTER_ANCHORS in
// manifest-coverage-consistency.test.ts, which refuses a half-flip). The keyword-
// detector precedent is the shape: a row is registered and live from the day its
// listener lands, and `status` records the port LEDGER — that a listener exists is
// never what the flip asserts, and never what it denies.
//
// BOOT-MARKER CONTRACT (probe / cold-start assertion anchors; the pure
// formatters live in boot-markers.ts, whose header carries the full grammar —
// KEEP THESE FORMATS STABLE and extend the probe, never the format):
//   * `[omo-hooks] loaded: manifest 15 entries (pre-step=<n>, pre-execute=<n>,
//      post-execute=<n>, turn-stopping=<n>, session/event=<n>, status=<n>,
//      session-created=<n>)`
//     — ONE line per boot, AFTER validateManifest accepted the roster. Every
//       count is DERIVED from HOOK_MANIFEST (boot-markers.ts), never hard-coded.
//       cold-start.sh and scripts/concerto-mode-probe.sh grep the
//       `[omo-hooks] loaded` prefix (the probe derives the full expected line
//       from the plugin's own modules, so it cannot drift).
//   * `[omo-hooks] hook <id> registered on <event>`
//     — one line per hook whose registrar is implemented AND returned cleanly.
//       FIFTEEN such lines today ('bash-file-read-guard',
//       'todo-continuation-enforcer', 'empty-task-response-detector',
//       'session-notification', 'background-notification',
//       'edit-error-recovery', 'json-error-recovery',
//       'tool-output-truncator', 'directory-readme-injector',
//       'agent-usage-reminder',
//       'webfetch-redirect-guard', 'prometheus-md-only', 'ulw-execute',
//       'keyword-detector', 'ast-grep-sg-provision').
//       NOTE (P3-T12): the event in this line is the manifest's PRIMARY event,
//       which for 'background-notification' is `session/event` — and that row's
//       registrar DOES register it (its push half additionally subscribes to
//       `ctx.jobs.onJobDone`, which is a service subscription, not one of the
//       seven manifest events; see that file's header). The marker therefore stays a
//       true statement about the row's primary surface.
//   * `[omo-hooks] hook <id> FAILED: <describeError>`
//     — loud-but-non-fatal: the failing hook is named and the loop continues
//       (P2-T16 precedent — one broken hook never suppresses the others).
//   * `[omo-hooks] manifest validation FAILED: <describeError>`
//     — the roster itself is broken; the summary line is withheld (a count from
//       an untrusted roster would read like a successful mount) and the plugin
//       registers nothing.
//
// REGISTRATION DISCIPLINES the loop shape reserves (plan §4.2; P3-T4+ must keep
// them):
//   ① Fiber reversibility — a registrar registers through the cordis context it
//      is handed (`ctx.on` / `ctx.effect`), so stop/update/undefine disposes
//      every listener; a registrar MAY instead return a disposer, which the
//      loop registers as this fiber's disposal with `ctx.effect(() => disposer)`.
//      The forwarding arrow must RETURN the disposer and never CALL it: cordis
//      runs the effect's execute callback immediately and collects its RETURN
//      VALUE (Fiber#_execute: `const effect = runner.execute.call(this); if
//      (typeof effect === "function") return runner.collect(effect)`). So an
//      inline `ctx.effect(() => disposer())` would tear the listener down the
//      moment it was registered AND leave the fiber with no disposal at all.
//      Nothing may outlive the registering fiber.
//   ② Self-catching listener bodies — a listener body wraps its OWN logic in
//      try/catch and picks fail-open/fail-closed explicitly per the P3-T1
//      semantics (R-9); the loop's per-hook catch covers REGISTRATION only.
//   ③ No disk reads on the event path — state is built at apply() time (or from
//      in-memory session state); a listener never performs file I/O.
//   ④ The loop reads the manifest's PRIMARY event only for the marker text. A
//      B+D / dual-event row (manifest.ts header) owns its full surface set
//      inside its registrar — register from the implementation, never from
//      `hooksByEvent` alone.
//
// The `.ts` extension is load-bearing: Node 24 type-stripping (P-8.6) does no
// specifier resolution, and there is no bundler to rewrite it.
import {
  HOOK_MANIFEST,
  validateManifest,
  type HookManifestEntry,
} from './manifest.ts'
import {
  formatHookFailedLine,
  formatHookRegisteredLine,
  formatLoadedSummaryLine,
  formatManifestValidationFailedLine,
} from './boot-markers.ts'
import {
  OMO_TEAM_MEMBER_QUERY_SERVICE,
  STOP_CONTINUATION_GUARD_DISPOSED_EVENT,
  STOP_CONTINUATION_GUARD_ID,
  STOP_CONTINUATION_SERVICE,
  createStopContinuationGuard,
  handleSessionDisposed,
  type StopContinuationAgentsLike,
  type StopContinuationJobsLike,
  type StopContinuationSubagentsLike,
  type StopContinuationTeamQueryLike,
} from './services/stop-continuation-guard.ts'
import { registerBashFileReadGuard } from './hooks/bash-file-read-guard.ts'
import { registerTodoContinuationEnforcer } from './hooks/todo-continuation-enforcer.ts'
import { registerEmptyTaskResponseDetector } from './hooks/empty-task-response-detector.ts'
import { registerSessionNotification } from './hooks/session-notification.ts'
import {
  registerBackgroundNotification,
  setRuntimeShapeReader,
} from './hooks/background-notification.ts'
import { registerEditErrorRecovery } from './hooks/edit-error-recovery.ts'
import { registerJsonErrorRecovery } from './hooks/json-error-recovery.ts'
import { registerToolOutputTruncator } from './hooks/tool-output-truncator.ts'
import { registerDirectoryReadmeInjector } from './hooks/directory-readme-injector.ts'
import { registerAgentUsageReminder } from './hooks/agent-usage-reminder.ts'
// T8-B1 RETIRED: './hooks/task-resume-info.ts' — the file, its manifest row (H-23),
// its registry entry, its unit suite and its e2e scenario all left in ONE commit.
// Why: on rc.2 the parent already receives the continuation guidance TWICE — the
// delegation tool's own description (`Use \`send_message\` to steer it … or continue
// its conversation after it finishes.`) and the native name-ified completion notice
// (`… unless you send it more.`) — and this hook's only remaining effect was a
// THIRD tip whose arguments rc.2 no longer accepts (`send_message(agent_id=…)`,
// rc.2 names the child: `agent=<name>`). Zero gain, wrong API ⇒ 退役 (Q-7 §d,
// R2-M-3 登记; evidence .omo/evidence/p65t1/q7-taskresume-probe.md).
import { registerWebfetchRedirectGuard } from './hooks/webfetch-redirect-guard.ts'
import { registerPrometheusMdOnly } from './hooks/prometheus-md-only.ts'
import { registerUlwExecute } from './hooks/ulw-execute.ts'
import { registerKeywordDetector } from './hooks/keyword-detector.ts'
import { registerAstGrepSgProvision } from './hooks/ast-grep-sg-provision.ts'

export const name = 'omo-hooks'

/**
 * A disposer returned by a registrar, or by an `effect` execute callback, for
 * the loop to register as the registering fiber's disposal. It runs at FIBER
 * STOP, not when it is handed over (discipline ① in the header).
 */
export type HookDisposer = () => void

/**
 * Minimal structural typing for the surface apply() touches. Declared here
 * rather than imported from DSH for the reason in the header (this workspace
 * has no dsh dependency). `on` is the cordis listener form and is REQUIRED:
 * every hook this plugin will ever carry registers through it, so a context
 * without it is a wiring bug that must fail the typecheck, not a boot-time
 * surprise.
 *
 * `effect` is the cordis "run this now, dispose whatever it RETURNS with my
 * fiber" form, used by the loop only for a registrar that returns a raw
 * disposer instead of registering through `ctx.on` (see discipline ① in the
 * header). Its signature returns `HookDisposer | void` deliberately: cordis
 * calls the callback during registration and collects its RETURN VALUE as the
 * fiber disposal (Fiber#_execute), so the return position — not the body — is
 * the contract; a callback that returns undefined contributes no disposal.
 * `effect` itself is optional because a context that already exposes `on`
 * needs nothing else, and the loop degrades to "the registrar owns its
 * disposal" rather than throwing.
 */
export interface HooksRegistrationContext {
  on(event: string, listener: (...args: readonly unknown[]) => unknown): unknown
  effect?(execute: () => HookDisposer | void): unknown
  /**
   * Cordis's service PUBLISH form (`Context#provide(name, value, check?)`, verbatim
   * `cordis/lib/index.js:792-826`): registers a service owned by the CALLING fiber
   * and returns the disposer that unregisters it.
   *
   * P4-T8 added it for the stop-continuation guard — the one surface this plugin
   * provides for ANOTHER plugin to consume (`omoStopContinuation`; the fork
   * decision and full rationale live in services/stop-continuation-guard.ts).
   * Declared OPTIONAL for the same reason `get` is: a context without it (the unit
   * fakes, a minimal host) means "this build cannot publish", which
   * {@link provideStopContinuationGuard} reports loudly on `console.warn` and then
   * degrades to — it never throws, because a boot failure here would take down
   * fifteen listeners that have nothing to do with the guard.
   * (P6-T6 note: the roster now carries SIXTEEN listeners — the count moved
   * with the ast-grep-sg-provision row; the sentence's point is unchanged.)
   */
  provide?(name: string, value: unknown): unknown
  /**
   * Cordis's optional service lookup (`Context#get(name)`), used by the hooks
   * that must read a DSH service rather than only observe events — the E-mode
   * `todo-continuation-enforcer` reads the `todos` session projection (U-4) and
   * consults the OPTIONAL `goals` service (R-8); the F-mode notification pair
   * reads the same projection (`session-notification`, the H-05 predicates) and
   * the OPTIONAL `jobs` service (`background-notification`, the `onJobDone`
   * push surface). Declared optional on purpose:
   * a context without it, a deployment without the service, and a service
   * without the key all mean "capability absent", which every such hook treats
   * as a skip — never a boot or turn failure (plan §4.2). Declaring it required
   * would make every existing fake in the unit suite illegal for no benefit.
   *
   * ⚠️ `get` is a STRICT read: cordis returns `undefined` for a service whose
   * providing fiber is not ACTIVE yet, which is exactly the state of a service
   * row the loader is still creating CONCURRENTLY with this plugin (verbatim
   * `cordis/lib/index.js:754-771`; the full root cause is recorded in
   * hooks/background-notification.ts's WHY section). A hook that must observe a
   * service rather than sample it once therefore uses {@link inject} below.
   */
  get?(name: string): unknown
  /**
   * Cordis's DEFERRED dependency form (`Context#inject(deps, callback)`,
   * verbatim `cordis/lib/index.js:1592-1605`): "start a callback once the
   * requested dependencies are available". The callback runs as its own child
   * fiber — immediately when every named service is already active, and again
   * (after the old child unloads) when one is replaced — receives the injected
   * context, and may RETURN a disposer, which cordis collects as that child
   * fiber's disposal. That child is itself an effect of the registering fiber
   * (`cordis/lib/index.js:1074-1075`), so everything the callback registers is
   * disposed with this plugin (discipline ①).
   *
   * Declared optional for the same reason as `get`: a structural fake without
   * it must stay legal, and a hook that cannot defer simply keeps its
   * synchronous behaviour. It exists for hooks whose service is created in the
   * SAME loader batch as this plugin (P3-T13: `background-notification`'s
   * `jobs` — see that module's WHY section), and it is deliberately NOT the
   * plugin-level `inject: ['jobs']` form: that would gate every hook in the
   * roster behind one optional service.
   */
  inject?(deps: readonly string[], callback: (injected: HooksInjectedContext) => unknown): unknown
}

/**
 * The context an {@link HooksRegistrationContext.inject} callback receives: a
 * context whose named dependencies are available. Cordis exposes each injected
 * service as a property (the shipped session controller reads `jobsCtx.jobs`,
 * `dsh-api-session-controller/lib/index.js:1017-1018`), so the index signature
 * is `unknown` and every consumer narrows structurally — the same discipline as
 * `HooksRegistrationContext.get`.
 */
export interface HooksInjectedContext {
  readonly [name: string]: unknown
  /** The same strict lookup, available inside the injected context. */
  get?(name: string): unknown
}

/**
 * One hook's registration entry point. Receives the context and the whole
 * manifest row (so an implementation never restates its own id/event), and
 * performs the registration: either through `ctx.on`/`ctx.effect` (preferred —
 * cordis then disposes it with this fiber) or by returning a disposer, which
 * the loop registers with `ctx.effect` for this fiber (registered, never
 * invoked — discipline ①). It may throw; the loop catches per hook.
 *
 * The listener body itself is the implementation's responsibility, including
 * its own try/catch and its fail-open/closed choice (header discipline ②).
 */
export type HookRegistrar = (
  ctx: HooksRegistrationContext,
  entry: HookManifestEntry,
) => HookDisposer | void

/**
 * The implementation registry — the ONE extension point each port task fills.
 * Keys are manifest ids, so a row's implementation and its declared
 * event/scenario stay joined by the manifest (a test asserts every key is a
 * real manifest id).
 *
 * THREE ENTRIES as of P3-T7 — the C-mode pilot plus the E/D executor pair:
 *   'bash-file-read-guard': registerBashFileReadGuard (hooks/bash-file-read-guard.ts),
 *     the C-mode pilot, which wires its listener through `ctx.on` and returns
 *     nothing (the preferred channel — cordis scopes it to this fiber).
 *   'todo-continuation-enforcer': registerTodoContinuationEnforcer
 *     (hooks/todo-continuation-enforcer.ts) — the E-mode steering listener plus
 *     its per-session circuit breaker (fiber-scoped WeakMap).
 *   'empty-task-response-detector': registerEmptyTaskResponseDetector
 *     (hooks/empty-task-response-detector.ts) — the D-mode result rewrite.
 * All three use the same preferred channel and return nothing.
 * P3-T12 added TWO MORE — the F-mode notification pair, and they are the first
 * entries to exercise the RETURNED-DISPOSER channel of discipline ①:
 *   'session-notification': registerSessionNotification
 *     (hooks/session-notification.ts) — registers on its primary manifest event
 *     (`session/event`) AND the auxiliary `agent/status` through `ctx.on`, and
 *     returns a disposer that cancels any armed notification timer.
 *   'background-notification': registerBackgroundNotification
 *     (hooks/background-notification.ts) — registers on its primary manifest
 *     event unconditionally, and additionally subscribes to the `ctx.jobs`
 *     service (`onJobDone`, a service subscription rather than one of the seven
 *     manifest events). Since P3-T13 that subscription is acquired through
 *     `ctx.inject(['jobs'], …)` (the {@link HooksRegistrationContext.inject}
 *     deferred form) rather than a synchronous `ctx.get` sample: the loader
 *     creates this row concurrently with the `jobs` provider row, so the strict
 *     read is usually empty at apply() time — the root cause and its verbatim
 *     citations are in that module's header. It returns a disposer only on the
 *     immediate path; the deferred path hands the subscription's disposer back
 *     through the injected child fiber, which cordis disposes with this fiber.
 * P3-T14 added THREE MORE — the WP-6 批 A D-mode trio — through the same
 * preferred `ctx.on` channel and returning nothing:
 *   'edit-error-recovery': registerEditErrorRecovery
 *     (hooks/edit-error-recovery.ts) — appends the read-the-file reminder to an
 *     `edit` result whose text carries one of DSH's real edit-mistake strings.
 *   'json-error-recovery': registerJsonErrorRecovery
 *     (hooks/json-error-recovery.ts) — appends the malformed-arguments reminder
 *     to a non-blacklisted tool result matching the (upstream 8 + DSH-native)
 *     regex table, self-idempotent through its own marker line.
 *   'tool-output-truncator': registerToolOutputTruncator
 *     (hooks/tool-output-truncator.ts) — replaces a whitelisted tool's oversized
 *     result with the min(remaining × 0.5, tool threshold) truncation; its
 *     remaining-token input is the `contextPressure` session projection, looked
 *     up per event (the module header's 前置③).
 * P3-T15 added THREE MORE — the 批 B injection/reminder trio, all through the
 * same preferred `ctx.on` channel and all returning nothing. Two of them own MORE
 * than their primary manifest event (index.ts discipline ④ — a multi-surface row
 * registers its full set from the implementation, and the boot marker keeps
 * printing the PRIMARY event):
 *   'directory-readme-injector': registerDirectoryReadmeInjector
 *     (hooks/directory-readme-injector.ts) — appends the directory-chain READMEs
 *     to a `read` result; ALSO registers `session/event` (a successful
 *     `compaction/end` re-arms the per-session directory cache, upstream's
 *     `session.compacted`) and `session/disposed` (upstream's `session.deleted`).
 *   'agent-usage-reminder': registerAgentUsageReminder
 *     (hooks/agent-usage-reminder.ts) — appends the delegation reminder to a
 *     search/fetch result at most MAX_REMINDERS times; ALSO registers
 *     `session/disposed` (upstream's `session.deleted` reset). Its orchestrator
 *     gate reads the `tools` registry per event through `ctx.get`.
 *   'task-resume-info': RETIRED at T8-B1 — the row left HOOK_MANIFEST, the file
 *     left src/hooks/, its unit suite and its e2e scenario left in the SAME commit
 *     (see the retirement note at the import site). Its waterfall slot is simply
 *     gone; nothing re-homed its surface.
 * P3-T16 added the LAST TWO — the 批 C B+D pair. Both are the first rows whose
 * PRIMARY surface is `tools/pre-execute` (mode B), and both additionally own
 * their D half on `tools/post-execute` (index discipline ④):
 *   'webfetch-redirect-guard': registerWebfetchRedirectGuard
 *     (hooks/webfetch-redirect-guard.ts) — the B-mode pilot: pre-resolves a
 *     `web_fetch` URL's redirect chain and DENIES with the final URL in the
 *     reason (DSH has no argument-rewrite seam); the D half normalizes a
 *     redirect-block error result. Its pre/post pairing is a WeakMap keyed by
 *     the live execution object.
 *   'prometheus-md-only': registerPrometheusMdOnly (hooks/prometheus-md-only.ts)
 *     — denies a non-`.omo/*.md` `write`/`edit` from the prometheus child
 *     (identity via T6 `readChildIdentity`: effective preset `omo-prometheus` from
 *     the roster-derived set first, the child's own durable `subagent/descriptor`
 *     persona as the LEGACY fallback only — Q-4 measured that an rc.2 child's
 *     descriptor carries no persona) and
 *     appends the workflow reminder to an allowed `.omo/plans/*.md` write's
 *     result; ALSO registers `session/disposed` to reset its identity cache.
 *
 * COMPOSITION-ORDER SEMANTICS — THE WATERFALL IS ORDER-SENSITIVE, AND THE
 * EXAMINED PAIRS ARE REGISTERED ONE BY ONE (P3-T15 review MINOR-3 + the ROUND-2
 * finding; arbitrated: REGISTER, do not chain-merge). Every row above registers
 * on `tools/post-execute` through `ctx.on` (except `todo-continuation-enforcer`,
 * row 2, which registers on `agent/turn-stopping`, and the two notification rows,
 * which never touch this waterfall), so those listeners run in ROSTER ORDER (the
 * order of the keys below / of HOOK_MANIFEST), and cordis' waterfall ends the
 * chain at the first listener that returns WITHOUT calling `next()`
 * (cordis/lib/index.js:317-325: callbacks are shifted in registration order; the
 * decision replaces the result, so the remaining listeners never see it).
 *
 * Every ordered pair whose two members' TOOL GATES can both admit ONE call has
 * been examined one by one, and the verdicts are registered below — so "no other
 * pair matters" is a CHECKED statement rather than an inference from this note's
 * length (the P3-T16 review asked for exactly that). Of those pairs exactly ONE
 * carries a composed effect; the rest are named with the reason they cannot.
 * Pairs with DISJOINT tool gates are vacuums by construction and are not
 * enumerated (e.g. 'bash-file-read-guard' sees only `bash`, which every other row
 * excludes; 'directory-readme-injector' sees only `read`; the two notification
 * rows never touch this waterfall). The post-execute order is rows 1, 3, 6, 7, 8,
 * 9, 10, 11, 12, 13.
 *   [COMPOSED] 'tool-output-truncator' (row 8) → 'agent-usage-reminder' (row 10).
 *     TRUNCATABLE_TOOLS = {grep, glob, web_fetch} is a SUBSET of the reminder's
 *     TARGET_TOOLS = {grep, glob, web_fetch, web_search}, and the truncator returns
 *     its accept decision without `next()` when a result is over the adaptive
 *     limit. A truncated grep/glob/web_fetch result is consequently short-circuited
 *     out of the reminder listener entirely: the reminder is NOT appended AND
 *     `reminderCount` is NOT incremented for it (upstream registered the two hooks
 *     as independent appends, so the count can outlive one more result than
 *     upstream's MAX_REMINDERS would allow). The direction is BENIGN — truncation
 *     is the more urgent rewrite — and `web_search` is reminder-only, so it is
 *     unaffected. ACCEPTED as known composition semantics; the registered order is
 *     pinned implicitly by this key order and explicitly by the registration unit
 *     suite, and no chain-merge (truncator → `next()` → re-bound downstream) is
 *     introduced.
 *   [RETIRED PAIR] 'empty-task-response-detector' (row 3) → 'task-resume-info'.
 *     This pair WAS a vacuum and no longer exists as a pair: 'task-resume-info'
 *     was RETIRED at T8-B1 (Q-7 §d — on rc.2 the guidance it appended is both
 *     duplicated by the native notice/tool description and spelled with an argument
 *     rc.2 does not accept), so the detector's short-circuit has no later
 *     `continuable`-tip competitor in the chain any more. The pair's registration
 *     order stays here as the audit trail of WHY the vacuum held, not as a live
 *     exemption: the detector's row stays where it is, and the T8-B1 ACTIVATION ARM
 *     in its file (rc.2 launch receipts are never rewritten) is the face that
 *     retired tip used to speak on.
 *   [PREEMPTION, ACCEPTED — NARROW AND BENIGN] 'empty-task-response-detector'
 *     (row 3) → 'agent-usage-reminder' (row 10). Registered because the two rows
 *     are the chain's two earliest short-circuiting listeners and the review asked
 *     for this pair by name. The ROUND-2 review corrected the first wording of
 *     this entry: the pair is NOT a tool-gate vacuum. The detector's tool gate is
 *     the DELEGATION tool-name set (empty-task-response-detector.ts
 *     {@link ROSTER_DELEGATION_TOOL_NAMES} + the two base `subagent` names), and
 *     the reminder's Gate 2 matches THAT SAME twelve-name set
 *     (agent-usage-reminder.ts:460-464 against {@link DELEGATION_TOOL_NAMES}) to
 *     latch `agentUsed`. So a delegation call whose rendered result is EMPTY takes the
 *     detector's accept decision without `next()`, the reminder never sees it, and
 *     its `agentUsed` latch is WITHHELD for that session — after which the reminder
 *     can still fire on up to MAX_REMINDERS later search/fetch results. The
 *     preemption is narrow (only an empty delegation render) and benign (the
 *     withheld latch only moves pure advice; no result is lost and no test
 *     expectation changes — the reminder's own append is content-preserving when
 *     it DOES fire). ACCEPTED as known composition semantics; no chain-merge is
 *     introduced.
 *   [VACUUM] 'tool-output-truncator' (row 8) → 'webfetch-redirect-guard' D half
 *     (row 12). `web_fetch` IS in TRUNCATABLE_TOOLS, so an over-limit web_fetch
 *     result WOULD preempt the guard's normalization — but the guard's D half
 *     only acts on an ERROR result whose text matches a redirect-block pattern,
 *     i.e. a short structured message, which the truncator leaves untouched
 *     (`truncated === false` → it calls `next()`). Bounded and registered.
 *   [PREEMPTION, ACCEPTED] 'agent-usage-reminder' (row 10) → 'webfetch-redirect-guard'
 *     D half (row 12). `web_fetch` IS a reminder TARGET_TOOL, and the reminder
 *     appends to EVERY target-tool result (it does not gate on `isError`) while
 *     the session is orchestrator-capable, has not delegated and is under
 *     MAX_REMINDERS. So while those three conditions hold, a `web_fetch` ERROR
 *     result takes the reminder's accept decision and the guard's D half never
 *     sees it (the reminder's append is content-preserving, so the native error
 *     text survives; only the NORMALIZATION is lost). Consequence, recorded
 *     rather than hidden: on the shipped composition the guard's D half is
 *     reachable once the reminder has stopped firing (cap reached / a delegation
 *     happened / a non-delegating agent), and the B half — the half that matters,
 *     and the one the e2e drives — is on a DIFFERENT waterfall (`tools/pre-execute`)
 *     and is not affected at all. ACCEPTED as known composition semantics; no
 *     chain-merge is introduced.
 *   [PREEMPTION, ACCEPTED — a T14-ERA PAIR, registered here for completeness]
 *     'edit-error-recovery' (row 6) → 'json-error-recovery' (row 7): both rows can
 *     admit an `edit` result (row 7's blacklist excludes `web_fetch`/`web_search`/
 *     `read`/`read_image`/`glob`/`grep`/`bash`/`pwsh`/`todo_write`/the twelve
 *     delegation names, but NOT `edit` or `write`), and row 6 runs first. An edit
 *     result that matched BOTH tables would therefore be rewritten by row 6 alone.
 *     The two tables are worded for different mistakes (edit-string vs JSON parse),
 *     so a simultaneous match needs a contrived text; the direction is benign
 *     (both append a reminder) and neither replaces the other's diagnostic.
 *     ACCEPTED as known composition semantics; no chain-merge.
 *   [VACUUM] 'empty-task-response-detector' (row 3) → 'json-error-recovery'
 *     (row 7): the two TOOL gates are DISJOINT outright — row 7's blacklist
 *     spreads `DELEGATION_TOOL_NAMES` (json-error-recovery.ts:148/:198), which is
 *     exactly the twelve names row 3 inspects, the two base `subagent`/`subagent_fork`
 *     tools included (empty-task-response-detector.ts:132/:135-138), so it excludes
 *     all of them. The vacuum is therefore by tool gate, not by the content gates
 *     (row 3 requiring an empty render vs row 7 returning early on one).
 *   [PREEMPTION, ACCEPTED] 'prometheus-md-only' D half (row 13) is downstream of
 *     BOTH earlier D-mode rewriters for an `edit` result whose text matches their
 *     tables: 'edit-error-recovery' (row 6, `edit`-only) and 'json-error-recovery'
 *     (row 7, which excludes `web_fetch`/`web_search`/`read`/… but NOT `edit` or
 *     `write`). A `write` result can only be preempted by row 7. Direction is
 *     benign (both appends preserve the reminder-worthy text and keep the result
 *     an isError where it was one), and the reminder is re-deliverable on the next
 *     plan write. ACCEPTED; no chain-merge.
 *   [VACUUM] within `tools/pre-execute` there is no pair at all: only these two
 *     rows register there, and their tool gates (`web_fetch` vs
 *     `write`/`edit`) are disjoint.
 *
 * P3-T17 added the LAST entry — H-32 `ulw-execute`, the roster's only A-mode
 * (pre-step) row and its first with an **injected** effect rather than a
 * decision/append:
 *   'ulw-execute': registerUlwExecute (hooks/ulw-execute.ts) — ONE `agent/pre-step`
 *     waterfall listener that detects "the conductor explicitly delegated atlas
 *     WITH work-plan intent" (identity via T6 `readChildIdentity` — effective preset
 *     `omo-atlas` ⇒ new-shape verdict; preset absent/foreign ⇒ the child's own
 *     `descriptor.persona` `omo-atlas` anchor as the LEGACY fallback, the H-26
 *     legacy leg; per Q-4 an rc.2 child's descriptor carries no persona at all), intent = the child's task
 *     text hitting WORK_INTENT_MARKERS) and, on first activation, `agent.inject()`s
 *     the plan-discovery/work-context document plus registers a `ctx.jobs`
 *     work-session job and writes the notepad scaffold. Its `jobs` acquisition is
 *     the SECOND `ctx.inject(['jobs'], …)` user in this roster (the P3-T13
 *     'background-notification' precedent); when the service never appears the
 *     hook logs one NOTE line and degrades to the scaffold alone
 *     (loud-but-non-fatal).
 *     COMPOSITION NOTE: this is the roster's ONLY listener on `agent/pre-step`,
 *     and it is NOT in the `tools/*` waterflows at all — so it has no ordered
 *     pair with any other row. The other pre-step listener in the deployment is
 *     `omo-agents`' hard-blocks injection, which the two plugins do not share
 *     (plan §4.1: no cross-plugin imports, and this listener never inspects the
 *     other's messages — it only reads `payload.messages` for the task text and
 *     always `return next()`). FILTER NOTE: it short-circuits on "no descriptor"
 *     (a non-delegated session), so on the conductor's own pre-steps it does one
 *     in-memory `ownEvents()` scan and delegates — the same read H-26 performs.
 *
 * P4-T12 added the FIRST Phase 4 entry — H-33 `keyword-detector`, the roster's
 * SECOND A-mode (pre-step) row:
 *   'keyword-detector': registerKeywordDetector (hooks/keyword-detector.ts) — ONE
 *     `agent/pre-step` waterfall listener that reads this turn's user text,
 *     passes it through the six input gates (synthetic/internal, system
 *     directive, slash lead, foreign agent, planner seat, background session),
 *     shell-strips code, matches ultrawork / ulw / hyperplan / hpp / the strict
 *     `hyperplan ulw` combo, applies both idempotency guards, and then
 *     `agent.inject()`s the mode instruction bodies read from the P4-T4 vendored
 *     `skills/{ultrawork,hyperplan}/SKILL.md`. Its two pre-step siblings order
 *     as: `ulw-execute` (row 14) then `keyword-detector` (row 15) — there is NO
 *     collision and no intended interaction between them:
 *       * `ulw-execute` injects the PLAN CONTEXT (it only fires for a delegated
 *         `omo-atlas` child whose task text hits work-intent markers, and it
 *         short-circuits on "no descriptor");
 *       * `keyword-detector` injects the MODE DIRECTIVE (it only fires for a
 *         user-authored keyword in the turn's own text).
 *     A delegated `omo-atlas` child whose task text carries "ultrawork" is the
 *     one shape where both can fire in the same step; their injections are
 *     disjoint documents (plan context vs mode directive) and both are
 *     `agent.inject()` appends, so the row order affects only which lands first
 *     in the queue. ACCEPTED as benign; no merge, no preemption.
 *     DEGRADED-CAPABILITY NOTE (unique to this row): the instruction bodies are
 *     read from disk ONCE at apply time; if the vendored SKILL.md files are
 *     absent the hook logs one named NOTE per missing file and injects NOTHING
 *     for the rest of the process lifetime — it never substitutes hand-written
 *     instruction text (hooks/keyword-detector.ts header; keyword-detector/
 *     messages.ts).
 *
 * P6-T6 added the SIXTEENTH entry — `ast-grep-sg-provision` (S-16, fork-G (G-A)
 * ruling, FORKS.md §2.7), the roster's FIRST `session/created` row and its
 * second F-mode observer:
 *   'ast-grep-sg-provision': registerAstGrepSgProvision
 *     (hooks/ast-grep-sg-provision.ts) — ONE `session/created` listener through
 *     `ctx.on` (the preferred channel, returns nothing) that guarantees the `sg`
 *     binary the vendored ast-grep skill teaches: once-per-process memory,
 *     resolver short-circuit (`OMO_AST_GREP_SG_PATH` env → runtimeDir → PATH —
 *     the env override is ALSO the hermetic e2e/CI control, FORKS.md §5.1), and
 *     an async sha256-verified provision from the pinned 0.43.0 release through
 *     the NON-hook provisioning module `src/ast-grep/` (the R2-7②③ static-gate
 *     home: c13 reconciles listeners, new record c29 reconciles this module).
 *     Failures log the LOUD named marker
 *     `[omo-hooks] ast-grep-sg-provision PROVISION FAILED (<code>)` plus the
 *     structured guidance line and never break the session or the boot
 *     (upstream's best-effort semantics, hook.ts:33-41). COMPOSITION NOTE: the
 *     roster's ONLY `session/created` listener — it never touches the `tools/*`
 *     waterfalls, never injects, denies or rewrites, so it has no ordered pair
 *     with any row on the six other surfaces.
 */
export const HOOK_REGISTRARS: Record<string, HookRegistrar> = {
  'bash-file-read-guard': registerBashFileReadGuard,
  'todo-continuation-enforcer': registerTodoContinuationEnforcer,
  'empty-task-response-detector': registerEmptyTaskResponseDetector,
  'session-notification': registerSessionNotification,
  'background-notification': registerBackgroundNotification,
  'edit-error-recovery': registerEditErrorRecovery,
  'json-error-recovery': registerJsonErrorRecovery,
  'tool-output-truncator': registerToolOutputTruncator,
  'directory-readme-injector': registerDirectoryReadmeInjector,
  'agent-usage-reminder': registerAgentUsageReminder,
  'webfetch-redirect-guard': registerWebfetchRedirectGuard,
  'prometheus-md-only': registerPrometheusMdOnly,
  'ulw-execute': registerUlwExecute,
  'keyword-detector': registerKeywordDetector,
  'ast-grep-sg-provision': registerAstGrepSgProvision,
}

/**
 * The registration loop, exported so its loud-but-non-fatal behaviour is
 * unit-testable with fake registries while `apply()` keeps the one-argument
 * cordis entry-point signature (a test-only second parameter on apply would be
 * a production seam for no production caller).
 *
 * Contract, in order:
 *   1. `validateManifest(entries)` — a broken roster logs the ONE
 *      `manifest validation FAILED` line and returns; NO summary line, NO
 *      registrations (loud-but-non-fatal: dsh keeps booting, the probe fails on
 *      the missing `[omo-hooks] loaded` marker).
 *   2. the summary marker (counts derived from the roster).
 *   3. one iteration per roster row, in roster order: skip rows with no
 *      registrar (not ported yet), otherwise run its registrar inside its OWN
 *      try/catch and log exactly one `registered` or `FAILED` line. A throw
 *      never stops the loop, so "one hook bad" can never mean "the rest never
 *      registered".
 *   4. a registrar that wired its listener through `ctx.on` has nothing left to
 *      hand over (cordis scopes `on` to the registering fiber itself). Only a
 *      registrar that RETURNED a raw disposer reaches `ctx.effect`, which
 *      registers that disposer for the fiber; it is not called here
 *      (discipline ①).
 */
export function runHookRegistrations(
  ctx: HooksRegistrationContext,
  entries: readonly HookManifestEntry[],
  registrars: Readonly<Record<string, HookRegistrar>>,
  log: (line: string) => void,
): void {
  try {
    validateManifest(entries)
  } catch (err) {
    log(formatManifestValidationFailedLine(err))
    return
  }
  log(formatLoadedSummaryLine(entries))
  for (const entry of entries) {
    const register = registrars[entry.id]
    if (register === undefined) continue
    try {
      const disposer = register(ctx, entry)
      // Register, never invoke: cordis runs this execute callback right now and
      // collects what it RETURNS as the fiber's disposal (Fiber#_execute), so
      // the arrow must return `disposer`. Calling it inline would dispose the
      // listener at registration time; returning undefined (a braced body that
      // calls it) would leave the fiber nothing to dispose at all.
      if (typeof disposer === 'function' && typeof ctx.effect === 'function') {
        ctx.effect(() => disposer)
      }
      log(formatHookRegisteredLine(entry.id, entry.event))
    } catch (err) {
      log(formatHookFailedLine(entry.id, err))
    }
  }
}

/**
 * The plugin entry point: wire the real manifest and the real registry into the
 * loop above. Everything observable from boot is produced by
 * runHookRegistrations (unit-tested), so this function stays a one-line
 * assembly and the markers cannot drift from their tests.
 */
/** T4-B1b: the STASHED shape consumed from `omoRuntimeShape` (no branching —
 * T8/T10 own dispatch; tests read this face). */
export let consumedRuntimeShape: { shape: string; source: string } | undefined

export function apply(ctx: HooksRegistrationContext): void {
  // T8-B1 (双形裁定): hand the STASH to the one consumer that dispatches on it.
  // `background-notification` splits its notify face by shape (child-preset = bash
  // jobs only, the `subagent` branch retired because rc.2 delivers the parent its
  // own name-ified notice); the READER is a closure over the live `consumedRuntimeShape`
  // binding, so a probe that settles after apply still reaches it, and the hook
  // module stays free of a value cycle back into this file. An UNSETTLED stash reads
  // `undefined`, which that gate documents as "legacy behaviour" — fail towards
  // telling the user, never towards silence.
  setRuntimeShapeReader(() => consumedRuntimeShape)
  // T4-B1b (plan §4.3 R2-H-4, q15): consume `omoRuntimeShape` — STASH +
  // ONE marker line only, NO shape-branching behaviour (dispatch belongs to
  // T8/T10). q15 measured: `inject` carries NO activation gate for custom
  // services — with the provider absent the callback still fires and reads
  // undefined — so absence must be LOUD (degraded marker), never silent.
  // THREE layers, each with its own named line (tester D-2/D-3):
  //   ① terminal value (shape ∈ {legacy,child-preset} AND source ∈
  //      {explicit,probe}) → the success marker + the stash;
  //   ② a NON-terminal token ('pending'/'failed' — the producer publishes a
  //      MUTABLE holder whose first value is exactly {shape:'pending',
  //      source:'pending'}, runtime-shape.ts) or an absent service → the
  //      degraded line; NOTHING is stashed, so no proof can ever read
  //      `runtime shape=pending` as a settled verdict;
  //   ③ the inject FACE itself absent → a named NOTE (console.warn, the
  //      P2-T16 provide-face precedent in this very file at
  //      provideStopContinuationGuard), naming the explicit channel the
  //      operator has instead — never a silent shape-inert pass.
  try {
    if (typeof ctx.inject === 'function') {
      void ctx.inject(['omoRuntimeShape'], (injected) => {
        const value = injected.omoRuntimeShape as { shape?: unknown; source?: unknown } | undefined
        const shape = value !== null && typeof value === 'object' ? value.shape : undefined
        const source = value !== null && typeof value === 'object' ? value.source : undefined
        if ((shape === 'legacy' || shape === 'child-preset')
          && (source === 'explicit' || source === 'probe')) {
          consumedRuntimeShape = { shape, source }
          console.log(`[omo-hooks] runtime shape=${shape} (source=${source})`)
        } else {
          console.log('[omo-hooks] runtime shape degraded: omoRuntimeShape unresolved '
            + `(shape=${String(shape)} source=${String(source)}) — nothing consumed; `
            + 'set OMO_RUNTIME_SHAPE=legacy|child-preset or await the settled probe')
        }
      })
    } else {
      console.warn('[omo-hooks] omoRuntimeShape NOTE: this host exposes no ctx.inject; '
        + 'the runtime shape is NOT consumed by omo-hooks and no probe runs here — '
        + 'state it explicitly with OMO_RUNTIME_SHAPE=legacy|child-preset (plan §4.3)')
    }
  } catch (err) {
    console.log(`[omo-hooks] runtime shape degraded: ${err instanceof Error ? err.message : String(err)}`)
  }
  // P4-T8: the guard is published BEFORE the registration loop, so a registrar
  // (H-03 reads it) — and the omo-commands plugin, whenever it mounts — can already
  // resolve it while listeners are being wired.
  provideStopContinuationGuard(ctx)
  runHookRegistrations(ctx, HOOK_MANIFEST, HOOK_REGISTRARS, (line) => {
    console.log(line)
  })
}

/**
 * P4-T8 — publish the `omoStopContinuation` service plus its `session/disposed`
 * cleanup listener as one fiber-owned unit.
 *
 * **WHY THERE IS NO MANIFEST ROW FOR THIS** (the P4-T8 fork): a manifest row is
 * "one listener owns one event", and this unit has neither a primary event (its only
 * listener is the `session/disposed` cleanup; its real consumer is ANOTHER plugin's
 * command) nor an honest `status` to write — 'ported' would need a docs/plans flip I
 * cannot make, and 'pending' would have the roster contradicting shipped code. It
 * therefore lives at `src/services/stop-continuation-guard.ts`, outside the `src/hooks/`
 * scan that c13 reconciles. The full argument is in that file's module header §1; this
 * is only the pointer (the omo-commands manifest row points here the same way).
 *
 * WHY `console.warn` AND NOT A BOOT MARKER: apply()'s boot line array is pinned
 * verbatim by tests/omo-hooks/registration.test.ts (a file outside this task's
 * scope), so a new `console.log` line here would fail that suite. The degraded path
 * warns — and it is genuinely a warning: a host without `provide` cannot offer the
 * guard at all, which silently disables `/stop-continuation`'s primary effect.
 * Everything else is observable through the service itself
 * (`ctx.get('omoStopContinuation')`) and the guard's own `console.warn` lines.
 */
function provideStopContinuationGuard(ctx: HooksRegistrationContext): void {
  const log = (line: string): void => {
    console.warn(line)
  }
  if (typeof ctx.provide !== 'function') {
    log(`[omo-hooks] ${STOP_CONTINUATION_GUARD_ID} NOTE: this host exposes no ctx.provide; the ${STOP_CONTINUATION_SERVICE} service is NOT published and /stop-continuation will report the guard as unavailable`)
    return
  }
  const guard = createStopContinuationGuard({
    // LAZY, never cached: the jobs service is read at the moment a stop happens, so
    // a service that mounts after this fiber — or a profile that never mounts one —
    // is handled correctly in both directions. The H-11 deferred-get precedent.
    readJobs: () => readJobsService(ctx),
    // P5-T9 · the team branch's three seams, SAME lazy discipline (and the same
    // reason): omo-team publishes `omoTeamMemberQuery` on ITS own fiber, which
    // may mount after this one — a handle frozen at apply() would either miss it
    // forever or pretend a never-mounted profile has it. Cross-package honesty:
    // the service NAME is the only thing this file knows about omo-team (the
    // consumer-side spelling of the R-5 pair; the provider lives at
    // omo-team/src/team/team-stop-continuation.ts and the two names' equality
    // is pinned by tests/omo-hooks/stop-continuation-team.test.ts).
    readTeamQuery: () => readTeamQueryService(ctx),
    readSubagents: () => readSubagentsService(ctx),
    readAgents: () => readAgentsService(ctx),
    log,
  })
  // REVERSIBILITY: both registrations are fiber-owned by construction, so nothing
  // is collected by hand. Measured: `ctx.provide` stores the impl on the CALLING
  // fiber and returns its disposer (cordis/lib/index.js:792-826), and `ctx.on` ends
  // in `this.register(label, hooks, listener, options)` (cordis :371-380), which
  // registers on the same fiber. Stopping the fiber unpublishes the service AND
  // unhooks the listener; because `stoppedSessions` lives in this fiber's closure,
  // the stop state dies with it too.
  ctx.provide(STOP_CONTINUATION_SERVICE, guard)
  ctx.on(STOP_CONTINUATION_GUARD_DISPOSED_EVENT, (session) => {
    handleSessionDisposed(guard, session, log)
  })
}

/**
 * 解析 jobs 服务（可选能力）。返回 `undefined` = 未挂载/未激活，而不是错误：级联取消
 * 是「有就做」，没有就如实报零（guard 的 `stop()` 会把这件事写进返回值与日志）。
 */
function readJobsService(ctx: HooksRegistrationContext): StopContinuationJobsLike | undefined {
  const jobs = ctx.get?.('jobs')
  if (typeof jobs !== 'object' || jobs === null) return undefined
  const candidate = jobs as Partial<StopContinuationJobsLike>
  if (typeof candidate.list !== 'function' || typeof candidate.kill !== 'function') return undefined
  return candidate as StopContinuationJobsLike
}

/**
 * P5-T9 · 解析 omo-team 的只读成员查询服务（可选能力，`readJobsService` 的
 * 同族镜像）：形状校验只点到 guard 消费为止（`liveMembersOfLead` 一枚方法）。
 * `undefined` = omo-team 未挂载/服务未发布 = guard 的 team 分支打自己的降级
 * NOTE，而不是错误——「有队就停」，没队/没面就如实报零（同一份契约的两半）。
 */
function readTeamQueryService(ctx: HooksRegistrationContext): StopContinuationTeamQueryLike | undefined {
  const query = ctx.get?.(OMO_TEAM_MEMBER_QUERY_SERVICE)
  if (typeof query !== 'object' || query === null) return undefined
  const candidate = query as Partial<StopContinuationTeamQueryLike>
  if (typeof candidate.liveMembersOfLead !== 'function') return undefined
  return candidate as StopContinuationTeamQueryLike
}

/**
 * P5-T9 · 解析原生 `subagents` 服务的 continuable 臂（guard 只消费这两枚；
 * 形状校验同样只点到消费为止）。宿主核心服务，`ctx.get` 按名解析——与
 * `jobs` 同一扇门，不声明 inject（guard 的读取发生在 stop() 时刻，全部服务
 * 早已就位；apply 期抢依赖反而会把本纤 parked）。
 *
 * **T10-B2-③ 准入双形（改造点，tasks :356 点名）**：旧判据 `interrupt &&
 * drainContinuableChildren` 在 0.2.2-rc.2 上**整面拒入**——rc.2 的 face 没有
 * `drainContinuableChildren`（types/index.d.ts:224 是 `drainDescendants`），
 * 于是 guard 的 team 分支只看见降级 NOTE，级联在真 rc.2 上静默失效。新准入
 * 面按 shape 分派：**`interrupt` 必备**（两形同在），drain 半边只要**任一臂**
 * 在场即可准入——
 *   * `drainContinuableChildren` 在场 = legacy（0.2.0）准入面；
 *   * `drainDescendants` 在场 = child-preset（rc.2）准入面（句柄账经
 *     `omoTeamMemberQuery.retainedActivationHandles` 同扇门取，guard 现场核）。
 * 两臂都不在场 = 这面 face 连一条收摊路都没有，维持原样 `undefined`（降级
 * NOTE，不猜）。**臂的最终选择在 guard 里**（run 的 durable `activationName`
 * 判据，stop-continuation-guard.ts T10-B2-③）；这里只保证「有臂就准入」。
 *
 * EXPORTED for the T10-B2 admission pin（`readJobsService` 的同类先例，
 * tests/omo-hooks/background-notification.test.ts:181）；生产调用方只有
 * `provideStopContinuationGuard` 一处。
 */
export function readSubagentsService(ctx: HooksRegistrationContext): StopContinuationSubagentsLike | undefined {
  const subagents = ctx.get?.('subagents')
  if (typeof subagents !== 'object' || subagents === null) return undefined
  const candidate = subagents as Partial<StopContinuationSubagentsLike>
  if (typeof candidate.interrupt !== 'function') return undefined
  const legacyArm = typeof candidate.drainContinuableChildren === 'function'
  const activationArm = typeof candidate.drainDescendants === 'function'
  if (!legacyArm && !activationArm) return undefined
  return candidate as StopContinuationSubagentsLike
}

/** P5-T9 · 解析活体 `agents` 注册表（guard 只在 stop() 时刻 `get` 一下 lead）。 */
function readAgentsService(ctx: HooksRegistrationContext): StopContinuationAgentsLike | undefined {
  const agents = ctx.get?.('agents')
  if (typeof agents !== 'object' || agents === null) return undefined
  const candidate = agents as Partial<StopContinuationAgentsLike>
  if (typeof candidate.get !== 'function') return undefined
  return candidate as StopContinuationAgentsLike
}
