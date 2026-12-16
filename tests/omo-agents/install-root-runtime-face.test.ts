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
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, chmodSync } from 'node:fs'
import { delimiter, join } from 'node:path'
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
const RELEASE = ARTIFACT.replace(/^.*oh-my-opendsh-/, '').replace(/\.tar\.gz$/, '')
const NEED_READY = {
  tarball: existsSync(ARTIFACT),
  manifest: existsSync(MANIFEST),
  // the real pinned binary the provisioner already put in place (version-checked below)
  sg: existsSync(join(process.env.HOME ?? '', '.omo/runtime/ast-grep/linux-x64/sg')),
} as const

type Need = 'tarball' | 'manifest' | 'sg'
const LEG_NEEDS = new Map<string, Need[]>()
const SKIP_LOG = new Map<string, Need[]>()
/** legs that actually reached the wrapper — a `-t` filtered run sees a subset, and the
 *  skip table may only be audited against a complete run (or it reads false red). */
const SEEN_LEGS = new Set<string>()
const CAPTURED_NOTES: string[] = []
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

const REG_LEG = 'every leg registers through t7 and the skip table matches the hand-written truth'

t7('every leg registers through t7 and the skip table matches the hand-written truth', [], () => {
  const state = NEED_READY.tarball && NEED_READY.manifest ? (NEED_READY.sg ? 'full' : 'no-sg') : 'no-artifact'
  const expectTotal = 7
  const expectSkipped = state === 'full' ? 0 : state === 'no-artifact' ? 4 : 1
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
  const state = NEED_READY.tarball && NEED_READY.manifest ? (NEED_READY.sg ? 'full' : 'no-sg') : 'no-artifact'
  const expectTotal = 7
  const expectSkipped = state === 'full' ? 0 : state === 'no-artifact' ? 4 : 1
  const complete = SEEN_LEGS.size === expectTotal
  if (complete) expect(SKIP_LOG.size, `realised skips in state «${state}» must match the hand-written table`).toBe(expectSkipped)
  const note = `${complete ? '' : '[FILTERED-RUN] '}${SKIP_LOG.size === 0
    ? `0 of ${expectTotal} legs skipped`
    : `SKIPPED ${SKIP_LOG.size} of ${expectTotal} legs`}`
  const noteTail = SKIP_LOG.size === 0
    ? ` — artifact, manifest and the provisioned pinned sg are all present`
    : ` — missing: ${state === 'no-artifact' ? 'the release artifact/manifest (.omo/dist is gitignored)' : 'the provisioned pinned sg (~/.omo/runtime/ast-grep/<slug>/sg)'}. Un-skippable legs that still ran: ${expectTotal - SKIP_LOG.size}.`
  const noteLine = `[p7t8][SKIP-REGISTERED] ${note}${noteTail}`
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