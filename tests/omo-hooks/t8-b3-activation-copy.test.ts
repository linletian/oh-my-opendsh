// T8-B3 — 三路径文案改写的正/负例套件（DoD：模型可见内容无旧 API 残留 =
// **注入面负例**，不是源文件 grep；keyword 直通路径必须被负例覆盖）。
//
// 正例 = child-preset 形改写后的样本对 `LEGACY_TOKENS` **枚举口径**零命中（五词：
// run_in_background / background_output / agent_id / bg_ / task_id —— 后两词是 T8
// 微修轮 R2 F-1 补的钉）；负例 = legacy / 未定形原样保留（身份级，不是等值级）
// + 非 vendor 面 / 非 `read` 工具不受影响。
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { resolve } from 'node:path'

import {
  ACTIVATION_COPY_RULES,
  ACTIVATION_COPY_SHAPE,
  rewriteActivationCopy,
} from '../../patches/omo-dsh/omo-commands/src/skills.ts'
import {
  isVendorSkillOrReferencePath,
  rewriteVendorReadTextForShape,
  VENDOR_READ_COPY_PREFIXES,
} from '../../patches/omo-dsh/omo-hooks/src/hooks/directory-readme-injector.ts'
import {
  buildHyperplanMessage,
  buildHyperplanUltraworkMessage,
  buildTeamMessage,
  buildUltraworkMessage,
  keywordActivationCopy,
  loadInstructionTexts,
} from '../../patches/omo-dsh/omo-hooks/src/hooks/keyword-detector/messages.ts'
import { setRuntimeShapeReader } from '../../patches/omo-dsh/omo-hooks/src/hooks/background-notification.ts'

/**
 * The retired tokens a model must never be shown on the activation face.
 * T8 micro-fix (R2 F-1): `bg_` (the retired background task id prefix — rc.2
 * addresses children BY NAME) and `task_id` (the retired `background_output`
 * parameter) are pinned here too. Without them the suite was FALSE GREEN: the
 * `poll-call` rule echoed its capture group (`$1` = `task_id="bg_..."`) straight
 * back into init-deep/SKILL.md:137 on the child-preset face and all 13 tests
 * still passed. The negative half below is what makes the fix a pin, not a claim.
 */
const LEGACY_TOKENS = ['run_in_background', 'background_output', 'agent_id', 'bg_', 'task_id'] as const
const REPO_ROOT = resolve(__dirname, '../..')
const SKILLS_DIR = resolve(REPO_ROOT, 'patches/omo-dsh/vendor/shared-skills/skills')

/** Q-14 §1: the 13 model-visible vendor files (the 14th is a vendor test fixture). */
const Q14_VENDOR_13: readonly string[] = [
  'init-deep/SKILL.md',
  'refactor/SKILL.md',
  'review-work/SKILL.md',
  'ulw-research/SKILL.md',
  'hyperplan/SKILL.md',
  'ultrawork/SKILL.md',
  'visual-qa/SKILL.md',
  'remove-ai-slops/SKILL.md',
  'debugging/references/methodology/02-investigate.md',
  'debugging/references/methodology/04-oracle-triple.md',
  'debugging/references/methodology/partial-runtime-evidence.md',
  'ultimate-browsing/references/insane-search/README.md',
  'ulw-execute/SKILL.md',
]

function withShape(shape: string | undefined, run: () => void): void {
  setRuntimeShapeReader(shape === undefined ? undefined : () => ({ shape, source: 'explicit' }))
  try {
    run()
  } finally {
    setRuntimeShapeReader(undefined)
  }
}

function legacyHits(text: string): string[] {
  return LEGACY_TOKENS.filter((t) => text.includes(t))
}

describe('T8-B3 路径 a — skill content 注册侧', () => {
  it('every Q-14 vendor SKILL/reference body serves WITHOUT a retired token on child-preset', () => {
    for (const rel of Q14_VENDOR_13) {
      const body = readFileSync(resolve(SKILLS_DIR, rel), 'utf8')
      expect(legacyHits(rewriteActivationCopy(body, ACTIVATION_COPY_SHAPE)), rel).toEqual([])
    }
  })

  it('a non-child-preset verdict serves the vendor body byte-identically (identity, not equality; legacy deleted at T12b)', () => {
    for (const shape of [undefined, 'pending']) {
      const body = readFileSync(resolve(SKILLS_DIR, 'refactor/SKILL.md'), 'utf8')
      const out = rewriteActivationCopy(body, shape)
      expect(out).toBe(body)
      expect(legacyHits(out).length).toBeGreaterThan(0)
    }
  })

  it('the table is finite and every rule is named (R2-M-5: no generic rewriting)', () => {
    for (const rule of ACTIVATION_COPY_RULES) {
      expect(rule.id.length).toBeGreaterThan(2)
      expect(rule.why.length).toBeGreaterThan(10)
      expect(rule.pattern.global || rule.pattern.multiline).toBe(true)
    }
  })

  // CI-HERM-1 (run 48251533703 gate 2): this leg used to read the GIT-IGNORED
  // archive .omo/evidence/p65t8/b3/vendor-zero-delta.json ({baseline 98943f7,
  // files:{}, zero:true}) — a fresh CI checkout has no such file (ENOENT, red).
  // The archive is NOT committed; instead the churn is now RECOMPUTED ON THE
  // FLY from tracked sources only: every one of the 13 model-visible vendor
  // files is re-hashed on disk and must equal its sha256 pinned in the tracked
  // patches/omo-dsh/vendor/shared-skills/VENDOR-MANIFEST.json. Zero mismatches
  // therefore pins "the vendor bytes were never hand-edited at all", which is
  // what H-7/R2-M-5 (consumption-side-only rewriting) actually claims, and is
  // STRONGER than the archive's "no churn since baseline 98943f7": the same
  // pin drifts red for ANY churn after vendoring, and a re-pin can only ride
  // a tracked, reviewable commit. Same self-contained direction as the
  // assert-concerto-read-face precedent (recompute from the live face, don't
  // read a stale archive). Tradeoff registered here, not hidden.
  it('vendor bytes carry zero churn (H-7/R2-M-5: consumption-side only)', () => {
    const manifest = JSON.parse(
      readFileSync(resolve(REPO_ROOT, 'patches/omo-dsh/vendor/shared-skills/VENDOR-MANIFEST.json'), 'utf8'),
    ) as { files: Array<{ path: string; sha256: string | null }> }
    const pinned = new Map(manifest.files.map((f) => [f.path, f.sha256]))
    for (const rel of Q14_VENDOR_13) {
      const want = pinned.get(`skills/${rel}`)
      expect(want, `VENDOR-MANIFEST pin missing for skills/${rel}`).toStrictEqual(expect.any(String))
      const got = createHash('sha256').update(readFileSync(resolve(SKILLS_DIR, rel))).digest('hex')
      expect(got, `vendor churn: vendor/shared-skills/skills/${rel}`).toBe(want)
    }
  })
})

describe('T8-B3 路径 b — read post-execute 闸内叠加', () => {
  const VENDOR = 'patches/omo-dsh/vendor/shared-skills/skills/refactor/SKILL.md'

  it('a vendor read is rewritten on child-preset', () => {
    withShape('child-preset', () => {
      const text = readFileSync(resolve(SKILLS_DIR, 'refactor/SKILL.md'), 'utf8')
      const out = rewriteVendorReadTextForShape(VENDOR, text)
      expect(legacyHits(out)).toEqual([])
      expect(out).not.toBe(text)
    })
  })

  it('the SAME read stays byte-identical on every unresolved verdict (the single-form default)', () => {
    const text = readFileSync(resolve(SKILLS_DIR, 'refactor/SKILL.md'), 'utf8')
    for (const shape of [undefined, 'pending']) {
      withShape(shape, () => {
        expect(rewriteVendorReadTextForShape(VENDOR, text)).toBe(text)
      })
    }
  })

  it('a non-vendor read never reaches the table, even on child-preset', () => {
    withShape('child-preset', () => {
      const text = 'Poll `background_output(task_id="bg_1")` with agent_id=x.'
      expect(rewriteVendorReadTextForShape('src/app/notes.md', text)).toBe(text)
      expect(rewriteVendorReadTextForShape(undefined, text)).toBe(text)
      expect(rewriteVendorReadTextForShape('', text)).toBe(text)
      expect(isVendorSkillOrReferencePath('C:\\repo\\vendor\\shared-skills\\skills\\x\\SKILL.md')).toBe(true)
    })
  })

  it('the owned prefixes are exactly the vendor skill + team corpus', () => {
    expect(VENDOR_READ_COPY_PREFIXES).toEqual(['vendor/shared-skills/skills/', 'vendor/prompts-team/'])
  })
})

describe('T8-B3 路径 c — keyword 直通注入面（DoD 点名）', () => {
  const loaded = loadInstructionTexts()

  it('loads all three vendor bodies (all-or-nothing loader, unchanged)', () => {
    expect(loaded.ok).toBe(true)
  })

  it('every keyword injection is token-free on child-preset', () => {
    if (!loaded.ok) return
    withShape('child-preset', () => {
      const deps = { agentName: 'atlas', texts: loaded.texts } as never
      for (const [label, out] of [
        ['ultrawork', buildUltraworkMessage(deps)],
        ['hyperplan', buildHyperplanMessage(deps)],
        ['hyperplan+ultrawork', buildHyperplanUltraworkMessage(deps)],
        ['team', buildTeamMessage(deps)],
      ] as const) {
        expect(legacyHits(out), label).toEqual([])
      }
    })
  })

  it('the same injections serve vendor bytes on an unresolved verdict (negative half)', () => {
    if (!loaded.ok) return
    withShape('pending', () => {
      const deps = { agentName: 'atlas', texts: loaded.texts } as never
      expect(buildUltraworkMessage(deps)).toContain('run_in_background')
      expect(buildHyperplanMessage(deps)).toContain('run_in_background')
      // team.md carried no retired token to begin with: its injection must be
      // a pure no-op, which is the honest negative control for this path.
      expect(keywordActivationCopy(loaded.texts.team)).toBe(loaded.texts.team)
    })
  })

  it('an unresolved shape fails towards the untouched bytes, never towards a half-rewrite', () => {
    if (!loaded.ok) return
    withShape(undefined, () => {
      expect(keywordActivationCopy(loaded.texts.ultrawork)).toBe(loaded.texts.ultrawork)
    })
  })
})

describe('T8-B3 三张表逐字同文（漂移即红）', () => {
  it('paths a/b/c carry identical rule tables', () => {
    const shapeOf = (mod: string) => readFileSync(resolve(REPO_ROOT, mod), 'utf8')
    const block = (s: string) => {
      const start = s.indexOf('export const ACTIVATION_COPY_RULES')
      const end = s.indexOf('export function rewriteActivationCopy')
      return s.slice(start, end)
    }
    const a = block(shapeOf('patches/omo-dsh/omo-commands/src/skills.ts'))
    const b = block(shapeOf('patches/omo-dsh/omo-hooks/src/hooks/directory-readme-injector.ts'))
    const c = block(shapeOf('patches/omo-dsh/omo-hooks/src/hooks/keyword-detector/messages.ts'))
    expect(a.length).toBeGreaterThan(2000)
    expect(b).toBe(a)
    expect(c).toBe(a)
  })
})

// T8 微修轮 R2 F-1 — `poll-call` 的 inCode 曾回带捕获组 `$1`（=`task_id="bg_..."`），
// 于是栅栏内的退役 id/参数在 child-preset 面直接进模型眼，而三路径套件 13/13 假绿。
// 下面三条 = 该修复的变异自证：任何回带 `$1`、任何在 inCode 里重新写入退役词，都红。
describe('T8 micro-fix F-1 — poll-call never echoes the retired id back', () => {
  /** The verbatim fence line that leaked (init-deep/SKILL.md:137, inside a ``` block). */
  const LEAK_LINE = 'for each background task ID (`bg_...`): background_output(task_id="bg_...")'
  const INIT_DEEP = 'patches/omo-dsh/vendor/shared-skills/skills/init-deep/SKILL.md'

  it('no rule echoes a capture group, and no replacement re-introduces a retired token', () => {
    for (const rule of ACTIVATION_COPY_RULES) {
      expect(/\$\d/.test(rule.inCode), `${rule.id}.inCode echoes $n`).toBe(false)
      expect(/\$\d/.test(rule.inProse), `${rule.id}.inProse echoes $n`).toBe(false)
      expect(legacyHits(rule.inCode), `${rule.id}.inCode`).toEqual([])
      expect(legacyHits(rule.inProse), `${rule.id}.inProse`).toEqual([])
    }
  })

  it('the leaking line is served token-free on path a (and an unresolved verdict keeps it verbatim)', () => {
    const body = readFileSync(resolve(REPO_ROOT, INIT_DEEP), 'utf8')
    expect(body.split('\n').find((l) => l.includes('background_output(')), 'source anchor').toBe(LEAK_LINE)
    const served = rewriteActivationCopy(body, ACTIVATION_COPY_SHAPE)
    const line = served.split('\n').find((l) => l.includes('for each activated child'))
    expect(line, 'the rewritten leak line exists').toBeDefined()
    expect(legacyHits(line ?? ''), line).toEqual([])
    expect(line).toContain('completion notice')
    expect(rewriteActivationCopy(LEAK_LINE, 'pending')).toBe(LEAK_LINE)
  })

  it('the same fence line is token-free through the read gate (path b) and key-free when unresolved', () => {
    const fenced = '```javascript\n' + LEAK_LINE + '\n```'
    withShape('child-preset', () => {
      expect(legacyHits(rewriteVendorReadTextForShape(INIT_DEEP, fenced)), 'child-preset read').toEqual([])
    })
    for (const shape of [undefined, 'pending']) {
      withShape(shape, () => {
        expect(rewriteVendorReadTextForShape(INIT_DEEP, fenced)).toBe(fenced)
      })
    }
  })

  it('path c runs ITS OWN copy of the table over the fence line (behavioural, not verbatim only)', () => {
    const fenced = '```\n' + LEAK_LINE + '\n```'
    withShape('child-preset', () => {
      expect(legacyHits(keywordActivationCopy(fenced)), 'keywordActivationCopy').toEqual([])
    })
    withShape('pending', () => {
      expect(keywordActivationCopy(fenced)).toBe(fenced)
    })
  })
})
