# 手工测试验证指南 — 协奏完整产品

> 中文对偶稿；主文档（英文）：[Manual Testing Guide](./manual-testing.md)。
>
> 本文测试仅工件交付的完整产品，需配合[使用说明与 FAQ](./user-guide_zh-CN.md)和[安装协奏完整产品](./install-concerto_zh-CN.md)使用。它是测试步骤，不宣称最终候选、新鲜 canonical L2、macOS 验收或 Phase 7 Release 已存在；Phase 7 在 T17 前保持未结项。

## 1. 确认被测产品

有效候选必须安装：

- `concerto` 加十个内部 child preset（合计 11 个），各自带名册路由和工具限制；
- 四个本项目插件：`omo-agents`、`omo-hooks`、`omo-commands`、`omo-team`；
- 14 个移植 hooks、6 个命令面（五个内建命令加 `/ulw-plan` skill gesture）、19 个 vendored skills；
- 自建 Team、经 DSH 自带 MCP client 挂载的 LSP、固定版本 ast-grep 供给、原生 Web 搜索/抓取、原生 edit 和图像检查；
- 已验证工件内的全部生产依赖（含冻结第三方内容与 vendor 链接）及正式 `acceptance/` 工具。

历史 1+1/静态 preset 仅是迁移或明确降级的 LKG 输入。绝不允许从 checkout 外接生产插件让工件验收变绿。

每个练习都同时记录请求动作与持久证据：真实 provider/model、父/子会话、工具 call/result、读回的文件字节、预期具名拒绝及清理结果。preset 名称、模型自述或单个 boot marker 都不是行为证明。

## 2. 前置条件、精确运行时与测试专用 env

按[安装指南](./install-concerto_zh-CN.md)核对依赖下限和预检：Node `>=24.0.0`、pnpm `>=9.0.0`（仅版本探针）、curl `>=7.66.0`、python3 `>=3.9.0`、PyYAML `>=6.0.0`，以及含 `mktemp`、`sed`、`cut` 的 POSIX 工具。

PATH 必须解析到**精确 dsh `0.2.2-rc.2`**：

```bash
npm install --global @deepseek-ai/dsh@0.2.2-rc.2 \
  --before=2026-11-12T17:10:58.765Z
dsh --version
```

cutoff 归属于当前 pin。将来改 pin 必须走刻意 bump/适配流程并同时替换版本与 cutoff；验收中不得换成 `latest` 或其他 rc/stable。

只有明确授权的 live 腿才能使用真实 provider 凭据/endpoint，秘密值不得进入输出或证据。平台证据必须匹配宣称：Linux 结果不证明 macOS；Windows/WSL 排除（D9/D33）。

### 测试专用控制不是生产推荐

| 变量 | 仅限的测试语义与边界 |
|---|---|
| `L2_SEAT_ROUTE_OVERRIDE` | L2 真模型测试中受控映射九个非保护席；`sisyphus` 与 `multimodal-looker` 仍受保护，必须保持 AC-5 与图像能力 |
| `OMO_TEST_SEAT_ROUTE_OVERRIDE=1` | D26 显式测试门，允许 `team_create` 成员 spawn 在测试中消费席位 env 对；不恰好为 `1` 时该面使用静态表。生产不得开启 |
| `OMO_TEST_MOCKROLE=1` | D27 mock-LLM 泳道标记总闸；缺席时生产 persona 字节保持不变 |
| `OMO_TEST_MOCKROLE_MAP` | 注册 role id（不是 preset id）到唯一 mock lane 的 JSON 映射；仅随总闸消费，并在注册前校验 |
| `OMO_ALLOW_UNTESTED_DSH=1` | 仅有上界的开发实验；不扩大支持声明，也绝不允许高于已测试上界的版本 |
| `OMO_T7_FAIL_AT`、`OMO_T7_FAIL_ROLLBACK` | 仅供安装器前向失败与不完整回滚故障矩阵 |

不要用 mock role、路由 override、故障注入或 untested-runtime override “修好”真实安装。生产默认值必须保持不变。

## 3. 只选一个来源绑定的候选

从冻结 commit 构建，或选择已 prepare 的工件；不得从 tracked dirty 树构建发布候选：

```bash
node scripts/build-release-artifact.mjs \
  --commit <full-candidate-sha> --out .omo/dist
node scripts/build-release-artifact.mjs \
  --verify .omo/dist/<artifact>.tar.gz.manifest.json
```

构建器需要 git 和同源具体化 pnpm store。它验证并打包随包闭包；安装器不会在此后联网补依赖。

记录完整候选 commit、工件 SHA-256、manifest SHA-256、真实资产名和 `dsh --version`。若 `.omo/dist` 有多个 tarball，必须用 `FRESH_ARTIFACT` 或 `--candidate-artifact` 明确指定一个；不得按时间或字母序猜候选。所有 verdict、截图、日志和 canonical marker 都绑定同一来源集合。

只指定一个候选还不足以喂给验收驱动：驱动会拉起冻结的安装驱动，而后者自己在 `.omo/dist` 里解析工件，目录有歧义就 **fail-closed 拒绝**（`AMBIGUOUS artifact: 2 tarballs`）。所以任何安装或验收跑之前，`.omo/dist` 里只保留**一个**候选——tarball 加它的 manifest 与 release sidecar——被取代的旧候选移到 `.omo/dist-archive/`。

## 4. L0/L1 自动门与内容锚

运行无付费模型调用的完整本地链：

```bash
scripts/ci-local.sh
```

八门实际内容为：

| 门 | 实际内容 | 必须检查的证据 |
|---|---|---|
| 1 | `pnpm typecheck` | 显式 exit 0，无隐藏 type error |
| 2 | `pnpm vitest run` | 当次测试/文件计数与零失败；计数从本次输出取得 |
| 3 | `pnpm test:e2e`（mock-LLM）及机器复核 | 当前合同为 47 PASS / 0 RED / 47 total / 0 skipped；verdict 与 `gate3-verify: PASS` 一致，red set 为空 |
| 4 | `node scripts/doctor-lite.mjs --json` | 机读检查全部通过，无未解决插件/组成面 |
| 5 | `scripts/verify-licenses.sh` | 许可证/署名清单零 violation |
| 6 | `node scripts/verify-concerto-static.mjs` | 当前 static census 通过；汇总不掩盖豁免或被删断言 |
| 7 | `node scripts/check-docs-consistency.mjs` | 12 项一致性全过，含当前 alias/wrapper、tested 上界、CI pin 和矩阵渲染新鲜度 |
| 8 | 解析到 pinned DSH 树后运行 `scripts/run-proofs.sh` | 全部已注册 session-free proofs 通过 |

使用内容/符号锚，不使用历史源码行号。整链成功锚是如下精确收尾内容：

```text
ci-local: DONE — all 8 gates green (same chain as .github/workflows/ci.yml)
```

其他可用锚包括 `scenarioCounts`、`gate3-verify: PASS`、`check-docs-consistency: 12/12 PASS`。保留 raw 输出和显式 exit code；脱离命令日志手抄 marker 不是证据。

文档变化时还要运行聚焦检查：

```bash
node scripts/check-docs-consistency.mjs
node scripts/render-compat-matrix.mjs --check
```

然后运行：

```bash
scripts/release-check.sh
```

`release-check` 另执行 DP-4 对**最新 tested 行**的新鲜度/marker 规则，不要求每个历史 tested 行都新鲜。在 T15 写入预定 `.omo/evidence/p7-l2/canonical.md` 前，live 行缺失/陈旧而失败是预期发布阻断，不得绕过。

`scripts/cold-start.sh` 与 `scripts/concerto-mode-probe.sh` 可作补充探针，但其 marker 不能替代工件隔离的 fresh/full 验收。

## 5. 用真实 e2e 场景名标注行为证据

经 package 入口运行完整 mock 套件：

```bash
pnpm test:e2e
```

仅开发诊断时，`DSH_E2E_ONLY` 接受逗号分隔的子集；聚焦运行不能替代门 3 的全量 verdict。

权威清单是 [tests/e2e/drive.mjs](../tests/e2e/drive.mjs) 中的 `SCENARIOS` 符号。手工证据应使用以下既有名称，不要自造近似场景 id：

| 行为 | 既有场景参照 |
|---|---|
| 基础回答与委派 | `hello`、`concerto-delegation-demo`、`roster-parade`、`atlas-nested-delegation` |
| 名册/工具负例与宿主全局边界 | `explore-write-denied`、`explore-nested-delegation-denied`、`plan-reviewer-write-denied`、`host-global-restriction` |
| Hook 投递/恢复 | `bash-read-guard-warned`、`todo-continuation-enforced`、`session-notification-log`、`background-notification-log`、`edit-error-recovery-reminder`、`json-error-recovery-reminder`、`json-error-recovery-pi-ai-lane`、`tool-output-truncated`、`directory-readme-injected`、`agent-usage-reminder-appended`、`webfetch-private-target-unprobed`、`prometheus-md-only-denied` |
| 命令、技能与关键词 | `ulw-execute-activated`、`ulw-execute-no-intent`、`ulw-execute-command-activates-atlas`、`ulw-plan-loads-prometheus-skill`、`hyperplan-team-mode-full-ring`、`stop-continuation-halts-todo`、`handoff-summary-driven`、`remove-ai-slops-driven`、`skills-catalog-visible`、`ultrawork-keyword-injected`、`keyword-negative-controls`、`hyperplan-keyword-injected`、`combo-keyword-injected`、`team-keyword-mode` |
| Team 生命周期 | `team-create-and-message`、`team-nested-create-denied`、`team-shutdown-handshake`、`team-task-claim`、`team-teardown-no-orphans`、`stop-continuation-team` |
| LSP / ast-grep / Web | `lsp-definition-double-roundtrip`、`lsp-missing-server-named-failure`、`ast-grep-sg-via-bash`、`ast-grep-sg-absent-named-failure`、`web-search-fetch-roundtrip`、`web-search-credential-missing`、`web-search-endpoint-unreachable` |

这些是回归参照，不证明对应最终 live 行为已通过。live 证据必须点名同一行为，并给出真实 provider/工具/UI 结果。

## 6. Fresh-install 矩阵——mock、仅工件

```bash
FRESH_ARTIFACT="$PWD/.omo/dist/<artifact>.tar.gz" \
FRESH_EVIDENCE_ROOT="$PWD/.omo/evidence/p7t14/fresh" \
  node scripts/fresh-install-drive.mjs
```

既看退出码，也审 verdict 与 raw 日志。矩阵必须证明：

- 在干净 HOME/DSH_HOME、仓库外仅从指名 tarball 安装；
- companion/manifest 绑定、逐文件 hash、冻结依赖内容、vendor 链接与四插件 exports；
- 11 preset 健康、四插件加载、十席调用、逐类真实请求工具 schema 正确，且无仓库补给的生产插件；
- 历史 1+1 迁移、完整产品升级、幂等重装、逆序失败恢复、任意 cwd、重启、逐字卸载与 LKG 恢复；
- 不支持的 bundle 组合在 profile 写盘前具名拒绝，受支持 base+web-app 组成验证通过；
- 无遗留测试进程，保留证据无秘密值。

T14 的 **237/237** 是有日期的开发基线；最终候选必须重跑，不能把旧数字继承成当前 PASS。

## 7. Full acceptance——dry-run、mock、reanalyze

```bash
node scripts/full-acceptance-drive.mjs --dry-run

node scripts/full-acceptance-drive.mjs \
  --mode mock \
  --candidate-artifact "$PWD/.omo/dist/<artifact>.tar.gz" \
  --expect-artifact-sha <64-hex-sha256> \
  --evidence-root "$PWD/.omo/evidence/p7t14/full-mock"

node scripts/full-acceptance-drive.mjs \
  --reanalyze --reanalyze-from "$PWD/.omo/evidence/p7t14/full-mock"
```

dry-run 只验证参数、registry 与运行时面接线；不安装产品、不执行 mock/live 场景，也不证明 Release 存在。mock 必须让所有注册验收 ID 有账，且无未解释 pending/red。reanalysis 只读归档来源，不能绑定另一工件或把新行为变绿。

此前 **60/79** mock 覆盖加 **19 个有归属占位**不等于最终全量验收。最终候选需要完整注册覆盖与来源绑定。

## 8. 从已安装工件做交互冒烟

按[使用说明的快速开始与日常示例](./user-guide_zh-CN.md)执行，不另造一套临时流程：

1. 用安装时相同 HOME/DSH_HOME/路由 env 启动预期 web profile。
2. 打开完整认证 URL并选择 `concerto`；检查 D32 过渡呈现的内部 `OMO <Seat>`，但不把可见当健康。
3. 各做一次直接回答、`explore` 只读委派、`atlas` 嵌套工作流、`multimodal-looker` 读图和 worker 实现。
4. 覆盖六命令面与代表性 skills，含停止/交接行为。
5. 执行真实 Team create→task→message→shutdown/delete→restart；检查收件日志和 message id，不只看发送返回值。
6. 运行 LSP 定义/诊断、真实 `sg` 结构查询、Web 搜索加公开抓取，以及原生 edit+读回。
7. 用 `acceptance/doctor-lite.mjs --cordis ... --json` 运行工件 doctor，再检查四插件/LSP boot 行和 11 preset 健康记录。

预期拒绝必须具名且无副作用。缺 provider/工具/语言服务器/`sg` 的错误必须可行动。不得通过挂载 checkout、使用 `fake-sg`、关闭 SSRF 防护或在生产打开测试专用 env 来“修好”工件失败。

## 9. 最终 live——仅在 T16 候选冻结后

T15 对同一候选 commit/工件/manifest/dsh 做**两次独立、连续** live：

```bash
node scripts/full-acceptance-drive.mjs \
  --mode live \
  --candidate-artifact "$PWD/.omo/dist/<artifact>.tar.gz" \
  --expect-artifact-sha <64-hex-sha256> \
  --evidence-root "$PWD/.omo/evidence/p7-l2/run1"
```

随后用独立 `run2` 证据根和新的进程/会话状态重复。每次须含文档化快速开始、每席真实调用、代表性 hooks/commands/skills、真实 Team 协作与恢复、LSP/sg/Web/edit、安全负例、浏览器 UI 与对应平台证据。

特别核对：

- AC-5 的 sisyphus/explore 不同路由对，以及受保护的 looker 视觉路由；
- looker 真正调用 `read_image`、回答图片可见内容，且工具面恰为 `read`/`read_image`；
- 原生缩放质量/可读性、真实请求投影、图片 blob 保留，以及真实 429/5xx 的有界同路由 retry 与无跨路由 fallback；
- 认证 Web 选择器内 `OMO <Seat>` + `concerto`（D32）的文案、排序、可辨识性与可用性；
- Team 停滞/quarantine 可诊断、MU-1 恢复及公开的双向宿主时钟风险；不得宣称 exactly-once 或 at-least-once；
- 遥测仅列待实测，不预写结果：保留无新增 SDK/上报调用的静态基线并复现普通活动零外联；分别以默认生产 collector 与用户 `DSH_TELEMETRY_OTLP_URL` 触发显式 `FEEDBACK_ONLY` feedback，记录实际去向、历史前缀/上下文正文与脱敏；观察已授权批次的定时 flush 与有界 shutdown 续传；再分别用 `DSH_TELEMETRY_MODE=DISABLED` 和非空 `DSH_TELEMETRY_DISABLED` 验证硬关闭后零上传。默认端点是 `https://dsh-otel-collector.deepseeksvc.com/v1/logs`；普通聊天不持续上传，但未自设 URL 时主动反馈可能把历史前缀与上下文发到该地址；
- 真实 `$HOME/.dsh` 前后 digest、日志/UI/截图秘密扫描与零残留测试进程。

只能由真实通过证据生成 `.omo/evidence/p7-l2/canonical.md`。两次运行后任何 tracked 产品/文档变化都返回 T16，重冻、重建并重新跑两次 live。Linux 成功不能关闭独立的 macOS 腿。

### live 腿内部的 face 约定

live 腿跑在**沙箱化**的 `HOME`/`DSH_HOME` 上。在会话自己的 bash face 里，`$HOME` 解析到的是那个进程 face，而不是你导出的产品 home，所以 live 脚本必须用**绝对路径**——`<沙箱home>/.omo/runtime/ast-grep/<platform>-<arch>/sg`，绝不写 `$HOME/.omo/...`。同样的规则适用于"不可用"结论：仅凭 `PATH` 查不到永远不能证明工具缺失，因为产品自带的二进制住在产品 runtime 目录，由 provision 钩子（`session/created`）解析，而不是由 `PATH` 解析。一条"工具不可用"的判断需要三个见证：runtime 目录清单、钩子日志里的 provision 标记、以及一次真实调用的失败输出。

## 10. 恢复演练、证据包与清理

两类恢复分开测试：

1. **渠道回退：**别名移动前不可变候选失败应保持 LKG；已移动别名失败则恢复 raw/Pages 到 LKG 并从真实入口重装。永不移动不可变 tag 或覆盖其资产。
2. **已升级安装恢复：**用精确 LKG 工件/manifest 重跑安装器或恢复已验证的匹配备份；核对 `releases/current`、四链接/exports、受管 profile 行、用户自有行与真实 boot。若所选 LKG 是历史 1+1，记录能力下降并确保只剩一个 owner。

保留干净 `rc=1` 恢复与不完整 `rc=2` 回滚的区别。保存失败日志和未恢复路径；不得仅凭指针变化宣称恢复。

每次最终运行保留：

- verdict JSON、canonical marker 和来源绑定；
- 候选 commit、工件/manifest hash、精确 dsh 与真实资产名；
- install/apply 输出、备份/undo 路径、boot 日志和 doctor JSON；
- 相关 session/transcript 摘录与真实工具结果；
- UI/平台证据、安全扫描、回滚结果和清理计数。

先复制到专用证据目录，再脱敏凭据、token、cookie、认证 URL、私有 endpoint、个人路径、专有代码和消息正文。`scripts/sanitize-e2e-verdict.mjs` 只生成一个结构样例，不是通用日志脱敏器。

对照 Phase 7 的 REL/UI/SEC 行与[发布流程](./release-process_zh-CN.md)逐项核验。历史 PASS、dry-run、marker-only 检查或单张截图均不能关闭 Phase 7。每次结束时只停止本次启动的进程，并以对应进程/会话证据记录 **0 个遗留测试进程**。
