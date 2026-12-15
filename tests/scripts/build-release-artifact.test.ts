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
import { gunzipSync } from 'node:zlib'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')

type Rec = { path: string; type: string; size: number; mode: number; mtime: number; sha256: string | null; link: string | null }
type Manifest = {
  product: { name: string; version: string; artifactDir: string }
  source: { mode: string; commit: string; shortCommit: string; dirtyWorktree: boolean }
  normalized: { epochSeconds: number; epochSource: string }
  builtAtISO: string
  root: { path: string; type: string; mode: number }
  counts: { files: number; dirs: number; symlinks: number; totalBytes: number; vendorHookChecked: string }
  excluded: { path: string; reason: string }[]
  closure: { thirdParty: { name: string; version: string }[]; declaredRanges?: Record<string, string> }
  vendorHook: { script: string; rc: number; tail: string } | null
  secretScan: { filesScanned: number; rawHits: number; undeclaredHits: number; exceptionsApplied: number; localPathHits: number }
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
  PLUGINS: string[]
  VENDORS: string[]
}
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
    'pnpm-lock.yaml': "lockfileVersion: '9.0'\n\nsnapshots:\n\n  zod@4.6.5:\n    {}\n\n  undici@8.11.2:\n    {}\n",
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
  for (const [rel, text] of Object.entries(files ?? {
    'zod@4.6.5/node_modules/zod/index.js': 'export const zod = 1\n',
    'undici@8.11.2/node_modules/undici/index.js': 'export const undici = 1\n',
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
    const r = A.build({ ...neg(), src: fixtureSource(), storeDir: fixtureStore({ 'zod@4.6.5/node_modules/zod/index.js': `const t = "npm_${'a'.repeat(36)}"\n`, 'undici@8.11.2/node_modules/undici/index.js': 'x\n' }) })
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
