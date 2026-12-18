# 安装协奏完整产品

> 在你自己的 DeepSeek Harness 上安装单一 **oh-my-opendsh** 产品。中文对偶稿；English primary：[Installing the Complete Concerto Product](./install-concerto.md)。
>
> **产品入口：**完整 11-preset/四插件安装由 `OMO_INSTALL_ARTIFACT` 显式选择。裸跑安装器不是本文档的完整产品路径。日常配置、使用和排障见[使用说明与 FAQ](./user-guide_zh-CN.md)（[English](./user-guide.md)）。

## 1. 支持目标与前置条件

默认唯一受支持运行时是 **dsh 精确 `0.2.2-rc.2`**。必须显式安装并核对：

```bash
npm install --global @deepseek-ai/dsh@0.2.2-rc.2 \
  --before=2026-11-12T17:10:58.765Z
dsh --version
```

不要换成 `latest`、其他 rc/stable、旧 0.1.x，或带额外后缀的版本。`--before` cutoff 与当前 pin 一起验证过，只能随重新验证的 pin 一起改变。

| 依赖 | 安装器要求 | 实际用途 |
|---|---|---|
| Node | `>=24.0.0` | 产品运行时；安装器绝不代装 |
| pnpm | `>=9.0.0` | 只做存在性/版本探针：`pnpm --version` |
| curl | `>=7.66.0` | 声明的引导/下载辅助依赖及版本探针 |
| python3 | `>=3.9.0` | manifest、闭包和 profile 校验核心 |
| PyYAML | `>=6.0.0`，且能被该 python3 导入 | YAML 解析；用 `import yaml` 检查 |
| POSIX 工具 | `mktemp`、`sed`、`cut` 及正常文件/链接工具 | staging、输出解析与文件操作 |

执行真实探针，且不打印凭据：

```bash
node --version
pnpm --version
curl --version
python3 -c 'import sys, yaml; print(sys.version.split()[0], yaml.__version__)'
```

按实际路由准备 provider 凭据/endpoint。典型 DeepSeek 部署需要 `DEEPSEEK_API_KEY`；绝不能 echo 其值。Linux x86_64 有既有基线；macOS 保留支持目标，但对应最终验收是发布硬前置；Windows/WSL 不支持（D9/D33）。

工件已经携带生产 `node_modules`、冻结的 `zod`/`undici` 内容、vendor 链接、插件运行文件、许可证/署名和验收工具。安装**不得**运行 npm/pnpm install/update、从 registry 补齐产品依赖、接受 `.ignored` 依赖树或隐式执行 `pip install`（D35）。宿主前置缺失时由用户自行准备，再重跑安装。

## 2. 取得并验证同一不可变候选

有效发布必须从**同一版本、同一候选**提供三件资产：

```text
oh-my-opendsh-<version>-<candidate-short-sha>.tar.gz
oh-my-opendsh-<version>-<candidate-short-sha>.tar.gz.manifest.json
<该 Release 页面上 companion SHA-256 的真实文件名>
```

使用 Release 页的真实名称，不要为迎合示例重命名字节。不可变 raw `vX.Y.Z` tag 只提供引导安装器；产品载荷是对应的、带候选键的 GitHub Release 资产（D34）。移动 `vX.Y` 与 Pages 别名只有在不可变候选实装通过后才更新；本文不宣称 Phase 7 Release 已发布。

替换全部占位符后，下载形状如下：

```bash
VERSION='<X.Y.Z>'
CANDIDATE='<candidate-short-sha>'
ARTIFACT="oh-my-opendsh-${VERSION}-${CANDIDATE}.tar.gz"
SHA256_ASSET='<companion SHA-256 的真实资产名>'
RELEASE_BASE="https://github.com/linletian/oh-my-opendsh/releases/download/v${VERSION}"

curl -fLO "$RELEASE_BASE/$ARTIFACT"
curl -fLO "$RELEASE_BASE/$ARTIFACT.manifest.json"
curl -fLO "$RELEASE_BASE/$SHA256_ASSET"
curl -fsSL "https://raw.githubusercontent.com/linletian/oh-my-opendsh/v${VERSION}/scripts/install-concerto.sh" \
  -o install-concerto.sh
```

Linux 上，若 companion 是常见的首字段为 64 位 hash 的格式：

```bash
read -r EXPECTED_SHA256 _ < "$SHA256_ASSET"
printf '%s  %s\n' "$EXPECTED_SHA256" "$ARTIFACT" | sha256sum -c -
```

macOS 可执行 `shasum -a 256 "$ARTIFACT"`，与 companion 逐字符比较。companion 是额外的下载校验；安装器还会独立比较实际工件与 manifest 的 `artifactSha256`，并校验 inner tar 和每个随包文件。

## 3. 调用完整产品入口

让 tarball 与 manifest 保持同目录，并使用绝对路径：

```bash
export DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
export OMO_INSTALL_ROOT="${OMO_INSTALL_ROOT:-$HOME/.omo/opendsh}"
export OMO_INSTALL_ARTIFACT="$PWD/$ARTIFACT"
export OMO_INSTALL_MANIFEST="$PWD/$ARTIFACT.manifest.json"
bash "$PWD/install-concerto.sh"
```

`OMO_INSTALL_ARTIFACT` 只接受可读的已构建 `.tar.gz`，**不接受**目录、checkout、`patches/` 树或插件源码目录。`OMO_INSTALL_MANIFEST` 默认是 `<artifact>.manifest.json`，通常无需另设。

安装根必须是专用、规范化的绝对路径，位于 `DSH_HOME`、源码 checkout 和调用者当前目录之外。相对路径和携带 `..` 的路径都会被拒绝。安装结果为：

```text
$OMO_INSTALL_ROOT/releases/<version>-<candidate-short-sha>/   # 不可变产品根
$OMO_INSTALL_ROOT/releases/current                            # 指向该 release 的原子文本指针
$OMO_INSTALL_ROOT/.staging/                                   # 临时校验区
```

`releases/current` 是指针文件，不是第二份产品安装。不要在 release 内运行包管理器；依赖变化必须重新 prepare/build/verify 一个新候选。

## 4. profile/release 晋升前检查什么

安装器 fail-closed。在创建自己的 staging 区之前检查：

1. dsh 精确 pin 与开发 override 的绝对上界；
2. Node/pnpm/curl/python3/PyYAML 下限及必要 POSIX 工具；
3. 工件和 manifest 是否以普通文件存在；
4. 安装根的规范化边界；
5. web profile 的 bundle 声明。只支持内置 `@deepseek-ai/dsh-base` + `@deepseek-ai/dsh-web-app` 模板对；其他组合在写入本次 profile 内容前具名拒绝。

随后只解包到 staging，并验证：

- manifest 必备字段、40 位来源 commit、候选短 SHA 命名和 vendor 门脚本 hash；
- 工件 SHA-256、inner-tar SHA-256、安全 tar 成员和唯一预期顶层目录；
- 双向文件清单、逐文件 SHA-256/类型/mode、manifest 计数和 symlink 目标；
- 具体化第三方包的名称/版本/内容 hash；
- 全部产品相对 vendor 链接；
- `omo-agents`、`omo-hooks`、`omo-commands`、`omo-team` 的 `exports["."]`。

缺件、多件、修改、不安全成员或断链都具名失败。校验失败会移除本次 staging 输出，绝不晋升半套 release 或写入半套 profile。若版本化 release 已存在，重入会按 manifest 重验其安装字节；漂移会被拒绝，而不是覆盖。

## 5. 受管 profile 变化与迁移

校验通过后，安装器只维护 `$DSH_HOME/profiles/web/` 中产品自有的面：

- `package.json`：四个 `@oh-my-opendsh/omo-*` 依赖，以 `link:` 指向选中的 release；
- `node_modules/@oh-my-opendsh/`：四个对应产品 symlink，由安装器直接创建，不经包管理器；
- `cordis.patch.yml`：由 `# ── BEGIN oh-my-opendsh MANAGED SECTION` 与 `# ── END oh-my-opendsh MANAGED SECTION ──` 包围的唯一受管段。

MANAGED SECTION 从工件自己的 composition 渲染，携带四插件组成、cwd 钉到产品根的 LSP MCP 接线、选定的 Web provider 覆盖，以及原生 experimental Team 面的隔离。不要手改受管锚内内容。锚外用户自有行以最小编辑保留；不受管的依赖冲突、链接冲突或不可表达 profile 形状会被拒绝，而不是覆盖。

升级历史 1+1 安装时，安装器只删除能证明归自己所有的旧静态/overlay 字节形。形似但属用户的行会保留并报告。动态 `omo-agents` composition 必须是完整产品唯一 owner；静态/动态双 owner 不是受支持结果。

当前 pin 下四条 `dsh.bundle` “plain dependency, not a profile layer” 是已登记输出。不要为了消音添加 bundle 元数据。

## 6. 备份、幂等与失败恢复

替换既有 profile 文件前，安装器会打印 `.bak.<14位时间戳>` 备份路径，并把最初原件保留为 `.bak.first`。每个 profile 文件保留最新三份安装器时间戳备份，绝不会把用户其他命名备份当成自己的。备份可能含敏感配置：限制权限，分享前脱敏。

同一已验证工件的重装是幂等的：重验已有 release、调和当前链接/face，并原地替换受管段。升级也走同一受管路径，但使用新的已验证候选。

正常 apply 失败走安装器的逆序恢复，报告已恢复/撤销的内容并以 **1** 退出。如果回滚本身不能恢复所有具名路径，安装器以 **2** 退出，明确报告回滚 **INCOMPLETE**，并刻意保留 release/现场供人工修复。绝不能把 `rc=2` 读成逐字节恢复成功。保留输出，从匹配的 `.bak.first` 或时间戳备份逐个恢复具名路径，检查全部 profile 引用，然后才考虑删除保留的 release/current。

`OMO_T7_FAIL_AT` 与 `OMO_T7_FAIL_ROLLBACK` 只用于故障矩阵测试，生产环境不得使用。

### profile 拒绝嵌套 group 行的形态

如果某个 `group:` 行**嵌在某个 group 行的 `config:` 列表里面**，Loader 会拒绝这个组合：打印 `Duplicate agent preset: concerto`，并在动 profile 之前就以**非 0 退出码**结束，这种失败现场**连 `.bak` 都不会留下**。合法的 group 写法有三种：短写 `group: cordis:group`、插件组形式 `@deepseek-ai/cordis-plugin-group`、以及写在 `groups:` 下的裸 group id。另外两种形态看着吓人但只是普通插件行，不会触发拒绝：带 `disabled: true` 的行，以及带**插件自己的配置 id** 的行。修法是机械的——**把那一嵌套的行删掉**；受管段只把 group 行写在插件列表顶层，绝不写进别的行的 `config:` 列表，所以修好的文件由重跑安装器得到，而不是手工拼出来。

## 7. 成功输出、首次启动与健康检查

成功输出会列出 product root、`releases/current`、两个 profile 文件、启动、路由、健康/验收指针和 undo 指引。把它当作后续检查的地图，而不是健康模型工作流的证明；仅有 `exit 0` 不够。

用相同的预期 `HOME`、`DSH_HOME`、路由 env 和 web profile 启动：

```bash
dsh --profile web
```

打开完整认证 Web URL，新建会话并选择 **`concerto`**。按 D32 过渡呈现，也可能看到十个内部 `OMO <Seat>` 条目；它们不是独立产品。随后发起一次只读 `explore` 委派，核对真实子路由和 `read` 结果。

`releases/current` 是文本指针，必须先解析再拼接 doctor 路径。安装工件的入口是 `acceptance/doctor-lite.mjs`，源码 checkout 的入口是 `scripts/doctor-lite.mjs`。批4实测候选中两个入口的 SHA-256 相同。两面都接受 `--cordis <path>` 与 `--json`，并可用 `-h`/`--help` 查看用法；doctor-lite **没有 `--profile` 选项**。要指定 profile，应把其 patch 经 `--cordis` 传入：

```bash
CUR=$(cat "$OMO_INSTALL_ROOT/releases/current")
node "$OMO_INSTALL_ROOT/releases/$CUR/acceptance/doctor-lite.mjs" \
  --cordis "$DSH_HOME/profiles/web/cordis.patch.yml" --json
# 源码 checkout 的对等用法：
node scripts/doctor-lite.mjs \
  --cordis "$DSH_HOME/profiles/web/cordis.patch.yml" --json
```

在安装工件闭包内，`subagent-config` 因不含源码 `patches/` 树而 SKIP（`validator imports impossible`）是预期行为，不是产品能力缺失；需要该校验时使用源码 checkout 入口。

确认 11 preset 均无 `broken`；`[omo-agents]`、`[omo-hooks]`、`[omo-commands]`、`[omo-team]`、`[lsp-mcp]` 启动；14 hooks、六命令面、19 skills 在场；所需 provider/model 已注册且可调用。按[完整运行判定清单](./user-guide_zh-CN.md)与[手工测试指南](./manual-testing_zh-CN.md)验收，不以单个 boot marker 代替。

## 8. 路由、遥测与生产边界

每席都有 `OMO_<SEAT>_PROVIDER` / `OMO_<SEAT>_MODEL` 覆盖对，完整表见[使用说明 §2](./user-guide_zh-CN.md)。在启动 DSH 的环境中设置并重启。`sisyphus` 与 `explore` 的完整 provider+model 对必须不同（AC-5），`multimodal-looker` 必须保留图像能力。D28 保留宿主有界同路由 retry；没有自动跨席位/provider fallback。

`L2_SEAT_ROUTE_OVERRIDE`、`OMO_TEST_SEAT_ROUTE_OVERRIDE`、`OMO_TEST_MOCKROLE*` 是测试专用，不是安装推荐。`OMO_ALLOW_UNTESTED_DSH=1` 是有上界的开发实验，不能用于生产修复，也绝不能越过已测试上界。

安装器不新增遥测 SDK、上报调用、受管默认禁用或 URL 预检（D31）。宿主出厂为 `FEEDBACK_ONLY`，默认生产 collector 是 `https://dsh-otel-collector.deepseeksvc.com/v1/logs`：普通聊天不持续上传，但未自设 URL 时主动反馈可能把此前历史前缀与上下文发到该地址。硬关闭可二选一：`DSH_TELEMETRY_MODE=DISABLED`，或任意非空 `DSH_TELEMETRY_DISABLED`（含 `0`/`false`）。主动 opt-in 必须同时设置自己的 `DSH_TELEMETRY_OTLP_URL` 与 `DSH_TELEMETRY_MODE=FEEDBACK_ONLY`；已授权前缀可能经定时 flush 或有界 shutdown drain 继续发送。实际去向、正文脱敏、flush/shutdown 续传及两种硬关闭后的零上传仍属 T15 最终 live 项，安装成功不构成这些声明。

## 9. 升级、卸载、LKG 恢复与渠道回退

- **升级：**停止 DSH；下载并验证新的精确工件；以相同预期 `HOME`、`DSH_HOME`、profile、`OMO_INSTALL_ROOT` 重跑；检查备份、pointer、链接、受管行和真实 boot。
- **卸载：**当前没有单独声明的 uninstall 命令。先停止 DSH 并另存当前用户配置。按输出的 undo 路径恢复匹配的两个 profile 备份，或手工只移除产品 MANAGED SECTION、四个 `link:` 行和四个产品 symlink。确认没有残留 profile 引用后，再删除对应版本目录与 `releases/current`。绝不删除整个 patch、profile 或凭据。备份后若有用户编辑，先合并而不是直接覆盖。
恢复 patch face 时只可能选中**安装器备份**：模式写的是安装器打印的 14 位时间戳形态，绝不是裸通配。

```sh
cp "$(ls -1t "$DSH_HOME/profiles/<profile>/cordis.patch.yml.bak.[0-9]*" | head -n 1)" \
   "$DSH_HOME/profiles/<profile>/cordis.patch.yml"
```

拷贝两侧都加引号，因为 `DSH_HOME` 自身可能含空格；glob 元字符留在引号外，模式才会展开。绝不要从安装器没打印过的 `.bak` 文件恢复，也优先用最新的安装器备份而不是更早的手工副本。

- **恢复已升级本地安装：**用精确 LKG 工件/manifest 重跑，或恢复已验证的匹配备份；再核对 pointer、四链接/exports、用户自有行和真实行为。仅改变 pointer 不算恢复。
- **发布渠道回退：**维护者按[发布流程](./release-process_zh-CN.md)只把移动 `vX.Y` 与 Pages 保持/恢复到 LKG。永不改写不可变 `vX.Y.Z` tag 或其资产。渠道回退不会修复已升级的本地 profile；本地恢复必须另做。

若明确选择的历史 LKG 是 1+1，必须记录能力下降并确保静态/动态最终只有一个 owner，不能把该降级形态称为完整产品。

## 10. dry-run、网络、离线与本地源码边界

- `install-concerto.sh` **没有安装器 `--dry-run` 模式**。真实工件路径会按上文执行校验和受管写入。
- 从已发布 Release 下载工件及引导安装器需要网络。精确 tarball/manifest 已在本地后，工件安装器不会下载产品文件，也不需要 checkout；curl 仍是声明的预检依赖。这不允许删除 hash/manifest 校验。
- 候选 prepare 是维护者工作，不是终端用户安装路径。T6 的 `node scripts/build-release-artifact.mjs --prepare-release X.Y.Z --dry-run` 需要 git checkout/可执行文件，零写入，只报告冻结前 parent 与占位候选名。它不会创建最终 commit/hash、运行安装验收、发布或证明远端资产存在。真实 prepare 要求 tracked 树干净及同源具体化 pnpm store；store 缺内容不会由安装器静默补装。
- **`OMO_INSTALL_FROM_LOCAL` 在两种安装面语义不同。**在**完整产品工件面**它不是 checkout/源码选择器：最多只是有效 `OMO_INSTALL_ARTIFACT` 旁的冗余兼容拼写，绝不会把 checkout 变成产品载荷；应只用工件变量。在**历史 1+1 声明面**，旧的开发专用行为仍保留：`OMO_INSTALL_FROM_LOCAL=1` 会使 `stage_sources` 从当前 checkout 的 `patches/omo-dsh/omo-agents-current/preset/` 复制 `agent.cordis.yml` 与 `preset.yml`，不再下载（安装器源码 27–35 行及 `stage_sources` 2787–2802 行）。该臂要求 checkout，不能用于 curl 一键引导，仅是历史升级/测试输入，不得用于安装或补充完整产品工件。

逐命令快速开始证据与“现象→原因→处理→恢复确认”见[使用说明与 FAQ](./user-guide_zh-CN.md)。dry-run 与发布的证据边界见[发布流程](./release-process_zh-CN.md)。
