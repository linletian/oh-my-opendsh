# oh-my-opendsh 使用说明与 FAQ

> English primary: [User Guide & FAQ](./user-guide.md)。本文是中文对偶稿，面向完整的 **oh-my-opendsh** 产品，而不是历史 1+1 preset。
>
> **证据口径：**本批完成实现核对与文档编写，没有在本轮执行这些命令。下文的“场景”是既有自动化回归参照，不等于本指南已在最终发布候选上实测。快速开始逐条标注依据；FAQ 逐条给出“现象 → 可能原因 → 处理步骤 → 如何确认已恢复”。所有尚需最终候选/真实环境验证的项目集中在[待实测清单](#待实测清单交批3t15)，不得提前读作 PASS。

## 1. 快速开始

### 1.1 支持边界与前置条件

| 项目 | 当前要求 |
|---|---|
| 平台 | **Linux x86_64 首选**，已有完整安装基线；macOS 保留支持目标，但最终对应验收仍是发布硬前置；Windows/WSL 不支持（D9、D33） |
| DSH | **精确 `0.2.2-rc.2`**；其他 rc、stable、`latest` 或旧 0.1.x 都不是受支持安装目标 |
| Node | `>=24.0.0`；既有预检基线为 24.19.0 |
| pnpm | `>=9.0.0`；既有预检基线为 11.9.0，只执行 `pnpm --version` 探针 |
| 辅助依赖 | curl `>=7.66.0`、python3 `>=3.9.0`、PyYAML `>=6.0.0`，以及 `mktemp`、`sed`、`cut` 等 POSIX 工具 |
| 凭据 | 按实际 provider 配置；典型 DeepSeek 部署需要 `DEEPSEEK_API_KEY`，检查时不要打印其值 |

完整工件已经携带生产 `node_modules`、vendor 链接和插件运行文件。安装器**不会也不应**运行 npm/pnpm install/update，不会联网补依赖，也不会隐式执行 `pip install`（D35）。语言服务器和 ast-grep 是按需能力，见[配置](#2-配置)。

**依据：实现=`scripts/install-concerto.sh` 写盘前预检、D33/D35；场景=`installer-artifact-face`；待实测=`LIVE-QS-01`（最终候选的干净环境逐项复核）。**

### 1.2 安装精确 DSH 并检查依赖

```bash
npm install --global @deepseek-ai/dsh@0.2.2-rc.2 \
  --before=2026-11-12T17:10:58.765Z
dsh --version
node --version
pnpm --version
curl --version
python3 -c 'import sys, yaml; print(sys.version.split()[0], yaml.__version__)'
```

`--before` 是与当前 pin 一起验证过的 cutoff，不是可随意复用到将来版本的常量。输出应分别是精确 DSH 版本及满足上表下限的依赖版本。

只安装 DSH 并设置 `DEEPSEEK_API_KEY` **不足以**支撑默认路由。首次启动前，还必须在 `$DSH_HOME/settings.yaml`（通常为 `$HOME/.dsh/settings.yaml`）的 `llm-pi-ai` 段注册第二路由 provider `deepseek`；默认的 `explore`、`librarian`、`sisyphus-junior` 都需要它：

```yaml
llm-pi-ai:
  providers:
    deepseek:
      apiKeyEnv: DEEPSEEK_API_KEY
```

凭据本身留在环境变量中，绝不打印其值。启动与恢复检查见 §1.5、§2.2 和 Q4。

**依据：实现=安装器精确 pin 与依赖真值表、[安装指南](./install-concerto_zh-CN.md)；场景=`installer-artifact-face`；待实测=`LIVE-QS-01`。**

### 1.3 下载同一不可变候选的三件资产

在源码 checkout 之外建立一个下载目录。把占位符替换为发布页的真实值，**不要重命名工件来迎合示例**：

```bash
VERSION='<X.Y.Z>'
CANDIDATE='<candidate-short-sha>'
ARTIFACT="oh-my-opendsh-${VERSION}-${CANDIDATE}.tar.gz"
SHA256_ASSET='<release 页上 companion SHA-256 资产的真实文件名>'
RELEASE_BASE="https://github.com/linletian/oh-my-opendsh/releases/download/v${VERSION}"

curl -fLO "$RELEASE_BASE/$ARTIFACT"
curl -fLO "$RELEASE_BASE/$ARTIFACT.manifest.json"
curl -fLO "$RELEASE_BASE/$SHA256_ASSET"
curl -fsSL "https://raw.githubusercontent.com/linletian/oh-my-opendsh/v${VERSION}/scripts/install-concerto.sh" \
  -o install-concerto.sh
```

raw 不可变 `vX.Y.Z` tag 只提供安装器；产品载荷来自同版本 GitHub Release。移动 `vX.Y` 和 Pages `/install` 只有在不可变候选实装通过后才有效；本文不宣称某个 Phase 7 Release 已经发布（D34）。

**依据：实现=构建器命名与 D34；场景=artifact closure/`installer-artifact-face`；待实测=`LIVE-QS-01`（真实 Release 下载和 companion 文件名）。**

### 1.4 先验 SHA-256，再安装

Linux 可用下列自动比较； companion 若是常见的“hash + 文件名”或“仅 hash”文本，第一行都应是 64 位 hash：

```bash
read -r EXPECTED_SHA256 _ < "$SHA256_ASSET"
printf '%s  %s\n' "$EXPECTED_SHA256" "$ARTIFACT" | sha256sum -c -
```

macOS 可运行 `shasum -a 256 "$ARTIFACT"`，并将输出与 companion **逐字符比较**。随后核对 tarball 与 manifest 同目录，使用绝对路径调用：

```bash
export DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
export OMO_INSTALL_ROOT="${OMO_INSTALL_ROOT:-$HOME/.omo/opendsh}"
export OMO_INSTALL_ARTIFACT="$PWD/$ARTIFACT"
export OMO_INSTALL_MANIFEST="$PWD/$ARTIFACT.manifest.json"
bash "$PWD/install-concerto.sh"
```

安装器还会把实际 tarball SHA-256 与 manifest 的 `artifactSha256` 比较，并逐文件验证闭包。它先解包到 staging，再落位到：

```text
$OMO_INSTALL_ROOT/releases/<version>-<candidate-short-sha>/
$OMO_INSTALL_ROOT/releases/current
```

安装根必须是 `$DSH_HOME`、源码 checkout 和当前工作目录之外的专用绝对目录。`OMO_INSTALL_ARTIFACT` 只接受构建好的 `.tar.gz`，不能接受目录或 checkout。成功输出会列出 product root、current pointer、profile rows、启动、路由、健康检查及卸载/回滚指引。

**依据：实现=T7 staging/manifest/逐文件校验与原子 pointer、D34/D35；场景=`installer-artifact-face`；待实测=`LIVE-QS-01`。**

### 1.5 启动并选择 `concerto`

```bash
dsh --profile web
```

启动前先确认 §1.2 的第二路由行 `llm-pi-ai.providers.deepseek` 已在 `$DSH_HOME/settings.yaml` 中；如有编辑，保存后重启。只设 `DEEPSEEK_API_KEY` 而缺少该行，boot 仍会报告 `route provider not registered: deepseek (agents: explore, librarian, sisyphus-junior)`，这三席的默认路由在 provider 注册前不可用。

打开启动器给出的**完整认证 Web URL**，新建会话并选择 **`concerto`**。选择器中可能还出现十个内部 `OMO <Seat>` preset；这是过渡接受的呈现，不是另外十套产品（D32）。不要直接修改 `OMO-INSTALLER:MANAGED` 段。

**依据：实现=T7 成功输出与动态组成；场景=T7 真宿主 boot/dump；待实测=`LIVE-QS-02`（真实选择器文案、排序和可用性）。**

### 1.6 问第一个可验证的问题

```text
请只读检查当前项目：委派 explore 找到 README，概括项目用途，
返回你实际读取的文件路径和关键依据；不要修改任何文件。
```

让模型做委派，而不是只凭主会话回答。检查是否出现 explore 子会话、是否有真实 `read` 结果、返回路径是否存在，以及父/子 provider/model 是否符合名册。不要把一段看似合理的文字当作工具已运行的证据。

**依据：实现=explore 只读委派面；场景=`concerto-delegation-demo`、`explore-write-denied`；待实测=`LIVE-QS-02`、`LIVE-DELEGATION-01`。**

### 1.7 运行 doctor-lite 和启动日志健康检查

`releases/current` 是内容为发布目录名的文本指针，必须先解析再拼接路径。doctor 入口按语境区分：安装工件使用 `acceptance/doctor-lite.mjs`，源码 checkout 使用 `scripts/doctor-lite.mjs`。批4实测候选中两个入口的 SHA-256 相同。两面都接受 `--cordis <path>` 与 `--json`，并可用 `-h`/`--help` 查看用法。doctor-lite **没有 `--profile` 选项**；要指定 profile，应把该 profile 的 `cordis.patch.yml` 经 `--cordis` 传入：

```bash
CUR=$(cat "$OMO_INSTALL_ROOT/releases/current")
node "$OMO_INSTALL_ROOT/releases/$CUR/acceptance/doctor-lite.mjs" \
  --cordis "$DSH_HOME/profiles/web/cordis.patch.yml"
node "$OMO_INSTALL_ROOT/releases/$CUR/acceptance/doctor-lite.mjs" \
  --cordis "$DSH_HOME/profiles/web/cordis.patch.yml" --json
# 源码 checkout 的对等用法：
node scripts/doctor-lite.mjs \
  --cordis "$DSH_HOME/profiles/web/cordis.patch.yml"
```

六项检查是 `dsh-version`、`cordis`、`cordis-plugins`、`llm-adapters`、`subagent-config`、`lsp-runtime`。安装工件闭包刻意不含源码 `patches/` 树，因此其中 `subagent-config` 以 `validator imports impossible` SKIP 是预期行为，不是产品能力缺失；需要执行该源码树校验时使用源码 checkout 入口。

同时在 boot 日志中确认：

- `[omo-agents]`、`[omo-hooks]`、`[omo-commands]`、`[omo-team]` 均有 loaded 行；
- `[lsp-mcp] stdio server starting` 在场；
- 11 个 preset 均无 `broken`，14 hooks、6 个命令面、19 skills 已注册；其中 `/ulw-plan` 是 skill gesture，故只有另外五个注册为内建命令；
- LSP 三层要分开看：插件行在场、产品入口/四条链接可解析、语言服务器在 PATH。第三层缺失是逐语言 WARN/请求级 `missing_dependency`，不能伪称服务器已安装。

当前 pin 下四条 `dsh.bundle` 的 “plain dependency, not a profile layer” 是已登记输出，不要为了消音添加 bundle 元数据。

**依据：实现=`doctor-lite.mjs` 六检查和 T7/T8 输出；场景=`lsp-definition-double-roundtrip`、`lsp-missing-server-named-failure`、T7/T8 boot 矩阵；待实测=`LIVE-QS-02`。**

### 1.8 “已经完整运行”的判定标准

只有以下事实同时成立才算完整运行：精确 DSH 与工件 hash 匹配；`releases/current` 指向已验证版本；四插件和 LSP 启动；11 preset 无 broken；14 hooks/六命令面/19 skills 在场；首个 explore 委派有真实工具回包；所需 provider 已注册且模型可调用。仅有 Web 页面、单一 `concerto` 名称、doctor 无 FAIL 或一条模型回答，都不足以单独证明完整产品。

**依据：实现=T7/T8/T9 验收拓扑；场景=`roster-parade`、`host-global-restriction`；待实测=`LIVE-QS-02`、`LIVE-DELEGATION-01`。**

## 2. 配置

### 2.1 HOME、DSH_HOME、profile 与安装根

| 路径/变量 | 用途与边界 |
|---|---|
| `HOME` | 用户级默认路径和 Team 持久化的基础；启动与安装必须指向同一预期 HOME |
| `DSH_HOME` | 默认 `$HOME/.dsh`；DSH 拥有 sessions、credentials、profiles |
| `DSH_HOME/profiles/web/cordis.patch.yml` | web profile 组成；产品只维护具名 MANAGED SECTION，保留用户行 |
| `DSH_HOME/profiles/web/package.json` | 四个 `link:` 产品模块及用户既有依赖 |
| `DSH_HOME/.credentials.yaml` | 凭据引用对应的秘密值；不要提交、打印或附进公开 issue |
| `OMO_INSTALL_ROOT` | 默认 `$HOME/.omo/opendsh`，必须在 DSH_HOME 和 checkout 外 |
| `releases/<ver>-<sha>` | 不可变候选目录；不要在目录内升级依赖 |
| `releases/current` | 原子选择当前候选的 pointer |
| `$HOME/.omo/teams` | Team 状态、任务板与扩展 sidecar；排障时先复制再脱敏 |

改 `HOME`、profile 或安装根会改变实际读写面。安装、启动、doctor 和恢复必须使用同一组路径，否则会把“检查了另一套 profile”误当健康。

### 2.2 11 席默认路由与 22 个 env 覆盖变量

| 席位 | 类型 | 默认 provider / model | env 覆盖对 |
|---|---|---|---|
| `sisyphus` | conductor | `deepseek-official` / `deepseek-v4-pro` | `OMO_SISYPHUS_PROVIDER` / `OMO_SISYPHUS_MODEL` |
| `explore` | read-only | `deepseek` / `deepseek-flash` | `OMO_EXPLORE_PROVIDER` / `OMO_EXPLORE_MODEL` |
| `hephaestus` | worker | `deepseek-official` / `deepseek-v4-pro` | `OMO_HEPHAESTUS_PROVIDER` / `OMO_HEPHAESTUS_MODEL` |
| `oracle` | read-only | `deepseek-official` / `deepseek-v4-pro` | `OMO_ORACLE_PROVIDER` / `OMO_ORACLE_MODEL` |
| `librarian` | read-only | `deepseek` / `deepseek-flash` | `OMO_LIBRARIAN_PROVIDER` / `OMO_LIBRARIAN_MODEL` |
| `plan-consultant` | read-only | `deepseek-official` / `deepseek-v4-pro` | `OMO_PLAN_CONSULTANT_PROVIDER` / `OMO_PLAN_CONSULTANT_MODEL` |
| `plan-reviewer` | read-only | `deepseek-official` / `deepseek-v4-pro` | `OMO_PLAN_REVIEWER_PROVIDER` / `OMO_PLAN_REVIEWER_MODEL` |
| `atlas` | orchestrator | `deepseek-official` / `deepseek-v4-pro` | `OMO_ATLAS_PROVIDER` / `OMO_ATLAS_MODEL` |
| `multimodal-looker` | allowlist: `read`, `read_image` | `deepseek-official` / `deepseek-flash` | `OMO_MULTIMODAL_LOOKER_PROVIDER` / `OMO_MULTIMODAL_LOOKER_MODEL` |
| `sisyphus-junior` | worker | `deepseek` / `deepseek-flash` | `OMO_SISYPHUS_JUNIOR_PROVIDER` / `OMO_SISYPHUS_JUNIOR_MODEL` |
| `prometheus` | read-only | `deepseek-official` / `deepseek-v4-pro` | `OMO_PROMETHEUS_PROVIDER` / `OMO_PROMETHEUS_MODEL` |

覆盖是在**启动 DSH 的环境**中设置，然后重启，例如：

```bash
export OMO_SISYPHUS_PROVIDER=deepseek-official
export OMO_SISYPHUS_MODEL=deepseek-v4-pro
export OMO_EXPLORE_PROVIDER=deepseek
export OMO_EXPLORE_MODEL=deepseek-flash
```

每个值去除空白后必须非空，provider 必须注册，model 必须在该 provider 的可用目录中。**AC-5 比较的是完整的 provider+model 对：sisyphus 与 explore 必须不同。**`multimodal-looker` 必须保留图像输入能力，不能改成 text-only 模型。十席的 `maxDepth=2`，所以 conductor→atlas→worker 可到两层，depth 3 会被拒绝。

没有跨席位、跨 provider 的自动 fallback。D28 采用宿主默认的有界同路由 retry；切换路由是人工修改上表 env 并重启的显式动作，仍受 AC-5 和视觉能力约束。

**生产边界（D26）：**普通 child-preset/resolver 使用上述 env；`team_create` 成员 spawn 默认使用静态席位表，只有测试专用 `OMO_TEST_SEAT_ROUTE_OVERRIDE=1` 同时存在时才消费这些覆盖。不要在生产环境打开该测试门。

### 2.3 Web 搜索/抓取凭据与 endpoint

`web-deepseek-api` 的字段引用**环境变量名**，不是把密钥写进 YAML。备份 profile 后，在 MANAGED SECTION 之外合并已有的 `web-deepseek-api` 行，不要重复挂载：

```yaml
- id: web-deepseek-api
  config:
    searchBaseURL: https://api.deepseek.com/v1/tools
    searchApiKeyEnv: DEEPSEEK_API_KEY
```

`searchBaseURL` 包含路径前缀，实际 Search 请求追加 `/search`。只设置其中一个字段时，另一个按 DSH 原生默认值回退；若需要独立 Fetch endpoint/key，使用同一行的 `fetchBaseURL` / `fetchApiKeyEnv`。自定义 endpoint 必须与自己的凭据和后端能力匹配。重启后分别做一次真实搜索与公开 URL 抓取，并检查请求确实到达预期服务。

### 2.4 LSP 语言服务器

产品携带 LSP MCP bridge，**不携带所有语言服务器**。按项目语言安装所需服务器，例如 TypeScript：

```bash
npm install -g typescript-language-server typescript
command -v typescript-language-server
```

这是用户显式安装系统工具，不是安装器在工件内补依赖。可让模型加载 `lsp-setup` skill 选择语言服务器；技能中的上游 Bun 辅助脚本不是本产品 Node 24 快速开始的必需步骤。重启后用目标源文件请求 diagnostics/definition，并核对真实应答；doctor 的 L3 WARN 会逐个点名缺失服务器及安装提示。

### 2.5 ast-grep 路径与 provision

resolver 顺序为：

1. `OMO_AST_GREP_SG_PATH` 指向的可用二进制；
2. provision 的 runtimeDir；
3. PATH 上的 `ast-grep`，再试 `sg`；裸 `sg` 只有 `--version` 输出含 `ast-grep` 才被接受。

可预置 pinned **ast-grep 0.43.0** 并在启动前设置：

```bash
export OMO_AST_GREP_SG_PATH=/absolute/path/to/sg
"$OMO_AST_GREP_SG_PATH" --version
```

自动 provision 由 ast-grep skill/使用路径按需触发，不在 boot 期全局安装。它按平台选择 0.43.0 资产、校验 SHA-256、原子安装；失败会给出具名指引和 targetDir，不打断整个 session。hash 不符、网络失败或 `.partial` 残留都不能被当作成功，也不要用测试 fixture `fake-sg` 充当生产二进制。

### 2.6 遥测：宿主实测默认与显式 opt-in（D31）

本产品不新增遥测 SDK 或上报调用，安装器也没有增加受管默认禁用或 URL 预检。宿主出厂为原生 OTel `FEEDBACK_ONLY`：只有显式反馈动作授权捕获，不是普通聊天持续上传。批B在 default 与用户 URL 两姿态下均实测普通活动零外联（`.omo/evidence/p7t2/otel/`）。

默认 exporter 是生产 collector **`https://dsh-otel-collector.deepseeksvc.com/v1/logs`**。如果未自设 `DSH_TELEMETRY_OTLP_URL` 而主动提交反馈，此前历史前缀与上下文可能发到该生产地址。`FEEDBACK_ONLY` 是按需反馈门槛，不是数据绝不出机的保证。

为取得最安全的默认，应显式选择以下**任一**原生硬关闭；安装器并未替你设置：

```bash
# 方式 1：DISABLED 不构造传输。
export DSH_TELEMETRY_MODE=DISABLED

# 方式 2：任意非空值（含 0/false）都会禁用该行。
export DSH_TELEMETRY_DISABLED=1
```

主动 opt-in 到自己的 collector 时，同时设置自己的 OTLP logs endpoint 与 feedback-only 模式：

```bash
export DSH_TELEMETRY_OTLP_URL='https://collector.example.com/v1/logs'
export DSH_TELEMETRY_MODE=FEEDBACK_ONLY
dsh --profile web
```

反馈会授权相应历史前缀；定时 flush 与有界 shutdown drain 可能继续发送已授权批次，shutdown 截止仍可能留下未发项。用户主动 `web_fetch` 是另一类网络行为。默认/用户 URL 实际去向、前缀正文与脱敏、flush/shutdown 续传及两种硬关闭后的零上传仍列 `LIVE-TELEMETRY-01`，本节不把这些待测项写成结果。

### 2.7 bundle 与平台边界

当前只放行内置模板对 `@deepseek-ai/dsh-base` + `@deepseek-ai/dsh-web-app`。带其他 bundle 组合的 profile 会在写盘前具名拒绝，不会静默删掉 bundle 或退化为半套产品（D34 的安装边界、D35 的随包闭包）。Codex/Claude Code 等额外委派 bundle 不属于当前支持拓扑。

Linux x86_64 有既有基线；macOS 必须完成自己的最终验收，Linux 结果不能代替；Windows/WSL 排除。随包纯 JS 依赖闭包不等于未来原生/平台依赖已获支持。

### 2.8 测试专用 env：不要用于生产

| 变量 | 仅用于 |
|---|---|
| `L2_SEAT_ROUTE_OVERRIDE` | L2 真模型测试的受控九席路由；保护席仍不可改 |
| `OMO_TEST_SEAT_ROUTE_OVERRIDE=1` | 与前者及席位 env 联动的 team_create 测试门（D26） |
| `OMO_TEST_MOCKROLE=1`、`OMO_TEST_MOCKROLE_MAP` | mock-LLM 泳道标记注入（D27） |
| `OMO_ALLOW_UNTESTED_DSH=1` | 开发实验臂；不会扩大支持声明，也绝不能越过已测试上界 |
| `OMO_T7_FAIL_AT`、`OMO_T7_FAIL_ROLLBACK` | 安装器故障注入与回滚测试 |

这些变量不是生产推荐配置。尤其不要用 mock role、故障注入或 untested-DSH override 来“修好”真实安装。

### 2.9 备份、升级、卸载与回滚

**备份：**停止 DSH 后，同时保存两个 profile 文件、安装器输出的 `.bak.<14位时间戳>`/`.bak.first` 路径、当前 pointer 和工件/manifest/hash。备份可能含敏感配置，应限制权限，不要上传原始 credentials。

**升级：**下载并验证新精确工件，用相同 `DSH_HOME`、profile、`OMO_INSTALL_ROOT` 重跑安装器。重复安装会重验已有 release，并幂等更新受管段。不要在既有 release 内运行包管理器；依赖变化必须生成新候选。

**卸载：**先停止 DSH 并另存当前用户配置。按安装器成功输出中的 undo 路径，恢复与目标安装代次匹配的两个 profile 备份，或只移除产品 MANAGED SECTION、四个 link 面和指向安装根的产品链接；不要删除整个 patch 文件。再移除对应 `releases/current` 与版本目录。若备份之后还有用户编辑，直接覆盖会丢失这些编辑，必须先比较并手工合并。

**回滚：**本地已升级安装使用精确 LKG 工件/manifest 重跑，或恢复已验证备份；随后检查 pointer、四链接/exports、profile、自有行和真实 boot。`rc=1` 的干净逆序回滚与 `rc=2` 的**不完整**回滚不同：后者刻意保留 release/现场，必须按输出逐个恢复具名路径，不能宣称已逐字恢复。

**依据：实现=T7 备份/幂等/逆序恢复及 [发布流程](./release-process_zh-CN.md)；场景=`installer-artifact-face` 故障矩阵；待实测=`LIVE-OPS-01`（本指南逐字卸载、LKG 与后续用户编辑合并演练）。**

## 3. 日常使用

### 3.1 委派：让模型做事，也检查子会话证据

| 目的 | 可直接发给模型的请求 | 如何验证结果 |
|---|---|---|
| 快速只读检索 | “委派 explore 只读定位鉴权配置入口，返回文件、符号和依据，不要编辑。” | 子会话 route 是 explore；有真实 read/grep/glob；目标文件未变 |
| 编排实施 | “委派 atlas 执行这份已确认计划；让它在需要时委派 worker，并在每个阶段读回修改。” | atlas 下可有第二层 worker；无 depth 3；最终 diff 与读回一致 |
| 图片检查 | “委派 multimodal-looker 读取这张图片，描述可见文字和布局，不要修改文件。” | 真实 `read_image` 调用和图像附件回包；looker 只有 `read`/`read_image` |
| 深入实现 | “委派 hephaestus 完成这个明确代码切片并运行相关测试。” | worker 有编辑能力；检查测试输出和最终文件，而非只看总结 |
| 规划/评审 | “分别委派 plan-consultant 与 plan-reviewer 找缺口和反例，只读。” | 两个只读子会话；写工具缺席；结论能定位到计划内容 |

场景参照：`roster-parade`、`atlas-nested-delegation`、`plan-reviewer-write-denied`、`host-global-restriction`。真实十席调用、atlas 嵌套和 looker 读图归 `LIVE-DELEGATION-01`。

### 3.2 六命令及参数示例

| 命令 | 示例 | 让模型做什么 | 如何验证结果 / 场景 |
|---|---|---|---|
| `/ulw-execute` | `/ulw-execute checkout-redesign --worktree /absolute/existing-worktree` | 从计划启动 Atlas 工作会话；另支持 `--make-pr`、`--ship`，后者分别隐含 worktree/PR 语义 | 指令先 queued，下一轮委派 atlas 并激活 marker；检查实际工作树/测试。场景 `ulw-execute-command-activates-atlas` |
| `/ulw-plan` | `/ulw-plan 为现有 CLI 增加离线导出，先澄清约束` | 通过原生 skill gesture 加载规划流程 | 应出现 `<skill_content>`；**不应**期待内建 `command/run`，因为同名内建命令被刻意禁止。场景 `ulw-plan-loads-prometheus-skill` |
| `/hyperplan` | `/hyperplan 设计可回滚的多租户迁移方案` | 有 team 工具时跑完整对抗环；缺席时明确降级为 roster 委派 | 检查当次 FULL/DEGRADED 文案、各评审结论与最终综合。场景 `hyperplan-team-mode-full-ring` |
| `/stop-continuation` | `/stop-continuation` | 停止 todo 续行、暂停 active goal，并联消可停止的后台 jobs/Team 活动 | 看逐类结果和失败 job id；新显式用户提示仍可运行，不等于删除 goal。场景 `stop-continuation-halts-todo`、`stop-continuation-team` |
| `/handoff` | `/handoff 在新会话继续完成剩余迁移与验证` | 下一轮生成可交接的上下文摘要 | 摘要含已完成、剩余、风险、验证和路径；DSH 无可移植 `session_read` 工具，不能虚构该调用。场景 `handoff-summary-driven` |
| `/remove-ai-slops` | `/remove-ai-slops` | 清理 AI 代码异味并批判性自评审；team 面在场时附加团队流程 | 检查实际 diff、测试与自评审；不能只输出通用建议。场景 `remove-ai-slops-driven` |

`--make-pr`/`--ship` 是给模型的交付指令，不是“PR/merge 必然成功”的工具保证；外部推送、评审和合并仍受权限与用户明确授权约束。六命令的真实逐条执行归 `LIVE-COMMANDS-01`。

### 3.3 技能加载

工件注册 19 个 vendored skills：`ast-grep`、`coding-agent-sessions`、`data-scientist`、`debugging`、`frontend`、`git-master`、`hyperplan`、`init-deep`、`lsp-setup`、`programming`、`refactor`、`remove-ai-slops`、`review-work`、`ultimate-browsing`、`ultrawork`、`ulw-execute`、`ulw-plan`、`ulw-research`、`visual-qa`。

例如输入 `/debugging` 或要求“加载 `git-master` skill 后再检查这个变更”。确认 `<skill_content>` 或 `skill` 工具成功返回，再检查后续行为是否遵循技能；技能名不存在应响亮报错。场景：`skills-catalog-visible` 及相应 skill 场景。skill 是指令资产，不会仅凭加载就证明任务完成。

### 3.4 Team：组队、任务、消息、停止、删除与重启

当前 lead 加两名成员构成三方协作。只有 worker 席 `hephaestus`、`sisyphus-junior` 可作为成员；category 仅 `deep`→hephaestus、`quick`→sisyphus-junior。让 lead 调用：

```json
{
  "tool": "team_create",
  "arguments": {
    "inline_spec": {
      "name": "release-audit",
      "members": [
        { "name": "analyst", "seat": "hephaestus", "prompt": "Audit the implementation and report evidence." },
        { "name": "builder", "category": "quick", "prompt": "Prepare the focused fix and report the diff." }
      ]
    }
  }
}
```

保存返回的 `teamRunId`，用 `team_status` 读成员、任务与 `messageLedger`。任务工具示例：

```json
{ "tool": "team_task_create", "arguments": { "teamRunId": "<id>", "subject": "Audit routes", "description": "Check every route and report evidence." } }
{ "tool": "team_task_create", "arguments": { "teamRunId": "<id>", "subject": "Apply fix", "description": "Fix after task 1 completes.", "blockedBy": ["1"] } }
{ "tool": "team_task_update", "arguments": { "teamRunId": "<id>", "taskId": "1", "status": "claimed" } }
{ "tool": "team_task_update", "arguments": { "teamRunId": "<id>", "taskId": "1", "status": "in_progress" } }
{ "tool": "team_task_update", "arguments": { "teamRunId": "<id>", "taskId": "1", "status": "completed" } }
```

`team_task_list` 可按 `status`/`owner` 过滤，`team_task_get` 读取单项。状态只有 `pending/claimed/in_progress/completed/deleted`；没有 `failed` 或 `ready` 字段。完成 blocker 后再领后续任务，并用 `team_task_get`/`team_status` 读回 owner、状态和 blockedBy。

消息示例：

```json
{
  "tool": "team_send_message",
  "arguments": {
    "teamRunId": "<id>",
    "to": "analyst",
    "body": "Please audit the current route evidence and reply to lead.",
    "kind": "message",
    "correlationId": "11111111-1111-4111-8111-111111111111"
  }
}
```

`to` 可为成员名、`lead` 或 `*`；广播仅 lead 可发，成员互发会经 lead 中转。`delivered:true` 只说明本次宿主调用被接受，不是接收模型已经处理。验证要在收件成员日志看到对应 message id/正文和后续回复，不能只看发送返回值。

**三条投递合同（D-A）：**①同 correlationId 只在触达宿主前防重；②可能漏投，`duplicate/inFlight/quarantined` 各有特定含义，不能宣称本次已送达；③换新 correlationId 补发可能重复。整体既不是 exactly-once，也不是 at-least-once。

**停止与拆除：**`/stop-continuation` 停自动续行，不阻止之后显式发新请求。优雅关停由 lead 调 `team_shutdown_request({teamRunId,targetMemberName})`；成员用 `team_approve_shutdown({teamRunId,memberName})`，或 `team_reject_shutdown` 并给 `reason`。lead 可在合理窗口后代批准。拒绝不会中断成员，团队继续工作。

成员为 completed/shutdown_approved/errored 后，优先非 force：

```json
{ "tool": "team_delete", "arguments": { "teamRunId": "<id>" } }
```

仍在工作时若确需中止，使用同一调用加 `"force": true`。成功拆除保留原生 inbox，正常路径逐 activation 精确 dispose、无整树 drain，lead 后续仍可委派。若出现 `activation ledger GAP`，整树兜底会明确报告 DRAINING 和同树非 Team 子代理受影响，不能再宣称可再组队。

**重启：**先等所有 lane 的 turn 静默，停止并重启宿主，恢复**同一个 lead 会话**；再用 `team_status`、`team_task_list` 和一次新消息验证状态、任务板与冷恢复。仅看到 append-only catalog 的旧成员行不代表成员仍存活。场景：`team-create-and-message`、`team-task-claim`、`team-shutdown-handshake`、`team-teardown-no-orphans`、`stop-continuation-team`；真实全流程归 `LIVE-TEAM-01`。

### 3.5 LSP、ast-grep、Web、编辑与健康检查

- **LSP：**让模型“对 `src/example.ts` 运行 diagnostics，并跳转到指定符号定义”。验证 `mcp__lsp__*` 真实结果、目标文件和位置；缺语言服务器时按具名 id 安装后重试。场景 `lsp-definition-double-roundtrip`。
- **ast-grep：**让模型加载 `ast-grep`，先预览 `sg run -p 'console.log($MSG)' --lang ts src/`，确认匹配后再做第二次 apply。验证 preview/apply 分离和最终读回；不要用正则误当 AST pattern。场景 `ast-grep-sg-via-bash`。
- **Web：**让模型“搜索该主题，给出可访问来源，再抓取选中的公开页面核对原文”。验证搜索来源与后续 fetch 的内容/URL；私有地址拒绝是安全预期。场景 `web-search-fetch-roundtrip`；真实公网正例归 `LIVE-WEB-01`。
- **编辑：**要求先 read，再用唯一 `old_string` 做最小编辑并 read-back。遇到 `FS_AMBIGUOUS_EDIT` 应加宽上下文，而不是无条件 `replace_all:true`；检查最终字节和测试。场景 `edit-error-recovery-reminder`。
- **日志/健康：**查看四插件、`[lsp-mcp]`、provider 注册和具体 tool call/result；必要时重跑 §1.7 doctor。模型自述、旧日志行和单个 boot marker 都不能替代本次结果。

## 4. 运维与排障

### 4.1 重启、重复安装与升级

1. 等 Team/委派/后台任务静默，记录 `teamRunId`、当前会话与未完成任务。
2. 停止 DSH；保留同一 `HOME`、`DSH_HOME`、profile、provider/web/ast-grep env。
3. 重启并恢复原 lead 会话；运行 doctor、检查四插件/LSP，再读回 Team 状态和任务板。
4. 重复安装只使用已验证工件。已有 release 会按 manifest 重验；不一致时拒绝复用，而不是覆盖漂移目录。
5. 升级始终使用新候选和同一受管安装根；保留日志与备份，并做真实 boot，不以 exit 0 单独判定成功。

### 4.2 安装失败与 MU-1 故障恢复

**安装器：**正常失败会逆序恢复 pointer/package/links/profile；干净恢复与“不完整回滚”文案不能混读。若退出 `rc=2`，保留现场，按输出中的 `.bak.first`/时间戳备份逐项人工恢复，先验证 profile，再考虑删除留下的 release/current。

**Team 拆除：**dispose/interrupt 故障使 run 留在 `deleting`，句柄账不退，不会自动扩大成整树关停。宿主会 memoize 同一关闭事务，因此 MU-1 重试**不是再次 await 同一个 rejected dispose**：

1. 重启宿主并恢复同一个 lead 会话（重删需要 live lead 作为 interrupt authority）。
2. 对同一个 `teamRunId` 重跑 `team_delete`。
3. 只有公开存活面可观测并证明未覆盖成员 cold（inactive 行，或成功枚举无该行）时才可无 drain 收账；若仍 resident/不可观测，继续具名 fault，GAP 兜底可能触发 DRAINING。

依据：实现 `team-delete.ts` MU-1；回归 `tests/omo-team/team-delete-mu1-recovery.test.ts`。真实故障恢复归 `LIVE-TEAM-01`，不把 mock 恢复写成真人已验证。

### 4.3 Team 消息审计与时钟风险

读 `team_status.messageLedger` 的 `delivered/inFlight/stalledInFlight/cap/remaining`，并保留 `stalled-audit` 与 `AUDIT WARNING`。fresh in-flight 可等 settle；失败且零投递可释放同 id；quarantined 不自动回收。C1 边界是：只有原 owner 携同 token 迟到 settle 可取回该 id，否则只能 `team_delete`；没有获授权的“清账但不拆队”工具。

**P8 保持 OPEN：**宿主机时钟回拨会使在途行看似变新，停滞告警和 `stalledInFlight` 同时失明；时钟前跳会提前 quarantine。维护时钟同步，跳变后不要仅凭 ledger 断言无停滞，也不要因此自动重发同 id。

### 4.4 渠道别名回退 ≠ 已升级安装恢复

- **渠道回退：**维护者只把移动 `vX.Y` 与 Pages 保持/恢复到 LKG；不可变 `vX.Y.Z` 和资产永不改写。它不会改变用户机器上已经升级的 profile。
- **本地恢复：**用户用精确 LKG 工件/manifest 重跑安装器或恢复备份，再验证 pointer、链接、profile 和 boot。
- **1+1 LKG：**必须明确能力下降，并清理新受管 owner 或旧静态 owner，使最终只有一个 owner。渠道切回与本地去重是两套独立验证（D34）。

### 4.5 证据收集与安全脱敏

可提供给维护者的最小集合：

| 证据 | 内容 |
|---|---|
| 版本与来源 | `dsh --version`、Node/pnpm、完整候选 commit、artifact/manifest SHA-256、精确资产名 |
| 安装现场 | 安装器完整 stdout/stderr、退出码、current pointer、具名备份/rollback 路径；不要附密钥 |
| 健康检查 | doctor `--json`、四插件/LSP boot 片段、失败 preset/provider/tool 名 |
| 行为证据 | 对应 E2E 场景名、lead/成员 session JSONL 的相关片段、实际 tool call/result、Team `teamRunId`/message id |
| 验收 verdict | `verdict.json` 的 failed checks、scenarioCounts、sourceBinding（commit/artifactSha/dsh/generatedAt）；不要用过期或脱敏结构样例冒充当前 PASS |

先复制到专用证据目录，再删除 API key、token、cookies、认证 URL、私钥、个人路径、私有 endpoint、专有代码和消息正文。`scripts/sanitize-e2e-verdict.mjs` 只生成特定结构样例，**不是任意日志的通用脱敏器**。分享前再做秘密扫描和人工复核；默认给最小片段，不打包整个 `$HOME`。

### 4.6 Web 安全边界

`web_fetch`/`webfetch` 在原生工具执行前拒绝 private/loopback/link-local 目标，零请求是预期安全行为；`web_search` 本身不经过该 guard，搜索结果中的私有 URL 应由后续 fetch 拒绝。DNS 解析失败会 fail-closed，proxy-only DNS 环境可能因此无法抓取。

公开→私有 DNS rebinding 残面未完全闭合：guard 与原生 provider 会分别解析 hostname。不要通过关闭 guard、改用未经审查 endpoint 或提交内网凭据来“恢复”。相关场景：`webfetch-private-target-unprobed`、`web-search-fetch-roundtrip`。

## 5. FAQ

### Q1. 安装器拒绝我的 DSH 版本

- **现象：**在任何写盘前报告版本不符，并给出 `npm i -g @deepseek-ai/dsh@0.2.2-rc.2`。
- **可能原因：**使用了 latest、另一 rc/stable、旧 0.1.x，或带额外后缀的非精确字符串。
- **处理步骤：**按 §1.2 安装精确版本，重新打开 shell 后检查 `dsh --version` 和 PATH；生产安装不要设 `OMO_ALLOW_UNTESTED_DSH=1`。
- **如何确认已恢复：**版本逐字为 `0.2.2-rc.2`，预检继续到依赖/工件检查，且没有版本拒绝。
- **依据：实现=D25 精确 pin；场景=`installer-artifact-face` 无钉版 dsh 三态；待实测=`DOC-FAQ-01`。**

### Q2. 工件下载失败、资产缺失或 hash 不符

- **现象：**404/截断、manifest 缺席、`artifact sha256 mismatch`、inner tar/per-file mismatch。
- **可能原因：**版本或 candidate 拼错、混用不同 Release 资产、代理截断、重命名后拿错 companion，或工件被改动。
- **处理步骤：**停止安装；从同一不可变 Release 重新下载三件资产，保留真实名称，按 §1.4 重验。不要删校验、改 manifest 或从 checkout 复制替代。
- **如何确认已恢复：**companion=实际 tarball=manifest `artifactSha256`，安装器逐文件闭包通过，staging 才晋升为 release。
- **依据：实现=D34/D35、T7 校验；场景=`installer-artifact-face`/artifact 变异；待实测=`LIVE-QS-01`、`DOC-FAQ-02`。**

### Q3. 提示 python3、PyYAML、curl、Node 或 pnpm 缺失/过旧

- **现象：**预检指出具体工具、floor 和实测版本，尚未写安装根。
- **可能原因：**PATH 不完整、macOS 系统 python3 没有 PyYAML、版本低于下限。
- **处理步骤：**按 §1.1 由用户安装/修正 PATH，再运行 §1.2 探针。不要期待安装器自动 pip/npm/pnpm 补装。
- **如何确认已恢复：**每个探针成功且满足 floor；安装器打印完整 preflight OK，而不只是跳过错误。
- **依据：实现=T7 依赖真值表、D35；场景=`installer-artifact-face`；待实测=`DOC-FAQ-03`。**

### Q4. provider 未注册、401 或 model-unavailable

- **现象：**boot 有 `route provider not registered`，或委派时报 401、UNKNOWN_MODEL/model-unavailable。
- **可能原因：**provider 行未配置，包括 `$DSH_HOME/settings.yaml` 缺少第二路由的 `llm-pi-ai.providers.deepseek` 行；也可能是 env 拼写错误、凭据无效、模型不在该 provider 目录、视觉席被换成 text-only，或服务限流/故障。
- **处理步骤：**核对 §2.2 的 provider+model 对、provider 注册和凭据引用，不打印秘密。若 boot 对 `explore`、`librarian` 或 `sisyphus-junior` 报告 `route provider not registered: deepseek`，按 §1.2 在 `$DSH_HOME/settings.yaml` 添加或修正 `llm-pi-ai.providers.deepseek` 行并重启；只设 `DEEPSEEK_API_KEY` 不会注册该路由。401 先更新凭据，模型错误改选目录内 id，looker 保持图像能力。D28 只有有界同路由 retry，不会自动换 provider；需要时人工显式切路并重启。
- **如何确认已恢复：**boot 不再缺 provider；目标子会话 descriptor 与预期路由一致，真实调用成功；模型/图像能力与席位匹配。
- **依据：实现=model-routes/D28；场景=`roster-parade`、`host-global-restriction`；待实测=`LIVE-DELEGATION-01`、`LIVE-RETRY-01`（真实 429/5xx）、`DOC-FAQ-04`。**

### Q5. AC-5 报告 sisyphus 与 explore 路由相同

- **现象：**apply 期 `AC-5 precheck failed`，组合失败而不是警告。
- **可能原因：**两个席位的 provider+model 完整对完全相同，或批量 override 把十一席坍缩为一路。
- **处理步骤：**为 explore 选择另一个已注册且可用的 provider/model 对，保留 conductor 强路由；同时设置成对 env，清除空值后重启。
- **如何确认已恢复：**两个解析后的完整对不相等，11 preset 无 broken，explore 实际子会话按新路由运行。
- **依据：实现=AC-5 `resolveModelRoutes`；场景=AC-5 反向钉与 `concerto-delegation-demo`；待实测=`DOC-FAQ-05`。**

### Q6. `concerto`/内部 preset broken，或工具 unknown

- **现象：**选择器出现 broken，启动缺 loaded 行，调用已知命令/Team/LSP 工具返回 unknown tool。
- **可能原因：**profile 行损坏、链接断裂、重复静态/动态 owner、错误 cwd/入口、工件不完整；也可能是该席位本来就没有此工具。
- **处理步骤：**先区分 Q7 的预期限制；运行 §1.7 doctor，检查 current、四链接和 MANAGED SECTION。配置损坏时恢复匹配备份或用同工件重装，不手工编造工具名。
- **如何确认已恢复：**11 preset 无 broken，四插件+LSP 启动，六命令面/19 skills/所需 Team/LSP 工具可见，并完成一个真实调用。
- **依据：实现=doctor/原子 child-preset 健康；场景=`host-global-restriction`、`team-nested-create-denied`；待实测=`DOC-FAQ-06`。**

### Q7. 写操作、嵌套委派或某 Team 字段被拒，是否一定是故障？

- **现象：**explore/plan-reviewer 不能写，looker 只有两工具，depth 3 被拒，`subagent_type`/只读 Team 成员/`team_list`/`team_wait` 不可用。
- **可能原因：**多数是刻意工具面和 recorded difference：read-only/allowlist、maxDepth=2、Team 仅两个 worker 席、封闭 inline_spec；不是通过换提示词应绕过的错误。
- **处理步骤：**改用合适席位（atlas 编排、worker 实施、looker 读图），Team 用 `seat` 或 quick/deep；若所有席位都异常缺工具再转 Q6。
- **如何确认已恢复：**目标由正确席位完成，拒绝发生在预期边界且无文件副作用；父子日志与工具白名单一致。
- **依据：实现=roster/member-validator；场景=`explore-write-denied`、`explore-nested-delegation-denied`、`plan-reviewer-write-denied`、`team-nested-create-denied`；待实测=`DOC-FAQ-07`。**

### Q8. Team 消息看似延迟，返回也不是预期状态

- **现象：**离线成员稍后醒来；返回 `inFlight:true`、`deduplicated:true`，或发送成功但收件模型尚未回答。
- **可能原因：**cold resume 和模型处理需要时间；同 id 正在另一调用中；`duplicate` 只表示此前某次已送达；成功仅表示宿主接受本次发送。
- **处理步骤：**记录 correlationId，稍后读 `team_status.messageLedger` 和收件成员日志；in-flight 等 settle，不要立即换 id 风暴式补发。
- **如何确认已恢复：**收件日志出现同一 message id/正文并有处理结果，ledger 从 inFlight 转为正确终态；若无证据，按 Q9 处理而不是宣称送达。
- **依据：实现=D-A 三合同；场景=`team-create-and-message`；回归=`team-message-delivery-terminal`；待实测=`LIVE-TEAM-01`、`DOC-FAQ-08`。**

### Q9. 消息停滞、quarantined 或预算占满

- **现象：**`quarantined:true`、`stalledInFlight>0`、`MESSAGE_LEDGER_FULL`，消息可能已经也可能没有落地。
- **可能原因：**发送者跨过 reservation TTL 未 settle、进程死亡或时钟前跳；过期不自动交还投递权。
- **处理步骤：**先审计成员日志和 ledger。只有“漏掉比重复更糟”时才用**新 correlationId** best-effort 补发；同 id 不会自动接管。原 owner 同 token 迟到 settle 可释放；owner/token 不可用且必须清账时按 C1 删除团队并新建 run。时钟回拨期间 ledger 可能失明。
- **如何确认已恢复：**新消息有收件日志证据，预算变化可解释；同 id 没有物理重复，跨 id 重复风险已被明确接受或避免。
- **依据：实现=D-A/D-B=C1/P8；回归=`team-message-delivery-terminal`、`team-status`；待实测=`LIVE-TEAM-01`、`DOC-FAQ-09`。**

### Q10. team_delete 卡在 deleting、dispose-retry 或拆除后不能再委派

- **现象：**`members still active`、`TEARDOWN_FAULT`、run 留在 deleting；或 GAP 后明确 DRAINING。
- **可能原因：**成员尚未到可删除态、interrupt/dispose 故障、memoized close transaction、activation 句柄账 GAP。
- **处理步骤：**活跃成员先走 shutdown handshake，确需中止才 force。MU-1 按 §4.2 三步：重启并恢复同 lead→同 teamRunId 重删→用存活面确认 cold/不可观测分支。GAP 触发整树兜底后不要继续假定 lead 可委派。
- **如何确认已恢复：**run 为 deleted、无 fault/孤儿，成员 inactive；正常精确 dispose 路径上 lead 的新 explore 委派成功。若 DRAINING，需终止该 root/session 上下文而不是伪称恢复。
- **依据：实现=MU-1/D24；场景=`team-teardown-no-orphans`、`team-task-claim`；回归=`team-delete-mu1-recovery`；待实测=`LIVE-TEAM-01`、`DOC-FAQ-10`。**

### Q11. LSP 入口缺失、语言服务器缺失，或从非仓库 cwd 启动失败

- **现象：**`MODULE_NOT_FOUND`、L2 entry/link 失败、请求级 `missing_dependency`，或只在 checkout 内可用。
- **可能原因：**current/profile 链接断裂、LSP cwd 未锚定产品根、目标语言服务器未安装；非仓库 cwd 本身**不是**预期失败原因。
- **处理步骤：**入口/链接问题用同工件重装并检查 MANAGED SECTION；语言服务器按 doctor 的逐 id 提示安装；给模型传入目标项目/文件绝对路径，从两个不同 cwd 重启验证。
- **如何确认已恢复：**L1 行在场、L2 入口和四链接绿、所需 L3 服务器可解析；真实 diagnostics/definition 在非仓库 cwd 返回目标项目结果。
- **依据：实现=T8 产品根锚定；场景=`lsp-definition-double-roundtrip`、`lsp-missing-server-named-failure`、T8 双 cwd 矩阵；待实测=`LIVE-LSP-01`、`DOC-FAQ-11`。**

### Q12. `sg` 缺失、provision 下载失败或 SHA-256 不符

- **现象：**ast-grep 指引称没有可用 sg、download_failed/bad_checksum，或系统 `sg` 并非 ast-grep。
- **可能原因：**PATH 无二进制、无关的 Unix `sg`、网络受限、平台资产/下载字节不符。
- **处理步骤：**按 §2.5 预置 pinned 0.43.0 并设绝对 `OMO_AST_GREP_SG_PATH`；或依据返回 targetDir 重试 provision。不要跳过 hash、使用 fake-sg 或把失败标成成功。
- **如何确认已恢复：**`--version` 明确是 ast-grep 0.43.0，结构搜索返回真实匹配；无 `.partial` 被当作成品，坏 hash 对照仍被拒绝。
- **依据：实现=D21/T8 provision；场景=`ast-grep-sg-via-bash`、`ast-grep-sg-absent-named-failure`、T8 真下载/坏 hash；待实测=`LIVE-SG-01`、`DOC-FAQ-12`。**

### Q13. Web 无 key、endpoint 不可达或 SSRF 拒绝

- **现象：**search credential missing、连接失败、`WEB_BLOCKED_URL`/non-public IP。
- **可能原因：**`searchApiKeyEnv` 指向不存在的变量、`searchBaseURL`/后端错误、DNS/proxy 限制；私有/loopback 地址被拒绝则是安全预期。
- **处理步骤：**修正 §2.3 的 endpoint 和变量引用并重启；分别验证搜索与公开 fetch。SSRF 不要绕过；proxy-only DNS 可能 fail-closed，rebinding 残面见 §4.6。
- **如何确认已恢复：**搜索请求到预期 `/search`、公开 fetch 可返回原文，私有目标仍零请求；无凭据值进入日志。
- **依据：实现=D22/web-deepseek-api；场景=`web-search-credential-missing`、`web-search-endpoint-unreachable`、`web-search-fetch-roundtrip`、`webfetch-private-target-unprobed`；待实测=`LIVE-WEB-01`、`DOC-FAQ-13`。**

### Q14. bundle-enabled profile 被拒绝

- **现象：**写盘前报告不支持的 bundle 组合，或出现额外 bundle 委派工具。
- **可能原因：**当前安装器只支持 base+web-app 模板对，额外 bundle 会改变全局工具/owner 拓扑。
- **处理步骤：**备份用户行，使用受支持的独立 web profile 重装；不要删除检查、添加元数据消音或期待静默降级。
- **如何确认已恢复：**profile 仅含受支持模板对，预检通过，四插件 loaded，host-global 工具 census 无 bundle 委派工具。
- **依据：实现=T7/T9 bundle 预检、D35；场景=`host-global-restriction`、fresh-install bundle 负例；待实测=`DOC-FAQ-14`。**

### Q15. 选择器出现内部 `OMO <Seat>` preset

- **现象：**除 `concerto` 外还看到十个内部条目。
- **可能原因：**D32 过渡接受内部 child preset 的可见名称，不表示重复安装或十套独立产品。
- **处理步骤：**日常选择 `concerto`，不要分别启动内部席来替代完整组合；若出现 broken/重复工具再按 Q6/Q18 排查。
- **如何确认已恢复：**`concerto` 可正常首问和委派，11 preset 均无 broken；内部条目可见本身无需“修复”。
- **依据：实现=D32；场景=T7 注册面；待实测=`LIVE-QS-02`（真实 UI 文案/排序/可辨识性）、`DOC-FAQ-15`。**

### Q16. 宿主遥测默认会做什么？如何关闭或 opt-in？

- **现象：**用户看到 OTel 配置，或不确定普通聊天或反馈是否上传。
- **可能原因：**本产品不新增上报调用，但宿主出厂为 `FEEDBACK_ONLY`，默认生产 collector 是 `https://dsh-otel-collector.deepseeksvc.com/v1/logs`。普通聊天不持续捕获；未自设 URL 时主动反馈可能把此前历史前缀与上下文发到该地址。
- **处理步骤：**最安全的默认是设 `DSH_TELEMETRY_MODE=DISABLED`，或任意非空 `DSH_TELEMETRY_DISABLED`（含 `0`/`false`），二者任选其一；不要假设安装器已设置。主动 opt-in 按 §2.6 同时设置自己的 `DSH_TELEMETRY_OTLP_URL` 与 `DSH_TELEMETRY_MODE=FEEDBACK_ONLY`。已授权前缀可能经定时 flush 或有界 shutdown drain 继续发送。
- **如何确认已恢复：**普通活动没有持续上传；opt-in 后显式反馈应只到自己的 collector，未设用户 URL 时则可能去生产 collector。实际去向、前缀正文与脱敏、flush/shutdown 续传及两种硬关闭后的零上传仍是 T15 检查，普通活动零命中本身不能确认这些项。
- **依据：实现=D31；场景=T2 OTel default/optin-url/control-badurl；待实测=`LIVE-TELEMETRY-01`、`DOC-FAQ-16`。**

### Q17. Windows、WSL 或 macOS 能否使用？

- **现象：**Windows 路径/shell/provision 不工作，或 macOS 尚无对应最终验收。
- **可能原因：**Windows/WSL 明确排除；macOS 是保留支持目标而非“已被 Linux 证据自动证明”。
- **处理步骤：**当前选用 Linux x86_64 基线；macOS 等对应完整验收发布结论，不把 Linux 日志移植成 macOS PASS。不要通过 fake-sg/旧 1+1 绕过平台边界。
- **如何确认已恢复：**在声明支持的平台上按同一候选完成安装、首问和完整验收；macOS 有独立 canonical 证据后才可标绿。
- **依据：实现=D9/D33；场景=Linux fresh-install/T8；待实测=`LIVE-MAC-01`、`DOC-FAQ-17`。**

### Q18. 回退到历史 1+1 后能力变少，或出现双 owner

- **现象：**Team/LSP/完整四插件能力消失，或重复 preset id、工具、通知和 loaded 行。
- **可能原因：**1+1 本来就不是完整产品；旧静态 preset 与新动态 MANAGED SECTION 同时存活，或只回退了渠道别名而没有恢复本地安装。
- **处理步骤：**先明确选择完整产品 LKG 还是历史 1+1。备份后恢复对应 profile/安装根；若留在 1+1，移除新受管组成，若恢复完整产品则移除旧静态块，始终保留用户自有行。渠道回退和本地恢复分别执行。
- **如何确认已恢复：**只有一个 owner，无重复 id/工具/通知；完整产品有 §1.8 全部事实，1+1 则明确记录能力下降而不是宣称完整运行。
- **依据：实现=T7 迁移/清理、D34；场景=installer 迁移/1+1 LKG 双 owner 负例；待实测=`LIVE-OPS-01`、`DOC-FAQ-18`。**

### 待实测清单（交批3/T15）

以下均为**待实测，不是失败，也不是已通过**；执行时必须绑定最终候选 commit、artifact/manifest SHA-256 和精确 DSH：

| ID | 要执行的最小验收 |
|---|---|
| `LIVE-QS-01` | 从真实不可变 Release 下载三资产，逐字执行 §1.2–1.4 的 Linux 干净安装与 hash 校验 |
| `LIVE-QS-02` | 启动认证 Web、选择 concerto、首问、doctor/UI/四插件/LSP 完整运行判定；复核内部 preset 呈现 |
| `LIVE-DELEGATION-01` | 十个委派席逐一真实调用，atlas 嵌套、looker 真实图片与路由/工具面 |
| `LIVE-COMMANDS-01` | 六命令及参数逐项执行、19 skills 逐一加载并执行代表性工作流，覆盖停止/通知/编辑恢复 |
| `LIVE-TEAM-01` | lead+两成员真实协作、任务、双向消息、停滞/quarantine、停止、删除、重启、MU-1、无孤儿 |
| `LIVE-LSP-01` | 真实可用语言服务器，在非仓库双 cwd/重启下 diagnostics/definition |
| `LIVE-SG-01` | pinned 真 sg 0.43.0 provision/路径覆盖、结构搜索与坏 hash 恢复 |
| `LIVE-WEB-01` | 真实 Web key/endpoint、公网搜索和抓取；本地安全 fixture 不能替代正例 |
| `LIVE-OPS-01` | 重复安装、升级、逐字卸载、LKG 本地恢复、渠道回退、1+1 降级与双 owner 排查 |
| `LIVE-TELEMETRY-01` | 默认 URL 与用户 URL 两形真实 feedback：实际去向、历史前缀/上下文正文与脱敏、定时 flush/shutdown 续传，以及两种硬关闭后的零上传；普通活动零命中不能替代 |
| `LIVE-RETRY-01` | D28 真实 429/5xx 的有界同路由 retry 与无跨路由 fallback |
| `LIVE-MAC-01` | macOS 实机/runner 上完整对应验收；资源不可用须重裁支持面并重冻候选 |
| `DOC-FAQ-01`…`DOC-FAQ-18` | 对 Q1–Q18 各执行一次真实复现，或绑定一条当前候选回归/既有故障证据，并实际走完恢复确认 |

相关手工步骤见[手工测试指南](./manual-testing_zh-CN.md)，发布证据约束见[发布流程](./release-process_zh-CN.md)与[决策记录 D28–D35](./decisions_zh-CN.md)。
