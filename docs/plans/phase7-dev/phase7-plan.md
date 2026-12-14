# Phase 7 开发计划：完整交付、硬化与发布

> **本目录**：[`docs/plans/phase7-dev/`](./) —— ROADMAP **Phase 7**（Hardening & cadence）的实施计划，也是当前路线图的**最后一个阶段**。
>
> **上游依据**：[ROADMAP（中文）](../../roadmap_zh-CN.md) §4 Phase 7 · [决策记录](../../decisions_zh-CN.md) D7/D9/D13–D26 · [发布流程](../../release-process_zh-CN.md) · [Phase 6.5 计划与关项台账](../phase6.5-dev/) · [Phase 1 vendoring playbook](../phase1-dev/vendoring-playbook.md) · [Phase 2 名册计划](../phase2-dev/phase2-plan.md) · [Phase 3 deferred 清单](../phase3-dev/phase3-plan.md) · [Phase 6 deferred 清单](../phase6-dev/phase6-plan.md)
>
> **配套文档**：[任务清单](./phase7-tasks.md)（唯一进度台账）· [计划评审报告](./phase7-review.md)（8 项发现均已核实并回填修复）。
>
> **状态**：✅ **计划已评审，待开工**（2026-12-14；基线 = `develop@afbf93f`，Phase 6.5 PR #24 已合并）。评审修复解除 T6/T13 依赖环，收紧工件隔离与历史遗留终态，并将最终 live 移到发布候选提交和候选工件确定之后。
>
> **阶段定位**：Phase 7 不是“再做一些硬化候选”，而是把 Phase 0–6.5 已落地能力变成**用户从发布渠道全新安装后可以完整运行的产品**。本阶段完成后，不依赖 Phase 8 才能使用核心功能。

---

## 1. 最终目标与“完整运行”定义

### 1.1 目标陈述

在一个受支持的干净环境中，用户按使用说明准备 Node 24、pnpm、受支持的 dsh 精确版本、所需模型凭据，以及安装器最终声明的辅助依赖，经发布文档的一条安装路径得到完整 oh-my-opendsh。T1 记录当前 curl/python3/PyYAML 依赖，T2 裁定 Node-only 改造或保留清单，T7 统一预检；最终快速开始不得遗漏实际依赖：

- 指挥 `sisyphus` + 10 个委派席位的完整名册；
- `omo-agents` / `omo-hooks` / `omo-commands` / `omo-team` 四个本项目插件，以及 dsh 自带的 MCP client；
- 当前 manifest 中 14 个 ported hook、6 个 ported 命令、19 个 vendored skills；
- 自建 Team Mode、LSP、ast-grep、web 搜索/抓取、原生编辑面；
- 路由覆盖、工具限制、通知、冷恢复、拆除与安全边界；
- 可重复的安装、升级、重启、验收、发布和回滚路径。

**完整运行的判定不只看开发树。** 必须同时满足：

1. **发布工件可独立安装**：从发布 tag/别名取得工件，不要求用户另克隆本仓库；
2. **完整功能可使用**：不是只装 1+1 preset，也不是只看到工具注册而从未真实调用；
3. **关键边界可恢复**：重启、升级、重复安装、Team 拆除和可判故障均有明确行为；
4. **全部验收有证据**：L0/L1、真实安装、真实模型、Web UI、安全负例和发布别名各有机器或人工可复核证据；
5. **没有未归属阻断项**：每个已知残面都已修复，或经新决策明确列为不支持组合并有 fail-loud 行为。

### 1.2 最终用户验收故事

以下故事是 Phase 7 的总验收场景，任务清单把它拆成可执行检查：

1. 用户在没有仓库检出的目录中，以全新 `HOME`/`DSH_HOME` 从发布渠道安装；
2. 启动 web profile，看到 `concerto` 和完整名册健康注册，无 `broken`、无缺插件、无静默降级；
3. 指挥调用 10 个席位，只读/worker/atlas/looker 的工具面符合名册，atlas 能继续委派，looker 能读图且只有 `read`/`read_image`；
4. 用户使用 ultrawork、`/ulw-execute`、`/ulw-plan`、`/hyperplan`、`/stop-continuation`、`/handoff`、`/remove-ai-slops`，并能加载技能；
5. 用户组建 lead + 2 成员 Team，看到双向消息和任务协作，嵌套组队被拒，停止/删除/重启后无孤儿且仍可继续委派；
6. 用户使用 LSP 定义/诊断、ast-grep 结构检索、web 搜索/抓取和原生编辑，缺席依赖得到具名可行动错误；
7. 用户重启后继续使用；重复安装和从 1+1 旧安装升级保持幂等，失败不留下半配置；
8. 发布者从同一 HEAD 重跑验收、移动发布别名，并从别名实际安装验证；上一已知良好版本仍可回滚。

### 1.3 范围边界

“完整”指本路线图已经承诺的能力完整可用，不等于移植 OMO 的全部上游功能。以下延续既定决策：

- D18：自建 Team，不因 base 出现原生 Agent Teams 而默认换轨；
- D19：原生编辑面，hashline-core 保持 vendored-unconsumed；
- D20/D21：既有 LSP/ast-grep 落地形态；
- D9：Windows/WSL 仍排除；macOS 的支持证据见 §6 WP-4，不得未经实测宣称；
- codegraph、商业用途、给 OMO/DSH 上游提 PR 仍是非目标；
- fallback、read-image-resizer、prompt 成本优化属于本阶段必须**裁定并闭环**的候选项：有证据则实现，无证据则以 recorded-difference 关闭，不能再写“留待以后”；
- Team 消息投递 follow-up 仍是 OPEN，必须由 T4 取得原生修复、可行动恢复或业主正式接受的 best-effort 终态；S-39、`/refactor`、`/init-deep`、comment-checker 及其他历史 deferred 由 T12 全量对账，最终阶段不得原样输出无 owner 的 deferred。

---

## 2. 开工基线与关键事实

| # | 已确认事实 | 对 Phase 7 的强制影响 |
|---|---|---|
| F-1 | Phase 6.5 已合并，当前运行时与安装器精确 pin 都是 dsh `0.2.2-rc.2`；矩阵另已登记更新的 rc 版本 | T1 必须重新选择发布运行时；不得隐式跟随 latest/next |
| F-2 | 6.5 最终 L1/e2e 为 47/47、八门全绿，但当前 `check-l2-evidence` 已实测 `stale (7.7d > 7d)` | 最终 HEAD 必须重跑真实模型验收并刷新矩阵证据 |
| F-3 | 安装器仍只交付 `omo-explore + concerto` 的 1+1 声明式 preset，且明示没有 restriction owner | 全名册安装必须改成交付完整插件产品，不能只复制 10 份 preset |
| F-4 | 开发树已有四个本项目插件 + dsh MCP client；`omo-agents` 动态生成 10 个 child preset 并实施 `ctx.tools.restrict` | 安装器应复用这一唯一组成来源和限制层 |
| F-5 | 当前 LSP 配置依赖 repo-root `process.cwd()` 与相对 `cli.ts` 路径，非仓库目录可静默缺席 | 发布工件必须有独立安装根，LSP 路径和启动失败必须可诊断 |
| F-6 | c24 child-face 对账仍是单向；既定最小修复已登记 | T3 原样接盘，不能把 MEDIUM 遗留带进结项 |
| F-7 | MU-1：宿主 memoize dispose 复用首次失败的 rejected Promise，留账重试不能自愈 | T4 必须做真实故障恢复，不得只改文案 |
| F-8 | SSRF 已阻止已判定私网目标，但 public→private DNS rebinding 未闭合 | T5 必须采用受控连接/上游已修面，或显式重裁支持边界 |
| F-9 | bundle-ON fresh-install 未测；内部 child preset 会出现在 Web 选择器 | 最终发布只许“实测支持”或“写盘前具名拒绝”；Q-11 要有产品裁定 |
| F-10 | `v0.2` 别名仍处于 6.5 临时冻结，README 有旧安装警示，CHANGELOG 尚无 6.5 条目 | 发布工作包必须包含解冻、文档重写和别名实内容验收 |
| F-11 | 现有 L2 驱动位于 gitignored `.omo/evidence/p5-l2/l2-drive.mjs` | 最终验收驱动必须 tracked、可复跑；证据继续 gitignored |
| F-12 | vendor 漂移脚本与每 dist-tag 哨兵已经存在，不能按旧文档重复建设 | 本阶段做的是发布接线、文档纠偏与上游 tag 对照 |
| F-13 | `cordis.yml` 仍有 `startContinuable` 历史注释，manual-testing 仍有旧 pin/旧形状说明 | 最终清理必须更新“代码已变、注释未变”的交付面 |
| F-14 | 当前 fresh-install 在安装器之外对仓库四个插件执行 `dsh plugin add`，并从开发期 tests 导入 mock | 最终独立安装验收必须禁止外接生产插件和 checkout 运行文件；观察探针不得贡献生产能力 |
| F-15 | `release.sh` 在 preflight 后生成发布提交，只补跑 docs/static；完整 tag 与移动别名又先于实装验证推送，GitHub Release 最后才创建 | 必须先冻结候选提交/工件并跑最终 live，再发布不可变候选并实装，最后移动别名；证据须绑定 commit/hash/dsh |
| F-16 | Team 消息投递 follow-up 仍为 OPEN，S-39 等历史 deferred 未全部终态化 | T4/T12 必须逐项接盘，最终阶段不得留下无 owner 的 OPEN/deferred |
| F-17 | 当前安装器还需要 curl、python3 与 PyYAML，计划的安装前置目标未完整列出 | T1/T2/T7/T16 必须形成同一份实测依赖清单，或完成 Node-only 改造后删除它们 |

---

## 3. 不可协商约束

| 约束 | 执行口径 |
|---|---|
| **最终交付优先** | 任何“硬化候选”不得挤占完整安装、完整功能或真实验收；不得再把核心缺口 defer 到 Phase 8 |
| **单一组成来源** | 席位/persona/route/class/child preset 继续由 `roster.ts` 派生；安装器不得维护第二份 11 席名册 |
| **完整产品默认安装** | 默认安装结果为完整产品；1+1 只可作为明确的历史升级输入或单独诊断模式，不得继续作为发布默认能力上限 |
| **发布工件可独立安装** | 生产运行文件只能来自经 SHA-256 校验的候选工件并由安装器注册；验收驱动不得补装四个生产插件、复制 checkout 运行文件或依赖开发期 tests。只读观察探针可以外挂，但须有缺失敏感性证明 |
| **运行时限制不可省略** | read-only/worker/atlas/looker 的工具面必须由组合配置 + `ctx.tools.restrict` 共同保证；静态声明不能替代 restriction owner |
| **无静默降级** | 缺文件、缺插件、缺 provider、缺 LSP/ast-grep、未支持 bundle、失败回滚都必须具名、可诊断、可测试；Team 停滞消息和 quarantine 必须可观测并有可执行恢复，不得宣称 exactly-once |
| **门只加严** | 既有八门保持首错即停、47/47 无豁免；新增覆盖进入现有门或 release-check 第 8 门，不设“已知红” |
| **默认生产路由不变** | L2 的九席 override 只能在 `L2_SEAT_ROUTE_OVERRIDE` 与 `OMO_TEST_SEAT_ROUTE_OVERRIDE=1` 同时显式武装时使用；保护席和 AC-5 不变 |
| **测试可复核** | 驱动、fixture、判定注册表入 git；`.omo/evidence/` 只存输出。每个正向断言必须有反向或缺失敏感性证明 |
| **安全与凭据卫生** | 测试不触碰真实 `~/.dsh`；key 只进子进程 env；日志、截图、verdict、发布工件不得含密钥或 launch token |
| **DSH 原生优先与冻结基线** | 新能力先查原生面；OMO 新增代码只在确有需要时按 D14–D16 vendor/署名，不追上游分支 |
| **文档同步** | README/install/manual/release/ROADMAP/decisions/CHANGELOG 的正式改动中英同步；本目录工作文档按惯例使用中文 |
| **不擅自发布** | `release.sh` 的真实 tag/push/GitHub Release 仅在全部验收后由业主授权执行；计划和 dry-run 不构成发布授权。最终两次 live 之后不得再修改会进入工件的 tracked 内容，正式发布复用候选提交与工件 |

---

## 4. 最终能力覆盖矩阵

下表是范围基线。T1 将每行展开成验收 ID，T13/T14/T15 逐项填证据；不允许用“已有单元测试”替代该行的端到端验收。

| 域 | 必须交付的能力 | L1 / 真实安装 | L2 / 真实模型与 UI |
|---|---|---|---|
| 安装与启动 | 单产品工件、四个插件、完整 11 preset、依赖闭包、任意工作目录、重启 | 干净 HOME 仅从工件安装、健康读回、重复安装、重启、失败回滚；禁止仓库外接生产插件 | 从候选不可变工件/别名实际安装并启动，核对来源 commit 与 SHA-256 |
| 名册与路由 | 指挥 + 10 席、env 覆盖、AC-5、原子健康 | 10 席 mock 委派、路由/工具面、负例 | 每席至少一次真实调用；九席可用受控 override，保护席走生产路由 |
| Hooks | 当前 14 个 ported 条目及其退役边界 | 全量 e2e + manifest/census | ultrawork、停止、通知、编辑/JSON 恢复等代表链真实触发 |
| 命令与 skills | 6 个 ported 命令、19 个 skill 目录、原生 `/goal` | 命令全场景、目录双向、未知 skill 负例 | 六命令真实工作流及代表性 skill 实际加载 |
| Team | 3 成员协作、任务板、双向消息、嵌套拒绝、拆除、冷恢复、消息投递终态 | 全量 Team e2e + MU-1 故障腿 + 挂起/TTL/重启/迟到 settle/quarantine 恢复 | 真实协作、UI 可见、消息停滞可诊断、停止/删除/重启后无孤儿且可再委派 |
| LSP | MCP 启动、定义/诊断、缺失语言服务器具名错误 | hermetic double + 安装根外 cwd + 缺件负例 | 可用语言服务器的真实查询；UI/日志结果可读 |
| ast-grep | provision、哈希校验、技能到 `sg` 调用、缺席响亮 | 固定 fixture + fake-sg 正/负例 | 真实 pinned `sg` 二进制完成结构检索 |
| Web | 搜索、抓取、无 key/端点故障诚实错误、SSRF | fixture 往返、私网与 rebinding 零请求 | 必配真实凭据/端点完成真实搜索；公网抓取与本地安全 fixture |
| 编辑 | 原生 read/write/edit、唯一性/CAS、错误恢复 | 既有编辑场景 + 反向文件字节断言 | 一次真实修改并读回；歧义/陈旧锚不静默错写 |
| 安全与边界 | 工具限制、原生 Team 隔离、bundle 处置、凭据卫生 | bundle OFF 全绿；bundle ON 实测支持或写盘前拒绝 | 安全负例、日志与截图扫描零敏感值 |
| UX | preset 选择器裁定、Team 消息可见、错误可行动 | 静态/事件断言 | 浏览器截图与操作记录，包含内部 preset 的呈现 |
| 发布与运维 | tested 矩阵、tracked 验收驱动、LKG 回滚、文档 | release-check、artifact 校验、文档门、候选准备 dry-run | 不可变候选先实装，再切别名；commit/hash/dsh 来源绑定；渠道回退与安装状态恢复分别演练 |

---

## 5. 目标架构与关键设计

### 5.1 发布形态：单产品工件，内部保留 scoped 插件名

计划默认采用**一个 `oh-my-opendsh` 产品工件**。T6 先建立只含生产运行闭包的可重复构建器，T13 再接入正式验收工具并重建最终工件。最终工件内含：

- 四个运行时插件目录及其 workspace/vendor 闭包；
- 安装/验收脚本及其必要 mock/fixture、生产依赖声明、LICENSE/NOTICES 和必要文档；
- dsh 自带 `@deepseek-ai/dsh-mcp-client` 的挂载声明，不重复打包 dsh；
- 明确的工件版本、来源 commit、文件清单与 sha256。

O3 的拟议终态是：**对外是一个产品/一种安装入口；`@oh-my-opendsh/omo-*` 继续作为内部模块名，不把四个独立 npm 发布包作为完整运行前置。** T2 负责按决策流程正式登记，并裁定工件托管位置、精确版本/别名到不可变工件的解析规则；拟议默认是 GitHub Release 的版本化资产 + SHA-256， raw tag 安装器只作引导。若评审要求 npm 发布，必须先证明 workspace vendor 闭包与 SUL 署名等价成立，不能临时改成四个不完整的 npm 包。

### 5.2 安装拓扑：动态组成替代 1+1 静态上限

完整安装由 `omo-agents` 在启动时生成并注册 10 个 child preset + `concerto`，由其余插件提供 hooks/commands/Team，由 dsh MCP client 提供 LSP 挂载。安装器负责：

1. 精确版本、Node/pnpm 及 T2 裁定的全部辅助依赖、工件来源/哈希、profile、bundle 和依赖闭包预检，全部在写盘前完成；
2. 从选定的不可变工件解包到明确的用户级安装根，生产运行文件不得改从 checkout 或验收驱动补装；
3. 安装生产依赖并注册四个插件；
4. 在 profile 中写入受管插件行与原生 Team 隔离行；
5. 清理只属于本安装器的旧 1+1 声明，避免动态/静态双 owner；
6. 保证用户自有未受管行不变，备份、幂等、失败回滚；
7. 输出首轮启动、路由配置、验收和卸载指引。

本地安装模式只能接收已构建工件路径并校验哈希；若保留 `OMO_INSTALL_FROM_LOCAL=1`，其语义必须从“读取 checkout”改为“读取该工件”。安装器还需提供已升级安装的恢复路径：首个完整版本的 LKG 若仍为 1+1，渠道回退不等于完整产品回滚，实际降级安装必须清理/停用新受管行动态组成，再恢复旧静态 owner，避免双 owner。

**不得同时保留静态 `preset-concerto` 与动态注册作为两个 owner。** T7 用真实启动裁定唯一 owner，并以重复 id/重复工具/重复通知负例证明。

### 5.3 安装根与 LSP/ast-grep

- LSP server 的 `cli.ts` 使用安装器生成的绝对路径或等价的已解析安装根，不再依赖 repo-root `process.cwd()`；
- 完整产品中 MCP server 启动失败必须响亮，安装预检先验证入口存在且可执行；
- ast-grep 沿用 pinned version + sha256 + 原子安装；安装/验收时证明真实 `sg --version`，缺席时提供具名修复路径；
- 安装完成后从两个不同 cwd 启动，LSP/ast-grep 结果一致。

### 5.4 安全与故障恢复

- SSRF 默认目标是关闭 DNS rebinding：校验与连接必须使用同一已验证地址集。若目标 dsh 已有可验证的 pinned-connection 修复则采用原生面，否则实现本仓受控 provider；
- Team 正常拆除仍走逐 activation 精确 dispose，整树 drain 仅限真正 GAP/会话终态；
- Team 消息投递先复查目标 dsh 是否提供幂等键/fencing；有则采用原生面，无则由业主正式确认“同 ID 防重、可能漏投、跨 ID 可能重复”的 best-effort 边界，同时交付停滞告警、quarantine 的可审计恢复和不拆队的运维路径。不得以回收投递权的方式重开重复投递窗口；
- MU-1 的重试不得再次调用同一个 rejected Promise。必须通过公开面取得新句柄/走冷恢复，或进入明确可执行的恢复流程后再成功拆除；
- bundle ON 只有两种合法结局：完整限制与委派验收转绿，或安装器在写盘前具名拒绝。最终发布不携带“未测但可能可用”的组合。

### 5.5 Telemetry 与开放维度

- O5 拟议终态：**默认不接遥测；用户显式 opt-in 后才使用 DSH 原生 OTel 出口**。不新增默认 PostHog，不把遥测作为完整运行依赖；
- T2 验证默认零遥测连接、opt-in 仅去用户配置端点、事件无凭据/敏感正文；
- O3/O5 均在首次 1.0 候选前正式关闭。是否把最终 release 标为 1.0 由 D13 在发布时决定，不影响“功能完整”的验收定义。

### 5.6 deferred 候选的终态规则

- **fallback/retry**：先建立错误分类与原生接缝证据。只允许有界、可判、同路由瞬态重试；跨席位/跨 provider fallback 必须显式配置并保持 AC-5、视觉能力和用户可观测性。没有安全接缝时，以具名错误 + 用户可切换路由的 recorded-difference 关闭；
- **read-image-resizer**：对照原生 pi-ai `maxRequestImages`/offload 与当前 DeepSeek 视觉席真实链路。真实图片验收是必选项；是否移植 resizer 由缺口证据决定；
- **prompt 成本**：先测量，设基线与回归阈值；不得为减字破坏 persona/工具语义；
- **vendor/哨兵**：复用现有脚本，不重复造轮子；补上 release 接线、上游 tag 对照和失真文档；
- **历史 deferred 总对账**：T12 从 Phase 3–6.5 覆盖表和独立 follow-up 文档生成终态清单。S-39、`/refactor`、`/init-deep`、comment-checker 等默认按既定路线图承诺判 recorded-difference，只有新证据证明属于核心缺口才新增实现切片；任何一项都不得继续只写 deferred。Team 消息 OPEN 由 T4 实质收口，不能只靠 T12 文案关闭。

---

## 6. 工作分解（6 个 WP、17 项任务）

### WP-0 基线、发布目标与产品决策

- **P7-T1**：基线复核、运行时选择、最终范围/验收 ID 展开；
- **P7-T2**：单产品包装探针、O3/O5/Q-11/平台、工件托管/解析与安装依赖裁定。

出口：一个精确 dsh 目标、一套可独立安装的生产包装原型、全部正式决策草稿和可追溯验收矩阵。

### WP-1 Team 与 Phase 6.5 遗留硬化

- **P7-T3**：c24 child-face 双向对账与变异网；
- **P7-T4**：MU-1 dispose 真实恢复 + Team 消息投递终态 + 冷恢复/精确拆除回归；
- **P7-T5**：SSRF DNS rebinding 闭环或正式支持边界。

出口：Team 已知 OPEN 与 6.5 明确移交项均有代码/证据终态，正常 Team 使用与 web fetch 不携带未登记缺陷。

### WP-2 完整产品包装与安装器

- **P7-T6**：生产 release artifact、可重复构建器、依赖闭包与候选准备基础；
- **P7-T7**：完整插件安装器、迁移/回滚/唯一组成 owner；
- **P7-T8**：安装根独立化、LSP/ast-grep 可安装运行；
- **P7-T9**：工件隔离的完整 fresh-install 驱动、bundle/升级/负例验收。

出口：默认安装从 1+1 提升为完整产品，开发树与安装树使用同一能力来源。T6 不等待 T13 的正式全能力驱动；T9 可用仓库外的验收调用器检查工件，但生产能力只能由安装器从工件交付。

### WP-3 deferred 候选与维护收尾

- **P7-T10**：fallback/retry 原生优先裁定与必要实现；
- **P7-T11**：视觉链路、S-30、图片预算与 prompt 成本；
- **P7-T12**：历史 deferred 总对账、vendor/release 监控接线及注释、脚本、历史文档清理。

出口：所有曾写“Phase 7 候选”或仍处 OPEN/deferred 的条目都有实现或 recorded-difference 终态，没有悬空候选项。

### WP-4 全能力验收

- **P7-T13**：tracked 全能力验收驱动、正式验收运行闭包入工件与 emitted-id 注册表；
- **P7-T14**：最终代码形态的 L0/L1 + 最终工件完整真实安装/mock 矩阵；
- **P7-T15**：发布候选提交/工件上的真实模型、真实工具、浏览器 UI 与连续复跑。

出口：T13 重建含正式验收工具的工件，T14 验证其 dry-run、fresh-install 和 full mock；T15 必须在 T16 冻结发布候选后执行，在同一候选 HEAD/工件上取得连续两次新鲜 live 证据，并绑定 commit、SHA-256 和 dsh 精确版本。macOS 若继续宣称支持，必须有对应真实环境证据，否则发布前显式重裁支持面。

### WP-5 发布与结项

- **P7-T16**：决策/矩阵/README/install/manual/release/CHANGELOG/ROADMAP 全量同步，交付中英双语《使用说明与 FAQ》，完成发布版本变更、候选提交与候选工件；
- **P7-T17**：候选不可变发布、真实安装、授权后别名切换、回滚与最终结项。

出口：T16 之后不再改变进入工件的 tracked 内容；T17 发布的就是 T15 验收的同一提交和工件。Phase 7 结项后的维护文档更新单独提交，不重建或替换已发布工件。

---

## 7. 验收与证据纪律

### 7.1 驱动与输出

- 新增 tracked `scripts/full-acceptance-drive.mjs`，复用现有 Team L2、fresh-install、mock-llm 和浏览器证据机制；T13 同时把 fresh/full 驱动及必要 mock/fixture 从产品工件排除的开发期 tests 中解出，纳入正式验收运行闭包并重建工件；
- 支持 `--dry-run`、mock、live、`--reanalyze` 和自定义 evidence root；实际参数名以 T13 实现后文档为准；
- 默认输出 `.omo/evidence/p7-l2/`： verdict JSON、canonical `**PASS — N passed, 0 failed`、boot/install/session/transcript/UI/安全扫描；
- live verdict 与 canonical 文件必须记录实际 `git rev-parse HEAD`、被测工件 SHA-256、dsh 精确版本和工件清单哈希；T17 的 L2/发布门与候选提交、工件逐项比对，mtime 与 PASS 标记不再足以单独证明发布资格；
- emitted check id 与注册表双向求差为空；任何未注册、漏发、重复或意外 skip 都失败；
- `--reanalyze` 只从冻结产物重算，不新增模型调用，不得把修正后的判定伪装成首次运行。

### 7.2 最终门槛

1. T14：`scripts/ci-local.sh` 八门 exit 0；
2. T14：`node scripts/fresh-install-drive.mjs` 仅从最终候选形态工件安装，完整产品全部检查绿，仓库外接生产插件的缺失敏感性负例转红；
3. T14：`node scripts/full-acceptance-drive.mjs` 在含正式验收工具的最终工件上完成 dry-run 与 mock 全能力绿；
4. T16：中英使用说明的快速开始、配置和排障步骤先在候选环境实测；完成发布版本变更，冻结候选提交并从该提交构建唯一工件；
5. T15：live 全能力在上述候选 HEAD/工件上**连续两次全绿**，无 skip、无豁免、无手工改 verdict；真实 Web 搜索资源缺失即阻断；
6. T15/T17：`node scripts/check-l2-evidence.mjs` 除新鲜 PASS 外，还核对 verdict/canonical 的 commit、工件 SHA-256、工件清单和 dsh 精确版本；
7. T17：对同一候选 HEAD/工件运行 `scripts/release-check.sh` 八门及完整 fresh/mock，之后不得再生成发布内容变更；
8. T17：不可变 tag 与工件先可访问并完成真实安装，再移动别名；raw tag、移动别名和 Pages 用户入口均核对工件哈希，别名/Pages 缓存超时不得判绿；
9. T17：渠道回退与已升级安装状态恢复分别演练；若 LKG 是 1+1，明确其降级能力并验证无双 owner；
10. git 状态只包含本阶段预期改动，测试临时产物不进入提交；最终 live 后只允许 gitignored 证据新增，结项文档更新另走发布后维护提交。

### 7.3 真模型方差

真实模型的文案、调用次数可有方差，结构契约没有方差。判定尽量落在持久化 tool/call、路由、通知、文件字节、状态机和 UI 事实上；对确实存在的模型行为方差，可用更明确的任务约束后重跑，但不得通过删除断言、放宽计数或重复跑到偶然一次绿来掩盖不稳定。连续两次全绿是最终稳定性的最低要求。

---

## 8. 依赖、估算与执行顺序

### 8.1 DAG

```text
T1 → T2 → T6 → T7 → T8 → T9 ────────┐
 ├─→ T3 ────────────────────────────┤
 ├─→ T4 ────────────────────────────┤
 ├─→ T5 ────────────────────────────┤
 ├─→ T10/T11 ───────────────────────┤
 └─→ T12 ───────────────────────┐   │
T2 ─────────────────────────────┼───┤
                                └───┴→ T13 → T14 → T16 → T15 → T17
```

T3/T4/T5 与包装线可并行；T10–T12 不得阻塞 T6–T9 的安装主线。T13 的实际依赖是 T2、T9、T12，通过 T9 间接复用 T6 构建器；T14 等待 T3–T13 全部终态。T16 可从各 WP 持续同步文档，但候选冻结必须等 T14；最终两次 live 在 T16 后执行，T17 依赖全部任务且不得重建不同内容的工件。

### 8.2 粗略估算

| WP | 估算 |
|---|---:|
| WP-0 基线与决策 | 2.5–3.5 人日 |
| WP-1 Team 与 6.5 遗留硬化 | 3.5–6.5 人日 |
| WP-2 包装、安装器与候选准备基础 | 10–14.5 人日 |
| WP-3 历史 deferred 与维护 | 4–7 人日 |
| WP-4 全能力验收 | 5.5–8 人日 |
| WP-5 使用说明、候选准备、发布与结项 | 3.5–5 人日 |
| **合计** | **29–44.5 人日** |

这是无 buffer 的工程估算，不是日期承诺。若 T5 必须新建完整受控 web provider、T10 需要跨模型 fallback，或 T1 选择升级 dsh 并发现新破坏面，应先修订估算和任务切片，不压缩验收。

---

## 9. 主要风险与处置

| 风险 | 处置 |
|---|---|
| 单产品工件遗漏 workspace/vendor/生产依赖 | T6 在无网络缓存、无仓库、无 devDependencies 的干净环境重建；工件逐文件清单和 sha256 双侧对账 |
| fresh-install 由仓库外接插件补出假绿 | T9 禁止四个生产插件的带外 `plugin add`，local 模式只读哈希工件；删除工件/仓库路径或漏装一个插件必须转红 |
| 最终 live 后 release bump 又生成不同发布内容 | T16 先冻结候选提交/工件再跑 T15；T17 只发布相同 commit/hash，发布门验证证据来源 |
| 静态 preset 与动态注册双 owner | T7 启动读回唯一来源，重复 id/重复通知负例；升级时只清理受管旧行 |
| 安装后 LSP 只在仓库根有效 | T8 从两个非仓库 cwd 启动，缺失入口 fail-loud |
| 完整名册工具限制被 Host global/bundle 绕过 | T9 检查真实请求 schema 与组合树；bundle ON 不支持则写盘前拒绝 |
| MU-1 只有 mock 绿，真机仍重复 rejected Promise | T4 真实故障注入 + 持久账/存活面 + 后续委派三联证据 |
| Team 停滞消息只能拆队恢复或被静默遗忘 | T4 重探原生幂等/fencing；无原生面则具名 best-effort 合同 + 停滞告警 + 可审计恢复，并覆盖重启/迟到 settle/损坏/时钟 |
| DNS rebinding 检测与连接分离 | T5 让连接固定到已验证地址集，记录实际私网 fixture hits，必须为零 |
| 真模型成本与方差 | 复用九席受控 override；保护席只跑必要场景；结构断言 + 冻结重析 + 连续两次全绿 |
| macOS 无验证环境却宣称支持 | 发布前取得真实证据，或由业主显式收窄首发支持面并更新 D9 执行口径 |
| 发布别名指向旧 1+1、缺失资产或错误工件 | 不可变 tag/资产先实装并核对哈希，再移动别名；别名与 Pages 有界轮询和完整安装为硬门，失败时别名保持 LKG |
| 阶段再次膨胀成“追新能力” | T1 锁定覆盖矩阵；新能力一律先判断是否属于既有承诺，未承诺项另立提案，不进入 Phase 7 主线 |

---

## 10. 交付物清单

| 交付物 | 位置/形态 |
|---|---|
| 单产品工件与清单 | 生产闭包 + 正式验收工具、版本化资产、文件清单、sha256、来源 commit；T6 构建器与 T13 最终重建 |
| 候选准备与发布工具 | 分段 prepare/publish 或等价流程；候选冻结后不再改发布内容，不可变工件先于别名实装 |
| 完整安装器 | `scripts/install-concerto.sh` 及必要的安装辅助模块 |
| 安装拓扑 | 用户级安装根、四个插件注册、MCP client、原生 Team 隔离、唯一动态组成 owner |
| 运行时修复 | c24、MU-1、Team 消息投递、SSRF、LSP/ast-grep 安装路径、必要 fallback/视觉改动 |
| 验收驱动 | `scripts/full-acceptance-drive.mjs` + tracked fixtures + emitted-id 注册表 |
| 更新后的 fresh-install | `scripts/fresh-install-drive.mjs` 与对应单元/负例测试 |
| 正式决策 | 自 D27 起按实际裁定顺序登记，中英同步 |
| **使用说明与 FAQ** | `docs/user-guide.md` + `docs/user-guide_zh-CN.md`：快速开始、配置、日常使用、运维、故障 FAQ；示例和排障步骤均有实测证据 |
| 其他用户文档 | README、install、manual-testing、release-process、compat matrix、CHANGELOG、ROADMAP |
| 证据 | `.omo/evidence/p7*/`（gitignored），最终新鲜 L2 canonical 与 UI/安全/发布实装记录 |
| 本计划目录 | `phase7-plan.md` + `phase7-tasks.md` + `phase7-review.md` |

---

## 11. Phase 7 结项定义

只有以下全部为真，才可把 Phase 7 标为 ✅：

- [ ] 默认发布安装是完整产品，不再是 1+1 能力上限；生产文件全部来自哈希工件，无仓库外接生产插件；
- [ ] 完整名册、14 hooks、6 命令、19 skills、Team、LSP、ast-grep、web、编辑全部有端到端证据；
- [ ] c24、MU-1、Team 消息投递 OPEN、SSRF、bundle、Q-11、LSP cwd、tracked L2 驱动均有终态；
- [ ] fallback、S-30、prompt 成本、vendor/监控、S-39 及所有历史 OPEN/deferred 均有实现或正式 recorded-difference；
- [ ] O3/O5 已正式关闭；若发 1.0，其前置条件全部满足；
- [ ] T16 已冻结发布候选提交/工件，最终两次 live 在该同一 HEAD/工件上全绿；L0/L1、真实安装、UI、安全与 release-check 全绿；
- [ ] 最新 compat 行为 `tested`，L2 证据新鲜且绑定 commit/工件 SHA-256/dsh；不可变 tag/工件先实装，移动别名后复装仍是同一完整工件；
- [ ] 渠道回退与已升级安装恢复分别可用；若回退到 1+1，能力降级和唯一 owner 均已明示、实测；
- [ ] 中英双语《使用说明与 FAQ》已交付，覆盖实际安装依赖、配置、使用、运维和常见故障，快速开始与排障步骤经实测；
- [ ] 无已知红、无豁免、无未归属阻断项、无“等 Phase 8 才能用”的核心能力；
- [ ] ROADMAP、决策、README、CHANGELOG 与支持边界同步完成。

满足后，Phase 7 结项即表示当前路线图的完整核心交付完成。后续优化、全新能力和上游版本跟进进入正常维护节奏，不再作为完整运行的前置阶段。
