#!/usr/bin/env node
// scripts/fresh-install-drive.mjs — P6.5-T11-B2: the REAL fresh-install driver.
// cold-start.sh only does `dsh plugin add` and cannot substitute (R2-M-4):
// this driver runs the REAL installer (scripts/install-concerto.sh with
// OMO_INSTALL_ARTIFACT=<built release artifact>, P7-T7/T9 semantics) into a THROWAWAY
// HOME+DSH_HOME per
// dsh version, boots, creates a concerto session, completes the first prompt,
// performs ONE REAL explore delegation, and asserts the tool face + per-row
// preset resolution POST-BOOT from an in-plugin probe (T1-B2b post-settle).
//
// LEGS (own mktemp HOME + DSH_HOME each; never reused) — SINGLE-LEG since the
// T12b activation flip (retirement INDEX: .omo/evidence/p65t12b/act-b2/INDEX.md):
//   fresh-rc2     0.2.2-rc.2  = the machine's GLOBAL dsh CLI, resolved through the
//                 PATH the installer sees (command -v + realpath). The global
//                 install IS 0.2.2-rc.2 since the flip (`dsh --version` verified);
//                 the pre-flip /tmp/dsh-0.2.2-rc.2 isolated tree is gone, so this
//                 leg rides the global bin — never a hardcoded user path.
//   RETIRED AT THE FLIP: fresh-legacy (the real 0.2.0-rc.2 machine leg). Its
//   premise — a global dsh 0.2.0-rc.2 under TESTED_MAX=0.2.0-rc.2 — vanished when
//   compat/TESTED_MAX/global all moved to 0.2.2-rc.2; a leg that CANNOT run is
//   retired, never faked (raw of the failing premise: this tree's predecessor run
//   .omo/evidence/p65t12b/act-b/07-fresh-two-leg.raw, version-is-0.2.0-rc.2 FAIL
//   out='0.2.2-rc.2'). Legacy-SHAPE coverage survives hermetically: the
//   verify-concerto-static c41 legacy arm (STUBBED `dsh --version`, byte-level
//   legacy assertions) plus T12b-B1 driving the legacy-form census to zero.
//
// LLM: tests/e2e/mock-llm-server.mjs (both wire dialects), ZERO external routes
// (real LLM = T12a L2). MOCKROLE lanes are NO LONGER written into any installed file:
// since P7-T9 批2 the marker is PREPENDED IN MEMORY by the dynamic composition owner
// (installed omo-agents/src/mock-lane-marker.ts), armed by the env pair
// OMO_TEST_MOCKROLE=1 + OMO_TEST_MOCKROLE_MAP=<role→lane json>. The artifact stays the only
// source of production bytes; with the switch off those bytes are untouched.
// An unmarked lane answers 4xx LOUDLY (mock contract), never silently.
//
// REGISTERED TRADE-OFF (bundle two-state): bundle-OFF (subagent_codex /
// subagent_claude_code ABSENT from every captured face) is measured on BOTH
// legs; bundle-ON (named WARNING) needs the Codex/Claude product bundles, NOT
// installable in this offline sandbox — registered NOT RUN per the
// host-global-probe precedent, never faked.
//
// Turn completion = `turn/end` on the PLAINTEXT session JSONL (persistence
// overlay in fresh-overlay.yml, T15 layout). On the activation face the
// delegation turn ENDS at `started subagent <name>` and the summary rides the
// completion-notice-triggered follow-up turn — the driver waits on CONTENT
// markers (FIRST/FINDINGS/SUMMARY) across parent+child logs and counts turn/ends
// separately, never gating one on the other.
//
// Evidence: .omo/evidence/p65t11/b2/fresh-rc2/ (post-flip runs land under the
// FRESH_EVIDENCE_ROOT given at launch) — raw-install.log,
// installed-cordis.patch.yml, raw-plugin-add.log, boot.log, session.jsonl(s),
// mock-lane.json, tool-catalog-probe.json, wire-tools-raw.json, verdict.json.
//
// DELEGATION TOOL NAME (P7-T9 批4): roster.ts:10 states `id (== toolName == persona
// basename)`, so the artifact/activation face exposes the ten seats as tools NAMED BY ROLE
// ID ('explore', 'atlas', …) — the conductor's captured 45-tool face proves it. The legacy
// `call_omo_<seat>` spelling is kept only as a compatibility alias in the matchers, never
// as the name the mock script asks for.
//
// CARRIER TRUTH (F-3, p65t11 b2-tester; DP-1' sync F4b): installer WARNING lines
// live in the raw log of the spawn that produced them, captured at the spawnSync
// that writes that file. They are NOT in boot.log (boot.log carries the dsh
// process output only); every detail/registration text below names the real
// carrier, with the line number it was measured on. Under DP-1' the rc.2 PIN leg
// is SILENT about the override — raw-install.log carries
// `==> install mode: COMPLETE PRODUCT from a release artifact` but NEVER a `WARNING: OMO_ALLOW_UNTESTED_DSH`
// line (arm 1 fires first; asserted by pin-install-silent-no-override-warning);
// the loud override WARNING lives on its own stub carrier raw-warning-override-leg.log
// (stub dsh 0.2.2-rc.1 BELOW the ceiling + override = arm 2: installs, warns by name).
//
// F-2 (p65t11 b2-tester; DP-1' sync F4b): `refuse-guard-proven-first` used to be
// `!/nothing has been written/.test(stdout-before-first-banner)` on an install that
// CARRIED the override — always true, plus a detail statically claiming "guard passed
// via override". It is replaced by a REAL guard-refusal probe: a second installer run
// asserting rc!=0, the named refusal line taken from the actual
// output, the zero-write sentence case-insensitively (the installer prints
// "Nothing has been written."), the refusal sitting in segment[0] (before any
// `==>` write banner), and the refusal home holding NO patch file. Every detail is
// generated from those measurements. The install leg keeps
// `installer-rc0` (M3 proven: removing the override turns this leg RED).
// T12b FLIP ADAPTATION + F4b ARM-3 SYNC: the probe's CLI is a STUB answering
// `dsh --version` with 0.2.3-rc.1 — one rc ABOVE the ceiling TESTED_MAX=0.2.2-rc.2
// — and since F4b the probe runs WITH `OMO_ALLOW_UNTESTED_DSH=1`: under the DP-1'
// decision body an above-ceiling stub WITHOUT the override lands on arm 4
// (`unsupported dsh version … supports ONLY the exact version …`), whose text the
// driver's `is above TESTED_MAX` grep never sees (F4-R2 MAJOR-1: the real driver run
// went RED 61/64 on a CORRECT installer). WITH the override the same stub hits ARM 3
// — "even OMO_ALLOW_UNTESTED_DSH=1 never carries a version past the override
// ceiling" — and that ONE refusal line satisfies all three driver regexes at once
// (`is above TESTED_MAX=0.2.2-rc.2` + `OMO_ALLOW_UNTESTED_DSH=1` + `0.2.3-rc.1`;
// measured byte at f4-r2 §5.5). REGISTRATION: the probe now measures the
// OVERRIDE-ABOVE-CEILING refusal arm — the zero-write sentence, the refusal before
// any `==>` banner and the no-patch-file claims stay byte-for-byte the same three
// assertions. The guard reads `dsh --version` and refuses BEFORE any download,
// directory or file — the real runtime is never reached, so the stub answers exactly
// the question this arm asks.
//
// F-4 (p65t11 b2-tester): deleting one assertion line (explore 子会话首轮) left
// BOTH legs green — only a shared 76<78 count tripwire noticed. Each leg now owns
// LEG_REQUIRED_CHECK_IDS (registry; 'x@*' = prefix rule) + LEG_CHECK_COUNT_FLOOR
// + a per-leg SUMMARY line, so a single-point deletion turns THAT leg RED and the
// driver exits non-zero. tests/e2e/fresh-install-drive.test.ts pins the seams.
//
// R1-F-A (b2-r1 review, MAJOR): the F-4 registry was NOT exhaustive — 9 legacy /
// 16 rc2 emitted ids were uncovered, so deleting THOSE only burned floor budget
// while the leg stayed GREEN. The registry now covers EVERY emitted id per leg
// (exact id where the tag is stable; '@*' prefix rules only for uuid-tagged
// runtime faces) AND the leg foot adds 'leg-emitted-ids-all-registered': an
// emitted id matching NO registry rule is LOUD RED, so the registry can never
// lag behind the ledger again. Registry-vs-emitted diff = ∅ self-proved at
// .omo/evidence/p65t11/b2-fix2/raw-registry-diff.txt (same method as the review).
//
// Sandboxes (mktemp
// HOME/DSH_HOME/probe) are REMOVED at leg end; evidence dirs are kept and
// refreshed (rm+mkdir, never appended to stale bytes). Spawned dsh/mock are
// killed and the stray count is printed (must be 0).
//
// Exit codes (SINGLE-LEG caliber since the T12b flip): 0 all green; 1 infra
// error (no verdict / --only matched no leg); 3 fresh-rc2 RED — the leg keeps its
// by-leg-name code from the F-B/R2-04 convention; 2 (fresh-legacy RED) and 4
// (both RED) retire together with the legacy leg.
//
// Usage: node scripts/fresh-install-drive.mjs [--only=fresh-rc2]
//   FRESH_EVIDENCE_ROOT=<dir> redirects the evidence root (negative self-tests
//   run there; the default .omo/evidence/p65t11/b2 is unchanged).
//   FRESH_ARTIFACT=<path> names the release artifact the installer consumes; without
//   it the driver takes the single oh-my-opendsh-*.tar.gz in .omo/dist and goes LOUD
//   when that directory holds more than one (R1-F5). There is NO working-tree fall-back.

import { spawn, spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { appendFileSync, chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { E2E_SHAPE_ACTIVATION, E2E_SHAPE_ENV, startMockLlmServer } from '../tests/e2e/mock-llm-server.mjs' // T12b-B1e monomorph: the stale note is corrected — the mock's legacy dialect is PHYSICALLY DELETED from mock-llm-server.mjs; activation is the only token the module accepts.
import { crc32, deflateSync } from 'node:zlib'

const SELF_PATH = fileURLToPath(import.meta.url)
const REPO_ROOT = resolve(dirname(SELF_PATH), '..')
const EVIDENCE_ROOT = process.env.FRESH_EVIDENCE_ROOT
  ? resolve(process.env.FRESH_EVIDENCE_ROOT)
  : join(REPO_ROOT, '.omo', 'evidence', 'p65t11', 'b2')
const MOCK_KEY = 'mock-fresh-e2e'
const BOOT_TIMEOUT_MS = Number(process.env.FRESH_BOOT_TIMEOUT_MS ?? 90_000)
const CONTENT_TIMEOUT_MS = Number(process.env.FRESH_CONTENT_TIMEOUT_MS ?? 150_000)
const RPC_TIMEOUT_MS = 30_000
// RC2_BIN retired with the T12b flip: the pre-flip /tmp/dsh-0.2.2-rc.2 isolated
// tree is gone and the fresh-rc2 leg rides the machine's global dsh (0.2.2-rc.2).

function realpathOf(p) {
  const r = spawnSync('readlink', ['-f', p], { encoding: 'utf8' })
  return (r.stdout ?? '').trim() || p
}
function which(cmd) {
  const r = spawnSync('bash', ['-c', `command -v ${cmd}`], { encoding: 'utf8' })
  return (r.stdout ?? '').trim()
}

// 0.2.0-rc.2 leg = the machine's global CLI, resolved THROUGH the PATH the
// installer sees (never hardcoded to a user).
const GLOBAL_DSH = which('dsh')
const GLOBAL_DSH_BINJS = GLOBAL_DSH ? realpathOf(GLOBAL_DSH) : ''

// P7-T7/T9: the ONLY production source this driver may install from is a BUILT RELEASE
// ARTIFACT. There is deliberately no fall-back to the working tree: a run that cannot name
// an artifact must fail, not quietly test the checkout.
const DIST_DIR = join(REPO_ROOT, '.omo', 'dist')

/**
 * R1-F5 / 批3b — ONE selection rule, no guessing:
 *   1. an explicit FRESH_ARTIFACT / OMO_INSTALL_ARTIFACT names the file;
 *   2. otherwise the dist directory must hold EXACTLY ONE oh-my-opendsh-*.tar.gz;
 *   3. MORE than one (the normal state right after a rebuild) is NOT resolved by any
 *      ordering — it is a named AMBIGUOUS failure listing every candidate, because picking
 *      one (alphabetically OR by mtime) would silently accept an arbitrary build;
 *   4. zero candidates is also no artifact at all: the driver has NO working-tree fall-back.
 * mtime is reported only to DESCRIBE candidates, never to choose between them.
 * Pure over (distDir, env) so the behavior can be tested against fixture directories.
 */
function selectArtifact(distDir, env) {
  const forced = env.FRESH_ARTIFACT ?? env.OMO_INSTALL_ARTIFACT ?? ''
  if (forced !== '') return { path: forced, note: `explicit FRESH_ARTIFACT/OMO_INSTALL_ARTIFACT override` }
  if (!existsSync(distDir)) return { path: '', note: `no ${distDir} — the driver has NO working-tree fall-back` }
  const found = readdirSync(distDir)
    .filter((f) => f.startsWith('oh-my-opendsh-') && f.endsWith('.tar.gz'))
    .map((f) => {
      const full = join(distDir, f)
      let mtimeMs = 0
      try { mtimeMs = statSync(full).mtimeMs } catch { /* unreadable: the candidate list says so */ }
      return { full, mtimeMs }
    })
  if (found.length === 0) return { path: '', note: `${distDir} holds no oh-my-opendsh-*.tar.gz — the driver has NO working-tree fall-back` }
  if (found.length > 1) {
    const list = found.map((c) => `${c.full} (mtime=${new Date(c.mtimeMs).toISOString()})`).sort().join('; ')
    return { path: '', note: `AMBIGUOUS artifact: ${found.length} tarballs in ${distDir} — [${list}]; name one with FRESH_ARTIFACT=<path>` }
  }
  return { path: found[0].full, note: `exactly ${found.length} candidate in ${distDir} (mtime=${new Date(found[0].mtimeMs).toISOString()})` }
}
function resolveArtifact() { return selectArtifact(DIST_DIR, process.env) }
const ARTIFACT_RESOLUTION = resolveArtifact()
const ARTIFACT_PATH = ARTIFACT_RESOLUTION.path
const ARTIFACT_NOTE = ARTIFACT_RESOLUTION.note

/** the 1+1 acceptance shape delegates through the 'explore' seat tool (legacy alias kept) */
// P7-T9 批5 — the whole roster, classed exactly as roster.ts classes it
// (read-only 6 / worker 2 / orchestrator 1 / allowlist 1). The lane names come from
// buildLaneMap() below, so this table and the lane map cannot drift apart.
const SEAT_TOOL_NAMES = ['explore', 'hephaestus', 'oracle', 'librarian', 'plan-consultant',
  'plan-reviewer', 'atlas', 'multimodal-looker', 'sisyphus-junior', 'prometheus']
// 批6: every production preset the artifact installs, for the runtime resolve face. The 批5
// boot log already showed all 11 ids loading ([omo-agents] … [omo-sisyphus-junior] …
// [omo-prometheus] + concerto), so the two seats that never got a child session were NOT a
// registration gap — the fan-out shape was. The 11-target enumeration now proves that claim.
const RESOLVE_TARGET_IDS = ['concerto', ...SEAT_TOOL_NAMES.map((seat) => `omo-${seat}`)]
const SEAT_CLASS = {
  explore: 'read-only', oracle: 'read-only', librarian: 'read-only', 'plan-consultant': 'read-only',
  'plan-reviewer': 'read-only', prometheus: 'read-only',
  hephaestus: 'worker', 'sisyphus-junior': 'worker',
  atlas: 'orchestrator', 'multimodal-looker': 'allowlist',
}
/** any roster seat tool visible in a face (the delegation face of an orchestrator) */
const carriesAnySeatTool = (names) => SEAT_TOOL_NAMES.some((n) => names.includes(n))
/** F11 adjudication ①: the conductor carries the Team tools AND keeps its seat face */
const conductorFaceSatisfied = (names) => names.includes('team_task_create') && carriesAnySeatTool(names)
/** every non-Team-member (every child seat) must stay free of the Team tools */
const nonMemberFaceSatisfied = (names) => !names.some((n) => n.startsWith('team_task_'))
/** the class-boundary predicate for one child seat's real request tools[] face */
const seatFaceSatisfied = (seat, names) => {
  const noSeatTools = !carriesAnySeatTool(names)
  switch (SEAT_CLASS[seat]) {
    case 'read-only': return !names.includes('edit') && !names.includes('write') && noSeatTools
    case 'worker': return names.includes('edit') && names.includes('write') && noSeatTools
    case 'orchestrator': return SEAT_TOOL_NAMES.filter((n) => n !== seat && names.includes(n)).length >= 3
    case 'allowlist': return names.includes('read') && names.includes('read_image') && !names.includes('edit') && !names.includes('write')
    default: return false
  }
}
const SEAT_TOOL_NAME = 'explore'
// 批8 (RULING-T9-D1): the acceptance matrix runs the SAME artifact in the standard seat order
// and in the REVERSED order. FRESH_SEAT_ORDER=reverse reverses the conductor's fan-out tail.
// SCOPE, stated rather than hidden: the conductor's FIRST delegation (explore, the README
// read) is the script's fixed entry step right after the FIRST turn, so the arm reverses the
// nine delegated seats that follow it; SEAT_EXPECTED_ORDER below is the full expected sequence
// including that entry seat, and `seat-fan-out-order-matches` compares the transcript against
// it exactly — the arm label is never the evidence.
const SEAT_FAN_OUT_TAIL = process.env.FRESH_SEAT_ORDER === 'reverse'
  ? SEAT_TOOL_NAMES.filter((seat) => seat !== SEAT_TOOL_NAME).reverse()
  : SEAT_TOOL_NAMES.filter((seat) => seat !== SEAT_TOOL_NAME)
const SEAT_EXPECTED_ORDER = [SEAT_TOOL_NAME, ...SEAT_FAN_OUT_TAIL]
// The native settlement notice of a mock seat IS its closing text, so the needle the
// conductor context must contain is this per-seat marker. One source for both the mock's
// ALL-OF anchor and the driver's live-settlement wait — they can never drift apart.
const SEAT_RETURN_MARKERS = Object.fromEntries(SEAT_TOOL_NAMES.map((seat) => [seat, `${seat.toUpperCase()}-FINDINGS`]))
// P7-T11 批2: the multimodal-looker seat must really CALL read_image on a controlled fixture,
// so the visual chain is witnessed (not just the tool face). The fixture is generated here — a
// valid 4x4 magenta PNG for the normal arm, and an incompressible noise PNG above the native
// per-image ceiling for the oversized arm (FRESH_OVERSIZED_IMAGE=1), which is how the S-30
// criteria (b)/(c) get real evidence on the route we actually use.
const VISION_IMAGE_NAME = 'p7t11-looker-fixture.png'
const VISION_ANSWER_TOKEN = 'LOOKER-IMAGE-SEEN-4x4-MAGENTA'
// the native per-image byte ceiling of the route our seats really use:
// @deepseek-ai/dsh-llm-deepseek/src/request-pricing.ts:26 DEFAULT_REQUEST_IMAGE_MAX_BYTES = 2 MiB
const NATIVE_MAX_REQUEST_IMAGE_BYTES = 2 * 1024 * 1024
const OVERSIZED_IMAGE = process.env.FRESH_OVERSIZED_IMAGE === '1'
// RULING: 单张 ~3 MiB 源图的原生正例 = 降采样/重编码后成功（不是 IMAGE_OFFLOAD_REQUIRED）。
// 累积/数量边界（128 MiB raw / 20 MiB inline / 600 张）是另一层，用可控小阈值触发：
// FRESH_IMAGE_BUDGET=N 把该路由的 maxImagesPerRequest 压到 N，让 looker 读第二张图越界。
const IMAGE_BUDGET = Number(process.env.FRESH_IMAGE_BUDGET ?? 0)
const VISION_IMAGE_NAME_2 = 'p7t11-looker-fixture-b.png'
// A PNG written by hand (zlib + crc32), so the fixture is reproducible with no image library:
// noise=true produces incompressible scanlines, i.e. a file above the ceiling that is still a
// structurally valid PNG — the ceiling counts BYTES, and that is exactly what S-30 would resize.
function writeFixturePng(path, { sizePx, noise = false }) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const crc = Buffer.alloc(4); crc.writeUInt32BE((crc32(Buffer.concat([type, data])) & 0xffffffff) >>> 0)
    return Buffer.concat([len, type, data, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(sizePx, 0); ihdr.writeUInt32BE(sizePx, 4)
  ihdr[8] = 8; ihdr[9] = 2 // 8-bit truecolour
  let seed = 0x2f6e2b1
  const rows = []
  for (let y = 0; y < sizePx; y++) {
    const row = Buffer.alloc(1 + sizePx * 3)
    if (noise) {
      for (let i = 1; i < row.length; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; row[i] = (seed >> 7) & 0xff }
    } else {
      for (let x = 0; x < sizePx; x++) { row[1 + x * 3] = 255; row[1 + x * 3 + 1] = 0; row[1 + x * 3 + 2] = 255 }
    }
    rows.push(row)
  }
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk(Buffer.from('IHDR'), ihdr),
    chunk(Buffer.from('IDAT'), deflateSync(Buffer.concat(rows), { level: noise ? 0 : 9 })),
    chunk(Buffer.from('IEND'), Buffer.alloc(0)),
  ])
  writeFileSync(path, png)
  return png.length
}
/** read the looker child's own session and report what the image chain really did */
function readLookerImageEvidence(dshHome, token = VISION_ANSWER_TOKEN) {
  const files = listLiveSessionFiles(dshHome)
  const file = files.find((f) => readFileSync(f, 'utf8').includes('MOCKROLE=lane-multimodal-looker'))
  if (!file) return { found: false, file: null, toolCalled: false, toolCallCount: 0, imageOccurrences: 0, imageBytes: 0, images: [], toolErrors: [], answerAfterTool: false, budgetError: false, offloadCount: -1, toolFace: [] }
  const lines = readFileSync(file, 'utf8').split('\n')
  let toolAt = -1, answerAt = -1, occurrences = 0, bytes = 0, named = false, toolCallCount = 0, offloadCount = -1
  const images = []
  const toolErrors = []
  lines.forEach((line, i) => {
    if (!line.trim()) return
    let row
    try { row = JSON.parse(line) } catch { return }
    const s = JSON.stringify(row)
    if (/"type":\s*"tool\/call"/.test(s) && /"name":\s*"read_image"/.test(s)) { toolCallCount++; if (toolAt < 0) toolAt = i }
    if (answerAt < 0 && s.includes(token) && /"type":\s*"(assistant\/message|text)"/.test(s)) answerAt = i
    // walk the parsed row for any image content object and sum its base64 payload bytes
    const walk = (v) => {
      if (Array.isArray(v)) return v.forEach(walk)
      if (v && typeof v === 'object') {
        if (v.type === 'image') {
          occurrences++
          // Structured, not textual: the harness stores an image as a content-addressed
          // attachment reference, and the fields below are the ones the route's budgets are
          // computed against. No inline base64 ever reaches the transcript.
          const a = v.attachment ?? {}
          if (typeof a.bytes === 'number') bytes += a.bytes
          images.push({
            attachmentId: typeof a.attachmentId === 'string' ? a.attachmentId : null,
            mediaType: typeof a.mediaType === 'string' ? a.mediaType : null,
            bytes: typeof a.bytes === 'number' ? a.bytes : null,
            width: typeof a.width === 'number' ? a.width : null,
            height: typeof a.height === 'number' ? a.height : null,
          })
        }
        // a tool result that failed is read as a STRUCTURED field, never by grepping prose
        if (v.isError === true) {
          const txt = Array.isArray(v.content) ? v.content.map((c) => (typeof c?.text === 'string' ? c.text : '')).join(' ') : ''
          toolErrors.push(txt.slice(0, 400))
        }
        Object.values(v).forEach(walk)
      }
    }
    walk(row)
    // NARROW by ruling: only the host's own machine-readable budget failure counts.
    // Grepping persona rows or prose for offload|too large produced false greens.
    if (/IMAGE_OFFLOAD_REQUIRED/.test(s) || /exceed the route budget/.test(s)) named = true
    if (/"offloadImages":\s*\d+/.test(s)) offloadCount = Number((s.match(/"offloadImages":\s*(\d+)/) ?? [, -1])[1])
  })
  const face = new Set()
  for (const line of lines) {
    if (line.includes('"request/header"')) for (const m of line.matchAll(/"name":\s*"([a-z_0-9]+)"/g)) face.add(m[1])
  }
  return {
    found: true, file, toolCalled: toolAt >= 0, toolCallLine: toolAt, answerLine: answerAt,
    toolCallCount, imageOccurrences: occurrences, imageBytes: bytes, images, toolErrors,
    answerAfterTool: toolAt >= 0 && answerAt > toolAt,
    budgetError: named, offloadCount, toolFace: [...face].sort(),
  }
}
/** the byte ceiling check, split out so the oversized arm is an explicit expectation, not an accident */
/**
 * RULING (c) reversed: a ~3 MiB source image is a POSITIVE case — the host downsamples /
 * re-encodes and the seat answers. So the predicate is about the projection: every image the
 * seat used must stay inside the route's encoded-byte target and must never be enlarged
 * relative to the source fixture we wrote. A budget failure is NOT expected here.
 */
/**
 * The transcript keeps the NORMALIZED SOURCE attachment (mediaType/bytes/width/height of
 * what read_image produced). The ENCODED projection the route actually sent is a different
 * face, and it is observable: the mock records every lane request body. Walk those bodies
 * for inline data URLs — that is the projection, measured in decoded bytes.
 */
function readLookerRequestProjection(requests, laneName) {
  const parts = []
  let requestsSeen = 0
  const walk = (node, at) => {
    if (typeof node === 'string') {
      const m = /^data:([\w/+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(node)
      if (m) parts.push({ mediaType: m[1], bytes: Math.floor((m[2].length * 3) / 4), via: 'data-url', at })
      return
    }
    if (node && typeof node === 'object' && !Array.isArray(node) && node.type === 'image' && node.source) {
      // serialize.ts:76-77 — the route emits {type:'image',source:{type:'base64',media_type,data}}
      // inline, or {type:'image',source:{type:'file',file_id}} once the inline budget is spent.
      const src = node.source
      if (src.type === 'base64' && typeof src.data === 'string') {
        parts.push({ mediaType: src.media_type ?? null, bytes: Math.floor((src.data.length * 3) / 4), via: 'inline-base64', at })
      } else if (src.type === 'file') {
        parts.push({ mediaType: src.media_type ?? null, bytes: null, via: 'file-id', at })
      }
    }
    if (Array.isArray(node)) return node.forEach((v, i) => walk(v, `${at}[${i}]`))
    if (node && typeof node === 'object') return Object.entries(node).forEach(([k, v]) => walk(v, `${at}.${k}`))
  }
  for (const r of requests) {
    if (r.role !== laneName) continue
    requestsSeen++
    walk(r.body, `req${requestsSeen}`)
  }
  return { requestsSeen, parts }
}

/** The wire projection has to satisfy the route's encoded-byte target; an empty image face
 * is NOT a pass — that is the false-green the sourceBytes reading used to allow. */
function wireProjectionWithinTarget(parts) {
  const max = Math.max(0, ...parts.map((x) => x.bytes))
  if (parts.length === 0) return { ok: false, max, why: 'no image part reached the recorded request body' }
  if (parts.some((x) => x.via === 'file-id' && x.bytes === null)) return { ok: false, max, why: 'the route handed the image to the Files API (file_id); the encoded bytes are not on the request face' }
  if (max > NATIVE_MAX_REQUEST_IMAGE_BYTES) return { ok: false, max, why: `projected ${max} B exceeds the ${NATIVE_MAX_REQUEST_IMAGE_BYTES} B encoded target` }
  return { ok: true, max, why: 'inside the encoded target' }
}

function lookerProjectionWithinTargets(evidence, { sourceBytes, sourceMaxEdge, budgetArmed }) {
  if (budgetArmed && !evidence.budgetError) return { ok: false, why: 'the armed budget threshold produced no named failure' }
  if (!budgetArmed && evidence.budgetError) return { ok: false, why: 'a budget failure appeared where a resized success is expected' }
  if (evidence.images.length === 0) return { ok: false, why: 'no structured image attachment was recorded' }
  for (const img of evidence.images) {
    if (typeof img.bytes !== 'number' || img.bytes <= 0) return { ok: false, why: 'attachment bytes missing' }
    if (img.bytes > sourceBytes) return { ok: false, why: `attachment ${img.bytes} B is larger than the ${sourceBytes} B source (enlargement)` }
    const edge = Math.max(img.width ?? 0, img.height ?? 0)
    if (edge > sourceMaxEdge) return { ok: false, why: `projection edge ${edge} exceeds the source edge ${sourceMaxEdge}` }
    if (edge > REQUEST_IMAGE_MAX_DIMENSION) return { ok: false, why: `projection edge ${edge} exceeds the provider per-side limit` }
  }
  return { ok: true, why: 'inside the route target, never enlarged' }
}
const REQUEST_IMAGE_MAX_DIMENSION = 4096
const DELEGATION_TOOL_ALIASES = ['explore', 'call_omo_explore']
const carriesDelegationTool = (names) => DELEGATION_TOOL_ALIASES.some((n) => names.includes(n))

const OWNED_MOCK_ROLES = [
  'concerto',
  'explore', 'hephaestus', 'oracle', 'librarian', 'plan-consultant',
  'plan-reviewer', 'atlas', 'multimodal-looker', 'sisyphus-junior', 'prometheus',
]
/** the 1+1 acceptance shape exercises these two lanes; the rest are marked but idle */
const EXERCISED_LANES = { concerto: 'conductor', explore: 'explore' }
function buildLaneMap(roles = OWNED_MOCK_ROLES) {
  return Object.fromEntries(roles.map((role) => [role, EXERCISED_LANES[role] ?? `lane-${role}`]))
}

/**
 * The driver-side mirror of the plugin's pre-flight. Returns the problem list (empty ⇒
 * well-formed) instead of throwing, because a failed acceptance must NAME the defect in
 * the ledger rather than crash the run: key set must equal the owned roles exactly, and
 * every lane must be well-formed and distinct.
 */
function validateLaneMap(map, owned = OWNED_MOCK_ROLES) {
  const problems = []
  const keys = Object.keys(map ?? {})
  const missing = owned.filter((role) => !keys.includes(role))
  const extra = keys.filter((role) => !owned.includes(role))
  if (missing.length > 0) problems.push(`missing owned role(s): [${missing.join(', ')}]`)
  if (extra.length > 0) problems.push(`role key(s) the plugin does not own: [${extra.join(', ')}] (role ids, not presetIds)`)
  const seen = new Map()
  for (const [role, lane] of Object.entries(map ?? {})) {
    if (typeof lane !== 'string' || !/^[A-Za-z0-9_-]+$/.test(lane)) problems.push(`lane for '${role}' is malformed: ${JSON.stringify(lane)}`)
    else if (seen.has(lane)) problems.push(`roles '${seen.get(lane)}' and '${role}' share lane '${lane}'`)
    else seen.set(lane, role)
  }
  return problems
}

const LEGS = [
  {
    // T12b FLIP RETIREMENT: the fresh-legacy leg (real 0.2.0-rc.2 machine CLI)
    // is REMOVED here — see the LEGS header block; its registry entry, count
    // floor, --only mapping and exit code 2/4 retired in the same edit.
    name: 'fresh-rc2',
    version: '0.2.2-rc.2',
    shape: E2E_SHAPE_ACTIVATION,
    binJs: GLOBAL_DSH_BINJS, // = the machine's global dsh CLI, 0.2.2-rc.2 since the flip (command -v + realpath — never a hardcoded user path)
    binJsClaim: 'global dsh on PATH (resolved via command -v + realpath) — 0.2.2-rc.2 since the T12b flip',
    pathPrepend: [], // the global bin IS rc.2 now; the retired pre-flip /tmp/dsh-0.2.2-rc.2 tree is gone
    installerEnv: { OMO_ALLOW_UNTESTED_DSH: '1' }, // M-1 dev override per task book — DP-1' FACT (F4b rewrite): the exact pin passes via ARM 1, so on this rc.2 leg the override is a SILENT no-op (pin-install-silent-no-override-warning asserts zero override-WARNING lines here); the override's loud-WARNING face is observed on the non-pin <=ceiling stub install (0.2.2-rc.1 + override, raw-warning-override-leg.log), and an override above the ceiling is REFUSED (arm 3, guard-refuse probe). Pin silent; override loud only off-pin; ceiling absolute.
    // F1 (ARB-4 C2): the OMO_RUNTIME_SHAPE knob is DELETED here — the fresh
    // install path must be the DEFAULT path: no env, probe settles the shape,
    // consumers no longer read it, team surfaces admit on the host face.
    // P7-T9 批1: the installed managed section under OMO_INSTALL_ARTIFACT carries the
    // four production plugin rows + the LSP row; the product PRESETS are contributed by
    // their dynamic composition owner (registered as the open mock-lane seam), so the
    // retired dev-source expectation (id: preset-concerto / preset-omo-explore) is gone.
    expectPatchIncludes: ['id: omo-agents', 'id: omo-hooks', 'id: omo-commands', 'id: omo-team', 'id: omo-lsp', 'disabled: true'],
    expectPatchExcludes: ['{{cwd}}'],
    // P7-T9 批2: the lane marker is NO LONGER stamped into a patch (the artifact composes
    // the presets dynamically, so there is no static persona row to stamp). The driver now
    // hands the composition owner a role→lane map through the double opt-in env pair
    // OMO_TEST_MOCKROLE=1 + OMO_TEST_MOCKROLE_MAP=<json>.
    // F01: keys are the ELEVEN OWNED ROLE IDS (concerto + the ten roster role ids).
    // 'omo-explore' etc. are presetIds and are rejected by the plugin's pre-flight, which
    // is exactly the boot failure this批3 item is about.
    mockLaneMap: buildLaneMap(),
  },
]

/**
 * The eleven roles the installed omo-agents owns for lane marking: the conductor plus the
 * ten roster seats' ROLE ids (`DELEGATION_ENTRIES[].id` — NOT their presetIds; a presetId
 * key is rejected by the plugin's own pre-flight, which is why FRESH_MOCKROLE_TABLE is
 * pinned from the real ids). Kept here as data so the validator below can demand the FULL
 * key set, and so a roster change shows up as a named mismatch instead of a silent 4xx.
 */
// ── assertion ledger ───────────────────────────────────────────────────────────
function ledger(name) {
  const rows = []
  return {
    check(id, ok, detail = '') {
      rows.push({ id, ok: ok === true, detail: String(detail).slice(0, 400) })
      console.log(`[${name}] ${ok === true ? 'PASS' : 'FAIL'} ${id}${detail ? ` — ${String(detail).slice(0, 200)}` : ''}`)
      return ok === true
    },
    get rows() { return rows },
    get reds() { return rows.filter((r) => !r.ok).map((r) => r.id) },
  }
}

// ── wire tools[] name extraction (F-1) ─────────────────────────────────────────
// The two lanes speak DIFFERENT dialects against the same mock: the conductor rides
// the Messages dialect (tools[] rows are FLAT — {name, description, input_schema}),
// the explore children ride OpenAI chat-completions (tools[] rows are NESTED —
// {type:'function', function:{name, parameters}}). The first revision extracted
// `String(d?.name ?? d)`, which on a nested row stringifies to `[object Object]`:
// every wire-f10 / AC-6b absence check then compared literals against a placeholder
// and passed vacuously on BOTH legs (the conductor face was fine, which is exactly
// why the defect survived a green run). Extraction now walks every shape the two
// dialects emit and returns null for an unresolvable row — a null lands as a LOUD
// unnamed row (RED), never laundered into a name.
function wireToolName(d) {
  if (typeof d === 'string') return d.trim() === '' ? null : d.trim()
  if (d === null || typeof d !== 'object') return null
  for (const k of ['name', 'toolName', 'functionName', 'id']) {
    const v = d[k]
    if (typeof v === 'string' && v.trim() !== '') return v.trim()
  }
  for (const k of ['function', 'tool', 'spec', 'definition', 'schema']) {
    const nested = wireToolName(d[k])
    if (nested !== null) return nested
  }
  return null
}

// ── per-leg assertion registry (F-4, exhaustive per R1-F-A) ────────────────────
// The b2 tester deleted ONE assertion line (explore 子会话首轮) and both legs stayed
// green — only a shared 76<78 count tripwire outside the leg noticed. Each leg now
// owns its own minimum: every id below must appear in THIS leg's ledger, and the
// leg's total must sit at or above its floor. A single-point deletion therefore
// turns THAT leg RED and the driver exits non-zero (2 legacy / 3 rc2 / 4 both),
// instead of silently shrinking the ledger. 'rule@*' = prefix rule (≥1 match), for
// ids carrying a runtime uuid tag.
// R1-F-A (MAJOR): this list used to be NON-exhaustive (legacy 9 / rc2 16 emitted
// ids uncovered — deleting them stayed GREEN inside the floor budget). It is now
// the COMPLETE per-leg emitted-id set: exact ids wherever the tag is stable
// (incl. every patch-contains:*/patch-absent:*/plugin-add:*/resolve-*- triple and
// the guard/wire families), '@*' ONLY where the tag is a runtime uuid. The foot
// check 'leg-emitted-ids-all-registered' fails the leg LOUD if an id is ever
// emitted that no rule covers — registry lag can no longer hide uncovered checks.
const FOOT_CHECK_IDS = ['leg-required-checks-complete', 'leg-emitted-ids-all-registered', 'leg-check-count-floor']
// T12b FLIP RETIREMENT: the 'fresh-legacy' registry entry (and with it its
// legacy-only ids — version-is-0.2.0-rc.2, patch-contains:{{cwd}},
// patch-absent:id_preset-omo-explore, the concerto-only resolve triple) is
// REMOVED with the leg; the registry is single-leg by construction now, and the
// foot check 'leg-emitted-ids-all-registered' keeps it that way — a re-emerged
// legacy id with no rule lands LOUD RED.
const LEG_REQUIRED_CHECK_IDS = {
  'fresh-rc2': [
    'bin-resolved', 'version-is-0.2.2-rc.2', 'installer-rc0', 'installed-patch-exists',
    'warning-untested-dsh-override', 'install-names-artifact-source', 'pin-install-silent-no-override-warning',
    // P7-T9 批1 — the single-source (artifact) face. 'warning-local-sources' and the four
    // checkout 'plugin-add:omo-*' ids are RETIRED here: the driver no longer adds them, and
    // the foot check proves no emission can drift from this list in either direction.
    'artifact-resolved', 'artifact-entry-short-circuits-before-installer', 'install-mode-complete-product', 'install-mode-no-working-tree-source',
    'artifact-release-root-exists', 'all-production-sources-outside-checkout',
    'plugin-delivered:omo-agents', 'plugin-delivered:omo-hooks', 'plugin-delivered:omo-commands', 'plugin-delivered:omo-team',
    'patch-row:omo-agents', 'patch-row:omo-hooks', 'patch-row:omo-commands', 'patch-row:omo-team',
    'probe-not-in-artifact', 'probe-row-has-no-config', 'probe-package-declares-no-surfaces',
    'probe-face-assertions-sensitive-to-probe-absence', 'probe-installed-payload-registers-zero-surfaces', 'probe-absent-from-artifact-manifest',
    'no-checkout-production-add-in-driver', 'stamp-lanes-retired-on-artifact-face', 'no-artifact-named-red', 'no-artifact-wrote-nothing',
    'dump-config-rc0', 'dump-no-unmatched-patch', 'dump-composition-health',
    'dump-row:omo-agents', 'dump-row:omo-hooks', 'dump-row:omo-commands', 'dump-row:omo-team',
    'plugin-load:omo-agents', 'plugin-load:omo-hooks', 'plugin-load:omo-commands', 'plugin-load:omo-team',
    'guard-refuse-rc-nonzero', 'guard-refuse-named-message', 'guard-refuse-zero-write-claim',
    'guard-first-before-write-banner', 'guard-refuse-wrote-nothing',
    'patch-contains:id_omo-agents', 'patch-contains:id_omo-hooks', 'patch-contains:id_omo-commands',
    'patch-contains:id_omo-team', 'patch-contains:id_omo-lsp', 'patch-contains:disabled_true',
    'patch-absent:{{cwd}}',
    'plugin-add:fresh-probe', 'artifact-carries-mockrole-seam', 'mock-lane-map-env-passed', 'boot-ready', 'concerto-session-created',
    'first-prompt-turn-completed', 'delegation-tool-call-invoked', 'explore-child-ran-first-turn',
    'explore-child-executed-read', 'child-read-scope-partition',
    'rc2-activation-started-subagent-face', 'rc2-child-own-session-log', 'rc2-child-first-turn-anchor-count',
    'conductor-summary-closes-delegation', 'probe-fired-post-settle', 'probe-faces-captured>=2',
    'f11-selfbuilt-seat-face-carries-explore', 'child-face-captured',
    'f10-child-no-apply_patch@*', 'ac6b-child-no-delegation-face@*',
    'f11-probe-face-captured-no-team-task@*', 'bundle-off@*',
    // 11-preset runtime enumeration (concerto + omo-<seat> ×10), generated from the same
    // list the probe is asked for, so an unrequested target cannot hide.
    ...RESOLVE_TARGET_IDS.flatMap((t) => [`resolve-${t}-not-threw`, `resolve-${t}-not-broken`, `resolve-${t}-present`]),
    'wire-names-resolved-no-object-object', 'wire-names-realnames@*',
    'wire-explore-carries-read', 'wire-conductor-carries-seat-tool-explore',
    'wire-f10-explore-no-apply_patch', 'wire-ac6b-explore-no-delegation-face',
    'wire-bundle-off@*',
    // 批5 — F11 adjudication ① + the four-class schema matrix + the 10-seat matrix
    'wire-f11-team_task_present@conductor', 'wire-team_task_absent@*',
    'wire-read-only-face@*', 'wire-worker-face@*', 'wire-orchestrator-face@*', 'wire-allowlist-face@*',
    'mock-lane-covers-all-seat-lanes', 'wire-faces-cover-all-seat-lanes', 'delegation-invokes-cover-all-seats',
    // 批5 — the T7 capability matrix, driven from the driver: idempotent re-install (twice,
    // from two cwds), restart, the corrupt-artifact rollback face, and the bundle arms.
    'reinstall-idempotent-rc0', 'reinstall-zero-drift', 'reinstall-nested-cwd-rc0',
    'restart-boot-ready', 'restart-plugin-load-replayed',
    'corrupt-artifact-rc-nonzero', 'corrupt-artifact-named-failure', 'corrupt-artifact-wrote-nothing',
    // 批6 — measured bundle support matrix (SEC-4 form: named refusal before the first write)
    'bundle-on-refuses-before-write', 'bundle-on-named-refusal', 'bundle-on-wrote-nothing',
    'bundle-template-pair-arm-installs',
    // 批6 — per-seat return attribution (a finding must come back in ITS OWN seat's session)
    'seat-returns-landed-before-attribution', 'child-session-attribution@*',
    // 批6 — what actually changes between two installer passes (the drift decomposition)
    'reinstall-runtime-write-is-measured-or-absent',
    // 批8 — RULING-T9-D1: no teardown before the LIVE transcripts settle; the archive must
    // mirror the live tree; the fan-out arm is proven out of the transcript itself.
    'live-settlement-before-teardown', 'ev-archive-mirrors-live-sessions', 'seat-fan-out-order-matches', 'looker-read-image-tool-called', 'looker-image-occurrence-in-child-session',
    'looker-image-projection-no-upscale-in-child-session',
    'looker-image-request-projection-encoded-under-target', 'looker-answer-follows-image-tool', 'looker-tool-face-exactly-read-read-image', 'looker-image-budget-named-or-absent',
    ...FOOT_CHECK_IDS,
  ],
}
// Floors measured on this revision's RAW run (see the leg SUMMARY line it prints);
// they sit a few checks under the observed total so honest drift is tolerated while
// any deleted assertion trips the leg. (UNCHANGED per task book — the exhaustive
// registry binds assertion IDENTITY; the floor stays as the redundant count trip.
// T12b: the 'fresh-legacy' floor retired with the leg.)
const LEG_CHECK_COUNT_FLOOR = { 'fresh-rc2': 50 }

function requiredCheckIdsFor(legName) { return LEG_REQUIRED_CHECK_IDS[legName] ?? [] }
function matchesRule(id, rule) {
  return String(rule).endsWith('*')
    ? String(id).startsWith(String(rule).slice(0, -1))
    : String(id) === String(rule)
}
function missingRequiredIds(required, present) {
  return (required ?? []).filter((rule) => !(present ?? []).some((id) => matchesRule(id, rule)))
}
// R1-F-A exhaustiveness face: ids the ledger EMITTED that NO registry rule covers.
function unregisteredIds(required, present) {
  return (present ?? []).filter((id) => !(required ?? []).some((rule) => matchesRule(id, rule)))
}

// ── MOCKROLE stamping into the INSTALLED patch.yml (declaration face) ────────
// Inserts `MOCKROLE=<lane>` as the FIRST content line of the lane's block scalar.
// Idempotent; LOUD (throws) on any missing anchor — a silent miss would make the
// mock's 4xx look like a product bug.
function stampLanes(patchPath, pairs) {
  const lines = readFileSync(patchPath, 'utf8').split('\n')
  const stamped = []
  for (const { sectionAnchor, header, lane } of pairs) {
    const sectionIdx = lines.findIndex((l) => l.trim() === sectionAnchor)
    if (sectionIdx === -1) throw new Error(`stamp: section anchor '${sectionAnchor}' not found`)
    const sectionIndent = lines[sectionIdx].search(/\S/)
    let headerIdx = -1
    for (let i = sectionIdx + 1; i < lines.length; i++) {
      const line = lines[i]
      const t = line.trimStart()
      if ((t === `${header}: |-` || t.startsWith(`${header}: |-`) || t === `${header}: |`) && line.search(/\S/) > sectionIndent) { headerIdx = i; break }
      if (t.startsWith('- id: ') && line.search(/\S/) <= sectionIndent) break
    }
    if (headerIdx === -1) throw new Error(`stamp: '${header}: |-' not found under '${sectionAnchor}'`)
    const indent = ' '.repeat(lines[headerIdx].search(/\S/) + 2)
    const marker = `${indent}MOCKROLE=${lane}`
    if (lines[headerIdx + 1] === marker) { stamped.push(`${lane}:already`); continue }
    if ((lines[headerIdx + 1] ?? '').includes('MOCKROLE=')) throw new Error(`stamp: foreign MOCKROLE line under '${sectionAnchor}'`)
    lines.splice(headerIdx + 1, 0, marker)
    stamped.push(`${lane}@${headerIdx + 2}`)
  }
  writeFileSync(patchPath, lines.join('\n'))
  return stamped
}

// ── probe plugin (written INTO THE SANDBOX ONLY — never into the repo) ───────
// post-settle semantics: the RESOLVE pass fires only after the driver's sentinel
// appears (post-delegation-settle); tool faces accumulate at `agent/created`.
// Every service read is duck-typed; failures land as named ok:false rows, never
// laundered into an empty list. One protocol line: FRESH-PROBE-JSON= (last wins).
const PROBE_PKG = '@omo-e2e/fresh-probe-plugin'
const PROBE_JS = `// fresh-probe-plugin — GENERATED by scripts/fresh-install-drive.mjs into the sandbox
// only (never a tracked repo file). Read-only observation; protocol carrier: boot
// stdout, marker FRESH-PROBE-JSON= (last wins; the driver accepts ONLY the
// postSettle:true line). THIS revision is the run5-proven byte set (it emitted on
// BOTH generations); the run6-8 additions (layers walk / race / refire) broke the
// dsh import on rc.2 (failed-to-import SyntaxError, boot.log) and are reverted,
// registered. The wire tool[] faces (tool-catalog-wire.json) carry F-10/F-11/AC-6b
// on BOTH legs regardless — TRUE only as of F-1: the wire name extraction used to
// yield "[object Object]" for the nested OpenAI rows (the whole explore lane), which
// made those checks byte-vacuous; they now bind real tool names (driver wireToolName).
import { existsSync } from 'node:fs'
export const name = 'fresh-probe-plugin'
export const inject = ['agents', 'tools']
const log = (m) => console.log('[fresh-probe] ' + m)
const MARK = 'FRESH-PROBE-JSON='
const SENTINEL = process.env.OMO_FRESH_PROBE_SENTINEL || ''
const TARGET_IDS = (process.env.OMO_FRESH_PROBE_TARGETS || 'concerto,omo-explore').split(',').filter(Boolean)
const sorted = (defs) => (Array.isArray(defs) ? defs : []).map((d) => String((d && (d.name ?? d.id)) ?? d)).sort()
async function defsVia(tools, agent) {
  const attempts = []
  if (!tools) return { ok: false, names: [], via: null, attempts: ['TOOLS-SERVICE-MISSING'] }
  for (const m of (agent === undefined ? ['definitions', 'list', 'all'] : ['definitions', 'list'])) {
    if (typeof tools[m] !== 'function') { attempts.push(m + ':absent'); continue }
    try {
      let defs = agent === undefined ? tools[m]() : tools[m](agent)
      if (defs && typeof defs.then === 'function') defs = await defs
      if (Array.isArray(defs)) return { ok: true, names: sorted(defs), via: m, attempts }
      attempts.push(m + ':not-array')
    } catch (e) { attempts.push(m + ':THREW ' + String(e && e.message || e).slice(0, 140)) }
  }
  return { ok: false, names: [], via: null, attempts, note: 'NO-FACE-ANSWERED' }
}
async function resolveTargets(ctx) {
  const rows = []
  for (const id of TARGET_IDS) {
    const attempts = []
    let hit = null
    for (const svcName of ['agentPresets']) {
      let svc = null
      try { svc = ctx.get(svcName) } catch (e) { attempts.push(svcName + ':GET-THREW ' + String(e && e.message || e).slice(0, 90)); continue }
      if (!svc) { attempts.push(svcName + ':undefined'); continue }
      for (const m of ['resolve', 'get', 'read']) {
        if (typeof svc[m] !== 'function') continue
        try {
          let v = svc[m](id)
          if (v && typeof v.then === 'function') v = await v
          attempts.push(svcName + '.' + m + ':' + (v == null ? 'null' : 'HIT'))
          if (v != null && hit === null) hit = { via: svcName + '.' + m, value: v }
        } catch (e) { attempts.push(svcName + '.' + m + ':THREW ' + String(e && e.message || e).slice(0, 140)) }
      }
    }
    rows.push({
      targetId: id,
      resolved: hit !== null,
      via: hit ? hit.via : null,
      threw: hit === null ? 'ALL-FACES-THREW-or-ABSENT' : null,
      broken: hit && typeof hit.value === 'object' && 'broken' in hit.value ? hit.value.broken : null,
      attempts,
    })
  }
  return rows
}
export function apply(ctx) {
  log('loaded')
  const seen = []
  let fired = false
  let seq = 0
  const emit = async (trigger) => {
    let tools = null
    try { tools = ctx.get ? ctx.get('tools') : null } catch (e) { tools = null }
    const rootTools = await defsVia(tools, undefined)
    const postSettle = SENTINEL !== '' && existsSync(SENTINEL)
    for (const row of seen) {
      if (row.visibleNames === null) {
        const face = await defsVia(tools, row.agentRef)
        if (face.ok) { row.visibleNames = face.names; row.note = (face.via ?? '') + ' ok' }
      }
    }
    const value = {
      seq: ++seq,
      trigger: String(trigger),
      ts: Date.now(),
      postSettle,
      rootTools,
      agents: seen.map(function (r) { const c = {}; for (const k in r) if (k !== 'agentRef') c[k] = r[k]; return c }),
      resolved: postSettle ? await resolveTargets(ctx) : { pending: 'sentinel-not-yet' },
    }
    console.log(MARK + JSON.stringify(value))
  }
  ctx.on('agent/created', function (ev) {
    const agent = ev && ev.agent
    const row = { agentId: String((agent && agent.id) ?? 'NO-ID'), name: String((agent && agent.name) ?? ''), source: String((ev && ev.source) ?? 'none'), visibleNames: null, note: 'pending', agentRef: agent }
    seen.push(row)
    emit('agent/created:' + row.agentId)
  })
  const tick = function () {
    if (!fired && SENTINEL !== '' && existsSync(SENTINEL)) {
      fired = true
      setTimeout(function () { emit('post-settle-sentinel') }, 2500)
      return
    }
    setTimeout(tick, 700)
  }
  setTimeout(tick, 700)
  emit('boot')
}
`


// ── dsh boot / RPC (drive.mjs transport-adaptive discipline) ──────────────────
let rpcCounter = 0
async function rpc(boot, method, payload) {
  const res = await fetch(`http://127.0.0.1:${boot.port}/api/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(boot.cookie ? { cookie: boot.cookie } : {}) },
    body: JSON.stringify({ type: 'client-request', rpcId: `fresh-${method}-${++rpcCounter}`, method, payload }),
    signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
  })
  const text = await res.text()
  let body
  try { body = JSON.parse(text) } catch { throw new Error(`rpc ${method}: HTTP ${res.status} non-JSON: ${text.slice(0, 300)}`) }
  if (res.status !== 200) throw new Error(`rpc ${method}: HTTP ${res.status}: ${text.slice(0, 300)}`)
  if (!body.result || body.result.ok !== true) throw new Error(`rpc ${method} failed: ${JSON.stringify(body.result ?? body).slice(0, 300)}`)
  return body.result.value
}
async function mintCookie(port, token) {
  const res = await fetch(`http://127.0.0.1:${port}/?token=${encodeURIComponent(token)}`, { redirect: 'manual', signal: AbortSignal.timeout(RPC_TIMEOUT_MS) })
  await res.text()
  const cookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [res.headers.get('set-cookie') ?? '']
  const pair = cookies.map((c) => c.split(';', 1)[0]).find((c) => c.startsWith('dsh-auth-'))
  if (!pair) throw new Error('mintCookie: no dsh-auth-* cookie minted')
  return pair
}
function bootDsh(binJs, sandbox, env) {
  return new Promise((ok, bad) => {
    const child = spawn(process.execPath, [binJs, '--profile', 'web', '--patch', './fresh-overlay.yml', '--port', '0', '--no-open'], { cwd: sandbox.project, env })
    let log = ''
    let settled = false
    const onData = (chunk) => {
      log += chunk.toString('utf8')
      try { writeFileSync(join(sandbox.root, 'boot.log'), log) } catch { /* sandbox torn down: in-memory log stays truth */ }
      if (settled) return
      const m = /dsh web: http:\/\/127\.0\.0\.1:(\d+)(?:\/\?token=([A-Za-z0-9_-]+))?/.exec(log)
      if (!m) return
      settled = true
      const port = Number(m[1])
      if (!m[2]) return ok({ child, port, transport: 'rc6-flat', get log() { return log } })
      mintCookie(port, m[2]).then((cookie) => ok({ child, port, transport: 'web-remote', cookie, get log() { return log } }), bad)
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    child.once('error', bad)
    child.once('exit', (code) => { if (!settled) bad(new Error(`dsh exited ${code} before readiness (boot.log mirrored at ${join(sandbox.root, 'boot.log')})`)) })
    setTimeout(() => { if (!settled) bad(new Error(`no readiness line within ${BOOT_TIMEOUT_MS}ms`)) }, BOOT_TIMEOUT_MS)
  })
}
function stopDsh(child) {
  return new Promise((ok) => {
    if (child.exitCode !== null || child.signalCode !== null) return ok()
    const t = setTimeout(() => child.kill('SIGKILL'), 15_000)
    child.once('exit', () => { clearTimeout(t); ok() })
    child.kill('SIGTERM')
  })
}
const sessionCreate = (boot, request) => boot.transport === 'rc6-flat'
  ? rpc(boot, 'session.create', request)
  : rpc(boot, 'session/create', { args: { request } })
const sessionPrompt = (boot, request) => boot.transport === 'rc6-flat'
  ? rpc(boot, 'session.prompt', request)
  : rpc(boot, 'session/prompt', { args: { request: { requestId: randomUUID(), ...request } } })

// ── session JSONL: all plaintext logs, concatenated (parent + children) ───────
function allSessionLogs(dshHome) {
  const root = join(dshHome, 'sessions')
  if (!existsSync(root)) return []
  const out = []
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name)
      if (e.isDirectory()) walk(p)
      else if (/^session.*\.jsonl$/.test(e.name)) out.push(p)
    }
  }
  walk(root)
  return out
}
function corpusOf(dshHome) {
  const files = allSessionLogs(dshHome)
  return { corpus: files.map((f) => { try { return readFileSync(f, 'utf8') } catch { return '' } }).join('\n'), files }
}
async function awaitCorpus(dshHome, needles, timeoutMs = CONTENT_TIMEOUT_MS) {
  const deadline = Date.now() + timeoutMs
  let corpus = '', files = []
  for (;;) {
    ;({ corpus, files } = corpusOf(dshHome))
    if (needles.every((n) => corpus.includes(n))) return { corpus, files, satisfied: true }
    if (Date.now() >= deadline) return { corpus, files, satisfied: false }
    await new Promise((r) => setTimeout(r, 1000))
  }
}

// ── session JSONL event binding (R2-01 / R2-02, b2-r2 review) ──────────────────
// R2-01: the old `delegation-tool-call-on-wire` stringified server.request bodies,
// where the tools[] DEFINITION of call_omo_explore alone entails the literal — the
// R2 attack A1 (mock tool_call renamed to call_omo_bogus) stayed PASS. These
// helpers read the PERSISTED plaintext events instead: a `type:"tool/call"` row
// carrying `data.name` is the runtime INVOCATION, which definitions never produce.
function sessionToolCallEvents(files, name) {
  const hits = []
  for (const f of files) {
    let text = ''
    try { text = readFileSync(f, 'utf8') } catch { continue }
    for (const line of text.split('\n')) {
      if (!line.includes('"type":"tool/call"')) continue
      let ev = null
      try { ev = JSON.parse(line) } catch { continue }
      if (ev && ev.type === 'tool/call' && ev.data && ev.data.name === name) {
        hits.push({ file: f, seq: ev.seq ?? null, callId: ev.data.callId ?? null })
      }
    }
  }
  return hits
}
// R2-02 + T12a D-01/D-02 (B2-R2-delta 收紧): the child must have REALLY executed the
// read tool. T11-B2 left two tightening items registered (tasks.md T11⑥/T12a recipe ③),
// now closed:
//   D-01 — the scan is CHILD-SCOPED. Authority marker (登记选择): the first-line
//     `type:"session"` header's `origin:"subagent"` byte. Chosen over
//     agentPreset/delegationDepth because BOTH legs carry it verbatim (fresh-legacy
//     child header: origin=subagent + delegationDepth=1 but agentPreset=concerto —
//     legacy inherits the parent's preset, so agentPreset='omo-explore' would be a
//     rc2-only filter; fresh-rc2 child: origin=subagent + agentPreset=omo-explore);
//     parent headers carry NO origin at all. The partition is additionally asserted as
//     its own ledger row 'child-read-scope-partition' (both legs, registry-registered).
//   D-02 — pairing is strict, three conditions, each pinned by a negative fixture
//     (cases B/C/D/E of p65t11/b2-r2-delta/raw-probe-r2-02-pairing.json, now RED):
//     (a) call.callId AND result.toolCallId both non-empty strings AND equal — the
//         old `null === null` fallback paired an id-less call with unrelated results;
//     (b) the result sits in the SAME file with numeric seq STRICTLY after the call —
//         the old evs.find matched ANY hit, so a result before the call paired (E);
//         non-numeric seq on either side = order not proven = unpaired;
//     (c) a result WITHOUT an explicit isError=false is UNPROVEN success — the old
//         assertion `isError !== true` laundered the missing flag (D) into success.
//     The assertion now requires `hasResult && isError === false`.
function childSessionLogFiles(files) {
  const out = []
  for (const f of files) {
    let text = ''
    try { text = readFileSync(f, 'utf8') } catch { continue }
    for (const line of text.split('\n')) {
      const t = line.trim()
      if (!t.startsWith('{')) continue
      let h = null
      try { h = JSON.parse(t) } catch { continue }
      if (h && h.type === 'session') { if (h.origin === 'subagent') out.push(f); break }
    }
  }
  return out
}
function childReadExecutions(files) {
  const pairs = []
  // D-01: pair ONLY inside child-scoped logs — a parent-session read (call+result,
  // fully paired) must never satisfy the child claim (probe case B, was GREEN).
  for (const f of new Set(childSessionLogFiles(files))) {
    let text = ''
    try { text = readFileSync(f, 'utf8') } catch { continue }
    const evs = []
    for (const line of text.split('\n')) {
      const t = line.trim()
      if (!t.startsWith('{') || (!t.includes('"type":"tool/call"') && !t.includes('"type":"tool/result"'))) continue
      try { evs.push(JSON.parse(t)) } catch { /* unparseable frame: keep scanning */ }
    }
    for (const c of evs) {
      if (!c || c.type !== 'tool/call' || !c.data || c.data.name !== 'read') continue
      const cid = c.data.callId
      const cidOk = typeof cid === 'string' && cid.trim() !== ''
      const cseq = typeof c.seq === 'number' ? c.seq : null
      let res
      if (cidOk && cseq !== null) {
        res = evs.find((r) => {
          if (!r || r.type !== 'tool/result') return false
          const rid = (r.data && (r.data.toolCallId ?? (r.data.message && r.data.message.toolCallId))) ?? null
          if (!(typeof rid === 'string' && rid.trim() !== '') || rid !== cid) return false // D-02(a)
          const rseq = typeof r.seq === 'number' ? r.seq : null
          return rseq !== null && rseq > cseq // D-02(b)
        })
      }
      const flag = res === undefined ? null : ((((res.data && res.data.message) ? res.data.message.isError : undefined) ?? (res.data ? res.data.isError : undefined)))
      pairs.push({
        file: f, seq: cseq, callId: cidOk ? cid : null,
        hasResult: res !== undefined,
        isError: flag === true ? true : (flag === false ? false : null), // D-02(c): null = UNPROVEN
      })
    }
  }
  return pairs
}

// ── per-leg runner ─────────────────────────────────────────────────────────────
async function runLeg(leg) {
  const ev = join(EVIDENCE_ROOT, leg.name)
  rmSync(ev, { recursive: true, force: true })
  mkdirSync(ev, { recursive: true })
  const A = ledger(leg.name)
  const root = mkdtempSync(join(tmpdir(), `omo-fresh-${leg.name}-`))
  const home = join(root, 'home')
  const dshHome = join(root, 'dsh')
  const project = join(root, 'project')
  const probeDir = join(root, 'probe', 'fresh-probe-plugin')
  for (const d of [home, dshHome, project, probeDir]) mkdirSync(d, { recursive: true })
  const readmePath = join(project, 'README.md')
  // P7-T11 批2: the controlled image fixture, in the SAME project tree the seats read from.
  const visionImagePath = join(project, VISION_IMAGE_NAME)
  const visionFixtureBytes = writeFixturePng(visionImagePath, { sizePx: OVERSIZED_IMAGE ? 1000 : 4, noise: OVERSIZED_IMAGE })
  const visionFixture2Bytes = IMAGE_BUDGET > 0 ? writeFixturePng(join(project, VISION_IMAGE_NAME_2), { sizePx: 4 }) : 0
  const marker = randomUUID()
  writeFileSync(readmePath, `# fresh-install fixture ${leg.name}\nmarker=${marker}\n`)
  const sentinel = join(root, 'probe-scan.touch')
  const toolPnpm = which('pnpm')
  // PATH order is the whole version story: since the T12b flip the MACHINE'S
  // GLOBAL dsh bin IS 0.2.2-rc.2, so the installer's `command -v dsh` + the boot
  // CLI resolve to rc.2 straight off PATH (the retired pre-flip layout prepended
  // the /tmp/dsh-0.2.2-rc.2/.bin of the isolated tree, and fresh-legacy took the
  // global bin as 0.2.0-rc.2 — both gone).
  const globalDshDir = GLOBAL_DSH ? dirname(realpathOf(GLOBAL_DSH).includes('node_modules') ? GLOBAL_DSH : join(GLOBAL_DSH)) : ''
  const PATH = [...leg.pathPrepend, dirname(process.execPath), globalDshDir, toolPnpm ? dirname(realpathOf(toolPnpm)) : '', '/usr/local/bin', '/usr/bin', '/bin'].filter(Boolean).join(':')

  A.check('bin-resolved', Boolean(leg.binJs) && existsSync(leg.binJs), leg.binJsClaim)
  const ver = spawnSync(process.execPath, [leg.binJs, '--version'], { encoding: 'utf8', env: { PATH } })
  A.check(`version-is-${leg.version}`, (ver.stdout ?? '').trim() === leg.version, `rc=${ver.status} out='${(ver.stdout ?? '').trim()}'`)

  // 0) ARTIFACT ENTRY GUARD (批3b): the verdict is computed BEFORE the installer exists as
  // a process. Without exactly one readable artifact the leg stops here as ONE named red —
  // an empty OMO_INSTALL_ARTIFACT would otherwise fall through to the installer's own
  // download / legacy arms, and this acceptance face must never reach those paths.
  const artifactUsable = ARTIFACT_PATH !== '' && existsSync(ARTIFACT_PATH)
  A.check('artifact-resolved', artifactUsable,
    `artifact=${ARTIFACT_PATH || '(none)'} — selection: ${ARTIFACT_NOTE}; sha256=${artifactUsable ? (spawnSync('sha256sum', [ARTIFACT_PATH], { encoding: 'utf8' }).stdout ?? '').split(' ')[0] : 'n/a (no artifact: the installer is NOT invoked)'}`)
  const selfSrc = readFileSync(SELF_PATH, 'utf8')
  // assembled needles: this file must not satisfy its own markers by mentioning them
  const guardMarker = 'ARTIFACT-UNRESOLVED'
  const spawnMarker = ["'scripts', ", "'install-concerto.sh'"].join('')
  const guardAt = selfSrc.indexOf(guardMarker)
  const spawnAt = selfSrc.indexOf(spawnMarker)
  A.check('artifact-entry-short-circuits-before-installer', guardAt !== -1 && spawnAt !== -1 && guardAt < spawnAt,
    `entry guard @byte ${guardAt} precedes the first installer spawn site @byte ${spawnAt}, so an empty or AMBIGUOUS artifact can never reach the installer`)
  if (!artifactUsable) {
    // The refusal is a LEDGER red first (the leg is reported, not silently skipped) and the
    // throw after it only exists to guarantee the installer is never spawned — that path
    // leaves the process on the INFRA exit code, which tests/e2e/fresh-install-drive.test.ts
    // pins together with 'no raw-install.log was written'.
    A.check('artifact-entry-refused-before-installer', false,
      `${guardMarker}: ${ARTIFACT_NOTE} — the installer is NOT invoked; exactly one readable release artifact is required (name it with FRESH_ARTIFACT=<path>)`)
    throw new Error(`${guardMarker}: ${ARTIFACT_NOTE} — the installer is not invoked; exactly one readable release artifact is required (name it with FRESH_ARTIFACT=<path>)`)
  }

  // 1) REAL installer run into the throwaway home (HOME/DSH_HOME explicit, LAST).
  const installCwd = join(root, 'install-cwd')
  const installRoot = join(root, 'install-root')
  for (const d of [installCwd, installRoot]) mkdirSync(d, { recursive: true })
  const baseEnv = { PATH, HOME: home, USERPROFILE: home, DSH_HOME: dshHome, TMPDIR: root, OMO_INSTALL_ROOT: installRoot }
  // cwd is a scratch directory, NOT the checkout: a drive that can only work with the
  // repo as its working directory is exactly the coupling this task removes.
  const inst = spawnSync('bash', [join(REPO_ROOT, 'scripts', 'install-concerto.sh')], {
    cwd: installCwd,
    env: { ...baseEnv, OMO_INSTALL_ARTIFACT: ARTIFACT_PATH, ...leg.installerEnv },
    encoding: 'utf8', timeout: 180_000,
  })
  writeFileSync(join(ev, 'raw-install.log'), `# rc=${inst.status}\n$ bash scripts/install-concerto.sh  (cwd=${installCwd} — NOT the checkout, HOME=${home}, DSH_HOME=${dshHome}, OMO_INSTALL_ROOT=${installRoot}, OMO_INSTALL_ARTIFACT=${ARTIFACT_PATH}${leg.installerEnv.OMO_ALLOW_UNTESTED_DSH ? ', OMO_ALLOW_UNTESTED_DSH=1' : ''})\n--- stdout ---\n${inst.stdout ?? ''}--- stderr ---\n${inst.stderr ?? ''}`)
  const iLog = `${inst.stdout ?? ''}${inst.stderr ?? ''}`
  A.check('install-mode-complete-product', /install mode: COMPLETE PRODUCT from a release artifact/.test(iLog) && iLog.includes(ARTIFACT_PATH),
    `raw-install.log must show the artifact install mode naming ${ARTIFACT_PATH}`)
  A.check('install-mode-no-working-tree-source', !/OMO_INSTALL_FROM_LOCAL/.test(iLog),
    'the dev source flag OMO_INSTALL_FROM_LOCAL must not appear anywhere in the install transcript')
  A.check('installer-rc0', inst.status === 0, `rc=${inst.status}; see raw-install.log`)
  const declPatch = join(dshHome, 'profiles', 'web', 'cordis.patch.yml')
  A.check('installed-patch-exists', existsSync(declPatch), declPatch)
  const patchText = existsSync(declPatch) ? readFileSync(declPatch, 'utf8') : ''
  if (existsSync(declPatch)) copyFileSync(declPatch, join(ev, 'installed-cordis.patch.yml.pre-stamp'))
  for (const frag of leg.expectPatchIncludes) A.check(`patch-contains:${frag.trim().replace(/[^\w.{}-]+/g, '_')}`, patchText.includes(frag))
  for (const frag of leg.expectPatchExcludes) A.check(`patch-absent:${frag.trim().replace(/[^\w.{}-]+/g, '_')}`, !patchText.includes(frag))
  const installLog = `${inst.stdout ?? ''}${inst.stderr ?? ''}`
  if (leg.name === 'fresh-rc2') {
    // F-3: carrier = raw-install.log (this installer spawn's stdout+stderr, the file
    // written two lines above), NOT boot.log. Details quote the measured line number.
    // DP-1' FACT (F4b): this is the EXACT-PIN leg — arm 1 fires first, so the leg is
    // SILENT about the override even though installerEnv SETS OMO_ALLOW_UNTESTED_DSH=1
    // (pin-install-silent-no-override-warning binds the silence; the override's
    // loud-WARNING face is measured on the arm-2 stub carrier below).
    const warnLines = installLog.split('\n').map((l, i) => ({ l, i })).filter(({ l }) => /WARNING/.test(l))
    const warnLinesAll = iLog.split('\n').map((l, idx) => ({ l, i: idx + 1 }))
    const localWarn = warnLinesAll.find(({ l }) => /COMPLETE PRODUCT from a release artifact/.test(l))
    const pinOverrideWarns = installLog.split('\n').filter((l) => /WARNING: OMO_ALLOW_UNTESTED_DSH/.test(l))
    A.check('pin-install-silent-no-override-warning', pinOverrideWarns.length === 0,
      `carrier=raw-install.log (installer stdout, OMO_ALLOW_UNTESTED_DSH=1 SET) override-WARNING lines=${pinOverrideWarns.length} — DP-1' arm 1: exact pin installs silently, the override never speaks`)
    A.check('install-names-artifact-source', localWarn !== undefined,
      `carrier=raw-install.log L${localWarn?.i ?? '-'} '${(localWarn?.l ?? '').trim().slice(0, 140)}' — P7-T9: the install face must name the ARTIFACT as its source (the retired check here asserted the OMO_INSTALL_FROM_LOCAL dev warning)`)

    // F-2 + F4b ARM-3 SYNC: REAL guard-refusal probe — stub dsh `0.2.3-rc.1`
    // (one rc ABOVE the ceiling TESTED_MAX=0.2.2-rc.2) running WITH
    // OMO_ALLOW_UNTESTED_DSH=1, so the refusal is DP-1' ARM 3 ("even
    // OMO_ALLOW_UNTESTED_DSH=1 never carries a version past the override ceiling")
    // — the override never crosses the ceiling, refused BY NAME before a byte is
    // written. WITHOUT the override the same stub falls to arm 4 (`unsupported dsh
    // version …`), whose text carries no `is above TESTED_MAX` — that mismatch made
    // the first DP-1' driver run RED 61/64 on a CORRECT installer (F4-R2 MAJOR-1).
    // Separate throwaway home; nothing on the install path depends on it. Raw
    // mirrored to raw-guard-refuse.log. The guard runs `dsh --version` and refuses
    // BEFORE any download, directory or file (installer grep: `dsh` is never invoked
    // beyond version detection), so a stub answers the question the arm actually
    // asks; every measurement stays: rc!=0, the named refusal read from real output
    // (three regexes at once: above-ceiling + OMO_ALLOW_UNTESTED_DSH=1 named +
    // 0.2.3-rc.1), the zero-write sentence, refusal before the first `==>` banner,
    // no patch file in the refusal home.
    const refuseRoot = join(root, 'guard-refuse')
    const refuseHome = join(refuseRoot, 'home')
    const refuseDsh = join(refuseRoot, 'dsh')
    const refuseBin = join(refuseRoot, 'bin')
    mkdirSync(refuseHome, { recursive: true })
    mkdirSync(refuseDsh, { recursive: true })
    mkdirSync(refuseBin, { recursive: true })
    mkdirSync(join(refuseRoot, 'cwd'), { recursive: true })
    writeFileSync(join(refuseBin, 'dsh'), '#!/bin/sh\necho "0.2.3-rc.1"\n')
    chmodSync(join(refuseBin, 'dsh'), 0o755)
    const refuse = spawnSync('bash', [join(REPO_ROOT, 'scripts', 'install-concerto.sh')], {
      cwd: join(refuseRoot, 'cwd'), // not the checkout either
      env: { PATH: `${refuseBin}:${PATH}`, HOME: refuseHome, USERPROFILE: refuseHome, DSH_HOME: refuseDsh, TMPDIR: refuseRoot, OMO_INSTALL_ROOT: join(refuseRoot, 'install-root'), OMO_INSTALL_ARTIFACT: ARTIFACT_PATH, OMO_ALLOW_UNTESTED_DSH: '1' },
      encoding: 'utf8', timeout: 120_000,
    })
    const rOut = refuse.stdout ?? ''
    const rErr = refuse.stderr ?? ''
    const rBoth = `${rOut}${rErr}`
    const rLines = rBoth.split('\n')
    const refusalIdx = rLines.findIndex((l) => /is above TESTED_MAX/i.test(l))
    const refusalLine = refusalIdx === -1 ? '' : rLines[refusalIdx].trim()
    const bannerIdx = rLines.findIndex((l) => l.startsWith('==>'))
    const seg0 = rBoth.split('==>')[0] ?? ''
    const zeroWrite = /nothing has been written\./i.test(seg0)
    const refusePatch = join(refuseDsh, 'profiles', 'web', 'cordis.patch.yml')
    const refusePatchThere = existsSync(refusePatch)
    const refuseTree = spawnSync('bash', ['-c', `find ${JSON.stringify(refuseRoot)} -type f | head -20`], { encoding: 'utf8' })
    writeFileSync(join(ev, 'raw-guard-refuse.log'),
      `# rc=${refuse.status}\n$ bash scripts/install-concerto.sh  (cwd=${refuseRoot}/cwd via installCwd, HOME=${refuseHome}, DSH_HOME=${refuseDsh}, OMO_INSTALL_ARTIFACT=${ARTIFACT_PATH}, OMO_ALLOW_UNTESTED_DSH=1 — DP-1' ARM 3: override never crosses the ceiling)\n--- stdout ---\n${rOut}--- stderr ---\n${rErr}--- files left under ${refuseRoot} ---\n${refuseTree.stdout ?? ''}`)
    A.check('guard-refuse-rc-nonzero', refuse.status !== 0,
      `refusal-probe rc=${refuse.status} (install-with-override leg rc=${inst.status}; DP-1' ARM 3 refuses the 0.2.3-rc.1 stub — one rc above the ceiling — even WITH OMO_ALLOW_UNTESTED_DSH=1 set)`)
    A.check('guard-refuse-named-message', refusalIdx !== -1 && /OMO_ALLOW_UNTESTED_DSH=1/.test(refusalLine) && /0\.2\.3-rc\.1/.test(refusalLine) && /TESTED_MAX=0\.2\.2-rc\.2/.test(refusalLine),
      `raw-guard-refuse.log L${refusalIdx} '${refusalLine.slice(0, 150)}'`)
    A.check('guard-refuse-zero-write-claim', zeroWrite,
      `segment[0] (before any '==>' banner) case-insensitive /nothing has been written\\./ → ${zeroWrite} (installer text ends 'Nothing has been written.')`)
    A.check('guard-first-before-write-banner', refusalIdx !== -1 && (bannerIdx === -1 || refusalIdx < bannerIdx),
      `refusal@L${refusalIdx} first '==>' write-banner@L${bannerIdx} (stdout bytes=${rOut.length} banners=${(rOut.match(/==>/g) ?? []).length}) → guard fired first`)
    A.check('guard-refuse-wrote-nothing', !refusePatchThere,
      `${refusePatch} exists=${refusePatchThere}; files under ${refuseRoot}: ${(refuseTree.stdout ?? '').trim().split('\n').filter(Boolean).join(' , ') || '(none)'}`)

    // DP-1' ARM 2 OBSERVATION MOVED HERE (F4b): the loud override WARNING cannot be
    // observed on the exact-pin leg anymore (arm 1 installs silently — see
    // pin-install-silent-no-override-warning above), so the driver runs a dedicated
    // STUB install: non-pin dsh 0.2.2-rc.1, BELOW the ceiling, WITH the override, in
    // its own throwaway HOME/DSH_HOME. Arm 2 installs it LOUDLY and the WARNING names
    // version + pin + ceiling; rc must be 0 (a failing install is not the observed
    // face). Raw mirrored to raw-warning-override-leg.log. The stub dsh is never
    // booted (the installer invokes `dsh` only for the version gate), and every byte
    // this install writes lands under the throwaway root, removed with it at leg end.
    const warnRoot = join(root, 'override-warn')
    const warnHome = join(warnRoot, 'home')
    const warnDsh = join(warnRoot, 'dsh')
    const warnBin = join(warnRoot, 'bin')
    mkdirSync(warnHome, { recursive: true })
    mkdirSync(warnDsh, { recursive: true })
    mkdirSync(warnBin, { recursive: true })
    mkdirSync(join(warnRoot, 'cwd'), { recursive: true })
    writeFileSync(join(warnBin, 'dsh'), '#!/bin/sh\necho "0.2.2-rc.1"\n')
    chmodSync(join(warnBin, 'dsh'), 0o755)
    const warnRun = spawnSync('bash', [join(REPO_ROOT, 'scripts', 'install-concerto.sh')], {
      cwd: join(warnRoot, 'cwd'), // not the checkout either
      env: { PATH: `${warnBin}:${PATH}`, HOME: warnHome, USERPROFILE: warnHome, DSH_HOME: warnDsh, TMPDIR: warnRoot, OMO_INSTALL_ROOT: join(warnRoot, 'install-root'), OMO_INSTALL_ARTIFACT: ARTIFACT_PATH, OMO_ALLOW_UNTESTED_DSH: '1' },
      encoding: 'utf8', timeout: 120_000,
    })
    const wOut = `${warnRun.stdout ?? ''}${warnRun.stderr ?? ''}`
    const wLines = wOut.split('\n')
    const wIdx = wLines.findIndex((l) => /WARNING: OMO_ALLOW_UNTESTED_DSH=1/.test(l))
    const wLine = wIdx === -1 ? '' : wLines[wIdx].trim()
    const warnPatch = join(warnDsh, 'profiles', 'web', 'cordis.patch.yml')
    writeFileSync(join(ev, 'raw-warning-override-leg.log'),
      `# rc=${warnRun.status}\n$ bash scripts/install-concerto.sh  (cwd=${warnRoot}/cwd via installCwd, HOME=${warnHome}, DSH_HOME=${warnDsh}, OMO_INSTALL_ARTIFACT=${ARTIFACT_PATH}, OMO_ALLOW_UNTESTED_DSH=1 — DP-1' ARM 2 stub leg: non-pin 0.2.2-rc.1 <= TESTED_MAX installs LOUDLY)\n--- stdout ---\n${warnRun.stdout ?? ''}--- stderr ---\n${warnRun.stderr ?? ''}--- patch written under ${warnDsh}: ${existsSync(warnPatch)} ---`)
    A.check('warning-untested-dsh-override', warnRun.status === 0 && wIdx !== -1 && /0\.2\.2-rc\.1/.test(wLine) && /npm i -g @deepseek-ai\/dsh@0\.2\.2-rc\.2/.test(wLine) && /TESTED_MAX=0\.2\.2-rc\.2/.test(wLine), // F4b-R2 MINOR-1: the pin token is now pinned AS THE UPGRADE COMMAND (`npm i -g @deepseek-ai/dsh@<pin>`), not as a bare substring a second unrelated match could satisfy
      `carrier=raw-warning-override-leg.log (stub dsh 0.2.2-rc.1 + override, installer stdout) rc=${warnRun.status} L${wIdx} '${wLine.slice(0, 140)}' — DP-1' ARM 2: installs anyway, WARNING names version + pin + ceiling`)
  }

  // 2) NO production `dsh plugin add` here — the artifact delivered all four (P7-T9 批1).
  // What is asserted instead is DELIVERY: the profile's four @oh-my-opendsh links exist,
  // are symlinks, and resolve INSIDE the installed release root — never under the checkout.
  const relRoot = join(installRoot, 'releases')
  const releaseDirs = existsSync(relRoot) ? readdirSync(relRoot) : []
  const productRoot = releaseDirs.length > 0 ? join(relRoot, releaseDirs.sort()[0]) : ''
  A.check('artifact-release-root-exists', productRoot !== '' && statSync(productRoot).isDirectory(),
    `${relRoot} entries=[${releaseDirs.join(', ')}] — the installer unpacks the product under OMO_INSTALL_ROOT/releases/<version>`)
  const linksDir = join(dshHome, 'profiles', 'web', 'node_modules', '@oh-my-opendsh')
  const PROD_PKGS = ['omo-agents', 'omo-hooks', 'omo-commands', 'omo-team']
  const sources = PROD_PKGS.map((pkg) => {
    const link = join(linksDir, pkg)
    let isLink = false
    let target = null
    try { isLink = lstatSync(link).isSymbolicLink(); target = readlinkSyncSafe(link) } catch { /* missing: the check below says so */ }
    let real = ''
    try { real = realpathSync(link) } catch { real = '' }
    A.check(`plugin-delivered:${pkg}`, isLink && real !== '' && real.startsWith(`${productRoot}/`) && !real.startsWith(`${REPO_ROOT}/`),
      `${link}: isSymlink=${isLink} target=${target ?? 'n/a'} resolved=${real || '(unresolved)'} — must resolve inside ${productRoot} and NOT under the checkout ${REPO_ROOT}`)
    A.check(`patch-row:${pkg}`, patchText.includes(`'@oh-my-opendsh/${pkg}'`), `installed cordis.patch.yml must carry the @oh-my-opendsh/${pkg} row the installer wrote`)
    return { pkg, real }
  })
  A.check('all-production-sources-outside-checkout', sources.length === 4 && sources.every((x) => x.real !== '' && !x.real.startsWith(`${REPO_ROOT}/`)),
    `resolved roots: ${sources.map((x) => `${x.pkg}=${x.real || 'MISSING'}`).join(' ')}`)
  let addLog = `# no production plugin add is performed by this driver (P7-T9 批1); delivery asserted above from\n# ${ARTIFACT_PATH} via OMO_INSTALL_ARTIFACT\n`

  // 2b) negative control for the single-source rule: with the artifact unreachable the
  // installer must refuse BY NAME and write nothing — and because the driver itself no
  // longer adds production plugins, a checkout cannot quietly fill the hole.
  const naRoot = join(root, 'no-artifact')
  const naHome = join(naRoot, 'home')
  const naDsh = join(naRoot, 'dsh')
  const naCwd = join(naRoot, 'cwd')
  for (const d of [naHome, naDsh, naCwd]) mkdirSync(d, { recursive: true })
  const noArt = spawnSync('bash', [join(REPO_ROOT, 'scripts', 'install-concerto.sh')], {
    cwd: naCwd,
    env: { ...baseEnv, HOME: naHome, USERPROFILE: naHome, DSH_HOME: naDsh, OMO_INSTALL_ROOT: join(naRoot, 'install-root'), OMO_INSTALL_ARTIFACT: join(naRoot, 'absent-product.tar.gz') },
    encoding: 'utf8', timeout: 180_000,
  })
  const naOut = `${noArt.stdout ?? ''}${noArt.stderr ?? ''}`
  const naPatch = join(naDsh, 'profiles', 'web', 'cordis.patch.yml')
  const naTree = spawnSync('bash', ['-c', `find ${JSON.stringify(naRoot)} -type f | head -20`], { encoding: 'utf8' })
  writeFileSync(join(ev, 'raw-no-artifact.log'), `# rc=${noArt.status}\n$ bash scripts/install-concerto.sh  (cwd=${naCwd}, OMO_INSTALL_ARTIFACT=${join(naRoot, 'absent-product.tar.gz')} — unreachable)\n--- stdout ---\n${noArt.stdout ?? ''}--- stderr ---\n${noArt.stderr ?? ''}--- files under ${naRoot} ---\n${naTree.stdout ?? ''}`)
  A.check('no-artifact-named-red', noArt.status !== 0 && /OMO_INSTALL_ARTIFACT points at .* which is not a readable regular file/.test(naOut),
    `rc=${noArt.status}; named refusal=${/OMO_INSTALL_ARTIFACT points at/.test(naOut)}; first refusal line='${(naOut.split('\n').find((l) => /OMO_INSTALL_ARTIFACT/.test(l)) ?? '').trim().slice(0, 150)}'`)
  A.check('no-artifact-wrote-nothing', !existsSync(naPatch),
    `${naPatch} exists=${existsSync(naPatch)}; files under ${naRoot}: ${(naTree.stdout ?? '').trim().split('\n').filter(Boolean).join(' , ') || '(none)'}`)

  // 3) probe plugin: sandbox-staged, installed AND mounted (two halves — a
  // missing half is a loud boot fail, never a silent absence).
  writeFileSync(join(probeDir, 'package.json'), JSON.stringify({ name: PROBE_PKG, version: '0.0.0', private: true, type: 'module', exports: { '.': './index.js' } }, null, 2) + '\n')
  writeFileSync(join(probeDir, 'index.js'), PROBE_JS)
  const probeAdd = spawnSync(process.execPath, [leg.binJs, 'plugin', '--profile', 'web', 'add', probeDir], { cwd: project, env: { ...baseEnv }, encoding: 'utf8', timeout: 300_000 })
  addLog += `$ dsh plugin --profile web add ${probeDir}  rc=${probeAdd.status}\n${(probeAdd.stdout ?? '').split('\n').slice(-10).join('\n')}\n`
  writeFileSync(join(ev, 'raw-plugin-add.log'), addLog)
  A.check('plugin-add:fresh-probe', probeAdd.status === 0, `rc=${probeAdd.status}`)
  // The probe is an OUT-OF-BAND observation channel: it exists only in this sandbox, is
  // never part of the artifact, and mounts no production seat. (批2 adds the full
  // absence-sensitivity proof; 批1 pins the structural half.)
  const artifactList = spawnSync('tar', ['-tzf', ARTIFACT_PATH], { encoding: 'utf8', timeout: 60_000 })
  A.check('probe-not-in-artifact', !(artifactList.stdout ?? '').includes(PROBE_PKG),
    `tar listing of ${ARTIFACT_PATH} mentions ${PROBE_PKG}: ${(artifactList.stdout ?? '').includes(PROBE_PKG)} — the probe must be out-of-band, never shipped`)
  const probePkgJson = readFileSync(join(probeDir, 'package.json'), 'utf8')
  A.check('probe-package-declares-no-surfaces', !/"(hooks|commands|presets|teams|mcpServers|lsp)"\s*:/.test(probePkgJson),
    `the sandbox probe's package.json declares no production surface keys: ${probePkgJson.replace(/\n/g, ' ').slice(0, 200)}`)
  const driverSrc = readFileSync(fileURLToPath(import.meta.url), 'utf8')
  // the needle is assembled so this line cannot match its own source text
  const retiredAdd = ['plugin', '--profile', 'web', 'add'].map((a) => `'${a}'`).join(', ') + ", join(REPO_ROOT, 'patches'"
  const retiredStamp = ['stamp', 'Lanes'].join('') + '(declPatch'
  A.check('stamp-lanes-retired-on-artifact-face', !driverSrc.includes(retiredStamp),
    'the run path must not call the retired patch-stamping helper on the artifact face (the helper itself stays exported and unit-tested as a legacy utility)')
  A.check('no-checkout-production-add-in-driver', !driverSrc.includes(retiredAdd),
    'the driver source itself must no longer contain a `plugin add` of a checkout plugin (the deleted old path stays deleted)')

  // 3b) composition face (--dump-config, no boot): every installed row must actually
  // compose, and the preset surface must be the full product set, not a 1+1 subset.
  const profileDir = join(dshHome, 'profiles', 'web')
  const dump = spawnSync(process.execPath, [leg.binJs, '--profile', 'web', '--dump-config', '--patch', './cordis.patch.yml'], {
    cwd: profileDir, env: { ...baseEnv }, encoding: 'utf8', timeout: 180_000,
  })
  const dumpOut = dump.stdout ?? ''
  const dumpErr = dump.stderr ?? ''
  writeFileSync(join(ev, 'raw-dump-config.log'), `# rc=${dump.status}\n# cwd=${profileDir} --dump-config --patch ./cordis.patch.yml\n--- stdout ---\n${dumpOut}--- stderr ---\n${dumpErr}`)
  A.check('dump-config-rc0', dump.status === 0, `rc=${dump.status}; stderr=${dumpErr.slice(0, 200)}`)
  A.check('dump-no-unmatched-patch', !/not found|no matching|unmatched/i.test(dumpErr), `stderr=${dumpErr.trim().slice(0, 240) || '(empty)'}`)
  for (const pkg of PROD_PKGS) A.check(`dump-row:${pkg}`, dumpOut.includes(`'@oh-my-opendsh/${pkg}'`), 'the composed tree must contain the plugin row (a silently skipped patch row means the plugin never mounts)')
  const presetIds = [...dumpOut.matchAll(/- id:\s*(preset-[\w-]+)/g)].map((m) => m[1])
  // FACT (P7-T9 批1, registered not fudged): the composed tree of an ARTIFACT install
  // exposes the BUILT-IN preset rows (measured: cordis/minimal/ptc/standard). The
  // product's own presets — concerto/omo-explore and the rest of the 11 — are contributed
  // by their dynamic composition owner inside the installed plugin, i.e. NOT as patch
  // rows. So the preset-count floor is asserted at the composition face we can actually
  // observe here (>=4 built-ins, all named, none malformed) and the 11-preset face moves
  // to the runtime/agent face in 批2 together with the MOCKROLE seam (see 'mock-lane-seam').
  A.check('dump-composition-health', presetIds.length >= 4 && !presetIds.some((id) => /{{|undefined|null/.test(id)),
    `composed preset rows=${presetIds.length} [${presetIds.sort().join(', ').slice(0, 300)}] — floor 4 = the built-ins observable on the composition face; the 11-preset product face belongs to the dynamic composition owner (批2)`)

  // 4) MOCKROLE lanes into the INSTALLED patch (declaration face), then mock.
  // MOCKROLE seam (P7-T9 item 4 — PROBE FIRST, do not touch production semantics):
  // the dev driver stamped `MOCKROLE=<lane>` into the STATIC 1+1 preset persona rows of
  // the installed patch, which only existed because the CHECKOUT composed them. Under
  // OMO_INSTALL_ARTIFACT those rows are gone — the presets live in the installed plugin's
  // dynamic composition owner (omo-agents), so the lane must be injected through that
  // owner's test seam. Until the lead picks the seam, the mock-delegation family is
  // registered as ONE named structural RED and its downstream assertions do not pile up.
  // MOCKROLE seam (P7-T9 批2, ruling option a): the lane marker is prepended by the
  // DYNAMIC COMPOSITION OWNER — omo-agents/src/mock-lane-marker.ts, armed by the env pair
  // OMO_TEST_MOCKROLE=1 + OMO_TEST_MOCKROLE_MAP. The driver never stamps a patch: with the
  // switch OFF the plugin returns production personas byte-for-byte, so the artifact stays
  // the only source of production bytes. This row therefore asks the ARTIFACT whether it
  // carries the seam — true only after the main thread rebuilds the artifact.
  const seamMarker = join(productRoot, 'plugins', 'omo-agents', 'src', 'mock-lane-marker.ts')
  const seamOk = existsSync(seamMarker)
  A.check('artifact-carries-mockrole-seam', seamOk, `${seamMarker} exists=${seamOk} — the seam lives in omo-agents (批2 source change); the installed artifact ${seamOk ? 'carries' : 'does NOT yet carry'} it, so the mock-delegation face is 待重建后全绿 (rebuild is the main thread's step, this driver never rebuilds)`)
  // F02: validated against the OWNED ROLE TABLE (exact key set + distinct + well-formed).
  // A map missing a seat, or keyed by presetIds, is a FAIL here — before the boot it would
  // otherwise blow up as an opaque register-time refusal in the plugin's own pre-flight.
  const laneMapProblems = validateLaneMap(leg.mockLaneMap)
  A.check('mock-lane-map-env-passed', laneMapProblems.length === 0, laneMapProblems.length === 0
    ? `lane map covers all ${OWNED_MOCK_ROLES.length} owned roles with distinct well-formed lanes (${JSON.stringify(leg.mockLaneMap)}); boot env carries ${['OMO_TEST_MOCKROLE'].join('_')}=1 + ${['OMO_TEST_MOCKROLE', 'MAP'].join('_')}`
    : `${laneMapProblems.join(' | ')} — owned table=[${OWNED_MOCK_ROLES.join(', ')}], map keys=[${Object.keys(leg.mockLaneMap ?? {}).join(', ')}]`)

  const FIRST = `FIRST-TURN-${leg.name}`
  const FINDINGS = `EXPLORE-FINDINGS ${marker}`
  const SUMMARY = `FINAL-SUMMARY ${marker}`
  const server = await startMockLlmServer({
    shape: leg.shape,
    script: {
      conductor: [
        { type: 'text', text: FIRST },
        { type: 'tool_call', name: SEAT_TOOL_NAME, arguments: { description: 'Read README', prompt: `Read ${readmePath} and report its marker line.`, run_in_background: false } },
        // 批6: ONE seat per step, not a parallel batch. 批5 measured the cap: from a
        // parallel `tool_calls` batch only 8 of 10 children ever started — the last two
        // calls are logged as tool/call rows in the conductor session but produce NO child
        // session and NO mock request (mock-lane rejections stay empty), i.e. the host caps
        // concurrent subagent sessions at 8. A sequential script is what lets 10/10 seats
        // be delegated and asserted instead of 8/10.
        ...SEAT_FAN_OUT_TAIL.map((seat) => ({
          type: 'tool_call', name: seat,
          arguments: { description: `Seat ${seat}`, prompt: `Seat ${seat}: report the marker line of ${readmePath}.`, run_in_background: false },
        })),
        // RULING-T9-D1 (b): the SUMMARY step carries the mock's ALL-OF anchor — every
        // seat's native settlement-notice needle must already be in the conductor's own
        // request body before the summary may replay. While any seat is missing, the mock
        // holds: the cursor does NOT move and a hold turn replays instead, so the conductor
        // cannot speak its final summary with a child still running. Deleting this anchor
        // re-opens the early-summary trigger the ruling named.
        {
          type: 'text', text: `${SUMMARY}`,
          anchorTexts: SEAT_TOOL_NAMES.map((seat) => SEAT_RETURN_MARKERS[seat]),
          holdText: `HOLD-WAITING-SEAT-NOTICES ${marker}: the summary stays parked until every seat's settlement notice has entered the conductor context.`,
        },
      ],
      explore: [
        { type: 'tool_call', name: 'read', arguments: { file_path: readmePath } },
        { type: 'text', text: FINDINGS },
      ],
      // 批5: every remaining roster seat is delegated once, so the seat routing and the
      // per-class request schema are measured for all 10 seats, not only 1+1. The child
      // answers in text (the schema assertions read the tools[] of that same request).
      ...Object.fromEntries(SEAT_TOOL_NAMES.filter((seat) => seat !== 'explore').map((seat) => [
        leg.mockLaneMap[seat],
        seat === 'multimodal-looker'
          // 批2: the vision seat's first step is a REAL tool call — the harness executes
          // read_image, its result (the image occurrence) re-enters the next request, and
          // only then may the seat answer. The answer keeps the settlement-notice needle
          // so the all-of anchor and the attribution rows keep working.
          ? [
              { type: 'tool_call', name: 'read_image', arguments: { file_path: visionImagePath } },
              // the budget layer is triggered with a CONTROLLABLE threshold, not by shipping
              // 600 images: with maxImagesPerRequest pinned to FRESH_IMAGE_BUDGET, the second
              // occurrence crosses it and the host must answer with the named budget failure.
              ...(IMAGE_BUDGET > 0
                ? [{ type: 'tool_call', name: 'read_image', arguments: { file_path: join(project, VISION_IMAGE_NAME_2) } }]
                : []),
              { type: 'text', text: `${seat.toUpperCase()}-FINDINGS ${marker} ${VISION_ANSWER_TOKEN}` },
            ]
          : [{ type: 'text', text: `${seat.toUpperCase()}-FINDINGS ${marker}` }],
      ])),
    },
  })

  // settings.yaml + overlay: BOTH LLM adapters pinned to the mock (the
  // installer's real-route defaults live only in this throwaway home and are
  // REPLACED here — a fresh-install sandbox speaks to the mock, zero egress).
  writeFileSync(join(dshHome, 'settings.yaml'), [
    'agent-default-model:',
    '  provider: deepseek-official',
    '  model: deepseek-v4-pro',
    'llm-deepseek:',
    '  apiKeyEnv: DEEPSEEK_API_KEY',
    `  baseURL: ${server.baseUrl}/v1`,
    ...(IMAGE_BUDGET > 0 ? [`  maxImagesPerRequest: ${IMAGE_BUDGET}`, `  imageOffloadCountQuantum: ${IMAGE_BUDGET}`] : []),
    'llm-pi-ai:',
    '  providers:',
    '    deepseek:',
    '      apiKeyEnv: DEEPSEEK_API_KEY',
    `      baseURL: ${server.baseUrl}/v1`,
    '',
  ].join('\n'))
  const overlayText = [
    '# fresh-install-drive overlay (sandbox only; L2 mock wiring + plaintext JSONL + probe mount)',
    '- id: session-persistence-jsonl',
    "  name: '@deepseek-ai/dsh-session-persistence-jsonl'",
    '  config:',
    "    root: !!js dshHomePath('sessions')",
    '    compression: none',
    '    packChunks: false',
    '- id: agent-default-model',
    "  name: '@deepseek-ai/dsh-agent-default-model'",
    '  config:',
    '    provider: deepseek-official',
    '    model: deepseek-v4-pro',
    '- id: llm-deepseek',
    '  config:',
    '    apiKeyEnv: DEEPSEEK_API_KEY',
    `    baseURL: ${server.baseUrl}/v1`,
    ...(IMAGE_BUDGET > 0 ? [`    maxImagesPerRequest: ${IMAGE_BUDGET}`, `    imageOffloadCountQuantum: ${IMAGE_BUDGET}`] : []),
    '- id: llm-pi-ai',
    "  name: '@deepseek-ai/dsh-llm-pi-ai'",
    '  config:',
    '    providers:',
    '      deepseek:',
    '        apiKeyEnv: DEEPSEEK_API_KEY',
    `        baseURL: ${server.baseUrl}/v1`,
    '- insert:',
    '    - id: fresh-probe',
    `      name: '${PROBE_PKG}'`,
    '',
  ].join('\n')
  writeFileSync(join(project, 'fresh-overlay.yml'), overlayText)
  // the probe mounts as a bare row: id + name, and nothing that could register a
  // production seat (no config block, no hooks/commands/preset/Team/LSP surface).
  const ovLines = overlayText.split('\n')
  const probeAt = ovLines.findIndex((l) => l.trim() === '- id: fresh-probe')
  const probeRowBlock = probeAt === -1 ? '' : ovLines.slice(probeAt, probeAt + 6).join('\n')
  A.check('probe-row-has-no-config', probeRowBlock !== '' && !probeRowBlock.includes('config:') && !probeRowBlock.includes('hooks') && !probeRowBlock.includes('commands'),
    `the mounted probe row must be id+name only (no config/hooks/commands/preset/Team/LSP surface); row='${probeRowBlock.replace(/\n/g, ' | ').slice(0, 160)}'`)

  // 5) boot → session → first prompt → real delegation → post-settle probe.
  const spawnEnv = {
    ...baseEnv,
    PATH,
    DSH_AGENTS_HOME: join(home, '.dsh-agents'),
    DEEPSEEK_API_KEY: MOCK_KEY,
    OMO_FRESH_PROBE_SENTINEL: sentinel,
    OMO_FRESH_PROBE_TARGETS: leg.shape === E2E_SHAPE_ACTIVATION ? RESOLVE_TARGET_IDS.join(',') : 'concerto',
    // the double opt-in for the composition-owner lane seam (omo-agents/src/mock-lane-marker.ts)
    OMO_TEST_MOCKROLE: '1',
    OMO_TEST_MOCKROLE_MAP: JSON.stringify(leg.mockLaneMap ?? {}),
    [E2E_SHAPE_ENV]: leg.shape,
    ...leg.spawnEnv,
  }
  delete spawnEnv.DEEPSEEK_BASE_URL
  delete spawnEnv.NODE_OPTIONS
  let boot = null
  let childTurnAnchors = null
  try {
    boot = await bootDsh(leg.binJs, { root, project }, spawnEnv)
    A.check('boot-ready', true, `transport=${boot.transport} port=${boot.port}`)
    // the loaded face: all four artifact-delivered plugins announce themselves at boot
    const bootLog = boot.log ?? ''
    for (const pkg of PROD_PKGS) A.check(`plugin-load:${pkg}`, bootLog.includes(`[${pkg}]`),
      `boot.log must contain the [${pkg}] marker (loaded from the artifact root ${productRoot})`)

    const created = await sessionCreate(boot, { cwd: project, agentPreset: 'concerto' })
    const sessionId = created.sessionId ?? created.id
    A.check('concerto-session-created', Boolean(sessionId), `sessionId=${sessionId}`)

    if (!seamOk) throw new Error(`SEAM-PENDING(artifact): the composition-owner seam exists in this checkout's omo-agents but the INSTALLED artifact predates it (${seamMarker} absent) — the turn/delegation face is unreachable until the main thread rebuilds the artifact; reported ONCE here rather than as 15 downstream reds`)
    await sessionPrompt(boot, { sessionId, mode: 'queue', content: [{ type: 'text', text: '首轮：用一句话确认 concerto 模式已安装可用。' }] })
    const c1 = await awaitCorpus(dshHome, [FIRST])
    A.check('first-prompt-turn-completed', c1.satisfied, c1.satisfied ? '' : `TIMEOUT waiting FIRST marker; ${c1.files.length} session logs`)

    await sessionPrompt(boot, { sessionId, mode: 'queue', content: [{ type: 'text', text: `请委派 explore 读取 ${readmePath} 并汇总其 marker 行。` }] })
    const c2 = await awaitCorpus(dshHome, [FINDINGS, SUMMARY])
    const exploreReqs = server.requests.filter((r) => r.role === 'explore')
    // R2-01: INVOCATION-bound — a persisted `tool/call name=call_omo_explore` event
    // in the session JSONL, never the tools[] definition face (A1-renamed call → RED).
    // either spelling counts: the face today names the seat by role id
    const delegInvokes = DELEGATION_TOOL_ALIASES.flatMap((n) => sessionToolCallEvents(allSessionLogs(dshHome), n))
    // the matrix half: EVERY seat tool was actually invoked in the session logs (not just
    // offered in a tools[] list) — with the per-seat lane routing above this is the
    // 10-seat delegation matrix, measured from persisted tool/call events.
    const seatInvokeCounts = Object.fromEntries(SEAT_TOOL_NAMES.map((seat) => [seat, sessionToolCallEvents(allSessionLogs(dshHome), seat).length]))
    A.check('delegation-invokes-cover-all-seats', SEAT_TOOL_NAMES.every((seat) => seatInvokeCounts[seat] >= 1),
      `per-seat tool/call events=${JSON.stringify(seatInvokeCounts)}`)
    A.check('delegation-tool-call-invoked', delegInvokes.length >= 1,
      `session JSONL tool/call events aliases=[${DELEGATION_TOOL_ALIASES.join(',')}]=${delegInvokes.length} (${delegInvokes.map((h) => `${basenameSafe(h.file)}#seq=${h.seq}`).join(' ').slice(0, 160)}); definition face excluded by construction`)
    A.check('explore-child-ran-first-turn', c2.satisfied && exploreReqs.length >= 1, `explore lane reqs=${exploreReqs.length}`)
    // R2-02 + T12a D-01/D-02: inside CHILD-scoped logs only (origin:"subagent"),
    // a read tool/call STRICTLY paired (id non-empty+equal, same file, seq strictly
    // after) with an EXPLICIT isError:false result — unproven (missing flag), errored
    // or unpaired never satisfies. Negative fixtures B/C/D/E: test.ts + raw replay.
    const legLogs = allSessionLogs(dshHome)
    const childExecs = childReadExecutions(legLogs)
    const satisfiedExecs = childExecs.filter((e) => e.hasResult && e.isError === false)
    A.check('explore-child-executed-read', satisfiedExecs.length >= 1,
      `T12a收紧: scope=header.origin==subagent(D-01) strict=id非空同值+同文件seq严格更晚+isError显式false(D-02) read pairs=${childExecs.length} satisfied=${satisfiedExecs.length} unprovenOrErred=${childExecs.length - satisfiedExecs.length} (${childExecs.map((e) => `${basenameSafe(e.file)}#seq=${e.seq}:id=${e.callId}:hasResult=${e.hasResult}:isError=${e.isError}`).join(' ').slice(0, 160)})`)
    // T12a D-01 own ledger row: the child/parent partition is computed independently
    // of the pairing loop and asserted — child logs (origin=subagent) >=1, parent
    // logs excluded >=1 (the filter has real material to exclude), and NO counted
    // pair sits outside the child scope. Teeth note: on a clean run no parent read
    // call exists, so the third conjunct's RED axis is fixture/probe-carried
    // (case B); this row keeps the partition itself honest.
    const childScope = childSessionLogFiles(legLogs)
    const parentScope = legLogs.filter((f) => !childScope.includes(f))
    A.check('child-read-scope-partition', childScope.length >= 1 && parentScope.length >= 1 && childExecs.every((e) => childScope.includes(e.file)),
      `child(origin=subagent)=${childScope.length} parent-excluded=${parentScope.length} pairsOutsideChildScope=${childExecs.filter((e) => !childScope.includes(e.file)).length} — 判据=header.origin=='subagent'(登记)`)
    A.check('conductor-summary-closes-delegation', c2.satisfied && c2.corpus.includes(SUMMARY), c2.satisfied ? '' : 'TIMEOUT waiting FINDINGS/SUMMARY')
    if (leg.shape === E2E_SHAPE_ACTIVATION) {
      const activationStarted = /started subagent/.test(c2.corpus)
      A.check('rc2-activation-started-subagent-face', activationStarted, 'rc.2 child launch renders `started subagent <name>` (no foreground id)')
      // rc.2 1+1: the child is its OWN session (own log, own first turn).
      const childLogs = c2.files.length
      A.check('rc2-child-own-session-log', childLogs >= 2, `session logs=${childLogs} (parent+child)`)
      // F-4 leg-local redundancy for the SAME claim (explore 子会话首轮): three
      // independent anchors measured apart, then counted together. Deleting any one
      // of the assertions above (or this one) trips this leg — the registry + floor
      // checks at the foot of runLeg catch a whole-line removal.
      const findingsLogs = c2.files.filter((f) => { try { return readFileSync(f, 'utf8').includes(FINDINGS) } catch { return false } })
      const anchors = {
        findingsInSessionLogs: findingsLogs.length,
        exploreLaneRequests: exploreReqs.length,
        sessionLogs: childLogs,
      }
      const anchorOk = anchors.findingsInSessionLogs >= 1 && anchors.exploreLaneRequests >= 1 && anchors.sessionLogs >= 2
      A.check('rc2-child-first-turn-anchor-count', anchorOk,
        `anchors findings>=1:${anchors.findingsInSessionLogs} exploreReqs>=1:${anchors.exploreLaneRequests} logs>=2:${anchors.sessionLogs} → ${anchorOk ? '3/3' : '<3/3'}`)
      childTurnAnchors = anchors
    }
    writeFileSync(join(ev, 'session-logs.manifest.json'), JSON.stringify(c2.files, null, 2) + '\n')
    for (const f of c2.files) copyFileSync(f, join(ev, `session-${basenameSafe(f)}`))

    // 6) post-settle probe (T1-B2b): sentinel → in-plugin resolve pass → JSON.
    // ONLY the postSettle:true line is accepted — an earlier pre-settle line
    // carries `resolved:{pending}` and must never satisfy a resolve assertion.
    writeFileSync(sentinel, String(Date.now()))
    let probe = null
    for (let i = 0; i < 60 && probe === null; i++) {
      await new Promise((r) => setTimeout(r, 1000))
      const lines = (boot.log ?? '').split('\n').filter((l) => l.includes('FRESH-PROBE-JSON=') && l.includes('"postSettle":true'))
      if (lines.length > 0) { try { probe = JSON.parse(lines[lines.length - 1].split('FRESH-PROBE-JSON=')[1]) } catch { /* parse next round */ } }
    }
    writeFileSync(join(ev, 'tool-catalog-probe.json'), JSON.stringify(probe ?? { error: 'PROBE-NEVER-FIRED-POST-SETTLE' }, null, 2) + '\n')
    A.check('probe-fired-post-settle', probe !== null)
    // ── P7-T9 批4 negative proof 1 (the absence-sensitivity 登记 from 批1/批2) ─────────
    // (a) WITHDRAW THE CHANNEL ⇒ RED, never vacuously true. Every probe-derived id
    //     (probe-fired-post-settle, probe-faces-captured>=2, the f11/f10/ac6b face ids,
    //     child-face-captured) reads this ONE out-of-band channel, so the face predicate is
    //     evaluated three ways: real probe / probe withdrawn / faces zeroed. The first must
    //     hold and the other two must be EMPTY — and with probe===null the `if (probe)`
    //     emission gate closes, which the foot check then reports as missing ids.
    const probeFaceCount = (p) => {
      const rows = []
      if (p?.rootTools?.ok) rows.push(['root', p.rootTools.names ?? []])
      for (const r of p?.agents ?? []) if (Array.isArray(r.visibleNames)) rows.push([r.name || r.agentId, r.visibleNames])
      return rows.length
    }
    const facesZeroed = probeFaceCount({ rootTools: { ok: false }, agents: [] })
    const facesReal = probeFaceCount(probe)
    A.check('probe-face-assertions-sensitive-to-probe-absence',
      facesReal >= 2 && probeFaceCount(null) === 0 && facesZeroed === 0,
      `faces with probe=${facesReal}; probe withdrawn=${probeFaceCount(null)} (the probe!==null emission gate also closes, so probe-fired-post-settle and every face id go RED/missing); faces zeroed=${facesZeroed} — the face assertions are carried by the probe, not by the fixture`)
    // (b) THE PROBE CONTRIBUTES ZERO PRODUCTION CAPABILITY, at two levels:
    //     grep level — the payload installed under the sandbox profile is exactly the two
    //     files the driver staged, and holds no hooks/commands/presets/Teams/MCP/LSP/skills
    //     /agent seat at all (path-kind scan, so it cannot be fooled by words inside the JS);
    //     manifest level — the release manifest names the production plugins and never the
    //     probe, so no install path can ever mount it for a real user.
    const SURFACE_KINDS = ['hooks', 'commands', 'presets', 'teams', 'mcp', 'lsp', 'skills', 'agents']
    const pkgMarker = 'fresh-probe-plugin'
    const probeLink = join(dshHome, 'profiles', 'web', 'node_modules', '@omo-e2e', pkgMarker)
    let probeLinkKind = 'absent'
    let probeScanRoot = ''
    try {
      const st = lstatSync(probeLink)
      probeLinkKind = st.isSymbolicLink() ? `symlink→${realpathSync(probeLink)}` : (st.isDirectory() ? 'directory' : 'other-file')
      probeScanRoot = realpathSync(probeLink)
    } catch { probeLinkKind = 'no link in this build (falling back to the staged payload)' }
    const scannedRoot = probeScanRoot !== '' ? probeScanRoot : probeDir
    let probePayload = []
    try { probePayload = readdirSync(scannedRoot, { recursive: true, encoding: 'utf8' }).map(String) } catch { probePayload = [] }
    const kindHits = probePayload.filter((f) => SURFACE_KINDS.some((k) => f.split(/[\\/]/).some((seg) => seg === k || seg.startsWith(`${k}.`))))
    A.check('probe-installed-payload-registers-zero-surfaces',
      probePayload.length > 0 && probePayload.every((f) => f === 'package.json' || f === 'index.js') && kindHits.length === 0 && scannedRoot.startsWith(root),
      `profile link ${probeLink} kind=${probeLinkKind}; payload scanned from ${scannedRoot} (inside the throwaway sandbox=${scannedRoot.startsWith(root)})=[${probePayload.join(', ')}] — exactly the two staged files; surface-kind paths (seat/hook/command/Team/MCP/LSP/skills) among [${SURFACE_KINDS.join(',')}] = ${kindHits.length} (hits=[${kindHits.join(', ')}])`)
    const manifestPath = `${ARTIFACT_PATH}.manifest.json`
    const manifestText = existsSync(manifestPath) ? readFileSync(manifestPath, 'utf8') : ''
    A.check('probe-absent-from-artifact-manifest',
      manifestText !== '' && !manifestText.includes(PROBE_PKG) && !manifestText.includes('fresh-probe') && manifestText.includes('omo-agents'),
      `manifest=${manifestPath} bytes=${manifestText.length}; mentions probe package=${manifestText.includes(PROBE_PKG) || manifestText.includes('fresh-probe')}; production plugin entry 'omo-agents' present=${manifestText.includes('omo-agents')} — the probe can never reach a real install through the artifact`)
    if (probe) {
      // SERVICE-face assertions run ONLY where the face EXISTS (rc.2: tools.definitions
      // answered — run3/run5 raw). On 0.2.0 the host's tools service exposes no
      // definitions/list/all face (run5 raw: NO-FACE-ANSWERED + service keys
      // archived in tool-catalog-probe.json) — REGISTERED, not faked: on that leg
      // the WIRE tools[] catalog (tool-catalog-wire.json, asserted by every wire-*
      // check below) is the authoritative model-facing face for F-10/F-11/AC-6b.
      const faces = []
      if (probe.rootTools?.ok) faces.push(['root', probe.rootTools.names])
      for (const row of probe.agents ?? []) if (Array.isArray(row.visibleNames)) faces.push([row.name || row.agentId, row.visibleNames])
      if (leg.shape === E2E_SHAPE_ACTIVATION) {
        A.check('probe-faces-captured>=2', faces.length >= 2, faces.map(([n, m]) => `${n}:${m.length}`).join(','))
        for (const [faceName, names] of faces) {
          const tag = String(faceName).replace(/[^\w.-]+/g, '_')
          // 批8 (R1-R3-03): renamed to what this face actually measures. The SERVICE face
          // (tools.definitions + per-agent visibleNames) never enumerates the team plugin's
          // task tools — 0 rows carried team_task_* across every captured row — so the old id
          // implied an absence contract this face cannot carry. F11's real contract (Team tools
          // PRESENT for the conductor and absent for the seats) is asserted on the WIRE face by
          // wire-f11-team_task_present@conductor and wire-team_task_absent@<lane>.
          A.check(`f11-probe-face-captured-no-team-task@${tag}`, names.length > 0, `faceRow=${tag} tools=${names.length} teamTaskRows=${names.filter((n) => n.startsWith('team_task_')).length} (the service face enumerates no team_task_*; F11 is asserted on the wire face)`)
          A.check(`bundle-off@${tag}`, !names.includes('subagent_codex') && !names.includes('subagent_claude_code'))
        }
        // conductor face = the captured row carrying the self-built delegation
        // tool; EVERY OTHER captured row is a child (explore) face.
        const conductorRow = (probe.agents ?? []).find((r) => Array.isArray(r.visibleNames) && carriesDelegationTool(r.visibleNames))
        A.check('f11-selfbuilt-seat-face-carries-explore', conductorRow !== undefined, '自建委派工具面在场，team_task_* 不遮蔽')
        const childRows = (probe.agents ?? []).filter((r) => r !== conductorRow && Array.isArray(r.visibleNames))
        A.check('child-face-captured', childRows.length >= 1, `childRows=${childRows.length}`)
        for (const row of childRows) {
          const tag = String(row.name || row.agentId).replace(/[^\w.-]+/g, '_')
          A.check(`f10-child-no-apply_patch@${tag}`, !row.visibleNames.includes('apply_patch'), row.visibleNames.join(','))
          // 批5 re-scope: with all 10 seats live, the orchestrator child legitimately keeps
          // its delegation face, so this SERVICE-face row only measures the subagent-style
          // delegation (bundle/MCP). The roster-classed seat-tool rule is asserted on the
          // per-lane WIRE faces (wire-<class>-face@<lane>), where the seat is identifiable.
          A.check(`ac6b-child-no-delegation-face@${tag}`, !row.visibleNames.some((n) => n.startsWith('subagent')), row.visibleNames.join(','))
        }
      } else {
        // R2-06 (b2-r2, INFO): this is a REGISTRATION NOTE, not a measured check —
        // renamed from `probe-service-face-legacy-registered` and moved OUT of the
        // ledger (console.log only, never counted in the leg total/floor). The
        // service keys are archived in tool-catalog-probe.json; F-10/F-11/AC-6b on
        // this leg are carried by the wire tools[] checks asserted below.
        console.log(`[${leg.name}] NOTE probe-service-face-legacy-registered — rootTools.ok=${probe.rootTools?.ok} faces=${faces.length} — 0.2.0 tools service 无 definitions/list/all 面（服务键归档 tool-catalog-probe.json）；F-10/F-11/AC-6b 由 wire tools[] 承担（wire-* checks）`)
      }
      const resolved = Array.isArray(probe.resolved) ? probe.resolved : []
      // shape-conditional: the delegation row's target id is `omo-explore` on the
      // NEW shape (child preset declared); on the legacy shape the row carries the
      // child INLINE and `concerto` is the resolvable target (T1-B2b: absent→THREW
      // red, broken present→red — against the target THIS shape must resolve).
      // R2-03 (b2-r2): the probe resolves EVERY target of the leg (rc2:
      // omo-explore AND concerto — b2-r2 INDEX §3) — assert the full triple on
      // EVERY row the probe answered, so a resolved-but-unasserted target cannot
      // sit unexamined. No row → the check still runs against NO-ROW and is RED.
      const shapeTarget = leg.shape === E2E_SHAPE_ACTIVATION ? 'omo-explore' : 'concerto'
      const targets = resolved.length > 0 ? resolved.map((r) => String(r.targetId)) : [shapeTarget]
      for (const targetId of targets) {
        const row0 = resolved.find((r) => String(r.targetId) === targetId)
        A.check(`resolve-${targetId}-not-threw`, row0 !== undefined && row0.threw === null, row0?.threw ?? row0?.via ?? 'NO-ROW')
        A.check(`resolve-${targetId}-not-broken`, row0 !== undefined && !(row0.broken !== null && row0.broken !== undefined && row0.broken !== false), `broken=${JSON.stringify(row0?.broken)}`)
        A.check(`resolve-${targetId}-present`, row0 !== undefined && row0.resolved === true)
      }
    }
    // WIRE tool faces (the authoritative model-facing catalog): the adapter's
    // POST carries `tools[]` — what the model can actually call. Archived and
    // asserted next to the service-face probe above.
    // F-1: names come out of wireToolName(), which resolves BOTH dialects
    // (Messages flat `name`, OpenAI chat-completions nested `function.name`). An
    // unresolvable row is kept OUT of the face and reported LOUD with its key set
    // (never as `[object Object]`); the raw first rows per lane are archived in
    // wire-tools-raw.json so the shape is auditable rather than asserted.
    // 批5: the seat matrix is only meaningful once every delegated seat has REACHED the
    // mock; give the last wave its time, then the coverage rows below measure the truth.
    for (let i = 0; i < 30; i++) {
      const seatLanes = Object.values(leg.mockLaneMap)
      if (seatLanes.every((l) => server.requests.some((r) => r.role === l))) break
      await new Promise((r) => setTimeout(r, 1000))
    }
    const wireFaces = {}
    const wireUnnamed = []
    const wireRaw = {}
    for (const req of server.requests) {
      const defs = Array.isArray(req.body?.tools) ? req.body.tools : []
      if (defs.length === 0) continue
      if (wireRaw[req.role] === undefined) {
        const row0 = defs[0]
        wireRaw[req.role] = { firstRowKeys: row0 !== null && typeof row0 === 'object' ? Object.keys(row0).join('|') : typeof row0, nestedNamePath: wireToolName(row0) === null ? 'UNRESOLVED' : 'RESOLVED', firstRows: defs.slice(0, 2).map((d) => JSON.stringify(d).slice(0, 900)) }
      }
      if (wireFaces[req.role] === undefined) {
        const names = []
        defs.forEach((d, i) => {
          const n = wireToolName(d)
          if (n === null) wireUnnamed.push(`${req.role}[${i}]:keys=${d !== null && typeof d === 'object' ? Object.keys(d).join('|') : typeof d}`)
          else names.push(n)
        })
        wireFaces[req.role] = names.sort()
      }
    }
    writeFileSync(join(ev, 'tool-catalog-wire.json'), JSON.stringify(wireFaces, null, 2) + '\n')
    writeFileSync(join(ev, 'wire-tools-raw.json'), JSON.stringify(wireRaw, null, 2) + '\n')
    const wireJson = JSON.stringify(wireFaces)
    A.check('wire-names-resolved-no-object-object', wireUnnamed.length === 0 && !wireJson.includes('[object Object]'),
      `unnamed=[${wireUnnamed.slice(0, 4).join(' ')}] lanes=${Object.keys(wireFaces).join(',')} dumps=tool-catalog-wire.json+wire-tools-raw.json`)
    for (const [lane, names] of Object.entries(wireFaces)) {
      A.check(`wire-names-realnames@${lane}`, names.length > 0 && names.every((n) => /^[\w.-]+$/.test(n)), `${names.length} tools: ${names.join(',').slice(0, 180)}`)
      if (lane === 'conductor') {
        // F11 adjudication ① (批5): the artifact face mounts the Team plugin, so the
        // conductor is a Team MEMBER — the contract is now "Team tools present AND the
        // self-built seat face survives" (non-shadowing), not absence.
        A.check('wire-f11-team_task_present@conductor', conductorFaceSatisfied(names),
          `team_task_create=${names.includes('team_task_create')} seatFace=${SEAT_TOOL_NAMES.filter((n) => names.includes(n)).join('|')} — present without shadowing: ${names.join(',').slice(0, 180)}`)
      } else {
        A.check(`wire-team_task_absent@${lane}`, nonMemberFaceSatisfied(names),
          `non-member lane keeps no Team tool: ${names.filter((n) => n.startsWith('team_task_')).join(',') || '(none)'} of ${names.length}`)
      }
      A.check(`wire-bundle-off@${lane}`, !names.includes('subagent_codex') && !names.includes('subagent_claude_code'))
      if (lane === 'conductor') A.check('wire-conductor-carries-seat-tool-explore', carriesDelegationTool(names), `seat tool face present=${carriesDelegationTool(names)} (aliases=[${DELEGATION_TOOL_ALIASES.join(',')}], the roster names the seat by role id): ${names.join(',').slice(0, 180)}`)
      if (lane === 'explore') {
        A.check('wire-f10-explore-no-apply_patch', !names.includes('apply_patch'), `real names, apply_patch absent: ${names.join(',').slice(0, 180)}`)
        A.check('wire-ac6b-explore-no-delegation-face', !carriesDelegationTool(names) && !names.some((n) => n.startsWith('subagent')), names.join(','))
        // Positive anchor: the explore face is a REAL read-only tool set, not an
        // empty/placeholder list — `read` is what the child's first turn executed.
        A.check('wire-explore-carries-read', names.includes('read'), `explore face=${names.join(',').slice(0, 180)}`)
      }
      // per-class real-request schema for EVERY delegated seat (批5): worker = the edit
      // face, orchestrator = a delegation face, allowlist = read/read_image only, and the
      // six read-only seats keep no write/edit and no delegation face.
      const seatOfLane = Object.entries(leg.mockLaneMap).find(([, laneName]) => laneName === lane)?.[0]
      if (seatOfLane && SEAT_CLASS[seatOfLane]) {
        A.check(`wire-${SEAT_CLASS[seatOfLane]}-face@${lane}`, seatFaceSatisfied(seatOfLane, names),
          `seat=${seatOfLane} class=${SEAT_CLASS[seatOfLane]} edit=${names.includes('edit')} write=${names.includes('write')} read_image=${names.includes('read_image')} seatTools=[${SEAT_TOOL_NAMES.filter((n) => names.includes(n)).join(',')}] face=${names.join(',').slice(0, 200)}`)
      }
    }
    const vision = readLookerImageEvidence(dshHome)
    // the source we WROTE, measured here — the projection is judged against it, never against
    // a guess: no enlargement, and inside the route's encoded-byte target.
    const visionSourceBytes = readFileSync(visionImagePath).length
    const visionSourceEdge = OVERSIZED_IMAGE ? 1000 : 4
    const projection = lookerProjectionWithinTargets(vision, { sourceBytes: visionSourceBytes, sourceMaxEdge: visionSourceEdge, budgetArmed: IMAGE_BUDGET > 0 })
    A.check('looker-read-image-tool-called', vision.found && vision.toolCalled && vision.toolCallCount >= 1,
      `arm=${OVERSIZED_IMAGE ? 'oversized-source-resize-success' : IMAGE_BUDGET > 0 ? 'budget-threshold' : 'normal'} fixture=${visionImagePath} sourceBytes=${visionSourceBytes} readImageToolCalls=${vision.toolCallCount} toolCallRow=${vision.toolCallLine} file=${vision.file ?? '(none)'}`)
    // named after the layer the evidence really lives in (the child's OWN session, not a request body)
    A.check('looker-image-occurrence-in-child-session', vision.imageOccurrences >= 1,
      `evidenceLayer=child-session attachment ${vision.imageOccurrences} imageBytes=${vision.imageBytes} attachments=${vision.images.map((i) => `${i.mediaType}:${i.bytes}B:${i.width}x${i.height}`).join(' ')} (the transcript records content-addressed attachments; the ENCODED request projection is the host readImageRequest target — see REPORT §2 for the source anchor)`)
    A.check('looker-image-projection-no-upscale-in-child-session', projection.ok,
      `arm=${OVERSIZED_IMAGE ? 'oversized-source-resize-success' : 'normal'} evidenceLayer=child-session why=${projection.why} sourceBytes=${visionSourceBytes} sourceEdge=${visionSourceEdge} maxEdge=${REQUEST_IMAGE_MAX_DIMENSION} images=${JSON.stringify(vision.images)} failedToolResults=${vision.toolErrors.length} (the ~3 MiB arm is a POSITIVE case: read_image must succeed, nothing may be enlarged, and no budget failure may appear)`)
    // the wire face: the encoded projection, measured from the lane request body the mock recorded
    const projectionWire = readLookerRequestProjection(server.requests, leg.mockLaneMap['multimodal-looker'])
    const wire = wireProjectionWithinTarget(projectionWire.parts)
    const wireTypes = [...new Set(projectionWire.parts.map((x) => x.mediaType))].sort()
    A.check('looker-image-request-projection-encoded-under-target', wire.ok,
      `arm=${OVERSIZED_IMAGE ? 'oversized-source-resize-success' : 'normal'} evidenceLayer=mock-recorded-request-body why=${wire.why} laneRequests=${projectionWire.requestsSeen} imageParts=${projectionWire.parts.length} maxProjectedBytes=${wire.max} target=${NATIVE_MAX_REQUEST_IMAGE_BYTES} mediaTypes=${wireTypes.join(',')} sourceBytes=${visionSourceBytes} (anchors: dsh-llm-deepseek/src/request-pricing.ts:26/31/53-64 + dsh-attachment-local/src/encoding.ts quality ladder; a source-size projection is RED here, never excused by the transcript's source attachment)`
    )
    A.check('looker-answer-follows-image-tool', vision.answerAfterTool && vision.toolErrors.length === 0,
      `toolCallRow=${vision.toolCallLine} answerRow=${vision.answerLine} token=${VISION_ANSWER_TOKEN} failedToolResults=${vision.toolErrors.length} errors=${vision.toolErrors.join(' | ').slice(0, 200)}`)
    // the budget layer: normal arms assert NO budget failure; the armed arm asserts the host's
    // machine-readable failure with its offloadImages field — the prose/regex form is gone.
    A.check('looker-image-budget-named-or-absent', IMAGE_BUDGET > 0
      ? (vision.budgetError && vision.offloadCount >= 1)
      : (!vision.budgetError && vision.offloadCount === -1),
      `imageBudget=${IMAGE_BUDGET} budgetError=${vision.budgetError} offloadImages=${vision.offloadCount} (the negative case is armed by maxImagesPerRequest=${IMAGE_BUDGET}; elsewhere no budget failure may appear)`)
    A.check('looker-tool-face-exactly-read-read-image', vision.toolFace.length === 2 && vision.toolFace.includes('read') && vision.toolFace.includes('read_image'),
      `S-30 criteria (a): looker wire face = [${vision.toolFace.join(',')}] (exactly read + read_image)`)

    // the 10-seat matrix: every seat lane was ROUTED (a mock request reached that lane) and
    // every seat lane's tools[] face was CAPTURED — the two halves of "各席至少一次委派".
    A.check('mock-lane-covers-all-seat-lanes',
      Object.values(leg.mockLaneMap).every((laneName) => server.requests.some((r) => r.role === laneName)),
      `lanes=${Object.values(leg.mockLaneMap).join(',')} missing=[${Object.values(leg.mockLaneMap).filter((l) => !server.requests.some((r) => r.role === l)).join(',')}]`)
    A.check('wire-faces-cover-all-seat-lanes',
      Object.values(leg.mockLaneMap).every((laneName) => wireFaces[laneName] !== undefined),
      `captured faces=${Object.keys(wireFaces).join(',')} missing=[${Object.values(leg.mockLaneMap).filter((l) => wireFaces[l] === undefined).join(',')}]`)
    // ── 批8 (RULING-T9-D1 (c), driver-side主修): NO teardown — no stop, no restart, no
    // re-install, no corrupt/bundle arm — until every delegated seat's LIVE transcript (the
    // real files under <dshHome>/sessions, not the ev copy) carries its own return marker
    // AND an assistant/message row AND a turn/end row. The old order copied the transcripts
    // once, then stopped/booted again, and only then read the copy: a seat still running at
    // that moment was archived at its title-page rows and read back as a missing return —
    // the machine-speed-dependent red the ruling assigned to the driver.
    const liveTimeoutMs = Number(process.env.FRESH_LIVE_SETTLE_MS ?? 240_000)
    const live = await waitForLiveSettlement(dshHome, leg.mockLaneMap, SEAT_RETURN_MARKERS, liveTimeoutMs)
    A.check('live-settlement-before-teardown', live.settled,
      `settled=${live.settled} waitedMs=${live.waitedMs} timeoutMs=${liveTimeoutMs} liveSessionFiles=${live.fileCount} settledRows=${live.rows.filter((r) => r.settled).length}/${live.rows.length} stragglers=[${live.missing.join(',')}] source=${join(dshHome, 'sessions')} (LIVE tree, read before any stop/restart/re-install)`)
    A.check('seat-fan-out-order-matches', (() => {
      const seen = live.toolCallOrder.filter((n) => SEAT_TOOL_NAMES.includes(n))
      return seen.length === SEAT_EXPECTED_ORDER.length && seen.every((n, i) => n === SEAT_EXPECTED_ORDER[i])
    })(),
      `arm=${process.env.FRESH_SEAT_ORDER === 'reverse' ? 'reverse' : 'standard'} expected=[${SEAT_EXPECTED_ORDER.join(',')}] transcriptSeatToolCalls=[${live.toolCallOrder.filter((n) => SEAT_TOOL_NAMES.includes(n)).join(',')}] conductorTranscript=${live.conductorFile ?? '(none)'} — exact order read out of the conductor transcript (the entry seat ${SEAT_TOOL_NAME} stays first by script design; the arm reverses the nine delegated seats after it), the arm label is never the evidence`)
    // Only now is the archive refreshed, into a wiped directory with STABLE names (the old
    // per-copy name embedded the byte size, so a grown transcript left a stale twin behind).
    const liveFiles = listLiveSessionFiles(dshHome)
    const archDir = join(ev, 'sessions-live')
    rmSync(archDir, { recursive: true, force: true })
    mkdirSync(archDir, { recursive: true })
    for (const f of liveFiles) { try { copyFileSync(f, join(archDir, basenameSafe(f))) } catch { /* the mirror row reports it */ } }
    const mirrored = liveFiles.filter((f) => {
      const dst = join(archDir, basenameSafe(f))
      try { return existsSync(dst) && readFileSync(dst, 'utf8') === readFileSync(f, 'utf8') } catch { return false }
    })
    A.check('ev-archive-mirrors-live-sessions', liveFiles.length > 0 && mirrored.length === liveFiles.length,
      `liveSessionFiles=${liveFiles.length} byteIdenticalCopies=${mirrored.length} archiveDir=${archDir} (wiped and re-copied AFTER settlement, BEFORE stop/restart/re-install)`)

    // ── 批5: the T7 capability matrix, driven here and asserted per row ──────────────
    // (1) repeated install is IDEMPOTENT, from the original cwd and from a nested one:
    //     the declaration patch and the release tree must not drift between passes.
    const releasesDir = join(dshHome, 'releases')
    const patchBefore = existsSync(declPatch) ? readFileSync(declPatch, 'utf8') : ''
    copyFileSync(declPatch, join(ev, 'installed-cordis.patch.yml.pre-reinstall'))
    const releasesBefore = existsSync(releasesDir) ? readdirSync(releasesDir).sort().join(',') : ''
    const reinstall = spawnSync('bash', [join(REPO_ROOT, 'scripts', 'install-concerto.sh')], {
      cwd: installCwd, env: { ...baseEnv, OMO_INSTALL_ARTIFACT: ARTIFACT_PATH, ...leg.installerEnv }, encoding: 'utf8', timeout: 180_000,
    })
    writeFileSync(join(ev, 'raw-install-reinstall.log'), `# rc=${reinstall.status}\n$ bash scripts/install-concerto.sh (cwd=${installCwd}, pass 2)\n${reinstall.stdout ?? ''}${reinstall.stderr ?? ''}\n`)
    A.check('reinstall-idempotent-rc0', reinstall.status === 0, `second installer pass rc=${reinstall.status}`)
    const patchAfter = existsSync(declPatch) ? readFileSync(declPatch, 'utf8') : ''
    const releasesAfter = existsSync(releasesDir) ? readdirSync(releasesDir).sort().join(',') : ''
    copyFileSync(declPatch, join(ev, 'installed-cordis.patch.yml.post-reinstall'))
    // The idempotency claim, stated against the INSTALLER's OWN first-pass bytes (the 批5
    // version compared against whatever the file happened to hold at reinstall time, which
    // had already been rewritten by the running runtime — 11450 install → 11697 after boot
    // → 11233 after pass 2, so 批5's baseline conflated two different writers).
    A.check('reinstall-zero-drift', patchAfter === patchText && releasesAfter === releasesBefore,
      `installer pass1 bytes=${patchText.length} pass2 bytes=${patchAfter.length} identical=${patchAfter === patchText}; releases [${releasesBefore}] -> [${releasesAfter}]; diff=installed-cordis.patch.yml.pre-stamp vs .post-reinstall`)
    // The runtime is a SECOND writer of the same file: booting dsh adds rows to the
    // declared patch, which is why the T7 fixture-only idempotency leg never saw this.
    // 批8 (R2-R3-B4-04): MEASURED, not assumed — on some hosts the booted runtime adds no
    // rows to the declared patch, and that is not a defect. The row is green in BOTH observed
    // cases (a second writer observed, or byte-identical = no second writer) and red only if
    // the runtime SHRANK the declared file between the two installer passes, which would be a
    // real corruption of the declaration face.
    A.check('reinstall-runtime-write-is-measured-or-absent', patchBefore.length >= patchText.length,
      patchBefore === patchText
        ? `second writer OBSERVED=none — the booted runtime left the declared patch byte-identical (installer pass1=${patchText.length}B → after boot=${patchBefore.length}B → pass2=${patchAfter.length}B)`
        : `second writer OBSERVED — the running runtime added ${patchBefore.length - patchText.length}B to the declared patch between the two installer passes (pass1=${patchText.length}B → after boot=${patchBefore.length}B → pass2=${patchAfter.length}B); a fixture-only face suite never boots dsh between passes, so it cannot see this writer`)
    const nestedCwd = join(project, 'nested-cwd')
    mkdirSync(nestedCwd, { recursive: true })
    const reinstallNested = spawnSync('bash', [join(REPO_ROOT, 'scripts', 'install-concerto.sh')], {
      cwd: nestedCwd, env: { ...baseEnv, OMO_INSTALL_ARTIFACT: ARTIFACT_PATH, ...leg.installerEnv }, encoding: 'utf8', timeout: 180_000,
    })
    writeFileSync(join(ev, 'raw-install-nested-cwd.log'), `# rc=${reinstallNested.status}\n$ bash scripts/install-concerto.sh (cwd=${nestedCwd})\n${reinstallNested.stdout ?? ''}${reinstallNested.stderr ?? ''}\n`)
    A.check('reinstall-nested-cwd-rc0', reinstallNested.status === 0, `third installer pass from ${nestedCwd} rc=${reinstallNested.status}`)
    // (2) restart: stop this boot and boot the SAME home again. bootDsh resolves only on the
    //     ready line, so a resolved second boot IS the readiness evidence; the plugin load
    //     tags of the first boot must replay from the installed tree (nothing in the
    //     checkout is left for the runtime to lean on).
    const firstBootLog = boot.log ?? ''
    const firstLoads = firstBootLog.match(/\[omo-[a-z-]+\]/g) ?? []
    await stopDsh(boot.child)
    boot = await bootDsh(leg.binJs, { root, project }, spawnEnv)
    const secondBootLog = boot.log ?? ''
    A.check('restart-boot-ready', Boolean(boot.port) && boot.child.exitCode === null && secondBootLog.length > 0,
      `second boot transport=${boot.transport} port=${boot.port} childAlive=${boot.child.exitCode === null} logBytes=${secondBootLog.length}`)
    A.check('restart-plugin-load-replayed', firstLoads.length > 0 && firstLoads.every((tag) => secondBootLog.includes(tag)),
      `first-boot plugin tags=[${[...new Set(firstLoads)].join(',')}] replayedInSecondBoot=${firstLoads.every((t) => secondBootLog.includes(t))}`)
    // (3) atomic-rollback face: a CORRUPT artifact must fail by name and leave a fresh home
    //     untouched — no releases/, no declaration patch.
    const corruptHome = join(root, 'corrupt-home')
    mkdirSync(corruptHome, { recursive: true })
    const corruptTar = join(root, 'corrupt-artifact.tar.gz')
    writeFileSync(corruptTar, 'this is not a gzip stream — corrupt release artifact fixture')
    const corruptRun = spawnSync('bash', [join(REPO_ROOT, 'scripts', 'install-concerto.sh')], {
      cwd: installCwd, env: { ...baseEnv, DSH_HOME: corruptHome, OMO_INSTALL_ARTIFACT: corruptTar, ...leg.installerEnv }, encoding: 'utf8', timeout: 180_000,
    })
    const corruptOut = `${corruptRun.stdout ?? ''}${corruptRun.stderr ?? ''}`
    writeFileSync(join(ev, 'raw-corrupt-artifact.log'), `# rc=${corruptRun.status}\n${corruptOut}\n`)
    A.check('corrupt-artifact-rc-nonzero', corruptRun.status !== 0, `rc=${corruptRun.status}`)
    // 批6 tightening: the refusal must be an `error:`-prefixed pair — one line NAMING the
    // artifact path that failed, one line PROVING nothing was written (the installer's own
    // zero-change witness). A banner or an incidental echo no longer satisfies the row.
    const corruptNamed = corruptOut.split('\n').filter((l) => l.startsWith('error:'))
    const corruptTarName = corruptTar.split('/').pop()
    A.check('corrupt-artifact-named-failure',
      corruptNamed.length >= 2 && corruptNamed.some((l) => l.includes(corruptTarName)) && corruptNamed.some((l) => /nothing has been written/i.test(l)),
      `error-lines=${corruptNamed.length} names-the-artifact=${corruptNamed.some((l) => l.includes(corruptTarName))} zero-write-witness=${corruptNamed.some((l) => /nothing has been written/i.test(l))} first='${(corruptNamed[0] ?? '').trim().slice(0, 160)}' carrier=raw-corrupt-artifact.log`)
    const corruptPatch = join(corruptHome, 'profiles', 'web', 'cordis.patch.yml')
    A.check('corrupt-artifact-wrote-nothing', !existsSync(join(corruptHome, 'releases')) && !existsSync(corruptPatch),
      `corrupt home=[${(() => { try { return readdirSync(corruptHome).join(',') } catch { return '(none)' } })()}] releases=${existsSync(join(corruptHome, 'releases'))} patch=${existsSync(corruptPatch)}`)
    // (4) bundle arms: OFF is measured per lane (wire-bundle-off@*). For ON the artifact face
    //     must either run the ON matrix or refuse BY NAME before writing — the installer's
    //     bundle pre-check (the dsh.profile.bundles assertion + the "bundle OPEN = NOT
    //     SUPPORTED" boundary echo, install-concerto.sh 2833+/2897) is on the DECLARATION
    //     path, so this row measures whether that pre-check ever speaks on the artifact path.
    // ── per-seat return attribution (批7/D-1): a seat's finding must come back inside the
    // session whose OWN system message carries that seat's lane marker, and it must appear
    // in no other child session — so credit can never be moved between seats. The read is
    // preceded by a BOUNDED settle wait on the persistent facts (the marker landing in that
    // seat's own transcript), so a slow machine cannot turn a real delegation into a red;
    // a genuine non-return still goes red, with the stragglers named.
    // 批8: attribution now reads the LIVE tree (the archive above is evidence, not the source
    // of truth), and it still goes through the bounded settle wait.
    const attrTimeoutMs = Number(process.env.FRESH_ATTR_SETTLE_MS ?? 180_000)
    const liveListFn = (d) => listLiveSessionFiles(d).map((f) => [f, f])
    const attr = await waitForAttribution(dshHome, leg.mockLaneMap, SEAT_RETURN_MARKERS, attrTimeoutMs, 1000, liveListFn)
    A.check('seat-returns-landed-before-attribution', attr.settled,
      `settled=${attr.settled} waitedMs=${attr.waitedMs} timeoutMs=${attrTimeoutMs} sessions=${attr.sessionCount} lanes=${attr.lanes.join(',')} landed=${attr.rows.filter((r) => r.landed).length}/${attr.rows.length} stragglers=[${attr.missing.join(',')}]`)
    for (const row of attr.rows) {
      A.check(`child-session-attribution@${row.lane}`, row.ok,
        `seat=${row.seat} ownSession=${row.own ?? '(none)'} returnMarker=${SEAT_RETURN_MARKERS[row.seat]} landed=${row.landed} childHolders=${row.childHolders.length} (${row.childHolders.join(',') || 'none'}) parentCopies=${row.holders.length - row.childHolders.length} uniqueToOwnChild=${row.childHolders.length === 1 && row.childHolders[0] === row.own}`)
    }
    // ── the bundle support matrix, MEASURED on the artifact face, one home per arm ──
    const bundleTemplate = ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app']
    const runBundleArm = (name, bundles) => {
      // 批8 (R1-R3-02): each arm gets its OWN install root as well as its own HOME/DSH_HOME,
      // and the zero-change witness looks at that root too — otherwise an arm could be judged
      // clean while it wrote into the main run's release tree.
      const home2 = join(root, `${name}-home`)
      const dsh2 = join(root, `${name}-dsh`)
      const root2 = join(root, `${name}-install-root`)
      mkdirSync(join(dsh2, 'profiles', 'web'), { recursive: true })
      writeFileSync(join(dsh2, 'profiles', 'web', 'package.json'), JSON.stringify({ name: 'web', private: true, dependencies: {}, dsh: { profile: { bundles } } }, null, 2))
      const run = spawnSync('bash', [join(REPO_ROOT, 'scripts', 'install-concerto.sh')], {
        cwd: installCwd, env: { ...baseEnv, HOME: home2, DSH_HOME: dsh2, OMO_INSTALL_ROOT: root2, OMO_INSTALL_ARTIFACT: ARTIFACT_PATH, ...leg.installerEnv }, encoding: 'utf8', timeout: 180_000,
      })
      const out = `${run.stdout ?? ''}${run.stderr ?? ''}`
      writeFileSync(join(ev, `raw-bundle-${name}.log`), `# rc=${run.status}\n$ HOME=${home2} DSH_HOME=${dsh2} bash scripts/install-concerto.sh\n${out}\n`)
      return { run, out, home2, dsh2, root2, written: existsSync(join(dsh2, 'profiles', 'web', 'cordis.patch.yml')) || existsSync(join(home2, '.omo', 'opendsh', 'releases')) || existsSync(join(home2, '.omo', 'opendsh')) || existsSync(root2) || existsSync(`${root2}.staging`) }
    }
    const armOn = runBundleArm('bundle-on', [...bundleTemplate, '@deepseek-ai/dsh-codex'])
    A.check('bundle-on-refuses-before-write', armOn.run.status !== 0, `bundle ON (profile declares @deepseek-ai/dsh-codex) installer rc=${armOn.run.status}`)
    A.check('bundle-on-named-refusal', /bundle OPEN is NOT SUPPORTED/i.test(armOn.out) && /nothing has been written/i.test(armOn.out) && /dsh-codex/.test(armOn.out),
      `named refusal=${/bundle OPEN is NOT SUPPORTED/i.test(armOn.out)} names-the-offender=${/dsh-codex/.test(armOn.out)} zero-write-witness=${/nothing has been written/i.test(armOn.out)}; transcript=raw-bundle-on.log`)
    A.check('bundle-on-wrote-nothing', !armOn.written, `bundle-ON home=${armOn.home2} dshHome=${armOn.dsh2} installRoot=${armOn.root2} installRootExists=${existsSync(armOn.root2)} stagingExists=${existsSync(`${armOn.root2}.staging`)} anythingWritten=${armOn.written} (no release tree, no declaration patch, no install root and no staging directory left behind)`)
    const armOff = runBundleArm('bundle-template', bundleTemplate)
    A.check('bundle-template-pair-arm-installs', armOff.run.status === 0 && existsSync(join(armOff.dsh2, 'profiles', 'web', 'cordis.patch.yml')),
      `control arm: the built-in template pair alone installs rc=${armOff.run.status}, patch written=${existsSync(join(armOff.dsh2, 'profiles', 'web', 'cordis.patch.yml'))} into its own installRoot=${armOff.root2} exists=${existsSync(armOff.root2)} — the ON refusal is narrow, not a blanket block. SCOPE (R2-R3-B4-05): the SEC-4 pre-check reads the WEB profile's package.json (profiles/web/package.json) only, i.e. the profile this artifact line installs; the bundle state of any OTHER profile is outside its scope and is not claimed by these rows.`)
    writeFileSync(join(ev, 'mock-lane.json'), JSON.stringify({ requests: server.requests.map((r) => ({ role: r.role, at: r.receivedAt })), rejections: server.rejections ?? [] }, null, 2) + '\n')
  } catch (e) {
    A.check('leg-completed-without-driver-error', false, e.message)
  } finally {
    if (boot) {
      writeFileSync(join(ev, 'boot.log'), boot.log)
      await stopDsh(boot.child)
    }
    await server.close()
    rmSync(root, { recursive: true, force: true })
  }
  // F-4 leg-foot ledger integrity (runs on EVERY path, including a driver throw):
  // every registered assertion id must be present in THIS leg, and the leg's total
  // must sit at/above its floor. Single-point deletion → this leg RED → exit 2/3/4.
  // R1-F-A foot: the registry is EXHAUSTIVE — foot ids are structurally emitted by
  // these three lines (exempt from the pre-foot missing scan), and any OTHER emitted
  // id matching no registry rule turns this leg LOUD RED.
  const required = requiredCheckIdsFor(leg.name)
  const present = A.rows.map((r) => r.id)
  const missing = missingRequiredIds(required.filter((r) => !FOOT_CHECK_IDS.includes(r)), present)
  // the catch-path markers are exempt too: they are only ever emitted as a RED — the entry
  // refusal is the same shape (emitted on the path where the leg cannot proceed at all).
  const exempt = [...FOOT_CHECK_IDS, 'leg-completed-without-driver-error', 'artifact-entry-refused-before-installer']
  const unregistered = unregisteredIds(required.filter((r) => !exempt.includes(r)), present.filter((id) => !exempt.includes(id)))
  const floor = LEG_CHECK_COUNT_FLOOR[leg.name] ?? 0
  A.check('leg-required-checks-complete', missing.length === 0, `missing=[${missing.join(',')}] required=${required.length} present=${present.length}`)
  A.check('leg-emitted-ids-all-registered', unregistered.length === 0, `unregistered=[${unregistered.join(',').slice(0, 240)}] required=${required.length} present=${present.length} — R1-F-A exhaustiveness`)
  // 批8 (R2-R3-B4-02): one caliber everywhere. The floor and the GREEN x/y line used to be
  // compared against different numbers (row count vs distinct ids); now the floor, the SUMMARY
  // line and verdict.json all speak DISTINCT EMITTED CHECK IDS, and the raw row count stays
  // visible next to it so nothing is hidden.
  const distinct = new Set(present).size
  A.check('leg-check-count-floor', distinct >= floor, `distinctEmittedIds=${distinct} rows=${A.rows.length} floor=${floor} (caliber: distinct emitted check ids — the same number SUMMARY and verdict.json report)`)
  console.log(`[${leg.name}] SUMMARY checks=${distinct} distinct=${distinct} rows=${A.rows.length} floor=${floor} requiredRules=${required.length} missing=${missing.length} childTurnAnchors=${JSON.stringify(childTurnAnchors)}`)
  const verdict = { leg: leg.name, version: leg.version, shape: leg.shape, pass: A.rows.length > 0 && A.reds.length === 0, checks: A.rows.length, floor, requiredMissing: missing, reds: A.reds }
  writeFileSync(join(ev, 'verdict.json'), JSON.stringify(verdict, null, 2) + '\n')
  console.log(`[${leg.name}] ${verdict.pass ? 'GREEN' : 'RED'} ${A.rows.length - A.reds.length}/${A.rows.length}`)
  return verdict
}
function basenameSafe(f) {
  try { return `${statSync(f).size}b-${f.split('/').slice(-2).join('_')}.jsonl`.replace(/[^\w.(){}[\]-]+/g, '_') } catch { return 'session.jsonl' }
}

async function main() {
  mkdirSync(EVIDENCE_ROOT, { recursive: true })
  const only = (process.argv.find((a) => a.startsWith('--only=')) ?? '').split('=')[1]
  const legs = only ? LEGS.filter((l) => l.name === only) : LEGS
  if (legs.length === 0) { console.error(`--only matched no leg: ${only}`); return 1 }
  const verdicts = []
  for (const leg of legs) {
    console.log(`\n=== LEG ${leg.name} (${leg.version}, shape=${leg.shape}) bin=${leg.binJs} ===`)
    verdicts.push(await runLeg(leg))
  }
  writeFileSync(join(EVIDENCE_ROOT, 'verdict.json'), JSON.stringify({ legs: verdicts, exitHint: verdicts.every((v) => v.pass) ? 0 : 'see per-leg' }, null, 2) + '\n')
  // Stray face = booted dsh processes carrying THIS driver's overlay (bracketed
  // pattern so the pgrep query itself cannot self-match; the tee/driver pipeline
  // is alive here by definition and is not a stray).
  const stray = spawnSync('bash', ['-c', 'pgrep -af "[f]resh-overlay.yml" | wc -l'], { encoding: 'utf8' })
  console.log(`post-run stray processes (this driver face): ${(stray.stdout ?? '?').trim()}`)
  return exitCodeFor(verdicts)
}

// Testable seams (the vitest smoke imports these; the run only fires when the
// file is the entrypoint, never on import from the test).
export { LEGS, PROBE_JS, PROBE_PKG, stampLanes, OWNED_MOCK_ROLES, buildLaneMap, SEAT_TOOL_NAMES, RESOLVE_TARGET_IDS, SEAT_CLASS, conductorFaceSatisfied, nonMemberFaceSatisfied, seatFaceSatisfied, carriesAnySeatTool, readAttribution, waitForAttribution, listLiveSessionFiles, readSettlement, readLookerImageEvidence, writeFixturePng, lookerProjectionWithinTargets, readLookerRequestProjection, wireProjectionWithinTarget, waitForLiveSettlement, SEAT_FAN_OUT_TAIL, SEAT_EXPECTED_ORDER, SEAT_RETURN_MARKERS, validateLaneMap, selectArtifact, exitCodeFor, wireToolName, requiredCheckIdsFor, missingRequiredIds, unregisteredIds, matchesRule, FOOT_CHECK_IDS, LEG_REQUIRED_CHECK_IDS, LEG_CHECK_COUNT_FLOOR, childSessionLogFiles, childReadExecutions }
// 批7 (D-1): the per-seat attribution rows used to read the session transcripts at one
// instant, so on a slower machine a seat whose findings line had not been flushed yet read
// as a missing holder — a timing artifact, not a fact. The two functions below are pure and
// unit-tested: readAttribution() takes ONE snapshot, waitForAttribution() polls it with a
// BOUNDED timeout until every delegated seat's return marker has landed in its own session,
// and the stragglers are named on the way out (a timeout is a NAMED red, never a silent one).
function readAttribution(evDir, laneMap, seatReturns, listFn = (dir) => readdirSync(dir).filter((f) => f.endsWith('.jsonl.jsonl')).map((f) => [f, join(dir, f)])) {
  // 批8: the pair used to read ONLY the ev copies. The seam (listFn) lets the caller point it
  // at the LIVE transcript tree instead — the driver now does exactly that, so an archived
  // copy can never be the thing a verdict is decided on.
  const listed = listFn(evDir)
  const sessionFiles = listed.map(([name]) => name)
  const sessionTexts = new Map(listed.map(([name, path]) => {
    try { return [name, readFileSync(path, 'utf8')] } catch { return [name, ''] }
  }))
  const laneOwner = new Map()
  for (const [f, txt] of sessionTexts) {
    const m = txt.match(/MOCKROLE=([A-Za-z0-9_-]+)/)
    if (m && !laneOwner.has(m[1])) laneOwner.set(m[1], f)
  }
  const conductorSession = laneOwner.get('conductor')
  const rows = []
  for (const [seat, laneName] of Object.entries(laneMap)) {
    if (laneName === 'conductor') continue
    const own = laneOwner.get(laneName)
    const holders = [...sessionTexts.entries()].filter(([, txt]) => txt.includes(seatReturns[seat])).map(([f]) => f)
    // The conductor's own transcript legitimately QUOTES the relayed finding, so the
    // uniqueness claim is over CHILD sessions: exactly one child holds it, and that one
    // is the session whose own system message carries this seat's lane marker.
    const childHolders = holders.filter((f) => f !== conductorSession)
    rows.push({
      seat, lane: laneName, own, holders, childHolders,
      landed: own !== undefined && (sessionTexts.get(own) ?? '').includes(seatReturns[seat]),
      ok: own !== undefined && childHolders.length === 1 && childHolders[0] === own,
    })
  }
  return { rows, sessionCount: sessionFiles.length, lanes: [...laneOwner.keys()] }
}

// 批8: the settlement wait must read the LIVE transcript tree, not an archived copy. The
// archived copy is taken once and the driver then stops/boots again — so a copy can be
// frozen at the title-page rows (`session/title`, `agent/inbox/spliced`) while the live file
// keeps appending. These helpers read the live tree under <dshHome>/sessions.
function listLiveSessionFiles(dshHome) {
  const root = join(dshHome, 'sessions')
  const out = []
  const walk = (dir, depth) => {
    let entries
    try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const e of entries) {
      const f = join(dir, e.name)
      if (e.isDirectory() && depth < 6) walk(f, depth + 1)
      else if (e.isFile() && e.name.endsWith('.jsonl')) out.push(f)
    }
  }
  walk(root, 0)
  return out
}

function readSettlement(dshHome, laneMap, seatReturns) {
  const files = listLiveSessionFiles(dshHome)
  const texts = new Map(files.map((f) => [f, (() => { try { return readFileSync(f, 'utf8') } catch { return '' } })()]))
  const laneOwner = new Map()
  for (const [f, txt] of texts) {
    const m = txt.match(/MOCKROLE=([A-Za-z0-9_-]+)/)
    if (m && !laneOwner.has(m[1])) laneOwner.set(m[1], f)
  }
  const rows = []
  for (const [seat, laneName] of Object.entries(laneMap)) {
    if (laneName === 'conductor') continue
    const own = laneOwner.get(laneName)
    const txt = own !== undefined ? (texts.get(own) ?? '') : ''
    rows.push({
      seat, lane: laneName, own,
      marker: txt.includes(seatReturns[seat]),
      assistant: /"type":\s*"assistant\/message"/.test(txt),
      turnEnd: /"type":\s*"turn\/end"/.test(txt),
      settled: txt.includes(seatReturns[seat]) && /"type":\s*"assistant\/message"/.test(txt) && /"type":\s*"turn\/end"/.test(txt),
    })
  }
  // the conductor's own delegation order, read from its transcript's tool/call rows
  const cFile = laneOwner.get('conductor')
  const order = []
  if (cFile !== undefined) {
    for (const line of (texts.get(cFile) ?? '').split('\n')) {
      const m = line.match(/"type":\s*"tool\/call"[^}]*"name":\s*"([a-z-]+)"/)
      if (m) order.push(m[1])
    }
  }
  return { rows, fileCount: files.length, conductorFile: cFile ?? null, toolCallOrder: order }
}

async function waitForLiveSettlement(dshHome, laneMap, seatReturns, timeoutMs, intervalMs = 1000) {
  const t0 = Date.now()
  let snap = readSettlement(dshHome, laneMap, seatReturns)
  while (Date.now() - t0 < timeoutMs && !snap.rows.every((r) => r.settled)) {
    await new Promise((r) => setTimeout(r, intervalMs))
    snap = readSettlement(dshHome, laneMap, seatReturns)
  }
  return {
    ...snap,
    waitedMs: Date.now() - t0,
    settled: snap.rows.every((r) => r.settled),
    missing: snap.rows.filter((r) => !r.settled).map((r) => `${r.seat}@${r.lane}(marker=${r.marker} assistant=${r.assistant} turnEnd=${r.turnEnd})`),
  }
}

async function waitForAttribution(evDir, laneMap, seatReturns, timeoutMs, intervalMs = 1000, listFn = undefined) {
  const t0 = Date.now()
  const read = () => (listFn === undefined ? readAttribution(evDir, laneMap, seatReturns) : readAttribution(evDir, laneMap, seatReturns, listFn))
  let snap = read()
  while (Date.now() - t0 < timeoutMs && !snap.rows.every((r) => r.landed)) {
    await new Promise((r) => setTimeout(r, intervalMs))
    snap = read()
  }
  return {
    ...snap,
    waitedMs: Date.now() - t0,
    settled: snap.rows.every((r) => r.landed),
    missing: snap.rows.filter((r) => !r.landed).map((r) => `${r.seat}@${r.lane}`),
  }
}

function exitCodeFor(verdicts) {
  // T12b FLIP RETIREMENT — SINGLE-LEG caliber: fresh-legacy is gone (see LEGS
  // header), so the two-leg 0/2/3/4 table collapses to the rc2 face. The leg
  // KEEPS its by-leg-name code 3 from the F-B/R2-04 convention; codes 2 (legacy
  // RED) and 4 (both RED) retire with it. Any RED verdict here can only be the
  // rc2 leg — the registry + foot checks make a re-emerged legacy id LOUD before
  // it could ever borrow a retired code.
  const red = verdicts.find((v) => !v.pass)
  return red ? 3 : 0
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((code) => process.exit(code)).catch((e) => { console.error(`fresh-install-drive INFRA ERROR: ${e?.stack ?? e}`); process.exit(1) })
}
