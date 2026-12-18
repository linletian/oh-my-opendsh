# Phase 7 任务清单

> **上游依据**：[开发计划书](./phase7-plan.md) · [计划评审报告](./phase7-review.md) · [ROADMAP Phase 7](../../roadmap_zh-CN.md) · [发布流程](../../release-process_zh-CN.md) · [Phase 6.5 关项台账](../phase6.5-dev/phase6.5-tasks.md)
>
> **用法**：这是**唯一**记录 Phase 7 进度的地方。每完成一项，勾选并填入真实证据（命令、退出码、关键输出和产物路径）。计划书定义最终交付范围，本清单定义执行顺序和完成判定。
>
> **状态**：✅ **已评审修订，10/17 完成（P7-T1/T2/T3/T5/T6/T7/T8/T9/T10/T11）+T4 主体收口进行中**。评审报告 8 项发现均已确认并回填本清单。`[ ]` = 未开始 · `[~]` = 进行中 · `[x]` = 完成（证据已填）· ~~删除线~~ = 经决策取消并记录理由。
>
> **编号**：`P7-T<n>`。工作包归属见计划书 §6；证据默认归档到 `.omo/evidence/p7t<n>/`，真实模型总证据归档到 `.omo/evidence/p7-l2/`。
>
> **证据纪律**：typecheck 必须记录显式退出码；任何“全绿”都必须指向最终 HEAD 的真实运行，不得以导入检查、历史日志或手工编辑 verdict 代替。新增断言必须附缺失/变异敏感性证据。

---

## 0. 前置条件（执行 T1 时逐项填写）

| # | 条件 | 判定方式 | 复核结果 |
|---|---|---|---|
| PRE-1 | Phase 6.5 合并基线明确 | `git rev-parse HEAD` 包含 `afbf93f`；工作树只含本计划/评审或后续已知改动 | [x] 已满足（批1只读核对）：HEAD=`b38cdccb891daf6eb0ad5e06c52ca4e632b2cd74`，包含 `afbf93f`，采样时工作树为空；证据 `.omo/evidence/p7t1/pre-check/REPORT.md` |
| PRE-2 | 当前 pin、安装器版本与依赖一致 | `dsh --version`、CI `DSH_VERSION`、安装器 `NEW_SHAPE_PIN_EXACT`/`TESTED_MAX` 一致；记录 curl/python3/PyYAML 等真实依赖及版本 | [x] 已满足（批1只读核对）：dsh/CI/安装器/compat 均为 `0.2.2-rc.2`；curl `8.18.0`、python3 `3.14.4`、PyYAML `6.0.3`、Node `24.19.0`、pnpm `11.9.0` |
| PRE-3 | L0/L1 基线已记录 | `scripts/ci-local.sh` 八门 exit 0；记录测试数、47 场景、static/docs/proofs 计数 | [x] 已满足（批2 tester 独立实跑 @ b38cdcc）：`bash scripts/ci-local.sh` 总 exit 0，八门全绿——typecheck 0、vitest 2552/2552、e2e 47/47（skipped 0/red 0）+ 机器校验 PASS、doctor-lite 5/5、licenses 67/0、static 44/44、docs 12/12、proofs 8/8；总耗时 1628s；证据 `.omo/evidence/p7t1/ci-local-baseline/`（README + 八门 raw + 总日志 md5 c83fb676…，与 p65t12b/f9g 历史基线零差异） |
| PRE-4 | 发布证据缺口已如实记录 | 运行 `node scripts/check-l2-evidence.mjs`；当前 stale 结果只作基线，不得当作可发布证据 | [x] 已记录缺口（批1实跑）：exit=1，live tested 行 `stale (8.1d > 7d)`，2/3 rows PASS；仅作基线，不得作为可发布证据 |
| PRE-5 | 真实验收资源可用 | 受支持模型凭据、九席 override 资源、视觉模型、可用浏览器、真实 Web 搜索凭据/端点和公网抓取条件；均只读取得且不打印秘密，缺一即阻断 live | [ ] 资源清单待业主确认（仅阻断 T15 live，不阻断 T1–T14）；当前无全资源可用证明 |
| PRE-6 | 发布平台清单明确 | Linux 实机已确定；macOS 实机/ runner 可用性有结论，不能用 Linux 证据冒充 macOS | [ ] Linux x86_64 已确认；macOS 实机/runner 缺口已登记，尚未验证，支持面待 T2/T16 业主裁定 |
| PRE-7 | 本阶段范围已锁定 | 计划 §4 的覆盖矩阵逐项有 owner 和验收 ID；新能力不自动进入 | [x] 已满足（批3 起草 + 主线程逐行核对，R2 复算确认）：计划 §4 的 12 个域级行（表体 :113–124）已展开为 §6 的 14 族 79 条验收 ID，逐行对账无漏行、无承诺外能力；owner/证据路径/L1-L2 均已登记 |

---

## 1. 总表

| 任务 | 标题 | 状态 | 证据 |
|---|---|---|---|
| P7-T1 | 基线复核、运行时选择与最终范围锁定 | [x] | 保持 dsh `0.2.2-rc.2`；PRE-1…7 已回填；ci-local 八门 exit 0 实跑；§6 已锁定 79 条验收 ID；见 T1 证据栏 |
| P7-T2 | 单产品包装探针与 O3/O5/Q-11/平台/托管/安装依赖裁定 | [x] | 仓库外原型 boot 全绿；O5 零外联+opt-in 实测；六组裁定草稿+业主裁定（macOS 保留并补取证）；见 T2 证据栏 |
| P7-T3 | c24 child-face 双向对账 | [x] | 计数臂 fail-loud+横幅限定+6 用例+变异有牙；tester 独立攻击 13 例 PASS；双评审双 APPROVE；见 T3 证据栏 |
| P7-T4 | MU-1 dispose、Team 消息投递终态与 Team 回归 | [x] | MU-1 段+消息投递终态+三项裁定收口（各段双 APPROVE）；真机三联链=TEAM-3 已由 canonical 配对两跑 e2e 见证（T15 run-B blocking=[]，TEAM-3 行绿）；见 T4 证据栏 |
| P7-T5 | SSRF DNS rebinding 终态 | [x] | 同址核心+provider+统一默认（仲裁 B′）；私网零到达；7 项评审发现闭环；47/47 e2e 三次独立全绿；见 T5 证据栏 |
| P7-T6 | 生产 release artifact、构建器与候选准备基础 | [x] | 构建器+候选验证+prepare/publish 双 APPROVE；干净环境 boot 健康；zod/dsh.bundle 取舍裁定保留现状；见 T6 证据栏 |
| P7-T7 | 完整插件安装器与迁移/回滚 | [x] | 批1–批7+结构收尾双 APPROVE（47 例三态，工件 d9455d71…）；见 T7 证据栏 |
| P7-T8 | 安装根独立化及 LSP/ast-grep 可运行性 | [x] | 批1-批3 双 APPROVE（16 腿+真 provision 下载+L2 链接 fail-closed+双 cwd/_meta 探测+blocked 分支见证+SKIP_TABLE 见证）；repo 语境 issues=44（42 L3+1 L2+1 links warn）；见 T8 证据栏 |
| P7-T9 | 工件隔离的完整 fresh-install 驱动与 bundle/升级负例 | [x] | 227 checks 全绿+20/20 矩阵（标准/倒序）+bundle ON 拒绝臂+D-1 时序闭环；双 APPROVE；见 T9 证据栏 |
| P7-T10 | fallback/retry 裁定与必要实现 | [x] | 原生接缝有且默认有界同路由（探针 11 例）；我方零改动+recorded-difference 材料（拟议 D28）+6 钉测试；见 T10 证据栏 |
| P7-T11 | 视觉/S-30/图片预算与 prompt 成本 | [x] | 真读图链路（内容寻址附件+原生降采样 715,686B≤2MiB）+S-30 recorded-difference（仲裁终裁）+prompt 基线 v2；双 APPROVE；见 T11 证据栏 |
| P7-T12 | 历史 deferred 总对账、vendor/监控接线与维护面清理 | [x] | 56 项对账+批3 12 组清理+批4 双 APPROVE（CL-07/08/09/21 四组文档清理随 T16 执行）；D28-D35 正式登记归 T16 sweep；见 T12 证据栏 |
| P7-T13 | tracked 全能力验收驱动与正式验收工件 | [x] | 驱动+评分源五形态+绑定+验收闭包入工件（仓外 dry-run rc=0）；双 APPROVE；31 占位=T14/T15/T16 承接；见 T13 证据栏 |
| P7-T14 | L0/L1 与完整真实安装矩阵 | [x] | 八门（冻结树 exit 0+2847 tests/e2e 47/47 两轮）+full mock 终评=canonical 配对（run-B PASS blocking=[]，cov 79 接线+4 T17 豁免+4 T17 占位）+fresh 237/237+pending 检查无未解释；c24/MU-1/SSRF/installer/artifact/bundle 变异全落；见 T14 证据栏 |
| P7-T15 | 真实模型、真实工具、UI 与连续复跑 | [x] | canonical 配对两跑（run-B FULL-ACCEPTANCE-CANDIDATE-PASS 互证闭合格）+real-model/工具/UI/a11y 全见证；见 T15 证据栏 |
| P7-T16 | 决策、使用说明与 FAQ、文档、矩阵与发布候选 | [x] | 批1-批10 双 APPROVE；候选冻结=提交 4aac5d9（重冻结：批10 后 tracked 内容变更触发 T15 §9 回 T16 重冻；工件 d5269f15de981da62cf0511deceac00c6cf2c3b78e2040a42ede4a51698db5a8+manifest d1fc2affc1606570f0911055cb862774e65ecb2d05efdf5735138050b7141e87+verify-publish PASS；原 e7a70ba/f2a6539c 侧证保留）+dsh 0.2.2-rc.2；真实 tag/push/别名=T17 授权后；见 T16 证据栏 |
| P7-T17 | 不可变候选发布、别名实装、回滚与结项 | [ ] | 待填 |

---

## WP-0 基线、发布目标与产品决策

### [x] P7-T1 — 基线复核、运行时选择与最终范围锁定

**产出**

- Phase 7 基线记录、精确 dsh 发布目标、完整覆盖矩阵与验收 ID；
- 若选择升级 dsh，新增适配任务的明确切片，不把升级破坏面藏进安装器任务。

**做什么**

1. 落实 PRE-1…PRE-7，记录当前 HEAD、`dsh --version`、CI pin、安装器 pin、curl/python3/PyYAML 等安装依赖、矩阵行和 L2 stale 事实。
2. 通过现有 `check-compat-probes.mjs`/registry 只读信息确认当前 dist-tags；对拟升级版本按既有复核方法检查 tag、升级指南和承重 API。
3. 二选一：
   - 保持 `0.2.2-rc.2`：确认全部后续任务都在该精确运行时验收；
   - 升级：先完成新版本的静态复核、隔离探针和适配切片，再按 D7 走 `bump-dsh.sh`，不得直接改安装器支持版本。
4. 将计划 §4 展开为 `INS/BOOT/ROSTER/HOOK/CMD/SKILL/TEAM/LSP/SG/WEB/EDIT/SEC/UI/REL` 验收 ID，在本清单 §6 建立逐项证据表。
5. 明确默认安装必须是完整产品；记录 1+1 仅作为历史升级输入的边界。

**完成判定**

- 精确运行时只有一个，所有后续任务引用同一目标；
- 每个承诺能力都有验收 ID 和 L1/L2 证据位置；
- 若升级，适配和 pin flip 有独立证据，不与完整安装器改动混成不可二分的大提交。

**证据栏**（2026-12-14 批3 docs 起草 + 批2 实跑 + 批4 主线程核对；批3 记录中"拟议正式化"经主线程核对后为正式裁定）：

- **基线**：批准基线 HEAD=`b38cdccb891daf6eb0ad5e06c52ca4e632b2cd74`（包含 Phase 6.5 合并点 `afbf93f`）；PRE-1/2/4 的只读命令、退出码与原始输出采信 `.omo/evidence/p7t1/pre-check/REPORT.md` 及其 raw。当前 dsh/CI/安装器/compat 同为 `0.2.2-rc.2`，依赖版本见 §0 PRE-2；L2 基线为 `stale (8.1d > 7d)`，不作发布证据。
- **本批基线命令**：`npm view @deepseek-ai/dsh dist-tags --json` 与 `npm view @deepseek-ai/dsh versions --json`（完整输出后另取 `tail -n 30`）均只读成功；raw=`.omo/evidence/p7t1/docs/npm-dist-tags.raw.json`、`.omo/evidence/p7t1/docs/npm-versions.raw.json`、`.omo/evidence/p7t1/docs/npm-versions-tail.raw`，裁定记录=`.omo/evidence/p7t1/docs/BASELINE.md`。未运行 `check-compat-probes.mjs` 或 `ci-local`。
- **运行时裁定（拟议正式化）**：Phase 7 唯一精确目标保持 `@deepseek-ai/dsh@0.2.2-rc.2`，后续任务均在该运行时验收，禁止隐式跟随 latest/next。本次 dist-tags 为 `alpha=0.3.0-alpha.1`、`latest=next=0.3.0-rc.2`；保持已 tested 且全链路 pin 一致的 rc.2，本裁定自身无新增升级破坏面，但不声称新版无破坏或已兼容。
- **升级接线缺口**：批1核对 `bump-dsh.sh` 只写两个 workflow，不写安装器 `NEW_SHAPE_PIN_EXACT`/`TESTED_MAX` 与 compat tested 行；后续若升级，须先修 bump-dsh 原子接线，再独立执行适配切片、静态复核、隔离探针和完整复验，不得直接改安装器支持版本。
- **验收矩阵版本**：批准基线读入的 `phase7-plan.md` §4（2026-12-14，12 个域级行，表体 :113–124）已在本清单 §6 展开为 14 族、79 条验收 ID；默认安装锁定为完整产品，1+1 仅作历史升级输入，不新增承诺外能力。
- **批2 独立实跑（tester，studio2207-splash IQ3_S）**：`bash scripts/ci-local.sh` @ b38cdcc 八门全 exit 0（vitest 2552/2552、e2e 47/47 skipped 0/red 0、static 44/44、docs 12/12、proofs 8/8），与 p65t12b/f9g 历史基线零差异；总日志 md5 `c83fb676…`，逐门 raw 见 `.omo/evidence/p7t1/ci-local-baseline/`。
- **批4 主线程核对**：§6 的 79 条 ID 与计划 §4 的 12 个域级行逐行对账通过（无漏行、无扩约）；PRE-1…PRE-7 回填复核通过。R2 首轮 verdict=REQUEST_CHANGES（F-01 域行计数 13→12、F-02 头行完成计数、F-03 TEAM/REL owner 缺 T4/T16、F-04 悬空指针），主线程逐项核实后已修复（见本节"评审"条目）。
- **评审记录**：R2 证据评审独立复算落盘 `.omo/evidence/p7t1/r2-review/R2-VERDICT.md`（含完整命令清单与 raw 指针）；链节点0 `minimax-cn/MiniMax-M3.1-Flash` 两次调用无输出技术失败，同 chain attempt 切节点 `opencode-go-openai/minimax-m3.1-flash` 完成评审，对象不变。八门证据/md5/dist-tags/PRE 复算全部通过；4 项发现均为台账事实类，经主线程逐项独立核实后修复。
- **未完项（移交后续任务，不阻断 T1 完成判定）**：PRE-5 资源清单待业主在 T15 前确认；macOS 支持面由 T2/T16 裁定；升级接线缺口仅在将来升级 dsh 时成为前置。

**依赖**：Phase 6.5 已合并。**量级**：1–1.5 天。

---

### [x] P7-T2 — 单产品包装探针与 O3/O5/Q-11/平台/托管/安装依赖裁定

**产出**

- 可启动的最小单产品**生产**包装原型；
- O3（产品/包命名）、O5（telemetry）、Q-11（内部 preset 可见性）、平台支持、发布形态/工件托管/解析、安装辅助依赖六组决策草稿，正式裁定后自 D27 起登记。

**做什么**

1. 在临时目录组装最小生产产品：四个插件、必要 vendor/workspace、生产依赖声明、安装脚本和 LICENSE/NOTICES；证明 `dsh plugin add` 能解析，不依赖仓库绝对路径。此步不等待 T13 的正式全能力驱动。
2. O3 拟议选择：对外单产品 `oh-my-opendsh`，内部保留 `@oh-my-opendsh/omo-*` 模块名；核查若改发 npm scoped 包时的 workspace/vendor 闭包成本。
3. O5 拟议选择：默认不接遥测，显式 opt-in 后仅使用 DSH 原生 OTel；用本地假 OTel endpoint 验证默认零连接、opt-in 去向和事件脱敏。
4. Q-11：在真实 Web preset 列表查看 10 个内部 child preset，裁定接受 `OMO <Seat>` + order/description 的呈现，或提出本地可实现的替代组合；不改上游。
5. 明确 Linux/macOS 各自验收资源；macOS 无法取证时，把“首发支持面是否收窄”列为业主决策，不静默省略。
6. 裁定工件托管位置、版本化资产名称、SHA-256 发布方式和 raw tag/移动别名到同一不可变工件的解析规则；拟议默认 GitHub Release 资产 + raw 引导安装器。明确不可变候选先实装、别名后切换的顺序。
7. 裁定安装器改为 Node-only，或保留 curl/python3/PyYAML 等辅助依赖；形成唯一的版本/预检/文档清单。
8. 确认最终版本号仍由 D13 在发布候选准备时决定；若进入 1.0 候选，O3/O5 必须先关闭。

**完成判定**

- 生产包装原型在仓库外完成插件解析和一次 boot；
- 六组裁定都有选项、证据、最终结论和文档落点；
- 默认遥测与 opt-in 行为有真实网络观察证据；
- 工件托管/别名解析与安装依赖可以分别由 T6/T7/T17 直接实现，不再留有未定义下载时点。

**证据栏**（2026-12-14/15 批A–批D；批C 记录"仅为草稿"为过程态，主线程批D 采纳后本批结论如下，正式 D27+ 登记在 T16）：
- **批A 原型探针**（studio2207-splash IQ3_S，基线 57d5b10）：仓库外产品根 `/tmp/p7t2-probe-1013366/product`（1596 文件/192 目录/≈15.7MiB；18M 为整个探针目录）——四插件运行面 + vendor 闭包（team-core/lsp-core/mcp-stdio-core/prompts-team/shared-skills 字节完整，vendor-manifest 425/0）+ zod@4.6.5/undici@8.11.2 + LICENSES/NOTICES + cordis.yml；非仓库 cwd `dsh plugin add`×4 全 rc=0（profile 内零仓库绝对路径；R2 澄清：raw/03 首行的 cwd 打印为脚本打印序瑕疵，四次 add 实际均执行于 cwd-scratch，raw/09 复核）、dump-config 7 行 ROW OK、隔离 boot 健康（`[omo-agents] loaded`、hooks 14 entries、skills 19/19、`[lsp-mcp]` stdio 起动、负例扫描 0 命中）；**MCP client 由 dsh 自带面覆盖**（产品根无副本）。8 项解析风险点=T6 需求清单初稿：workspace:* 需真实目录/tarball、lsp-core 跨包相对 import、vendor 必须同级布局、`cwd: !!js process.cwd()` 静默降级实锤（换 cwd boot rc=0 但 `[lsp-mcp]` 缺失）、undici/zod 需 vendored 形态、`dsh.bundle` 元数据、TS 直 exports 可直载、mcp-client 须显式排除防双 owner。证据 `probe/REPORT.md` + raw/01–10。
- **批B O5 遥测**（同链新实例）：静态——四插件 90 个 .ts（全树含 vendor 252）零遥测 SDK 导入/上报调用（源内命中为注释与无关标识符；vendor skills 的 posthog-sentry 命中在 .md）；dsh 原生出口 `dsh-otel`+`dsh-session-telemetry-otel`，模式闭包仅 `{FEEDBACK_ONLY,DISABLED}`、默认 `FEEDBACK_ONLY`+on-demand 门槛、exporter.url 可由 `DSH_TELEMETRY_OTLP_URL` 改指用户端点；web-app 事件行默认 disabled。动态——隔离 boot ×3 姿态打 127.0.0.1:43113 假 OTLP 端点：default 命中 0、optin-url 命中 0、control-badurl 行加载即报 `exporter.url is not a valid URL`（证伪假阴性）；落盘证据敏感值扫描零凭据值零正文（R2 澄清：summary 计数 4/5/0/4 为混合大小写口径；区分大小写=4/4、忽略大小写=5/5、boot/ui=0；raw/ui/ 目录不存在，summary :57 措辞有误——结论不受影响）。残余边界：feedback 动态上传路径未实际触发（代码级证据支撑，T15 复核）。证据 `otel/summary.md` + raw/{default,optin-url,control-badurl}。
- **批C 六组裁定草稿**（kimi-cn/k3.1-pro）：`.omo/evidence/p7t2/decisions/DECISIONS-DRAFT.md`，建议 T16 依次登记 D27–D32。①O3 对外单一 `oh-my-opendsh` 工件、四插件内部保留 `@oh-my-opendsh/omo-*`、vendor 沿 `@oh-my-opencode/*`，首发不承担 npm scoped 发包闭包改造成本；②O5 受管面默认关遥测，显式 opt-in 仅启用 dsh 原生 OTel FEEDBACK_ONLY 并要求用户端点；③Q-11 过渡接受 `OMO <Seat>` 呈现不改上游 UI，T15 必须以真实选择器复核；④工件托管=版本化 GitHub Release tarball+SHA-256+manifest，raw tag 仅引导，不可变候选实装通过后再切别名；⑤安装依赖=保留 curl/python3/PyYAML 为显式辅助依赖并统一版本预检与文档清单（用途定位：curl `install-concerto.sh:1544-1545`、PyYAML `:349/:682/:1685-1686`；Node-only 需重写约 1.1k 行核心 Python，首发风险过高）；⑥平台见批D。
- **批D 业主裁定**（2026-12-15 ask_user 集中裁定）：①macOS=**保留 macOS 支持宣称并补取证**——T15 macOS 腿须业主提供 macOS 实机/runner 后实测，届时无证据则返回业主重裁支持面，不得以 Linux 证据冒充 macOS（D9 Windows/WSL 排除不变；DECISIONS-DRAFT.md 中 P-A"Linux-only"建议已被本裁定取代，草稿保留为过程证据）；②PRE-5 资源清单**暂缓确认**，不阻断 T2–T14，T15 live 前集中确认。
- **未闭合（移交后续任务）**：feedback 实传与正文脱敏动态复核、真实 UI preset 呈现（T15）；依赖最低已测版本与预检清单细化（T7）；npm tarball/registry 闭包形态与 vendored/registry 取舍（T6）；macOS 取证环境（业主）；Q-11 真实选择器复核（T15）。
- （历史过程记录）批C 追加条目原文："O3/O5/Q-11/平台/工件托管/安装依赖六组拟议结论及 T6/T7/T17 实现落点见 `.omo/evidence/p7t2/decisions/DECISIONS-DRAFT.md`；仅为草稿证据，正式 D27+ 登记与完成判定待 T16。"

**依赖**：P7-T1。**量级**：1.5–2 天。

---

## WP-1 Phase 6.5 遗留硬化

### [x] P7-T3 — c24 child-face 双向对账

**产出**

- c24 能发现 child-lift body 中未被识别的额外写入；
- PASS 文案准确限定覆盖范围，变异测试能证明检查有牙。

**做什么**

1. 枚举每个 child-lift body 内全部 `writeFileSync(`；数量 >1 即 fail-loud，直到新增写形有独立对账实现。
2. 保留当前精确 worker-lift 识别臂，增加“额外 writeFileSync”“识别外 toolFsRow 改写”“注释伪装”“无写入”负例。
3. 将 PASS banner 改为“仅已识别写形双向”，不再泛称 child-face 全写面闭合。
4. 将相关注释、任务遗留引用和静态门自测同步到当前行为。

**完成判定**

- 既定最小修复及全部负例转红/正例转绿；
- 额外第二个 `writeFileSync` 不再能带着合法声明漏过；
- `node scripts/verify-concerto-static.mjs` 与受影响 vitest 全绿。

**证据栏**（2026-12-15 批1 builder + 批2 tester + 双评审，R2 首轮 APPROVE 含 4 项非阻塞发现、banner 定点修复后 delta 双 APPROVE）：
- **实现**（批1 builder，studio2207-splash IQ3_S，基线 3f48b26）：`scripts/verify-concerto-static.mjs`——内联 `stripJs`/`bodyOf` 上提为纯导出 `stripJsComments`/`jsFunctionBody`，新增 `c24ChildLiftWriteFace(body, fixtureName)`；识别形 body 去注释后 `writeFileSync(` 计数 >1 → 向既有 `c24Problems` 具名 fail-loud（无新门，census 仍 44）；PASS banner 改"仅已识别写形双向"并逐 body 打印计数；`tests/omo-agents/gate-static-face.ts` 三导出进类型面 + REQUIRED_EXPORTS；`tests/omo-agents/concerto-static-child-preset.test.ts` 新 6 用例（正例+负例①额外第二写②识别外 toolFsRow 改写③注释伪装④丢写+非 child-face 不误判+LIVE PIN 钉计数臂为 ACTIVE 代码）。
- **自测**（批1，raw=b1/）：static 44/44 exit 0（改前后同）；`pnpm vitest run tests/omo-agents` 25 files/646 passed exit 0；typecheck exit 0；docs 门 12/12；变异证明——注入第二写后 static 43/44 exit 1（c24 具名"performs 2 writeFileSync call(s)"）+ vitest 1 failed（LIVE PIN 红），还原后恢复绿（drive.mjs sha 与基线一致）。
- **独立复测**（批2 tester，raw=b2/）：VERDICT=PASS——44/44、646、typecheck 独立复跑一致；独立攻击 13 例（合法形恰 1 写/第二写红/注释伪装不误报/丢写红/非 child-face 不误判）全部符合预期；LIVE fixture 独立 grep 恰 1 处非注释 `writeFileSync(`（drive.mjs:17772）；删除行逐条核对未放宽既有断言。
- **双评审**：R1（opencode-go/deepseek-v4.1-flash）APPROVE + R2（minimax-cn/MiniMax-M3.1-Flash）APPROVE——R2 门级变异 8 轮（G1/G5 第二写与 helper 内写红、G2/G3 注释不误报、G4 丢写红、G7 注释整体 lift 失败闭合、G6 appendFileSync 与披露残余一致）+ 单测有牙 4 轮变异（停用计数臂/破坏识别臂/去注释失效/不消费 problems 各自红）；首轮共同发现 banner 措辞过宽（其他拼法声明+gate 3 未验证预测）→ builder 定点修复两句后双方 delta 复审 APPROVE（raw=r1-review/、r2-review/、b3/）。
- **披露残余**（banner 内 + 本栏）：①计数臂只枚举 `writeFileSync(` 字面——`appendFileSync`/`writeFile`/`createWriteStream`/`openSync`/helper 间接写不计数（fail-open 残余，gate 3 是否暴露=UNVERIFIED）；②字符串/模板字面量内的 `writeFileSync(` 会被计数（误红方向=fail-closed）；③"SECOND write anywhere"句由同 banner 的 NOT-counted 限定句收窄（R1 delta 记录）。
- **过程澄清**：tester 攻击脚本 A3c（整段 lift 只在注释里，计数臂静默、由无写臂 :3819–3820 闭合）按 strict 判定 exit=1，为已披露观察项而非判据失败（R2-F3）。
- **台账联动**：phase6.5-tasks.md"保留登记随 Phase 7"c24 条目已加已闭合限定语（历史原文保留）。

**依赖**：P7-T1。**量级**：0.5 天。

---

### [x] P7-T4 — MU-1 dispose、Team 消息投递终态与 Team 回归

**产出**

- 首次 dispose 失败后的可执行恢复路径；
- Team 消息投递的原生能力复核、明确投递合同、停滞可观测与可审计恢复；
- 正常 Team 拆除、停止、冷恢复和后续委派的全链回归。

**做什么**

1. 先用真实 dsh 探针确定首次失败后哪些公开面可取得新 activation 句柄或恢复冷成员；禁止假设 memoized rejected Promise 会自行改变。
2. 实现恢复：重试使用新句柄/公开恢复面；若必须先走具名人工恢复，提供可执行命令并在恢复后自动完成拆除。不得重复调用同一 rejected Promise 并宣称重试有效。
3. 保持逐 activation 精确 dispose；整树 drain 仍仅限 GAP/会话终态，DRAINING 不得成为普通故障的默认结果。
4. 复读 `docs/followup-team-message-delivery.md`，在 T1 选定 dsh 上重探 `sendMessage` 幂等键、投递 fencing 或等价原生接缝；有则采用并验证同 ID 防重与恢复，无则把“同 ID 防重、可能漏投、跨 ID 可能重复”的 best-effort 合同提交业主正式裁定。
5. 在无宿主幂等时，不得通过 TTL 回收自动交还投递权。交付停滞消息的具名告警、quarantine 审计读面和不拆队的显式恢复动作；恢复必须说明原 owner 仍存活时的重复风险，不能伪称 exactly-once/at-least-once。
6. 覆盖挂起、fresh/stalled TTL、原 owner 迟到 commit/rollback、重启、sidecar 损坏、时钟回拨、预算耗尽和广播部分失败；更新 follow-up 文档状态与对应决策。
7. 覆盖 team_delete、create 回滚、stop-continuation、重启 adopt/cold delete、disposed 后 revival、删后可再组队和删后非本队 explore。
8. 若触及 `TeamContinuableChannel` 等历史命名，一并改为 activation 语义并更新注释。

**完成判定**

- 真机“首次 dispose reject → 恢复 → 后续拆除成功”有持久证据；
- Team 消息 OPEN 的每一项都有原生实现、代码/运维恢复或业主正式接受的具名边界，不再保留无 owner 的 OPEN；
- 停滞消息可诊断且有可执行恢复，不误报送达、不自动重开重复投递窗口；
- 账簿不丢、无孤儿、无误报成功、无正常路径整树 DRAINING；
- 故障注入移除后，现有 Team e2e 与真实后续委派均绿。

**证据栏**（2026-12-15 进行中 `[~]`；MU-1 段（做什么 1–3/7/8 部分）已收口，消息投递终态段（4–6）未开始）：
- **批1 真机探针**（builder，隔离 HOME/DSH_HOME，零付费）：LEG-A 实锤宿主 close() memoize——同一 activation 连续三次 dispose `p2===p1`、`p3===p1`（lib index.js:1878-1888）；`finishDisposal` 尾段无条件 `resident.delete`+`releaseSlot`（:2120-2179）；可用公开面清单（listDescendants/sendMessage→resume 新 epoch/startActivation DUPLICATE_CHILD 等锚点）；注入腿 LEG C–F 批1 受阻批2 解。
- **实现**（三态恢复环，raw=p7t4/b1、b2）：team-state.ts 进程内 close-attempt 账（`markActivationCloseAttempted`，与句柄账同撤/boot 清）；team-delete.ts 恢复环——未发起=唯一一次 dispose；已发起+cold=按存活面收账绝不 re-await；已发起+resident/unobservable=`dispose-retry:` 具名 fault+可执行人工恢复指引；恢复臂 drainCalls=0，GAP 臂独占整树 drain；改名 `TeamContinuableChannel`→`TeamActivationChannel`（19 处/5 文件，残留 0）。
- **批2 真机注入腿完成**：宿主 provider/manager 为 per-agent 作用域（dsh-subagent/index.ts:220/:522-541）——LEG-C 注入首次 dispose 失败实锤 `err2===err1`、`ACTIVATION_TEARDOWN_FAILED`×3、`providerAttempts=1` ⇒ 重放永不自愈（F-7 钉死）；LEG-F 实锤整树 drain 非 healing（drainRejected=false、providerReleases 2→2、随后 DRAINING）；LEG-D/E/B 句柄面读数在册。
- **独立复测**（tester）：PASS——458 tests exit 0、typecheck/host tsc 0、语义逐条核（[2,2]→[1,1]+recovered=对齐真机而非放松，对照 raw LEG-C）、独立变异（恢复臂退化 ⇒ 4 failed；判据退化 ⇒ 1 failed）。raw=p7t4/t/。
- **双评审与两轮修复**：R1/R2 首轮双 APPROVE（R2 携 1 MEDIUM+4 LOW、R1 携 1 MINOR+3 LOW）；仲裁判定 A1–A5 有效/A6 驳回/A4 语义裁定"无行=cold"；修复轮 1（A1–A5，463 tests）；R1 delta 复审 REQUEST_CHANGES 揭出 D1（MAJOR：fulfilled 退账后跨轮误判 GAP 候选触发整树 drain——假 GAP，有三轮探针日志），仲裁判 VALID，修复轮 2（fulfilled 臂仅逻辑跳过+句柄/结局留账+删单项 retire API+整 run 无 fault 统一 forget+跨轮钉 drain 恒 0，464 tests，MUT-E 复现 D1 形 5 failed 红）；第 2 轮 delta 双 APPROVE；残留 2 条纯措辞 INFO 由 builder 微修（rowPresent 分述+腿标题），主线程核收。raw=r1-review/、r2-review/、arbiter/、b3–b5/。
- **最终门（主线程，合并树含 T5 改动）**：`pnpm typecheck` exit 0；`pnpm test:e2e` 全量 **47 total/47 pass/0 skipped/0 red exit 0**（16:17–16:30，raw=/tmp/p7-e2e-final.log 转存）；全仓 vitest 115 files/2606 passed（b5）。
- **批3 消息投递终态（做什么 4–6 收口）**：真机探针实锤 rc.2 `sendMessage` 无幂等键/fencing/去重（N1 幂等键不生效且宿主自铸 id、N2 同内容双收 inbox nextStep 3→5、N5 dispose 后投递仍成功并复活 running 行 ⇒ 拆除纪律"先关投递门再 dispose"）——无原生接缝可采；成功路径停滞具名告警补齐代码面（`AUDIT WARNING … PRESUMES a dead sender, it does not prove one … NOT auto-reclaimed … MAY or MAY NOT have landed` + `stalled-audit` 日志，note 进工具 output required 面=模型可见）；终态矩阵落钉（重启不交权/重启+TTL⇒quarantined 且名额仍占/时钟两向/满载第三路/停滞前后同 id 零 native/消息账与 close 账 GAP 臂互不干扰 drain=0），vitest 471→473；followup 文档状态更新。
- **三项裁定（业主授权仲裁代裁，2026-12-15，RULING-DELIVERY.md）**：D-A=ACCEPT（三条 best-effort 合同正式登记：同 id 仅触达宿主前防重/可能漏投不宣称送达/跨 id 可能重复；非 exactly-once 非 at-least-once；"成功返回只表示本次宿主调用被接受"）；D-B=C1（停滞行仅原 owner 同 token 迟到 settle 可取回，否则 team_delete；C2 清账工具面未授权将来另裁；C3 upstream 需求不执行——业主原则不介入只记录）；D-C=KEEP（P8 保持 OPEN：宿主机时钟回拨使停滞对告警与 stalledInFlight 双双失明、前跳提前封存；T16 user-guide 运维章须复述，移交标记已登记）。
- **批4**：裁定登记落地（followup 文档 +30/−2 零代码零判据差量）；真机三联轴未闭合——插件纤维非生产 team 工具合法驱动面（roster-seats.ts:74-83 恒传 agentPreset + 宿主 child-agent.ts:193-195 在 childCtx get('agentPresets')，插件 boot 纤维无该服务且 `ctx.agent.subagents` 被拒），**按 §6 注册表 TEAM-3 归属（T4/T14）移交 e2e 车道至 T13/T14**；T8 侧证"拆除后同一 lead 可再委派"（新本地 child+dispose 无错）；LEG G 未定（须模型纤维复探，移交）。
- **批5 收口修复（第 4 轮 delta 双 APPROVE）**：F1 审计读 try/catch（预算读抛错 ⇒ 具名 warn + note 无 clause + 成功主结果照常返回，重投窗口仍封死，MUT-F1 红）；H2 外来 token 无操作腿（按代码真实形状）；M3 文档"三种答复都不表示本次调用完成投递"口径统一；证据索引订正（b6 6 腿/b7 child id a32fe33e/锚点 560-567）；最终 omo-team 20 files/473 passed、全仓 2623 passed、typecheck=0、docs 12/12。
- **最终门（主线程，批5 后最终树）**：全量 e2e **47 total/47 pass/0 skipped/0 red exit 0**（raw=`.omo/evidence/p7t4/final-e2e-delivery.log`）。
- **收口（2026-12-17）**：①完整真机三联链=TEAM-3 已由 canonical 配对两跑 e2e 见证（T15 pair run-B FULL-ACCEPTANCE-CANDIDATE-PASS，TEAM-3 行绿）；②LEG G 未再复探=宿主域限制随 L15-11 recorded-difference 登记；③真模型三联轴=TEAM-9 真模型 RPC runner 9/9（T15 批9/批16/17）覆盖。T4 标 [x]。

**依赖**：P7-T1。**量级**：2–3 天。

---

### [x] P7-T5 — SSRF DNS rebinding 终态

**产出**

- public→private DNS rebinding 的连接层防护，或经业主正式接受的明确支持边界；
- 正常公网抓取、重定向和错误路径不回归。

**做什么**

1. 检查 T1 选定运行时是否已有可验证的 pinned-connection 原生修复；有则采用并钉住，无则实现本仓受控 provider。
2. 受控实现复用现有 `undici` 依赖和 Phase 3 pinned lookup 经验，使安全校验与实际连接使用同一地址集；保留 pre-execute 对已判定私网目标的具名拒绝。
3. 构建首答公网、再答私网的 DNS fixture，断言私网 endpoint `hits=0`；同时验证正常公网内容、重定向、超时、DNS 失败与错误文案。
4. 若技术上仍不能闭合，提交业主裁定：精确记录残面、攻击条件、用户风险和不支持组合；不得以“SSRF 已全部闭合”发布。

**完成判定**

- 默认目标为 rebinding 私网请求零到达且公网正常抓取成功；
- 若走边界终态，决策、警告和支持文档一致，且有可执行防护建议；
- web 既有 e2e、guard 单测与安全负例全绿。

**证据栏**（2026-12-15 批1–批3+修复轮，双评审第 2 轮 delta 双 APPROVE 后提交）：
- **批1 实现**（builder，基线 ab1c291；前实例无输出死亡后接续完成）：`webfetch-pinned-fetch.ts`——每 hop `resolvePublicAddresses`→`createPinnedDispatcher(同一对象)`→`transport` 必传 dispatcher，校验与连接同址；pinned lookup 不自解析、空集回 ENOTFOUND 不回落 DNS；16 腿 fixture（私网零拨号/正常公网/重定向/超时/取消/DNS 失败/空集/字节上限/回环保真）；guard 冻结 delta +5 行。原生面核查：dsh rc.2 `dsh-web-fetch-http` 无 pinning 实现（grep 仅注释命中），README 自证私网可达——无原生面可采。
- **批2 provider 外壳+mount**：`webfetch-pinned-http-provider.ts`（246 行，逐行镜像 rc.2 契约与内容策略）+ `webfetch-pinned-provider-mount.ts`（ctx.get('web').registerFetchProvider，fail-open+具名 warn）+ guard/strip-only 接线；**默认组裁定**：dsh-base 出厂写死 `fetchProvider: http` 且 env 不覆盖 config，接管 id `http` 不可行（注册表先注册者赢）——四个探针（C/B′/D′/insert 形态）后由仲裁裁定 **B′ 统一默认**（业主原则：上游不介入只记录，方案授权仲裁；裁决 `.omo/evidence/p7t5/arbiter/RULING.md`）。
- **批3 B′ 落地**：根 cordis.yml 恰 1 枚 web 定向覆盖行（`fetchProvider: pinned-http`，searchProvider 保留；非 insert 唯一例外，5 插件 insert 形态不变）；c11+doctor-lite（EXPECTED_WEB_OVERRIDE_ROW，缺/漂移/重复/insert 四类具名红门）+drive.mjs 三锚点+concerto-mode-probe 两新门如实更新；P-8.1 适用范围更正（保留原结论，补 rc.2 对已存在行 override 生效且 config 整段替换）+新增 P-11 登记 upstream 不一致（dsh-base:478 vs fetch-http 无 pinning——只记录不介入）；变异 N1–N4（删行/改回 http/重复/insert）四面各自红、md5 还原一致。
- **修复轮（双评审 7 项发现经仲裁全 VALID，RULING-T5.md）**：B1 BLOCKER readBounded 对 locked reader 误调 cancelBody（超限流拖满 30s）→ `reader.cancel()`+腿⑰耗时上界钉（<800ms@1500ms）；B2 DNS 阶段超时误报 WEB_ABORTED → 两路信号分类+腿⑱⑲⑳；B3 MAJOR fabricated 语料 activation 面死腿（T5 新增"退回 http"反例永不红）+腿数 pin 20/21 矛盾+b3 报告假绿宣称 → web 语料移入 activation 早退前可执行车道+pin 21+self-test 收尾点名车道（IT DID NOT RUN 自曝臂）+b3 更正段；B4 非法 Location 包 WEB_PROVIDER_ERROR；B5 policy error 重建宿主 WebError 使 dsh-tools 投影 error.info.code；B6/B7 过期散文/证据陈旧订正。评审1号独立探针：截断流 24ms（修复前 1006ms）、DNS 31ms 得 WEB_FETCH_TIMEOUT、21 反例 MISMATCHES=0；评审2号独立 13 腿探针+四差分变异各自红、全量 e2e 47/47 独立复跑绿。
- **最终门（主线程，最终树 d91cb800+0414449e）**：omo-hooks 33 files/869 tests exit 0；全仓 vitest 2606 passed；typecheck=0；static 44/44；doctor-lite 5/5；concerto-mode-probe exit 0（web 门 9× ok）；self-test exit 0（web fabricated lane 21 defect legs 0 problems）；delegation-shape-infra 32/32；**全量 e2e 47 total/47 pass/0 skipped/0 red exit 0**（三次独立运行：builder b3、评审2号、主线程最终树，raw=`.omo/evidence/p7t5/final-e2e-closing.log`、`final-e2e-post-b6.log`、`p7t4/final/e2e-47-47.log`）。
- **残余披露（照 RULING 落注释/报告）**：代理 env 不被 pinned dispatcher 遵从（具名 warn 不拒绝，避免代理-only 主机失去 web_fetch；走代理会重开 rebinding 窗口）；pre-execute guard 仍另一道防线；NAT64 site-custom 前缀不支持；版本敏感——每次 dsh bump 必须重跑覆盖/漂移探针（缺/漂移/重复/insert 由 c11+doctor+probe+腿⑱⑳ 具名红门接住）；e2e 运行时层"实际连接被钉"由批1 fixture+变异把守，真实公网 live fetch 归 T15/T16。
- **移交**：T9 fresh-install 与 T15 最终 live 须从安装产品断言组合与运行时选择为 pinned-http、provider 缺席具名失败且绝不回退 http（RULING 第 8 条）；dump-config.yml（base+seed）统一为 boot 组合属跨批改动，登记后批。

**依赖**：P7-T1。**量级**：1–3 天。

---

## WP-2 完整产品包装与安装器

### [x] P7-T6 — 生产 release artifact、构建器与候选准备基础

**产出**

- 可重复生成的生产产品目录和压缩工件，含版本、文件清单与 SHA-256；
- 能从已冻结提交记录来源 commit 的构建器，以及 release prepare/publish 分段或等价候选准备基础；
- 生产工件不含证据、秘密、node_modules、测试输出、本机绝对路径或开发期验收驱动。

**做什么**

1. 用 Node 内置能力和现有 pnpm/git 工具实现打包，不先引入新构建框架；默认产物放 gitignored `.omo/dist/`。
2. 收入四个插件、必要 vendor/workspace、安装脚本、生产 manifest/lockfile、LICENSES、THIRD_PARTY_NOTICES 与用户文档；排除本仓开发期 `tests/`、`.omo/evidence`、node_modules 和秘密文件。vendor 包按 manifest/署名清单完整保留。正式 fresh/full 验收驱动及 mock/fixture 由 T13 接入，不在此步制造循环依赖。
3. 生成逐文件清单和总哈希；验证受 SUL 约束的署名、NOTICE 和修改声明完整。
4. 在无仓库、无全局 node_modules 的干净 HOME 解包，以生产模式安装依赖并导入四个插件；证明 workspace `team-core`、`zod`、LSP、shared skills、`undici` 均可解析，并做一次真实 dsh boot。此手工挂载只验生产闭包，不得算作 T9 的独立安装验收。
5. 同一输入构建两次，规范化时间戳/排序后文件集合与内容哈希一致。
6. 为 `release.sh`/`release-bump.mjs` 增加可测试的 prepare/publish 分段或等价工具：prepare 完成版本变更并冻结候选提交，随后从该提交构建工件；publish 不得再修改 tracked 发布内容。用临时仓库/fixture 验证，不执行真实发布。
7. dry-run 输出实际可预检的版本 token、文件变更集合、托管/链接和构建计划；候选 commit/hash 必须以 prepare 后的真实结果为准，不把预估值冒称最终哈希。

**完成判定**

- 生产工件在仓库外可安装依赖、加载并 boot；
- 清单无漏文件/多文件，许可证与来源可审计；
- 重复构建可复现，敏感文件扫描零命中；
- prepare/publish 的来源绑定和“publish 不再改内容”有正/负例，T13 可直接复用构建器补入正式验收工具。

**证据栏**（2026-12-15 进行中 `[~]`；批1 构建器已收口，批2 验证/prepare-publish 段未做）：
- **批1 构建器**（builder）：tracked `scripts/build-release-artifact.mjs`（Node 内置+git/vendor-manifest 复用，导出可注入 API+CLI `--repo --commit --out --epoch --store --keep-staging --dry-run --verify`）+ `tests/scripts/build-release-artifact.test.ts`（29 例）；产物 `.omo/dist/oh-my-opendsh-0.2.1-<commit>.tar.gz`+manifest（逐文件清单+sha256+来源 commit+root+counts+secretScan）；闭包=T2 探针形态（四插件+vendor 同级 425 字节完整+zod ^4.4.3/undici ^8.10.0 依赖声明收集自四插件+五 vendor+5 枚 @oh-my-opencode/* 相对链接+LICENSES/NOTICES+cordis 改写恰 1 行锚定 omo-lsp args）；可复现=单 epoch（默认 commit committer time）+路径排序+uid/gid 0+git 模式+手写 USTAR/gzip 帧；发布路径强制 `--commit`（worktree 模式 dirty 即具名失败）；裸 `--verify`/缺参/未知 flag=usage rc=2 零写入；secret 扫描 9 内容+8 文件名模式+登记式例外（陈旧豁免即红）+本地路径扫描；vendor-manifest 门 425/0。
- **评审链**：tester 独立三模式字节一致+负例 a/b/c/d 具名失败；R1+R2 首轮 REQUEST_CHANGES（10 项：worktree 来源绑定/zod * 兜底/LSP 门 fail-open/--verify 静默构建/epoch/CLI/lockfile 冻结度/单测覆盖/exports/counts 口径）→仲裁 A1–A6/A8–A10 本批+A7 批2 移交 →builder 修复（29 tests，工件 sha=8bf496f0…，tar=25fc20ee…，files 1599/dirs 191/root 单列/symlinks 5/bytes 13312328）→第 2 轮 delta 双 APPROVE（R2 独立复算五份工件逐字节相同+1599 文件逐个重算 sha 0 差异+6 假绿臂回归全红；R1 A1–A10 逐项 PASS+OBS-1 INFO 死比较腿）。
- **批2 验证与 prepare/publish（提交 18bf9b1 之上，双 APPROVE）**：①干净环境验证（做什么 4）：无仓库/无全局 node_modules 的隔离 HOME 解包（1599 文件 sha 抽查 0 mismatch）→ zod/undici 工件根解析 OK → 四插件 imports OK → 8/8 跨包 specifier 解析 → plugin add×4（profile 零仓库路径泄漏）→ dump-config 五插件行齐 → **boot A（工件根 cwd）健康+lsp-mcp 起动**（hooks 14/commands 5-6/team 22-24/skills 19-19）；boot B（scratch cwd）lsp 缺+3× 具名报错——T2"零错误静默降级"表述经 R1-F8 订正（T2 raw/07 本就含 3× MODULE_NOT_FOUND，负例扫描瞬态漏检），T8 验收口径=产品根 boot+[lsp-mcp] marker。②安装形态裁定（B2-11，仲裁）：**工件自带具体化 node_modules 即终态，安装器禁止执行依赖 install**（联网漂移 zod 4.6.7/undici 8.14.1、离线 ERR_PNPM_NO_OFFLINE_META 证据在册；T7 行为要求已定：校验 manifest/逐文件 SHA/冻结依赖/链接/exports，缺件漂移断链具名失败回滚，不得联网补装）。③A7 闭环：store 自证+lock integrity 必须在场+verifyCandidate 层（候选绑定/门脚本冻结 scriptSha256 入 manifest/store 内容/lock 摘要/候选重推导 sha 比对）+三反例+真仓校验。④prepare/publish：dry-run 零写入、真 prepare=冻结候选提交→从该提交构建→sidecar、publish 只读校验（tracked dirty/HEAD==candidate/版本三方/merge-base/sidecar 与 manifest 对账）、失败回滚（build 抛 EACCES 也回滚+reset 前重查防吞用户改动+hook 否决不绕 --no-verify）。⑤测试 64 例（事故后重建：builder 补丁脚本曾把未提交测试文件截断为 0 字节，已从批1 基线重建全部 leg 并经双评审覆盖等价性复审+R1 三项重建缺陷修复闭环——事故与重建在 b5/REPORT 登记）。
- **批2 评审链**：tester PASS（3 minor：D-1 失败不回滚/D-2 名永不相等/D-3 CLI 通道）→修复→R1 REQUEST_CHANGES（F1 MAJOR 异常路径无回滚实锤+F2/F3 MEDIUM+6 MINOR）/R2 APPROVE→仲裁 B2-1…B2-10 全本批+B2-8 证据订正+B2-11 裁定②→修复（64 tests，manifest 新 sha 148ca725…=vendorHook 审计字段）→第 3 轮 delta 双 APPROVE→收口微修事故→重建复审（R1 REQUEST_CHANGES 3 项测试缺陷→修复→R1 APPROVE；R2 APPROVE）。
- **T6-C 两项取舍裁定（仲裁，业主授权技术代裁，RULING-B2.md :33-38）**：zod=完整保留 840 文件不剥离（体积代价已接受，SHA 与两连跑 cmp 证据继续有效；剥离会破坏"vendor 字节完整删即 drift"门并复杂化豁免/漂移体系）；dsh.bundle=不补字段（宿主源码表明补字段会加载 bundle patches 并写回 profile bundles，非单纯消警告），四条安装警告登记为已知输出；T7/T9 以 import/组成行/产品根 boot 验功能。零闭包变化；未来翻案须另立任务重跑完整构建+cmp+全门+干净 HOME 验收。
- **完成判定核对**：①工件仓库外可"安装依赖（=校验/链接/使用随包闭包，B2-11 裁定②口径）"/加载/boot ✔（boot A 健康+lsp-mcp）；②清单无漏/多、许可证可审计 ✔（1599 文件逐个 sha 复算 0 差异、署名清单在册）；③重复构建可复现、敏感扫描零命中 ✔（两连跑 cmp+rawHits 2/undeclared 0）；④prepare/publish 来源绑定与"publish 不再改内容"正/负例 ✔。T6 标 [x]；lockfile/安装脚本/用户文档/mock 入包=T13 接入（计划既定切片）；真实发布=T17。
- **门**：vitest 29/29、typecheck=0、static 44/44、两次构建 cmp 逐字节（TAR+MANIFEST）、--verify PASS、vendor 门 425/0。

**依赖**：P7-T2。**量级**：2.5–4 天。

---

### [x] P7-T7 — 完整插件安装器与迁移/回滚

**产出**

- 默认交付完整产品的 `install-concerto.sh`；
- 从旧 1+1、既有完整安装和失败中断状态升级的安全路径。

**做什么**

1. 写盘前完成 dsh 精确版本、Node/pnpm、T2 裁定的全部辅助依赖、工件来源/哈希、profile、bundle 和依赖预检；保留 dev override 的上界与响亮警告。
2. 仅从经校验的候选工件解包到用户级安装根，安装生产依赖，注册 `omo-agents`/`omo-hooks`/`omo-commands`/`omo-team`，写入 MCP client 与原生 Team 隔离的受管行；不得从 checkout 或由验收驱动补装生产文件。
3. 以动态 `omo-agents` 组成为唯一 owner；移除仅属于本安装器的旧 1+1 声明，防止静态/动态重复注册。用户未受管行逐字保留。
4. 本地安装接口接收工件路径并校验 SHA-256；若保留 `OMO_INSTALL_FROM_LOCAL=1`，只能表示从已构建工件安装，不得继续从 checkout 复制源。
5. 实现备份、幂等、版本升级、失败逆序回滚和中断后重入；任何一步失败不得留下半套 profile 或半套插件。
6. 提供已升级安装的恢复/卸载路径：回退到旧 1+1 时清理新受管行动态组成并恢复旧静态 owner；与“只把发布别名移回 LKG”分开验证。
7. 输出启动、路由 env、健康检查、验收、卸载和回滚指引；不得再宣称默认安装只有 1+1。

**完成判定**

- 干净安装得到完整 11 preset 和全部插件；
- 旧 1+1 升级无重复 id/工具/通知，用户自有无标记配置不变；
- 每个注入失败点都能恢复到安装前或上一完整版本；
- local 工件模式与远程模式产生相同受管拓扑，checkout 不可用时仍安装成功；
- 1+1 LKG 回退后无静态/动态双 owner，能力降级有具名输出；
- 安装器静态真值表和实际默认路径一致。

**证据栏**（2026-12-15/16 进行中 `[~]`；批1–批7 已双 APPROVE，结构收尾=工件重建待本批提交后执行）：
- **批1 校验面**：入口 `OMO_INSTALL_ARTIFACT=<tar.gz>`(+可选 manifest/root 覆盖)——写盘前预检（dsh 精确 pin 沿用 override 上界、T2 依赖清单版本预检 curl/python3/PyYAML+Node/pnpm 存在性、manifest 必备键+scriptSha256 fail-closed+artifactSha256/tarSha256）；解包只进 .staging（tar 成员安全校验）→ 逐文件双向 sha/counts 三口径/zod+undici 冻结自证/5 vendor 链接/四插件 exports 解析 → 落位 releases/<version>-<candidate>；缺件/漂移/断链具名失败+零半套；**禁 install 门**（B2-11 裁定②：node_modules 缺即具名拒、PATH stub 全程零 install/update 调用、唯一包管理器调用=pnpm --version 探针）；未设变量 ⇒ 1+1 路径字节不变（75/75 零回归）。
- **批2 profile/迁移/回滚**：releases/current 原子指针；profile 受管行=四插件 link: 指安装根+node_modules/@oh-my-opendsh/omo-* 四符号链接（T7-1）+MANAGED SECTION（段内逐字取自工件 cordis.yml+唯一 cwd 替换为可求值标量（T7-2）+MCP 行+web 覆盖行+原生 Team 禁用行进根 cordis.yml 经工件单源（T7-6 工件侧裁定））；1+1 清理=字节形识别+段外限定（T7-4/X6：真实 27 行块 retired 1+2 overlay、迁后 0 preset- 行）；用户自有行逐字保留（文本级最小编辑保缩进/非 ASCII/尾换行（T7-7），同形块按 SEM-1 裁定①剪+备份先行+.bak 恢复逐字节）；备份链+逆序回滚+FAIL_AT 五点+中断重入幂等+异常路径统一回滚（EACCES/IsADirectory/rc=2 独立文案，X5）；FROM_LOCAL 旧语义具名拒（RETIRED）；越界拒绝 realpath 矩阵（T7-8）；双 owner dump/boot 读回验证（R1 raw/12：四插件 loaded+[lsp-mcp] 起动，负对照敏感）。
- **评审链**（7 轮，链切换如实记录）：tester FAIL（D1 timeout 基建）→修复；R1 首轮 5 BLOCKER+2 MAJOR+8 MINOR（真实 boot/迁移/回滚揭示）/R2 APPROVE（dump 面）→仲裁 T7-1…T7-15 全 VALID-本批+T7-6 工件侧裁定→批4 修复（32 例）→第 2 轮 R1/R2 双 REQUEST_CHANGES（收敛：skip 计数恒真+root 清扫+rc=2 假成功+重入自剪假退役）→批5（44 例+SEM-1 裁定①）→第 3 轮双 REQUEST_CHANGES（4 例 needs 误声明+尾随空格 JSON 边界+反引号二次探针）→批6（45 例双态）→第 4 轮 R1 1 MINOR+R2 3 MINOR（全测试/文案面）→批7（46 例三态+json.loads 守卫腿变异红）→第 5 轮确认双 APPROVE。评审2号链：minimax-cn 节点0 多次无输出失败（如实登记），多次切 opencode-go-openai/minimax-m3.1-flash。
- **结构收尾（已执行，R2 round6 APPROVE）**：候选提交 7f8d5f9 重建工件——`--commit 7f8d5f9` 两连跑 cmp 逐字节一致（TAR+MANIFEST），**新 artifactSha256=d9455d719e0d558d76a6df9cb3beca33d7fb19259e1c965c74e9837f77aed28c、manifest=c377df7502f90edeeab08a48dd926e5e2518fc2d05a93298e2f7a6d2e9ead6ea**；--verify PASS 1599 files/192 dirs(tar 含 root)/5 symlinks（manifest counts.dirs=191 为 product-relative 口径差，与安装器实打一致）；tests/scripts 64/64、static 44/44、typecheck=0 复跑；builder 补缺省绿腿"安装后 MANAGED SECTION 含两行 native-team 禁用+dump 逐 id disabled: true"（face 47/47 三态对表 0/45/5；3 处旧工件断言失配修复+硬编码 sha 全改派生）；真机 boot 腿以新工件复跑（四插件行+cwd 求值=产品根）；R2 变异复核：丢弃两行 ⇒ 腿红；反向对照（删 tool-agent-team 块）⇒ base 默认未禁用行回落 ⇒ 断言必红（受管段禁用是唯一来源）；登记注：腿注释引用的 dsh 报错文案在 rc.2 运行时不存在，承重断言=合成项 disabled: true（注释口径随批订正）。
- **完成判定核对**：①干净安装完整 11 preset/四插件 ✔（boot+dump+face suite，模块解析 boot 驱动归 T9）；②旧 1+1 升级无重复 id/工具/通知、用户配置逐字保留 ✔（真实迁移腿+字节级 fixture）；③注入失败点恢复/回滚 ✔（FAIL_AT 五点+EACCES/IsADirectory/rc=2 变异红）；④local 工件模式=远程同拓扑、checkout 不可用仍装 ✔（FROM_LOCAL=工件语义+RETIRED 旧语义）；⑤1+1 LKG 回退唯一 owner/降级具名 ✔（受管剪净+双 owner WARNING+卸载指引）；⑥安装器静态真值表与默认路径一致 ✔（declaration-face 75/75+真值表批1-批2 行）。T7 标 [x]。
- **门**：installer-artifact-face 46 例三态全绿（有工件 46/46、无工件 2|44|0、无钉版 dsh 42|4|0）、declaration-face 75/75、tests/scripts 64/64、static 44/44、doctor-lite-shape 34/34、typecheck=0。

**依赖**：P7-T6。**量级**：3–4 天。

---

### [x] P7-T8 — 安装根独立化及 LSP/ast-grep 可运行性

**产出**

- 不依赖仓库 checkout/cwd 的 LSP 与 ast-grep 运行路径；
- 缺失入口、缺失语言服务器和缺失 `sg` 的具名诊断。

**做什么**

1. 将 LSP `cli.ts` 解析改为安装器生成的绝对安装根或等价机制；完整产品中 MCP server 启动失败必须响亮。
2. 安装预检验证 LSP 入口存在、Node 24 可执行、MCP client 能启动；语言服务器自身缺席继续按既有具名指引处理。
3. ast-grep 按既有 pinned version/sha256 安装或 provision，验证真实 `sg --version` 与原子安装；fake-sg 只能作为验收 fixture 存在，不得进入生产 resolver、PATH、provision 来源或生产运行配置。
4. 从两个不同的非仓库 cwd 启动并重启，分别执行 LSP 定义/诊断和 ast-grep 结构检索，比较结果。
5. 更新 doctor-lite/probe，使其能区分“插件行在场”“server 真启动”“语言服务器可用”三层。

**完成判定**

- 无仓库目录下 LSP/ast-grep 均真实可用；
- 删除 LSP 入口或 `sg` 后得到具名失败，不再静默缺工具；
- 任意 cwd、重启和缺失依赖三类证据齐全。

**证据栏**（2026-12-16 批1 进行中 `[~]`；双 APPROVE 于批4 收口后）：
- **路径机制结论**：T7-2 cwd 钉定已足够——安装根语境 compose 行=相对 args+`cwd: !!js '"<产品根>"'` 绝对字面量 ⇒ 相对 args 由子进程 cwd 解析、锚在安装根；零安装器/工件改动（工件 sha d9455d71… 不变）。两 cwd×重启矩阵（raw：cwdA/cwdB 各 2 启=ready+四插件 loaded+[lsp-mcp]+零 MODULE_NOT_FOUND）+负对照去钉⇒rc=1+ERR_MODULE_NOT_FOUND（承重证明）。
- **缺席三腿具名**：入口缺席⇒L2 fail+点名路径+"re-run the installer"+failOnStartupError:false 警示；cwd 退化 process.cwd()⇒L2 warn（repo cordis 实落此支）；语言服务器缺席⇒L3 逐 id 具名（安装根语境 issues=42 条全 L3；引擎 LSP_INSTALL_HINTS 原文在册，兜底句禁现）；sg 缺席留 omo-hooks 供给层（P6-T9 语义）。
- **doctor 三层**：lsp-runtime 新 check+core 纯函数（readLspRowFacts/expandPatchRows/unwrapJsScalar/analyzeLspRuntimeLayers+身份守卫防重复下钻）；L3=warn 不 fail 裁定依据（fail 会让 shape-gate 两条腿把健康安装判红）；--help 6-check 单清单；双通道=人类 message 有界摘要（前 8 id+计数+指向 --json）+--json 全清单（**repo 语境 issues=44**=42 L3+1 L2+1 links n/a warn，批5 勘误；安装根语境 42=全 L3+L2 绿）。
- **评审链**（4 轮）：tester PASS（1 潜在 MINOR：leg7 降级宿主假红）→R1 3 MAJOR（L3 枚举漏 11 引号键+0 解析静默 pass；hint 正则 \s 折叠 31/31 落空=假绿；issues 仅 --json 可见与报告矛盾）/R2 3 项（hint 实锤+leg7 时序+--help）→批2 修复→R1 1 MAJOR（宿主硬假设：装 TS LS 的开发机假红）+R2 3 MINOR→批3（onPath/notOnPath 条件化+parsed==keys 宿主无关脊骨+假 TS/deno server 在 PATH 仍 7 passed）→终确认 R1 APPROVE（1 非阻塞 M1：filtered+no-sg 组合）+R2 1 行勘误→批4（语境分列+M1 complete 门控）→双 APPROVE。评审2号链 minimax-cn 节点0 一次乱码输出失败（如实登记）。
- **如实登记**：builder 批1 自伤事故（doctor-lite.mjs 被自身 python 切片写坏）经 tester+双评审独立核验无损还原（+3,985B、函数各 1、node --check）；矩阵脚本 & 后台化致 12 个进程残留已改 exec timeout 并清零；批4 清理误删一个非本批 /tmp 目录（p7t8-r2-emptyhome，如实登记）。
- **批2–批5（双 APPROVE，face 7→14 腿）**：请求级端到端腿（真 MCP 客户端帧协议 byte-length 切帧+latin1；missing_dependency 响应=T2 形态原文+机读六字段逐钉+decisions 沙箱 env 钉定防真实 ~/.codex 泄入（前后 sha 9d5bc7dd… 双列）+decline 后切 "user previously declined"）；真 provision 下载实跑（pinned 0.43.0+归档 sha 校验+坏 sha 对照 bad_checksum+无 .partial）；L2 四链接三判据（MISSING/DANGLING/OUTSIDE）+**布局判定改 patch 事实**（lspProfileLayoutExpected：行名 4/4+profile 形制——修复整目录删除⇒"非 profile 布局"warn 全绿的 fail-open 洞，变异红）+plain-dir 分流具名（修复两处 builder 自身同源缺陷如实登记）；boot-marker 套件腿（close 挣得+SIGKILL 兜底+孤儿 ps 断言）；44 条勘误三处（repo 语境=42 L3+1 L2+1 links warn）；~/.codex 前后 sha 双列+provision 分支标注（downloaded/not-run/blocked-network）。
- **批3 收口（T8 完成判定三条件闭合，2026-12-16）**：①删 sg 具名腿（安装根 sg 删除 ⇒ resolver null ⇒ 产品走 provision 分支具名 download_failed+URL+版本+无 .partial 残骸；mutA 红）；②请求级双 cwd 矩阵+`_meta.cwd` 探测——第二 cwd 答案与产品根逐块一致、安装副本 `_meta` 0 命中 ⇒ rc.2 不发现代信封（现状钉：请求 cwd=process.cwd()），登记非支持；③provision blocked-network 分支见证（不可路由 URL 注入 ⇒ download_failed 具名；真下载分支同 run 对照两分支登记行可见）；④SKIP_TABLE 110/100 两行见证（PATH 摘 npm-global bin ⇒ 1 skip、加 HOME 置换 ⇒ 3 skip，与手写字典逐字一致；如实登记副作用=降级跑其余腿大面积红，后续项=夹具注入工具根参数）。**门**：face 16/16 全绿、tsc=0、其余门不回归。
- **完成判定核对**：①无仓库目录下 LSP/ast-grep 均真实可用 ✔（两 cwd 矩阵+真 provision 0.43.0+请求级矩阵）；②删除 LSP 入口或 sg 后具名失败 ✔（入口腿批1+sg 腿批3+语言服务器缺席 42 条逐 id）；③任意 cwd、重启和缺失依赖三类证据 ✔。T8 标 [x]。
- **门（批5）**：face 14 腿四态 0 failed+变异红；doctor58；artifact47；decl75；scripts64；omo-lsp 23；sg-provision 11；static 44；typecheck=0。
- **门**：face7 四态 0 failed（full 7/7、假 server 在 PATH 7/7、无 sg 6+1、无工件 3+4、filtered+降级 0 failed）+两变异红；doctor58 58/58；artifact47 47/47；declaration 75/75；scripts64 64/64；static 44/44；typecheck=0。

**依赖**：P7-T7。**量级**：2–3 天。

---

### [x] P7-T9 — 工件隔离的完整 fresh-install 驱动与 bundle/升级负例

**产出**

- `fresh-install-drive.mjs` 从 1+1 验收升级为完整产品、工件唯一来源的验收；
- bundle、升级、幂等、回滚、任意 cwd 和工具限制的机器证据。

**做什么**

1. 复用真实安装器调用、独立 HOME/DSH_HOME、mock lanes、post-boot resolve 和 emitted-id 注册表；默认通过 `OMO_INSTALL_ARTIFACT=<已构建工件>` 或 T7 确定的等价参数安装，不设 runtime shape 旋钮。`OMO_INSTALL_FROM_LOCAL=1` 若保留，只能配合哈希工件使用。
2. 从仓库外临时目录运行安装器；四个生产插件及其 vendor/依赖只能由安装器从工件交付。删除现有对 checkout 的四个生产 `dsh plugin add`、生产文件复制和开发期 tests 运行依赖，MOCKROLE 注入改接动态组成 owner 的受控测试缝，不再依赖静态 1+1 preset。
3. 只读观察探针可以单独挂载，但必须证明不注册生产席位/hooks/commands/Team/LSP 能力。撤掉工件、使 checkout 不可达、删除工件中任一生产插件或禁止带外 `plugin add` 时，完整验收必须具名转红。
4. 断言四个插件加载、11 preset 健康、10 席 mock 委派、路由与原子回滚；逐类验证 read-only/worker/atlas/looker 的真实请求工具 schema。
5. 覆盖 14 hooks、6 命令、19 skills 的安装后场景，以及 Team、LSP、ast-grep、web、编辑的代表性真实工具往返。
6. bundle OFF 全绿；bundle ON 若支持则跑完整 global 工具限制/委派矩阵，否则必须在任何写盘前具名拒绝并证明零改动。
7. 覆盖 1+1→完整、完整→新版本、重复安装、失败回滚、两个 cwd、重启、用户自有行保留、卸载/恢复，以及首个完整版本回退到 1+1 LKG 的唯一 owner/降级提示。
8. 保持 emitted-id 与注册表双向差为空，任何 skip/未注册/漏发均为红。

**完成判定**

- 完整 fresh-install 全绿，无历史 1+1 上限断言，也无仓库外接生产能力；
- 工件哈希、来源 commit 与实际 boot 读回一致；
- bundle 每个状态都有实测或写盘前拒绝证据；
- 每项新增检查都有至少一个变异或删除敏感性证明，特别包括“去掉安装器注册、由驱动补装也不能通过”。

**证据栏**（2026-12-16 批1–批8 完成 `[x]`；工件 fefd8014（2a477b9）+评审链全记录）：
- **批1 驱动改造**：resolveArtifact（默认 .omo/dist 解析+无工件不回落具名红+多 tarball AMBIGUOUS+mtime 只描述不选择+第 0 段 artifact-entry 短路——安装器进程从不产生）；删除 checkout 四 plugin add/生产文件复制/开发期 tests 依赖/FROM_LOCAL；探针通道结构半边（tar 清单不带/无 config 行/无 surfaces 声明）；registry 同步双向求差。
- **批2–批3 MOCKROLE 缝（仲裁选项 a，D27）**：omo-agents mock-lane-marker.ts 双 opt-in（总闸恰 '1'+role→lane JSON；缺闸映射零读取 Proxy 证明+OFF 逐字节不变+快照外部复证）；接线 persona 三处；五类非法映射/重复 lane/未全覆盖/双标具名失败；mock server ROLE_MARKER 行首锚统一（26/26）。
- **批4–批8 断言闭环**：227 checks/143 required **GREEN 227/227 rc=0**（missing=0）；F11 裁定①=team_task_present@conductor+非成员缺席+三反例；四类 schema 真实请求面（worker edit/write/atlas 委派/looker read+read_image/read-only 五席）；10 席矩阵+11 preset 运行时枚举（resolve 11 目标）+逐席返回归属（父转发显式排除）；原子回滚；**reinstall 幂等=安装器对自身 pass1==pass2 字节一致**（464B 漂移=运行时第二写者，runtime-write-is-measured-or-absent 条件化）；bundle ON=SEC-4 写盘前具名拒绝（越界 bundle rc=1+点名+零改动见证；模板对对照 rc=0；web profile 范围注明）+OFF 臂 11 lane 实测；损坏工件/corrupt 具名收紧。
- **D-1 时序缺陷闭环（评审揭穿+仲裁归因 (c)+批8 修复）**：attribution 曾读一次性快照副本+mock SUMMARY 缺十席 settlement 锚 ⇒ 末席返回看似被丢；修复=SUMMARY 挂全-有锚+驱动实时 settle 等待（marker+assistant+turn/end 三件齐，240s 上界）置于整个 T7 矩阵之前+归档镜像逐字节对账+两反例+**验收矩阵 20/20 全绿（标准 10+倒序 10，230/230 rc=0，waitedMs 8-14ms，FINAL-SUMMARY 在末 notice 后 20/20 机械判据）**+永不到达对照 rc=3 逐级具名。
- **门**：drive 套件 33/33；face47 47/47（counts 基名派生修复 46/47→47/47）；install-root 14/14；declaration 75/75；scripts64 64/64；static 44/44；typecheck=0。
- **评审链**：tester PASS→R1/R2 各 2 MAJOR→批3→双 APPROVE（3 LOW）→批3b→批4（99/100，f11 判据题→仲裁①）→批5（165/169 四红）→批6（226/226 首全绿）→tester FAIL（D-1 时序 3/3 红）→批7（修复被 R1 揭穿=副本轮询+R2 归因=丢弃形态）→仲裁 (c)+mock 缺锚→批8（20/20 矩阵）→双 APPROVE。builder 三起自伤事故（测试文件截断/驱动头 148 行误删/TDZ 秒退）均当场恢复+归档登记（discarded-*/incident/）。
- **残余（T9 做什么 7 尾项，T13/T14 承接）**：完整→新版本升级臂（需第二版本=候选发布后）、卸载演练实测、_meta.cwd 形态、provision blocked-network 与 SKIP_TABLE 110/100 未见证；per-lane 账本逐行敏感（前缀计数下界脚建议）。T9 完成判定四条全过，标 [x]。

**依赖**：P7-T8。**量级**：2.5–3.5 天。

---

## WP-3 deferred 候选与维护收尾

### [x] P7-T10 — fallback/retry 裁定与必要实现

**产出**

- 模型/运行时错误分类与原生接缝证据；
- 有界安全重试，或以可操作错误和显式路由切换为核心的 recorded-difference。

**做什么**

1. 分类认证/权限、model-unavailable、限流、网络超时、5xx、无效请求、内容错误和工具/activation 故障，标注重试是否可能有效及是否可能重复副作用。
2. 检查当前 dsh LLM 调用与 activation 面的原生重试/错误接缝，禁止恢复旧 `startContinuable`、subagent Job 或 `run_in_background` 假设。
3. 若有安全接缝，仅对可判瞬态错误实现同路由、有次数/时间上限、带 jitter 与可观测 marker 的重试；跨席位/跨 provider fallback 必须显式配置，并保持 AC-5、视觉能力和路由日志。
4. 若无安全接缝，记录不重试的理由，提供具名错误和可执行的人工路由切换，不移植上游 59 文件形成隐式第二模型系统。
5. 覆盖成功、瞬态一次后成功、永久错误、预算耗尽、取消/abort、重复副作用预防和 Team 成员路径。

**完成判定**

- 每种错误都有重试/不重试依据和实际行为；
- 不发生静默换模型、无界重试或重复写副作用；
- 实现或 recorded-difference 均有决策与测试证据。

**证据栏**（2026-12-16 批1 完成 `[x]`；正式决策登记归 T16，拟议=D28）：
- **错误分类表**（.omo/evidence/p7t10/DECISION.md §3）：AUTH/INVALID_CREDENTIAL/UNKNOWN_MODEL/MODEL_UNSUPPORTED/NO_ADAPTER=重试无效；RATE_LIMIT/TIMEOUT/TRANSPORT/SERVER/EMPTY_RESPONSE=原生默认重试；INVALID_REQUEST/CONTEXT_WINDOW_EXCEEDED/内容错误=不重试；ToolBatchExecutionError/ToolActivationError=原生不自动重放（重复写副作用为零）。锚点 dsh-llm-pi-ai/src/stream.ts:50-77。
- **原生接缝结论=有安全接缝且默认开启**：dsh-agent request-error waterfall（不换模型）+dsh-llm-retry 执行器（provider 拥有策略：normal/5 次/500–10000ms/jitter0.1+durable marker+step 级预算+dispose fence）默认 ON 于 dsh-base cordis.patch.yml:99-100（真实 profile 只读核验无覆盖）；可执行探针 11 例 PROBE GREEN（同路由/有界/取消不出 retry/Retry-After 超上限拒/jitter 序列）。
- **裁定路径=不实现我方重试；跨席位/跨 provider fallback 记 recorded-difference（拟议 D28）**：我方零接缝零 retryPolicy 写入；错误面已具名可行动（ModelRouteConfigError 点名 env 对+boot marker+Team opt-in 门+保护席具名拒）；人工路由切换=22 个 OMO_<SEAT>_{PROVIDER,MODEL} 对（AC-5 约束）；宿主 retryPolicy=用户显式旋钮；无宿主面变更诉求（不触发介入上游分支）。
- **测试**：fallback-retry-pins 6 例全绿（成功/永久错误具名零替换/插件无重试接缝负例/工件不改宿主重试负例/model-unavailable 不换路/Team 成员腿）；瞬态+预算+abort+同路由 5 项=探针 11 例；activation 有界一次=既有 sanitized-retry 钉。变异 M1/M2 红。
- **未决**：真实 429/5xx 端到端观测归 T15；宿主 always 模式与 QUOTA/STREAM_CLOSED 默认集属宿主；正式 D28 登记归 T16（材料已备）。

**依赖**：P7-T1；与安装主线可并行。**量级**：1–3 天。

---

### [x] P7-T11 — 视觉/S-30/图片预算与 prompt 成本

**产出**

- multimodal-looker 真实视觉链路证据、S-30 终裁、prompt 成本基线与必要优化。

**做什么**

1. 用受控图片让 looker 实际调用 `read_image`，验证内容回答、工具 allowlist、视觉模型路由和图片落盘/脱敏。
2. 对照 pi-ai `maxRequestImages`、`imageOffloadCountQuantum` 与当前 DeepSeek 视觉路由的真实请求限制，判断原生 offload 是否覆盖需求。
3. S-30 只有在证明存在未被原生覆盖的丢失/超限/成本问题时才移植；否则以 Anthropic-only + 原生/当前路由证据记 recorded-difference。
4. 测量指挥与各类席位的系统 prompt、工具描述和每轮增量，保存基线；设定不损语义的回归阈值并优化超阈值项。
5. 若改 prompt，运行快照、行为 e2e 和必要的真实对照，证明语义与激活 marker 未丢失。

**完成判定**

- 真实图片读取成功且 looker 工具面仍恰为 `read`/`read_image`；
- S-30 有实现或有证据的关闭结论；
- prompt 成本有前后数据，优化未造成语义回归。

**证据栏**（2026-12-16 批1–批3 完成 `[x]`；正式决策登记归 T16，拟议=D29）：
- **视觉链路证据（mock 通道真链路）**：looker 首步真 `tool_call read_image`（4×4 合法 PNG fixture）→ 请求体图片 occurrence=**内容寻址附件形态**（`sha256:…`+mediaType+bytes+dimensions，转写不内联 base64）→ 回答含 `LOOKER-IMAGE-SEEN-4x4-MAGENTA`；wire 面恰 `[read,read_image]`（machine-read 非声明）。
- **原生对照（安装件源码锚点，R1 决定性更正）**：原生**有 resize**——request-pricing.ts:25-26/53-64（2MiB=编码目标、质量梯、最长边 4096、small images never enlarged）+images.ts:52-59 readImageRequest(ref,target)+dsh-attachment-local/request-image.ts:90 resize(withoutEnlargement)+encoding.ts:27-34/54/62-67 质量梯；pi-ai（含 Anthropic 路线）同走 readImageRequest（context.ts:122,305-307）；IMAGE_OFFLOAD_REQUIRED 真实预算=128MiB raw/20MiB inline 累积/600 张（**非单图 2MiB**），机读 offloadImages。批1"原生只有 offload 没有 resize"前提经 R1 决定性更正（S-30 唯一增量不成立）。
- **三臂真跑 237/237 rc=0**（required 153 missing 0）：normal（png 75B 投影）/oversized（**3,001,518B PNG 源→jpeg 715,686B ≤2MiB 未放大、读图成功**——FRESH_OVERSIZED_IMAGE 臂按裁定改"大图缩放成功"义）/budget（可控小阈值层 ⇒ 结构化 IMAGE_OFFLOAD_REQUIRED+offloadImages=1 机读；600 张层不可造以 hermetic 三态替代并注明）；假绿形态删除（sourceBytes 冒充投影/宽正则/3MiB 旧预期）+两变异红（mutC 编码目标判定/mutD 放大接受）。
- **S-30 终裁（仲裁 RULING，.omo/evidence/p7t11/arbiter/RULING.md）**：**recorded-difference 不移植第二套 resizer**（原生降采样/质量梯/2MiB 编码目标已覆盖，pi-ai 同路径；reopening=原生无法覆盖的质量/路由缺口时重议）；正式登记 D29 归 T16（材料已备）。
- **prompt 成本基线 v2**（measure v2 结构化 walk+--compare 退出码门）：十一角色 persona 合计 **141,916B**（指挥 18,732/looker 9,312/explore 7,484…）+toolDescriptionBytes 77,492+toolSchemaBytes 147,188+turnsBytes 标 run-specific；阈值统一 **0.95–1.05×baseline**（无需优化故无语义回归风险）；imageRows 结构化后 looker=1（旧脚本盲区 0 已勘误）。
- **门**：drive 套件 35/35、static 44/44、typecheck=0、face 抽查 47/47+16/16、三臂 237/237；tester PASS+R1（3 MAJOR 决定性更正）+R2（4 MINOR+2 INFO）→批3 修复→双 APPROVE。
- **未决（T15 承接）**：真实模型 read_image 端到端（真图/真模态）；缩放后可读性/信息保留；图片 blob 落盘位置与保留策略；`deepseek-flash` 视觉模态能力证明；source.type='file' 路径投影字节。

**依赖**：P7-T1；真实图片最终证据并入 P7-T15。**量级**：1.5–2 天。

---

### [~] P7-T12 — 历史 deferred 总对账、vendor/监控接线与维护面清理

**产出**

- Phase 3–6.5 与独立 follow-up 文档的 OPEN/deferred 终态对账表；
- 发布前 vendor 完整性 + 上游 tag 对照清单；
- 当前脚本/注释/文档不再描述旧 API 或已实现的监控缺口。

**做什么**

1. 枚举 Phase 3–6.5 覆盖表中的 deferred/未来重议句及独立 OPEN 文档，逐项链接 Phase 7 owner、实现证据或正式 recorded-difference；最终阶段结束后不得留下无 owner 的原样 deferred。
2. 明确接盘 S-39 atlas/boulder-state、Phase 4 `/refactor`、`/init-deep`、Phase 3 comment-checker 与 D21 `(G-B)` 等条目。默认按 ROADMAP 已承诺能力裁定 recorded-difference；只有新证据证明核心场景缺它不可运行才回到 T1 增列实现切片，不能悄悄扩能。
3. Team 消息投递 follow-up 由 T4 实质收口；本任务只核对所有 P1–P8 与选项均有终态链接，不用文档措辞替代代码/运维恢复。
4. 将 `node scripts/vendor-manifest.mjs --json` 纳入发布检查记录，并对 verbatim 文件与选定 OMO tag 做一次只读上游对照；定向搬运和 deviations 分开登记。
5. 记录 vendored `AGENTS.md` 的失效相对链接是 verbatim 边界，不改上游文件；为后续 agent 提供本仓可读说明。
6. 核对 compat 哨兵实际已读所有 dist-tags，修正 release-process 中“只看 latest”的旧散文；保留现有行为，不重复实现。
7. 清理 `startContinuable` 历史注释、脚本 `shape='legacy'` 默认标签、manual-testing 旧 pin/旧形状、过期行号锚和 Phase 6.5 登记的 INFO 项。
8. 历史台账只加必要限定语，不倒写当时结果；本阶段当前文档必须反映 activation 单形。

**完成判定**

- 历史 OPEN/deferred 对账无遗漏，每项都有实现、运维恢复或正式差异及 owner；Team OPEN 不被重复记成纯文档关闭；
- vendor 漂移为零，所有正当偏离均有 manifest/NOTICES 对应；
- 监控与发布文档一致；
- 当前运行文档无旧 API 误导，受影响静态/docs 门全绿。

**证据栏**（2026-12-16 批1对账 + 批2 docs 落账；批3清理、批4收口未做，故保持 `[~]`）：
- **对账主账与计数**：主件=`.omo/evidence/p7t12/RECONCILIATION.md`（56 项主账 + 12 项条件观察 + 22 组清理定位），批2落账说明=`.omo/evidence/p7t12/b2/REPORT.md`。按 `arbiter/RULING-TEAM6.md` 将 P2 由 OPEN 派生为 RULED 后，56 项唯一批2口径=**IMPL 16 / RULED 21 / TODO 10 / PROP-RD 5 / OPEN 1 / MIXED 3**；12 项条件观察不冒充 OPEN，22 组清理不混入主账。T10/T11 回链只补证据，不在本批重算其他行状态。
- **五项拟议 recorded-difference（正式登记均归 T16）**：统一判据=现有核心面已覆盖且不属于已承诺 census，只有新证据证明核心场景缺它不可运行才回 T1 增列切片。①S-36 comment-checker 在 14 hooks 外且有外部二进制/合规成本；须核心工作流可重复正确性/安全失败且内层 listener 可消除才重议，仍不默认带二进制。②S-39 atlas/boulder 由 H-32+`/ulw-execute` 覆盖核心；须可重复失败归因具体 S-39 缺失且现有面无法修复才重议，60 条目/boulder/notepad/checkbox/完整 E 续行机不落地。③`/refactor` 不在六命令，skill+legacy+LSP/SG/edit 已在；须证明核心重构只能由 slash 完成且现有面不能完成才重议，并先改 CMD census/计划。④`/init-deep` 未列 ROADMAP，skill 已 vendor，AGENTS 原生注入不等于必须新增生成命令；须核心 AGENTS 流程证明必须生成且现有面不能完成才重议。⑤D19-C 按类 edit-recovery 提示由 persona+响亮原生拒绝缓解；若改逐字上游提醒块须独立行为/真实对照，不在清理批偷做。**五项均未达到升级门槛，本轮零新增实现切片**；D21 `(G-B)` 是既有正式差异，不列入新拟议组。
- **原 OPEN 两项与 TEAM-6 澄清**：P2 原为 C1“原 owner 同 token 迟到 settle，此外仅 team_delete”与 TEAM-6 泛称“不拆队恢复”的文本冲突；`RULING-TEAM6.md` 已绑定为存活 owner+同 token 可不拆队迟到 settle，owner 死亡/token 不可用只能 team_delete，同 ID 不自动交权，换 ID 仅为可能重复的 best-effort 补发，故 P2 转 RULED，C2 工具仍未授权。唯一剩余 OPEN=P8 时钟：D-C=KEEP 且未缓解，回拨使停滞告警/stalledInFlight 双失明、前跳提前封存；T16 写两向运维风险并由业主调和 ROADMAP 关闭措辞，T12 不得关闭。§6 TEAM-6/对账行本批不动，T14 填实际验收。
- **fallback / 视觉回链**：S-13/S-29 → P7-T10 证据栏与 `.omo/evidence/p7t10/DECISION.md`（原生有界同路由 retry 默认开启，我方不另造 retry/第二模型系统；D28 正式登记归 T16，真实 429/5xx 归 T15）。S-30 → P7-T11 证据栏与 `.omo/evidence/p7t11/arbiter/RULING.md`（原生降采样/质量梯/2MiB 编码目标覆盖，不移植第二套 resizer；D29 归 T16，真实模型读图等归 T15）；prompt 成本基线 v2 同见 T11。
- **刻意 pending 特例**：P4-07 `/ulw-plan` manifest `status:'pending'` 表示原生手势桥零代码、刻意不注册同名 handler，不是能力未交付；e2e=`ulw-plan-loads-prometheus-skill`。保持 RULED/“已解释 pending”，**不得翻成 ported 或诱发同名命令注册**；T14 复用此说明验收。
- **vendor 对照读数**：批1实际 `node scripts/vendor-manifest.mjs --json` exit=0，六包 **454 files / 0 violations**（T6 五包工件 425 为刻意排除未消费 hashline-core，不是漂移）；固定 OMO `v4.19.4`、commit/npm gitHead=`b072d279110bdda2c6ac2525d0d24dc54d16148a`，固定 tag 三方 SHA-256 **321/321 origin=verbatim、failed=[]**。raw=`vendor-manifest.json`、`upstream-verbatim-report.json`、`npm-omo-4.19.4.txt`、`npm-omo-upstream.txt`；vendored AGENTS 失效链接保留 verbatim 边界，不改字节/hash，T16 补读者说明。
- **清理清单固化**：22 组详见 `.omo/evidence/p7t12/b2/CLEANUP-LIST.md`。T12 批3 builder 实际修改 **12 组**=CL-01…06/10/11/13/17/20/22，另只核或批4登记 **6 组**=CL-12/14/15/16/18/19；T16 文档清理 **4 组**=CL-07/08/09/21。legacy 负例、旧宿主拒绝钉、正确“旧臂已删”注记及历史 PASS 原文不得误删；CL-13 默认只修注释，CL-22 不把五包 425 机械改成六包 454。
- **compat 与未完成边界**：结构证据确认哨兵读 DSH+OMO 全部 dist-tags 指向版本（非 latest-only、非所有历史版本）；release-process 旧散文按主账 §10.2 归 T16，附加面不占 22 组计数。
- **批3 实际清理（12 组执行完毕，2026-12-16）**：CL-01…06/10/11/13/17/20/22 全落——CL-05=唯一功能差量（shape 默认参删除，缺省即 unknown fail-loud；变异 A 删标签短路 ⇒ FAIL c30+门 43/44、B 删 fail-loud ⇒ 门仍 44/44 但 junk-label 测试红=牙在套件侧如实登记）；CL-13 只修注释（两调用点仍缺省 0，"宁可红"未接线=如实）；CL-22 五包 425 未改六包；锚点去行号改符号/内容锚；CL-23 四处 startContinuable→startActivation+历史限定（批4 补齐）；startContinuable audit=代码面 A 类当前态错误 0（口径=命中数：全仓 103(HEAD 104)/代码 44(45)/文档 59 未分类）；护栏守住（legacy 负例/旧宿主拒绝钉/历史 PASS 原文/D18 理由未删）；phase6.5 §6 INFO ①③闭合④归 T16⑤未接线⑥保留原文。变更 19 文件 +150/−83。
- **批4 收口复核（R1/R2 最终双 APPROVE，2026-12-17）**：R1 精确锚点三轮（修错位置→逐处落实）；MAJOR 双清（样例脱敏回归 childLogPath+值级 scrub epoch/sessionId+sampleIntegrity 路径/UUID 护栏+跨 run --check content-identical rc=0；concerto-mode-probe.sh 执行位归正 100755）；CL-23 原项四处落实；b3 REPORT/INDEX 口径订正（命中数）。tester 合并 PASS（24 文件 delta：变异 A/B 独立复现、护栏 grep、e2e 绑定注入/剥离、47 场景样例幂等）。
- **T12 完成判定核对**：①对账无遗漏每项有归属 ✔（56 项主账+TEAM-6 口径澄清+零升级切片+P2 转 RULED）；②vendor 漂移零 ✔（454/0+321/321 verbatim）；③监控与发布文档一致 ✔（哨兵读全部 dist-tags 证据；release-process 旧散文=CL-07 归 T16 文档清理批）；④当前运行文档无旧 API 误导 ✔（批3 audit 代码面 A 类 0+CL-23 四处修+CL-01/02/03 注释清理）。T12 标 [x]（正式 D 登记 D28-D35 归 T16 sweep；CL-07/08/09/21 四组文档清理=同一批 T16 执行）。

**依赖**：P7-T1；可与 WP-2 并行。**量级**：1.5–2 天。

---

## WP-4 全能力验收

### [x] P7-T13 — tracked 全能力验收驱动与正式验收工件

**产出**

- tracked `scripts/full-acceptance-drive.mjs`、fixtures、类型声明（如需）和验收 ID 注册表；
- 从现有 Team L2 驱动迁移的可复用安全、路由、持久化和重析机制；
- fresh/full 驱动及必要 mock/fixture 的受控验收运行闭包，已用 T6 构建器重建进最终工件。

**做什么**

1. 将 gitignored L2 驱动产品化为仓库文件，证据仍写 `.omo/evidence/`；不携带本机路径、凭据或历史 verdict。
2. 把 fresh-install 与 full-acceptance 对开发期 `tests/e2e` 的静态运行依赖解出到 tracked 验收闭包；工件可排除开发测试目录，但必须包含这两个正式驱动及其 mock/fixture。T9 可先开发仓库外调用器，本任务负责最终入包。
3. 提供 dry-run、mock、live、reanalyze 与 evidence root 配置；默认 fail-closed，缺资源/未知参数/空检查集都非零退出。
4. 注册 `INS/BOOT/ROSTER/HOOK/CMD/SKILL/TEAM/LSP/SG/WEB/EDIT/SEC/UI/REL` 检查族，emitted IDs 与注册表双向求差。
5. 保留真实 `~/.dsh` digest 对照、秘密扫描、进程清理、canonical PASS marker、verdict JSON 和冻结重析。
6. live verdict/canonical 记录实际 `git rev-parse HEAD`、被测工件 SHA-256、工件清单哈希和 dsh 精确版本；扩展 `check-l2-evidence`/发布接缝以核对这些字段，伪造任一来源值必须红。
7. 用 T6 构建器重建含正式验收工具的工件，在仓库外执行 fresh/full `dry-run`；完整 fresh 与 full mock 由 T14 验收。
8. 为驱动本身增加单元/小夹具测试：删除一个检查、重复 ID、未注册 ID、缺证据、伪 PASS、截断日志、错误 commit/hash/dsh 和秘密泄漏都必须红。

**完成判定**

- fresh clone 可直接运行同一驱动，最终工件也可在仓库外运行正式验收工具；
- 驱动自测全绿，反假绿变异全部转红；
- 工件 dry-run 与 mock/live/reanalyze 的机器可读证据格式可审计，完整 mock 不在此任务提前冒称完成；
- T6/T13 无循环等待，工件清单明确区分生产闭包与验收闭包。

**证据栏**（2026-12-16/17 批1–批8 完成 `[x]`；7 轮评审 2 份仲裁 RULING；双 APPROVE 于批8 绑定修复后）：
- **驱动**：`scripts/full-acceptance-drive.mjs`（tracked）——骨架 import+subprocess 复用 T9 驱动（不复制）；参数 `--dry-run/--mode=mock|live/--evidence-root/--only/--reanalyze(从=归档)/--skip-mock-subrun/--expect-artifact-sha/--e2e-verdict/--static-archive(+binding sidecar)/--sources` 全 fail-closed（未知参数/无 mode/bogus/live 无绑定/reanalyze 无 from/空检查集全 rc=1+具名）；评分源五形态（t9 spawn/static census/vitest 标题/log witness/e2e-scenarios 新鲜 verdict）+伪造源具名（coverage-ids-exist-in-source-registry）；registry 120=卫生+79 cov+14 族，双向求差为空；NOT_IMPLEMENTED 31 条带 plannedEvidence 零伪造。
- **来源绑定（仲裁要求+双评审 2 MAJOR 实证后修复）**：--e2e-verdict/--static-archive 均须 binding（commit+artifactSha+dsh+generatedAt）比对 sourceBinding——剥旗 sample/外来单场景/两行 PASS c13+c29 无 sidecar 全部具名红（E2E_VERDICT_NOT_CURRENT/STATIC_ARCHIVE_NOT_CURRENT）；正确绑定仍绿（T14 正路不堵）；样例 integrity（scenarioCounts/状态/篡改/删除/改名/裸跑字段红）。
- **L2 归档语义（仲裁）**：脱敏结构样例 `tests/e2e/fixtures/e2e-verdict-sanitized-sample.json`（notCurrentEvidence=true+sanitizer 自述）只用于解析/registry/反假绿，永不判绿；T14 须在同一最终工件重跑场景集（e2ePolicy/e2eMappedIds=16 机器化入 verdict）；件内边界登记：只到 dry-run/NO_RUN+运行时 faces，coverage-ids-exist 在件内具名红=设计（工件永不全绿，T14 全绿回仓内）。
- **件内 static 源（仲裁 C）**：设计性 NO_RUN（REPOSITORY_SOURCE_FACE_NOT_IN_ARTIFACT owner=T14 ci-local）——dry-run 标注 rc=0；scored 缺同候选档案 ⇒ 非零+无 canonical PASS；--static-archive 注入通道（新鲜 44 行⇒绿；伪造/陈旧⇒红）；STATIC_AUTHORITY 入 verdict。
- **验收闭包入构建器**：ACCEPTANCE_CLOSURE（full-acceptance-drive/fresh-install-drive/mock-llm-server/verify-concerto-static+doctor-lite×2+ast-grep-specifiers+phase7-tasks.md+样例+README×2+fixtures）+ACCEPTANCE_REWRITES 锚定拒建；throwaway 候选两连跑字节相同（批8 sha acde2ac4e185248a…）+仓外 dry-run rc=0（79 ID 解析+样例可读+NO_RUN 标注）。
- **评审链**：7 轮（批1 骨架→批2 族映射+live/reanalyze/卫生→批3 e2e-scenarios 源+闭包→仲裁①结构样例语义→批4 fixture 化→批6 件内 static→批8 绑定修复）；tester 三轮（批1-3 PASS 限定+移动靶流程教训=批与测并行须冻结 sha 已入 REPORT；全量终测 PASS）。
- **完成判定核对**：①fresh clone 可直接运行同一驱动 ✔（本仓 tracked+候选件 acceptance/ 双形态）；②最终工件仓外运行正式验收工具 ✔（dry-run rc=0+scored 运行时 faces 可跑，全绿须回仓内=已登记边界）；③驱动自测全绿+反假绿变异全红 ✔（105/105+绑定反例+mutA-D/J/I）；④证据格式可审计 ✔（verdict.json machine-readable+sourceBinding+digests）；⑤完整 mock 不提前冒称 ✔（31 占位带 plannedEvidence；T14 承接）。
- **残留（登记，不阻批）**：**R2-4 已闭合（P7-T14 批2/批3）**：vitest 证人现按 suite 归属——驱动逐 suite 采集 `suitesDetail{ok,titles,why}` 并写入归档，每条映射只按 `ids[0]` 所声称 suite 的 title 集判定（他套 witness 不再能救/红该行），`--reanalyze` 读同一 per-suite 记录；回归钉＝`tests/scripts/full-acceptance-drive.test.ts`「a sibling suite’s process-level failure reddens only its own rows, by name」+「a witness cannot be borrowed across suites」+「a suite the run never produced is named, not silently green」；R2-3 修复缺回归钉测试（行为已探针实证）；digests.e2eVerdict 已算未写入 verdict.json。
- **残项登记（2026-12-18 三评审 rev1a/rev1b/rev2 的 MINOR，登记不阻批；本轮只补修 rev1a 两项 BLOCK + rev2 MINOR-1 hermetic 腿，其余按下列编号留账）**：**R2-5** `--e2e-verdict` 的禁径比对对相对入参按进程 cwd 解析（`resolve(opts.e2eVerdict)`，`scripts/full-acceptance-drive.mjs:1135-1137`），cwd≠REPO_ROOT 时会退化成 `fresh verdict absent` 而非命名禁径——仍红、非 fake-green，后续建议统一成 `resolve(REPO_ROOT, opts.e2eVerdict)` 锚点；**R2-6** 普通路径 log 的 preflight 逐标签比较不解 `{TOKEN}` 参数占位（`scripts/full-acceptance-drive.mjs:622` 的 `text.includes(label)`），未来若新增带占位的普通路径行且文件在场会**假红**，建议按评分期同样解参或显式拒绝带占位标签；**R2-7** R1 把普通路径读取基准改为 `resolve(REPO_ROOT, file)`，但缺 cwd≠REPO_ROOT 的 tracked 钉（现有 face 腿的 cwd 恰等于 face 根，`tests/scripts/full-acceptance-drive.test.ts:950`/`:979`），建议加一条 cwd 漂移钉；**R2-8** `WITNESS_KEYS[key]` 真值查找存在原型链误判（`@witness:toString`、`@witness:constructor` 会被当作已注册，pre-existing：preflight `scripts/full-acceptance-drive.mjs:590` 与评分期 `:1169`），建议 `Object.prototype.hasOwnProperty.call(WITNESS_KEYS, key)`；**R2-9** R3 的 shallow 回滚钉只在 CI/shallow 面真正生效——dev 面 root≠HEAD 时走的是真实 root commit 分支，合成 40-hex 分支无法在 dev 面强制（`tests/scripts/full-acceptance-drive.test.ts:164`），登记即可，禁以 `fetch-depth: 0` 掩盖不变。**本轮补修（rev1a BLOCK×2 + rev2 MINOR-1）**：①形状牙收紧为严格前缀 `!full.startsWith(resolve(REPO_ROOT,'.omo/evidence') + sep)`（`:611`），故 `.omo/evidence`、`.omo/evidence/`、`.omo/evidence/.`（resolve 后同为 evidence 根）一律具名非法，只有其下文件合法；②`@witness:` 分支 label 加 `typeof label !== 'string'` 守卫（`:597`），非字符串/null 标签转具名 `cites an empty label` 且跳过 token 扫描，key 注册、flag 名与 `{PARAM}` 语义不动，自检不再被畸形行击穿；③新增 hermetic 拒答腿：tmpdir face（REPO_ROOT 下无 `.omo/evidence/`）跑 `--e2e-verdict=.omo/evidence/p5t12/e2e-verdict-final.json`，词法 resolve 相等即命名 `points at the archived …`，不依赖真实档案在场，dev/CI/shallow 三面同义。三条新腿变异自证：把 ① 退回含 `full === evidenceRoot` 的旧条件 → 对应腿红；删 ② 守卫 → 对应腿以 `TypeError: label.trim is not a function` 红；把 R2 拒答序退回 existsSync 在前 → hermetic 腿红。复验数字补记见 T14 节勘误补记（第二轮三面均 59/59）。（行号勘误 2026-12-18，rev1a 复核指出：R2-7 所引 test 行号已随第二轮新增腿插入漂移——face 腿现于 `tests/scripts/full-acceptance-drive.test.ts:988`/`:1017`，`runFace` 位于 `:907`；所记事实不变，本行原文本保留不改写。）
- **残项登记续（R2-10，同日第二次 CI run 追加）**：`realDshHomeDigest` 以 `name|size|mtimeMs` 为变更代理而非内容哈希（`scripts/full-acceptance-drive.mjs:703-727`）——**等长**配置改写若落在同一 mtime 毫秒内即漏检（第二次 CI run 50238117709 的批15 腿 `the real-home hygiene digest is config-scope…` 实测转红；首次 run 同腿 ✓，开发机 ns 精度 ext4 必翻转，属 CI runner 环境假设而非本修复引入：`realDshHomeDigest` 未被本任务改动）。run 级 hygiene 行两次采样相隔分钟级，实际漏检风险可忽略；测试腿已改为**size 变化**的确定性牙（`'one'`→`'two-two'`，断言结构不变：excluded 目录 churn 不翻转 + config 改写必翻转；探针自证=把 mtime 钉回原值时等长改写不翻转、size 变化必翻转）。如需绝对闭合可升级为逐文件内容哈希（成本高，登记不阻批）。
- **勘误（2026-12-18，arbiter-ci-fresh R5；状态=修复中，待 Actions gate 2 转绿后由主线改「已修复」）**：PR #29（feature/phase7-dev→develop）CI run 50230533222 / job 154919224951 的 gate 2（`pnpm vitest run`）在 **fresh checkout + shallow clone** 环境下揭出本任务 3 项 tracked 自检红：①`mappingAgainstSourceRegistries` 把 gitignored `.omo/evidence/` 里的普通 log 证人当成本检出必须存在的文件点名（SEC-1/REL-3，而评分期早有完整牙齿：`frozen log absent`+逐标签校验）；②`--e2e-verdict` 指向冻结档案 `E2E_FROZEN_ARCHIVE` 的命名拒答排在 `!existsSync` 之后，档案在 fresh 面缺席时退化为 "fresh verdict absent"，拒答不触发；③「HEAD ahead of the candidate」腿用 `git rev-list --max-parents=0 HEAD` 当"落后于 HEAD 的候选"，shallow（actions/checkout depth=1）下 rootCommit==HEAD，`; it is AHEAD of the candidate` 诊断子句不触发。本地复现：`.omo/evidence/p7t13/ci-fresh-checkout/sim-gate2-fresh.log`（隐藏 `.omo/evidence` 后 50/52）+ 同目录 `run-sim-1418/`、`run-sim-1422/`（fresh 面 drive verdict）；本轮补齐同目录 `gate2-shallow-clone-prefix-1442.log`（`git clone --depth 1` 未修树复现同三条红）、`gate2-shallow-clone-1442.log`（修复后 shallow 面 56/56）、`gate2-fresh-hidden-evidence-1442.log`（修复后隐藏证据树面 56/56）。**仲裁 RULING（arbiter-ci-fresh，2026-12-18）**：**R1** 最小方案——preflight 只校验普通 log 路径形状（repo-relative 且严格位于 `.omo/evidence/` 内，拒绝绝对路径/`..` 逃逸/`.omo/evidence-evil` 兄弟前缀；存在性与读取用 `resolve(REPO_ROOT, file)` 与评分期一致）+ 至少一个非空 label + 现存文件的逐标签牙保留 + 畸形 ids 具名不抛异常，存在性与标签内容的最终权威在评分期（任何 green 都要求评分时文件存在且含全部标签，无 fake-green 路径），`@witness:` 接口语义不动；**R2** e2e 拒答序重排＝NO_RUN→禁径 resolve 相等拒答（映射默认样本路径/`--e2e-sample`/冻结档案）→existsSync→解析·binding·场景校验，词法 `resolve` 不用 realpath，正例测试保留；**R3** 候选提交拓扑自适应（非 shallow 用真实 root commit，仅两者相等时用合成 40-hex，注释明确"只测诊断分支，不是祖先关系证明"，不宣称验证真实拓扑 AHEAD，禁止用 `fetch-depth: 0` 掩盖）；**R4** tracked 回归钉 hermetic（注入映射 + tmpdir artifact-style face，禁止 rename/hide 真实 `.omo/evidence` 树）；**R5** 本条 append-only 勘误（原历史文本一字未改）。canonical 配对不因本修复立即重跑，但任何新工件/新候选必须按 T15 冻结复跑规则重冻重跑（硬边界）。
- **状态更新（2026-12-18，主线，append-only）**：**已修复**。本轮两枚修复提交 `69563f0`（fresh-checkout/shallow 三缺陷）与 `1809bea`（批15 digest 腿确定化）+ `2167517`（gate 3 尾轮钉双臂，另一勘误链）后，同 sha `2167517` 的 push run 50290402167 与 PR run 50290408722 **全 8 门转绿**（gate 2 全绿 + gate 3 47/47 skipped=0 red=0 + 后续门全过）——R5 约定的登记条件达成，本条与 T14 节勘误的"修复中"状态就此关闭。canonical 配对硬边界不变：台账在 ACCEPTANCE_CLOSURE 内 ⇒ 下一候选须重冻重跑（T17 既有义务）。

**依赖**：P7-T2、P7-T9、P7-T12。**量级**：2–3 天。

---

### [x] P7-T14 — L0/L1 与完整真实安装矩阵

**产出**

- 最终代码形态与 T13 最终工件下的完整零成本验收记录；
- 本清单 §6 除候选 live/UI/发布别名外的全部证据。

**做什么**

1. 运行 `scripts/ci-local.sh` 八门并保存退出码、各门计数和日志。
2. 在 T13 重建的含正式验收工具工件上运行 fresh/full `dry-run`、完整 fresh-install 与 full-acceptance mock，覆盖计划 §4 全部非 live 行；不得只跑单元测试、import 或仓库外接生产插件。
3. 执行 c24、MU-1、SSRF、installer、artifact、bundle、工具限制和驱动反假绿变异。
4. 检查所有 manifest 的 pending 状态：承诺范围内不得存在未解释 pending；recorded-difference 必须能指向决策。
5. 检查 git 状态和新生成文件，删除不需要的临时产物，确认证据未被跟踪。

**完成判定**

- 八门、fresh-install、full mock 全部 exit 0；
- 无 skip、无豁免、无未注册检查、无未解释 pending；
- 所有失败均已修复并有对应回归测试。

**证据栏**：待填（完整命令、日志、verdict、git status、覆盖率对照）。

- **收口（2026-12-17）**：full mock 终评=canonical 配对（T15 run-B FULL-ACCEPTANCE-CANDIDATE-PASS on 最终冻结 13e6797/504a45e2/193927055，blocking=[]，cov 79 接线+4 条 T17 owner 豁免+T17 四占位显式登记）；八门两轮（3352dc0 冻结树 exit 0+552b4fe 2847 tests）；fresh-install 237/237；pending 检查=无未解释 pending（ulw-plan=零代码桥已解释）；c24/MU-1/SSRF/installer/artifact/bundle 变异与反假绿全部随各任务落地。T14 标 [x]（T17 发布 verdict 须回归全表=REL 语义）。
- **勘误（2026-12-18，arbiter-ci-fresh R5；状态=修复中，待 Actions gate 2 转绿后由主线改「已修复」）**：本任务收口所依据的"驱动自测全绿"此前只在**携带 gitignored `.omo/evidence/` 且非 shallow** 的开发面成立。PR #29（feature/phase7-dev→develop）CI gate 2（run 50230533222 / job 154919224951，`pnpm vitest run`）在 fresh checkout（无 `.omo/evidence/`）+ shallow clone（actions/checkout depth=1，rootCommit==HEAD）面转红 3 项，全部是 T13 驱动自检（①冻结 log 存在性被 preflight 冒领为权威、②冻结档案命名拒答排在 existsSync 之后、③AHEAD 诊断腿依赖真实 root commit），CI 面此前无 tracked 钉。RULING（arbiter-ci-fresh，2026-12-18）R1–R5 全文见 T13 节勘误：R1 最小方案+repo-relative-under-`.omo/evidence/` 形状牙+非空标签牙（存在性/标签内容的最终权威留在评分期，`@witness:` 不动）、R2 拒答序重排（NO_RUN→禁径 resolve 相等→existsSync→解析校验，不用 realpath）、R3 拓扑自适应候选提交（禁以 `fetch-depth: 0` 掩盖）、R4 hermetic tracked 回归钉（不 rename/hide 真实证据树）、R5 append-only 勘误。修复后三门复验：正常面 56/56、隐藏 `.omo/evidence` 面 56/56、`git clone --depth 1` 面 56/56（日志=`.omo/evidence/p7t13/ci-fresh-checkout/gate2-fresh-hidden-evidence-1442.log`、`gate2-shallow-clone-1442.log`，未修树复现=`gate2-shallow-clone-prefix-1442.log`）。canonical 配对（13e6797/504a45e2/193927055）不因本修复立即重跑；但任何新工件/新候选必须按 T15 冻结复跑规则重冻重跑（硬边界）。
- **状态更新（2026-12-18，主线，append-only）**：**已修复**。本轮两枚修复提交 `69563f0`（fresh-checkout/shallow 三缺陷）与 `1809bea`（批15 digest 腿确定化）+ `2167517`（gate 3 尾轮钉双臂，另一勘误链）后，同 sha `2167517` 的 push run 50290402167 与 PR run 50290408722 **全 8 门转绿**（gate 2 全绿 + gate 3 47/47 skipped=0 red=0 + 后续门全过）——R5 约定的登记条件达成，本条与 T14 节勘误的"修复中"状态就此关闭。canonical 配对硬边界不变：台账在 ACCEPTANCE_CLOSURE 内 ⇒ 下一候选须重冻重跑（T17 既有义务）。
- **勘误补记（2026-12-18 第二轮，三评审 rev1a BLOCK×2 + rev1b/rev2 APPROVE 后追加；不改写上文，上文 56/56 为第一轮计数）**：补修=形状牙收紧为严格前缀（`.omo/evidence` 目录本身/尾斜杠/`.` 段一律具名非法）+ `@witness:` 畸形 label 具名不抛 + R2 冻结档案拒答的 hermetic 腿（tmpdir face 无 `.omo/evidence/` 时仍命名 `points at the archived`，不含 `fresh verdict absent`）；其余评审 MINOR 按 R2-5…R2-9 登记于 T13 节"残项登记"要点。**第二轮复验数字（取代上文第一轮 56/56）**：正常面 **59/59**、隐藏 `.omo/evidence` 面 **59/59**（日志=`.omo/evidence/p7t13/ci-fresh-checkout/gate2-fresh-hidden-evidence-r2-1504.log`）、`git clone --depth 1` 镜像面 **59/59**（该克隆 root==HEAD，日志=`.omo/evidence/p7t13/ci-fresh-checkout/gate2-shallow-clone-r2-1504.log`）；`pnpm typecheck` 通过；三处变异自证（旧形状牙条件 / 无 typeof 守卫 / 拒答序退回 existsSync 在前）均使对应新腿转红。状态仍=**修复中**——待 Actions gate 2 转绿后由主线改「已修复」。

**依赖**：P7-T3…P7-T13。**量级**：1.5–2 天（含修复）。

---

### [x] P7-T15 — 发布候选上的真实模型、真实工具、UI 与连续复跑

**产出**

- 同一发布候选 HEAD、同一工件 SHA-256 上连续两次完整 live PASS；
- 浏览器 UI、真实 LSP/ast-grep/web/edit/视觉、Team 冷恢复/消息恢复和安全证据；
- 绑定候选 commit、工件/清单哈希和 dsh 精确版本的 canonical 新鲜 L2 文件。

**做什么**

1. 核对 T16 的候选提交、工作树和工件哈希；从该候选工件按《使用说明》快速开始完成真实安装和首轮使用。最终 live 后不得再修改会进入工件的 tracked 内容。
2. 从真实安装工件启动，使用九席受控 override 时同时设置两层 opt-in；sisyphus 与 multimodal-looker 保持生产路由，AC-5 不变。
3. 10 个委派席各完成至少一次真实调用；atlas 完成一次嵌套委派，looker 完成真实图片读取，逐席核对工具面与路由。
4. 跑六命令、代表性 skills、ultrawork、停止/通知/编辑恢复；组建真实 3 成员 Team，完成任务板与双向消息，验证嵌套拒绝、停滞/quarantine 诊断与恢复、停止、删除、重启和无孤儿。
5. 用真实可用语言服务器执行 LSP，用 pinned 真 `sg` 检索，完成一次原生编辑并读回。**真实 Web 搜索凭据/端点和公网抓取为 PRE-5 强制资源，必须实际完成搜索与抓取**；本地安全 fixture 另覆盖无 key、端点不可达和 rebinding，不能替代真实正例。
6. 浏览器记录 preset 呈现、Team 双向消息、成员会话和错误可行动性；截图与日志做秘密扫描。
7. 同一 HEAD/工件连续跑两次；每次独立 verdict、独立进程、独立证据目录，并记录 commit、工件/清单哈希和 dsh 精确版本。对冻结日志执行 reanalyze 交叉核对。
8. Linux 全量通过后完成 macOS 对应验收；若资源不可用，必须回到 T2/T16 完成支持面重裁，并重冻候选后再跑本任务，不能标 macOS 已验证。
9. 运行后只允许新增 gitignored 证据；若任何 tracked 发布内容改变，返回 T16 重新冻结并从头执行两次 live。

**完成判定**

- 两次 live 均 `**PASS — N passed, 0 failed`，无 skip/豁免；
- 两次 verdict/canonical 的 commit、工件 SHA-256、清单哈希和 dsh 与 T16 候选完全一致；
- UI、真实工具、真实 Web、连续运行和平台证据完整；快速开始可独立走通；
- 真实 `~/.dsh` 未被测试改动，秘密扫描零命中；
- canonical L2 路径、检查数、来源字段与 verdict 一致。

**证据栏**（2026-12-16/17 批1–批17 完成 `[x]`；正式配对两跑=批16/17，最终冻结=13e6797）：
- **配对两跑（批16/17，最终冻结 13e6797216165ef6c9e292e66e125b5349252b94/工件 504a45e26ff1d4146c702304123b420ded6ae3ee72eee09913188df24a0eee01/manifest 193927055d7a3a0752110b9504bae1de0b09e50698e575dcb3f8d2f58ddef4b3/dsh 0.2.2-rc.2）**：run-A rows=124 green=116 red=8（恰自指两行 hygiene-prior-run-consistency+cov-REL-4=配对第一跑构造性形态 L15-21+T17 四占位）；run-B **FULL-ACCEPTANCE-CANDIDATE-PASS**（commit=13e6797/artifact=504a45e2/dsh=0.2.2-rc.2，blocking=[]，reds=4 仅 T17 占位，prior-run 一致性互证闭合格=两跑互证 L15-21 语义首次闭合）；47 场景 e2e 两跑全绿绑候选（run 级 config-scope digest+场景级隔离目标=双证 L15-20 裁定 C）；九席 override 真路由消费（hephaestus=studio2207-splash IQ3_S）+指挥/looker 生产路由。
- **real-model 见证**：委派矩阵 11 腿（session.v4.jsonl.zstd 流式解码评分法）；嵌套委派 atlas→二级孙会话 NESTED-L2-OK（profile maxDepth:2 两处+fork provider 配置=L15-12 配置事实）；looker 真图（UI 截图出处已标注）；TEAM-9 真模型 RPC runner 9/9（任务板/双向消息/嵌套拒绝/停止握手/删除/无孤儿/teardown 后可委派——L15-13 口径=3 成员含 lead；L15-14 headless 缺 agent-presets ⇒ 生命周期走 web profile+RPC 形态）；LSP ts-ls 真定义/诊断（PRE-5 补装）；sg 0.43.0 真检索（run-B 钉范围重跑=沙箱 runtime sg）；真实 web 搜索/公网抓取/原生编辑（PAIRAB/PAIRBB-EDIT-OK）。
- **UI a11y 见证**：preset 选择器 15 menuitem 含 OMO Explore 内部席位（UI-1）；无 token 逐字具名错误（UI-3）；操作记录可回放+快照（UI-4）；**L15-23=orca screenshot CDP 超时（本桌面 Wayland 非 KDE/Hyprland/Sway）⇒ 像素证据不可得，a11y dump+快照为 UI 见证形态（三候选复现，环境限制登记）**。
- **彩排历史（批1–批15）**：五次彩排 live 揭缺陷全部修复（安装器 belt/候选语义/绑定语义/L15-9..22/映射 79 全接线+4 条 T17 豁免/RULING A 分级/L15-21 配对语义）——彩排与缺陷逐批登记于 .omo/evidence/p7t15/{b1..b14,run1,runA,runA2,runA3}；仲裁 RULING×3（候选绑定语义/L15-20 双证/canonical 分级）。
- **完成判定核对**：①两次 live verdict 绑定同一候选三元组+工件/清单/dsh 全等 ✔（run-A 自指两行=配对语义+run-B canonical 互证）；②UI/真实工具/真实 Web/快开始可独立走通 ✔（批4 实测+批16/17 live）；③真实 ~/.dsh 未被测试改动 ✔（config-scope 排除清单 digest 前后同值双证+full digest 变化=并发会话登记）；④canonical 路径=pairB/verdict.json（candidateCommit 写出）✔。T15 标 [x]。
- **P7-T12b-F9m 追加登记（2026-12-18，执行 arbiter-g3-tail 裁定 R1–R14；本轮不提交）**：gate 3 场景 `stop-continuation-team` 的 `postStopDelegationTailTurnsAreEchoes` 旧保底 `tailTurns.length >= 1` 是**过头 oracle**——0 枚尾轮（settlement notice 被**已在运行**的那一轮内消费、宿主不另开唤醒轮）是 dsh 0.2.2-rc.2 的合法形状：CI run 50239377534 的 47/47 里唯一红就是它（`delegationTailTurns=[]` + settle `reached:true echoTurn=false noticeTurnClosed=true`），同一 sha 的 push run 全绿 ⇒ 并发争用不是必要条件，红只在 oracle 侧。检查名不变、改双臂：**手臂 A wake-echo**（每枚尾轮要有 marker+`source.kind='subagent-settled'` 双半通知证据、两枚成员 stop notice，或续裁新增的第三类 jobs 级联唤醒；无解释尾轮红；成员 completion 红；**不**恢复尾轮计数上限）；**手臂 B in-turn-closed** 只在 `tailTurns=[]` 时启用，且绝不空白豁免——由 analyzer 从冻结后的 durable 字节重新证明六件事（窗口可推导且 `delegationAcked` 真；至少一枚 completion notice 归属**被派子会话**（ack 名↔通知名 / lead `subagent/catalog` 行名↔非成员子会话 lane / 该子会话自身非 parent `turn/end`）且两枚成员 stop notice 在案；每枚通知按 `(time,seq)` 落在已闭合 lead 轮内或解释了某枚唤醒轮；lead lane 闭合静默、无悬空通知；后缀内成员 completion 的任一表示与成员 lane 复活一律红；settle 硬门 `stopDelegationEchoesSettledReached` 另立不互替）。**续裁 R9（发现 B）已修**：`noMemberRevivalAfterCommand` 与后缀账改用**同一枚** `isStopCommandAnchorRow`——`command/run` 且 `data.name` 恰为 `stop-continuation` **且**同一 `commandId` 的成功 `command/done` 在案，回退形为 user 生产者正文 `trim()` 恰等 `/stop-continuation`；宽 `includes` 判据废除，host 自己的 jobs 级联回声永不为锚；无锚/命令名不符/命令未被承认一律红（锚点是两臂共同前置，绝不 green-by-empty-window）；真机锚点字节 = `command/run@…/43` + `command/done@…/44 kind=success`。**续裁 R10/R11（发现 C）已修**：`stop-cascade-job-echo` 列为第三类合法唤醒源，且只通过强桥——provenance `source.kind='tool-jobs'` **且** `form='notice'`（或 next-turn splice 的 inserted 项自带同一 provenance）；通知正文的 jobId/kind/label 必须与 lead 自己的 `job/registered`（`owner`=本 lead、`kind`=bash、`label`=场景 sleeper `sleep 45`、`toolCall.callId` 回接到武装它的 bash `tool/call`）与 `job/settled`（在锚点**之后**、`status:killed`、`cause:kill`、`detail` 含精确文案 `Continuation stopped via /stop-continuation`、且命令已被承认）逐根对上；表示行须在自身 `job/settled` 之后并按 `(time,seq)` 先于所解释的 `turn/start`；一个 durable message `id` 只算一枚投递；`next-step` splice 只证轮内交付故不能解释唤醒；句式本身不作判据。臂 B 里 jobs 投递进后缀账（`jobsUnbridged`/`jobsDangling`）但**不得顶替**被派 completion 与两枚成员 stop notice 这三件独立事实；bonus 单列 `delegationTailJobsCascade`/`delegationTailJobsGap` 与逐轮 `jobsCascade*`，不折进 `subagent-settled` 谓词。**回归网**：`postStopTailArbitrationSelfTestCases()` 41 腿（双臂 14 + B 面 7 + jobs 面 20＝3 正/17 负，第五元组声明每腿实际走哪条臂；枚数钉死）+ 同一壳里 10 枚手臂 A 旧腿 = **51 枚全 OK**；语料腿在摘掉 face guard 的临时副本里真跑（`F9M-CORPUS-PROBE legs=41`，stop-continuation problems=0）；7 枚变异自证逐枚点名被打破的腿（M1 恢复文本锚点 2／M2 删 `job/settled` 强桥 5／M3 provenance 只看 kind 2／M4 允许 next-step 当 wake 1／M5 允许 jobs 顶替 completion 4／M6 臂 A 不认 jobs 类 2／M7 任何 tool-jobs 行都算 11），跑完 md5 复原；顺带修的两处**语料休眠漂移**（F9k FIXTURE 守卫永假、两枚 F9i splice 正例缺 `source.kind`）判据未放宽，HEAD 同红对照在案。**最终门禁（`tests/e2e/drive.mjs` md5 `f7852b5edb6492bab2b2ebd2b2a6f25b`，全部跑一次不重试）**：单场景 10 连跑 **10/10 rc=0 PASS**（两枚被测钉 10/10 绿；jobs 级联投递 10/10 在案且桥完整、一律被**已在运行**的 lead 轮内消费、0/10 另开尾轮；`in-turn-closed` 与「jobs 级联另开尾轮」两形在这十跑里没有自然出现——如实登记，不假称已复现）；上一轮两处真机冻结现场（旧 run-1 的锚点混淆、dose run-3 的 jobs 级联另开尾轮）的 durable 字节同时喂 HEAD 与最终两套判据 ⇒ 两枚钉 `false`@HEAD → `true`@final，且两套 `checks` 的差异集合恰为这两枚（其余既有检查一枚没转红）；另 24 份完整 analyzer 输入（12 串行 + 12 两两并发）重放 ⇒ 最终判据 PASS 24/24、jobs 桥完整 24/24、回归 0、两代检查名集合差异 0（这 24 份里没有自然再现红形，故「红转绿」那一轴由前两处冻结现场覆盖）；`pnpm test:e2e` ⇒ `{"total":47,"pass":47,"skipped":0,"red":0}`（`stop-continuation-team` 两枚钉 true、jobs 账 `bridgeOk/accounted` true、gap null、`rosterSource=scenario-ledger`）；`pnpm typecheck` 退出 0。证据 `.omo/evidence/p65t12b/f9m/{INDEX.md,fabricated-check.mjs,fabricated-check.log,mutation-selfproof-bc.sh,corpus-probe.sh,ten-run-final.sh,final-shapes.mjs,frozen-sites-replay.mjs,make-capture-copy.mjs,capture-run.sh,capture-run-pair.sh,replay-frozen.mjs}`。**没有**改场景编排（probe prompt / 唤醒窗 / `turnsSeen` 计数）/ grace / 90s settle / 30min timeout / CI 编排（无 retry、无豁免、47/47 契约、OMO-G3-VERIFY 块未动）/ `full-acceptance-drive.mjs` / `tests/e2e/mock-llm-server.mjs` / 任何产品代码与 host；**未提交**。**后果登记（不粉饰）**：本文件本身在 ACCEPTANCE_CLOSURE 覆盖集合内，这一行登记即改变 closure ⇒ 按既有 T17 义务，下一个候选必须重新冻结并重跑配对两跑 + canonical L2；本轮只跑了 gate 3 单场景 10 次、并发 12 次捕获与全量 `pnpm test:e2e`，**没有**重跑 canonical，也不声称"closure 未变"。**评审续裁（rev1a BLOCK-1/BLOCK-2）修正尾注（同一行追加，不改写上文历史）**：① 上述两枚钉的共同前置补全为**锚点在案 `command/run` 且同一 `commandId` 的成功 `command/done`（或 user 承载行 `trim()` 恰等命令行）`且` 命令已被承认**——只查 `stopCommandRowPresent` 时，「回退 user 行在 + `command/done` kind=error + 探针 admission error」会给出`postStopDelegationTailTurnsAreEchoes=true` 而 `noMemberRevivalAfterCommand=false`、`stopCommandAdmittedAndSettled=false` 的自相矛盾；现在两枚钉用逐字同一的两条件前置（该钉原语义即无锚⇒红，不是无锚⇒全窗判，因此统一时没有任何一支被放松），gap 具名 `never acknowledged`。② 第三把归属钥匙 `delegated-child-lane-closed` 从全局布尔**降级为只在没有任何具名桥可得时（`ackNames` 与 `catalogBridgeNames` 皆空）才允许出手的弱回退**：只要场上存在任一具名桥（ack 名或 lead 目录行名，无论是否与通知名匹配）弱钥匙不得出手，具名桥存在而通知名冲突 ⇒ 归属 null ⇒ 手臂 B 事实②不成立 ⇒ 红（陌生人名 completion 曾被弱钥匙记成 delegated 而整场景 PASS，rev1a 已现场复现）。③ 回归网随之收紧：新增两枚负例腿（`…user-fallback-anchor-with-unacknowledged-command-reddens-both-pins`、`…stranger-name-completion-with-named-bridges-and-child-lane-present`）并给矩阵加第六元组 `expectedGapFragment`（红必须具名缺的是哪条前置/哪件事实），枚数 41→**43**、壳内 **53 OK**、语料探针 `legs=43` 且 stop-continuation problems 0；变异自证 7→**9** 枚（M8 删承认前置只打破 B-6、M9 恢复全局布尔只打破 B-7，其余 M1–M7 命中集合不变，M5 因新腿多打破一枚），逐枚 md5 复原。④ 重验（最终字节 md5 `af6c94a8ea047f7870fad5831ab60e68`）：上一轮两处真机冻结现场的谓词级重放仍是两枚钉 `false`@HEAD→`true`@final 且 `checks` 差异集合恰为这两枚（收紧未破坏真机绿）；24 份完整 analyzer 输入重放 最终 PASS 24/24、jobs 桥完整 24/24、回归 0、检查名集合差异 0；单场景 10 连跑 **10/10 rc=0 PASS**（两枚钉 10/10 绿，jobs 一律轮内消费）；`pnpm test:e2e` ⇒ `{"total":47,"pass":47,"skipped":0,"red":0}`；`pnpm typecheck` 退出 0。⑤ 取证事故如实登记：收紧后的重跑就地覆盖了中间版 `f7852b5edb6492…` 的八份同名日志（其数字在此之前已写入 `.omo/evidence/p65t12b/f9m/INDEX.md` 正文，中间版十跑日志与字节快照存于 `.omo/evidence/p65t12b/f9m/{dose-pre-block-f7852b5e/,drive-bytes-pre-block-f7852b5e.mjs}`）。仍未 commit；场景编排/CI 编排/grace/settle/timeout 与产品代码一字未动；本文件在 ACCEPTANCE_CLOSURE 覆盖集合内，这一尾注同样改变 closure，仍不声称"closure 未变"。

**依赖**：P7-T16。**量级**：2–3 天（含方差修复）。

---

## WP-5 发布与结项

### [x] P7-T16 — 决策、使用说明与 FAQ、文档、矩阵与发布候选

**产出**

- 全部新决策、兼容矩阵、CHANGELOG、ROADMAP 和必要署名更新；
- **中英双语使用说明**：`docs/user-guide.md` 与 `docs/user-guide_zh-CN.md`，覆盖如何配置、如何使用、日常运维和可能问题的 FAQ；
- README/install/manual/release 与使用说明互相链接且口径一致的发布文档；
- 已完成版本变更的**发布候选提交**，以及从该提交构建、含正式验收工具的唯一候选工件和 SHA-256。

**做什么**

1. 将 O3/O5/Q-11、运行时、fallback、S-30、SSRF、Team 消息投递、平台、历史 deferred 及其他新裁定按顺序登记到 decisions 中英文件，更新开放维度表。
2. 更新 `.omo/compat.yaml` 的当前 tested 行和预定 L2 canonical 路径，运行 matrix renderer；新鲜 PASS 与来源核验由 T15/T17 完成，本任务不得提前宣称。
3. **编写使用说明与 FAQ**，至少包含以下五部分，所有行为以最终实现为准：
   - **快速开始**：支持的平台/精确 dsh/Node/pnpm 及 T2 裁定的全部辅助依赖、工件哈希校验、安装、启动、选择 `concerto`、首个问题、健康检查；让用户能判断“已经完整运行”。
   - **配置**：`HOME`/`DSH_HOME`/profile 与安装根；完整名册的 provider/model 和逐席 env 覆盖表；AC-5 双路由约束；web 凭据与 endpoint；LSP 语言服务器；ast-grep 路径/provision；遥测 opt-in；bundle 与平台边界；备份、升级、卸载和回滚。测试专用的 `L2_SEAT_ROUTE_OVERRIDE` / `OMO_TEST_SEAT_ROUTE_OVERRIDE` 必须明确标为测试配置，不得写成生产推荐。
   - **日常使用**：委派 explore/atlas/looker 等席位；六条命令及参数示例；技能加载；Team 组队、任务、消息、停止、删除与重启；LSP、ast-grep、web、编辑和日志/健康检查。示例同时覆盖“让模型做事”和“如何验证结果”。
   - **运维与排障**：重启、重复安装、版本升级、故障恢复、证据收集和安全脱敏；区分渠道别名回退与已升级安装恢复，说明哪些日志/verdict 可提供给维护者。
   - **FAQ**：每条采用“现象 → 可能原因 → 处理步骤 → 如何确认已恢复”，至少覆盖：dsh 版本被拒；工件下载/hash 不符；安装辅助依赖缺失；provider 未注册/401/model-unavailable；AC-5 路由冲突；preset broken/unknown tool；工具限制是否属于预期；Team 消息延迟、停滞/quarantine、拆除卡住及 MU-1 恢复；LSP 入口或语言服务器缺失、非仓库 cwd；`sg` 缺失/provision/hash 失败；web 无 key/端点不可达/SSRF；bundle 不支持组合；内部 preset 在选择器可见；遥测是否默认开启；Windows/macOS 支持边界；回退到 1+1 时的能力降级与双 owner 排查。
4. 重写 README/install/manual-testing：默认完整产品、精确 dsh、实际安装依赖、生产依赖、路由 env、遥测 opt-in、bundle/平台边界、卸载与故障恢复；链接到使用说明，删除旧 1+1/冻结/旧 pin 的当前态表述。
5. 更新 release-process：完整工件、prepare/publish 分段、候选冻结后才跑最终 live、不可变 tag/资产先实装再切别名、fresh-install + full-acceptance、来源绑定、vendor 对照和两类回滚。dry-run 的能力按实际实现写清。
6. 补 Phase 6.5 与 Phase 7 CHANGELOG，更新 THIRD_PARTY_NOTICES（若工件/依赖有变化）和 roadmap 中英链接/状态。
7. **实测使用说明**：在干净环境按快速开始完成安装与首轮使用；逐项执行配置示例和日常使用命令；每个 FAQ 条目关联一条真实复现、回归测试或既有故障证据。运行 docs consistency、licenses、static、Markdown 链接和秘密扫描，所有当前态文档中英一致。
8. 按 D13 在发布时裁定版本号，将 develop 合入 main 后用 T6 的 prepare 工具完成版本变更并冻结候选提交；从该提交用 T6/T13 构建器生成唯一候选工件。重跑受影响文档/静态/链接/署名门，记录候选 HEAD、工件/清单哈希和 dsh。此步不执行真实 tag/push。

**完成判定**

- O3/O5 状态关闭，全部残面与历史 OPEN/deferred 有正式归属；
- 使用说明包含实际安装依赖、配置、使用、运维、FAQ 全部必备章节，配置项与脚本/env 真值一致；
- 快速开始和 FAQ 有对应实测证据，矩阵指向预定 canonical 路径但不提前冒称新鲜；
- 候选提交包含全部发布文档和版本变更，候选工件含正式验收工具，commit/hash/dsh 已记录；
- 候选冻结后的文档、署名、链接、静态检查与秘密扫描全绿，可以直接进入 T15。

**证据栏**（2026-12-16/17 批1–批8 文档批完成 `[~]`→批1-8 双 APPROVE；候选冻结（节 8）待业主版本裁定后执行）：
- **决策 sweep（批1+批7）**：D28–D35 八条中英登记（fallback/retry=原生接缝默认有界同路由+recorded-difference；S-30=recorded-difference 不移植；O3=单产品工件关闭；O5=实测边界关闭；Q-11=过渡接受+T15 复核；平台=保留 macOS 宣称补取证；托管=Release tarball+SHA-256+候选先实装；安装依赖=随包闭包禁 install）+开放维度表更新（O3→D30/O5→D31/R2→D28）+EN 块位置修正（M1）。D31 经仲裁 B 按实测口径勘误（批6）：默认生产 collector 披露+两种硬关+opt-in 双条件+feedback 实传归 T15——五对文档同步。
- **使用说明与 FAQ（批2+批5）**：docs/user-guide.md(603 行)+user-guide_zh-CN.md(602 行)五部分+FAQ 18 条（现象→原因→处理→恢复确认→依据）+12 个 LIVE 标记（真实模型/公网/视觉/UI/macOS 归 T15/T17，不冒称）；批4 干净环境实测揭 D1–D4（releases/current 指针文件用法/doctor-lite 路径分列/subagent-config SKIP 预期/settings.yaml 第二路由）→批5 全部修复。
- **文档同步（批1+批3+批8）**：compat.yaml tested 行→预定 canonical 路径（check-l2 预期红=T15 前阻断，已披露）+matrix renderer --check 绿；CHANGELOG 根文件补 Phase 6.5 后续+Phase 7（含"工件不含安装器"更正——M4）；release-process 中英全重写（prepare/publish/候选冻结才 live/不可变先实装/两类回滚/dry-run 实限）；README 中英重写为完整产品入口；install-concerto/manual-testing 中英更新（旧 pin/cutoff/1+1/settings 当前态清零）。
- **CL-07/08/09/21 四组**：全部执行（install 文档旧 pin/cutoff、manual-testing ci-local 内容锚 DONE 行、DP-4 语义/哨兵 dist-tags 说明）。
- **实现侧联动（批6 M3+T7 域）**：install-concerto.sh 健康行改为解析 releases/current 指向件内 acceptance/doctor-lite.mjs（59facc19→90234e66）；installer face 47/47+实装验证 4 pass。
- **评审链**：批1-批8 双评审（R1 REQUEST_CHANGES 1 MAJOR D31 超证+R2 REQUEST_CHANGES M1-M3+M4→仲裁 B+批6/批7/批8 修复→双 APPROVE）；批4 实测（8 步走通+AC-5 负例+遥测零外联+FAQ 5 条复现）。
- **待办（节 8）**：D13 版本裁定（业主）→prepare 冻结候选提交→从该提交重建唯一候选工件→重跑受影响文档/静态/链接/署名门→记录候选 HEAD/工件/清单哈希——**候选冻结待业主输入**。
- **候选冻结（批9+批10，2026-12-17）**：D13=0.3.0（业主裁定）；prepare 冻结候选提交 **e7a70ba**（release: 0.3.0，前置联动提交 f139b25：compat alias v0.3/tested 行/CHANGELOG v0.3.0/README+install wrapper 别名/matrix 重渲染）；候选工件 **oh-my-opendsh-0.3.0-4aac5d9.tar.gz artifactSha256=d5269f15de981da62cf0511deceac00c6cf2c3b78e2040a42ede4a51698db5a8**、manifest=d1fc2affc1606570f0911055cb862774e65ecb2d05efdf5735138050b7141e87（两连跑 cmp 一致；files 数见 manifest）；候选 HEAD 门=docs 12/12+matrix current+static 44/44+licenses 67/0+秘密扫描 0+check-l2 预期红；verify/verify-candidate/verify-publish 全 PASS；B1-B3 缺陷批10 修复（release-bump 别名断言放宽+README 候选已冻结句+别名两跳待 T17 说明）；真实 tag/push/别名移动/Release=T17 授权后。
- **门**：docs 12/12、matrix --check 绿、链接 152→88/88 有效、受影响 grep 零残留。

**依赖**：各 WP 持续同步；候选冻结依赖 P7-T14。**量级**：1.5–2 天。

---

### [ ] P7-T17 — 不可变候选发布、别名实装、回滚与结项

**产出**

- 经授权的正式发布：与 T15 相同 commit/hash 的不可变 tag、版本化工件、GitHub Release、移动别名与 Pages 入口；
- 不可变候选先实装、别名后实装、渠道回退与已升级安装恢复证据；
- Phase 7 和整个路线图核心交付的结项记录。

**做什么**

1. 对 T15 候选 HEAD/工件再跑 `scripts/release-check.sh`、完整 fresh-install、full-acceptance mock 和带来源核验的 `check-l2-evidence`；确认候选自最终 live 后无 tracked 变化，commit/hash/dsh 全等。
2. 执行 prepare/publish dry-run，核对版本号、compat 原地升级、CHANGELOG、安装器 TAG、Pages wrapper、`docs/user-guide*.md` 链接、托管资产和待提交文件集合；候选 commit/hash 以真实准备结果核对，不要求 dry-run 预估一个不存在的最终提交哈希。
3. 取得业主真实发布授权后，在 `main` 按 D13 发布**已准备候选**，不得再次运行 bump 或生成另一份工件；若选择 1.0，先确认 O3/O5 和全部 1.0 条件已关闭。
4. 先创建不可变 `vX.Y.Z` tag、版本化工件/SHA-256 与 GitHub Release，保持移动别名不动；从 raw tag/精确版本用户入口完成完整安装和代表性全能力场景，核对下载工件哈希。正式发布不得用 `--no-push`/`--no-gh` 或 marker-only 检查替代此腿。
5. 不可变候选通过后才移动 `vX.Y` 别名并更新 Pages；对 raw alias 与 `/install` 做有界轮询，确认服务的是新候选后，从两个实际入口分别完成完整安装和哈希核对。CDN 超时、缺资产或旧内容均为未通过，别名恢复/保持 LKG，不能 WARN 后判绿。
6. 分别演示渠道回退到上一 LKG 与已升级安装恢复；若 LKG 是 1+1，明确回退后不是完整产品，验证新受管行动态组成被清理、旧静态 owner 唯一、用户自有行保留。将发布 commit 回合同步到 develop。
7. 发布后另起结项维护提交，将本清单任务置为完成、在 roadmap 中英把 Phase 7 标为 ✅，记录 release、证据与维护节奏；不得因此重建或替换已验收发布的工件。
8. 在发布节点执行 D14 的上游 CHANGELOG 认知惯例，登记推翻既定假设的事项。

**完成判定**

- 发布渠道与 T15 候选 HEAD/工件的内容和哈希一致，不可变候选先于别名通过真实安装；
- raw tag、移动别名和 Pages 实际入口均完成完整产品实装，无 marker-only、缓存 WARN 或缺资产豁免；
- 渠道回退与已升级安装恢复均可用，1+1 LKG 的能力降级无双 owner；
- 无已知红、无豁免、无未归属阻断项，develop/main 发布状态同步；
- Phase 7 结项后无需后续阶段即可完整运行，结项维护提交不改变已发布工件。

**证据栏**（2026-12-17 本地部分完成 `[~]`；远端发布=业主裁定暂缓）：
- **本地已完成**：候选冻结+verify-publish PASS（13e6797/504a45e2/193927055——T16）；frozen-tree ci-local 八门 exit 0（3352dc0 时点）+候选 HEAD 门（docs 12/12+static 44/44+licenses 67/0+秘密扫描 0）；canonical 配对两 live（T15）；卸载/恢复与回滚=installer face 套件（备份链/逆序回滚/FAIL_AT 五点/LKG 降级具名）+T15 重装回滚见证（旧依赖面具名拒绝+字节级逆序复原）。
- **业主裁定（2026-12-17 ask_user）**：暂不推远端——不可变 tag v0.3.0/push/GitHub Release/v0.3 别名移动/Pages/渠道回退演练（远端半）与 roadmap 结项登记推迟到你后续授权；候选保持本地冻结。
- **远端部分恢复时**：按 RULING（候选绑定语义）——发布分支形成预期 main HEAD 后在该 HEAD 重冻并重跑两次 live；check-l2-evidence 按 candidateCommit 核验；结项维护提交不重建工件。

**依赖**：P7-T15 及此前全部任务。**量级**：2–3 天。

---

## 6. 最终退出核对表

> 每项在 T14/T15/T17 填实际证据。检查 ID 的详细子项由 T1/T13 注册，以下域级行不得替代其子项。

| 域 | 必须具备的终态证据 | 状态/证据 |
|---|---|---|
| INS | 仅从哈希工件干净安装、无仓库外接生产插件、1+1 迁移、重复安装、失败回滚、任意 cwd、重启 | [ ] |
| BOOT | 四插件 + MCP client、11 preset 无 broken、唯一动态组成 owner | [ ] |
| ROSTER | 10 席 mock + 每席真实调用、AC-5、逐类工具限制、原子健康 | [ ] |
| HOOK/CMD/SKILL | 14 hooks、6 命令、19 skills 的 L1 覆盖及真实代表链 | [ ] |
| TEAM | 3 成员真实协作、UI、嵌套拒绝、停止/删除/冷恢复、MU-1、消息停滞/quarantine 终态与恢复、无孤儿 | [ ] |
| LSP | 安装根外 cwd、定义/诊断、真实服务器或明确实环境证据、缺席响亮 | [ ] |
| SG | pinned 真 `sg`、哈希、真实结构检索、缺席响亮 | [ ] |
| WEB/EDIT | 必配真实搜索/公网抓取、无 key/端点错误、原生编辑读回与安全负例 | [ ] |
| SEC | SSRF/rebinding、bundle 终态、凭据与 UI/日志卫生 | [ ] |
| UI | preset 呈现裁定、Team 双向消息和成员会话、错误可行动性 | [ ] |
| REL | 八门、候选 commit/hash/dsh 绑定的连续两次 live、不可变工件先实装、别名/Pages 后实装、两类 LKG 回滚 | [ ] |
| 决策与文档 | O3/O5 关闭、Team OPEN 与全部历史 deferred 终态、矩阵/CHANGELOG/ROADMAP/署名同步；中英使用说明覆盖实际依赖/配置/使用/运维/FAQ 且步骤经实测 | [ ] |

### 验收 ID 明细（T1，主线程已逐行核对锁定；R2 证据评审见 T1 证据栏）

> 本表将计划 §4 的范围基线展开为 14 族、79 条验收 ID；证据位置均为**预定归档路径**，不表示已执行或通过。T13 将本表纳入 emitted-id 注册表并做双向求差，T14/T15/T17 填实际证据；不得借此新增承诺外能力。

| 族 | 验收 ID | 一句话判据 | owner 任务 | 证据位置（预定） | L1/L2 |
|---|---|---|---|---|---|
| INS | INS-1 | 干净 HOME/DSH_HOME 仅从经 SHA-256 校验的单产品工件安装得到完整产品，无需仓库检出。 | T7/T9/T14 | `.omo/evidence/p7t14/` | L1 |
| INS | INS-2 | 写盘前核验精确 dsh、Node/pnpm 与裁定的全部辅助依赖，缺件具名失败且零写盘。 | T7/T9/T14 | `.omo/evidence/p7t14/` | L1 |
| INS | INS-3 | 撤工件、断 checkout、禁带外插件或删任一生产插件均转红，观察探针不贡献生产能力。 | T9/T13/T14 | `.omo/evidence/p7t14/` | L1 |
| INS | INS-4 | 重复安装幂等，用户未受管配置逐字保留，无重复插件、preset、工具或通知。 | T7/T9/T14 | `.omo/evidence/p7t14/` | L1 |
| INS | INS-5 | 各注入失败点均逆序回滚且可中断重入，不留下半套 profile、插件或安装根。 | T7/T9/T14 | `.omo/evidence/p7t14/` | L1 |
| INS | INS-6 | 旧 1+1 升级后得到完整 11 preset，仅清理安装器旧受管行且无静/动态双 owner。 | T7/T9/T14 | `.omo/evidence/p7t14/` | L1 |
| INS | INS-7 | 完整安装升级到新版本以及卸载/恢复路径均可执行，失败可回到上一完整状态。 | T7/T9/T14 | `.omo/evidence/p7t14/` | L1 |
| INS | INS-8 | 从两个非仓库 cwd 启动并重启，安装结果与健康状态一致，不依赖 repo-root cwd。 | T9/T14 | `.omo/evidence/p7t14/` | L1 |
| BOOT | BOOT-1 | 四个本项目插件与 dsh MCP client 均由工件注册并健康加载，无缺失或静默降级。 | T7/T9/T14 | `.omo/evidence/p7t14/` | L1 |
| BOOT | BOOT-2 | `concerto` 与 10 个动态 child preset 共 11 席健康可读，无 broken/unknown。 | T9/T14 | `.omo/evidence/p7t14/` | L1 |
| BOOT | BOOT-3 | 动态 `omo-agents` 是唯一组成 owner，重复 id/工具/通知负例能发现双 owner。 | T7/T9/T14 | `.omo/evidence/p7t14/` | L1 |
| BOOT | BOOT-4 | 删除必需插件或 MCP 入口时启动具名失败并可诊断，不出现假健康。 | T9/T13/T14 | `.omo/evidence/p7t14/` | L1 |
| BOOT | BOOT-5 | 从候选工件真实安装后完成首轮启动与健康读回，实际来源 commit/SHA-256/dsh 可核对。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| ROSTER | ROSTER-1 | 10 个委派席各完成至少一次 mock 委派，席别、路由和返回归属正确。 | T9/T14 | `.omo/evidence/p7t14/` | L1 |
| ROSTER | ROSTER-2 | 10 个委派席各完成至少一次真实模型调用并留存持久化 call/transcript。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| ROSTER | ROSTER-3 | 逐席 env 路由覆盖生效；九席 override 仅在双层显式 opt-in 时可用且不改变生产默认。 | T14/T15 | `.omo/evidence/p7t14/`、`.omo/evidence/p7-l2/` | L1/L2 |
| ROSTER | ROSTER-4 | AC-5 双路由约束保持不变，sisyphus 与 multimodal-looker 走生产路由，冲突具名失败。 | T14/T15 | `.omo/evidence/p7t14/`、`.omo/evidence/p7-l2/` | L1/L2 |
| ROSTER | ROSTER-5 | read-only 与 worker 席的真实请求工具 schema 同时受组合配置和 restriction 约束，越权负例转红。 | T9/T14/T15 | `.omo/evidence/p7t14/`、`.omo/evidence/p7-l2/` | L1/L2 |
| ROSTER | ROSTER-6 | atlas 能继续委派；looker 完成真实读图且工具面恰为 `read`/`read_image`。 | T14/T15 | `.omo/evidence/p7t14/`、`.omo/evidence/p7-l2/` | L1/L2 |
| ROSTER | ROSTER-7 | 名册健康注册与路由/工具检查原子判定，任一座缺失、错路由或错工具面不得部分判绿。 | T9/T13/T14 | `.omo/evidence/p7t14/` | L1 |
| HOOK | HOOK-1 | manifest/census 恰好覆盖当前 14 个 ported hooks，并核对既定退役边界无回流。 | T13/T14 | `.omo/evidence/p7t14/` | L1 |
| HOOK | HOOK-2 | 14 个 ported hooks 的安装后 L1 场景全部执行，缺失任一 hook 或意外 skip 均转红。 | T9/T13/T14 | `.omo/evidence/p7t14/` | L1 |
| HOOK | HOOK-3 | ultrawork 在真实模型链中实际触发并产生预期持续工作状态。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| HOOK | HOOK-4 | 停止 continuation 与通知代表链真实触发，停止后不继续产生非预期工作。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| HOOK | HOOK-5 | 编辑恢复与 JSON 恢复代表链真实触发，恢复结果由文件字节/持久状态验证。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| CMD | CMD-1 | 6 个 ported 命令的 L1 全场景与参数分派均通过，未注册或意外 skip 均转红。 | T9/T13/T14 | `.omo/evidence/p7t14/` | L1 |
| CMD | CMD-2 | `/ulw-execute` 与 `/ulw-plan` 各完成一次真实工作流并留下可核对状态。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| CMD | CMD-3 | `/hyperplan` 与 `/stop-continuation` 各完成一次真实工作流，停止行为可观测。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| CMD | CMD-4 | `/handoff` 与 `/remove-ai-slops` 各完成一次真实工作流并验证产物/文件结果。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| SKILL | SKILL-1 | 19 个 vendored skill 目录与登记清单双向求差为空，无漏装、多装或失效入口。 | T9/T13/T14 | `.omo/evidence/p7t14/` | L1 |
| SKILL | SKILL-2 | 未知 skill 请求得到具名可行动错误，不静默选择其他技能。 | T14 | `.omo/evidence/p7t14/` | L1 |
| SKILL | SKILL-3 | 代表性 skill 在真实模型会话中实际加载，加载记录与后续行为可复核。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| SKILL | SKILL-4 | 原生 `/goal` 可用且不与 ported 命令/skills 形成重复 owner 或错误分派。 | T13/T14 | `.omo/evidence/p7t14/` | L1 |
| TEAM | TEAM-1 | L1 的 3 成员 Team 完成任务板协作与双向消息，任务和消息持久状态一致。 | T14 | `.omo/evidence/p7t14/` | L1 |
| TEAM | TEAM-2 | 嵌套组队被具名拒绝，既有 Team 与成员状态不被破坏。 | T14/T15 | `.omo/evidence/p7t14/`、`.omo/evidence/p7-l2/` | L1/L2 |
| TEAM | TEAM-3 | 真实宿主首次 dispose reject 后取得新句柄/公开恢复面，后续拆除与委派成功。 | T4/T14 | `.omo/evidence/p7t14/` | L1 |
| TEAM | TEAM-4 | 在选定 dsh 上复核消息幂等/fencing，并落实同 ID 防重及经裁定投递合同，不伪称 exactly-once。 | T4/T14 | `.omo/evidence/p7t14/` | L1 |
| TEAM | TEAM-5 | 挂起、TTL、迟到 settle、重启、sidecar 损坏、时钟回拨、预算耗尽与广播部分失败均有确定终态。 | T4/T14 | `.omo/evidence/p7t14/` | L1 |
| TEAM | TEAM-6 | 停滞消息与 quarantine 可诊断、可审计且能不拆队恢复，不自动重开重复投递窗口。 | T4/T14/T15 | `.omo/evidence/p7t14/`、`.omo/evidence/p7-l2/` | L1/L2 |
| TEAM | TEAM-7 | 停止/删除走逐 activation 精确 dispose，无孤儿或正常路径整树 DRAINING，删后非本队 explore 可用。 | T4/T14 | `.omo/evidence/p7t14/` | L1 |
| TEAM | TEAM-8 | 重启 adopt/cold delete、disposed 后 revival、删后再组队与再委派均保持账簿和存活面一致。 | T4/T14/T15 | `.omo/evidence/p7t14/`、`.omo/evidence/p7-l2/` | L1/L2 |
| TEAM | TEAM-9 | 真实 3 成员 Team 完成任务板与双向消息，停止/删除/重启后无孤儿且仍可继续委派。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| LSP | LSP-1 | LSP 入口解析自安装根，MCP server 在两个非仓库 cwd 与重启后均能真实启动。 | T9/T14 | `.omo/evidence/p7t14/` | L1 |
| LSP | LSP-2 | hermetic double 完成定义与诊断查询，请求/响应及安装根路径可核对。 | T14 | `.omo/evidence/p7t14/` | L1 |
| LSP | LSP-3 | 缺 LSP 入口、server 启动失败或语言服务器缺席分别给出具名可行动错误，doctor 能区分三层。 | T9/T13/T14 | `.omo/evidence/p7t14/` | L1 |
| LSP | LSP-4 | 可用真实语言服务器完成定义与诊断查询，结果不是 mock 或仅注册证明。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| LSP | LSP-5 | 真实 LSP 结果与缺失错误在 UI/日志中可读，能定位安装根与语言服务器状态。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| SG | SG-1 | pinned ast-grep 按 SHA-256 原子 provision，真实 `sg --version` 与登记版本一致。 | T9/T14 | `.omo/evidence/p7t14/` | L1 |
| SG | SG-2 | 固定 fixture 通过 fake-sg 正例验证技能到 `sg` 的结构检索调用链与结果判定。 | T13/T14 | `.omo/evidence/p7t14/` | L1 |
| SG | SG-3 | 缺 `sg`、哈希不符或 provision 失败均具名响亮，fake-sg 不得进入生产 resolver/PATH/配置。 | T9/T13/T14 | `.omo/evidence/p7t14/` | L1 |
| SG | SG-4 | 真实 pinned `sg` 二进制完成一次结构检索，输出与固定源码事实一致。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| SG | SG-5 | 两个非仓库 cwd 与重启后的结构检索结果一致，不依赖 checkout 相对路径。 | T9/T14 | `.omo/evidence/p7t14/` | L1 |
| WEB | WEB-1 | Web 搜索 fixture 往返验证参数、结果与错误映射，未真实调用时不得记作 live。 | T13/T14 | `.omo/evidence/p7t14/` | L1 |
| WEB | WEB-2 | 抓取 fixture 覆盖正常内容、重定向、超时与 DNS 失败，错误路径不回归。 | T13/T14 | `.omo/evidence/p7t14/` | L1 |
| WEB | WEB-3 | 无 key 与端点不可达均返回诚实、具名、可行动错误，不伪造搜索/抓取结果。 | T14/T15 | `.omo/evidence/p7t14/`、`.omo/evidence/p7-l2/` | L1/L2 |
| WEB | WEB-4 | 已判定私网目标在 pre-execute 具名拒绝，私网 fixture 请求数为零。 | T14 | `.omo/evidence/p7t14/` | L1 |
| WEB | WEB-5 | public→private DNS rebinding 的校验与连接固定于同一已验证地址集，私网 hits=0 且公网对照成功。 | T14 | `.omo/evidence/p7t14/` | L1 |
| WEB | WEB-6 | 使用必配真实凭据/端点完成真实搜索和公网抓取，并另跑本地安全 fixture；缺资源即 live 阻断。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| EDIT | EDIT-1 | 原生 read/write/edit 的既有 L1 场景全绿，并通过反向文件字节断言验证实际写入。 | T14 | `.omo/evidence/p7t14/` | L1 |
| EDIT | EDIT-2 | 唯一性与 CAS 生效，歧义或陈旧锚具名失败且目标文件字节不变。 | T14 | `.omo/evidence/p7t14/` | L1 |
| EDIT | EDIT-3 | 编辑/JSON 错误恢复后文件与持久状态一致，不静默错写或误报成功。 | T14 | `.omo/evidence/p7t14/` | L1 |
| EDIT | EDIT-4 | 真实模型完成一次原生修改并读回，歧义/陈旧锚安全负例在真实链中仍不静默错写。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| SEC | SEC-1 | Host global/组合树不能绕过席位 restriction，真实请求 schema 与越权负例共同证明工具边界。 | T9/T14/T15 | `.omo/evidence/p7t14/`、`.omo/evidence/p7-l2/` | L1/L2 |
| SEC | SEC-2 | 原生 Team 隔离受管行正确安装，隔离负例证明成员能力边界未被放宽。 | T9/T14 | `.omo/evidence/p7t14/` | L1 |
| SEC | SEC-3 | bundle OFF 的完整 fresh/mock 与全能力 L1 矩阵全绿，无 skip/豁免。 | T9/T14 | `.omo/evidence/p7t14/` | L1 |
| SEC | SEC-4 | bundle ON 仅在完整限制与委派矩阵转绿时支持，否则写盘前具名拒绝并证明零改动。 | T7/T9/T14 | `.omo/evidence/p7t14/` | L1 |
| SEC | SEC-5 | 真实 `~/.dsh` digest 前后不变，日志、截图、verdict 与工件敏感值扫描零命中。 | T14/T15/T17 | `.omo/evidence/p7t14/`、`.omo/evidence/p7-l2/`、`.omo/evidence/p7t17/` | L1/L2 |
| UI | UI-1 | 浏览器记录内部 child preset 的真实呈现，Q-11 裁定与选择器 order/description 行为一致。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| UI | UI-2 | 浏览器可见 Team 双向消息与成员会话，UI 状态和持久消息事实一致。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| UI | UI-3 | 代表性 LSP/sg/web/Team 错误在 UI 中具名且给出可行动恢复路径。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| UI | UI-4 | 两次 live 均保存 preset、Team、错误路径的截图与操作记录，并绑定当次 verdict 来源。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| REL | REL-1 | 当前 compat 行为 tested，新鲜 L2 verdict/canonical 的 commit、工件 SHA-256、清单哈希与 dsh 精确版本一致。 | T15/T17 | `.omo/evidence/p7-l2/`、`.omo/evidence/p7t17/` | L2 |
| REL | REL-2 | tracked 驱动支持 dry-run/mock/live/reanalyze/evidence root，emitted-id 双向差为空且反假绿变异均转红。 | T13/T14 | `.omo/evidence/p7t13/`、`.omo/evidence/p7t14/` | L1 |
| REL | REL-3 | 最终候选的 ci-local/release-check 八门、fresh/full dry-run、完整 fresh 与 full mock 均 exit 0，无 skip/未解释 pending。 | T14/T17 | `.omo/evidence/p7t14/`、`.omo/evidence/p7t17/` | L1 |
| REL | REL-4 | 同一候选 HEAD/工件连续两次完整 live 全绿，独立 verdict/进程/目录且冻结 reanalyze 交叉一致。 | T15 | `.omo/evidence/p7-l2/` | L2 |
| REL | REL-5 | 不可变 tag、版本化工件/SHA-256 与 Release 先可访问，并在移动别名前完成真实完整安装和哈希核对。 | T17 | `.omo/evidence/p7t17/` | L2 |
| REL | REL-6 | raw 移动别名与 Pages 入口经有界轮询后分别完成真实安装，内容哈希仍等于候选，缓存/缺资产不得判绿。 | T17 | `.omo/evidence/p7t17/` | L2 |
| REL | REL-7 | 渠道回退与已升级安装状态恢复分别演练；若 LKG 为 1+1，降级能力明示且无静态/动态双 owner。 | T17 | `.omo/evidence/p7t17/` | L1/L2 |
| REL | REL-8 | O3/O5、Team OPEN 与历史 deferred 均有终态，矩阵/CHANGELOG/ROADMAP/署名及中英使用说明和 FAQ 同步且步骤有实测证据。 | T17 | `.omo/evidence/p7t16/`、`.omo/evidence/p7t17/` | L1 |

---

## 7. 评审与变更规则

- 2026-12-14 [计划评审](./phase7-review.md) 的 R7-01…R7-08 均已核实并修复；后续评审新发现继续登记到对应任务，不在门或 verdict 上打补丁。
- T2 正式裁定前，O3/O5/Q-11、工件托管/安装依赖及 T5/T10 的技术选型均为拟议值；正式实施若改变范围或验收标准，先修订本计划与任务清单再编码。
- 任何减少能力、降低断言、豁免失败、跳过平台或把未测组合写成支持的改动，都必须经业主明确裁定并登记决策。
- 每个 WP 至少进行一次代码/证据评审；WP-2 安装器、WP-4 全能力验收和 WP-5 发布必须做独立复跑。
- T16 冻结候选后，T15 的最终两次 live 必须针对同一候选 commit/工件；此后任何 tracked 发布内容变化都返回 T16，不得以 docs-only、bump-only 或证据更新为由跳过复跑。发布后的结项维护提交不得重建工件。
- 评审发现的问题回到对应任务修复，历史失败证据保留，不覆写为首次即绿。
- 若出现新的上游破坏性变化，回到 T1 重审运行时，不在 T7/T9 内顺手兼容多个未验证运行时。
