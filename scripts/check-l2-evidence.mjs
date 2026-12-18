#!/usr/bin/env node
// scripts/check-l2-evidence.mjs — the L2 evidence gate, per matrix row
// (PR #1 review F6). For EVERY `tested` row in .omo/compat.yaml: the row's
// `evidence` file must exist, be fresh (mtime within VERIFY_FRESH_DAYS,
// default 7 days), and carry the canonical summary line
// `**PASS — N passed, 0 failed` (the marker concerto_verify writes). Rows
// sharing one evidence path are checked once. Exit 1 iff any LIVE row fails —
// a full-matrix release can no longer pass on a single record.
//
// DP-4 (T12b-B1c, owner ruling): only the LATEST tested dsh row carries the
// freshness obligation. Older `tested` rows are HISTORICAL records — they are
// RETAINED (not deleted) and stay GREEN without a fresh re-run, including a
// prose evidence reference (a CI-run citation) that was never a filesystem path.
// The teeth stay on the LIVE row: a latest row whose evidence file is missing,
// unparseable or stale exits non-zero, never rc=0 silent.
//
// Usage: node scripts/check-l2-evidence.mjs
//        VERIFY_FRESH_DAYS=7 node scripts/check-l2-evidence.mjs

import { existsSync, readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { REPO_ROOT, loadYamlDialect } from './doctor-lite.mjs'

const FRESH_DAYS = Number(process.env.VERIFY_FRESH_DAYS ?? 7)
// Multiline: the marker must start a LINE, anywhere in the file.
const MARKER = /^\*\*PASS — [0-9]+ passed, 0 failed/m

const results = []
const compat = await loadYamlDialect(join(REPO_ROOT, '.omo', 'compat.yaml'))
const tested = compat.tested ?? []
if (tested.length === 0) {
  console.error('check-l2-evidence: no tested rows in .omo/compat.yaml')
  process.exit(1)
}

// The LATEST tested dsh version (DP-4): numeric tuple compare on MAJOR.MINOR.PATCH.
// Only this row is subject to the freshness obligation; every lower row is historical.
const verKey = (v) => String(v ?? '').split(/[.-]/).slice(0, 3).map((n) => Number(n) || 0)
const newer = (a, b) => {
  const ka = verKey(a), kb = verKey(b)
  for (let i = 0; i < 3; i += 1) if (ka[i] !== kb[i]) return ka[i] > kb[i]
  return false
}
let latestDsh = ''
for (const row of tested) if (latestDsh === '' || newer(row.dsh, latestDsh)) latestDsh = row.dsh

const seen = new Set()
for (const row of tested) {
  const path = row.evidence
  if (seen.has(path)) continue
  seen.add(path)
  const id = `our ${row.our} × dsh ${row.dsh}`
  const isLatest = row.dsh === latestDsh
  let fail = ''
  let note = ''
  if (!isLatest) {
    // DP-4 historical row: retained, exempt from freshness; a prose reference is
    // legitimate here (it is a CI-run citation, not a file this gate re-writes).
    note = rowExists(path) ? 'historical row — freshness exempt (evidence retained)' : 'historical row — freshness exempt (prose reference retained)'
    results.push({ id, path, pass: true, detail: note })
    console.log(`PASS ${id} — ${path} [${note}]`)
    continue
  }
  if (typeof path !== 'string' || path === '') {
    fail = 'row has no evidence path'
  } else {
    try {
      const stat = statSync(join(REPO_ROOT, path))
      const ageDays = (Date.now() - stat.mtimeMs) / 86400000
      if (ageDays > FRESH_DAYS) {
        fail = `stale (${ageDays.toFixed(1)}d > ${FRESH_DAYS}d)`
      } else {
        const text = readFileSync(join(REPO_ROOT, path), 'utf8')
        if (!MARKER.test(text)) {
          fail = `summary marker '**PASS — N passed, 0 failed' not found in ${path}`
        }
      }
    } catch {
      fail = `missing ${path} — the LIVE tested row must point at a real concerto_verify evidence file`
    }
  }
  results.push({ id, path, pass: fail === '', detail: fail === '' ? 'fresh + 0 failed' : fail })
  console.log(`${fail === '' ? 'PASS' : 'FAIL'} ${id} — ${path}${fail === '' ? '' : `: ${fail}`}`)
}

function rowExists(p) {
  try { statSync(join(REPO_ROOT, String(p))); return true } catch { return false }
}

// ── candidate-binding verification (P7-T15 批3 RULING) ──────────────────────
// The L2 record is only worth anything if it names the SAME candidate the verdicts scored.
// Verdicts are supplied with `--verdict <path>` (repeatable) or L2_VERDICTS=a,b. For each one
// the checker re-measures the artifact, its manifest and (when present) the release-plan
// sidecar, and requires candidateCommit/artifactSha/manifestSha/dsh to agree across verdicts,
// with the artifact's OWN manifest as the authority on the candidate commit (git HEAD is a
// diagnostic: it legitimately moves ahead of a frozen candidate). Any disagreement — or a
// canonical file that does not name the candidateCommit — is a named red.
const sha256FileLocal = (f) => createHash('sha256').update(readFileSync(f)).digest('hex')
const verdictPaths = []
for (let i = 2; i < process.argv.length; i += 1) {
  const a = process.argv[i]
  if (a === '--verdict' || a === '--verdict-file') { const v = process.argv[i + 1]; if (v) { verdictPaths.push(v); i += 1 } }
  else if (a.startsWith('--verdict=')) verdictPaths.push(a.slice('--verdict='.length))
}
for (const v of (process.env.L2_VERDICTS ?? '').split(',')) if (v.trim()) verdictPaths.push(v.trim())

const bindingFailures = []
const bindings = []
for (const vp of verdictPaths) {
  let v
  try { v = JSON.parse(readFileSync(vp, 'utf8')) } catch (e) { bindingFailures.push(`${vp}: not readable as a verdict JSON (${e instanceof Error ? e.message : e})`); continue }
  const b = v.sourceBinding ?? {}
  const rec = { vp, candidateCommit: b.candidateCommit ?? null, artifactSha: b.artifactSha ?? null, manifestSha: b.manifestSha ?? null, dsh: b.dshVersion ?? null, gitHead: b.gitHead ?? null }
  if (!/^[0-9a-f]{40}$/.test(String(rec.candidateCommit ?? ''))) bindingFailures.push(`${vp}: sourceBinding.candidateCommit is missing or not a full 40-hex SHA (${JSON.stringify(rec.candidateCommit ?? null)}) — pre-ruling verdicts must be re-run under candidate binding`)
  if (b.artifactPath && existsSync(b.artifactPath)) {
    const measured = sha256FileLocal(b.artifactPath)
    if (rec.artifactSha && measured !== rec.artifactSha) bindingFailures.push(`${vp}: artifact SHA mismatch — ${b.artifactPath} measures ${measured}, the verdict claims ${rec.artifactSha}`)
    const mp = `${b.artifactPath}.manifest.json`
    if (existsSync(mp)) {
      const mSha = sha256FileLocal(mp)
      if (rec.manifestSha && mSha !== rec.manifestSha) bindingFailures.push(`${vp}: manifest SHA mismatch — ${mp} measures ${mSha}, the verdict claims ${rec.manifestSha}`)
      try {
        const m = JSON.parse(readFileSync(mp, 'utf8'))
        const mc = m?.source?.commit ?? null
        if (rec.candidateCommit && mc && mc !== rec.candidateCommit) bindingFailures.push(`${vp}: the artifact manifest names candidate ${mc} but the verdict scored ${rec.candidateCommit} — the manifest is the authority`)
      } catch (e) { bindingFailures.push(`${vp}: manifest ${mp} is not parseable (${e instanceof Error ? e.message : e})`) }
    } else bindingFailures.push(`${vp}: no manifest beside ${b.artifactPath} — the candidate triple cannot be re-measured`)
    for (const cand of [`${b.artifactPath}.release.json`, mp ? `${mp}.release.json` : '']) {
      if (!cand || !existsSync(cand)) continue
      try {
        const plan = JSON.parse(readFileSync(cand, 'utf8'))
        const pc = plan?.release?.candidateCommit ?? null
        if (pc && rec.candidateCommit && pc !== rec.candidateCommit) bindingFailures.push(`${vp}: release plan ${cand} names ${pc}, the verdict scored ${rec.candidateCommit}`)
      } catch { bindingFailures.push(`${vp}: release plan ${cand} is not parseable`) }
      break
    }
  } else if (b.artifactPath) bindingFailures.push(`${vp}: artifactPath ${b.artifactPath} named by the verdict is not readable — the binding cannot be re-measured`)
  if (rec.dsh && latestDsh && rec.dsh !== latestDsh) bindingFailures.push(`${vp}: verdict dsh ${rec.dsh} is not the latest tested row's dsh ${latestDsh}`)
  bindings.push(rec)
}
if (bindings.length >= 2) {
  const keys = ['candidateCommit', 'artifactSha', 'manifestSha', 'dsh']
  for (const k of keys) {
    const vals = new Set(bindings.map((b) => b[k]))
    if (vals.size > 1) bindingFailures.push(`verdicts disagree on ${k}: ${bindings.map((b) => `${b.vp.split('/').pop()}=${JSON.stringify(b[k])}`).join(', ')} — the two live runs must score ONE candidate tuple`)
  }
}
if (bindings.length && results.length) {
  const latestRow = tested.find((r) => r.dsh === latestDsh)
  const ev = latestRow?.evidence
  if (typeof ev === 'string' && rowExists(ev)) {
    const text = readFileSync(join(REPO_ROOT, ev), 'utf8')
    for (const b of bindings) if (b.candidateCommit && !text.includes(b.candidateCommit)) bindingFailures.push(`${ev}: the canonical L2 file does not name candidateCommit ${b.candidateCommit} — an unbound PASS marker is not fresh evidence`)
  }
}
for (const f of bindingFailures) console.log(`FAIL candidate-binding — ${f}`)
if (!verdictPaths.length) console.log('NOTE candidate-binding — no --verdict <path> given; the candidate triple was NOT cross-checked (pass it for a release decision)')

const failed = results.filter((r) => !r.pass).length
console.log(`check-l2-evidence: ${results.length - failed}/${results.length} rows PASS + candidate-binding ${bindingFailures.length === 0 ? 'PASS' : `${bindingFailures.length} FAIL`}${failed > 0 ? ` — ${failed} FAIL` : ''}`)
if (failed + bindingFailures.length > 0) {
  console.error('Run concerto_verify in a live concerto session for each failing LIVE row (it writes the evidence file with the summary marker).')
}
process.exit(failed + bindingFailures.length > 0 ? 1 : 0)
