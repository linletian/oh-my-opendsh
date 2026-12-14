#!/usr/bin/env node
// scripts/check-docs-consistency.mjs — the review-proof lint (CI gate 7 /
// release-check gate 7). Turns the human review items into machine checks so
// a release can never ship with version tokens, matrix rows, or pin lines out
// of sync. Zero cost; no harness, no LLM.
//
// Checks:
//   d01 package.json version === .omo/compat.yaml our.latest
//   d02 tag_alias === 'v<major>.<minor>' of our.latest, and the installer
//       TAG pin equals it
//   d03 both READMEs' Current Status sections mention the tag_alias
//   d04 docs/compat-matrix*.md are current (renderer --check)
//   d05 no stray probe*.txt at the repo root (they belong in
//       .omo/evidence/manual-probes/ or nowhere — .gitignore lesson)
//   d06 CHANGELOG.md (when present): top version heading equals our.latest
//   d07 the Pages `install` wrapper points at the current alias raw URL
//       (PR #1 review F2)
//   d08 EVERY live raw-URL pointer names the current alias — not just the
//       wrapper. Scoped to the raw-URL shape so historical `v0.1` prose in the
//       CHANGELOG and review records is never rewritten to match today.
//   d09 the D7 `--before` cutoffs on the two dsh install lines are WELL-SHAPED
//       and IDENTICAL (PR #9 round 2, N6). The pin is two tokens carried by two
//       files; the drift that motivated the check was ci.yml sitting on a
//       mixed-tree cutoff while compat-probe.yml claimed the same value.
//   d10 the WORKING TREE's installer carries the declaration face
//       (DECL_PATCH) and NOT the deleted .agent-presets write target —
//       content, not pointers (PR #12 review BLOCKER). Hermetic by design:
//       the remote-alias content assertion lives in release.sh step 7
//       (post-push) — anywhere pre-tag it deadlocks the release that would
//       move the alias (round-2 review).
//   d11 the tested-upper-bound SENTENCE in BOTH READMEs names the installer's
//       TESTED_MAX value (FLIP-R2 D1: the T12b flip moved TESTED_MAX to
//       0.2.2-rc.2 while both READMEs kept telling the public the bound
//       "remains 0.2.0-rc.2" — a stale install instruction, not stale history).
//       Sentence-anchored, so dated historical prose stays out of scope;
//       fail-closed: a README that lost the sentence goes RED, not green.
//   d12 the CURRENT CI-pin SENTENCE in BOTH READMEs equals the workflow's
//       DSH_VERSION (ARB-4 R2-四.2/C5: READMEs' Current Status still named
//       0.2.0-rc.2 as the CI pin while .github/workflows/ci.yml had already
//       moved to 0.2.2-rc.2 — a stale current fact on the first page users
//       read). Anchored on the CURRENT-tense pattern only ("**CI pin** is
//       **X**" / "**CI pin** 现为 **X**"), so historical flip prose
//       ("flipped 0.1.5-rc.1 -> 0.2.0-rc.2") never enters scope — C5's 历史
//       段落不改写 rule; fail-closed: a README that lost the sentence goes RED.
//
// Usage: node scripts/check-docs-consistency.mjs [--json]
// Exit: 1 iff any check FAILs.

import { readFileSync, readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { REPO_ROOT, loadYamlDialect } from './doctor-lite.mjs'

function check(id, name, pass, detail = '') {
  return { id, name, pass: Boolean(pass), detail: String(detail) }
}

function statusSection(text, marker) {
  const lines = text.split('\n')
  const start = lines.findIndex((l) => l.startsWith(marker))
  if (start === -1) return ''
  let end = lines.length
  for (let i = start + 1; i < lines.length; i++) {
    if (/^## /.test(lines[i])) { end = i; break }
  }
  return lines.slice(start, end).join('\n')
}

async function run() {
  const results = []

  const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'))
  const our = pkg.version

  let compat = null
  try {
    compat = await loadYamlDialect(join(REPO_ROOT, '.omo', 'compat.yaml'))
  } catch (e) {
    results.push(check('d01', 'package.json ↔ compat.yaml', false, `cannot read compat.yaml: ${e.message ?? e}`))
  }

  const latest = compat && compat.our && compat.our.latest
  const alias = compat && compat.our && compat.our.tag_alias

  results.push(check('d01', 'package.json ↔ compat.yaml', compat && our === latest,
    `package.json=${our}, compat our.latest=${latest}`))

  const mm = String(our).match(/^(\d+)\.(\d+)\.\d+$/)
  const wantAlias = mm ? `v${mm[1]}.${mm[2]}` : null
  const installer = (() => {
    try { return readFileSync(join(REPO_ROOT, 'scripts', 'install-concerto.sh'), 'utf8') } catch { return '' }
  })()
  const pin = installer.match(/^TAG="\$\{CONCERTO_TAG:-([^}]+)\}"/m)
  const aliasOk = wantAlias !== null && alias === wantAlias
  results.push(check('d02', 'tag alias + installer pin', aliasOk && pin && pin[1] === wantAlias,
    `our.latest=${our} → want alias ${wantAlias}; compat=${alias}; installer TAG=${pin ? pin[1] : 'MISSING'}`))

  const readmeEn = (() => {
    try { return readFileSync(join(REPO_ROOT, 'README.md'), 'utf8') } catch { return '' }
  })()
  const readmeZh = (() => {
    try { return readFileSync(join(REPO_ROOT, 'README_zh-CN.md'), 'utf8') } catch { return '' }
  })()
  const enSec = statusSection(readmeEn, '## Current Status')
  const zhSec = statusSection(readmeZh, '## 当前状态')
  results.push(check('d03', 'README status sections', Boolean(wantAlias) && enSec.includes(wantAlias) && zhSec.includes(wantAlias),
    `want "${wantAlias}" in both Current Status sections — en ${enSec.includes(wantAlias) ? 'OK' : 'MISSING'}, zh ${zhSec.includes(wantAlias) ? 'OK' : 'MISSING'}`))

  const renderCheck = spawnSync(process.execPath, [join(REPO_ROOT, 'scripts', 'render-compat-matrix.mjs'), '--check'],
    { cwd: REPO_ROOT, encoding: 'utf8' })
  results.push(check('d04', 'matrix render current', renderCheck.status === 0,
    (renderCheck.stderr || renderCheck.stdout || '').trim().split('\n')[0] || 'renderer exited ' + renderCheck.status))

  let strayProbes = []
  try {
    strayProbes = readdirSync(REPO_ROOT).filter((f) => /^probe.*\.txt$/.test(f))
  } catch { /* repo root unreadable → report as fail below */ }
  results.push(check('d05', 'no stray probe files', strayProbes.length === 0,
    strayProbes.length > 0 ? `repo root has: ${strayProbes.join(', ')} (move under .omo/evidence/manual-probes/ or delete)` : 'repo root clean'))

  let changelog = ''
  try { changelog = readFileSync(join(REPO_ROOT, 'CHANGELOG.md'), 'utf8') } catch { /* not present yet — first release creates it */ }
  if (changelog === '') {
    results.push(check('d06', 'CHANGELOG top entry', true, 'CHANGELOG.md not present yet (created by the first release.sh run)'))
  } else {
    const top = changelog.split('\n').find((l) => /^## v/.test(l))
    const topVersion = top && top.match(/^## v(\d+\.\d+\.\d+)/)?.[1]
    results.push(check('d06', 'CHANGELOG top entry', topVersion === our,
      `top heading "${top}" vs package.json ${our}`))
  }

  // d07 — the Pages `install` wrapper must point at the alias raw URL
  // (PR #1 review F2: the two-hop install chain follows the alias exactly).
  let wrapper = ''
  try { wrapper = readFileSync(join(REPO_ROOT, 'install'), 'utf8') } catch { /* wrapper missing → fail below */ }
  const wantWrapperUrl = `https://raw.githubusercontent.com/linletian/oh-my-opendsh/${wantAlias}/scripts/install-concerto.sh`
  results.push(check('d07', 'install wrapper URL', wrapper.includes(wantWrapperUrl),
    wrapper === '' ? 'install wrapper file missing' : `want ${wantWrapperUrl}`))

  // d08 — EVERY live pointer must name the CURRENT alias, not just the wrapper.
  //
  // d07 checks one file. The alias is quoted in seven more places (both READMEs'
  // fallback direct link, both install guides, the installer's own usage
  // header), and `release-bump.mjs` rewrites only the wrapper and the installer
  // TAG — so every minor bump silently leaves the rest pointing at the previous
  // line. v0.2.0 exposed it: the published one-liner AND the documented fallback
  // both still fetched `v0.1`, i.e. the pre-upgrade preset that cannot mount on
  // the pinned dsh.
  //
  // Scoped to the raw-URL form on purpose: that shape only ever appears as a
  // live pointer, while plain `v0.1` prose is how the CHANGELOG and the review
  // records write HISTORY, which must never be rewritten to match today.
  const aliasScan = spawnSync(
    'git',
    ['grep', '-n', '-E', 'raw\\.githubusercontent\\.com/linletian/oh-my-opendsh/v[0-9]+\\.[0-9]+/', '--', '.'],
    { cwd: REPO_ROOT, encoding: 'utf8' },
  )
  const pointerLines = (aliasScan.stdout ?? '').split('\n').filter((line) => line.trim() !== '')
  const stalePointers = pointerLines.filter((line) => !line.includes(`/oh-my-opendsh/${wantAlias}/`))
  results.push(check(
    'd08',
    'live raw-URL pointers use the current alias',
    stalePointers.length === 0,
    stalePointers.length === 0
      ? `${String(pointerLines.length)} pointer(s) all name ${wantAlias}`
      : stalePointers
        .map((line) => {
          const [file, lineNo] = line.split(':')
          return `${file}:${lineNo} does not name ${wantAlias}`
        })
        .join('; '),
  ))

  // d09 — the D7 --before cutoffs agree and are well-shaped (PR #9 round 2, N6).
  //
  // The pin is TWO tokens (version + cutoff) spread over two files, and nothing
  // compared them: the values could drift apart silently, and an ill-shaped
  // value (a truncation, a stray token) only surfaces as an `install dsh`
  // ETARGET on a CI runner. Both facts are cheap to assert here. Only lines that
  // really are the npm install command are read — the headers deliberately
  // quote OLD cutoffs as history, and those must never be mistaken for
  // configuration.
  const CUTOFF_RE = /--before=(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z)/g
  const cutoffValues = (file) => {
    let text = ''
    try { text = readFileSync(join(REPO_ROOT, file), 'utf8') } catch { return null }
    const values = []
    for (const line of text.split('\n')) {
      if (!line.includes('npm install') || !line.includes('--before=')) continue
      for (const match of line.matchAll(CUTOFF_RE)) values.push(match[1])
    }
    return values
  }
  const ciCutoffs = cutoffValues('.github/workflows/ci.yml')
  const probeCutoffs = cutoffValues('.github/workflows/compat-probe.yml')
  const cutoffsMatch = Array.isArray(ciCutoffs) && Array.isArray(probeCutoffs)
    && ciCutoffs.length === 1 && probeCutoffs.length === 1 && ciCutoffs[0] === probeCutoffs[0]
  let cutoffDetail
  if (ciCutoffs === null || probeCutoffs === null) cutoffDetail = 'a workflow file is missing'
  else if (ciCutoffs.length !== 1) cutoffDetail = `ci.yml install line carries ${ciCutoffs.length} well-shaped --before cutoff(s), want exactly 1`
  else if (probeCutoffs.length !== 1) cutoffDetail = `compat-probe.yml install line carries ${probeCutoffs.length} well-shaped --before cutoff(s), want exactly 1`
  else if (ciCutoffs[0] !== probeCutoffs[0]) cutoffDetail = `cutoffs differ: ci.yml=${ciCutoffs[0]}, compat-probe.yml=${probeCutoffs[0]}`
  else cutoffDetail = `both install lines pin --before=${ciCutoffs[0]}`
  results.push(check('d09', 'D7 --before cutoffs well-shaped + identical', cutoffsMatch, cutoffDetail))

  // d10 — the WORKING TREE's installer must carry the declaration face, by
  // CONTENT, not by pointer (PR #12 review BLOCKER, round 1; placement fixed
  // in round 2).
  //
  // d02/d07/d08 prove the docs, the installer pin, and the alias AGREE with
  // each other; none of them looks at the installer's CONTENT. This check
  // does: the declaration-face marker must be present and the deleted
  // .agent-presets write target absent. It is deliberately HERMETIC (this
  // tree's own file): the first d10 read the REMOTE alias tag's copy, which
  // can only serve the new face after a release moves the alias — and
  // release.sh runs this very gate at steps 1 and 3, BEFORE the tags exist
  // (step 5), so the release could never reach the step that would turn it
  // green (measured deadlock, round-2 review). The remote-alias content
  // assertion lives where it can be true: release.sh step 7, post-push.
  const hasDeclaration = installer.includes('DECL_PATCH=')
  const servesDeadFace = installer.includes('DEST="${D}/.agent-presets')
  results.push(check('d10', 'working-tree installer carries the live face', hasDeclaration && !servesDeadFace,
    hasDeclaration && !servesDeadFace
      ? 'DECL_PATCH present, no .agent-presets write target'
      : `DECL_PATCH ${hasDeclaration ? 'present' : 'MISSING'}; dead-face write target DEST=$D/.agent-presets ${servesDeadFace ? 'PRESENT' : 'absent'} (the remote-alias content gate lives in release.sh step 7 — post-push, the only non-deadlocking point)`))

  // d11 — the TESTED-UPPER-BOUND SENTENCE in both READMEs equals the installer's
  // TESTED_MAX (FLIP-R2 D1 anti-rot gate).
  //
  // The flip moved ONE token — TESTED_MAX in scripts/install-concerto.sh — and
  // the README install guidance is the public's instruction for the same bound.
  // It drifted: the guides were corrected to 0.2.2-rc.2 while both READMEs still
  // said the bound "remains 0.2.0-rc.2", i.e. the page a newcomer reads first
  // taught an install that the guard refuses. d01–d08 compare VERSIONS the docs
  // echo (package.json / alias / raw URLs); none of them reads this sentence.
  //
  // ANCHORED ON THE SENTENCE, not on the file or on version tokens at large:
  // dated historical prose (matrix rows, review records, this gate's own detail
  // strings) legitimately names older versions and must never be rewritten to
  // match today — the same scoping rule as d08. FAIL-CLOSED both ways: a README
  // that lost the anchor entirely (reworded away) is a FAIL, not a silent pass,
  // because then nothing pins the instruction any more.
  const testedMax = (installer.match(/^TESTED_MAX="([^"]+)"/m) || [])[1] ?? null
  // Blockquote wrappers and hard line wraps are layout, not semantics: strip the
  // '> ' markers and flatten whitespace so the anchor spans line breaks.
  const flatten = (text) => text.split('\n').map((l) => l.replace(/^\s*>+\s*/, '').replace(/\s+/g, ' ')).join(' ')
  const BOUND_SENTENCE_RES = [
    // EN: "the compat `tested` dsh upper bound is now **X**" / "... is **X**" / "... remains **X**"
    /tested`? dsh upper bound (?:is now|is|remains) \*\*(\d+\.\d+\.\d+(?:-[0-9A-Za-z][0-9A-Za-z.]*)?)\*\*/g,
    // ZH: "已测试上界现为 **X**" / "已测试上界仍为 **X**" / "已测试上界为 **X**"
    /已测试上界(?:现为|仍为|为)\s*\*\*(\d+\.\d+\.\d+(?:-[0-9A-Za-z][0-9A-Za-z.]*)?)\*\*/g,
  ]
  const boundDocFiles = ['README.md', 'README_zh-CN.md']
  const boundReadings = []
  let boundOk = testedMax !== null
  for (const file of boundDocFiles) {
    let text = ''
    try { text = readFileSync(join(REPO_ROOT, file), 'utf8') } catch { /* missing → fail below */ }
    const flat = flatten(text)
    const found = []
    for (const re of BOUND_SENTENCE_RES) {
      for (const m of flat.matchAll(re)) found.push(m[1])
    }
    if (testedMax === null) boundOk = false
    else if (found.length === 0) boundOk = false
    else if (!found.every((v) => v === testedMax)) boundOk = false
    boundReadings.push(`${file}: ${found.length === 0 ? 'NO ANCHOR SENTENCE' : found.join('/')}`)
  }
  const boundDetail = testedMax === null
    ? `installer TESTED_MAX not found in scripts/install-concerto.sh — nothing to compare against; ${boundReadings.join(', ')}`
    : boundOk
      ? `TESTED_MAX=${testedMax}; ${boundReadings.join(', ')} — all name it`
      : `TESTED_MAX=${testedMax}; ${boundReadings.join(', ')} — every README tested-upper-bound sentence must name ${testedMax} (anchor missing = the instruction lost its pin)`
  results.push(check('d11', 'READMEs tested-upper-bound sentence == installer TESTED_MAX', boundOk, boundDetail))

  // d12 — the CURRENT CI-PIN SENTENCE in both READMEs equals the workflow's
  // DSH_VERSION (ARB-4 R2-四.2/C5 anti-rot gate, added by F4; gate count
  // 11 -> 12 联动登记: ci-local.sh/release-check.sh run this script whole,
  // 计数控钉 only in this file's summary line).
  //
  // The fact that rotted: both READMEs' Current Status named `0.2.0-rc.2` as
  // the CI pin while ci.yml's DSH_VERSION had moved to `0.2.2-rc.2` at the
  // T12b activation flip. d11 pins the TESTED_MAX sentence; nothing pinned
  // the CI-pin sentence. Same method as d11: anchor on the CURRENT-tense
  // sentence ONLY — historical prose (the D17 flip "from 0.1.5-rc.1 to
  // 0.2.0-rc.2", review records, the Key Facts 历史 pin list) never matches
  // this pattern and must never be rewritten to match today.
  // Fail-closed both ways: no anchor = no pin = FAIL; a wrong value = FAIL.
  let ciPin = null
  let ciText = ''
  try { ciText = readFileSync(join(REPO_ROOT, '.github', 'workflows', 'ci.yml'), 'utf8') } catch { /* missing → fail below */ }
  const ciM = ciText.match(/^([ \t]*)DSH_VERSION:[ \t]*([0-9][^\s#]*)/m)
  if (ciM) ciPin = ciM[2]
  const CIPIN_SENTENCE_RES = [
    // EN: "the **CI pin** ... is **X**" (the modifier between **CI pin** and
    // ' is ' may not contain '*', so past-tense 'was' and prose lists stay out)
    /\*\*CI pin\*\*[^*.]{0,80} is \*\*(\d+\.\d+\.\d+(?:-[0-9A-Za-z][0-9A-Za-z.]*)?)\*\*/g,
    // ZH: "**CI pin** 现为 **X**" / "**CI pin** 为 **X**"
    /\*\*CI pin\*\*[^*。]{0,40}(?:现为|当前为|为)\s*\*\*(\d+\.\d+\.\d+(?:-[0-9A-Za-z][0-9A-Za-z.]*)?)\*\*/g,
  ]
  const ciPinReadings = []
  let ciPinOk = ciPin !== null
  for (const file of boundDocFiles) {
    let text = ''
    try { text = readFileSync(join(REPO_ROOT, file), 'utf8') } catch { /* missing → fail below */ }
    const flat = flatten(text)
    const found = []
    for (const re of CIPIN_SENTENCE_RES) {
      for (const m of flat.matchAll(re)) found.push(m[1])
    }
    if (ciPin === null) ciPinOk = false
    else if (found.length === 0) ciPinOk = false
    else if (!found.every((v) => v === ciPin)) ciPinOk = false
    ciPinReadings.push(`${file}: ${found.length === 0 ? 'NO CURRENT CI-PIN ANCHOR SENTENCE' : found.join('/')}`)
  }
  const ciPinDetail = ciPin === null
    ? 'DSH_VERSION not found in .github/workflows/ci.yml — nothing to compare against; ' + ciPinReadings.join(', ')
    : ciPinOk
      ? `ci.yml DSH_VERSION=${ciPin}; ${ciPinReadings.join(', ')} — all current CI-pin sentences name it`
      : `ci.yml DSH_VERSION=${ciPin}; ${ciPinReadings.join(', ')} — every README current CI-pin sentence must name ${ciPin} (missing = the fact lost its pin; a stale value = the fact is wrong)`
  results.push(check('d12', 'READMEs current CI-pin sentence == workflow DSH_VERSION', ciPinOk, ciPinDetail))

  const json = process.argv.includes('--json')
  if (json) {
    console.log(JSON.stringify(results, null, 2))
  } else {
    for (const r of results) {
      console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.id} — ${r.name}${r.detail ? `: ${r.detail}` : ''}`)
    }
    const failed = results.filter((r) => !r.pass).length
    console.log(`check-docs-consistency: ${results.length - failed}/${results.length} PASS${failed > 0 ? ` — ${failed} FAIL` : ''}`)
  }
  process.exit(results.some((r) => !r.pass) ? 1 : 0)
}

await run()
