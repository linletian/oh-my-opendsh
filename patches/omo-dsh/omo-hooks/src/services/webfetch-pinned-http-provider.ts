// webfetch-pinned-http-provider.ts — P7-T5 第二段: the PROVIDER half of the pinned
// fetch, i.e. the object `ctx.web.registerFetchProvider` accepts, so the pinned
// connect of `webfetch-pinned-fetch.ts` can actually be selected for `web_fetch`.
//
// WHY A SECOND FILE (and why it is NOT the connect core)
// ──────────────────────────────────────────────────────
// `webfetch-pinned-fetch.ts` answers one question: which address does the socket
// dial? The provider contract answers a different one: what does the MODEL see?
// `dsh-web`'s `WebFetchProvider` (rc.2 `lib/types/types.d.ts:142-164`) requires
// `{ id, title?, description?, available(), ready?(), fetch(request, signal) }` and
// a `WebFetchResult` of `{ url, statusCode, body: {kind:'html'|'text', content},
// truncated }` (`:85-110`) — a CLOSED union owned by dsh-web, decoded, classified,
// char-capped. Returning bounded bytes there is not a style choice: `dsh-tool-web`
// switches on `kind` with an `assertNever` default, so bytes would not render.
// So this file is the content half, mirrored from rc.2's own provider, and the
// connect half stays where it is.
//
// THE CONTENT POLICY IS A MIRROR, NOT AN INVENTION (rc.2 `dsh-web-fetch-http/lib/index.js`)
// ─────────────────────────────────────────────────────────────────────────────────────
//   * `classifyContentType` :66-71  → html | text | undefined(=refuse)
//   * `parseCharset`        :78-80  → lower-cased charset parameter
//   * `decoderForCharset`   :91-99  → declared charset, UTF-8 default, and the
//       malformed-comma-declaration UTF-8 alias arm with a FATAL decoder
//   * `readBody`            :267-305 → refuse `unsupported content type "…"`,
//       decode with `{ stream: decoder.fatal && truncatedByBytes }`, then the
//       `maxBodyChars` char cap, then `truncated = bytes || chars`
//   * limits (`Config` :408-412): maxResponseBytes 5e6, maxBodyChars 1e5,
//       timeoutMs 3e4, maxRedirects 5, UA `deepseek-harness/0.0.1 (+…)` :402
// Any drift here is a model-visible drift, so every arm is pinned by a unit leg.
// ONE registered divergence: native refuses an unsupported content type BEFORE
// reading the body (`:269-272` cancels the stream); this port classifies after the
// core's BOUNDED read, so the refusal is identical but up to `maxResponseBytes`
// bytes may already have been read. It cannot un-hide a destination (the address
// gate ran before any byte) and it cannot grow memory past the cap.
//
// THE PROXY SEMANTICS, STATED HERE AND NOWHERE ELSE (批2 指令 3)
// ─────────────────────────────────────────────────────────────
// rc.2 native sends through the PROCESS-WIDE dispatcher, which is what applies
// `HTTP_PROXY` / `HTTPS_PROXY` / `NO_PROXY` under `NODE_USE_ENV_PROXY=1`
// (its own comment, `:250`). A pinned dispatcher cannot inherit that: routing the
// request to a proxy would re-resolve the destination at the proxy and re-open the
// very rebinding window this task closes — the pin and the env proxy are in direct
// conflict, and no undici `ProxyAgent` composition restores the pin (the proxy hop
// picks the address). So this port does NOT silently pretend: it exports
// {@link detectProxyEnvironment}, and the mount reports a named line when any of
// those variables is set. Chosen over refusing the fetch, because on a proxy-only
// host a refusal would remove `web_fetch` entirely, while the direct dial is still
// address-gated and still never reaches a private destination. Registered, tested,
// and NOT a silent gap.
import {
  WebFetchRedirectPolicyError,
  type RedirectLookupLike,
} from '../hooks/webfetch-redirect-guard.ts'
import {
  PINNED_FETCH_PROVIDER_ID,
  fetchWithPinnedAddresses,
  type PinnedFetchSeams,
} from './webfetch-pinned-fetch.ts'

/** The rc.2 native UA, kept verbatim so the site sees the same client (`:402`). */
export const PINNED_FETCH_USER_AGENT = 'deepseek-harness/0.0.1 (+https://github.com/deepseek-ai)'

/** The rc.2 native accept header, kept verbatim (`:253-256`). */
export const PINNED_FETCH_ACCEPT = 'text/html,application/xhtml+xml,text/*;q=0.9,application/json;q=0.8'

/** The provider's own limits, defaulted to rc.2's `Config` defaults (`:408-412`). */
export interface PinnedFetchProviderLimits {
  readonly maxResponseBytes: number
  readonly maxBodyChars: number
  readonly timeoutMs: number
  readonly maxRedirects: number
  readonly userAgent: string
}

export const PINNED_FETCH_PROVIDER_DEFAULTS: PinnedFetchProviderLimits = {
  maxResponseBytes: 5_000_000,
  maxBodyChars: 100_000,
  timeoutMs: 30_000,
  maxRedirects: 5,
  userAgent: PINNED_FETCH_USER_AGENT,
}

/** `WebFetchBody` (dsh-web types:104-110), declared structurally: no dsh dep here. */
export type PinnedWebFetchBody =
  | { readonly kind: 'html'; readonly content: string }
  | { readonly kind: 'text'; readonly content: string }

/** `WebFetchResult` (dsh-web types:85-94). */
export interface PinnedWebFetchResult {
  readonly url: string
  readonly statusCode: number
  readonly body: PinnedWebFetchBody
  readonly truncated: boolean
}

/** `WebFetchProvider` (dsh-web types:142-164), structurally. */
export interface PinnedWebFetchProvider {
  readonly id: string
  readonly title?: string
  readonly description?: Readonly<Record<string, string>>
  available(): boolean
  ready?(llmProvider: string | undefined): Promise<boolean>
  fetch(request: { readonly url: string }, signal?: AbortSignal): Promise<PinnedWebFetchResult>
}

/** `classifyContentType` (rc.2 :66-71): html / text / undefined = refuse. */
export function classifyPinnedContentType(contentType: string | undefined): 'html' | 'text' | undefined {
  const mime = (contentType ?? '').replace(/;.*$/s, '').trim().toLowerCase()
  if (mime === 'text/html' || mime === 'application/xhtml+xml') return 'html'
  if (mime.startsWith('text/')) return 'text'
  if (mime === 'application/json' || mime === 'application/xml' || mime.endsWith('+json') || mime.endsWith('+xml')) return 'text'
  return undefined
}

/** `parseCharset` (rc.2 :78-80). */
export function parsePinnedCharset(contentType: string | undefined): string | undefined {
  return /;\s*charset\s*=\s*"?([^";]+)"?/i.exec(contentType ?? '')?.[1]?.trim().toLowerCase()
}

/** `isUtf8Label` (rc.2 :101-107). */
function isUtf8Label(label: string): boolean {
  try {
    return new TextDecoder(label).encoding === 'utf-8'
  } catch {
    return false
  }
}

/**
 * `decoderForCharset` (rc.2 :91-99), including the arm that turns a malformed
 * comma/whitespace-joined declaration that still names UTF-8 into a FATAL UTF-8
 * decoder (fatal, because a byte-cut body must not decode into replacement noise).
 */
export function decoderForPinnedCharset(charset: string | undefined): TextDecoder {
  const declared = charset ?? 'utf-8'
  try {
    return new TextDecoder(declared)
  } catch (error) {
    if (declared.split(/[\s,]+/).some(isUtf8Label)) return new TextDecoder('utf-8', { fatal: true })
    throw new WebFetchRedirectPolicyError('WEB_UNSUPPORTED_CONTENT_TYPE', `unsupported charset "${declared}"`, { cause: error })
  }
}

/** The env vars whose presence the pinned transport cannot honour (see header). */
export const PROXY_ENV_VARIABLES: readonly string[] = ['HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'http_proxy', 'https_proxy', 'no_proxy']

/** Which proxy variables are set (non-empty). Empty array = nothing to disclose. */
export function detectProxyEnvironment(env: Readonly<Record<string, string | undefined>>): string[] {
  return PROXY_ENV_VARIABLES.filter((name) => typeof env[name] === 'string' && (env[name] as string).length > 0)
}

/** Injectables, so the content legs are hermetic and the rebinding fixture reuses this entry point. */
export interface PinnedFetchProviderOptions {
  readonly limits?: Partial<PinnedFetchProviderLimits>
  readonly seams?: PinnedFetchSeams
  readonly env?: Readonly<Record<string, string | undefined>>
  /** Named-degradation sink; the mount wires it to `console.warn`. */
  readonly report?: (line: string) => void
  /**
   * B5 (P7-T5 review arbitration, RULING-T5) — the host's own WebError constructor,
   * captured by the mount from an error the host itself throws.
   *
   * WHY IT IS NEEDED: `dsh-tools` projects a structured `{ name, code }` into the tool
   * result ONLY for an error that is `instanceof HarnessError`
   * (`dsh-tools/lib/pipeline.js:833-839`, `errorInfo`), and the host contract requires
   * a web provider failure to carry a machine-readable code
   * (`dsh-web/lib/types/types.d.ts` `WebError extends HarnessError`, ctor
   * `(message, code, options)` — `@deepseek-ai/dsh-error`). Our
   * `WebFetchRedirectPolicyError` is a plain Error, so the model would have seen the
   * prose only, with `info` undefined.
   *
   * WHY IT IS HANDED IN and not imported: `@deepseek-ai/dsh-error` is not resolvable
   * from this plugin (measured: `ERR_MODULE_NOT_FOUND` from the plugin directory), and
   * `instanceof` needs the host's OWN class identity, so the mount captures it at
   * registration time. Omitted (a unit run, or a host that gave us nothing to read) =
   * the policy error is rethrown as-is — the refusal still happens with the same text,
   * only without the structured projection, and the provider suite pins that shape too.
   */
  readonly webErrorConstructor?: PinnedWebErrorConstructor
}

/**
 * The host error face this provider needs: `HarnessError`'s constructor signature
 * (`(message, code, options)`, `code` assigned, `name` from the subclass) as shipped by
 * `@deepseek-ai/dsh-error/lib/index.js`, read structurally so this file stays free of a
 * host import it cannot resolve.
 */
export type PinnedWebErrorConstructor = new (
  message: string,
  code: string,
  options?: { cause?: unknown },
) => Error & { code: string }

/**
 * The provider object. `available()` is true and `ready()` reports ready: like the
 * native provider it has no credential to check (rc.2 :195-198), and the seam's
 * selection semantics key availability off that alone.
 */
export function createPinnedFetchProvider(options: PinnedFetchProviderOptions = {}): PinnedWebFetchProvider {
  const limits: PinnedFetchProviderLimits = { ...PINNED_FETCH_PROVIDER_DEFAULTS, ...(options.limits ?? {}) }
  const seams: PinnedFetchSeams = options.seams ?? {}
  const report = options.report
  const env = options.env ?? process.env

  // Disclosed once at construction (mount time), not per fetch: it is a property of
  // the deployment, and a per-fetch line would bury it under request noise.
  const proxyNames = detectProxyEnvironment(env)
  if (proxyNames.length > 0) {
    report?.(
      `[omo-hooks] ${PINNED_FETCH_PROVIDER_ID}: the pinned transport dials the validated address directly and does NOT honour `
      + `the proxy variables ${proxyNames.join(', ')} — routing through a proxy would re-resolve the destination and re-open the `
      + 'DNS-rebinding window this provider exists to close. A proxy-only egress host must not select this provider.',
    )
  }

  const asHostWebError = (error: unknown): unknown => {
    if (!(error instanceof WebFetchRedirectPolicyError)) return error
    const Ctor = options.webErrorConstructor
    if (Ctor === undefined) return error
    try {
      return new Ctor(error.message, error.code, { cause: error })
    } catch {
      // A host constructor we cannot build against must never turn a refusal into a
      // second, unrelated failure: fall back to the policy error, text and code intact.
      return error
    }
  }

  return {
    id: PINNED_FETCH_PROVIDER_ID,
    title: 'Pinned public HTTP(S)',
    description: {
      en: 'Free. Refuses loopback, private and metadata addresses and pins every connection to the validated address set, so a public→private DNS rebinding cannot reach an intranet host. Does not follow cross-origin redirects, and does not use an env proxy.',
      zh: '免费。拒绝回环、私网与元数据地址，并把每次连接钉在已校验的地址集上，因此 public→private DNS rebinding 无法触达内网主机。不跟随跨源重定向，也不使用环境代理。',
    },
    available(): boolean {
      return true
    },
    async ready(): Promise<boolean> {
      // Anonymous: nothing to authenticate (rc.2 :195-198). No network call.
      return true
    },
    async fetch(request: { readonly url: string }, signal?: AbortSignal): Promise<PinnedWebFetchResult> {
      // B5 (P7-T5 review arbitration, RULING-T5) — the provider-boundary map.
      // Every refusal this provider raises is a policy error with a code; the host
      // projects that code into the tool result only for a HarnessError, so the boundary
      // rebuilds it as the host's own WebError (same message, same code, the policy error
      // kept as `cause`). With no constructor handed in the policy error is rethrown
      // unchanged: the refusal and its text are identical, only the structured projection
      // is absent — and leg ②⑧ pins BOTH faces.
      try {
        const outcome = await fetchWithPinnedAddresses(
          request.url,
          {
            ...seams,
            signal: signal ?? seams.signal,
            limits: {
              // The connect half's four knobs go to the core; `maxBodyChars` stays
              // here because the core returns BYTES and the char cap is a decoding
              // concern (rc.2 keeps both in one Config, :408-412 — this is the same
              // budget resolved once, split only at the type boundary).
              maxResponseBytes: limits.maxResponseBytes,
              timeoutMs: limits.timeoutMs,
              maxRedirects: limits.maxRedirects,
              userAgent: limits.userAgent,
            },
          },
        )

        // The core reports an absent header as `null` (a header read); native's
        // policy functions take `string | undefined`, so that is the boundary.
        const contentType: string | undefined = outcome.contentType ?? undefined
        const kind = classifyPinnedContentType(contentType)
        if (kind === undefined) {
          throw new WebFetchRedirectPolicyError(
            'WEB_UNSUPPORTED_CONTENT_TYPE',
            `unsupported content type "${contentType ?? 'unknown'}"`,
          )
        }
        const decoder = decoderForPinnedCharset(parsePinnedCharset(contentType))
        let decoded: string
        try {
          decoded = decoder.decode(outcome.bodyBytes, { stream: decoder.fatal && outcome.truncatedByBytes })
        } catch (error) {
          throw new WebFetchRedirectPolicyError(
            'WEB_UNSUPPORTED_CONTENT_TYPE',
            'response body is not valid UTF-8 for the malformed charset declaration',
            { cause: error },
          )
        }
        const truncatedByChars = decoded.length > limits.maxBodyChars
        return {
          url: outcome.url,
          statusCode: outcome.statusCode,
          body: { kind, content: truncatedByChars ? decoded.slice(0, limits.maxBodyChars) : decoded },
          truncated: outcome.truncatedByBytes || truncatedByChars,
        }
      } catch (error) {
        throw asHostWebError(error)
      }
    },
  }
}