// webfetch-pinned-provider-mount.ts — P7-T5 第二段: mounting the pinned fetch
// provider into `ctx.web`, and saying out loud what a mount does and does not change.
//
// WHY HERE, AND WHY THERE IS NO MANIFEST ROW (the P4-T8 precedent, followed exactly)
// ─────────────────────────────────────────────────────────────────────────────────
// A manifest row is "one listener owns one event". A fetch provider is neither a
// listener nor an event, so it has no honest row and no `status`; it lives at
// `src/services/` where c12/c13 (`src/hooks/**`) cannot see it, and this file plus
// its unit legs are its only cover — the same argument
// `src/services/stop-continuation-guard.ts` §1 makes, and the reason it is called
// from `apply()` BEFORE the registration loop. It also emits NO `console.log` boot
// line for the same reason that file does not: `tests/omo-hooks/registration.test.ts`
// pins apply()'s boot-line array verbatim. Success is observable through the return
// value and through `ctx.web.listProviders()`; only a DEGRADED mount warns.
//
// WHAT A MOUNT CHANGES — AND WHAT IT STILL DOES NOT
// ─────────────────────────────────────────────────
// dsh-web selects a provider by the `fetchProvider` CONFIG, read per operation
// (`dsh-web/lib/index.js:243-249`: `config.fetchProvider.get() ?? DSH_WEB_FETCH_PROVIDER`,
// rules `:276-291`). Two halves are therefore needed and this mount is only one:
//   * the COMPOSITION names the id — since P7-T5 (RULING=B′) the root `cordis.yml`
//     carries the single id-targeted `web` override pinning
//     `fetchProvider: pinned-http`, which is what makes plan §5.4's「默认关闭
//     rebinding」true by default (dsh-base itself still ships `http`,
//     `@deepseek-ai/dsh-base/cordis.patch.yml:484-487`);
//   * this file makes that id RESOLVE, i.e. registers a provider under it.
// Remove either half and the failure is loud, never silent: with the id pinned and no
// provider registered, every `web_fetch` throws `WEB_PROVIDER_CONFIGURED_MISSING`
// (`:281`) — it does NOT fall back to native `http`; with a provider registered and no
// override, the selection is the native one and {@link resolveFetchProviderSelection}
// is the mirror that keeps that fact pinned rather than assumed.
// The override row and the base row it targets are VERSION-SENSITIVE: a dsh bump must
// re-run `.omo/evidence/p7t5/b2/probes/run-probes.sh`, and c11 + doctor-lite checks
// 2/2b + the concerto probe's derived expectation go red BY NAME on a missing,
// reverted, duplicated or inserted web row (leg ⑳ of the provider suite).
//
// Fail-OPEN, always: a host without the `web` service, a service without the
// register method, or a registration that throws (e.g. `WEB_DUPLICATE_PROVIDER`)
// degrades to a named `registered: false` outcome plus one `console.warn`. The
// alternative — throwing from `apply()` — would take down sixteen listeners that
// have nothing to do with web fetch.
import {
  createPinnedFetchProvider,
  type PinnedFetchProviderOptions,
  type PinnedWebErrorConstructor,
  type PinnedWebFetchProvider,
} from './webfetch-pinned-http-provider.ts'
import { PINNED_FETCH_PROVIDER_ID } from './webfetch-pinned-fetch.ts'

/** The service name the provider registry lives under (`ctx.web`, dsh-web's own name). */
export const WEB_SERVICE_NAME = 'web'

/** The one method this mount consumes from `ctx.web`. */
export interface WebProviderRegistryLike {
  registerFetchProvider(provider: unknown): (() => void) | void
}

/** The slice of the cordis context this mount reads. */
export interface PinnedProviderMountContextLike {
  get?(name: string): unknown
  effect?(execute: () => (() => void) | void): unknown
}

export type PinnedProviderMountOutcome =
  | { readonly registered: true; readonly id: string; readonly provider: PinnedWebFetchProvider }
  | { readonly registered: false; readonly id: string; readonly reason: string }

/**
 * Resolve `ctx.web` to the registry face. Every absence shape — no service, a
 * non-object, a service without `registerFetchProvider` — answers `undefined`,
 * which is "capability absent", never an error (plan §4.2, and the same reading
 * `readJobsService` / `readSubagentsService` apply).
 */
export function readWebProviderRegistry(ctx: PinnedProviderMountContextLike): WebProviderRegistryLike | undefined {
  const web = ctx.get?.(WEB_SERVICE_NAME)
  if (typeof web !== 'object' || web === null) return undefined
  const candidate = web as Partial<WebProviderRegistryLike>
  if (typeof candidate.registerFetchProvider !== 'function') return undefined
  return candidate as WebProviderRegistryLike
}

/** One provider as the selection rules see it. */
export interface SelectionProviderLike {
  readonly id: string
  available(): boolean
}

/**
 * The outcome of dsh-web's selection rules, named after the `WebError` code each arm
 * produces (mirrored from `dsh-web/lib/index.js:280-291`, and from the rule list in
 * its declaration `lib/types/index.d.ts:37-43`).
 */
export type FetchProviderSelection =
  | { readonly kind: 'selected'; readonly id: string }
  | { readonly kind: 'configured-missing'; readonly id: string }
  | { readonly kind: 'configured-unavailable'; readonly id: string }
  | { readonly kind: 'none-usable' }
  | { readonly kind: 'ambiguous'; readonly ids: readonly string[] }

/**
 * The selection rules themselves: a configured id wins if registered and available;
 * no configured id auto-selects ONLY when exactly one provider is usable, otherwise
 * `WEB_PROVIDER_UNAVAILABLE` / `WEB_PROVIDER_AMBIGUOUS`. Availability does not filter
 * a configured id's lookup — it changes the error, not the winner.
 */
export function resolveFetchProviderSelection(input: {
  readonly configuredId?: string
  readonly providers: readonly SelectionProviderLike[]
}): FetchProviderSelection {
  if (input.configuredId !== undefined) {
    const provider = input.providers.find((entry) => entry.id === input.configuredId)
    if (provider === undefined) return { kind: 'configured-missing', id: input.configuredId }
    if (!provider.available()) return { kind: 'configured-unavailable', id: input.configuredId }
    return { kind: 'selected', id: provider.id }
  }
  const usable = input.providers.filter((entry) => entry.available()).map((entry) => entry.id)
  if (usable.length === 0) return { kind: 'none-usable' }
  if (usable.length > 1) return { kind: 'ambiguous', ids: usable }
  return { kind: 'selected', id: usable[0]! }
}

/**
 * Register the pinned provider. `providerOptions.limits/seams/env` pass through to
 * the provider (tests use them; production uses the defaults, which are rc.2's own).
 * The disposer is handed to `ctx.effect` when the host offers it, so the registration
 * is fiber-owned and never process-wide.
 */
export function registerPinnedFetchProvider(
  ctx: PinnedProviderMountContextLike,
  options: PinnedFetchProviderOptions & { readonly report?: (line: string) => void } = {},
): PinnedProviderMountOutcome {
  const report = options.report ?? ((line: string) => { console.warn(line) })
  const registry = readWebProviderRegistry(ctx)
  if (registry === undefined) {
    report(
      `[omo-hooks] pinned fetch provider "${PINNED_FETCH_PROVIDER_ID}" NOT mounted: the host exposes no \`web\` service `
      + 'with `registerFetchProvider` — `web_fetch` keeps whatever provider the composition selects (no behaviour change).',
    )
    return { registered: false, id: PINNED_FETCH_PROVIDER_ID, reason: 'web-service-absent' }
  }
  // B5 (P7-T5 review arbitration, RULING-T5) — the host's OWN WebError class, read from
  // a refusal the HOST itself raises. The provider needs it because `dsh-tools` projects
  // `{ name, code }` into a tool result only for `instanceof HarnessError`
  // (dsh-tools/lib/pipeline.js:833-839) and `@deepseek-ai/dsh-error` is not resolvable
  // from this plugin (measured ERR_MODULE_NOT_FOUND), so class identity has to be
  // captured rather than imported. The probe is side-effect-free under the shipped
  // registry semantics: `registerFetchProvider` checks `store.has(provider.id)` and
  // throws `WEB_DUPLICATE_PROVIDER` BEFORE inserting (dsh-web/lib/index.js:149), and the
  // probe hands in the SAME provider object, so even a host that changed those semantics
  // would leave our provider under our id. Nothing is swallowed: an accepted duplicate is
  // reported by name and the fail-open face (no class, policy error rethrown as-is) is
  // used, because a class read from a host that no longer refuses duplicates is not a
  // fact this mount should build on.
  const hostErrorClass: { current?: PinnedWebErrorConstructor } = { current: undefined }
  const provider = createPinnedFetchProvider({
    ...options,
    report,
    get webErrorConstructor() {
      return hostErrorClass.current
    },
  })
  try {
    const dispose = registry.registerFetchProvider(provider)
    if (typeof dispose === 'function') ctx.effect?.(() => dispose)
  } catch (error) {
    // `WEB_DUPLICATE_PROVIDER` is the realistic case: the id is taken by an earlier
    // mount of this same plugin. Named, not swallowed.
    report(
      `[omo-hooks] pinned fetch provider "${PINNED_FETCH_PROVIDER_ID}" NOT mounted: registerFetchProvider threw `
      + `${error instanceof Error ? `${error.name}: ${error.message}` : String(error)} — the composition's selection is unchanged.`,
    )
    return { registered: false, id: PINNED_FETCH_PROVIDER_ID, reason: 'register-threw' }
  }
  hostErrorClass.current = readHostWebErrorClass(registry, provider, report)
  return { registered: true, id: PINNED_FETCH_PROVIDER_ID, provider }
}

/**
 * The duplicate-registration probe behind {@link registerPinnedFetchProvider}'s B5
 * comment: returns the constructor of the error the host raises, verified to actually
 * carry a machine code (`HarnessError`'s `code` assignment), else undefined.
 */
function readHostWebErrorClass(
  registry: WebProviderRegistryLike,
  provider: PinnedWebFetchProvider,
  report: (line: string) => void,
): PinnedWebErrorConstructor | undefined {
  let thrown: unknown
  try {
    registry.registerFetchProvider(provider)
  } catch (error) {
    thrown = error
  }
  if (thrown === undefined) {
    report(
      `[omo-hooks] ${PINNED_FETCH_PROVIDER_ID}: the host ACCEPTED a duplicate provider registration, so its WebError class `
      + 'could not be read — policy errors keep their own code but the tool result will not carry a structured `{name, code}` projection.',
    )
    return undefined
  }
  const candidate = (thrown as { constructor?: unknown }).constructor
  if (typeof candidate !== 'function') return undefined
  const Ctor = candidate as PinnedWebErrorConstructor
  try {
    const probe = new Ctor('host error class probe', 'OMO_PROBE_CODE')
    if (probe instanceof Error && probe.code === 'OMO_PROBE_CODE') return Ctor
  } catch {
    // Not constructible in HarnessError's shape — the provider keeps rethrowing the
    // policy error, which still refuses with the same text.
  }
  return undefined
}
