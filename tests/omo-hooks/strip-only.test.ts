// P4-T16 — the STRIP-ONLY syntax guard for the omo-hooks package.
//
// WHY THIS FILE EXISTS. dsh loads this plugin through Node's type-stripping
// (P-8.6), whose loader runs in STRIP-ONLY mode, and the failure for a construct
// that needs code generation is a hard `SyntaxError
// [ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX]` AT PLUGIN LOAD — the whole dsh boot dies
// with `plugin tree failed to load … omo-hooks`. vitest transpiles .ts with
// esbuild, which supports every such construct, so a parameter property or an
// enum passes EVERY unit test in the suite and kills the real boot.
//
// WHY omo-hooks NEEDED ITS OWN. The guard began as `tests/omo-commands/
// strip-only.test.ts` (P4-T5), when omo-commands was the only package with a
// `src/` tree to scan. P4-T8 then created `src/services/stop-continuation-guard.
// ts` — the FIRST source file in omo-hooks outside `src/hooks/` — and it was
// covered by nothing: no guard, and (by design) not by c12/c13's `src/hooks/`
// scan either. This file closes that gap over the WHOLE `src/` tree, so the next
// `src/<newdir>/` is covered the day it is written rather than the day someone
// remembers.
//
// THE RULES ARE SHARED, NOT COPIED. Every predicate lives in
// `tests/strip-only/guard.ts`, which omo-commands' guard also imports. A second
// copy of the rule would be the same drift this gate exists to catch, one layer
// down. What stays here is what is genuinely package-specific: the file roster,
// the non-vacuity proof, and the counterfactuals that show each rule CAN fail.
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  TS_SUFFIX,
  forbiddenConstructProblems,
  missingTsSuffixProblems,
  packageSources,
  parameterPropertyProblems,
  relativeSpecifiers,
} from '../strip-only/guard.ts'

/** The package's `src/` — anchored to this test file, never to process.cwd(). */
const PACKAGE_SRC_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'patches',
  'omo-dsh',
  'omo-hooks',
  'src',
)

const sources = packageSources(PACKAGE_SRC_DIR)

describe('P4-T16 the omo-hooks sources are loadable by Node strip-only type erasure', () => {
  it('finds the package sources (a silent empty scan must not pass for green)', () => {
    // The roster is an EQUALITY, in both directions: a new source file that nobody
    // registered here turns this red, and so does a registered file that no longer
    // exists. Recursive, so `src/hooks/<subdir>/` and `src/services/` are both in
    // scope — the P4-T8 `src/services/` file is the reason this package is guarded
    // at all, and a flat scan would have missed it.
    expect(sources.map((entry) => entry.file)).toEqual([
      // P6-T6 — `src/ast-grep/`, the SECOND directory outside src/hooks/ (the
      // first being `src/services/`, P4-T8). Same failure mode, same cover: the
      // ast-grep provisioning port is a support library, not a listener, so it
      // has no manifest id and gate 6's c13 `src/hooks/` orphan scan cannot see
      // it. This roster is the only thing that makes "invisible to c13" !=
      // "uncovered by everything".
      'ast-grep/index.ts',
      'ast-grep/install-script.ts',
      'ast-grep/sg-manifest.ts',
      'ast-grep/sg-provisioner.ts',
      'ast-grep/sg-resolver.ts',
      'ast-grep/types.ts',
      'boot-markers.ts',
      // P6.5-T6-B1, placed at src/ root by the T6 micro-fix round — the SHARED
      // child-identity data layer (`src/child-identity.ts`). 更正：B1 把它落在
      // `src/hooks/` 时，注释写「c13 orphan scan cannot see it」是**误记**——c13 的
      // `extra` 臂恰恰看得见 src/hooks/ 顶层非 listener（这正是 cbb023f 门 6 c13
      // 红的成因，`.omo/evidence/p65t6/b3/gate-fix.md` §1）。迁到 `src/` 根后这句
      // 成为**事实**：它与 `dsh-runtime-shape.ts` 同一口径，c12/c13/c21 都扫不到它，
      // 本名册就是它唯一的覆盖（B2 收口 B1 leftover 的同一句话，现在才说得通）。
      'child-identity.ts',
      // P4.5-T2 — the second file outside src/hooks/. It is the SHARED jobs
      // runtime-identity marker (`src/dsh-runtime-shape.ts`), placed at `src/`
      // root precisely so gate 6's c13 orphan scan over `src/hooks/` cannot see
      // it (it has no manifest id — it is not a listener); THIS roster is the
      // guard that makes sure "invisible to c13" does not also mean "uncovered
      // by everything", which is the failure mode the P4-T8 note above describes.
      'dsh-runtime-shape.ts',
      'hooks/agent-usage-reminder.ts',
      // P6-T6 — the src/hooks/ side of the same port; unlike src/ast-grep/ it IS
      // visible to c13 (it is a registered listener), so this line is roster
      // completeness, not the coverage gap the block above closes.
      'hooks/ast-grep-sg-provision.ts',
      'hooks/background-notification.ts',
      'hooks/bash-file-read-guard.ts',
      'hooks/directory-readme-injector.ts',
      'hooks/edit-error-recovery.ts',
      'hooks/json-error-recovery.ts',
      'hooks/keyword-detector.ts',
      'hooks/keyword-detector/constants.ts',
      'hooks/keyword-detector/detector.ts',
      'hooks/keyword-detector/filters.ts',
      'hooks/keyword-detector/messages.ts',
      'hooks/prometheus-md-only.ts',
      'hooks/session-notification.ts',
      'hooks/todo-continuation-enforcer.ts',
      'hooks/tool-output-truncator.ts',
      'hooks/ulw-execute.ts',
      'hooks/ulw-execute/constants.ts',
      'hooks/ulw-execute/context-builder.ts',
      'hooks/ulw-execute/identity.ts',
      'hooks/ulw-execute/live-state.ts',
      'hooks/ulw-execute/parse-request.ts',
      'hooks/ulw-execute/plan-discovery.ts',
      'hooks/ulw-execute/worktree.ts',
      'hooks/webfetch-redirect-guard.ts',
      'index.ts',
      'manifest.ts',
      // P4-T8 — the first file outside src/hooks/. Without this line the whole
      // reason P4-T16 exists would be untested.
      'services/stop-continuation-guard.ts',
      // P7-T5 第一段 — the SECOND file in src/services/. Same footing as the line
      // above: it is the connect-half of a policy, not a listener, so it carries no
      // manifest id and c12/c13 over `src/hooks/` never see it; this roster line is
      // what keeps "outside the hook gates" from also meaning "outside strip-only".
      'services/webfetch-pinned-fetch.ts',
      // P7-T5 第二段 — the provider half and the mount half, both in src/services/
      // for the same reason as the two lines above (no manifest id, no listener), so
      // both are registered here rather than silently escaping the roster.
      'services/webfetch-pinned-http-provider.ts',
      'services/webfetch-pinned-provider-mount.ts',
    ])
  })

  it('uses no TypeScript construct that needs code generation', () => {
    expect(forbiddenConstructProblems(sources)).toEqual([])
  })

  it('has no parameter property hiding in a constructor signature', () => {
    expect(parameterPropertyProblems(sources)).toEqual([])
  })

  it('keeps the `.ts` specifier on every relative import (no bundler rewrites it)', () => {
    const specifiers = relativeSpecifiers(sources)
    // Non-vacuity first: a package whose relative imports were all rewritten away
    // would otherwise pass for green.
    expect(specifiers.length).toBeGreaterThan(0)
    expect(missingTsSuffixProblems(sources)).toEqual([])
  })

  it('proves each rule CAN fail, on this package\'s own sources', () => {
    // COUNTERFACTUALS. A guard nobody has watched go red is a guard whose passing
    // means nothing. These run the SHARED predicates over synthetic sources built
    // from shapes that exist in this package, so a future refactor of
    // `guard.ts` that silently no-ops a predicate is caught here.
    const tripwire: { file: string; source: string }[] = [
      { file: 'tripwire-enum.ts', source: 'export enum Kind { A = 1 }\n' },
      { file: 'tripwire-paramprop.ts', source: 'export class C { constructor(private readonly x: string) {} }\n' },
      { file: 'tripwire-suffix.ts', source: "import { m } from './manifest'\n" },
    ]
    expect(forbiddenConstructProblems(tripwire)).toContain('tripwire-enum.ts: enum declaration')
    expect(parameterPropertyProblems(tripwire)).toEqual([
      'tripwire-paramprop.ts: constructor parameter property (private readonly x)',
    ])
    expect(missingTsSuffixProblems(tripwire)).toContain('tripwire-suffix.ts: ./manifest')
    // …and the same predicates stay quiet on a legal source, so the tripwires are
    // not simply always-firing.
    // The false positive P4-T16 removed: `readonly` inside a nested object TYPE is
    // erased by strip-only exactly like a parameter property, and is NOT one.
    // `webfetch-redirect-guard.ts` has exactly this shape, so the counterfactual is
    // a real source shape from this package, not a synthetic one.
    const nestedReadonly = [{ file: 'nested.ts', source: 'export class C {\nconstructor(code: string, options?: { readonly cause?: unknown }) { void code; void options }\n}\n' }]
    expect(parameterPropertyProblems(nestedReadonly)).toEqual([])
    const legal = [{ file: 'legal.ts', source: 'export class C { readonly x: string\nconstructor(y: string) { void y } }\n' }]
    expect(forbiddenConstructProblems(legal)).toEqual([])
    expect(parameterPropertyProblems(legal)).toEqual([])
    expect(TS_SUFFIX.test('legal.ts')).toBe(true)
    expect(TS_SUFFIX.test('legal')).toBe(false)
  })
})
