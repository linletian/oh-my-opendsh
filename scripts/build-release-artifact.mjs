#!/usr/bin/env node
/**
 * scripts/build-release-artifact.mjs — P7-T6 release-artifact builder (segment 1).
 *
 * WHAT THIS IS: a reproducible packager for the SINGLE product artifact whose
 * closure shape was PROBE-PROVEN in P7-T2 (.omo/evidence/p7t2/probe/REPORT.md).
 * It is Node-builtin only (fs/path/crypto/zlib/child_process) plus the repo's
 * existing tools (`git` for source binding, `scripts/vendor-manifest.mjs` as the
 * vendor-integrity hook). No new build framework; no bundling/transpiling — the
 * plugins ship TS that dsh loads directly under Node 24 type-stripping (T2 §3.6).
 *
 * CLOSURE (T2-verified product layout — the four relative-path couplings of T2
 * §3.1/§3.2/§3.3 are satisfied BY THE LAYOUT, not by rewriting plugin sources):
 *   <root>/
 *     cordis.yml                      root overlay with the LSP row's args path
 *                                     rewritten to the product-relative vendor path
 *     package.json                    generated minimal product manifest
 *     LICENSE, LICENSES/*, THIRD_PARTY_NOTICES.md
 *     plugins/<plugin>/…              the four plugins' runtime face
 *     plugins/vendor/<vendor>/…       byte-complete vendor trees, SIBLING of the
 *                                     plugins (the ../../../vendor/… relative
 *                                     resource paths of omo-hooks/omo-team/
 *                                     omo-commands resolve from here)
 *     node_modules/<dep>/…            zod + undici MATERIALIZED from the pnpm
 *                                     store, version-bound to the source commit's
 *                                     pnpm-lock.yaml (T2 §3.5)
 *     node_modules/@oh-my-opencode/<vendor> -> ../../plugins/vendor/<vendor>
 *                                     product-relative symlinks (the `workspace:*`
 *                                     replacement, T2 §3.1)
 * The tarball wraps everything in ONE top-level directory.
 *
 * EXCLUSIONS: the repo's dev-time faces (repo `tests/`, `.omo/`, `docs/`,
 * `scripts/`, `patches/omo-dsh/omo-agents-current/`, plugin `tsconfig*.json`,
 * `vitest.config.ts`, `pnpm-workspace.yaml`), every `node_modules` DIRECTORY of
 * the checkout (the store is an install artifact, never content), and dev-time
 * `tests/` dirs INSIDE plugin dirs. ⚠️ `tests/` dirs inside `plugins/vendor/…`
 * are NOT excluded: they are vendored SKILL PAYLOAD (12 such files measured at
 * the pin) and the vendor file-set gate counts them (T2 §3.7).
 *
 * GATES RUN BY A BUILD (all fail-loud, named): required-file/plugin presence,
 * secret-pattern scan, local-absolute-path scan (this machine's roots must not
 * leak), artifact hygiene (no dev-test/node_modules/.omo path in the output),
 * `scripts/vendor-manifest.mjs --root <staging>` (425 checked / 0 violations at
 * the pin), and third-party version-vs-lockfile binding.
 *
 * REPRODUCIBILITY: entries sorted by path; every mtime forced to one normalized
 * epoch (default = the source commit's committer time; override with
 * `--epoch <n>` or `SOURCE_DATE_EPOCH`); uid/gid 0; names uname/gname; modes
 * normalized (dir 0755, exec-preserving file 0755/0644); USTAR writer with
 * prefix splitting; gzip frame written by hand (MTIME=0, XFL=0, OS=0xff).
 * The manifest's own timestamps derive from the SAME epoch, so two builds of the
 * same input produce byte-identical .tar.gz AND .manifest.json.
 *
 * NOT IN THIS SEGMENT (registered as open items, plan §5.1 / tasks P7-T6 §2):
 * the install script + acceptance drivers + mock fixtures + user docs +
 * `pnpm-lock.yaml` inclusion (T13 acceptance tooling), the clean-HOME unpack +
 * real dsh boot (verification segment), and the release prepare/publish split.
 *
 * Usage:
 *   node scripts/build-release-artifact.mjs [--repo <dir>] [--commit <sha>]
 *     [--out <dir>] [--epoch <unix-seconds>] [--store <pnpm-store-dir>]
 *     [--keep-staging] [--dry-run] [--verify <manifest.json>]
 * Exit: 0 built/verified clean · 1 a gate failed (named) · 2 usage error.
 */

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync,
  statSync, symlinkSync, writeFileSync, readlinkSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateRawSync, gunzipSync } from 'node:zlib'

/** Package faces the closure must carry. A missing one is a named build failure. */
export const PLUGINS = ['omo-agents', 'omo-hooks', 'omo-commands', 'omo-team']
export const VENDORS = ['team-core', 'lsp-core', 'mcp-stdio-core', 'prompts-team', 'shared-skills']
/**
 * Production third-party deps (T2 §3.5). `zod` comes in through team-core,
 * `undici` through omo-hooks; both are MATERIALIZED into the product
 * node_modules from the pnpm store, pinned by the source commit's lockfile.
 * `@deepseek-ai/dsh-mcp-client` is deliberately NOT here: it is dsh-bundled and
 * mounting it twice would create two owners (T2 §3.8).
 */
export const THIRD_PARTY = ['zod', 'undici']
/** Repo dev-time faces that must never reach the artifact. */
export const EXCLUDE_TOP = ['tests', '.omo', 'docs', 'scripts', 'node_modules', 'patches/omo-dsh/omo-agents-current', 'patches/omo-dsh/vendor/hashline-core']
const SKIP_DIR_NAMES = new Set(['node_modules', '.git'])

/**
 * P7-T13 acceptance closure. The production payload stays production; the two FORMAL
 * acceptance drivers plus the mock LLM server they import ship under `acceptance/` so a
 * clean unpack (no repo checkout) can run `node acceptance/full-acceptance-drive.mjs
 * --dry-run`. The list is explicit: an accidental leak of any other dev-time tree still
 * trips the dev-face gate, and a missing entry here is a named build failure.
 */
export const ACCEPTANCE_CLOSURE = [
  // the in-artifact README states the scope and the division of labour, so the artifact carries
  // its own limits next to the tools
  { src: 'acceptance/README.md', dest: 'acceptance/README.md' },
  { src: 'scripts/full-acceptance-drive.mjs', dest: 'acceptance/full-acceptance-drive.mjs' },
  { src: 'scripts/fresh-install-drive.mjs', dest: 'acceptance/fresh-install-drive.mjs' },
  { src: 'tests/e2e/mock-llm-server.mjs', dest: 'acceptance/mock-llm-server.mjs' },
  // the §6 acceptance-ID table is what the driver parses to build its registry, so the
  // out-of-repo run needs it; without this entry the driver fails closed, it does not guess
  { src: 'docs/plans/phase7-dev/phase7-tasks.md', dest: 'acceptance/phase7-tasks.md' },
  // the sanitized structural sample is tracked (unlike the evidence tree), so an unpacked
  // release can still validate the registry wiring. It is flagged notCurrentEvidence and the
  // driver refuses to score any acceptance ID from it.
  { src: 'tests/e2e/fixtures/e2e-verdict-sanitized-sample.json', dest: 'acceptance/e2e-verdict-sanitized-sample.json' },
  // the census gate SOURCE=static must be executable from an unpacked release too. Its import
  // closure is four self-contained files (no repo-tree imports), all landing in acceptance/ so
  // the sibling './' specifiers keep resolving. Which of its 44 checks can actually see their
  // subject face inside the artifact is a separate, named question (see b6 REPORT).
  { src: 'scripts/verify-concerto-static.mjs', dest: 'acceptance/verify-concerto-static.mjs' },
  { src: 'scripts/doctor-lite.mjs', dest: 'acceptance/doctor-lite.mjs' },
  { src: 'scripts/doctor-lite-core.ts', dest: 'acceptance/doctor-lite-core.ts' },
  { src: 'scripts/ast-grep-module-specifiers.mjs', dest: 'acceptance/ast-grep-module-specifiers.mjs' },
  // NOT shipped: the frozen L2 scenario verdict archive lives in the gitignored evidence
  // tree, so a commit-sourced build cannot carry it. Shipping it would first mean committing
  // it as a test fixture; until then an out-of-repo run names E2E_ARCHIVE_MISSING per mapping.
]
/** The one path rewrite the acceptance copy needs (the driver keeps a relative import). */
export const ACCEPTANCE_REWRITES = [["'../tests/e2e/mock-llm-server.mjs'", "'./mock-llm-server.mjs'"]]
const SKIP_PLUGIN_BASENAMES = [/^tsconfig(\..*)?\.json$/, /^vitest\.config\.ts$/]

/** Secret patterns. Measured against the pinned closure: zero hits (raw run log). */
export const SECRET_PATTERNS = [
  ['private-key-block', /-----BEGIN (?:[A-Z ]*)PRIVATE KEY-----/],
  ['github-token', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/],
  ['openai-style-key', /\bsk-(?:live-|proj-|ant-)[A-Za-z0-9_-]{20,}\b/],
  ['aws-access-key-id', /\bAKIA[0-9A-Z]{16}\b/],
  ['slack-token', /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/],
  ['npm-token', /\bnpm_[A-Za-z0-9]{36}\b/],
  ['jwt-triplet', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/],
  ['credential-assignment', /["']?(?:api[_-]?key|secret[_-]?access[_-]?key|access[_-]?token|private[_-]?token|client[_-]?secret)["']?\s*[:=]\s*["'][A-Za-z0-9+/=_-]{24,}["']/i],
  ['url-basic-auth', /\b[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:[^@\s/]{8,}@[a-z0-9.-]+/i],
]
export const SECRET_FILE_PATTERNS = [
  ['dot-env', /(^|\/)\.env(\.|$)/], ['ssh-private-key', /(^|\/)id_(?:rsa|ed25519|ecdsa)$/],
  ['pem', /\.pem$/i], ['npmrc', /(^|\/)\.npmrc$/], ['netrc', /(^|\/)\.netrc$/],
  ['git-credentials', /(^|\/)\.git-credentials$/], ['credentials-json', /(^|\/)credentials\.json$/],
  ['aws-credentials', /(^|\/)\.aws\/credentials$/],
]

/**
 * DECLARED secret-scan exceptions — the alternative to weakening a pattern or
 * silently narrowing coverage. Each must name the product-relative path, the
 * pattern id and WHY it is not this repo's credential; an exception that stops
 * matching is itself a build failure (a stale exception is a lying manifest),
 * and any UNdeclared hit still fails the build.
 */
export const SECRET_EXCEPTIONS = [
  { path: 'node_modules/zod/src/v4/classic/tests/template-literal.test.ts', pattern: 'url-basic-auth', reason: 'upstream zod test fixture for URL parsing (a literal "user:pass@host" example inside the dependency zod@<pinned> that this builder materializes byte-for-byte); not a credential of this repo, and the file is sha-pinned in the manifest' },
  { path: 'node_modules/zod/src/v4/mini/tests/string.test.ts', pattern: 'jwt-triplet', reason: 'upstream zod test fixture for JWT-shaped string validation, same category as above' },
]

/** Dev-time test faces: excluded everywhere EXCEPT inside plugins/vendor/. */
const DEV_TEST_PATH = /(^|\/)tests?\//
const isVendorPath = (p) => p.startsWith('plugins/vendor/')

function sha256(buf) { return createHash('sha256').update(buf).digest('hex') }
/** Distinct staging directory per build inside one process (never collides). */
let stagingSeq = 0
function git(repoRoot, args, { encoding = 'utf8', input } = {}) {
  const r = spawnSync('git', ['-C', repoRoot, ...args], { encoding, input, maxBuffer: 64 * 1024 * 1024 })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed rc=${r.status}: ${(r.stderr ?? '').trim()}`)
  return r.stdout
}

/** ── source binding: worktree (default) or a frozen commit ─────────────────── */
export function openSource({ repoRoot, commit }) {
  if (commit) {
    const full = git(repoRoot, ['rev-parse', '--verify', `${commit}^{commit}`]).trim()
    const tree = git(repoRoot, ['ls-tree', '-r', '-z', full], { encoding: 'latin1' }).split('\0').filter((s) => s !== '')
    const listed = []
    const modes = new Map()
    for (const line of tree) {
      const m = /^(\d{6}) [a-z]+ [0-9a-f]{40}\t(.*)$/s.exec(line)
      if (!m) throw new Error(`unexpected git ls-tree line: ${line.slice(0, 60)}`)
      listed.push(m[2]); modes.set(m[2], m[1])
    }
    const cache = new Map()
    const read = (p) => {
      if (cache.has(p)) return cache.get(p)
      const r = spawnSync('git', ['-C', repoRoot, 'show', `${full}:${p}`], { maxBuffer: 64 * 1024 * 1024 })
      if (r.status !== 0) throw new Error(`git show ${full}:${p} failed: ${(r.stderr ?? '').toString().trim()}`)
      const buf = r.stdout // Buffer when encoding is unset
      cache.set(p, buf)
      return buf
    }
    const committerTime = Number(git(repoRoot, ['show', '-s', '--format=%ct', full]).trim())
    return { mode: 'commit', repoRoot, commit: full, shortCommit: full.slice(0, 7), dirty: false, listed, exists: (p) => listed.includes(p), read, modeOf: (p) => modes.get(p) ?? '100644', epochSeconds: committerTime, commitCommitterISO: new Date(committerTime * 1000).toISOString() }
  }
  const head = git(repoRoot, ['rev-parse', 'HEAD']).trim()
  const dirty = git(repoRoot, ['status', '--porcelain']).trim() !== ''
  const indexed = git(repoRoot, ['ls-files', '-s', '-z'], { encoding: 'latin1' }).split('\0').filter((s) => s !== '')
  const listed = []
  const modes = new Map()
  for (const line of indexed) {
    const m = /^(\d{6}) [0-9a-f]{40} \d+\t(.*)$/s.exec(line)
    if (!m) throw new Error(`unexpected git ls-files -s line: ${line.slice(0, 60)}`)
    listed.push(m[2]); modes.set(m[2], m[1])
  }
  const read = (p) => readFileSync(resolve(repoRoot, p))
  const ct = Number(git(repoRoot, ['show', '-s', '--format=%ct', head]).trim())
  return { mode: 'worktree', repoRoot, commit: head, shortCommit: head.slice(0, 7), dirty, listed, exists: (p) => existsSync(resolve(repoRoot, p)), read, modeOf: (p) => modes.get(p) ?? '100644', epochSeconds: ct, commitCommitterISO: new Date(ct * 1000).toISOString() }
}
function walkSource(src, prefix) {
  // Directory shape is derived from the path list, so worktree and commit modes
  // enumerate identically (the reproducibility requirement).
  if (!src.listed) return []
  return src.listed.filter((p) => p === prefix || p.startsWith(prefix + '/')).map((p) => p.slice(prefix.length + 1)).filter((p) => p !== '')
}

/** ── closure plan ──────────────────────────────────────────────────────────── */
/**
 * @returns {{plan:{path:string,srcPath?:string,content?:Buffer,link?:string}[],
 *            excluded:{path:string,reason:string}[], problems:string[]}}
 */
export function planClosure({ repoRoot, src, productPrefix = '' }) {
  const plan = []
  const excluded = []
  const problems = []
  const P = (p) => (productPrefix ? `${productPrefix}/${p}` : p)

  const skip = (rel) => rel.split('/').some((d) => SKIP_DIR_NAMES.has(d))
  const consider = (repoPath) => {
    const rel = repoPath.slice('patches/omo-dsh/'.length)
    if (skip(rel)) { excluded.push({ path: repoPath, reason: 'install-artifact-directory' }); return null }
    return repoPath
  }

  // 1) four plugins — their package.json entry is TS, so src/ IS the runtime face.
  //    The entry is NOT assumed: package.json exports["."] is parsed (A9) and its
  //    target must land in the closure, else the installed plugin fails to import.
  for (const plug of PLUGINS) {
    const dir = `patches/omo-dsh/${plug}`
    if (!src.exists(`${dir}/package.json`)) { problems.push(`plugin ${plug}: missing ${dir}/package.json (no manifest, no runtime face)`); continue }
    let pkg = null
    try { pkg = JSON.parse(src.read(`${dir}/package.json`).toString('utf8')) }
    catch (e) { problems.push(`plugin ${plug}: ${dir}/package.json is not valid JSON: ${String((e && e.message) ?? e)}`) }
    const planned = new Set()
    for (const f of walkSource(src, dir)) {
      const repoPath = `${dir}/${f}`
      if (!consider(repoPath)) continue
      if (SKIP_PLUGIN_BASENAMES.some((re) => re.test(f))) { excluded.push({ path: repoPath, reason: 'dev-time-config' }); continue }
      if (DEV_TEST_PATH.test(f)) { excluded.push({ path: repoPath, reason: 'dev-time-test-inside-plugin' }); continue }
      planned.add(repoPath)
      plan.push({ path: P(`plugins/${plug}/${f}`), srcPath: repoPath })
    }
    if (!pkg) continue
    const ex = pkg.exports && pkg.exports['.'] !== undefined ? pkg.exports['.'] : pkg.main
    if (ex === undefined) { problems.push(`plugin ${plug}: ${dir}/package.json declares neither exports["."] nor main — the runtime entry the closure must carry is unknown`); continue }
    if (typeof ex !== 'string') { problems.push(`plugin ${plug}: exports["."] is a conditional form (${Object.keys(ex ?? {}).join(', ') || 'empty'}) — refusing to guess which condition dsh will resolve`); continue }
    if (!ex.startsWith('./') || ex.split('/').includes('..')) { problems.push(`plugin ${plug}: exports["."] = "${ex}" does not stay inside the package directory`); continue }
    const entryRepo = `${dir}/${ex.slice(2)}`
    if (!src.exists(entryRepo)) { problems.push(`plugin ${plug}: exports["."] = "${ex}" points at ${entryRepo}, absent from the source tree`); continue }
    if (!planned.has(entryRepo)) problems.push(`plugin ${plug}: exports["."] = "${ex}" resolves to ${entryRepo}, which the closure rules did not pack (the installed plugin would fail to import)`)
  }

  // 2) vendor trees stay BYTE-COMPLETE (vendor-manifest + skill-count gates own
  //    the file set), so dev-test exclusions are NOT applied inside them.
  for (const v of VENDORS) {
    const dir = `patches/omo-dsh/vendor/${v}`
    if (!src.exists(`${dir}/package.json`) || !src.exists(`${dir}/VENDOR-MANIFEST.json`)) {
      problems.push(`vendor ${v}: missing ${dir}/package.json or VENDOR-MANIFEST.json (the signed inventory the artifact's notice duty rides on)`)
      continue
    }
    for (const f of walkSource(src, dir)) {
      const repoPath = `${dir}/${f}`
      if (!consider(repoPath)) continue
      plan.push({ path: P(`plugins/vendor/${v}/${f}`), srcPath: repoPath })
    }
  }

  // 3) license / notice surface
  for (const f of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) {
    if (!src.exists(f)) { problems.push(`notice surface: missing ${f}`); continue }
    plan.push({ path: P(f), srcPath: f })
  }
  for (const f of walkSource(src, 'LICENSES')) plan.push({ path: P(`LICENSES/${f}`), srcPath: `LICENSES/${f}` })

  // 4) cordis.yml — the ONLY content rewrite the builder performs: the omo-lsp
  //    row's stdio args path becomes product-relative (T2 §3.4). The row's
  //    `cwd: !!js process.cwd()` coupling is NOT fixed by the builder; it is a
  //    registered open item (the verification segment must boot from the
  //    artifact root, and/or the overlay must derive an absolute path later).
  if (!src.exists('cordis.yml')) problems.push('overlay: missing cordis.yml')
  else {
    const text = src.read('cordis.yml').toString('utf8')
    const from = 'patches/omo-dsh/vendor/lsp-core/src/cli.ts'
    const to = 'plugins/vendor/lsp-core/src/cli.ts'
    // A3: the marker also appears in PROSE (cordis.yml:122). Counting the whole
    // file would stay green after the runtime args line is deleted, and would
    // rewrite the comment. So the gate anchors on the `id: omo-lsp` insert ROW:
    // its args list must carry the path exactly once, and its cwd must be the
    // registered `!!js process.cwd()` coupling. Only that one line is rewritten.
    const lines = text.split('\n')
    const at = lines.findIndex((l) => /^\s*- id: omo-lsp\s*$/.test(l))
    if (at < 0) {
      problems.push('cordis.yml: no `- insert:` row with `id: omo-lsp` — there is no runtime LSP row to rewrite')
      plan.push({ path: P('cordis.yml'), content: Buffer.from(text, 'utf8') })
    } else {
      const indent = lines[at].match(/^\s*/)[0].length
      let end = lines.length
      for (let j = at + 1; j < lines.length; j++) { if (lines[j].trim() === '') continue; if (lines[j].match(/^\s*/)[0].length <= indent) { end = j; break } }
      const row = lines.slice(at, end)
      // Exact-value comparison rather than a regex: the args item is a YAML list
      // entry whose path may contain regex metacharacters.
      const bare = (l) => l.trim().replace(/^-\s+/, '-')
      const forms = new Set([`-${from}`, `- '${from}'`, `- "${from}"`])
      const argsItems = row.filter((l) => forms.has(bare(l)))
      const cwdLines = row.filter((l) => /^\s*cwd:/.test(l))
      if (!row.some((l) => /^\s*args:\s*$/.test(l))) problems.push(`cordis.yml: the omo-lsp row (line ${at + 1}) has no \`args:\` list — the stdio server path cannot be rewritten`)
      if (argsItems.length !== 1) problems.push(`cordis.yml: the omo-lsp row must carry EXACTLY ONE runtime args item "${from}", found ${argsItems.length} (prose elsewhere does not count — dsh execs this row)`)
      if (cwdLines.length !== 1) problems.push(`cordis.yml: the omo-lsp row must carry exactly one cwd, found ${cwdLines.length} (the cwd coupling is registered, not guessed)`)
      else if (!/^\s*cwd:\s*!!js process\.cwd\(\)\s*$/.test(cwdLines[0])) problems.push(`cordis.yml: the omo-lsp row cwd is not \`!!js process.cwd()\` (found "${cwdLines[0].trim()}") — unexpected coupling, refusing to rewrite`)
      const rebuilt = [...lines.slice(0, at), ...row.map((l) => (argsItems.includes(l) ? l.split(from).join(to) : l)), ...lines.slice(end)].join('\n')
      const outside = (t) => t.split('\n').filter((_, i) => i < at || i >= end).join('\n').split(from).length - 1
      if (outside(text) !== outside(rebuilt)) problems.push(`cordis.yml: the rewrite changed the ${outside(text)} non-runtime mention(s) of "${from}" — prose and other rows must stay byte-identical`)
      plan.push({ path: P('cordis.yml'), content: Buffer.from(rebuilt, 'utf8') })
    }
  }

  // 5) generated product manifest: single product, internal scoped names kept
  //    (plan §5.1 / O3). Deps declared so a production `pnpm install` can resolve
  //    them; the builder additionally materializes the pinned copies.
  const rootPkg = src.exists('package.json') ? JSON.parse(src.read('package.json').toString('utf8')) : null
  if (!rootPkg) problems.push('product manifest: missing root package.json (version source)')
  // A2: the range shipped in the product manifest is the range the SOURCE
  // actually declares — across plugins AND vendor packages (zod is declared by
  // vendor/team-core, not by omo-team). Missing or conflicting ⇒ named problem;
  // the old `?? '*'` fallback would have invented a range.
  const depRanges = {}
  const declaredBy = {}
  for (const pkgDir of [...PLUGINS.map((x) => `patches/omo-dsh/${x}`), ...VENDORS.map((x) => `patches/omo-dsh/vendor/${x}`)]) {
    const mf = `${pkgDir}/package.json`
    if (!src.exists(mf)) continue
    let deps = {}
    try { deps = JSON.parse(src.read(mf).toString('utf8')).dependencies ?? {} }
    catch { problems.push(`dependency collection: ${mf} is not valid JSON`); continue }
    for (const name of THIRD_PARTY) {
      const range = deps[name]
      if (typeof range !== 'string') continue
      if (depRanges[name] !== undefined) { if (depRanges[name] !== range) problems.push(`dependency ${name}: conflicting ranges "${depRanges[name]}" (${declaredBy[name].join(', ')}) vs "${range}" (${pkgDir}) — the product manifest cannot pick one`) }
      else { depRanges[name] = range; declaredBy[name] = [pkgDir] }
    }
  }
  for (const name of THIRD_PARTY) if (depRanges[name] === undefined) problems.push(`dependency ${name}: materialized into node_modules but declared by NEITHER the four plugins NOR the five vendor packages — the product manifest would carry an invented range`)
  const productPkg = {
    name: 'oh-my-opendsh',
    version: rootPkg?.version ?? '0.0.0',
    private: true,
    type: 'module',
    license: rootPkg?.license ?? 'MIT OR SUL-1.0',
    description: 'oh-my-opendsh product artifact: four DSH plugins plus their runtime closure (single product, internal scoped plugin names).',
    workspaces: ['plugins/*', 'plugins/vendor/*'],
    dependencies: Object.fromEntries(THIRD_PARTY.map((d) => [d, depRanges[d]]).filter(([, range]) => typeof range === 'string')),
  }
  plan.push({ path: P('package.json'), content: Buffer.from(JSON.stringify(productPkg, null, 2) + '\n', 'utf8') })

  // 6b) P7-T13 acceptance closure — the formal acceptance tooling, content-embedded (not
  //     srcPath-sourced) so the dev-face leak gate keeps its bite on everything else.
  for (const { src: accSrc, dest } of ACCEPTANCE_CLOSURE) {
    if (!src.exists(accSrc)) { problems.push(`acceptance closure: ${accSrc} is declared but absent from the source face`); continue }
    let content = src.read(accSrc)
    for (const [from, to] of ACCEPTANCE_REWRITES) {
      if (!content.toString('utf8').includes(from)) continue
      content = Buffer.from(content.toString('utf8').replace(from, to), 'utf8')
    }
    // The rewrite anchor must survive in the driver that carries the import, else the
    // acceptance copy would import a path the artifact does not contain.
    if (accSrc.endsWith('fresh-install-drive.mjs') && !content.toString('utf8').includes("'./mock-llm-server.mjs'")) {
      problems.push(`acceptance closure: ${accSrc} imports the mock LLM server but none of the declared rewrite anchors matched`)
      continue
    }
    plan.push({ path: P(dest), content, acceptance: true })
  }

  // 6) @oh-my-opencode/* links: the workspace:* replacement, product-relative.
  for (const v of VENDORS) plan.push({ path: P(`node_modules/@oh-my-opencode/${v}`), link: `../../plugins/vendor/${v}` })

  return { plan, excluded, problems, depRanges, declaredBy }
}

/**
 * A7 candidate-verification helpers: the dependency face is not only NAME-pinned
 * (batch 1) — the store copy must carry the version its directory promises, and
 * the source lockfile must carry a real integrity token for it.
 */
export function lockStanzas(lockText, name, version) {
  const lines = lockText.split('\n')
  const key = `  ${name}@${version}:`
  const out = []
  for (let i = 0; i < lines.length; i++) {
    if (lines[i] !== key) continue
    let j = i + 1
    for (; j < lines.length; j++) { if (lines[j].trim() !== '' && !/^\s{4}/.test(lines[j])) break }
    out.push(lines.slice(i, j).join('\n'))
  }
  return out
}
export function storeContent({ storeDir, entry, name }) {
  const pkgPath = join(storeDir, entry, 'node_modules', name, 'package.json')
  if (!existsSync(pkgPath)) return { problem: `dependency ${name}: store entry ${entry} has no node_modules/${name}/package.json — nothing to content-verify` }
  let pkg
  try { pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) } catch (e) { return { problem: `dependency ${name}: store entry ${entry} has an unreadable package.json (${String((e && e.message) ?? e)})` } }
  const files = walkDir(storeDir, `${entry}/node_modules/${name}`).sort()
  const digest = createHash('sha256')
  for (const f of files) digest.update(f).update('\0').update(readFileSync(join(storeDir, entry, 'node_modules', name, f)))
  return { name: pkg.name, version: pkg.version, fileCount: files.length, contentSha256: digest.digest('hex') }
}

/** ── third-party materialization, bound to the source commit's lockfile ────── */
export function planThirdParty({ storeDir, lockText, productPrefix = '' }) {
  const plan = []
  const problems = []
  const info = []
  const P = (p) => (productPrefix ? `${productPrefix}/${p}` : p)
  let storeEntries = []
  try { storeEntries = readdirSync(storeDir) } catch { problems.push(`dependency store: ${storeDir} is not readable (run pnpm install first, or pass --store)`) }
  for (const name of THIRD_PARTY) {
    const found = storeEntries.filter((d) => d.startsWith(`${name}@`)).sort()
    if (found.length !== 1) { problems.push(`dependency ${name}: expected exactly one ${storeDir}/${name}@<ver> entry, found ${found.length ? found.join(', ') : 'none'}`); continue }
    const version = found[0].slice(name.length + 1)
    if (!lockText.includes(`\n  ${name}@${version}:`)) problems.push(`dependency ${name}@${version} is not pinned by the source commit's pnpm-lock.yaml (the materialized copy would be version-drift)`)
    const stanzas = lockStanzas(lockText, name, version)
    const withIntegrity = stanzas.filter((t) => /integrity:\s*sha512-[A-Za-z0-9+/=]+/.test(t))
    if (!withIntegrity.length) problems.push(`dependency ${name}@${version}: the source lockfile names it but carries no \`resolution: {integrity: sha512-…}\` token — the materialized copy cannot be content-verified against the candidate`)
    const content = storeContent({ storeDir, entry: found[0], name })
    if (content.problem) problems.push(content.problem)
    else {
      if (content.name !== name || content.version !== version) problems.push(`dependency ${name}: store entry ${found[0]} declares name="${content.name}" version="${content.version}" in its own package.json — the store content does not match the directory pin (contaminated store)`)
      info.push({ name, version, form: 'materialized-from-pnpm-store', storeEntry: found[0], declaredName: content.name, declaredVersion: content.version, fileCount: content.fileCount, contentSha256: content.contentSha256, lockStanzaSha256: sha256(Buffer.from(stanzas.join('\n'), 'utf8')), lockedStanzas: stanzas.length })
    }
    for (const f of walkDir(storeDir, `${found[0]}/node_modules/${name}`)) plan.push({ path: P(`node_modules/${name}/${f}`), diskPath: join(storeDir, found[0], 'node_modules', name, f) })
  }
  return { plan, problems, info }
}
function walkDir(root, sub) {
  const out = []
  const base = join(root, sub)
  const rec = (d, rel) => {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (SKIP_DIR_NAMES.has(e.name)) continue
      const r = rel ? `${rel}/${e.name}` : e.name
      if (e.isDirectory()) rec(join(d, e.name), r)
      else if (e.isFile()) out.push(r)
      else if (e.isSymbolicLink()) { /* a store package never legitimately contains links */ }
    }
  }
  if (existsSync(base)) rec(base, '')
  return out
}

/** ── scans ─────────────────────────────────────────────────────────────────── */
export function scanSecrets(files) {
  const hits = []
  for (const { path, content } of files) {
    for (const [id, re] of SECRET_FILE_PATTERNS) if (re.test(path)) hits.push({ path, pattern: id, kind: 'filename' })
    const text = content.toString('utf8')
    if (text.includes('\u0000')) continue // binary: pattern matching would be noise
    for (const [id, re] of SECRET_PATTERNS) {
      const m = re.exec(text)
      if (m) hits.push({ path, pattern: id, kind: 'content', at: text.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40).replace(/\s+/g, ' ') })
    }
  }
  return hits
}
export function scanLocalPaths(files, roots) {
  const hits = []
  for (const { path, content } of files) {
    const text = content.toString('utf8')
    for (const root of roots.filter(Boolean)) if (text.includes(root)) hits.push({ path, root })
  }
  return hits
}
/** Hygiene: no dev-time face may appear in the artifact (fail-loud, named). */
export function assertHygiene(paths) {
  const bad = []
  for (const p of paths) {
    if (/(^|\/)\.omo(\/|$)/.test(p)) bad.push(`${p}: .omo evidence/dist path`)
    if (p !== 'node_modules' && !p.startsWith('node_modules/') && /(^|\/)node_modules(\/|$)/.test(p)) bad.push(`${p}: nested node_modules (install artifact, never content)`)
    if (p !== 'node_modules/@oh-my-opencode' && p.startsWith('node_modules/') && !THIRD_PARTY.some((d) => p === `node_modules/${d}` || p.startsWith(`node_modules/${d}/`)) && !p.startsWith('node_modules/@oh-my-opencode/')) bad.push(`${p}: node_modules entry outside the declared production deps`)
    if (DEV_TEST_PATH.test(p) && !isVendorPath(p) && !p.startsWith('node_modules/')) bad.push(`${p}: dev-time test path outside the vendor payload`)
    for (const [id, re] of SECRET_FILE_PATTERNS) if (re.test(p)) bad.push(`${p}: secret-looking filename (${id})`)
  }
  return bad
}

/** ── deterministic USTAR writer ────────────────────────────────────────────── */
function ustarHeader({ name, mode, size, mtime, typeFlag, linkName }) {
  let short = name
  let prefix = ''
  if (Buffer.byteLength(name, 'utf8') > 100) {
    let cut = -1
    for (let i = name.length - 1; i > 0; i--) if (name[i] === '/') { cut = i; break }
    if (cut < 0 || Buffer.byteLength(name.slice(0, cut), 'utf8') > 155 || Buffer.byteLength(name.slice(cut + 1), 'utf8') > 100) {
      throw new Error(`USTAR cannot encode path (${name.length} chars) with its prefix/name split: ${name}`)
    }
    prefix = name.slice(0, cut); short = name.slice(cut + 1)
  }
  const h = Buffer.alloc(512)
  const put = (s, off, len) => h.write(s, off, 'utf8')
  put(short, 0, 100); put(prefix, 345, 155)
  put(mode.toString(8).padStart(7, '0') + '\0', 100, 8)
  put('0000000\0', 108, 8); put('0000000\0', 116, 8)
  put(size.toString(8).padStart(11, '0') + '\0', 124, 12)
  put(mtime.toString(8).padStart(11, '0') + '\0', 136, 12)
  put('        ', 148, 8)
  put(typeFlag, 156, 1); put(linkName, 157, 100)
  put('ustar\0', 257, 6); put('00', 263, 2)
  put('', 265, 32); put('', 297, 32)
  put('0000000\0', 329, 8); put('0000000\0', 337, 8)
  let sum = 0
  for (const b of h) sum += b
  put(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8)
  return h
}
export function tarFromEntries(entries, { epochSeconds }) {
  const chunks = []
  const records = []
  for (const e of entries) {
    const type = e.link !== undefined ? '2' : (e.isDir ? '5' : '0')
    const size = e.isDir || e.link !== undefined ? 0 : e.content.length
    const mode = e.link !== undefined ? 0o777 : e.isDir ? 0o755 : (e.mode & 0o111 ? 0o755 : 0o644)
    const header = ustarHeader({ name: e.path, mode, size, mtime: epochSeconds, typeFlag: type, linkName: e.link ?? '' })
    chunks.push(header)
    if (size) { chunks.push(e.content); if (size % 512) chunks.push(Buffer.alloc(512 - (size % 512))) }
    records.push({ path: e.path, type: type === '2' ? 'symlink' : type === '5' ? 'dir' : 'file', size, mode, sha256: size ? sha256(e.content) : null, link: e.link ?? null })
  }
  chunks.push(Buffer.alloc(1024))
  return { tar: Buffer.concat(chunks), records }
}
function crc32(buf) {
  let c, table = crc32.table ?? (crc32.table = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c } return t })())
  let crc = -1
  for (const b of buf) crc = (crc >>> 8) ^ table[(crc ^ b) & 0xff]
  return (crc ^ -1) >>> 0
}
/** Hand-written gzip frame: no name, MTIME=0, XFL=0, OS=0xff → byte-stable. */
export function gzipStable(buf, level = 9) {
  const deflated = deflateRawSync(buf, { level })
  const head = Buffer.from([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 0xff])
  const tail = Buffer.alloc(8)
  tail.writeUInt32LE(crc32(buf), 0); tail.writeUInt32LE(buf.length >>> 0, 4)
  return Buffer.concat([head, deflated, tail])
}
export function parseTar(tarBuf) {
  const out = []
  let off = 0
  const field = (base, o, n) => tarBuf.subarray(base + o, base + o + n).toString('utf8').replace(/\0.*$/s, '')
  while (off + 512 <= tarBuf.length) {
    const h = tarBuf.subarray(off, off + 512)
    if (h.every((b) => b === 0)) break
    const name = field(off, 0, 100), prefix = field(off, 345, 155)
    const size = parseInt(field(off, 124, 12) || '0', 8)
    const typeFlag = String.fromCharCode(tarBuf[off + 156] ?? 48)
    const linkName = field(off, 157, 100)
    const mode = parseInt(field(off, 100, 8) || '0', 8)
    const full = prefix ? `${prefix}/${name}` : name
    const body = tarBuf.subarray(off + 512, off + 512 + size)
    const mtime = parseInt(field(off, 136, 12) || '0', 8)
    out.push({ path: full, type: typeFlag === '2' ? 'symlink' : typeFlag === '5' ? 'dir' : 'file', size, mode, mtime, link: linkName || null, sha256: size ? sha256(body) : null })
    off += 512 + Math.ceil(size / 512) * 512
  }
  return out
}

/**
 * A5: an epoch is chosen by PRESENCE, never by truthiness — `--epoch 0` and
 * SOURCE_DATE_EPOCH=0 are legitimate (the Unix epoch) and must be recorded as
 * such, while an empty/NaN/decimal/negative/unsafe value is a named failure.
 */
export function parseEpochValue(raw, source) {
  const text = String(raw).trim()
  if (text === '') throw new Error(`${source}: empty value (pass a non-negative integer of seconds, or omit the option entirely)`)
  if (!/^-?\d+$/.test(text)) throw new Error(`${source}: "${text}" is not an integer number of seconds`)
  const n = Number(text)
  if (n < 0) throw new Error(`${source}: ${text} is negative (tar mtimes cannot be negative)`)
  if (!Number.isSafeInteger(n)) throw new Error(`${source}: ${text} exceeds the safe integer range`)
  return n
}
export function resolveEpoch({ cli = null, env = null, fallbackSeconds }) {
  if (cli !== null && cli !== undefined) { const n = typeof cli === 'number' ? cli : parseEpochValue(cli, '--epoch'); if (!Number.isSafeInteger(n) || n < 0) throw new Error(`--epoch: ${n} is not a non-negative safe integer`); return { epochSeconds: n, source: '--epoch' } }
  if (env !== null && env !== undefined) return { epochSeconds: parseEpochValue(env, 'SOURCE_DATE_EPOCH'), source: 'SOURCE_DATE_EPOCH' }
  if (!Number.isSafeInteger(fallbackSeconds) || fallbackSeconds < 0) throw new Error(`source commit time ${fallbackSeconds} is not a usable normalized epoch`)
  return { epochSeconds: fallbackSeconds, source: 'source-commit-committer-time' }
}

/** ── the build ─────────────────────────────────────────────────────────────── */
export function build(opts = {}) {
  const repoRoot = resolve(opts.repoRoot ?? process.cwd())
  const outDir = resolve(opts.outDir ?? join(repoRoot, '.omo', 'dist'))
  const storeDir = resolve(opts.storeDir ?? join(repoRoot, 'node_modules', '.pnpm'))
  const src = opts.src ?? openSource({ repoRoot, commit: opts.commit })
  const { plan, excluded, problems: planProblems } = planClosure({ repoRoot, src })
  const lockText = src.exists('pnpm-lock.yaml') ? src.read('pnpm-lock.yaml').toString('utf8') : ''
  if (!lockText) planProblems.push('lockfile: the source has no pnpm-lock.yaml to bind the materialized deps to')
  const tp = planThirdParty({ storeDir, lockText })
  // A1: the working-tree source enumerates the git INDEX but reads worktree bytes,
  // so a dirty tree would ship uncommitted bytes under a frozen commit's name.
  // Release builds bind a commit (`--commit`); worktree mode stays for the API /
  // inspection, and a dirty tree is a NAMED failure, never a `-dirty` relabel.
  const bindingProblems = src.mode === 'worktree' && src.dirty
    ? [`source binding: working-tree mode on a DIRTY tree — uncommitted tracked bytes would ship under the name of commit ${src.shortCommit}; a release build must pass --commit <sha> (worktree mode is kept for the API and refuses dirty trees; untracked files are never enumerated either)`]
    : []
  const problems = [...bindingProblems, ...planProblems, ...tp.problems]

  const version = (src.exists('package.json') ? JSON.parse(src.read('package.json').toString('utf8')).version : null) ?? '0.0.0'
  const wrap = `oh-my-opendsh-${version}-${src.shortCommit}`
  const entries = plan.map((e) => ({ ...e, path: `${wrap}/${e.path}` }))
  const tpEntries = tp.plan.map((e) => ({ ...e, path: `${wrap}/${e.path}` }))
  const all = [...entries, ...tpEntries]
  for (const e of all) if (e.diskPath) e.content = readFileSync(e.diskPath)
  else if (e.srcPath) e.content = src.read(e.srcPath)

  const devFaceLeaks = all.filter((e) => e.srcPath && EXCLUDE_TOP.some((t) => e.srcPath === t || e.srcPath.startsWith(`${t}/`)))
  if (devFaceLeaks.length) return { ok: false, problems: devFaceLeaks.slice(0, 10).map((l) => `closure rule: ${l.srcPath} is sourced from the excluded dev-time face ${EXCLUDE_TOP.find((t) => l.srcPath === t || l.srcPath.startsWith(`${t}/`))}`), excluded, counts: null }
  const hygiene = assertHygiene(all.map((e) => e.path.slice(wrap.length + 1)))
  const exceptions = opts.secretExceptions ?? SECRET_EXCEPTIONS
  const secretHits = scanSecrets(all.filter((e) => e.content !== undefined)).map((h) => ({ ...h, path: h.path.slice(wrap.length + 1) }))
  const usedExceptions = new Set()
  const secrets = secretHits.filter((h) => {
    const i = exceptions.findIndex((x) => x.path === h.path && x.pattern === h.pattern)
    if (i >= 0) { usedExceptions.add(i); return false }
    return true
  })
  const staleExceptions = exceptions.map((x, i) => ({ x, i })).filter(({ i }) => !usedExceptions.has(i)).map(({ x }) => `secret exception ${x.path}:${x.pattern} is declared but no longer matches — a stale exception is a lying manifest`)
  const localHits = scanLocalPaths(all.filter((e) => e.content !== undefined), [repoRoot, process.env.HOME, process.env.DSH_HOME].filter(Boolean))
  if (problems.length) return { ok: false, problems, excluded, counts: null }
  if (hygiene.length) return { ok: false, problems: hygiene.map((h) => `hygiene: ${h}`), excluded, counts: null }
  if (secrets.length) return { ok: false, problems: [...secrets.map((s) => `secret scan: ${s.path} matched ${s.pattern} (${s.kind})`), ...staleExceptions], excluded, counts: null }
  if (localHits.length) return { ok: false, problems: localHits.map((h) => `local-path scan: ${h.path} embeds ${h.root} (the artifact must carry no local-machine absolute path)`), excluded, counts: null }
  if (staleExceptions.length) return { ok: false, problems: staleExceptions, excluded, counts: null }

  let epoch
  try { epoch = resolveEpoch({ cli: opts.epochSeconds ?? null, env: opts.sourceDateEpoch ?? (process.env.SOURCE_DATE_EPOCH ?? null), fallbackSeconds: src.epochSeconds }) }
  catch (e) { return { ok: false, problems: [`epoch: ${String((e && e.message) ?? e)}`], excluded, counts: null } }
  const epochSeconds = epoch.epochSeconds
  // Stage, so the vendor-integrity hook runs on the real tree (and so the tar
  // walk sees exactly one source of truth).
  const staging = opts.stagingDir ?? join(outDir, `.staging-${src.shortCommit}-${process.pid}-${++stagingSeq}`)
  rmSync(staging, { recursive: true, force: true })
  mkdirSync(join(staging, wrap), { recursive: true })
  const dirPaths = new Set()
  const stageEntries = []
  for (const e of all) {
    let p = dirname(e.path)
    while (p && p !== '.') { dirPaths.add(p); p = dirname(p) }
    const abs = join(staging, e.path)
    mkdirSync(dirname(abs), { recursive: true })
    if (e.link !== undefined) { e.mode = 0o777; symlinkSync(e.link, abs) }
    else {
      // Mode policy: repo-side files take the mode git RECORDED (identical in
      // worktree and commit mode, so the two modes agree byte-for-byte);
      // materialized dep files take the store's exec bit.
      const exec = e.srcPath ? src.modeOf(e.srcPath) === '100755' : !!(e.diskPath && (statSync(e.diskPath).mode & 0o111))
      e.mode = exec ? 0o755 : 0o644
      writeFileSync(abs, e.content, { mode: e.mode })
    }
    stageEntries.push(e)
  }
  // vendor integrity hook (the T2 baseline: checked=425 · violations=0)
  let vendorHook = null
  // B2-4: the gate that certifies an artifact must be the gate the SOURCE carries.
  // The bytes come from the (frozen) source and that exact byte copy — not the
  // worktree file — is what gets executed, so planting a weak gate in the
  // worktree and restoring it later cannot bless an artifact. The sha256 of the
  // executed bytes lands in the manifest, and verifyCandidate re-checks it.
  const HOOK_REPO_PATH = 'scripts/vendor-manifest.mjs'
  let hookBytes = null
  let hookOrigin = null
  if (src.exists(HOOK_REPO_PATH)) { hookBytes = src.read(HOOK_REPO_PATH); hookOrigin = src.mode === 'commit' ? `commit ${src.shortCommit}` : 'working tree' }
  else if (existsSync(join(repoRoot, 'scripts', 'vendor-manifest.mjs'))) { hookBytes = readFileSync(join(repoRoot, 'scripts', 'vendor-manifest.mjs')); hookOrigin = 'working tree (fallback: not in the source listing)' }
  if (hookBytes === null) return { ok: false, problems: [`vendor hook: ${HOOK_REPO_PATH} absent from the source — the signed-inventory gate cannot be skipped silently`], excluded, counts: null }
  if (opts.skipVendorHook !== true) {
    const hookDir = mkdtempSync(join(tmpdir(), 'omo-vendor-hook-'))
    const hookPath = join(hookDir, 'vendor-manifest.mjs')
    let r
    try {
      writeFileSync(hookPath, hookBytes)
      r = spawnSync(process.execPath, [hookPath, '--root', join(staging, wrap), 'plugins/vendor/team-core', 'plugins/vendor/lsp-core', 'plugins/vendor/mcp-stdio-core', 'plugins/vendor/prompts-team', 'plugins/vendor/shared-skills'], { encoding: 'utf8' })
    } finally { try { rmSync(hookDir, { recursive: true, force: true }) } catch { /* best effort */ } }
    vendorHook = { script: HOOK_REPO_PATH, scriptSource: hookOrigin, scriptSha256: sha256(hookBytes), rc: r.status, tail: (r.stdout ?? '').trim().split('\n').slice(-1)[0] ?? '' }
    if (r.status !== 0) return { ok: false, problems: [`vendor hook rc=${r.status}: ${vendorHook.tail}`], excluded, counts: null, vendorHook }
  }

  // Deterministic entry order: dirs (synthesized, then sorted), then files/links.
  const dirEntries = [...dirPaths].sort().map((path) => ({ path, isDir: true, mode: 0o755 }))
  const leafEntries = stageEntries.slice().sort((a, b) => (a.path < b.path ? -1 : 1))
  const { tar, records } = tarFromEntries([...dirEntries, ...leafEntries], { epochSeconds })
  const gz = gzipStable(tar)
  mkdirSync(outDir, { recursive: true })
  const artifactName = `${wrap}.tar.gz`
  const artifactPath = join(outDir, artifactName)
  writeFileSync(artifactPath, gz)
  const productFiles = records.map((r) => ({ ...r, path: r.path.slice(wrap.length + 1) })).filter((r) => r.path !== '')
  const manifest = {
    schema: 'omo-release-artifact/v1',
    product: { name: 'oh-my-opendsh', version, artifactDir: wrap },
    source: { mode: src.mode, commit: src.commit, shortCommit: src.shortCommit, dirtyWorktree: src.dirty, commitCommitterISO: src.commitCommitterISO },
    normalized: { epochSeconds, epochSource: epoch.source, timestampPolicy: 'every tar mtime and this manifest timestamp derive from ONE normalized epoch; uid/gid 0; uname/gname empty; entries sorted by path; modes 0755 dir / 0755 exec-file / 0644 file / 0777 symlink; gzip frame has MTIME=0 XFL=0 OS=0xff' },
    builtAtISO: new Date(epochSeconds * 1000).toISOString(),
    closure: {
      plugins: PLUGINS, vendors: VENDORS, thirdParty: tp.info,
      decisions: [
        'O3: one product artifact, @oh-my-opendsh/omo-* stay internal module names (plan §5.1)',
        'vendor trees stay byte-complete under plugins/vendor/, SIBLING of the plugins (T2 §3.3 relative-resource coupling)',
        'vendor packages keep their @oh-my-opencode/* names via product-relative node_modules links (T2 §3.1 workspace:* replacement)',
        'zod + undici materialized from the pnpm store and version-bound to the source commit pnpm-lock.yaml (T2 §3.5)',
        '@deepseek-ai/dsh-mcp-client NOT packaged: it is dsh-bundled, mounting it here would create a second owner (T2 §3.8)',
        'plugins ship TS (no build step): dsh 0.2.2-rc.2 loads them via Node 24 type-stripping (T2 §3.6)',
        'the omo-lsp row keeps `cwd: !!js process.cwd()` with a product-relative args path: boot from the artifact root, or the LSP row degrades silently (T2 §3.4, open item)',
      ],
    },
    // A10: counts are computed from the SAME product-relative list as files[], so
    // an auditor can re-add the list and land on the numbers; the single top-level
    // directory of the tarball is registered separately (not in files[], not counted).
    root: { path: wrap, type: 'dir', mode: 0o755, note: 'the tarball\'s single top-level directory; implied by product.artifactDir, deliberately absent from files[] and from counts' },
    counts: {
      files: productFiles.filter((r) => r.type === 'file').length,
      dirs: productFiles.filter((r) => r.type === 'dir').length,
      symlinks: productFiles.filter((r) => r.type === 'symlink').length,
      totalBytes: productFiles.reduce((a, r) => a + r.size, 0),
      vendorHookChecked: vendorHook ? vendorHook.tail : 'skipped',
    },
    excluded: excluded.sort((a, b) => (a.path < b.path ? -1 : 1)),
    vendorHook,
    secretScan: { filesScanned: all.filter((e) => e.content !== undefined).length, rawHits: secretHits.length, undeclaredHits: secrets.length, exceptionsApplied: usedExceptions.size, localPathHits: localHits.length, declaredExceptions: exceptions },
    tarSha256: sha256(tar),
    artifactSha256: sha256(gz),
    artifact: artifactName,
    pathBasis: 'every files[].path is PRODUCT-RELATIVE; the tarball wraps each one under product.artifactDir/',
    files: productFiles,
  }
  const manifestPath = join(outDir, `${artifactName}.manifest.json`)
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
  if (opts.keepStaging !== true) rmSync(staging, { recursive: true, force: true })
  return { ok: true, artifactPath, manifestPath, manifest, excluded, vendorHook, staging }
}

/** Light re-verification of a built artifact (no unpack, no boot). */
export function verify({ manifestPath }) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const problems = []
  let tarGz
  try { tarGz = readFileSync(join(dirname(manifestPath), manifest.artifact)) }
  catch (e) { return { ok: false, problems: [`artifact file ${manifest.artifact} is not readable next to the manifest: ${String((e && e.message) ?? e)}`], counts: { files: 0, dirs: 0, symlinks: 0 } } }
  if (sha256(tarGz) !== manifest.artifactSha256) problems.push(`artifact sha256 mismatch: recorded ${manifest.artifactSha256}`)
  let parsed
  try { parsed = parseTar(gunzipSync(tarGz)) } catch (e) { return { ok: false, problems: [...problems, `artifact is not readable as gzip+ustar: ${String((e && e.message) ?? e)}`], counts: { files: 0, dirs: 0, symlinks: 0 } } }
  if (sha256(gunzipSync(tarGz)) !== manifest.tarSha256) problems.push('inner tar sha256 mismatch')
  const strip = (p) => (p === manifest.product.artifactDir ? '' : p.startsWith(`${manifest.product.artifactDir}/`) ? p.slice(manifest.product.artifactDir.length + 1) : p)
  const key = (r) => `${r.type} ${strip(r.path)} ${r.mode} ${r.size} ${r.sha256 ?? '-'} ${r.link ?? '-'}`
  const a = parsed.filter((r) => strip(r.path) !== '').map(key).sort()
  const b = manifest.files.map((r) => `${r.type} ${r.path} ${r.mode} ${r.size} ${r.sha256 ?? '-'} ${r.link ?? '-'}`).sort()
  const missing = b.filter((x) => !a.includes(x))
  const extra = a.filter((x) => !b.includes(x))
  if (missing.length) problems.push(`manifest lists ${missing.length} entr(ies) absent/unfaithful in the tarball, first: ${missing[0]}`)
  if (extra.length) problems.push(`tarball carries ${extra.length} entr(ies) not in the manifest, first: ${extra[0]}`)
  const tops = new Set(parsed.map((r) => r.path.split('/')[0]))
  if (tops.size !== 1 || [...tops][0] !== manifest.product.artifactDir) problems.push(`tarball is not wrapped in exactly one root directory ${manifest.product.artifactDir} (found: ${[...tops].slice(0, 5).join(', ')})`)
  const listed = { files: 0, dirs: 0, symlinks: 0, totalBytes: 0 }
  for (const r of manifest.files) { if (r.type === 'file') listed.files++; else if (r.type === 'dir') listed.dirs++; else if (r.type === 'symlink') listed.symlinks++; listed.totalBytes += r.size }
  for (const k of ['files', 'dirs', 'symlinks', 'totalBytes']) if (listed[k] !== manifest.counts[k]) problems.push(`counts.${k} says ${manifest.counts[k]} but files[] holds ${listed[k]} (audit bases disagree)`)
  const tarBody = { files: 0, dirs: 0, symlinks: 0 }
  for (const r of parsed) { const p = strip(r.path); if (p === '') continue; if (r.type === 'file') tarBody.files++; else if (r.type === 'dir') tarBody.dirs++; else if (r.type === 'symlink') tarBody.symlinks++ }
  for (const k of ['files', 'dirs', 'symlinks']) if (tarBody[k] !== manifest.counts[k]) problems.push(`counts.${k} says ${manifest.counts[k]} but the tarball carries ${tarBody[k]} (root directory excluded)`)
  const hygiene = assertHygiene(parsed.map((r) => strip(r.path)))
  for (const h of hygiene) problems.push(`hygiene: ${h}`)
  return { ok: problems.length === 0, problems, counts: { files: parsed.filter((r) => r.type === 'file').length, dirs: parsed.filter((r) => r.type === 'dir').length, symlinks: parsed.filter((r) => r.type === 'symlink').length } }
}

/**
 * A7 candidate verification: the artifact is re-derived from the FROZEN commit
 * and every dependency/gate input is content-checked, not merely name-checked.
 * Read-only with respect to the repo (it writes only into its own outDir).
 */
export function verifyCandidate({ repoRoot, commit, manifestPath, storeDir, outDir, secretExceptions }) {
  const repo = resolve(repoRoot ?? process.cwd())
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const problems = []
  let full
  try { full = git(repo, ['rev-parse', '--verify', `${commit}^{commit}`]).trim() }
  catch (e) { return { ok: false, problems: [`candidate: cannot resolve ${commit}: ${String((e && e.message) ?? e)}`], report: null } }
  if (manifest.source.mode !== 'commit' || manifest.source.commit !== full) problems.push(`candidate binding: the manifest was built from ${manifest.source.mode} ${manifest.source.shortCommit}, but the candidate is ${full.slice(0, 7)} — re-build from the candidate before publishing`)
  const src = openSource({ repoRoot: repo, commit: full })
  const hookRepoPath = 'scripts/vendor-manifest.mjs'
  let hookCommit = null
  try { hookCommit = src.read(hookRepoPath) } catch { problems.push(`candidate gate: ${hookRepoPath} is absent from ${full.slice(0, 7)} — the signed-inventory gate is not part of the candidate`) }
  const hookWorkPath = join(repo, 'scripts', 'vendor-manifest.mjs')
  const hookWork = existsSync(hookWorkPath) ? readFileSync(hookWorkPath) : null
  if (hookCommit && hookWork && sha256(hookCommit) !== sha256(hookWork)) problems.push(`candidate gate drift: ${hookRepoPath} at the candidate is sha256 ${sha256(hookCommit).slice(0, 12)}, the installed copy is ${sha256(hookWork).slice(0, 12)} — the gate that certified this candidate is not the gate that is installed`)
  const store = resolve(storeDir ?? join(repo, 'node_modules', '.pnpm'))
  const report = { commit: full, hookCommitSha256: hookCommit ? sha256(hookCommit) : null, hookWorktreeSha256: hookWork ? sha256(hookWork) : null, thirdParty: [] }
  // B2-4: the manifest must vouch for the gate bytes that actually ran. R1
  // follow-up: the check is UNCONDITIONAL, so a manifest whose vendorHook block is
  // missing entirely (only reachable through the API's skipVendorHook) is also
  // fail-closed — there is no verification path that certifies an un-witnessed gate.
  report.manifestHookSha256 = manifest.vendorHook?.scriptSha256 ?? null
  if (!manifest.vendorHook?.scriptSha256) problems.push(`candidate gate: the manifest records no vendorHook.scriptSha256 — nothing proves which gate bytes certified this artifact; re-build it from ${full.slice(0, 7)} so the executed gate is auditable (a manifest built with the API's skipVendorHook is never certifiable here)`)
  else if (hookCommit && manifest.vendorHook.scriptSha256 !== sha256(hookCommit)) problems.push(`candidate gate drift: the manifest executed gate bytes ${manifest.vendorHook.scriptSha256.slice(0, 12)} but ${full.slice(0, 7)} carries ${sha256(hookCommit).slice(0, 12)} — a weaker gate blessed this artifact`)
  // B2-6: secret-scan exceptions are OPERATOR AUTHORIZATION granted at build
  // time (each names path + pattern + reason). A re-derivation may not silently
  // widen or narrow them: the declared sets must agree exactly.
  const normExc = (list) => new Set((list ?? []).map((x) => `${x?.path ?? '<unparsed>'}|${x?.pattern ?? '<unparsed>'}|${x?.reason ?? ''}`))
  const labelExc = (k) => k.split('|').slice(0, 2).join(':')
  const manifestExc = normExc(manifest.secretScan?.declaredExceptions)
  const authorizedExc = normExc(secretExceptions === undefined ? SECRET_EXCEPTIONS : secretExceptions)
  for (const k of [...authorizedExc].filter((x) => !manifestExc.has(x)).sort()) problems.push(`candidate exceptions: ${labelExc(k)} is authorized for this re-derivation but was NOT declared in the manifest — an exception added after the candidate is authorization the candidate never granted (declare it at build time, with its reason, or drop it)`)
  for (const k of [...manifestExc].filter((x) => !authorizedExc.has(x)).sort()) problems.push(`candidate exceptions: ${labelExc(k)} was declared by the manifest but is not in the authorized set used now — the audit trail changed under the candidate; re-derive with the same explicit exceptions`)
  report.declaredExceptions = { manifest: [...manifestExc].map(labelExc).sort(), authorized: [...authorizedExc].map(labelExc).sort() }
  const lockText = (() => { try { return src.read('pnpm-lock.yaml').toString('utf8') } catch { return '' } })()
  for (const d of manifest.closure.thirdParty ?? []) {
    const row = { name: d.name, version: d.version, storeEntry: d.storeEntry }
    const content = d.storeEntry ? storeContent({ storeDir: store, entry: d.storeEntry, name: d.name }) : { problem: `dependency ${d.name}: the manifest records no store entry` }
    if (content.problem) problems.push(`candidate store: ${content.problem}`)
    else {
      Object.assign(row, { declaredName: content.name, declaredVersion: content.version, contentSha256: content.contentSha256, fileCount: content.fileCount })
      if (content.name !== d.name || content.version !== d.version) problems.push(`candidate store: ${d.storeEntry} declares name="${content.name}" version="${content.version}" but the manifest froze ${d.name}@${d.version} — the store content was changed after the candidate was built`)
      if (d.contentSha256 && content.contentSha256 !== d.contentSha256) problems.push(`candidate store: ${d.name}@${d.version} content sha256 is ${content.contentSha256.slice(0, 12)} now, the candidate recorded ${d.contentSha256.slice(0, 12)} — dependency bytes drifted`)
    }
    const stanzas = lockStanzas(lockText, d.name, d.version)
    row.lockStanzas = stanzas.length
    row.lockStanzaSha256 = sha256(Buffer.from(stanzas.join('\n'), 'utf8'))
    if (!stanzas.length) problems.push(`candidate lockfile: ${d.name}@${d.version} is no longer pinned by ${full.slice(0, 7)}'s pnpm-lock.yaml`)
    else if (!stanzas.some((t) => /integrity:\s*sha512-[A-Za-z0-9+/=]+/.test(t))) problems.push(`candidate lockfile: ${d.name}@${d.version} lost its integrity token in the candidate's pnpm-lock.yaml`)
    else if (d.lockStanzaSha256 && row.lockStanzaSha256 !== d.lockStanzaSha256) problems.push(`candidate lockfile: the ${d.name}@${d.version} stanza changed (${d.lockStanzaSha256.slice(0, 12)} -> ${row.lockStanzaSha256.slice(0, 12)}) — integrity/dependencies were edited after the candidate`)
    report.thirdParty.push(row)
  }
  // B2-5: re-derivation writes to an OS temp dir by default and is removed
  // afterwards; only an explicit --out leaves bytes behind, and never inside the
  // release directory the verification is supposed to treat as read-only.
  const explicitOut = outDir !== undefined
  const recheckDir = explicitOut ? resolve(outDir) : mkdtempSync(join(tmpdir(), 'omo-candidate-recheck-'))
  report.recheckDir = recheckDir
  report.recheckKept = explicitOut
  let rebuilt
  try { rebuilt = build({ repoRoot: repo, commit: full, storeDir: store, outDir: recheckDir, ...(secretExceptions === undefined ? {} : { secretExceptions }) }) }
  finally { if (!explicitOut) { try { rmSync(recheckDir, { recursive: true, force: true }) } catch { /* best effort */ } } }
  if (!rebuilt.ok) problems.push(`candidate rebuild failed: ${(rebuilt.problems ?? []).join(' | ')}`)
  else {
    report.rebuiltArtifactSha256 = rebuilt.manifest.artifactSha256
    report.rebuiltVendorHook = rebuilt.manifest.vendorHook?.tail ?? null
    if (rebuilt.manifest.artifactSha256 !== manifest.artifactSha256) problems.push(`candidate rebuild: re-deriving from ${full.slice(0, 7)} gives ${rebuilt.manifest.artifactSha256.slice(0, 12)}, the manifest recorded ${manifest.artifactSha256.slice(0, 12)} — the candidate no longer reproduces this artifact`)
  }
  report.problems = problems
  return { ok: problems.length === 0, problems, report }
}

/**
 * prepare/publish split. prepareRelease bumps the product version, freezes the
 * candidate commit, and builds from THAT commit; dryRun writes nothing at all.
 * A dirty worktree is refused: the candidate must be exactly what gets shipped.
 */
export function prepareRelease(opts = {}) {
  const repo = resolve(opts.repoRoot ?? process.cwd())
  const version = String(opts.version ?? '')
  const problems = []
  if (!/^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$/.test(version)) problems.push(`release version: "${version}" is not a plain semver token (x.y.z[-prerelease])`)
  const head = git(repo, ['rev-parse', 'HEAD']).trim()
  const currentVersion = JSON.parse(git(repo, ['show', `${head}:package.json`]).toString('utf8')).version ?? null
  if (version && currentVersion === version) problems.push(`release version: the candidate at ${head.slice(0, 7)} is already ${version} — nothing to freeze (bump the version, or publish the existing candidate)`)
  const porcelain = git(repo, ['status', '--porcelain']).split('\n').filter((l) => l.trim() !== '')
  const dirty = porcelain.filter((l) => !/^\?\?/.test(l))
  const untracked = porcelain.filter((l) => /^\?\?/.test(l))
  // The artifact name is keyed on the CANDIDATE short sha, which only exists
  // once prepare freezes it. A dry-run must not print the parent sha in the
  // slot where a candidate sha will appear (that name could never match).
  const planned = { currentVersion, version, trackedChanges: ['package.json'], untrackedCount: untracked.length, parentCommit: head.slice(0, 7), candidateCommit: null, artifactName: version ? `oh-my-opendsh-${version}-<candidate>.tar.gz` : null, artifactNameBasis: 'the short sha of the release commit prepare creates — knowable only at freeze time' }
  const warnings = []
  if (dirty.length) warnings.push(`the worktree has ${dirty.length} tracked modification(s) (${dirty.slice(0, 3).map((d) => d.slice(3)).join(', ')}): a REAL prepare would refuse until they are committed or reverted`)
  if (untracked.length) warnings.push(`the worktree carries ${untracked.length} untracked file(s): a real prepare ignores them (they never enter the candidate), but they do make a working-tree build non-reproducible`)
  if (opts.dryRun === true) {
    warnings.push(`dry-run: ${head.slice(0, 7)} is the PRE-FREEZE PARENT — an estimate of where the candidate will sit, not the candidate itself; the candidate is the release commit prepare creates and the artifact name carries ITS short sha (<candidate> above)`)
    return { ok: problems.length === 0, problems, planned, dryRun: true, warnings }
  }
  if (dirty.length) problems.push(`prepare: the worktree has ${dirty.length} tracked modification(s) (${dirty.slice(0, 3).map((d) => d.slice(3)).join(', ')}) — a release candidate must be frozen; commit or revert them first`)
  if (problems.length) return { ok: false, problems, planned }
  const pkgRaw = git(repo, ['show', `${head}:package.json`]).toString('utf8')
  const next = pkgRaw.replace(/("version"\s*:\s*")[^"]+(")/, '$1' + version + '$2')
  if (next === pkgRaw) return { ok: false, problems: [`prepare: package.json at ${head.slice(0, 7)} has no version field to bump`], planned }
  if (next.split('\n').length !== pkgRaw.split('\n').length) return { ok: false, problems: ['prepare: the version bump would change the file shape — refusing'], planned }
  writeFileSync(join(repo, 'package.json'), next)
  const identity = ['-c', 'user.name=release-bot', '-c', 'user.email=release@invalid']
  let candidate
  try {
    git(repo, [...identity, 'add', '--', 'package.json'])
    git(repo, [...identity, 'commit', '-q', '-m', `release: ${version}`])
    candidate = git(repo, ['rev-parse', 'HEAD']).trim()
  } catch (e) {
    // Hooks are honored on purpose: this tool never passes --no-verify, so a
    // repo-side commit hook can veto the release commit. Undo our own staging.
    try { git(repo, ['reset', '-q', '--', 'package.json']); writeFileSync(join(repo, 'package.json'), git(repo, ['show', `${head}:package.json`])) } catch { /* leave the evidence as-is */ }
    return { ok: false, rolledBack: false, planned, problems: [...problems, `prepare: the release commit was refused (${String((e && e.message) ?? e).split('\n').filter(Boolean).slice(-1)[0] ?? 'git commit failed'}) — HEAD unchanged at ${head.slice(0, 7)}, package.json restored; commit hooks are NOT bypassed (no --no-verify), so fix the hook or the message and re-run prepare`] }
  }
  const candidateName = version ? `oh-my-opendsh-${version}-${candidate.slice(0, 7)}.tar.gz` : null
  const release = { stage: 'prepare', version, candidateCommit: candidate, parentCommit: head, source: 'scripts/build-release-artifact.mjs prepareRelease' }
  // B2-2: rolling back must never swallow work that appeared inside the
  // freeze→failure window. Re-verify HEAD and the tracked tree right now.
  const rollback = () => {
    let headNow = null
    try { headNow = git(repo, ['rev-parse', 'HEAD']).trim() } catch { /* unreadable HEAD counts as a mismatch */ }
    const trackedNow = git(repo, ['status', '--porcelain']).split('\n').filter((l) => l.trim() !== '' && !/^\?\?/.test(l))
    const manual = `git reset --hard ${head.slice(0, 7)} (the parent of the stuck candidate ${candidate.slice(0, 7)})`
    if (headNow !== candidate) return { rolledBack: false, rollbackNote: `prepare: NOT rolling back — HEAD is ${String(headNow).slice(0, 7)}, not the candidate ${candidate.slice(0, 7)}: the branch moved during the freeze window. Nothing was deleted; after saving what you added, finish by hand with ${manual}` }
    if (trackedNow.length) return { rolledBack: false, rollbackNote: `prepare: NOT rolling back — the tracked worktree now carries ${trackedNow.length} modification(s) (${trackedNow.slice(0, 3).map((d) => d.slice(3)).join(', ')}) that appeared after the freeze; \`reset --hard\` would delete bytes that are not the release commit. Save them first (git stash push -- <paths>) and then run ${manual}` }
    try { git(repo, [...identity, 'reset', '--hard', head]); return { rolledBack: true, rollbackNote: `prepare: the candidate ${candidate.slice(0, 7)} did not produce a shippable artifact — rolled back with \`git reset --hard ${head.slice(0, 7)}\`; the branch carries no release commit, fix the gate and re-run prepare` } }
    catch (e) { return { rolledBack: false, rollbackNote: `prepare: the rollback itself FAILED (${String((e && e.message) ?? e)}) — the candidate ${candidate.slice(0, 7)} is still HEAD; finish by hand with ${manual} (the tracked tree was re-checked clean first)` } }
  }
  // B2-1: build AND the sidecar write share one safe exit: a thrown error is
  // routed through the same rollback path as a reported gate failure.
  let built
  try {
    built = build({ ...opts, repoRoot: repo, commit: candidate })
    if (built.ok) writeFileSync(join(dirname(built.manifestPath), `${built.manifest.artifact}.release.json`), JSON.stringify(release, null, 2) + '\n')
  } catch (e) {
    built = { ok: false, problems: [`prepare: the artifact build THREW instead of reporting a gate failure — ${String((e && e.message) ?? e)} — routed through the rollback path`] }
  }
  if (!built.ok) {
    const rb = rollback()
    return { ok: false, rolledBack: rb.rolledBack, candidateCommit: candidate, parentCommit: head, planned: { ...planned, candidateCommit: candidate.slice(0, 7), artifactName: candidateName }, problems: [...(built.problems ?? []), rb.rollbackNote] }
  }
  return { ok: true, problems: [], rolledBack: false, candidateCommit: candidate, parentCommit: head, planned: { ...planned, candidateCommit: candidate.slice(0, 7), artifactName: candidateName }, release, artifactPath: built.artifactPath, manifestPath: built.manifestPath, manifest: built.manifest }
}

/** publish-stage verification, read-only: the candidate must still be HEAD, the
 *  worktree must still match it, and the artifact bytes must match the manifest. */
export function verifyPublish({ repoRoot, manifestPath }) {
  const repo = resolve(repoRoot ?? process.cwd())
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const problems = []
  const sidecar = join(dirname(manifestPath), `${manifest.artifact}.release.json`)
  const release = existsSync(sidecar) ? JSON.parse(readFileSync(sidecar, 'utf8')) : null
  // B2-3: the manifest is the audit record, so the candidate is what it binds.
  // A release plan that disagrees with it was edited (or deleted) after prepare.
  const candidate = manifest.source?.commit ?? null
  if (manifest.source.mode !== 'commit') problems.push(`publish: the artifact came from ${manifest.source.mode} mode, not a frozen commit`)
  if (!candidate) problems.push('publish: the manifest binds no source commit — there is no candidate to publish')
  if (!release) problems.push(`publish: no release plan (${manifest.artifact}.release.json) next to the manifest — prepare writes it; refusing to publish a candidate whose freeze plan is gone`)
  else if (release.candidateCommit !== candidate) problems.push(`publish: the release plan names candidate ${String(release.candidateCommit ?? '<none>').slice(0, 7)} but the manifest binds ${String(candidate ?? '<none>').slice(0, 7)} — one of them was changed after prepare; refusing to publish (re-run prepare against the candidate you mean to ship)`)
  const head = git(repo, ['rev-parse', 'HEAD']).trim()
  if (head !== candidate) problems.push(`publish: HEAD is ${head.slice(0, 7)} but the frozen candidate is ${String(candidate).slice(0, 7)} — the candidate is not the head of this branch`)
  const trackedDirty = git(repo, ['status', '--porcelain']).split('\n').filter((l) => l.trim() !== '' && !/^\?\?/.test(l))
  if (trackedDirty.length) problems.push(`publish: ${trackedDirty.length} tracked modification(s) since the candidate (${trackedDirty.slice(0, 3).map((d) => d.slice(3)).join(', ')}) — tracked content changed after prepare, refusing to publish this candidate`)
  const pkgAtCandidate = (() => { try { return JSON.parse(git(repo, ['show', `${candidate}:package.json`]).toString('utf8')).version } catch { return null } })()
  if (release?.version && pkgAtCandidate !== release.version) problems.push(`publish: the candidate's package.json version is ${pkgAtCandidate}, the release plan says ${release.version}`)
  if (manifest.product.version !== pkgAtCandidate) problems.push(`publish: the manifest version ${manifest.product.version} is not the candidate's version ${pkgAtCandidate}`)
  const artifactPath = join(dirname(manifestPath), manifest.artifact)
  if (!existsSync(artifactPath)) problems.push(`publish: artifact ${manifest.artifact} is absent next to the manifest`)
  else if (sha256(readFileSync(artifactPath)) !== manifest.artifactSha256) problems.push(`publish: artifact bytes no longer match the manifest (${manifest.artifactSha256.slice(0, 12)} expected)`)
  const cand = git(repo, ['rev-parse', '--verify', `${candidate ?? ''}^{commit}`]).trim()
  const anc = spawnSync('git', ['-C', repo, 'merge-base', '--is-ancestor', cand, head], { encoding: 'utf8' })
  if (anc.status !== 0) problems.push(`publish: the candidate ${cand.slice(0, 7)} is not an ancestor of HEAD ${head.slice(0, 7)}`)
  return { ok: problems.length === 0, problems, report: { head: head.slice(0, 7), candidate: String(candidate).slice(0, 7), version: manifest.product.version, releasePlan: release } }
}

const USAGE = 'usage: node scripts/build-release-artifact.mjs (--commit <sha> | --dry-run | --verify <manifest.json> | --verify-candidate <manifest.json> --commit <sha> | --verify-publish <manifest.json> | --prepare-release <version>) [--repo <dir>] [--out <dir>] [--epoch <non-negative-integer-seconds>] [--store <dir>] [--secret-exceptions <path:pattern,…|none>] [--keep-staging]'
function usage(msg) { process.stderr.write(`${msg}\n${USAGE}\n`) }

export function main(argv) {
  const o = { repoRoot: process.cwd(), outDir: null, commit: null, epochRaw: null, storeDir: null, keepStaging: false, dryRun: false, verifyPath: null, prepareVersion: null, verifyCandidatePath: null, verifyPublishPath: null, secretExceptionsRaw: undefined }
  const VALUE_FLAGS = new Set(['--commit', '--out', '--repo', '--epoch', '--store', '--verify', '--prepare-release', '--verify-candidate', '--verify-publish', '--secret-exceptions'])
  const BOOL_FLAGS = new Set(['--keep-staging', '--dry-run'])
  // A6: flags are validated at PARSE time — before any source read, staging
  // directory or artifact write — so a typo can never leave a half-built output.
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith('--')) { usage(`unexpected argument: ${a}`); return 2 }
    if (BOOL_FLAGS.has(a)) { if (a === '--keep-staging') o.keepStaging = true; else o.dryRun = true; continue }
    if (!VALUE_FLAGS.has(a)) { usage(`unknown flag: ${a}`); return 2 }
    const v = argv[i + 1]
    if (v === undefined || v.startsWith('--')) { usage(`${a} requires a value`); return 2 }
    i++
    if (a === '--commit') o.commit = v
    else if (a === '--out') o.outDir = v
    else if (a === '--repo') o.repoRoot = v
    else if (a === '--epoch') o.epochRaw = v
    else if (a === '--store') o.storeDir = v
    else if (a === '--prepare-release') o.prepareVersion = v
    else if (a === '--verify-candidate') o.verifyCandidatePath = v
    else if (a === '--verify-publish') o.verifyPublishPath = v
    else if (a === '--secret-exceptions') o.secretExceptionsRaw = v
    else o.verifyPath = v
  }
  // A5: an epoch (flag or env) is validated before anything is written. Presence
  // picks the channel; `0` is a legitimate value, an empty/NaN value is not.
  try {
    if (o.epochRaw !== null) parseEpochValue(o.epochRaw, '--epoch')
    if (process.env.SOURCE_DATE_EPOCH !== undefined) parseEpochValue(process.env.SOURCE_DATE_EPOCH, 'SOURCE_DATE_EPOCH')
  } catch (e) { usage(`epoch: ${String((e && e.message) ?? e)}`); return 2 }
  // D-3: `--secret-exceptions <path:pattern-id,…|none>` is the CLI twin of the
  // API parameter (the API takes {path, pattern} objects). Without the flag the
  // two registered zod exceptions remain the default; `none` declares zero.
  let secretExceptions
  if (o.secretExceptionsRaw !== undefined) {
    secretExceptions = []
    if (o.secretExceptionsRaw !== 'none') {
      for (const x of o.secretExceptionsRaw.split(',').map((v) => v.trim()).filter((v) => v !== '')) {
        const i = x.indexOf(':')
        if (i <= 0 || i === x.length - 1) { usage(`--secret-exceptions entry "${x}" must be <path>:<pattern-id>, or the literal "none" to declare no exceptions`); return 2 }
        secretExceptions.push({ path: x.slice(0, i), pattern: x.slice(i + 1) })
      }
    }
  }
  // B2-9: the modes are mutually exclusive, and the combination is rejected at
  // parse time — before any git read, any staging directory, any write.
  {
    const actions = [['--verify', o.verifyPath], ['--verify-candidate', o.verifyCandidatePath], ['--verify-publish', o.verifyPublishPath], ['--prepare-release', o.prepareVersion]].filter(([, v]) => v)
    if (actions.length > 1) { usage(`mutually exclusive actions given: ${actions.map(([f]) => f).join(', ')} — pick exactly one (a manifest is verified OR re-derived OR published OR prepared)`); return 2 }
    if (o.dryRun && (o.verifyPath || o.verifyPublishPath || o.verifyCandidatePath)) { usage(`--dry-run cannot be combined with ${o.verifyPath ? '--verify' : o.verifyPublishPath ? '--verify-publish' : '--verify-candidate'}: dry-run previews the closure and writes nothing, verification reads a manifest`); return 2 }
    if (o.dryRun && o.keepStaging) { usage('--dry-run writes nothing, so --keep-staging is meaningless with it'); return 2 }
    if (o.prepareVersion && o.commit) { usage('--prepare-release takes no --commit: it freezes its own candidate (the version-bump commit) and builds from that; passing --commit would be ignored'); return 2 }
    if ((o.verifyPath || o.verifyPublishPath) && o.commit) { usage(`${o.verifyPath ? '--verify' : '--verify-publish'} takes no --commit — the manifest already binds its candidate (to re-derive from a candidate use --verify-candidate <manifest> --commit <sha>)`); return 2 }
  }
  if (o.verifyCandidatePath || o.verifyPublishPath) {
    if (o.verifyCandidatePath && !o.commit) { usage('--verify-candidate needs the --commit <sha> it re-derives from'); return 2 }
    const r = o.verifyCandidatePath
      ? verifyCandidate({ repoRoot: resolve(o.repoRoot), commit: o.commit, manifestPath: resolve(o.verifyCandidatePath), storeDir: o.storeDir ? resolve(o.storeDir) : undefined, outDir: o.outDir ? join(resolve(o.outDir), '.candidate-recheck') : undefined, ...(secretExceptions === undefined ? {} : { secretExceptions }) })
      : verifyPublish({ repoRoot: resolve(o.repoRoot), manifestPath: resolve(o.verifyPublishPath) })
    for (const t of r.report?.thirdParty ?? []) process.stdout.write(`  store ${t.storeEntry}: name=${t.declaredName} version=${t.declaredVersion} files=${t.fileCount} content=${(t.contentSha256 ?? '').slice(0, 12)} lockStanzas=${t.lockStanzas} stanza=${(t.lockStanzaSha256 ?? '').slice(0, 12)}\n`)
    if (r.report?.hookCommitSha256) process.stdout.write(`  gate scripts/vendor-manifest.mjs: candidate=${r.report.hookCommitSha256.slice(0, 12)} worktree=${(r.report.hookWorktreeSha256 ?? '').slice(0, 12)} rebuild=${r.report.rebuiltArtifactSha256 ? r.report.rebuiltArtifactSha256.slice(0, 12) : 'n/a (rebuild refused)'}\n`)
    process.stdout.write(`${o.verifyCandidatePath ? 'candidate' : 'publish'} ${r.ok ? 'PASS' : 'FAIL'}\n`)
    for (const pr of r.problems) process.stdout.write(`  - ${pr}\n`)
    return r.ok ? 0 : 1
  }
  if (o.prepareVersion) {
    const r = prepareRelease({ repoRoot: resolve(o.repoRoot), version: o.prepareVersion, dryRun: o.dryRun, commit: o.commit ?? undefined, outDir: o.outDir ? resolve(o.outDir) : undefined, storeDir: o.storeDir ? resolve(o.storeDir) : undefined, ...(secretExceptions === undefined ? {} : { secretExceptions }) })
    process.stdout.write(`prepare${o.dryRun ? ' (dry-run: nothing written)' : ''}: version ${r.planned?.currentVersion} -> ${o.prepareVersion}  tracked change set [${(r.planned?.trackedChanges ?? []).join(', ')}]  ${o.dryRun ? `candidate (estimated, pre-freeze parent) ${r.planned?.parentCommit}` : `candidate ${r.planned?.candidateCommit}`}  artifact ${r.planned?.artifactName}\n`)
    if (r.rolledBack) process.stdout.write(`  rolled back: the frozen candidate ${r.candidateCommit?.slice(0, 7)} was reset --hard back to ${r.parentCommit?.slice(0, 7)}\n`)
    for (const w of r.warnings ?? []) process.stdout.write(`  warning: ${w}\n`)
    if (r.ok && r.artifactPath) process.stdout.write(`  BUILD OK ${r.artifactPath}\n  artifactSha256=${r.manifest.artifactSha256}\n  candidateCommit=${r.release.candidateCommit}\n`)
    for (const pr of r.problems) process.stdout.write(`  - ${pr}\n`)
    return r.ok ? 0 : 1
  }
  // A4: --verify never guesses a manifest and never falls through to a build.
  if (o.verifyPath) {
    const v = verify({ manifestPath: resolve(o.verifyPath) })
    process.stdout.write(`verify ${o.verifyPath}: ${v.ok ? 'PASS' : 'FAIL'} files=${v.counts.files} dirs=${v.counts.dirs} symlinks=${v.counts.symlinks}\n`)
    for (const pr of v.problems) process.stdout.write(`  - ${pr}\n`)
    return v.ok ? 0 : 1
  }
  // A1: a release build binds a frozen commit. Working-tree enumeration is kept
  // for the API / --dry-run inspection, and the API refuses a dirty tree.
  if (!o.dryRun && !o.commit) { usage('a release build binds a frozen commit: pass --commit <sha> (working-tree builds are API-only and fail on a dirty tree; --dry-run inspects without writing anything)'); return 2 }
  let src
  try { src = openSource({ repoRoot: resolve(o.repoRoot), commit: o.commit }) }
  catch (e) { process.stderr.write(`source error: ${String((e && e.message) ?? e)}\n`); return 1 }
  const { plan, excluded, problems } = planClosure({ repoRoot: resolve(o.repoRoot), src })
  if (o.dryRun) {
    process.stdout.write(`dry-run source=${src.mode} commit=${src.shortCommit} dirty=${src.dirty} commitTime=${src.commitCommitterISO}\n`)
    process.stdout.write(`  closure entries=${plan.length} excluded=${excluded.length} problems=${problems.length}\n`)
    for (const pr of problems) process.stdout.write(`  problem: ${pr}\n`)
    process.stdout.write(`  build plan: ${src.mode === 'commit' ? `from frozen commit ${src.commit}` : 'working tree (API-only; refuses a dirty tree)'} → ${join(o.outDir ?? join(resolve(o.repoRoot), '.omo', 'dist'), 'oh-my-opendsh-<version>-' + src.shortCommit + '.tar.gz')}\n`)
    process.stdout.write(`  (a real build needs --commit <sha>; nothing was written)\n`)
    return problems.length ? 1 : 0
  }
  const r = build({
    repoRoot: resolve(o.repoRoot), commit: o.commit, keepStaging: o.keepStaging,
    outDir: o.outDir ? resolve(o.outDir) : undefined, storeDir: o.storeDir ? resolve(o.storeDir) : undefined,
    epochSeconds: o.epochRaw === null ? null : Number(o.epochRaw),
    ...(secretExceptions === undefined ? {} : { secretExceptions }),
  })
  if (!r.ok) {
    process.stdout.write(`BUILD FAIL (${r.problems.length} problem(s))\n`)
    for (const pr of r.problems.slice(0, 40)) process.stdout.write(`  - ${pr}\n`)
    return 1
  }
  process.stdout.write(`BUILD OK ${r.artifactPath}\n  artifactSha256=${r.manifest.artifactSha256}\n  tarSha256=${r.manifest.tarSha256}\n  files=${r.manifest.counts.files} dirs=${r.manifest.counts.dirs} symlinks=${r.manifest.counts.symlinks} bytes=${r.manifest.counts.totalBytes}\n  vendorHook=${r.manifest.vendorHook?.tail ?? 'skipped'} (rc=${r.manifest.vendorHook?.rc})\n  source=${src.mode} ${src.shortCommit} dirty=${src.dirty} epoch=${r.manifest.normalized.epochSeconds} (${r.manifest.normalized.epochSource})\n  excluded=${r.manifest.excluded.length}\n  manifest=${r.manifestPath}\n`)
  return 0
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) process.exit(main(process.argv.slice(2)))
