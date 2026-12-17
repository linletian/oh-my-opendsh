/**
 * tests/scripts/build-release-artifact.test.ts — P7-T6 segment 1 + fix round (A1–A10).
 *
 * Two fixture layers:
 *  - an IN-MEMORY source (`src` injection) for the closure/gate legs, so the gates
 *    can be driven without git;
 *  - a THROWAWAY git repository in /tmp for the source-binding legs (A1) — never
 *    the real repo, whose history this suite must not touch.
 * The real repo legs (real vendor hook, 425-file inventory, declared secret
 * exceptions) are exercised by the raw logs under .omo/evidence/p7t6/.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')

type Exc = { path: string; pattern: string; reason?: string }
type Rec = { path: string; type: string; size: number; mode: number; mtime: number; sha256: string | null; link: string | null }
type Manifest = {
  product: { name: string; version: string; artifactDir: string }
  source: { mode: string; commit: string; shortCommit: string; dirtyWorktree: boolean }
  normalized: { epochSeconds: number; epochSource: string }
  builtAtISO: string
  root: { path: string; type: string; mode: number }
  counts: { files: number; dirs: number; symlinks: number; totalBytes: number; vendorHookChecked: string }
  excluded: { path: string; reason: string }[]
  closure: { thirdParty: { name: string; version: string; storeEntry?: string; fileCount?: number; contentSha256?: string; lockStanzaSha256?: string; lockedStanzas?: number }[]; declaredRanges?: Record<string, string> }
  vendorHook: { script: string; rc: number; tail: string; scriptSha256?: string; scriptSource?: string } | null
  secretScan: { filesScanned: number; rawHits: number; undeclaredHits: number; exceptionsApplied: number; localPathHits: number; declaredExceptions?: Exc[] }
  tarSha256: string
  artifactSha256: string
  artifact: string
  files: Rec[]
}
type BuildResult = { ok: boolean; problems?: string[]; artifactPath?: string; manifestPath?: string; staging?: string; manifest?: Manifest; excluded?: { path: string; reason: string }[] }
type Api = {
  build(opts?: Record<string, unknown>): BuildResult
  verify(o: { manifestPath: string }): { ok: boolean; problems: string[]; counts: { files: number; dirs: number; symlinks: number } }
  planClosure(o: { repoRoot: string; src: unknown }): { plan: { path: string }[]; excluded: { path: string; reason: string }[]; problems: string[]; depRanges: Record<string, string> }
  assertHygiene(paths: string[]): string[]
  scanSecrets(files: { path: string; content: Buffer }[]): { path: string; pattern: string }[]
  scanLocalPaths(files: { path: string; content: Buffer }[], roots: string[]): { path: string; root: string }[]
  tarFromEntries(entries: unknown[], o: { epochSeconds: number }): { tar: Buffer; records: Rec[] }
  gzipStable(b: Buffer): Buffer
  parseTar(b: Buffer): Rec[]
  resolveEpoch(o: { cli?: string | number | null; env?: string | null; fallbackSeconds: number }): { epochSeconds: number; source: string }
  parseEpochValue(raw: string, source: string): number
  main(argv: string[]): number
  verifyCandidate(o: { repoRoot: string; commit: string; manifestPath: string; storeDir?: string; outDir?: string; secretExceptions?: Exc[] }): { ok: boolean; problems: string[]; report: CandidateReport | null }
  prepareRelease(o: Record<string, unknown>): PrepareResult
  verifyPublish(o: { repoRoot: string; manifestPath: string }): { ok: boolean; problems: string[]; report: { head: string; candidate: string; version: string; releasePlan: unknown } }
  lockStanzas(lockText: string, name: string, version: string): string[]
  storeContent(o: { storeDir: string; entry: string; name: string }): { name?: string; version?: string; contentSha256?: string; fileCount?: number; problem?: string }
  PLUGINS: string[]
  VENDORS: string[]
  ACCEPTANCE_CLOSURE: { src: string; dest: string }[]
}
type CandidateReport = { commit: string; hookCommitSha256: string | null; hookWorktreeSha256: string | null; thirdParty: Record<string, unknown>[]; manifestHookSha256?: string | null; declaredExceptions?: { manifest: string[]; authorized: string[] }; recheckDir?: string; recheckKept?: boolean; rebuiltArtifactSha256?: string | null; rebuiltVendorHook?: string | null }
type ReleasePlanned = { currentVersion: string | null; version: string; trackedChanges: string[]; untrackedCount: number; parentCommit: string; candidateCommit: string | null; artifactName: string | null; artifactNameBasis: string }
type PrepareResult = { ok: boolean; problems: string[]; planned?: ReleasePlanned; dryRun?: boolean; warnings?: string[]; rolledBack?: boolean; candidateCommit?: string; parentCommit?: string; manifest?: Manifest; manifestPath?: string; artifactPath?: string }
async function api(): Promise<Api> {
  const url = pathToFileURL(join(REPO, 'scripts', 'build-release-artifact.mjs')).href
  return (await import(/* @vite-ignore */ url)) as unknown as Api
}

const tempDirs: string[] = []
function temp(prefix: string) {
  const d = mkdtempSync(join(tmpdir(), `${prefix}-`))
  tempDirs.push(d)
  return d
}
afterAll(() => { for (const d of tempDirs) rmSync(d, { recursive: true, force: true }) })

/** The minimal closure a build needs. zod is declared by vendor/team-core (the
 *  real topology, A2), undici by omo-hooks; a prose mention of the LSP path
 *  mirrors cordis.yml:122 so the A3 anchor gate has something to leave alone. */
function fixtureFiles(extra: Record<string, string> = {}): Record<string, string> {
  return {
    'package.json': JSON.stringify({ name: 'oh-my-opendsh', version: '9.9.9', license: 'MIT OR SUL-1.0' }),
    // v9 lock, shaped like pnpm's: the ONLY line matching `  <name>@<version>:` is
    // the packages: stanza (snapshots entries carry the ` {}` suffix), and that
    // stanza must carry an integrity token — build and verifyCandidate both require it.
    'pnpm-lock.yaml': "lockfileVersion: '9.0'\n\nimporters:\n\n  .:\n    dependencies:\n      zod:\n        specifier: ^4.4.3\n        version: 4.6.5\n\npackages:\n\n  zod@4.6.5:\n    resolution: {integrity: sha512-ZoDzFakeLockTokenAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=}\n\n  undici@8.11.2:\n    resolution: {integrity: sha512-ZoDzFakeLockTokenBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB=}\n\nsnapshots:\n\n  zod@4.6.5: {}\n\n  undici@8.11.2: {}\n",
    'cordis.yml': [
      "# the runtime row below is what dsh execs (path lives at",
      "# patches/omo-dsh/vendor/lsp-core/src/cli.ts). `name` needs NO profile entry.",
      '- insert:',
      '    - id: omo-lsp',
      "      name: '@deepseek-ai/dsh-mcp-client'",
      '      config:',
      '        serverName: lsp',
      '        transport: stdio',
      '        command: !!js process.execPath',
      '        args:',
      '          - patches/omo-dsh/vendor/lsp-core/src/cli.ts',
      '        cwd: !!js process.cwd()',
      '        failOnStartupError: false',
      '',
    ].join('\n'),
    // P7-T13 acceptance closure (the real files are pinned elsewhere in this suite; the
    // fixture carries stand-ins so the closure requirement is exercised by every leg).
    'acceptance/README.md': '# acceptance closure\n',
    'scripts/full-acceptance-drive.mjs': "#!/usr/bin/env node\nexport const driver = 'acceptance'\n",
    'scripts/fresh-install-drive.mjs': "#!/usr/bin/env node\nimport { startMockLlmServer } from '../tests/e2e/mock-llm-server.mjs'\n",
    'tests/e2e/mock-llm-server.mjs': 'export const startMockLlmServer = () => 1\n',
    'docs/plans/phase7-dev/phase7-tasks.md': '# plan\n',
    'tests/e2e/fixtures/e2e-verdict-sanitized-sample.json': '{"notCurrentEvidence":true,"result":"PASS","scenarios":[]}\n',
    'scripts/verify-concerto-static.mjs': "import { loadYamlDialect } from './doctor-lite.mjs'\nexport const main = () => 1\n",
    'scripts/doctor-lite.mjs': 'export const REPO_ROOT = "."\n',
    'scripts/doctor-lite-core.ts': 'export const EXPECTED_INSERT_ROW_IDS: string[] = []\n',
    'scripts/ast-grep-module-specifiers.mjs': 'export const collectModuleSpecifiers = () => []\n',
    LICENSE: 'MIT OR SUL-1.0',
    'THIRD_PARTY_NOTICES.md': '# notices\n',
    'LICENSES/SUL-1.0.txt': 'SUL',
    ...Object.fromEntries(['omo-agents', 'omo-hooks', 'omo-commands', 'omo-team'].flatMap((p) => [
      [`patches/omo-dsh/${p}/package.json`, JSON.stringify({ name: `@oh-my-opendsh/${p}`, type: 'module', exports: { '.': './src/index.ts' }, dependencies: p === 'omo-hooks' ? { undici: '^8.10.0' } : {} })],
      [`patches/omo-dsh/${p}/src/index.ts`, `export const plugin = '${p}'\n`],
      [`patches/omo-dsh/${p}/tsconfig.host.json`, '{}'],
    ])),
    ...Object.fromEntries(['team-core', 'lsp-core', 'mcp-stdio-core', 'prompts-team', 'shared-skills'].flatMap((v) => [
      [`patches/omo-dsh/vendor/${v}/package.json`, JSON.stringify({ name: `@oh-my-opencode/${v}`, type: 'module', ...(v === 'team-core' ? { dependencies: { zod: '^4.4.3' } } : {}) })],
      [`patches/omo-dsh/vendor/${v}/VENDOR-MANIFEST.json`, '{"files":[]}'],
      [`patches/omo-dsh/vendor/${v}/src/x.ts`, 'export const v = 1\n'],
    ])),
    ...extra,
  }
}
function fixtureSource(opts: { extra?: Record<string, string>, drop?: string[], reversed?: boolean } = {}) {
  const files = { ...fixtureFiles(opts.extra) }
  for (const d of opts.drop ?? []) delete files[d]
  let listed = Object.keys(files)
  if (opts.reversed) listed = listed.slice().reverse()
  return {
    mode: 'fixture', repoRoot: '', commit: 'f'.repeat(40), shortCommit: 'fffffff', dirty: false, listed,
    exists: (p: string) => p in files,
    read: (p: string) => Buffer.from(files[p] ?? '', 'utf8'),
    modeOf: (p: string) => (p.endsWith('.py') ? '100755' : '100644'),
    epochSeconds: 1700000000, commitCommitterISO: '2023-11-14T22:13:20.000Z',
  }
}
function fixtureStore(files?: Record<string, string>) {
  const dir = temp('p7t6-store')
  const put = (rel: string, text: string) => { mkdirSync(dirname(join(dir, rel)), { recursive: true }); writeFileSync(join(dir, rel), text) }
  // A7: a store entry must vouch for itself — its own package.json name/version
  // has to equal the directory pin, or the store is contaminated.
  for (const [rel, text] of Object.entries(files ?? {
    'zod@4.6.5/node_modules/zod/index.js': 'export const zod = 1\n',
    'zod@4.6.5/node_modules/zod/package.json': '{"name":"zod","version":"4.6.5"}\n',
    'undici@8.11.2/node_modules/undici/index.js': 'export const undici = 1\n',
    'undici@8.11.2/node_modules/undici/package.json': '{"name":"undici","version":"8.11.2"}\n',
  })) put(rel, text)
  return dir
}
/** A stand-in for scripts/vendor-manifest.mjs that RECORDS the argv it was given
 *  (A8) — the gate must run on the staged tree with all five vendor inventories. */
function fixtureRepo(hookBody?: string) {
  const dir = temp('p7t6-repo')
  mkdirSync(join(dir, 'scripts'), { recursive: true })
  writeFileSync(join(dir, 'scripts', 'vendor-manifest.mjs'), hookBody ?? 'console.log("PASS: checked=425 \\u00b7 violations=0")\n')
  return dir
}
const HOOK_ARGV_STUB = 'import { writeFileSync } from "node:fs"\nwriteFileSync(process.env.HOOK_ARGV_OUT, JSON.stringify(process.argv.slice(2)))\nconsole.log("PASS: checked=425 \\u00b7 violations=0")\n'

function gitShell(dir: string, args: string[]) {
  const r = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_TERMINAL_PROMPT: '0' } })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr.trim()}`)
  return r.stdout.trim()
}
function gitRepo(files: Record<string, string>) {
  const dir = temp('p7t6-git')
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true })
    writeFileSync(join(dir, rel), text)
  }
  mkdirSync(join(dir, 'scripts'), { recursive: true })
  writeFileSync(join(dir, 'scripts', 'vendor-manifest.mjs'), 'console.log("PASS: checked=425 \\u00b7 violations=0")\n')
  gitShell(dir, ['init', '-q', '-b', 'main'])
  gitShell(dir, ['-c', 'user.email=fixture@fixture', '-c', 'user.name=fixture', '-c', 'commit.gpgsign=false', 'add', '-A'])
  gitShell(dir, ['-c', 'user.email=fixture@fixture', '-c', 'user.name=fixture', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'fixture'])
  return { dir, commit: gitShell(dir, ['rev-parse', 'HEAD']) }
}
const base = () => ({ repoRoot: fixtureRepo(), storeDir: fixtureStore(), outDir: temp('p7t6-neg'), secretExceptions: [] })
const buildOpts = (src: unknown) => ({ ...base(), src })

describe('A1 source binding: commit vs worktree vs dirty (throwaway git repo)', () => {
  it('commit mode builds twice byte-identically and ignores later worktree edits', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const out = temp('p7t6-git-out')
    const opts = { repoRoot: g.dir, commit: g.commit, outDir: out, storeDir: fixtureStore(), secretExceptions: [] }
    const b1 = A.build(opts)
    expect(b1.ok, (b1.problems ?? []).join('\n')).toBe(true)
    expect(b1.manifest!.source.mode).toBe('commit')
    expect(b1.manifest!.source.commit).toBe(g.commit)
    const bytes1 = readFileSync(b1.artifactPath!)
    const b2 = A.build(opts)
    expect(readFileSync(b2.artifactPath!).equals(bytes1)).toBe(true)
    // A dirty worktree must not change what the frozen commit builds to.
    writeFileSync(join(g.dir, 'patches/omo-dsh/omo-team/src/index.ts'), 'export const plugin = "tampered-with-in-the-worktree"\n')
    const b3 = A.build({ ...opts, outDir: temp('p7t6-git-out2') })
    expect(b3.ok).toBe(true)
    expect(b3.manifest!.source.dirtyWorktree).toBe(false)
    expect(readFileSync(b3.artifactPath!).equals(bytes1)).toBe(true)
  })
  it('worktree mode builds while clean, and refuses a dirty tree BY NAME (tracked edit and untracked file)', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const out = temp('p7t6-wt')
    const clean = A.build({ repoRoot: g.dir, outDir: out, storeDir: fixtureStore(), secretExceptions: [] })
    expect(clean.ok, (clean.problems ?? []).join('\n')).toBe(true)
    expect(clean.manifest!.source.mode).toBe('worktree')
    expect(clean.manifest!.source.dirtyWorktree).toBe(false)
    writeFileSync(join(g.dir, 'LICENSE'), 'changed but not committed\n')
    const dirtyTracked = A.build({ repoRoot: g.dir, outDir: temp('p7t6-wt2'), storeDir: fixtureStore(), secretExceptions: [] })
    expect(dirtyTracked.ok).toBe(false)
    expect(dirtyTracked.problems!.some((p) => /source binding: working-tree mode on a DIRTY tree/.test(p))).toBe(true)
    rmSync(join(g.dir, 'LICENSE'), { force: true })
    gitShell(g.dir, ['checkout', '--', 'LICENSE'])
    writeFileSync(join(g.dir, 'patches/omo-dsh/omo-team/src/UNTRACKED.ts'), 'never enumerated, never shipped\n')
    const dirtyUntracked = A.build({ repoRoot: g.dir, outDir: temp('p7t6-wt3'), storeDir: fixtureStore(), secretExceptions: [] })
    expect(dirtyUntracked.ok).toBe(false)
    expect(dirtyUntracked.problems!.some((p) => /DIRTY tree/.test(p))).toBe(true)
    // And the commit-mode build of that same commit carries neither change.
    const frozen = A.build({ repoRoot: g.dir, commit: g.commit, outDir: temp('p7t6-wt4'), storeDir: fixtureStore(), secretExceptions: [] })
    expect(frozen.ok).toBe(true)
    expect(frozen.manifest!.files.some((f) => f.path.includes('UNTRACKED'))).toBe(false)
    expect(frozen.manifest!.files.find((f) => f.path === 'LICENSE')!.sha256).toBe(clean.manifest!.files.find((f) => f.path === 'LICENSE')!.sha256)
  })
  it('the CLI refuses a release build without --commit (usage, exit 2, nothing written)', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const out = join(temp('p7t6-cli-nocommit'), 'dist')
    expect(A.main(['--repo', g.dir, '--out', out])).toBe(2)
    expect(existsSync(out)).toBe(false)
    expect(A.main(['--dry-run', '--repo', g.dir, '--out', out])).toBe(0)
    expect(existsSync(out)).toBe(false)
  })
})

describe('A2 dependency ranges come from the real declaring package', () => {
  it('ships the declared zod/undici ranges in the product manifest (vendor declares zod)', async () => {
    const A = await api()
    const b = A.build({ ...buildOpts(fixtureSource({ extra: {} })), keepStaging: true })
    expect(b.ok, (b.problems ?? []).join('\n')).toBe(true)
    const pkg = JSON.parse(readFileSync(join(b.staging!, 'oh-my-opendsh-9.9.9-fffffff', 'package.json'), 'utf8'))
    expect(pkg.dependencies).toEqual({ zod: '^4.4.3', undici: '^8.10.0' })
    const planned = A.planClosure({ repoRoot: '', src: fixtureSource() })
    expect(planned.depRanges).toEqual({ zod: '^4.4.3', undici: '^8.10.0' })
    expect(b.manifest!.closure.thirdParty.map((d) => d.name).sort()).toEqual(['undici', 'zod'])
  })
  it('a dependency nobody declares, or two conflicting ranges, fails by name (no "*" invented)', async () => {
    const A = await api()
    const undeclared = A.build(buildOpts(fixtureSource({ extra: {
      'patches/omo-dsh/omo-hooks/package.json': JSON.stringify({ name: '@oh-my-opendsh/omo-hooks', type: 'module', exports: { '.': './src/index.ts' } }),
      'patches/omo-dsh/vendor/team-core/package.json': JSON.stringify({ name: '@oh-my-opencode/team-core', type: 'module' }),
    } })))
    expect(undeclared.ok).toBe(false)
    expect(undeclared.problems!.some((p) => /dependency zod: materialized into node_modules but declared by NEITHER/.test(p))).toBe(true)
    expect(undeclared.problems!.some((p) => /dependency undici: materialized into node_modules but declared by NEITHER/.test(p))).toBe(true)
    const conflict = A.build(buildOpts(fixtureSource({ extra: { 'patches/omo-dsh/vendor/lsp-core/package.json': JSON.stringify({ name: '@oh-my-opencode/lsp-core', type: 'module', dependencies: { zod: '^3.0.0' } }) } })))
    expect(conflict.ok).toBe(false)
    expect(conflict.problems!.some((p) => /dependency zod: conflicting ranges "\^\d\.\d\.\d" \([^)]*\) vs "\^3\.0\.0"/.test(p))).toBe(true)
  })
})

describe('A3 the LSP rewrite is anchored to the omo-lsp row', () => {
  const cordisOf = (b: BuildResult) => readFileSync(join(b.staging!, 'oh-my-opendsh-9.9.9-fffffff', 'cordis.yml'), 'utf8')
  it('rewrites exactly the runtime args item and leaves prose byte-identical', async () => {
    const A = await api()
    const b = A.build({ ...buildOpts(fixtureSource()), keepStaging: true })
    expect(b.ok, (b.problems ?? []).join('\n')).toBe(true)
    const out = cordisOf(b)
    expect(out).toContain('          - plugins/vendor/lsp-core/src/cli.ts')
    expect(out).not.toContain('- patches/omo-dsh/vendor/lsp-core/src/cli.ts')
    expect(out).toContain('# patches/omo-dsh/vendor/lsp-core/src/cli.ts). `name` needs NO profile entry.')
    expect(out).toContain('        cwd: !!js process.cwd()')
    expect(out.split('\n').filter((l) => /^\s*cwd:/.test(l)).length).toBe(1)
  })
  it('keeping the prose but deleting the runtime args line is RED', async () => {
    const A = await api()
    const r = A.build(buildOpts(fixtureSource({ extra: { 'cordis.yml': [
      '# patches/omo-dsh/vendor/lsp-core/src/cli.ts is the server (prose only).',
      '- insert:',
      '    - id: omo-lsp',
      "      name: '@deepseek-ai/dsh-mcp-client'",
      '      config:',
      '        command: !!js process.execPath',
      '        cwd: !!js process.cwd()',
    ].join('\n') } })))
    expect(r.ok).toBe(false)
    expect(r.problems!.some((p) => /the omo-lsp row must carry EXACTLY ONE runtime args item .* found 0/.test(p))).toBe(true)
    expect(r.problems!.some((p) => /has no `args:` list/.test(p))).toBe(true)
  })
  it('a second args item, a rewritten cwd, or no omo-lsp row is RED', async () => {
    const A = await api()
    const dup = A.build(buildOpts(fixtureSource({ extra: { 'cordis.yml': fixtureFiles()['cordis.yml'].replace('          - patches/omo-dsh/vendor/lsp-core/src/cli.ts\n', '          - patches/omo-dsh/vendor/lsp-core/src/cli.ts\n          - patches/omo-dsh/vendor/lsp-core/src/cli.ts\n') } })))
    expect(dup.ok).toBe(false)
    expect(dup.problems!.some((p) => /EXACTLY ONE runtime args item .* found 2/.test(p))).toBe(true)
    const cwd = A.build(buildOpts(fixtureSource({ extra: { 'cordis.yml': fixtureFiles()['cordis.yml'].replace('cwd: !!js process.cwd()', "cwd: '/home/linletian/work'") } })))
    expect(cwd.ok).toBe(false)
    expect(cwd.problems!.some((p) => /cwd is not `!!js process\.cwd\(\)`/.test(p))).toBe(true)
    const norow = A.build(buildOpts(fixtureSource({ extra: { 'cordis.yml': "# patches/omo-dsh/vendor/lsp-core/src/cli.ts\n- insert:\n    - id: omo-commands\n" } })))
    expect(norow.ok).toBe(false)
    expect(norow.problems!.some((p) => /no `- insert:` row with `id: omo-lsp`/.test(p))).toBe(true)
  })
})

describe('A4/A6 CLI parsing: usage before any write', () => {
  it('a bare --verify is a usage error and never builds', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const parent = temp('p7t6-verify')
    const out = join(parent, 'dist')
    expect(A.main(['--verify'])).toBe(2)
    expect(A.main(['--verify', '--out', out])).toBe(2)
    expect(A.main(['--repo', g.dir, '--out', out, '--verify'])).toBe(2)
    expect(A.main(['--out', out, '--verify', '--repo', g.dir])).toBe(2)
    expect(readdirSync(parent)).toEqual([])
  })
  it('missing values, unknown flags, bad epochs, stray args → exit 2 with nothing staged', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const parent = temp('p7t6-parse')
    const out = join(parent, 'dist')
    for (const argv of [
      ['--commit'], ['--out'], ['--store'], ['--epoch'], ['--repo'],
      ['--commit', '--out', 'x'], ['--frobnicate'], ['--nope'], ['positional'],
      ['--epoch', 'not-a-number', '--commit', g.commit, '--repo', g.dir, '--out', out],
      ['--epoch', '1.5', '--commit', g.commit, '--repo', g.dir, '--out', out],
      ['--epoch', '-1', '--commit', g.commit, '--repo', g.dir, '--out', out],
      ['--epoch', '', '--commit', g.commit, '--repo', g.dir, '--out', out],
    ]) expect(A.main(argv), argv.join(' ')).toBe(2)
    expect(existsSync(out)).toBe(false)
    expect(readdirSync(parent)).toEqual([])
  })
  it('a real vendor hook rc!=0 still fails the build (rc=1, named)', async () => {
    const A = await api()
    const repo = fixtureRepo('console.log("DRIFT: 1 file(s)"); process.exit(1)\n')
    const r = A.build({ repoRoot: repo, src: fixtureSource(), storeDir: fixtureStore(), outDir: temp('p7t6-hook'), secretExceptions: [] })
    expect(r.ok).toBe(false)
    expect(r.problems!.some((p) => /vendor hook rc=1/.test(p))).toBe(true)
  })
})

describe('A5 normalized epoch: presence, not truthiness', () => {
  it('--epoch 0 and SOURCE_DATE_EPOCH=0 are honored and recorded as such', async () => {
    const A = await api()
    expect(A.resolveEpoch({ cli: '0', fallbackSeconds: 5 })).toEqual({ epochSeconds: 0, source: '--epoch' })
    expect(A.resolveEpoch({ cli: 0, fallbackSeconds: 5 })).toEqual({ epochSeconds: 0, source: '--epoch' })
    expect(A.resolveEpoch({ env: '0', fallbackSeconds: 5 })).toEqual({ epochSeconds: 0, source: 'SOURCE_DATE_EPOCH' })
    expect(A.resolveEpoch({ fallbackSeconds: 123 })).toEqual({ epochSeconds: 123, source: 'source-commit-committer-time' })
    for (const bad of ['', '  ', 'NaN', '1.5', '-1', '1e9x']) expect(() => A.parseEpochValue(bad, '--epoch'), bad).toThrow()
    const b = A.build({ ...buildOpts(fixtureSource()), epochSeconds: 0 })
    expect(b.ok, (b.problems ?? []).join('\n')).toBe(true)
    expect(b.manifest!.normalized).toMatchObject({ epochSeconds: 0, epochSource: '--epoch' })
    expect(b.manifest!.builtAtISO).toBe('1970-01-01T00:00:00.000Z')
    expect([...new Set(A.parseTar(gunzipOf(b.artifactPath!)).map((r) => r.mtime))]).toEqual([0])
    const env = A.build({ ...buildOpts(fixtureSource()), sourceDateEpoch: '0' })
    expect(env.manifest!.normalized.epochSource).toBe('SOURCE_DATE_EPOCH')
    const bad = A.build({ ...buildOpts(fixtureSource()), sourceDateEpoch: 'soon' })
    expect(bad.ok).toBe(false)
    expect(bad.problems!.some((p) => /epoch: SOURCE_DATE_EPOCH: "soon" is not an integer/.test(p))).toBe(true)
  })
})
function gunzipOf(path: string | undefined) { return gunzipSync(readFileSync(path!)) }

describe('A8/A9/A10 gate and manifest regressions', () => {
  it('the vendor hook runs on the staged tree with all five inventories', async () => {
    const A = await api()
    const repo = fixtureRepo(HOOK_ARGV_STUB)
    process.env.HOOK_ARGV_OUT = join(repo, 'hook-argv.json')
    const b = A.build({ repoRoot: repo, src: fixtureSource(), storeDir: fixtureStore(), outDir: temp('p7t6-hookarg'), secretExceptions: [] })
    expect(b.ok, (b.problems ?? []).join('\n')).toBe(true)
    const argv = JSON.parse(readFileSync(join(repo, 'hook-argv.json'), 'utf8')) as string[]
    expect(argv[0]).toBe('--root')
    expect(argv[1]).toBe(join(b.staging!, 'oh-my-opendsh-9.9.9-fffffff'))
    expect(argv.slice(2)).toEqual(A.VENDORS.map((v) => `plugins/vendor/${v}`))
  })
  it('a stale declared exception fails the build', async () => {
    const A = await api()
    const r = A.build({ ...base(), src: fixtureSource(), secretExceptions: [{ path: 'node_modules/zod/does-not-exist.js', pattern: 'jwt-triplet', reason: 'stale' }] })
    expect(r.ok).toBe(false)
    expect(r.problems!.some((p) => /secret exception node_modules\/zod\/does-not-exist\.js:jwt-triplet is declared but no longer matches/.test(p))).toBe(true)
  })
  it('same file set, different enumeration order → byte-identical tar and manifest', async () => {
    const A = await api()
    const one = A.build({ ...base(), src: fixtureSource(), outDir: temp('p7t6-ord1') })
    const two = A.build({ ...base(), src: fixtureSource({ reversed: true }), outDir: temp('p7t6-ord2') })
    expect(one.ok && two.ok).toBe(true)
    expect(readFileSync(two.artifactPath!).equals(readFileSync(one.artifactPath!))).toBe(true)
    expect(readFileSync(two.manifestPath!, 'utf8')).toBe(readFileSync(one.manifestPath!, 'utf8'))
    expect(two.manifest!.artifactSha256).toBe(one.manifest!.artifactSha256)
  })
  it('counts and files[] agree, and the single root is registered (A10)', async () => {
    const A = await api()
    const b = A.build(buildOpts(fixtureSource()))
    expect(b.ok).toBe(true)
    const m = b.manifest!
    const tally = { files: 0, dirs: 0, symlinks: 0, totalBytes: 0 }
    for (const f of m.files) { if (f.type === 'file') tally.files++; else if (f.type === 'dir') tally.dirs++; else if (f.type === 'symlink') tally.symlinks++; tally.totalBytes += f.size }
    expect(m.counts).toMatchObject(tally)
    expect(m.root).toMatchObject({ path: m.product.artifactDir, type: 'dir' })
    const tar = A.parseTar(gunzipOf(b.artifactPath!))
    expect(new Set(tar.map((r) => r.path.split('/')[0]))).toEqual(new Set([m.product.artifactDir]))
    expect(tar.filter((r) => r.type === 'dir').length).toBe(m.counts.dirs + 1)
    const v = A.verify({ manifestPath: b.manifestPath! })
    expect(v.problems, v.problems.join('\n')).toEqual([])
  })
  it('a tampered manifest count is caught by verify (audit bases must agree)', async () => {
    const A = await api()
    const b = A.build(buildOpts(fixtureSource()))
    const path = b.manifestPath!
    const m = JSON.parse(readFileSync(path, 'utf8')) as Manifest
    m.counts.dirs += 1
    writeFileSync(path, JSON.stringify(m, null, 2) + '\n')
    const v = A.verify({ manifestPath: path })
    expect(v.ok).toBe(false)
    expect(v.problems.some((p) => /counts\.dirs says \d+ but files\[\] holds \d+/.test(p))).toBe(true)
  })
  it('plugin runtime faces come from exports["."] (A9)', async () => {
    const A = await api()
    const missing = A.build(buildOpts(fixtureSource({ extra: { 'patches/omo-dsh/omo-team/package.json': JSON.stringify({ name: '@oh-my-opendsh/omo-team', type: 'module', exports: { '.': './src/missing.ts' } }) } })))
    expect(missing.ok).toBe(false)
    expect(missing.problems!.some((p) => /plugin omo-team: exports\["\."\] = "\.\/src\/missing\.ts" points at .* absent from the source tree/.test(p))).toBe(true)
    const escaping = A.build(buildOpts(fixtureSource({ extra: { 'patches/omo-dsh/omo-agents/package.json': JSON.stringify({ name: '@oh-my-opendsh/omo-agents', type: 'module', exports: { '.': '../vendor/team-core/src/x.ts' } }) } })))
    expect(escaping.ok).toBe(false)
    expect(escaping.problems!.some((p) => /plugin omo-agents: exports\["\."\] .* does not stay inside the package directory/.test(p))).toBe(true)
    const conditional = A.build(buildOpts(fixtureSource({ extra: { 'patches/omo-dsh/omo-commands/package.json': JSON.stringify({ name: '@oh-my-opendsh/omo-commands', type: 'module', exports: { '.': { import: './src/index.ts', types: './src/index.ts' } } }) } })))
    expect(conditional.ok).toBe(false)
    expect(conditional.problems!.some((p) => /plugin omo-commands: exports\["\."\] is a conditional form/.test(p))).toBe(true)
    // The entry the closure promises must be a file the closure actually packs.
    const unshipped = A.build(buildOpts(fixtureSource({ extra: { 'patches/omo-dsh/omo-hooks/package.json': JSON.stringify({ name: '@oh-my-opendsh/omo-hooks', type: 'module', exports: { '.': './tests/only-in-tests.ts' } }), 'patches/omo-dsh/omo-hooks/tests/only-in-tests.ts': 'export const t = 1\n' } })))
    expect(unshipped.ok).toBe(false)
    expect(unshipped.problems!.some((p) => /which the closure rules did not pack/.test(p))).toBe(true)
  })
})

describe('builder closure + gate legs (segment 1 originals)', () => {
  it('builds a reproducible artifact whose manifest matches the tarball', async () => {
    const A = await api()
    const b1 = A.build({ ...buildOpts(fixtureSource()), keepStaging: true })
    expect(b1.ok, (b1.problems ?? []).join('\n')).toBe(true)
    const first = readFileSync(b1.artifactPath!)
    const b2 = A.build(buildOpts(fixtureSource()))
    expect(readFileSync(b2.artifactPath!).equals(first)).toBe(true)
    const m = b1.manifest!
    expect(m.counts.files).toBeGreaterThan(20)
    expect(m.counts.symlinks).toBe(A.VENDORS.length)
    const paths = new Set(m.files.map((f) => f.path))
    for (const v of A.VENDORS) {
      expect(paths.has(`node_modules/@oh-my-opencode/${v}`), `link for ${v}`).toBe(true)
      expect(paths.has(`plugins/vendor/${v}/src/x.ts`), `vendor file ${v}`).toBe(true)
    }
    expect(m.files.filter((f) => f.type === 'symlink').every((f) => f.link === `../../plugins/vendor/${f.path.split('/').pop()}`)).toBe(true)
    expect([...paths].some((p) => p.includes('tsconfig'))).toBe(false)
    expect(m.excluded.filter((e) => e.reason === 'dev-time-config').length).toBe(A.PLUGINS.length)
    expect(A.verify({ manifestPath: b1.manifestPath! }).problems).toEqual([])
  })
  it('verify() names a tampered artifact instead of passing', async () => {
    const A = await api()
    const b = A.build(buildOpts(fixtureSource()))
    writeFileSync(b.artifactPath!, Buffer.concat([readFileSync(b.artifactPath!).subarray(0, 64), Buffer.from('junk'), readFileSync(b.artifactPath!).subarray(65)]))
    const v = A.verify({ manifestPath: b.manifestPath! })
    expect(v.ok).toBe(false)
    expect(v.problems.some((p) => /sha256 mismatch|not readable as gzip/.test(p))).toBe(true)
  })
  const neg = () => base()
  it('fails by name when one plugin or one signed vendor inventory is missing', async () => {
    const A = await api()
    const r = A.build({ ...neg(), src: fixtureSource({ drop: ['patches/omo-dsh/omo-team/package.json', 'patches/omo-dsh/omo-team/src/index.ts'] }) })
    expect(r.ok).toBe(false)
    expect(r.problems!.some((p) => /plugin omo-team: missing/.test(p))).toBe(true)
    expect(r.problems!.some((p) => /omo-agents/.test(p))).toBe(false)
    const r2 = A.build({ ...neg(), src: fixtureSource({ drop: ['patches/omo-dsh/vendor/team-core/VENDOR-MANIFEST.json'] }) })
    expect(r2.problems!.some((p) => /vendor team-core: missing .*VENDOR-MANIFEST\.json/.test(p))).toBe(true)
  })
  it('the store must carry exactly one lockfile-pinned copy of each dependency', async () => {
    const A = await api()
    const drift = A.build({ ...neg(), src: fixtureSource(), storeDir: fixtureStore({ 'zod@9.9.9/node_modules/zod/index.js': 'x\n', 'undici@8.11.2/node_modules/undici/index.js': 'x\n' }) })
    expect(drift.problems!.some((p) => /zod@9\.9\.9 is not pinned by the source commit's pnpm-lock\.yaml/.test(p))).toBe(true)
    const dup = A.build({ ...neg(), src: fixtureSource(), storeDir: fixtureStore({ 'zod@4.6.5/node_modules/zod/index.js': 'x\n', 'zod@4.1.0/node_modules/zod/index.js': 'x\n', 'undici@8.11.2/node_modules/undici/index.js': 'x\n' }) })
    expect(dup.problems!.some((p) => /dependency zod: expected exactly one/.test(p))).toBe(true)
  })
  it('a dev-time test file inside a plugin is EXCLUDED and recorded; vendor payload tests are kept', async () => {
    const A = await api()
    const r = A.build({ ...neg(), src: fixtureSource({ extra: { 'patches/omo-dsh/omo-team/tests/dev-only.test.ts': 'leak\n', 'patches/omo-dsh/vendor/shared-skills/skills/some-skill/tests/payload.py': 'payload\n' } }) })
    expect(r.ok, (r.problems ?? []).join('\n')).toBe(true)
    const paths = r.manifest!.files.map((f) => f.path)
    expect(paths.some((p) => p.includes('dev-only.test.ts'))).toBe(false)
    expect(r.manifest!.excluded.some((e) => e.path.endsWith('tests/dev-only.test.ts') && e.reason === 'dev-time-test-inside-plugin')).toBe(true)
    expect(paths).toContain('plugins/vendor/shared-skills/skills/some-skill/tests/payload.py')
    expect(r.manifest!.files.find((f) => f.path === 'plugins/vendor/shared-skills/skills/some-skill/tests/payload.py')!.mode).toBe(0o755)
  })
  it('a secret file or secret content fails the build by name', async () => {
    const A = await api()
    const secret = A.build({ ...neg(), src: fixtureSource({ extra: { 'patches/omo-dsh/omo-hooks/src/leak.ts': `const t = "ghp_${'A'.repeat(40)}"\n` } }) })
    expect(secret.problems!.some((p) => /secret scan: .* matched github-token/.test(p))).toBe(true)
    const file = A.build({ ...neg(), src: fixtureSource({ extra: { 'patches/omo-dsh/omo-agents/src/deploy.pem': 'not a key\n' } }) })
    expect(file.problems!.some((p) => /hygiene: .*deploy\.pem: secret-looking filename/.test(p))).toBe(true)
  })
  it('an undeclared secret inside a materialized dependency fails the build', async () => {
    const A = await api()
    const r = A.build({ ...neg(), src: fixtureSource(), storeDir: fixtureStore({ 'zod@4.6.5/node_modules/zod/index.js': `const t = "npm_${'a'.repeat(36)}"\n`, 'zod@4.6.5/node_modules/zod/package.json': '{"name":"zod","version":"4.6.5"}\n', 'undici@8.11.2/node_modules/undici/index.js': 'x\n', 'undici@8.11.2/node_modules/undici/package.json': '{"name":"undici","version":"8.11.2"}\n' }) })
    expect(r.problems!.some((p) => /secret scan: node_modules\/zod\/index\.js matched npm-token/.test(p))).toBe(true)
  })
  it('hygiene names the dev-time faces that must never reach the artifact', async () => {
    const A = await api()
    const bad = A.assertHygiene(['tests/e2e/drive.mjs', 'plugins/omo-team/tests/x.ts', 'plugins/omo-team/node_modules/leftover/index.js', 'node_modules/randompkg/index.js', '.omo/dist/x', 'plugins/omo-hooks/src/.env'])
    expect(bad.length).toBe(6)
    expect(A.assertHygiene(['plugins/omo-hooks/src/index.ts', 'plugins/vendor/shared-skills/skills/some-skill/tests/payload.py', 'node_modules/zod/index.js', 'node_modules/@oh-my-opencode/team-core', 'node_modules/@oh-my-opencode'])).toEqual([])
  })
  it('secret scan catches the credential families and stays quiet on ordinary code', async () => {
    const A = await api()
    const hit = (content: string) => A.scanSecrets([{ path: 'plugins/x/f.ts', content: Buffer.from(content) }]).map((h) => h.pattern)
    expect(hit(`k = "ghp_${'A'.repeat(40)}"`)).toContain('github-token')
    expect(hit('AKIA' + 'A'.repeat(16))).toContain('aws-access-key-id')
    expect(hit('-----BEGIN RSA PRIVATE KEY-----')).toContain('private-key-block')
    expect(hit('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U')).toContain('jwt-triplet')
    expect(hit('export const answer = 42\n')).toEqual([])
    expect(A.scanLocalPaths([{ path: 'plugins/x/f.ts', content: Buffer.from('open("/home/someone/secret")') }], ['/home/someone']).length).toBe(1)
  })
  it('tar round-trips files, dirs and symlinks and splits long paths via USTAR prefix', async () => {
    const A = await api()
    const long = `plugins/vendor/shared-skills/skills/${'x'.repeat(40)}/${'y'.repeat(40)}/SKILL.md`
    const entries = [
      { path: 'plugins/a.ts', content: Buffer.from('a\n'), mode: 0o644 },
      { path: long, content: Buffer.from('long\n'), mode: 0o644 },
      { path: 'node_modules/@oh-my-opencode/team-core', link: '../../plugins/vendor/team-core' },
    ]
    const { tar, records } = A.tarFromEntries(entries, { epochSeconds: 1700000000 })
    const parsed = A.parseTar(tar)
    expect(parsed.map((p) => p.path)).toEqual(['plugins/a.ts', long, 'node_modules/@oh-my-opencode/team-core'])
    expect(parsed[1].sha256).toBe(records[1].sha256)
    expect(parsed[2].type).toBe('symlink')
    expect(parsed[2].link).toBe('../../plugins/vendor/team-core')
    expect(A.gzipStable(tar).equals(A.gzipStable(tar))).toBe(true)
    expect(A.gzipStable(tar).subarray(4, 10)).toEqual(Buffer.from([0, 0, 0, 0, 0, 0xff]))
  })
  it('refuses to silently truncate a path the USTAR format cannot encode', async () => {
    const A = await api()
    expect(() => A.tarFromEntries([{ path: `plugins/${'z'.repeat(300)}/f.ts`, content: Buffer.from('x'), mode: 0o644 }], { epochSeconds: 0 })).toThrow(/USTAR cannot encode path/)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// Batch 2: A7 candidate verification, the prepare/publish split, and five verify
// tamper arms. All git legs run in THROWAWAY /tmp repos; the real repo is never
// written to.
// ─────────────────────────────────────────────────────────────────────────────

/** A commit-mode artifact in a throwaway git repo, ready for candidate checks. */
function candidateFixture(A: Api) {
  const g = gitRepo(fixtureFiles())
  const out = temp('p7t6-cand')
  const b = A.build({ repoRoot: g.dir, commit: g.commit, outDir: out, storeDir: fixtureStore(), secretExceptions: [] as Exc[] })
  if (!b.ok) throw new Error((b.problems ?? []).join('\n'))
  const opts = { repoRoot: g.dir, commit: g.commit, manifestPath: b.manifestPath!, storeDir: fixtureStore(), secretExceptions: [] as Exc[] }
  return { g, b, out, opts }
}

describe('A7 candidate verification: contaminated store / moved gate / edited lockfile', () => {
  it('a clean candidate re-derives byte-identically, with store and gate digests reported', async () => {
    const A = await api()
    const { g, b, opts } = candidateFixture(A)
    const v = A.verifyCandidate({ ...opts, outDir: join(temp('p7t6-cand-v'), 'recheck') })
    expect(v.problems, v.problems.join('\n')).toEqual([])
    expect(v.report!.commit).toBe(g.commit)
    expect(v.report!.rebuiltArtifactSha256).toBe(b.manifest!.artifactSha256)
    expect(v.report!.rebuiltVendorHook).toBe('PASS: checked=425 \u00b7 violations=0')
    expect(v.report!.thirdParty.length).toBe(2)
    const zod = v.report!.thirdParty.find((r) => (r as { name: string }).name === 'zod') as Record<string, unknown>
    expect(zod.declaredName).toBe('zod')
    expect(zod.declaredVersion).toBe('4.6.5')
    expect(zod.lockStanzas).toBe(1)
    expect(typeof zod.contentSha256).toBe('string')
    // the manifest froze the same digests the live inputs still carry
    const mf = b.manifest!.closure.thirdParty.find((d) => d.name === 'zod')!
    expect(mf.lockStanzaSha256).toBe(zod.lockStanzaSha256)
    expect(mf.contentSha256).toBe(zod.contentSha256)
    expect(mf.lockedStanzas).toBe(1)
    expect(A.lockStanzas(readFileSync(join(g.dir, 'pnpm-lock.yaml'), 'utf8'), 'zod', '4.6.5').length).toBe(1)
    expect(A.lockStanzas(readFileSync(join(g.dir, 'pnpm-lock.yaml'), 'utf8'), 'zod', '9.9.9')).toEqual([])
  })
  it('a store whose package version was changed after the candidate is RED', async () => {
    const A = await api()
    const { opts } = candidateFixture(A)
    const store = opts.storeDir!
    writeFileSync(join(store, 'zod@4.6.5/node_modules/zod/package.json'), '{"name":"zod","version":"4.1.0"}\n')
    const r = A.verifyCandidate({ ...opts, outDir: join(temp('p7t6-cand-cont'), 'recheck') })
    expect(r.ok).toBe(false)
    expect(r.problems.some((p) => /candidate store: zod@4\.6\.5 declares name="zod" version="4\.1\.0" but the manifest froze zod@4\.6\.5/.test(p))).toBe(true)
    expect(r.problems.some((p) => /content sha256 is [0-9a-f]{12} now, the candidate recorded [0-9a-f]{12} — dependency bytes drifted/.test(p))).toBe(true)
  })
  it('a contaminated store also fails at BUILD time (directory pin vs its own package.json)', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const store = fixtureStore({
      'zod@4.6.5/node_modules/zod/index.js': 'export const zod = 1\n',
      'zod@4.6.5/node_modules/zod/package.json': '{"name":"zod","version":"4.1.0"}\n',
      'undici@8.11.2/node_modules/undici/index.js': 'export const undici = 1\n',
      'undici@8.11.2/node_modules/undici/package.json': '{"name":"undici","version":"8.11.2"}\n',
    })
    const b = A.build({ repoRoot: g.dir, commit: g.commit, outDir: temp('p7t6-cand-build'), storeDir: store, secretExceptions: [] })
    expect(b.ok).toBe(false)
    expect(b.problems!.some((p) => /dependency zod: store entry zod@4\.6\.5 declares name="zod" version="4\.1\.0" in its own package\.json — the store content does not match the directory pin \(contaminated store\)/.test(p))).toBe(true)
  })
  it('the vendor-integrity gate must BE the candidate copy: gate drift is RED', async () => {
    const A = await api()
    const { g, opts } = candidateFixture(A)
    writeFileSync(join(g.dir, 'scripts', 'vendor-manifest.mjs'), 'console.log("PASS: checked=425 \\u00b7 violations=0") // quietly edited after the candidate\n')
    const r = A.verifyCandidate({ ...opts, outDir: join(temp('p7t6-cand-gate'), 'recheck') })
    expect(r.ok).toBe(false)
    expect(r.problems.some((p) => /candidate gate drift: scripts\/vendor-manifest\.mjs at the candidate is sha256 [0-9a-f]{12}, the installed copy is [0-9a-f]{12}/.test(p))).toBe(true)
    expect(r.report!.hookCommitSha256 !== r.report!.hookWorktreeSha256).toBe(true)
  })
  it('editing the lockfile integrity after the candidate is RED (and a lock without integrity never builds)', async () => {
    const A = await api()
    const { g, opts } = candidateFixture(A)
    // (a) a WORKTREE lock edit is irrelevant: the lock that counts is the candidate's.
    const lock = readFileSync(join(g.dir, 'pnpm-lock.yaml'), 'utf8')
    writeFileSync(join(g.dir, 'pnpm-lock.yaml'), lock.replace('sha512-ZoDzFakeLockTokenAAAAAAA', 'sha512-ZoDzTAMPEREDLockTokenAAAAA'))
    const worktreeOnly = A.verifyCandidate({ ...opts, outDir: join(temp('p7t6-cand-lock'), 'recheck') })
    expect(worktreeOnly.problems, worktreeOnly.problems.join('\n')).toEqual([])
    // (b) a COMMITTED lock edit moves the candidate, and the frozen stanza hash catches it
    const head = commitFixtureChange(g.dir, 'tamper the zod integrity token')
    const moved = A.verifyCandidate({ ...opts, commit: head, outDir: join(temp('p7t6-cand-lock1b'), 'recheck') })
    expect(moved.ok).toBe(false)
    expect(moved.problems.some((p) => /candidate lockfile: the zod@4\.6\.5 stanza changed \([0-9a-f]{12} -> [0-9a-f]{12}\)/.test(p))).toBe(true)
    // (c) a lock that carries no integrity token can never certify a dependency
    writeFileSync(join(g.dir, 'pnpm-lock.yaml'), "lockfileVersion: '9.0'\n\npackages:\n\n  zod@4.6.5:\n    resolution: {tarball: https://example.invalid/zod.tgz}\n\n  undici@8.11.2:\n    resolution: {tarball: https://example.invalid/undici.tgz}\n\nsnapshots:\n\n  zod@4.6.5: {}\n\n  undici@8.11.2: {}\n")
    const noIntegrity = commitFixtureChange(g.dir, 'lock without integrity')
    const nb = A.build({ repoRoot: g.dir, commit: noIntegrity, outDir: temp('p7t6-cand-lock2'), storeDir: fixtureStore(), secretExceptions: [] })
    expect(nb.ok, (nb.problems ?? []).join('\n')).toBe(false)
    expect(nb.problems!.some((p) => /carries no `resolution: \{integrity: sha512-…\}` token/.test(p))).toBe(true)
    const vc = A.verifyCandidate({ ...opts, commit: noIntegrity, outDir: join(temp('p7t6-cand-lock3'), 'recheck') })
    expect(vc.problems.some((p) => /candidate lockfile: zod@4\.6\.5 lost its integrity token in the candidate's pnpm-lock\.yaml/.test(p))).toBe(true)
  })
})

describe('prepare/publish split: freeze a candidate commit, then publish from it', () => {
  it('prepare --dry-run reports the version token, the tracked change set and the plan, and writes nothing', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const before = gitShell(g.dir, ['rev-parse', 'HEAD'])
    const out = join(temp('p7t6-prep-dry'), 'dist')
    const r = A.prepareRelease({ repoRoot: g.dir, version: '9.10.0', dryRun: true, outDir: out, storeDir: fixtureStore(), secretExceptions: [] })
    expect(r.ok).toBe(true)
    expect(r.dryRun).toBe(true)
    expect(r.planned!.currentVersion).toBe('9.9.9')
    expect(r.planned!.version).toBe('9.10.0')
    expect(r.planned!.trackedChanges).toEqual(['package.json'])
    expect(r.planned!.parentCommit).toBe(before.slice(0, 7))
    expect(r.planned!.candidateCommit).toBeNull()
    expect(r.planned!.artifactName).toBe('oh-my-opendsh-9.10.0-<candidate>.tar.gz')
    expect(r.planned!.artifactNameBasis).toContain('short sha of the release commit')
    expect(r.warnings!.some((w) => /PRE-FREEZE PARENT — an estimate/.test(w))).toBe(true)
    expect(existsSync(out)).toBe(false)
    expect(gitShell(g.dir, ['rev-parse', 'HEAD'])).toBe(before)
    expect(gitShell(g.dir, ['status', '--porcelain'])).toBe('')
    expect(readFileSync(join(g.dir, 'package.json'), 'utf8')).toContain('"9.9.9"')
  })
  it('prepare freezes a candidate commit, builds from it, and publish then verifies clean (read-only)', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const parent = gitShell(g.dir, ['rev-parse', 'HEAD'])
    const out = temp('p7t6-prep')
    const r = A.prepareRelease({ repoRoot: g.dir, version: '9.10.0', outDir: out, storeDir: fixtureStore(), secretExceptions: [] })
    expect(r.ok, r.problems.join('\n')).toBe(true)
    expect(gitShell(g.dir, ['log', '--format=%s'])).toContain('release: 9.10.0')
    const candidate = r.candidateCommit!
    expect(candidate !== parent).toBe(true)
    expect(gitShell(g.dir, ['rev-parse', 'HEAD'])).toBe(candidate)
    expect(r.planned!.candidateCommit).toBe(candidate.slice(0, 7))
    expect(r.candidateCommit).toBe(candidate)
    expect(r.parentCommit).toBe(parent)
    expect(r.planned!.artifactName).toBe(basenameOf(r.manifest!.artifact))
    expect(r.manifest!.source.commit).toBe(candidate)
    expect(r.manifest!.product.version).toBe('9.10.0')
    expect(A.verify({ manifestPath: r.manifestPath! }).problems).toEqual([])
    const p = A.verifyPublish({ repoRoot: g.dir, manifestPath: r.manifestPath! })
    expect(p.problems, p.problems.join('\n')).toEqual([])
    expect(p.report.head).toBe(candidate.slice(0, 7))
    expect(p.report.candidate).toBe(candidate.slice(0, 7))
    expect(existsSync(join(out, `${r.manifest!.artifact}.release.json`))).toBe(true)
    // publish is read-only: nothing moved, nothing dirty
    expect(gitShell(g.dir, ['rev-parse', 'HEAD'])).toBe(candidate)
    expect(gitShell(g.dir, ['status', '--porcelain'])).toBe('')
  })
  it('changing tracked content after prepare ⇒ publish is RED', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const out = temp('p7t6-prep-dirty')
    const r = A.prepareRelease({ repoRoot: g.dir, version: '9.10.0', outDir: out, storeDir: fixtureStore(), secretExceptions: [] })
    expect(r.ok, r.problems.join('\n')).toBe(true)
    writeFileSync(join(g.dir, 'LICENSE'), 'edited after the candidate\n')
    const p = A.verifyPublish({ repoRoot: g.dir, manifestPath: r.manifestPath! })
    expect(p.ok).toBe(false)
    expect(p.problems.some((x) => /publish: 1 tracked modification\(s\) since the candidate \(LICENSE\)/.test(x))).toBe(true)
    // committing on top also fails: the candidate is no longer HEAD
    gitShell(g.dir, ['-c', 'user.email=fixture@fixture', '-c', 'user.name=fixture', 'add', '-A'])
    gitShell(g.dir, ['-c', 'user.email=fixture@fixture', '-c', 'user.name=fixture', 'commit', '-q', '-m', 'post-candidate'])
    const p2 = A.verifyPublish({ repoRoot: g.dir, manifestPath: r.manifestPath! })
    expect(p2.problems.some((x) => /publish: HEAD is [0-9a-f]{7} but the frozen candidate is [0-9a-f]{7}/.test(x))).toBe(true)
  })
  it('prepare refuses a dirty worktree, a non-semver token and an unchanged version', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const parent = gitShell(g.dir, ['rev-parse', 'HEAD'])
    const out = join(temp('p7t6-prep-refuse'), 'dist')
    const frozen = A.prepareRelease({ repoRoot: g.dir, version: '9.10.0', outDir: out, storeDir: fixtureStore(), secretExceptions: [] })
    expect(frozen.ok, frozen.problems.join('\n')).toBe(true)
    const candidateHead = gitShell(g.dir, ['rev-parse', 'HEAD'])
    expect(frozen.candidateCommit).toBe(candidateHead)
    expect(frozen.parentCommit).toBe(parent)
    // R1-T1: a refusal must leave the branch exactly where it was. Pinned twice on
    // purpose (HEAD itself, and the shape of the history under it) so deleting one
    // assertion cannot silently weaken the leg.
    const headUntouched = (label: string) => {
      expect(gitShell(g.dir, ['rev-parse', 'HEAD']), label).toBe(candidateHead)
      expect(gitShell(g.dir, ['rev-parse', 'HEAD^']), label).toBe(parent)
      expect(gitShell(g.dir, ['rev-list', '--count', 'HEAD']), label).toBe('2')
    }
    headUntouched('after the freeze')
    writeFileSync(join(g.dir, 'LICENSE'), 'uncommitted\n')
    const r1 = A.prepareRelease({ repoRoot: g.dir, version: '9.11.0', outDir: out, storeDir: fixtureStore(), secretExceptions: [] })
    expect(r1.ok).toBe(false)
    expect(r1.problems.some((p) => /a release candidate must be frozen; commit or revert them first/.test(p))).toBe(true)
    headUntouched('dirty-worktree refusal')
    for (const bad of ['9.10', 'v9.10.0', '', '9.10.0 9.11.0']) {
      const r2 = A.prepareRelease({ repoRoot: g.dir, version: bad, outDir: out, storeDir: fixtureStore(), secretExceptions: [] })
      expect(r2.ok, bad).toBe(false)
      expect(r2.problems.some((p) => /is not a plain semver token/.test(p)), bad).toBe(true)
      headUntouched(`semver refusal "${bad}"`)
    }
    // The unchanged-version refusal only means something on a CLEAN tree: with a
    // dirty worktree prepare refuses for the freeze reason and the version check is
    // never reached, so the leg would pass for the wrong reason.
    gitShell(g.dir, ['checkout', '--', 'LICENSE'])
    expect(gitShell(g.dir, ['status', '--porcelain'])).toBe('')
    const same = A.prepareRelease({ repoRoot: g.dir, version: '9.10.0', outDir: out, storeDir: fixtureStore(), secretExceptions: [] })
    expect(same.ok).toBe(false)
    expect(same.problems.some((p) => /nothing to freeze/.test(p))).toBe(true)
    headUntouched('unchanged-version refusal')
    expect(gitShell(g.dir, ['log', '--format=%s'])).toContain('release: 9.10.0')
    expect(gitShell(g.dir, ['log', '--format=%s'])).not.toContain('release: 9.11.0')
    // …and the same refusal in an independent fixture that was never frozen at all
    const g2 = gitRepo(fixtureFiles())
    const g2head = gitShell(g2.dir, ['rev-parse', 'HEAD'])
    const never = A.prepareRelease({ repoRoot: g2.dir, version: '9.9.9', outDir: join(temp('p7t6-prep-refuse2'), 'dist'), storeDir: fixtureStore(), secretExceptions: [] })
    expect(never.ok).toBe(false)
    expect(never.problems.some((p) => /nothing to freeze/.test(p))).toBe(true)
    expect(gitShell(g2.dir, ['rev-parse', 'HEAD'])).toBe(g2head)
    expect(gitShell(g2.dir, ['rev-list', '--count', 'HEAD'])).toBe('1')
    expect(gitShell(g2.dir, ['status', '--porcelain'])).toBe('')
    expect(gitShell(g2.dir, ['log', '--format=%s'])).not.toContain('release:')
    expect(existsSync(join(g.dir, 'node_modules'))).toBe(false)
  })
})
function basenameOf(p: string) { return p.split('/').pop()! }

describe('verify() tamper arms (five counter-examples, one per audit basis)', () => {
  const built = async (A: Api, name: string) => {
    const b = A.build({ ...buildOpts(fixtureSource()), outDir: temp(name) })
    if (!b.ok) throw new Error((b.problems ?? []).join('\n'))
    return b
  }
  it('arm 1 — artifact bytes flipped: artifact sha mismatch', async () => {
    const A = await api()
    const b = await built(A, 'p7t6-arm1')
    const bytes = readFileSync(b.artifactPath!)
    bytes[ bytes.length - 10 ] ^= 0xff
    writeFileSync(b.artifactPath!, bytes)
    const v = A.verify({ manifestPath: b.manifestPath! })
    expect(v.ok).toBe(false)
    expect(v.problems.some((p) => /artifact sha256 mismatch: recorded [0-9a-f]{64}/.test(p))).toBe(true)
  })
  it('arm 2 — one per-file sha in the manifest bumped: absent/unfaithful entry', async () => {
    const A = await api()
    const b = await built(A, 'p7t6-arm2')
    const m = JSON.parse(readFileSync(b.manifestPath!, 'utf8')) as Manifest
    const rec = m.files.find((f) => f.type === 'file' && typeof f.sha256 === 'string')!
    const hash = String(rec.sha256)
    rec.sha256 = 'deadbeef' + hash.slice(8)
    writeFileSync(b.manifestPath!, JSON.stringify(m, null, 2) + '\n')
    const v = A.verify({ manifestPath: b.manifestPath! })
    expect(v.problems.some((p) => /manifest lists 1 entr\(ies\) absent\/unfaithful in the tarball/.test(p))).toBe(true)
  })
  it('arm 3 — counts bumped against the list: audit bases disagree', async () => {
    const A = await api()
    const b = await built(A, 'p7t6-arm3')
    const m = JSON.parse(readFileSync(b.manifestPath!, 'utf8')) as Manifest
    m.counts.files += 1
    writeFileSync(b.manifestPath!, JSON.stringify(m, null, 2) + '\n')
    const v = A.verify({ manifestPath: b.manifestPath! })
    expect(v.problems.some((p) => /counts\.files says \d+ but files\[\] holds \d+/.test(p))).toBe(true)
    expect(v.problems.some((p) => /counts\.files says \d+ but the tarball carries \d+/.test(p))).toBe(true)
  })
  it('arm 4 — inner tar sha bumped: inner tar sha256 mismatch', async () => {
    const A = await api()
    const b = await built(A, 'p7t6-arm4')
    const m = JSON.parse(readFileSync(b.manifestPath!, 'utf8')) as Manifest
    m.tarSha256 = 'ff'.repeat(32)
    writeFileSync(b.manifestPath!, JSON.stringify(m, null, 2) + '\n')
    const v = A.verify({ manifestPath: b.manifestPath! })
    expect(v.problems.some((p) => /inner tar sha256 mismatch/.test(p))).toBe(true)
  })
  it('arm 5 — manifest pointing at a missing artifact: named, not a crash', async () => {
    const A = await api()
    const b = await built(A, 'p7t6-arm5')
    rmSync(b.artifactPath!)
    const v = A.verify({ manifestPath: b.manifestPath! })
    expect(v.ok).toBe(false)
    expect(v.problems.some((p) => /is not readable next to the manifest/.test(p))).toBe(true)
  })
})

// ── helpers shared by the D-1/D-2/D-3 and B2 legs ────────────────────────────
function sha256File(path: string) { return createHash('sha256').update(readFileSync(path)).digest('hex') }
function captureStdout(fn: () => number) {
  // usage()/report lines go to stderr and stdout; capture both.
  const orig = [process.stdout.write.bind(process.stdout), process.stderr.write.bind(process.stderr)]
  const buf: string[] = []
  const sink = (c: string | string[]) => { buf.push(String(c)); return true }
  ;(process.stdout as unknown as { write: unknown }).write = sink
  ;(process.stderr as unknown as { write: unknown }).write = sink
  try { return { rc: fn(), out: buf.join('') } } finally {
    ;(process.stdout as unknown as { write: unknown }).write = orig[0]
    ;(process.stderr as unknown as { write: unknown }).write = orig[1]
  }
}
function commitFixtureChange(dir: string, msg: string) {
  gitShell(dir, ['-c', 'user.email=fixture@fixture', '-c', 'user.name=fixture', 'add', '-A'])
  gitShell(dir, ['-c', 'user.email=fixture@fixture', '-c', 'user.name=fixture', 'commit', '-q', '-m', msg])
  return gitShell(dir, ['rev-parse', 'HEAD'])
}
function installedHook(dir: string, body: string) {
  const p = join(dir, 'scripts', 'vendor-manifest.mjs')
  writeFileSync(p, body)
  commitFixtureChange(dir, 'install a fixture gate')
  return p
}
const LEAK = `const leaked = "npm_${'a'.repeat(36)}"\nexport default leaked\n`

describe('D-1 prepare rollback: a gate failure must leave no candidate commit', () => {
  it('a gate failure after the freeze ⇒ reset --hard back to the parent, branch clean, retry succeeds', async () => {
    const A = await api()
    // a secret inside the closure, committed, so the candidate itself is unshippable
    const g = gitRepo(fixtureFiles())
    const parent = gitShell(g.dir, ['rev-parse', 'HEAD'])
    // the secret is planted as its OWN commit, so the rollback target is distinct
    writeFileSync(join(g.dir, 'patches/omo-dsh/omo-agents/src/leak.ts'), LEAK)
    const frozen0 = commitFixtureChange(g.dir, 'plant a secret in a plugin face')
    const out = temp('p7t6-rollback')
    // CLI level first: the release train must not be left with a stuck commit.
    const cli = A.main(['--repo', g.dir, '--out', join(out, 'cli'), '--store', fixtureStore(), '--prepare-release', '9.10.0', '--secret-exceptions', 'none'])
    expect(cli).toBe(1)
    expect(gitShell(g.dir, ['rev-parse', 'HEAD'])).toBe(frozen0)
    expect(gitShell(g.dir, ['log', '--format=%s'])).not.toContain('release: 9.10.0')
    expect(gitShell(g.dir, ['status', '--porcelain'])).toBe('')
    expect(JSON.parse(readFileSync(join(g.dir, 'package.json'), 'utf8')).version).toBe('9.9.9')
    // API level: the same injection, with the structured report
    const frozen = gitShell(g.dir, ['rev-parse', 'HEAD'])
    const r = A.prepareRelease({ repoRoot: g.dir, version: '9.10.0', outDir: out, storeDir: fixtureStore(), secretExceptions: [] })
    expect(r.ok).toBe(false)
    expect(r.problems.some((p) => /secret scan: plugins\/omo-agents\/src\/leak\.ts matched npm-token/.test(p))).toBe(true)
    expect(r.rolledBack).toBe(true)
    expect(r.problems.some((p) => /did not produce a shippable artifact — rolled back with `git reset --hard /.test(p))).toBe(true)
    expect(gitShell(g.dir, ['rev-parse', 'HEAD'])).toBe(frozen)
    expect(r.candidateCommit !== gitShell(g.dir, ['rev-parse', 'HEAD'])).toBe(true)
    expect(gitShell(g.dir, ['rev-parse', 'HEAD^'])).toBe(parent)
    expect(gitShell(g.dir, ['log', '--format=%s'])).not.toContain('release: 9.10.0')
    expect(gitShell(g.dir, ['status', '--porcelain'])).toBe('')
    expect(JSON.parse(readFileSync(join(g.dir, 'package.json'), 'utf8')).version).toBe('9.9.9')
    // fix the gate and retry: the branch is usable again
    rmSync(join(g.dir, 'patches/omo-dsh/omo-agents/src/leak.ts'))
    const fixed = commitFixtureChange(g.dir, 'remove the planted secret')
    const retry = A.prepareRelease({ repoRoot: g.dir, version: '9.10.0', outDir: join(out, 'retry'), storeDir: fixtureStore(), secretExceptions: [] })
    expect(retry.ok, (retry.problems ?? []).join('\n')).toBe(true)
    expect(gitShell(g.dir, ['log', '--format=%s'])).toContain('release: 9.10.0')
    expect(gitShell(g.dir, ['rev-parse', 'HEAD'])).toBe(retry.candidateCommit)
    expect(retry.candidateCommit !== fixed).toBe(true)
    expect(retry.manifest!.artifact).toBe(`oh-my-opendsh-9.10.0-${String(retry.candidateCommit).slice(0, 7)}.tar.gz`)
  })
  it('a commit hook may veto the freeze: HEAD untouched, package.json restored, no --no-verify path', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const before = gitShell(g.dir, ['rev-parse', 'HEAD'])
    const hook = join(g.dir, '.git', 'hooks', 'pre-commit')
    mkdirSync(dirname(hook), { recursive: true })
    writeFileSync(hook, '#!/bin/sh\necho "release vetoed by the repo hook" >&2\nexit 1\n')
    chmodSync(hook, 0o755)
    const r = A.prepareRelease({ repoRoot: g.dir, version: '9.10.0', outDir: temp('p7t6-hookveto'), storeDir: fixtureStore(), secretExceptions: [] })
    expect(r.ok).toBe(false)
    expect(r.rolledBack).toBe(false)
    expect(r.problems.some((p) => /the release commit was refused/.test(p))).toBe(true)
    expect(r.problems.some((p) => /commit hooks are NOT bypassed \(no --no-verify\)/.test(p))).toBe(true)
    expect(gitShell(g.dir, ['rev-parse', 'HEAD'])).toBe(before)
    expect(gitShell(g.dir, ['log', '--format=%s'])).not.toContain('release: 9.10.0')
    expect(gitShell(g.dir, ['status', '--porcelain'])).toBe('')
    expect(JSON.parse(readFileSync(join(g.dir, 'package.json'), 'utf8')).version).toBe('9.9.9')
    rmSync(hook)
    const ok = A.prepareRelease({ repoRoot: g.dir, version: '9.10.0', outDir: temp('p7t6-hookveto2'), storeDir: fixtureStore(), secretExceptions: [] })
    expect(ok.ok, (ok.problems ?? []).join('\n')).toBe(true)
  })
})

describe('D-3 CLI --secret-exceptions channel', () => {
  it('the two registered zod exceptions are stale on the fixture; `none` clears them; a wrong path is still red', /* L15-10: these spawn several real CLI subprocesses; under full-suite load they exceeded the 5s default and reddened the whole face (measured in P7-T15 批3 full run). */ { timeout: 120_000 }, async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const out = temp('p7t6-d3')
    const argv = ['--commit', g.commit, '--repo', g.dir, '--out', out, '--store', fixtureStore()]
    const stale = captureStdout(() => A.main(argv))
    expect(stale.rc).toBe(1)
    expect(stale.out).toContain('is declared but no longer matches')
    const none = captureStdout(() => A.main([...argv, '--secret-exceptions', 'none']))
    expect(none.rc).toBe(0)
    const wrong = captureStdout(() => A.main([...argv, '--out', join(out, 'wrong'), '--secret-exceptions', 'patches/omo-dsh/omo-agents/src/index.ts:url-basic-auth']))
    expect(wrong.rc).toBe(1)
    expect(wrong.out).toContain('patches/omo-dsh/omo-agents/src/index.ts:url-basic-auth is declared but no longer matches')
    expect(wrong.out).not.toContain('undefined:undefined')
    // the CLI value must be parsed into {path, pattern}, never a bare string
    const shapes = A.build({ repoRoot: g.dir, commit: g.commit, outDir: join(out, 'shape'), storeDir: fixtureStore(), secretExceptions: [{ path: 'a/b.ts', pattern: 'nope' }] })
    expect(shapes.ok).toBe(false)   // a declared exception that never matches is stale by design
    expect(shapes.problems!.some((p) => /secret exception a\/b\.ts:nope is declared but no longer matches/.test(p))).toBe(true)
    expect(shapes.problems!.some((p) => /secret exception undefined:undefined/.test(p))).toBe(false)
    const badEntry = captureStdout(() => A.main([...argv, '--out', join(out, 'badentry'), '--secret-exceptions', 'no-colon-entry']))
    expect(badEntry.rc).toBe(2)
    expect(badEntry.out).toContain('must be <path>:<pattern-id>')
    const named = captureStdout(() => A.main([...argv, '--out', join(out, 'named'), '--secret-exceptions', 'plugins/omo-agents/src/index.ts:url-basic-auth']))
    expect(named.rc).toBe(1)      // pattern id does not exist in that file ⇒ stale exception, still red
  })
})

describe('B2-1/B2-2 rollback safety: thrown builds and the freeze window', () => {
  it('a build that THROWS (EACCES on the output dir) takes the same rollback path and can be retried', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const parent = gitShell(g.dir, ['rev-parse', 'HEAD'])
    const out = temp('p7t6-eacces')
    const ro = join(out, 'ro')
    mkdirSync(ro)
    chmodSync(ro, 0o500) // read-only: creating the staging dir inside fails with EACCES
    const r = A.prepareRelease({ repoRoot: g.dir, version: '9.10.0', outDir: ro, storeDir: fixtureStore(), secretExceptions: [] })
    expect(r.ok).toBe(false)
    expect(r.problems.some((p) => /the artifact build THREW instead of reporting a gate failure/.test(p))).toBe(true)
    expect(r.problems.some((p) => /EACCES/.test(p))).toBe(true)
    expect(r.rolledBack).toBe(true)
    expect(gitShell(g.dir, ['rev-parse', 'HEAD'])).toBe(parent)
    expect(gitShell(g.dir, ['log', '--format=%s'])).not.toContain('release: 9.10.0')
    expect(gitShell(g.dir, ['status', '--porcelain'])).toBe('')
    chmodSync(ro, 0o755)
    const retry = A.prepareRelease({ repoRoot: g.dir, version: '9.10.0', outDir: join(out, 'retry'), storeDir: fixtureStore(), secretExceptions: [] })
    expect(retry.ok, (retry.problems ?? []).join('\n')).toBe(true)
  })
  it('the rollback refuses if the branch moved during the window (gate hook checks out HEAD^)', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const parent = gitShell(g.dir, ['rev-parse', 'HEAD'])
    installedHook(g.dir, [
      "import { spawnSync } from 'node:child_process'",
      "spawnSync('git', ['-C', process.env.FIXTURE_GIT, 'checkout', '-q', 'HEAD^'])",
      'console.log("PASS: checked=425 \\u00b7 violations=0")',
      'process.exit(1)',
      '',
    ].join('\n'))
    process.env.FIXTURE_GIT = g.dir
    try {
      const r = A.prepareRelease({ repoRoot: g.dir, version: '9.10.0', outDir: temp('p7t6-moved'), storeDir: fixtureStore(), secretExceptions: [] })
      expect(r.ok).toBe(false)
      expect(r.rolledBack).toBe(false)
      expect(r.problems.some((p) => /NOT rolling back — HEAD is [0-9a-f]{7}, not the candidate/.test(p))).toBe(true)
      expect(r.problems.some((p) => /finish by hand with git reset --hard/.test(p))).toBe(true)
      // the candidate commit was NOT swallowed by a blind reset
      expect(gitShell(g.dir, ['log', '--all', '--format=%s'])).toContain('release: 9.10.0')
      // the blind reset was refused: HEAD sits where the hook left it (the gate
      // commit, the candidate's parent), and the release commit still exists.
      expect(gitShell(g.dir, ['rev-parse', 'HEAD'])).toBe(gitShell(g.dir, ['rev-parse', `${r.candidateCommit}^`]))
      // the manual instruction names the candidate's own parent, not some earlier commit
      expect(r.parentCommit !== parent).toBe(true)
      expect(r.problems.some((p) => p.includes(`git reset --hard ${String(r.parentCommit).slice(0, 7)}`))).toBe(true)
    } finally { delete process.env.FIXTURE_GIT }
  })
  it('the rollback refuses if tracked bytes appeared during the window, and keeps those bytes', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    installedHook(g.dir, [
      "import { appendFileSync } from 'node:fs'",
      "appendFileSync(process.env.FIXTURE_LICENSE, '\\n// user bytes written during the freeze window\\n')",
      'console.log("PASS: checked=425 \\u00b7 violations=0")',
      'process.exit(1)',
      '',
    ].join('\n'))
    process.env.FIXTURE_LICENSE = join(g.dir, 'LICENSE')
    try {
      const r = A.prepareRelease({ repoRoot: g.dir, version: '9.10.0', outDir: temp('p7t6-window'), storeDir: fixtureStore(), secretExceptions: [] })
      expect(r.ok).toBe(false)
      expect(r.rolledBack).toBe(false)
      expect(r.problems.some((p) => /NOT rolling back — the tracked worktree now carries 1 modification/.test(p))).toBe(true)
      expect(r.problems.some((p) => /Save them first \(git stash push/.test(p))).toBe(true)
      expect(readFileSync(join(g.dir, 'LICENSE'), 'utf8')).toContain('user bytes written during the freeze window')
      expect(gitShell(g.dir, ['log', '--all', '--format=%s'])).toContain('release: 9.10.0')
    } finally { delete process.env.FIXTURE_LICENSE }
  })
})

describe('B2-3 publish binds the manifest candidate, not the sidecar', () => {
  const prepared = async (A: Api, name: string) => {
    const g = gitRepo(fixtureFiles())
    const out = temp(name)
    const r = A.prepareRelease({ repoRoot: g.dir, version: '9.10.0', outDir: out, storeDir: fixtureStore(), secretExceptions: [] })
    expect(r.ok, r.problems.join('\n')).toBe(true)
    return { g, r, sidecar: join(out, `${r.manifest!.artifact}.release.json`) }
  }
  it('a sidecar rewritten to the parent is RED even though HEAD still matches it', async () => {
    const A = await api()
    const { g, r, sidecar } = await prepared(A, 'p7t6-b23-a')
    const plan = JSON.parse(readFileSync(sidecar, 'utf8')) as { candidateCommit: string; parentCommit: string }
    plan.candidateCommit = plan.parentCommit
    writeFileSync(sidecar, JSON.stringify(plan, null, 2) + '\n')
    const v = A.verifyPublish({ repoRoot: g.dir, manifestPath: r.manifestPath! })
    expect(v.ok).toBe(false)
    expect(v.problems.some((p) => /the release plan names candidate [0-9a-f]{7} but the manifest binds [0-9a-f]{7}/.test(p))).toBe(true)
  })
  it('a deleted release plan is RED (no unfrozen publish)', async () => {
    const A = await api()
    const { g, r, sidecar } = await prepared(A, 'p7t6-b23-b')
    rmSync(sidecar)
    const v = A.verifyPublish({ repoRoot: g.dir, manifestPath: r.manifestPath! })
    expect(v.ok).toBe(false)
    expect(v.problems.some((p) => /no release plan \(\S+\.release\.json\) next to the manifest/.test(p))).toBe(true)
  })
  it('consistent plan + HEAD moved past the candidate is RED on the HEAD leg only', async () => {
    const A = await api()
    const { g, r } = await prepared(A, 'p7t6-b23-c')
    writeFileSync(join(g.dir, 'LICENSE'), 'MIT OR SUL-1.0\n// after\n')
    commitFixtureChange(g.dir, 'post-candidate commit')
    const v = A.verifyPublish({ repoRoot: g.dir, manifestPath: r.manifestPath! })
    expect(v.ok).toBe(false)
    expect(v.problems.some((p) => /HEAD is [0-9a-f]{7} but the frozen candidate is/.test(p))).toBe(true)
    expect(v.problems.some((p) => /the release plan names candidate/.test(p))).toBe(false)
    expect(v.problems.some((p) => /no release plan/.test(p))).toBe(false)
  })
})

describe('B2-4 the executed gate bytes are pinned in the manifest', () => {
  it('vendorHook.scriptSha256 is the sha of the candidate hook bytes, and verifyCandidate certifies it', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const hookPath = join(g.dir, 'scripts', 'vendor-manifest.mjs')
    const b = A.build({ repoRoot: g.dir, commit: g.commit, outDir: temp('p7t6-b24'), storeDir: fixtureStore(), secretExceptions: [] })
    expect(b.ok, (b.problems ?? []).join('\n')).toBe(true)
    expect(b.manifest!.vendorHook!.scriptSha256).toBe(sha256File(hookPath))
    expect(b.manifest!.vendorHook!.scriptSource).toBe(`commit ${g.commit.slice(0, 7)}`)
    const v = A.verifyCandidate({ repoRoot: g.dir, commit: g.commit, manifestPath: b.manifestPath!, storeDir: fixtureStore(), secretExceptions: [] })
    expect(v.problems, v.problems.join('\n')).toEqual([])
    expect(v.report!.manifestHookSha256).toBe(v.report!.hookCommitSha256)
  })
  it('a weaker gate planted in the worktree never blesses a commit-mode artifact', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const good = sha256File(join(g.dir, 'scripts', 'vendor-manifest.mjs'))
    writeFileSync(join(g.dir, 'scripts', 'vendor-manifest.mjs'), 'console.log("PASS: checked=0 · violations=0") // weakened gate\n')
    const weak = sha256File(join(g.dir, 'scripts', 'vendor-manifest.mjs'))
    const b = A.build({ repoRoot: g.dir, commit: g.commit, outDir: temp('p7t6-b24b'), storeDir: fixtureStore(), secretExceptions: [] })
    expect(b.ok, (b.problems ?? []).join('\n')).toBe(true)
    expect(b.manifest!.vendorHook!.scriptSha256).toBe(good)
    expect(b.manifest!.vendorHook!.scriptSha256 !== weak).toBe(true)
  })
  it('a tampered or missing vendorHook.scriptSha256 in the manifest is named, fail-closed', /* L15-10: these spawn several real CLI subprocesses; under full-suite load they exceeded the 5s default and reddened the whole face (measured in P7-T15 批3 full run). */ { timeout: 120_000 }, async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const b = A.build({ repoRoot: g.dir, commit: g.commit, outDir: temp('p7t6-b24c'), storeDir: fixtureStore(), secretExceptions: [] })
    const m = JSON.parse(readFileSync(b.manifestPath!, 'utf8')) as Manifest
    m.vendorHook!.scriptSha256 = 'f'.repeat(64)
    writeFileSync(b.manifestPath!, JSON.stringify(m, null, 2) + '\n')
    const v = A.verifyCandidate({ repoRoot: g.dir, commit: g.commit, manifestPath: b.manifestPath!, storeDir: fixtureStore(), secretExceptions: [] })
    expect(v.ok).toBe(false)
    expect(v.problems.some((p) => /the manifest executed gate bytes f{12}.*carries/.test(p))).toBe(true)
    const m2 = JSON.parse(readFileSync(b.manifestPath!, 'utf8')) as Manifest
    delete (m2.vendorHook as { scriptSha256?: string }).scriptSha256
    writeFileSync(b.manifestPath!, JSON.stringify(m2, null, 2) + '\n')
    const v2 = A.verifyCandidate({ repoRoot: g.dir, commit: g.commit, manifestPath: b.manifestPath!, storeDir: fixtureStore(), secretExceptions: [] })
    expect(v2.problems.some((p) => /records no vendorHook\.scriptSha256/.test(p))).toBe(true)
    // R1 MINOR follow-up: even the API-only skipVendorHook path is fail-closed here
    const skipped = A.build({ repoRoot: g.dir, commit: g.commit, outDir: temp('p7t6-b24d'), storeDir: fixtureStore(), secretExceptions: [], skipVendorHook: true })
    expect(skipped.ok, (skipped.problems ?? []).join('\n')).toBe(true)
    expect(skipped.manifest!.vendorHook).toBeNull()
    const v3 = A.verifyCandidate({ repoRoot: g.dir, commit: g.commit, manifestPath: skipped.manifestPath!, storeDir: fixtureStore(), secretExceptions: [] })
    expect(v3.ok).toBe(false)
    expect(v3.problems.some((p) => /records no vendorHook\.scriptSha256/.test(p))).toBe(true)
    expect(v3.report!.manifestHookSha256).toBeNull()
  })
})

describe('B2-5 re-derivation defaults to an OS temp dir and cleans up', () => {
  it('two default (no --out) verifications leave nothing next to the manifest', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const out = temp('p7t6-b25')
    const b = A.build({ repoRoot: g.dir, commit: g.commit, outDir: out, storeDir: fixtureStore(), secretExceptions: [] })
    const before = readdirSync(out).sort().join(',')
    const opts = { repoRoot: g.dir, commit: g.commit, manifestPath: b.manifestPath!, storeDir: fixtureStore(), secretExceptions: [] }
    for (let i = 0; i < 2; i++) {
      const v = A.verifyCandidate(opts)
      expect(v.ok, v.problems.join('\n')).toBe(true)
      expect(v.report!.recheckKept).toBe(false)
      expect(v.report!.recheckDir!.startsWith(tmpdir())).toBe(true)
      expect(existsSync(v.report!.recheckDir!)).toBe(false)
    }
    expect(readdirSync(out).sort().join(',')).toBe(before)
    expect(existsSync(join(out, '.candidate-recheck'))).toBe(false)
  })
  it('an explicit --out is kept and reported', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const b = A.build({ repoRoot: g.dir, commit: g.commit, outDir: temp('p7t6-b25b'), storeDir: fixtureStore(), secretExceptions: [] })
    const keep = join(temp('p7t6-b25c'), 'recheck')
    const v = A.verifyCandidate({ repoRoot: g.dir, commit: g.commit, manifestPath: b.manifestPath!, storeDir: fixtureStore(), outDir: keep, secretExceptions: [] })
    expect(v.ok).toBe(true)
    expect(v.report!.recheckKept).toBe(true)
    expect(existsSync(join(keep, b.manifest!.artifact))).toBe(true)
    expect(existsSync(join(keep, `${b.manifest!.artifact}.manifest.json`))).toBe(true)
  })
})

describe('B2-6 secret-exception audit must match the candidate exactly', () => {
  const secretRepo = () => gitRepo(fixtureFiles({ 'patches/omo-dsh/omo-agents/src/leak.ts': LEAK }))
  it('widening the exceptions for the re-derivation is RED, itemized per exception', /* L15-10: these spawn several real CLI subprocesses; under full-suite load they exceeded the 5s default and reddened the whole face (measured in P7-T15 批3 full run). */ { timeout: 120_000 }, async () => {
    const A = await api()
    const g = secretRepo()
    const exc: Exc = { path: 'plugins/omo-agents/src/leak.ts', pattern: 'npm-token', reason: 'fixture: a planted token we authorize on purpose' }
    const b = A.build({ repoRoot: g.dir, commit: g.commit, outDir: temp('p7t6-b26'), storeDir: fixtureStore(), secretExceptions: [exc] })
    expect(b.ok, (b.problems ?? []).join('\n')).toBe(true)
    expect(b.manifest!.secretScan.exceptionsApplied).toBe(1)
    const wide = A.verifyCandidate({ repoRoot: g.dir, commit: g.commit, manifestPath: b.manifestPath!, storeDir: fixtureStore(), secretExceptions: [exc, { path: 'node_modules/zod/src/v4/mini/tests/string.test.ts', pattern: 'jwt-triplet', reason: 'not in the candidate' }] })
    expect(wide.ok).toBe(false)
    expect(wide.problems.some((p) => /candidate exceptions: node_modules\/zod\/src\/v4\/mini\/tests\/string\.test\.ts:jwt-triplet is authorized for this re-derivation but was NOT declared in the manifest/.test(p))).toBe(true)
    // same explicit set ⇒ PASS (the operator authorization is the candidate's)
    const same = A.verifyCandidate({ repoRoot: g.dir, commit: g.commit, manifestPath: b.manifestPath!, storeDir: fixtureStore(), secretExceptions: [exc] })
    expect(same.problems, same.problems.join('\n')).toEqual([])
    // reason drift alone is an audit change: same path+pattern, new reason ⇒ both
    // directions fire, because the normalized key carries the reason too
    const drifted = A.verifyCandidate({ repoRoot: g.dir, commit: g.commit, manifestPath: b.manifestPath!, storeDir: fixtureStore(), secretExceptions: [{ path: 'plugins/omo-agents/src/leak.ts', pattern: 'npm-token', reason: 'a different reason than the candidate declared' }] })
    expect(drifted.ok).toBe(false)
    expect(drifted.problems.filter((p) => /plugins\/omo-agents\/src\/leak\.ts:npm-token/.test(p)).length).toBe(2)
    expect(drifted.problems.some((p) => /plugins\/omo-agents\/src\/leak\.ts:npm-token is authorized for this re-derivation but was NOT declared in the manifest/.test(p))).toBe(true)
    expect(drifted.problems.some((p) => /plugins\/omo-agents\/src\/leak\.ts:npm-token was declared by the manifest but is not in the authorized set used now/.test(p))).toBe(true)
    expect(drifted.report!.declaredExceptions!.manifest).toEqual(['plugins/omo-agents/src/leak.ts:npm-token'])
    expect(drifted.report!.declaredExceptions!.authorized).toEqual(['plugins/omo-agents/src/leak.ts:npm-token'])
    // dropping it ⇒ RED: the manifest declared an exception nobody authorizes now
    const narrow = A.verifyCandidate({ repoRoot: g.dir, commit: g.commit, manifestPath: b.manifestPath!, storeDir: fixtureStore(), secretExceptions: [] })
    expect(narrow.ok).toBe(false)
    expect(narrow.problems.some((p) => /candidate exceptions: plugins\/omo-agents\/src\/leak\.ts:npm-token was declared by the manifest but is not in the authorized set/.test(p))).toBe(true)
  })
})

describe('B2-7 wrong candidate, re-derived sha mismatch, real secret misuse surface', () => {
  it('a wrong candidate names the binding AND the re-derivation mismatch', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const b = A.build({ repoRoot: g.dir, commit: g.commit, outDir: temp('p7t6-b27'), storeDir: fixtureStore(), secretExceptions: [] })
    writeFileSync(join(g.dir, 'patches', 'omo-dsh', 'omo-agents', 'src', 'index.ts'), "export const plugin = 'omo-agents CHANGED'\n")
    const head = commitFixtureChange(g.dir, 'change a plugin face after the artifact')
    const v = A.verifyCandidate({ repoRoot: g.dir, commit: head, manifestPath: b.manifestPath!, storeDir: fixtureStore(), secretExceptions: [] })
    expect(v.ok).toBe(false)
    expect(v.problems.some((p) => /candidate binding: the manifest was built from commit [0-9a-f]{7}, but the candidate is [0-9a-f]{7}/.test(p))).toBe(true)
    expect(v.problems.some((p) => /candidate rebuild: re-deriving from [0-9a-f]{7} gives [0-9a-f]{12}, the manifest recorded [0-9a-f]{12}/.test(p))).toBe(true)
  })
  it('an altered manifest.artifactSha256 is caught by the re-derivation with both values', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const b = A.build({ repoRoot: g.dir, commit: g.commit, outDir: temp('p7t6-b27b'), storeDir: fixtureStore(), secretExceptions: [] })
    const m = JSON.parse(readFileSync(b.manifestPath!, 'utf8')) as Manifest
    m.artifactSha256 = 'ab'.repeat(32)
    writeFileSync(b.manifestPath!, JSON.stringify(m, null, 2) + '\n')
    const v = A.verifyCandidate({ repoRoot: g.dir, commit: g.commit, manifestPath: b.manifestPath!, storeDir: fixtureStore(), secretExceptions: [] })
    expect(v.ok).toBe(false)
    expect(v.problems.some((p) => /re-deriving from [0-9a-f]{7} gives [0-9a-f]{12}, the manifest recorded abababababab/.test(p))).toBe(true)
  })
  it('a planted secret: none ⇒ RED, a wrong exception ⇒ RED twice, the right one ⇒ GREEN', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles({ 'patches/omo-dsh/omo-agents/src/leak.ts': LEAK }))
    const none = A.build({ repoRoot: g.dir, commit: g.commit, outDir: temp('p7t6-b27c'), storeDir: fixtureStore(), secretExceptions: [] })
    expect(none.ok).toBe(false)
    expect(none.problems!.some((p) => /secret scan: plugins\/omo-agents\/src\/leak\.ts matched npm-token \(content\)/.test(p))).toBe(true)
    const wrong = A.build({ repoRoot: g.dir, commit: g.commit, outDir: temp('p7t6-b27d'), storeDir: fixtureStore(), secretExceptions: [{ path: 'plugins/omo-agents/src/other.ts', pattern: 'npm-token', reason: 'wrong path' }] })
    expect(wrong.ok).toBe(false)
    expect(wrong.problems!.some((p) => /secret scan: plugins\/omo-agents\/src\/leak\.ts matched npm-token/.test(p))).toBe(true)
    expect(wrong.problems!.some((p) => /other\.ts:npm-token is declared but no longer matches/.test(p))).toBe(true)
    const right = A.build({ repoRoot: g.dir, commit: g.commit, outDir: temp('p7t6-b27e'), storeDir: fixtureStore(), secretExceptions: [{ path: 'plugins/omo-agents/src/leak.ts', pattern: 'npm-token', reason: 'planted fixture token' }] })
    expect(right.ok, (right.problems ?? []).join('\n')).toBe(true)
    expect(right.manifest!.secretScan.declaredExceptions).toEqual([{ path: 'plugins/omo-agents/src/leak.ts', pattern: 'npm-token', reason: 'planted fixture token' }])
  })
})

describe('B2-9 mutually exclusive modes are rejected before any I/O', () => {
  it('bad combinations exit 2 with a named usage line and write nothing', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const out = temp('p7t6-b29')
    const combos: string[][] = [
      ['--prepare-release', '9.10.0', '--commit', g.commit],
      ['--verify', 'x.json', '--commit', g.commit],
      ['--verify-publish', 'x.json', '--commit', g.commit],
      ['--verify-candidate', 'x.json', '--verify-publish', 'y.json', '--commit', g.commit],
      ['--prepare-release', '9.10.0', '--verify-candidate', 'x.json', '--commit', g.commit],
      ['--dry-run', '--verify', 'x.json'],
      ['--dry-run', '--keep-staging'],
      // R2-B2-03: the GENERIC mutual-exclusion rule, with no --commit involved
      ['--verify', 'x.json', '--verify-publish', 'y.json'],
      ['--prepare-release', '9.10.0', '--verify-publish', 'y.json'],
    ]
    for (const c of combos) {
      const { rc, out: o } = captureStdout(() => A.main(['--repo', g.dir, '--out', out, '--store', fixtureStore(), ...c]))
      expect(rc, c.join(' ')).toBe(2)
      expect(o).toContain('usage:')
    }
    expect(existsSync(join(out, 'oh-my-opendsh-9.10.0-' + g.commit.slice(0, 7) + '.tar.gz'))).toBe(false)
    expect(readdirSync(out)).toEqual([])
  })
  it('the sanctioned combinations still parse: verify-candidate+commit, prepare+dry-run', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const out = temp('p7t6-b29b')
    const b = A.build({ repoRoot: g.dir, commit: g.commit, outDir: out, storeDir: fixtureStore(), secretExceptions: [] })
    const cand = captureStdout(() => A.main(['--repo', g.dir, '--out', temp('p7t6-b29c'), '--store', fixtureStore(), '--verify-candidate', b.manifestPath!, '--commit', g.commit, '--secret-exceptions', 'none']))
    expect(cand.rc).toBe(0)
    const dry = captureStdout(() => A.main(['--repo', g.dir, '--out', temp('p7t6-b29d'), '--prepare-release', '9.10.0', '--dry-run']))
    expect(dry.rc).toBe(0)
    expect(dry.out).toContain('candidate (estimated, pre-freeze parent)')
  })
})

describe('B2-10 the CLI names the exception it was given', () => {
  it('the wrong-path exception leg prints the full path:pattern, never undefined:undefined', async () => {
    const A = await api()
    const g = gitRepo(fixtureFiles())
    const out = temp('p7t6-b210')
    const argv = ['--commit', g.commit, '--repo', g.dir, '--out', out, '--store', fixtureStore()]
    const wrong = captureStdout(() => A.main([...argv, '--secret-exceptions', 'patches/omo-dsh/omo-agents/src/index.ts:url-basic-auth']))
    expect(wrong.rc).toBe(1)
    expect(wrong.out).toContain('patches/omo-dsh/omo-agents/src/index.ts:url-basic-auth is declared but no longer matches')
    expect(wrong.out).not.toContain('undefined:undefined')
  })
})

describe('P7-T13: the acceptance closure is a declared part of the artifact', () => {
  it('carries the two formal drivers plus the mock LLM server, with the import rewritten', async () => {
    const A = await api()
    const out = A.planClosure({ repoRoot: '', src: fixtureSource() })
    expect(out.problems).toEqual([])
    const wanted = new Set(A.ACCEPTANCE_CLOSURE.map((e: { dest: string }) => `acceptance/${e.dest.split('/')[1]}`))
    for (const w of wanted) expect(out.plan.some((e: { path: string }) => e.path === w)).toBe(true)
    const driver = out.plan.find((e) => e.path === 'acceptance/fresh-install-drive.mjs') as { path: string; content?: Buffer } | undefined
    // the relative import must point at a path the artifact actually contains
    expect(String(driver?.content)).toContain("'./mock-llm-server.mjs'")
    expect(String(driver?.content)).not.toContain("'../tests/e2e/mock-llm-server.mjs'")
    // production payload is untouched by the acceptance section
    expect(out.plan.some((e: { path: string }) => e.path === 'plugins/omo-agents/src/index.ts')).toBe(true)
    expect(out.plan.some((e: { path: string }) => e.path.startsWith('acceptance/'))).toBe(true)
    // the shipped sample keeps its notCurrentEvidence marker: shipping an unflagged sample
    // would let an out-of-repo run mistake structure for evidence
    const sample = out.plan.find((e) => e.path === 'acceptance/e2e-verdict-sanitized-sample.json') as { path: string; content?: Buffer } | undefined
    expect(String(sample?.content)).toContain('"notCurrentEvidence":true')
    // the static census gate ships with its whole import closure, in one directory, so the
    // sibling './' specifiers resolve from an unpacked release
    for (const f of ['verify-concerto-static.mjs', 'doctor-lite.mjs', 'doctor-lite-core.ts', 'ast-grep-module-specifiers.mjs']) {
      expect(out.plan.some((e) => e.path === `acceptance/${f}`)).toBe(true)
    }
  })

  it('a declared acceptance file that is absent from the source face is a named build failure', async () => {
    const A = await api()
    const out = A.planClosure({ repoRoot: '', src: fixtureSource({ drop: ['tests/e2e/mock-llm-server.mjs'] }) })
    expect(out.problems.some((p: string) => p.includes('acceptance closure: tests/e2e/mock-llm-server.mjs'))).toBe(true)
    const missingDriver = A.planClosure({ repoRoot: '', src: fixtureSource({ drop: ['scripts/full-acceptance-drive.mjs'] }) })
    expect(missingDriver.problems.some((p: string) => p.includes('acceptance closure: scripts/full-acceptance-drive.mjs'))).toBe(true)
  })

  it('an unrewritten mock-server import is refused instead of shipping a broken driver', async () => {
    const A = await api()
    const out = A.planClosure({
      repoRoot: '',
      src: fixtureSource({ extra: { 'scripts/fresh-install-drive.mjs': "import { x } from './somewhere-else.mjs'\n" } }),
    })
    expect(out.problems.some((p: string) => p.includes('none of the declared rewrite anchors matched'))).toBe(true)
  })
})
