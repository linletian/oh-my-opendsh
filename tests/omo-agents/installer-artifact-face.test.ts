// tests/omo-agents/installer-artifact-face.test.ts
// P7-T7 批1 — the COMPLETE-PRODUCT artifact face of scripts/install-concerto.sh
// (OMO_INSTALL_ARTIFACT). This is the truth table for 工件来源与闭包校验面:
// every row is a run of the real installer in a throwaway sandbox (stub `dsh`
// on PATH, throwaway HOME, throwaway OMO_INSTALL_ROOT), so the real ~/.dsh and
// the real repository are never touched. Behaviour contract: B2-11 ruling
// (.omo/evidence/p7t6/arbiter/RULING-B2.md:26-31) — the artifact's materialized
// node_modules IS the installed state, there is no install/update call and the only
// package-manager call anywhere is the 'pnpm --version' probe,
// and a missing / drifted / broken-chain entry fails BY NAME and rolls the
// staging directory back, leaving no half-set install root.
//
// Batch 1 covers the verification face only: profile writes, plugin
// registration, 1+1 migration, backup/rollback are batch 2 and are asserted
// here as NOT happening (the sandbox HOME stays empty).
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, symlinkSync, writeFileSync, chmodSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { beforeAll, afterAll, describe, expect, it } from 'vitest'
import { gunzipSync } from 'node:zlib'

const REPO_ROOT = resolve(import.meta.dirname, '..', '..')
const INSTALLER = join(REPO_ROOT, 'scripts', 'install-concerto.sh')
// The real release artifact from P7-T6 (gitignored .omo/dist). Rows that use it
// skip — never fail — when no artifact has been built in this checkout.
const REAL_ARTIFACT_DIR = join(REPO_ROOT, '.omo/dist')
// The artifact is DISCOVERED, not named: every candidate commit rebuilds it under a new
// release id (0.2.1-<sha>), and a hand-copied file name is how a suite ends up asserting
// against a stale artifact while the checkout ships a different one.
const REAL_ARTIFACT = (() => {
  const found = (existsSync(REAL_ARTIFACT_DIR) ? readdirSync(REAL_ARTIFACT_DIR) : [])
    .filter((n) => n.endsWith('.tar.gz')).sort()
  return join(REAL_ARTIFACT_DIR, found[0] ?? 'no-artifact-in-this-checkout.tar.gz')
})()
const REAL_MANIFEST = `${REAL_ARTIFACT}.manifest.json`
const ARTIFACT_READY = existsSync(REAL_ARTIFACT) && existsSync(REAL_MANIFEST)
const ARTIFACT_NAME = basename(REAL_ARTIFACT)                    // oh-my-opendsh-0.2.1-<id>.tar.gz
const MANIFEST_NAME = `${ARTIFACT_NAME}.manifest.json`
// the release id == the tarball's top-level directory minus its prefix
const RELEASE = ARTIFACT_NAME.replace(/^oh-my-opendsh-/, '').replace(/\.tar\.gz$/, '')
const TOP = `oh-my-opendsh-${RELEASE}`
// the digests the green path must print, read from the manifest that ships with the tarball
const REAL_MANIFEST_DOC: { artifactSha256?: string; counts?: Record<string, number> } = (() => {
  try { return JSON.parse(readFileSync(REAL_MANIFEST, 'utf8')) } catch { return {} }
})()
const ART_SHA = String(REAL_MANIFEST_DOC.artifactSha256 ?? '')
const COUNTS = REAL_MANIFEST_DOC.counts ?? {}

// WHY EVERY CASE CARRIES `{ timeout: T7_TEST_TIMEOUT }` (tester D1, same fix as
// tests/omo-agents/installer-declaration-face.test.ts — same reason, same form).
// Nothing here is an in-memory assertion: each case forks `sh` running the real
// installer, which itself forks python3 for the closure verification (1599 files
// hashed, 1796 members unpacked), and the heavy ones fork it TWICE — the
// idempotent no-op case installs once, then re-derives the installed release
// against the manifest (verify + check-only, ~3.3s each) plus the tar re-pack
// cases. vitest's default testTimeout is 5000ms, which on a loaded machine is a
// coin flip, not a margin. vitest v4 resolves `options.timeout ?? config.testTimeout`,
// so the per-case option wins without touching vitest.config.ts. 180s is the
// measured worst case (~5s) with a ~35x margin for a cold, loaded box.
// No assertion, case name, or case count was changed by this edit.
const T7_TEST_TIMEOUT = 180_000
// Every leg that CANNOT run without a built artifact, i.e. every leg that reads the
// real .omo/dist tarball through artifactBox() (copy) or tampered() (re-pack).
// Counted against the file: 3 preflight + 6 manifest-tamper + 5 container-tamper
// + 1 green-path + 9 batch-2 = 24 of 26. They were NOT all guarded before: on a
// checkout with no artifact the copy threw ENOENT and 14 of them went RED — a red
// that says nothing about the code under test. They are now soft-skipped at the
// group level and the case below says out loud how many were skipped and why, so a
// green run that skipped 24 legs can never read as "everything ran".
// (the hand-written leg count and its note are GONE: the registry above derives both)

const SANDBOXES: string[] = []
function temp(prefix: string) {
  const d = mkdtempSync(join(tmpdir(), `p7t7-${prefix}-`))
  SANDBOXES.push(d)
  return d
}
afterAll(() => {
  for (const d of SANDBOXES) {
    try { rmSync(d, { recursive: true, force: true }) } catch { /* sandbox is under /tmp */ }
  }
})

type Run = { rc: number; out: string; home: string; root: string; stub: string; pmLog: string }

/** One installer run: stub dsh on PATH, throwaway HOME/DSH_HOME/install root. */
function runInstaller(opts: {
  dshVersion?: string
  artifact?: string
  manifest?: string
  root?: string
  extraEnv?: Record<string, string>
  /** stub pnpm/npm/yarn that record every invocation (the never-install pin) */
  pmMarkers?: boolean
}): Run {
  const box = temp('box')
  const bin = join(box, 'bin')
  const home = join(box, 'home')
  const stub = join(box, 'stub-dsh')
  mkdirSync(bin, { recursive: true })
  mkdirSync(home, { recursive: true })
  writeFileSync(join(bin, 'dsh'), `#!/bin/sh\necho "dsh ${opts.dshVersion ?? '0.2.2-rc.2'}"\n`)
  chmodSync(join(bin, 'dsh'), 0o755)
  if (opts.pmMarkers) {
    // Real-looking --version answers (so the presence preflight passes) but any
    // install-ish invocation is recorded, so the never-install pin has teeth.
    for (const pm of ['pnpm', 'npm', 'yarn']) {
      // X8: record the FULL argv of every package-manager call, so the pin is not
      // "no marker file" but "the only argv ever passed is --version".
      writeFileSync(join(bin, pm), '#!/bin/sh\nprintf \'%s %s\\n\' "${0##*/}" "$*" >> "${PM_MARKER}"\ncase "$1" in --version) echo "11.9.0";; esac\nexit 0\n')
      chmodSync(join(bin, pm), 0o755)
    }
  }
  const root = opts.root ?? join(box, 'install-root')
  const env: Record<string, string> = {
    ...process.env as Record<string, string>,
    HOME: home,
    DSH_HOME: join(home, '.dsh'),
    PATH: `${bin}:${process.env.PATH ?? ''}`,
    OMO_INSTALL_ROOT: root,
  }
  if (opts.artifact !== undefined) env.OMO_INSTALL_ARTIFACT = opts.artifact
  if (opts.manifest !== undefined) env.OMO_INSTALL_MANIFEST = opts.manifest
  if (opts.pmMarkers) env.PM_MARKER = join(box, 'pm-called')
  for (const [k, v] of Object.entries(opts.extraEnv ?? {})) env[k] = v
  const r = spawnSync('sh', [INSTALLER], { env, encoding: 'utf8', timeout: 240_000 })
  return { rc: r.status ?? -1, out: `${r.stdout ?? ''}${r.stderr ?? ''}`, home, root, stub, pmLog: join(box, 'pm-called') }
}

/** The REAL dsh on the ambient PATH (never the per-leg stub): the boot-face leg
 *  asks dsh itself to compose the installed profile. */
const DSH_BIN = (() => {
  const r = spawnSync('sh', ['-c', 'command -v dsh'], { encoding: 'utf8' })
  const path = (r.stdout ?? '').trim()
  if (!path) return null
  const v = spawnSync(path, ['--version'], { encoding: 'utf8', timeout: 30_000 })
  return { path, version: `${v.stdout ?? ''}${v.stderr ?? ''}`.trim() }
})()
const BOOT_FACE_READY = DSH_BIN !== null && DSH_BIN.version.includes('0.2.2-rc.2')

// ── X2/X3: ONE registry decides every skip, and the registration leg proves it ──
// Every leg in this file is declared through `t7(name, needs, fn)` below, which
// records the leg name and what it needs (`tarball` = the built .omo/dist artifact,
// `manifest` = its .manifest.json, `dsh` = an ambient dsh at the pinned version).
// Nothing else in the file may skip a leg, so the skipped/passed counts, the
// registration text and the counts inside it all come from the same list: a leg
// added without going through t7() breaks the total-count assertion, a leg whose
// `needs` is wrong breaks the pending-count assertion, and deleting or rewording
// the registration print breaks the spy assertions.
type Need = 'tarball' | 'manifest' | 'dsh'
const NEED_READY: Record<Need, boolean> = {
  tarball: existsSync(REAL_ARTIFACT),
  manifest: existsSync(REAL_MANIFEST),
  dsh: BOOT_FACE_READY,
}
const LEG_NEEDS = new Map<string, Need[]>()
// filled by the wrapper above when a leg actually skips: the registration leg
// compares this against the registry verdict, so a leg whose `needs` is declared
// wrongly (skipping when it should run, or running on a missing input) goes red.
const SKIP_LOG = new Map<string, Need[]>()
function missing(needs: Need[]): Need[] { return needs.filter((n) => !NEED_READY[n]) }
/** the three availability states, each with its OWN accurate wording (T7-15/R2-F5) */
function registrationNote(needs: Record<Need, boolean>, skipped: number, total: number, names: string[]): string {
  const why = !needs.tarball && !needs.manifest
    ? `neither ${REAL_ARTIFACT} nor its .manifest.json exists (.omo/dist is gitignored, so this checkout has not built one)`
    : (!needs.tarball && needs.manifest)
      ? `the .manifest.json is present but the tarball ${REAL_ARTIFACT} is MISSING — no closure to unpack`
      : (needs.tarball && !needs.manifest)
        ? `the tarball ${REAL_ARTIFACT} is present but its .manifest.json is MISSING — no closure to verify against`
        : !needs.dsh
          ? `no ambient dsh at the pinned version 0.2.2-rc.2 (the per-leg stub is not a boot)`
          : 'nothing is missing'
  const which = names.length <= 4 ? names.map((n) => `«${n}»`).join(', ') : `${names.length} legs`
  return `[p7t7][SKIP-REGISTERED] SKIPPED ${skipped} of ${total} legs — ${why}. ` +
    `Un-skippable legs that still ran: ${total - skipped}. Build the artifact (scripts/build-release-artifact.mjs, candidate commit required) or install dsh 0.2.2-rc.2 and re-run to light them up. Affected: ${which}.`
}
function t7(name: string, needs: Need[], fn: (ctx: any) => void | Promise<void>) {
  if (LEG_NEEDS.has(name)) throw new Error(`duplicate leg registration: ${name}`)
  LEG_NEEDS.set(name, needs)
  return it(name, { timeout: T7_TEST_TIMEOUT }, async (ctx: any) => {
    const miss = missing(needs)
    if (miss.length) {
      SKIP_LOG.set(name, miss)
      ctx.skip(`${name}: needs ${miss.join(' + ')}`)
    }
    await fn(ctx)
  })
}

function artifactBox(): { dir: string; artifact: string; manifest: string; } {
  const dir = temp('art')
  cpSync(REAL_ARTIFACT, join(dir, ARTIFACT_NAME))
  cpSync(REAL_MANIFEST, join(dir, MANIFEST_NAME))
  return { dir, artifact: join(dir, ARTIFACT_NAME), manifest: join(dir, MANIFEST_NAME) }
}
function readManifest(path: string) { return JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown> }
function writeManifest(path: string, man: Record<string, unknown>) { writeFileSync(path, JSON.stringify(man, null, 2) + '\n') }
const sha = (buf: Buffer) => createHash('sha256').update(buf).digest('hex')

// ── repacking (the deep legs need artifacts whose CONTAINER is re-signed while
// the candidate's per-file / dependency digests stay as recorded) ──────────────
type TarEntry = { path: string; type: string; size: number; mode: number; link: string | null; sha256: string | null }
type BuilderApi = {
  parseTar(buf: Buffer): TarEntry[]
  tarFromEntries(entries: { path: string; content: Buffer; isDir?: boolean; link?: string; mode?: number }[], o: { epochSeconds: number }): { tar: Buffer; records: unknown[] }
  gzipStable(buf: Buffer, level?: number): Buffer
}
async function builder(): Promise<BuilderApi> {
  // Same loading trick as tests/scripts/build-release-artifact.test.ts: a URL
  // import keeps the .mjs module out of the TS module graph (no declaration file).
  const url = pathToFileURL(join(REPO_ROOT, 'scripts', 'build-release-artifact.mjs')).href
  return (await import(/* @vite-ignore */ url)) as unknown as BuilderApi
}
let unpackedCache: { dir: string; entries: TarEntry[] } | null = null
async function unpacked(): Promise<{ dir: string; entries: TarEntry[] }> {
  if (unpackedCache) return unpackedCache
  const dir = temp('unpacked')
  const r = spawnSync('tar', ['-xzf', REAL_ARTIFACT, '-C', dir], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`tar -xzf failed: ${r.stderr}`)
  unpackedCache = { dir, entries: (await builder()).parseTar(gunzipSync(readFileSync(REAL_ARTIFACT))) }
  return unpackedCache
}
/** Rebuild artifact+manifest into a fresh box, mutating members and (optionally)
 * re-signing the container shas so the failure lands on a chosen check. */
async function tampered(
  mutate: (entries: TarEntry[], read: (p: string) => Buffer) => TarEntry[],
  opts: {
    resign?: boolean
    patchManifest?: (man: Record<string, unknown>) => void
    /** path (product-relative) -> replacement bytes, applied at pack time only */
    overrides?: Record<string, Buffer>
  } = {},
) {
  const A = await builder()
  const { dir, entries } = await unpacked()
  const read = (p: string) => readFileSync(join(dir, p))
  const relOf = (p: string) => p.split('/').slice(1).join('/')
  const overrideFor = (p: string) => {
    const rel = relOf(p)
    for (const [k, v] of Object.entries(opts.overrides ?? {})) if (rel.endsWith(k)) return v
    return undefined
  }
  const next = mutate(entries, read)
  const made = A.tarFromEntries(next.map((e) => ({
    path: e.path,
    isDir: e.type === 'dir' || undefined,
    link: e.type === 'symlink' ? (e.link ?? undefined) : undefined,
    mode: e.mode,
    content: e.type === 'file' ? (overrideFor(e.path) ?? read(e.path)) : Buffer.alloc(0),
  })), { epochSeconds: 1_700_000_000 })
  const box = temp('tamper')
  const artifact = join(box, ARTIFACT_NAME)
  const manifest = `${artifact}.manifest.json`
  writeFileSync(artifact, A.gzipStable(made.tar))
  cpSync(REAL_MANIFEST, manifest)
  if (opts.resign) {
    const man = readManifest(manifest)
    man.tarSha256 = sha(made.tar)
    man.artifactSha256 = sha(readFileSync(artifact))
    opts.patchManifest?.(man)
    writeManifest(manifest, man)
  } else if (opts.patchManifest) {
    const man = readManifest(manifest)
    opts.patchManifest(man)
    writeManifest(manifest, man)
  }
  return { artifact, manifest }
}

const NO_ROOT = (run: Run) => expect(existsSync(run.root), run.out).toBe(false)

describe('artifact face: preflight refusals write nothing at all', { timeout: T7_TEST_TIMEOUT }, () => {
  t7('OMO_INSTALL_ARTIFACT pointing at a missing file is refused by name', ['tarball', 'manifest'], async (ctx: any) => {
    const run = runInstaller({ artifact: '/tmp/p7t7-does-not-exist/none.tar.gz' })
    expect(run.rc).toBe(1)
    expect(run.out).toContain('is not a readable regular file')
    NO_ROOT(run)
  })
  t7('an artifact with no manifest beside it is refused (no manifest, no closure)', ['tarball', 'manifest'], async (ctx: any) => {
    const a = artifactBox()
    rmSync(a.manifest)
    const run = runInstaller({ artifact: a.artifact })
    expect(run.rc).toBe(1)
    expect(run.out).toContain('no manifest next to the artifact')
    NO_ROOT(run)
  })
  t7('a root under $DSH_HOME is refused by name (reason 1 of the install-root decision)', ['tarball', 'manifest'], async (ctx: any) => {
    const a = artifactBox()
    const box = temp('inside-dsh')
    const home = join(box, 'home')
    mkdirSync(home, { recursive: true })
    // The root must live under THIS run's $DSH_HOME, so pin DSH_HOME explicitly.
    const run = runInstaller({ artifact: a.artifact, root: join(home, '.dsh', 'products'), extraEnv: { DSH_HOME: join(home, '.dsh') } })
    expect(run.rc).toBe(1)
    expect(run.out).toContain('sits inside $DSH_HOME')
    expect(run.out).toContain('dsh owns that tree')
    NO_ROOT(run)
  })
  t7('the exact-pin dsh gate still owns the artifact path (0.2.1 refused by name, zero writes)', ['tarball', 'manifest'], async (ctx: any) => {
    const a = artifactBox()
    const run = runInstaller({ dshVersion: '0.2.1', artifact: a.artifact })
    expect(run.rc).toBe(1)
    // The stub prints exactly what `dsh --version` prints, i.e. the word `dsh`
    // first; the refusal quotes the whole detected string.
    expect(run.out).toContain("unsupported dsh version 'dsh 0.2.1'")
    expect(run.out).toContain('npm i -g @deepseek-ai/dsh@0.2.2-rc.2')
    NO_ROOT(run)
  })
})

describe('artifact face: manifest tamper arms (container untouched)', { timeout: T7_TEST_TIMEOUT }, () => {
  const armed = (patch: (m: Record<string, unknown>) => void) => {
    const a = artifactBox()
    writeManifest(a.manifest, ((m) => { patch(m); return m })(readManifest(a.manifest)))
    return runInstaller({ artifact: a.artifact })
  }
  t7('a faked artifactSha256 is caught before anything is unpacked', ['tarball', 'manifest'], async (ctx: any) => {
    const run = armed((m) => { m.artifactSha256 = 'f'.repeat(64) })
    expect(run.rc).toBe(1)
    expect(run.out).toContain('artifact sha256 mismatch: the manifest records ffffffffffffffff')
    expect(run.out).toContain('refusing before anything is written')
    NO_ROOT(run)
  })
  t7('a missing vendorHook.scriptSha256 fails closed (an unpinned gate cannot certify an install)', ['tarball', 'manifest'], async (ctx: any) => {
    const run = armed((m) => { delete (m.vendorHook as Record<string, unknown>).scriptSha256 })
    expect(run.rc).toBe(1)
    expect(run.out).toContain('gate pin: the manifest records no vendorHook.scriptSha256')
    NO_ROOT(run)
  })
  t7('a manifest not bound to a candidate commit is refused', ['tarball', 'manifest'], async (ctx: any) => {
    const run = armed((m) => { (m.source as Record<string, unknown>).commit = 'deadbeef' })
    expect(run.rc).toBe(1)
    expect(run.out).toContain('is not a 40-hex commit id')
    expect(run.out).toContain('not bound to a candidate commit')
    NO_ROOT(run)
  })
  t7('one bumped per-file sha in the manifest is named with both digests', ['tarball', 'manifest'], async (ctx: any) => {
    const A = await builder()
    const entries = A.parseTar(gunzipSync(readFileSync(REAL_ARTIFACT)))
    const target = entries.find((e) => e.type === 'file' && e.path.endsWith('plugins/omo-agents/src/index.ts')) ?? entries.find((e) => e.type === 'file')!
    let targetPath = ''
    const run = armed((m) => {
      // parseTar paths carry the tarball's top-level directory; manifest paths do not.
      const rel = target.path.split('/').slice(1).join('/')
      const files = m.files as { path: string; sha256: string | null }[]
      const rec = files.find((f) => f.path === rel)!
      rec.sha256 = 'deadbeef' + String(rec.sha256).slice(8)
      targetPath = rel
    })
    expect(run.rc).toBe(1)
    expect(run.out).toContain(`file sha256 mismatch: ${targetPath} — manifest deadbeef`)
    expect(run.out).toContain('NO half-set')
    expect(existsSync(join(run.root, 'releases'))).toBe(false)
  })
  t7('an entry deleted from the manifest is named (the tree carries it, the manifest does not)', ['tarball', 'manifest'], async (ctx: any) => {
    const run = armed((m) => {
      const files = m.files as { path: string }[]
      const i = files.findIndex((f) => f.path.endsWith('THIRD_PARTY_NOTICES.md'))
      files.splice(i, 1)
      m.counts = { ...(m.counts as Record<string, number>), files: (m.counts as Record<string, number>).files - 1 }
    })
    expect(run.rc).toBe(1)
    expect(run.out).toContain('the unpacked tree carries 1 entry the manifest never listed')
  })
  t7('a bumped counts.files is named against both audit bases', ['tarball', 'manifest'], async (ctx: any) => {
    // P7-T9 批7: both audit bases are DERIVED from the manifest under test. The literals
    // 1600/1599 were one older artifact generation's counts, so the row went red on a
    // rebuilt artifact even though the refusal itself (rc=1, both audits named) still worked.
    // Basis = verify.py's own: counts.files is compared against the file-TYPED listing (dirs
    // and symlinks are counted separately), which is why files[].length (1796 for this
    // artifact) ≠ counts.files (1600 files; 191 dirs + 5 symlinks make the listing 1796).
    let bumped = 0
    let listedFiles = 0
    const run = armed((m) => {
      const counts = m.counts as Record<string, number>
      bumped = counts.files + 1
      listedFiles = (m.files as { type?: string }[]).filter((f) => String(f.type) === 'file').length
      m.counts = { ...counts, files: bumped }
    })
    expect(run.rc).toBe(1)
    expect(listedFiles, 'the manifest must carry the file-typed rows the audit compares against').toBeGreaterThan(0)
    expect(run.out).toContain(`counts.files says ${bumped} but the manifest itself lists ${listedFiles}`)
    expect(run.out).toContain(`counts.files says ${bumped} but the unpacked tree holds ${listedFiles}`)
  })
})

describe('artifact face: container tamper arms (re-signed container, stale closure digests)', { timeout: T7_TEST_TIMEOUT }, () => {
  t7('a deleted vendor link member is named, and the staging dir is rolled back', ['tarball', 'manifest'], async (ctx: any) => {
    const t = await tampered((entries) => entries.filter((e) => !(e.type === 'symlink' && e.path.endsWith('/lsp-core'))), { resign: true })
    const run = runInstaller({ artifact: t.artifact, manifest: t.manifest })
    expect(run.rc).toBe(1)
    expect(run.out).toContain('listed in the manifest but absent from the unpacked tree, first: node_modules/@oh-my-opencode/lsp-core')
    expect(run.out).toContain('NO half-set')
    expect(existsSync(join(run.root, 'releases'))).toBe(false)
  })
  t7('a vendor link repointed outside the product root is named', ['tarball', 'manifest'], async (ctx: any) => {
    const t = await tampered((entries) => entries.map((e) => (e.type === 'symlink' && e.path.endsWith('/lsp-core') ? { ...e, link: '../../../../etc' } : e)), { resign: true })
    const run = runInstaller({ artifact: t.artifact, manifest: t.manifest })
    expect(run.rc).toBe(1)
    // Refused at the member-validation gate, BEFORE anything is unpacked: a link
    // that escapes the artifact root never reaches the filesystem at all.
    expect(run.out).toContain(`unsafe tar member(s): ${TOP}/node_modules/@oh-my-opencode/lsp-core -> ../../../../etc (escapes the artifact root)`)
    expect(run.out).toContain('the staging dir is removed, releases/ is untouched')
    expect(existsSync(join(run.root, 'releases'))).toBe(false)
  })
  t7('a broken exports["."] target is named (broken chain, not something to install around)', ['tarball', 'manifest'], async (ctx: any) => {
    const { dir } = await unpacked()
    const doc = JSON.parse(readFileSync(join(dir, `${TOP}/plugins/omo-agents/package.json`), 'utf8')) as { exports: Record<string, string> }
    doc.exports['.'] = './src/not-shipped.ts'
    const patched = Buffer.from(JSON.stringify(doc, null, 2) + '\n', 'utf8')
    // the per-file digest is re-signed to the edited bytes, so the ONLY thing left
    // that can fail is the exports["."] resolution — that is the leg under test.
    const t = await tampered((entries) => entries, {
      resign: true,
      overrides: { 'plugins/omo-agents/package.json': patched },
      patchManifest: (m) => {
        const rec = (m.files as { path: string; sha256: string | null; size: number }[]).find((f) => f.path.endsWith('plugins/omo-agents/package.json'))!
        rec.sha256 = sha(patched)
        rec.size = patched.length
      },
    })
    const run = runInstaller({ artifact: t.artifact, manifest: t.manifest })
    expect(run.rc).toBe(1)
    expect(run.out).toContain('plugin face resolution failed')
    expect(run.out).toContain('plugin omo-agents: exports["."] -> ./src/not-shipped.ts does not resolve to a file inside the artifact')
    expect(existsSync(join(run.root, 'releases'))).toBe(false)
  })
  t7('a drifted file inside zod is caught twice: per-file AND the frozen dependency digest', ['tarball', 'manifest'], async (ctx: any) => {
    const { dir } = await unpacked()
    const original = readFileSync(join(dir, `${TOP}/node_modules/zod/package.json`))
    const patched = Buffer.from(original.toString('utf8').replace(/"version"\s*:\s*"4\.6\.5"/, '"version": "4.1.0"'), 'utf8')
    expect(patched.toString('utf8')).toContain('4.1.0')
    const t = await tampered((entries) => entries, {
      resign: true,
      overrides: { 'node_modules/zod/package.json': patched },
      patchManifest: (m) => {
        const rec = (m.files as { path: string; sha256: string | null; size: number }[]).find((x) => x.path.endsWith('node_modules/zod/package.json'))!
        rec.sha256 = sha(patched)
        rec.size = patched.length
      },
    })
    const run = runInstaller({ artifact: t.artifact, manifest: t.manifest })
    expect(run.rc).toBe(1)
    expect(run.out).toContain("frozen dependency zod@4.6.5: node_modules/zod/package.json declares name='zod' version='4.1.0'")
    expect(run.out).toContain('does not match the version the candidate froze')
  })
  t7('an artifact stripped of node_modules fails with the never-install message', ['tarball', 'manifest'], async (ctx: any) => {
    const t = await tampered((entries) => entries.filter((e) => !e.path.includes('/node_modules/') && !e.path.endsWith('/node_modules')), {
      resign: true,
      patchManifest: (m) => {
        m.files = (m.files as { path: string }[]).filter((f) => !f.path.startsWith('node_modules'))
        const cn = m.counts as Record<string, number>
        cn.files = (m.files as { type: string }[]).filter((f) => f.type === 'file').length
        cn.dirs = (m.files as { type: string }[]).filter((f) => f.type === 'dir').length
        cn.symlinks = (m.files as { type: string }[]).filter((f) => f.type === 'symlink').length
      },
    })
    const run = runInstaller({ artifact: t.artifact, manifest: t.manifest })
    expect(run.rc).toBe(1)
    expect(run.out).toContain('the artifact ships its dependency closure; installing is not supported')
    expect(run.out).toContain("there is no install/update call and the only package-manager call is the 'pnpm --version' probe")
  })
})

describe('artifact face: the green path leaves a ready install root and nothing else', { timeout: T7_TEST_TIMEOUT }, () => {
  t7('the real artifact verifies end to end and is promoted once', ['tarball', 'manifest'], async (ctx: any) => {
    expect(ARTIFACT_READY).toBe(true)
    const a = artifactBox()
    const run = runInstaller({ artifact: a.artifact, pmMarkers: true })
    expect(run.rc, run.out).toBe(0)
    // read from the manifest that ships beside the tarball, so a rebuilt artifact moves
    // these expectations instead of breaking them
    expect(ART_SHA, 'the manifest must carry the container digest').toMatch(/^[0-9a-f]{64}$/)
    expect(run.out).toContain(`==> artifact sha256 verified: ${ART_SHA.slice(0, 16)}`)
    expect(run.out).toContain(`per-file verification: ${COUNTS.files} files / ${COUNTS.dirs} dirs / ${COUNTS.symlinks} symlinks`)
    expect(run.out).toContain('frozen dependency zod@4.6.5: 840 files')
    expect(run.out).toContain('frozen dependency undici@8.11.2: 214 files')
    expect(run.out).toContain('vendor links: 5/5 resolve inside the product root')
    expect(run.out).toContain('plugin faces: exports')
    expect(run.out).toContain('校验通过 (artifact verified)')
    const rel = join(run.root, 'releases', RELEASE)
    expect(existsSync(join(rel, 'plugins/omo-agents/src/index.ts'))).toBe(true)
    expect(existsSync(join(rel, 'node_modules/zod/package.json'))).toBe(true)
    expect(readdirSync(join(run.root, 'releases')).sort()).toEqual([RELEASE, 'current'])
    // no half-set machinery left behind
    expect(existsSync(join(run.root, '.staging'))).toBe(false)
    // batch 2 by design: the profile face is written, but NOTHING else in the
    // dsh tree is — no settings.yaml, no credentials, no agent-preset rows.
    expect(existsSync(join(run.home, '.dsh', 'profiles', 'web', 'cordis.patch.yml'))).toBe(true)
    expect(existsSync(join(run.home, '.dsh', 'settings.yaml'))).toBe(false)
    expect(readFileSync(join(run.home, '.dsh', 'profiles', 'web', 'cordis.patch.yml'), 'utf8'))
      .toContain('BEGIN oh-my-opendsh MANAGED SECTION')
    // B2-11: the package managers were never invoked, even though they sit on PATH
    // B2-11, asserted on the FULL argv (X8): the log exists (the probe ran) and every
    // recorded call is `pnpm --version` — no install/update call of any manager.
    const pmLines = existsSync(run.pmLog) ? readFileSync(run.pmLog, 'utf8').split('\n').filter(Boolean) : []
    expect(pmLines.length, 'the version probe should have been recorded').toBeGreaterThan(0)
    expect(pmLines.filter((l) => l.trim() !== 'pnpm --version'), 'only a version probe is allowed').toEqual([])
    // R2-#2: exactly ONE probe. A backtick inside a double-quoted message is a command
    // substitution, which called pnpm a second time while printing the success line.
    expect(pmLines.length, `the probe must run exactly once, log was: ${JSON.stringify(pmLines)}`).toBe(1)
    // batch 2 rerun: idempotent re-entry. The existing release is RE-DERIVED
    // against the same manifest (not trusted), the staging copy is discarded and
    // the release stays intact.
    const again = runInstaller({ artifact: a.artifact, root: run.root })
    expect(again.rc, again.out).toBe(0)
    expect(again.out).toContain('was already installed and re-verified against the manifest')
    expect(existsSync(join(run.root, 'releases', RELEASE, 'plugins/omo-team/src/index.ts'))).toBe(true)
  })
})

// ── 批2：current 指针 / profile 受管行 / 旧 1+1 清理 / 备份 / 逆序回滚 ────────
const SEEDED_PATCH = [
  '# my own profile header, must survive verbatim',
  '- insert:',
  "    - id: preset-omo-explore",
  "      name: '@deepseek-ai/dsh-agent-preset'",
  '      config:',
  '        id: omo-explore',
  '        name: "OMO Explore (1+1)"',
  '    - id: preset-concerto',
  "      name: '@deepseek-ai/dsh-agent-preset'",
  '      config:',
  '        id: concerto',
  '        name: "Concerto"',
  '- insert:',
  '    - id: preset-concerto',
  '      name: preset-concerto',
  '      config:',
  '        roster: my-own-static-roster',
  '# OMO-INSTALLER:MANAGED native-team-disable id=agent-team name=@deepseek-ai/dsh-agent-team (D18/F-11 T11-B1 ruling 3)',
  '- id: agent-team',
  "  name: '@deepseek-ai/dsh-agent-team'",
  '  disabled: true',
  '# my own trailing comment, must survive verbatim',
  '',
].join('\n')
const SEEDED_PKG = JSON.stringify({
  name: 'dsh-profile-web',
  private: true,
  dependencies: {
    '@local/dsh-tone-notify': 'link:/home/user/checkout/dsh-tone-notify',
    '@oh-my-opendsh/omo-agents': 'link:/home/user/checkout/oh-my-opendsh/patches/omo-dsh/omo-agents',
  },
  dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'], patchReload: 'live' } },
}, null, 2) + '\n'

/** sandbox with a profile that already carries 1+1 leftovers AND user content */
function seededBox(): { home: string; patch: string; pkg: string } {
  const box = temp('seed')
  const pd = join(box, 'home', '.dsh', 'profiles', 'web')
  mkdirSync(pd, { recursive: true })
  const patch = join(pd, 'cordis.patch.yml')
  const pkg = join(pd, 'package.json')
  writeFileSync(patch, SEEDED_PATCH)
  writeFileSync(pkg, SEEDED_PKG)
  return { home: join(box, 'home'), patch, pkg }
}
/** run the installer against an explicit HOME/DSH_HOME (seeded profile) */
function runInto(opts: { home: string; artifact: string; root: string; failAt?: string; dshVersion?: string; extraEnv?: Record<string, string>; shell?: string; pathDir?: string; installer?: string }) {
  const box = temp('into')
  const bin = join(box, 'bin')
  mkdirSync(bin, { recursive: true })
  writeFileSync(join(bin, 'dsh'), `#!/bin/sh\necho "dsh ${opts.dshVersion ?? '0.2.2-rc.2'}"\n`)
  chmodSync(join(bin, 'dsh'), 0o755)
  const env: Record<string, string> = {
    ...process.env as Record<string, string>,
    HOME: opts.home, DSH_HOME: join(opts.home, '.dsh'), PATH: `${bin}:${process.env.PATH ?? ''}`,
    OMO_INSTALL_ARTIFACT: opts.artifact, OMO_INSTALL_ROOT: opts.root,
  }
  if (opts.failAt) env.OMO_T7_FAIL_AT = opts.failAt
  for (const [k, v] of Object.entries(opts.extraEnv ?? {})) env[k] = v
  if (opts.pathDir) env.PATH = opts.pathDir
  const r = spawnSync(opts.shell ?? '/bin/sh', [opts.installer ?? INSTALLER], { env, encoding: 'utf8', timeout: 240_000 })
  return { rc: r.status ?? -1, out: `${r.stdout ?? ''}${r.stderr ?? ''}` }
}

/** every executable reachable from the ambient PATH, EXCEPT the named ones,
 *  materialized as symlinks in one private dir (the missing-tool preflight pin). */
function pathWithout(excepts: string[]): string {
  const dir = temp('pathcut')
  for (const part of (process.env.PATH ?? '').split(':')) {
    if (!part) continue
    let names: string[]
    try { names = readdirSync(part) } catch { continue }
    for (const name of names) {
      if (excepts.includes(name)) continue
      const from = join(part, name), to = join(dir, name)
      if (!existsSync(to)) { try { symlinkSync(from, to) } catch { /* not executable / race */ } }
    }
  }
  return dir
}

describe('batch 2: profile face, migration, rollback (real artifact)', { timeout: T7_TEST_TIMEOUT }, () => {

  t7('the artifact face stages the preset out of the container: zero raw-tag curl (P7-T15 批12)', ['tarball', 'manifest'], async () => {
    // Measured failure this leg pins: on the COMPLETE-PRODUCT face stage_sources used to
    // fetch the LEGACY preset sources from `${TAG}/patches/omo-dsh/omo-agents-current/preset/…`.
    // A re-freeze that moves or deletes the tag (or any offline host) killed an otherwise
    // valid artifact install with `curl: (22) … 404` before a single byte was written.
    // The container already ships both templates byte-for-byte, so the face now stages
    // them out of the tarball. The barrier below makes any curl call both visible and fatal.
    const a = artifactBox()
    const seed = seededBox()
    const root = join(seed.home, '..', 'root')
    const box = temp('nonet')
    const bin = join(box, 'bin')
    mkdirSync(bin, { recursive: true })
    const barrier = join(box, 'curl-barrier.log')
    // every ambient executable EXCEPT curl, then our own stub dsh + logging curl shim
    const rest = pathWithout(['curl'])
    writeFileSync(join(bin, 'dsh'), '#!/bin/sh\necho "dsh 0.2.2-rc.2"\n')
    chmodSync(join(bin, 'dsh'), 0o755)
    // The shared preflight probes `curl --version` (floor 7.66.0) on BOTH faces — a probe
    // is not a fetch, so the shim answers it and logs + kills everything else: the pin is
    // "no network call", not "no curl binary", and it keeps the preflight leg honest.
    const shim = ['#!/bin/sh',
      'for a in "$@"; do if [ "$a" = "--version" ]; then echo "curl 8.18.0 (test barrier)"; exit 0; fi; done',
      String.raw`printf '%s\n' "$@" >> '` + barrier + String.raw`'`,
      'exit 99', ''].join('\n')
    writeFileSync(join(bin, 'curl'), shim)
    chmodSync(join(bin, 'curl'), 0o755)
    const run = runInto({ home: seed.home, artifact: a.artifact, root, pathDir: `${bin}:${rest}` })
    expect(run.rc, run.out).toBe(0)
    // Measured face order (bash -x trace of this very invocation): the artifact face
    // verifies the container, writes the profile face, prints the summary and `exit 0`s
    // at install-concerto.sh:1580 — it NEVER enters the legacy declaration face whose
    // preset fetch rides `curl ${BASE}/patches/omo-dsh/omo-agents-current/preset/…`.
    // That is what makes an installed artifact independent of wherever tag v0.3 points
    // (or whether it exists on the remote at all). Pinned here, because a refactor that
    // routes this face through stage_sources would silently reintroduce the tag coupling.
    expect(run.out, run.out).toContain('校验通过 (artifact verified)')
    expect(run.out, `the artifact face must not enter the legacy preset fetch face: ${run.out}`).not.toContain('installing concerto preset')
    const calls = existsSync(barrier) ? readFileSync(barrier, 'utf8').split('\n').filter(Boolean) : []
    expect(calls, `the artifact face issued a curl fetch: ${JSON.stringify(calls)}`).toEqual([])
    expect(run.out, run.out).toContain('curl    8.18.0')  // the probe still ran — the barrier did not fake the preflight away
    // the managed plugin rows land, and the child/concerto preset rows come from the
    // artifact's own preset composition (the four plugin rows are what this face writes)
    const patch = readFileSync(seed.patch, 'utf8')
    for (const row of ['omo-agents', 'omo-hooks', 'omo-commands', 'omo-team']) {
      expect(patch, `managed row for ${row} missing from ${patch}`).toContain(row)
    }
    // and the defensive artifact arm in stage_sources stays consistent with the container:
    // both templates are shipped byte-for-byte, so a future face can stage them offline
    const { dir } = await unpacked()
    const top = readdirSync(dir)[0]
    for (const rel of ['plugins/omo-agents/concerto/agent.cordis.child-preset.yml', 'plugins/omo-agents/concerto/preset.yml']) {
      expect(existsSync(join(dir, top, rel)), `${rel} must ship inside the artifact (the offline arm reads it from there)`).toBe(true)
    }
    // and the legacy 1+1 tag face keeps its legs: this patch removed nothing from it
    const sh = readFileSync(INSTALLER, 'utf8')
    expect(sh).toContain('curl -fsSL "${BASE}/patches/omo-dsh/omo-agents-current/preset/preset.yml"')
    expect(sh).toContain('curl -fsSL "${BASE}/patches/omo-dsh/omo-agents-current/preset/agent.cordis.yml"')
  })

  t7('the full path installs the product AND the managed profile face', ['tarball', 'manifest'], async (ctx: any) => {
    const a = artifactBox()
    const seed = seededBox()
    const root = join(seed.home, '..', 'root')
    const run = runInto({ home: seed.home, artifact: a.artifact, root })
    expect(run.rc, run.out).toBe(0)
    expect(run.out).toContain('校验通过 (artifact verified)')
    expect(run.out).toContain('retired 1 legacy 1+1 preset block(s) + 1 MANAGED native-team overlay row(s)')
    expect(run.out).toContain('migrated a legacy 1+1 face out of the checkout: omo-agents')
    // releases layout + atomic current pointer
    expect(readFileSync(join(root, 'releases', 'current'), 'utf8').trim()).toBe(RELEASE)
    expect(existsSync(join(root, 'releases', RELEASE, 'plugins/omo-team/src/index.ts'))).toBe(true)
    // profile read back: four link: faces inside the install root, user face + bundles kept
    const doc = JSON.parse(readFileSync(seed.pkg, 'utf8')) as {
      dependencies: Record<string, string>
      dsh: { profile: { bundles: string[] } }
    }
    for (const p of ['omo-agents', 'omo-hooks', 'omo-commands', 'omo-team']) {
      expect(doc.dependencies[`@oh-my-opendsh/${p}`]).toBe(`link:${join(root, 'releases', RELEASE, 'plugins', p)}`)
    }
    expect(doc.dependencies['@local/dsh-tone-notify']).toBe('link:/home/user/checkout/dsh-tone-notify')
    expect(doc.dsh.profile.bundles).toEqual(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'])
    // patch file: one anchored MANAGED SECTION, six rows, user rows verbatim
    const patch = readFileSync(seed.patch, 'utf8')
    expect(patch.match(/BEGIN oh-my-opendsh MANAGED SECTION/g)?.length).toBe(1)
    expect(patch.match(/END oh-my-opendsh MANAGED SECTION/g)?.length).toBe(1)
    expect(patch).toContain('# my own profile header, must survive verbatim')
    expect(patch).toContain('# my own trailing comment, must survive verbatim')
    expect(patch).toContain('roster: my-own-static-roster')
    expect(patch).not.toContain("name: '@deepseek-ai/dsh-agent-preset'")
    // 断言订正（新工件 7f8d5f9）：候选提交的产品 cordis.yml 自己声明两条 native-team 禁用行
    // (D18/F-11 ruling 3)，所以完整产品安装的受管段现在**应当**带上它们——旧断言写的是
    // 「profile 里没有 agent-team 行」，那只对不含这两行的旧工件成立。
    expect(patch.match(/^- id: agent-team$/gm)?.length).toBe(1)
    expect(patch.match(/^- id: tool-agent-team$/gm)?.length).toBe(1)
    // T7-2: the pinned cwd must be an EVALUABLE JS expression under the cordis
    // !!js tag — YAML hands the constructor the scalar CONTENT, which dsh then
    // evaluates, so the content has to be a string literal, not bare path text.
    const relDir = join(root, 'releases', RELEASE)
    expect(patch).toContain(`cwd: !!js '"${relDir}"'`)
    const jsScalar = patch.match(/cwd: !!js '(.*)'/)?.[1] ?? ''
    // Same evaluation dsh does: the scalar content evaluated as JS yields the
    // product root as a string (a bare path would throw / resolve as an ident).
    expect(JSON.parse(jsScalar.replace(/^'|'$/g, ''))).toBe(relDir)
    // top-level rows in the file: 4 plugin inserts + the omo-lsp MCP-client insert
    // + the one non-insert web override (all inside the section) + the user's own
    // kept insert block.
    const rows = patch.split('\n').filter((l) => /^(- insert:|- id: web)/.test(l)).length
    expect(rows).toBe(7)
    // backups exist in the registered name shape
    expect(existsSync(seed.patch + '.bak.first')).toBe(true)
    expect(/\.bak\.[0-9]{14}$/.test(readdirSync(dirname(seed.patch)).filter((f) => f.startsWith('cordis.patch.yml.bak.') && !f.endsWith('.first'))[0] ?? '')).toBe(true)
  })
  t7('re-entry is a no-op: profile files stay byte-identical', ['tarball', 'manifest'], async (ctx: any) => {
    const a = artifactBox()
    const seed = seededBox()
    const root = join(seed.home, '..', 'root')
    expect(runInto({ home: seed.home, artifact: a.artifact, root }).rc).toBe(0)
    const patch1 = readFileSync(seed.patch, 'utf8')
    const pkg1 = readFileSync(seed.pkg, 'utf8')
    const again = runInto({ home: seed.home, artifact: a.artifact, root })
    expect(again.rc, again.out).toBe(0)
    expect(again.out).toContain('was already installed and re-verified against the manifest')
    expect(again.out).toContain('replaced the existing MANAGED SECTION in place')
    expect(readFileSync(seed.patch, 'utf8')).toBe(patch1)
    expect(readFileSync(seed.pkg, 'utf8')).toBe(pkg1)
  })
  t7('failure injected after the current pointer rolls everything back in reverse order', ['tarball', 'manifest'], async (ctx: any) => {
    const step = 'pointer'
    const a = artifactBox()
    const seed = seededBox()
    const root = join(seed.home, '..', 'root')
    const patch1 = readFileSync(seed.patch, 'utf8')
    const pkg1 = readFileSync(seed.pkg, 'utf8')
    const run = runInto({ home: seed.home, artifact: a.artifact, root, failAt: step })
    expect(run.rc, run.out).not.toBe(0)
    expect(run.out).toContain('rolled back in reverse order')
    expect(readFileSync(seed.patch, 'utf8')).toBe(patch1)
    expect(readFileSync(seed.pkg, 'utf8')).toBe(pkg1)
    expect(existsSync(join(root, 'releases', 'current'))).toBe(false)
    expect(existsSync(join(root, 'releases', RELEASE))).toBe(false)
  })
  t7('failure injected after package.json rolls everything back in reverse order', ['tarball', 'manifest'], async (ctx: any) => {
    const step = 'pkg'
    const a = artifactBox()
    const seed = seededBox()
    const root = join(seed.home, '..', 'root')
    const patch1 = readFileSync(seed.patch, 'utf8')
    const pkg1 = readFileSync(seed.pkg, 'utf8')
    const run = runInto({ home: seed.home, artifact: a.artifact, root, failAt: step })
    expect(run.rc, run.out).not.toBe(0)
    expect(run.out).toContain('rolled back in reverse order')
    expect(readFileSync(seed.patch, 'utf8')).toBe(patch1)
    expect(readFileSync(seed.pkg, 'utf8')).toBe(pkg1)
    expect(existsSync(join(root, 'releases', 'current'))).toBe(false)
    expect(existsSync(join(root, 'releases', RELEASE))).toBe(false)
  })
  t7('failure injected after the patch file rolls everything back in reverse order', ['tarball', 'manifest'], async (ctx: any) => {
    const step = 'patch'
    const a = artifactBox()
    const seed = seededBox()
    const root = join(seed.home, '..', 'root')
    const patch1 = readFileSync(seed.patch, 'utf8')
    const pkg1 = readFileSync(seed.pkg, 'utf8')
    const run = runInto({ home: seed.home, artifact: a.artifact, root, failAt: step })
    expect(run.rc, run.out).not.toBe(0)
    expect(run.out).toContain('rolled back in reverse order')
    expect(readFileSync(seed.patch, 'utf8')).toBe(patch1)
    expect(readFileSync(seed.pkg, 'utf8')).toBe(pkg1)
    expect(existsSync(join(root, 'releases', 'current'))).toBe(false)
    expect(existsSync(join(root, 'releases', RELEASE))).toBe(false)
  })
  t7('a plugin face owned by someone else is refused, profile untouched', ['tarball', 'manifest'], async (ctx: any) => {
    const a = artifactBox()
    const seed = seededBox()
    writeFileSync(seed.pkg, SEEDED_PKG.replace('"@oh-my-opendsh/omo-agents": "link:/home/user/checkout/oh-my-opendsh/patches/omo-dsh/omo-agents"', '"@oh-my-opendsh/omo-agents": "link:/opt/somebody-elses/omo-agents"'))
    const pkg1 = readFileSync(seed.pkg, 'utf8')
    const root = join(seed.home, '..', 'root')
    const run = runInto({ home: seed.home, artifact: a.artifact, root })
    expect(run.rc, run.out).not.toBe(0)
    expect(run.out).toContain('a dependency this installer does not own')
    expect(readFileSync(seed.pkg, 'utf8')).toBe(pkg1)
    expect(existsSync(join(root, 'releases', RELEASE))).toBe(false)
  })
  t7('a corrupted installed release is re-derived and refused, nothing else changes', ['tarball', 'manifest'], async (ctx: any) => {
    const a = artifactBox()
    const seed = seededBox()
    const root = join(seed.home, '..', 'root')
    expect(runInto({ home: seed.home, artifact: a.artifact, root }).rc).toBe(0)
    const face = join(root, 'releases', RELEASE, 'node_modules', 'zod', 'package.json')
    writeFileSync(face, Buffer.concat([readFileSync(face), Buffer.from('tampered')]))
    const patch1 = readFileSync(seed.patch, 'utf8')
    const run = runInto({ home: seed.home, artifact: a.artifact, root })
    expect(run.rc, run.out).not.toBe(0)
    expect(run.out).toContain('does NOT re-verify against this manifest')
    expect(run.out).toContain('file sha256 mismatch: node_modules/zod/package.json')
    expect(readFileSync(join(root, 'releases', 'current'), 'utf8').trim()).toBe(RELEASE)
    expect(readFileSync(seed.patch, 'utf8')).toBe(patch1)
  })
  t7('the four plugin faces are materialized in the profile node_modules, inside the install root', ['tarball', 'manifest'], async (ctx: any) => {
    const a = artifactBox()
    const b = seededBox()
    const root = join(b.home, '..', 'root')
    const run = runInto({ home: b.home, artifact: a.artifact, root })
    expect(run.rc, run.out).toBe(0)
    const nm = join(b.home, '.dsh', 'profiles', 'web', 'node_modules', '@oh-my-opendsh')
    for (const plugin of ['omo-agents', 'omo-hooks', 'omo-commands', 'omo-team']) {
      const link = join(nm, plugin)
      expect(lstatSync(link).isSymbolicLink(), `${plugin} face must be a symlink: ${run.out}`).toBe(true)
      expect(readlinkSync(link)).toBe(join(root, 'releases', RELEASE, 'plugins', plugin))
      expect(existsSync(link), `${plugin} face must resolve to a real plugin dir`).toBe(true)
    }
    // no package manager ran: the only thing in node_modules is what we linked
    expect(readdirSync(join(b.home, '.dsh', 'profiles', 'web', 'node_modules'))).toEqual(['@oh-my-opendsh'])
    // idempotent re-entry keeps the faces byte-identical (no re-link, no churn)
    const before = readdirSync(nm).map((p) => readlinkSync(join(nm, p)))
    const again = runInto({ home: b.home, artifact: a.artifact, root })
    expect(again.rc, again.out).toBe(0)
    expect(readdirSync(nm).map((p) => readlinkSync(join(nm, p)))).toEqual(before)
    expect(again.out).toContain('already a face of this release')
  })

  t7('a foreign node_modules face is refused and every created face is un-linked', ['tarball', 'manifest'], async (ctx: any) => {
    const a = artifactBox()
    const b = seededBox()
    const root = join(b.home, '..', 'root')
    const nm = join(b.home, '.dsh', 'profiles', 'web', 'node_modules', '@oh-my-opendsh')
    mkdirSync(nm, { recursive: true })
    symlinkSync('/home/user/elsewhere/omo-team', join(nm, 'omo-team'))
    const run = runInto({ home: b.home, artifact: a.artifact, root })
    expect(run.rc).toBe(1)
    expect(run.out + run.out).toContain('is a symlink to')
    expect(run.out + run.out).toContain('a plugin face this installer does not own')
    // the foreign face is untouched, the three faces this run made are gone
    expect(readlinkSync(join(nm, 'omo-team'))).toBe('/home/user/elsewhere/omo-team')
    for (const plugin of ['omo-agents', 'omo-hooks', 'omo-commands']) {
      expect(existsSync(join(nm, plugin)), `${plugin} face rolled back`).toBe(false)
    }
    // the run stopped at the face conflict, i.e. BEFORE the patch file was ever
    // touched: it is still exactly what was seeded (no backup even exists)
    expect(readFileSync(join(b.home, '.dsh', 'profiles', 'web', 'cordis.patch.yml'), 'utf8')).toBe(SEEDED_PATCH)
    expect(existsSync(join(b.home, '.dsh', 'profiles', 'web', 'cordis.patch.yml.bak.first'))).toBe(false)
  })

  t7('a failure at the node_modules faces rolls back pointer, links and files in reverse order', ['tarball', 'manifest'], async (ctx: any) => {
    const a = artifactBox()
    const b = seededBox()
    const root = join(b.home, '..', 'root')
    const pkgPath = join(b.home, '.dsh', 'profiles', 'web', 'package.json')
    const patchPath = join(b.home, '.dsh', 'profiles', 'web', 'cordis.patch.yml')
    const pkgBefore = readFileSync(pkgPath, 'utf8')
    const patchBefore = readFileSync(patchPath, 'utf8')
    const run = runInto({ home: b.home, artifact: a.artifact, root, failAt: 'links' })
    expect(run.rc).toBe(1)
    expect(run.out).toContain('rolled back: symlink')
    expect(run.out).toContain('reverse-order rollback completed')
    expect(readFileSync(pkgPath, 'utf8')).toBe(pkgBefore)
    expect(readFileSync(patchPath, 'utf8')).toBe(patchBefore)
    expect(existsSync(join(root, 'releases', 'current'))).toBe(false)
    expect(existsSync(join(root, 'releases', RELEASE))).toBe(false)
    expect(existsSync(join(b.home, '.dsh', 'profiles', 'web', 'node_modules', '@oh-my-opendsh', 'omo-agents'))).toBe(false)
    expect(existsSync(patchPath + '.tmp.' + process.pid)).toBe(false)
  })

  t7('package.json is edited at the byte level: user formatting survives, only four values move', ['tarball', 'manifest'], async (ctx: any) => {
    const a = artifactBox()
    const b = seededBox()
    const root = join(b.home, '..', 'root')
    const pkgPath = join(b.home, '.dsh', 'profiles', 'web', 'package.json')
    // A deliberately unfriendly file: odd indentation, a non-ASCII value, an
    // added user dependency, no trailing newline discipline, and one managed key
    // MISSING so the insertion path is exercised too.
    const odd = [
      '{',
      '    "name": "web",',
      '    "private": true,',
      '    "描述": "保留我不规则的缩进与非 ASCII 文案",',
      '    "dsh": { "profile": { "bundles": [ "@deepseek-ai/dsh-base" ] } },',
      '    "dependencies": {',
      '            "@local/dsh-tone-notify": "workspace:*",',
      `        "@oh-my-opendsh/omo-agents": "link:/home/user/checkout/oh-my-opendsh/patches/omo-dsh/omo-agents",`,
      '        "@oh-my-opendsh/omo-hooks": "link:/home/user/checkout/oh-my-opendsh/patches/omo-dsh/omo-hooks",',
      '        "@oh-my-opendsh/omo-commands": "link:/home/user/checkout/oh-my-opendsh/patches/omo-dsh/omo-commands"',
      '    }',
      '}',
      '',
    ].join('\n')
    writeFileSync(pkgPath, odd)
    const run = runInto({ home: b.home, artifact: a.artifact, root })
    expect(run.rc, run.out).toBe(0)
    const after = readFileSync(pkgPath, 'utf8')
    // every line the installer does not own is byte-verbatim, formatting included
    for (const line of ['    "描述": "保留我不规则的缩进与非 ASCII 文案",',
                        '    "dsh": { "profile": { "bundles": [ "@deepseek-ai/dsh-base" ] } },',
                        '            "@local/dsh-tone-notify": "workspace:*",']) {
      expect(after, 'user byte kept: ' + line).toContain(line)
    }
    // the three existing managed values moved IN PLACE (their 8-space indent kept)
    expect(after).toContain('        "@oh-my-opendsh/omo-agents": "link:' + join(root, 'releases', RELEASE, 'plugins', 'omo-agents') + '",')
    expect(after).toContain('        "@oh-my-opendsh/omo-hooks": "link:' + join(root, 'releases', RELEASE, 'plugins', 'omo-hooks') + '"')
    // the missing fourth key was inserted, not a whole-file rewrite
    expect(after).toContain('        "@oh-my-opendsh/omo-team": "link:' + join(root, 'releases', RELEASE, 'plugins', 'omo-team') + '"')
    expect(run.out).toContain('migrated a legacy 1+1 face out of the checkout')
    // still parses, and the parsed shape is what dsh needs
    const doc = JSON.parse(after) as { dependencies: Record<string, string>; dsh: { profile: { bundles: string[] } } }
    expect(Object.keys(doc.dependencies).sort()).toEqual([
      '@local/dsh-tone-notify', '@oh-my-opendsh/omo-agents', '@oh-my-opendsh/omo-commands',
      '@oh-my-opendsh/omo-hooks', '@oh-my-opendsh/omo-team',
    ])
    expect(doc.dsh.profile.bundles).toEqual(['@deepseek-ai/dsh-base'])
    expect(after.endsWith('\n}')).toBe(false) // the file ended with a newline before; it still does
    expect(after.endsWith('\n')).toBe(true)
  })

  t7('the REAL dsh composer accepts the installed profile: four plugin rows + the evaluable lsp cwd', ['tarball', 'manifest', 'dsh'], async (ctx: any) => {
    // No inline skip branch: the `dsh` entry of the registry (BOOT_FACE_READY) is the
    // single skip decision, so a missing / wrong-version dsh shows up in SKIP_LOG and
    // in the printed note like every other leg.
    if (DSH_BIN === null) throw new Error('registry inconsistency: this leg ran with no dsh on PATH — the `dsh` need failed to gate it')
    const a = artifactBox()
    const seed = seededBox()
    const root = join(seed.home, '..', 'root')
    const run = runInto({ home: seed.home, artifact: a.artifact, root })
    expect(run.rc, run.out).toBe(0)
    const home = seed.home
    const dump = spawnSync(DSH_BIN.path, ['--profile', 'web', '--dump-config'], {
      env: { ...process.env as Record<string, string>, HOME: home, DSH_HOME: join(home, '.dsh') },
      encoding: 'utf8', timeout: 120_000,
    })
    const text = `${dump.stdout ?? ''}`
    expect(dump.status, `dsh --dump-config failed: ${text}${dump.stderr ?? ''}`).toBe(0)
    expect((dump.stderr ?? '').trim(), 'the real composer wrote to stderr').toBe('')
    // the four plugin rows are in the composed config with the product's names
    for (const plugin of ['omo-agents', 'omo-hooks', 'omo-commands', 'omo-team']) {
      expect(text).toContain(`- id: ${plugin}\n  name: '@oh-my-opendsh/${plugin}'`)
    }
    // the MCP client row is mounted AND its cwd is an evaluable JS string that
    // names the installed product root — the value dsh actually composes
    const relDir = join(root, 'releases', RELEASE)
    expect(text).toContain(`cwd: !!js '"${relDir}"'`)
    expect(text).toContain("- id: omo-lsp\n  name: '@deepseek-ai/dsh-mcp-client'")
    // MEASURED SCOPE OF THIS LEG (named, not glossed): a negative control in
    // .omo/evidence/p7t7/b4 showed that `--dump-config` composes the patch text
    // WITHOUT resolving the plugin modules — removing the omo-agents face left the
    // dump byte-identical (rc=0, empty stderr, same 47083 bytes). So this leg
    // proves the composer face of the install (rows present, cwd pinned and
    // evaluable); it does NOT prove module resolution. That proof belongs to a
    // full boot driver (T9 fresh-install), which is why the four node_modules
    // faces are asserted structurally in the leg above instead of inferred here.
    expect(text).toContain(`- id: omo-lsp\n  name: '@deepseek-ai/dsh-mcp-client'`)
  })

  t7('the REAL 1+1 declaration face migrates: its own rows go, its checkout faces re-point', ['tarball', 'manifest', 'dsh'], async (ctx: any) => {
    // Not a fixture: this leg first runs the installer's OWN legacy 1+1 path
    // (OMO_INSTALL_FROM_LOCAL=1, no artifact) in a throwaway HOME, producing the
    // real rendered block (child + concerto + the two marker-prefixed native-team
    // overlay rows), and only then runs the complete-product face over the same
    // profile. What the cleanup must recognize is exactly what that face wrote.
    const home = temp('mig-home')
    const pd = join(home, '.dsh', 'profiles', 'web')
    mkdirSync(pd, { recursive: true })
    const legacy = spawnSync('sh', [INSTALLER], {
      env: {
        ...process.env as Record<string, string>,
        HOME: home, DSH_HOME: join(home, '.dsh'), NO_PIAI: '1',
        OMO_INSTALL_FROM_LOCAL: '1', OMO_ALLOW_UNTESTED_DSH: '',
        EXPLORE_PROVIDER: '', EXPLORE_MODEL: '', CONCERTO_TAG: '',
      },
      encoding: 'utf8', timeout: 240_000,
    })
    expect(legacy.status, `${legacy.stdout}${legacy.stderr}`).toBe(0)
    const written = readFileSync(join(pd, 'cordis.patch.yml'), 'utf8')
    // the real 1+1 block is one top-level `- insert:` chunk whose preset rows are
    // INDENTED children (measured above): `- insert:` / `    - id: preset-omo-explore`
    // … `    - id: preset-concerto` + the two marker-prefixed overlay rows.
    const presetRows = written.split('\n').filter((l) => /^\s+- id: preset-/.test(l)).length
    expect(presetRows, 'the legacy face writes its own preset rows').toBeGreaterThan(0)
    expect(written).toContain('# OMO-INSTALLER:MANAGED native-team-disable id=agent-team')
    // The other half of the 1+1 flow is `dsh plugin install patches/omo-dsh/<p>`,
    // which this installer never runs; the face it leaves in the profile is a
    // `link:` row into the CHECKOUT. That byte-shape is seeded here — it is the
    // shape the migration must recognize (plan §5.2 item 2).
    writeFileSync(join(pd, 'package.json'), JSON.stringify({
      name: 'web', private: true,
      dependencies: Object.fromEntries(['omo-agents', 'omo-hooks', 'omo-commands', 'omo-team']
        .map((x) => [`@oh-my-opendsh/${x}`, `link:/home/user/checkout/oh-my-opendsh/patches/omo-dsh/${x}`])),
    }, null, 2) + '\n')

    const a = artifactBox()
    const root = join(home, '..', 'root')
    const run = runInto({ home, artifact: a.artifact, root })
    expect(run.rc, run.out).toBe(0)
    const after = readFileSync(join(pd, 'cordis.patch.yml'), 'utf8')
    // every row the 1+1 face wrote is gone, byte-for-byte, and only those
    expect(after).not.toMatch(/^\s*- id: preset-/m)
    expect(after).not.toContain('preset-concerto')
    expect(after).not.toContain('preset-omo-explore')
    // 订正（新工件）：1+1 面写过的两行被按字节形剪除，但工件面追加的受管段**又**声明同一对
    // 同形行（这是裁定要求的统一字节形）。所以判据不是「文件里没有 marker」，而是
    // 「段外没有、段内恰有一对」。
    const secAt = after.indexOf('# ── BEGIN oh-my-opendsh MANAGED SECTION')
    expect(secAt).toBeGreaterThan(-1)
    expect(after.slice(0, secAt), 'the 1+1 face wrote no marker row that survives outside the section')
      .not.toMatch(/^# OMO-INSTALLER:MANAGED native-team-disable id=/m)
    expect((after.slice(secAt).match(/^# OMO-INSTALLER:MANAGED native-team-disable id=/gm) ?? []).length,
      'the product section keeps exactly its own pair').toBe(2)
    expect(run.out).toContain('retired 1 legacy 1+1 preset block(s) + 2 MANAGED native-team overlay row(s)')
    // the four checkout faces re-point inside the install root (package.json and node_modules)
    const pkgAfter = readFileSync(join(pd, 'package.json'), 'utf8')
    expect(pkgAfter).not.toContain('/patches/omo-dsh/')
    expect(pkgAfter).toContain('link:' + join(root, 'releases', RELEASE, 'plugins', 'omo-agents'))
    expect(readlinkSync(join(pd, 'node_modules', '@oh-my-opendsh', 'omo-agents')))
      .toBe(join(root, 'releases', RELEASE, 'plugins', 'omo-agents'))
    // re-entry stays a no-op on the migrated profile
    const before = { patch: after, pkg: pkgAfter }
    const again = runInto({ home, artifact: a.artifact, root })
    expect(again.rc, again.out).toBe(0)
    expect(readFileSync(join(pd, 'cordis.patch.yml'), 'utf8')).toBe(before.patch)
    expect(readFileSync(join(pd, 'package.json'), 'utf8')).toBe(before.pkg)
    expect(again.out).toContain('no legacy 1+1 declaration of this installer to retire')
  })

  t7('OMO_INSTALL_FROM_LOCAL no longer accepts a checkout directory as input', ['tarball', 'manifest'], async (ctx: any) => {
    const a = artifactBox()
    const seed = seededBox()
    const root = join(seed.home, '..', 'root')
    const run = runInto({ home: seed.home, artifact: a.dir, root })
    expect(run.rc).not.toBe(0)
    expect(run.out).toContain('RETIRED OMO_INSTALL_FROM_LOCAL semantics')
    expect(existsSync(root)).toBe(false)
  })
  t7('the closing guidance names start, routes, health, acceptance and undo', ['tarball', 'manifest'], async (ctx: any) => {
    const a = artifactBox()
    const seed = seededBox()
    const root = join(seed.home, '..', 'root')
    const run = runInto({ home: seed.home, artifact: a.artifact, root })
    expect(run.rc, run.out).toBe(0)
    for (const needle of ['启动 (start)      : dsh --profile web', '路由 env (routes)', '健康检查 (health)', '验收 (acceptance)', '卸载/回滚 (undo)']) {
      expect(run.out).toContain(needle)
    }
  })
})

// ══ batch 5 (双评审第 2 轮) pins: X4 X5 X6 X7 X8 + T7-SEM-1 裁定① + X9 matrix ══

t7('every rollback point leaves no install-root scaffolding behind (X4)', ['tarball', 'manifest'], async (ctx: any) => {
  // The apply-failure path used to remove only the release directory, so a run that
  // failed at the profile face left an empty <root>/releases/ (and sometimes the root
  // itself) behind in a HOME that had none — a half-set install root by the plan's own
  // wording. Every injection point is checked, and the profile face is checked to be
  // byte-identical to the seed at each one.
  const a = artifactBox()
  for (const at of ['pointer', 'pkg', 'links', 'patch']) {
    const seed = seededBox()
    const root = join(seed.home, '..', 'root')
    const run = runInto({ home: seed.home, artifact: a.artifact, root, failAt: at })
    expect(run.rc, run.out).toBe(1)
    expect(existsSync(join(root, 'releases', 'current')), `current pointer left after fail_at=${at}`).toBe(false)
    const nm = join(seed.home, '.dsh', 'profiles', 'web', 'node_modules')
    expect(existsSync(nm), `node_modules scaffolding left after fail_at=${at}`).toBe(false)
    if (existsSync(root)) {
      expect(readdirSync(root).length, `residue inside ${root} after fail_at=${at}`).toBe(0)
    }
    expect(existsSync(root), `the install root this run created was left behind after fail_at=${at}`).toBe(false)
    expect(readFileSync(seed.patch, 'utf8'), `patch face after fail_at=${at}`).toBe(SEEDED_PATCH)
    expect(readFileSync(seed.pkg, 'utf8'), `package.json face after fail_at=${at}`).toBe(SEEDED_PKG)
    // a .bak.first exists exactly where this run actually touched the patch file
    expect(existsSync(`${seed.patch}.bak.first`), `patch backup at fail_at=${at}`).toBe(at === 'patch')
  }
})

t7('a root that already exists keeps its content when the run rolls back (X4)', ['tarball', 'manifest'], async (ctx: any) => {
  const a = artifactBox()
  const seed = seededBox()
  const root = join(seed.home, '..', 'root')
  const keep = join(root, 'releases', 'keepme')
  mkdirSync(keep, { recursive: true })
  writeFileSync(join(keep, 'payload.txt'), 'not mine\n')
  const run = runInto({ home: seed.home, artifact: a.artifact, root, failAt: 'patch' })
  expect(run.rc, run.out).toBe(1)
  expect(readFileSync(join(keep, 'payload.txt'), 'utf8')).toBe('not mine\n')
  expect(existsSync(root), 'a pre-existing root is never removed').toBe(true)
})

t7('an injected rollback failure exits 2 and keeps the scene (X5)', ['tarball', 'manifest'], async (ctx: any) => {
  const a = artifactBox()
  const seed = seededBox()
  const root = join(seed.home, '..', 'root')
  const run = runInto({ home: seed.home, artifact: a.artifact, root, failAt: 'links', extraEnv: { OMO_T7_FAIL_ROLLBACK: 'pointer' } })
  expect(run.rc, run.out).toBe(2)
  expect(run.out).toContain('INCOMPLETE reverse-order rollback')
  expect(run.out).toContain('LEFT IN PLACE ON PURPOSE')
  expect(run.out).toContain('NO claim is made that the profile files are byte-for-byte restored')
  // the clean-rollback sentence must not appear anywhere in a status-2 run
  expect(run.out).not.toContain('profile files restored byte-for-byte from the bytes read before the first write')
  expect(existsSync(join(root, 'releases', 'current')), 'status 2 must NOT revoke the pointer').toBe(true)
  expect(existsSync(join(root, 'releases', RELEASE)), 'status 2 must leave the release in place').toBe(true)
  expect(run.out).toContain('NOT restored')
  // the second shape: the patch restore itself fails, so the patched file is left as
  // the run wrote it (scene preserved) and the release is still there for reference
  const seed2 = seededBox()
  const root2 = join(seed2.home, '..', 'root')
  const run2 = runInto({ home: seed2.home, artifact: a.artifact, root: root2, failAt: 'patch', extraEnv: { OMO_T7_FAIL_ROLLBACK: 'patch' } })
  expect(run2.rc, run2.out).toBe(2)
  expect(run2.out).toContain('INCOMPLETE reverse-order rollback')
  expect(existsSync(join(root2, 'releases', RELEASE)), 'status 2 must leave the release in place').toBe(true)
  expect(readFileSync(seed2.patch, 'utf8')).not.toBe(SEEDED_PATCH)
  expect(readFileSync(seed2.patch, 'utf8')).toContain('BEGIN oh-my-opendsh MANAGED SECTION')
})

t7('a read-only profile tree fails forward and still rolls back clean (X5)', ['tarball', 'manifest'], async (ctx: any) => {
  const a = artifactBox()
  const seed = seededBox()
  const root = join(seed.home, '..', 'root')
  const pd = join(seed.home, '.dsh', 'profiles', 'web')
  chmodSync(pd, 0o555)
  let run
  try { run = runInto({ home: seed.home, artifact: a.artifact, root }) } finally { chmodSync(pd, 0o755) }
  expect(run.rc, run.out).toBe(1)
  expect(run.out).toContain('unexpected PermissionError')
  expect(run.out).toContain('Permission denied')
  expect(existsSync(root), 'an install root this run created is swept even on the EACCES path').toBe(false)
  expect(readFileSync(seed.patch, 'utf8')).toBe(SEEDED_PATCH)
  expect(readFileSync(seed.pkg, 'utf8')).toBe(SEEDED_PKG)
})

t7('the retirement pass never reaches inside the product section (X6)', ['tarball', 'manifest'], async (ctx: any) => {
  const DISABLE_ROWS = [
    "# OMO-INSTALLER:MANAGED native-team-disable id=agent-team name=@deepseek-ai/dsh-agent-team (x)",
    '- id: agent-team',
    "  name: '@deepseek-ai/dsh-agent-team'",
    '  disabled: true',
    "# OMO-INSTALLER:MANAGED native-team-disable id=tool-agent-team name=@deepseek-ai/dsh-tool-agent-team (x)",
    '- id: tool-agent-team',
    "  name: '@deepseek-ai/dsh-tool-agent-team'",
    '  disabled: true',
  ].join('\n')
  const USER_ROW = '- id: my-own-row\n  name: \'@local/my-own-row\'\n  disabled: false\n'
  // (a) a MANAGED SECTION that already carries the product's own two disable rows
  //     (what a T7-6 artifact produces) must not be read as the legacy face's output.
  const a = artifactBox()
  const seed = seededBox()
  const root = join(seed.home, '..', 'root')
  const seededSection = '# ── BEGIN oh-my-opendsh MANAGED SECTION (previous product install) ──\n'
    + DISABLE_ROWS + '\n# ── END oh-my-opendsh MANAGED SECTION ──\n'
  const seededText = SEEDED_PATCH + '\n' + USER_ROW + '\n' + seededSection
  writeFileSync(seed.patch, seededText)
  // the seeded file carries FOUR marker pairs: two from the legacy 1+1 face (outside
  // any section) and TWO that the product itself declares inside the MANAGED SECTION.
  const pairsBefore = (seededText.match(/OMO-INSTALLER:MANAGED native-team-disable/g) ?? []).length
  const outsideBefore = (SEEDED_PATCH.match(/OMO-INSTALLER:MANAGED native-team-disable/g) ?? []).length
  expect(pairsBefore - outsideBefore, 'two pairs must sit INSIDE the seeded section').toBe(2)
  const run = runInto({ home: seed.home, artifact: a.artifact, root })
  expect(run.rc, run.out).toBe(0)
  // exactly the outside pairs are retired — the section's own rows are never counted
  expect(run.out, `only the ${outsideBefore} outside pair(s) may be retired, not the section's`)
    .toContain(`+ ${outsideBefore} MANAGED native-team overlay row(s)`)
  expect(run.out).not.toContain(`+ ${pairsBefore} MANAGED native-team overlay row(s)`)
  const after = readFileSync(seed.patch, 'utf8')
  expect(after).toContain('- id: my-own-row')           // outside text survives
  expect(after).toContain('# ── BEGIN oh-my-opendsh MANAGED SECTION (complete-product install')
  expect(after.split('# ── BEGIN oh-my-opendsh').length - 1).toBe(1)   // one section, replaced not stacked
  // (b) the SAME pairs outside any section are the legacy face's shape and DO go.
  const seed2 = seededBox()
  const root2 = join(seed2.home, '..', 'root')
  writeFileSync(seed2.patch, SEEDED_PATCH + '\n' + DISABLE_ROWS + '\n')
  const run2 = runInto({ home: seed2.home, artifact: a.artifact, root: root2 })
  expect(run2.rc, run2.out).toBe(0)
  expect(run2.out).toContain(`+ ${outsideBefore + 2} MANAGED native-team overlay row(s)`)
  // 订正（新工件）：段外的两对（种子 + 追加的 DISABLE_ROWS）全被剪；段内工件自声明的一对保留
  const after2 = readFileSync(seed2.patch, 'utf8')
  const cut2 = after2.indexOf('# ── BEGIN oh-my-opendsh MANAGED SECTION')
  expect(cut2).toBeGreaterThan(-1)
  expect(after2.slice(0, cut2), 'every seeded marker pair outside the section is retired')
    .not.toMatch(/^# OMO-INSTALLER:MANAGED native-team-disable id=/m)
  // count MARKER ROWS, not the string: the artifact's section also carries a prose
  // comment that names the marker in backticks, and a substring count reads it as a row
  expect((after2.slice(cut2).match(/^# OMO-INSTALLER:MANAGED native-team-disable id=/gm) ?? []).length,
    'the artifact declares its own pair inside the section').toBe(2)
})

t7('package.json: only the managed value lines move, nothing else (X7)', ['tarball', 'manifest'], async (ctx: any) => {
  const a = artifactBox()
  const seed = seededBox()
  const root = join(seed.home, '..', 'root')
  const user = '{\n  "name": "web",\n  "private": true,\n  "dsh": {\n    "profile": {\n      "bundles": [\n        "@deepseek-ai/dsh-base"\n      ]\n    }\n  },\n  "dependencies": {\n    "@oh-my-opendsh/omo-agents": "link:/home/u/checkout/patches/omo-dsh/omo-agents",\n    "@oh-my-opendsh/omo-hooks": "link:/home/u/checkout/patches/omo-dsh/omo-hooks",\n    "@local/dsh-tone-notify": "link:../local/tone"\n  }\n}\n'
  writeFileSync(seed.pkg, user)
  const run = runInto({ home: seed.home, artifact: a.artifact, root })
  expect(run.rc, run.out).toBe(0)
  const after = readFileSync(seed.pkg, 'utf8')
  const A = user.split('\n'), B = after.split('\n')
  const inserted = B.map((l, i) => (l.includes('@oh-my-opendsh/omo-commands') || l.includes('@oh-my-opendsh/omo-team')) && !A.some((x) => x.trim() === l.replace(/,$/, '').trim()) ? i : -1).filter((i) => i >= 0)
  expect(inserted.length, 'the two missing managed keys are inserted').toBe(2)
  expect(B.length).toBe(A.length + inserted.length)   // only the inserted lines, nothing else
  expect(B.filter((l) => /^\s+$/.test(l)).length, 'no whitespace-only line introduced').toBe(0)
  const Bm = B.filter((_, i) => !inserted.includes(i))
  const changed = A.map((l, i) => (l === Bm[i] ? null : i)).filter((x): x is number => x !== null)
  expect(changed.length, `lines changed: ${JSON.stringify(changed.map((i) => [A[i], Bm[i]]))}`).toBe(2)
  for (const i of changed) {
    expect(A[i].split(': "')[0], 'only the value part of a managed dependency line may move').toBe(Bm[i].split(': "')[0])
  }
  const deps = JSON.parse(after).dependencies as Record<string, string>
  expect(deps['@local/dsh-tone-notify']).toBe('link:../local/tone')
  expect(JSON.parse(after).dsh.profile.bundles).toEqual(['@deepseek-ai/dsh-base'])
})

t7('package.json with trailing spaces/tabs keeps them and still parses (R3-2)', ['tarball', 'manifest'], async (ctx: any) => {
  // The after-line carries trailing whitespace AND lacks the comma. The comma test must
  // read the value/comma boundary, not "does the whole line end with a comma": the
  // first cut answered False here and pushed the comma past the user's whitespace.
  const raw = SEEDED_PKG.replace(
    '"@oh-my-opendsh/omo-agents": "link:/home/user/checkout/oh-my-opendsh/patches/omo-dsh/omo-agents"',
    '"@oh-my-opendsh/omo-agents": "link:/home/user/checkout/oh-my-opendsh/patches/omo-dsh/omo-agents"  \t')
  expect(raw).not.toBe(SEEDED_PKG)   // the fixture must actually have landed
  const seed = seededBox()
  writeFileSync(seed.pkg, raw)
  const root = join(seed.home, '..', 'root')
  const run = runInto({ home: seed.home, artifact: artifactBox().artifact, root })
  expect(run.rc, run.out).toBe(0)
  const after = readFileSync(seed.pkg, 'utf8')
  expect(after).toContain('"@oh-my-opendsh/omo-agents": "link:' + join(root, 'releases', RELEASE, 'plugins', 'omo-agents') + '",  \t')
  expect(after.split('\n').filter((l) => /[ \t]+$/.test(l)).length, 'exactly the one seeded line keeps trailing whitespace').toBe(1)
  JSON.parse(after)                                   // what the profile (and dsh) must be able to load
  const A = raw.split('\n'), B = after.split('\n')
  expect(B.length).toBe(A.length + 3)                  // three missing managed keys, three lines
  const inserted = B.filter((l) => /"@oh-my-opendsh\/(omo-team|omo-commands|omo-hooks)":/.test(l))
  expect(inserted.length).toBe(3)
  const Bm = B.filter((l) => !inserted.includes(l))    // align by dropping the insertions
  expect(Bm.length).toBe(A.length)
  const changed = Bm.filter((l, i) => A[i] !== l)
  expect(changed.length, `only the seeded managed line moves: ${JSON.stringify(changed)}`).toBe(1)
  expect(changed[0]).toContain('",  \t')               // comma before the seeded trailing whitespace
  expect(JSON.parse(after).dependencies['@local/dsh-tone-notify']).toBe('link:/home/user/checkout/dsh-tone-notify')
})

t7('the only package-manager call anywhere is `pnpm --version` (X8)', ['tarball', 'manifest'], async (ctx: any) => {
  const a = artifactBox()
  const run = runInstaller({ artifact: a.artifact, pmMarkers: true })
  expect(run.rc, run.out).toBe(0)
  const lines = existsSync(run.pmLog) ? readFileSync(run.pmLog, 'utf8').split('\n').filter(Boolean) : []
  expect(lines.length, 'the pnpm version probe must actually have run').toBeGreaterThan(0)
  const offenders = lines.filter((l) => l.trim() !== 'pnpm --version')
  expect(offenders, `package-manager calls beyond the version probe: ${JSON.stringify(offenders)}`).toEqual([])
  expect(lines.filter((l) => /^(npm|yarn|pnpm install|pnpm add)/.test(l))).toEqual([])
  // R2-#2: exactly ONE probe. A backtick inside a double-quoted message is a command
  // substitution — the preflight line was INVOKING pnpm a second time, so the probe the
  // installer admits to was not the only call it actually made.
  expect(lines.length, `the version probe must run exactly once, log: ${JSON.stringify(lines)}`).toBe(1)
  // R3-3: the success line must say what actually happens, in those words.
  expect(run.out).toContain("the only package-manager call anywhere in this installer is the 'pnpm --version' probe")
})

t7('the installed MANAGED SECTION carries both native-team disable rows and the composer reports them disabled', ['tarball', 'manifest', 'dsh'], async (ctx: any) => {
  // The whole chain, not one link: the candidate-commit artifact declares the two rows in
  // its own MANAGED SECTION, the installer must land them in the PROFILE's section, and the
  // REAL composer must answer with `disabled: true` for both ids. Rows that land where the
  // composer cannot resolve them (a profile with no base bundle mounted) are a silent
  // no-op, so the seeded profile here mounts @deepseek-ai/dsh-base exactly like a real one.
  const a = artifactBox()
  const seed = seededBox()
  const root = join(seed.home, '..', 'root')
  const run = runInto({ home: seed.home, artifact: a.artifact, root })
  expect(run.rc, run.out).toBe(0)
  const patch = readFileSync(seed.patch, 'utf8')
  const cut = patch.indexOf('# ── BEGIN oh-my-opendsh MANAGED SECTION')
  expect(cut, 'the install must have appended a MANAGED SECTION').toBeGreaterThan(-1)
  const section = patch.slice(cut)
  const PAIRS: [string, string][] = [['agent-team', '@deepseek-ai/dsh-agent-team'], ['tool-agent-team', '@deepseek-ai/dsh-tool-agent-team']]
  for (const [id, name] of PAIRS) {
    expect(section, `the marker row for ${id} belongs inside the MANAGED SECTION`)
      .toContain(`# OMO-INSTALLER:MANAGED native-team-disable id=${id} name=${name}`)
    expect(section).toContain(`- id: ${id}\n  name: '${name}'\n  disabled: true`)
  }
  if (DSH_BIN === null) throw new Error('registry inconsistency: the `dsh` need failed to gate this leg')
  const dump = spawnSync(DSH_BIN.path, ['--profile', 'web', '--dump-config'], {
    env: { ...process.env as Record<string, string>, HOME: seed.home, DSH_HOME: join(seed.home, '.dsh') },
    encoding: 'utf8', timeout: 120_000,
  })
  const text = `${dump.stdout ?? ''}`
  expect(dump.status, `dsh --dump-config failed: ${text}${dump.stderr ?? ''}`).toBe(0)
  // an unresolvable patch entry (dsh prints `patch: entry "…" not found`) means the row
  // landed somewhere the composer ignores — that is exactly the缺省绿 this leg exists to kill
  expect((dump.stderr ?? '').trim(), 'the composer must resolve both disable rows').toBe('')
  const lines = text.split('\n')
  for (const [id, name] of PAIRS) {
    const at = lines.findIndex((l) => l === `- id: ${id}`)
    expect(at, `the composed config must carry ${id}`).toBeGreaterThan(-1)
    expect(lines[at + 1], `the ${id} row keeps its product name`).toBe(`  name: '${name}'`)
    const entry: string[] = []
    for (let k = at + 1; k < lines.length && /^(\s|\S)/.test(lines[k]) && !lines[k].startsWith('- ') && !lines[k].startsWith('#'); k++) entry.push(lines[k])
    expect(entry.join('\n'), `composed ${id} must be disabled: true`).toContain('disabled: true')
  }
})

t7('a hand-written block with the legacy 1+1 byte-shape is retired and the backup restores it (T7-SEM-1 裁定①)', ['tarball', 'manifest', 'dsh'], async (ctx: any) => {
  // 裁定① accepts the current semantics: the byte-shape of the installer's historical
  // 1+1 block IS the ownership proof, so a user who hand-wrote that exact shape is
  // retired with it. What must hold is that the retirement is RECOVERABLE: the backup
  // path is printed before the retirement line, and restoring from it reproduces the
  // file byte-for-byte. Non-identical user content is untouched (and warned about).
  const legacyHome = temp('sem-legacy')
  const lp = join(legacyHome, '.dsh', 'profiles', 'web')
  mkdirSync(lp, { recursive: true })
  const legacy = spawnSync('/bin/sh', [INSTALLER], {
    env: { ...process.env as Record<string, string>, HOME: legacyHome, DSH_HOME: join(legacyHome, '.dsh'),
      NO_PIAI: '1', OMO_INSTALL_FROM_LOCAL: '1', OMO_ALLOW_UNTESTED_DSH: '', EXPLORE_PROVIDER: '', EXPLORE_MODEL: '', CONCERTO_TAG: '' },
    encoding: 'utf8', timeout: 240_000,
  })
  expect(legacy.status, `${legacy.stdout}${legacy.stderr}`).toBe(0)
  const realBlock = readFileSync(join(lp, 'cordis.patch.yml'), 'utf8')
  expect(realBlock).toContain('- id: preset-omo-explore')
  const a = artifactBox()
  const seed = seededBox()
  const root = join(seed.home, '..', 'root')
  // hand-written by "the user": the same bytes, twice (their own copy + the face's),
  // plus an adjacent comment of their own that is NOT part of either block.
  const before = SEEDED_PATCH + '\n# my own note about these rows\n' + realBlock + '\n' + realBlock
  writeFileSync(seed.patch, before)
  const run = runInto({ home: seed.home, artifact: a.artifact, root })
  expect(run.rc, run.out).toBe(0)
  expect(run.out).toContain('retired 3 legacy 1+1 preset block(s)')
  const pairs = (before.match(/OMO-INSTALLER:MANAGED native-team-disable/g) ?? []).length
  expect(run.out).toContain(`+ ${pairs} MANAGED native-team overlay row(s)`)
  const bakAt = run.out.indexOf('backing up ')
  const retiredAt = run.out.indexOf('retired 3 legacy')
  expect(bakAt, 'the backup path must be announced at all').toBeGreaterThan(-1)
  expect(retiredAt, 'the retirement must be announced at all').toBeGreaterThan(bakAt)
  const after = readFileSync(seed.patch, 'utf8')
  // the byte-shape blocks are gone; the seed's NON-identical preset row (different
  // name line) survives, which is exactly the 裁定① boundary.
  expect(after).not.toContain("name: '@deepseek-ai/dsh-agent-preset'")
  expect((after.match(/- id: preset-concerto/g) ?? []).length).toBe(1)
  expect(after).toContain('# my own note about these rows')       // the comment is not part of the block
  expect(run.out).toContain('TWO owners')                          // the non-identical seed block: kept + warned
  const m = run.out.match(/backing up \S+ at (\S+\.bak\.\d{14})/)
  expect(m, run.out).not.toBeNull()
  writeFileSync(seed.patch, readFileSync(m![1], 'utf8'))
  expect(readFileSync(seed.patch, 'utf8'), 'restoring the announced backup must reproduce the pre-run file').toBe(before)
})

t7('an unparseable managed edit is refused by name and rolled back (R2-③ json guard)', ['tarball', 'manifest'], async (ctx: any) => {
  // The write-time json.loads guard cannot be tripped by legal input, so the leg injects
  // the exact defect it defends against: a mutated COPY of the installer that always puts
  // a comma on the inserted line (the dangling comma before `}` that took the composer
  // down in batch 4). Nothing in the repository is mutated — the copy lives in a sandbox.
  const src = readFileSync(INSTALLER, 'utf8')
  const anchor = "        line = m.group(1) + json.dumps(key) + ': ' + json.dumps(value) + ('' if last_entry else ',')"
  expect(src.split(anchor).length - 1, 'the injection anchor must survive refactors').toBe(1)
  const box = temp('guard')
  const broken = join(box, 'install-concerto-mutated.sh')
  writeFileSync(broken, src.replace(anchor, "        line = m.group(1) + json.dumps(key) + ': ' + json.dumps(value) + ','"), { mode: 0o755 })
  const seed = seededBox()
  const root = join(seed.home, '..', 'root')
  const run = runInto({ home: seed.home, artifact: artifactBox().artifact, root, installer: broken })
  expect(run.rc, run.out).toBe(1)
  expect(run.out).toContain('would not parse')
  expect(run.out).toContain('rolled back in reverse order')
  expect(readFileSync(seed.pkg, 'utf8'), 'the profile package.json is byte-for-byte the seed').toBe(SEEDED_PKG)
  expect(readFileSync(seed.patch, 'utf8'), 'the patch face was never reached').toBe(SEEDED_PATCH)
  expect(existsSync(`${seed.pkg}.bak.first`), 'the guard fires BEFORE any backup is taken').toBe(false)
  expect(existsSync(join(root, 'releases')), 'no release directory survives the abort').toBe(false)
  expect(existsSync(root), 'the install root this run created is swept').toBe(false)
})

t7('install-root refusals name their reason, and a missing mktemp is named (T7-8/T7-10)', ['tarball', 'manifest', 'dsh'], async (ctx: any) => {
  // a readable artifact is required for these arms: the missing-artifact refusal is
  // checked BEFORE the root boundary, so a fake path would test the wrong refusal.
  const bad = artifactBox().artifact
  const rel = runInstaller({ artifact: bad, root: 'relative-root' })
  expect(rel.rc, rel.out).toBe(1)
  expect(rel.out).toContain('not an absolute path')
  const dots = runInstaller({ artifact: bad, root: `${tmpdir()}/p7t7-a/../p7t7-b` })
  expect(dots.rc, dots.out).toBe(1)
  expect(dots.out).toContain("carries a '..' component")
  const box = temp('root-eq-home')
  const home = join(box, 'home')
  mkdirSync(home, { recursive: true })
  const same = runInstaller({ artifact: bad, root: home, extraEnv: { HOME: home, DSH_HOME: join(home, '.dsh') } })
  expect(same.rc, same.out).toBe(1)
  expect(same.out).toContain('dedicated directory below the user')
  const linkBox = temp('root-link')
  const lh = join(linkBox, 'home')
  mkdirSync(join(lh, '.dsh'), { recursive: true })
  const link = join(linkBox, 'link-root')
  symlinkSync(join(lh, '.dsh'), link)
  const viaLink = runInstaller({ artifact: bad, root: link, extraEnv: { HOME: lh, DSH_HOME: join(lh, '.dsh') } })
  expect(viaLink.rc, viaLink.out).toBe(1)
  expect(viaLink.out).toContain('sits inside $DSH_HOME')
  // the refusal quotes the CANONICAL path, which proves the symlink was resolved
  // before the boundary was decided (the link itself is outside $DSH_HOME)
  expect(viaLink.out).toContain(join(lh, '.dsh'))
  expect(viaLink.out).not.toContain(`'${link}' (canonical`)
  // T7-10: with everything EXCEPT mktemp on PATH, the preflight names the tool.
  const noMktemp = pathWithout(['mktemp'])
  const pm = runInstaller({ artifact: bad, root: join(box, 'r2'), extraEnv: { PATH: noMktemp } })
  expect(pm.rc, pm.out).toBe(1)
  expect(pm.out).toContain('mktemp')
})

t7('the artifact must carry exactly one cwd anchor, otherwise the pin is refused (T7-11)', ['tarball', 'manifest'], async (ctx: any) => {
  // The anchor lives in the ARTIFACT's own cordis.yml, so the fixture is a built
  // artifact whose cordis.yml member carries the anchor zero or twice — re-signed,
  // with the per-file digest updated so the refusal that surfaces is the anchor one.
  const A = await builder()
  const { dir } = await unpacked()
  const cordisAbs = readdirSync(dir, { recursive: true, encoding: 'utf8' as const }).map(String)
    .find((f) => f.endsWith('/cordis.yml') || f === 'cordis.yml')!
  const orig = readFileSync(join(dir, cordisAbs), 'utf8')
  const ANCHOR = 'cwd: !!js process.cwd()'
  expect((orig.match(new RegExp(ANCHOR.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) ?? []).length).toBe(1)
  const variants: [string, string][] = [
    ['zero anchors', orig.replace(ANCHOR, 'cwd: /somewhere/else')],
    ['two anchors', orig.replace(ANCHOR, `${ANCHOR}\n        ${ANCHOR}`)],
  ]
  for (const [name, text] of variants) {
    const t = await tampered((entries) => entries, {
      resign: true,
      overrides: { 'cordis.yml': Buffer.from(text, 'utf8') },
      patchManifest: (m) => {
        const files = m.files as { path: string; sha256: string }[]
        const rec = files.find((f) => f.path === cordisAbs.split('/').slice(1).join('.'),) ?? files.find((f) => f.path === cordisAbs.split('/').slice(1).join('/'))!
        rec.sha256 = createHash('sha256').update(text, 'utf8').digest('hex')
      },
    })
    const seed = seededBox()
    const root = join(seed.home, '..', 'root')
    const run = runInto({ home: seed.home, artifact: t.artifact, root })
    expect(run.rc, `${name}: ${run.out}`).toBe(1)
    expect(run.out, name).toContain('anchors (want exactly 1)')
    expect(existsSync(root), `${name}: the root this run created must be swept`).toBe(false)
    expect(readFileSync(seed.patch, 'utf8')).toBe(SEEDED_PATCH)
  }
})

t7('a directory passed as the artifact is refused identically under sh, dash and bash (T7-9)', [], async (ctx: any) => {
  const dir = temp('dir-artifact')
  for (const shell of ['/bin/sh', '/usr/bin/dash', '/bin/bash']) {
    if (!existsSync(shell)) continue
    const box = temp('shell-box')
    const bin = join(box, 'bin')
    mkdirSync(bin, { recursive: true })
    writeFileSync(join(bin, 'dsh'), '#!/bin/sh\necho "dsh 0.2.2-rc.2"\n')
    chmodSync(join(bin, 'dsh'), 0o755)
    const root = join(box, 'root')
    const r = spawnSync(shell, [INSTALLER], {
      env: { ...process.env as Record<string, string>, HOME: join(box, 'home'), DSH_HOME: join(box, 'home', '.dsh'),
        PATH: `${bin}:${process.env.PATH ?? ''}`, OMO_INSTALL_ARTIFACT: dir, OMO_INSTALL_ROOT: root },
      encoding: 'utf8', timeout: 240_000,
    })
    const out = `${r.stdout ?? ''}${r.stderr ?? ''}`
    expect(r.status, `${shell}: ${out}`).toBe(1)
    expect(out, shell).toContain('OMO_INSTALL_ARTIFACT')
    expect(out, shell).toContain('is a DIRECTORY')
    expect(out, shell).not.toContain('unbound variable')
    expect(existsSync(root), `${shell}: nothing may be created by a refused run`).toBe(false)
  }
})

t7('a product root with spaces and quotes in its path installs with an evaluable cwd (T7-2)', ['tarball', 'manifest'], async (ctx: any) => {
  const a = artifactBox()
  const seed = seededBox()
  const root = join(seed.home, '..', `root with spaces and 'quotes`)
  const run = runInto({ home: seed.home, artifact: a.artifact, root })
  expect(run.rc, run.out).toBe(0)
  const patch = readFileSync(seed.patch, 'utf8')
  const scalar = patch.match(/cwd: !!js '(.*)'/)?.[1]
  expect(scalar, patch).toBeTruthy()
  // YAML single-quoted scalar: strip the outer quotes, then unescape '' -> '.
  const unquoted = scalar!.replace(/^'/, '').replace(/'$/, '').replace(/''/g, "'")
  const evaluated = JSON.parse(unquoted)
  expect(evaluated).toBe(join(root, 'releases', RELEASE))
  expect(/^[A-Za-z0-9_./-]+$/.test(unquoted), 'the scalar content must be a quoted JS string literal, never a bare path').toBe(false)
})

t7('skip registration: the registry, the printed note and an independent count agree', [], async (ctx: any) => {
  // R3-1: the expectation below is hand-written PER AVAILABILITY STATE, not derived
  // from the same registry the legs are skipped from — otherwise the check only proves
  // the code agrees with itself. Add a leg, or mis-declare one's `needs`, and these
  // numbers stop matching on their own.
  const all = [...LEG_NEEDS.entries()]
  const state = (!NEED_READY.tarball || !NEED_READY.manifest) ? 'no-artifact' : (!NEED_READY.dsh ? 'no-boot-dsh' : 'full')
  const expectTotal = 48
  const expectSkipped = state === 'full' ? 0 : state === 'no-artifact' ? 46 : 5
  // the only two legs that need nothing at all: they must run in EVERY state
  const RUNS_ALWAYS = [
    'a directory passed as the artifact is refused identically under sh, dash and bash (T7-9)',
    'skip registration: the registry, the printed note and an independent count agree',
  ]
  // the four batch-3 verification legs that read the REAL artifact: they must be in
  // SKIP_LOG the moment the artifact is gone (they were the ones that ran red before)
  const NEEDS_REAL_ARTIFACT = [
    'an entry deleted from the manifest is named (the tree carries it, the manifest does not)',
    'a bumped counts.files is named against both audit bases',
    'a deleted vendor link member is named, and the staging dir is rolled back',
    'a vendor link repointed outside the product root is named',
  ]
  const BOOT_LEG = 'the REAL dsh composer accepts the installed profile: four plugin rows + the evaluable lsp cwd'
  const src = readFileSync(fileURLToPath(import.meta.url), 'utf8')
  const bareIts = (src.match(/^\s*(?:it|test)(?:\.\w+)*\(/gm) ?? []).length
  expect(bareIts, 'no leg may open with it()/test()/it.each() — every leg goes through t7() and the registry').toBe(0)
  const calls = (src.match(/^[ \t]*t7\(/gm) ?? []).length
  expect(calls, 'the file must contain exactly one t7() call per registered leg').toBe(all.length)
  expect(all.length, 'the file registers a fixed number of legs').toBe(expectTotal)
  expect(SKIP_LOG.size, `legs that actually skipped (${[...SKIP_LOG.keys()]}) must equal the hand-written expectation for state «${state}»`).toBe(expectSkipped)
  for (const n of RUNS_ALWAYS) expect(SKIP_LOG.has(n), `leg «${n}» must never be skipped`).toBe(false)
  for (const n of NEEDS_REAL_ARTIFACT) {
    expect(LEG_NEEDS.get(n), `leg «${n}» must declare its inputs`).toEqual(['tarball', 'manifest'])
    if (state === 'no-artifact') expect([...(SKIP_LOG.get(n) ?? [])].sort(), `leg «${n}» must skip without the artifact`).toEqual(['manifest', 'tarball'])
  }
  // legs that spawn the installer with the AMBIENT PATH: they need the host dsh at the
  // pin, so on a host without one they must SKIP (never run red). The byte-level
  // package.json leg is the opposite: it only ever sees the per-leg stub.
  const NEEDS_HOST_DSH = [
    BOOT_LEG,
    'the REAL 1+1 declaration face migrates: its own rows go, its checkout faces re-point',
    'a hand-written block with the legacy 1+1 byte-shape is retired and the backup restores it (T7-SEM-1 裁定①)',
    'install-root refusals name their reason, and a missing mktemp is named (T7-8/T7-10)',
    'the installed MANAGED SECTION carries both native-team disable rows and the composer reports them disabled',
  ]
  for (const n of NEEDS_HOST_DSH) {
    expect(LEG_NEEDS.get(n)?.includes('dsh') ?? false, `leg «${n}» spawns the installer with the ambient PATH and must declare 'dsh'`).toBe(true)
    if (state === 'no-boot-dsh') expect([...(SKIP_LOG.get(n) ?? [])], `leg «${n}» must skip on a host without the pinned dsh`).toEqual(['dsh'])
  }
  expect(LEG_NEEDS.get('package.json is edited at the byte level: user formatting survives, only four values move')?.includes('dsh') ?? false,
    'that leg runs against the per-leg stub dsh and must not claim the host one').toBe(false)
  if (state === 'no-boot-dsh') expect([...(SKIP_LOG.get(BOOT_LEG) ?? [])], 'the boot leg skips on a missing/wrong dsh').toEqual(['dsh'])
  else if (state === 'full') expect(SKIP_LOG.has(BOOT_LEG), 'the boot leg must not skip when dsh is at the pin').toBe(false)
  // The registration line is printed ONCE by the registry itself (see the tail of this
  // file, at collection time). This leg never prints anything: it only asserts what was
  // captured — so deleting the print, or moving it behind a different prefix, goes red.
  const notes = CAPTURED_NOTES.filter((l) => l.startsWith('[p7t7][SKIP-REGISTERED]'))
  expect(notes.length, `the registry must print exactly one registration line (captured: ${JSON.stringify(CAPTURED_NOTES)})`).toBe(1)
  expect(notes[0]).toContain(`of ${expectTotal} legs`)
  if (expectSkipped === 0) {
    expect(notes[0]).toContain('0 of 48 legs skipped — artifact, manifest and an ambient dsh at 0.2.2-rc.2 are all present')
  } else {
    expect(notes[0]).toContain(`SKIPPED ${expectSkipped} of ${expectTotal} legs`)
    if (!NEED_READY.tarball && !NEED_READY.manifest) expect(notes[0]).toContain('neither')
    if (NEED_READY.tarball && !NEED_READY.manifest) expect(notes[0]).toContain('its .manifest.json is MISSING')
    if (!NEED_READY.dsh) expect(notes[0]).toContain('no ambient dsh at the pinned version 0.2.2-rc.2')
  }
})

// ── the registry's OWN registration print: once, at run start ───────────────────
// Collection-time code cannot print this: vitest only runs the describe callbacks
// AFTER this module body finishes (measured: a print here saw 13 of the 44 legs).
// A top-level beforeAll runs after collection and before the first leg, so every t7()
// has registered. The registry prints the line through console.warn; the capture below
// is what the `skip registration` leg asserts — that leg prints nothing of its own.
const CAPTURED_NOTES: string[] = []
beforeAll(() => {
  const all = [...LEG_NEEDS.entries()]
  const skipped = all.filter(([, needs]) => missing(needs).length > 0)
  const realWarn = console.warn
  console.warn = (...args: unknown[]) => { CAPTURED_NOTES.push(args.map(String).join(' ')); realWarn(...args as never[]) }
  try {
    if (skipped.length) console.warn(registrationNote(NEED_READY, skipped.length, all.length, skipped.map(([n]) => n)))
    else console.warn(`[p7t7][SKIP-REGISTERED] 0 of ${all.length} legs skipped — artifact, manifest and an ambient dsh at 0.2.2-rc.2 are all present`)
  } finally { console.warn = realWarn }
})
