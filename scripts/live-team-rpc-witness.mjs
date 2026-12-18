#!/usr/bin/env node
/**
 * P7-T15 批8 — TEAM-9 live witness runner (RULING A item 4).
 *
 * TEAM-9 asks for a REAL 3-member Team that finishes a task board and exchanges messages in both
 * directions, survives stop/delete/restart with no orphans, and can still delegate afterwards.
 * The e2e scenarios carry the same shape over the same transport but with mock lanes; this runner
 * drives the SAME web-profile RPC face against a server whose seat routes are REAL (the conductor
 * keeps its production route, the nine overridable seats run on the sandbox route the owner
 * supplied), so the answers in the transcript come from a model, not from a canned lane.
 *
 * Face (measured, same one tests/e2e/drive.mjs uses): GET /?token= mints the authority-bound
 * dsh-auth cookie (303 + Set-Cookie); POST /api/<method> carries
 * {type:'client-request', rpcId, method, payload} with that cookie.
 *
 * Member count is NOT inflated here: the product roster carries exactly two team-eligible seats,
 * so the "3 member" face is lead + 2 members and the runner says so in its own label text.
 *
 * Usage: node scripts/live-team-rpc-witness.mjs --port <n> --token <t> [--out <witness.log>]
 * Exit 0 only when every required label was witnessed; any missing label is printed as FAIL.
 */
import { appendFileSync, writeFileSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const argv = process.argv.slice(2)
const arg = (name, dflt) => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 ? argv[i + 1] : dflt
}
const port = arg('port', '')
const token = arg('token', '')
const out = arg('out', '.omo/evidence/p7t15/team9-rpc/witness.log')
if (!port || !token) {
  console.error('usage: --port <n> --token <t> [--out <log>]')
  process.exit(2)
}

// Scoring must never be satisfied by the echo of the prompt. Measured record types in
// session.v4.jsonl.zstd: user/message (the instruction itself), assistant/message, tool/call,
// tool/result. Only assistant and tool-result text counts as an answer.
// Measured on dsh 0.2.2-rc.2: session.v4.jsonl.zstd is a MULTI-FRAME stream (one zstd frame per
// record batch). node:zlib zstdDecompressSync stops after the first frame — it returned 1 record of
// 70 — so the transcript is decompressed through the streaming decoder instead.
function zstdStream(file) {
  return execFileSync('zstd', ['-dc', '--quiet', file], { maxBuffer: 256 * 1024 * 1024 }).toString('utf8')
}

function transcriptAnswerText(decompressed) {
  const keep = []
  for (const line of decompressed.split('\n')) {
    let rec
    try { rec = JSON.parse(line) } catch { continue }
    if (rec.type !== 'assistant/message' && rec.type !== 'tool/result') continue
    keep.push(JSON.stringify(rec.payload ?? rec))
  }
  return keep.join('\n')
}

// --score-only <session.v4.jsonl.zstd>: re-score a session whose prompt was already admitted over
// the RPC face in an earlier invocation, instead of spending another real-model run.
const scoreOnly = process.argv.includes('--score-only') ? arg('score-only', '') : null

const LABELS = [
  // 9th label (P7-T15 批11): the terminal marker the conductor prints only after step 8 settles,
  // so a partial lifecycle can never score 8/9 and be read as complete.
  'TEAM9DONE',
  'TEAM9-CREATE-3-MEMBER',
  'TEAM9-TASKBOARD-CREATED',
  'TEAM9-MSG-BIDIRECTIONAL-REAL-MODEL',
  'TEAM9-NEST-CREATE-DENIED',
  'TEAM9-STOP-HANDSHAKE',
  'TEAM9-DELETE-OK',
  'TEAM9-NO-ORPHAN-PROCESSES',
  'TEAM9-DELEGATION-AFTER-TEARDOWN',
]

const REQUIRED_PROMPT = `You are running in the web-profile shape. Work strictly sequentially with real tools; never simulate a tool result. After ALL steps, print a final block of lines, one per step, each starting with one of these exact labels followed by ": " and what the tool really returned:
${LABELS.map((l, i) => `${i + 1}. ${l}`).join('\n')}
Step meanings (do them in this order, one Team only):
1 create a Team whose members are the hephaestus seat and the sisyphus-junior seat (the roster carries exactly two team-eligible seats, so the team is lead+2); quote the tool response that names both members.
2 create a task on the Team task board and quote the task id and title from the tool response.
3 send a message from the lead to one member and a message back from that member to the lead (or read the member's reply), and quote BOTH texts; they must be model-generated answers, not echoes of your own words.
4 try to create a nested Team from inside the existing Team and quote the refusal the tool returns.
5 stop the Team and quote the shutdown handshake result.
6 delete the Team and quote the deletion result.
7 report what process/tool faces you can see for the Team after deletion and state that no Team worker is left running.
8 start one ordinary subagent delegation (any seat) after the teardown and quote its one-line answer, proving delegation still works.
Finish with a line containing only the word TEAM9DONE.`

let cookie = ''
const startedAt0 = new Date().toISOString()
writeFileSync(out, `# TEAM-9 live witness — started ${startedAt0} port=${port} (web-profile RPC, real seat routes)\n`)
if (!scoreOnly) {
  const res = await fetch(`http://127.0.0.1:${port}/?token=${encodeURIComponent(token)}`, { redirect: 'manual' })
  const raw = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [res.headers.get('set-cookie')]
  cookie = (raw ?? []).map((c) => String(c ?? '').split(';', 1)[0]).find((c) => c.startsWith('dsh-auth-')) ?? ''
  appendFileSync(out, `# handshake status=${res.status} cookieMinted=${cookie ? cookie.split('=')[0] : 'NONE'}\n`)
  if (!cookie) throw new Error(`browser-session handshake: expected a dsh-auth-* cookie, HTTP ${res.status}`)
}

let rpcCounter = 0
async function rpc(method, payload) {
  const rpcId = `team9-${method}-${++rpcCounter}`
  const res = await fetch(`http://127.0.0.1:${port}/api/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ type: 'client-request', rpcId, method, payload }),
    signal: AbortSignal.timeout(120_000),
  })
  const text = await res.text()
  let body
  try { body = JSON.parse(text) } catch { throw new Error(`rpc ${method}: HTTP ${res.status}, non-JSON: ${text.slice(0, 300)}`) }
  if (res.status !== 200) throw new Error(`rpc ${method}: HTTP ${res.status}: ${text.slice(0, 300)}`)
  if (body?.result?.ok !== true) throw new Error(`rpc ${method} failed: ${JSON.stringify(body?.result ?? body).slice(0, 300)}`)
  return body.result.value
}

const startedAt = new Date().toISOString()
writeFileSync(out, `# TEAM-9 live witness — started ${startedAt} port=${port} (web-profile RPC, real seat routes)\n`)
// MEASURED on dsh 0.2.2-rc.2: the RPC endpoints are slash-namespaced and each takes exactly one
// plain `args` object whose field names come from the typert descriptor — dotted names answer
// HTTP 404, and a bare payload answers "must contain exactly one plain-object args field".
let transcript = ''
if (scoreOnly) {
  transcript = transcriptAnswerText(zstdStream(scoreOnly))
  appendFileSync(out, `# score-only against ${scoreOnly} — only assistant/message + tool/result records count\n`)
} else {
const created = await rpc('session/create', { args: { request: { cwd: process.cwd() } } })
const sessionId = created?.sessionId ?? created?.id
if (!sessionId) throw new Error(`session.create returned no id: ${JSON.stringify(created).slice(0, 200)}`)
appendFileSync(out, `# session ${sessionId}\n`)
// The descriptor (read off dsh-api-remotes/lib/client.js for 0.2.2-rc.2) requires
// requestId + sessionId + mode in {queue,steer} + content as PARTS (text/image/file), not a string.
await rpc('session/prompt', { args: { request: {
  requestId: `team9-${Date.now()}`,
  sessionId,
  mode: 'queue',
  content: [{ type: 'text', text: REQUIRED_PROMPT }],
} } })

// Transcript face (measured): the session record on disk. dsh 0.2.2-rc.2 exposes only
// session.create / session.prompt / llm.providers over this RPC, so the completed turns are read
// from the session face the harness itself writes: <DSH_HOME>/sessions/<cwd-slug>/<id>/
// session.v4.jsonl.zstd, decompressed with node:zlib. Reading the record is stronger than scraping
// a log line: it is the durable per-session transcript.
const { readdirSync, statSync } = await import('node:fs')
const { zstdDecompressSync } = await import('node:zlib')
const home = arg('home', '/tmp/l15-home/.dsh')
const sessionRoot = `${home}/sessions`
function findSessionRecord(id) {
  for (const slug of readdirSync(sessionRoot)) {
    const file = `${sessionRoot}/${slug}/${id}/session.v4.jsonl.zstd`
    try { const st = statSync(file); if (st.size > 0) return { file, mtimeMs: st.mtimeMs } } catch {}
  }
  return null
}
function newestSessionRecord() {
  let best = null
  for (const slug of readdirSync(sessionRoot)) {
    const dir = `${sessionRoot}/${slug}`
    let ids
    try { ids = readdirSync(dir) } catch { continue }
    for (const id of ids) {
      const file = `${dir}/${id}/session.v4.jsonl.zstd`
      try {
        const st = statSync(file)
        if (st.mtimeMs >= startedMs && (!best || st.mtimeMs > best.mtimeMs)) best = { file, mtimeMs: st.mtimeMs }
      } catch {}
    }
  }
  return best
}
const startedMs = Date.now() - 5_000
const deadline = startedMs + Number(process.env.TEAM9_CEILING_MS ?? 900_000)
while (Date.now() < deadline) {
  await new Promise((r) => setTimeout(r, 10_000))
  // No silent fallback: with concurrent sessions in the same cwd slug the "newest record" guess
  // scored the WRONG session and reported 0/9 (measured in run-A'). The created id is authoritative;
  // a missing record is named, not papered over.
  const rec = findSessionRecord(sessionId)
  if (!rec) { appendFileSync(out, `# transcript record for ${sessionId} not found under ${sessionRoot} yet\n`); continue }
  try { transcript = transcriptAnswerText(zstdStream(rec.file)) } catch {}
  if (transcript.includes('TEAM9DONE')) break
}
}
appendFileSync(out, transcript.slice(0, 400_000) + '\n')

const missing = LABELS.filter((l) => !transcript.includes(l + ':'))
for (const l of LABELS) {
  const hit = transcript.match(new RegExp(`${l}: [^"\\\\]{0,240}`))
  appendFileSync(out, `${hit ? 'PASS' : 'FAIL'} ${l}${hit ? ` — ${hit[0].slice(l.length + 2)}` : ' — label never printed by the conductor'}\n`)
}
appendFileSync(out, `# finished ${new Date().toISOString()} missing=${missing.length}\n`)
console.log(`TEAM9 witness: ${LABELS.length - missing.length}/${LABELS.length} labels witnessed; log=${out}`)
process.exit(missing.length === 0 ? 0 : 1)
