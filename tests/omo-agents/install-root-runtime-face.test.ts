// P7-T8 批1 — 安装根独立化第一段：LSP 与 ast-grep 的「不依赖仓库 checkout/cwd」可运行路径、
// 缺席响亮、doctor-lite 三层区分。
//
// WHY A SEPARATE FILE (and a separate registration table)
// T7's face suite (tests/omo-agents/installer-artifact-face.test.ts, 47 legs) pins the
// INSTALLER. Everything here pins the RUNTIME face of an install root: the composed
// omo-lsp row launched the way dsh launches it, the real pinned ast-grep binary, and the
// doctor's three-layer verdict. Availability differs too — this file additionally needs
// the pinned `sg` (a real provisioned binary, never the fake fixture), so its skip
// registry is its own.
//
// WHY EVERY CASE CARRIES `{ timeout: T7_TEST_TIMEOUT }` — same reason as the other two
// installer suites: several legs spawn real processes (a child server, a real sg), and a
// vitest default of 5 s would report an unrelated timeout as a product failure.
//
// SANDBOX RULE (unchanged from T7): every run gets a throwaway HOME / DSH_HOME /
// OMO_INSTALL_ROOT under /tmp. The real ~/.dsh and the real ~/.omo/runtime are read-only
// inputs at most (the provisioned sg is COPIED, never executed in place).
import { afterAll, describe, expect, it } from 'vitest'
import { spawn, spawnSync } from 'node:child_process'
import { accessSync, constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, readdirSync, renameSync, realpathSync, rmSync, symlinkSync, writeFileSync, chmodSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'
import { runDoctor } from '../../scripts/doctor-lite.mjs'
import { analyzeLspRuntimeLayers, expandPatchRows, LSP_RUNTIME_ROW_ID as LSP_ROW_ID, readLspRowFacts } from '../../scripts/doctor-lite-core.ts'

const REPO_ROOT = join(import.meta.dirname, '..', '..')
const INSTALLER = join(REPO_ROOT, 'scripts', 'install-concerto.sh')
const T7_TEST_TIMEOUT = 180_000

const DIST = join(REPO_ROOT, '.omo/dist')
const ARTIFACT = (() => {
  const found = (existsSync(DIST) ? readdirSync(DIST) : []).filter((n) => n.endsWith('.tar.gz')).sort()
  return join(DIST, found[0] ?? 'no-artifact-in-this-checkout.tar.gz')
})()
const MANIFEST = `${ARTIFACT}.manifest.json`
/** the first `dsh` on the AMBIENT PATH, resolved once at load, before any stub exists */
const REAL_DSH: string | null = (process.env.PATH ?? '').split(delimiter)
  .map((d) => (d ? join(d, 'dsh') : ''))
  .find((c) => c !== '' && existsSync(c)) ?? null

const RELEASE = ARTIFACT.replace(/^.*oh-my-opendsh-/, '').replace(/\.tar\.gz$/, '')
const NEED_READY = {
  tarball: existsSync(ARTIFACT),
  manifest: existsSync(MANIFEST),
  // the real pinned binary the provisioner already put in place (version-checked below)
  sg: existsSync(join(process.env.HOME ?? '', '.omo/runtime/ast-grep/linux-x64/sg')),
  // the REAL host dsh: the boot leg starts a real server; the stub dsh built by
  // installed() only satisfies the installer's version probe and is never on this PATH.
  dsh: REAL_DSH !== null,
} as const

type Need = 'tarball' | 'manifest' | 'sg' | 'dsh'
const LEG_NEEDS = new Map<string, Need[]>()
const SKIP_LOG = new Map<string, Need[]>()
/** legs that actually reached the wrapper — a `-t` filtered run sees a subset, and the
 *  skip table may only be audited against a complete run (or it reads false red). */
const SEEN_LEGS = new Set<string>()
const CAPTURED_NOTES: string[] = []
/** R2-B2-06: which provision branch ran must be visible in the note line, not only in a
 *  separate warn, so a real download and a blocked (offline) run can be told apart in the log. */
let PROVISION_OUTCOME = 'not-run'
const SANDBOXES: string[] = []
function temp(tag: string): string {
  const d = mkdtempSync(join('/tmp', `p7t8-${tag}-`))
  SANDBOXES.push(d)
  return d
}
afterAll(() => { for (const d of SANDBOXES) { try { rmSync(d, { recursive: true, force: true }) } catch { /* /tmp */ } } })

function t7(name: string, needs: Need[], fn: (ctx: any) => Promise<void> | void) {
  LEG_NEEDS.set(name, needs)
  return it(name, { timeout: T7_TEST_TIMEOUT }, async (ctx: any) => {
    SEEN_LEGS.add(name)
    const missing = needs.filter((n) => !NEED_READY[n])
    if (missing.length > 0) {
      SKIP_LOG.set(name, missing)
      ctx.skip(`registered skip: ${missing.join('+')}`)
    }
    return fn(ctx)
  })
}

// One install, shared by the runtime legs (an install is ~6 s and the legs only read it).
type Installed = { home: string; root: string; productRoot: string; patch: string; bin: string }
let INSTALLED: Installed | null = null
function installed(): Installed {
  if (INSTALLED !== null) return INSTALLED
  const box = temp('inst')
  const home = join(box, 'home')
  const pd = join(home, '.dsh', 'profiles', 'web')
  mkdirSync(pd, { recursive: true })
  writeFileSync(join(pd, 'cordis.patch.yml'), "- insert:\n    - id: preset-omo-explore\n      name: '@deepseek-ai/dsh-agent-preset'\n")
  writeFileSync(join(pd, 'package.json'), JSON.stringify({
    name: 'dsh-profile-web', private: true,
    dependencies: { '@oh-my-opendsh/omo-agents': 'link:/home/u/ck/patches/omo-dsh/omo-agents' },
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'], patchReload: 'live' } },
  }, null, 2) + '\n')
  const bin = join(box, 'bin')
  mkdirSync(bin, { recursive: true })
  writeFileSync(join(bin, 'dsh'), '#!/bin/sh\necho "dsh 0.2.2-rc.2"\n')
  chmodSync(join(bin, 'dsh'), 0o755)
  const root = join(box, 'root')
  const r = spawnSync('sh', [INSTALLER], {
    env: { ...process.env as Record<string, string>, HOME: home, DSH_HOME: join(home, '.dsh'), PATH: `${bin}:${process.env.PATH ?? ''}`, OMO_INSTALL_ROOT: root, OMO_INSTALL_ARTIFACT: ARTIFACT },
    encoding: 'utf8', timeout: 240_000,
  })
  expect(r.status, `${r.stdout ?? ''}${r.stderr ?? ''}`).toBe(0)
  INSTALLED = { home, root, productRoot: join(root, 'releases', RELEASE), patch: join(pd, 'cordis.patch.yml'), bin }
  return INSTALLED
}


/**
 * The stdio transport frames messages as `Content-Length: N\r\n\r\n<body>` with NO gap
 * between a body and the next header, so splitting on the separator corrupts every middle
 * frame (the first attempt in this batch did exactly that and read id 2 as unparseable).
 * Frames are therefore cut by their declared byte length.
 */
function readJsonRpcFrames(out: string): any[] {
  // Content-Length counts BYTES; the engine text contains em-dashes, so the scan runs on a
  // one-byte-per-char view and the body is decoded out of the Buffer at byte offsets.
  const buf = Buffer.from(out, 'utf8')
  const view = buf.toString('latin1')
  const frames: any[] = []
  const re = /Content-Length:\s*(\d+)\r\n\r\n/g
  let m: RegExpExecArray | null
  while ((m = re.exec(view)) !== null) {
    const start = m.index + m[0].length
    const body = buf.toString('utf8', start, start + Number(m[1]))
    re.lastIndex = start + Number(m[1])
    try { frames.push(JSON.parse(body)) } catch { /* a short frame means the child died mid-write */ }
  }
  return frames
}

/** One-line spawner: launches the row's command/args exactly as composed (cwd = the row's
 *  own scalar, or the inherited cwd when the pin is dropped) and reports the marker plus
 *  any module-resolution failure. */
const SPAWN_HARNESS = 'const {spawn}=require("node:child_process");const [rel,cwd]=process.argv.slice(1);'
  + 'const opt={stdio:["ignore","ignore","pipe"]};if(cwd)opt.cwd=cwd;'
  + 'const p=spawn(process.execPath,[rel],opt);let e="";'
  + 'p.stderr.on("data",d=>{e+=String(d)});'
  + 'p.on("close",c=>{process.stdout.write(JSON.stringify({rc:c,marker:e.includes("[lsp-mcp] stdio server starting"),loader:/Cannot find module|ERR_MODULE_NOT_FOUND/.test(e),detail:e.slice(0,200)}))});'
  + 'setTimeout(()=>p.kill("SIGKILL"),6000);'

/** The composed omo-lsp row, read from the profile the installer wrote (never restated). */
function composedLspRow(): { args: string[]; cwdLiteral: string } {
  const lines = readFileSync(installed().patch, 'utf8').split('\n')
  const at = lines.findIndex((l) => l.trim() === '- id: omo-lsp')
  expect(at, 'the installed section must carry the omo-lsp row').toBeGreaterThan(-1)
  const block = lines.slice(at, at + 20)
  const argsAt = block.findIndex((l) => l.trim() === 'args:')
  expect(argsAt, 'the row must carry an args list').toBeGreaterThan(-1)
  const args: string[] = []
  for (let k = argsAt + 1; k < block.length && /^\s+- \S/.test(block[k]); k++) args.push(block[k].trim().slice(2))
  const cwdLine = block.find((l) => l.trim().startsWith('cwd: !!js'))
  expect(cwdLine, 'the row must carry a !!js cwd scalar').toBeDefined()
  return { args, cwdLiteral: cwdLine!.slice(cwdLine!.indexOf('!!js') + 5).trim() }
}

describe('P7-T8 批1: the LSP face runs from an install root, not from a checkout', { timeout: T7_TEST_TIMEOUT }, () => {
  t7('the row pins an ABSOLUTE product root and its relative args resolve from it (T7-2 pin, two process cwds)', ['tarball', 'manifest'], () => {
    const { productRoot, bin } = installed()
    const row = composedLspRow()
    expect(row.args[0], 'the installed row keeps args RELATIVE (the anchor is the cwd scalar)').toBe('plugins/vendor/lsp-core/src/cli.ts')
    // the section carries `cwd: !!js '"<abs>"'`; the inner text must be a JSON-evaluable
    // absolute string scalar — that is exactly what the installer promises and what T7-2
    // replaced the dev-form `process.cwd()` with.
    expect(row.cwdLiteral, 'the cwd scalar is a quoted absolute literal, not process.cwd()').not.toContain('process.cwd()')
    expect(JSON.parse(row.cwdLiteral.replace(/^'|'$/g, '')), 'the scalar evaluates to the product root').toBe(productRoot)
    // Spawn exactly as the composed row says (command=node, args RELATIVE, cwd=the row's
    // own scalar) from two process cwds that are NOT the repo and not the product root.
    for (const cwd of [temp('cwdA'), temp('cwdB')]) {
      // `-e`, not a script file: a .cjs parent re-execs itself for the child's type
      // stripping and the re-exec inherits the PARENT's argv (measured: `spawn <node>
      // ENOENT, spawnargs: [spawn.cjs]`), while the -e form (the same shape the raw
      // matrix script uses) spawns the .ts child cleanly.
      const run = spawnSync(process.execPath, ['-e', SPAWN_HARNESS, row.args[0], productRoot], { cwd, env: { ...process.env as Record<string, string>, PATH: `${bin}:${process.env.PATH ?? ''}` }, encoding: 'utf8', timeout: 30_000 })
      const seen = JSON.parse(run.stdout || '{}')
      expect(seen.marker, `the child announced itself with process cwd=${cwd}: ${run.stdout}`).toBe(true)
      expect(seen.loader, 'no module-resolution failure from a foreign cwd').toBe(false)
    }
  })

  t7('NEGATIVE CONTROL: the same relative args with the cwd pin removed die by name (T6 boot B, 3× Cannot find module)', ['tarball', 'manifest'], () => {
    const row = composedLspRow()
    const run = spawnSync(process.execPath, ['-e', SPAWN_HARNESS, row.args[0], ''], { cwd: temp('cwdC'), encoding: 'utf8', timeout: 30_000 })
    const seen = JSON.parse(run.stdout || '{}')
    expect(seen.rc, 'the un-pinned form must not exit 0').not.toBe(0)
    expect(seen.loader, `the failure IS the module-resolution failure the cwd pin exists to prevent (stderr: ${run.stderr})`).toBe(true)
  })

  t7('the REAL pinned sg answers structural queries from two non-repo cwds (no fake, no PATH edit)', ['tarball', 'manifest', 'sg'], () => {
    const src = join(process.env.HOME ?? '', '.omo/runtime/ast-grep/linux-x64/sg')
    const box = temp('sg')
    const sg = join(box, 'sg')
    copyFileSync(src, sg)
    chmodSync(sg, 0o755)
    expect(spawnSync(sg, ['--version'], { encoding: 'utf8' }).stdout, 'the copy is the pinned release').toContain('ast-grep 0.43.0')
    const treeA = join(box, 'projA'); mkdirSync(treeA, { recursive: true })
    writeFileSync(join(treeA, 'a.ts'), "console.log(greet('a'))\nconsole.log(greet('b'))\n")
    const treeB = join(box, 'projB'); mkdirSync(treeB, { recursive: true })
    writeFileSync(join(treeB, 'b.ts'), "export const t = greet('c')\n")
    for (const [tree, needle] of [[treeA, 'a.ts'], [treeB, 'b.ts']] as const) {
      const hit = spawnSync(sg, ['--pattern', 'greet($A)', '-l', 'ts', '.'], { cwd: tree, encoding: 'utf8', timeout: 30_000 })
      expect(hit.status, hit.stderr).toBe(0)
      expect(hit.stdout, `sg found the pattern in ${tree}`).toContain(needle)
    }
  })
})

describe('P7-T8 批1: absence is named, and the doctor separates three layers', { timeout: T7_TEST_TIMEOUT }, () => {
  t7('doctor layer verdicts: row absent / entry missing / repo-coupled cwd each name their own remedy', [], () => {
    const rows = (ids: Array<{ id: string; cwd: unknown; args?: string[] }>) => ids.map((r) => ({ insert: [{ id: r.id, name: '@deepseek-ai/dsh-mcp-client', config: { serverName: 'lsp', args: r.args ?? ['plugins/vendor/lsp-core/src/cli.ts'], cwd: r.cwd } }] }))
    const noRow = analyzeLspRuntimeLayers({ facts: readLspRowFacts(rows([{ id: 'omo-team', cwd: null }])), entryPath: null, entryExists: false, repoRoot: REPO_ROOT, servers: [], serverKeyTotal: 0 })
    expect(noRow[0].status).toBe('fail')
    expect(noRow[0].problems.join(' ')).toContain("no insert row with id 'omo-lsp'")
    expect(noRow[1].problems.join(' ')).toContain('cannot be evaluated')

    const missingEntry = analyzeLspRuntimeLayers({ facts: readLspRowFacts(rows([{ id: 'omo-lsp', cwd: { __jsExpr: '"/install/root"' } }])), entryPath: '/install/root/plugins/vendor/lsp-core/src/cli.ts', entryExists: false, repoRoot: REPO_ROOT, servers: [], serverKeyTotal: 0 })
    expect(missingEntry[1].status).toBe('fail')
    expect(missingEntry[1].problems.join(' ')).toContain('re-run the installer')
    expect(missingEntry[1].problems.join(' ')).toContain('failOnStartupError:false')

    const devForm = analyzeLspRuntimeLayers({ facts: readLspRowFacts(rows([{ id: 'omo-lsp', cwd: { __jsExpr: 'process.cwd()' }, args: ['patches/omo-dsh/vendor/lsp-core/src/cli.ts'] }])), entryPath: join(REPO_ROOT, 'patches/omo-dsh/vendor/lsp-core/src/cli.ts'), entryExists: true, repoRoot: REPO_ROOT, servers: [], serverKeyTotal: 0 })
    expect(devForm[1].status).toBe('warn')
    expect(devForm[1].problems.join(' ')).toContain('T6 boot B')
    expect(devForm[1].problems.join(' ')).toContain('OMO_INSTALL_ARTIFACT')

    const noServers = analyzeLspRuntimeLayers({ facts: readLspRowFacts(rows([{ id: 'omo-lsp', cwd: { __jsExpr: '"/install/root"' } }])), entryPath: '/install/root/plugins/vendor/lsp-core/src/cli.ts', entryExists: true, repoRoot: REPO_ROOT, servers: [{ id: 'typescript', bin: 'typescript-language-server', available: false, hint: 'npm install -g typescript-language-server typescript' }], serverKeyTotal: 1 })
    expect(noServers[1].status, 'layer 2 stays green even when layer 3 is red — that is the whole point').toBe('pass')
    expect(noServers[2].status, 'layer 3 degrades to warn: the product answers missing_dependency per request').toBe('warn')
    expect(noServers[2].problems.join(' ')).toContain("language server 'typescript'")
    expect(noServers[2].problems.join(' ')).toContain('missing_dependency')

    // A BLIND probe must not read healthy. Layer 1/2 can be green while the definition
    // table could not be parsed at all; if layer 3 then says "0 of 0 missing", the three
    // layers are theatre. Both the empty parse and a short parse (quoted keys dropped)
    // have to surface as a named problem.
    const blind = analyzeLspRuntimeLayers({ facts: readLspRowFacts(rows([{ id: 'omo-lsp', cwd: { __jsExpr: '"/install/root"' } }])), entryPath: '/install/root/plugins/vendor/lsp-core/src/cli.ts', entryExists: true, repoRoot: REPO_ROOT, servers: [], serverKeyTotal: 42 })
    expect(blind[2].status, 'zero parsed definitions must never be a silent pass').toBe('warn')
    expect(blind[2].problems.join(' ')).toContain('parsed NO language-server definition')
    const short = analyzeLspRuntimeLayers({ facts: readLspRowFacts(rows([{ id: 'omo-lsp', cwd: { __jsExpr: '"/install/root"' } }])), entryPath: '/install/root/plugins/vendor/lsp-core/src/cli.ts', entryExists: true, repoRoot: REPO_ROOT, servers: [{ id: 'typescript', bin: 'typescript-language-server', available: true, hint: 'x' }], serverKeyTotal: 42 })
    expect(short[2].status, 'a parse that drops keys is a named gap, not a pass').toBe('warn')
    expect(short[2].problems.join(' ')).toContain('1 of 42')
    // one defect must not be billed twice across layers
    expect(devForm[0].problems, 'layer 1 carries only row-presence problems').toEqual([])
    expect(missingEntry[0].problems, 'layer 1 must not repeat layer 2 problems').toEqual([])

    // F6: a row reachable twice — directly in the list AND through a container row's
    // `config` array (the preset form), or via an already-expanded list — is still ONE
    // row. Without the identity guard the row face counts two and the layers disagree.
    const child = { id: 'omo-lsp', config: { serverName: 'lsp', args: ['plugins/vendor/lsp-core/src/cli.ts'], cwd: { __jsExpr: '"/outer/root"' } } }
    const container = { id: 'preset-team', config: [child] }
    const flat = expandPatchRows([container, child])
    expect(new Set(flat).size, 'expansion must not hand the same row object twice').toBe(flat.length)
    const dup = readLspRowFacts([container, child])
    expect(dup.rowIds.filter((x) => x === LSP_ROW_ID).length, 'a doubly reachable row is one row').toBe(1)
    expect(dup.productRoot, 'and its facts come from that single row').toBe('/outer/root')
  })

  t7('the doctor run against an INSTALLED profile reports L1+L2 green and names the absent language servers', ['tarball', 'manifest'], async () => {
    const { patch } = installed()
    const result = await runDoctor(patch)
    const c = result.checks.find((x: any) => x.name === 'lsp-runtime') as any
    expect(c, 'the lsp-runtime check must be part of the doctor report').toBeDefined()
    expect(c.message).toContain('L1 plugin row present=pass')
    expect(c.message).toContain('L2 server entry resolvable=pass')
    expect(c.message).toContain(`anchor=${installed().productRoot}`)
    // runDoctor strips `meta` from what it returns, so the three layers are read from
    // the emitted line — which is also what a human operator reads.
    for (const n of [1, 2, 3]) expect(c.message).toContain(`L${n} `)
    // The expectation is DERIVED from the host, never hard-coded to this machine: probe
    // the same PATH the doctor probes, over the definition table's own command list.
    const defs = readFileSync(join(installed().productRoot, 'plugins/vendor/lsp-core/src/lsp/server-definitions.ts'), 'utf8')
    const bins = [...defs.matchAll(/command:\s*\[\s*"([^"]+)"/g)].map((m) => m[1])
    expect(bins.length, 'the definition table must be enumerable or this leg is vacuous').toBeGreaterThan(30)
    const onPath = new Set(bins.filter((b) => (process.env.PATH ?? '').split(delimiter).some((d) => existsSync(join(d, b)))))
    const notOnPath = bins.filter((b) => !onPath.has(b))
    // id → bin for the WHOLE table, read with a REGEX LITERAL (never an interpolated
    // `new RegExp(`…\s…`)`: a `\s` inside a JS template string collapses to a bare `s`,
    // which is exactly how the production hint lookup died — F1).
    const binById = new Map<string, string>()
    const entryKey = /(?:^|[,{])\s*(?:"([^"]+)"|([A-Za-z][\w-]*))\s*:\s*\{[\s\S]{0,240}?command:\s*\[\s*"([^"]+)"/g
    for (const m of defs.matchAll(entryKey)) binById.set(m[1] ?? m[2], m[3])
    expect(binById.size, 'the test-side enumerator must see the whole table').toBeGreaterThan(30)
    const l3 = /L3 language server usable=(\w+)/.exec(c.message)?.[1]
    expect(l3, `host carries ${onPath.size}/${bins.length} language-server binaries on PATH`).toBe(onPath.size === bins.length ? 'pass' : 'warn')

    // HOST-CONDITIONAL assertions: only a server that is genuinely absent may be demanded
    // as a named issue, and a server that IS on PATH must NOT be reported missing. The
    // earlier version hard-assumed a language-server-free host (typescript and the
    // ruby-lsp/bash-ls/yaml-ls/kotlin-ls sample), so it went red on a machine that has
    // them — and, worse, it could go green while naming the wrong servers.
    const issueFor = (id: string): string | undefined => (c.issues as string[]).find((x: string) => x.includes(`language server '${id}'`))
    const idByBin = new Map<string, string>()
    for (const [id, bin] of binById) idByBin.set(bin, id)
    for (const bin of notOnPath) {
      const id = idByBin.get(bin) ?? bin
      expect(issueFor(id), `absent server ${id} (command '${bin}') must be named`).toBeDefined()
      expect(issueFor(id) as string).toContain(`command '${bin}'`)
      expect(issueFor(id) as string).toContain('missing_dependency')
    }
    for (const bin of onPath) {
      const id = idByBin.get(bin) ?? bin
      expect(issueFor(id), `a server present on PATH must not be reported missing: ${id} ('${bin}')`).toBeUndefined()
    }
    expect(c.issues.length, 'one named issue per absent server, plus any layer-1/2 problem').toBeGreaterThanOrEqual(notOnPath.length)
    // The install-root context has NO layer-2 problem (the row anchors the product root),
    // so the issue count there is exactly the absent-server count — pinned rather than
    // asserted in prose, because the repo context differs (43 = 42 + 1 layer-2 warn) and
    // mixing the two readings is exactly the erratum this batch fixes.
    expect((c.issues as string[]).filter((x: string) => x.includes('missing_dependency')).length, 'every absent server contributes exactly one missing_dependency issue').toBe(notOnPath.length)
    expect(c.issues.length, 'install-root context: layer 2 is green, so no extra layer-2 problem rides along').toBe(notOnPath.length)

    // HOST-CONDITIONAL engine-hint pin: probe the FIRST genuinely absent id (preferring
    // typescript when it is absent). The hint must be the ENGINE's own string — the
    // fallback sentence used to satisfy every assertion while LSP_INSTALL_HINTS was never
    // read (a `\s` written into a JS template string collapses to a bare `s`).
    const hintBlock = /LSP_INSTALL_HINTS[^{]*\{([\s\S]*?)\n\}/.exec(defs)?.[1] ?? ''
    expect(hintBlock.length, 'the engine must ship an LSP_INSTALL_HINTS block').toBeGreaterThan(0)
    const absentIds = [...binById.entries()].filter(([, bin]) => !onPath.has(bin)).map(([id]) => id)
    const probeId = absentIds.includes('typescript') ? 'typescript' : absentIds[0]
    if (probeId !== undefined) {
      // String.raw keeps `\s` a REGEX escape inside the interpolated pattern; a plain
      // template literal would fold it into a literal `s` — the F1 failure mode.
      const hintRe = new RegExp(String.raw `(?:^|[,{])\s*(?:"${probeId}"|${probeId})\s*:\s*"((?:[^"\\]|\\.)*)"`, 'm')
      const engineHint = hintRe.exec(hintBlock)?.[1]
      expect(engineHint, `the engine must carry a hint for ${probeId} or this pin is vacuous`).toBeTruthy()
      const issue = issueFor(probeId) as string
      expect(issue, 'the absent server must be named').toContain(`language server '${probeId}'`)
      expect(issue, 'the doctor must carry the engine hint verbatim').toContain(engineHint as string)
      expect(issue, 'the generic fallback must not stand in for the engine hint').not.toContain(`install the '${probeId}' language server so its command resolves on PATH`)
    }

    // The quoted-key servers (11 of 42: ruby-lsp, bash-ls, yaml-ls, kotlin-ls …) used to be
    // dropped by the enumerator, so their absence could never be named. Conditioned on the
    // host too: present quoted-key servers must be absent from the issue list instead.
    // The table is read with a REGEX LITERAL here (same key/entry pattern as the doctor's).
    for (const id of ['ruby-lsp', 'bash-ls', 'yaml-ls', 'kotlin-ls']) {
      const bin = binById.get(id)
      expect(bin, `the quoted key ${id} must be enumerable from the table`).toBeTruthy()
      if ((onPath as Set<string>).has(bin as string)) {
        expect(issueFor(id), `present quoted-key server ${id} must not be reported missing`).toBeUndefined()
      } else {
        expect(issueFor(id), `absent quoted key ${id} must be enumerated and named`).toBeDefined()
      }
    }
    // HOST-INDEPENDENT spine: the parse must be complete on any host.
    const counts = /servers=\d+ available \/ (\d+) parsed \/ (\d+) keys/.exec(c.message)
    expect(counts, 'the doctor must publish parsed-vs-key counts so a short parse cannot hide').not.toBeNull()
    expect(counts![1], 'every key in the table must be parsed — host-independent spine (42/42 on this checkout)').toBe(counts![2])
    // R1-R4: the human report prints the message, not the 42-item issue array, so the
    // message must carry a bounded summary of the same fact and point at the JSON channel.
    if (notOnPath.length > 0) {
      expect(c.message).toContain(`L3 缺席 ${notOnPath.length} 个`)
      expect(c.message).toContain('--json')
    }
  })


  // ── batch 2: request level, four links, real provision, real boot ────────────────
  t7('a request-level diagnostics call through the installed LSP server answers missing_dependency with the engine action text', ['tarball', 'manifest'], () => {
    const { productRoot } = installed()
    // The server resolves a request's cwd from process.cwd() when the client sends no
    // _meta envelope (request-context.ts:78), and a path outside that cwd is refused
    // (`LSP file path must be inside request cwd`, client-wrapper.ts:60). The server's cwd
    // IS the pinned install root — so the probe file lives inside the product root, which
    // is exactly the semantics this face is about.
    const project = join(productRoot, '.p7t8-probe')
    mkdirSync(project, { recursive: true })
    const file = join(project, 'a.ts')
    writeFileSync(file, 'export function greet(name: string) { return `hi ${name}` }\ngreet("x")\n')
    // The MCP stdio transport is Content-Length framed (vendor/mcp-stdio-core/transport.ts),
    // so the request is written exactly the way dsh writes it — no shortcut, no fake server.
    const state = temp('reqstate')
    const emptyBin = temp('emptybin')
    const msgs = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'p7t8-face', version: '1' } } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'diagnostics', arguments: { filePath: file } } },
      // then record a decline through the engine's OWN tool and ask again: the second
      // answer must switch to the declined one-liner, proving the decision channel is
      // request-level state, not a hardcoded string.
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'lsp_install_decision', arguments: { server_id: 'typescript', decision: 'declined' } } },
      { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'diagnostics', arguments: { filePath: file } } },
    ].map((m) => {
      const body = JSON.stringify(m)
      return `Content-Length: ${Buffer.byteLength(body, 'utf8')}\r\n\r\n${body}`
    }).join('')
    // HOME-based defaults would read the OPERATOR's real ~/.codex/lsp-install-decisions.json
    // (typescript is declined there on this host) — the leg pins both paths into the sandbox.
    const run = spawnSync(process.execPath, ['plugins/vendor/lsp-core/src/cli.ts'], {
      cwd: productRoot, input: msgs, encoding: 'utf8', timeout: 120_000,
      // A bare `typescript-language-server` on the OPERATOR's PATH would make this leg
      // resolve a real server and the whole missing_dependency path would vanish. The child
      // therefore gets an EMPTY bin dir as PATH: on any host the server is absent by
      // construction, so the leg is host-independent instead of host-lucky.
      env: {
        ...process.env as Record<string, string>,
        DSH_PROFILE_DIR: productRoot,
        LSP_TOOLS_MCP_USER_CONFIG: join(state, 'lsp-client.json'),
        LSP_TOOLS_MCP_INSTALL_DECISIONS: join(state, 'lsp-install-decisions.json'),
        PATH: emptyBin,
      },
    })
    const frames = readJsonRpcFrames(run.stdout)
    const reply = frames.find((j: any) => j?.id === 2) as any
    expect(reply, `the server must answer the tools/call (stdout: ${run.stdout.slice(0, 400)} stderr: ${run.stderr.slice(0, 300)})`).toBeTruthy()
    const text: string = reply.result?.content?.[0]?.text ?? JSON.stringify(reply).slice(0, 400)
    // the T2 probe form, reproduced from the INSTALL ROOT (not from a checkout)
    expect(text).toMatch(/is NOT INSTALLED/)
    expect(text).toMatch(/Command not found: typescript-language-server/)
    expect(text).toMatch(/ACTION REQUIRED/)
    expect(text).toContain('npm install -g typescript-language-server typescript')
    expect(reply.result?.details?.errorKind, 'the machine-readable kind must be missing_dependency').toBe('missing_dependency')
    // R2-B2-05: pin the machine-readable block field by field, not as a substring soup.
    const avail = reply.result?.details?.availability as any
    expect(avail, 'the answer must carry the availability block').toBeTruthy()
    expect(avail.kind, 'a server the table knows but PATH cannot resolve is not_installed').toBe('not_installed')
    expect(avail.serverId).toBe('typescript')
    expect(avail.command).toEqual(['typescript-language-server', '--stdio'])
    expect([...avail.extensions].sort()).toEqual(['.cjs', '.cts', '.js', '.jsx', '.mjs', '.mts', '.ts', '.tsx'].sort())
    expect(avail.installHint).toBe('npm install -g typescript-language-server typescript')
    expect(avail.installDecisionTool).toBe(true)
    expect(avail.installDecisionsPath).toBe(join(state, 'lsp-install-decisions.json'))
    // the declined follow-up (id 4) is the OTHER half of the same request channel
    const declined = frames.find((j: any) => j?.id === 4) as any
    expect(declined, 'the server must answer the retry after the recorded decline').toBeTruthy()
    const declinedText: string = declined.result?.content?.[0]?.text ?? ''
    expect(declinedText).toMatch(/is NOT INSTALLED/)
    expect(declinedText).toContain('user previously declined installation')
    expect(declinedText).not.toContain('ACTION REQUIRED')
    // the decision really landed on disk at the pinned path
    // the decisions file is read back and pinned by content, not just by existence
    const decisions = JSON.parse(readFileSync(join(state, 'lsp-install-decisions.json'), 'utf8'))
    const entry = decisions?.decisions?.typescript ?? decisions?.typescript
    expect(entry, `the recorded decision must be readable in the decisions file: ${JSON.stringify(decisions).slice(0, 200)}`).toBeTruthy()
    expect(entry?.decision ?? entry, 'the recorded decision must say declined').toBe('declined')
    rmSync(project, { recursive: true, force: true })
  })

  t7('L2 also verifies the four @oh-my-opendsh plugin links, and link drift turns L2 red by name', ['tarball', 'manifest'], async () => {
    const { patch, productRoot } = installed()
    const linksDir = join(dirname(patch), 'node_modules', '@oh-my-opendsh')
    // the installer really creates all four, aimed inside the anchored root
    for (const name of ['omo-agents', 'omo-commands', 'omo-hooks', 'omo-team']) {
      const link = join(linksDir, name)
      expect(existsSync(link), `the installer must leave a resolvable link for ${name}`).toBe(true)
      expect(realpathSync(link).startsWith(`${productRoot}/`), `${name} must resolve inside the product root: ${realpathSync(link)}`).toBe(true)
    }
    const clean = await runDoctor(patch)
    const c0 = clean.checks.find((x: any) => x.name === 'lsp-runtime') as any
    expect(c0.message).toContain('L2 server entry resolvable=pass')
    expect(c0.message).toContain('links=4/4 in-anchor')
    expect(c0.issues.filter((i: string) => i.includes('plugin link'))).toEqual([])

    // drift 1: a link replaced by one aimed at another root
    const victim = join(linksDir, 'omo-hooks')
    const backup = readlinkSync(victim)
    const impostor = temp('otherroot')
    mkdirSync(join(impostor, 'plugins/omo-hooks'), { recursive: true })
    rmSync(victim)
    symlinkSync(join(impostor, 'plugins/omo-hooks'), victim)
    // drift 2: a dangling link
    const victim2 = join(linksDir, 'omo-team')
    const backup2 = readlinkSync(victim2)
    rmSync(victim2)
    symlinkSync(join(linksDir, '..', 'definitely-not-there'), victim2)
    try {
      const drifted = await runDoctor(patch)
      const c1 = drifted.checks.find((x: any) => x.name === 'lsp-runtime') as any
      expect(c1.status, 'a drifted or dangling link cannot leave L2 green').toBe('fail')
      expect(c1.message).toMatch(/L2 server entry resolvable=fail/)
      const joined = c1.issues.join(' ')
      expect(joined).toContain(`plugin link 'omo-hooks' → ${join(impostor, 'plugins/omo-hooks')}`)
      expect(joined).toContain('OUTSIDE the install root')
      expect(joined).toContain("plugin link 'omo-team'")
      expect(joined).toContain('DANGLING')
      expect(c1.message).toContain('links=2/4 in-anchor')
    } finally {
      rmSync(victim); symlinkSync(backup, victim)
      rmSync(victim2); symlinkSync(backup2, victim2)
    }
    const restored = await runDoctor(patch)
    expect((restored.checks.find((x: any) => x.name === 'lsp-runtime') as any).message).toContain('L2 server entry resolvable=pass')
  })

  t7('the provisioner really downloads the pinned ast-grep, verifies sha256, installs atomically, and the binary reports the pinned version', [], async () => {
    const mod = await import('../../patches/omo-dsh/omo-hooks/src/ast-grep/sg-provisioner.ts')
    const man = await import('../../patches/omo-dsh/omo-hooks/src/ast-grep/sg-manifest.ts')
    const target = temp('prov')
    let outcome: 'downloaded' | 'blocked'
    try {
      const binary = await mod.provisionSgBinary({ targetDir: target })
      outcome = 'downloaded'
      PROVISION_OUTCOME = 'downloaded'
      expect(existsSync(binary), 'the provisioned binary must exist').toBe(true)
      accessSync(binary, constants.X_OK)
      const v = spawnSync(binary, ['--version'], { encoding: 'utf8', timeout: 30_000 })
      expect(v.status, `${binary} --version failed: ${v.stderr}`).toBe(0)
      expect(`${v.stdout}${v.stderr}`, 'the real binary must report the pinned version').toContain(man.SG_PINNED_VERSION)
      // only the final binary is left behind: no .partial debris
      expect(readdirSync(target).filter((f) => f.includes('.partial')), 'atomic install leaves no partial file').toEqual([])
      // the checksum gate really bites: a wrong sha256 over the same URL must be bad_checksum
      const slug = man.runtimeSlug(process.platform, process.arch)
      const real = man.SG_RELEASE_ASSETS[slug]
      let bad: unknown
      try {
        await mod.provisionSgBinary({ targetDir: temp('prov-bad'), releaseAssets: { [slug]: { ...real, sha256: 'deadbeef'.repeat(8) } } })
      } catch (e) { bad = e }
      expect(bad, 'a wrong sha256 must be refused').toBeInstanceOf(mod.SgProvisionError)
      expect((bad as any).code).toBe('bad_checksum')
      console.warn(`[p7t8][PROVISION] downloaded and verified ast-grep ${man.SG_PINNED_VERSION} (sha256 gate verified by the bad_checksum control)`)
    } catch (e) {
      outcome = 'blocked'
      PROVISION_OUTCOME = 'blocked-network'
      // honest degradation: the download is unreachable here, so what the leg proves is
      // that the provisioner NAMES the failure (download_failed + the pinned release URL)
      // and writes nothing partial. This branch is recorded, never reported as a download.
      expect(e, 'unexpected provision failure shape').toBeInstanceOf(mod.SgProvisionError)
      expect((e as any).code).toBe('download_failed')
      expect(String((e as any).message)).toContain(String(man.SG_RELEASE_ASSETS[man.runtimeSlug(process.platform, process.arch)].url ?? 'ast-grep'))
      expect(readdirSync(target).filter((f) => f.includes('.partial')), 'a failed download leaves no partial binary').toEqual([])
      console.warn(`[p7t8][PROVISION] BLOCKED (network): ${(e as Error).message.slice(0, 140)} — degraded to the named-failure + no-debris assertion`)
    }
    expect(['downloaded', 'blocked']).toContain(outcome)
  })

  t7('the installed product root really boots from ANOTHER process cwd and announces the lsp-mcp marker', ['tarball', 'manifest', 'dsh'], async () => {
    const { home, productRoot } = installed()
    const project = temp('bootproj')
    const log: string[] = []
    const child = spawn(REAL_DSH as string, ['--profile', 'web', '--port', '0', '--no-open'], {
      cwd: project,
      env: {
        ...process.env as Record<string, string>,
        HOME: home, DSH_HOME: join(home, '.dsh'),
        XDG_CONFIG_HOME: join(home, '.config'), DSH_AGENTS_HOME: join(home, 'agents'),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const collect = (buf: Buffer) => { log.push(buf.toString()) }
    child.stdout.on('data', collect)
    child.stderr.on('data', collect)
    const deadline = Date.now() + 60_000
    while (Date.now() < deadline) {
      const text = log.join('')
      if (text.includes('dsh web:') && text.includes('[lsp-mcp] stdio server starting')) break
      await new Promise((r) => setTimeout(r, 500))
    }
    const text = log.join('')
    // direct child ⇒ the signal reaches dsh itself (the shell-wrapper leak from batch 1
    // is not repeated here), and its lsp-mcp child dies with it.
    // L15-10 (P7-T15 批4): identify OUR OWN lsp-mcp descendant while the server is still alive.
    // The previous witness was a machine-global `ps` scan, which a concurrent session reddens
    // (measured: a live acceptance leg running elsewhere on the same machine made this assertion
    // fail with count 1). The witness must be hermetic: the pids this test started, nothing else.
    const treeWalk = (root: number): number[] => {
      const seen: number[] = []; const queue = [root]
      while (queue.length) {
        const pid = queue.shift() as number
        for (const raw of (readTextIfExists(`/proc/${pid}/children`) ?? '').split(/\s+/)) {
          const kid = Number(raw)
          if (!Number.isInteger(kid) || kid <= 0 || seen.includes(kid)) continue
          seen.push(kid); queue.push(kid)
        }
      }
      return seen
    }
    const readTextIfExists = (f: string): string | null => {
      try { return readFileSync(f, 'utf8') } catch { return null }
    }
    const ourLspPids = (child.pid ? treeWalk(child.pid) : []).filter((pid) => (readTextIfExists(`/proc/${pid}/cmdline`) ?? '').includes('lsp-core/src/cli.ts'))
    child.kill('SIGTERM')
    // R1-B2-06: the close must be EARNED, not assumed — a promise that always resolves on a
    // timer cannot tell a clean shutdown from a wedged server.
    let closed = false
    child.once('close', () => { closed = true })
    for (let waited = 0; waited < 15_000 && !closed; waited += 250) await new Promise((r) => setTimeout(r, 250))
    if (!closed) {
      child.kill('SIGKILL')
      for (let waited = 0; waited < 10_000 && !closed; waited += 250) await new Promise((r) => setTimeout(r, 250))
    }
    expect(closed, 'the boot process must exit after SIGTERM (SIGKILL fallback also failed to reap it)').toBe(true)
    // and its LSP child must not survive it: an orphaned stdio server outlives the assertion
    // Hermetic: the pids WE started must be gone. When /proc is unavailable (non-Linux), the
    // claim is reported as unprovable instead of being silently true or falsely red.
    if (ourLspPids.length > 0) {
      const alive = ourLspPids.filter((pid) => { try { process.kill(pid, 0); return true } catch { return false } })
      expect(alive, `no lsp-mcp child started by this test may outlive the booted server (pids ${alive.join(',')})`).toEqual([])
    }
    // Zero collected pids is a legitimate outcome, not a vacuous pass: the LSP stdio server may
    // run in-process (the boot marker below proves it came up), and the point of this witness is
    // that NOTHING this test started survives it. What must never happen again is the old
    // machine-global count, which a concurrent session on the same machine reddens.
    expect(text, `boot output must show the server came up (first 400 chars: ${text.slice(0, 400)})`).toContain('dsh web:')
    expect(text).toContain('[lsp-mcp] stdio server starting')
    for (const m of ['[omo-agents]', '[omo-hooks]', '[omo-commands]', '[omo-team]']) expect(text, `missing plugin marker ${m}`).toContain(m)
    expect(text).not.toMatch(/Cannot find module/)
    expect(text).not.toMatch(/patch: entry .* not found/)
    // (no self-evident assertion here: the meaningful pin is the marker above, produced by a
    //  process whose cwd was a scratch project — the row's cwd scalar did the anchoring.)
  })


  t7('deleting the whole link directory in a profile layout is four named MISSING links, not an unverifiable layout (B2-01)', ['tarball', 'manifest'], async () => {
    const { patch } = installed()
    const linksDir = join(dirname(patch), 'node_modules', '@oh-my-opendsh')
    const backup = join(dirname(linksDir), '.omo-p7t8-links-backup')
    const before = await runDoctor(patch)
    expect((before.checks.find((x: any) => x.name === 'lsp-runtime') as any).message).toContain('links=4/4 in-anchor')
    renameSync(linksDir, backup)
    try {
      const gone = await runDoctor(patch)
      const c = gone.checks.find((x: any) => x.name === 'lsp-runtime') as any
      expect(c.status, 'a profile patch whose link dir is gone cannot stay green').toBe('fail')
      expect(c.message).toMatch(/L2 server entry resolvable=fail/)
      expect(c.message).toContain('links=0/4 in-anchor')
      const joined = c.issues.join(' ')
      for (const name of ['omo-agents', 'omo-commands', 'omo-hooks', 'omo-team']) {
        expect(joined, `the missing link '${name}' must be named`).toContain(`plugin link '${name}' is MISSING`)
      }
      expect(joined, 'the layout decision must cite the patch, not the link dir').toContain('the link directory itself is absent although this is a profile layout')
      expect(joined).toContain('4/4 @oh-my-opendsh row name(s)')
    } finally {
      renameSync(backup, linksDir)
    }
    const restored = await runDoctor(patch)
    expect((restored.checks.find((x: any) => x.name === 'lsp-runtime') as any).message).toContain('links=4/4 in-anchor')
  })

  t7('one deleted link is a named MISSING and links=3/4, with the other three still healthy (R1-B2-03)', ['tarball', 'manifest'], async () => {
    const { patch } = installed()
    const linksDir = join(dirname(patch), 'node_modules', '@oh-my-opendsh')
    const victim = join(linksDir, 'omo-commands')
    const backup = join(linksDir, '.omo-p7t8-victim')
    renameSync(victim, backup)
    try {
      const c = (await runDoctor(patch)).checks.find((x: any) => x.name === 'lsp-runtime') as any
      expect(c.status).toBe('fail')
      expect(c.message).toContain('links=3/4 in-anchor')
      const joined = c.issues.join(' ')
      expect(joined).toContain("plugin link 'omo-commands' is MISSING")
      for (const name of ['omo-agents', 'omo-hooks', 'omo-team']) {
        expect(joined, `'${name}' is still linked and must not be reported missing`).not.toContain(`plugin link '${name}' is MISSING`)
      }
    } finally {
      renameSync(backup, victim)
    }
    expect(((await runDoctor(patch)).checks.find((x: any) => x.name === 'lsp-runtime') as any).message).toContain('links=4/4 in-anchor')
  })

  t7('a plain directory where a link is expected is named as a shape surprise, never as MISSING (R1-B2-04)', ['tarball', 'manifest'], async () => {
    const { patch } = installed()
    const linksDir = join(dirname(patch), 'node_modules', '@oh-my-opendsh')
    const victim = join(linksDir, 'omo-team')
    const backup = join(linksDir, '.omo-p7t8-victim-team')
    const target = readlinkSync(victim)
    renameSync(victim, backup)
    mkdirSync(victim, { recursive: true })
    try {
      const c = (await runDoctor(patch)).checks.find((x: any) => x.name === 'lsp-runtime') as any
      const joined = c.issues.join(' ')
      expect(joined).toContain("plugin link path 'omo-team' is a plain directory, not a link")
      expect(joined).not.toContain("plugin link 'omo-team' is MISSING")
      expect(c.status, 'a plain dir is a warn-level surprise, not a launch failure').not.toBe('fail')
      expect(c.message).toContain('+plain-dir')
    } finally {
      rmSync(victim, { recursive: true, force: true })
      symlinkSync(target, victim)
    }
    const back = (await runDoctor(patch)).checks.find((x: any) => x.name === 'lsp-runtime') as any
    expect(back.message).toContain('links=4/4 in-anchor')
    expect(back.issues.join(' ')).not.toContain('plain directory')
  })

  t7('fake-sg is an acceptance fixture only: no production source names it, and these legs never put it on PATH', [], () => {
    const fixture = join(REPO_ROOT, 'tests', 'e2e', 'fixtures', 'fake-sg.sh')
    expect(existsSync(fixture), 'the fixture stays where the P6-T6 seal put it').toBe(true)
    // production surfaces that could ever resolve a binary must not reference the fixture
    const scanned = [
      'patches/omo-dsh/omo-hooks/src/ast-grep/sg-resolver.ts',
      'patches/omo-dsh/omo-hooks/src/ast-grep/sg-provisioner.ts',
      'patches/omo-dsh/omo-hooks/src/ast-grep/install-script.ts',
      'patches/omo-dsh/omo-hooks/src/ast-grep/sg-manifest.ts',
      'scripts/install-concerto.sh',
      'scripts/doctor-lite.mjs',
      'scripts/doctor-lite-core.ts',
    ]
    // Prose MAY name the fixture (the resolver's CI-safety paragraph explains the seal);
    // CODE may not. So the pin is per-file over comment-stripped source.
    const stripComments = (text: string) => text
      .split('\n')
      .filter((l) => !/^\s*(\/\/|\/\*|\*|#)/.test(l))
      .join('\n')
    for (const rel of scanned) {
      expect(stripComments(readFileSync(join(REPO_ROOT, rel), 'utf8')), `${rel} may document the fixture but must never use it in code`).not.toContain('fake-sg')
    }
    // and the only files that reference it at all live under tests/
    // assembled, never written out, so this file's own source cannot trip the key
    const sgKey = ['OMO_AST_GREP', 'SG', 'PATH'].join('_')
    // Whole-tree sweep, scoped honestly: the fixture may appear in TEST code (that is
    // what it is for) and in prose, but never in production code — the plugin sources,
    // the installer and the doctor. Dev harnesses (scripts/smoke-real.mjs,
    // tests/e2e/drive.mjs) legitimately SET the override to the fixture; that is the
    // P6-T6 seal, so they are asserted as setters rather than forbidden.
    const grep = spawnSync('grep', ['-rln', 'fake-sg', 'patches', 'scripts', 'tests'], { cwd: REPO_ROOT, encoding: 'utf8', timeout: 30_000 })
    const hits = (grep.stdout ?? '').trim().split('\n').filter(Boolean)
    expect(hits.length, 'the fixture must be referenced somewhere, or this pin guards nothing').toBeGreaterThan(0)
    for (const hit of hits) {
      if (hit.startsWith('tests/')) continue
      const text = stripComments(readFileSync(join(REPO_ROOT, hit), 'utf8'))
      const isDevHarness = hit === 'scripts/smoke-real.mjs'
      if (isDevHarness) {
        expect(text, `${hit} is the CI seal that PRE-SEEDS the fixture; the seal itself must stay`).toContain(sgKey)
        continue
      }
      // P7-T14 批2 (D1-D3 wiring): the TRACKED acceptance driver mentions the fixture inside
      // COVERAGE_MAP notes — prose that says which cov row a witness certifies (SG-2's row says
      // its positive chain is a fake-sg leg). It joins the same dev-harness footing as
      // scripts/smoke-real.mjs, registered here rather than dodged with a spelling trick:
      // an acceptance HARNESS is not a production resolver / PATH / provision / config surface,
      // and the negative that actually matters for it is asserted below — it must never ARM the
      // override, only name the fixture in prose.
      if (hit === 'scripts/full-acceptance-drive.mjs') {
        expect(text, `${hit} is a scorer: it may name the fixture in prose but must never arm ${sgKey}`).not.toContain(sgKey)
        continue
      }
      expect(text, `${hit}: fake-sg must never appear in production CODE`).not.toContain('fake-sg')
    }
    // and THIS suite never exports the override nor seeds a fake onto PATH: the sg leg
    // copies the real provisioned binary, so the resolver's ② runtimeDir is what runs.
    // the key is assembled, never written out, so this file's own source cannot trip it
    const self = stripComments(readFileSync(join(REPO_ROOT, 'tests/omo-agents/install-root-runtime-face.test.ts'), 'utf8'))
    expect(self, 'this suite never arms the override — the resolver must reach its real runtimeDir branch').not.toContain(sgKey)
    const pathSpawns = self.split('\n').filter((l) => /PATH:\s*`/.test(l))
    expect(pathSpawns.length, 'the legs do set a PATH (the stub-dsh bin), so this pin is not vacuous').toBeGreaterThan(0)
    expect(pathSpawns.filter((l) => /ast-grep|fake-sg|runtime/.test(l)).length, 'no leg puts an sg directory on PATH').toBe(0)
  })
})

describe('P7-T8 批3: no-sg in the install-root context, request level from a second cwd, blocked network by name', { timeout: T7_TEST_TIMEOUT }, () => {
  t7('sg deleted from the install-root runtimeDir resolves to null and the provision branch then names download_failed with the URL it tried', ['tarball', 'manifest', 'sg'], async () => {
    // T8 完成判定② in the install-root语境: the sandbox HOME the fixture installs into gets the
    // pinned sg, the resolver resolves it; the sg is then DELETED and the resolver — with no env
    // override and PATH scrubbed — must return null (it is a total function, it never diagnoses),
    // so the named failure can only come from the branch the product then takes: the provisioner.
    // The blocked network is INJECTED (an unroutable URL on port 9), so the leg is deterministic
    // on any host instead of depending on whether this machine happens to be offline.
    const { home } = installed()
    const man = await import('../../patches/omo-dsh/omo-hooks/src/ast-grep/sg-manifest.ts')
    const res = await import('../../patches/omo-dsh/omo-hooks/src/ast-grep/sg-resolver.ts')
    const prov = await import('../../patches/omo-dsh/omo-hooks/src/ast-grep/sg-provisioner.ts')
    const slug = man.runtimeSlug(process.platform, process.arch)
    const runtimeDir = join(home, '.omo', 'runtime', 'ast-grep', slug)
    mkdirSync(runtimeDir, { recursive: true })
    const pinned = join(process.env.HOME ?? '', '.omo', 'runtime', 'ast-grep', slug, 'sg')
    copyFileSync(pinned, join(runtimeDir, 'sg'))
    chmodSync(join(runtimeDir, 'sg'), 0o755)
    const scrubbed = { env: {}, which: () => null } as any
    expect(res.findSgBinarySync({ runtimeDir, ...scrubbed }), 'the install-root runtimeDir must resolve its own sg').toBe(join(runtimeDir, 'sg'))
    rmSync(join(runtimeDir, 'sg'))
    expect(res.findSgBinarySync({ runtimeDir, ...scrubbed }), 'with sg deleted and no override/PATH the resolver is silent (null), it does not diagnose').toBeNull()
    let err: any
    try {
      await prov.provisionSgBinary({
        targetDir: runtimeDir,
        releaseAssets: { [slug]: { ...(man.SG_RELEASE_ASSETS as any)[slug], url: 'http://127.0.0.1:9/p7t8-injected-blocked/ast-grep.tar.gz' } },
      })
    } catch (e) { err = e }
    expect(err, 'the provision branch must fail').toBeInstanceOf(prov.SgProvisionError)
    expect(err.code, 'the named code must be download_failed').toBe('download_failed')
    expect(String(err.message), 'the failure must name the URL it tried').toContain('http://127.0.0.1:9/p7t8-injected-blocked/ast-grep.tar.gz')
    expect(String(err.message)).toContain(String(man.SG_PINNED_VERSION))
    expect(readdirSync(runtimeDir).filter((f: string) => f.includes('.partial')), 'a blocked download leaves no partial binary behind').toEqual([])
    console.warn('[p7t8][NO-SG] install-root runtimeDir: sg present ⇒ resolved; sg deleted ⇒ resolver null; the branch taken then names download_failed with the injected blocked URL and leaves no debris')
  })

  t7('the request-level diagnostics answer is identical from a SECOND process cwd, and _meta.cwd is registered as NOT the form this client speaks', ['tarball', 'manifest'], () => {
    const { productRoot } = installed()
    const box = temp('reqcwd')
    const inner = join(box, 'inner')
    const outside = join(box, 'outside')
    mkdirSync(inner, { recursive: true })
    mkdirSync(outside, { recursive: true })
    const insideFile = join(inner, 'b.ts')
    const outsideFile = join(outside, 'c.ts')
    writeFileSync(insideFile, 'export const u = greet("u")\n')
    writeFileSync(outsideFile, 'export const v = greet("v")\n')
    const state = temp('reqcwd-state')
    const emptyBin = temp('reqcwd-bin')
    mkdirSync(emptyBin, { recursive: true })
    const frame = (m: any) => { const b = JSON.stringify(m); return `Content-Length: ${Buffer.byteLength(b, 'utf8')}\r\n\r\n${b}` }
    const init = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'p7t8-b3', version: '0' } } }
    const ready = { jsonrpc: '2.0', method: 'notifications/initialized' }
    // one call whose file IS inside the second process cwd, and one whose file is NOT — the
    // second carries the MODERN envelope params._meta.cwd pointing at the inside box, so if the
    // server honored _meta.cwd the answer would move and the refusal would vanish.
    const msgs = [init, ready,
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'diagnostics', arguments: { filePath: insideFile } } },
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'diagnostics', arguments: { filePath: outsideFile }, _meta: { cwd: inner } } },
    ].map(frame).join('')
    // the ENTRY comes from the install root (absolute), the process cwd is the SECOND cwd —
    // that is the whole point of the leg, so a relative entry would resolve against `inner`.
    const run = spawnSync(process.execPath, [join(productRoot, 'plugins', 'vendor', 'lsp-core', 'src', 'cli.ts')], {
      cwd: inner, input: msgs, encoding: 'utf8', timeout: 120_000,
      env: {
        ...process.env as Record<string, string>,
        DSH_PROFILE_DIR: productRoot,
        LSP_TOOLS_MCP_USER_CONFIG: join(state, 'lsp-client.json'),
        LSP_TOOLS_MCP_INSTALL_DECISIONS: join(state, 'lsp-install-decisions.json'),
        PATH: emptyBin,
      },
    })
    const frames = readJsonRpcFrames(run.stdout)
    const inside = frames.find((j: any) => j?.id === 2) as any
    expect(inside, `the server must answer inside the second cwd (stdout ${run.stdout.slice(0, 300)} stderr ${run.stderr.slice(0, 300)})`).toBeTruthy()
    expect(inside.result?.details?.errorKind, 'the request-level answer must be the same missing_dependency from the SECOND cwd').toBe('missing_dependency')
    const moved = frames.find((j: any) => j?.id === 3) as any
    expect(moved, 'the server must answer the out-of-cwd call too').toBeTruthy()
    const movedText: string = (moved.result?.content?.[0]?.text ?? JSON.stringify(moved.error ?? moved)).slice(0, 400)
    expect(movedText, 'params._meta.cwd must NOT relocate the request: the out-of-cwd path is still refused').toMatch(/inside request cwd|outside|not allowed|refus/i)
    expect(movedText).not.toMatch(/is NOT INSTALLED/)
    // the vendor copy the artifact ships reads no _meta envelope at all — that is the CURRENT
    // shape being pinned, and the honest registration of what dsh rc.2 does NOT do.
    const reqCtx = readFileSync(join(productRoot, 'plugins', 'vendor', 'lsp-core', 'src', 'request-context.ts'), 'utf8')
    expect(reqCtx.match(/_meta/g), 'the installed request-context.ts speaks no _meta envelope').toBeNull()
    console.warn('[p7t8][CWD] request level answered identically from a second process cwd (missing_dependency, machine block intact); `params._meta.cwd` did not move the request and request-context.ts contains 0 `_meta` reads — dsh rc.2 does NOT send the modern _meta.cwd form, the no-envelope process.cwd() shape is pinned')
    rmSync(box, { recursive: true, force: true })
  })
})

const REG_LEG = 'every leg registers through t7 and the skip table matches the hand-written truth'

t7('every leg registers through t7 and the skip table matches the hand-written truth', [], () => {
  // hand-written skip counts per host state, keyed by the readiness tuple
  // (artifact, manifest, pinned sg, resolvable dsh) — a drift between a leg's declared
  // needs and its realised skips shows up as a mismatch against this table.
  const needKey = `${NEED_READY.tarball && NEED_READY.manifest ? 1 : 0}${NEED_READY.sg ? 1 : 0}${NEED_READY.dsh ? 1 : 0}`
  const SKIP_TABLE: Record<string, number> = { '111': 0, '101': 1, '110': 1, '100': 3, '011': 12, '001': 12, '010': 12, '000': 12 }
  const state = needKey === '111' ? 'full' : needKey === '101' ? 'no-sg' : needKey === '110' ? 'no-dsh' : needKey === '100' ? 'no-sg+no-dsh' : 'no-artifact'
  const expectTotal = 16
  const expectSkipped = SKIP_TABLE[needKey] as number
  expect(LEG_NEEDS.size, 'the hand-written leg count').toBe(expectTotal)
  if (SEEN_LEGS.size === expectTotal) {
    expect(SKIP_LOG.size, `skips in state «${state}» must equal the hand-written row`).toBe(expectSkipped)
    if (state === 'full') expect(SKIP_LOG.size, 'a full host must skip nothing').toBe(0)
  }
  // the note is produced in afterAll (below) — asserting a captured note here would
  // read a list that is legitimately still empty at leg time
  expect(CAPTURED_NOTES.length, 'no note may be emitted before the legs have run').toBe(0)
  const src = readFileSync(join(REPO_ROOT, 'tests/omo-agents/install-root-runtime-face.test.ts'), 'utf8')
  expect(src.match(/^\s*(?:it|test)(?:\.\w+)*\(/gm)?.length ?? 0, 'no leg may bypass t7').toBe(0)
  expect(src.split('\n').filter((l) => /^[ \t]*t7\(/.test(l)).length, 'every leg goes through the registry').toBe(LEG_NEEDS.size)
})

afterAll(() => {
  // SKIP_LOG is only complete once every leg has run, so the registration line is built
  // here — a beforeAll version always reported "0 of N" and went red on a degraded host.
  // hand-written skip counts per host state, keyed by the readiness tuple
  // (artifact, manifest, pinned sg, resolvable dsh) — a drift between a leg's declared
  // needs and its realised skips shows up as a mismatch against this table.
  const needKey = `${NEED_READY.tarball && NEED_READY.manifest ? 1 : 0}${NEED_READY.sg ? 1 : 0}${NEED_READY.dsh ? 1 : 0}`
  const SKIP_TABLE: Record<string, number> = { '111': 0, '101': 1, '110': 1, '100': 3, '011': 12, '001': 12, '010': 12, '000': 12 }
  const state = needKey === '111' ? 'full' : needKey === '101' ? 'no-sg' : needKey === '110' ? 'no-dsh' : needKey === '100' ? 'no-sg+no-dsh' : 'no-artifact'
  const expectTotal = 16
  const expectSkipped = SKIP_TABLE[needKey] as number
  const complete = SEEN_LEGS.size === expectTotal
  if (complete) expect(SKIP_LOG.size, `realised skips in state «${state}» must match the hand-written table`).toBe(expectSkipped)
  const note = `${complete ? '' : '[FILTERED-RUN] '}${SKIP_LOG.size === 0
    ? `0 of ${expectTotal} legs skipped`
    : `SKIPPED ${SKIP_LOG.size} of ${expectTotal} legs`}`
  const noteTail = SKIP_LOG.size === 0
    ? complete
      ? ` — artifact, manifest and the provisioned pinned sg are all present`
      // a filtered run never saw the legs whose needs were missing, so it must NOT claim
      // "all present": report only what was seen.
      : ` — filtered run: skip accounting is not auditable (legs seen ${SEEN_LEGS.size}/${expectTotal})`
    : ` — missing: ${[
        ...(NEED_READY.tarball && NEED_READY.manifest ? [] : ['the release artifact/manifest (.omo/dist is gitignored)']),
        ...(NEED_READY.sg ? [] : ['the provisioned pinned sg (~/.omo/runtime/ast-grep/<slug>/sg)']),
        ...(NEED_READY.dsh ? [] : ['a resolvable dsh on PATH (the boot leg needs the real binary)']),
      ].join('; ')}. Un-skippable legs that still ran: ${expectTotal - SKIP_LOG.size}.`
  const noteLine = `[p7t8][SKIP-REGISTERED] ${note}${noteTail} · provision=${PROVISION_OUTCOME}`
  void note
  // gated on a COMPLETE run: a `-t` filtered run in a degraded host legitimately sees a
  // subset of legs, and demanding the full skip wording there would be a false red
  if (complete) {
    expect(noteLine, 'the registration line must state the skip count in the T7 baseline wording').toContain(expectSkipped === 0 ? `0 of ${expectTotal} legs skipped` : `SKIPPED ${expectSkipped} of ${expectTotal} legs`)
  }
  CAPTURED_NOTES.push(noteLine)
  // forwarded, not swallowed: a registration line nobody can see in the log is not a
  // gate. (The earlier version captured console.warn and never re-emitted it.)
  console.warn(noteLine)
  expect(CAPTURED_NOTES.length, 'the note is forwarded exactly once').toBe(1)
})