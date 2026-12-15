// webfetch-pinned-fetch.ts — P7-T5 第一段：SSRF DNS rebinding 的连接层收口原语。
//
// WHAT THIS FILE IS (and the one thing it is not)
// ───────────────────────────────────────────────
// The Phase 3 guard (`../hooks/webfetch-redirect-guard.ts`) validates a
// destination and pins the validated answer set into ITS OWN probe transport.
// The registered residual (that file's header, RESIDUALS (ii)) was that the
// NATIVE provider then resolved the same hostname AGAIN with an unpinned lookup,
// so a public→private DNS REBINDING could still put the real fetch on a private
// endpoint. Closing that needs the layer that OWNS the model-facing fetch to
// connect to the same set the validator just approved. This file is that layer's
// connect-half: one address set, resolved once per hop, feeds BOTH the policy
// decision and the connection, with nothing in between that can re-ask DNS.
//
// IT IS THE REGISTERED DEFAULT FETCH PROVIDER (P7-T5, RULING=B′). The composition
// half — `dsh-web` selects per call from `config.fetchProvider.get() ??
// DSH_WEB_FETCH_PROVIDER` (`dsh-web/lib/index.js:243-249`), dsh-base ships
// `fetchProvider: http` (`@deepseek-ai/dsh-base/cordis.patch.yml:484-487`) — is closed
// by the ONE id-targeted `web` override row in the root `cordis.yml`, which pins
// `fetchProvider: pinned-http`; the id is registered by
// `webfetch-pinned-provider-mount.ts` from this plugin's `apply()`. So the address-pinned
// path below is the path a model-facing `web_fetch` takes by default — not an
// un-mounted primitive awaiting a decision. The criterion that keeps it true is c11 +
// doctor-lite checks 2/2b + the concerto probe's derived web-face expectation + the
// provider suite's legs ⑱-⑳; a dropped, reverted, duplicated or insert-formed web row
// goes red by name (`.omo/evidence/p7t5/b3/REPORT.md`).
//
// WHY IT LIVES IN src/services/ AND NOT src/hooks/
// ─────────────────────────────────────────────────
// Static gates c12/c13 scan `src/hooks/**/*.ts`: every file there must carry the
// upstream `packages/omo-opencode/src/hooks/… @ v4.19.4` signature header and
// must correspond to a HOOK_MANIFEST id. This module is neither an upstream port
// nor a listener, so `src/services/` is its home — the same rule
// `stop-continuation-guard.ts` follows, and the same reason the gates' own comment
// gives for `src/services/` being invisible to c12/c13.
//
// THE MEASURED NATIVE FACE IT REPLACES (dsh 0.2.2-rc.2, read-only inspection)
// ───────────────────────────────────────────────────────────────────────────
//   * `dsh-web-fetch-http/lib/index.js` contains NO address policy and NO pinning:
//     `grep -n "isPublicIpAddress|isNonPublicIpLiteral|resolvePublicAddresses|
//     createPinnedLookup|Agent\(|lookup"` over the installed file → zero hits.
//   * `src/provider.ts` `requestOnce` (installed `:118-131`): `const { fetch } =
//     await import('undici'); fetch(url, { method:'GET', redirect:'manual',
//     headers, signal })` — no `dispatcher`, so the connection uses undici's
//     process-wide dispatcher and a fresh OS lookup.
//   * Its own README says so (`README.md:12`, `:135`): "It does not restrict
//     destination addresses, so it reaches loopback and private-network hosts…
//     A deployment that must keep the model away from them needs a
//     `tools/pre-execute` policy, network confinement, or no fetch tool."
//   * The 0.2.x-earlier `isNonPublicIpLiteral` that Phase 6 relied on
//     (docs/plans/phase6-dev/phase6-mcp-editing.md W-2) is GONE in rc.2, and
//     `dsh-tools`' `PreToolDecision` (contracts.d.ts:334-349: allow | deny |
//     cancel | ask) offers no seam for a listener to supply the fetch itself;
//     `dsh-web` has no fetch-interception event either (only
//     `web/providers-changed`, types.ts:22).
// So: no native pinned-connection face exists to adopt at the pinned runtime, and
// the only connection-authoritative seam a repo-side plugin can own is a fetch
// provider built exactly like this one.
//
// THE INVARIANT THIS FILE UPHELDS
// ───────────────────────────────
// Per hop: `validatePinnedFetchUrl` → `resolvePublicAddresses` (ONE answer set,
// fail-CLOSED: an unresolvable name or any non-public element refuses before the
// dial, and the guard's named sentence `URL hostname "…" resolves to a
// non-public IP address` is kept verbatim) → `createPinnedDispatcher(thatSet)` →
// the request. The transport can only ever dial an address in the validated set:
// the pinned lookup performs NO resolution of its own and answers ENOTFOUND
// rather than falling back to DNS. A second DNS answer therefore cannot re-point
// the connection — which is the rebinding class the Phase 3 residual named.
//
// BOUNDARIES THIS FILE DOES NOT CLAIM
// ───────────────────────────────────
//   * Content policy (content-type classification, charset decoding, char caps)
//     is NOT re-implemented here; it returns capped BYTES plus the `content-type`
//     header and leaves rendering to the mounting layer. Re-implementing it would
//     fork native's behaviour for no security gain.
//   * Proxy egress is NOT mirrored (the guard's registered residual carries it):
//     an explicit per-hop dispatcher bypasses `HTTP_PROXY`/`HTTPS_PROXY`. On a
//     proxy-only host this transport fails as a transport error.
//   * Site-custom RFC 6052 NAT64 prefixes are not discovered — same residual,
//     same direction, as the guard's classifier note.
import { lookup } from 'node:dns/promises'
import {
  WEB_FETCH_MAX_URL_LENGTH,
  WebFetchRedirectPolicyError,
  createPinnedDispatcher,
  isSameOriginUrl,
  resolvePublicAddresses,
  resolveRedirectLocation,
  undiciPinnedFetch,
  validateRedirectUrl,
  type PublicRedirectAddress,
  type PinnedDispatcherFactory,
  type RedirectLookupLike,
  type WebFetchRedirectDispatcher,
} from '../hooks/webfetch-redirect-guard.ts'

/**
 * The id a mounting round would register this transport under (`ctx.web`
 * refuses a duplicate id with `WEB_DUPLICATE_PROVIDER`, so it can never shadow
 * native's `http` — selection is an explicit composition decision).
 */
export const PINNED_FETCH_PROVIDER_ID = 'pinned-http'

/** Native `dsh-web-fetch-http` Config defaults, matched so a mount is a behaviour drop-in. */
export const PINNED_FETCH_DEFAULT_MAX_REDIRECTS = 5
export const PINNED_FETCH_DEFAULT_MAX_RESPONSE_BYTES = 5_000_000
export const PINNED_FETCH_DEFAULT_TIMEOUT_MS = 30_000
export const PINNED_FETCH_DEFAULT_USER_AGENT = 'deepseek-harness/0.0.1 (+https://github.com/deepseek-ai)'

/** Transport limits, mirroring native's Config field names. */
export interface PinnedFetchLimits {
  readonly maxRedirects: number
  readonly maxResponseBytes: number
  readonly timeoutMs: number
  readonly userAgent: string
}

/** The resolved limits when a caller supplies none. */
export const PINNED_FETCH_DEFAULT_LIMITS: PinnedFetchLimits = {
  maxRedirects: PINNED_FETCH_DEFAULT_MAX_REDIRECTS,
  maxResponseBytes: PINNED_FETCH_DEFAULT_MAX_RESPONSE_BYTES,
  timeoutMs: PINNED_FETCH_DEFAULT_TIMEOUT_MS,
  userAgent: PINNED_FETCH_DEFAULT_USER_AGENT,
}

/** The response shape the pinned transport consumes (undici `Response`-compatible). */
export interface PinnedFetchResponseLike {
  readonly status: number
  readonly headers: { get(name: string): string | null }
  readonly body: {
    getReader(): { read(): Promise<{ done: boolean; value?: Uint8Array }>; cancel(): Promise<void> }
    cancel(): Promise<void>
  } | null
}

/**
 * The transport seam. `dispatcher` is REQUIRED for the same reason the guard's
 * own seam made it required since N1: a caller that could omit it could silently
 * reopen the rebinding window. The production default is undici's own `fetch`,
 * paired with the dispatcher from the SAME module instance.
 */
export type PinnedFetchTransport = (
  url: string,
  init: {
    readonly headers: Record<string, string>
    readonly redirect: 'manual'
    readonly signal: AbortSignal
    readonly dispatcher: WebFetchRedirectDispatcher
  },
) => Promise<PinnedFetchResponseLike>

/** The bounded outcome of one pinned fetch. Bytes, not decoded text — see the header. */
export interface PinnedFetchResult {
  readonly url: string
  readonly statusCode: number
  readonly contentType: string | null
  readonly bodyBytes: Uint8Array
  readonly truncatedByBytes: boolean
  readonly redirectCount: number
  /** The address set every hop actually connected on — the observable of the invariant. */
  readonly connectedAddressSets: readonly (readonly PublicRedirectAddress[])[]
}

/** Per-hop seams, all injectable so the suite needs no real DNS and no egress. */
export interface PinnedFetchSeams {
  readonly resolver?: RedirectLookupLike
  readonly dispatcherFactory?: PinnedDispatcherFactory
  readonly transport?: PinnedFetchTransport
  readonly signal?: AbortSignal
  readonly limits?: Partial<PinnedFetchLimits>
}

/** The production transport: undici's `fetch`, same module instance as the pinned Agent. */
export const pinnedFetchUndiciTransport: PinnedFetchTransport = async (url, init) => {
  const response = await undiciPinnedFetch(url, init)
  return response as unknown as PinnedFetchResponseLike
}

/**
 * One bounded GET, every hop dialled ONLY on the address set its policy gate
 * approved. Throws {@link WebFetchRedirectPolicyError} — a policy refusal —
 * BEFORE the offending request is issued: invalid URL, unresolvable or empty
 * answer set (fail-closed), any non-public answer, redirect over the cap,
 * cross-origin redirect. Timeout and cancellation are classified native's way
 * (`WEB_FETCH_TIMEOUT` when our own budget fired, `WEB_ABORTED` otherwise).
 */
export async function fetchWithPinnedAddresses(
  input: string,
  seams: PinnedFetchSeams = {},
): Promise<PinnedFetchResult> {
  const limits: PinnedFetchLimits = { ...PINNED_FETCH_DEFAULT_LIMITS, ...seams.limits }
  const resolver = seams.resolver ?? (lookup as unknown as RedirectLookupLike)
  const transport = seams.transport ?? pinnedFetchUndiciTransport
  const timeoutSignal = AbortSignal.timeout(limits.timeoutMs)
  const signal =
    seams.signal === undefined ? timeoutSignal : AbortSignal.any([seams.signal, timeoutSignal])
  const headers: Record<string, string> = {
    'user-agent': limits.userAgent,
    accept: 'text/html,application/xhtml+xml,text/*;q=0.9,application/json;q=0.8',
  }

  let currentUrlText = input
  let currentUrl = validateRedirectUrl(input)
  let redirectCount = 0
  // The element type is the resolver's OWN readonly shape: `resolvePublicAddresses`
  // hands back a `readonly PublicRedirectAddress[]`, and that exact object — not a
  // copy — is what the pinned dispatcher below is built from. Widening this to a
  // mutable `PublicRedirectAddress[][]` (the first revision did that) is what made
  // `tsc --noEmit` fail with TS4104; keeping readonly is also the honest type, since
  // nothing downstream may mutate a validated set.
  const connectedAddressSets: (readonly PublicRedirectAddress[])[] = []

  for (;;) {
    // GATE — one resolution, one answer set, and it is the SAME object the
    // connection is built from below. This line pair is the whole point of the
    // file: nothing between them asks DNS again.
    // B2 (RULING-T5): `signal` is the COMPOSED one (caller + our budget) because the
    // resolver is not cancellable and must not delay cancellation; the separate
    // `timeoutSignal` is what lets the resolution arm report a budget expiry as
    // `WEB_FETCH_TIMEOUT` rather than the generic `WEB_ABORTED` — the same two-signal
    // split the transport and body arms use.
    const addresses = await resolvePublicAddresses(currentUrl.hostname, signal, resolver, timeoutSignal)
    const dispatcher = await createPinnedDispatcher(addresses, seams.dispatcherFactory)
    connectedAddressSets.push(addresses)

    let response: PinnedFetchResponseLike
    try {
      try {
        response = await transport(currentUrlText, {
          headers,
          redirect: 'manual',
          signal,
          dispatcher,
        })
      } catch (error) {
        throw classifyTransportFailure(error, timeoutSignal, seams.signal)
      }

      if (!isRedirectStatus(response.status)) {
        return await readBounded(
          response,
          currentUrlText,
          limits,
          redirectCount,
          connectedAddressSets,
          timeoutSignal,
          seams.signal,
        )
      }

      if (redirectCount >= limits.maxRedirects) {
        await cancelBody(response)
        throw new WebFetchRedirectPolicyError(
          'WEB_REDIRECT_BLOCKED',
          `exceeded the maximum of ${limits.maxRedirects} redirects`,
        )
      }
      const location = response.headers.get('location')
      if (location === null) {
        await cancelBody(response)
        throw new WebFetchRedirectPolicyError(
          'WEB_PROVIDER_ERROR',
          `redirect response (HTTP ${response.status}) without a Location header`,
        )
      }
      let target: URL
      try {
        target = validateRedirectUrl(resolveRedirectLocation(currentUrlText, location))
        if (!isSameOriginUrl(target, currentUrl)) {
          throw new WebFetchRedirectPolicyError(
            'WEB_REDIRECT_BLOCKED',
            `cross-origin redirect to ${target.origin} is not followed automatically; `
            + 'retry against that URL directly',
          )
        }
      } catch (error) {
        await cancelBody(response)
        // B4 (P7-T5 review arbitration, RULING-T5): an UNPARSEABLE Location used to
        // escape as the runtime's own `ERR_INVALID_URL` TypeError — bare `TypeError:
        // Invalid URL`, no policy code — where native names the same condition
        // (`WEB_PROVIDER_ERROR: invalid redirect Location`,
        // dsh-web-fetch-http/lib/index.js:367-374). Policy refusals raised inside this
        // try (cross-origin, over-long URL) keep their own codes; the pre-execute
        // guard's WEB_INVALID_URL semantics are NOT widened here.
        if (error instanceof WebFetchRedirectPolicyError) throw error
        throw new WebFetchRedirectPolicyError(
          'WEB_PROVIDER_ERROR',
          `invalid redirect Location "${location}" from ${currentUrlText}`,
          { cause: error },
        )
      }
      await cancelBody(response)
      currentUrlText = target.toString()
      currentUrl = target
      redirectCount += 1
    } finally {
      // Per-hop close: pinning must not become process-wide, and an unclosed
      // Agent would pin a socket pool per hop.
      await dispatcher.close()
    }
  }
}

/** HTTP redirect codes that carry a `Location` (native `isRedirectStatus`). */
function isRedirectStatus(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308
}

/**
 * Native `translateAbortOrNetwork` semantics: OUR budget is a named timeout,
 * any other abort is a cancellation, and a throw with nothing aborted is a
 * transport failure.
 */
function classifyTransportFailure(error: unknown, timeoutSignal: AbortSignal, callerSignal?: AbortSignal): unknown {
  if (error instanceof WebFetchRedirectPolicyError) return error
  if (timeoutSignal.aborted) {
    return new WebFetchRedirectPolicyError('WEB_FETCH_TIMEOUT', 'web fetch timed out', { cause: error })
  }
  if (callerSignal?.aborted === true) {
    return new WebFetchRedirectPolicyError('WEB_ABORTED', 'web fetch aborted', { cause: error })
  }
  return new WebFetchRedirectPolicyError('WEB_PROVIDER_ERROR', `web fetch failed: ${String(error)}`, {
    cause: error,
  })
}

/** Read at most `maxResponseBytes`; an over-declared length refuses, a longer stream is cut. */
async function readBounded(
  response: PinnedFetchResponseLike,
  finalUrl: string,
  limits: PinnedFetchLimits,
  redirectCount: number,
  connectedAddressSets: readonly (readonly PublicRedirectAddress[])[],
  // NOT the composed signal: the body-read arm has to tell OUR budget apart from
  // the caller's cancellation, and `AbortSignal.any([caller, timeout])` has
  // already merged that information away (a merged signal reports `aborted` for
  // either cause, so the first revision classified a caller abort as
  // `WEB_FETCH_TIMEOUT`). Native keeps the two apart with its disposable
  // `deadline()` reason tag (`timeoutOf(signal, 'WEB_FETCH_TIMEOUT')`,
  // dsh-web-fetch-http/lib/index.js:380-389); the two separate signals here are
  // this port's equivalent.
  timeoutSignal: AbortSignal,
  callerSignal?: AbortSignal,
): Promise<PinnedFetchResult> {
  const contentType = response.headers.get('content-type')
  const declared = response.headers.get('content-length')
  if (declared !== null) {
    const length = Number(declared)
    if (Number.isFinite(length) && length > limits.maxResponseBytes) {
      await cancelBody(response)
      throw new WebFetchRedirectPolicyError(
        'WEB_FETCH_TOO_LARGE',
        `response exceeds the maximum of ${limits.maxResponseBytes} bytes`,
      )
    }
  }
  const chunks: Uint8Array[] = []
  let total = 0
  let truncatedByBytes = false
  if (response.body !== null) {
    const reader = response.body.getReader()
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done === true || value === undefined) break
        const remaining = limits.maxResponseBytes - total
        if (value.byteLength > remaining) {
          chunks.push(value.subarray(0, remaining))
          total += remaining
          truncatedByBytes = true
          break
        }
        chunks.push(value)
        total += value.byteLength
      }
    } catch (error) {
      // Same distinction as the seam above: the timeout budget and the caller's
      // cancellation reach this arm too, so both are handed over separately.
      throw classifyTransportFailure(error, timeoutSignal, callerSignal)
    } finally {
      // B1 (P7-T5 review arbitration, RULING-T5): release the stream through the
      // READER we hold. `response.body.cancel()` on a LOCKED stream rejects with
      // "ReadableStream is locked" — and this arm swallows that rejection, so the
      // body was never released and the hop's `dispatcher.close()` sat waiting for
      // the unread remainder of the stream. Measured by the reviewing seat: an
      // over-long streamed response took 1005 ms at `timeoutMs: 1000` (the full
      // budget) where `reader.cancel()` returns in ~3 ms. Native does the same
      // thing for the same reason (`dsh-web-fetch-http/lib/index.js:349` cancels
      // through its reader). Every NON-locked release path in this file keeps using
      // {@link cancelBody}; only the arm that locked the stream changes.
      await reader.cancel().catch(() => {
        // The hop is already classified; releasing the socket is best-effort.
      })
    }
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return {
    url: finalUrl,
    statusCode: response.status,
    contentType,
    bodyBytes: bytes,
    truncatedByBytes,
    redirectCount,
    connectedAddressSets,
  }
}

/** Best-effort body release; a hostile server must not throw here. */
async function cancelBody(response: { readonly body: { cancel(): Promise<void> } | null }): Promise<void> {
  try {
    await response.body?.cancel()
  } catch {
    // The hop is already classified; releasing the socket is best-effort.
  }
}

/** Re-exported so a mounting round can assert the URL ceiling it inherits. */
export { WEB_FETCH_MAX_URL_LENGTH }
