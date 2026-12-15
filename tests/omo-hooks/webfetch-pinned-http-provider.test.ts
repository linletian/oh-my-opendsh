// P7-T5 第二段 — the pinned fetch PROVIDER (contract + content policy) and its
// mount into `ctx.web`. The connect invariant itself is pinned in
// `webfetch-pinned-fetch.test.ts` (legs ①–⑯, incl. the rebinding fixture and the
// negative control); this suite covers what that file deliberately left out: the
// model-visible half of the seam — what `dsh-tool-web` receives, and what the mount
// does and does not change about the DEFAULT provider.
//
// Every expectation about the native contract is taken from the installed
// rc.2 sources, not from the module under test (the same anti-self-reference rule
// the guard suite states in its header):
//   * contract  — `@deepseek-ai/dsh-web/lib/types/types.d.ts:76-110,142-164`
//   * selection — `@deepseek-ai/dsh-web/lib/index.js:244-248,280-291`
//   * content   — `@deepseek-ai/dsh-web-fetch-http/lib/index.js:66-71,78-80,91-99,267-305,402,408-412`
//   * default   — `@deepseek-ai/dsh-base/cordis.patch.yml:484-487` (`fetchProvider: http`)
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createServer, request as httpRequest, type IncomingMessage } from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { AddressInfo, LookupFunction } from 'node:net'
import { describe, expect, it } from 'vitest'
import { WebFetchRedirectPolicyError } from '../../patches/omo-dsh/omo-hooks/src/hooks/webfetch-redirect-guard.ts'
import {
  PINNED_FETCH_DEFAULT_LIMITS,
  PINNED_FETCH_PROVIDER_ID,
  type PinnedFetchResponseLike,
  type PinnedFetchTransport,
} from '../../patches/omo-dsh/omo-hooks/src/services/webfetch-pinned-fetch.ts'
import {
  PINNED_FETCH_ACCEPT,
  PINNED_FETCH_PROVIDER_DEFAULTS,
  PINNED_FETCH_USER_AGENT,
  classifyPinnedContentType,
  createPinnedFetchProvider,
  decoderForPinnedCharset,
  detectProxyEnvironment,
  parsePinnedCharset,
} from '../../patches/omo-dsh/omo-hooks/src/services/webfetch-pinned-http-provider.ts'
import {
  readWebProviderRegistry,
  registerPinnedFetchProvider,
  resolveFetchProviderSelection,
} from '../../patches/omo-dsh/omo-hooks/src/services/webfetch-pinned-provider-mount.ts'
// P7-T5 (RULING=B′) — the composition face is part of THIS suite's responsibility
// too: the pinned default is only real if the root overlay names the provider, and
// the gates that police that row read the constants imported here.
import {
  EXPECTED_WEB_FETCH_PROVIDER_ID,
  EXPECTED_WEB_OVERRIDE_ROW,
  analyzePatchEntries,
  analyzeWebOverride,
  isRecognizedWebOverrideRow,
} from '../../scripts/doctor-lite-core.ts'

const PUBLIC_ANSWER = '93.184.216.34'
const PRIVATE_ANSWER = '127.0.0.1'

/**
 * An rc.2-shaped fetch-provider registry: `store.has(id)` is checked BEFORE anything is
 * inserted, and the refusal carries the host's own error shape (`(message, code)` —
 * `dsh-web/lib/index.js:149`, `HarnessError`'s constructor from
 * `@deepseek-ai/dsh-error/lib/index.js`). Every fake registry in this suite models that
 * guard because the MOUNT now reads the class of that refusal on purpose (RULING-T5 B5);
 * with a permissive fake the mount would report that the host accepted a duplicate, and
 * this suite must not manufacture that condition by accident.
 */
class FakeHostWebError extends Error {
  constructor(message: string, readonly code: string) {
    super(message)
    this.name = 'WebError'
  }
}

function rc2LikeRegistry(options: { readonly onRegister?: (provider: { id: string }) => void } = {}): {
  registerFetchProvider(provider: { id: string }): () => void
} {
  const store = new Set<string>()
  return {
    registerFetchProvider(provider: { id: string }): () => void {
      if (store.has(provider.id)) {
        throw new FakeHostWebError(`a web provider with id "${provider.id}" is already registered`, 'WEB_DUPLICATE_PROVIDER')
      }
      store.add(provider.id)
      options.onRegister?.(provider)
      return (): void => { store.delete(provider.id) }
    },
  }
}

/** Byte chunks wrapped in the transport's response shape. */
function responseLike(
  status: number,
  headers: Readonly<Record<string, string>>,
  bytes: readonly Uint8Array[],
): PinnedFetchResponseLike {
  let index = 0
  const reader = {
    read: async (): Promise<{ done: boolean; value?: Uint8Array }> =>
      index >= bytes.length ? { done: true } : { done: false, value: bytes[index++]! },
    cancel: async (): Promise<void> => {},
  }
  return {
    status,
    headers: { get: (name: string): string | null => headers[name.toLowerCase()] ?? null },
    body: { getReader: () => reader, cancel: async (): Promise<void> => {} },
  }
}

/** One loopback listener plus its request counter. */
async function loopbackListener(body: Uint8Array, contentType: string, paths: string[]) {
  const server = createServer((_request, response) => {
    paths.push(_request.url ?? '')
    response.writeHead(200, { 'content-type': contentType })
    response.end(Buffer.from(body))
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  return {
    port: (server.address() as AddressInfo).port,
    close: () => new Promise<void>((done) => { server.close(() => done()) }),
  }
}

describe('P7-T5 b2 — the content policy is a mirror of rc.2, not an invention', () => {
  it('① classify matches native :66-71 (html / text / refuse)', () => {
    expect(classifyPinnedContentType('text/html; charset=utf-8')).toBe('html')
    expect(classifyPinnedContentType('application/xhtml+xml')).toBe('html')
    expect(classifyPinnedContentType('TEXT/PLAIN')).toBe('text')
    expect(classifyPinnedContentType('application/json')).toBe('text')
    expect(classifyPinnedContentType('application/feed+json')).toBe('text')
    expect(classifyPinnedContentType('application/pdf')).toBeUndefined()
    expect(classifyPinnedContentType('image/png')).toBeUndefined()
    expect(classifyPinnedContentType(undefined)).toBeUndefined()
  })

  it('② charset parsing and the malformed-UTF-8 fatal arm match native :78-99', () => {
    expect(parsePinnedCharset('text/plain; charset=UTF-8')).toBe('utf-8')
    expect(parsePinnedCharset('text/plain')).toBeUndefined()
    expect(decoderForPinnedCharset(undefined).encoding).toBe('utf-8')
    expect(decoderForPinnedCharset('gbk').encoding).toBe('gbk')
    // The arm that keeps a byte-cut body from decoding into replacement noise.
    expect(decoderForPinnedCharset('utf-8 , bogus').fatal).toBe(true)
    const refused = (() => {
      try {
        decoderForPinnedCharset('definitely-not-a-charset')
        return undefined
      } catch (error) {
        return error as WebFetchRedirectPolicyError
      }
    })()
    expect(refused!.code).toBe('WEB_UNSUPPORTED_CONTENT_TYPE')
    expect(refused!.message).toBe('unsupported charset "definitely-not-a-charset"')
  })

  it('③ provider limits default to rc.2’s Config (:402, :408-412)', () => {
    expect(PINNED_FETCH_PROVIDER_DEFAULTS.maxResponseBytes).toBe(5_000_000)
    expect(PINNED_FETCH_PROVIDER_DEFAULTS.maxBodyChars).toBe(100_000)
    expect(PINNED_FETCH_PROVIDER_DEFAULTS.timeoutMs).toBe(30_000)
    expect(PINNED_FETCH_PROVIDER_DEFAULTS.maxRedirects).toBe(5)
    expect(PINNED_FETCH_PROVIDER_DEFAULTS.userAgent).toBe('deepseek-harness/0.0.1 (+https://github.com/deepseek-ai)')
    expect(PINNED_FETCH_USER_AGENT).toBe('deepseek-harness/0.0.1 (+https://github.com/deepseek-ai)')
    expect(PINNED_FETCH_ACCEPT).toBe('text/html,application/xhtml+xml,text/*;q=0.9,application/json;q=0.8')
    // The connect core and the provider agree on the transport budget they share.
    expect(PINNED_FETCH_DEFAULT_LIMITS.maxResponseBytes).toBe(5_000_000)
    expect(PINNED_FETCH_DEFAULT_LIMITS.timeoutMs).toBe(30_000)
    expect(PINNED_FETCH_DEFAULT_LIMITS.maxRedirects).toBe(5)
  })
})

describe('P7-T5 b2 — the provider contract and what the model receives', () => {
  it('④ the contract face dsh-web requires (types.d.ts:142-164)', async () => {
    const provider = createPinnedFetchProvider({ env: {}, seams: { resolver: async () => [{ address: PUBLIC_ANSWER, family: 4 }] } })
    expect(provider.id).toBe(PINNED_FETCH_PROVIDER_ID)
    expect(typeof provider.title).toBe('string')
    // `LocalizedText` requires an English entry; a picker shows nothing without it.
    expect(typeof provider.description?.en).toBe('string')
    expect(typeof provider.description?.zh).toBe('string')
    expect(provider.available()).toBe(true)
    expect(await provider.ready!('some-route')).toBe(true)
  })

  it('⑤ a public page comes back as a decoded, classified body — not bytes', async () => {
    const transport: PinnedFetchTransport = () =>
      Promise.resolve(
        responseLike(200, { 'content-type': 'text/html; charset=utf-8' }, [new TextEncoder().encode('<p>你好</p>')]),
      )
    const provider = createPinnedFetchProvider({
      env: {},
      seams: { resolver: async () => [{ address: PUBLIC_ANSWER, family: 4 }], transport },
    })
    const result = await provider.fetch({ url: 'http://example.com/page' })
    expect(result.body.kind).toBe('html')
    expect(result.body.content).toBe('<p>你好</p>')
    expect(result.statusCode).toBe(200)
    expect(result.truncated).toBe(false)
    expect(result.url).toBe('http://example.com/page')
  })

  it('⑥ a non-2xx is a RESULT with its status, not an error (types.d.ts:80-83)', async () => {
    const transport: PinnedFetchTransport = () =>
      Promise.resolve(responseLike(404, { 'content-type': 'text/plain' }, [new TextEncoder().encode('nope')]))
    const provider = createPinnedFetchProvider({
      env: {},
      seams: { resolver: async () => [{ address: PUBLIC_ANSWER, family: 4 }], transport },
    })
    const result = await provider.fetch({ url: 'http://example.com/gone' })
    expect(result.statusCode).toBe(404)
    expect(result.body).toEqual({ kind: 'text', content: 'nope' })
  })

  it('⑦ an unsupported type is refused with native’s sentence', async () => {
    const transport: PinnedFetchTransport = () =>
      Promise.resolve(responseLike(200, { 'content-type': 'application/pdf' }, [new Uint8Array([1, 2, 3])]))
    const provider = createPinnedFetchProvider({
      env: {},
      seams: { resolver: async () => [{ address: PUBLIC_ANSWER, family: 4 }], transport },
    })
    const failure = await provider.fetch({ url: 'http://example.com/doc.pdf' }).then(
      () => null,
      (error: unknown) => error as WebFetchRedirectPolicyError,
    )
    expect(failure!.code).toBe('WEB_UNSUPPORTED_CONTENT_TYPE')
    expect(failure!.message).toBe('unsupported content type "application/pdf"')
  })

  it('⑧ the char cap truncates and flags, and the two caps combine into one flag', async () => {
    const transport: PinnedFetchTransport = () =>
      Promise.resolve(
        responseLike(200, { 'content-type': 'text/plain' }, [new TextEncoder().encode('0123456789'), new TextEncoder().encode('0123456789')]),
      )
    const provider = createPinnedFetchProvider({
      env: {},
      limits: { maxBodyChars: 12 },
      seams: { resolver: async () => [{ address: PUBLIC_ANSWER, family: 4 }], transport },
    })
    const result = await provider.fetch({ url: 'http://example.com/long' })
    expect(result.body.content).toBe('012345678901')
    expect(result.truncated).toBe(true)

    const byBytes = createPinnedFetchProvider({
      env: {},
      limits: { maxResponseBytes: 12 },
      seams: { resolver: async () => [{ address: PUBLIC_ANSWER, family: 4 }], transport },
    })
    expect((await byBytes.fetch({ url: 'http://example.com/long' })).truncated).toBe(true)
  })

  it('⑨ a malformed charset declaration yields native’s decode sentence, named', async () => {
    const transport: PinnedFetchTransport = () =>
      Promise.resolve(responseLike(200, { 'content-type': 'text/plain; charset=utf-8 , bogus' }, [Uint8Array.from([0xff, 0xfe])]))
    const provider = createPinnedFetchProvider({
      env: {},
      seams: { resolver: async () => [{ address: PUBLIC_ANSWER, family: 4 }], transport },
    })
    const failure = await provider.fetch({ url: 'http://example.com/bad' }).then(
      () => null,
      (error: unknown) => error as WebFetchRedirectPolicyError,
    )
    expect(failure!.code).toBe('WEB_UNSUPPORTED_CONTENT_TYPE')
    expect(failure!.message).toBe('response body is not valid UTF-8 for the malformed charset declaration')
  })
})

describe('P7-T5 b2 — the provider entry point keeps the connect pinned (rebinding)', () => {
  it('⑩ through the provider, a public→private rebinding still yields ZERO private hits', async () => {
    const privatePaths: string[] = []
    const privateTarget = await loopbackListener(new TextEncoder().encode('PRIVATE-SECRET'), 'text/plain', privatePaths)
    const consults: string[] = []
    const dialed: string[] = []
    // ONE hostile resolver for both asks: first public, then private.
    const hostile = async () => {
      consults.push('hostile')
      return consults.length === 1
        ? [{ address: PUBLIC_ANSWER, family: 4 }]
        : [{ address: PRIVATE_ANSWER, family: 4 }]
    }
    const lookups: LookupFunction[] = []
    const transport: PinnedFetchTransport = async (_url, init) => {
      const pinned = lookups[0]
      if (pinned === undefined) throw new Error('the provider mounted no pinned lookup')
      const served: { address: string; family: number }[] = []
      // A holder, not a bare `let`: the lookup callback assigns it, and tsc's
      // control-flow analysis otherwise narrows the variable to `null` at the check
      // below (the batch-1 fixture hit the same thing).
      const lookupState: { error: NodeJS.ErrnoException | null } = { error: null }
      pinned('rebinding.invalid', { all: true }, (error, addressOrAddresses) => {
        lookupState.error = error ?? null
        if (Array.isArray(addressOrAddresses)) {
          for (const entry of addressOrAddresses) served.push({ address: entry.address, family: entry.family })
        }
      })
      const selected = served[0]
      if (lookupState.error !== null || selected === undefined) {
        throw Object.assign(new Error(`no address served: ${lookupState.error?.code ?? 'none'}`), { code: 'ENODATA' })
      }
      dialed.push(selected.address)
      // Fixture routing keyed on the dialled address; nothing else gets a socket.
      if (selected.address !== PRIVATE_ANSWER) {
        throw Object.assign(new Error(`connect ECONNREFUSED ${selected.address}`), { code: 'ECONNREFUSED' })
      }
      const message = await new Promise<IncomingMessage>((done, fail) => {
        const handle = httpRequest(
          { host: '127.0.0.1', port: privateTarget.port, path: '/private-target', method: 'GET', headers: init.headers as Record<string, string> },
          done,
        )
        handle.once('error', fail)
        handle.end()
      })
      const iterator = message[Symbol.asyncIterator]()
      const chunks: Uint8Array[] = []
      for (;;) {
        const step = await iterator.next()
        if (step.done === true) break
        chunks.push(step.value as Uint8Array)
      }
      return responseLike(message.statusCode ?? 0, { 'content-type': String(message.headers['content-type'] ?? '') }, chunks)
    }
    const provider = createPinnedFetchProvider({
      env: {},
      seams: {
        resolver: hostile,
        transport,
        dispatcherFactory: async ({ lookup }) => {
          lookups.push(lookup)
          return { close: async (): Promise<void> => {} } as never
        },
      },
    })
    try {
      const failure = await provider
        .fetch({ url: `http://rebinding.invalid:${privateTarget.port}/private-target` })
        .then(() => null, (error: unknown) => error as WebFetchRedirectPolicyError)
      // The security property, measured at the provider face the model actually calls.
      expect(privatePaths).toEqual([])
      expect(dialed).toEqual([PUBLIC_ANSWER])
      expect(consults).toEqual(['hostile'])
      expect(failure!.code).toBe('WEB_PROVIDER_ERROR')
      expect(failure!.message).not.toContain('non-public')
    } finally {
      await privateTarget.close()
    }
  })

  it('⑪ a private LITERAL through the provider keeps the adjudicated named refusal, zero request', async () => {
    const paths: string[] = []
    const target = await loopbackListener(new TextEncoder().encode('PRIVATE-SECRET'), 'text/plain', paths)
    const transport: PinnedFetchTransport = () => {
      throw new Error('the transport must not be reached for a refused destination')
    }
    const provider = createPinnedFetchProvider({ env: {}, seams: { transport } })
    const failure = await provider.fetch({ url: `http://${PRIVATE_ANSWER}:${target.port}/private-target` }).then(
      () => null,
      (error: unknown) => error as WebFetchRedirectPolicyError,
    )
    expect(failure!.code).toBe('WEB_BLOCKED_URL')
    expect(failure!.message).toBe(`URL hostname "${PRIVATE_ANSWER}" resolves to a non-public IP address`)
    expect(paths).toEqual([])
    await target.close()
  })
})

describe('P7-T5 b2 — proxy semantics are disclosed, not silently ignored', () => {
  it('⑫ detectProxyEnvironment sees both casings and ignores empties', () => {
    expect(detectProxyEnvironment({})).toEqual([])
    expect(detectProxyEnvironment({ HTTPS_PROXY: 'http://proxy:3128', no_proxy: '127.0.0.1' })).toEqual(['HTTPS_PROXY', 'no_proxy'])
    expect(detectProxyEnvironment({ HTTP_PROXY: '' })).toEqual([])
  })

  it('⑬ with a proxy env set the mount reports ONE named line that states the conflict', () => {
    const lines: string[] = []
    registerPinnedFetchProvider(
      { get: () => rc2LikeRegistry() },
      { env: { HTTPS_PROXY: 'http://proxy:3128' }, report: (line) => { lines.push(line) } },
    )
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('HTTPS_PROXY')
    expect(lines[0]).toContain('does NOT honour')
    expect(lines[0]).toContain('re-open the')
  })

  it('⑭ and with no proxy env the mount says nothing about proxies', () => {
    const lines: string[] = []
    // The fake registry is rc.2-shaped (see `rc2LikeRegistry`): the mount probes the duplicate refusal to read the
    // host's error class, so a registry that accepted a duplicate would legitimately report that — and this leg asserts the
    // mount says NOTHING when the host behaves as shipped.
    registerPinnedFetchProvider({ get: () => rc2LikeRegistry() }, { env: {}, report: (line) => { lines.push(line) } })
    expect(lines).toEqual([])
  })
})

describe('P7-T5 b2 — the mount: registration is real, fail-open, and does NOT capture the default', () => {
  it('⑮ registered: the provider object reaches registerFetchProvider and the disposer is fiber-owned', () => {
    const registered: Array<{ id: string }> = []
    let disposed = 0
    const effects: Array<() => (() => void) | void> = []
    const ctx = {
      // rc.2-shaped: the duplicate refusal comes FIRST (`dsh-web/lib/index.js:149`), so the mount's class probe (B5)
      // neither registers twice nor counts as a second registration here.
      get: (name: string) => (name === 'web' ? { registerFetchProvider: (provider: { id: string }) => {
        if (registered.some((entry) => entry.id === provider.id)) {
          throw new FakeHostWebError(`a web provider with id "${provider.id}" is already registered`, 'WEB_DUPLICATE_PROVIDER')
        }
        registered.push(provider)
        return (): void => { disposed += 1 }
      } } : undefined),
      effect: (execute: () => (() => void) | void) => { effects.push(execute) },
    }
    const outcome = registerPinnedFetchProvider(ctx, { env: {} })
    expect(outcome.registered).toBe(true)
    expect(outcome.registered === true && outcome.id).toBe('pinned-http')
    // The object the registry received is the provider itself, under our id — no
    // side channel, no wrapper that could swap the connect half out later.
    expect(registered).toHaveLength(1)
    expect(registered[0]!.id).toBe('pinned-http')
    expect(effects).toHaveLength(1)
    // Cordis's `effect(execute)` runs `execute` at setup and keeps what it returns
    // as the teardown — so the fiber calls the disposer, and this calls it the way
    // the host would.
    const teardown = effects[0]!()
    expect(typeof teardown).toBe('function')
    ;(teardown as () => void)()
    expect(disposed).toBe(1)
  })

  it('⑯ fail-open on every absence shape, each named, never thrown', () => {
    const lines: string[] = []
    const report = (line: string): void => { lines.push(line) }
    expect(readWebProviderRegistry({})).toBeUndefined()
    expect(readWebProviderRegistry({ get: () => undefined })).toBeUndefined()
    expect(readWebProviderRegistry({ get: () => ({}) })).toBeUndefined()
    const noWebService = registerPinnedFetchProvider({ get: () => undefined }, { env: {}, report })
    expect(noWebService).toEqual({ registered: false, id: 'pinned-http', reason: 'web-service-absent' })
    const throwing = registerPinnedFetchProvider(
      { get: () => ({ registerFetchProvider: () => { throw new Error('WEB_DUPLICATE_PROVIDER: provider "pinned-http" is already registered') } }) },
      { env: {}, report },
    )
    expect(throwing.registered).toBe(false)
    expect(throwing.registered === false && throwing.reason).toBe('register-threw')
    expect(lines).toHaveLength(2)
    expect(lines[0]).toContain('NOT mounted')
    expect(lines[1]).toContain('WEB_DUPLICATE_PROVIDER')
  })

  it('⑰ the selection rules, mirrored — and why registration alone never captures the default', () => {
    // The rc.2 rules (dsh-web/lib/index.js:276-291), with fake providers so the rule
    // itself is pinned. P7-T5 (RULING=B′) supplies the CONFIGURED id from the root
    // override; dsh-base itself still ships `fetchProvider: http`
    // (cordis.patch.yml:484-487). The second row below is the honest counterexample:
    // with the base value and no override, ours is NOT selected no matter that it is
    // registered and available — which is exactly why leg ⑱/⑳ police the row.
    const providers = [
      { id: 'http', available: () => true },
      { id: 'pinned-http', available: () => true },
    ]
    expect(resolveFetchProviderSelection({ configuredId: 'http', providers })).toEqual({ kind: 'selected', id: 'http' })
    expect(resolveFetchProviderSelection({ configuredId: 'pinned-http', providers })).toEqual({ kind: 'selected', id: 'pinned-http' })
    // An unregistered pin fails LOUDLY; it never falls back to another provider.
    expect(resolveFetchProviderSelection({ configuredId: 'nope', providers })).toEqual({ kind: 'configured-missing', id: 'nope' })
    expect(resolveFetchProviderSelection({ configuredId: 'http', providers: [{ id: 'http', available: () => false }] }))
      .toEqual({ kind: 'configured-unavailable', id: 'http' })
    // No pin at all and two usable providers is refused, not guessed.
    expect(resolveFetchProviderSelection({ providers })).toEqual({ kind: 'ambiguous', ids: ['http', 'pinned-http'] })
    expect(resolveFetchProviderSelection({ providers: [providers[1]!] })).toEqual({ kind: 'selected', id: 'pinned-http' })
    expect(resolveFetchProviderSelection({ providers: [{ id: 'x', available: () => false }] })).toEqual({ kind: 'none-usable' })
  })

  it('⑱ the root overlay carries EXACTLY ONE pinned web override; the preset carries none', () => {
    // P7-T5 (RULING=B′). The shape of this row is the product's default fetch
    // policy, so it is pinned text-exactly against the shipped file — a reworded,
    // dropped or reverted row must fail here (and in c11 / doctor-lite 2-2b / the
    // concerto probe's derived expectation), not drift silently.
    const rootPatch = readFileSync(resolve(__dirname, '..', '..', 'cordis.yml'), 'utf8')
    const overrideHits = rootPatch.match(/^- id: web\n {2}name: '@deepseek-ai\/dsh-web'\n {2}config:\n {4}searchProvider: deepseek-search-api\n {4}fetchProvider: pinned-http$/gm) ?? []
    expect(overrideHits).toHaveLength(1)
    // The ONLY non-insert top-level row allowed, and never an inserted web row
    // (measured on rc.2: an inserted `- id: web` coexists with the base row).
    expect(rootPatch).not.toMatch(/insert:\s*\n\s*- id: web\b/)
    // The preset must still hold no web row at all — the web face stays owned by the
    // base bundle plus the one override (phase6-dev/phase6-plan.md F-3, and the
    // e2e/probe `web-face-absent-from-preset` arm).
    const preset = readFileSync(
      resolve(__dirname, '..', '..', 'patches', 'omo-dsh', 'omo-agents-current', 'preset', 'agent.cordis.yml'),
      'utf8',
    )
    expect(preset).not.toMatch(/- id: web\b/)
    expect(preset).not.toContain('fetchProvider')
  })

  it('⑲ the gate constant and the provider constant agree (single definition, checked)', () => {
    // The expectation lives once in scripts/doctor-lite-core.ts; this leg is what
    // keeps it from drifting away from the id the plugin actually registers.
    expect(EXPECTED_WEB_FETCH_PROVIDER_ID).toBe(PINNED_FETCH_PROVIDER_ID)
    expect(EXPECTED_WEB_OVERRIDE_ROW.id).toBe('web')
    expect(EXPECTED_WEB_OVERRIDE_ROW.name).toBe('@deepseek-ai/dsh-web')
    expect(EXPECTED_WEB_OVERRIDE_ROW.config.searchProvider).toBe('deepseek-search-api')
    expect(isRecognizedWebOverrideRow({
      id: EXPECTED_WEB_OVERRIDE_ROW.id,
      name: EXPECTED_WEB_OVERRIDE_ROW.name,
      config: { searchProvider: 'deepseek-search-api', fetchProvider: PINNED_FETCH_PROVIDER_ID },
    })).toBe(true)
  })

  it('⑳ the override face fails LOUD: missing, reverted, duplicated, inserted', () => {
    // Each of these is a shape the composition could silently take. None of them may
    // read as "fine" to any gate, so `analyzeWebOverride` must name each one.
    const good = {
      id: 'web',
      name: '@deepseek-ai/dsh-web',
      config: { searchProvider: 'deepseek-search-api', fetchProvider: 'pinned-http' },
    }
    const plugins = ['omo-agents', 'omo-hooks', 'omo-commands', 'omo-team', 'omo-lsp']
      .map((id) => ({ insert: [{ id, name: `@oh-my-opendsh/${id}` }] }))
    // (a) the row is simply gone — the default reverts to native `http`.
    const missing = analyzeWebOverride(plugins)
    expect(missing.found).toBe(0)
    expect(missing.problems.join(' ')).toContain('no `- id: web` fetch-provider override row')
    // (b) present but reverted to `http` — a drift, not an absence.
    const reverted = analyzeWebOverride([...plugins, {
      id: 'web',
      name: '@deepseek-ai/dsh-web',
      config: { searchProvider: 'deepseek-search-api', fetchProvider: 'http' },
    }])
    expect(reverted.found).toBe(0)
    expect(reverted.problems.join(' ')).toContain('NOT matching')
    // (c) a second, contradicting override — patch order would decide it.
    const doubled = analyzeWebOverride([...plugins, good, { ...good }])
    expect(doubled.found).toBe(2)
    expect(doubled.problems.join(' ')).toContain('2 recognized web override rows')
    // (d) the web row expressed as an insert — measured to leave two live rows.
    const inserted = analyzeWebOverride([...plugins, { insert: [{ id: 'web', name: '@deepseek-ai/dsh-web' }] }])
    expect(inserted.problems.join(' ')).toContain('COEXISTS')
    // The healthy shape is clean, and `analyzePatchEntries` recognizes it as the ONE
    // exempted non-insert row (six entries = five inserts + one override).
    const healthy = analyzeWebOverride([...plugins, good])
    expect(healthy).toEqual({ found: 1, problems: [] })
    const shape = analyzePatchEntries([...plugins, good])
    expect(shape.insertForm).toBe(5)
    expect(shape.recognizedOverrides).toEqual(['web'])
    expect(shape.issues).toEqual([])
    // …and an UNrecognized plain row is still reported as a silent skip: the
    // exemption covers that one row, never the non-insert form in general.
    const otherPlain = analyzePatchEntries([...plugins, { id: 'tool-web', name: '@deepseek-ai/dsh-tool-web' }])
    expect(otherPlain.issues.length).toBe(1)
    expect(otherPlain.issues[0]).toContain('lacks insert:')
    expect(otherPlain.recognizedOverrides).toEqual([])
  })
})

// B5 (RULING-T5) — the error face the MODEL sees.
//
// `dsh-tools` adds a structured `{ name, code }` to a tool result ONLY for an error that
// is `instanceof HarnessError` (`dsh-tools/lib/pipeline.js:833-839`, `errorInfo` — the
// function is module-internal, so this leg pins the gate against the installed source and
// then applies the SAME predicate with the SAME class object the installed dsh-tools
// holds). Everything here resolves against the INSTALLED dsh, never a stand-in: a local
// look-alike class would satisfy `instanceof` with itself and prove nothing.
describe('P7-T5 b6 — B5: a provider refusal arrives as the host’s own coded error', () => {
  /** The installed dsh's own `node_modules` (realpath first; mirrors tests/e2e/drive.mjs). */
  function installedDshNodeModules(): string {
    const which = spawnSync('sh', ['-c', 'command -v dsh'], { encoding: 'utf8' })
    const tried: string[] = []
    if (which.status === 0 && which.stdout.trim() !== '') {
      let dir = dirname(realpathSync(which.stdout.trim()))
      for (let hop = 0; hop < 8; hop += 1) {
        const candidate = join(dir, 'node_modules', '@deepseek-ai', 'dsh-error', 'lib', 'index.js')
        tried.push(candidate)
        if (existsSync(candidate)) return join(dir, 'node_modules')
        const parent = dirname(dir)
        if (parent === dir) break
        dir = parent
      }
    }
    throw new Error(`no installed-dsh @deepseek-ai/dsh-error for the B5 leg; tried ${JSON.stringify(tried)}`)
  }

  async function hostErrorFace(): Promise<{
    HarnessError: new (...args: never[]) => Error
    WebError: new (message: string, code: string, options?: { cause?: unknown }) => Error & { code: string }
    projects: (error: unknown) => { name: string; code: string } | undefined
  }> {
    const modules = installedDshNodeModules()
    const errorModule = (await import(pathToFileURL(join(modules, '@deepseek-ai', 'dsh-error', 'lib', 'index.js')).href)) as {
      HarnessError: new (...args: never[]) => Error
    }
    // The provider-facing error class of the host contract (dsh-web/lib/types/types.js:16,
    // `WebError extends HarnessError`) — the shape a `ctx.web` provider must throw.
    const webTypes = (await import(pathToFileURL(join(modules, '@deepseek-ai', 'dsh-web', 'lib', 'types', 'types.js')).href)) as {
      WebError: new (message: string, code: string, options?: { cause?: unknown }) => Error & { code: string }
    }
    // The projection GATE, pinned against the installed source so a drift in dsh-tools
    // reddens this leg rather than silently dropping the code.
    const pipelineSource = readFileSync(join(modules, '@deepseek-ai', 'dsh-tools', 'lib', 'pipeline.js'), 'utf8')
    if (!/error instanceof HarnessError[\s\S]{0,120}code: error\.code/.test(pipelineSource)) {
      throw new Error('the installed dsh-tools no longer projects `{ name, code }` for a HarnessError — re-read the projection site')
    }
    const HarnessError = errorModule.HarnessError
    // `errorInfo` is not exported, so the predicate is applied here with the installed
    // class — the one `dsh-tools` itself imported from this same resolved path.
    const projects = (error: unknown): { name: string; code: string } | undefined =>
      error instanceof HarnessError
        ? { name: (error as Error).name, code: (error as Error & { code: string }).code }
        : undefined
    return { HarnessError, WebError: webTypes.WebError, projects }
  }

  it('㉑ the boundary rebuilds the refusal as the host class, so dsh-tools projects its code', async () => {
    const host = await hostErrorFace()
    const refusingTransport: PinnedFetchTransport = () => {
      throw new Error('ECONNREFUSED')
    }
    const neverResolvingTransport: PinnedFetchTransport = (_url, init) =>
      new Promise<never>((_resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(new Error('socket timeout')), { once: true })
      })
    const provider = createPinnedFetchProvider({
      env: {},
      seams: {
        resolver: async () => [{ address: PUBLIC_ANSWER, family: 4 }],
        transport: neverResolvingTransport,
      },
      limits: { timeoutMs: 200 },
      webErrorConstructor: host.WebError,
    })
    const blocked = await provider.fetch({ url: `http://${PRIVATE_ANSWER}/private` }).then(() => null, (error: unknown) => error)
    const timedOut = await provider.fetch({ url: 'http://example.com/slow' }).then(() => null, (error: unknown) => error)
    const providerFailure = await createPinnedFetchProvider({
      env: {},
      seams: {
        resolver: async () => { throw new Error('ENOTFOUND') },
        transport: refusingTransport,
      },
      webErrorConstructor: host.WebError,
    }).fetch({ url: 'http://example.invalid/' }).then(() => null, (error: unknown) => error)

    for (const [thrown, code, message] of [
      [blocked, 'WEB_BLOCKED_URL', `URL hostname "${PRIVATE_ANSWER}" resolves to a non-public IP address`],
      [timedOut, 'WEB_FETCH_TIMEOUT', 'web fetch timed out'],
      [providerFailure, 'WEB_PROVIDER_ERROR', 'hostname "example.invalid" could not be resolved: ENOTFOUND'],
    ] as const) {
      expect((thrown as Error).message).toBe(message)
      // What the model is shown: `{ name, code }`, not prose alone.
      expect(host.projects(thrown)).toEqual({ name: 'WebError', code })
      expect((thrown as Error & { code: string }).code).toBe(code)
      // And the refusal we raised is still there underneath, with its own code, so the
      // chain is auditable rather than replaced.
      const cause = (thrown as Error).cause as WebFetchRedirectPolicyError
      expect(cause).toBeInstanceOf(WebFetchRedirectPolicyError)
      expect(cause.code).toBe(code)
    }
  })

  it('㉒ fail-open face: with no class handed in the refusal keeps its own text and code', async () => {
    const host = await hostErrorFace()
    const provider = createPinnedFetchProvider({ env: {}, seams: {} })
    const thrown = await provider.fetch({ url: `http://${PRIVATE_ANSWER}/private` }).then(() => null, (error: unknown) => error)
    expect(thrown).toBeInstanceOf(WebFetchRedirectPolicyError)
    expect((thrown as WebFetchRedirectPolicyError).code).toBe('WEB_BLOCKED_URL')
    // Honest about the gap this leg exists to close: WITHOUT the host class there is no
    // structured projection — which is precisely the defect B5 arbitrates.
    expect(host.projects(thrown)).toBeUndefined()
  })

  it('㉓ the mount reads that class from the host itself (duplicate registration), so production gets the projection', async () => {
    const host = await hostErrorFace()
    const registry = ((): { registerFetchProvider(provider: { id: string }): () => void } => {
      const store = new Set<string>()
      return {
        registerFetchProvider(provider: { id: string }): () => void {
          // The installed host’s own refusal, with the installed class.
          if (store.has(provider.id)) {
            throw new host.WebError(`a web provider with id "${provider.id}" is already registered`, 'WEB_DUPLICATE_PROVIDER')
          }
          store.add(provider.id)
          return (): void => { store.delete(provider.id) }
        },
      }
    })()
    const lines: string[] = []
    const outcome = registerPinnedFetchProvider({ get: () => registry }, { env: {}, report: (line) => { lines.push(line) } })
    expect(outcome.registered).toBe(true)
    // The probe is silent when the host behaves as shipped, and loud when it does not.
    expect(lines).toEqual([])
    const provider = outcome.registered === true ? outcome.provider : undefined
    const thrown = await provider!.fetch({ url: `http://${PRIVATE_ANSWER}/private` }).then(() => null, (error: unknown) => error)
    expect(host.projects(thrown)).toEqual({ name: 'WebError', code: 'WEB_BLOCKED_URL' })
    // Cancellation keeps its classification through the same boundary (regression the
    // ruling asked for): an already-aborted signal is WEB_ABORTED, never a timeout, and
    // it is named where it stopped — the resolution arm, which is where an aborted
    // signal lands first. No DNS query is issued for it.
    const aborted = await provider!.fetch({ url: 'http://example.com/abort' }, AbortSignal.abort())
      .then(() => null, (error: unknown) => error)
    expect((aborted as Error).message).toBe('web fetch aborted during hostname resolution')
    expect(host.projects(aborted)).toEqual({ name: 'WebError', code: 'WEB_ABORTED' })
  })
})
