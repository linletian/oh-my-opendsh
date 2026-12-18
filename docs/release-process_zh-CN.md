# 发布流程与版本管理

> 决策 **D13**（2026-09-05），2026-12-17 按 Phase 7 完整产品流程及 **D34/D35** 重写。原则：**优先自动化**、**本地优先省成本**、**只能发布已冻结候选**。English: [Release Process](./release-process.md)。

## 1. 三方、支持面与真值来源

| 参与方 | 角色 | 兼容性质 | 版本来源 |
|---|---|---|---|
| **our** — `oh-my-opendsh` | 单一产品 | 版本化、自包含产品工件 | 不可变 release tag 与来源 commit |
| **dsh** — `@deepseek-ai/dsh` | 运行时宿主 | **运行时兼容** | npm 精确版本与 `dsh-v*` tag |
| **omo** — `oh-my-openagent` | 语义/vendor 参照 | **参照**，不是运行时依赖流 | D14 冻结的 `v4.19.4` 基线 |

当前运行时精确 pin 是 **`0.2.2-rc.2`**。CI 安装还携带由 bump 证据派生的 `--before=2026-11-12T17:10:58.765Z`；将来 bump 必须用 `scripts/bump-dsh.sh` 重新计算并验证这两个 token，不得照抄历史 cutoff。Windows/WSL 仍排除（D9）。macOS 按 D33 保留支持目标，但发布前必须取得真实完整验收；Linux 证据不能代替。

[`.omo/compat.yaml`](../.omo/compat.yaml) 是矩阵唯一事实来源。编辑后运行 `node scripts/render-compat-matrix.mjs`；不得手改 [`docs/compat-matrix.md`](./compat-matrix.md) 或 [`docs/compat-matrix_zh-CN.md`](./compat-matrix_zh-CN.md)。发布要求当前行为 `tested`，但该标签本身不等于新鲜 live 证据。

当前行的证据指针 **`.omo/evidence/p7-l2/canonical.md`** 是 Phase 7 预定目的地。T15 生成前，其缺席是预期的发布阻断，不是 PASS。DP-4 新鲜度只约束**最新 tested dsh 行**；较老 tested 行是历史记录，免于新鲜度。当前 `check-l2-evidence.mjs` 检查该 live 行的存在性、mtime 新鲜度与 canonical `**PASS — N passed, 0 failed` marker。候选 commit/工件/manifest/dsh 相等是另一项强制来源绑定检查，不能从 mtime 推断。

## 2. 版本、工件与 tag 合同

- `package.json` 承载完整 semver `X.Y.Z`；D13 在发布准备时裁定版本。
- 实际构建器产出 **`oh-my-opendsh-<version>-<candidate-short-sha>.tar.gz`** 与 **`<artifact>.manifest.json`**。manifest 绑定完整来源 commit、artifact/tar SHA-256、逐文件清单、依赖内容 hash、lock stanza，以及认证该候选的 vendor 门脚本字节 hash。
- 发布阶段为同一工件字节附 companion SHA-256 并创建 GitHub Release。真实的候选键控名称与 manifest 为准；文档占位符绝不可成为重建或重命名已认证工件的理由。
- tarball 含四个 `@oh-my-opendsh/omo-*` 插件、按必需同级布局放置的五枚已消费 `@oh-my-opencode/*` vendor、具体化 `node_modules`、LICENSE/NOTICES、`cordis.yml` 和正式 `acceptance/` 闭包（fresh/full 验收驱动、mock/fixtures、static 门与 doctor-lite）。**工件不含 `install-concerto.sh`**；引导安装器另由不可变 raw tag 提供。未消费的 `hashline-core` 刻意排除。
- **D35：**安装只校验、链接并使用随包依赖闭包；禁止 npm/pnpm install/update、联网补装或接受 `.ignored` 树。依赖变化必须重新 prepare/build/verify。
- **`vX.Y.Z` 不可变。** `vX.Y` 与 Pages 是移动别名。不可变 raw tag 只提供引导安装器，不是工件内的副本；其内嵌精确版本解析匹配的 Release 载荷。别名绝不在运行时选择另一载荷。
- **顺序是硬合同：**不可变 tag + 工件 + SHA-256 + manifest + Release 先完成安装与验收，之后才可移动 minor 别名与 Pages。缺资产、旧内容、超时或 hash 不符均为失败，不是警告。

## 3. vendor 与上游对照

每个候选构建都执行冻结来源中的 vendor 完整性门，并记录其字节 hash。发布证据必须含：

1. `node scripts/vendor-manifest.mjs --json` 的仓库清单（T12 读数：六包、454 文件、零违规）；
2. 构建器的五包工件清单（记录基线为 425 文件），明确未消费的 `hashline-core` 不在产品内；
3. NOTICE/manifest 一致性与登记的 secret-scan 例外，候选后不得新增例外；
4. 固定 OMO tag 对照。T12 在 `.omo/evidence/p7t12/` 记录 `v4.19.4`、commit/npm gitHead `b072d279110bdda2c6ac2525d0d24dc54d16148a`、321/321 个上游 tag 文件 verbatim。

vendored `AGENTS.md` 的失效相对链接是 verbatim 边界：不得为美化本地链接树而修改上游字节或 manifest hash，应向读者解释该边界。

每周 `check-compat-probes` 哨兵读取 **DSH 与 OMO 的全部 dist-tags**，把这些 tag 指向的版本与已覆盖行比较，只对未覆盖且更新的版本开候选。它**不是**只读 `latest`，也**不是**枚举所有历史发布版本。冻结的 `--before` cutoff 仍需刻意 bump 复核；哨兵不会让 pin 自我更新。

## 4. 门禁与证据分层

| 层 | 必需内容 | 时点 |
|---|---|---|
| L0/L1 | `scripts/ci-local.sh` 八门：typecheck、单测、真宿主 mock e2e、doctor/license/static/docs/proofs | 集成候选及之后每次复核 |
| 候选工件 | 必要处两次构建可复现；manifest/逐文件/秘密/vendor 校验；候选重推导 | prepare 与 publish 预检 |
| Fresh install | `scripts/fresh-install-drive.mjs` 只从唯一指名工件、仓库外安装；完整产品、迁移、回滚、cwd/重启/bundle | T14 与最终发布复核 |
| Full mock | `scripts/full-acceptance-drive.mjs --mode mock …`，所有注册 ID 有账，无未解释 pending/red | T14 与最终发布复核 |
| 最终 live | 同一冻结候选连续两次，覆盖真实模型、真实 web/UI/平台、安全扫描、快速开始与 FAQ | **仅在 T16 冻结后由 T15 执行** |
| 发布复核 | `scripts/release-check.sh`、fresh-install、full mock、live 证据与来源相等 | T17 在任何远端变更前 |

代表性命令形状（占位符必须换成真实冻结值）：

```bash
FRESH_ARTIFACT=/absolute/path/to/<artifact>.tar.gz \
  node scripts/fresh-install-drive.mjs

node scripts/full-acceptance-drive.mjs \
  --mode mock \
  --candidate-artifact /absolute/path/to/<artifact>.tar.gz \
  --expect-artifact-sha <64-hex-sha256> \
  --evidence-root .omo/evidence/p7t14/full-mock

node scripts/full-acceptance-drive.mjs \
  --mode live \
  --candidate-artifact /absolute/path/to/<artifact>.tar.gz \
  --expect-artifact-sha <64-hex-sha256> \
  --evidence-root .omo/evidence/p7-l2/run1
```

未知参数、缺 mode/资源、空检查集与伪造来源均 fail-closed。full-acceptance `--dry-run` 只验证计划/registry/运行时面，不证明 mock 或 live 通过。`--reanalyze --reanalyze-from <archive>` 对冻结证据重评分，不会把新候选变绿。

两次最终 live 都必须记录真实候选 commit、工件 SHA-256、manifest hash 与精确 dsh。最终 live 后任何会进入工件的 tracked 变化都使运行失效：返回 T16、重冻、重建并重复两次 live。发布后的结项维护提交不得重建或替换已发布工件。

## 5. Prepare：只冻结一次，再从该 commit 构建

候选原语是 `scripts/build-release-artifact.mjs`：

```bash
# 仅预览；不写文件、不做 git 变更。
node scripts/build-release-artifact.mjs --prepare-release X.Y.Z --dry-run

# 业主选定 X.Y.Z 且集成树干净后才真正 prepare。
node scripts/build-release-artifact.mjs --prepare-release X.Y.Z --out .omo/dist
```

真实 prepare 拒绝 tracked dirty 树，**只改 `package.json`**，在遵守 commit hooks 的前提下创建 `release: X.Y.Z`，从该新 commit 构建并写工件/manifest 与 `<artifact>.release.json`。工件名中的候选短 SHA 只有在该提交产生后才知道。同步版本 token 集（compat、矩阵、CHANGELOG、安装器别名、Pages wrapper 与文档）仍是发布责任人的核对清单：该原语不运行 `release-bump.mjs`，其 dry-run 也不证明这些其他 token 已同步。

prepare/build 失败走受护栏恢复：reset 到父提交前重查 HEAD 仍是新候选且冻结窗口内没有新增 tracked 字节。HEAD 移动或出现新 tracked 内容时保留现场转人工，绝不吞用户工作或绕过 hooks。

三种候选验证命令职责不同：

```bash
node scripts/build-release-artifact.mjs --verify <manifest.json>
node scripts/build-release-artifact.mjs \
  --verify-candidate <manifest.json> --commit <full-candidate-sha>
node scripts/build-release-artifact.mjs --verify-publish <manifest.json>
```

`--verify` 核对工件与 manifest；`--verify-candidate` 从冻结 commit 重推导，并检查来源、门字节、store 内容、lock integrity、登记例外与可复现性，默认重查写 OS 临时目录；`--verify-publish` 是**只读验证而非上传**：要求 HEAD == manifest 来源 commit == release sidecar 候选、tracked 树干净、版本三方一致、祖先关系成立且工件字节不变。它不能与 `--dry-run` 组合。

旧 `scripts/release.sh <version> --dry-run` 另行预览 `release-bump.mjs`，随后在 gates/commit/tags/push/verification 前停止。其 Phase 7 前普通流程先移动别名再做远端验证，且含 CDN/Pages 尽力 WARN；该流程及 `--no-push`/`--no-gh` **不能**替代 Phase 7 的不可变候选优先协议。当前没有单一命令自动证明下述网络发布步骤。

## 6. Publish：授权与不可变候选优先

只有在两次最终 live 与全部 T17 复核通过后：

1. 确认候选 HEAD、完整 commit、工件 SHA-256、manifest hash、精确 dsh 与全部 tracked 内容不变；按适用场景运行上述三类验证。
2. 取得业主明确的真实发布授权。不得再次 bump，也不得生成替代工件。
3. 在 `main` 发布已准备候选：创建不可变 `vX.Y.Z`，上传同一 tarball/manifest/companion SHA-256，创建 GitHub Release；`vX.Y` 与 Pages 保持 LKG。
4. 从 raw 不可变 tag 安装器与精确 Release 资产，在干净环境做真实 fresh install，核对下载 hash，并运行 fresh-install 与代表性 full acceptance。marker-only、`--no-push` 或 `--no-gh` 都不是发布通过。
5. 仅在上述通过后才移动 `vX.Y` 并更新 Pages 到同一候选；在有限窗口轮询 raw alias 与 `/install`，旧字节、超时或缺资产均判失败。
6. 分别从 raw `vX.Y` 与 Pages `/install` 做真实安装，证明二者解析到同一安装器字节与同一候选工件 hash。
7. 将发布 commit 回合 `develop`。roadmap/任务结项另起维护提交，不重建已发布工件。

## 7. 两类运维回滚

### A. 渠道回退到 LKG

- 不可变候选在别名移动**前**失败：保持 `vX.Y` 与 Pages 在 LKG，停止发布。
- 已移动别名/Pages 失败：在同一授权下把二者恢复到前一 LKG 候选并验证真实安装。永不重写不可变 tag 或覆盖其已认证资产；修复发布必须是新版本/新候选。
- 若 LKG 是历史 1+1，必须明确这是能力降级。清理新受管组成使 owner 唯一，保留用户自有行，不得把回退描述成 Phase 7 完整产品。

### B. 已升级安装的恢复

- 保留失败日志、manifest、备份路径与具名 rollback 失败；分享证据前脱敏。
- 用精确 LKG 工件和 manifest 重跑受支持安装器，或恢复已验证备份。安装器正常失败路径逆序回滚 pointer/package/links/profile；不完整回滚以不同状态退出并留下具名现场供人工完成。
- 验证 `releases/current` 指针、四插件链接/exports（或其在 LKG 下的预期移除）、profile 组成、用户自有行与真实 boot。不得把渠道别名回退与已升级本地 profile 恢复混为一谈；两者都需独立证据。

## 8. 自动化清单与诚实边界

| 工具 | 实际职责 |
|---|---|
| `scripts/ci-local.sh` / `scripts/release-check.sh` | 本地八门；release-check 另加 DP-4 最新行 L2 新鲜度/marker 门 |
| `scripts/build-release-artifact.mjs` | 可复现工件、候选冻结/构建、验证与受护栏 prepare 恢复 |
| `scripts/fresh-install-drive.mjs` | 仅工件的干净安装与迁移/回滚矩阵 |
| `scripts/full-acceptance-drive.mjs` | dry-run/mock/live/reanalyze 验收与来源绑定 verdict |
| `scripts/check-l2-evidence.mjs` | 最新 tested 行新鲜度 + canonical marker；较老行属历史 |
| `scripts/check-compat-probes.mjs` | DSH 与 OMO 当前全部 dist-tags；不是所有历史版本 |
| `scripts/bump-dsh.sh` | 刻意移动精确版本 + 已验证 cutoff |

绿色 dry-run、本地 marker、陈旧矩阵行或一次成功上传单独都不是发布授权。发布单位是同一来源 commit 与逐字节相同工件，依次经受 prepare、两次最终 live、不可变实装、别名实装和两类回滚演示。
