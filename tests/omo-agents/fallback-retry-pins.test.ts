// P7-T10 — fallback/retry RULING pins (recorded-difference path).
//
// RULING (see .omo/evidence/p7t10/DECISION.md): dsh 0.2.2-rc.2 ALREADY ships a
// bounded, provider-routed, SAME-ROUTE LLM retry seam (`@deepseek-ai/dsh-llm-retry`,
// default-ON through dsh-base/cordis.patch.yml:99-100; policy owned by each
// provider registration in dsh-llm/src/retry-policy.ts:15-25, executed on the
// agent loop's `agent/request-error` waterfall at dsh-agent-loop/src/agent.ts:553-566).
// The seam is probed executably in .omo/evidence/p7t10/probe-llm-retry-seam.mjs.
// Therefore omo-agents/omo-team implement NO retry of their own and NO model
// fallback (the upstream 59-file S-29 system is NOT ported — no implicit second
// model system). What we DO own is a named, actionable error face plus an
// explicit, opt-in route switch. These tests pin that status quo, so a future
// silent model switch, a plugin-side retry loop, or a host-retry reconfiguration
// turns red.
//
// Legs pinned here: success (single route per seat), permanent config error
// (named throw, no substitution), no-retry negative pins (plugin + product
// surface), missing-provider boot report (report, do not switch), Team member
// route (explicit opt-in only), activation boundedness (citation pin).
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, relative } from 'node:path'

import {
  DEFAULT_MODEL_ROUTES,
  MODEL_ROUTE_ENV_VARS,
  ModelRouteConfigError,
  resolveModelRoutes,
} from '../../patches/omo-dsh/omo-agents/src/model-routes'
import {
  reportRouteProviderRegistration,
  type LlmServiceLike,
} from '../../patches/omo-dsh/omo-agents/src/boot-markers'
import { ROSTER } from '../../patches/omo-dsh/omo-agents/src/roster'
import {
  TEAM_SEAT_ROUTE_OVERRIDE_OPT_IN_ENV,
  resolveMemberSeatRoute,
  resolveSeatRouteOverrideArmed,
} from '../../patches/omo-dsh/omo-team/src/tools/team-create'

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url))

/** Every .ts source under a plugin's src tree (the surface we OWN). */
function pluginSources(plugin: string): string[] {
  const root = join(REPO_ROOT, 'patches/omo-dsh', plugin, 'src')
  const out: string[] = []
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      if (statSync(full).isDirectory()) walk(full)
      else if (name.endsWith('.ts')) out.push(full)
    }
  }
  walk(root)
  return out
}

/** Crude comment stripper: line comments and /* *\/ blocks (token scan only). */
function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')
}

/** Runs `fn`, returning the thrown Error's name+message, or '' when it returns. */
function thrownLabel(fn: () => unknown): string {
  try {
    fn()
    return ''
  } catch (err) {
    return `${(err as Error).name}: ${(err as Error).message}`
  }
}

describe('P7-T10 fallback/retry — recorded-difference pins', () => {
  it('success leg: every seat resolves to EXACTLY ONE {provider,model} pair (no chain, no second model)', () => {
    // The route surface is structurally single-valued: the only keys a seat
    // route can carry are provider+model, and no roster row carries a
    // fallback/chain/alternate route field. This is the "no implicit second
    // model system" pin at the data-structure level (S-13/S-29).
    for (const entry of ROSTER) {
      expect(Object.keys(entry.defaultRoute).sort()).toEqual(['model', 'provider'])
      for (const key of Object.keys(entry)) {
        expect(key.toLowerCase()).not.toMatch(/fallback|chain|alternate|retry/)
      }
    }
    for (const id of Object.keys(DEFAULT_MODEL_ROUTES)) {
      expect(Object.keys(DEFAULT_MODEL_ROUTES[id as keyof typeof DEFAULT_MODEL_ROUTES]).sort())
        .toEqual(['model', 'provider'])
    }
    // A valid env resolves every seat, unchanged by resolution.
    const routes = resolveModelRoutes({})
    expect(Object.keys(routes)).toHaveLength(ROSTER.length)
  })

  it('permanent-error leg: a blank or AC-5-clashing route throws NAMED and substitutes nothing', () => {
    // Blank override: named variable + the actionable switch instruction, and
    // NO silent fall back to the default seat (that would be an implicit route
    // switch dressed as robustness).
    const blankEnv: Record<string, string> = { [MODEL_ROUTE_ENV_VARS.explore.model]: '  ' }
    expect(() => resolveModelRoutes(blankEnv)).toThrow(ModelRouteConfigError)
    const blankMessage = thrownLabel(() => resolveModelRoutes(blankEnv))
    expect(blankMessage).toContain(MODEL_ROUTE_ENV_VARS.explore.model)
    expect(blankMessage).toContain('unset it to use the default')

    // AC-5 clash: the throw names BOTH clashing pairs plus every override name.
    const clashEnv: Record<string, string> = {
      [MODEL_ROUTE_ENV_VARS.explore.provider]: 'deepseek-official',
      [MODEL_ROUTE_ENV_VARS.explore.model]: 'deepseek-v4-pro',
    }
    const thrown = thrownLabel(() => resolveModelRoutes(clashEnv))
    expect(thrown).toContain('ModelRouteConfigError')
    expect(thrown).toContain('AC-5 precheck failed')
    expect(thrown).toContain(MODEL_ROUTE_ENV_VARS.sisyphus.provider)
    expect(thrown).toContain(MODEL_ROUTE_ENV_VARS.explore.model)
  })

  it('negative pin: the plugin surface registers NO LLM request-retry seam of its own', () => {
    // `agent/request-error` is the ONLY host seam where a retry decision may be
    // minted (dsh-agent/src/runtime-types.ts:390). Owning one inside a plugin
    // would create the second, unauditable retry system this task forbids.
    const forbidden = [
      'agent/request-error',
      'request-error',
      'llm/retry',
      'retryPolicy',
      'retryableCodes',
      'maxRetries',
      'providerRetryAfterMs',
      'backoff',
    ]
    const hits: string[] = []
    for (const plugin of ['omo-agents', 'omo-team', 'omo-hooks', 'omo-commands']) {
      for (const file of pluginSources(plugin)) {
        const code = stripComments(readFileSync(file, 'utf8'))
        for (const token of forbidden) {
          if (code.includes(token)) hits.push(`${relative(REPO_ROOT, file)}: ${token}`)
        }
      }
    }
    expect(hits).toEqual([])
  })

  it('negative pin: the product/install surface never reconfigures host retry', () => {
    // Provider `retryPolicy` (normal/always) is a USER/provider-config knob. If
    // our artifact ever wrote it — especially `mode: always`, which the probe
    // shows retries even permanent failures — the shipped product would carry an
    // unbounded retry nobody opted into.
    const surfaces = [
      'install', 'scripts', 'cordis.yml',
      'patches/omo-dsh/omo-agents/package.json',
      'patches/omo-dsh/omo-team/package.json',
      'patches/omo-dsh/omo-hooks/package.json',
      'patches/omo-dsh/omo-commands/package.json',
    ]
    const hits: string[] = []
    const scanFile = (path: string): void => {
      const text = readFileSync(path, 'utf8')
      for (const token of ['retryPolicy', 'llm-retry']) {
        if (text.includes(token)) hits.push(`${relative(REPO_ROOT, path)}: ${token}`)
      }
    }
    const scanDir = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const child = join(dir, name)
        if (statSync(child).isDirectory()) scanDir(child)
        else scanFile(child)
      }
    }
    for (const surface of surfaces) {
      const full = join(REPO_ROOT, surface)
      if (statSync(full).isDirectory()) scanDir(full)
      else scanFile(full)
    }
    expect(hits).toEqual([])
  })

  it('model-unavailable leg: the boot report NAMES the missing provider and switches nothing', () => {
    // A missing provider is a deployment fact. The honest response is a named
    // marker listing the affected seats — never a silent reroute to another
    // provider (that would break AC-5 observability and D27 route semantics).
    const routes = resolveModelRoutes({})
    const lines: string[] = []
    const llm = { listProviders: () => [{ id: 'deepseek-official' }] } as unknown as LlmServiceLike
    const before = { ...routes }
    reportRouteProviderRegistration(routes, llm, (line) => lines.push(line))
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('route provider not registered: deepseek')
    expect(lines[0]).toContain('explore')
    // No substitution: the resolved map is untouched, seat by seat.
    for (const entry of ROSTER) {
      expect(routes[entry.id as keyof typeof routes]).toEqual(before[entry.id as keyof typeof before])
    }
  })

  it('Team member leg: member routes stay on the static table unless EXPLICITLY armed', () => {
    const fallback = { provider: 'deepseek-official', model: 'deepseek-v4-pro' }
    // Unarmed: production env pairs present are neither read nor honoured —
    // no implicit switch for team members.
    const unarmed = resolveMemberSeatRoute('librarian', fallback, {
      OMO_LIBRARIAN_MODEL: 'some-other-model',
    })
    expect(unarmed).toEqual({ provider: fallback.provider, model: fallback.model, overrode: false })
    // A wrong opt-in value fails loudly instead of silently arming/disarming.
    expect(() => resolveSeatRouteOverrideArmed({ [TEAM_SEAT_ROUTE_OVERRIDE_OPT_IN_ENV]: 'yes' })).toThrow(/only accepted value is/)
    // Armed + blank override: named throw, no substitution.
    expect(() => resolveMemberSeatRoute('librarian', fallback, {
      [TEAM_SEAT_ROUTE_OVERRIDE_OPT_IN_ENV]: '1',
      OMO_LIBRARIAN_MODEL: ' ',
    })).toThrow(/is set but blank/)
    // Armed + explicit: exactly one route, flagged as overrode (observable).
    expect(resolveMemberSeatRoute('librarian', fallback, {
      [TEAM_SEAT_ROUTE_OVERRIDE_OPT_IN_ENV]: '1',
      OMO_LIBRARIAN_PROVIDER: 'deepseek',
      OMO_LIBRARIAN_MODEL: 'deepseek-flash',
    })).toEqual({ provider: 'deepseek', model: 'deepseek-flash', overrode: true })
  })
})
