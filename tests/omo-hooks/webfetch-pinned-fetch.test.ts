// P7-T5 第一段 — the pinned-fetch core: the address set the POLICY gate validated
// is the address set the CONNECTION dials (tests/e2e 未新增场景；this file is the
// unit/fixture half of the SSRF DNS-rebinding closure).
//
// WHY A SEPARATE FILE (and why it lives next to the guard's suite)
// ───────────────────────────────────────────────────────────────
// The guard's own suite (`webfetch-redirect-guard.test.ts`, legs ⑤/⑥) proves the
// pinning of the guard's PROBE transport. The residual that suite registers —
// RESIDUALS (ii) — is the OTHER half: once a PUBLIC hostname passes the gate, the
// native rc.2 fetch provider resolves that hostname AGAIN through its own
// unpinned lookup, so a public→private DNS REBINDING still re-points the real
// fetch. `src/services/webfetch-pinned-fetch.ts` is the connect-half that closes
// it, and this file is its contract: one answer set per hop, feeding BOTH the
// verdict and the socket, with nothing in between that can ask DNS again.
//
// THE FIXTURE (and why it is built this way)
// ───────────────────────────────────────────
// A rebinding fixture needs three things at once: a resolver that answers PUBLIC
// first and PRIVATE second, a private endpoint whose reachability is COUNTED, and
// zero real egress. Measured on this host before writing it: a plain TCP connect
// to `192.0.2.1` (RFC 5737 TEST-NET-1) actually CONNECTED in 2 ms, and a listener
// bound to the loopback alias `127.0.0.9` received NOTHING (something on the host
// answers all of 127/8). So this fixture never dials a non-loopback address and
// never relies on a loopback alias:
//
//   * both endpoints are real `node:http` servers literally bound to 127.0.0.1
//     (the public decoy and the private target, separate ports, separate counters);
//   * the REBINDING lives in the injected resolver: consult #1 answers the public
//     `192.0.2.1`, consult #2 would answer the private `127.0.0.1`;
//   * the ROUTING table is the fixture's stand-in for the IP layer and is keyed by
//     the address the connection layer ASKED FOR: the private answer routes to the
//     private listener, the public answer routes to the public decoy, anything else
//     → ECONNREFUSED with NO socket.
//
// So "the private endpoint received 0 requests" is a measured counter, and the
// ONLY way to raise it is for the connect path to ask for a private address —
// which is exactly the defect. Leg ② proves that counter is not vacuous by
// running the SAME network through an unpinned connect: there the private target
// really is hit. Leg ⑭ proves with a real undici `Agent` + real fetch (loopback,
// the guard ⑥ precedent) that the pinned lookup really is what undici's connect
// consults, i.e. the routing table stands in for routing only, not for pinning.
//
// The `.ts` import extension is load-bearing (Node 24 type-stripping, plugin
// index.ts) — same as every other suite in this directory.
import { createServer, request as httpRequest } from 'node:http'
import type { IncomingMessage } from 'node:http'
import type { AddressInfo, LookupFunction } from 'node:net'
import { describe, expect, it } from 'vitest'
import {
  WebFetchRedirectPolicyError,
  createPinnedDispatcher,
  createUndiciPinnedDispatcher,
  isPublicIpAddress,
  createPinnedLookup,
  type PinnedDispatcherFactory,
  type RedirectLookupLike,
  type WebFetchRedirectDispatcher,
} from '../../patches/omo-dsh/omo-hooks/src/hooks/webfetch-redirect-guard.ts'
import {
  PINNED_FETCH_DEFAULT_LIMITS,
  WEB_FETCH_MAX_URL_LENGTH,
  fetchWithPinnedAddresses,
  pinnedFetchUndiciTransport,
  type PinnedFetchResponseLike,
  type PinnedFetchTransport,
} from '../../patches/omo-dsh/omo-hooks/src/services/webfetch-pinned-fetch.ts'

/**
 * The fixture's PUBLIC answer. It must be an address the classifier calls
 * globally reachable unicast, and the first revision of this file picked
 * `192.0.2.1` (RFC 5737 TEST-NET-1) — leg ① turned out RED, because the guard's
 * reconciled range table blocks the TEST-NET documentation ranges (ipaddr.js 2.5.0
 * does not call them unicast either, so native agrees). `93.184.216.34` is the
 * unicast address the guard suite already uses as its public DNS answer.
 */
const PUBLIC_ANSWER = '93.184.216.34'

/** The private address the rebinding wants to reach — the fixture rule: loopback only. */
const PRIVATE_ANSWER = '127.0.0.1'

/**
 * Drive a `node:dns`-shaped lookup the way a connector does (the guard suite's
 * `driveLookup`, same contract): the lookup IS the surface that decides which
 * address the socket reaches, so it is what the pinning is observed through.
 */
async function driveLookup(
  pinned: LookupFunction,
  hostname: string,
  options: { readonly family?: number | 'IPv4' | 'IPv6'; readonly all?: boolean },
): Promise<{
  readonly error: NodeJS.ErrnoException | null
  readonly addresses: readonly { address: string; family: number }[]
}> {
  const results: Array<{ error: NodeJS.ErrnoException | null; addresses: readonly { address: string; family: number }[] }> = []
  pinned(hostname, options, (error, addressOrAddresses, _family) => {
    const list = Array.isArray(addressOrAddresses)
      ? addressOrAddresses.map((entry) => ({ address: entry.address, family: entry.family }))
      : typeof addressOrAddresses === 'string' && addressOrAddresses.length > 0
        ? [{ address: addressOrAddresses, family: typeof _family === 'number' ? _family : 4 }]
        : []
    results.push({ error, addresses: list })
  })
  // A pinned lookup answers synchronously; an unpinned one resolves through a
  // promise, so give the callback its ticks before declaring it never came.
  for (let tick = 0; results.length === 0 && tick < 5; tick += 1) {
    await new Promise((resolve) => setImmediate(resolve))
  }
  expect(results).toHaveLength(1)
  return results[0]!
}

/** Wrap an array of byte chunks as the response shape the transport must return. */
function responseLike(
  status: number,
  headers: Readonly<Record<string, string>>,
  chunks: readonly string[],
  hooks?: { readonly onSecondRead?: () => Promise<never> },
): PinnedFetchResponseLike {
  const bytes = chunks.map((chunk) => new TextEncoder().encode(chunk))
  let index = 0
  const reader = {
    read: async (): Promise<{ done: boolean; value?: Uint8Array }> => {
      if (index === 1 && hooks?.onSecondRead !== undefined) await hooks.onSecondRead()
      if (index >= bytes.length) return { done: true }
      const value = bytes[index]!
      index += 1
      return { done: false, value }
    },
    cancel: async (): Promise<void> => {},
  }
  return {
    status,
    headers: { get: (name: string): string | null => headers[name.toLowerCase()] ?? null },
    body: { getReader: () => reader, cancel: async (): Promise<void> => {} },
  }
}

/** A real `node:http` message, projected onto the transport's response shape. */
function messageToResponseLike(message: IncomingMessage): PinnedFetchResponseLike {
  const iterator = message[Symbol.asyncIterator]()
  return {
    status: message.statusCode ?? 0,
    headers: {
      get: (name: string): string | null => {
        const value = message.headers[name.toLowerCase()]
        return Array.isArray(value) ? value.join(', ') : (value ?? null)
      },
    },
    body: {
      getReader: () => ({
        read: async (): Promise<{ done: boolean; value?: Uint8Array }> => {
          const step = await iterator.next()
          return step.done === true ? { done: true } : { done: false, value: step.value as Uint8Array }
        },
        cancel: async (): Promise<void> => {
          await iterator.return?.(undefined)
        },
      }),
      cancel: async (): Promise<void> => {
        message.destroy()
      },
    },
  }
}

/** One fixture endpoint: a real 127.0.0.1 listener plus its request counter. */
interface FixtureEndpoint {
  readonly port: number
  readonly paths: string[]
  close(): Promise<void>
}

/** Serve GET requests on loopback and remember every path that arrived. */
async function loopbackEndpoint(
  responder: (path: string, response: import('node:http').ServerResponse) => void,
  paths: string[],
): Promise<FixtureEndpoint> {
  const server = createServer((request, response) => {
    paths.push(request.url ?? '')
    responder(request.url ?? '', response)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as AddressInfo).port
  return {
    port,
    paths,
    close: () => new Promise<void>((resolve) => { server.close(() => resolve()) }),
  }
}

/**
 * The fixture's routing table + connect layer. It asks the dispatcher's OWN
 * pinned lookup (the one the implementation handed the factory) what to dial, and
 * routes THAT address; when no pinned lookup was handed over — the unpinned shape
 * this whole task is about — it falls back to the hostile resolver, exactly like
 * an rc.2 connect that resolves for itself. That is what gives this fixture its
 * teeth against both failure modes: a re-resolution at connect AND a dropped pin.
 */
interface NetworkFixture {
  readonly transport: PinnedFetchTransport
  /** Every address the connect layer asked to dial, in order. */
  readonly dialed: string[]
  /** Hops where NO pinned lookup existed, so the fixture had to resolve itself. */
  readonly unpinnedHops: string[]
}

function networkTransport(options: {
  readonly routes: ReadonlyMap<string, { readonly host: string; readonly port: number }>
  readonly lookups: readonly LookupFunction[]
  readonly hostileResolver: RedirectLookupLike
}): NetworkFixture {
  const dialed: string[] = []
  const unpinnedHops: string[] = []
  const transport: PinnedFetchTransport = async (url, init) => {
    const hop = dialed.length
    const hostname = new URL(url).hostname
    let addresses: readonly { address: string; family: number }[]
    const pinned = options.lookups[hop]
    if (pinned === undefined) {
      unpinnedHops.push(hostname)
      addresses = await options.hostileResolver(hostname, { all: true, order: 'verbatim' })
    } else {
      const driven = await driveLookup(pinned, hostname, { all: true })
      if (driven.error !== null) throw driven.error
      addresses = driven.addresses
    }
    const selected = addresses[0]
    if (selected === undefined) {
      throw Object.assign(new Error(`no address served for ${hostname}`), { code: 'ENODATA' })
    }
    dialed.push(selected.address)
    const route = options.routes.get(selected.address)
    if (route === undefined) {
      // Nothing in this fixture's network lives at that address: refuse WITHOUT
      // opening a socket. A real dial of a validated public answer would be real
      // egress (measured: this host even answers TEST-NET), and the fixture rule
      // is loopback only, so the refusal below stands in for "no private host is
      // there" — which is exactly the security property being asserted.
      throw Object.assign(new Error(`connect ECONNREFUSED ${selected.address}`), { code: 'ECONNREFUSED' })
    }
    const path = new URL(url).pathname
    const message = await new Promise<IncomingMessage>((resolve, reject) => {
      const request = httpRequest(
        { host: route.host, port: route.port, path, method: 'GET', headers: init.headers },
        resolve,
      )
      request.once('error', reject)
      init.signal.addEventListener('abort', () => request.destroy(new Error('aborted by signal')), { once: true })
      request.end()
    })
    return messageToResponseLike(message)
  }
  return { transport, dialed, unpinnedHops }
}

/** A dispatcher factory that records the pinned lookup and every created/closed hop. */
function recordingFactory(): {
  readonly factory: PinnedDispatcherFactory
  readonly lookups: LookupFunction[]
  readonly dispatchers: WebFetchRedirectDispatcher[]
  created: number
  closed: number
} {
  const lookups: LookupFunction[] = []
  const dispatchers: WebFetchRedirectDispatcher[] = []
  const state = {
    lookups,
    dispatchers,
    created: 0,
    closed: 0,
    factory: async ({ lookup }: { readonly lookup: LookupFunction }): Promise<WebFetchRedirectDispatcher> => {
      state.created += 1
      lookups.push(lookup)
      const dispatcher = {
        close: async (): Promise<void> => {
          state.closed += 1
        },
      } as unknown as WebFetchRedirectDispatcher
      dispatchers.push(dispatcher)
      return dispatcher
    },
  }
  return state
}

/** A resolver that answers PUBLIC once and PRIVATE on every later consult. */
function rebindingResolver(consults: string[]): RedirectLookupLike {
  return async (hostname: string) => {
    consults.push(hostname)
    return consults.length === 1
      ? [{ address: PUBLIC_ANSWER, family: 4 }]
      : [{ address: PRIVATE_ANSWER, family: 4 }]
  }
}

const PUBLIC_DNS: RedirectLookupLike = async () => [{ address: PUBLIC_ANSWER, family: 4 }]

describe('P7-T5 pinned-fetch — the fixture premise', () => {
  it('① the fixture’s public answer is PUBLIC and its private answer is refused by the classifier', () => {
    // If this ever drifts, every rebinding leg below silently stops meaning
    // anything, so the premise itself is pinned.
    expect(isPublicIpAddress(PUBLIC_ANSWER)).toBe(true)
    expect(isPublicIpAddress(PRIVATE_ANSWER)).toBe(false)
  })
})

describe('P7-T5 pinned-fetch — the rebinding class (校验与连接同址)', () => {
  it('② public→private rebinding reaches the private endpoint ZERO times', async () => {
    const privatePaths: string[] = []
    const privateTarget = await loopbackEndpoint((_path, response) => {
      response.writeHead(200, { 'content-type': 'text/plain' })
      response.end('PRIVATE-SECRET')
    }, privatePaths)
    const consults: string[] = []
    const rec = recordingFactory()
    const network = networkTransport({
      // Only the PRIVATE host is in this fixture's network: dialing the public
      // answer is refused without a socket, so a green run proves the private
      // endpoint was never dialed.
      routes: new Map([[PRIVATE_ANSWER, { host: '127.0.0.1', port: privateTarget.port }]]),
      lookups: rec.lookups,
      // ONE hostile resolver behind BOTH asks — the gate's and, if the connect
      // path were unpinned, the socket's. Its first answer is public, every later
      // answer private: that is the rebinding sequence, not two separate fakes.
      hostileResolver: rebindingResolver(consults),
    })
    try {
      const failure = await fetchWithPinnedAddresses(
        `http://rebinding.invalid:${privateTarget.port}/private-target`,
        {
          resolver: rebindingResolver(consults),
          dispatcherFactory: rec.factory,
          transport: network.transport,
          limits: { timeoutMs: 5_000 },
        },
      ).then(() => null, (error: unknown) => error as WebFetchRedirectPolicyError)

      // THE assertion this task exists for: the private endpoint got nothing.
      expect(privatePaths).toEqual([])
      // The connect layer asked for the VALIDATED public address, never the
      // private answer, and never had to resolve for itself.
      expect(network.dialed).toEqual([PUBLIC_ANSWER])
      expect(network.unpinnedHops).toEqual([])
      // Exactly ONE DNS consult per hop: a second answer cannot exist to be used.
      expect(consults).toEqual(['rebinding.invalid'])
      // The pinned lookup serves only the validated set — the private address is
      // not even derivable from it.
      const served = await driveLookup(rec.lookups[0]!, 'rebinding.invalid', { all: true })
      expect(served.error).toBeNull()
      expect(served.addresses).toEqual([{ address: PUBLIC_ANSWER, family: 4 }])
      // The failure that remains is the fixture refusing the PUBLIC address, i.e.
      // a transport failure AFTER a public verdict — not a policy refusal, and
      // not the private target.
      expect(failure).toBeInstanceOf(WebFetchRedirectPolicyError)
      expect(failure!.code).toBe('WEB_PROVIDER_ERROR')
      expect(failure!.message).toContain('ECONNREFUSED')
      expect(failure!.message).not.toContain('non-public')
      expect(rec.created).toBe(1)
      expect(rec.closed).toBe(1)
    } finally {
      await privateTarget.close()
    }
  })

  it('③ NEGATIVE CONTROL: the same fixture DOES hit the private target when connect is unpinned', async () => {
    // Without this leg, leg ② could be green for a vacuous reason (an unreachable
    // private listener). Here the connect path resolves for itself — the rc.2
    // shape — and the private endpoint really is reached, so the counter works.
    const privatePaths: string[] = []
    const privateTarget = await loopbackEndpoint((_path, response) => {
      response.writeHead(200, { 'content-type': 'text/plain' })
      response.end('PRIVATE-SECRET')
    }, privatePaths)
    // The attack, reproduced: a dispatcher factory shaped like rc.2's connect, which
    // IGNORES the validated set and installs a lookup that asks the hostile resolver
    // again. The private endpoint is then reached through the very same transport, so
    // leg ②'s zero is a measured zero. The production factory must never look like
    // this one — that is what the mutation proof below pins.
    const consults: string[] = []
    const hostileResolver = rebindingResolver(consults)
    const lookups: LookupFunction[] = []
    const unpinnedFactory: PinnedDispatcherFactory = async ({ lookup: _validated }) => {
      const hostileLookup: LookupFunction = (hostname, options, callback) => {
        void hostileResolver(hostname, { all: true, order: 'verbatim' }).then(
          (entries) => {
            if (options.all === true) {
              callback(null, entries.map((entry) => ({ address: entry.address, family: entry.family })))
              return
            }
            callback(null, entries[0]!.address, entries[0]!.family)
          },
          (error: unknown) => callback(error as NodeJS.ErrnoException, '', 0),
        )
      }
      lookups.push(hostileLookup)
      return { close: async (): Promise<void> => {} } as unknown as WebFetchRedirectDispatcher
    }
    const network = networkTransport({
      routes: new Map([[PRIVATE_ANSWER, { host: '127.0.0.1', port: privateTarget.port }]]),
      lookups,
      hostileResolver,
    })
    try {
      const result = await fetchWithPinnedAddresses(
        `http://rebinding.invalid:${privateTarget.port}/private-target`,
        {
          // The gate itself is satisfied: its FIRST answer is the public one.
          resolver: hostileResolver,
          dispatcherFactory: unpinnedFactory,
          transport: network.transport,
          limits: { timeoutMs: 5_000 },
        },
      )
      expect(result.statusCode).toBe(200)
      // One consult for the gate, a SECOND for the connect, and the private
      // listener recorded the request that the second answer pointed at.
      expect(consults).toEqual(['rebinding.invalid', 'rebinding.invalid'])
      expect(network.dialed).toEqual([PRIVATE_ANSWER])
      expect(privatePaths).toEqual(['/private-target'])
    } finally {
      await privateTarget.close()
    }
  })

  it('④ the transport is handed the SAME dispatcher the validated set built', async () => {
    const rec = recordingFactory()
    const handed: WebFetchRedirectDispatcher[] = []
    const transport: PinnedFetchTransport = async (_url, init) => {
      handed.push(init.dispatcher)
      return responseLike(200, { 'content-type': 'text/plain' }, ['ok'])
    }
    const result = await fetchWithPinnedAddresses('http://example.com/page', {
      resolver: PUBLIC_DNS,
      dispatcherFactory: rec.factory,
      transport,
    })
    expect(result.connectedAddressSets).toEqual([[{ address: PUBLIC_ANSWER, family: 4 }]])
    expect(handed).toEqual(rec.dispatchers)
  })
})

describe('P7-T5 pinned-fetch — no regression on the normal paths', () => {
  it('⑤ a public page is fetched over a real socket, bytes and content-type intact', async () => {
    const publicPaths: string[] = []
    const publicDecoy = await loopbackEndpoint((_path, response) => {
      response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' })
      response.end('PUBLIC-PAGE')
    }, publicPaths)
    const rec = recordingFactory()
    const network = networkTransport({
      routes: new Map([[PUBLIC_ANSWER, { host: '127.0.0.1', port: publicDecoy.port }]]),
      lookups: rec.lookups,
      hostileResolver: rebindingResolver([]),
    })
    try {
      const result = await fetchWithPinnedAddresses(`http://public.invalid:${publicDecoy.port}/page`, {
        resolver: PUBLIC_DNS,
        dispatcherFactory: rec.factory,
        transport: network.transport,
      })
      expect(result.statusCode).toBe(200)
      expect(result.contentType).toBe('text/plain; charset=utf-8')
      expect(new TextDecoder().decode(result.bodyBytes)).toBe('PUBLIC-PAGE')
      expect(result.truncatedByBytes).toBe(false)
      expect(result.redirectCount).toBe(0)
      expect(publicPaths).toEqual(['/page'])
      expect(network.dialed).toEqual([PUBLIC_ANSWER])
      expect(rec.created).toBe(1)
      expect(rec.closed).toBe(1)
    } finally {
      await publicDecoy.close()
    }
  })

  it('⑥ a same-origin redirect is followed, gated once per hop, and each hop is pinned', async () => {
    const publicPaths: string[] = []
    const publicDecoy = await loopbackEndpoint((path, response) => {
      if (path === '/start') {
        response.writeHead(302, { location: '/final' })
        response.end()
        return
      }
      response.writeHead(200, { 'content-type': 'text/plain' })
      response.end('FINAL-PAGE')
    }, publicPaths)
    const consults: string[] = []
    const rec = recordingFactory()
    const network = networkTransport({
      routes: new Map([[PUBLIC_ANSWER, { host: '127.0.0.1', port: publicDecoy.port }]]),
      lookups: rec.lookups,
      hostileResolver: rebindingResolver([]),
    })
    try {
      const result = await fetchWithPinnedAddresses(`http://public.invalid:${publicDecoy.port}/start`, {
        resolver: async (hostname, options) => {
          consults.push(hostname)
          return PUBLIC_DNS(hostname, options)
        },
        dispatcherFactory: rec.factory,
        transport: network.transport,
      })
      expect(result.statusCode).toBe(200)
      expect(result.redirectCount).toBe(1)
      expect(new TextDecoder().decode(result.bodyBytes)).toBe('FINAL-PAGE')
      expect(publicPaths).toEqual(['/start', '/final'])
      // One resolution AND one pinned dispatcher per hop, each closed.
      expect(consults).toEqual(['public.invalid', 'public.invalid'])
      expect(rec.created).toBe(2)
      expect(rec.closed).toBe(2)
      expect(result.connectedAddressSets).toHaveLength(2)
    } finally {
      await publicDecoy.close()
    }
  })

  it('⑦ a cross-origin redirect is refused BEFORE the new origin is dialed', async () => {
    const calls: string[] = []
    const transport: PinnedFetchTransport = async (url) => {
      calls.push(url)
      return responseLike(302, { location: 'http://other.invalid:8080/x' }, [])
    }
    const failure = await fetchWithPinnedAddresses('http://example.com/start', {
      resolver: PUBLIC_DNS,
      transport,
    }).then(() => null, (error: unknown) => error as WebFetchRedirectPolicyError)
    expect(calls).toEqual(['http://example.com/start'])
    expect(failure!.code).toBe('WEB_REDIRECT_BLOCKED')
    // Native's sentence VERBATIM (the guard keeps it for the same reason).
    expect(failure!.message).toBe(
      'cross-origin redirect to http://other.invalid:8080 is not followed automatically; retry against that URL directly',
    )
  })

  it('⑧ the hop cap refuses with native’s sentence, per-hop dispatchers closed', async () => {
    const rec = recordingFactory()
    const transport: PinnedFetchTransport = () => Promise.resolve(responseLike(302, { location: '/loop' }, []))
    const failure = await fetchWithPinnedAddresses('http://example.com/loop', {
      resolver: PUBLIC_DNS,
      dispatcherFactory: rec.factory,
      transport,
      limits: { maxRedirects: 1 },
    }).then(() => null, (error: unknown) => error as WebFetchRedirectPolicyError)
    expect(failure!.code).toBe('WEB_REDIRECT_BLOCKED')
    expect(failure!.message).toBe('exceeded the maximum of 1 redirects')
    expect(rec.created).toBe(2)
    expect(rec.closed).toBe(2)
  })

  it('⑨ a redirect without Location keeps native’s provider sentence', async () => {
    const failure = await fetchWithPinnedAddresses('http://example.com/start', {
      resolver: PUBLIC_DNS,
      transport: () => Promise.resolve(responseLike(302, {}, [])),
    }).then(() => null, (error: unknown) => error as WebFetchRedirectPolicyError)
    expect(failure!.code).toBe('WEB_PROVIDER_ERROR')
    expect(failure!.message).toBe('redirect response (HTTP 302) without a Location header')
  })

  it('⑩ the timeout budget is a named timeout, not transport noise', async () => {
    const transport: PinnedFetchTransport = (_url, init) =>
      new Promise<never>((_resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(new Error('socket timeout')), { once: true })
      })
    const failure = await fetchWithPinnedAddresses('http://example.com/slow', {
      resolver: PUBLIC_DNS,
      transport,
      limits: { timeoutMs: 50 },
    }).then(() => null, (error: unknown) => error as WebFetchRedirectPolicyError)
    expect(failure!.code).toBe('WEB_FETCH_TIMEOUT')
    expect(failure!.message).toBe('web fetch timed out')
  })

  it('⑪ a caller abort stays a cancellation, even mid-body (never misread as a timeout)', async () => {
    // (a) aborted before the hop: the resolution arm.
    const controller = new AbortController()
    controller.abort()
    const early = await fetchWithPinnedAddresses('http://example.com/page', {
      resolver: PUBLIC_DNS,
      signal: controller.signal,
      transport: () => Promise.resolve(responseLike(200, {}, ['x'])),
    }).then(() => null, (error: unknown) => error as WebFetchRedirectPolicyError)
    expect(early!.code).toBe('WEB_ABORTED')
    expect(early!.message).toBe('web fetch aborted during hostname resolution')

    // (b) aborted while the body was still streaming, with a generous timeout so
    // ONLY the caller can be the cause. A merged-signal classification would
    // report WEB_FETCH_TIMEOUT here.
    const bodyController = new AbortController()
    const slowBody = responseLike(200, { 'content-type': 'text/plain' }, ['first', 'second'], {
      onSecondRead: async () => {
        bodyController.abort()
        throw Object.assign(new Error('aborted'), { name: 'AbortError' })
      },
    })
    const late = await fetchWithPinnedAddresses('http://example.com/page', {
      resolver: PUBLIC_DNS,
      signal: bodyController.signal,
      transport: () => Promise.resolve(slowBody),
      limits: { timeoutMs: 30_000 },
    }).then(() => null, (error: unknown) => error as WebFetchRedirectPolicyError)
    expect(late!.code).toBe('WEB_ABORTED')
    expect(late!.message).toBe('web fetch aborted')
  })

  it('⑫ a DNS failure and an empty answer set stay named refusals (fail-closed)', async () => {
    const privatePaths: string[] = []
    const privateTarget = await loopbackEndpoint((_path, response) => response.end('nope'), privatePaths)
    const resolverThrows: RedirectLookupLike = async () => {
      throw Object.assign(new Error('queryResolver ESERVFAIL'), { code: 'ESERVFAIL' })
    }
    const resolverEmpty: RedirectLookupLike = async () => []
    const transport: PinnedFetchTransport = () => Promise.resolve(responseLike(200, {}, ['x']))
    const failureA = await fetchWithPinnedAddresses(`http://broken.invalid:${privateTarget.port}/x`, {
      resolver: resolverThrows,
      transport,
    }).then(() => null, (error: unknown) => error as WebFetchRedirectPolicyError)
    expect(failureA!.code).toBe('WEB_PROVIDER_ERROR')
    expect(failureA!.message).toContain('hostname "broken.invalid" could not be resolved')
    const failureB = await fetchWithPinnedAddresses('http://empty.invalid/x', {
      resolver: resolverEmpty,
      transport,
    }).then(() => null, (error: unknown) => error as WebFetchRedirectPolicyError)
    expect(failureB!.message).toBe('hostname "empty.invalid" resolved to no addresses')
    expect(privatePaths).toEqual([])
    await privateTarget.close()
  })

  it('⑬ the adjudicated-private refusals are kept, named, and zero-request', async () => {
    const privatePaths: string[] = []
    const privateTarget = await loopbackEndpoint((_path, response) => response.end('PRIVATE-SECRET'), privatePaths)
    const transport: PinnedFetchTransport = () => Promise.resolve(responseLike(200, {}, ['x']))
    // (a) a private LITERAL keeps the guard's exact sentence.
    const literal = await fetchWithPinnedAddresses(`http://${PRIVATE_ANSWER}:${privateTarget.port}/private-target`, {
      transport,
    }).then(() => null, (error: unknown) => error as WebFetchRedirectPolicyError)
    expect(literal!.code).toBe('WEB_BLOCKED_URL')
    expect(literal!.message).toBe(`URL hostname "${PRIVATE_ANSWER}" resolves to a non-public IP address`)
    // (b) a MIXED set refuses the whole set, before any dial.
    const mixed: RedirectLookupLike = async () => [
      { address: PUBLIC_ANSWER, family: 4 },
      { address: '10.0.0.5', family: 4 },
    ]
    const mixedFailure = await fetchWithPinnedAddresses(`http://mixed.invalid:${privateTarget.port}/x`, {
      resolver: mixed,
      transport,
    }).then(() => null, (error: unknown) => error as WebFetchRedirectPolicyError)
    expect(mixedFailure!.message).toBe('URL hostname "mixed.invalid" resolves to a non-public IP address')
    expect(privatePaths).toEqual([])
    await privateTarget.close()
  })

  it('⑭ the byte caps keep native’s refusal and truncation semantics', async () => {
    const tooBig = await fetchWithPinnedAddresses('http://example.com/big', {
      resolver: PUBLIC_DNS,
      transport: () =>
        Promise.resolve(responseLike(200, { 'content-type': 'text/plain', 'content-length': '999999' }, ['x'])),
      limits: { maxResponseBytes: 12 },
    }).then(() => null, (error: unknown) => error as WebFetchRedirectPolicyError)
    expect(tooBig!.code).toBe('WEB_FETCH_TOO_LARGE')
    expect(tooBig!.message).toBe('response exceeds the maximum of 12 bytes')

    const cut = await fetchWithPinnedAddresses('http://example.com/stream', {
      resolver: PUBLIC_DNS,
      transport: () => Promise.resolve(responseLike(200, { 'content-type': 'text/plain' }, ['0123456789', '0123456789'])),
      limits: { maxResponseBytes: 12 },
    })
    expect(cut.bodyBytes.length).toBe(12)
    expect(cut.truncatedByBytes).toBe(true)
  })

  it('⑮ URL validation and the inherited ceiling keep native’s codes and text', async () => {
    const defaults = PINNED_FETCH_DEFAULT_LIMITS
    expect(defaults.maxRedirects).toBe(5)
    expect(defaults.maxResponseBytes).toBe(5_000_000)
    expect(defaults.timeoutMs).toBe(30_000)
    expect(WEB_FETCH_MAX_URL_LENGTH).toBe(2048)
    const tooLong = await fetchWithPinnedAddresses(`http://example.com/${'a'.repeat(2100)}`, {
      resolver: PUBLIC_DNS,
    }).then(() => null, (error: unknown) => error as WebFetchRedirectPolicyError)
    expect(tooLong!.code).toBe('WEB_INVALID_URL')
    expect(tooLong!.message).toBe('URL exceeds the maximum length of 2048')
    const scheme = await fetchWithPinnedAddresses('ftp://example.com/x', { resolver: PUBLIC_DNS }).then(
      () => null,
      (error: unknown) => error as WebFetchRedirectPolicyError,
    )
    expect(scheme!.message).toBe('unsupported URL scheme "ftp:" (only http and https are allowed)')
    const credentials = await fetchWithPinnedAddresses('http://u:p@example.com/x', { resolver: PUBLIC_DNS }).then(
      () => null,
      (error: unknown) => error as WebFetchRedirectPolicyError,
    )
    expect(credentials!.code).toBe('WEB_BLOCKED_URL')
    expect(credentials!.message).toBe('credentials in URLs are not allowed')
  })
})

describe('P7-T5 pinned-fetch — the production transport pairing, over a real socket', () => {
  it('⑯ real undici Agent + real fetch dial ONLY the pinned set (loopback, no DNS)', async () => {
    // The fixture-fidelity leg: it proves that the `lookup` the implementation
    // hands the dispatcher factory IS what undici’s connect consults, so the
    // routing table in the legs above stands in for routing only. Same shape as
    // the guard suite’s ⑥, but through `pinnedFetchUndiciTransport` — the
    // production transport of THIS module.
    const seen: string[] = []
    const server = createServer((request, response) => {
      seen.push(request.url ?? '')
      response.writeHead(200, { 'content-type': 'text/plain' })
      response.end('pinned')
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as AddressInfo).port
    const dispatcher = await createPinnedDispatcher([{ address: '127.0.0.1', family: 4 }], createUndiciPinnedDispatcher)
    try {
      const response = await pinnedFetchUndiciTransport(`http://pinned.invalid:${port}/probe`, {
        headers: { 'user-agent': 'omo-hooks-test' },
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
        dispatcher,
      })
      expect(response.status).toBe(200)
      expect(seen).toEqual(['/probe'])
      await dispatcher.close()
    } finally {
      await new Promise<void>((resolve) => { server.close(() => resolve()) })
    }
    // And the same transport with a pinned set that excludes the target fails
    // closed instead of falling back to DNS: `pinned.invalid` is unresolvable, so
    // a real resolution would fail as ENOTFOUND, never as a reach.
    const emptyDispatcher = await createPinnedDispatcher([], createUndiciPinnedDispatcher)
    try {
      await expect(
        pinnedFetchUndiciTransport(`http://pinned.invalid:${port}/late`, {
          headers: { 'user-agent': 'omo-hooks-test' },
          redirect: 'manual',
          signal: AbortSignal.timeout(10_000),
          dispatcher: emptyDispatcher,
        }),
      ).rejects.toThrow(/fetch failed|ENOTFOUND/)
      expect(seen).toEqual(['/probe'])
    } finally {
      await emptyDispatcher.close()
    }
  })
})

describe('P7-T5 pinned-fetch — review-arbitration repairs (RULING-T5 B1, B2, B4)', () => {
  // B1 (BLOCKER). The release path while the READER is locked.
  //
  // ASSERTION CALIBRE, stated so the number cannot be read as a flake margin:
  //   * the server drips 120 x 1024 B every 30 ms (>= ~3.5 s of live stream),
  //   * our own budget is `timeoutMs: 1500`,
  //   * the byte cap (4096 B) is reached after ~4 chunks, i.e. in tens of ms,
  //   * the whole `fetchWithPinnedAddresses` call — INCLUDING the per-hop
  //     `dispatcher.close()` — must return in under 800 ms.
  // Those three numbers are ordered so that only one reading is possible: a call that
  // lets `close()` wait for the unread remainder of the stream cannot finish under its
  // own 1500 ms budget, and the reviewing seat measured exactly that at 1005 ms against
  // a 1000 ms budget (`.omo/evidence/p7t5/r1-review/locked-cancel.txt`), while the
  // reader-release path returns in ~3 ms. `toBeLessThan(timeoutMs)` is the structural
  // half of the claim: the call must not consume the budget it did not use.
  it('⑰ B1: an over-long stream is released through the reader, not by waiting out the budget', async () => {
    const CHUNK_BYTES = 1024
    const CHUNKS = 120
    const TIMEOUT_MS = 1500
    const CAP_BYTES = 4096
    let streamEnded = false
    const server = createServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'text/plain' })
      let sent = 0
      const timer = setInterval(() => {
        sent += 1
        if (sent >= CHUNKS) {
          clearInterval(timer)
          streamEnded = true
          response.end()
          return
        }
        response.write('x'.repeat(CHUNK_BYTES))
      }, 30)
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as AddressInfo).port
    // A REAL undici Agent over a REAL socket, so the release and the close are the real
    // ones the defect lived in. The dial target is substituted at this seam (the
    // fixture rule is loopback only — leg ⑯ pins what the pinned lookup really dials);
    // what this leg measures is the release/close timing, nothing else.
    const loopbackLookup = createPinnedLookup([{ address: '127.0.0.1', family: 4 }])
    const closes: number[] = []
    const startedAt = Date.now()
    try {
      const result = await fetchWithPinnedAddresses(`http://example.com:${port}/drip`, {
        resolver: PUBLIC_DNS,
        limits: { maxResponseBytes: CAP_BYTES, timeoutMs: TIMEOUT_MS },
        dispatcherFactory: async (): Promise<WebFetchRedirectDispatcher> => {
          const agent = await createUndiciPinnedDispatcher({ lookup: loopbackLookup })
          // A thin delegate, not a monkey-patch: undici's own `close` re-enters the
          // instance property, and `dispatch` must stay the real one (this is what
          // makes the socket, the stream and the close the real ones).
          return {
            dispatch: (options: unknown, handler: unknown) =>
              (agent as unknown as { dispatch: (o: unknown, h: unknown) => unknown }).dispatch(options, handler),
            close: async (): Promise<void> => {
              const before = Date.now()
              await (agent as unknown as { close: () => Promise<unknown> }).close()
              closes.push(Date.now() - before)
            },
            destroy: () => (agent as unknown as { destroy: () => unknown }).destroy(),
          } as unknown as WebFetchRedirectDispatcher
        },
      })
      const elapsed = Date.now() - startedAt
      expect(result.truncatedByBytes).toBe(true)
      expect(result.bodyBytes.length).toBe(CAP_BYTES)
      // The cap was hit while the stream was still live — otherwise the leg proves
      // nothing about the release path.
      expect(streamEnded).toBe(false)
      expect(elapsed).toBeLessThan(800)
      expect(elapsed).toBeLessThan(TIMEOUT_MS)
      expect(closes).toHaveLength(1)
      // The close itself is the measured cost: it must not wait for the stream.
      expect(closes[0]).toBeLessThan(200)
    } finally {
      await new Promise<void>((resolve) => { server.close(() => resolve()) })
    }
  })

  // B2 (MAJOR). The resolution arm now sees the two causes apart.
  const hangingResolver: RedirectLookupLike = () => new Promise<never>(() => {
    // An OS lookup is not cancellable — the promise never settles, exactly the shape
    // that made the composed signal ambiguous.
  })
  const unreachableTransport: PinnedFetchTransport = () => {
    throw new Error('the connect layer must not be reached while DNS is unresolved')
  }

  it('⑱ B2: a hanging lookup that hits OUR budget is WEB_FETCH_TIMEOUT', async () => {
    const startedAt = Date.now()
    const failure = await fetchWithPinnedAddresses('http://hang.invalid/', {
      resolver: hangingResolver,
      transport: unreachableTransport,
      limits: { timeoutMs: 250 },
    }).then(() => null, (error: unknown) => error as WebFetchRedirectPolicyError)
    const elapsed = Date.now() - startedAt
    expect(failure!.code).toBe('WEB_FETCH_TIMEOUT')
    expect(failure!.message).toBe('web fetch timed out during hostname resolution')
    // Named at the budget, not after some later stage got there first.
    expect(elapsed).toBeLessThan(1500)
  })

  it('⑲ B2: the same hang with the CALLER cancelling stays a cancellation', async () => {
    const controller = new AbortController()
    const pending = fetchWithPinnedAddresses('http://hang.invalid/', {
      resolver: hangingResolver,
      transport: unreachableTransport,
      signal: controller.signal,
    }).then(() => null, (error: unknown) => error as WebFetchRedirectPolicyError)
    controller.abort()
    const failure = await pending
    expect(failure!.code).toBe('WEB_ABORTED')
    expect(failure!.message).toBe('web fetch aborted during hostname resolution')
  })

  it('⑳ B2: a caller that cancelled BEFORE the lookup is still WEB_ABORTED (never a timeout)', async () => {
    const preAborted = AbortSignal.abort()
    const failure = await fetchWithPinnedAddresses('http://hang.invalid/', {
      resolver: hangingResolver,
      transport: unreachableTransport,
      signal: preAborted,
      limits: { timeoutMs: 250 },
    }).then(() => null, (error: unknown) => error as WebFetchRedirectPolicyError)
    expect(failure!.code).toBe('WEB_ABORTED')
    expect(failure!.message).toBe('web fetch aborted during hostname resolution')
  })

  // B4 (MINOR). An unparseable Location is a named policy refusal.
  it('㉑ B4: an unparseable redirect Location is WEB_PROVIDER_ERROR, not a bare TypeError', async () => {
    const rec = recordingFactory()
    const failure = await fetchWithPinnedAddresses('http://example.com/start', {
      resolver: PUBLIC_DNS,
      dispatcherFactory: rec.factory,
      transport: () => Promise.resolve(responseLike(302, { location: 'http://[bad' }, [])),
    }).then(() => null, (error: unknown) => error as WebFetchRedirectPolicyError)
    expect(failure!.code).toBe('WEB_PROVIDER_ERROR')
    expect(failure!.message).toBe('invalid redirect Location "http://[bad" from http://example.com/start')
    // The runtime's own rejection is preserved underneath, and it is not what the
    // caller has to read.
    expect((failure!.cause as Error | undefined)?.name ?? '').toMatch(/TypeError|Error/)
    // One hop only, and its dispatcher closed.
    expect(rec.created).toBe(1)
    expect(rec.closed).toBe(1)
  })
})
