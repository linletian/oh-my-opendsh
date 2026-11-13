# Phase 6.5 开发计划：DSH 0.2.2-rc.2 运行时适配（subagent 组成重写）

> **本目录**：[`docs/plans/phase6.5-dev/`](./) —— ROADMAP **Phase 6.5**（DSH 0.2.2-rc.2 runtime adaptation）的实施计划。
>
> **上游依据**：[ROADMAP（中文）](../../roadmap_zh-CN.md) §4 Phase 6.5 · [dsh 0.2.2-rc.2 影响评估（含 0.2.1-rc.5 基线复核）](../../dsh-0.2.2-rc.2-review_zh-CN.md)（**面权威**——每个断点的证据、版本事实与行为探针以它为准，本文不复制其论证）· [决策 D7](../../decisions_zh-CN.md)（pin 刻意升级机制）· [D14](../../decisions_zh-CN.md)（OMO 基线冻结）· [D17](../../decisions_zh-CN.md)（0.2.x 单运行时）· [D18](../../decisions_zh-CN.md)（Team Mode 自建）· [D19](../../decisions_zh-CN.md)（编辑面 E-A）· [D20](../../decisions_zh-CN.md)（LSP fork L-B）· [D21](../../decisions_zh-CN.md)（ast-grep G-A）
>
> **前置交付**：[Phase 4.5 计划](../phase4.5-dev/phase4.5-plan.md) · [Phase 5 计划](../phase5-dev/phase5-plan.md) · [Phase 6 计划](../phase6-dev/phase6-plan.md) · [Phase 2 名册](../phase2-dev/phase2-plan.md) · [Phase 3 hook 覆盖基线](../phase3-dev/phase3-hooks.md)
>
> **配套文档**：[任务清单](./phase6.5-tasks.md)
>
> **状态**：🚧 立项（2026-11-01，基线 = Phase 6 结项后的 `develop` HEAD `0644c47`；2026-11-12 目标重定为 `0.2.2-rc.2`）。逐任务证据与退出标准核对见[任务清单](./phase6.5-tasks.md)。
>
> **修订记录**：
>
> - **2026-11-01 立项稿**——以 `docs/dsh-0.2.2-rc.2-review_zh-CN.md` 的 0.2.1-rc.5 基线复核（同日）为面权威，确立八条头条事实（§1.1）。本阶段是**适配阶段，不是能力阶段**：Phase 2/3/4/5/6 的语义与交付物全部保留，变的是它们在 dsh 0.2.1-rc.5 上的**承载方式**。本阶段不新增 OMO 能力、不重开 D18–D21、不追 0.2.2 alpha 线；所有新决策在执行期落 `docs/decisions.md`，本文只登记候选（§6.3）。
>
> - **2026-11-01 计划期第一轮评审修复（H-1…L-1，15 项全部采纳）**——本轮把评审确认的四个结构性缺口补进计划：① **形态必须显式贯穿**（H-1）——探测一次、作为参数传进 render/sync/registration/doctor/proofs，禁止各入口自行探测；② **身份不能以 header 优先短路**（H-2）——0.2.0 旧 child 的 `header.agentPreset` 是父 `concerto`，席位在 descriptor；改为 child 判定 + effective preset + 已知 child id + legacy 回退；③ **Host global 工具层不可忽略**（H-3）——子 preset 省略不等于工具缺席，新增 per-child `tools.restrict` 限制层与 bundle-enabled 钉测；④ **`broken=absent` 不能证明引用有效**（H-4）——用 `agentPresets.resolve(id)` 逐引用验证并加真实委派验收。其余 H-5…L-1 逐条落入 WP-4/WP-5/WP-6、T 清单、退出标准与 roadmap（字段白名单、T12a/T12b、1+1 首轮 prompt、D20 复探、身份金丝雀拆分、skills 全量盘点、安装器条件环、文件指向与编号统一）。
>
> - **2026-11-01 计划期第二轮评审修复（R2-H-1…R2-L-2，13 项全部采纳）**——① T2 拆 T2a（代码/纯夹具）与 T2b（运行时证据），解掉 T2↔T4/T11 条件环；② `resolve`/broken 健康检查移到 Host 外 post-boot probe，doctor-lite 只做静态 absent-id；③ restriction 层补 1+1 具名边界、per-agent disposer/重入 guard/`agent/disposed` 清理，Q-13 改为硬阻断；④ 增加 `omoRuntimeShape` 服务契约，shape 贯穿 installer/team/stop/skills（skills 用消费侧文本适配，不改 vendor）；⑤ T9 增依赖 T6 并补 sessionProjections/workingDirectory/effective-preset 夹具；⑥ 同步 review 的旧 API/旧身份段落；⑦ legacy 保留 `{{cwd}}` suffix；⑧ 任务 DAG 修正（T10←T2a、task-resume 处置归 T8、installer 改动归 T11）；⑨ fresh-install 改由真实驱动脚本执行，T12a 在 flip 前同一 HEAD 跑 0.2.0/0.2.1 双完整 L1；⑩ 估算统一为 19.5–28.5 人日；⑪ 正式文档不再引用本地临时台账。
>
> - **2026-11-02 业主重定 pin 目标（0.2.1-rc.5 → 0.2.2-rc.1）**——① npm `latest` 已切到 `0.2.2-rc.1`，上游 tag `dsh-v0.2.2-rc.1`（commit `66491b05`）已 `ls-remote` 验证；0.2.2 线只有一份增量指南 `docs/upgrade-guide/v0.2.2-alpha.2/`（13 个子项），**无新的 subagent/agent-preset 断点指南**；② 主目标改为 `0.2.2-rc.1`，工作树/安装树按该 tag 建立；③ 0.2.1-rc.5 已做的静态+运行时复核结论作为**面权威历史证据**保留（替代为改档），其 §6.2 破坏集仍在新 target 上成立；④ 0.2.2 的六个新增 delta（fs-observation 默认关、`apply_patch` 默认上线、loader entry tree、LLM purpose 声明、pi-ai 图片上限、projection frame 形状）落成 F-9/F-10 与 Q-16；⑤ 插件线与 1+1 线 child preset 的 `tool-fs` config 统一加 `applyPatch:false`，先切断 `fs-observation-policy` 默认关的爆炸半径；⑥ `v0.2` 别名与 OMO 项目自身 `v0.2.2` 发布**仍冻在 Phase 6.5 结项前后**（本阶段目标版本是上游 runner，不等同于本项目发版节奏）。
>
> - **2026-11-12 业主重定 pin 目标（0.2.2-rc.1 → 0.2.2-rc.2）**——① npm `latest` 仍为 `0.2.2-rc.1`，但 `next` 已到 `0.2.2-rc.2`（2026-11-12T02:16Z registry 实测）；上游 tag `dsh-v0.2.2-rc.2` = `ddac96760b6edf8fa0fe17cbdcf0b512f4c12b2c`（`git ls-remote` / 本地 tag 实测）。② rc.2 不是文档补丁：tag diff 覆盖约 4,645 个文件；`v0.2.2-*` 指南从 rc.1 tag 的 13 项扩到 46 项（alpha.2 22 + alpha.3 5 + rc.1 19）。③ 本轮新增 F-11 与 Q-17，覆盖 rc.2 的 P0/P1 API delta：`startActivation` 扁平化、activation/委派结果改 name、`send_message`/`interrupt_agent` 改 `agent`、`drainChildren`/`listChildren`/`list` 删除、`dispose()` 改为只释放单 activation、原生 Agent Teams 进入 base、`subagent/catalog` v3。④ 主目标改为 rc.2；0.2.1-rc.5 与 0.2.2-rc.1 作为历史复核/上一 target 证据保留；`v0.2` 别名与 OMO 自身 v0.2.2 发版节奏不变。
>
> - **2026-11-12 T0 环境纪律澄清**——明确：T12a 之前**全局 `dsh` 保持 `0.2.0-rc.2`，不得为 Phase 6.5 执行 `npm i -g @deepseek-ai/dsh`**（隐式 latest 当前是 `0.2.2-rc.1`，不是目标）；`0.2.2-rc.2` 只安装到独立 prefix/临时安装树，必须显式指定 `@deepseek-ai/dsh@0.2.2-rc.2` 并按 release-process 固定 `--before`；所有 rc.2 boot/T1/T2/e2e/proofs 使用独立 `DSH_HOME`/profile/session store，禁止与全局 0.2.0 或日常 profile 混用；只有 T12a 全链绿后才允许翻 CI/全局 pin。
> - **2026-11-12 T1-B1 实测更正（DoD-d 留痕）**——§4.5 e2e 前提修正：`tests/e2e/drive.mjs` 内实测无 `subagentId` 字面字段（全变体 0 hits），真实旧 id 字段为 `sessionId`/`agentId`/`childId`/`childSessionId`（分别来自 team state、形参、catalog 事件、observation 等不同来源，权威分面见证据 b1-tester §10.2）；"改为 name"按语义逐字段执行，不机械全替换。证据：`.omo/evidence/p65t1/{q12-legacy-api-inventory.md, b1-tester.md, r2-review.md, arbiter-b1.md}`（R1-04，仲裁 VALID）。
>
> - **2026-11-12 T1-B2b 实测钉测（Q-3/Q-15 闭环，DoD-d 留痕）**——① Q-3：最小 child preset（persona+tool-fs+bash）可独立挂载，不依赖父 preset/自定义服务；隐性前提=web-app 层 + `sampleOverCapGlobResults` 必写；**运行时注册不进 `--dump-config`**（组合树断言必须用运行时读回，静态门不能读 dump）。② Q-15：`omoRuntimeShape` 跨插件服务契约可行（provider `set` post-settle 终值、两版判别互斥）；**`inject` 无门槛激活**——provider 缺席时消费者照常触发、strict get=undefined、访问器抛 ⇒ 消费者必须 fail-loud；post-boot resolve 首个成功观测点 3.139–3.271s（timer 首触，机制未定性）；**HTTP face 401（含 remote.mux），Host 外脚本调 resolve 不可行，仅插件内 post-settle 可行**；安装器判别式钉死 `semver.valid(v)!==null && 原始串全等 '0.2.2-rc.2'`（粗粒度对 0.2.2 族误收 4/8，弃用）。③ resolve 三态语义钉死（见 §4.3 内嵌注）。证据：`.omo/evidence/p65t1/{q3-child-preset-probe.md, q15-shape-resolve-probe.md, b2b-tester.md, r1/r2-review-b2b(-delta).md, arbiter-b2b.md}`。
>
> - **2026-11-12 T1-B3a 实测钉测（Q-5/Q-9 闭环，DoD-d 留痕）**——① Q-5：扁平 `startActivation` 直调三前提（content-block 数组 prompt + `label` + `signal`；字符串 prompt 静默字符化，见 §4.6 直调警告）；delivery 双态（caller 零通知/parent 恰 1 条 name 化通知）；name 缺省 `agent-N`、重用 THREW `DUPLICATE_AGENT_NAME`（catalog 永久占位）；service 句柄无 kind（§5(e) 已区分工具面/句柄面）。② Q-9：`workingDirectory`+`tool-working-directory` base 默认挂载；`ensure` 返回 header.cwd；**首触 ensure 不发 change 事件**（T2a 三消费点必须读 ensure 返回值）；set→change `{cwd}`。③ mock LLM 路由唯一来源=llm-pi-ai `providers` 配置（env 不自动建路由）；LLM 流量零外网（OTLP 遥测另行 DISABLED 钉死）。证据：`.omo/evidence/p65t1/{q5-activation-probe.md, q9-workingdir-probe.md, b3a-tester.md, r1/r2-review-b3a(-delta).md, arbiter-b3a.md}`。
>
> - **2026-11-12 T1-B3b 实测钉测（Q-2/Q-4/Q-6/Q-7 闭环，DoD-d 留痕）**——① Q-2：route 三层落盘（descriptor/request header/mock 回显），`agentOptions` 胜、缺省继承父请求头 route；preset 不能承载 route（mount 期 `agent-default-model` 冲突 THREW）；T4 保留 agentOptions 前提成立。② Q-4：新 child `header.agentPreset`=child preset id、descriptor **无 persona/toolFilter**（F-5 实证）；fork 会话 `agentPreset` 字段缺席、fork+agentPreset THREW；未指定⇒header 不写字段（继承在组成层）⇒**不可用 header 判 child**；投影语义钉死（见 §4.4 内嵌注）。③ Q-6：`dispose()` 精确单释放、幂等（memoize）、**dispose≠durable 销毁（send_message 复活）**；`drainDescendants` 双向 resolved、**drain 单向门**（drain 后再委派 THREW）；**orphan 断言禁依赖 namesOf/agents.list/agents.get 任一**（T10 判据改 store/事件面）。④ Q-7：parent 委派工具 description 自带 `send_message` 续聊指引，tool-result 仅 `started subagent <name>` 无指引；真模块 `decideTaskResumeInfo` 对 rc.2 `{kind:'activation'}` 走文本回退并生成过期 `send_message(agent_id=…)`＝重复且错误 ⇒ **T8 裁定输入倾向退役**。⑤ 冷恢复（同 HOME 再 boot）身份字段（header+投影+descriptor）一致可读。证据：`.omo/evidence/p65t1/{q2-route-probe.md, q4-identity-probe.md, q6-dispose-probe.md, q7-taskresume-probe.md, b3b-tester.md, r1/r2-review-b3b.md, arbiter-b3b.md}`。
>
> - **2026-11-12 T1-B4 硬阻断钉测（Q-13/Q-16 闭环，DoD-d 留痕）**——① **Q-13 可行（硬阻断解除）**：`ctx.tools.restrict` 仍公开，child ctx 取自 `agent/created` serial listener；allow 白名单语义（deny 不覆盖晚注册工具）；sanitize 取 root 全局交集；请求 schema 层实证 looker 收口恰 `["read","read_image"]`；unknown-name THREW 原子；per-agent disposer/重入/清理/fail-closed 全部实测成立（§4.3 内嵌注已同步）。② **Q-16 不破 plugin/preset 面**，六条 delta 逐条实测+指南对照；两条具名差异：**D-B4-1** `applyPatch` 在 rc.2 非 docs 配置面全树无 `true`（standard 实为 false，官方指南文本过时且更安全）、**D-B4-2** loader/include 实测 `1.1.0/1.1.0`（非指南的 1.0.0-rc.8/1.1.1），`commit(change)` 实测成立。③ **N-T1 修正**：`team_task_*` 带 `when(enabled)` 门默认不入请求 schema，真实默认泄漏面=`working_directory`（F-11 处置仍必做）。剩余边界（bundle-enabled 委派形态、fs-observation 启用态 write 对照、projection 真实帧直采）登记为 T3/T5/T12a/T9 输入。证据：`.omo/evidence/p65t1/{q13-restriction-probe.md, q16-delta-probe.md, b4-tester.md, r1/r2-review-b4.md}`。
>
> - **2026-11-13 T1-B5a 硬阻断钉测（Q-17 闭环，DoD-d 留痕）**——**Q-17 可行闭合**（F-11 ③④⑥⑦ + Team 最小面）：③ `send_message{agent,message}`/`interrupt_agent{agent}`（`agent_id` THREW `missing required property "agent"`）；`list_agents` 行键 ⊆ `{name,status,description}`，**name=根绝对树路径名对全体 caller 一致**（§4.6:262 已钉死）；`wait_agent` 真实挂起（timeout_ms≥10000 校验）；④ service `drainChildren`/`listChildren`/`list`=undefined×3（0.2.0 对照在场）；⑥ catalog v3：`SUBAGENT_CATALOG_VERSION=3`，rc.2 store 行 0.2.0 只读夹具 **accepted=0/142→162**（判别腿 v0/v1 ACCEPT、v2/v3 REJECT，R-24 成立）；⑦ reminder `<system-reminder>` user-role 包装（llm-pi-ai :1363-1367 三证）；Team 最小面 3 成员互发/完成/精确 dispose+drain 幂等/无孤儿（store/事件面判据）/嵌套 team_task_create THREW 配置门（agent-team :436）；**maxDepth=全树绝对深度语义**（成员传 1 THREW）。**未测归 T10**：跨重启 name 重用/DUPLICATE 冷恢复腿、Teams 板启用后的真实建板嵌套、external provider 中断。证据：`.omo/evidence/p65t1/{q17-rc2-delta-probe.md, b5a-tester.md, r1/r2-review-b5a.md}`。
>
> - **2026-11-13 T1-B5b 收尾批钉测（Q-8/Q-10/Q-11 闭环，DoD-d 留痕）**——① Q-8：安装器 declarative 行序可控（`write_patch_row` 保序；声明序=注册序为源码推断，boot 日志零判别力，T11 判据建议 `compositionInventory() :807-823`）；版本门=默认具名拒绝零写入 + `OMO_ALLOW_UNTESTED_DSH=1` 放行+WARNING（**D25 实测输入**；守卫有效上界语义注：0.2.0 稳定版被放行——prerelease<release 序，T12a 翻 pin 后 0.2.2 稳定版同理，须复核）；安装产物在 rc.2 `broken=PRESENT`（F-8 风险实锤，T11 新形改造动因）。② Q-10：现有 mock 兼容成立（三个真实 boot 批次 mock 驱动完整委派轮）；**未验面具名登记**：`/models` official 路由（全仓零触点）、Anthropic 方言 rc.2 实跑、purpose 请求体断言——归 T7。③ Q-11：静态面成立（PresetDefinition 无 hidden；order 殿后实测有效；内部 preset 必然可见），浏览器列表 UI 未验（HTTP face 401）→ **T12a L2 补证**；非阻断。至此 T1 全部 17 个 Q 有结论，无"不可行"阻断项。证据：`.omo/evidence/p65t1/{q8-installer-probe.md, q10-mock-compat.md, q11-webpicker-probe.md, b5b-tester.md, r1/r2-review-b5b.md}`。
>
> - **2026-11-12 T1-B2a 实测更正（DoD-d 留痕）**——Q-1 真实 boot 钉测结论：① 注册顺序非 API 前提（乱序同样 resolved）；② `activate` 失败只落 roster `broken`，register 正常路径不抛（空 id/重复 id 会抛，registry 源码级）；③ disposer 幂等、逆序注销回基线；④ **shape 探测点后移**：`ctx.get('subagents')`/`agentPresets` 在 `apply()` 同步段两版均不可达，改 post-settle/inject 或安装模块判别（§4.1/§4.3 已同步修订）；⑤ F1 旁路新面：委派行缺 `agentPreset`（direct 形亦然）与单键 `backgroundMode:true` 在 rc.2 静默放行，两版拒绝键集不相交 ⇒ 静态门三键同禁（persona/toolFilter/backgroundMode，toolFilter 单键拒绝有 rc.2 源码依据）；⑥ `dsh-tool-fs-search` 的 `sampleOverCapGlobResults` 两版必填（T3/T11 输入）。证据：`.omo/evidence/p65t1/{q1-registration-probe.md, b2a-tester.md, r1/r2-review-b2a.md}`。
>

---

## 1. 目标

**让已完成的 Phase 2–6 交付物——协奏 preset、名册、hooks、commands、Team Mode、LSP/ast-grep/web/编辑面——在 dsh `0.2.2-rc.2` 上重新完整可用、全门转绿，然后按 D7 翻 pin（0.2.1-rc.5 与 0.2.2-rc.1 已登记为历史评审/前 target 证据行，不作为 pin 目标）。**

本阶段不是"把 0.2.1 的新特性用起来"，而是把上游在 0.2.1 线里**重写的承重层**重新接上：subagent 委派模型、子 agent 组成模型、身份面、working-directory。判定标准不是"boot 成功"，而是：

- 两个 P0（`{{cwd}}` 提示变量删除、`tool-subagent` 拒绝 persona/toolFilter）各自有**会叫的金丝雀**；
- 三个 P1 静默退化面（descriptor persona 身份、subagent Job 通知、前台委派结果）各自有**正/负断言**；
- Phase 2/3/4/5/6 的既有退出证据在 0.2.2-rc.2 上**按等价断言重跑**（语义保留、承载更新），不是另起一套；
- pin 翻转与绿色证据同一次变更交付（D7）。

ROADMAP §4 Phase 6.5 的退出标准逐条落到 §5 的证据映射。

### 1.1 计划期头条发现（全部实测，证据在复核报告）

| # | 发现 | 证据（pin 到 tag 的引用） |
|---|---|---|
| **F-1** | **目标运行时落后两代**：系统 `0.2.0-rc.2`（2026-09-29）；npm `latest` = `0.2.2-rc.1`、`next` = `0.2.2-rc.2`（2026-11-12）；本地只读 clone 的 HEAD = `dsh-v0.2.0-rc.2`，但已含 `dsh-v0.2.2-rc.2` tag。0.2.1 线共 10 个 prerelease（alpha.1–5、rc.1–5）；0.2.2 线已到 rc.2 | `dsh --version`；`npm view @deepseek-ai/dsh dist-tags version time`；`git -C ~/GithubRepo/deepseek-harness tag -l 'dsh-v0.2.2*'` |
| **F-2** | **委派配置面 P0**：`dsh-tool-subagent` 在 0.2.1 删除 `persona`、`toolFilter`、`backgroundMode`、`enableRunInBackground`；`persona`/`toolFilter` 在 `apply()` **显式抛错**（早于任何 ctx 使用）。协奏 10 个委派行与 1+1 静态 preset 的 explore 行全部命中 | 安装树 `@deepseek-ai/dsh-tool-subagent@0.2.1-rc.5` 的 `apply()` 实测抛错；`packages/subagent/tool-subagent/src/index.ts`（tag `dsh-v0.2.1-rc.5`）；官方指南 `docs/upgrade-guide/v0.2.1-alpha.1/subagent-preset-composition/guide.md` |
| **F-3** | **提示变量 P0**：0.2.1 删除了 `agent-loop` 的 `systemPrompt.variable('cwd', …)`；协奏与 1+1 静态 preset 的 `dsh-persona.suffix` 仍写 `Your working directory is {{cwd}}.` → 首次 prompt 组装抛 `unknown prompt variable "{{cwd}}"` | `packages/core/agent-loop/src/index.ts`（tag 对照）；安装树 `dsh-system-prompt` 的 `interpolate()` 实测；官方指南 `docs/upgrade-guide/v0.2.1-alpha.1/working-directory/guide.md` |
| **F-4** | **委派 API P0（rc.2 最终形）**：`ctx.subagents.startContinuable` / `start` 删除。0.2.1-rc.5 的 `startActivation({request})` 与 `drainChildren` 在 rc.2 再次收紧：`startActivation` 改为扁平字段（`prompt`/`parent`/`agentOptions`/`maxDepth`/`name` 直接在顶层），`drainChildren`、`listChildren`、`list` 删除；`SubagentActivation.dispose()` 只释放精确 activation，整树清理靠 `drainDescendants`。Phase 5 的 team-create/team-delete、stop-continuation 与 `prove-route-logging` 直接命中 | 上游 tag `dsh-v0.2.2-rc.2` 的 `packages/subagent/subagent/src/{types,index}.ts`；指南 `v0.2.1-rc.2/subagent-activation-options`、`v0.2.1-rc.2/subagent-service-methods` |
| **F-5** | **身份面 P1（静默）**：新 children 的 `subagent/descriptor` 不再写 `persona`/`toolFilter`（仅历史记录保留回放）。三个身份消费者会读到 `found:true, persona:undefined` 并永久缓存：`prometheus-md-only`、`ulw-execute/identity`、`keyword-detector/filters` | `packages/subagent/subagent/src/descriptor.ts`（tag 对照）；三处项目源码 |
| **F-6** | **委派语义 P1（rc.2 最终形）**：委派返回 `{kind:'activation', name}`（rc.1 为 `subagentId`）；完成经 parent notice 送达；子 agent 消息、完成通知与 `list_agents` 行均以 name 为主；`run_in_background`、前台结果、`job_output`/`job_kill` 管理子 agent 全部消失；`JobKindMap` 删除 `subagent`。Phase 3 的 background-notification、e2e 的 55 处 `run_in_background`、54 处身份断言与 `task-resume-info` 直接命中 | 上游 tag `dsh-v0.2.2-rc.2` 的 `dsh-tool-subagent` 输出 schema、`tool-subagent-control`、`continuation-messages.ts`；指南 `v0.2.2-alpha.3/subagent-names` |
| **F-7** | **仍是稳定面**：cordis 核心、20 个上游包（协奏组合点名）、15 个订阅事件、`ctx.jobs` 的 start/list/kill/wait/events.subscribe、Session 格式 v4、`ctx.commands.register`/`ctx.skills.register`、`agentPresets.register()` 契约、`POST /api/<ns>/<method>` + `dsh-auth-*`、`dsh-mcp-client`、`dsh-tool-web` 默认路径、`dsh-tool-fs` edit | 复核报告 §3、§7；tag 间 `src` 面核对；`/tmp/dsh021` 安装树 |
| **F-8** | **交付线风险**：`install-concerto.sh` 的版本门只拒绝 `< 0.2`，不设已测试上界；`v0.2` 别名仍指 cutover 前安装器。若在 6.5 完成前移动别名/发 v0.2.2，用户会把坏 preset 装到 0.2.2-rc.2 上 | `scripts/install-concerto.sh` 版本门；README 临时态注记；`.omo/compat.yaml` 无 0.2.2-rc.2 行 |
| **F-9** | **0.2.2 线已到 rc.2（业主 2026-11-12 重定 pin）**：npm `next` = `0.2.2-rc.2`（2026-11-12T02:16Z registry 实测），`latest` 仍为 `0.2.2-rc.1`；上游 tag `dsh-v0.2.2-rc.2` = `ddac96760b6edf8fa0fe17cbdcf0b512f4c12b2c`。rc.1 tag 只有 `v0.2.2-alpha.2/` 13 个子项；rc.2 tag 已扩到 46 个 v0.2.2 指南（alpha.2 22 + alpha.3 5 + rc.1 19），因此“0.2.2 无新 subagent 断点”只在 rc.1 成立，rc.2 不成立 | registry dist-tags；`git ls-remote` / 本地 tag；`git -C ~/GithubRepo/deepseek-harness ls-tree -r --name-only dsh-v0.2.2-rc.2 docs/upgrade-guide` |
| **F-10** | **0.2.2 相对 0.2.1-rc.5 的基础增量 delta（六条，rc.2 仍成立）**：① `fs-observation-policy` 行默认 `disabled:true` → `write`/`edit` 不再要求先红；② `tool-fs` 新增 `apply_patch`（base/headless/sdk/ACP 与 Web `standard` 默认 `applyPatch:true`，Web `ptc`/`cordis` 为 `false`；**2026-11-13 T3-B1 实测更正（DoD-d）：rc.2 安装树 `dsh-tool-fs/lib/index.js:2009-2018` schema default=false、`dsh-base/cordis.patch.yml:296-300` 显式 false——指南文本过时且更安全，与 D-B4-1 一致；显式 `applyPatch:false` 仍写（belt）**）；③ Loader 升 `1.0.0-rc.8` +cordis-plugin-include `1.1.1`（EntryTree.write→commit；Include 持久化经过 journal）；④ `GenerateOptions.purpose` 改为 declaration-merge 的 `LlmRequestPurposeMap`，`compaction`/`session-title` 不再由 `dsh-llm/types` 共享包预声明；⑤ pi-ai 路由新增 `maxRequestImages`（默认 50）与 `imageOffloadCountQuantum`（默认 10）图片 offload；⑥ `session/control` 与 `session/observeProjections` 的 projection frame 由"一帧一键"改为"一帧一事件多键 changes" | 官方指南 `docs/upgrade-guide/v0.2.2-alpha.2/{fs-observation-policy-default-off,cordis-loader-entry-trees,llm-request-purpose-declarations,pi-ai-request-image-count,projection-event-frames}/guide.md`；上游 tag `dsh-v0.2.2-rc.2` |
| **F-11** | **rc.2 相对 rc.1 的增量破坏面**：① `startActivation` 扁平化且新增可选 `name`；② `SubagentActivation.name` 必需、委派输出改为 `{kind:'activation',name}`；③ `send_message`/`interrupt_agent` 参数由 `agent_id` 改为 `agent`，`list_agents` 改整树 `{name,status,description}` 并新增 `wait_agent`；④ service 删除 `drainChildren`/`listChildren`/`list`，`dispose()` 改为精确单 activation；⑤ base bundle 挂载原生 `agent-team`/`tool-agent-team`，模型侧新增条件性 `team_task_*`，与 D18 自建 12 工具面存在命名/模式共存问题；⑥ `subagent/catalog` 写 v3，旧运行时不能读新 Session；⑦ 子 agent 返回指引改为自动投递语义，消息/通知文本改用 name，runtime-context 记录加 `<system-reminder>` 包装 | 指南 `v0.2.1-rc.2/subagent-activation-options`、`v0.2.1-rc.2/subagent-service-methods`、`v0.2.2-alpha.3/subagent-names`、`v0.2.2-rc.1/subagent-interrupt-default`、`v0.2.1-rc.2/agent-team-subagents`、`docs/persistence-changes/2026-11-02-subagent-catalog-names.md`；上游 tag `dsh-v0.2.2-rc.2` |

---

## 2. 不可协商约束

本阶段受 ROADMAP §2/§3 同等约束，另加本阶段特有的十一条，全部同等效力：

| 约束 | 来源 | 本阶段的具体含义 |
|---|---|---|
| **只适配，不扩能力** | ROADMAP Phase 6.5「明确不在范围」 | Phase 2–6 的语义、名册、命令、团队模型、编辑/LSP/web 结论全部保留；凡是"顺便把某个 OMO 能力补上"的冲动一律 deferred 到 Phase 7 之后；**不重开 D18/D19/D20/D21** |
| **pin 目标（业主 2026-11-12 重定）** | D7 / 本阶段范围 | pin 目标固定为 **`0.2.2-rc.2`**；`0.2.1-rc.5` 的面权威历史证据与 `0.2.2-rc.1` 的上一 target 复核证据保留，不再作为 pin；`0.2.1-rc.5`、`0.2.2-rc.1`、`0.2.2-alpha.3` 在 T0 登记 `untested` 辅助行，不消费。即使执行期再出 `0.2.2-rc.3`/`0.2.3-*`，也不自动跟随——按本复核方法先重验 tag 级引用 |
| **pin 纪律（D7）** | D7 / PRD §12 | 开工到 T12a 之前，`ci.yml` 的 `DSH_VERSION` 与 `--before` **不得移动**；pin 翻转与 L1+L2 绿色证据同 commit（退出标准 h） |
| **T0 隔离探针环境** | D7 / T0 / release-process | **T12a 之前，全局 `dsh` 固定为 `0.2.0-rc.2`，不得执行 `npm i -g @deepseek-ai/dsh` 作为 Phase 6.5 的升级方式**；隐式 latest 当前是 `0.2.2-rc.1`，不是目标。目标 `0.2.2-rc.2` 只允许安装到独立 prefix/临时安装树，安装命令必须显式写 `@deepseek-ai/dsh@0.2.2-rc.2`，并按 `scripts/bump-dsh.sh` / `release-process` 的同一方法计算并固定 `--before` 截止点。所有 rc.2 的 boot、T1 行为探针、T2 运行时证据、e2e、proofs 与 fresh-install 必须使用独立的 `DSH_HOME`、profile 和 session store；禁止复用全局 0.2.0 的 profile 或日常 Session。只有 T12a 的 L1+L2 全绿后，才允许按 D7 翻转 CI/全局 pin。 |
| **过渡期双形态，结项即删** | D17(c) 先例 / 8 门常绿 | 0.2.0（当前 pin）与 0.2.2-rc.2 不能共用同一套委派模型：0.2.0 保留 `persona`/`toolFilter`/`backgroundMode` 旧形，0.2.2-rc.2 用 child preset + `agentPreset` 新形。组成渲染器与 team 通道按**结构探测**选择（例如 `ctx.subagents.startContinuable` 是否存在），CI 在 0.2.0 上保持绿；T12a 翻 pin，T12b 删除旧形，删除**不搭在 flip commit 上**（D17(c)） |
| **Host global 工具层显式建模** | 评审 H-3 / 0.2.1 base + bundle 事实 + 0.2.2-rc.2 增量 | `dsh-base` 在 root 挂了 `tool-bash`/`tool-fs`/`tool-fs-search`/`tool-jobs`/`tool-working-directory`；Codex/Claude Code bundle 还注册对所有 preset 可见的 global 委派工具（`subagent_codex`/`subagent_claude_code`）；**0.2.2-rc.2 再叠三组面**：`fs-observation-policy` 默认关闭、`tool-fs` 可能载入 `apply_patch`、`tool-subagent-control` 全局注册 `send_message`/`list_agents`/`wait_agent`（base 默认隐藏 `interrupt_agent`）并在原生 Team 模式打开时出现条件性 `team_task_*`。**子 preset 省略一行只移除该 scope 的注册，不会移除 Host global 同名工具**。read-only/worker/atlas 必须显式挂 `tool-fs` 以 shadow，且插件线所有 child preset 显式 `applyPatch:false`；looker 的 allowlist **必须**由 per-child `ctx.tools.restrict` 实现——插件线不接受具名边界替代；具名边界**仅限 1+1 线**。组合树/e2e 断言必须覆盖 global 层与真实 child 请求 schema。 |
| **静默失效类必配金丝雀** | F-5/F-6 的教训 | 每个适配点必须能区分「真修好了」与「静默降级」：身份面要有正例 + 反例；委派要有"通知真的到了"与"job 面真的没被子 agent 使用"；preset 要有 `broken` 缺席断言 |
| **子 agent 组成单一来源** | README 原则一 / Phase 2 的 R-7 纪律 | 10 个子 preset 的 persona/工具面必须由 `roster.ts` 单一来源生成；禁止在 10 份 YAML/对象里手抄；静态门读**组合后的树**，不读行配置的自述 |
| **门只加严不放松** | Phase 1–6 惯例 | 8 门链全绿维持；只允许随面迁移断言（如 persona 断言改指 `header.agentPreset`），不得降低强度；**不加新门、不绕过旧门** |
| **OMO 上游零变动；skills 只做消费侧适配** | D14/D15 | 不向 OMO 上游提 PR、不新增 vendor、不改 `NOTICES`/`LICENSES`/vendor 文件、不改 persona 语义来源；skills/references 的旧 API 文案通过**三路消费侧文本适配**处理（`ctx.skills.register` 的 content + `read` 结果按 shape 改写 + keyword 消息构造处按 shape 改写），因此 `verify-licenses` 的 `checked` 计数不变。 |
| **双语同步 / 非商业 / 不提 PR** | docs 惯例 / D8 / D5 | 交付文档（README/CHANGELOG/decisions/ROADMAP 回馈）en + zh 同 commit；本目录为纯中文工作文档（plans 惯例） |
| **安装器先守卫后扩面** | F-8 / D13 | 在安装器能写出 0.2.2-rc.2 可用的 declarative preset 之前，先加"已测试上界"守卫；**v0.2 别名**在本阶段结项前保持冻结；**OMO 项目自身的 v0.2.2 正式发版**仍按 D13 等 Phase 6.5 结项后再排期（pin 命中上游 0.2.2-rc.2 并不提前 OMO 自己的发版节点） | |

---

## 3. 现状盘点（Phase 6 结项基线）

| 构件 | 现状 | 本阶段的影响面 |
|---|---|---|
| **运行时** | 系统全局 `dsh` = `0.2.0-rc.2`；CI pin `0.2.0-rc.2`（D7）；npm `latest` = 0.2.2-rc.1、`next` = 0.2.2-rc.2（F-9）；历史安装树 = 0.2.1-rc.5 | 全局/CI pin 直到 T12a 不动；开发期只在独立 prefix/临时安装树安装 `0.2.2-rc.2`，并使用独立 `DSH_HOME`/profile/session store，不替换全局 `dsh` |
| **协奏 preset** | `agentPresets.register()` 注册路径成立；`PresetDefinition`/disposer 契约未变 | **内容失效**：`{{cwd}}` + 10 个委派行 → preset `broken`（F-2/F-3） |
| **名册（Phase 2）** | 11 席 + 10 委派行；persona/toolFilter/maxDepth/route 四件套；29 哨兵；c10/doctor-lite/probe 三面断言 | 委派行四件套 → `agentPreset` + `agentOptions` + `maxDepth`；persona/toolFilter 迁入 10 个 child preset；三面断言改读子 preset 组合 |
| **hooks（Phase 3）** | 14 模块移植 + 47 条 skip/defer 判决；身份面用 descriptor persona；background-notification 观察 `ctx.jobs` | 3 个身份消费者静默失效；background-notification 的 subagent 分支失效；`header.cwd` 消费点需迁 workingDirectory |
| **commands / skills（Phase 4）** | 5 命令 + 19 skills；命令/技能注册 API 未变 | `/ulw-execute` 的 atlas 身份依赖 Phase 3；`remove-ai-slops` 模板含 `run_in_background`；atlas persona 文案含前台/后台指令 |
| **Team Mode（Phase 5）** | omo-team 第四插行；`startContinuable` + inbox/sendMessage；席位三件套；12 工具；41/41 e2e + L2 | 通道 API 删除（F-4）；席位三件套删除（F-2）；`drainContinuableChildren`/`drainChildren` 均不可依赖（F-11）；激活句柄改为精确 dispose；完成通知改用 name（F-6）；base 原生 `agent-team`/`tool-agent-team` 与 D18 自建面需共存/隔离 |
| **LSP/ast-grep/web/edit（Phase 6）** | LSP 经 `dsh-mcp-client` 挂 `lsp-core`；ast-grep hook + provisioning；web 原生；edit = `dsh-tool-fs` | 基本不破；安装树仍无 `dsh-lsp*`（D20 成立）；ast-grep/目录读取需 workingDirectory 适配；web 默认路径不变（新增直连 API 为 opt-in） |
| **安装器** | declarative `@deepseek-ai/dsh-agent-preset` 行；1+1 静态 preset；版本门仅 `>=0.2` | 新形需写 explore child preset 行 + 协奏行（1+1 线，不扩到 10 席）；上界守卫；1+1 模板去 `{{cwd}}`（旧形保留 persona/toolFilter 到 T12b） |
| **门链** | 8 门全绿（Phase 6 结项：门 2 90 文件/2056 测试、门 3 48/48、门 5 61→66、门 6 38/38、门 8 8/8） | 门 2/3/4/6/8 全部会因 0.2.1/0.2.2-rc.2 变红；本阶段把它们逐条迁到 0.2.2-rc.2 并通过 |
| **compat 台账** | `tested` = 0.2.0-rc.2（develop 行）；无 0.2.2-rc.2 行 | T0 补 `0.2.2-rc.2` 主行与 `0.2.1-rc.5`/`0.2.2-rc.1`/`0.2.2-alpha.3` 辅助 `untested` 行；T12a 迁 `tested` |

---

## 4. 方案设计

### 4.1 总体策略与强制顺序

**顺序不是偏好，是依赖**：

1. **先守卫**（WP-0）：补 compat 行、安装器上界、worktree/临时安装，并建立 rc.2 专用 `DSH_HOME`/profile/session store；全局与 CI pin 在 T12a 前保持 `0.2.0-rc.2`，避免"迁移期间又有用户装坏"及跨版本 Session 污染。
2. **再解 P0 阻断**（WP-1→WP-2）：`{{cwd}}` 与委派配置面。WP-1 独立且小；WP-2 是核心，没有它协奏在 0.2.2-rc.2 上无法挂载。
3. **再修静默面**（WP-3→WP-4）：身份面、委派语义、hooks/e2e。它们不会让 boot 变红，但会让 Phase 3/4 的交付物静默失效。
4. **再修 Team**（WP-5）：它建在 WP-2 的子 preset 与 WP-4 的 activation 语义上，不能提前。
5. **最后安装器/门/pin**（WP-6）：安装器写新组成、doctor-lite 加严、全链重跑、pin 翻转同 commit。

任何一步都不允许"为了先让门绿"而降低断言强度；宁可把红留在正确的门，不得把静默留在运行时。

**过渡期双形态是硬约束，不是实现自由**：0.2.0 的 `dsh-tool-subagent` 不认识 `agentPreset`（schemastery 会静默保留未知键并忽略），而 0.2.1 起拒绝 `persona`/`toolFilter`（rc.2 的 activation/Team 接线另有增量）。因此 WP-2/WP-4/WP-5 必须同时保留旧形（0.2.0 当前行为）与新形（0.2.2-rc.2 目标行为），**由一次性探测出的显式 shape 参数贯穿**；**CI 在 0.2.0 上保持 8 门绿**，开发沙箱在 0.2.2-rc.2 上跑新形证据。T12a 翻 pin，T12b 删除旧形（单独 commit 或紧随 flip，按 D17(c) 的可 bisect 纪律）。不做双形态的后果是 WP-2 一落地 CI 必红，等于用"计划期无法合并"换"实现简单"。

**形态不能在各入口各自探测（评审 H-1）**：`renderConcertoComposition()`/`syncConcertoPreset()` 是纯函数，且物化发生在 `ctx.inject(['agentPresets'])` **之前**；`run-proofs.sh` 也只渲染一份产物。正确接线是：`omo-agents` 在 `apply()` 解析出 `legacy|child-preset`（**一次性** `detectRuntimeShape()`；服务形状优先；T1-B2a 实测留痕 2026-11-12：`apply()` 同步段 `subagents`/`agentPresets` 服务两版均不可达，探测点在 loader settle 后/inject 时点或安装模块判别处，`startActivation`↔`startContinuable` 互斥判别稳定），把它作为**显式参数**传给 `renderConcertoComposition`、`syncConcertoPreset`、注册编排；`doctor-lite`/`verify-concerto-static`/`run-proofs`/prove 脚本从各自加载的安装树独立算 shape 并显式传入。保留 `runtimeShape: 'auto'|'legacy'|'child-preset'` 配置作为兜底：探测不可得时**必须显式配置**，不得静默猜测。两个运行时各加"错误形态必须红"的负例（0.2.2-rc.2 下旧形 `persona` 被拒；0.2.0 下新形 `agentPreset` 被忽略、子 agent 继承父名册），并打 shape boot marker。

### 4.2 WP-1 —— P0 解阻：`{{cwd}}` 与 working-directory

**改动面**：

- **新形**删除两处 `dsh-persona.suffix: Your working directory is {{cwd}}.`：`patches/omo-dsh/omo-agents/concerto/agent.cordis.yml` 与 `patches/omo-dsh/omo-agents-current/preset/agent.cordis.yml`；0.2.1 线起（含目标 `0.2.2-rc.2`）已由 **required** `WORKING_DIRECTORY` runtime context（`dsh-system-prompt` context order 100）提供目录事实。**旧形（0.2.0）保留该 suffix 到 T12b**：0.2.0 没有 required working-directory context，删除它是真实的 legacy prompt 变化，不能称为“不破语义”（R2-M-6）。
- 把仍以 `session.header.cwd` 当"当前目录"的消费点迁到 `ctx.workingDirectory.ensure(agent, signal)`：`directory-readme-injector`、`ulw-execute.ts`（真正的 `readSessionCwd` 读取点，`context-builder.ts` 只接收目录参数）、`prometheus-md-only` 的工作区根。`header.cwd` 仍是**原始项目身份/权限根**，不是当前执行目录。`ulw-execute.ts` 的 dispose 缓存键（按工作区根丢弃记忆）必须明确迁移到 effective cwd，或保留 header.cwd 并记录"目录切换后缓存不失效"的语义；T2 二选一并加测试。
- 检查**新形**无 `{{` 残留；**旧形仅允许指定的 `{{cwd}}` suffix**，其他变量仍拒绝；保留 `system-prompt.ts` 的 `{{` 拒绝守卫（它是防止未渲染模板进 prompt 的最后一道闸）。

**金丝雀**：

- 一个真实 boot 的 concerto session 在首轮前完成 prompt 组装（不抛 `unknown prompt variable`），且 runtime context 含 working directory；**1+1 安装器线的 session 也要有首轮 prompt 证据**（不只是注册/broken，也不以 Web readiness 代替）；
- 反向断言：把 `{{cwd}}` 放回一个夹具 preset，组装必须**抛错**（证明守卫还在，不是被静默吞掉）。

### 4.3 WP-2 —— 子组成模型：10 个 child preset（核心）

**模型**：`concerto` 不再是"一个 preset + 10 行按类覆盖"，而是"**1 个指挥 preset + 10 个子 preset**"：

| 类 | 子 preset 工具面 | 委派行 | 说明 |
|---|---|---|---|
| read-only（explore/oracle/librarian/plan-consultant/plan-reviewer/prometheus） | `tool-fs`：`read:true, readImage:true, write:false, edit:false, **applyPatch:false**`；保留 bash/grep/glob/skills/web（按席位）；**不挂任何委派行**；restriction 层 deny 已知委派名 | 无 | scoped 工具靠组合缺席，Host global 靠 restriction；F1 意图的收口 |
| worker（hephaestus/sisyphus-junior） | `read/write/edit` 全开 + `applyPatch:false`；**不挂委派行**；restriction 层 deny 已知委派名 | 无 | 与 Phase 2 的 worker 类一致；Host global 委派工具由 restriction 收口 |
| orchestrator（atlas） | `read/write/edit` 全开 + `applyPatch:false`；**挂委派行**（每行指向对应子 preset） | 有 | 保留 Phase 2 的 atlas 二级委派路径；`maxDepth: 2` |
| allowlist（multimodal-looker） | 只挂 `tool-fs` 的 `read` + `readImage`（`applyPatch:false`），再由 per-child `tools.restrict({allow:['read','read_image']})` 收口 | 无 | 组合缺席只对 scoped 工具成立；Host global `working_directory`/bundle 委派工具仍需 restrict，否则 looker 不是 allowlist |

> **Host global 工具层（评审 H-3，必须显式建模）**：`dsh-base` 在 root 挂了 `tool-bash`/`tool-fs`/`tool-fs-search`/`tool-jobs`/`tool-working-directory` 等；0.2.1 的 Codex/Claude Code bundle 还会注册对所有 preset 可见的 global 委派工具。**省略子 preset 行只移除该 scope 的注册，不会移除 Host global 同名工具**（子 preset 里挂同名插件才会 shadow）。因此：read-only/worker/atlas 必须显式挂 `tool-fs`（用 `write/edit` 开关）以 shadow global；looker 的 allowlist 不能靠"只挂两个插件"实现。每类需要一个 **per-child restriction layer**：在 child Agent 的 `agent.ctx` 上调用仍公开的 `ctx.tools.restrict({allow|deny})`（0.2.1 的 `tools.restrict` 未删除；legacy `applyChildComposition` 仍用它），由 `omo-agents` 在 `agent/created`（或等价时点）按 effective preset/roster 类施加；**T1-B4 实测钉死语义选择（DoD-d 留痕）：以 allow 白名单为主语义**——allow-list 自动覆盖晚注册工具、deny-list 不覆盖（`admits()` L392 动态判定 + 双向晚注册实测）；deny 仅可用于已知全集穷举且须在 `tools/change` 重算；sanitize 范围取 root 全局视图交集，**禁拿 child 可见并集**（过度收口误杀 scoped 工具）。**1+1 安装器线没有 `omo-agents` restriction owner**：新形 1+1 只能靠 child preset 的 `tool-fs` 开关隐藏 write/edit；Host global `working_directory` 仍可见，且 **Codex/Claude Code bundle 的 global 委派工具（`subagent_codex`/`subagent_claude_code`）也会可见**。1+1 的具名支持边界必须把这两类一并写清：**bundle 委派工具在 1+1 中为“不支持”组合——安装器/boot 具名警告或拒绝；bundle 关闭时断言缺席**（若要求严格 allowlist，T11 需安装 restriction provider，不在本阶段）。插件线（10 席）的 restriction 层必须实现：**per-agent disposer + `tools/change` 重入 guard（dispose→restrict 不得同步重入）+ `agent/disposed` 清理 + 失败 loud marker/fail-closed 策略**；Q-13 是**硬阻断**——不可行即停止 WP-2 并回报业主重裁，不允许用“具名边界”替代插件线的 F1/looker 退出标准。**T1-B4 判定：Q-13 可行**（`agent/created` serial listener 的 `payload.agent.ctx` 取 child ctx；settled 后再 restrict THREW `inactive context`；unknown-name THREW 原子无部分生效；per-agent disposer 精确 lift、重入 guard 无递归、`agent/disposed` 可订阅清理；真实委派+请求 schema 层实证 allow 收口恰 `["read","read_image"]`）。**N-T1 修正：`team_task_*` 带 `when(enabled)` 门默认不泄漏进请求 schema，真实默认泄漏面=`working_directory`——F-11 隔离/禁用处置仍必须执行**。

> **0.2.2-rc.2 增量工具面（F-10/F-11，需要显式建模）**：`fs-observation-policy` 行在 base 默认 `disabled:true`（read-before-write 纪律被上游松绑），`tool-fs` 新增 `apply_patch`（base/standard 默认 `applyPatch:true`，Web `ptc`/`cordis` 为 `false`）；同时 rc.2 的 base 还挂载原生 `agent-team`/`tool-agent-team`，并在 `tool-subagent-control` 上新增 `wait_agent`、重命名消息/中断参数。处置除 apply_patch 外还必须覆盖：
> - **插件线 child preset 的 `tool-fs` config 统一写 `applyPatch:false`**（与 Web PTC overlay 同形），不依赖 restriction 层——少一条用户解锁面；`apply_patch` 名字同时加入 read-only/worker 的 deny 元数据，作为第二道防线；
> - **1+1 线的 declarative preset 模板同样写 `child-preset.explore 的 tool-fs.applyPatch=false`**，并在 wrapper 处登记 boundary 一行；`apply_patch` 加进 1+1 boundary 记录（与 `working_directory`/bundle 委派工具并列）；
> - **rc.2 委派/Team 面（F-11）**：新形 `TeamContinuableChannel` 只接 rc.2 的扁平 `startActivation` 与精确 activation 句柄；Team delete/shutdown 以 `drainDescendants([root])` 或逐 activation dispose 实现，不调用任何 `drainChildren`。base 的原生 `agent-team`/`tool-agent-team` 必须显式裁定：默认保持 D18 自建语义时，在 profile/安装器 overlay 中禁用或隔离原生模型工具面，并断言自建 `team_*` 不被原生 `team_task_*` 遮蔽；若选择重开 D18，则另立决策，不在本计划内默认执行。
> - **loader entry tree / LLM purpose / pi-ai image / projection frame / runtime-context reminder / catalog v3** 在 T1 Q-16/Q-17 各做一次 probe；catalog v3 还必须在 T12a 的双运行时夹具隔离中验证。
> - 退出标准新增 (j)/(k)：0.2.2-rc.2 delta 全部有 probe 证据，不破 preset/plugin 面，且跨版本 Session 夹具不混用。

**实现**：

- `patches/omo-dsh/omo-agents/src/roster.ts` 增 `presetId`（单一来源）；新增**纯函数** `buildChildPresetDefinitions()`（或等价命名）从 roster 生成 10 个 `PresetDefinition`，persona 文本仍由 `buildAgentPersona()` 产生，工具面由类映射生成。**子 preset 的基础行集**（bash/fs/search/skills/todo/ask-user/present/compaction 等）从 concerto 的共享行集裁剪组合（去掉指挥 persona、委派行与编排专属行），不是另抄一份；共享行集与类映射同样由 builder 单一来源导出。builder 同时导出每类的 **restriction 元数据**（allow/deny），由 per-child restriction layer 消费；restriction 不写进 `PresetDefinition`（它不是插件行），只作为 roster 数据。
- 委派行改造：删除 `backgroundMode`/`persona`/`toolFilter`；新增 `agentPreset: <childId>`；保留 `provider`/`toolName`/`agentOptions`/`maxDepth`；**不启用** `allowedAgentPresets`（名册是固定席位，模型不得自选）。
- **注册顺序**：叶子（6 read-only + 2 worker + 1 allowlist）→ atlas（其委派行引用叶子）→ concerto。该顺序只是确定性编排，**不是引用有效性的 API 前提**。`agentPresets.register()` 内部 `await activate()`；**引用有效性不能靠 `broken=absent` 证明**：standing preset 的 `tool-subagent` 引用校验延迟到 candidate Agent 的 scoped install，`readDocument()` 只查定义存在、不查目标健康；且 registry diagnostic 可能 `await loader.await()`，**调用者不得位于 Host row 自身 activation 中**。因此 `resolve(id)`/broken-target/真实引用健康检查放在 **Host 外、loader 已 settle 的 post-boot probe/e2e**，不在插件注册/`inject` 回调里调用；plugin boot 只做既有 roster readback。**T1-B2b 实测钉死的 resolve 语义（H-4 机制保留，不废弃）**："逐引用"= 对**每个委派行的目标 id** 调 `resolve(targetId)`——absent 目标 THREW（`agent-preset/not-found`，**THREW 记红**）；registered-but-broken 目标返回含 `broken` 字段（**broken 字段在场即红**）；`resolve(容器id)` **不**检查该 preset 内部委派行的目标（引用枚举面由 `readDocument()` 文本提供）；真实委派验收仍必选（Q-13）。
- `concerto-preset.ts`：新形按叶子 → atlas → concerto 注册；持有 11 个 disposer；注册阶段只打印 roster readback marker，**不调用 `resolve`**（`resolve`/diagnostic 可能等待 loader，且不得在 Host row activation 中调用）；引用健康由 Host 外 post-boot probe 断言（H-4/R2-H-2）；注销逆序。旧形不注册 child preset，但保留现有 1+1/名册行为。
- 持有全部 11 个 disposer；注销顺序与注册相反；HMR/卸载时不得留下注册。
- 哨兵面随渲染路径重算：指挥 `prefix` 保留；10 个 `agentOptions` 保留；deny 哨兵**删除**（由组合缺席 + restriction 元数据替代）；persona 是否仍以哨兵渲染取决于 child preset 由模板还是 builder 生成。**计数由静态门从实际模板重新推导，禁止手写常数**（Phase 2 的 29 哨兵是旧形的数，不是新形的目标值）。
- **控制/列席工具**（`tool-subagent-control`、`list-agents`）默认沿用旧形可见性（旧形子 agent 继承父组成，因此能看到它们）；若评审认为 read-only 子 preset 不应持有控制面，作为显式差异登记，不在本阶段顺手收紧。

**F1 加固（不得回退）**：

- 每个委派行必须显式写 `agentPreset`；省略会让子 agent **继承父 concerto preset**（连 10 个委派工具一起继承），这正是 F1 要消灭的旁路。
- 静态门读**组合后的 agent 树 + Host global 工具层 + restriction 层**，断言：read-only/worker 子 agent 的**真实可见工具名集合**不含 10 个委派名；atlas 含；multimodal-looker 只含 `read`/`read_image`（含 global `working_directory` 在内也不得出现）；不是读行配置的 `toolFilter` 自述。
- 增加 **bundle-enabled 钉测**（Codex/Claude Code bundle 选中时）：global 委派工具必须被同名 shadow/restrict 禁掉；插件线不得以具名边界放行（Q-13 硬阻断）。
- 1+1 线单独登记 Host global 具名边界（`working_directory` 与 bundle global 委派工具可见；write/edit 由 child preset 隐藏；bundle 组合为具名不支持/警告）；不能把该边界套到插件线。

**旁效应与决策项**：

- **过渡期双形态**：`renderConcertoComposition()`（或等价渲染入口）按**显式 shape 参数**输出两套委派行——0.2.0 旧形（`persona`/`toolFilter`/`backgroundMode`）与 0.2.2-rc.2 新形（`agentPreset`）；两种形态的 roster 数据（席位、persona 文本、route、类）来自同一个 `roster.ts`，禁止两份名单。**shape 的跨插件契约（R2-H-4）**：`omo-agents` 提供轻量 cordis 服务 `omoRuntimeShape`（`{ shape: 'legacy'|'child-preset', source }`）；`omo-hooks`/`omo-commands`/`omo-team` 注入消费，不可注入时用显式 `runtimeShape` 配置并 fail loud。安装器按**精确版本**（`0.2.0-rc.2` vs `0.2.2-rc.2`，含 prerelease）选择旧/新形，不能只解析 MAJOR.MINOR。skills 注册/读取、keyword 注入按 shape 选择文本变体。生产者 = omo-agents / installer / 各 probe；消费者 = registration/sync/doctor/proofs/skills/team/stop；证据 = shape marker + 两运行时错误形态负例。探测一次性解析但**时点后移**（T1-B2a 实测留痕 2026-11-12：`ctx.get('subagents')` 与 `agentPresets` 服务在 `apply()` 同步段**两版均不可达**，"同步段一次性探测"不可执行；改在 loader settle 后的 post-settle/inject 时点或安装模块判别处一次性解析，`startActivation`↔`startContinuable` 互斥判别稳定；服务优先 / `runtimeShape` 显式 fail-loud 兜底不变；注意"不得在 Host row 自身 activation 内读回"的源码规则不变，T1 Q-1 钉死），**不在** `renderConcertoComposition()`/`syncConcertoPreset()`/inject 回调里各自探测。静态门/doctor-lite 在 T12a 前接受两形，T12b 后只认新形。**工具面表达也随形**：旧形用 0.2.0 的 `toolFilter`（0.2.0 没有 `tool-fs` 的 `read/write/edit` 开关字段，传了也会被静默忽略）；新形才用 `tool-fs` 开关 + 组成缺席。
- 10 个内部 child preset 会出现在 Web preset 选择器（`PresetDefinition` 无 hidden 字段）。本阶段用 `order`/`name`/`description` 做最小缓解，并把"是否接受内部 preset 可见"登记为决策项（§6.3 Q-11）；不得为此改上游。
- 子 preset 的基础工具行（bash/fs/skills/…）与 concerto 有重复。允许用共享模块/`!!js` 生成，但**单一来源仍是 roster builder**；禁止 10 份手抄 YAML。

**金丝雀**：

- 11 个 preset 注册后 `broken` 全部缺席（不是只查 concerto）；
- 每个子 preset 挂载后，用组合树断言其工具面符合上表；
- 一次脚本化委派：read-only 子 agent 调 `write` 失败且**工具不可见**（不是运行时拒绝）；worker 可写；atlas 可再委派且 depth=2 生效。

### 4.4 WP-3 —— 身份面迁移（静默 P1）

**新身份源（按优先级）**：

0. **先判是不是 child**：`session.header.origin === 'subagent'` 或存在 `subagent/descriptor`。**顶层会话即使选择了内部 child preset 也不是 child**（评审 H-2 的反例）。
1. **effective preset**：取投影——优先用 registry 提供的 `presetForSession()` 等价 API；`sessionProjections.stateOf(session, key)` 在 rc.2 已 `@deprecated`（若仍用须登记）。**T1-B3b 实测钉死投影语义（DoD-d 留痕）**：投影不是第三独立源，而是 `f(header.agentPreset, agent-preset/selected 事件)`（registry `agent-preset-registry/src/session.ts:40`：init=header、`:41-43` apply=selected 事件；改选仅限首 turn 前，`agent-preset/locked`）；有后选事件支撑时 **投影胜、禁止 header 短路**；投影异常或无事件支撑的 ①≠② 不一致走 undecidable/保守。**禁止把 `agent-preset/selected` 事件流当唯一/优先判据**——继承型孙会话 header/投影均有值而事件数=0（T1-B3b R1 实测），事件只能作布尔判别位。**冷恢复后必须重复同一断言**（T1-B3b 仲裁 §4.3：冷恢复身份三源一致为实测事实，T6 夹具须 warm/cold 两态各断一次）。
2. 若 effective preset ∈ roster 的**已知 child preset ids** → 新身份（席位）。
3. 否则若 `subagent/descriptor.persona` 命中 seat anchor → **legacy 身份**（0.2.0 旧 child 的 `header.agentPreset` 是父 `concerto`，不能在此短路；评审 H-2）。
4. 否则 → undecidable/保守（保留现有 `isSubagentIdentityUndecidable` 路径）。

> 只按 preset id 判断会把两种真实数据判错：0.2.0 旧 child 的 header 是父 preset；顶层会话可以主动选择内部 child preset。先 child 判定、再 effective preset、只认已知 child id，是修复的核心。

**改动面**：

- `prometheus-md-only.ts`：`readDescriptorIdentity` → `readChildIdentity`（child 判定 → effective preset → 已知 child id；descriptor persona 仅 legacy 回退）；缓存键仍按 session，缓存值改为 preset id + legacy persona。
- `ulw-execute/identity.ts`：atlas 识别改 effective preset === atlas child id（或 roster 生成的 id）；legacy descriptor persona 仅在旧 child 回退。
- `keyword-detector/filters.ts`：席位识别改 effective preset；`isSubagentIdentityUndecidable` 的保守路径保留（child 但既非已知 child preset 又无 persona 时仍保守处理），避免历史会话漏判。
- 单测/e2e 的 persona 断言换成 preset 断言；保留一组**历史 descriptor** 夹具，证明 6.5 之前的子会话仍能识别。

**金丝雀（按消费者拆分；评审 M-6）**：

- prometheus → `prometheus-md-only` 正例；oracle child / 指挥会话为反例；
- atlas → `ulw-execute` 注入正例；worker child 为反例；
- 对应 roster seat → `keyword-detector/filters` 正例；非 roster/foreign child 为反例；
- legacy：**真实形状** `header.agentPreset='concerto' + descriptor.persona='omo-prometheus'` 的旧 child 仍触发；另加 "selected 覆盖 header" 与 "顶层会话选择内部 child preset" 两个反例（评审 H-2）。

### 4.5 WP-4 —— 委派语义与 hook 处置

**语义变化**：委派返回 `{kind:'activation', name}`；完成经 parent notice；子 agent 消息、完成通知与 discovery 行以 name 呈现；没有前台结果、没有 subagent Job。项目需要三类处置：

| 面 | 处置 | 理由/验收 |
|---|---|---|
| `background-notification` | **新形退役；旧形保留 legacy 分支到 T12b**。新形只保留 bash job 面，覆盖基线登记为 "DSH-native coverage" | 0.2.1 的 subagent manager 已原生投递完成通知；再监听 `ctx.jobs` 不会收到 subagent 事件（F-6）。0.2.0 仍靠旧 subagent Job 面，T12b 前不得删 |
| `task-resume-info` | **T1 裁定保留/退役**：若保留，改为识别 `activation` + `name`，并生成 `send_message(agent="<name>", message="...")`；若退役，登记为 **parent 委派工具 description / 原生自动投递指引**覆盖（rc.2 的 `withResultDeliveryGuidance` 不再是可续聊提示，不能用旧 `withContinuableReturnGuidance` 判据） | 与同接收者的 parent tool description 比较；若 description 已覆盖续聊指引，退役才成立。无论哪种，必须有同接收者正/负断言，不得两边都留 |
| `empty-task-response-detector` | 对 activation 不再触发；若保留，限定到非委派工具 | 委派结果不再是子输出（文本是 `started subagent …`），旧语义失效 |
| 其余 hooks | 不动语义；`session/event` 解析器容忍新增 `job/*`、`working-directory/change` | F-7；新增事件按 type 过滤，不按总数 |

**e2e/测试基础设施**：

- `run_in_background` 55 处（`drive.mjs`）+ 3 处（`smoke-real.mjs`）+ 3 处（`prove-explore-maxdepth.mjs`）在新形改为 activation 语义；所有结果读取从旧 id 字段改为 `name`（T1-B1 实测留痕 2026-11-12：`drive.mjs` 内并无 `subagentId` 字面字段，真实旧 id 字段为 `sessionId`/`agentId`/`childId`/`childSessionId`，按语义逐字段迁移，不机械全替换），`send_message`/`interrupt_agent` 参数从 `agent_id` 改为 `agent`；`list_agents` 行结构改为 `{name,status,description}`；旧形保留 foreground/background 对照直到 T12b。
- 至少保留**每类 P0/P1 一条真实 boot**（不是纯伪造日志）：`{{cwd}}` 首轮组装、preset broken 缺席、委派完成通知、identity 正/负例。
- 更新 AC-6a/AC-6b、explore/demo、roster parade、task-resume、empty-task 的夹具与断言；**新形**删除 `foreground` 结果分支，旧形保留并在 T12 删除；新增 name 唯一性、默认 `agent-N` 命名和 `send_message(agent=...)` 正向夹具。

**文案与 shared skills（评审 H-7）**：

- `atlas-persona.md` 的 "background vs foreground" 指令改写为 activation 语义（研究类仍可并行，执行类等待 notice），并删除对 `send_message({agent_id})` 的旧指引；
- `remove-ai-slops.ts` 模板的 `run_in_background=true` 删除；
- `sisyphus`/`delegation-roster` 中任何"前台返回结果"的措辞同步检查；
- **全量盘点 active skills 与 references（R2-M-5：保持 OMO 零变动）**：`ultrawork`、`ulw-research`、`review-work`、`visual-qa`、`remove-ai-slops`、`init-deep`、`refactor`、`hyperplan`、`debugging/references/*` 等仍含 `run_in_background`/`background_output`/前台等待语义。**不改 vendor 文件**：在 `omo-commands` 的 skill content 注册侧按 shape 改写 SKILL.md 文本，并在 `read` 工具 post-execute 侧对 vendor skills/references 路径按 shape 改写读取结果（只匹配已知旧 API 短语，不做通用重写）；**keyword loader 直接 `readFileSync` 加载 ultrawork/hyperplan/team 的路径也要在消息构造处按 shape 改写**（不经过 skill registry/`read`，R3-H-2）；旧形保留 legacy 文案。验收覆盖所有模型可见路径（catalog/body/references/**keyword 最终注入文本**），并至少一条由 skill 文本驱动的 activation 场景；keyword 用最终注入负例（不是源文件 grep）；`verify-licenses` 计数不变。

**proofs（评审 H-6）**：`prove-route-logging.mjs` 的 `startContinuable` → rc.2 扁平 `startActivation({ ..., delivery:'caller' })`（`prompt`/`parent`/`agentOptions` 在顶层），并为自建栈补 local subagents 必需的 `workingDirectory` 服务；`prove-explore-maxdepth` 的"前台/continuable 双路径"在新形改为"activation 单路径 + 深度拒绝"；`scripts/run-proofs.sh` 注册表里的 `prove-guardrail-deny-path.mjs`（读旧 `toolFilter`、调 `applyChildComposition`）必须在 T9 一并迁移：新形改读 child preset + restriction 层，保留 relaxed-filter、非 Prometheus、R-9 等原有正负控制，**不得删除或放宽证据**。**T12b 之前**，这些 proof 也要能在 0.2.0 旧形上跑（显式 shape 选旧 API），T12b 后删旧分支。

**旧分支的保留纪律**：`background-notification` 的 subagent 分支、`task-resume-info` 的 foreground 识别、team 的 `startContinuable` 通道在 T12a 前**保留并标注 legacy**（0.2.0 CI 靠它们）；T12a 翻 pin 后由 T12b 统一删除，删除单独提交，不与 flip 混在一起。

### 4.6 WP-5 —— Team Mode 通道适配

**改动面**：

- `team-create.ts`：`startContinuable` → *rc.2 扁平* `startActivation`；补 `delivery`/可选 `name`；任务字段直接放顶层（`prompt`/`parent`/`agentOptions`/`agentPreset` 若席位用 preset）；删除 `persona`/`toolFilter`；**保留返回的 `SubagentActivation` 句柄**用于精确清理。**过渡期**：通过注入 `omoRuntimeShape`（或显式 `runtimeShape` 配置）把两个通道封在 `TeamContinuableChannel` 适配层里，0.2.0 走旧 API、0.2.2-rc.2 走新 API；T12b 后删旧分支。
- `team-delete.ts`：同上；rc.2 没有 `drainChildren`，关停握手改为“逐成员 interrupt + 精确 activation dispose”，整树兜底使用 `drainDescendants([lead])`，并断言无 orphan。
- `roster-seats.ts`：新形席位 = `{agentPreset, agentOptions}`；persona 文本迁入席位的 child preset；`toolFilter.deny` 由子 preset 的工具面缺席替代；**旧形保留三件套分支直到 T12b**，由结构探测可达，不做成死代码。
- `team-state.ts` / manifest 注释：把 `startContinuable` 的旧事实改写为 activation 事实；旧 API 分支必须由显式 shape 可达，T12b 后删除。
- **成员级联的第三个消费者（评审 H-5）**：`omo-hooks/src/services/stop-continuation-guard.ts` 直接调用 `drainContinuableChildren`，`omo-hooks/src/index.ts` 还把该方法存在当作整个 subagents face 的准入条件；rc.2 下既没有 `drainContinuableChildren` 也没有 `drainChildren`，会在 interrupt 前降级。T10 必须把它纳入双通道适配（新形：精确 activation dispose 或 `drainDescendants`；旧形：`drainContinuableChildren`），并把准入探测改为按形态分派。
- **原生 Agent Teams 共存（F-11）**：base 已有 `agent-team`/`tool-agent-team`。D18 默认仍为自建；T10/T11 必须在 profile/安装器方显式禁用或隔离原生模型工具面，并验证条件性 `team_task_*` 不与自建 `team_task_*` 同名注册/遮蔽。若改成采用原生 Team，必须按决策流程重开 D18，不能在本阶段静默切换。

**必须裁定的语义（T1）**：

> **T1-B3a 直调警告（DoD-d 留痕 2026-11-12）**：service 直调 `startActivation` 时 `prompt` 必须为 **content-block 数组**，且必传 `label` 与 `signal`；字符串 prompt **不抛错但被 `withResultDeliveryGuidance` 的 `[...prompt]` 静默展开为单字符 content block**（持久化 store 取证：len=45、nStrings=44）——T10 `team-create` 直调必须用数组 prompt 并加 prompt 形状断言。delivery 实测：`caller` 零完成通知（caller 自 await `activation.result`）；`parent` 恰 1 条 name 化完成通知+真实唤醒；name 缺省 `agent-N`，同 name 完成后重用 THREW `DUPLICATE_AGENT_NAME`（catalog 永久占位，单 parent 生命周期内实测；跨重启冷恢复留 Q-17/T10）。

- `delivery: 'parent' | 'caller'`：`parent` 会给 lead 原生完成通知，可能与团队自己的 relay/公告**重复**；`caller` 则团队自己 await `activation.result` 并负责唤醒/公告。两种都能工作，但验收不变量是"消息只被处理一次、lead 不丢唤醒"。
- 预留 `childId` 契约：rc.2 `startActivation` 的 `childId` 仍要求本地 provider；返回的 `childId` 必须等于预留值（沿用 team-create 现有断言），但 activation 还带必需 `name`，Team state 必须持久化/展示 name 而不是只存 id。
- `messageId`：新 activation 只在本地子会话返回；团队若依赖它做去重，必须保留该断言。
- 成员复活/冷恢复：service 级 `ctx.subagents.sendMessage(sender, targetId, ...)` 仍以 Session id 寻址；模型面 `send_message` 已改为 name。**T1-B5a 钉死 name 契约（DoD-d 留痕）**：模型面 name=**逐字等于 `list_agents` 所示的根绝对树路径名（对全体 caller 一致）**，短名/`agent_id` 一律拒；service 层按 Session id 寻址、经 resolveName 单点转换——T10 的 Team 自有 relay（id）与原生 control tool（name）两路径不得混用。跨重启 name 重用/DUPLICATE 冷恢复腿 Q-17 **未测、归 T10**；activation settle 后的冷恢复同此。

**金丝雀**：3 成员脚本化并行任务在 0.2.2-rc.2 上完成；消息交换在 web UI 可见；拆除无孤儿；嵌套 `team_create` 被拒；**完成通知不重复**（记录通知条数/来源，且 name 与 session id 不混用）；**`/stop-continuation` 的 team 级联真实断言 interrupt + 精确 dispose/drainDescendants + 无降级 NOTE + 无 orphan**（只验证 bash job 取消不算通过）；原生 `team_task_*` 不出现或被明确隔离。

### 4.7 WP-6 —— 安装器、门与 pin

- **安装器（1+1 线，不扩面）**：declarative 块改为"explore child preset 行 + concerto 行"，顺序 child 先于 concerto；**不**把 10 席全量下推到安装器——README 已记录"安装器通道仍发 1+1，完整名册是否下推是 Phase 7 的发布节奏决定"。**T12a 前**按精确版本/shape 写旧形（当前 1+1 行）或新形（explore child preset + concerto）；T12b 后只写新形。新形下 1+1 的 explore 工具面 = read-only 子 preset 的裁剪版；**1+1 无 restriction owner**，Host global `working_directory` 与 bundle global 委派工具可见；bundle 组合登记为具名不支持/警告（R2-H-3/R3-H-1）；**0.2.2-rc.2 增量：1+1 child preset 的 `tool-fs` config 显式 `applyPatch=false`**，`apply_patch` 一并写入 boundary 记录（F-10）；安装器/overlay 还必须显式关闭原生 `agent-team`/`tool-agent-team` 的模型工具面（D18 自建语义，F-11）或登记“不采用”差异，并以 boot 后工具目录验证。1+1 静态模板：新形去 `{{cwd}}`；**旧形保留 `{{cwd}}` 到 T12b**（R2-M-6）。**上界守卫与 T11 的条件环（评审 M-1）**：T0 默认用**警告**或一个与 `compat=tested` 分离的 dev-only 覆盖（如 `OMO_ALLOW_UNTESTED_DSH=1`），保证 T11 能在 0.2.2-rc.2 上 fresh install；上界更新明确归 T12a，与 pin/证据同 commit。fresh install 验收必须由**真实驱动脚本**执行 `install-concerto.sh`（`cold-start.sh` 只做 `dsh plugin add`，不调用安装器，不能替代；R2-M-4），创建 concerto session、完成首轮 prompt（1+1 也要）、实际委派 explore；引用健康由 post-boot probe 对每个委派行**目标 id** 逐个 `resolve(targetId)` 验证（absent→THREW 记红、broken 字段在场即红、容器不检内部目标，T1-B2b 语义；"Host 外"= 不在 Host row 自身 activation/注册回调内——T1-B2b 实测 HTTP face 401，Host 外脚本直调不可行，现行机制=插件内 post-settle timer/延时读回 + e2e 真实委派）。
- **D20 复探**：`dsh-tool-lsp` 等 LSP 包在 0.2.2-rc.2 安装树是否仍缺席，必须在 T0/T12a 用安装树探针重新实测并留证据，不能沿用 0.2.0 的结论。
- **doctor-lite**：增加"removed-key apply 拒绝"检查（schema 只校验形状，`persona`/`toolFilter` 是 apply 时抛错）；roster 契约改读 child preset 组合；**静态**校验每个 `agentPreset` 引用 id 在声明集合内（`resolve` 是运行时检查，doctor-lite 不启动 Host，不能代替）；保留既有 26 行 Config schema 校验。运行时 `resolve`/`broken` 由 T4 定义的 Host 外 post-boot probe 承担。
- **静态门 c10**：从"行内 deny 列表"改为"子 preset 工具面缺席/在场 + Host global 层 + restriction 元数据"（Host global 读 base bundle root 行或运行时 dump）；c01–c09 不受影响。
- **probe**：FACE B 的 `agentPresets/read` 逐元素比对改为"concerto 行 + child preset 定义"两面；roster 词汇去掉 `toolFilter`，保留 `isDefault/broken`。
- **e2e/证据**：WP-4 的夹具迁移；新增 0.2.2-rc.2 的 `{{cwd}}`/broken/identity/activation-name 四条金丝雀；T12a 在 flip 前**同一 HEAD** 跑 0.2.0 与 0.2.2-rc.2 两套完整 L1（8/8），但两版本的 session store 必须隔离（rc.2 catalog v3 不可被 0.2.0 读取）；L2 只在目标 0.2.2-rc.2 上跑（不要求双 L2；R3-M-3）；T12b 在最终 HEAD 重跑 L1+受影响 L2（R2-M-4）；0.2.2-rc.2 新增 delta 经 Q-16/Q-17 的收口证据并入 `(j)`/`(k)`。
- **pin**：全链绿后 `bump-dsh.sh 0.2.2-rc.2`；compat 行 `untested`→`tested`；README/CHANGELOG 随 release 流程更新；**不移动 `v0.2` 别名**除非业主显式重定范围（F-8）。

### 4.8 门与 e2e 扩展（不加新门）

| 门 | 本阶段增量 | 反向金丝雀 |
|---|---|---|
| 门 1 typecheck | child preset builder / identity 新类型 | 无（类型变化由 tsc 守） |
| 门 2 单测 | roster builder、10 个 child preset 快照、identity 正/负/legacy、preset 注册顺序 | 去掉 `broken` 断言必须红 |
| 门 3 e2e | activation 夹具、AC-6a/6b、explore/demo/parade、team、**Host global/bundle 工具面** | 新形下伪造 `foreground` 结果必须红；旧形保留对照；looker 出现 `working_directory`/委派工具必须红 |
| 门 4 doctor-lite | removed-key apply 检查、**静态引用 id 校验**、roster 契约 | 新形下把 persona 加回委派行必须红；引用指向 absent id 必须红；目标 broken 由 Host 外 post-boot `resolve` 负例守 |
| 门 5 licenses | 期望 `checked` 不变（无新 vendor） | 新增未署名文件必须红 |
| 门 6 concerto static | c10 改读子 preset 组合 + Host global 层 + restriction 元数据；哨兵计数重推 | 子 preset 缺委派工具缺席断言必须红；restriction 与类映射不一致必须红 |
| 门 7 docs | roadmap/计划/复核链接；版本 token 不变 | 链接漂移必须红 |
| 门 8 proofs | `startActivation` 改造；activation 通知/深度/路由；`run-proofs` 注册表 + guardrail proof + workingDirectory | 新形下旧 `startContinuable`/旧 `toolFilter` proof 必须红；旧形分派可达 |

### 4.9 合规与署名

- 无新增 vendor；OMO persona 文本仅**移动承载位置**（从委派行迁入子 preset），署名头与 NOTICES 不变。
- `verify-licenses` 的 `checked` 计数不变；若有意外新增文件，按 D15/D16 逐文件署名后才允许进门 5。
- 不给 OMO/DSH 提 PR（D5）；非商业（D8）；Windows 仍排除（D9）。

---

## 5. 退出标准与证据

| # | 退出标准 | 证据（必须可机读/可复跑） |
|---|---|---|
| (a) | `{{cwd}}` P0 关闭：协奏与 **1+1** preset 在 0.2.2-rc.2 上首轮 prompt 组装成功；反向夹具仍抛错 | 真实 boot 的 session 日志（含 1+1） + `run-proofs` 负例 |
| (b) | 委派配置 P0 关闭：11 个 preset 注册后 `broken` 全部缺席；每个 `agentPreset` 引用经 **Host 外 post-boot probe** 的 `resolve` 有效；10 个委派行只含 `provider/toolName/agentPreset/agentOptions/maxDepth`，不再含 `persona/toolFilter/backgroundMode` | boot marker + post-boot `list`/`resolve` + 真实委派 + doctor-lite 静态引用检查 |
| (c) | 插件线子 agent 工具面按类成立：read-only/worker 无委派工具（`apply_patch` 也不出现且 `tool-fs.applyPatch=false`）；atlas 有；looker 仅 read/read_image（含 Host global `working_directory` 也不出现）；bundle-enabled 下仍成立（Q-13 硬阻断）；1+1 线按具名边界验收（write/edit 与 `apply_patch` 缺席；`working_directory` 可见；bundle 委派工具为具名不支持/警告，bundle 关闭时缺席） | 组合树 + Host global 层 + restriction 断言 + 1+1 边界证据（静态门 + e2e） |
| (d) | 身份面迁移：prometheus→md-only、atlas→ulw、seat→keyword 各自正/反例；legacy `header=concerto + descriptor.persona` 仍识别；selected 覆盖与顶层内部 preset 两个反例不误判 | 单测 + e2e 三面 + 两个反例 |
| (e) | 委派语义：rc.2 委派**工具面**结果 `{kind:'activation',name}`（**service 句柄 own 面 = {childId,dispose,messageId,name,result}，无 kind 字段**——T1-B3a 实测，e2e 断言打在工具面而非 service 面） + parent notice；无 subagent Job；模型面 `send_message`/`interrupt_agent`/`list_agents` 用 name 契约；`/stop-continuation` 仍取消 bash job，**team 级联 interrupt+精确 dispose/drainDescendants 且无降级 NOTE/无 orphan**；background-notification 处置有正/负证据 | e2e + proof |
| (f) | Team Mode：3 成员并行任务在 0.2.2-rc.2 完成，消息可见、无孤儿、嵌套拒绝、通知不重复；D18 自建 Team 仍然有效，base 原生 `agent-team`/`tool-agent-team` 的模型工具面被禁用/隔离且 `team_task_*` 不冲突 | team e2e + L2 证据文件 |
| (g) | Phase 6 腿非回归：LSP/ast-grep/web/edit 的既有 e2e 与门在 0.2.2-rc.2 上原样通过；D20 的"安装树无 dsh-lsp"**在 0.2.2-rc.2 安装树上重新实测**成立 | 门 2/3/6/8 + 0.2.2-rc.2 安装树探针 |
| (h) | 安装器与 pin：真实 fresh-install 驱动脚本调用 `install-concerto.sh`，在 0.2.2-rc.2 注册 concerto（含 1+1 explore child preset）并完成首轮 prompt + 真实委派；越界版本被具名拒绝/警告；全链绿；compat 行 `tested`；D7 pin 翻转与证据同 commit；上界在 T12a 更新 | fresh-install 驱动 + `bump-dsh.sh` + CI run |
| (i) | 过渡期不回归：flip 前同一 HEAD 上 0.2.0 与 0.2.2-rc.2 各 8/8 L1 绿（L2 仅目标 0.2.2-rc.2，session store 隔离）；T12b 后旧形删除、0.2.2-rc.2 单形，无残留死分支，**最终 HEAD 有对应 L1+L2 证据** | 同一 HEAD 双运行时 L1 CI run + 0.2.2-rc.2 L2 + T12b 最终 HEAD L1+L2 + grep/门 |
| (j) | 0.2.2-rc.2 新增 delta 收口：Q-16 的六项（fs-observation 默认关 / `apply_patch` / loader entry tree / LLM purpose / pi-ai image / projection frame）与 Q-17 的 rc.2 委派/Team 面在真实 boot 有 probe 证据，preset/plugin 面未被打破；若被打破，具名登记为 0.2.2-rc.2 差异 | T1 Q-16/Q-17 probe log + T0/T12a 安装树 dump + 逐项证据栏 |
| (k) | 持久化与双运行时隔离：`subagent/catalog` v3 在 rc.2 上报文/冷恢复成立，0.2.0 与 rc.2 的 L1 证据使用独立 `DSH_HOME`/profile/session store，旧版本不读取 rc.2 写出的 named-child Session | L1 双运行时日志 + catalog v3 fixture + 隔离目录证据 |

---

## 6. 风险与开放问题

### 6.1 风险

| # | 风险 | 影响 | 缓解 |
|---|---|---|---|
| R-1 | pin 线仍在动：`0.2.2-rc.3`/`0.2.3-*` 可能继续出现；0.2.2-rc.1→rc.2 已证明“指南数量/API 面已收敛”的旧判断不可靠 | 计划期引用漂移 | T0 固定 `dsh-v0.2.2-rc.2` worktree；执行前按复核方法重验 tag 级引用；不自动跟 rc |
| R-2 | 10 个子 preset 造成组成重复/漂移 | 维护成本、工具面不一致 | roster builder 单一来源；共享模块；静态门读组合树 |
| R-3 | `agentPreset` 遗漏 → 子 agent 继承父 concerto（F1 旁路复活） | 安全/能力边界回退 | 每行显式 preset + 组合树负断言（c） |
| R-4 | 仅查 `broken=absent` 不能证明引用有效（`readDocument` 不查目标健康、校验延迟到 scoped install） | 子 preset 坏了只在委派时暴露 | 逐引用 `agentPresets.resolve(id)` + 11 个 `broken` 断言 + absent/broken 负例 + 真实委派 |
| R-5 | 身份迁移破坏历史子会话 | 旧 session 冷恢复行为变化 | child 判定 → effective preset → 已知 child id → legacy descriptor persona 回退 + 真实 legacy 夹具 + selected/顶层反例 |
| R-6 | Team `delivery` 选错 → 通知重复或丢唤醒 | 团队协作语义错误 | T1 双 delivery 钉测；以"只处理一次 + 不丢唤醒"为验收 |
| R-7 | e2e 大量改伪造日志，掩盖真实行为 | 绿了但运行时坏 | 每条 P0/P1 至少一条真实 boot；负向金丝雀 |
| R-8 | workingDirectory 迁移不彻底 | `cd` 后目录读旧值 | 逐消费点迁移 + 目录变更场景 e2e |
| R-9 | 安装器上界守卫误伤未来版本 | 发布阻塞 | 上界单一来源（compat/CI）；bump 时显式更新 |
| R-10 | pi-ai/deepseek adapter 流式与请求序列化变化 | e2e mock 不兼容 | T1 先跑 mock 冒烟；必要时调整 mock，不改运行时代码 |
| R-11 | official 路由 `/models` 列表引入网络 | 测试不稳定 | mock baseURL 或定制 models；断言无外网请求 |
| R-12 | 内部 child preset 出现在 Web 选择器 | UX 噪音 | order/description 缓解；登记决策项，不改上游 |
| R-13 | 双形态漂移：0.2.0 旧形与 0.2.2-rc.2 新形由两套逻辑维护 | 两形行为分叉、旧形腐烂或新形只在 dev 验证 | 共享 roster 单一来源；显式 shape 参数贯穿；两形共用同一组组合树断言；T12b 删除旧形时做残留 grep |
| R-14 | Host global 工具绕过子 preset 的"缺席"（base 的 `tool-*`、bundle 的委派工具） | F1/looker allowlist 静默回退 | per-child `tools.restrict` 层 + Host global 组合树断言 + bundle-enabled 钉测（H-3） |
| R-15 | shape 探测点不可得或各入口自行探测 | 注册新形、物化/门验旧形的分叉 | 一次性探测 + 显式参数贯穿 + `runtimeShape` 兜底 + 两运行时错误形态负例（H-1） |
| R-16 | shared skills/references 仍教已删除 API | 模型照 skill 调 `run_in_background` 等失败 | T8 全量盘点 + **消费侧改写**（注册 + `read` + keyword 构造），不改 vendor/NOTICES（H-7/R2-M-5） |
| R-17 | 安装器上界与 T11 条件环 | T11 被自己的守卫阻断 | 警告/dev-only 覆盖与 `tested` 分离；上界更新归 T12a（M-1） |
| R-18 | `resolve`/diagnostic 在 Host row activation 内自等待 | 启动死锁或假绿 | 健康检查移到 Host 外 post-boot probe；doctor-lite 只做静态 id（R2-H-2） |
| R-19 | restriction 层重入/累积/安装器无 owner | 工具泄漏或规则叠加 | per-agent disposer + 重入 guard + `agent/disposed` 清理；1+1 具名边界（R2-H-3） |
| R-20 | shape 未贯穿 installer/team/stop/skills | 各入口形态分叉 | `omoRuntimeShape` 服务 + 精确版本安装器 + skills 文本变体（R2-H-4） |
| R-21 | skills 消费侧改写覆盖不全 | references/keyword 仍教旧 API | 注册侧 + `read` post-execute + keyword 消息构造三侧改写 + 全路径验收（R2-M-5/R3-H-2） |
| R-22 | rc.2 委派/Team API 再次变化 | `startActivation` 扁平化、name 输出、控制工具改名、精确 dispose、`drainChildren` 删除导致 Team/rollback/proofs 返工 | F-11/Q-17 先钉测；`TeamContinuableChannel` 适配集中在单层；T10/T12a 重跑真实委派 |
| R-23 | 原生 Agent Teams 与 D18 自建工具面冲突 | `team_task_*` 同名、Team 模式开关或 UI 状态串扰 | 默认禁用/隔离 base 原生模型工具面；boot 后工具目录断言；若重开 D18 另立决策 |
| R-24 | catalog v3 与双运行时夹具混用 | 0.2.0 读取 rc.2 Session 直接失败 | L1 双运行时 session store 隔离；v3 fixture/冷恢复断言；禁止共享生成目录 |

### 6.2 开放问题（T1 钉测清单，逐 Q 独立交付）

| Q | 问题 | 判定方式 | 阻断 |
|---|---|---|---|
| Q-1 | `agentPresets.register` 的注册顺序、activate 失败形态、disposer 语义；以及插件内可用的形态探测面（`ctx.get('subagents')` 是否可达、0.2.0/0.2.2-rc.2 的判别是否稳定） | 临时安装树真实注册 11 个 preset，读回 `broken`/`list`；两版运行时各打一次 shape marker | ⚠️ |
| Q-2 | `agentPreset` + `agentOptions` 同时给定时，子 agent 的 route 是否仍按 agentOptions 落盘（descriptor/request header） | 委派一次，查 child descriptor 与 request/header | ⚠️ |
| Q-3 | 一个最小 child preset（persona + tool-fs + bash）能否在 0.2.2-rc.2 独立挂载，而不依赖父 preset 的服务 | 真实 boot + 组合树 | ⚠️ |
| Q-4 | 新 children 的 `header.agentPreset` / `agent-preset/selected` / legacy descriptor 三源在冷恢复、fork、继承父 preset 三种情况下的可得性 | 三种 case 的会话日志 | ⚠️ |
| Q-5 | rc.2 扁平 `startActivation`（顶层 `prompt`/`parent`/`agentOptions`/可选 `name`）与 `delivery: parent/caller` 对通知/返回/唤醒的精确差异 | 双 delivery 真机委派 + 类型/运行双证 | ⚠️ |
| Q-6 | rc.2 精确 `activation.dispose()` 与 `drainDescendants` 的语义差；逐成员释放、整树清理、rollback 的顺序与幂等性 | team-create/delete/shutdown + stop-continuation 回滚场景 | ⚠️ |
| Q-7 | `task-resume-info` 与**同接收者**的 parent 委派工具 description 中的续聊指引是否重复；rc.2 输出为 `{kind:'activation',name}`，提示必须使用 `send_message(agent=...)`，旧 `withContinuableReturnGuidance` 已改为自动投递指引 | 对比 parent tool description 与 tool-result tip；同接收者正/负证据 | 否 |
| Q-8 | 安装器 declarative rows 的加载顺序能否保证 child 先于 concerto；越界版本门的最优形态 | 沙箱 fresh install | ⚠️ |
| Q-9 | `workingDirectory` 在 e2e 沙箱（base bundle / compression none）中的 ensure/set 行为 | 真实 boot + 目录变更 | ⚠️ |
| Q-10 | official 路由列表与 pi-ai 流式改动的 mock 兼容性 | 现有 mock 冒烟 | 否 |
| Q-11 | 内部 child preset 的 Web 选择器暴露是否可接受；有无 order/description 之外的本地缓解 | 真实 Web 列表 | 否 |
| Q-12 | 脚本/proofs 中是否还有 `subagents.start` / `startContinuable` / `run_in_background` 残留 | 全仓 grep + 运行 | ⚠️ |
| Q-13 | Host global 工具层与 per-child `tools.restrict` 的可行时点（`agent/created`/`tools/change`）、unknown-name 处理、bundle 后加工具的重算、per-agent disposer/重入/`agent/disposed` 清理、失败策略；工具清单含 `send_message`/`list_agents`/`wait_agent`/条件性 `team_task_*` | 0.2.2-rc.2 真机 child + 组合树 + bundle-enabled 钉测 | ⚠️ 硬阻断 |
| Q-14 | active skills/references 的全量清单与消费侧改写路径（SKILL.md 注册 + `read` post-execute + keyword 消息构造） | 全量 grep + 模型可见路径盘点 | 否 |
| Q-15 | `omoRuntimeShape` 服务契约、安装器精确版本判别、team/stop/skills 消费点，以及 Host 外 post-boot `resolve` 的可行时点 | 真实 boot + 跨插件注入/消费 + post-boot probe 计时证据 | ⚠️ |
| Q-16 | 0.2.2-rc.2 基础 delta 是否落在本阶段的 plugin/preset 面上：`fs-observation-policy` 默认关、`tool-fs.apply_patch` 默认 `applyPatch:true`、loader EntryTree/Include journal、`LlmRequestPurposeMap`、pi-ai `maxRequestImages`、projection frame 多键 changes | 0.2.2-rc.2 真实 boot 探针 + `dsh --dump-config` 逐行断言 + F-10 官方指南对照 | ⚠️ 硬阻断 |
| Q-17 | rc.2 委派/Team 增量：扁平 `startActivation`、activation `name`、`send_message(agent=...)`/`interrupt_agent(agent=...)`、`list_agents`/`wait_agent`、`drainChildren` 删除后的精确 dispose/`drainDescendants`、base 原生 `agent-team`/`tool-agent-team` 与 D18 共存、`subagent/catalog` v3、自动投递指引/runtime-context reminder | 0.2.2-rc.2 真实 boot + 真实委派/Team e2e + boot 后工具目录 + 双运行时隔离夹具 | ⚠️ 硬阻断 |

### 6.3 拟议决策（执行期落 `docs/decisions.md`，不在本计划内预登记为已决）

| 候选 | 内容 | 何时裁 |
|---|---|---|
| D22（拟） | 新形子组成 = 每席一个 child preset，由 roster 单一来源生成；不再有 per-child toolFilter/persona（旧形保留到 T12b） | WP-2 开工前 |
| D23（拟） | 身份面 = 先判 child → effective `agentPreset` 投影 → 已知 child preset id；descriptor.persona 仅历史回退 | WP-3 开工前 |
| D24（拟） | Team delivery 选型（parent/caller）与"原生完成通知 vs 团队 relay"去重规则 | WP-5 开工前，Q-5 之后 |
| D25（拟） | 安装器已测试上界策略（警告/dev 覆盖 vs 拒绝）与 0.2.2-rc.2 支持窗口 | WP-6 开工前，Q-8 之后 |
| D26（拟） | per-child restriction layer：用仍公开的 `ctx.tools.restrict` 恢复插件线 F1/looker allowlist；Q-13 不可行即停止并重裁，不用具名边界替代插件线退出标准；1+1 线另行登记 Host global 具名边界 | WP-2 开工前，Q-13 之后 |
| D27（拟） | shared skills 的适配方式：**消费侧文本改写**（注册侧 + `read` post-execute + keyword 消息构造），不改 vendor/NOTICES | WP-4 开工前，Q-14 之后 |
| D28（拟） | `omoRuntimeShape` 服务 + 安装器精确版本判别，作为 installer/team/stop/skills 的唯一 shape 契约 | WP-2 开工前，Q-15 之后 |
| D29（拟） | D18 自建 Team 与 base 原生 `agent-team`/`tool-agent-team` 的共存方式：默认禁用/隔离原生模型工具面；若切原生 Team 则重开 D18 | WP-5 开工前，Q-17 之后 |

---

## 7. 工作包与估算

| WP | 任务 | 估算 |
|---|---|---|
| WP-0 | 基线/守卫：compat `untested` 行（0.2.2-rc.2 主行 + 0.2.1-rc.5/0.2.2-rc.1/0.2.2-alpha.3 辅助行）、安装器上界/dev 覆盖、worktree/临时安装、T1 钉测（含 Q-13/Q-14/Q-15/**Q-16/Q-17**） | 1.5–2 d |
| WP-1 | `{{cwd}}` 新形删除 + workingDirectory 码 + T2b 运行时首轮证据 | 1–2 d |
| WP-2 | 子组成模型：roster builder、10 child preset、委派行、restriction 层、显式 shape、post-boot 引用验证、静态门/doctor-lite/probe | 5–7 d |
| WP-3 | 身份面迁移：3 个消费者 + 按消费者拆分的金丝雀 | 1–2 d |
| WP-4 | 委派语义：e2e 夹具、activation name 契约、hook 处置、persona/skills 消费侧改写、proofs | 5–7 d |
| WP-5 | Team 通道：双通道适配、精确 activation dispose/`drainDescendants`、stop-continuation 级联、席位 preset、delivery、原生 Agent Teams 隔离、team e2e/L2 | 3.5–4.5 d |
| WP-6 | 安装器 1+1/双形、fresh-install 驱动、双运行时全链、compat `tested`、pin 翻转、T12a/T12b、最终 HEAD 证据 | 3.5–5 d |
| **合计** | | **约 21.5–31 人日**（不含评审轮次；含 T1 阻断项、两轮评审修复增量与 0.2.2-rc.2 增量钉测 Q-16/Q-17） |

> 估算口径：与 Phase 4.5/6 一致，按"实现 + 证据 + 门"计，不含外部评审等待。若 Q-1/Q-3 出现"child preset 无法独立挂载"的结构性意外，WP-2 上限上浮 1–2 d，并在 §6.1 追加风险。0.2.2-rc.2 的基础增量（Q-16，F-9/F-10）按 T0/T1 内吸收；rc.2 的委派/Team 面（Q-17，F-11）上浮 WP-4/WP-5 约 2–3 人日，已在合计中体现。

## 8. 交付物清单

| 类别 | 交付物 |
|---|---|
| 研究 | `docs/dsh-0.2.2-rc.2-review_zh-CN.md`（面权威历史证据 + 2026-11-02 rc.1 R-redirect 历史 + 2026-11-12 rc.2 R2-redirect 摘要/F-11 引用） |
| 计划 | 本文 + [任务清单](./phase6.5-tasks.md) |
| 代码 | `roster.ts` child preset builder + restriction 元数据；`concerto-preset.ts` 注册编排 + `omoRuntimeShape` 服务；10 个子 preset 的组成；per-child restriction layer（disposer/重入/清理）；3 个身份消费者迁移；`team-create`/`team-delete`/`roster-seats` + `stop-continuation-guard` 迁移；skills 消费侧改写器（注册 + read post-execute + keyword 消息构造）；文案/模板（atlas、sisyphus/delegation-roster、remove-ai-slops） |
| 安装器 | `scripts/install-concerto.sh`（1+1 的 explore child preset + concerto；上界守卫）；`patches/omo-dsh/omo-agents-current/preset/agent.cordis.yml` 同步 |
| 门 | `doctor-lite.mjs`/`doctor-lite-core.ts`、`verify-concerto-static.mjs`、`tests/e2e/drive.mjs`、`prove-route-logging.mjs`、`prove-explore-maxdepth.mjs`、`prove-guardrail-deny-path.mjs`、`run-proofs.sh`、`stop-continuation-guard.ts`、post-boot probe、roster 单测 |
| 台账 | `.omo/compat.yaml`（0.2.2-rc.2 行为 `tested`；0.2.1-rc.5、0.2.2-rc.1 与 0.2.2-alpha.3 保留为 `untested` 辅助行）；`docs/compat-matrix*.md` 渲染；`README*` 状态；`CHANGELOG.md`；`docs/decisions.md`（D22–D29 若裁） |
| 证据 | 同一 HEAD 的 0.2.0+0.2.2-rc.2 双 8 门 CI run（独立 `DSH_HOME`/profile/session store 隔离）；L2 真机文件（0.2.2-rc.2）；0.2.2-rc.2 金丝雀日志；Q-16/Q-17 delta 探针证据；catalog v3 隔离证据；真实 `install-concerto.sh` fresh-install 日志；最终 HEAD L1+L2 |

## 9. 与前后阶段的关系

- **前**：Phase 2/3/4/5/6 的语义与 D18–D21 结论**全部保留**；本阶段只改承载方式，不改结论。Phase 6 结项于 2026-10-26（dsh 0.2.0-rc.2），本阶段是其后的运行时适配。0.2.1-rc.5 的破坏事实已经过完整静态+运行时复核并作为面权威历史证据保留；0.2.2-rc.2 的基础六条增量（F-10）与 rc.2 委派/Team 增量（F-11）在计划期内并入。
- **后**：本阶段**闸住 Phase 7**——Phase 7 的发布节奏要求矩阵行 `tested`；0.2.2-rc.2 是当前 `next`（rc.1 仍是 `latest`）且是 Phase 6.5 的明确目标；6.5 不结项，v0.2 线不能诚实地发布到最新 dsh。
- **不重开**：D18（Team 自建）、D19（编辑面 E-A）、D20（LSP L-B）、D21（ast-grep G-A）在本阶段均不重新裁定；若 Q-3/Q-5/Q-16/Q-17 证明其中某条前提被 0.2.2-rc.2 推翻，才按决策流程登记新证据并重裁。D18 的原生 Team 共存方式作为 D29 候选，不等于改选原生 Team。
- **与 Phase 4.5 的区别**：4.5 修的是 0.2.0 的"preset 发现 + jobs + 日志 v4"；6.5 修的是 0.2.2-rc.2 的"subagent 激活 + 子组成 + 身份 + workingDirectory + name/Team/原生 Agent Teams/catalog v3 + 0.2.2 增量工具面"。两者共用"先修静默面、再修功能、pin 最后"的顺序纪律。
