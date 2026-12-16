# Phase 6.5 任务清单

> **上游依据**：[开发计划书](./phase6.5-plan.md) · [dsh 0.2.2-rc.2 影响评估（含 0.2.1-rc.5 基线复核）](../../dsh-0.2.2-rc.2-review_zh-CN.md)（面权威历史证据；含 2026-11-02 rc.1 R-redirect 历史 + 2026-11-12 rc.2 R2-redirect 摘要）· [ROADMAP Phase 6.5](../../roadmap_zh-CN.md) · [决策 D7](../../decisions_zh-CN.md) · [D17](../../decisions_zh-CN.md) · [D18–D21](../../decisions_zh-CN.md)
>
> **用法**：这是**唯一**记录 Phase 6.5 进度的地方。每完成一项，勾选并把"证据"栏填上实测输出（命令 + 关键行）。计划书描述"为什么这么做"，影响评估给出"每个面断在哪"，本文描述"做什么、怎么判定做完了"。
>
> **状态**：✅ 可关项（T0–T12b 全完成；`[ ]` = 未开始 · `[~]` = 进行中 · `[x]` = 完成（证据已填）· ~~删除线~~ = 仲裁取消；登记遗留见 T12b 关项段）
>
> **运行时**：开工时 `dsh --version` 必须显示 `0.2.0-rc.2`（当时 pin），**所有 0.2.2 适配证据**跑在 `0.2.2-rc.2` 的临时安装树/worktree 上（0.2.1-rc.5 为面权威历史证据，0.2.2-rc.1 为上一 target 历史证据）；T12b 激活日已完成全局 pin flip，后续 bump 批完成 CI pin 翻转，最终 HEAD 全局 dsh=`0.2.2-rc.2`。
>
> **修订记录**：
>
> - **2026-11-01 立项稿**——按计划书 §4 的 WP-0…WP-6 展开。T1 是阻断项（Q-1…Q-16 钉测），未闭环前 WP-2/WP-5 不得开工。所有任务遵守计划书 §2 的十一条约束。
>
> - **2026-11-01 计划期第一轮评审修复（H-1…L-1，15 项全部采纳）**——任务级变化：T1 纳入 Q-2/Q-4/Q-13/Q-14 且全部 Q 闭环才放行；T2 改指 `ulw-execute.ts` 并补 1+1 首轮 prompt；T3/T4/T5 增加 per-child `tools.restrict` 层、Host global 工具断言、显式 shape 参数与 `resolve` 引用验证；T6 身份算法改为 child→effective preset→已知 child id→legacy，并拆分三消费者金丝雀；T7 增加 bundle-enabled/global 断言；T8 增加 active skills/references 全量盘点与 deviation；T9 纳入 `run-proofs` 注册表、guardrail proof 与 workingDirectory；T10 纳入 `stop-continuation-guard` 的 team drain；T11 解决上界条件环与 1+1 首轮 prompt；T12 拆为 T12a（双形证据 + flip）与 T12b（删旧形 + 最终 HEAD L2）。
>
> - **2026-11-01 计划期第二轮评审修复（R2-H-1…R2-L-2，13 项全部采纳）**——T2 拆 T2a/T2b；`resolve`/broken 健康检查移到 Host 外 post-boot probe；restriction 层补 1+1 具名边界/reentrancy；新增 `omoRuntimeShape` 服务契约；T9 增依赖 T6 并补 guardrail 服务；skills 改为消费侧改写（不改 vendor）；legacy 保留 `{{cwd}}` suffix；T10←T2a、task-resume 处置归 T8、installer 改动归 T11；T12a 在同一 HEAD 跑 0.2.0+0.2.1 双完整 L1；估算统一为 19.5–28.5 人日；正式文档不再引用本地临时台账。
>
> - **2026-11-02 业主重定 pin 目标（0.2.1-rc.5 → 0.2.2-rc.1）**——T0 的 worktree/`/tmp` 安装树/README 临时态文案统一改到 `0.2.2-rc.1`；compat 主行改为 `0.2.2-rc.1`（`0.2.1-rc.5`/`0.2.2-alpha.3` 登记为 `untested` 辅助行）；T1 新增 **Q-16 硬阻断**（覆盖 F-10 六条 0.2.2-rc.1 增量，见 plan §4.3 增量工具面）；T3/T4/T5/T11 的 child preset `tool-fs` config 显式 `applyPatch:false`；T11 具名边界追加 `apply_patch`；安装器上界目标同步；T12a 改为同一 HEAD 的 0.2.0/0.2.2-rc.1 双 L1 + 0.2.2-rc.1 L2。
>
> - **2026-11-12 业主重定 pin 目标（0.2.2-rc.1 → 0.2.2-rc.2）**——T0 的 worktree/`/tmp` 安装树/README 临时态文案统一改到 `0.2.2-rc.2`（tag `dsh-v0.2.2-rc.2`，commit `ddac9676`）；compat 主行改为 `0.2.2-rc.2`（`0.2.1-rc.5`/`0.2.2-rc.1`/`0.2.2-alpha.3` 登记为 `untested` 辅助行）；T1 新增 **Q-17 硬阻断**，覆盖 F-11 的 rc.2 委派/Team/原生 Agent Teams/catalog v3 增量；T2b/T3/T4/T5/T7/T8/T9/T10/T11/T12a 的目标版本与 activation/name/control-tool/dispose 断言同步到 rc.2；T12a 增加双运行时 session store 隔离。
>
> - **2026-11-12 T0 环境纪律澄清**——T0 明确五条硬约束：① T12a 前全局 `dsh` 保持 `0.2.0-rc.2`，不得 `npm i -g`；② rc.2 只装独立 prefix，显式 `@deepseek-ai/dsh@0.2.2-rc.2`；③ 临时安装树必须固定 `--before`；④ 所有 rc.2 证据使用独立 `DSH_HOME`/profile/session store；⑤ 只有 T12a 全绿后才翻 CI/全局 pin。
>
> - **2026-11-12 T1-B1 实测更正（DoD-d 留痕）**——T7 前提修正：`drive.mjs` 内实测无 `subagentId` 字面字段，真实旧 id 字段为 `sessionId`/`agentId`/`childId`/`childSessionId`，"改为 name"按语义逐字段执行；Q-14 结论修正：omo-hooks 已有以 `exec.name==='read'` 为闸的 post-execute 实体行（directory-readme-injector），T8 消费侧改写 (b) 路径需处理与既有 read 闸的叠加/顺序语义，不是纯净新增。证据：`.omo/evidence/p65t1/`（R1-04/R2-01，仲裁 VALID）。
>
> - **2026-11-13 T2a 实现裁定（DoD-d 留痕）**——① "仅新形删除 suffix"落为**渲染层显式剥离开关**（`stripCwdSuffix`，默认=旧形零字节变化）：concerto 模板行保留、无条件删行会破坏 0.2.0 CI 旧形（R2-M-6）；T4 接 `omoRuntimeShape` 时映射到该开关，1+1 静态模板文件不动（T11 按双形渲染处置，R2 修订⑧）。② R3-M-4 门=变量计数恰 1 + suffix 行级逐字恰 1 双臂（仲裁 D1：纯计数式可被"删 suffix 行+正文单处 {{cwd}}"绕过）；门扫描含注释字节=fail-closed 有意（模板注释须零 `{{` 字面量，T11 接入同门时同法处理，登记 D2）。③ ulw 缓存键**迁 effective cwd**（键=inventoryFor 实参；失效=per-session 用过集合 dispose 逐键清）；同会话 cd 不重注入由既有幂等守卫承接并钉测试，若 T2b/T8 需要同会话重注入另裁。④ 0.2.0-rc.2 实测 `ctx.inject(['workingDirectory'])` 对不存在服务不抛不回调、`ctx.get`=undefined（探针留证）⇒ feature-detect 安全，0.2.0 恒走 header.cwd 回退；`working-directory/change` 订阅本轮不加（键按会话用过集合在 dispose 清，无陈旧读）。⑤ ensure 的 `agent` 实参=带 `.session` 的 live/unpublished Agent（`exec.agent`/pre-step payload 即此形态），硬前提 `agent.ctx.fiber.assertActive()`。证据：`.omo/evidence/p65t2a/`。

> - **2026-11-13 T3-B1 实现裁定（DoD-d 留痕）**——① child preset id 钉死 **`omo-<seatId>`**（`RosterEntry.presetId` 字面量=生产真源，`childPresetId()`=测试不变量，逐席断言双保险；T4 委派行 `agentPreset`/T5 静态门/T11 安装器消费同一 id）。② child 基础行集从 concerto 模板共享行裁剪（config 与模板 parse 逐字节 parity 守卫）；控制面（tool-subagent-control+list-agents）挂 read-only/worker/atlas 保持旧形继承可见性 parity，looker 只挂 tool-fs+persona（严格 allowlist 由 restriction 收口）；模板中控制面嵌于 delegation group 的 workflowEngine isolate 域与 builder 顶层裸行的 realm 差异登记 T5/T12a。③ restriction 元数据独立导出（`restrictionFor`：read-only/worker deny=10 委派名+`apply_patch`+`subagent`+`subagent_fork`；looker allow=`['read','read_image']`；atlas/conductor 合法 undefined；缺/未知 class loud 抛 R-7），不动 `denyToolNamesFor`/legacy 渲染字节。④ order=20+序 殿后（concerto=5）、name=`OMO <Seat>`——Q-11 Web 选择器缓解，内部 preset 可见性的最终裁定仍归 §6.3 Q-11。⑤ `applyPatch` 前提更正：rc.2 schema default=false + base 显式 false（F-10 ② DoD-d 更正入 plan），显式 false 仍写。⑥ 遗留登记：`renderChildPresetSnapshot()` 在 src 无运行时消费者（WP-2 收口移测试侧+快照字节重验）、JSDoc 行号锚点过期（r1-delta N3/r2-delta R2-D-01，不阻塞登记不修）。证据：`.omo/evidence/p65t3/b1/`。

> - **2026-11-13 T3-B2 实现裁定（DoD-d 留痕）**——① restriction 层身份判定三源钉死：`agentPresets.composedPreset(ctx)`（rc.2 `:733`=`generationFor(ctx)?.mount.presetId`，0.2.0 `:723`=`standingMountFor`）→ rc.2 独有 `presetForSession(session)`（`:479`，0.2.0 grep 无）→ `header.agentPreset`（childSessionMeta rc.2 记子选择/0.2.0 记父 preset）⇒ 0.2.0 上 concerto 子三源全答 `concerto`→判不出→不施加+loud `NOT-APPLIED`，T6 身份面落地前不猜。② 仲裁 D1 语义钉死：主 deny rung=`tools.definitions()` 无参（root 全局视图，plan"sanitize 取 root 全局视图交集"字面）；sanitized-retry 与 deny fallback=`definitions(agent)`（child 视图）；fake 双面保真（无参=root/传 agent=并集，rc.2 dsh-tools :579-581 实证）；⑦b 断言 `allow:['read']` 真实可达。③ `working_directory` 不进 deny 元数据（plan 类表仅已知委派名；T5 DoD 仅要求 looker 不出现——looker 经 allow 收口；Q-13 真实泄漏面对 read-only/worker 是其正常 cwd 事实面）。④ 空 deny 名单不打 APPLIED 牌（SKIP/governed-watching，⑥b 仓内钉）。⑤ `team_task_*` when(enabled) 默认不入 schema 的假设不进 deny/allow 集合设计（looker allow 天然排除一切；F-11 原生行处置归 T4 boot 面/T11 overlay）。证据：`.omo/evidence/p65t3/b2/`。

> - **2026-11-14 T4 实现裁定（DoD-d 留痕）**——① **双模板文件方案**：legacy `agent.cordis.yml` 字节零变化 + 新形 `agent.cordis.child-preset.yml`（parity 臂防漂移）；shape 由 `ConcertoRenderOptions.shape` 显式贯穿（默认 legacy、无探测），`omoRuntimeShape` 服务按 q15 契约提供（互斥判别+有界轮询 250ms/8s+explicit 免探测+失败 fail-loud 零注册），注册编排**后移到 shape 解析之后**（post-settle 序列解掉"注册在 inject 早于 shape 终值"竞态）。② `tool-subagent-list-agents` 子路径行**legacy-only**（rc.2 exports 无该子路径、父行 `dsh-tool-subagent-control` 自带四工具=零功能损失；0.2.0 可挂载故 legacy 模板字节不动到 T12b）。③ 原生 `agent-team`/`tool-agent-team` 处置：**T4 在 rc.2 测试 profile overlay 实做 disabled=true + 运行时工具目录断言**（dump-config 只证配置输入）；安装器 overlay 归 T11。④ 双形负例红实证：rc.2 旧形红在**注册期**（persona `no longer supported`，非 F-3 的 `unknown prompt variable`——红点前移如实钉测）；0.2.0 新形=agentPreset 静默忽略（NG01/NG02 量到），NG03（子会话继承面直证）0.2.0 pre-prompt 工具面无值不可判定（OK_WITH_UNDECIDABLE 诚实登记）。⑤ **0.2.0 兼容裁定：`tools.definitions` 面缺席=该运行时无 restriction 能力=不施加+具名 NOTE（fail-safe 不抛）**——0.2.0 真实委派曾因 T3-B2 层 TypeError，修复后 0.2.0 真机 boot 实测 0 hits；0.2.0 隔离仍由 legacy toolFilter 承担（plan"工具面表达随形"一致）。⑥ 脚本 shape 传参必须落 `ConcertoRenderOptions` 第 5 槽（4 槽 inputs 无 shape 键=静默吞掉假绿，tester 实测钉死）；doctor-lite 分形契约读 RAW row.config（validated 侧 backgroundMode 默认 one-shot 会假红）。证据：`.omo/evidence/p65t4/`。

> - **2026-11-14 T5 实现裁定（DoD-d 留痕）**——① **c10 保持不动，新形判定=新增 c31 族**（组合树 buildChildPresetDefinitions+Host global 固定清单静态面+`restrictionFor` 收口推导可见工具名集；T12a 前两形都接受=c10 读行内、c31 读组合树）；**可见集推导纯函数化**（scope∪global−restriction，禁手写每类常数）。② Host global **工具名权威源=运行时面**（静态 base yml 只有行 id 无工具名；dump-config 只证配置输入）——T5 静态面用固定清单 6 名+c32 独立名单钉 ledger（非同源自指），**真机钉 OPEN 归 T7/T12a**（root dump 实测 32 名/4 在场/26→28 extra/`definitions()` 非 global 判别面）。③ census 门双形物化（32↔31 delta=list-agents 子路径行可见化）；五槽出口+三态交叉断言双层防 shape 错槽（T4-B1b D-1 同族缺陷二次出现即被抓）。④ doctor-lite shape 只认 explicit env（auto→default-legacy 诚实标注），无第三判别；FACE B 新形**禁回落物化文件**（T4-B2b BOUNDARY 延续）。⑤ probe 集成 proof 腿（T15 route-logging 等）属 T9 迁移范围——**BOUNDARY-T9 具名跳过**不静默不计绿；probe 的 rc.2 新形 PASS 不含这些腿（台账如实）。⑥ team-face loud 文案断言=`NAME+短语+可选 : detail 后缀` TAIL-ONLY 锚（rc.2 追加 detail 不破坏语义牙齿；防退化腿：detail 含他插件名仍按名红）。证据：`.omo/evidence/p65t5/`。

> - **2026-11-14 T6 实现裁定（DoD-d 留痕）**——① **child 判据=origin 单源**（`header.origin==='subagent'`，两版 childSessionMeta 硬字面量同面；descriptor 仅辅助输出不作判据；selected 事件不单独读——投影 stateOf 已含 P=f(header,selected)，Q-4）。② **双读面分派各用本版非废弃面**：rc.2=registry `presetForSession`（:479）、0.2.0=`sessionProjections.stateOf(session,'agentPreset')`（0.2.0 未标废弃；rc.2 泛化面 @deprecated 不用）；both 时 registry 独占（call-counter 钉）。③ **omo-hooks↔omo-agents 不共享判定实现**（跨插件 import 禁令）：hooks 侧新模块 `src/child-identity.ts`（原 hooks/ 迁出=c13 listener 名册目录纪律），omo-agents `resolveChildPresetIdentity` 保持不动——两裁定方向不同（restriction=NOT-APPLIED vs hooks=legacy persona 回退，均为计划钦定），对偶漂移由联合钉（共享输入重叠域+DIV-1..4 具名分歧）承担。④ 已知 child preset id 集=hooks `OMO_ROSTER_AGENT_IDS` 派生 `omo-<id>`（派生非重复名单）+repo 测试钉===roster presetId 集。⑤ **门 6 名册纪律**：c12/c13/c21 全量无豁免臂——非 listener 共享库不得放 `src/hooks/`（listener 名册目录），共享库住 `src/` 根（先例 dsh-runtime-shape.ts/src/services/）；强占 manifest 行=在机读名册编造上游与假事件（否决留痕 gate-fix.md）。⑥ 门 6 红窗口责任事实：cbb023f 起 36/39 曾提交（主线程终局回归漏跑门 6+tester/评审未覆盖）——评审2号抓出、gate-fix.md 诚实登记，修复同 commit 回 39/39。证据：`.omo/evidence/p65t6/`。

> - **2026-11-14/15 T7 实现裁定（DoD-d 留痕）**——① **shape 分派=OMO_E2E_SHAPE 显式**（缺省 legacy=CI 0.2.0；非法 loud 抛；T5-B3 裁定④延续），场景级双形分派+FACE GUARD 响亮弃权 legacy 语料。② **旧 id 字段语义分类落映射表**（T1-B1 实测）：childId(16)→name、childSessionId(10)→name+根树路径、sessionId(131)=会话域/agentId(26)=席位域保留具名、agent_id(2)=文案；**rc.2 `subagent/catalog` 实测同时带 childId+name（:935-942）**——catalog-childId 是真机忠实非漏钉。③ **rc.2 四项真 delta 钉测入库**：pi-ai 模型键 `chat:` 命名空间（比较面归一非改 pin）、read-face 无 `persona: |-`（双形化+禁回落）、`maxActiveSubagents` 默认 8（场景级 seedSandbox 追加+契约腿）、嵌套 wake=depth-1 存活期 mid-turn splice 唯一通道（notifySettlement 静默丢弃实测）。④ **activation settle 状态机**：teardown race（conductor 即返、child 零 request）→`awaitActivationChildSettle` 递归 parentSession+durable turn/end+name 化通知+4s 静默+120s 具名 gap。⑤ **census 按面门控**：legacy 无 `definitions()` 承载面的 5 断言门控为具名 boundary（q13OracleBoundary 先例），承载面出现自动退役；activation 零放宽。⑥ **新场景登基线纪律**：RED 场景不入默认链/基线（不造假），绿后才入链+manifest/coverage 同步。⑦ **门 3 rc.2 activation 全量（49 场景）归 T12a flip**——新形侧现只有 6 场景活体证据（R2-N1）。证据：`.omo/evidence/p65t7/`。

> - **2026-11-15 T8 实现裁定（DoD-d 留痕）**——① **task-resume-info 退役**（R2-M-3：Q-7 钉测 rc.2 真模块对 `{kind:'activation'}` 走文本回退生成重复且参数名错误的 `send_message(agent_id=…)`、parent 委派工具 description 已自带续聊指引零增益；整文件删+基线行保留状态词翻退役词+NOTICES 15/26 审计不蒸发）。② **empty-task 保留**（委派空响应检测语义仍存在）+ACTIVATION ARM（rc.2 启动回执 `{kind:'activation',name}` 永不改写）；**rc.2 空 positive 结构上不存在**（activation 渲染 `started subagent <name>` 非空——帧 helper 逐字证），场景保持 legacy+ceiling 登记。③ **background-notification 双形分派**：child-preset=bash only（subagent 分支退役——Q-5 §51 parent 恰 1 条 name 化通知真机自足）、legacy 保留到 T12b、未定形 fail-towards-telling；`setRuntimeShapeReader` 闭包读活 stash 晚定形生效。④ **文案三路径**：a=skill content 注册侧 `toSkillRegistration(shape)`；b=**directory-readme-injector 既有 read 闸内叠加**（b-2 禁用；链序保持：有 decision 仍 return decision、无 decision 先 next() 后只改写自己认识的文本块）+`isReadExecution` 闸补齐；c=keyword 四注入面 `keywordActivationCopy`（三表同文）。⑤ **盘点 18 改写/4 豁免**（vendor 字节零变动=消费侧改写纪律 H-7/R2-M-5）；**F-1 教训**（评审2号抓出）：改写规则 `inCode` 回带捕获组 `$1` 使退役 `bg_`/`task_id` 进模型眼而套件 LEGACY_TOKENS 缺钉=假绿——修复=去 `$1`+五词枚举钉；改写套件的词表钉必须覆盖台账声称的枚举全集。⑥ **门 6 面扩展随消费面走**：c24 shapeZeroGuard（第二识别形态+三反滥用项+banner 具名零）；omo-agents-current 抄本手同步随源改（c09 双变异红）。⑦ verify-licenses 66→67 漂移=T7 新增 probes package.json（早于本轮）；rc.2 活体注入字节归 T12a。证据：`.omo/evidence/p65t8/`。

> - **2026-11-15 T9 实现裁定（DoD-d 留痕）**——① **executor mount=绝对路径 import rc.2 树真 lib 面**（cordis 4.1.0 vs 宿主 0.2.0 分进程自洽、零 bare cordis import 亲查七文件；树靠 face 结构钉非版本字面，`OMO_RC2_NODE_MODULES` T12a pin 后改指安装树）——缺件即 ToolExecutorUnavailableError=T5-B3"dispatch 先于 depth gate"闭环。② **假绿两连修**（评审2号）：proofs 的清理/身份断言必须钉 rc.2 自身存活面（`listDescendants(activity:"running")`）与身份来源（`effectiveOf`+descriptor persona===undefined），banner 由断言生成——无条件 banner=证据不成立。③ **guardrail effective-preset 夹具=真 sessions.create(origin+agentPreset)** 零手写 persona（与 T6 child-identity 是消费/实现边界非双实现）。④ **门 8 红窗口**：cbb023f..4e7ea6a 9 commit（T6 origin 单源使 guardrail 夹具失武装；T6/T7/T8 终局回归未跑门 8——终局回归必须含全部 8 门）。⑤ json-error-recovery 词表归 T12b；rc.2 真 boot 全链门 8 归 T12a。证据：`.omo/evidence/p65t9/`。

> - **2026-11-15 T10 实现裁定（DoD-d 留痕）**——① **team-create 双通道**：shape 终态判定 fail-loud 不挑默认；activation=扁平 startActivation 三前提+delivery:'parent'+name 契约+SubagentActivation 句柄存 team-state（activationName 落 sidecar 不上 state.json、寻址仍 Session id）+首败回滚（interrupt+dispose×1+drainDescendants+dispose fault 不退账——评审2号假绿腿 MU-1 补钉）。② **级联双形**（omo-hooks）：判据=durable activationName（冲突 durable 赢+NOTE、两臂皆不可用=开火前 fail-loud）；activation=逐成员 interrupt+精确 dispose（唯一清单 retainedActivationHandles）+整树兜底 drainDescendants([lead])；准入探测修复 rc.2 整面拒入洞；**F-1**（双评审收敛）：早退门第三把尺子 pendingDisposes===0（dispose 已发起须 join，"true=驻留已全部释放"契约）。③ **原生 Team 共存**：boot 断言=缺席（T4-B2b overlay 先例+N-T1）；team_task_* 无遮蔽经 team 场景 31/31 活体。④ **rc.2 三真 delta 钉测**：team_delete 即关 native 门（vs legacy keepInbox 相反）/claim 单 turn 完整 cycle/重启交回新 root 不重绑 durable lead。⑤ **标记机制教训**：场景 MOCKROLE 只暂存旧形 roster-seats 字节而新形 persona 由 child preset 承载（裁定③）——场景标记必须落**新形真载体**（buildAgentPersona 首行）。⑥ **pending 读竞速**（评审1号阻断 A）：过渡宿主共享 shape 未 settle 的 pending 读使判别漂移——显式 knob 修复；"0.2.0 双面对外"说伪亲证（startActivation 0 命中）。⑦ **并发事故**：两 builder 实例并写同树（§6）——合并产物经和解轮三轴审计+tester+双评审确认后提交，归属裁定=单实例串行纪律强化。⑧ **遗留**：rc.2 activation 全量门 3（49 场景）归 T12a；载波 helper 零调用点 F-1 追认（T12b 接线或删除）；dedup 叠加腿+原生 team_task 隔离断言零腿零登记（T12a/T12b 收口）；drive 场景计数=48（41→49→48 演化）。证据：`.omo/evidence/p65t10/`。

> - **2026-11-15 T10 修复轮（本会话恢复后收口）**——DSH 实例整体重启后，25 分钟观察哨零变异（HEAD 始终 `1a2f7ed`、porcelain=0；watch 日志 `.omo/evidence/p65t10/watch/watch.log`）；B1 tester 对已提交 HEAD `1a2f7ed` 独立复测登记三发现：DEFECT-B1T-1=门 1 红 TS2352（`roster-seats-activation-cold.test.ts:173`，`f410688` 引入且提交前未跑门 1）、DEFECT-B1T-2=kind 守卫假绿（M4 中和仍绿）、OBS-B1T-3=shape reader 无直钉。修复 commit `20b81d6`（三测试文件 +176/-2，生产码零改动），门 1 红转绿、M4 假绿转绿；tester 独立复测 M4'/M3'/M5 三变异全红并 byte-exact 还原，全量门 2=112 files/2543 passed，双评审双 APPROVE。R1 登记两条非阻断 INFO（boot-markers console spy 全文件级、mkdtemp afterAll 清理），不改。recovery 全程走 `studio2207/Qwen3.8-Flash-Next-oQ4e-mtp`（builder/tester）+ `opencode-go/muse-spark-1.3-contributor` 与 `minimax-cn/MiniMax-M3.1-Flash` 双评审。证据：`.omo/evidence/p65t10/{watch,b1-tester,b6,b6-tester,b6-r1,b6-r2}/`。
>
> - **2026-11-16 T11 收口（B1 安装器双形 + B2 fresh-install 驱动）**——① **安装器 declarative 双形**：新形按 explore child preset 行→concerto 行顺序写入，原生 `agent-team`/`tool-agent-team` 以 MANAGED `disabled:true` overlay 隔离并落 D18/F-11 等四条 boundary 文案；新增 `OMO_INSTALL_FROM_LOCAL` 本地源钮；旧形 0.2.0 产物逐字节保留。`TESTED_MAX=0.2.0-rc.2` 不动，`OMO_ALLOW_UNTESTED_DSH=1` 只 lift 上界守卫、不参与 shape 选择，与 T13 钉测对齐。② **门 6**：c41 五臂（0.2.0-rc.2 / 0.2.2-rc.2 / 0.2.2-rc.1+override=c41.1 判别式红腿 / 0.2.9-rc.1±override）+c42+census 42/49；tester 抓出 D-P65T11-B1-01 判别式放宽仍绿的假绿后补 c41.1，M2 重放仅 c41.1 红、M2′ 防恒真。③ **fresh-install 双腿真跑**：legacy **38/38**、rc2 **63/63**；覆盖 concerto session+首轮 prompt（1+1）、持久化 `tool/call` 的真实 `call_omo_explore` 委派、explore 子会话真实 read 的 call↔result 配对、rc2 对 `omo-explore`+`concerto` 双目标 resolve 的 not-threw/not-broken（legacy=concerto）、wire 实名面 F-10/F-11/AC-6b/bundle-off，以及 rc2 无 override 的 5 断言守卫拒绝探针。每腿 `LEG_REQUIRED_CHECK_IDS` 全量注册并加 emitted-id 反查，双向求差=∅；评审1号 F-A MAJOR 抓出注册表缺 25 id（legacy 9+rc2 16）后修复，差量复审 APPROVE。④ **未测边界**：bundle-ON 双腿均 **NOT RUN**（离线沙箱沿 host-global-probe 先例登记归档，不阻断），不得写成两态真机已测。⑤ **提交与复测**：B1=`5808717`、B2=`5e05c2f`；B1 tester 初测抓假绿、b1-tester2 复测 PASS，B2 tester 两轮共七项攻击/负例（首轮暴露名称提取空转与守卫恒真并修复，次轮三项负例全红）；B1 双评审 APPROVE，B2 双评审均完成首轮+差量复审且终审 APPROVE（R1 初审 REQUEST_CHANGES→差量 APPROVE，R2 两轮 APPROVE）。⑥ **收尾遗留/建议登记（非本轮已修）**：B2-R2-delta D-01/D-02=子会话 read 配对未限定子日志范围、配对条件偏松，属收紧型，建议 T12a 顺手处理；B2-R1 F-C=PROBE_JS 语义漂移仍只靠双腿 raw run 捕获；bundle-ON 真机补测归 T12a；B1-R2 F1 旧形整字节 hash 钉不补，随 T12b 删旧形自然消失；B1-R1 I1=用户自有无标记 `agent-team` 行触发 fail-closed census 拒绝，登记不改。证据锚：`.omo/evidence/p65t11/`。
>
> - **2026-11-17 T12a 收口（双版本全链/L2 证据 + 待激活 flip）**——① **同一 HEAD 双版本 8 门真跑**：legacy 腿 8/8 全绿零回归（门3 e2e 48/48、门2 全量 vitest 113 files/2559、门8 proofs 8/8、门6 static 42/42）；rc.2 腿经 A–E 修复轮，A=门2 7 红→全绿 + 门8 5/8→8/8（产品码零改动），B/C/D=门3 18 红→43P/5R，E=满载 `team-keyword-mode` flake 以锚序+quiescence+场景专属窗终修；最终 rc.2=门1/2/4/5/6/7/8 绿 + 门3 **43 PASS/5 RED**，不得改写成 8/8 全绿。② **门3 剩余 5 红=G 族 4 项产品缺口**：G-B1 fetch 无 SSRF 前置守卫（跨 `webfetch-private-target-unprobed` 与 `web-search-fetch-roundtrip` 两场景）、G-B2 空回正不覆盖 wake-splice、G-B3 凭据缺失时 rc.2 摘面使 refusal 不可达、G-B4 畸形 tool-call 丢块 + `MALFORMED_RESPONSE`；业主 2026-11-16 裁定保红登记并归 T12b。③ D20 探针=rc.2 树 `dsh-lsp*` 三面缺席绿；session store 双 `DSH_HOME` 隔离绿（store 零交集 + 0.2.0 读 v3 REJECT 由 Q-17 既有证据覆盖）。④ Q-16/Q-17 同 HEAD 收口：fresh-install 双腿 **39/39 + 64/64**，F-10/F-11/AC-6b/bundle-OFF 锚点在册；bundle-ON=业主裁定正式豁免登记，不冒称真机已测。⑤ **L2 真机 0.2.2-rc.2 最终 28/28 PASS**：canonical=`l2-run3/l2-rc2.md`，真实 DeepSeek 双路由、约 96s；三次真跑定方差——run1 needle-stale 已修且冻结日志 reanalyze=28/28，run2=lead 自发 `team_delete` 行为方差，run3 全绿；`l2-drive.mjs` rc.2 支路三处门控 + needle 双臂，文件位于 git-ignored 证据区。⑥ **flip 体原子性发现**：compat 行 + `TESTED_MAX` + `verify-concerto-static.mjs:1371` c41 臂 + tests + 文案必须同 commit；全局 dsh 仍为 0.2.0-rc.2 时无安全预落地部分。⑦ **业主三裁定**：F-8 v0.2 别名不动 / 全局 dsh 暂不升级 / bundle-ON 豁免。⑧ **待激活清单在册**：`.omo/evidence/p65t12a/b4/pending-activation.md` 登记 npm 全局升级与回滚命令、`bump-dsh.sh 0.2.2-rc.2` 完整序列、README/CHANGELOG 更新点、flip 同 commit 清单及 8 门验收前置；`dsh --version` 与 pin 一致、compat `tested` 行可被 bump 门1接受两判定项随激活日达成，本次依业主裁定以“代码/证据/判据全部交付 + 激活清单在册”口径收口，**完整 pin/compat flip 仍待激活，不冒称已完成**。⑨ T12a 期提交=`4c5c92e`（B1 遗留收口代码）+ `2579ea0`（B2 修复批）。⑩ **遗留归 T12b**：G 族 4 项、腿③ JSON 转义针脚（T11-B1 R2-F1）、腿④ 4 名硬编码假红面、fresh-install 证据根默认别名 F4、drive 负语料 activation 面跳过 + `rewriteActivationCopy` 同源两边同动（B2-R2-F2/F3）、`check-l2-evidence` 0/3 历史行处置、bump cutoff 联网复验 raw。证据锚：`.omo/evidence/p65t12a/`。
>
> - **2026-12-06–09 T12b 收口（激活 flip + bump + 删旧形 + 最终 HEAD）**——① **激活日（业主 2026-12-06 裁定“先激活再删旧形”）**：全局 dsh 升 `0.2.2-rc.2`（npm 拦 4 包 install 脚本登记），flip 同 commit `96c4c9c` 落 compat `tested` + `TESTED_MAX` + c41 臂 + 文案，并取当日新鲜 L2 **28/28**；R2 活体 npm 实测抓出假 dist-tag **19 天漂移**，经三轮差量收敛，F-3 警告去门化由业主裁定并加 d11 防再腐门。bump 批 `9364e36` 因门 3 G 族上游缺口无法自走 DONE，业主裁定例外收口：门 4–8 补跑归档 + 门 3 **43/5** 口径 + `continue-on-error`/机器校验步载体化（第 6 红、名单漂移、全绿伪造各自硬红；`OMO_G_FAMILY_ROSTER` tracked 自包含）；pi-ai 冻结 `1.5.2` 对齐 CI 冻结树，ci-local 门 3 采集改文件重定向防管道截尾；第 6 红 `team-create-and-message` 满载时序 flake 以 mock `anchorText`/`holdText` 锚序机制修复（D6，判据/roster 零改动）。② **删旧形 `f39b9d2`**（D17(c) 单独提交，B1a–h 七轮）：产品 legacy 层全删（**−5073 行**；composition/team 旧通道/installer 旧块/doctor-lite 形面），测试腿清理 **1923/1923**，proofs/e2e 单形化（DP-3）；场景单形改写经**仲裁 ARB-1**=19 非 G 迁 child-preset 真载体转绿、5 G 保红腿指纹 **10/4/3/2/4**、D=0 豁免口径保持；leadTurns 归属修复经**仲裁 ARB-2**=否决裸改 `>=3` 假绿，改锚序 + 同回合归属 + 上限 **3..4**；c10 legacy-trio 退役、census **49→44**，c24 识别式翻 child 载体不削门，U+0085 门移植，`check-l2-evidence` 落 DP-4（业主裁定 DP-1/DP-2/DP-3/DP-4），残留清零且 grep 完成门=**0 残留死分支**。③ **最终 HEAD 证据**（`f39b9d2`，`final-head/` 与 T12a 双形期证据区分）：ci-local 全链 **exit=0**（门 3 豁免机器校验 PASS、红集恰 G 族），fresh **64/64**；L2 真机诚实 **26/28**（2 红=真模型发送次数方差、非代码；compat 行仍指 flip 日 28/28 新鲜证据；run2 挂起未产 verdict，未伪造）。④ **Phase 6.5 关项判定**：T0–T12b 全 `[x]`，**可关项**；遗留均登记有归属——G 族 4 上游缺口（CI 豁免机械载体在册；上游修复后补跑 bump DONE + 退役豁免=业主专属）；c24 child-face 对账单向 MEDIUM 非阻断（最小修复=`writeFileSync` 枚举 >1 即红 + 横幅措辞限定，随下一触及批）；bundle-ON 真机豁免（业主）；F-8 v0.2 别名冻结（业主）；安装器渲染输入旧形=设计保留；其余 INFO=接口残名 `TeamContinuableChannel` 改名建议、过期注释、N-1/N-2 scripts 词汇专批、manual-testing 行号锚定改符号、c24-F1 settle 接线取舍、`phase1-tasks.md:290` 历史残留。⑤ T12b 期提交=`96c4c9c`（flip）+ `9364e36`（bump）+ `f39b9d2`（删旧形）+ 本台账；各批评审终局均双 APPROVE（flip 三轮/bump 五轮/删旧形一轮，中间 REQUEST_CHANGES 逐项闭环）；技术仲裁 ARB-1/ARB-2 两次（业主 2026-12-08 授权技术争议直裁）。证据锚：`.omo/evidence/p65t12b/`。
>
> - **2026-12-10–11 T12b PR #24 外部评审修复管线收口（F1–F8 + G 族豁免退役）**——PR #24 两条外部评审均为 **Request changes**，经 **ARB-4** 逐条裁定后拆八批修复；每批均完成 tester 独立复测与双评审终局双 APPROVE。① **F1 默认路径**（R2-B1，`3624c2b`）：三消费面 shape 判定删除、全链去 `OMO_RUNTIME_SHAPE` 旋钮，producer 注册判别保留；无旋钮实证 `team-create-and-message` 67/67、`ultrawork-keyword-injected` 27/27 两场景转绿。② **F2 SSRF**（R1-1，`dc41dee` + F2b 记录面微修）：webfetch pre-execute 对已判定私网目标具名 deny、`next()`/原生 dispatch/私网 fixture 请求均零，豁免 **5→3**；DNS rebinding 残面不冒称闭合。③ **F3 drain**（R2-M1，`cf6a9a8`）：修复 `team_delete` 后同 root 仍可委派，正常路径逐 activation 精确 dispose，整树 drain 仅留具名 GAP 兜底且开火明示 `DRAINING`/连坐影响，新增删后 ack 无 `DRAINING` + 非同队 explore 真跑双尾腿；R2 切节点审计另发现 **MU-1**=留账重试在真机不可自愈（宿主 memoize dispose 失败后复用同一已拒 promise），登记随下批。④ **F4 版本区间**（业主决策①，`98fd8be`）：安装器精确 pin `0.2.2-rc.2`、否则写盘前具名拒（dev override 不越 `TESTED_MAX`），compat `0.2.0-rc.2` 迁 `untested` 并以 DROPPED/BROKEN 历史口径注记，README 双语补实际 SSRF 防护/残面，d12 新钉 CI pin，decisions 落 **D22–D25**；**F4b** 修复 R2 MAJOR=fresh 驱动未同步新决策体（真实 A/B 失同步 61/64、exit 3），闭环后真驱动 **65/65**。⑤ **F5 健康模型**（业主决策②，`870abc4`）：任一必需 child 注册/回读失败即整体 FAILED、逆序释放全部已持有 disposer、零 Concerto 暴露；**F5b** 对称修复 D1=`f5-verify` 探针撞出的 Concerto disposer 门序不对称（先入释放集再判 readback，broken/throw 臂亦零残留）。⑥ **F6 测试模型**（业主决策③，`b380144`）：L2 九席 opt-in override 到 `studio2207/Qwen3.8-Flash-Next-oQ4e-mtp`，保 `sisyphus`/`multimodal-looker`，生产 roster 不动；F6b 让 `team_create` 成员面消费同一 override 且默认零变化，F6 真机 L2 **28/28**、深度付费仅 lead；**F6c** 修复 R2 MAJOR=保护席 fail-loud 误打在 README 明文生产 env 上，改显式 opt-in 门，env-collision 三场景复放全 no-throw。⑦ **F7 hook/场景退役与重划**（`71c9e08`）：empty-task detector 及其场景沿 H-23 先例退役、主线程 H-07 台账同步翻转；G-B4 改真实 stdio MCP fixture 触发转绿，G-B3 按上游真实行为重划断言转绿；机器校验孪生块重钉 **46 PASS/1 RED/47**。⑧ **F8 G 族豁免退役**（业主 2026-12-10 裁定，`e8f7aed`）：删除 `continue-on-error`，机器校验反转为 **47 PASS/0 RED/47 + verdict=PASS**，roster 空数组漂移钉保留（回填名即红）并同步散文；**最终 HEAD 全量 e2e 47 PASS/0 RED/47 首次全绿 + ci-local 八门全绿 exit=0、无豁免语义**。⑨ 技术仲裁链补齐：**ARB-2**=notice wake 错位归属，**ARB-3**=roster-parade settle 判据洞，**ARB-4**=本次外部评审逐条裁定；R2 评审链两次技术失败切节点（其中 F3 切至 `opencode-go-openai/minimax-m3.1-flash`）。证据锚：`.omo/evidence/p65t12b/{arb-2,arb-3,arb-4,f1,f1-verify,f1-r1,f1-r2,f2,f2-verify,f2-r2,f2b,f3,f3-verify,f3-r1,f3-r2,f4,f4-verify,f4-r1,f4-r2,f4b,f4b-r2,f5,f5-verify,f5-r1,f5-r2,f5b,f6,f6-r1,f6-r2,f6b,f6c,f6c-r1,f6c-r2,f7,f7b,f7-r2,f8,f8-r2}/`。
>
> - **2026-12-13 T12b 第二轮评审修复（F9 系列，commit 59a3644）**——PR #24 第二轮评审（评审对象 09fe6d1）两阻断经 ARB-5 裁定实锤并修复：①**stop-continuation 级联**（原 M1 修复漏项）：正常路径仍固定整树 drain 而场景证明 stop 后会话未结束——改精确 dispose 主路径（backstopFired=GAP 名单非空才装兜底；零 GAP 零整树 drain+精确收摊行 "session stays open for new delegation"；收摊行按 backstopFired 分岔）+stop 场景真 explore 尾腿双钉；②**冷恢复误判 GAP**（真新增发现）：durable activationName/sessionId 跨重启保留而句柄账 rebuildIndexes 清空→普通 delete 误判 GAP 整树 drain+DRAINING 闭闸——真面调查（catalog 行无 resident/epoch 字段、宿主真存活账不公开、行上唯一信号=activity）→classifySubagentLiveness 三态（running=resident/GAP 兜底+DRAINING 明示；inactive/无行=cold 只清账+tombstone+明示 cold-recovery；diagnostic/畸形=unobservable 按 GAP——F9g 边界修正）+重启真机腿（team-task-claim 并入 restartAdoptAndAudit 四拍：SIGTERM→adopt→force cold delete 无 DRAINING→explore 复活真起真关）+stop 场景钉作用域化（durable 窗口边界 openTime/delegationAcked，旧形逐字同义回落）+postStopDelegationTailTurnsAreEchoes durable 化（计数精确三次间歇实锤：CI=1/本地=2/第三形态=0——通知族两来源谁先落盘决定计数；改每枚尾轮须 durable 通知解释+成员 completion 两表示四负例 ARB-6 闭环复核通过）+team-create.ts 越界类型（+9 行纯类型 listDescendants 接口，ARB-5 阻断 A 授权链）；验证：全量 e2e 47/0/47 EXIT=0（多次）+ci-local 八门全绿 exit=0+ARB-6 闭环复核通过；登记：F9j INDEX hole-2 腿记录更正（实为恒绿）、驱动内旧 splice 正例 source 字段一致性随纯测试整理批、保护成员席防御臂现役 roster 不可达仅单元钉承载。证据：`.omo/evidence/p65t12b/{arb-5,arb-6,f9c..f9k}/`。
>
---

## 1. 进度总表

| # | 任务 | WP | 依赖 | 估算 | 状态 |
|---|---|---|---|---|---|
| T0 | 基线与守卫（compat 行 / 安装器上界 / worktree） | WP-0 | — | 0.5–1 d | [x] |
| T1 | 钉测 Q-1…Q-17（逐 Q 独立交付，全部闭环才放行） | WP-0 | T0 | 1–1.5 d | [x] |
| T2a | `{{cwd}}` 新形删除 + workingDirectory 代码 + 纯夹具负例 | WP-1 | T0, Q-9 | 0.5–1 d | [x] |
| T2b | 运行时首轮 prompt 证据（concerto + 1+1） | WP-1 | T2a, T4, T7, T11 | 0.5–1 d | [x]（证据由 T11/T12a/T12b fresh 真跑承接，见 T2b 栏） |
| T3 | roster builder + 10 个 child preset + restriction 元数据 | WP-2 | T1 Q-1/Q-3/Q-13 | 1.5–2 d | [x] |
| T4 | 委派行改造 + 显式 shape + 注册编排 + post-boot 引用验证 | WP-2 | T3, Q-1/Q-2/Q-4/Q-15 | 2–2.5 d | [x] |
| T5 | 静态门 / doctor-lite / probe 改读子 preset + global + restriction | WP-2 | T4 | 1.5–2.5 d | [x] |
| T6 | 身份面迁移（3 个消费者 + 拆分金丝雀 + legacy/反例） | WP-3 | T4, Q-4 | 1–2 d | [x] |
| T7 | e2e 通用委派夹具与 AC-6a/6b/explore/parade + name/control-tool/global/bundle 断言 | WP-4 | T2a, T4, T5, T6 | 2.5–3.5 d | [x] |
| T8 | hook 处置 + activation-name/control-tool 文案 + active skills/references 盘点与适配 | WP-4 | T1 Q-7/Q-14, T4, T7 | 2–2.5 d | [x] |
| T9 | proofs（route logging / maxdepth / guardrail / run-proofs）迁移到 rc.2 扁平 activation | WP-4 | T2a, T4, T6, Q-12 | 1–2 d | [x] |
| T10 | Team 双通道 + 精确 dispose/drainDescendants + stop-continuation 级联 + 原生 Team 隔离 + team e2e/L2 | WP-5 | Q-5/Q-6/Q-17, T2a, T4 | 3.5–4.5 d | [x] |
| T11 | 安装器 1+1 child preset + 上界/dev 覆盖 + 真实 fresh install 驱动 | WP-6 | Q-8, T2a, T5, T10 | 1.5–2 d | [x]（证据见 T11 栏） |
| T12a | 同一 HEAD 的 0.2.0+0.2.2-rc.2 双完整 L1（session store 隔离）+ 0.2.2-rc.2 L2 + compat `tested` + pin 翻转 | WP-6 | T2b–T11 | 2–2.5 d | [x]（已激活（T12b 激活日）；双形期证据见 T12a 栏） |
| T12b | 删旧形 + 最终 HEAD 全链/L2 + 关项 | WP-6 | T12a | 0.5–1 d | [x]（PR #24 外部评审 F1–F8 管线完成；最终 HEAD `e8f7aed` 全量 e2e 47/0/47 + ci-local 八门全绿；证据见 T12b 栏） |

---

## 2. 任务详情

### T0 — 基线与守卫

**做什么**

1. **锁定全局运行时不升级**：确认并记录 `dsh --version` = `0.2.0-rc.2`、`command -v dsh`、npm dist-tags（`latest=0.2.2-rc.1`、`next=0.2.2-rc.2`）。T12a 之前**不得**为 Phase 6.5 执行 `npm i -g @deepseek-ai/dsh`；隐式 latest 会装成 rc.1，不是目标。把“全局 `dsh` 保持 0.2.0-rc.2”写入 T0 证据。
2. **固定上游 tag 与 worktree**：核对 `dsh-v0.2.2-rc.2` = `ddac96760b6edf8fa0fe17cbdcf0b512f4c12b2c`；在 `~/GithubRepo/deepseek-harness` 建 `git worktree add ../dsh-0.2.2 dsh-v0.2.2-rc.2`，不要污染只读 clone。
3. **建立 rc.2 隔离安装树**：在独立 prefix（如 `/tmp/dsh-0.2.2-rc.2`）显式安装 `@deepseek-ai/dsh@0.2.2-rc.2`；不要依赖 `latest`/`next` 隐式选择。安装必须带按 `scripts/bump-dsh.sh` / `release-process` 同一算法计算并固定的 `--before=<截止点>`，并记录：安装命令、`--before`、安装后 `dsh --version`、解析到的 `@deepseek-ai/dsh*` 版本与数量。0.2.1-rc.5 的 `/tmp/dsh021` 与 rc.1 历史安装树仅供复核回放，不做适配探针。
4. **建立 rc.2 专用运行环境**：为 T1/T2/e2e/proofs/fresh-install 设置独立 `DSH_HOME`（如 `/tmp/omo-p65-rc2-home`）与独立 profile；所有 rc.2 boot 必须通过隔离安装树的 `dsh` 二进制并指向该 `DSH_HOME`。禁止复用全局 0.2.0 的 profile、session store 或日常 Session；记录实际 `DSH_HOME`/profile 路径作为证据。catalog v3 的 Session 不得进入 0.2.0 环境。
5. **记录基线探针**：在该隔离环境记录 rc.2 安装树的无 `dsh-lsp*` 探针（D20 复探）、`dsh --dump-config` 中的 `agent-team`/`tool-agent-team`/`tool-subagent-control` 行，以及 `fs-observation-policy`、`tool-fs.applyPatch` 当前值。
6. **登记 compat 与安装器守卫**：`.omo/compat.yaml` 增加 `untested` 主行 `dsh: 0.2.2-rc.2`、`omo: 4.19.4`、`since: 2026-11-12`，note 指向复核报告；辅助行 `0.2.1-rc.5`、`0.2.2-rc.1`、`0.2.2-alpha.3`；`node scripts/render-compat-matrix.mjs`。`scripts/install-concerto.sh` 增加"已测试上界"守卫（初始 `TESTED_MAX=0.2.0-rc.2`；T12a 改 0.2.2-rc.2），并在安装器 overlay 设计稿中预留原生 `agent-team`/`tool-agent-team` 的禁用/隔离处置（F-11）；提供与 `compat=tested` 分离的 dev-only 覆盖（如 `OMO_ALLOW_UNTESTED_DSH=1`），避免 T11 被自己的守卫阻断（M-1）。
7. **同步文档**：README/install 指南记录"0.2.2-rc.2 以内未验证、v0.2 别名不动"，明确区分 `next=0.2.2-rc.2` 与 `latest=0.2.2-rc.1`，并声明 T0 的全局/隔离环境纪律。

**完成判定**

- 全局 `dsh --version` 仍为 `0.2.0-rc.2`，并有证据证明没有把 rc.2 装进全局；CI pin 未移动；
- `dsh-v0.2.2-rc.2` worktree、隔离安装 tree、`--before` 截止点、安装后版本解析结果在案；
- rc.2 的 `DSH_HOME`、profile、session store 均为独立路径并在证据栏记录，未复用日常 0.2.0 环境；
- `node scripts/render-compat-matrix.mjs --check` 绿；
- 安装器守卫有负例（0.2.2-rc.2 被拒/警告）与正例（0.2.0 通过）；
- rc.2 base 的原生 Team 行与 control 工具行已记录，且禁用/隔离方案进入 T1 Q-17/T10/T11 的判定。

**证据栏**：
- ① 全局/CI：`dsh --version` → `0.2.0-rc.2`，全程无 `npm i -g`，`git diff .github/` → 空（CI pin 未动）→ `.omo/evidence/p65t0/01-global-runtime.txt`、`.omo/evidence/p65t0/08-tester.md`。
- ② worktree：`git -C ~/GithubRepo/dsh-0.2.2 rev-parse HEAD` → `ddac96760b6edf8fa0fe17cbdcf0b512f4c12b2c`，`describe --tags --exact-match` → `dsh-v0.2.2-rc.2`，08 复测一致 → `.omo/evidence/p65t0/02-worktree.txt`、`.omo/evidence/p65t0/08-tester.md`。
- ③ 隔离树：`npm install --prefix /tmp/dsh-0.2.2-rc.2 --before=2026-11-12T12:34:52.647Z … @deepseek-ai/dsh@0.2.2-rc.2` → rc=0；`cutoff_for` → successor=`none`，`verify_cutoff` → `ok`；安装后 `dsh --version` → `0.2.2-rc.2`，family lock=327、全为 rc.2，08 独立复算版本/解析一致 → `.omo/evidence/p65t0/03-install-tree.txt`、`.omo/evidence/p65t0/08-tester.md`。
- ④ 运行环境：`DSH_HOME=/tmp/omo-p65-rc2-home`、profile=`p65-rc2`（`…/profiles/p65-rc2/`），session store 限定在该 DSH_HOME 惰性生成；`~/.dsh` 无 p65/rc.2 痕迹，08 复测环境成立 → `.omo/evidence/p65t0/04-runtime-home.txt`、`.omo/evidence/p65t0/08-tester.md`。
- ⑤ 基线探针：`find … -name '*lsp*' | wc -l` → `0`；dump 含 `agent-team`/`tool-agent-team`/`tool-subagent-control`，`fs-observation-policy disabled:true`，`tool-fs.applyPatch=false` ×4；评审2 对 05b 字节级复现 `diff=0`，08 抽验一致 → `.omo/evidence/p65t0/05-baseline-probes.txt`、`.omo/evidence/p65t0/05b-dump-config-full.txt`、`.omo/evidence/p65t0/08-tester.md`。
- ⑥ compat/守卫：`.omo/compat.yaml` 主行=`0.2.2-rc.2 untested / omo=4.19.4 / since=2026-11-12` + 3 辅助行；`node scripts/render-compat-matrix.mjs --check` → `are current`。`scripts/install-concerto.sh` 的 `TESTED_MAX=0.2.0-rc.2` 守卫经 `tests/omo-agents/installer-declaration-face.test.ts` T33 8 例及真实调用验证：0.2.2-rc.2 具名拒绝零写入、0.2.0 通过、`OMO_ALLOW_UNTESTED_DSH=1` 放行并 WARNING → `.omo/evidence/p65t0/06-builder-b2.md`、`.omo/evidence/p65t0/08-tester.md`、`.omo/evidence/p65t0/09-final-stat.txt`。
- ⑦ 文档/F-11：README 与 install 指南双语记录 rc.2 未验证、T0 纪律及 v0.2 别名不动；F-11 原生 Team 禁用/隔离预留已登记，dump 锚点=05b L284–289 → `README.md`、`README_zh-CN.md`、`docs/install-concerto.md`、`docs/install-concerto_zh-CN.md`、`docs/plans/phase6.5-dev/p65-t0-installer-overlay-notes.md`、`.omo/evidence/p65t0/07-docs.md`。
- 收尾：双评审双 APPROVE（R1：2 MINOR+3 INFO；R2：5 MINOR+5 INFO）→ 仲裁 A/B/C/D/E/F 修复、G 延后、H/I/J 驳回 → delta 复审双 APPROVE（余 4 条 INFO 已订正）；`vitest` 75/75、矩阵 `--check` 绿、`check-docs-consistency` 10/10。

---

### T1 — 钉测 Q-1…Q-17（阻断）

**做什么**：按计划书 §6.2 逐 Q 做最小实测，每个 Q 独立记录命令、关键输出、结论。**不得只读代码不跑**；涉及 runtime 的 Q 用 `/tmp` 的 0.2.2-rc.2 安装树 + 真实 boot。**全部 Q 闭环才放行**（评审 M-3）；阻断 Q（Q-1…Q-6、Q-8、Q-9、Q-12、Q-13、**Q-16/Q-17**）任一为"不可行"时，停止对应 WP 并回报业主；**Q-13、Q-16、Q-17 均为硬阻断**，不得用具名边界替代插件线退出标准，亦不得只做代码阅读就宣称 rc.2 delta 已消化。

**完成判定**

- Q-1（shape 探测点/注册顺序/broken/disposer）、Q-2（reference 校验/route）、Q-3（child preset 独立挂载）、Q-4（身份三源真实数据）、Q-5（rc.2 扁平 startActivation/delivery/name）、Q-6（精确 dispose/drainDescendants）、Q-7（activation name 与续聊提示）、Q-8（安装器顺序/上界/原生 Team 行）、Q-9（workingDirectory）、Q-10（mock 兼容）、Q-11（preset picker）、Q-12（残留 API）、Q-13（Host global/restriction + new control tools，硬阻断）、Q-14（skills 清单）、Q-15（shape/Post-boot resolve）、Q-16（0.2.2 基础 delta）、Q-17（rc.2 委派/Team/native-Team/catalog 增量，硬阻断）全部有结论；
- 任一阻断 Q 结论为"不可行"时，停止 WP-2/WP-5 并回报业主，不自行改设计。

**证据栏**：建议落 `.omo/evidence/p65t1/`（git-ignored；每 Q 独立文件 + 独立复测/双评审/仲裁记录）。逐 Q 状态：

| Q | 状态 | 结论（一句话） | 证据 |
|---|---|---|---|
| Q-12 | 静态半边闭环（运行半边留待 T9） | 旧 API 残留全在 WP-4/T9 迁移范围内且量级与计划对齐（drive 55 / smoke 3 / maxdepth 3 ✅）；`startActivation`/`SubagentActivation` 代码面=0（新形未开工），委派 API 确为迁移前；live 调用集中 team-create:292,329 / team-delete:242 / stop-continuation-guard:734 / omo-hooks/index:745 / 安装器实发件 concerto-plugin.host.js:435,753（后者未在 WP-4 清单点名，须并入 WP-4/WP-6 交界）；vendor 文本（run_in_background 46 处）归 Q-14 消费侧，不计 T9 迁移 | `.omo/evidence/p65t1/q12-legacy-api-inventory.md` + b1-tester.md（独立复测 PASS，8 处事实缺陷修复闭环）+ r1/r2-review(+delta).md + arbiter-b1.md |
| Q-14 | 闭环 | 需消费侧改写的模型可见面 = 13 个 vendor 文件 + 非 vendor 的 atlas-persona/delegation-roster/remove-ai-slops.ts:109/task-resume-info.ts:250；三路径落点：(a) `omo-commands/src/skills.ts:462` 注册侧、(b) omo-hooks **已有**以 `exec.name==='read'` 为闸的 read post-execute 实体行（directory-readme-injector，T8 须先裁决叠加/顺序/content 保留语义，非纯净新增）、(c) `keyword-detector/messages.ts:186-188+241`；verify-licenses 基线 `checked=66 · violations=0 · skipped=43`（vendor 正文不入遍历集，前提成立） | `.omo/evidence/p65t1/q14-skills-inventory.md`（同上评审链） |
| Q-3 | 闭环 | 最小 child preset（persona + tool-fs read/readImage + bash）可独立挂载（register/list/resolve/dispose 全净、broken 缺席），不依赖父 preset/自定义服务；隐性前提=web-app 层 + `sampleOverCapGlobResults` 必写；**运行时注册不进 `--dump-config`**（组合树断言必须运行时读回）；悬空引用在独立挂载场景同样三面不可见（与 Q-1 一致） | `.omo/evidence/p65t1/q3-child-preset-probe.md` + probe-b2b/ + b2b-tester.md（run6 独立复跑）+ r1/r2-review-b2b(-delta).md + arbiter-b2b.md |
| Q-15 | 闭环 | `omoRuntimeShape` 跨插件服务契约可行（A provide/B inject 两版各验，判别互斥）；**inject 无门槛激活**（provider 缺席→消费者照常触发、strict undefined、访问器抛）⇒ 消费者必须 fail-loud；post-boot resolve 首个成功观测点 3.139–3.271s、**仅插件内 post-settle 可行**（HTTP face 401 含 remote.mux）；安装器判别式 `semver.valid(v)!==null && 原始串全等 '0.2.2-rc.2'`（粗粒度误收 4/8 弃用）；resolve 三态语义钉死（容器不检内部目标 / absent THREW / broken 字段可辨，H-4 机制保留） | `.omo/evidence/p65t1/q15-shape-resolve-probe.md` + discriminator.mjs v1.1.0 + b2b-tester.md（run6）+ r1/r2-review-b2b(-delta).md + arbiter-b2b.md |
| Q-5 | 闭环 | 扁平 `startActivation` 直调三前提：**content-block 数组 prompt**（字符串不抛但被 `withResultDeliveryGuidance` 的 `[...prompt]` 静默展开为单字符 block，T10 直调警告已入 plan §4.6）+ `label` + `signal`；delivery 实测：`caller` 零完成通知（自 await `activation.result`→`{output,stopReason:'completed'}`）、`parent` 恰 1 条 name 化通知+真实唤醒；name 缺省 `agent-N`、重用 THREW `DUPLICATE_AGENT_NAME`（catalog 永久占位，单 parent 生命周期实测，跨重启留 Q-17/T10）；service 句柄 own={childId,dispose,messageId,name,result} 无 kind，`{kind:'activation',name}` 是工具面包装（§5(e) 已区分）；团队 relay 去重留 Q-17/T10 | `.omo/evidence/p65t1/q5-activation-probe.md` + probe-b3a v1.2.0 + b3a-raw/run12-clean* + b3a-tester.md（run2/3/13-clean 三轮独立复现，干净初态 5/5 PASS）+ r1/r2-review-b3a(-delta).md + arbiter-b3a.md |
| Q-9 | 闭环 | `workingDirectory`+`tool-working-directory` **base 默认挂载**（dump L89-92）；`ensure(agent,signal)` 返回 header.cwd；**首触 ensure 不发 change 事件**（源码 :122 门控）⇒ T2a 三消费点必须读 ensure 返回值、不得等事件；`set`→`working-directory/change` 负载 `{cwd:<abs>}` 可订阅 | `.omo/evidence/p65t1/q9-workingdir-probe.md`（同上评审链） |
| Q-2 | 闭环 | route 三层落盘（descriptor / request header / mock 回显）；`agentOptions` 胜、缺省继承父请求头 route；preset 不能承载 route（mount 期 `agent-default-model` 冲突 THREW）；bogus model 照落（校验在运行期）⇒ **T4 保留 `agentOptions` 前提成立**；descriptor 非 route 健康证明，T4 不得新增此类门 | `.omo/evidence/p65t1/q2-route-probe.md` + probe-b3b/ + b3b-tester.md + r1/r2-review-b3b(-delta).md + arbiter-b3b.md |
| Q-4 | 闭环 | 新 child `header.agentPreset`=child preset id、descriptor **无 persona/toolFilter**（F-5 实证）；fork 会话 `agentPreset` 字段缺席、fork+agentPreset THREW；未指定⇒header 不写字段（继承在组成层 `composeFrom`）⇒**不可用 header 判 child**；**投影=f(header, selected 事件) 非第三独立源**（plan §4.4 内嵌注已钉死：P 胜禁短路/undecidable 保守/事件仅布尔判别位/冷恢复须重复断言）；冷恢复身份字段一致可读 | `.omo/evidence/p65t1/q4-identity-probe.md`（同上评审链） |
| Q-6 | 闭环 | `activation.dispose()` 精确单释放、幂等（memoize）、**dispose≠durable 销毁（send_message 复活）**；`drainDescendants` 双向 resolved、**drain 单向门**（drain 后再委派 THREW `is draining; not admitted`）；**orphan 断言禁依赖 namesOf/agents.list/agents.get 任一**（T10 判据改 store/事件面+多轮采样）；嵌套 depth=2 可造 | `.omo/evidence/p65t1/q6-dispose-probe.md`（同上评审链） |
| Q-7 | 闭环 | parent 委派工具 description 自带 `send_message` 续聊指引、live 完成通知逐字 name 化；tool-result 仅 `started subagent <name>` 无指引；真模块 `decideTaskResumeInfo` 对 rc.2 `{kind:'activation'}` 走文本回退并生成过期 `send_message(agent_id=…)`＝**重复且参数名错误** ⇒ **T8 裁定输入倾向退役**（保留则三改缺一不可：activation+name 识别/文本回退短路/`agent=` 参数名） | `.omo/evidence/p65t1/q7-taskresume-probe.md`（同上评审链） |
| Q-13 | **硬阻断解除（可行）** | `ctx.tools.restrict` 仍公开；child ctx 取自 `agent/created` serial listener（settled 后再 restrict THREW `inactive context`）；**allow 白名单为主语义**（allow 自动覆盖晚注册工具、deny 不覆盖；sanitize 取 root 全局视图交集，禁拿可见并集）；unknown-name THREW 原子无部分生效；per-agent disposer 精确 lift、重入 guard 无递归、`agent/disposed` 可订阅清理、fail-closed；**请求 schema 层实证**：looker allow 收口恰 `["read","read_image"]`（真实委派+真实 read 往返+BEFORE 对照含 `working_directory`）；原生 `team_task_*` 带 `when(enabled)` 门**默认不入请求 schema**，真实默认泄漏面=`working_directory`（F-11 隔离仍必做）；剩余边界（bundle-enabled 委派形态等）登记 T3/T7/T11/T12a | `.omo/evidence/p65t1/q13-restriction-probe.md` + probe-b4/ + b4-tester.md（run1 green=22/red=1，独立探针+真实工具往返）+ r1/r2-review-b4.md（双 APPROVE） |
| Q-16 | **闭环：不破 plugin/preset 面** | 六条 delta 逐条实测+官方指南对照：① fs-observation 默认 disabled（dump+源码 event-only，不破）；② **D-B4-1** `tool-fs.applyPatch` 在 rc.2 非 docs 配置面全树无 `true`（standard 实为 false，指南文本过时且更安全）；③ **D-B4-2** loader/include 实测 `1.1.0/1.1.0`（非指南的 1.0.0-rc.8/1.1.1），`commit(change)` 实测成立；④ purpose 空底座+生产方声明；⑤ pi-ai 50/10 源码钉死；⑥ projection frame `changes` 形坐实（真实帧直采留 T9/T12a） | `.omo/evidence/p65t1/q16-delta-probe.md`（同上评审链） |
| Q-17 | **硬阻断解除（可行闭合）** | ③ 控制工具：`send_message{agent,message}`/`interrupt_agent{agent}`（`agent_id` THREW）；`list_agents` 行键 ⊆ 三键，**name=根绝对树路径名对全体 caller 一致**（短名/agent_id 拒）；`wait_agent` 真实挂起；④ service `drainChildren`/`listChildren`/`list`=undefined×3；⑥ catalog v3：rc.2 store 行 0.2.0 只读 accepted=0（142→162），判别腿 v0/v1 ACCEPT、v2/v3 REJECT（R-24 成立）；⑦ reminder `<system-reminder>` user-role 包装三证；Team 最小面：3 成员互发/完成/精确 dispose+drain 幂等/无孤儿（store/事件面）/嵌套 team_task_create THREW 配置门；**maxDepth=全树绝对深度语义**；未测归 T10：跨重启 name 重用/冷恢复、Teams 板启用嵌套、external provider 中断 | `.omo/evidence/p65t1/q17-rc2-delta-probe.md` + probe-b5a/ + b5a-tester.md（run5 green=42/red=0，独立探针+双 canary）+ r1/r2-review-b5a.md（双 APPROVE） |
| Q-8 | 闭环（⚠️非阻断） | 安装器 declarative 行序可控（`write_patch_row` 保序；"声明序=注册序"为源码推断+边界注，T11 判据建议 `compositionInventory()`）；版本门=默认具名拒绝零写入 + dev 覆盖放行+WARNING（**D25 实测输入**；上界语义注：0.2.0 稳定版被放行，T12a 翻 pin 后 0.2.2 稳定版同理须复核）；安装产物在 rc.2 `broken=PRESENT`（F-8 风险实锤） | `.omo/evidence/p65t1/q8-installer-probe.md` + b5b-raw/ + b5b-tester.md（三臂攻击：伪造版本拒/界上真装）+ r1/r2-review-b5b.md（双 APPROVE） |
| Q-10 | 闭环（限定面，非阻断） | 现有 mock 兼容成立（B3a/B3b/B5a 三个真实 boot 批次 mock 驱动完整委派轮，双方言 SSE/文本流 OK）；**未验面具名登记**：`/models` official 路由（全仓零触点）、Anthropic 方言 rc.2 实跑、purpose 请求体断言——归 T7；R-10/R-11 缓解有效 | `.omo/evidence/p65t1/q10-mock-compat.md`（同上评审链） |
| Q-11 | 闭环（静态面；浏览器 UI 面 T12a 补证，非阻断） | `PresetDefinition` 五键 schema 无 `hidden`（源码亲读）；`order` 殿后实测有效（registry :596 `?? Infinity`）；内部 preset 必然可见（remoteExportList 无隐藏通道）；浏览器列表 UI 未验（HTTP face 401 含 remote.mux）→ T12a L2 补证 | `.omo/evidence/p65t1/q11-webpicker-probe.md`（同上评审链） |
| Q-1 | 闭环 | ①注册顺序非 API 前提（乱序同样 resolved、无 broken）；②`register()` 正常路径不抛、失败只落 roster `broken`（不可解析插件=`never started`；旧形 `persona` 触发 F-2 逐字报错；缺 `agentPreset`/非法 id/**单键 `backgroundMode:true` 静默通过**，空 id/重复 id 会直抛）；③disposer 幂等、逆序注销回基线；④shape 探测：`ctx.get('subagents')`/`agentPresets` 在 `apply()` 同步段**两版均不可达**（探测点后移 post-settle/inject，plan §4.1/§4.3 已 DoD-d 修订），`startActivation`↔`startContinuable` 互斥判别稳定；⑤`sampleOverCapGlobResults` 两版必填 | `.omo/evidence/p65t1/q1-registration-probe.md` + probe-b2/（探针）+ b2a-tester.md（独立探针 probe-t 双金丝雀复测 PASS，D1–D5 闭环）+ r1/r2-review-b2a.md（双 APPROVE） |

**收口记录**：B1 双评审首轮 R1=APPROVE / R2=REQUEST_CHANGES（R2-01 MAJOR 假绿：既有 read 闸被漏计）→ 仲裁 12 VALID/1 INVALID → builder 修复 + tester 复测 8/8 CLOSED → delta 复审双 APPROVE → 剩余 MINOR/INFO 收口（R2-D01/D02/D03/D06 等）。B2a：tester 独立复测（自建 probe-t，双金丝雀）PASS，D1–D5 闭环 → 双评审双 APPROVE（r1 6 项 / r2 10 项，均非阻塞）→ MINOR/INFO 收口（R1-F-1…5、R2-F-01…07/10）；plan §4.1/§4.3 shape 探测点 DoD-d 修订随本批提交。B2b：双评审首轮双 REQUEST_CHANGES（H-4 宽结论：探针测的是容器而非悬空目标）→ 仲裁全部 VALID（机制保留）→ builder 撤回宽结论 + 三腿补测（resolve(悬空目标) THREW / broken 字段可辨 / 判别式脚本化）+ tester 独立差量复跑 PASS（run6）→ 差量复审（r1 REQUEST_CHANGES 收窄至 tester 文本落地 / r2 APPROVE）→ 二轮修复（discriminator v1.1.0 semver 闸 + mutation selfcheck；tester 原位作废标记）→ 复审轮二（r1 APPROVE / r2 APPROVE）→ 主线程 T11/T4/WP-6 三处澄清随批提交；遗留 🟢 cosmetic 项见 r2-review-b2b-delta2.md F-01…F-09 与 r1 RD3-02/03（不阻塞，登记不修）。B3a：tester 首轮 FAIL（D-01 MAJOR 首触 ensure 不发 change 归因错、D-02 MAJOR 启动链路未归档）→ builder 修复（run11 归档+复现）→ tester run12 复现 CLOSED → 双评审（r1 APPROVE / r2 切换节点后 REQUEST_CHANGES：幽灵步骤+prompt 静默字符化）→ 仲裁 11 VALID/2 INVALID → builder 干净复跑（run12-clean v1.2.0）+ tester 干净初态复跑 5/5 PASS（含 string 损坏对照腿证明断言可红）→ 差量复审双 APPROVE → MINOR/INFO 收口；plan §4.6 直调警告/§5(e) 工具面区分随批提交。链切换记录：评审2号链 `minimax-cn/MiniMax-M3.1-Flash` 同节点重试 1 次仍技术失败（subagent run failed ×2），按授权顺序切换 `opencode-go-openai/minimax-m3.1-flash`（任务书不变）。B3b：tester 独立复现 100%（自建探针+第四通道 store 直解）+ 6 处文档缺陷修复 + 2 新事实（selected 事件非唯一判据、agents.get 非恒 ABSENT）→ 双评审（r1 APPROVE / r2 REQUEST_CHANGES：假实测引证+投影语义误述）→ 仲裁 13 VALID/2 INVALID（假引证删除、投影=f(header,事件) 钉死）→ builder/tester 修复 + 主线程 plan §4.4 内嵌注 → 差量复审（r1 APPROVE 2 MINOR / r2 REQUEST_CHANGES 4 MINOR）→ 收口（plan presetForSession/冷恢复断言/433ms→131/crossref 锚）→ 复审轮三 r2 窄确认 APPROVE；plan/tasks DoD-d 同步随批提交。遗留 INFO（I-1…I-6，含 tasks T6 弃用 API 名与金丝雀具体化）登记不阻塞，T6/T8 开工时吸收。B4（硬阻断）：tester 独立复现（自建探针+真实工具往返，run1 green=22/red=1）+ 3 处锚点缺陷修复 + N-T1 新事实（team_task_* 默认不入 schema，真实泄漏面=working_directory；T3 须 allow 语义）→ 双评审双 APPROVE（r1 6 项/r2 2 MINOR+6 INFO+加强事实 S-1，均不阻断）→ builder 载体归属收口；plan §4.3 allow 语义 DoD-d 与修订记录随批提交。B5a（硬阻断 Q-17）：builder run1 部分完成（探针五缺陷修复）→ 接续 run2 收完 → tester run5 独立复现 green=42/red=0 + 5 处文档缺陷修复（寻址定性更正）→ 双评审双 APPROVE（r1 R1-01 moderate 超claim 已修；r2 8 项表述级）→ builder 收口 + plan §4.6 name 契约 DoD-d 随批提交。B5b：builder 真实安装器沙箱双端实测 + tester 三臂攻击复验 → 双评审双 APPROVE（文档口径级发现已收口）→ plan B5b 修订记录随批提交。**T1 总收口**：17 个 Q 全部有结论，无"不可行"阻断项；WP-2/WP-4/WP-5 放行条件满足。全批证据目录 `.omo/evidence/p65t1/`（git-ignored）。

---

### T2a — `{{cwd}}` 新形删除 + workingDirectory 代码 + 纯夹具

**做什么**

- **仅新形**删除 `patches/omo-dsh/omo-agents/concerto/agent.cordis.yml` 的 `suffix: Your working directory is {{cwd}}.`；1+1 静态模板的 legacy 形保留 suffix 到 T12b（R2-M-6）。
- 迁移 `prometheus-md-only.ts`、`ulw-execute.ts`（真正读取 `readSessionCwd` 的文件；`context-builder.ts` 只接收目录参数）、`directory-readme-injector.ts` 的工作区根读取到 `ctx.workingDirectory.ensure(agent, signal)`；保留 `header.cwd` 仅作原始项目身份；明确 `ulw-execute.ts` dispose 缓存键（按工作区根丢弃记忆）是迁到 effective cwd 还是保留 header.cwd，并加测试；
- 检查**新形**无残留 `{{`；**旧形仅允许指定的 `{{cwd}}` suffix**，其他变量仍拒绝（R3-M-4）；保留 `system-prompt.ts` 的 `{{` 拒绝守卫；
- 负例：夹具 preset 带 `{{cwd}}` 时组装必须抛错。

**完成判定**

- 纯夹具证明新形无 `{{cwd}}`、旧形保留 suffix；负例抛出 `unknown prompt variable`；
- 三个目录消费点的单测/纯夹具覆盖 `working_directory({cd})` 前后读值。

> 真实 boot 的首轮 prompt 证据移到 T2b（需 T4/T7/T11 完成）。

**证据栏**：
- ① B1 双形渲染（c2eecad）：concerto 模板 suffix 行**保留**，`renderConcertoComposition` 新增显式 `stripCwdSuffix` 剥离开关（默认=旧形零字节变化，6 处既有调用点全部缺省）；`assertLegacyPersonaVariablesWhitelisted` 真门=变量计数恰好 1 + `CONCERTO_LEGACY_CWD_SUFFIX_LINE` 行级逐字恰好 1（仲裁 D1 修复，堵住"删 suffix 行+正文单处 {{cwd}}"静默 GREEN 缝隙，旧形实测红）；新形输出零 `{{` 且 loader 方言 parse 非空+无 string disabled；负例：`{{cwd}}` 注入组装路径 THROW 锚定 `unknown prompt variable`（守卫源码零改动）、`{{model}}` 两形皆红、剥离开关遇缺席/成双 suffix 行 loud 红。D2（注释字节计入普查=fail-closed 有意，模板注释须零 `{{`，T11 接入同门同法处理）与 D5（`{{{cwd}}}` 由 dsh renderPrompt 运行时兜底）登记不修 → `.omo/evidence/p65t2a/b1/`（builder/tester/r1/r1-delta/r2-review/r2-review-delta/arbiter）；vitest tests/omo-agents/ 476 passed、tsc 0。
- ② B2 workingDirectory 迁移：三消费点（prometheus-md-only / ulw-execute / directory-readme-injector）cwd 源迁 `workingDirectory.ensure(agent, signal)`，回退链=服务在场读 **ensure 返回值**（Q-9：首触无事件）→ 服务缺席（0.2.0 实测 `ctx.inject(['workingDirectory'])` 对不存在服务不抛不回调、`ctx.get`=undefined，探针留证）→ `readSessionCwd`（header.cwd，legacy 保留）；ensure 抛错 fail-open（回退/短路不抛出）；abort 类错误短路 `undefined` 不用陈旧根（收口轮 R1-M2）；`context-builder.ts` 仅注释。缓存键**迁 effective cwd**（主线程裁定）：键=inventoryFor 实参、cd 后新目录=新键；失效=per-session `usedCwds` WeakMap 在 `session/disposed` 逐键 invalidate（"按工作区根丢弃记忆"更精确；跨会话共享键代价说明保留改写）；同会话 cd 不重注入由既有幂等守卫承接（注记②收窄+用例⑧钉住，同会话重注入若 T2b/T8 需要另裁）；未加 `working-directory/change` 订阅（论证四条入注释）。注册期 NOTE 恰一次（三 hook 逐 hook 常量可 grep，never-fires 形态覆盖）→ `.omo/evidence/p65t2a/b2/`（builder/tester/r1/r1-delta/r2-review/r2-review-delta/、inject-absence-probe.raw、mutation-final 12/12 有牙）；vitest tests/omo-hooks/ 776 passed、tsc 0、omo-commands 354 passed。
- 收尾：B1 双评审双 APPROVE（仲裁 D1/D3/D4/D6/D7 VALID 修复、D2/D5 登记不修）→ B2 双评审双 APPROVE（tester T1/T2 修复闭环：NOTE 恰一次+探针留证；收口轮 R1-M1/M2+R2-I-3+证据面三项）→ 差量复审双 APPROVE。遗留登记：R1-D1-LOW/D2-LOW（prometheus ④b 行为级区分、ulw ④c 端到端 abort）、R2-D-I-1/I-2/I-3（NOTE 字面量断言、prometheus fallbackSignal 兜底、M-I 头行）；0.2.2-rc.2 真机 ensure 沿用 Q-9 钉测，T2b 承接首轮 prompt 证据。

---

### T2b — 运行时首轮 prompt 证据

**做什么**

- 在 0.2.2-rc.2 上真实 boot concerto session，完成首轮 prompt（含 `tool-subagent-control` 的当前工具目录 dump）；
- 在 1+1 fresh install（T11 产物）上创建 session，完成首轮 prompt；
- 不以 Web readiness 代替。

**完成判定**

- concerto 与 1+1 各有首轮 prompt 的真实日志证据；
- 旧形（0.2.0）保留 suffix，新形（0.2.2-rc.2）无 suffix，二者各有断言；runtime context 断言按 `source.kind`/`source.sections` 读取，不按旧文本字面精确匹配。

**证据栏**：由 T11/T12a fresh-install 真跑承接闭环，T12b 最终 HEAD 再复跑：
- ① 双形期 concerto + 1+1 session、首轮 prompt、真实委派与工具目录证据见 `.omo/evidence/p65t11/b2/`、`b2-fix2/`（legacy **38/38**、rc2 **63/63**）；同 HEAD 刷新件 `.omo/evidence/p65t12a/fresh-samehead/` 为 legacy **39/39** + rc2 **64/64**，raw 明确含 `first-prompt-turn-completed` 两腿、legacy `patch-contains:{{cwd}}`、rc2 `patch-absent:{{cwd}}`，并以 probe/wire JSON 留结构化工具面而非 Web readiness 替代。
- ② 删旧形后的单形最终复跑见 `.omo/evidence/p65t12b/final-head/fresh/` 与 `fresh-install-drive.raw`（rc2 **64/64**、`FRESH_RC=0`）；旧形只引用 T12a 历史证据，不倒写为最终 HEAD 双腿。

---

### T3 — roster builder + 10 个 child preset 定义

**做什么**

- `roster.ts` 增 `presetId`；新增纯函数 `buildChildPresetDefinitions()`，按类生成 10 个 `PresetDefinition`：
  - read-only：`tool-fs` read/readImage 开、write/edit 关；无委派行；
  - worker：read/write/edit 全开；无委派行；
  - atlas：全开 + 委派行（引用叶子 preset）；
  - multimodal-looker：只挂 read/readImage，并生成 `allow:['read','read_image']` 的 restriction 元数据；
- **per-child restriction layer**（H-3/R2-H-3）：builder 同时导出每类 allow/deny；`omo-agents` 在 child Agent 的 `agent.ctx` 上调用仍公开的 `ctx.tools.restrict`（0.2.2-rc.2 未删除），按 effective preset/roster 类施加；**T1-B4 钉死：以 allow 白名单为主语义**（allow 自动覆盖晚注册工具，deny 不覆盖；sanitize 取 root 全局视图交集，禁拿可见并集）；实现必须含 **per-agent disposer**（替换旧规则前 dispose 旧层）、**同步重入 guard**（dispose→restrict 触发的 `tools/change` 不得递归）、`agent/disposed` 清理、失败 loud marker/fail-closed。Q-13 不可行即停止并回报，不允许用具名边界替代插件线。1+1 线无 owner，另记具名边界（T11）。**0.2.2-rc.2 增量：所有 child preset 的 `tool-fs` config 显式 `applyPatch:false`，并把 `apply_patch` 加进 read-only/worker 的 deny 元数据；looker 的 allow 集合必须同时排除 `send_message`/`list_agents`/`wait_agent`/`interrupt_agent` 与条件性 `team_task_*`**（F-10/F-11；T1-B4 修正：`team_task_*` 带 `when(enabled)` 门默认不入请求 schema，真实默认泄漏面=`working_directory`，隔离处置仍必做）。
- persona 文本由 `buildAgentPersona()` 注入子 preset 的 `dsh-persona.prefix`；
- 单测：10 个定义快照、类映射、restriction 元数据、persona 字节与源文件一致、无 `{{` 残留。

**完成判定**

- builder 纯函数单测绿；
- 生成结果中每个 preset 的插件行符合类表；
- 哨兵/计数由 builder 推导，不手写常数。

**证据栏**：
- ① B1 纯 builder（e96c75a）：`RosterEntry.presetId`（`omo-<seat>`，字面量=生产真源 + `childPresetId()` 测试不变量逐席双保险，仲裁 A1 ①+②+③）；`buildChildPresetDefinitions()` 10 定义（类矩阵 tool-fs 开关含 `applyPatch:false` 全类、共享行集与 concerto 模板 parse 逐字节 parity、looker 只挂 tool-fs+persona、atlas 委派行 `agentPreset`=presetId 无 persona/toolFilter/backgroundMode/allowedAgentPresets、Q-11 order=20+序/name=OMO <Seat>）；`restrictionFor` 元数据三态（read-only/worker deny=10 委派名+`apply_patch`+`subagent`+`subagent_fork`；looker allow=`['read','read_image']`；atlas/conductor 合法 undefined；缺/未知 class loud 抛 R-7）不动 `denyToolNamesFor`/legacy 渲染字节；快照字节恒等（env -i 复算 sha 一致）；计数全推导。遗留登记：`renderChildPresetSnapshot()` 在 src 无运行时消费者（WP-2 收口移测试侧）；JSDoc 行号锚过期（不修）。→ `.omo/evidence/p65t3/b1/`（builder/tester 145 项独立复算+变异、r1/r2-review、仲裁 A1-A6、r1/r2-review-delta）；vitest 499、tsc 0、verify-concerto-static 38/38。
- ② B2 restriction 运行时层：`agent/created` @mode serial 施加 `ctx.tools.restrict`（Q-13 逐条：allow 主语义+晚注册覆盖、deny∩root 全局视图禁可见并集、tools/change 无载荷全量重算、同步重入 guard depth=1、per-agent disposer lift+幂等、agent/disposed 清理、inactive→loud+fail-closed、unknown-name 原子→交集预处理）；失败=sanitized 重试恰一次→保守收口（allowlist→`allow:[]`、deny 席→委派核心∩child 视图）；空 deny 名单不打 APPLIED（⑥b 仓内钉，变异 if(false) 红）；身份判定三源（`composedPreset(ctx)`/rc.2 `presetForSession(session)`/`header.agentPreset`——0.2.0 子答 concerto→不施加+loud NOT-APPLIED，T6 落地前不猜）；**仲裁 D1 语义钉死：主 deny rung 取 root 全局视图交集（plan 字面），sanitize-retry/fallback 取 `definitions(agent)` child 视图**（fake 双面保真，⑦b `allow:['read']` 真实可达，双向变异红）；`working_directory` 不进 deny 元数据（主线程裁定：plan 类表仅已知委派名，T5 DoD 仅要求 looker 不出现——looker 经 allow 收口）。→ `.omo/evidence/p65t3/b2/`（builder/tester 两轮+r1/r2-review、仲裁 D1-D4、r1/r2-review-delta、变异 11+红）；vitest 520、tsc 0。
- 收尾：B1 双评审 REQUEST_CHANGES→仲裁 4 VALID/1 INVALID→修复→tester 复测→差量双 APPROVE；B2 双评审（R1 APPROVE/R2 REQUEST_CHANGES）→仲裁 D1/D2/D3 VALID+D4 部分→修复→tester 复测→差量双 APPROVE。遗留登记（不阻塞）：空 deny SKIP 前 dispose 旧层的短暂无层窗口（R1-F2）、knownExtras 死选项（R1-F4）、definitions() 投影抛错逃逸面与 NOT-APPLIED token 全覆盖口径（T6/T7 统一裁定）、D3 无仓内注入钉（roster 禁改面，scratch 双反证背书）、fake own-layer 口径边界、bundle-enabled/真实 boot restrict=T7/T12a 门。

---

### T4 — 委派行改造 + 双形态渲染 + 注册编排 + post-boot 引用验证

**做什么**

- `concerto/agent.cordis.yml` 的 10 个 `dsh-tool-subagent` 行：**新形**删除 `backgroundMode/persona/toolFilter`，加 `agentPreset: <id>`；保留 `provider/toolName/agentOptions/maxDepth`；不启用 `allowedAgentPresets`。**旧形**行保持现状（`persona`/`toolFilter`/`backgroundMode`），供 0.2.0 CI 使用。
- **双形态渲染与 shape 服务（H-1/R2-H-4）**：`omo-agents` 在 `apply()` 一次性解析 shape，提供 `omoRuntimeShape` 服务（`{shape, source}`），并作为**显式参数**传给 `renderConcertoComposition`/`syncConcertoPreset`/注册编排；`omo-hooks`/`omo-commands`/`omo-team` 注入消费，不可注入时用显式 `runtimeShape` 配置并 fail loud；安装器按**精确版本**（0.2.0-rc.2/0.2.2-rc.2）判别；skills 注册/读取按 shape 选文本变体。禁止在无 ctx 纯函数或 inject 回调里各自探测。保留 `runtimeShape: 'auto'|'legacy'|'child-preset'` 兜底；探测不可得时必须显式配置。输出 0.2.0 旧形（`persona`/`toolFilter`/`backgroundMode` + `{{cwd}}` suffix）与 0.2.2-rc.2 新形（`agentPreset`，无 suffix）；两形共用 `roster.ts` 单一来源；打 boot marker；`doctor-lite`/`verify-concerto-static`/`run-proofs`/prove 从各自安装树独立算 shape 并显式传入。
- `concerto-preset.ts`：新形按叶子 → atlas → concerto 注册；持有 11 个 disposer；注册阶段只打印 roster readback marker，**不调用 `resolve`**（diagnostic 可能等待 loader，且不得在 Host row activation 内调用，R2-H-2）；引用健康由 Host 外 post-boot probe 承担（逐目标 `resolve(targetId)` 三态语义见 plan §4.3 内嵌注；**group 形 readDocument 引用枚举可见性为 T4 必验残界**，T1-B2b F6）。旧形不注册 child preset，但保留现有 1+1/名册行为。
- **安装器模板改动不在 T4**：全部归 T11（T4 只提供可复用的 builder/render API）；T4 不依赖 installer/Q-8。
- 断言：省略 `agentPreset` 的委派行必须在静态门红（F1 旁路守卫）。

**完成判定**

- 0.2.2-rc.2 上 11 个 preset `broken` 全部缺席；post-boot probe 对每个委派行的**目标 id** 逐个 `resolve`（absent→THREW 记红、registered-but-broken→`broken` 字段在场即红；`resolve(容器)` 不检内部目标——T1-B2b 语义）；absent-id/broken-target 负例红；
- rc.2 base 原生 `agent-team`/`tool-agent-team` 行是否禁用/隔离有结论，且 boot 后工具目录不出现原生 `team_task_*` 遮蔽自建工具；
- 0.2.0 上旧形仍通过现有门（CI 绿）；0.2.2-rc.2 下旧形负例红、0.2.0 下新形负例红（错误形态必须红）；
- 双形 boot marker 可见，且两形的 roster/seat 数据逐项一致（parity 单测）；
- 注销后 roster 回到基线（无残留）。

**证据栏**：
- ① B1a 渲染面（8062591）：双模板文件（legacy `agent.cordis.yml` 字节零变化 sha `d1326efc…` 恒等；新建 `agent.cordis.child-preset.yml` census=21 全推导、10 委派行 `agentPreset` 哨兵、零 persona/toolFilter/backgroundMode/suffix）；`ConcertoRenderOptions.shape` 贯穿 render/sync/register（默认 legacy 零变化、无 opts 输出与基线 121740B 逐字节恒等、无探测）；双形 parity 臂（共享行 parse 恒等+10 席委派行语义映射+atlas 自引用 `omo-atlas`+maxDepth 2 钉）；F1 静态守卫 c30（新形每委派行必带 agentPreset、legacy 零检查、两臂有牙、诊断报文可定位错行）→ `.omo/evidence/p65t4/b1a/`；533 绿、tsc 0、gate 39/39、doctor-lite pass。
- ② B1b shape 服务+编排（ccced1b）：`omoRuntimeShape` q15 契约（互斥判别 `startActivation`↔`startContinuable`、有界轮询 250ms/上限 8s——实测 rc.2 首判 4012ms 早固定 settle 5.6s、explicit `runtimeShape`/`OMO_RUNTIME_SHAPE` 免探测、判别失败 fail-loud 零注册）；注册编排 leaf→atlas→concerto、11 disposer 逆序、readback marker 带 id、注册零 resolve（fake 计数器钉）；三消费者 inject+具名 NOTE fail-loud（面缺席不再沉默——tester 独立裁定采纳）；脚本 shape 第 5 槽显式传参（tester 曾报 4 槽假绿 HIGH，修复+四格红路实证 buggy/child=2）；doctor-lite 分形契约（legacy 输出串逐字零 diff；validated 侧 `backgroundMode` 默认 `one-shot` 假红规避，读 RAW row.config）→ `.omo/evidence/p65t4/b1b/`；576+1520 绿。
- ③ B2a rc.2 真实 boot 注册面（94ec942）：**11 preset broken 全缺席**（两次独立 boot：builder fix-run2 + tester，时序一致 ±10ms；firstAvail≈3.17s/判别≈4.0s/roster≈4.03s/首 resolve≈4.05s）；readDocument group 形嵌套枚举 10/10 目标 + resolve 三态（absent THREW `agent-preset/not-found`、broken 字段在场即红、容器不检内部目标）+ absent/broken 负例 2/2 红；**`tool-subagent-list-agents` 子路径行 legacy-only 剔除**（rc.2 exports 实证无该子路径+父行自带 list_agents/wait_agent/send_message/interrupt_agent=零功能损失；legacy 模板字节不动；SANCTIONED diff 双向钉+row-class 牙齿=新形全行 package-ROOT specifier）；探针自证缺陷（P01 永假/D06/D07 grep 过宽）修复原样留档 → `.omo/evidence/p65t4/b2a/`；582 绿、全仓 2330 绿。
- ④ B2b 原生 Team 处置+双形负例（3 tracked 收口提交）：**rc.2 测试 profile overlay** `agent-team`/`tool-agent-team` disabled=true（applyPatches 按 id 写回机制，dsh-app-boot :506-552）+ **运行时**断言（TB02 11/11 实现行+`team_list` recorded-difference 具名、TB05×4 self=true native=false 无遮蔽、TB06B 改名注明与 TB01 同源、native `team_task_*` 零出现、native 门文本=0、`agentTeams` 服务缺席）——**dump-config 只证配置输入不作运行时证据**；**rc.2 旧形负例红**（force legacy → 注册期 broken：persona `no longer supported`+list-agents never started；红形态前移至注册期而非 `unknown prompt variable`，如实钉测；`{{cwd}}` 在 readDocument 面在场）；**0.2.0 新形负例**（force child-preset → NG01 静默忽略 hits=0/NG02 子 preset 全注册无隔离=agentPreset 被忽略的可观测事实；**NG03 直证不可判定**——0.2.0 pre-prompt 工具面无值，verdict=OK_WITH_UNDECIDABLE 诚实登记非粉饰）；probe 三态判据（expectedRed 仅实测累加、UNDECIDABLE 独立计数、两世界 mock-replay 互异有牙）；**0.2.0 兼容缺陷修复**：`child-restriction.ts` definitions 面守卫（0.2.0 dsh-tools 无该面曾致 TypeError——neg020 实测 2 hits→修复后 0 hits+NOTE 恰一行+SKIP reason=definitions-face-absent；面恢复→recompute；撤守卫变异红复现原缺陷原文）→ `.omo/evidence/p65t4/b2b/`（三代 neg020 raw 演化+12 份 POST-HOC REPLAY 归档标注诚实）；588 绿。
- ⑤ 0.2.0 CI 面：vitest 全仓 2330 绿、verify-concerto-static 39/39、doctor-lite pass、run-proofs 8/8（dsh 0.2.0-rc.2 实跑留证 ci020/）；FACE A@0.2.0 旧形实跑 FA01-FA12 red=0。
- 收尾：五批均 tester 独立复测/复跑（含真实 boot 复跑）+双评审→仲裁→修复→差量复审双 APPROVE（B1a 直接收口；B1b/B2a/B2b 各经仲裁）。遗留登记（归 T5/T7/T12）：新形 FACE B 全链+toolFilter 词汇切换（T5）；NG03 直证需 0.2.0 pre-prompt 有值面；shape 缺席默认旧形 fail-loud（T5）；NG01 非空守卫；JSDoc 行号锚过期；020legacy 专属 driver 腿。

---

### T5 — 静态门 / doctor-lite / probe 改读子 preset 组合

**做什么**

- `verify-concerto-static.mjs` c10 族：从"行内 deny 列表"改为"子 preset 组合树 + Host global 工具层 + restriction 元数据"（Host global 层读 base bundle 的 root 工具行或运行时 dump，不能只看 concerto 模板）；断言 read-only/worker 无委派工具、atlas 有、looker 仅 read/read_image（global `working_directory` 也不得出现）；保留 c01–c09。**T12a 前**两形都接受（旧形读行内 persona/toolFilter，新形读 child preset），T12b 后只认新形。
- `doctor-lite.mjs`/`doctor-lite-core.ts`：新增 removed-key apply 检查（新形下 `persona`/`toolFilter` 必须红）；roster 契约按形态分派；**静态**校验每个 `agentPreset` 引用 id 在声明集合内（absent id 红；`resolve`/broken 是运行时检查，由 T4 定义的 Host 外 post-boot probe 承担）；保留 26 行 Config schema 校验。
- `doctor-lite`/`verify-concerto-static` 自身调用 `syncConcertoPreset`/render 时也显式传 shape（与 T4 的签名一致，不得各自探测）。
- `scripts/concerto-mode-probe.sh`：FACE B 按形态分派（旧形读 concerto 单文档；新形读 concerto + 10 子 preset）；roster 词汇去 `toolFilter`（新形）；保留 `isDefault/broken` 断言。
- 单测 `tests/omo-agents/roster-composition.test.ts` 同步；新增两形 parity 测试（同一 roster 生成的两形数据逐项一致）。

**完成判定**

- 门 4/6 在 0.2.0（旧形）与 0.2.2-rc.2（新形）上都绿；新形的 Host global 工具盘点包含 rc.2 的 `send_message`/`list_agents`/`wait_agent`（以及 base 默认隐藏的 `interrupt_agent`）；
- 新形下把 `persona` 加回委派行 → 门 4 红（负例）；
- 把某个子 preset 的委派工具行加回 → 门 6 红（负例）；
- parity 测试证明两形无数据漂移。

**证据栏**：
- ① B1 doctor-lite 形态分派（c57cc99）：`staticRuntimeShape`/`runtimeShapeSource` 与 `runtime-shape.ts:resolveExplicitRuntimeShape` 逐值钉齐（auto→default-legacy 诚实标注+垃圾具名拒收——tester D01 修复后三态文本有牙）；agentPreset absent-id 静态校验（声明集=`buildChildPresetDefinitions()` 含 atlas 内委派行，真门 6 向变异红）；census 门双形物化（legacy 32/child-preset 31 delta=`[tool-subagent-list-agents]` 推导、五槽出口+三态交叉断言双层防错槽——tester D02 修复）；removed-key 新形红（DoD 负例 1，模板副本 harness+真门红）；26 行 schema 保留；**rc.2 真机 schema 腿归 B3**（B1 静态面登记）→ `.omo/evidence/p65t5/b1/`；625 绿。
- ② B2 c31 组合树判定族（ce1fd9e）：新形 c31.1–6（组合树+Host global 固定清单静态面+`restrictionFor` 收口推导可见工具名集；read-only/worker 无 10 委派名+`apply_patch`、atlas 有、looker 恰 `{read,read_image}` 且 `working_directory` 不出现、双层咬合 c31.5/c31.6）；shape fail-loud dispatch（垃圾标签抛/缺省 legacy，19 垃圾标签亲验）；两形工具面语义 parity 臂（deny 三分支收口+working_directory 唯一 extra，独立 walker 逐名一致）；DoD 负例 2（子 preset 委派工具行加回→门红+provenance 具名）；c10 legacy 逐字节零变化 → `.omo/evidence/p65t5/b2/`；642 绿。门强度缺口（R2-F-01 ledger 错映射自指/F-02 c31 记录数无钉/F-06 注释）登记并入 B3。
- ③ B3 FACE B 新形真 boot+门强度收口：**c32 独立名单钉**（`INDEPENDENT_MODEL_FACING_NAMES` 非 ledger 同源，错映射/越权双向红）；**census CENSUS 钉**（39 legacy/46 child-preset 总数+c31.1…6 逐名恰一，删 emit→FAIL）；shape 缺席 fail-loud（SHAPE-MARKER-MISSING 结构化行锚钉，注释化变异红）；FACE B 新形 rc.2 真 boot **PASS（PROBE_EXIT=0，两次独立 run builder+tester 判定行对齐）**：child-face 断言（新形词汇 agentPreset/禁键全文不出现/类表 knob 逐值/委派名仅 atlas/working_directory 子面零出现/NG01 非空守卫 tracked）、`broken=`×10 ABSENT、T12-NEW PROOF 4 runs（knob ROW+真实 `tools.restrict` 含 2 open controls；**I-9 诚实注记：新形 write/edit 隔离对 inheriting child 依赖 row knobs，c31 覆盖 own face 非 host-global 继承，restriction=belt**）；**负例真 boot 红**（篡改模板→registration FAILED→read THREW `agent-preset/not-found`，NEG_EXIT=1）；BOUNDARY-T9 三腿显性跳过（route-logging/maxdepth/explore-toolfilter=T9 迁移，具名行×6+NOTE count，静默化无 tracked 牙登记 T9）；assert-team-probe-face.mjs 尾锚 TAIL-ONLY 放宽（rc.2 `: <detail>` 后缀——tester 纠正根因非文案漂移，8 态矩阵+self-test 21 腿）；台账三轮演化诚实（b3d PROBE_EXIT=1 原样留档、probe-faceb-final 归属更正）→ `.omo/evidence/p65t5/b3/`；646 绿、tsc 0、门 39/46、doctor-lite 双形 pass。
- 收尾：三批均 tester 独立复测+双评审→仲裁→修复→差量复审；B3 经三轮差量（R2 REQUEST_CHANGES→仲裁 8 项全 VALID→收口→微修→R2 APPROVE）。遗留登记（归 T7/T9/T12a）：**host-global 真机钉 OPEN**（root dump 实测 32 名/固定 6 中 4 在场/interrupt_agent+apply_patch 缺席/extra=28；definitions() 非 global 判别面——归 T7/T12a）；BOUNDARY-T9 tracked harness 断言（T9）；T12/T13 新形强制证据面与 route-logging/maxdepth executor proof 迁移（T9）；旧形 rc.2 真 boot 未跑（不得宣称已验）；probe "17 named legs" 文本漂移；NG03（T4 遗留）仍开放。

---

### T6 — 身份面迁移

**做什么**

- 新增 `readChildIdentity(session)`（或等价）：**先判 child**（`origin==='subagent'` 或 descriptor）→ **effective preset**（`sessionProjections.stateOf`，覆盖 header）→ **已知 child preset id** → legacy descriptor persona（H-2：0.2.0 旧 child 的 header 是父 `concerto`，不能短路；顶层会话选择内部 preset 不是 child）。
- `prometheus-md-only.ts`、`ulw-execute/identity.ts`、`keyword-detector/filters.ts` 改用新身份源；缓存值改 preset + legacy persona。
- 单测/e2e 按消费者拆分：prometheus→md-only、atlas→ulw、seat→keyword 各自正/反例；legacy 用**真实形状** `header='concerto' + descriptor.persona='omo-prometheus'`；另加 selected 覆盖 header、顶层选择内部 preset 两个反例。
- 更新 phase3 覆盖基线中这三行的身份说明。

**完成判定**

- 三面金丝雀全绿；
- 历史子会话夹具不回归；
- 不再有代码把 `descriptor.persona` 当新 child 的唯一身份源。

**证据栏**：
- ① B1 数据层+prometheus（cbb023f）：omo-hooks 新共享模块 `src/child-identity.ts`——`readChildIdentity` 判定序=origin 单源 child 判据（`header.origin==='subagent'`，两版 childSessionMeta 硬字面量同面）→ 非 child 短路（顶层选择内部 preset 反例结构保证）→ 双读面分派（rc.2 registry `presetForSession` :479 优先、0.2.0 `sessionProjections.stateOf(session,'agentPreset')` 各用本版非废弃面、both 时 call-counter 钉仅 registry 被调、抛=不可读并入⑤不抛）→ known 集（`deriveChildPresetIds`=`omo-<id>` 派生非重复名单，repo 测试钉===roster presetId 集）→ presetId 正判 → legacy descriptor persona 回退 → undecidable；prometheus 缓存改 `CachedIdentity{presetId?,legacyPersona?}` 三态（resolved 补缓存/undecidable 永不缓存/child:false 缓存 `{}`）+warm/cold 双态；:42-43 漂移文本（"子 agentPreset 与父相同"）按 Q-4 更正；registrar 延迟注入加固（两条独立 inject 臂+getter+NOTE 恰一行——B2 收口）。5 类金丝雀+tester 51 断言独立探针+3 攻击全红。
- ② B2 ulw+keyword：identity.ts 新增 `readAtlasIdentity` 双形判定（preset==='omo-atlas' 优先/legacy 锚回退，旧函数字节输出不变）+`!found` 静默 fail-open 登记（rc.2 activation descriptor 无 persona）；keyword `resolveRosterSeatByIdentity`（非 child 一律无席位=H-2；legacy 反查逐字保留）+`isSeatIdentityUndecidable` 两腿皆空才整跳（旧判据生产不可达≠零调用更正登记，删死代码归 T12b）；三 registrar 延迟注入范式统一（合成一条永不触发的教训规避）；**DoD"不再有代码把 descriptor.persona 当唯一身份源"达成**（grep+代码核对，descriptor.persona 仅 legacy 回退路径）。
- ③ B3 基线+联合钉+真 boot 金丝雀（ff87746）：manifest.ts:754/:803/:856-859+index.ts:370/:493-496 五处 summary 按新身份源更新（说明性元数据判定零动）；phase3-hooks.md H-26/H-32+phase4-commands.md C-08/H-33 四行第 4 格语义摘要（第 5 格状态词逐字未动、FORWARD_PROMISE_SCENARIOS 空集保持、coverage 门 15/15）；**联合钉** child-identity×child-restriction 共享输入重叠域矩阵+DIV-1..4 具名分歧（concetto+persona：hooks=legacyPersona 回退 × agents=inherited-concerto NOT-APPLIED——两裁定方向差异如实钉死）；**rc.2 真 boot 金丝雀 warm 16 绿/cold 11 绿**（三面断言 header/presetForSession/descriptor-persona=null + agents.resume 三值一致 + 两侧 presetId 正判 + legacy 回放；v0.1.0 4 RED 归因留档=store flush 时序/store 桩无投影面设计内）→ `.omo/evidence/p65t6/b3/`。
- ④ 事故与修复留痕：**门 6 在 cbb023f..B3 曾红 36/39**（c12/c13/c21 指向新增 src/hooks/child-identity.ts——评审2号发现，主线程终局回归漏跑门 6 责任事实如实登记 gate-fix.md）；修复=文件头署名块（先例 keyword-detector/constants.ts+services/stop-continuation-guard.ts）+迁 `src/child-identity.ts`（c13 不扫 src/ 顶层，11 specifier 同步）+NOTICES 28→27 计数同 commit 回 **39/39**；tester D1 证据链断裂（引用 B1 旧 raw 50/5 而称 51/0）经仲裁定责→新 raw 51/0+成因登记（仅 concerto 项可确证探针口径修订、其余四项不可唯一归因——不臆造）。
- 收尾：B1/B2 双评审（R1 APPROVE/R2 REQUEST_CHANGES）→仲裁（D1 阻断证据门/D4 仅登记不删代码/manifest 归 B3/R1-F1 驳回）→修复→差量双 APPROVE；B3 双评审双 APPROVE（R2 携出门 6 红阻断项→修复回 39/39）。遗留登记：warm/cold=夹具重建≠Q-4 §d 真冷恢复（真二次 boot 归 T9/T12）；两套 undecidable 判据并存删死代码归 T12b；rc.2 registry 注入可见性真实 boot 观测归 T9/T12；注释自引行号漂移归 T12b。

---

### T7 — e2e 委派夹具迁移

**做什么**

- `tests/e2e/drive.mjs`：55 处 `run_in_background`、54 处 persona/descriptor 断言在新形改为 activation + preset；所有 rc.2 委派结果从旧 id 字段改为 `name`（T1-B1 实测留痕 2026-11-12：`drive.mjs` 无 `subagentId` 字面字段，真实旧 id 字段为 `sessionId`/`agentId`/`childId`/`childSessionId`，按语义逐字段迁移，不机械全替换），控制调用从 `agent_id` 改为 `agent`；旧形保留 `foreground` 对照到 T12b；更新 AC-6a/6b、explore/demo、roster parade。**T12a 前**夹具按显式 shape 分派；T12b 后删旧分支。**task-resume/empty-task 不在 T7 范围内**：由 T8 先裁定保留/退役，T8 承接这两类夹具并重跑受影响门 3（R3-M-1）。
- 新增 Host global/bundle 断言：looker 在 base global 工具存在时仍只有 `read`/`read_image`（不含 `send_message`/`list_agents`/`wait_agent`/`interrupt_agent`/`team_task_*`）；bundle 选中时 global 委派工具被 shadow/restrict（插件线不得具名放行；1+1 线另记具名边界）；新增 name 唯一性/默认 `agent-N` 命名负例。
- `smoke-real.mjs` 3 处、`prove-explore-maxdepth.mjs` 3 处同步。
- 至少每条 P0/P1 保留一条真实 boot 场景；负例：新形下伪造 `foreground` 结果必须红。

**完成判定**

- 门 3 在 0.2.0（旧形）与 0.2.2-rc.2（新形）上**通用场景**全绿；task-resume/empty-task 的最终门 3 由 T8 收口；
- 负例注入 `foreground` 结果时断言红；
- 委派工具面断言读组合树，不读行配置。

**证据栏**：
- ① 基础设施+8 场景双形迁移（1bd7034）：`OMO_E2E_SHAPE=legacy|activation` 显式分派（非法 loud）、`DELEGATION_ID_MIGRATION` 语义映射（childId→name/childSessionId→name+根树路径、sessionId=131 会话域/agentId=26 席位域保留具名、agent_id=2 文案）、双形帧 helper（activation 面真机 schema `dsh-tool-subagent:408-430/:466-476`+完成通知 `dsh-subagent:434-436` 整句——T7B1-T-01 缺前缀缺陷修复+异源真值 `T7B2_RC2_TRUTH` 双向钉）、合并层行为钉（仲裁 D1 MAJOR：face guard 前真调 scenarioShapeChecks、变异③④具名红）、legacy 通知 id 主语修正（0.2.0 `:613-616` 实测非"无通知"——仲裁 D3，tester 自相矛盾处勘误）、伪造 foreground 负例逐场景接线（forge-landed 钉+activation 具名红/legacy 静默）、task-resume/empty-task 簇 T8 隔离（前向锚定+双簇对称切片+空转 vacuity 修复）；门 3 legacy 48/48（651s 基线）→ 后 49/49×2（670s）。→ `.omo/evidence/p65t7/{b1,b2}/`
- ② rc.2 子集收口（d31f443）：**真 delta 钉测四项入库**——①rc.2 pi-ai 模型键 `chat:` 命名空间（`seatModelIdsMatch` 三函数+catalog/effective 双侧比较面，pinned 裸名书面决定不动）；②rc.2 `agentPresets/read` 无 `persona: |-`（read-face 双形化 spawnSync 显式传形+禁回落物化）；③rc.2 `maxActiveSubagents` 默认 8（ActivationPool.reserve :1177，第 9/10 委派拒）→ 场景 seedSandbox 追加 10+`rc2ActiveChildCapacityContract` 腿；④嵌套 wake=depth-1 fiber 存活期 mid-turn inbox splice 唯一通道（notifySettlement :2181 静默丢弃实测、wait_agent 探针钉测嵌套树相对名）；activation settle 状态机（teardown race 修复：conductor 即返+child 零 request→`awaitActivationChildSettle` 递归 parentSession+durable turn/end+name 化通知+4s 静默窗口）→ `.omo/evidence/p65t7/b3/t7b{4,5,6}-*`
- ③ 新场景+门面（d31f443）：`host-global-restriction` 入默认链（48→49）——探针双通道落盘（agent/created readback boot/session marker）、13→31 checks、8 defect 腿自钉、Q-5 `DUPLICATE_AGENT_NAME` 逐字落、bundle 关闭态委派工具缺席绿、census 5 断言按面门控（q13OracleBoundary 先例；承载面出现自动退役）；smoke-real 双形迁移（内联窄缝+`runShapeCrossCheck` 动态比对防第二引擎）；maxdepth 旧形保活零 diff（rc.2 腿=BOUNDARY-T9 归 T9）。
- ④ DoD 对账：**门 3 legacy 49/49（0.2.0，670s×2 独立复跑）**+**rc.2 子集+新场景 6/6 绿（activation 面真 boot，新场景 31/31 checks）**+负例 foreground 红全链+委派工具面读组合树+每 P0/P1 代表真 boot（legacy 49 场景全 boot+rc.2 6 场景）。→ `.omo/evidence/p65t7/b3/`（t7b1-t7b11 台账+raw）+tester t7b11（50/50+49/49+6 场景+4 变异全红）+双评审双 APPROVE（r1-final/r2-final）。
- 收尾遗留登记：**rc.2 activation 全量门 3（49 场景）未跑——归 T12a flip**（R2-N1；新形侧现只有 6 场景活体证据）；bundle 选中态 shadow/restrict=具名边界（沙箱无 bundle，Q-13 钉测形态）；child-face 禁回落无牙（R2-F1）、4s 窗常量/命名空间闭集枚举无腿钉（R2-F2/F3）归 T9/T12b；容量播种回读改进（D-T41-01）；`prove-explore-maxdepth` rc.2 激活腿归 T9（BOUNDARY-T9）；team-* 簇随 T10 迁移；background-notification-log 场景归 T8。

---

### T8 — hook 处置与文案

**做什么**

- `background-notification`：**新形退役 subagent 分支**，只保留 bash job；旧形保留 legacy subagent 分支到 T12b；phase3 覆盖基线登记两种形态；单测保留 bash 分支。
- `task-resume-info`/`empty-task-response-detector`：**T8 先裁定**保留/退役，**T8 承接**这两类夹具（T7 不覆盖）并重跑受影响门 3，使 T7 的 DoD 不再在完成后被重开；若保留，`task-resume-info` 新形识别 `activation` + `name` 并生成 `send_message(agent="<name>", message="...")`；旧形保留旧识别；退役则从 manifest/覆盖基线删除并记录理由（R2-M-3）。同时把 `ulw-execute.ts` 的 `RETURN_GUIDANCE_PREFIX`/旧 `send_message({agent_id})` 断点迁移到 rc.2 的自动投递指引与 name 契约。
- `atlas-persona.md` 的前台/后台指令改写；`remove-ai-slops.ts` 删除 `run_in_background`；检查 sisyphus/delegation-roster。
- **active skills/references 全量盘点（H-7/R2-M-5：保持 OMO 零变动）**：`ultrawork`、`ulw-research`、`review-work`、`visual-qa`、`remove-ai-slops`、`init-deep`、`refactor`、`hyperplan`、`debugging/references/*` 等仍含 `run_in_background`/`background_output`/前台等待语义。**不改 vendor 文件**：在 `omo-commands` 的 skill content 注册侧按 shape 改写 SKILL.md，在 `read` 工具 post-execute 侧对 vendor skills/references 路径按 shape 改写读取结果（仅匹配已知旧 API 短语；注意 omo-hooks **已有**以 `exec.name==='read'` 为闸的 read post-execute 实体行 directory-readme-injector——T8 须先裁决与该既有闸的叠加/顺序及 content 保留语义，不是纯净新增，T1-B1 R2-01）；**keyword loader 直接 `readFileSync` 加载 ultrawork/hyperplan/team 的路径也要在消息构造处按 shape 改写**（R3-H-2）；旧形保留 legacy 文案。验收覆盖 catalog/body/references/keyword 全部模型可见路径，至少一条 skill 文本驱动 activation 场景；`verify-licenses` 计数不变。
- 更新 phase3/4 覆盖基线。

**完成判定**

- 每条处置有正/负断言；
- 0.2.2-rc.2（新形）上会话日志无 subagent Job、completion notice 正常且使用 name；`send_message`/`interrupt_agent` 参数名与 `list_agents` 行结构通过模型可见负例；0.2.0（旧形）不回归；
- **新形模型可见内容**（SKILL.md 注册结果 + references 读取结果 + keyword 最终注入）无旧 API 残留（转换后样本/注入文本负例，不是 `rg` 源文件——源文件按 OMO 零变动保留旧文案）；keyword 直通路径必须被负例覆盖；旧形保留 legacy 文案到 T12b；
- **task-resume/empty-task 夹具与受影响门 3 在 T8 收口**（T7 不再重开，R3-M-1）。

**证据栏**：T8-B3（文案三路径＋盘点＋基线收口）= `.omo/evidence/p65t8/b3/`（builder 台账 / rewrite-hits.raw / vendor-zero-delta.json；负例套件 `tests/omo-hooks/t8-b3-activation-copy.test.ts` 13 passed）。三路径按主线程裁定落点：a=`skills.ts` 注册侧 `content` 重建点；b=`directory-readme-injector` **既有 read 闸内叠加**（b-2 禁用，链序保持：有 decision 仍不 `next()`，无 decision 先 `await next()` 后只改写自己认识的文本形态）；c=`keyword-detector/messages.ts` 构造点（ultrawork/hyperplan/组合/team 四个注入面全过表）。13 个模型可见 vendor 文件 child-preset 形改写后的**枚举口径**＝套件 `LEGACY_TOKENS` 五词零命中（`run_in_background` / `background_output` / `agent_id` / `bg_` / `task_id`；五词扫描 `LEAK_FILES=0`），legacy 形逐字节同文。**T8 微修轮（R2 评审 2 F-1 阻断）发现与修复登记**：本栏上一版写「旧 API 短语=0」属**过claim**——`poll-call` 规则的 `inCode` 模板 `the completion notice ($1 arrives automatically)` **回带捕获组 `$1`**（=`task_id="bg_..."`），使 `init-deep/SKILL.md:137` 的退役 background task id 前缀 `bg_` 与退役参数 `task_id` 在 child-preset 面进模型眼；套件假绿成因＝`LEGACY_TOKENS` 只有 3 词、无 `bg_`/`task_id` 钉。修复＝① 三张同文表（`skills.ts` / `directory-readme-injector.ts` / `keyword-detector/messages.ts`）的 `poll-call.inCode` 一律不回带 `$1`（改 `the completion notice (arrives automatically)`，其余规则不变）；② 套件 `LEGACY_TOKENS` 补 `bg_`/`task_id` 两钉 + F-1 四腿（路径 a/b/c 各自的行为腿 + 结构腿：任何规则替换体禁 `$n`、禁退役词）；变异自证 MU1/MU2/MU3（逐张表回带 `$1`）分别 4/2/2 红、字节级还原后 17 passed，证据 `.omo/evidence/p65t8/b3/micro/`。同轮 **R2-F-02（门6 c24 旁路两 MINOR）登记归 T12b**：F-2＝c24 写网只覆盖 `splice / writeFileSync·appendFileSync·writeFile·appendFile·createWriteStream·openSync / lines[i]=` 四族，`rmSync`/`cpSync`/`truncateSync`/`fs.promises.*` 写在 shape 门之上仍 39/39 绿，banner「a write above it all FAIL here」是过claim；F-3＝`if (...) { return [] }` 花括号拼法不被 c24 识别 → banner 的 FIX-C24-D2 具名零整句消失（披露随拼法漂移）；修法＝扩写网 + 收窄 banner 措辞，本轮不触碰 `scripts/verify-concerto-static.mjs`。vendor 字节零变动（`git diff --name-only 98943f7 -- patches/omo-dsh/vendor` 空）。`ulw-execute` 的 `RETURN_GUIDANCE_PREFIX` 截断点在 rc.2 child-preset 面为 **no-op**（B2 探针实证，本轮登记不迁移，legacy 分支保留）。verify-licenses：本轮 `checked=67 · violations=0 · skipped=43`＝批准基线 98943f7 同值（Q-14 记的 66 是 `58486b8` 期口径；T7 提交 d31f443 新增 `tests/e2e/probes/host-global-probe-plugin/package.json` 已把 checked 抬到 67——漂移早于本轮，本轮零新增 manifest）。

---

### T9 — proofs 迁移

**做什么**

- `prove-route-logging.mjs`：按形态分派——0.2.0 `startContinuable`；0.2.2-rc.2 采用扁平 `startActivation({ prompt, parent, agentOptions, ..., delivery:'caller' })`，保留返回值 `name` 与精确 activation 句柄；保留 descriptor 的 `agentProvider/agentModel` 路由证据；子会话清理用 `activation.dispose()`/`drainDescendants`（新形）；**自建栈补 0.2.2-rc.2 local subagents 必需的 `workingDirectory` 服务**（H-6）。
- `prove-explore-maxdepth.mjs`：0.2.0 保留前台/continuable 双路径；0.2.2-rc.2 改为 activation 单路径 + 深度拒绝。
- `prove-explore-toolfilter.mjs` 保留**语义**（工具面缺席），改用组合树 + restriction 断言。
- **guardrail 自建栈（R2-H-5）**：补 `sessionProjections` + `workingDirectory`；新形用 effective-preset 夹具，legacy descriptor 单独保留对照；保留 relaxed-filter、非 Prometheus、R-9 与 identity-read fail-open 控制；不得只走 legacy 回退假绿。
- `scripts/run-proofs.sh` 的 `syncConcertoPreset` 渲染调用改为显式 shape（不能只渲染一份默认产物）；注册表纳入：`prove-guardrail-deny-path.mjs` 仍读旧 `toolFilter`/`applyChildComposition`，新形改为 child preset + restriction 层；保留 relaxed-filter、非 Prometheus、R-9 等原有正负控制；不得删除/放宽证据（H-6）。

**完成判定**

- 门 8 在 0.2.0 与 0.2.2-rc.2 上都绿；新形 proof 覆盖扁平 activation、name 返回与精确 dispose；
- 新形下旧 API 调用零残留（`rg startContinuable|subagents.start` 除 legacy 分派与历史文档外为空）。

**证据栏**：`.omo/evidence/p65t9/`（b1 gate-fix+raw、b2 ledger+mutations、b3 fix+raw、tester REPORT、r1/r2/r2-delta 评审 raw）。
- ① 门 8 修红（B1）：**guardrail-deny-path 夹具缺 origin 的红窗口 cbb023f..4e7ea6a（9 commit）**——T6 origin 单源使守卫失武装、T6/T7/T8 终局回归未跑门 8（责任事实 gate-fix.md）；夹具补真实 legacy 形状（origin+'omo-prometheus' descriptor persona）守卫本体零字节改动，8/8 恢复。
- ② 四 proof 双形迁移（B2）：route-logging activation 分支（扁平 startActivation 三前提+句柄钉无 kind+`dispose()`×N+`drainDescendants([lead])`）；maxdepth activation 单路径（**executor 绝对路径 import rc.2 树真 lib 面**——缺件即 ToolExecutorUnavailableError=dispatch 先于 depth gate 的 T5-B3 事实闭环、深度拒逐字）；toolfilter 组合树+`restrictionFor` 真 restrict（deny 13 名/UNKNOWN_TOOL/父面不泄漏）；guardrail effective-preset 夹具（sessions.create origin+agentPreset→presetForSession 真投影零手写 persona）；run-proofs 双 shape 分派（`OMO_RC2_NODE_MODULES` 缺→exit 2 具名）。门 8 **legacy 8/8+child-preset 8/8**。
- ③ 假绿修复（评审2号 F-01/F-02，B3）：route-logging 残留断言恒真（rc.2 activation 子不在 ctx.agents）→改 rc.2 自身存活面 `listDescendants(activity:"running")`+LIVE PIN+精确 dispose/backstop 双 probe+banner 由断言生成（M-1/M-1b 重放转绿）；guardrail child-preset 臂加 `effectiveOf==='omo-prometheus'`+descriptor persona===undefined 断言（M-2b 重放转绿）；maxdepth TDZ 修复。
- ④ DoD：`startContinuable|subagents.start` 非注释调用点仅 route-logging legacy 闸内（亲查）；门 8 双 runtime 绿（legacy 本地 0.2.0 全局+child-preset 本地栈挂 rc.2 树真 lib 面）。
- ⑤ 收尾遗留登记：**rc.2 真 boot 全链门 8 归 T12a**（双 cordis 树靠 face 结构钉非版本字面、guardrail-modes C/E 真 boot、活体注册 17 行 never started 待真 boot、`OMO_RC2_NODE_MODULES` T12a pin 后改指安装树）；json-error-recovery.ts 词表复核归 T12b；DEF-1 已修。

---

### T10 — Team Mode 通道迁移

**做什么**

- `team-create.ts`：rc.2 扁平 `startActivation` + `delivery` + 可选 `name`（T1 Q-5/Q-17 裁定）；任务字段直接在顶层（`prompt`/`parent`/`agentOptions`/`agentPreset`），删除 `persona/toolFilter`；**保留每个成员的 `SubagentActivation` 句柄**；保留预留 childId 与返回 childId 相等的断言。**直调警告（T1-B3a）**：`prompt` 必须 content-block 数组（字符串不抛但被静默展开为单字符 block）、必传 `label`+`signal`，并加 prompt 形状断言；service 句柄无 `kind` 字段，`{kind:'activation',name}` 是工具面包装。**双通道**：`TeamContinuableChannel` 适配层注入 `omoRuntimeShape`（或显式配置），按 shape 分派，0.2.0 旧 API、0.2.2-rc.2 新 API；T12b 后删旧分支。
- **stop-continuation 级联（H-5）**：`omo-hooks/src/services/stop-continuation-guard.ts` 直接调 `drainContinuableChildren`，`omo-hooks/src/index.ts` 以该方法存在作为 subagents face 准入；rc.2 新形没有 `drainChildren`，改为“逐成员 interrupt + 精确 activation dispose；整树兜底 `drainDescendants`”，准入探测按 shape 分派。
- `team-delete.ts`：新形逐成员 interrupt + 精确 activation dispose、整树兜底 `drainDescendants([lead])`；旧形 `drainContinuableChildren`。
- `roster-seats.ts`：席位 = `{agentPreset, agentOptions}`（新形）；旧形保留 `persona/toolFilter` 分支；persona 文本迁入席位的 child preset；deny 列表在新形删除。
- `team-state.ts`/manifest 注释更新；成员记录增加 name（name 只作模型面/诊断，内部寻址仍用 Session id）；删除 `drainContinuableChildren`/`drainChildren` 相关死分支（T12b 后）。
- **原生 Agent Teams 共存（F-11/Q-17）**：base 默认挂载 `agent-team`/`tool-agent-team`；默认 D18 自建方案要求在 profile/安装器 overlay 中禁用或隔离原生模型工具面，并断言 boot 后 `team_task_*` 不遮蔽自建 `team_task_*`、原生 Team 模式开关不与自建状态串扰。若决定采用原生 Team，必须按决策流程重开 D18。
- 通知去重：按 T1 结论实现（parent 或 caller），断言"只处理一次 + 不丢唤醒"。
- 重跑 team e2e（41/41 基线）与 L2 3 成员真机，**两种形态各跑一遍**（0.2.0 旧形 / 0.2.2-rc.2 新形）；`/stop-continuation` team 级联真实断言 interrupt + 精确 dispose/drainDescendants + 无降级 NOTE + 无 orphan（只验证 bash job 取消不算通过）。

**完成判定**

- 0.2.2-rc.2 上 team_create/delete/shutdown/send/task 全绿；0.2.0 旧形不回归；原生 `team_task_*` 不出现或被隔离，自建 12 工具面无同名冲突；
- 3 成员 L2 完成，消息可见，无孤儿，嵌套拒绝；
- 通知条数/来源断言在案。

**证据栏**：`.omo/evidence/p65t10/`（b1/b2/b3/b4 主体台账+raw；r1/r2-review/r1-microfix/r2-microfix、r1-b2/r2-review-b2、r1-final/r2-final/r-delta 评审台账+raw；b1-tester HEAD 复测；b6/b6-tester/b6-r1/b6-r2 修复轮）。
- ① **B1 双通道**：team-create 按 shape 分派 legacy/activation；新臂落扁平 `startActivation` 三前提、`delivery:'parent'`、name 契约、activationName sidecar+句柄进程账与首败回滚。合并态和解后实测 413/413+team typecheck 绿，B1 微修最终双 APPROVE（r1-microfix/r2-microfix）；不得以此替代后续 HEAD 复测。
- ② **B2 级联**：team-delete/stop-continuation 以 durable activationName 定形，activation 臂逐成员 interrupt+精确 dispose+整树 `drainDescendants([lead])`；F-1 早退门补 `pendingDisposes===0`，修复轮 team+hooks 1270/1270 与变异 raw 在 b2，评审/差量复核见 r1-b2/r2-review-b2/r-delta。
- ③ **B3-B5 收尾**：补 roster 第二读点、Q-17 跨重启 name 重用/Q-4 冷恢复，完成 team e2e 双形适配与双形 3 成员 L2（各 3/3）；终审与修复见 r1-final/r2-final/r1-microfix/r2-microfix/r-delta。门 3 legacy 的 knob 后闭合证据为 team 6/6+抽验 3/3，**不写成 48/48 全量绿**；rc.2 activation 全量门 3（49 场景）仍归 T12a。
- ④ **B1 期并发事故**：两 builder 并写同树；`b1/reconciliation.md` 留三轴审计、合并态实测与双侧归属登记，最终归属/单实例串行纪律裁定见头部 T10 条目⑦，不回溯改写事故事实。
- ⑤ **本会话恢复后的 B1 tester 复测**：对已提交 HEAD `1a2f7ed` 实测整体 FAIL——DEFECT-B1T-1=门 1 红 TS2352（`roster-seats-activation-cold.test.ts:173`，`f410688` 引入且提交前未跑门 1）；DEFECT-B1T-2=kind 守卫假绿（M4 中和仍 42/42 绿）；OBS-B1T-3=shape reader 无直钉。当时门 2/3 与 M1-M3 通过仅是局部事实；raw/00-index.md 与七份命令/变异 raw 在 `b1-tester/`。
- ⑥ **B6 修复轮**：commit `20b81d6`，三测试文件 +176/-2、生产码零改动；FIX-1 去强转修 TS2352，FIX-2 补说谎 kind 句柄红路及触发点序，FIX-3 补 reader 优先级直钉。tester 独立复测 M4'/M3'/M5 三变异全红+byte-exact 还原，typecheck=0、tests/omo-team=438/438、全量门 2=112 files/2543 passed；双评审双 APPROVE。R1 两条非阻断 INFO（boot-markers console spy 全文件级、mkdtemp afterAll 清理）登记不改。证据锚：`.omo/evidence/p65t10/{b6,b6-tester,b6-r1,b6-r2,b1-tester}/`。

---

### T11 — 安装器 1+1 child preset 行 + 上界守卫

**做什么**

- `install-concerto.sh` 的 declarative 块：**1+1 线**改为 explore child preset 行 + concerto 行（不扩到 10 席——完整名册下推是 Phase 7 的发布节奏决定）；**T12a 前**按**精确版本**（0.2.0-rc.2/0.2.2-rc.2）写旧形（当前 1+1 行，**保留 `{{cwd}}` suffix**）或新形（explore child preset + concerto，无 suffix）；安装器 overlay 同时显式关闭原生 `agent-team`/`tool-agent-team` 的模型工具面，或把“不采用”boundary 与 boot 后工具目录证据写入输出（D18/F-11）；T12b 后只写新形。顺序 child → concerto；若宿主不支持多行顺序，按 T1 Q-8 的结论改为单行 bundle 或分文件。**上界守卫与条件环（M-1）**：默认警告或 dev-only 覆盖，不能阻断 T11 的 0.2.2-rc.2 fresh install；上界更新归 T12a。**1+1 无 restriction owner（R2-H-3/R3-H-1）**：Host global `working_directory` 与 bundle global 委派工具（`subagent_codex`/`subagent_claude_code`）可见；write/edit 由 child preset 隐藏；**0.2.2-rc.2 增量：child preset 的 `tool-fs` config 显式 `applyPatch=false`，`apply_patch` 一并写入 boundary 记录**；**bundle 组合登记为具名不支持/警告，bundle 关闭时断言委派工具缺席**。
- 1+1 静态模板：**新形**去 `{{cwd}}`/persona/toolFilter（或整体切到 child preset 模型，与 T4 决定一致）；**旧形保留 `{{cwd}}`/persona/toolFilter 到 T12b**（R2-M-6）；旧形仅允许指定 `{{cwd}}`，其他变量仍拒绝（R3-M-4）。
- 上界守卫从 0.2.0 改为 0.2.2-rc.2（T12a，与 pin/证据同 commit）；fresh install 后 `dsh --dump-config`/工具目录必须证明原生 Team 行处置生效。
- `verify-concerto-static` 对安装器产物做静态比对；**新增/改造 fresh-install 驱动脚本**调用 `install-concerto.sh`（`cold-start.sh` 只做 `dsh plugin add`，不能替代），创建 concerto session、完成首轮 prompt（1+1 也要）、实际委派 explore；0.2.0 与 0.2.2-rc.2 各一次（R2-M-4）。

**完成判定**

- 0.2.2-rc.2 fresh install 后 `concerto` 与 1+1 的 explore child preset 均注册且 `broken` 缺席；**创建 concerto session、完成首轮 prompt（1+1 也要）、实际委派 explore 成功**；post-boot probe 对每个委派行**目标 id** 逐个 `resolve(targetId)`（absent→THREW 记红、broken 字段在场即红、容器不检内部目标，T1-B2b 语义）；1+1 真实 explore 工具 schema 覆盖 bundle 关闭（委派工具缺席）与 bundle 打开（具名不支持/警告）两态，断言 `apply_patch` 缺席（F-10），并断言原生 `team_task_*` 不冲突（F-11）；
- 0.2.0 fresh install 仍产出旧形且工作；
- 越界版本被具名拒绝/警告。

**证据栏**：`.omo/evidence/p65t11/`（analysis 接缝核对；b1 安装器双形+静态门+负例 raw；b1-fix 判别式红腿；b1-tester/b1-tester2 两轮复测；b1-r1/b1-r2 评审 raw；b2 驱动双腿证据 `fresh-{legacy,rc2}/`+run 日志；b2-fix/b2-fix2 修复轮；b2-tester/b2-tester2 复测；b2-r1/b2-r2/b2-r1-delta/b2-r2-delta 评审 raw；watch 不适用本任务）。
- ① **分析/B1 安装器双形（`5808717`）**：`analysis/t11-analysis.md` 钉住 shape 精确判别、child→concerto 行序、多目标 MANAGED 写入、本地源接缝与 TESTED_MAX 不动；`b1/` 留双形安装、越界/未定形拒绝、override 不选 shape、重装幂等、静态门及 MU1 负例 raw。新形 explore child preset 行先于 concerto，`tool-fs.applyPatch:false`；原生 `agent-team`/`tool-agent-team` 为 MANAGED `disabled:true` overlay，D18/F-11 等四 boundary 文案落安装输出；旧形 0.2.0 与基线逐字节一致由 tester/r2 独立 cmp 亲证。
- ② **B1 假绿修复与独立闭环**：`b1-fix/manifest.md` 记录新增 0.2.2-rc.1+override 的 c41.1（override 只放行守卫，仍落 legacy），c41 由四臂扩为五臂、census=42/49；D-P65T11-B1-01 的 M2 判别式放宽重放仅 c41.1 红，c41/c42 仍绿，证明 c42 的内存变异不能替代安装级判别式腿。`b1-tester2/manifest.md` 复测 PASS（M2 双腿仅 c41.1 红、M2′ 反恒真红、还原 byte-exact；静态门 42/42+49/49、omo-agents 646、全量 2543）；`b1-r1/`、`b1-r2/manifest.md` 双 APPROVE。B1-R2 F1 仅登记旧形整字节 hash 钉缺口，未在本轮补钉。
- ③ **B2 fresh-install 双腿真跑（`5e05c2f`）**：最终 `b2-fix2/raw-drive-two-leg-run.log` + 刷新后的 `b2/verdict.json`、`b2/fresh-{legacy,rc2}/` 证明 legacy **38/38**（floor32/required36/missing0）、rc2 **63/63**（floor50/required57/missing0），`requiredMissing=[]`、`reds=[]`。双腿均有 concerto session、首轮 prompt（1+1）、session JSONL 中 `tool/call name=call_omo_explore`（定义面构造性排除）、explore 子会话 read call↔result 且 `isError!==true`；rc2 resolve 对 `omo-explore`/`concerto` 双目标均 not-threw/not-broken/present，legacy 对 concerto 同法；wire dump 以真实工具名钉 F-10 `apply_patch` 缺席、F-11 原生 `team_task_*` 缺席、AC-6b explore 无委派面、bundle-off 委派工具缺席，rc2 守卫拒绝探针 5 断言含 rc≠0/具名文案/zero-write/guard-first/目录零文件。
- ④ **B2 修复轮与注册表求差**：`b2-fix/` 闭环 tester 首轮的名称提取空转与守卫恒真；`b2-fix2/INDEX.md` 闭环评审 F-A/F-B 与 R2-01…06：委派断言改持久化 tool/call 事件、孩子改真实 read 配对、rc2 resolve 双目标、`--only` 红路按腿名退 2/3、PROBE_JS 字节 hash+marker 钉、legacy NOTE 不计 check。F-A 所抓 25 个未注册 id（legacy 9+rc2 16）全部入每腿全量注册表，新增 `leg-emitted-ids-all-registered`；builder 与两评审各自独立求差均为 legacy emitted38/rules36、rc2 emitted63/rules57，`uncovered=[]`、`missing=[]`，即双向差=∅，不是靠 floor 容忍静默删除。
- ⑤ **tester/双评审事实口径**：B1=`b1-tester` 初测抓 D-P65T11-B1-01→`b1-fix`→`b1-tester2` PASS；B2=`b2-tester` 首轮四项攻击中 M1a/M1b 存活暴露假绿、M2 正确转红、M3 总体红但 `refuse-guard-proven-first` 仍假绿，`b2-tester2` 修复后复测 37/37+58/58 且 R-F1/R-F2/R-F4 三负例全红，最终修复版再由 B2 双腿 38/38+63/63 收口，故不得倒写为“首轮七项全红”。B2 `b2-r1` 初审 F-A MAJOR（另 F-B/F-C）→`b2-r1-delta` 全部关闭并 APPROVE；`b2-r2` 首轮 APPROVE（六项非阻断发现）→`b2-r2-delta` APPROVE（六项全关，新增 D-01/D-02 MINOR+D-03/D-04 INFO 均非阻断）。
- ⑥ **未测边界/遗留（建议与事实分列）**：bundle-ON 双腿均 **NOT RUN**，仅 bundle-OFF 有真跑，离线沙箱沿 host-global-probe 先例登记归档、不阻断；真机补测建议归 T12a，真实外呼同属 T12a 范畴。B2-R2-delta D-01=read 配对扫描未限定 explore 子会话日志、D-02=缺 id 可 null 配对/结果顺序与缺 `isError` 条件偏松，均为收紧型遗留、建议 T12a 处理，本轮未修；B2-R1 F-C=PROBE_JS 语义漂移仍只能靠 raw run 捕获；B1-R2 F1 旧形整字节 hash 钉随 T12b 删旧形自然消失；B1-R1 I1 用户自有无标记 `agent-team` 行 fail-closed census 拒绝登记不改。

---

### T12a — 双形态全链 + L2 + compat + pin

**做什么**

- **同一 HEAD** 上分别以 0.2.0-rc.2 与 0.2.2-rc.2 跑完整 8 门链（`scripts/ci-local.sh`），逐门归档；两版本使用**独立 `DSH_HOME`/profile/session store/证据目录**（catalog v3 不可被 0.2.0 读取）；重跑 D20 安装树探针（无 `dsh-lsp*`）；flip 前两套 L1 必须都绿（R2-M-4）；**同一 HEAD 另归档 Q-16/Q-17 的 rc.2 增量收口证据**（F-10 六条 + F-11 委派/Team/原生 Agent Teams/catalog v3 + `apply_patch` 缺席负例）。
- 产 L2 真机证据文件（复用 Phase 5/6 的 L2 形态；**仅目标 0.2.2-rc.2**，不要求双 L2，R3-M-3）；归档 T11 的真实 fresh-install 日志（R2-M-4）。
- `.omo/compat.yaml`：0.2.2-rc.2 行 `untested`→`tested`；补 `our/date/evidence`；渲染矩阵（0.2.1-rc.5/0.2.2-rc.1/0.2.2-alpha.3 保留 `untested` 辅助行）。
- `scripts/bump-dsh.sh 0.2.2-rc.2`（含 `--before` 截止计算与真实 lockfile-only 复验）；doctor-lite 的 `PINNED_MINOR`/夹具/文案同步；安装器上界更新到 0.2.2-rc.2（M-1）。
- README/CHANGELOG 按 release-process 更新；**v0.2 别名移动与否由业主显式裁决**（F-8）。
- 同一 commit 交付：pin + 证据 + 矩阵行 + 文档。

**完成判定**

- 同一 HEAD 的 0.2.0 与 0.2.2-rc.2 各 8/8 门绿，且 session store 隔离；
- L2 证据文件在册；
- `dsh --version` 与 pin 一致；compat `tested` 行可被 `bump-dsh.sh` 门 1 接受；
- 回滚路径记录（pin 回 0.2.0-rc.2 的 commit）。

**证据栏**：`.omo/evidence/p65t12a/`（`analysis/t12a-recipe.md` 配方；`gates-legacy/`、`gates-rc2/` 逐门 raw；`d20-probe/`、`store-isolation.txt`；`fresh-samehead/`、`q16q17/`；`b1/`、`b1-tester/`、`b1-r2/`；`b2fix-a/`…`b2fix-e/`、`b2fix-test/`、`b2fix-test2/`、`b2fix-r2/`；`b3/`、`b3-fix/`、`b3-tester/`、`b3-tester2/`、`b3-tester3/`；L2 run1=`l2/`、run2=`l2-run2/`、run3=`l2-run3/`，另 `l2-legacy-dry/`；`b4/`）。
- ① **B1 遗留收口（`4c5c92e`）**：fresh-install D-01 限定 `origin=subagent` 子会话日志，D-02 收紧为 id 非空同值 + 同文件 seq 严格更晚 + `isError===false`；drive 补腿③通知零回带与腿④原生 Team 描述字节判别。`b1/` 留双腿 39/39 + 64/64、注册表双向差=∅、负例/自检 raw；`b1-tester/` 留 M1–M4 与 team 簇复测，`b1-r2/` 留独立求差、真实 JSONL 抽验及腿③④攻击 raw。
- ② **双版本 8 门真跑与 A–E 修复（`2579ea0`）**：`gates-legacy/INDEX.md`=8/8 PASS（48/48 e2e、113 files/2559 vitest、42/42 static、8/8 proofs）；`gates-rc2/INDEX.md` 如实保留初跑门2 7 红、门3 18 红、门8 5/8。`b2fix-a/` 闭环门2/门8且产品码零改动，`b2fix-b/`…`b2fix-d/` 修门3，`b2fix-e/` 以锚序 + quiescence + 300s 场景窗修满载 flake；`b2fix-test/` 抓出 42P/6R 的名单外复发，`b2fix-test2/` 以串行满载 ×2 最终复证 **43P/5R**、legacy 48/48、rc.2 门2=96 files/2418、门8 双腿 8/8，`b2fix-r2/` 独立复算并 APPROVE。最终 rc.2 门1/2/4/5/6/7/8 绿（门6 新形 49/49），门3 非全绿，按 G 族保红口径登记。
- ③ **G 族 5 红/4 缺口**：`json-error-recovery-pi-ai-lane`=G-B4（畸形 tool-call 丢块 + `MALFORMED_RESPONSE`），`empty-task-response-corrected`=G-B2（空回正不覆盖 wake-splice），`webfetch-private-target-unprobed` + `web-search-fetch-roundtrip` 的 fetch 两腿=G-B1（rc.2 无 SSRF 前置守卫），`web-search-credential-missing`=G-B3（摘面使 refusal 不可达）。`b2fix-test2/` 两次满载红名/失败腿逐项一致，`b2fix-r2/INDEX.md` 从 rc.2 vendor 字节独立重推产品缺口；业主 2026-11-16 裁定保红，归 T12b。
- ④ **D20/store/Q-16/Q-17/fresh-install**：`d20-probe/`=rc.2 安装树 `dsh-lsp*` 三面缺席；`store-isolation.txt`=双 `DSH_HOME` 不同路径、store 零交集、真实 `~/.dsh` 零触碰，0.2.0 对 v2/v3 REJECT 由 `.omo/evidence/p65t1/b5a-tester-raw/fixture/iso-t5a-post.out` 既有强腿覆盖。`fresh-samehead/`=同 HEAD 双腿 **39/39 + 64/64**，`q16q17/INDEX.md` 汇总 F-10 `apply_patch` 缺席、F-11 `team_task_*` 缺席、AC-6b、bundle-OFF 锚点；bundle-ON=正式豁免，未真跑。
- ⑤ **L2 真机三跑**：run1=`l2/` 原始 marker 27P/1F（needle-stale），`b3-fix/` 修 git-ignored `.omo/evidence/p5-l2/l2-drive.mjs` 的 rc.2 三处门控 + legacy/rc.2 needle 双臂，冻结日志 reanalyze=`b3-fix/scene/rc2-green/` 28/28；run2=`l2-run2/` 27P/1F， lead 自发提前 `team_delete` 属模型行为方差（`b3-tester2/`）；run3=`l2-run3/` **28/28 PASS、约 96s、真实 DeepSeek 双路由**，canonical marker=`l2-run3/l2-rc2.md` 行首 `**PASS — 28 passed, 0 failed**`，完整 verdict/boot/session/transcript 与 `b3-tester3/` 抽验在册。
- ⑥ **flip 待激活（T12a 时点历史口径；T12b 已激活）**：`b4/pending-activation.md` 是激活日唯一执行清单，含 compat + `TESTED_MAX` + `verify-concerto-static.mjs:1371` c41 臂 + tests + 文案同 commit 原子面、npm 全局升级/回滚、`bump-dsh.sh 0.2.2-rc.2` 完整序列、README/CHANGELOG 更新点与 8 门验收前置。T12a 收口时全局 dsh 保持 0.2.0-rc.2、compat 0.2.2-rc.2 仍为 untested；`dsh --version` 与 pin 一致及 compat `tested` 行被 bump 门1接受均为**随激活日达成**。本次勾选仅按业主裁定的“代码/证据/判据全部交付 + 激活清单在册”口径；F-8 v0.2 别名不动、全局暂不升级、bundle-ON 豁免三裁定同栏留痕。`b4/` 另存基线 docs 10/10、renderer current、doctor-lite pass、static 42/42 + 49/49、typecheck/vitest raw。
- ⑦ **移交 T12b**：G 族 4 项产品缺口；腿③ JSON 转义针脚（T11-B1 R2-F1）与腿④ 4 名硬编码假红面；fresh-install 默认证据根仍指 T11 别名（F4）；drive 负语料 activation 面跳过与 `rewriteActivationCopy` 同源两边同动（B2-R2-F2/F3）；`check-l2-evidence` 0/3 历史行（missing + 两 stale）处置；bump cutoff 联网 `verified_cutoff` 复验 raw。上述均非本批已修，不在证据栏倒写为关闭。

---

### T12b — 删旧形 + 最终 HEAD 证据

**做什么**

- 删除 0.2.0 旧分支（composition legacy 形、team 旧通道、proofs/e2e 旧分派、installer 旧块），按 D17(c) 单独提交或紧随 flip。
- 删后 grep 残留；在**最终 HEAD** 上重跑完整 L1 + 受影响的 Team/委派/installer L2，并归档最终 HEAD 证据（M-4）。

**完成判定**

- 旧形删除后无残留死分支（grep 证据）；
- 最终 HEAD 全链 exit=0（八门全绿；门 3 全量 e2e **47 PASS/0 RED/47** 且无豁免语义）+ L2 证据在册（与 T12a 的 L2 区分；真机行为方差如实保留，不伪造全绿）；
- Phase 6.5 可关项。

**证据栏**：`.omo/evidence/p65t12b/`（以下目录均经实际 `ls` 核对）：
- ① **激活链与 flip**：`act-a/`…`act-d7`（实际为 `act-a`、`act-b`、`act-b2`、`act-c`、`act-d`、`act-d2`…`act-d7`）留全局升级、门 4–8 补跑、bump/例外载体与 D6/D7 修复 raw；`act-a/03-verify.raw`=`dsh --version 0.2.2-rc.2`，`02-upgrade.raw` 登记 npm 拦 4 包 install 脚本。flip=`96c4c9c`；评审/差量=`flip-r1/`、`flip-r1-delta/`、`flip-r2/`、`flip-r2-delta/`、`flip-r2-delta3/`、`flip-r2d/`，修复=`flip-fix/`、`flip-fix2/`。`l2-flip/` 是 flip 日新鲜真机 **28/28**，canonical=`l2-flip/l2-rc2.md`，compat tested 行继续指向此件。
- ② **bump 与门 3 例外机械载体**：bump=`9364e36`；`bump-r1-d4/`、`bump-r2/`、`bump-r2-delta/`、`bump-r2-delta2/`、`bump-r2-delta3/` 留五轮评审与差量。最终口径=门 3 **43 PASS/5 RED/48 total/skipped 0**、红集恰 G 族五名，第 6 红/名单漂移/全绿伪造均硬红；`continue-on-error` 只作续链载体，机器校验步才给 PASS。D6 `anchorText`/`holdText` 与 D7 零行为终修见 `act-d6/`、`act-d7/`。
- ③ **盘点、删旧形七轮与仲裁**：`b1-analysis/`；`b1a/`…`b1h/`；`b1i/`=grep 完成门独立复验（0 残留死分支），`b1j/`=fresh 复跑。删旧形提交=`f39b9d2`（D17(c) 单独提交，累计 **+2804/−5073**）；产品旧接受臂、测试/proofs/e2e/installer/doctor-lite 旧分派清理及 DP-1…DP-4 对账均在这批目录。ARB-1 根目录/原文**未落盘**，现存权威登记为 `b1f/arb-1-reconstructed-verdict.md`（明确标注二手重建摘要；19 非 G 转绿、5 G 指纹 10/4/3/2/4、D=0）；ARB-2=`arb-2/INDEX.md`（否决裸改 `>=3`，锚序 + 同回合归属 + 3..4 上限）。
- ④ **删旧形评审**：`del-r1/reviewer1-raw.log` 与 `del-r2/REVIEW-SUMMARY.md` 终局双 APPROVE；R2 独立复跑 typecheck、vitest **2415/2415**、static **44/44**、proofs **8/8**、docs **11/11**、L2 evidence **4/4**、G 族腿指纹及 grep/变异攻击，保留 c24 child-face 单向对账 MEDIUM 非阻断与 INFO 登记。
- ⑤ **删旧形时点最终 HEAD（历史证据，与 T12a 明确区分）**：`final-head/INDEX.md` 钉 HEAD=`f39b9d2`、单形世界及与 `.omo/evidence/p65t12a/` 双形期证据的区分声明。`final-head/ci-local-raw.log`、`ci-local-gates-extract.txt`、`ci-local-exit.txt`=完整 8 门链 **CILOCAL_EXIT=0**（门 1/2/4–8 绿；门 3 登记豁免机器校验 PASS，43/5 红集恰 G 族）；`final-head/fresh/` + `fresh-install-drive.raw`=**64/64**；快检 static 44/44、docs 11/11、L2 evidence 4/4 另有独立 raw。
- ⑥ **删旧形时点最终 HEAD L2 诚实结果（历史证据）**：`final-head/l2/l2-rc2.md` 原文=**FAIL — 26 passed, 2 failed**；`L2-RESULT-NOTE.md` 与 verdict/session/transcript 证明 2 红仅为真模型发送次数方差（`team.leadCalledTeamSendMessageTwice`、`messages.leadToMemberFramesBothLanes`），26 个结构/拆除/路由/凭据锚全绿。run2 真模型首回合 420s 超时挂起，未产新 verdict，早期覆写件隔离在 `run2-hung-partial/`；不得把本批写成 28/28，也不得以 run2 覆盖 run1 主件。
- ⑦ **PR #24 外部评审 F1–F8 管线与最新最终 HEAD**：提交链=`3624c2b`（F1）→`dc41dee`（F2/F2b）→`cf6a9a8`（F3）→`98fd8be`（F4/F4b）→`870abc4`（F5/F5b）→`b380144`（F6/F6b/F6c）→`71c9e08`（F7）→`e8f7aed`（F8）；各批 builder/tester/双评审证据见头部修订记录列出的 `f1/`…`f8/` 及配套目录，ARB-4 原文与逐条裁定见 `arb-4/`。`f8/e2e-full-retirement-3.log`、`f8/ci-local-retirement.log` 与 `f8-r2/` 独立复跑共同钉住：HEAD=`e8f7aed` 全量 e2e **47 PASS/0 RED/47、exit=0、首次全绿**，ci-local **八门全绿、exit=0、无豁免语义**；`f8-r2/probe/` 九例合成探针证明旧 46/1/47 豁免形状、回填 roster、计数/verdict 不一致等均硬红。F6 真机 L2 **28/28** 见 `f6/`、`f6c/`；不改写⑤⑥的删旧形时点历史结果。

#### Phase 6.5 可关项判定

- **任务状态**：T0–T12b 总表全部 `[x]`；T2b/T11 的既有 fresh 证据已回补总表引用，T12a 已在 T12b 激活日完成实际 flip，T12b 的 PR #24 外部评审 F1–F8 管线全部收口，最新最终 HEAD=`e8f7aed` 证据独立归档。
- **判定**：✅ **Phase 6.5 可关项**。最新最终 HEAD 全量 e2e **47 PASS/0 RED/47 首次全绿**，ci-local **八门全绿 exit=0、无豁免语义**；F6 时点真机 L2 **28/28** 在册（非 F8 后重跑）。`f39b9d2` 时点 fresh 64/64 与 L2 26/28（两红为真模型行为方差）保留为删旧形历史证据，不冒充 F8 后新跑；下列遗留均已登记且有归属，不构成本阶段阻断。
- **CI 真机确认（2026-12-09，push 后首验闭环）**：push run `48254394197` **job 绿 15m39s**（gate 3 步按 `continue-on-error` 显示已知红、机器校验步 PASS"43/48 red set EXACTLY the G-family roster"、门 8 `resolveDshNodeModules` 真 runner 解析+proofs 8/8）+ PR run `48254404097` **success 12m53s**——本地设计的豁免形态在真 runner 上逐项复现，"push 后事项"清零。另：push 前首跑抓出 T8 期测试封闭性缺陷（vendor-zero-churn 腿读 git-ignored 归档→CI ENOENT），已改现场重算（tracked `VENDOR-MANIFEST.json` 钉、缺钉 fail-closed，双评审实证其闭合既有 vendor 漂移门 null 钉盲区），提交 f339a5c。
- **CI 真机第二缺陷与稳定化（2026-12-09/10）**：commit d7368e2 push run 门 2 十条纯超时红（tests/omo-team 等真实异步派发形状在 CI runner 上 21-25× 本地耗时，5s 默认 vitest 超时余量薄）→ CITO 修复 84cdbe6（15 文件 73 处 describe 级 20s ceiling，判据零改动，双评审双 APPROVE，2 核模拟全绿 2558/2558）；同 commit 门 3 又间歇咬到第 6 红 roster-parade（everyChildNoteReturnedToConductor）→ ARB-3 裁定 drive 侧三重判据洞（settle 只等≥1 notice/summary 无 all-of 锚/conductor 上下文检查认 tool-call 参数假绿）→ d7368e2 修复（场景专属 awaitRosterParadeSettled 逐 child noticeSeen+all-of 锚+收紧，双评审双 APPROVE）。**稳定化确认**：commit 84cdbe6 上 push run `48310688496`（18m31s）与 PR run `48310710964`（16m26s）双双 success、八门+门 3 校验步全绿——CI 稳定态成立。
- **G 族豁免：已退役（F8，业主 2026-12-10 裁定）**——最终 HEAD 全量 e2e **47 PASS/0 RED/47 首次全绿** + ci-local **八门全绿 exit=0、无豁免语义**；`continue-on-error` 已删，校验步反转为全绿才 PASS，roster 空数组漂移钉保留=**回填名即红**。
- **G 族 4 项：已解决**——G-B1=插件侧 pre-execute 具名 deny 修复、两场景转绿（F2）；G-B2=empty-task detector 与场景退役，上游行为差异正式登记（F7）；G-B3=按上游变好的真实行为重划断言转绿（F7）；G-B4=重划为真实 stdio MCP fixture 触发并转绿（F7）。场景退役与转绿分别记账，最终自然清空红集后才由 F8 退役豁免。
- **保留登记随 Phase 7**：c24 child-face 对账曾为单向，MEDIUM 非阻断，F8 前各批未修；最小修复=枚举 child-lift body 内全部 `writeFileSync(`，数量 >1 即红，并把 PASS 横幅限定为“仅已识别写形双向”。【Phase 7 已闭合（P7-T3，commit 见 docs/plans/phase7-dev/phase7-tasks.md T3 证据栏）：识别形 body 去注释后 `writeFileSync(` 计数 >1 即 fail-loud、横幅改"仅已识别写形双向"，其余写形（appendFileSync 等）为披露残余；历史原文保留于上行】
- **新增登记/收口**：① **MU-1 留账重试真机不可自愈**=宿主 memoize dispose 在首次失败后复用同一已拒 promise，留账具名重试语义保留，宿主层处置随下一 Team/dispose 触及批；② F4 登记的 `decisions_zh-CN.md` **D22–D25 镜像债已补**（D26 亦已随 F6 登记），中英决策面一致；③ **rollout/rollback marker 措辞的 F5b 臂失真已登记**，F7 已改态相关措辞并补 D1 中英修复记录，不再留作假句。
- **其余业主裁定**：bundle-ON 真机正式豁免；F-8 v0.2 别名冻结，均不得冒称已真测或擅自移动。
- **设计保留**：评审 F-2 的安装器源文件旧形字节是 `render_patch_block_child` 的渲染输入，不是挂载面/残留死分支；保留设计，完成门按“零旧形接受臂”而非“全仓零旧形字节”解释。
- **其余 INFO（逐条归属；状态由 P7-T12 批3 核对，证据 `.omo/evidence/p7t12/b3/REPORT.md`）**：
  ① **已闭合（P7-T4 第 8 条）**：`TeamContinuableChannel` 残名已改为 activation 语义（`team-create.ts` 现名 `TeamActivationChannel`，引用面已迁；全仓 grep 仅剩历史叙述注释与本计划文本，无代码引用）——T12 批3 核对后可关闭本条，防回归即可（= CL-15）。
  ② **已闭合（T12 批3 / CL-02）**：`scripts/prove-route-logging.mjs:71` 的「explore 行 = backgroundMode: continuable（concerto/agent.cordis.yml）」已改为「child-preset 委派行不带 `backgroundMode`（§4.3），continuable 语义由子 preset + activation 面承载」，并登记该文件已不存在；同文件 `:105,556` 的正确「旧臂已删」注记未动。
  ③ **已闭合（T12 批3 / CL-03·04·05·06）**：read-face 双形词汇（`assert-concerto-read-face.mjs`、`concerto-mode-probe.sh`）已按「默认 child-preset、legacy 只有显式命名的历史腿」单形化，过期行号锚（`:2754`、`child-presets.ts:252-260`、`:1195-1201`）改符号/内容锚；静态门 `newShapeAgentPresetProblems(rows, shape='legacy')` 的隐式默认已删除（参数必填，缺省即 unknown label ⇒ throw），历史 legacy 负例保留为**显式标签 fixture**并重跑变异有牙证明（A：删标签臂 ⇒ c30 红 + 门 43/44；B：删 fail-loud ⇒ 套件红）。
  ④ **未闭合，归 T16（= CL-09）**：manual-testing 两页对 `scripts/ci-local.sh:191` 的行号锚改 `ci-local: DONE — all 8 gates green` 内容锚（当前 `:191` 仍正确，属脆弱性清理）。
  ⑤ **仍未接线，结论不变（沿 ACT-D7 零行为变更；= CL-12/CL-13）**：c24-F1 的 settle ceiling 与 `probeEvidence` 的 `rowsFloor` 两调用点都走缺省；T12 批3 只把注释改成真实（机制已实现、调用点未接线），接线须 owner 授权 + 变异有牙 + 重跑门 3。
  ⑥ **保留原文，本批未触及（= CL-14）**：`docs/plans/phase1-dev/phase1-tasks.md:290` 的历史 PASS 台账不动；若将来触及只加「Phase 1 时点」限定，不倒写历史。

---

## 3. 与评审的关系

- T1 结论先于 WP-2/WP-5 编码；若 Q-1/Q-3/Q-5 任一结论推翻计划书 §4.3/§4.6 的前提，先改计划书再开工（DoD-d：实测更正留痕）。
- T5/T11 完成后各做一轮双评审（沿用 Phase 4.5/5/6 惯例）；评审发现的结构性问题回到对应 WP，不在门里打补丁。
- 任何"为了让门绿"而降低断言强度的改动一律拒绝；宁可保留红并登记。
