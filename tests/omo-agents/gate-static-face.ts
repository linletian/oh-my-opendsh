// T5-B2 — typed loader for `scripts/verify-concerto-static.mjs` (test-side).
//
// WHY THIS FILE EXISTS. `scripts/doctor-lite.mjs` ships a hand-written
// `scripts/doctor-lite.d.mts`, so TypeScript can type it. The static gate has no
// declaration file, and authoring `scripts/verify-concerto-static.d.mts` is
// OUTSIDE this batch's write list, so a plain `import('…/verify-concerto-static.mjs')`
// from a .ts test fails `noImplicitAny` (TS7016) — a false alarm about a module
// that is plain ESM JavaScript. The workaround is deliberately narrow: the
// specifier goes through a VARIABLE (TypeScript then cannot resolve it and types it
// `any`), and the SHAPED CONTRACT below plus the runtime assertion here replace
// what a `.d.mts` would have given — a wrong or renamed export fails HERE, loudly,
// at import time, in both suites that use it. Same test-side-helper precedent as
// `tests/omo-agents/roster-snapshot.ts`.
/** One visible-tool-face derivation, as the gate computes it (plan §4.3 F1 加固). */
export type DerivedFace = {
  visible: string[]
  scoped: string[]
  globalsInScope: string[]
  provenance: Map<string, string[]>
  problems: string[]
  restriction: { allow?: readonly string[]; deny?: readonly string[] } | null
}

export type GateStaticFace = {
  HOST_GLOBAL_TOOL_NAMES: readonly string[]
  HOST_GLOBAL_TOOL_NAMES_NOTE: string
  HOST_GLOBAL_SOURCE_PACKAGE: Readonly<Record<string, string>>
  FS_KNOB_TO_TOOL: Readonly<Record<string, string>>
  MUTATION_FS_KNOBS: readonly (readonly [string, string])[]
  LEGACY_FS_DEFAULT_KNOBS: readonly string[]
  C31_ASSERTIONS: readonly (readonly [string, string])[]
  /**
   * T12b-B1d: the five SURVIVING c10 records (the legacy-trio legs were
   * retired with the legacy shape) plus the five RETIRED ids the census
   * names — pinned name-by-name by the census companion test so a
   * half-revert of the c10 retirement cannot hide.
   */
  C10_ASSERTIONS: readonly (readonly [string, string])[]
  C10_RETIRED_IDS: readonly string[]
  /**
   * T5-B3 R2-F-01 close-out: the gate exports this independent name ledger
   * (`scripts/verify-concerto-static.mjs`:584, `Object.freeze([...])` ⇒ a
   * readonly string tuple/array) and `tests/omo-agents/`-side test
   * `concerto-static-child-preset.test.ts`:298-328 reads it NAME BY NAME against
   * its own hand-maintained snapshot of `roster-toolfilter-mechanism.test.ts`'s
   * CONCERTO_TOOLS. Declared HERE (declaration face only — the judgement stays in
   * the gate, and `REQUIRED_EXPORTS` below keeps a rename/remove Loud) so the
   * two hand-maintained sources stay cross-pinned under `tsc --noEmit`.
   */
  INDEPENDENT_MODEL_FACING_NAMES: readonly string[]
  /** Ledger names the snapshot predates — the gate's sanctioned-extras list. */
  SANCTIONED_LEDGER_EXTRAS: readonly string[]
  collectScopedToolNames: (rows: unknown, label?: string, explicitFsKnobs?: boolean) => { names: Set<string>; provenance: Map<string, string[]>; problems: string[] }
  deriveVisibleToolFace: (def: unknown, restriction: { allow?: readonly string[]; deny?: readonly string[] } | null | undefined, explicitFsKnobs?: boolean) => DerivedFace
  childSeatFaceProblems: (defs: unknown, entries: readonly any[], tables?: { classTable?: Record<string, Record<string, boolean>>; rc2Deny?: readonly string[]; delegationNames?: readonly string[] }) => string[]
  newShapeCompositionProblems: (defs: unknown, entries: readonly any[]) => string[]
  newShapeAgentPresetProblems: (rows: unknown, shape?: string) => string[]
  /**
   * P7-T3 — c24's three hoisted pure readers, exported so the vitest negatives
   * and the static gate judge through the SAME code (see the gate's P7-T3 block
   * above `run()`): the de-commenter, the function-body reader, and the
   * child-lift write-face accounting whose count arm closes p65t12b/del-r2 F-1.
   */
  stripJsComments: (src: string) => string
  jsFunctionBody: (src: string, name: string) => string | null
  c24ChildLiftWriteFace: (body: string, fixtureName: string) => {
    problems: string[]
    writes: { key: string; after: string | null }[]
    writeSyncCount: number
  }
}

const GATE_MODULE = '../../scripts/verify-concerto-static.mjs'

const REQUIRED_EXPORTS = [
  'HOST_GLOBAL_TOOL_NAMES', 'HOST_GLOBAL_TOOL_NAMES_NOTE', 'HOST_GLOBAL_SOURCE_PACKAGE',
  'FS_KNOB_TO_TOOL', 'MUTATION_FS_KNOBS', 'LEGACY_FS_DEFAULT_KNOBS', 'C31_ASSERTIONS',
  'C10_ASSERTIONS', 'C10_RETIRED_IDS',
  'INDEPENDENT_MODEL_FACING_NAMES', 'SANCTIONED_LEDGER_EXTRAS',
  'collectScopedToolNames', 'deriveVisibleToolFace', 'childSeatFaceProblems',
  'newShapeCompositionProblems', 'newShapeAgentPresetProblems',
  // P7-T3: c24's child-lift write-face accounting (rename/remove is Loud here).
  'stripJsComments', 'jsFunctionBody', 'c24ChildLiftWriteFace',
] as const

/** Import the gate and assert its export shape before any test touches it. */
export async function loadGateStaticFace(): Promise<GateStaticFace> {
  const mod = (await import(/* @vite-ignore */ GATE_MODULE)) as Partial<GateStaticFace> & Record<string, unknown>
  const missing = REQUIRED_EXPORTS.filter((name) => mod[name] === undefined)
  if (missing.length > 0) {
    throw new Error(`the static gate does not export ${missing.join(', ')} — the test-side contract is stale`)
  }
  return mod as GateStaticFace
}
