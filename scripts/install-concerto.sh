#!/bin/sh
# install-concerto.sh — one-shot installer for the oh-my-opendsh Concerto Mode
# (协奏模式) persistent preset. Idempotent; sources pinned to the v0.3 tag by
# default. The same install can be done with a single curl one-liner — see
# docs/install-concerto.md.
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/linletian/oh-my-opendsh/v0.3/scripts/install-concerto.sh | sh
#   (or run from a checkout: sh scripts/install-concerto.sh)
#
# Options (env):
#   CONCERTO_TAG=<tag>       tag/branch to fetch the preset from; defaults to
#                            the alias line below (see docs/release-process §2)
#   DSH_HOME=/path           DSH home (defaults to $HOME/.dsh)
#   NO_PIAI=1                skip the llm-pi-ai settings section (point
#                            agentOptions at your own second route instead)
#   EXPLORE_PROVIDER / EXPLORE_MODEL
#                            override the explore route inside agentOptions
#   OMO_ALLOW_UNTESTED_DSH=1 dev-only override of the exact-pin gate (DP-1',
#                            ARB-4 D1-A): a NON-pin version installs anyway with
#                            a loud WARNING (development experiment — the support
#                            declaration stays '0.2.2-rc.2' ONLY and this run is
#                            covered by no compat `tested` row); the override is
#                            capped at TESTED_MAX below — even with it set, a
#                            version ABOVE TESTED_MAX is refused by name. Never
#                            set this for a real install.
#   OMO_INSTALL_FROM_LOCAL=1  (T7 batch 2, semantics CHANGED): together with
#     OMO_INSTALL_ARTIFACT it means "install THIS locally built artifact" — it no
#     longer stages preset sources out of the checkout on that face, and a
#     checkout/source path passed as the artifact is refused BY NAME. On the
#     legacy 1+1 declaration face (the historical upgrade input) it keeps its old
#     dev-only meaning below.
#   OMO_T7_FAIL_AT=pointer|pkg|links|patch  dev-only: inject a failure right after that
#     profile step so each reverse-order rollback point is testable.
#   OMO_T7_FAIL_ROLLBACK=<pointer|pkg|links|patch>  dev-only: make the ROLLBACK of that
#     step itself fail — the EACCES-on-restore shape — so the incomplete-rollback path
#     (status 2, scene preserved) is testable without root privileges.
#                            the preset sources from THIS checkout instead of
#                            fetching them from GitHub — lets the T11 fresh-
#                            install driver (B2) verify untagged changes end to
#                            end. Default path: ZERO behaviour change (GitHub tag).
#
# Requirements:
#   dsh 0.2.2-rc.2 EXACTLY is the ONLY supported version (DP-1', ARB-4 D1-A,
#   owner ruling 2026-12-10): every other version — in-range or beyond — is
#   REFUSED BY NAME before a single byte is written, and the refusal prints
#   the upgrade command `npm i -g @deepseek-ai/dsh@0.2.2-rc.2`. Supporting a
#   released-but-incompatible runtime (0.2.0-rc.x installs used to succeed
#   onto a host whose runtime is single-form-incompatible since T12b) was the
#   ARB-4 R1-2 blocker this decision closes.
#   The declaration face still needs python3 WITH PyYAML on PATH (pip install
#   pyyaml — macOS ships a python3 that has neither).
#   dsh < 0.2 stays REFUSED by name independently of the pin: 0.1.x
#   compatibility was dropped by ruling D17 (task book 四之二十二, commit
#   2323658); the filediscovery face this installer used to select for
#   MINOR==1 was deleted in P4.5-T13 because 0.2.x never reads
#   $DSH_HOME/.agent-presets/ off disk — an installer that still took that
#   leg would install nothing and say nothing.
set -eu

TAG="${CONCERTO_TAG:-v0.3}"
BASE="https://raw.githubusercontent.com/linletian/oh-my-opendsh/${TAG}"
D="${DSH_HOME:-${HOME}/.dsh}"
# The one install target (P4.5-T13: the two-face split is gone — only the
# declaration face remains, see the Requirements block above):
#   DECL_PATCH — declaration face (dsh >= 0.2): 0.2.x never reads
#                .agent-presets/ from disk. A preset only exists once it is
#                DECLARED as a row of a host composition, so the install target
#                is the web profile's patch file. Writing a preset directory on
#                0.2 would install nothing and say nothing.
DECL_PATCH="${D}/profiles/web/cordis.patch.yml"
SET="${D}/settings.yaml"

# TESTED_MAX — the OVERRIDE CEILING (DP-1', ARB-4 D1-A, owner ruling
# 2026-12-10: 裁定保留本常量为 override 上界，登记). Its former role as the
# tested-upper-bound gate is RETIRED — the default path no longer admits any
# version by range; it admits ONLY the exact pin below and refuses everything
# else BY NAME before any write. What survives of this constant is the ceiling
# of the OMO_ALLOW_UNTESTED_DSH=1 dev override: even with the override set, a
# version ABOVE TESTED_MAX is refused by name (the override never carries a
# version beyond the tested frontier). Same value, same compat `tested` row
# promise (T12b flip: pin and .omo/compat.yaml tested row moved together, and
# the DP-1' semantic change moved with them — never earlier, never later).
TESTED_MAX="0.2.2-rc.2"

# ---- install-shape pins (phase 6.5 T11-B1; plan §4.7, rulings 1/2/4) -------
# NEW_SHAPE_PIN_EXACT — the ONE version whose install renders the NEW declarative
# shape: explore child preset row FIRST, concerto row second; the delegation row
# carries {provider/toolName/agentPreset/agentOptions/maxDepth} with NO persona /
# toolFilter / backgroundMode; the concerto persona carries NO {{cwd}} suffix; the
# explore CHILD preset carries the persona (T4-B1: 模板由安装器按 shape 渲染，不新建
# 独立 yml 载体 — the persona text rides byte-for-byte from the legacy template's
# delegation row, §4.9 署名头不变) with tool-fs config EXPLICIT applyPatch:false
# (F-10), and the installer prints the boundary record at install time (apply_patch
# ABSENT by child-preset design; 1+1 has NO restriction owner, so Host global
# working_directory and bundle-global delegation tools stay VISIBLE — plan §4.7
# R2-H-3/R3-H-1; bundle open = named NOT SUPPORTED, bundle closed = delegation tools
# assert-absent — the B2 driver asserts, this installer states).
# Discriminator = the T1 Q-8 pinning (.omo/evidence/p65t1/q8-installer-probe.md):
# semver-shaped head AND the ORIGINAL STRING equals the pin — no range logic, no
# prefix matching ("0.2.2-rc.2+build" / "0.2.2-rc20" are NOT the pin).
# T12b-B1a (DP-1, 业主裁定 2026-12-08): the LEGACY shape is DELETED — the
# pin no longer SELECTS between two forms; child-preset is the ONLY form the
# installer can render.
# DP-1' (ARB-4 D1-A, 业主裁定 2026-12-10): the pin is now ALSO the support
# gate — head == pin installs silently (the tested combination); EVERY other
# version is refused by name BEFORE any write, with the upgrade command
# (npm i -g @deepseek-ai/dsh@<pin>), unless the dev override admits it below
# the TESTED_MAX ceiling with a loud WARNING. The old "in-bound non-pin
# installs with a warning" auto-allow arm is RETIRED — it wrote a known-
# incompatible single-form child-preset onto 0.2.0-rc.x hosts (ARB-4 R1-2).
# Face pins: tests/omo-agents/installer-declaration-face.test.ts (T33 arm) +
# c41/c41.1 in scripts/verify-concerto-static.mjs (mirror truth table).
NEW_SHAPE_PIN_EXACT="0.2.2-rc.2"
OMO_INSTALL_SHAPE=""

# F3 (PR #1 review): route overrides are written into agentOptions verbatim —
# reject anything that is not a YAML-safe identifier loudly, instead of
# emitting a broken composition.
for v in "${EXPLORE_PROVIDER:-}" "${EXPLORE_MODEL:-}"; do
  if [ -n "$v" ] && ! printf '%s' "$v" | grep -qE '^[a-zA-Z0-9._-]+$'; then
    echo "error: EXPLORE_PROVIDER / EXPLORE_MODEL must match ^[a-zA-Z0-9._-]+\$ (got '$v')" >&2
    exit 1
  fi
done

need() { command -v "$1" >/dev/null 2>&1 || { echo "error: missing $1" >&2; exit 1; }; }
need curl

# Version gate: dsh >= 0.2 never reads $DSH_HOME/.agent-presets/ from disk —
# presets are DECLARED, not file-discovered — so below that line there is no
# install face this installer can honestly offer. The old `MINOR==1 →
# filediscovery` leg was deleted in P4.5-T13 (ruling D17, commit 2323658:
# 0.1.x compatibility dropped); what remains is one comparison and one named
# refusal — refuse loudly, never drop a preset into a directory this dsh will
# never load, and never guess a face when the version is unreadable.
DSH_VER=""
if command -v dsh >/dev/null 2>&1; then
  DSH_VER="$(dsh --version 2>/dev/null | head -n 1 || true)"
fi
DSH_MAJOR="$(printf '%s\n' "$DSH_VER" | sed -n 's/^[^0-9]*\([0-9][0-9]*\)\.\([0-9][0-9]*\).*/\1/p')"
DSH_MINOR="$(printf '%s\n' "$DSH_VER" | sed -n 's/^[^0-9]*\([0-9][0-9]*\)\.\([0-9][0-9]*\).*/\2/p')"
if [ -z "$DSH_MAJOR" ] || [ -z "$DSH_MINOR" ]; then
  echo "error: cannot detect dsh version — dsh is missing from PATH or 'dsh --version' did not report a MAJOR.MINOR (got '${DSH_VER:-<empty>}')." >&2
  echo "error: install dsh (>= 0.2) first, then re-run this installer." >&2
  exit 1
fi
if [ "$DSH_MAJOR" -gt 0 ] || [ "$DSH_MINOR" -ge 2 ]; then
  DSH_FACE="declaration"
else
  echo "error: unsupported dsh version '${DSH_VER}' — dsh < 0.2 is NOT supported: 0.1.x compatibility was dropped by ruling D17 (presets must be DECLARED; 0.1.x file-discovered installs would materialize files no runtime reads). Install dsh >= 0.2 (the D7 pin) and re-run." >&2
  exit 1
fi

# ---- DP-1' exact-pin version gate (ARB-4 D1-A, 业主裁定 2026-12-10; ARB-4/
# INDEX.md §4 D1) --------------------------------------------------------------
# The lower gate above only extracts MAJOR.MINOR — it files 0.2.1-rc.5 and
# 0.2.0-rc.2 on the SAME side (">= 0.2"). Under the old tested-RANGE regime
# that was tolerable next to an upper bound; under DP-1' the default path has
# no range at all: the ONLY version it installs is the exact pin, and every
# other version — 0.2.0-rc.1, 0.2.0-rc.2, 0.2.1-*, 0.2.2-rc.1, 0.2.2 stable,
# anything beyond — is refused BY NAME before a single byte is written, with
# the upgrade command printed (existing users on 0.2.0-rc.2 must be told how
# to reach the supported runtime, not left with a dead end).
# The truth table, pinned by T33 in tests/omo-agents/installer-declaration-
# face.test.ts and mirrored by c41 in scripts/verify-concerto-static.mjs:
#   detected == NEW_SHAPE_PIN_EXACT (semver-shaped) → INSTALL, silent
#   non-pin, no override                              → REFUSE by name + npm
#        i -g @deepseek-ai/dsh@<pin>; zero writes
#   non-pin + OMO_ALLOW_UNTESTED_DSH=1, <= TESTED_MAX
#       → INSTALL + loud dev-experiment WARNING (support declaration unchanged)
#   non-pin + OMO_ALLOW_UNTESTED_DSH=1, > TESTED_MAX
#       → REFUSE by name (the override ceiling is absolute; zero writes)
#   dsh < 0.2 / unreadable version                   → REFUSE (lower gate, kept)
# The old 界内自动放行 (in-range auto-allow) and the TESTED_MAX upper-bound
# semantics are RETIRED with this ruling — the comparator below now answers
# only the override-ceiling question. The refusal is BY NAME (version +
# supported pin + upgrade command) and lands BEFORE any download, directory,
# or file — a refused run writes nothing.
# F-11 INTENT REGISTER (behaviour lands in the T11 overlay, NOT here — this
# comment adds no behaviour): when a new runtime turns the native agent-team /
# tool-agent-team rows hostile, the T11 installer overlay disables or isolates
# them (native-team disable / per-team isolation), and the pin/ceiling move
# only with the compat `tested` row — never before.
# >>> TESTED-MAX-CMP-FUNCS-BEGIN (T33 sources this block verbatim via sh -s) >>>
_ver_digits() { case "$1" in ''|*[!0-9]*) return 1 ;; *) return 0 ;; esac; }
_ver_head() { # <version> — first digit-starting field: 'dsh 0.2.0-rc.2' → '0.2.0-rc.2'
  printf '%s' "$1" | sed -e 's/^[^0-9]*//' -e 's/[[:space:]].*$//'
}
# _ver_mmp <core> — echo "MAJOR MINOR PATCH", each field a plain integer:
# missing fields pad to 0 ("0.2" → "0 2 0"), so the caller's word-split of
# the output ALWAYS yields exactly three fields. A non-digit field is echoed
# verbatim and REFUSED by the caller's digit check — the guard fails closed.
# A core with more than two dots keeps the first triple's tail semantics:
# "0.2.0.1" answers PATCH=1 — garbage npm will not produce, and the refusal
# of a non-numeric version (T14) is the lower gate's job, not this one's.
_ver_mmp() {
  local _n1 _n2 _n3
  case "$1" in
    *.*.*) _n1="${1%%.*}"; _n2="${1#*.}"; _n2="${_n2%%.*}"; _n3="${1##*.}" ;;
    *.*)   _n1="${1%%.*}"; _n2="${1#*.}"; _n3="0" ;;
    *)     _n1="$1"; _n2="0"; _n3="0" ;;
  esac
  printf '%s %s %s' "$_n1" "$_n2" "$_n3"
}
# _pre_cmp <A> <B> — both prerelease strings NON-EMPTY; echo -1|0|1 per the
# semver identifier walk (digit run < text run; shorter < longer on prefix).
_pre_cmp() {
  local _ia _ib _ra _rb
  _ia="${1%%.*}"; _ra="${1#*.}"; [ "$_ra" = "$1" ] && _ra=""
  _ib="${2%%.*}"; _rb="${2#*.}"; [ "$_rb" = "$2" ] && _rb=""
  if [ "$_ia" != "$_ib" ]; then
    if _ver_digits "$_ia" && _ver_digits "$_ib"; then
      [ "$_ia" -gt "$_ib" ] && { echo 1; return; }
      echo -1; return
    fi
    _ver_digits "$_ia" && { echo -1; return; }   # digit run sorts BEFORE text
    _ver_digits "$_ib" && { echo 1; return; }
    # F (p65t0-b3): pin LC_ALL=C LOCALLY (subshell scope) for this text run.
    # `[ ... < ... ]` sorts via the shell's collation; under e.g. en_US.UTF-8
    # that is NOT byte order and could flip alpha/beta/rc ordering. A subshell
    # assignment confines C collation to this comparison alone, not the shell's
    # own order; `[` is a POSIX regular builtin, so a prefix stays local too.
    ( LC_ALL=C; [ "$_ia" '<' "$_ib" ] ) && { echo -1; return; } # ASCII (alpha < beta < rc)
    echo 1; return
  fi
  if [ -z "$_ra" ] && [ -z "$_rb" ]; then echo 0; return; fi
  [ -z "$_ra" ] && { echo -1; return; }   # fewer identifiers LOSE on a prefix
  [ -z "$_rb" ] && { echo 1; return; }
  _pre_cmp "$_ra" "$_rb"
}
# dsh_ver_cmp <A> <B> — echo -1|0|1 (A<B, equal, A>B) under the semantics
# above; exit 2 on a version with no parseable MAJOR(.MINOR(.PATCH)) core.
dsh_ver_cmp() {
  local _ha _hb _ca _cb _ab _bb _f
  _ha="$(_ver_head "$1")"; _hb="$(_ver_head "$2")"
  [ -n "$_ha" ] || { printf 'dsh_ver_cmp: no digit core in %s\n' "$1" >&2; return 2; }
  [ -n "$_hb" ] || { printf 'dsh_ver_cmp: no digit core in %s\n' "$2" >&2; return 2; }
  _ca="${_ha%%-*}"; _cb="${_hb%%-*}"
  _ab="$(_ver_mmp "$_ca")"; _bb="$(_ver_mmp "$_cb")"
  # shellcheck disable=SC2086 # _ver_mmp emits exactly three integer fields
  set -- $_ab $_bb
  # args now: $1-$3 = A's core triple, $4-$6 = B's — all plain integers or a
  # verbatim non-digit field, which the digit check below REFUSES (fail-closed).
  for _f in "$1" "$2" "$3" "$4" "$5" "$6"; do
    _ver_digits "$_f" || { printf 'dsh_ver_cmp: non-numeric core field %s (from %s vs %s)\n' "$_f" "$_ha" "$_hb" >&2; return 2; }
  done
  if [ "$1" -gt "$4" ]; then echo 1; return; fi
  if [ "$1" -lt "$4" ]; then echo -1; return; fi
  if [ "$2" -gt "$5" ]; then echo 1; return; fi
  if [ "$2" -lt "$5" ]; then echo -1; return; fi
  if [ "$3" -gt "$6" ]; then echo 1; return; fi
  if [ "$3" -lt "$6" ]; then echo -1; return; fi
  _ca="${_ha#*-}"; [ "$_ca" = "$_ha" ] && _ca=""
  _cb="${_hb#*-}"; [ "$_cb" = "$_hb" ] && _cb=""
  if [ -z "$_ca" ] && [ -z "$_cb" ]; then echo 0; return; fi
  # RULING (主线程, plan phase6.5-tasks.md §T0 完成判定「正例（0.2.0 通过）」):
  # equal core triple + A is a STABLE release → 0, not 1. TESTED_MAX bounds
  # the tested triple INCLUSIVELY, so the stable release of B's own triple
  # sits ON the bound and the gate's `-gt 0` test lets it install. A higher
  # prerelease of that triple (0.2.2-rc.3 vs 0.2.2-rc.2 on today's bound) is
  # NOT this arm — both sides carry prereleases there and _pre_cmp answers 1 → refuse.
  # The rule is guard-directional (A=detected, B=TESTED_MAX): a prerelease
  # facing a release of the same triple still answers -1 on the next line.
  [ -z "$_ca" ] && { echo 0; return; }   # same triple: release sits ON the bound
  [ -z "$_cb" ] && { echo -1; return; }  # prerelease still sits below a release
  _pre_cmp "$_ca" "$_cb"
}
# <<< TESTED-MAX-CMP-FUNCS-END <<<
# DP-1' DECISION BODY (ARB-4 D1-A). ONE head extraction — the q8 discriminator
# (.omo/evidence/p65t1/q8-installer-probe.md): semver-shaped head AND the
# ORIGINAL STRING equals the pin; no range logic, no prefix matching
# ("0.2.2-rc.2+build" / "0.2.2-rc20" are NOT the pin) — then four arms:
#   1. head == pin (semver-shaped)          → install, SILENT (the tested combo)
#   2. non-pin + override, <= TESTED_MAX   → install + loud dev-experiment WARNING
#   3. non-pin + override, >  TESTED_MAX   → refuse by name (ceiling absolute)
#   4. non-pin, no override                → refuse by name + upgrade command
# The override against the EXACT pin is a harmless no-op — arm 1 fires first
# and the pin installs silently either way; the override only ever admits
# non-pin versions below the ceiling, and it never changes the shape: the
# child-preset form is the ONLY form the installer renders (legacy renderer
# deleted, T12b-B1a/DP-1).
OMO_SHAPE_HEAD="$(printf '%s' "$DSH_VER" | sed -e 's/^[^0-9]*//' -e 's/[[:space:]].*$//')"
OMO_GUARD_BYPASSED=""
if [ "$OMO_SHAPE_HEAD" = "$NEW_SHAPE_PIN_EXACT" ]; then
  # Arm 1 — the exact pin. The semver-shape test keeps the pin honest if the
  # pin itself is ever re-spelled; semver.valid(v)!==null && v === pin, shell.
  if printf '%s' "$OMO_SHAPE_HEAD" | grep -qE '^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$'; then
    OMO_INSTALL_SHAPE="child-preset"
  else
    echo "error: shape pin '$NEW_SHAPE_PIN_EXACT' matched but the detected version head '$OMO_SHAPE_HEAD' is not semver-shaped — refusing, nothing has been written." >&2
    exit 1
  fi
elif [ "${OMO_ALLOW_UNTESTED_DSH:-}" = "1" ]; then
  # Arm 2/3 — dev override. It lifts the exact-pin gate for versions UP TO
  # TESTED_MAX (the override ceiling — 裁定保留 TESTED_MAX 为 override 上界) and
  # nothing beyond; every version it admits installs the single child-preset
  # shape LOUDLY, warned BY NAME, support declaration unchanged. The old
  # 界内/越界 distinction is retired: the override is ONE dev arm with ONE
  # ceiling question, answered by the prerelease-aware comparator above.
  # NOTE (F4b/INFO-1): semver build metadata 不构成 pin 差异 — '0.2.2-rc.2+build'
  # is NON-PIN by head-exactness and fails closed through this arm; the 'above
  # TESTED_MAX' wording is the comparator's conservative answer, the refusal stands.
  _UB_CMP="$(dsh_ver_cmp "$DSH_VER" "$TESTED_MAX")" || {
    echo "error: cannot compare dsh version '${DSH_VER}' against TESTED_MAX=${TESTED_MAX} — refusing, nothing has been written." >&2
    exit 1
  }
  if [ "$_UB_CMP" -gt 0 ]; then
    echo "error: dsh version '${DSH_VER}' is above TESTED_MAX=${TESTED_MAX} — even OMO_ALLOW_UNTESTED_DSH=1 never carries a version past the override ceiling. Supported: exactly '${NEW_SHAPE_PIN_EXACT}' — npm i -g @deepseek-ai/dsh@${NEW_SHAPE_PIN_EXACT}. Nothing has been written." >&2
    exit 1
  fi
  OMO_GUARD_BYPASSED=1
  OMO_INSTALL_SHAPE="child-preset"
  echo "WARNING: OMO_ALLOW_UNTESTED_DSH=1 — untested dsh, dev override: installing '${DSH_VER}' on the child-preset shape WITHOUT an exact-pin test. The ONLY supported version is the exact pin '${NEW_SHAPE_PIN_EXACT}' and this run is covered by NO compat 'tested' row — Dev-only, not a tested combination; the support declaration is unchanged. Ceiling honoured: TESTED_MAX=${TESTED_MAX}. ACTION for a supported install: npm i -g @deepseek-ai/dsh@${NEW_SHAPE_PIN_EXACT} and rerun WITHOUT the override."
else
  # Arm 4 — NON-PIN without the override: REFUSE BY NAME, BEFORE any download,
  # directory, or file (zero-write contract, same as T7/T8/T14). The message
  # carries version + supported version + the upgrade command, because the
  # existing public sits on 0.2.0-rc.2 and a bare refusal would strand it.
  echo "error: unsupported dsh version '${DSH_VER}' — this installer supports ONLY the exact version '${NEW_SHAPE_PIN_EXACT}' (the tested pin, the 'tested' row of .omo/compat.yaml; 0.2.0-rc.x, 0.2.1-*, 0.2.2-rc.1 and 0.2.2-stable are NOT supported — their runtimes are incompatible with the single-form child-preset composition since T12b). Upgrade first: npm i -g @deepseek-ai/dsh@${NEW_SHAPE_PIN_EXACT} (verify with 'dsh --version'), then re-run. DEVELOPMENT EXPERIMENT only: OMO_ALLOW_UNTESTED_DSH=1 installs anyway with a loud WARNING, never above TESTED_MAX=${TESTED_MAX}. Nothing has been written." >&2
  exit 1
fi
echo "==> detected dsh ${DSH_VER} — install face: ${DSH_FACE}"
echo "==> install shape: ${OMO_INSTALL_SHAPE} (supported pin: ${NEW_SHAPE_PIN_EXACT}, override ceiling TESTED_MAX=${TESTED_MAX})"

# ---- P7-T7 批1: the COMPLETE-PRODUCT artifact path (OMO_INSTALL_ARTIFACT) ----
# 默认交付形态 = 完整产品（P7-T7 产出 1 / 计划 §5.2）：生产文件只有经校验的发布工件
# 一个来源，解包到用户级安装根。下面的 1+1 声明式安装保留不动，但它的角色已经变成
# **历史升级输入**（T7 批2/批3 的迁移、去重与清理对象），不再是默认交付面。
# 批1 = 来源与闭包校验面：写盘前预检 → 解包 → 逐文件 sha256 → 冻结依赖核对 →
# vendor 链接解析 → 四插件 exports["."] 解析；通过后打印「校验通过 + 安装根就绪」
# 即止。**不写 profile、不注册插件、不清理 1+1、不做备份/回滚**（= 批2），
# 所以这一段可独立测试、独立回滚（失败只删自己的 staging 目录）。
# 安装根决策（登记理由）：OMO_INSTALL_ROOT 覆盖，默认 $HOME/.omo/opendsh
#   1) 必须在 $DSH_HOME 之外：profiles/、settings.yaml、.credentials.yaml 归 dsh 所有，
#      产品树混进去 ⇒ 卸载边界不可分离，批2 的逆序回滚也无法整树撤销；
#   2) 必须在 checkout / 验收驱动之外：计划 §5.2 第 2 条禁止从 checkout 补装生产文件；
#   3) 用户级、跨 dsh 版本稳定；其下 releases/<version>-<candidate short sha> 一个候选
#      一个不可变目录，为 T8（安装根独立化、LSP/ast-grep 可运行性）与 T9（工件隔离
#      fresh-install 驱动）提供唯一挂载点。
if [ -n "${OMO_INSTALL_ARTIFACT:-}" ]; then
  ARTIFACT_PATH="${OMO_INSTALL_ARTIFACT}"
  ARTIFACT_MANIFEST="${OMO_INSTALL_MANIFEST:-${ARTIFACT_PATH}.manifest.json}"
  # ── OMO_INSTALL_FROM_LOCAL 语义改造（T7 批2 第 5 条）───────────────────────
  # 旧语义 = 「从当前 checkout 复制 preset 源码到 profile」；那正是被裁定淘汰的
  # 「从 checkout 补装产品文件」（计划 §5.2 第 2 条）。工件面下它只保留一个含义：
  # **安装这个工件**（本地构建的 .omo/dist 工件即合法输入）。任何旧语义输入——
  # 工件位置其实是 checkout 里的目录 / patches 下的源码——一律具名拒绝。
  # 1+1 声明面（下方历史升级输入）的 FROM_LOCAL 行为不变，仍归历史升级路径使用。
  # T7-9 (R2-F1): OMO_ROOT is assigned BEFORE _t7_fail is ever callable. The
  # refusal line names the install root; a refusal raised before the assignment
  # died on "OMO_ROOT: unbound variable" under set -u, so the honest message
  # vanished and the status came from the shell, not from the installer.
  OMO_ROOT_RAW="${OMO_INSTALL_ROOT:-${HOME}/.omo/opendsh}"
  _t7_fail() {
    echo "error: $*" >&2
    # 批8 (R1-R3-02): the zero-change sentence must match the OBSERVED state of the root. The
    # old text asserted the root "does not even exist", which was only true for a caller that
    # never created one — an arm that pre-creates OMO_INSTALL_ROOT (or a re-run over an existing
    # root) was told something the bytes on disk contradicted. Both branches keep the
    # "nothing has been written" needle the T7 face asserts; the no-root wording is unchanged.
    if [ -e "$OMO_ROOT_RAW" ]; then
      echo "error: nothing has been written by this run — the install root ${OMO_ROOT_RAW} already existed when this run started and this run left it untouched (no release tree, no staging directory created by this run)." >&2
    else
      echo "error: nothing has been written — the install root ${OMO_ROOT_RAW} does not even exist yet at this stage." >&2
    fi
    exit 1
  }
  if [ -d "$ARTIFACT_PATH" ]; then
    _t7_fail "OMO_INSTALL_ARTIFACT is a DIRECTORY (${ARTIFACT_PATH}) — pointing the installer at a checkout / source tree is the RETIRED OMO_INSTALL_FROM_LOCAL semantics: it copied preset sources out of a working copy. The complete-product face takes ONE built artifact (.tar.gz + .manifest.json) built by scripts/build-release-artifact.mjs (locally: .omo/dist/…)"
  fi
  if [ "${OMO_INSTALL_FROM_LOCAL:-0}" = "1" ]; then
    case "$ARTIFACT_PATH" in
      */patches/*|*/plugins/*)
        _t7_fail "OMO_INSTALL_FROM_LOCAL=1 with OMO_INSTALL_ARTIFACT=${ARTIFACT_PATH} looks like old-semantics input (a path inside patches/ or plugins/): the flag no longer stages files out of a checkout. Pass the built artifact itself, e.g. .omo/dist/oh-my-opendsh-<version>-<candidate>.tar.gz"
        ;;
    esac
    echo "==> OMO_INSTALL_FROM_LOCAL=1 in the artifact face means: install THIS artifact — no checkout copy, no source staging (the retired semantics is refused by name above)"
  fi
  _t7_real() { # canonical absolute path; the target may not exist yet
    realpath -m -- "$1" 2>/dev/null || readlink -f -- "$1" 2>/dev/null \
      || python3 -c 'import os,sys; print(os.path.abspath(os.path.normpath(sys.argv[1])))' "$1" 2>/dev/null
  }
  # T2 裁定（DECISIONS-DRAFT ⑤，PRE-2 实测清单）：curl/python3/PyYAML 保留为显式辅助
  # 依赖并统一版本预检；Node/pnpm 是运行前置，本安装器只做**存在性预检**，
  # 永不代跑 install（B2-11 裁定②：工件自带具体化 node_modules 即终态）。
  T7_FLOOR_NODE=24.0.0
  T7_FLOOR_PNPM=9.0.0
  T7_FLOOR_PY=3.9.0
  T7_FLOOR_PYYAML=6.0.0
  T7_FLOOR_CURL=7.66.0
  T7_TESTED_DEPS='curl 8.18.0 / python3 3.14.4 / PyYAML 6.0.3 / Node 24.19.0 / pnpm 11.9.0 (PRE-2 measured)'
  # T7-8: the install-root boundary is decided on the CANONICAL absolute path,
  # before any write. A relative root makes the boundary depend on the caller's
  # cwd, and a ".." component could hop out of $DSH_HOME after the check passed.
  case "$OMO_ROOT_RAW" in
    /*) ;;
    *) _t7_fail "OMO_INSTALL_ROOT='${OMO_ROOT_RAW}' is not an absolute path — refusing: the boundary (outside DSH_HOME, outside the checkout, outside the caller's cwd) is only decidable on a canonical absolute path" ;;
  esac
  case "/${OMO_ROOT_RAW}/" in
    */../*) _t7_fail "OMO_INSTALL_ROOT='${OMO_ROOT_RAW}' carries a '..' component — refusing for the same reason (the boundary must be decidable before anything is written)" ;;
  esac
  OMO_ROOT="$(_t7_real "$OMO_ROOT_RAW")"
  [ -n "$OMO_ROOT" ] || _t7_fail "OMO_INSTALL_ROOT='${OMO_ROOT_RAW}' cannot be normalized to an absolute path — refusing to decide the boundary on an unresolvable path"
  if [ "$OMO_ROOT" != "$OMO_ROOT_RAW" ]; then
    echo "==> install root normalized (T7-8): ${OMO_ROOT_RAW} -> ${OMO_ROOT}"
  fi
  D_REAL="$(_t7_real "$D")"; PWD_REAL="$(_t7_real "$PWD")"; HOME_REAL="$(_t7_real "$HOME")"
  echo "==> install mode: COMPLETE PRODUCT from a release artifact (OMO_INSTALL_ARTIFACT=${ARTIFACT_PATH})"
  echo "    the 1+1 declaration path below is the LEGACY upgrade input (migration + cleanup = batch 2/3), not the default delivery face"
  _t7_ver_ge() { # <detected> <floor> — dotted numeric compare of the first three fields
    _i=1
    while [ "$_i" -le 3 ]; do
      _x="$(printf '%s\n' "$1" | cut -s -d. -f"$_i")"; _y="$(printf '%s\n' "$2" | cut -s -d. -f"$_i")"
      case "$_x" in ''|*[!0-9]*) _x=0 ;; esac
      case "$_y" in ''|*[!0-9]*) _y=0 ;; esac
      if [ "$_x" -gt "$_y" ]; then return 0; fi
      if [ "$_x" -lt "$_y" ]; then return 1; fi
      _i=$((_i + 1))
    done
    return 0
  }
  # ── 写盘前预检（全部在 mkdir 之前完成，计划 §5.2 第 1 条）────────────────
  need mktemp
  need sed
  need cut
  need python3
  PYV="$(python3 -c 'import sys; print("%d.%d.%d" % sys.version_info[:3])' 2>/dev/null || true)"
  [ -n "$PYV" ] && _t7_ver_ge "$PYV" "$T7_FLOOR_PY" \
    || _t7_fail "python3 >= ${T7_FLOOR_PY} required for the artifact verification core (found '${PYV:-none}'; floor ${T7_FLOOR_PY}, tested 3.14.4 — T2 ruling keeps python3 a declared auxiliary dependency)"
  PYY="$(python3 -c 'import yaml; print(getattr(yaml,"__version__",""))' 2>/dev/null || true)"
  [ -n "$PYY" ] && _t7_ver_ge "$PYY" "$T7_FLOOR_PYYAML" \
    || _t7_fail "PyYAML >= ${T7_FLOOR_PYYAML} required (pip install pyyaml; found '${PYY:-none}', tested 6.0.3) — T2 ruling keeps PyYAML a declared auxiliary dependency of this installer"
  CURLV="$(curl --version 2>/dev/null | head -n 1 | sed -n 's/[^0-9]*\([0-9][0-9.]*\).*/\1/p')"
  [ -n "$CURLV" ] && _t7_ver_ge "$CURLV" "$T7_FLOOR_CURL" \
    || _t7_fail "curl >= ${T7_FLOOR_CURL} required (found '${CURLV:-unreadable}', tested 8.18.0) — the引导 path and the release-notes fetch both ride curl (T2 ruling: declared auxiliary dependency)"
  NODEV=""
  if command -v node >/dev/null 2>&1; then NODEV="$(node --version 2>/dev/null | head -n 1)"; fi
  NODEV_NUM="$(printf '%s' "${NODEV:-}" | sed -n 's/^v*\([0-9][0-9.]*\).*/\1/p')"
  [ -n "$NODEV_NUM" ] || _t7_fail "node is missing from PATH — the product runs on Node (floor ${T7_FLOOR_NODE}, tested 24.19.0). This installer never installs Node for you; the artifact also ships its dependency closure, so there is nothing to 'npm install'."
  _t7_ver_ge "$NODEV_NUM" "$T7_FLOOR_NODE" || _t7_fail "node ${NODEV} is below the supported floor ${T7_FLOOR_NODE} (tested 24.19.0) — upgrade Node before installing the complete product"
  PNPMV=""
  if command -v pnpm >/dev/null 2>&1; then PNPMV="$(pnpm --version 2>/dev/null | head -n 1)"; fi
  PNPMV_NUM="$(printf '%s' "${PNPMV:-}" | sed -n 's/^\([0-9][0-9.]*\).*/\1/p')"
  [ -n "$PNPMV_NUM" ] || _t7_fail "pnpm is missing from PATH — declared prerequisite of the supported environment (floor ${T7_FLOOR_PNPM}, tested 11.9.0). The only package-manager invocation anywhere in this installer is the version probe pnpm --version; there is NO install/update call of any kind (no pnpm install, no npm install, no yarn add) — the artifact ships its dependency closure (B2-11 ruling)."
  _t7_ver_ge "$PNPMV_NUM" "$T7_FLOOR_PNPM" || _t7_fail "pnpm ${PNPMV} is below the declared floor ${T7_FLOOR_PNPM} (tested 11.9.0) — presence-checked here, never invoked"
  echo "==> preflight (T2 ruling declared auxiliary set; ${T7_TESTED_DEPS}):"
  echo "    dsh     ${DSH_VER}  exact pin ${NEW_SHAPE_PIN_EXACT} (already enforced by DP-1' above) OK"
  echo "    node    ${NODEV}  floor ${T7_FLOOR_NODE} · tested 24.19.0 — runtime prerequisite, never installed by this installer  OK"
  echo "    pnpm    ${PNPMV}  floor ${T7_FLOOR_PNPM} · tested 11.9.0 — probed by 'pnpm --version' only; that probe is the ONLY package-manager call this installer makes, and there is no install/update call (B2-11: the artifact ships its closure)  OK"
  echo "    curl    ${CURLV}  floor ${T7_FLOOR_CURL} · tested 8.18.0  OK"
  echo "    python3 ${PYV}  floor ${T7_FLOOR_PY} · tested 3.14.4  OK"
  echo "    PyYAML  ${PYY}  floor ${T7_FLOOR_PYYAML} · tested 6.0.3  OK"
  # ── 工件来源预检：存在性 + manifest 同名在册 ─────────────────────────────
  [ -f "$ARTIFACT_PATH" ] || _t7_fail "OMO_INSTALL_ARTIFACT points at '${ARTIFACT_PATH}' which is not a readable regular file — pass the path of a release artifact (.tar.gz) from a GitHub Release / .omo/dist build; the installer never builds or fetches product files itself"
  [ -f "$ARTIFACT_MANIFEST" ] || _t7_fail "no manifest next to the artifact: expected '${ARTIFACT_MANIFEST}' (or set OMO_INSTALL_MANIFEST) — an artifact without its manifest has no verifiable closure and is not installable"
  # ── 安装根预检：位置边界先于任何写盘 ─────────────────────────────────────
  case "$OMO_ROOT" in
    ''|'/'|"$HOME"|"$HOME_REAL"|'.') _t7_fail "OMO_INSTALL_ROOT is '${OMO_ROOT_RAW}' (canonical ${OMO_ROOT}) — refusing: the install root must be a dedicated directory below the user's home (default \$HOME/.omo/opendsh)" ;;
  esac
  case "$OMO_ROOT/" in
    "$D_REAL/"*) _t7_fail "the install root '${OMO_ROOT}' (canonical) sits inside \$DSH_HOME ($D_REAL) — dsh owns that tree (profiles/, settings.yaml, .credentials.yaml); product files must stay outside it so uninstall/rollback can revoke the whole tree (reason 1 above)" ;;
  esac
  [ "$OMO_ROOT" = "$PWD_REAL" ] && _t7_fail "the install root equals the current directory (${PWD_REAL}) — a checkout (or any directory you are standing in) must not receive production files (plan §5.2 item 2)"
  # ── P7-T9 批6 (SEC-4 形态): bundle 预检，先于任何写盘 ──────────────────────
  # 声明路径早就对 bundle 表态：profiles/web/package.json 不在册 web-app 时具名拒绝
  # (本文件 2833+)，并写明 "bundle OPEN = NOT SUPPORTED on this line" (2897)。
  # 工件路径此前完全不评估 bundle：一个声明了模板对之外 bundle（即带来
  # subagent_codex/subagent_claude_code 委派工具的那类）的 profile，能一路走到解包写盘。
  # 这里补上写盘前具名拒绝：只放行内置模板对 @deepseek-ai/dsh-base + @deepseek-ai/dsh-web-app，
  # 其余一律 _t7_fail（它自己追加 "nothing has been written" 的零改动证明行）。
  if ! T7_BUNDLE_REFUSE="$(PROF_PKG="$D/profiles/web/package.json" python3 - <<'PYBUNDLE'
import json
import os
import sys

path = os.environ['PROF_PKG']
TEMPLATE = {'@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'}
try:
    with open(path, encoding='utf-8') as f:
        doc = json.load(f)
except FileNotFoundError:
    # No profile package yet: the first boot writes the built-in template pair,
    # which is exactly the supported (bundle-CLOSED-for-delegation) face.
    sys.exit(0)
except (OSError, ValueError):
    # An unreadable profile package is the DECLARATION path's refusal to make;
    # this pre-check must not invent a second, different verdict for it.
    sys.exit(0)
bundles = ((doc.get('dsh') or {}).get('profile') or {}).get('bundles') if isinstance(doc, dict) else None
if isinstance(bundles, list):
    extra = [b for b in bundles if not isinstance(b, str) or b not in TEMPLATE]
    if extra:
        print(
            'the web profile %s declares bundle(s) outside the built-in template pair %s: %s '
            '— bundle OPEN is NOT SUPPORTED on the artifact line: this line ships no restriction '
            'owner for bundle-global delegation tools (subagent_codex/subagent_claude_code). '
            'Remove those entries (keep only the template pair) or install through the plugin '
            'line instead.' % (path, sorted(TEMPLATE), json.dumps(extra, ensure_ascii=False)))
        sys.exit(1)
sys.exit(0)
PYBUNDLE
)" ; then
    _t7_fail "${T7_BUNDLE_REFUSE:-the bundle pre-check could not be evaluated}"
  fi

  # ── 解包 + 闭包校验（失败 ⇒ 只删自己的 staging，安装根不留半套）──────────
  T7_ROOT_PRE=absent
  if [ -e "$OMO_ROOT" ]; then T7_ROOT_PRE=present; fi
  mkdir -p "${OMO_ROOT}/.staging"
  T7_STAGE="$(mktemp -d "${OMO_ROOT}/.staging/art-XXXXXX")"
  trap 'rm -rf "${T7_STAGE:-}" 2>/dev/null || true' EXIT
  # Sweep = remove our staging dir, then the (now empty) scaffolding, then an
  # install root THIS run created — a failed verification never leaves litter.
  _t7_sweep() { rm -rf "$T7_STAGE"; rmdir "${OMO_ROOT}/.staging" 2>/dev/null || true; if [ "$T7_ROOT_PRE" = absent ]; then rmdir "$OMO_ROOT" 2>/dev/null || true; fi; }
  T7_SCRIPTS="$(mktemp -d)"
  cat > "${T7_SCRIPTS}/verify.py" <<'PYVERIFY'
"""P7-T7 batch 1 — artifact source + closure verification (B2-11 behaviour)."""
import gzip
import hashlib
import io
import json
import os
import sys
import tarfile

mode, artifact, manifest_path, root, tree = sys.argv[1:6]
CHECK_ONLY = (mode == 'check-only')
stage = tree  # verify: the staging dir to unpack into; check-only: the installed tree
PROBLEMS = []


def fail(msg):
    PROBLEMS.append(msg)


def die(msg):
    print("error: %s" % msg, file=sys.stderr)
    print("error: nothing has been written to the install root (%s): the staging dir is removed, releases/ is untouched." % root, file=sys.stderr)
    sys.exit(1)


def read_bytes(path):
    with open(path, 'rb') as f:
        return f.read()


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def rel_digest_tree(base):
    """Byte-for-byte the builder's own digest over a materialized store entry:
    sorted relative paths, each fed as name + NUL + bytes."""
    names = []
    for dirpath, dirnames, filenames in os.walk(base):
        dirnames.sort()
        for fn in filenames:
            names.append(os.path.relpath(os.path.join(dirpath, fn), base))
    names.sort()
    h = hashlib.sha256()
    for n in names:
        h.update(n.encode('utf-8'))
        h.update(b'\0')
        h.update(read_bytes(os.path.join(base, n)))
    return h.hexdigest(), len(names)


try:
    with open(manifest_path, encoding='utf-8') as f:
        man = json.load(f)
except (OSError, ValueError) as e:
    die("manifest: cannot read/parse %s: %s: %s — an artifact without a readable manifest has no verifiable closure and is not installable" % (manifest_path, e.__class__.__name__, e))
if not isinstance(man, dict):
    die("manifest: %s is not a JSON object — refusing" % manifest_path)
for key in ('schema', 'product', 'source', 'counts', 'artifact', 'artifactSha256', 'tarSha256', 'files', 'closure'):
    if key not in man:
        die('manifest: required key "%s" is absent — this is not a release manifest this installer can verify' % key)

rec_artifact = str(man['artifact'])
if not CHECK_ONLY and os.path.basename(artifact) != rec_artifact:
    fail("artifact identity: the file on disk is %s but the manifest describes %s — these bytes and this manifest do not belong together" % (os.path.basename(artifact), rec_artifact))
src = man['source'] if isinstance(man['source'], dict) else {}
commit = str(src.get('commit') or '')
short = str(src.get('shortCommit') or '')
if len(commit) != 40 or any(c not in '0123456789abcdef' for c in commit):
    fail("manifest.source.commit: %r is not a 40-hex commit id — the artifact is not bound to a candidate commit, so nothing about its closure can be certified" % (src.get('commit'),))
elif short not in rec_artifact:
    fail("artifact identity: %s does not carry the candidate short sha %s the manifest records" % (rec_artifact, short))
hook = man.get('vendorHook') if isinstance(man.get('vendorHook'), dict) else {}
hsha = str(hook.get('scriptSha256') or '')
if len(hsha) != 64 or any(c not in '0123456789abcdef' for c in hsha):
    fail("gate pin: the manifest records no vendorHook.scriptSha256 (got %r) — an artifact whose certifying gate bytes are not pinned is not installable (same fail-closed rule the release verifier applies)" % (hook.get('scriptSha256'),))

if CHECK_ONLY:
    # Re-deriving an ALREADY INSTALLED release against the same manifest: the
    # container checks were proved once, the tree on disk is what must still match.
    if not os.path.isdir(tree):
        die('re-verification: %s is not a directory — it cannot be re-derived against this manifest' % tree)
    product_root = tree
    tops = [os.path.basename(product_root.rstrip('/'))]
    print("==> re-verifying the existing release tree against the manifest (no unpacking, no writes)")
else:
    disk_art = sha256_file(artifact)
    if disk_art != man['artifactSha256']:
        die("artifact sha256 mismatch: the manifest records %s…, the file on disk is %s… — refusing before anything is written (a tampered or truncated download never reaches the install root)" % (str(man['artifactSha256'])[:16], disk_art[:16]))
    print("==> artifact sha256 verified: %s… %s (%d bytes)" % (disk_art[:16], rec_artifact, os.path.getsize(artifact)))

    raw = read_bytes(artifact)
    inner = b''
    if raw[:2] != b'\x1f\x8b':
        fail("artifact format: %s is not gzip — the release artifact must be the builder's normalized gzip stream" % os.path.basename(artifact))
    else:
        try:
            inner = gzip.decompress(raw)
        except OSError as e:
            fail("artifact format: the gzip stream cannot be decompressed (%s)" % e)
        if inner and hashlib.sha256(inner).hexdigest() != str(man['tarSha256']):
            fail("inner tar sha256 mismatch: the manifest recorded %s…, the artifact decompresses to %s… — the container was rewritten" % (str(man['tarSha256'])[:16], hashlib.sha256(inner).hexdigest()[:16]))
    if PROBLEMS:
        for e in PROBLEMS:
            print("error: %s" % e, file=sys.stderr)
        die('the artifact failed its source-side checks; nothing was unpacked and nothing was written to %s' % root)

    try:
        tf = tarfile.open(fileobj=io.BytesIO(inner))
    except (OSError, tarfile.TarError) as e:
        die("artifact format: the tar stream cannot be read: %s" % e)
    members = tf.getmembers()
    root_dir = str((man.get('root') or {}).get('path') or (man.get('product') or {}).get('artifactDir') or '')
    unsafe = []
    tops = set()
    for m in members:
        name = m.name
        if name.startswith('/') or '..' in name.split('/'):
            unsafe.append(name)
            continue
        if m.issym() and (m.linkname.startswith('/') or '..' in os.path.normpath(os.path.join(os.path.dirname(name), m.linkname)).split('/')):
            unsafe.append('%s -> %s (escapes the artifact root)' % (name, m.linkname))
            continue
        if not (m.isdir() or m.isfile() or m.issym()):
            unsafe.append('%s (special member type)' % name)
            continue
        tops.add(name.split('/')[0])
    if unsafe:
        die('unsafe tar member(s): %s — members must be plain files/dirs/relative links inside the artifact root' % ', '.join(unsafe[:3]))
    if len(tops) != 1:
        die('artifact layout: expected exactly one top-level directory, found %d (%s)' % (len(tops), ', '.join(sorted(tops))[:80]))
    if root_dir and tops != {root_dir}:
        die('artifact layout: the tarball top-level directory is %s but the manifest root says %s' % (sorted(tops)[0], root_dir))

    try:
        tf.extractall(path=stage, members=members, filter=None)
    except TypeError:
        tf.extractall(path=stage, members=members)
    tf.close()
    product_root = os.path.join(stage, sorted(tops)[0])
    print("==> unpacked %d member(s) into the staging dir; promoted into releases/ only after every check passes" % len(members))



def at(*parts):
    return os.path.join(product_root, *parts)


if not os.path.isdir(at('node_modules')):
    die("dependency closure incomplete: node_modules/ is absent from the artifact — the artifact ships its dependency closure; installing is not supported. there is no install/update call and the only package-manager call is the 'pnpm --version' probe: re-build the artifact (build-release-artifact.mjs materializes the pinned closure) or re-download it. The install root keeps NO half-set.")

entries = man['files']
listed = {}
dupes = []
for e in entries:
    p = str(e.get('path'))
    if p in listed:
        dupes.append(p)
    listed[p] = e
if dupes:
    fail('manifest: duplicate path(s) in files[]: %s' % ', '.join(sorted(set(dupes))[:3]))

on_disk = {}
for dirpath, dirnames, filenames in os.walk(product_root):
    dirnames.sort()
    for d in dirnames:
        p = os.path.join(dirpath, d)
        # A symlink that points at a directory lands in dirnames, NOT filenames:
        # classify by islink first, or the five vendor links would be scored as dirs.
        kind = 'symlink' if os.path.islink(p) else 'dir'
        on_disk[os.path.relpath(p, product_root)] = (kind, p)
    for fn in filenames:
        p = os.path.join(dirpath, fn)
        kind = 'symlink' if os.path.islink(p) else 'file'
        on_disk[os.path.relpath(p, product_root)] = (kind, p)
missing = sorted(p for p in listed if p not in on_disk)
extra = sorted(p for p in on_disk if p not in listed)
if missing:
    fail("closure drift: %d entr%s listed in the manifest but absent from the unpacked tree, first: %s" % (len(missing), ('y' if len(missing) == 1 else 'ies'), ', '.join(missing[:3])))
if extra:
    fail("closure drift: the unpacked tree carries %d entr%s the manifest never listed, first: %s" % (len(extra), ('y' if len(extra) == 1 else 'ies'), ', '.join(extra[:3])))

bad_sha = bad_type = bad_mode = bad_link = 0
first_bad = ''
counts = {'file': 0, 'dir': 0, 'symlink': 0}
for p, e in sorted(listed.items()):
    if p not in on_disk:
        continue
    kind, path = on_disk[p]
    counts[kind] = counts.get(kind, 0) + 1
    want_type = str(e.get('type'))
    if kind != want_type:
        bad_type += 1
        first_bad = first_bad or ('type drift: %s is a %s on disk, the manifest says %s' % (p, kind, want_type))
        continue
    if want_type == 'symlink':
        got = os.readlink(path)
        if got != str(e.get('link')):
            bad_link += 1
            first_bad = first_bad or ('link drift: %s -> %s on disk, the manifest recorded -> %s' % (p, got, e.get('link')))
        continue
    if want_type == 'dir':
        continue
    want_sha = str(e.get('sha256') or '')
    got_sha = sha256_file(path)
    if got_sha != want_sha:
        bad_sha += 1
        first_bad = first_bad or ('file sha256 mismatch: %s — manifest %s…, on disk %s…' % (p, want_sha[:16], got_sha[:16]))
        continue
    want_mode = e.get('mode')
    if isinstance(want_mode, int):
        got_mode = os.stat(path).st_mode & 0o7777
        if got_mode != want_mode:
            bad_mode += 1
            first_bad = first_bad or ('mode drift: %s is %04o on disk, the manifest recorded %04o' % (p, got_mode, want_mode))
if bad_sha or bad_type or bad_mode or bad_link:
    fail("per-file verification failed: %d sha mismatch(es), %d type, %d mode, %d link. First: %s" % (bad_sha, bad_type, bad_mode, bad_link, first_bad))

cn = man['counts'] if isinstance(man['counts'], dict) else {}
listed_counts = {'file': 0, 'dir': 0, 'symlink': 0}
for e in entries:
    t = str(e.get('type'))
    listed_counts[t] = listed_counts.get(t, 0) + 1
for k, key in (('files', 'file'), ('dirs', 'dir'), ('symlinks', 'symlink')):
    if k in cn and cn[k] != listed_counts.get(key, 0):
        fail('counts.%s says %s but the manifest itself lists %d — the manifest disagrees with itself' % (k, cn[k], listed_counts.get(key, 0)))
    if k in cn and cn[k] != counts.get(key, 0):
        fail('counts.%s says %s but the unpacked tree holds %d — the bytes on disk are not the certified set' % (k, cn[k], counts.get(key, 0)))
print("==> per-file verification: %d files / %d dirs / %d symlinks — every sha256, type and mode matched the manifest" % (counts.get('file', 0), counts.get('dir', 0), counts.get('symlink', 0)))

deps = (man.get('closure') or {}).get('thirdParty') or []
if not deps:
    fail('manifest.closure.thirdParty is empty — a complete-product artifact must carry its materialized dependencies')
for d in deps:
    name = str(d.get('name') or '')
    version = str(d.get('version') or '')
    label = '%s@%s' % (name, version)
    nm = at('node_modules', name)
    if not name or not os.path.isdir(nm) or os.path.islink(nm):
        fail('frozen dependency %s: node_modules/%s is missing (or is a link) — the artifact ships its dependency closure; installing is not supported' % (label, name))
        continue
    try:
        with open(os.path.join(nm, 'package.json'), encoding='utf-8') as f:
            pkg = json.load(f)
    except (OSError, ValueError) as e:
        fail("frozen dependency %s: node_modules/%s/package.json cannot be read/parsed (%s) — an unverifiable dependency is a broken chain" % (label, name, e))
        continue
    if str(pkg.get('name')) != name or str(pkg.get('version')) != version:
        fail("frozen dependency %s: node_modules/%s/package.json declares name=%r version=%r — the shipped closure does not match the version the candidate froze (contaminated or hand-edited dependency)" % (label, name, pkg.get('name'), pkg.get('version')))
        continue
    want_content = str(d.get('contentSha256') or '')
    if len(want_content) != 64:
        fail('frozen dependency %s: the manifest records no contentSha256 — nothing certifies these bytes' % label)
        continue
    got_content, got_files = rel_digest_tree(nm)
    if got_content != want_content:
        fail('frozen dependency %s: content sha256 is %s… in the unpacked tree, the candidate recorded %s… — dependency bytes drifted after certification' % (label, got_content[:16], want_content[:16]))
        continue
    if isinstance(d.get('fileCount'), int) and d['fileCount'] != got_files:
        fail('frozen dependency %s: the manifest counts %d file(s), the unpacked tree holds %d' % (label, d['fileCount'], got_files))
        continue
    print("==> frozen dependency %s: %d files, content %s… matches the candidate (its own package.json vouches for the pin)" % (label, got_files, got_content[:16]))

links = [e for e in entries if str(e.get('type')) == 'symlink']
bad_links = []
validated_links = 0
for e in links:
    p = str(e['path'])
    path = at(p)
    if not os.path.islink(path):
        continue
    validated_links += 1
    target = os.path.normpath(os.path.join(os.path.dirname(path), os.readlink(path)))
    if os.path.commonpath([product_root, target]) != product_root:
        bad_links.append('%s -> %s resolves OUTSIDE the product root' % (p, os.readlink(path)))
    elif not os.path.exists(target):
        bad_links.append('%s -> %s is a broken link (target %s absent)' % (p, os.readlink(path), os.path.relpath(target, product_root)))
if bad_links:
    fail('vendor link resolution failed: %s' % '; '.join(bad_links[:4]))
if validated_links != len(links):
    fail('vendor links: %d of the %d manifest link entries are not links on disk — something replaced them'
         % (validated_links, len(links)))
else:
    print('==> vendor links: %d/%d resolve inside the product root and their targets exist' % (len(links), len(links)))

PLUGINS = ('omo-agents', 'omo-hooks', 'omo-commands', 'omo-team')
bad_exports = []
for pl in PLUGINS:
    pj = at('plugins', pl, 'package.json')
    if not os.path.isfile(pj):
        fail('plugin %s: plugins/%s/package.json is absent from the artifact — a plugin face the runtime cannot load' % (pl, pl))
        continue
    try:
        with open(pj, encoding='utf-8') as f:
            doc = json.load(f)
    except (OSError, ValueError) as e:
        fail('plugin %s: package.json cannot be read/parsed (%s)' % (pl, e))
        continue
    exp = doc.get('exports')
    sub = exp.get('.') if isinstance(exp, dict) else exp
    if not isinstance(sub, str) or not sub.startswith('./'):
        bad_exports.append('%s: exports["."] is %r — not a relative path the loader can resolve' % (pl, sub))
        continue
    target = os.path.normpath(os.path.join(at('plugins', pl), sub))
    if not os.path.isfile(target):
        bad_exports.append('plugin %s: exports["."] -> %s does not resolve to a file inside the artifact (broken chain, not something to install around)' % (pl, sub))
    elif os.path.commonpath([product_root, target]) != product_root:
        bad_exports.append('plugin %s: exports["."] -> %s points outside the product root' % (pl, sub))
if bad_exports:
    fail('plugin face resolution failed: %s' % '; '.join(bad_exports[:4]))
print("==> plugin faces: exports[\".\"] resolves inside the closure for %s" % ', '.join(PLUGINS))

if PROBLEMS:
    for e in PROBLEMS:
        print("error: %s" % e, file=sys.stderr)
    print("error: the install root keeps NO half-set: the staging dir is removed, nothing was promoted into %s/releases." % root, file=sys.stderr)
    sys.exit(1)

version = str((man.get('product') or {}).get('version') or 'unversioned')
rel_name = '%s-%s' % (version, short or 'unknown')
print('VERIFY_OK %s %s' % (rel_name, sorted(tops)[0]))
PYVERIFY
  cat > "${T7_SCRIPTS}/apply.py" <<'PYAPPLY'
"""P7-T7 batch 2 — current pointer, managed profile rows, legacy 1+1 cleanup.

Forward order: pointer -> profile package.json -> profile cordis.patch.yml.
Any step that fails (including an OMO_T7_FAIL_AT injection) restores the
earlier steps in REVERSE order from the bytes read before the first write, so a
failed run leaves no half profile and no half install root.
"""
import json
import os
import re
import sys
import time

root, release, rel, artifact_path, profile_dir, fail_at = sys.argv[1:7]
# dev-only: force the ROLLBACK of one step to fail (OMO_T7_FAIL_ROLLBACK=<step>),
# which is the EACCES-on-restore shape; it must produce status 2, not a clean claim.
fail_rb = os.environ.get('OMO_T7_FAIL_ROLLBACK', '')
patch_path = os.path.join(profile_dir, 'cordis.patch.yml')
pkg_path = os.path.join(profile_dir, 'package.json')
pointer_path = os.path.join(root, 'releases', 'current')
PLUGIN_ROWS = [
    ('@oh-my-opendsh/omo-agents', 'plugins/omo-agents'),
    ('@oh-my-opendsh/omo-hooks', 'plugins/omo-hooks'),
    ('@oh-my-opendsh/omo-commands', 'plugins/omo-commands'),
    ('@oh-my-opendsh/omo-team', 'plugins/omo-team'),
]
BEGIN = '# ── BEGIN oh-my-opendsh MANAGED SECTION'
END = '# ── END oh-my-opendsh MANAGED SECTION ──'
# Rows the LEGACY 1+1 face of this installer wrote. Only byte-shapes this
# installer can have produced are cut; anything else carrying one of these ids
# is user content and is reported, never deleted.
LEGACY_IDS = {'preset-concerto', 'preset-omo-explore'}
LEGACY_OVERLAY_IDS = {'agent-team', 'tool-agent-team'}
PRESET_ROW_SHAPE = re.compile(
    r"- id: (?:preset-concerto|preset-omo-explore)[ \t]*\r?\n[ \t]*name: '@deepseek-ai/dsh-agent-preset'")


def out(msg):
    print(msg)


def die(msg):
    print('error: %s' % msg, file=sys.stderr)
    sys.exit(1)


def read_text(path):
    if not os.path.isfile(path):
        return None
    with open(path, encoding='utf-8') as f:
        return f.read()


def write_text(path, text):
    tmp = '%s.tmp.%d' % (path, os.getpid())
    try:
        with open(tmp, 'w', encoding='utf-8') as f:
            f.write(text)
        os.replace(tmp, path)
    except BaseException:
        # T7-5: a failed atomic write leaves NO .tmp beside a profile file.
        try:
            os.remove(tmp)
        except OSError:
            pass
        raise


def backup(path):
    """Same name shape the 1+1 face uses, so retention and the '.bak.first'
    original stay decidable by NAME: <path>.bak.<14 ASCII digits>[.N]."""
    if not os.path.isfile(path):
        return None
    stamp = time.strftime('%Y%m%d%H%M%S')
    target = '%s.bak.%s' % (path, stamp)
    n = 1
    while os.path.exists(target):
        target = '%s.bak.%s.%d' % (path, stamp, n)
        n += 1
    with open(path, 'rb') as src, open(target, 'wb') as dst:
        dst.write(src.read())
    first = path + '.bak.first'
    if not os.path.exists(first):
        with open(path, 'rb') as src, open(first, 'wb') as dst:
            dst.write(src.read())
    # newest 3 timestamped backups kept; .bak.first is never pruned; the user's
    # own .bak.mine and friends are never matched by this shape.
    same = sorted([e for e in os.listdir(os.path.dirname(path))
                   if re.fullmatch(re.escape(os.path.basename(path)) + r'\.bak\.[0-9]{14}(\.[0-9]+)?', e)])
    for stale in same[:-3]:
        os.remove(os.path.join(os.path.dirname(path), stale))
    return target


# ── originals, read BEFORE any write: the whole rollback surface ─────────────
orig_pkg = read_text(pkg_path)
orig_patch = read_text(patch_path)
ptr_existed = os.path.isfile(pointer_path)
orig_ptr = read_text(pointer_path) if ptr_existed else None
release_created = False
done = []
problems = []
# (link path, previous target or None) for every symlink this run touched (T7-1),
# plus the rollback steps that themselves failed (T7-5).
links_done = []
rollback_failures = []
# the node_modules dirs THIS run created (rmdir-ed on rollback, and only while empty)
nm_created = []


def rollback():
    # Reverse order over everything this run wrote (T7-5). Returns what was
    # ACTUALLY undone and appends to `rollback_failures` anything it could not
    # undo: the caller must not claim a clean restore that did not happen.
    order = [x for x in ('patch', 'pkg', 'links', 'pointer', 'release') if x in done][::-1]
    acted = []

    def rb_blocked(what):
        return what == fail_rb  # dev-only injection: the restore itself raises
    if 'links' in done:
        for link, prev in reversed(links_done):
            try:
                if rb_blocked('links'):
                    raise OSError('injected OMO_T7_FAIL_ROLLBACK=links')
                if os.path.islink(link):
                    os.remove(link)
                if prev is not None:
                    os.symlink(prev, link)
                    acted.append('symlink %s restored to its previous target %s' % (link, prev))
                else:
                    acted.append('symlink %s removed (it did not exist before this run)' % link)
            except OSError as e:
                rollback_failures.append('symlink %s: %s' % (link, e))
        if nm_created:
            # X4: the node_modules scaffolding THIS run created goes only AFTER its
            # links are un-linked — and rmdir only, so a directory that already holds
            # the user's own packages (non-empty) is left exactly as it was.
            for _d in reversed(nm_created):
                try:
                    os.rmdir(_d)
                    acted.append('directory %s removed (empty, created by this run)' % _d)
                except OSError:
                    pass
    if 'patch' in done:
        try:
            if rb_blocked('patch'):
                raise OSError('injected OMO_T7_FAIL_ROLLBACK=patch')
            if orig_patch is None:
                os.remove(patch_path)
                acted.append('%s deleted (it did not exist before this run)' % patch_path)
            else:
                write_text(patch_path, orig_patch)
                acted.append('%s restored from the bytes read before the first write' % patch_path)
        except OSError as e:
            rollback_failures.append('%s: %s' % (patch_path, e))
    if 'pkg' in done:
        try:
            if rb_blocked('pkg'):
                raise OSError('injected OMO_T7_FAIL_ROLLBACK=pkg')
            if orig_pkg is None:
                os.remove(pkg_path)
                acted.append('%s deleted (it did not exist before this run)' % pkg_path)
            else:
                write_text(pkg_path, orig_pkg)
                acted.append('%s restored from the bytes read before the first write' % pkg_path)
        except OSError as e:
            rollback_failures.append('%s: %s' % (pkg_path, e))
    if 'pointer' in done:
        try:
            if rb_blocked('pointer'):
                raise OSError('injected OMO_T7_FAIL_ROLLBACK=pointer')
            if orig_ptr is None:
                os.remove(pointer_path)
                acted.append('%s deleted (it did not exist before this run)' % pointer_path)
            else:
                write_text(pointer_path, orig_ptr)
                acted.append('%s restored to %r' % (pointer_path, orig_ptr.strip()))
        except OSError as e:
            rollback_failures.append('%s: %s' % (pointer_path, e))
    if 'release' in done and release_created:
        import shutil
        shutil.rmtree(release, ignore_errors=True)
        if not os.path.exists(release):
            acted.append('%s removed (this run promoted it)' % release)
        else:
            rollback_failures.append('%s could not be removed' % release)
    return acted


def abort(where, msg):
    for m in problems:
        print('error: %s' % m, file=sys.stderr)
    acted = rollback()
    for a in acted:
        print('    rolled back: %s' % a, file=sys.stderr)
    if rollback_failures:
        # T7-5: never claim a restore that did not happen. Status 2 tells the
        # shell NOT to revoke the release directory — a profile we could not put
        # back may still be pointing at it.
        for f in rollback_failures:
            print('error: rollback FAILED for %s — finish this by hand from the .bak paths above' % f, file=sys.stderr)
        print('error: %s — reverse-order rollback was ATTEMPTED but is INCOMPLETE (see above); no claim is made that the profile is byte-for-byte restored' % msg, file=sys.stderr)
        sys.exit(2)
    die('%s — reverse-order rollback completed: %s. The profile files are byte-for-byte what they were before this run and no half-set is left.'
        % (msg, '; '.join(acted) if acted else 'nothing had been written yet, so there was nothing to restore'))


# T7-5: the ENTIRE forward sequence (pointer / package.json / node_modules faces /
# patch+cleanup) runs under ONE guard, so an unexpected error — not only a checked
# refusal — goes through the same reverse-order rollback instead of dying mid-file
# with a half-set behind it.
try:
    # ── step 1: releases/current pointer (atomic: tmp file + rename) ─────────────
    os.makedirs(os.path.dirname(pointer_path), exist_ok=True)
    write_text(pointer_path, rel + '\n')
    done.append('pointer')
    out('==> install-root pointer %s -> %s (written atomically: tmp file + rename)' % (pointer_path, rel))
    if fail_at == 'pointer':
        abort('pointer', 'injected failure right after the current pointer (OMO_T7_FAIL_AT=pointer)')

    def insert_dependency(text, key, value):
        # A managed key the user's file does not have yet: insert it as the last
        # entry of the "dependencies" object, imitating that object's indentation.
        # Brace scanning skips quoted strings so a `}` inside a version string
        # cannot close the object early. Returns None if the face cannot be found.
        k = text.find('"dependencies"')
        if k < 0:
            return None
        i = text.find('{', k)
        if i < 0:
            return None
        depth, j, in_str, esc = 0, i, False, False
        while j < len(text):
            c = text[j]
            if in_str:
                if esc:
                    esc = False
                elif c == '\\':
                    esc = True
                elif c == '"':
                    in_str = False
            elif c == '"':
                in_str = True
            elif c == '{':
                depth += 1
            elif c == '}':
                depth -= 1
                if depth == 0:
                    break
            j += 1
        if j >= len(text):
            return None
        inner = text[i + 1:j]
        # X7: the inserted line rides the object's OWN shape — its line ending
        # (\r\n stays \r\n), the indentation of its LAST entry line, and the
        # closing brace's own line. The earlier version re-emitted the closing
        # indentation a second time, which left a whitespace-only line behind and
        # switched a CRLF file's inserted line to LF.
        eol = '\r\n' if '\r\n' in text else '\n'
        lines = inner.split('\n')
        indent = None
        for line in reversed(lines):
            m = re.match(r'^([ \t]+)\S', line)
            if m:
                indent = m.group(1)
                break
        if indent is None:
            m = re.search(r'\n([ \t]+)', inner)
            indent = m.group(1) if m else '  '
        entry = indent + json.dumps(key) + ': ' + json.dumps(value)
        # The whitespace that followed the object's last real character (its own
        # line ending(s), a blank line, the closing brace's indentation) is kept
        # byte-for-byte and the entry is inserted BEFORE it — nothing is added and
        # nothing the user wrote is swallowed.
        gap = inner[len(inner.rstrip(' \t\r\n')):]
        if inner.strip():
            body = inner[:len(inner.rstrip(' \t\r\n'))]
            if not body.endswith(','):
                body += ','
            new_inner = body + eol + entry + gap
        else:
            new_inner = eol + entry + (gap if gap else '')
        return text[:i + 1] + new_inner + text[j:]


    def insert_after_line(text, key, value, after_key):
        # X7: a missing managed key is inserted right AFTER the last managed entry
        # that IS present, using that line's own indentation. Inserting at the end of
        # the object instead forces a comma onto whatever line happens to be last —
        # when a user dependency sits after ours, that is a user line, and the
        # byte-minimal claim would then be false.
        # group 3 is EVERYTHING between the value and end-of-line (the comma plus any
        # whitespace around it, or just the whitespace). Reading `m.group(0).endswith
        # (',')` instead — as the first cut did — is False for a line ending in spaces
        # or a tab, and then the comma lands at the end of the line, behind the user's
        # trailing whitespace. Here the comma is placed right after the value and the
        # whitespace stays byte-verbatim where it was.
        pat = re.compile(r'(?m)^([ \t]*)' + re.escape('"%s"' % after_key)
                         + r'[ \t]*:[ \t]*("(?:[^"\\]|\\.)*")([ \t]*,[ \t]*|[ \t]*)$')
        m = pat.search(text)
        if not m:
            return None
        head = text[:m.end(2)]          # through the closing quote of the value
        tail = m.group(3)
        rest = text[m.end():]
        if ',' not in tail:
            tail = ',' + tail
        # Is the after-line the object's LAST entry? then the new entry must NOT carry
        # a trailing comma — a dangling comma before `}` is invalid JSON, and a profile
        # whose package.json does not parse takes dsh down with it (measured: the
        # composer died on the very next boot).
        last_entry = rest.lstrip(' \t\r\n').startswith('}')
        line = m.group(1) + json.dumps(key) + ': ' + json.dumps(value) + ('' if last_entry else ',')
        return head + tail + '\n' + line + rest


    def patch_pkg_text(text, updates):
        # T7-7: byte-minimal edit. ONLY the value of each managed dependency key
        # moves; the user's indentation, key order, quoting, non-ASCII strings and
        # trailing newline stay byte-verbatim (a json round-trip would silently
        # reformat all of it). None => the face is not text-addressable: refuse
        # rather than rewrite the file in our own style.
        out_text = text
        last_present = None  # the last managed key the file already had, in order
        for key, value in updates.items():
            pat = re.compile(r'(?m)^([ \t]*)' + re.escape('"%s"' % key) + r'[ \t]*:[ \t]*("(?:[^"\\]|\\.)*")[ \t]*(,?)[ \t]*$')
            m = pat.search(out_text)
            if m:
                out_text = out_text[:m.start(2)] + json.dumps(value) + out_text[m.end(2):]
                last_present = key
                continue
            grown = insert_after_line(out_text, key, value, last_present) if last_present else None
            if grown is None:
                grown = insert_dependency(out_text, key, value)
            if grown is None:
                return None
            out_text = grown
        return out_text


    # ── step 2: profile package.json — the four plugin faces as link: rows ───────
    # `link:<path>` is how a dsh profile records a locally installed plugin (measured:
    # the real ~/.dsh/profiles/web/package.json), so the four faces point INSIDE the
    # install root; no checkout path ever reaches the profile.
    if orig_pkg is None:
        # T7-3: a profile this installer creates is still a REAL dsh web profile, so
        # it carries the same managed `dsh.profile.bundles` face the 1+1 face writes
        # (measured against a real profile package.json: base + web-app). Creating a
        # package.json with only `dependencies` would leave a profile that boots with
        # no bundles at all.
        doc = {'name': 'dsh-profile-web', 'private': True,
               'dsh': {'profile': {'bundles': ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app']}},
               'dependencies': {}}
    else:
        try:
            doc = json.loads(orig_pkg)
        except ValueError as e:
            abort('pkg', 'profile %s cannot be parsed (%s) — refusing to touch a profile we cannot read back' % (pkg_path, e))
        if not isinstance(doc, dict):
            abort('pkg', 'profile %s is not a JSON object — refusing' % pkg_path)
    deps = doc.get('dependencies')
    if deps is None:
        deps = {}
        doc['dependencies'] = deps
    if not isinstance(deps, dict):
        abort('pkg', 'profile %s has a non-object "dependencies" — refusing' % pkg_path)
    migrated = []
    for name, sub in PLUGIN_ROWS:
        target = os.path.join(release, sub)
        prev = deps.get(name)
        if prev is None or prev == 'link:' + target:
            pass
        elif str(prev).startswith('link:' + os.path.join(root, 'releases') + '/'):
            pass  # an earlier complete-product install of this same install root
        elif str(prev).startswith('link:') and str(prev).rstrip('/').endswith('/patches/omo-dsh/' + sub.split('/')[-1]):
            # The 1+1 face's own byte-shape: a link: into a CHECKOUT's patches/omo-dsh
            # tree. Retiring it IS the migration this batch owns (plan 5.2 item 2).
            migrated.append('%s: %s -> link:%s' % (name.split('/')[-1], prev, target))
        else:
            problems.append('profile dependency %s is already %r — a dependency this installer does not own (it is neither a release of this install root nor a 1+1 checkout face); refusing to overwrite it (remove it by hand or use a different profile)' % (name, prev))
    if problems:
        abort('pkg', 'profile dependency face conflict')
    for name, sub in PLUGIN_ROWS:
        deps[name] = 'link:' + os.path.join(release, sub)
    for m in migrated:
        out('==> migrated a legacy 1+1 face out of the checkout: %s' % m)
    os.makedirs(profile_dir, exist_ok=True)
    new_pkg_text = json.dumps(doc, indent=2) + '\n'
    if orig_pkg is not None:
        new_pkg_text = patch_pkg_text(orig_pkg, dict((name, 'link:' + os.path.join(release, sub)) for name, sub in PLUGIN_ROWS))
        if new_pkg_text is None:
            abort('pkg', 'the managed dependency face of %s is not text-addressable (no "dependencies" object this edit can reach) — refusing to rewrite a user profile in this installer\'s own formatting' % pkg_path)
    # R3-2: never hand dsh a package.json we cannot parse. The whole point of the
    # text-addressable edit is byte-minimality; a syntactically broken result (a
    # dangling comma, a bracket off by one) would pass the write and take the composer
    # down on the next boot. Re-parse BEFORE writing and abort by name, with rollback.
    try:
        json.loads(new_pkg_text)
    except ValueError as exc:
        problems.append('the managed edit to %s produced text that does not parse (%s) — refusing to write a package.json this profile could not load' % (pkg_path, exc))
        abort('pkg', 'the patched profile package.json would not parse')
    bak_pkg = backup(pkg_path)
    write_text(pkg_path, new_pkg_text)
    done.append('pkg')
    out('==> profile %s: four link: faces now point inside the install root (%s)' % (pkg_path, ', '.join(n.split('/')[-1] for n, _ in PLUGIN_ROWS)))
    if bak_pkg:
        out('    backup: %s (the untouched original stays at %s.bak.first)' % (bak_pkg, pkg_path))
    if fail_at == 'pkg':
        abort('pkg', 'injected failure right after the profile package.json (OMO_T7_FAIL_AT=pkg)')

    # ── step 2b: the four plugin faces in <profile>/node_modules (T7-1) ──────────
    # A `link:` row in package.json is only HALF a dsh plugin face: dsh resolves the
    # dependency by name under <profile>/node_modules/. With no package-manager run
    # allowed (B2-11 ruling: the artifact's materialized closure IS the installed
    # state), the installer materializes those four entries itself, each a symlink
    # into the release inside the install root. They ride the same backup /
    # idempotency / reverse-order-rollback surface as the two profile files.
    nm_root = os.path.join(profile_dir, 'node_modules')
    for _d in (nm_root, os.path.join(nm_root, '@oh-my-opendsh')):
        if not os.path.isdir(_d):
            nm_created.append(_d)
        os.makedirs(_d, exist_ok=True)
    link_states = []
    for name, sub in PLUGIN_ROWS:
        link = os.path.join(nm_root, name)
        target = os.path.join(release, sub)
        prev = None
        if os.path.islink(link):
            prev = os.readlink(link)
            if os.path.realpath(link) == os.path.realpath(target):
                link_states.append('%s: already a face of this release (kept)' % name.split('/')[-1])
                continue
            if prev.startswith(os.path.join(root, 'releases') + os.sep) or '/patches/omo-dsh/' in prev:
                link_states.append('%s: %s -> %s' % (name.split('/')[-1], prev, target))
            else:
                problems.append('profile node_modules entry %s is a symlink to %r — a plugin face this installer does not own (not a release of this install root, not a 1+1 checkout face); refusing to repoint it' % (link, prev))
                continue
        elif os.path.exists(link):
            problems.append('profile node_modules entry %s is a real %s, not a symlink — a face someone else installed; refusing to delete it (no package-manager run is allowed to reconcile it, B2-11)' % (link, 'directory' if os.path.isdir(link) else 'file'))
            continue
        if os.path.islink(link):
            os.remove(link)
        try:
            os.symlink(target, link)
        except OSError as e:
            abort('links', 'could not create the plugin face symlink %s -> %s (%s)' % (link, target, e))
        links_done.append((link, prev))
        if 'links' not in done:
            done.append('links')
    for m in link_states:
        out('==> profile node_modules face: %s' % m)
    if problems:
        abort('links', 'profile node_modules face conflict')
    out('==> profile node_modules: four @oh-my-opendsh faces now resolve inside %s (created by this installer, never by a package manager)' % release)
    if fail_at == 'links':
        abort('links', 'injected failure right after the node_modules faces (OMO_T7_FAIL_AT=links)')

    # ── step 3: profile cordis.patch.yml — one anchored MANAGED SECTION ──────────
    # The rows are copied VERBATIM out of the artifact's own cordis.yml (zero
    # restatement in this installer), with exactly one substitution: the omo-lsp row's
    # `cwd: !!js process.cwd()` is pinned to the product root, because an installed
    # product boots from the install root, not from a checkout working directory.
    cordis_path = os.path.join(release, 'cordis.yml')
    try:
        with open(cordis_path, encoding='utf-8') as f:
            product_cordis = f.read()
    except OSError as e:
        abort('patch', 'the artifact cordis.yml (%s) cannot be read (%s) — the managed rows come from it' % (cordis_path, e))
    first_row = product_cordis.find('\n- ')
    if first_row < 0:
        abort('patch', 'the artifact cordis.yml carries no patch rows — nothing to declare')
    rows = product_cordis[first_row + 1:].rstrip('\n')
    CWD_ANCHOR = 'cwd: !!js process.cwd()'
    # T7-11: exactly ONE anchor. Zero means the artifact changed shape (the pin would
    # silently ship a process.cwd() LSP row); two or more means this installer cannot
    # tell which row to pin, and silently pinning both is a policy it never stated.
    anchor_count = rows.count(CWD_ANCHOR)
    if anchor_count != 1:
        problems.append('the artifact cordis.yml carries %d `cwd: !!js process.cwd()` anchors (want exactly 1) — the install-root pin cannot be applied unambiguously, and an unpinned LSP row would boot the stdio server in whoever happened to run the installer' % anchor_count)
    else:
        # T7-2: the replacement must be an EVALUABLE JS expression, not YAML text that
        # happens to look like a path. Under the cordis `!!js` tag YAML hands the
        # constructor the scalar CONTENT, which dsh then evaluates: a bare path would
        # evaluate as an identifier and throw. So the scalar content is a JS string
        # literal — written as a YAML single-quoted scalar whose content is
        # "\"<path>\"" (a path containing a single quote is doubled per YAML rules).
        js_literal = '"' + release.replace(chr(92), chr(92) * 2).replace('"', chr(92) + '"') + '"'
        rows = rows.replace(CWD_ANCHOR, 'cwd: !!js ' + "'" + js_literal.replace("'", "''") + "'")
    if problems:
        abort('patch', 'managed row rendering refused')
    header = '%s (complete-product install · artifact %s · release %s) ──\n' % (BEGIN, os.path.basename(artifact_path), rel)
    block = header + rows + '\n' + END + '\n'

    # T7-15: the backup path is printed BEFORE the managed block is cut or replaced,
    # so an interrupted operator already knows where the untouched original lives.
    bak_patch = backup(patch_path)
    if bak_patch:
        out('==> backing up %s at %s before any managed row is replaced or cut (the untouched original stays at %s.bak.first)' % (patch_path, bak_patch, patch_path))

    old_text = orig_patch if orig_patch is not None else ''
    new_text = old_text
    # ── step 4: retire the LEGACY 1+1 rows this installer wrote (and only those) ─
    def top_chunks(text):
        idx = [m.start() for m in re.finditer(r'(?m)^- ', text)]
        if not idx:
            return [text]
        parts = [text[:idx[0]]]
        for k, a in enumerate(idx):
            b = idx[k + 1] if k + 1 < len(idx) else len(text)
            parts.append(text[a:b])
        return parts


    notice = []
    # MANAGED native-team overlay rows: the 1+1 face writes each row behind its own
    # `# OMO-INSTALLER:MANAGED native-team-disable id=<id> …` comment, so the pair
    # (marker line + `\n- id: <same id>` + its indented continuation) is byte-decidable.
    # Only that pair is cut: a user row with the same id has no marker line, and a
    # user comment sitting after the block is not part of the pair.
    # X6: the retirement pass is scoped to the text OUTSIDE an existing MANAGED
    # SECTION. The complete product declares the same two native-team disable rows
    # as part of its own overlay (T7-6), so on a re-entry an unscoped pass mistook
    # the product's own rows for the legacy 1+1 face's output: it reported
    # `retired … 2 MANAGED native-team overlay row(s)` about rows it had never
    # written and cut them out of the section it was about to rewrite. The section
    # is lifted out untouched (the in-place replace below rewrites it from the
    # artifact anyway) and only the surrounding text is examined.
    sec_b = new_text.find(BEGIN)
    sec_e = new_text.find(END)
    if sec_b >= 0 and sec_e >= 0 and sec_e >= sec_b:
        sec_end = sec_e + len(END)
        head_txt, section_txt, tail_txt = new_text[:sec_b], new_text[sec_b:sec_end], new_text[sec_end:]
    else:
        head_txt, section_txt, tail_txt = new_text, '', ''

    def retire_outside(text):
        # the notice list is per region: sharing the outer name made both regions
        # append to one list AND return it, so `notice + n2` duplicated every warning.
        notice = []
        OV_ROW = re.compile(
            r'(?m)^# OMO-INSTALLER:MANAGED native-team-disable id=([A-Za-z0-9_-]+) name=\S+.*\n'
            r'- id: \1\n(?:[ \t].*\n|\n)*')
        text, cut_overlay = OV_ROW.subn('', text)
        cut_preset = 0
        keep = []
        def direct_child_ids(chunk):
            # Only the DIRECT children of a `- insert:` list decide ownership. The real
            # 1+1 block nests a whole preset composition inside each row (`- id:
            # tool-fs-search`, `- id: tool-bash`, … several levels deeper), so taking
            # every `- id:` in the chunk made the ownership subset test see 20+ foreign
            # ids and the 1+1 block was KEPT + warned about instead of retired.
            # Indentation is the decidable signal: direct children share one indent.
            found = set()
            child_indent = None
            for line in chunk.split('\n'):
                m = re.match(r'^( *)- id:\s*([A-Za-z0-9_.-]+)', line)
                if not m:
                    continue
                ind = len(m.group(1))
                if child_indent is None:
                    child_indent = ind
                if ind == child_indent:
                    found.add(m.group(2))
            return found

        for chunk in top_chunks(text):
            ids = direct_child_ids(chunk)
            if (chunk.startswith('- insert:') and ids and ids <= (LEGACY_IDS | LEGACY_OVERLAY_IDS)
                    and (ids & LEGACY_IDS) and PRESET_ROW_SHAPE.search(chunk)):
                # The 1+1 face's preset block, recognised BYTE-FORM and not merely by id:
                # `- id: preset-*` immediately followed by the loader row name this
                # installer writes. A user-owned row carrying the same id does not match
                # and is kept verbatim (see the notice below).
                cut_preset += 1
                continue
            owned = ids & (LEGACY_IDS | LEGACY_OVERLAY_IDS)
            if owned:
                notice.append('row(s) %s in %s carry an id from the legacy 1+1 namespace but NOT this installer\'s byte-shape (no preset block, no `OMO-INSTALLER:MANAGED` marker) — kept verbatim. A static preset alongside the dynamic omo-agents composition means TWO owners: remove the static row by hand if that is not what you want'
                              % (', '.join(sorted(owned)), patch_path))
            keep.append(chunk)
        text = ''.join(keep)
        return text, cut_preset, cut_overlay, notice

    head_txt, cut_preset, cut_overlay, notice = retire_outside(head_txt)
    tail_txt, cp2, co2, n2 = retire_outside(tail_txt)
    cut_preset += cp2
    cut_overlay += co2
    notice += n2
    new_text = head_txt + section_txt + tail_txt
    if cut_preset or cut_overlay:
        out('==> retired %d legacy 1+1 preset block(s) + %d MANAGED native-team overlay row(s) this installer had written (its own byte-shape only, and only OUTSIDE the MANAGED SECTION; every other byte kept)'
            % (cut_preset, cut_overlay))
    else:
        out('==> no legacy 1+1 declaration of this installer to retire — nothing removed')
    for n in notice:
        out('==> WARNING: %s' % n)
    # The block is placed AFTER the legacy rows are retired: placing it first let
    # the retirement cut swallow the section's own BEGIN header — the cut removes a
    # marker-prefixed overlay PAIR, and the header comment sitting between that pair and
    # the block then fell inside the legacy `- insert:` chunk that was being cut (measured
    # on a real 1+1 profile: the rows survived, the BEGIN anchor did not, so the next run
    # appended a second section). Anchors must never depend on cut boundaries.
    begin_at = new_text.find(BEGIN)
    end_at = new_text.find(END)
    if begin_at >= 0 and end_at >= 0 and end_at >= begin_at:
        end_abs = end_at + len(END)
        while end_abs < len(new_text) and new_text[end_abs] == '\n':
            end_abs += 1
        new_text = new_text[:begin_at] + block + new_text[end_abs:]
        patch_mode = 'replaced the existing MANAGED SECTION in place (idempotent upgrade)'
    elif new_text.strip():
        # The append rides the CLEANED text (`new_text`), never the raw original:
        # appending `old_text` here silently threw the retirement work away and
        # re-declared the profile on top of the legacy 1+1 rows (measured: the
        # preset rows survived their own retirement, and a run that reports
        # `retired 1 legacy 1+1 preset block(s)` must not leave them behind).
        sep = '' if new_text.endswith('\n') else '\n'
        new_text = new_text + sep + '\n' + block
        patch_mode = 'appended a new MANAGED SECTION (every other byte kept)'
    else:
        new_text = block
        patch_mode = 'created the patch file with the MANAGED SECTION'

    write_text(patch_path, new_text)
    done.append('patch')
    out('==> profile %s: %s' % (patch_path, patch_mode))
    if fail_at == 'patch':
        abort('patch', 'injected failure right after the profile patch file (OMO_T7_FAIL_AT=patch)')

    out('==> MANAGED SECTION anchors: %s … %s' % (BEGIN, END))
except SystemExit:
    raise
except BaseException as exc:
    import traceback
    traceback.print_exc()
    abort('unexpected', 'unexpected %s: %s' % (type(exc).__name__, exc))
out('APPLY_OK %s' % rel)
PYAPPLY
  T7_RC=0
  T7_OUT="$(python3 "${T7_SCRIPTS}/verify.py" verify "$ARTIFACT_PATH" "$ARTIFACT_MANIFEST" "$OMO_ROOT" "$T7_STAGE" 2>&1)" || T7_RC=$?
  printf '%s\n' "$T7_OUT"
  if [ "$T7_RC" -ne 0 ]; then
    _t7_sweep
    rm -rf "$T7_SCRIPTS"
    trap - EXIT
    echo "error: artifact closure verification FAILED (rc=${T7_RC}) — NO half-set is left in ${OMO_ROOT}: the staging dir (and an install root this run created) was removed, nothing was promoted into releases/." >&2
    exit 1
  fi
  T7_REL="$(printf '%s\n' "$T7_OUT" | sed -n 's/^VERIFY_OK \([^ ]*\) .*/\1/p')"
  T7_TOP="$(printf '%s\n' "$T7_OUT" | sed -n 's/^VERIFY_OK [^ ]* \([^ ]*\).*/\1/p')"
  [ -n "$T7_REL" ] || { _t7_sweep; rm -rf "$T7_SCRIPTS"; trap - EXIT; echo "error: verification reported no candidate name (internal) — staging removed, nothing promoted." >&2; exit 1; }
  T7_DEST="${OMO_ROOT}/releases/${T7_REL}"
  mkdir -p "${OMO_ROOT}/releases"
  if [ -e "$T7_DEST" ]; then
    # Idempotent re-entry: the release already exists, so RE-DERIVE its bytes
    # against the same manifest instead of trusting them. Green ⇒ keep it and
    # discard our staging copy; red ⇒ refuse and change nothing anywhere.
    T7_RC=0
    # The status of a pipeline is sed's, never python's — capture first, print second.
    T7_OUT="$(python3 "${T7_SCRIPTS}/verify.py" check-only "" "$ARTIFACT_MANIFEST" "$OMO_ROOT" "$T7_DEST" 2>&1)" || T7_RC=$?
    printf '%s\n' "$T7_OUT" | sed 's/^/    /'
    if [ "$T7_RC" -ne 0 ]; then
      _t7_sweep
      rm -rf "$T7_SCRIPTS"
      trap - EXIT
      echo "error: ${T7_DEST} already exists but does NOT re-verify against this manifest (rc=${T7_RC}) — refusing to reuse or overwrite it. Remove it by hand (or point OMO_INSTALL_ROOT elsewhere); nothing else was changed." >&2
      exit 1
    fi
    echo "==> release ${T7_REL} was already installed and re-verified against the manifest — the fresh staging copy is discarded (idempotent re-entry)"
    T7_PROMOTED=0
    rm -rf "$T7_STAGE"
    rmdir "${OMO_ROOT}/.staging" 2>/dev/null || true
  else
    # The release directory IS the product root: the tarball's single top-level
    # directory is unwrapped, not copied in as a second nesting level.
    T7_PROMOTED=1
    mv "${T7_STAGE}/${T7_TOP}" "$T7_DEST"
    rm -rf "$T7_STAGE"
    rmdir "${OMO_ROOT}/.staging" 2>/dev/null || true
  fi
  trap - EXIT
  echo "==> 校验通过 (artifact verified): ${T7_DEST}"
  echo "    source: commit $(printf '%s' "$T7_REL" | sed 's/.*-//') · product version ${T7_REL%%-*} · closure verified file-by-file"
  echo "    the only package-manager call anywhere in this installer is the 'pnpm --version' probe; there is no install/update call (B2-11 ruling: the artifact's materialized closure IS the installed state)"
  # ── 批2：current 指针 + profile 受管行 + 旧 1+1 清理（备份/幂等/逆序回滚）──
  PROFILE_DIR="${D}/profiles/web"
  mkdir -p "${PROFILE_DIR}"
  T7_RC=0
  python3 "${T7_SCRIPTS}/apply.py" "$OMO_ROOT" "$T7_DEST" "$T7_REL" "$ARTIFACT_PATH" "$PROFILE_DIR" "${OMO_T7_FAIL_AT:-}" || T7_RC=$?
  if [ "$T7_RC" -ne 0 ]; then
    # Reverse order, part 2: apply.py already restored the profile files and the
    # current pointer; a release directory THIS run promoted is revoked here.
    if [ "${T7_RC:-1}" = 2 ]; then
      # X5: an INCOMPLETE rollback gets its OWN wording. The clean-rollback sentence
      # ("restored byte-for-byte … removed") must never appear next to status 2: it
      # would assert a restore that did not happen, in the same breath as the scene
      # the operator needs in order to finish that restore by hand.
      echo "error: the profile step FAILED (rc=2) with an INCOMPLETE reverse-order rollback — the release directory is LEFT IN PLACE ON PURPOSE (${T7_DEST}), together with everything the rollback named above as NOT restored (the current pointer among them, when its own restore failed): a profile this run could not restore may still reference them." >&2
      echo "error: NO claim is made that the profile files are byte-for-byte restored. Work from the .bak paths printed above (the untouched original is at <file>.bak.first); only once the profile has been checked by hand should ${T7_DEST} and ${OMO_ROOT}/releases/current be removed." >&2
      rm -rf "$T7_SCRIPTS"
      # X5: the incomplete rollback has its OWN exit status, distinct from the 1 of a
      # clean reverse-order undo, so a caller never has to parse prose to learn that a
      # restore is still outstanding.
      exit 2
    fi
    if [ "${T7_PROMOTED:-0}" = 1 ]; then rm -rf "$T7_DEST"; echo "==> revoked the release directory this run promoted: ${T7_DEST}" >&2
    fi
    # X4: the empty scaffolding this run created goes with it — rmdir ONLY, so a root
    # that already existed, or a releases/ dir still holding a previous release, keeps
    # every byte of the user's content. apply.py has already un-linked the
    # node_modules faces it created and rmdir-ed those two empty dirs.
    rmdir "${OMO_ROOT}/releases" 2>/dev/null || true
    if [ "${T7_ROOT_PRE:-absent}" = absent ]; then rmdir "$OMO_ROOT" 2>/dev/null || true; fi
    echo "error: the profile step FAILED (rc=${T7_RC}) — the install was rolled back in reverse order: profile files restored byte-for-byte from the bytes read before the first write, the current pointer put back as it was, a release this run promoted was removed, and an install root this run created is removed too once it is empty. Re-run after fixing the reported cause." >&2
    rm -rf "$T7_SCRIPTS"
    exit 1
  fi
  rm -rf "$T7_SCRIPTS"
  echo
  echo "==> 安装根就绪 + profile 受管行已写入 (install root ready, profile rows declared)"
  echo "    product root      : ${T7_DEST}"
  echo "    current pointer   : ${OMO_ROOT}/releases/current -> ${T7_REL}"
  echo "    profile rows      : ${PROFILE_DIR}/cordis.patch.yml (MANAGED SECTION) + ${PROFILE_DIR}/package.json (four link: faces)"
  echo "    启动 (start)      : dsh --profile web   (重启 harness 后开新会话即得完整产品；无需再选协奏模式)"
  echo "    路由 env (routes) : DEEPSEEK_API_KEY 等模型凭据仍在 ${D}/.credentials.yaml；第二路由走 settings.yaml 的 llm-pi-ai（批3 前不变）"
  # P7-T16 批6 (M3): the health pointer used to name scripts/doctor-lite.mjs, a path that
  # does not exist inside an installed artifact — copying it verbatim gives MODULE_NOT_FOUND.
  # The success output now resolves the releases/current POINTER FILE (14-byte text, not a
  # directory) and names the in-artifact entry; the source-checkout path stays as a separate
  # hint so a developer reading this from a repo-side run is not misled.
  T7_HEALTH_REL="$(cat "${OMO_ROOT}/releases/current" 2>/dev/null || true)"
  [ -n "$T7_HEALTH_REL" ] || T7_HEALTH_REL="$T7_REL"
  echo "    健康检查 (health) : ${OMO_ROOT}/releases/${T7_HEALTH_REL}/acceptance/doctor-lite.mjs --cordis ${PROFILE_DIR}/cordis.patch.yml ；工件内入口，指针 releases/current 已解析（doctor-lite 只声明 --json/--cordis/-h，其余参数被静默忽略 —— docs 批7 R1-02）；源码 checkout 里同一脚本才是 scripts/doctor-lite.mjs ；boot 日志应见 [omo-agents]/[omo-hooks]/[omo-commands]/[omo-team] loaded 行与 [lsp-mcp] stdio server starting"
  echo "    验收 (acceptance) : 完整产品 = 四插件挂载 + 动态 omo-agents preset 组成；1+1 不再是上限（旧静态 preset 行已按受管字节清理）"
  echo "    卸载/回滚 (undo)  : profile 文件恢复各自的 .bak.<14位时间戳>（或从未被剪的 .bak.first），删除 ${T7_DEST} 与 ${OMO_ROOT}/releases/current 即回到安装前"
  exit 0
fi

# T12b-B1a: render_patch_block (the LEGACY renderer: persona/toolFilter/
# {{cwd}}/8-space re-indent) is DELETED — render_patch_block_child below is
# the ONLY renderer of the patch declaration block.

# CHILD_PRESET_ID — the explore child preset id, single source of the reference.
# T3-B1 裁定① pins `omo-<seatId>` (roster.ts presetId 'omo-explore' is the
# production truth); the installer rides the same id so doctor-lite's static
# reference check and the post-boot resolve see ONE name.
CHILD_PRESET_ID="omo-explore"

# render_patch_block_child — THE renderer since T12b-B1a (render_patch_block
# deleted; T11-B1 ruling 1;
# plan §4.7 "declarative 块改为 explore child preset 行 + concerto 行，顺序 child 先").
# Same two inputs as the deleted legacy renderer — the SAME downloaded
# template, no new yml carrier (ruling 1: 模板由安装器渲染) — re-shaped at
# render time:
#   • concerto row: the delegation row loses `persona:` (moved verbatim into the
#     child preset, §4.9 署名头不变), `toolFilter:` and `backgroundMode:` and gains
#     `agentPreset: omo-explore`; the `{{cwd}}` suffix line is removed EXACTLY once
#     (T2a stripCwdSuffix's installer-side twin); the legacy-only
#     `tool-subagent-list-agents` sub-path row drops (rc.2 exports have no
#     ./list-agents — F-B2a-1; the parent row keeps the four tools, zero loss).
#   • child preset row (FIRST in the insert block): persona + agent-instructions +
#     shell rows + tool-fs with EXPLICIT applyPatch:false (F-10) + tool-fs-search.
#     No control-plane row: 1+1 has NO restriction owner, so the child keeps NO
#     delegation surface physically (AC-6b; the legacy deny carries what the new
#     form expresses as row absence).
#   • two native-team overlay rows (agent-team / tool-agent-team, disabled:true)
#     carry a MANAGED marker each (T4-B2b overlay precedent; D18/F-11) — cut &
#     re-appended idempotently by write_patch_row; the post-boot tool-catalog
#     verification is the B2 driver's leg (ruling 3).
render_patch_block_child() { # <agent.cordis.yml 路径> <preset.yml 路径>
  [ "$#" -eq 2 ] || { echo "error: render_patch_block_child <agent.cordis.yml> <preset.yml>" >&2; return 2; }
  CHILD_PRESET_ID="${CHILD_PRESET_ID}" python3 - "$1" "$2" <<'PYCHILD' || exit $?
import json
import re
import sys

import yaml

class _JsLoader(yaml.SafeLoader):
    pass

def _js_expr(loader, node):
    if isinstance(node, yaml.ScalarNode):
        return {'__jsExpr': node.value}
    if isinstance(node, yaml.SequenceNode):
        return {'__jsExpr': loader.construct_sequence(node)}
    return {'__jsExpr': loader.construct_mapping(node)}

_JsLoader.add_constructor('tag:yaml.org,2002:js', _js_expr)

def _load(text):
    return yaml.load(text, Loader=_JsLoader)

def _fail(msg):
    print('render_patch_block_child: %s' % msg, file=sys.stderr)
    sys.exit(1)

CHILD = __import__('os').environ.get('CHILD_PRESET_ID', '')
if CHILD == '':
    _fail('CHILD_PRESET_ID not passed — refusing to emit an unnamed child preset')

comp_path, preset_path = sys.argv[1], sys.argv[2]
try:
    comp_text = open(comp_path, encoding='utf-8').read()
    preset_text = open(preset_path, encoding='utf-8').read()
except OSError as e:
    _fail('cannot read input: %s' % e)

preset = _load(preset_text) or {}
if not isinstance(preset, dict) or preset.get('name') is None \
        or preset.get('description') is None:
    _fail('%s must define name: and description: as strings' % preset_path)
for _k in ('name', 'description'):
    if not isinstance(preset[_k], str):
        _fail('%s: %s: parses to %s, not str' % (preset_path, _k, type(preset[_k]).__name__))
name, desc = preset['name'], preset['description']

lines = comp_text.split('\n')

# 1. The {{cwd}} suffix line: EXACTLY ONE, cut exactly once (R3-M-4 method: a
#    count gate, not find-first — zero or double means the template drifted).
RE_SUFFIX = re.compile(r'^[ \t]*suffix:[ \t]+Your working directory is \{\{cwd\}\}\.[ \t]*\r?$')
suffix_ix = [i for i, l in enumerate(lines) if RE_SUFFIX.match(l)]
if len(suffix_ix) != 1:
    _fail('expected EXACTLY 1 {{cwd}} suffix line in %s, found %d — the template '
          'drifted from the legacy contract; refusing to guess' % (comp_path, len(suffix_ix)))

# 2. Locate the explore delegation row and its row span (to the next top-level
#    dash entry at the same-or-shallower indent).
explore_ix = [i for i, l in enumerate(lines)
              if re.match(r'^[ \t]*- id:[ \t]*tool-subagent-explore[ \t]*\r?$', l)]
if len(explore_ix) != 1:
    _fail('expected EXACTLY 1 tool-subagent-explore row in %s, found %d' % (comp_path, len(explore_ix)))
ei = explore_ix[0]
dash_col = len(lines[ei]) - len(lines[ei].lstrip(' '))
key_col = dash_col + 4   # `- ` + `config:` nesting: the row's keys sit 4 deeper

# 3. Within the row: capture persona (moved verbatim), drop the banned trio
#    (persona/toolFilter/backgroundMode), add agentPreset after toolName.
persona_lines = []
kept = []
i = ei + 1
row_end = len(lines)
for j in range(ei + 1, len(lines)):
    s = lines[j]
    if s.strip() and (len(s) - len(s.lstrip(' '))) <= dash_col and s.lstrip().startswith('- '):
        row_end = j
        break
while i < row_end:
    l = lines[i]
    ind = len(l) - len(l.lstrip(' '))
    st = l.strip()
    if ind == key_col and st.startswith('backgroundMode:'):
        i += 1
        continue
    if ind == key_col and st.startswith('toolFilter:'):
        i += 1
        while i < row_end and (lines[i].strip() == ''
                               or (len(lines[i]) - len(lines[i].lstrip(' '))) > key_col):
            i += 1
        continue
    if ind == key_col and st.startswith('persona: |-'):
        i += 1
        block_start = i
        while i < row_end and (lines[i].strip() == ''
                               or (len(lines[i]) - len(lines[i].lstrip(' '))) > key_col):
            i += 1
        while i > block_start and lines[i - 1].strip() == '':
            i -= 1
        persona_lines.extend(lines[block_start:i])
        continue
    kept.append(l)
    if ind == key_col and st.startswith('toolName:'):
        kept.append(' ' * key_col + 'agentPreset: ' + CHILD)
    i += 1
if not persona_lines:
    _fail('no persona block captured from the explore delegation row — the new form '
          'must MOVE the persona into the child preset, not drop it (§4.9)')
if (' ' * key_col + 'agentPreset: ' + CHILD) not in kept:
    _fail('agentPreset row was not emitted after toolName: — refusing')

head_marker = [
    ' ' * dash_col + '# P6.5-T11 NEW SHAPE (rendered by the installer, no new yml carrier):',
    ' ' * dash_col + '# persona MOVED to child preset %s; toolFilter/backgroundMode dropped' % CHILD,
    ' ' * dash_col + '# (rc.2 refuses them at registration — T4-B2b); child tool面 = row absence.',
]
new_lines = lines[:ei] + head_marker + [lines[ei]] + kept

# 4. Suffix cut + legacy-only list-agents sub-path row (F-B2a-1); then the whole
#    transformed concerto text must carry ZERO banned bytes.
new_lines = [l for k, l in enumerate(new_lines) if k not in suffix_ix]
clean = []
drop_next_name = False
for l in new_lines:
    if drop_next_name and re.match(r'^[ \t]*name:[ \t]*[\'"]?@deepseek-ai/dsh-tool-subagent-control/list-agents', l):
        drop_next_name = False
        continue
    if re.match(r'^[ \t]*- id:[ \t]*tool-subagent-list-agents[ \t]*\r?$', l):
        drop_next_name = True
        continue
    drop_next_name = False
    # D2 (T2a 仲裁登记, "模板注释须零 {{ 字面量；T11 接入同门同法处理"): the
    # legacy comment that JUSTIFIED the suffix carries a `{{` literal and is stale
    # on this path — swap it for the new-shape sentence. A NON-comment line with
    # `{{` is still refused below, untouched.
    if '{{' in l:
        if l.lstrip().startswith('#'):
            clean.append('    # NEW SHAPE: no prompt variables at all — the ban is total here')
            clean.append('    # (T2a D2); the persona moved to child preset %s.' % CHILD)
            continue
        _fail('banned byte \'{{\' on a non-comment line of %s — refusing' % comp_path)
        continue
    clean.append(l)
comp_new = '\n'.join(clean)
if '{{' in comp_new:
    _fail('banned byte \'{{\' survives the new-shape transform of %s — refusing' % comp_path)
# KEY-level ban (not byte-level — prose comments may NAME the dropped keys; the
# loader never reads comments, so the contract is about KEYS): no parsed node in
# the transformed concerto may carry toolFilter:/backgroundMode: anywhere.
def _find_banned_key(node):
    if isinstance(node, dict):
        for k in ('toolFilter', 'backgroundMode'):
            if k in node:
                return k
        for v in node.values():
            hit = _find_banned_key(v)
            if hit:
                return hit
    elif isinstance(node, list):
        for v in node:
            hit = _find_banned_key(v)
            if hit:
                return hit
    return None
try:
    parsed_probe = _load(comp_new)
except yaml.YAMLError as e:
    _fail('transformed concerto no longer parses: %s: %s' % (e.__class__.__name__, e))
banned_hit = _find_banned_key(parsed_probe)
if banned_hit:
    _fail('banned KEY %r survives the new-shape transform of %s — refusing' % (banned_hit, comp_path))

# 5. Assemble the double-row block: child FIRST, concerto second, then the two
#    MANAGED native-team overlay rows (ruling 3; T4-B2b precedent).
CHILD_NAME = 'OMO Explore (1+1)'
CHILD_DESC = ('1+1 安装器线 explore 子 preset：persona 在此承载（§4.9 迁移），'
              'tool-fs 显式 applyPatch:false 与 write/edit 关（F-10）；无委派行=无委派面（AC-6b）。'
              '1+1 无 restriction owner：Host global working_directory 与 bundle 委派工具对协奏者可见（plan §4.7）。')
persona_block = '\n'.join('                ' + l[key_col + 2:] if l.startswith(' ' * (key_col + 2))
                          else ('' if l.strip() == '' else '                ' + l.lstrip(' '))
                          for l in persona_lines)

child_row = (
    '    - id: preset-' + CHILD + '\n'
    "      name: '@deepseek-ai/dsh-agent-preset'\n"
    '      config:\n'
    '        id: ' + CHILD + '\n'
    '        name: ' + json.dumps(CHILD_NAME, ensure_ascii=False) + '\n'
    '        description: ' + json.dumps(CHILD_DESC, ensure_ascii=False) + '\n'
    '        plugins:\n'
    '          - id: persona\n'
    "            name: '@deepseek-ai/dsh-persona'\n"
    '            config:\n'
    '              prefix: |-\n'
    + persona_block + '\n'
    '          - id: agent-instructions\n'
    "            name: '@deepseek-ai/dsh-agent-instructions'\n"
    '            config:\n'
    '              maxBytes: 65536\n'
    '          - id: tool-bash\n'
    "            name: '@deepseek-ai/dsh-tool-bash'\n"
    "            disabled: !!js process.platform === 'win32'\n"
    '          - id: tool-pwsh\n'
    "            name: '@deepseek-ai/dsh-tool-pwsh'\n"
    "            disabled: !!js process.platform !== 'win32'\n"
    '          - id: tool-fs\n'
    "            name: '@deepseek-ai/dsh-tool-fs'\n"
    '            config:\n'
    '              read: true\n'
    '              readImage: true\n'
    '              write: false\n'
    '              edit: false\n'
    '              applyPatch: false\n'
    '          - id: tool-fs-search\n'
    "            name: '@deepseek-ai/dsh-tool-fs-search'\n"
    '            config:\n'
    '              sampleOverCapGlobResults: false\n'
)

body = '\n'.join(ln if ln.strip() == '' else '        ' + ln
                 for ln in comp_new.rstrip('\n').split('\n'))
concerto_row = (
    '    - id: preset-concerto\n'
    "      name: '@deepseek-ai/dsh-agent-preset'\n"
    '      config:\n'
    '        id: concerto\n'
    '        name: ' + json.dumps(name, ensure_ascii=False) + '\n'
    '        description: ' + json.dumps(desc, ensure_ascii=False) + '\n'
    '        plugins:\n'
) + body + ('\n' if not body.endswith('\n') else '')

overlay = (
    "# OMO-INSTALLER:MANAGED native-team-disable id=agent-team name=@deepseek-ai/dsh-agent-team (D18/F-11 T11-B1 ruling 3 — 不采用原生 Team；boot 后工具目录验证归 B2 驱动)\n"
    "- id: agent-team\n"
    "  name: '@deepseek-ai/dsh-agent-team'\n"
    "  disabled: true\n"
    "# OMO-INSTALLER:MANAGED native-team-disable id=tool-agent-team name=@deepseek-ai/dsh-tool-agent-team (D18/F-11 T11-B1 ruling 3 — 不采用原生 Team；boot 后工具目录验证归 B2 驱动)\n"
    "- id: tool-agent-team\n"
    "  name: '@deepseek-ai/dsh-tool-agent-team'\n"
    "  disabled: true\n"
)

patch_text = '- insert:\n' + child_row + concerto_row + overlay

# 6. Round-trip self-check on the ASSEMBLED block (legacy renderer's discipline,
#    extended to the double row + overlay).
try:
    rendered = _load(patch_text)
    original_concerto = _load(comp_new)
except yaml.YAMLError as e:
    _fail('self-check could not parse the rendered block: %s: %s' % (e.__class__.__name__, e))
if not isinstance(rendered, list) or len(rendered) != 3:
    _fail('self-check: block must parse to 3 top-level entries (insert + 2 overlay), got %s'
          % (len(rendered) if isinstance(rendered, list) else type(rendered).__name__))
ins = rendered[0].get('insert')
if not isinstance(ins, list) or len(ins) != 2:
    _fail('self-check: insert block must carry exactly 2 rows (child + concerto)')
if ins[0]['id'] != 'preset-' + CHILD or ins[1]['id'] != 'preset-concerto':
    _fail('self-check: row ORDER must be child(preset-%s) BEFORE concerto, got %s,%s'
          % (CHILD, ins[0]['id'], ins[1]['id']))
try:
    got_c = json.dumps(ins[1]['config']['plugins'], sort_keys=True, ensure_ascii=False)
    want_c = json.dumps(original_concerto, sort_keys=True, ensure_ascii=False)
except (TypeError, KeyError, IndexError) as e:
    _fail('self-check could not read the rendered rows: %s' % e)
if got_c != want_c:
    _fail('self-check FAILED — rendered concerto config.plugins != transformed template\n'
          '  rendered: %s\n  original: %s' % (got_c[:400], want_c[:400]))
# T12b-B1d NAME/DESCRIPTION ROUND-TRIP GATE — the deleted legacy renderer's
# U+0085 gate, PORTED to the child renderer (closes the B1b REGISTERED GAP,
# installer-declaration-face T22: a raw U+0085 (NEL) rides json.dumps literally
# into a YAML double-quoted scalar, and PyYAML FOLDS it to a space on re-parse —
# measured teeth, see the T22 PY_NEL_PROBE. Only this round-trip can see the
# corruption, so EVERY rendered name/description (child row AND concerto row)
# must equal its source string exactly, or the install refuses.
_NEL_GATE_PAIRS = (
    ('concerto', ins[1]['config'], {'name': name, 'description': desc}),
    ('child preset ' + CHILD, ins[0]['config'],
     {'name': CHILD_NAME, 'description': CHILD_DESC}),
)
for _label, _cfg_row, _src_row in _NEL_GATE_PAIRS:
    for _k in ('name', 'description'):
        if _cfg_row.get(_k) != _src_row[_k]:
            _fail('SELF-CHECK FAILED — rendered %s %s does not round-trip U+0085-safe: '
                  'source %r re-parses to %r (a raw NEL U+0085 in a double-quoted scalar '
                  'folds to a space — refusing to ship a corrupted %s)'
                  % (_label, _k, _src_row[_k], _cfg_row.get(_k), _k))
exp_cfg = None
for g in ins[1]['config']['plugins']:
    if isinstance(g, dict) and isinstance(g.get('config'), list):
        for sub in g['config']:
            if isinstance(sub, dict) and sub.get('id') == 'tool-subagent-explore':
                exp_cfg = sub.get('config')
if exp_cfg is None:
    _fail('self-check: no tool-subagent-explore row survived the transform')
if sorted(exp_cfg.keys()) != ['agentOptions', 'agentPreset', 'maxDepth', 'provider', 'toolName']:
    _fail('self-check: new-shape delegation row keys must be exactly '
          '[agentOptions, agentPreset, maxDepth, provider, toolName], got %s' % sorted(exp_cfg.keys()))
child_cfg = ins[0]['config']
fs_rows = [r for r in child_cfg['plugins'] if isinstance(r, dict) and r.get('id') == 'tool-fs']
if len(fs_rows) != 1 or fs_rows[0].get('config', {}).get('applyPatch') is not False:
    _fail('self-check: child preset must mount EXACTLY one tool-fs row with applyPatch: false (F-10)')
if 'agentPreset: ' + CHILD not in patch_text:
    _fail('self-check: agentPreset reference absent from the rendered block')
for ov in rendered[1:]:
    if ov.get('disabled') is not True or ov.get('id') not in ('agent-team', 'tool-agent-team'):
        _fail('self-check: native-team overlay row must carry disabled: true, got %r' % ov)
sys.stdout.write(patch_text)
PYCHILD
}

# write_patch_row — installs one rendered patch block into a host cordis.patch.yml
# idempotently. Args: <cordis.patch.yml 路径> <block 文件路径> [受管 id CSV].
#
# T11-B1 ruling 7 (multi-row): the optional third arg names EVERY id this run
# manages (legacy default: just preset-concerto — byte-zero change). The new-shape
# invocation passes preset-concerto,preset-omo-explore,agent-team,tool-agent-team:
# every managed id's OLD rows are cut (text-level, same discipline), the block is
# re-appended whole (保序), and the post-write census counts each managed id.
# MANAGED overlay rows are recognised by their `# OMO-INSTALLER:MANAGED …id=<id>`
# marker; an overlay row WITHOUT the marker is the user's own row and is left
# untouched (loud skip semantics, T4-B2b: an id/name mismatch never rewrites).
#
# The delete has to be TEXT-level. Upstream dsh-app-boot/lib/index.js:87 does
# `data.push(...insert)` — top-level inserts are appended with NO dedup, so a
# second plain append leaves TWO preset-concerto rows; and the target form
# (`- id: preset-concerto` without `insert:`) warns and skips at :96-98 when
# that row does not exist yet, which on a first install means nothing gets
# installed at all. yaml.load→dump would also shred the user's own comments and
# indentation, so only the preset-concerto rows are cut. The new content goes
# to a temp file and only reaches the original through os.replace() after the
# YAML self-check passes, so a failed check never leaves a half-written patch.
write_patch_row() { # <cordis.patch.yml 路径> <block 文件路径> [受管 id CSV]
  [ "$#" -ge 2 ] && [ "$#" -le 3 ] || { echo "error: write_patch_row <cordis.patch.yml> <block> [managed-ids]" >&2; return 2; }
  python3 - "$1" "$2" "${3:-preset-concerto}" <<'PYROW' || exit $?
import json
import os
import re
import sys
import time

import yaml

TARGET = 'preset-concerto'
# Managed preset ids (rows this installer cuts and re-appends). Legacy invocations
# carry ONLY preset-concerto — byte-identical behaviour. The new-shape invocation
# adds the explore child preset plus the two MANAGED native-team overlay ids.
MANAGED_IDS = [x for x in sys.argv[3].split(',') if x.strip()]
MANAGED_IDS = [x.strip() for x in MANAGED_IDS]
if TARGET not in MANAGED_IDS:
    print('write_patch_row: internal error: TARGET %s missing from managed ids %r'
          % (TARGET, MANAGED_IDS), file=sys.stderr)
    sys.exit(1)
OVERLAY_IDS = [x for x in MANAGED_IDS if x not in ('preset-concerto', 'preset-omo-explore')]
MANAGED_SET = set(MANAGED_IDS)
# The text-level form①/② cut takes PRESET ids ONLY — an overlay id must never
# match a bare user row (`- id: agent-team` without our marker is USER content;
# deleting it would eat rows the installer does not own, T4-B2b loud-skip).
PRESET_IDS = [x for x in MANAGED_IDS if x not in OVERLAY_IDS]

# The `!!js` constructor (Cordis Loader dialect — same discipline the deleted
# carries raw JS through `!!js <expr>` tags and PyYAML has no constructor for
# tag:yaml.org,2002:js, so parse it into an opaque marker instead of dying.
class _JsLoader(yaml.SafeLoader):
    pass


def _js_expr(loader, node):
    if isinstance(node, yaml.ScalarNode):
        return {'__jsExpr': node.value}
    if isinstance(node, yaml.SequenceNode):
        return {'__jsExpr': loader.construct_sequence(node)}
    return {'__jsExpr': loader.construct_mapping(node)}


_JsLoader.add_constructor('tag:yaml.org,2002:js', _js_expr)


def _load(text):
    return yaml.load(text, Loader=_JsLoader)


def _fail(msg):
    print('write_patch_row: %s' % msg, file=sys.stderr)
    sys.exit(1)


class _InsertBlockCarriesUserContent(Exception):
    """The `- insert:` block holding the old target row ALSO carries the user's
    own non-dash lines (comments) but no other sub-entry. Cutting the target
    would leave a comment-only `insert:` (parses to `insert: null` — noise,
    not YAML), and dropping the whole block would silently erase the user's
    text: comments are not YAML nodes, so none of the self-checks
    (user_before / user_after / lost) can ever see that loss (PR #12 review).
    Refuse loudly instead — the caller exits BEFORE any byte is written."""


# The ONLY backup name shapes this script ever writes (see bak_path below):
# '<patch file>.bak.<%Y%m%d%H%M%S>', plus '<patch file>.bak.<same>.<N>' for a
# second backup inside the same second. '%Y%m%d%H%M%S' is exactly 14 ASCII
# digits, so "did this installer make this file?" is a decidable test on the
# NAME — and that shape test, not the prefix, is what scopes the deletion
# below.
# ASCII classes on purpose: Python's `\d` matches every Unicode decimal digit
# (category Nd), so `cordis.patch.yml.bak.١٢٣٤٥٦٧٨٩٠١٢٣٤` would match
# `\d{14}` and become a deletion candidate — a name `time.strftime('%Y…%S')`
# can NEVER produce, i.e. a file the user wrote by hand, which is precisely the
# data no retention policy may eat. `[0-9]` is the class the writer uses.
# group 1 captures the same-second collision suffix, which _prune_backups
# parses as an INTEGER (see the sort key there).
BACKUP_SHAPE = re.compile(r'[0-9]{14}(?:\.([0-9]+))?\Z')


def _prune_backups(target_path, keep=3):
    """Delete all but the newest `keep` backups THIS script produced.

    Without retention every re-run stacks another .bak.<timestamp> into the
    user's profile directory, unbounded.

    SCOPE, deliberately narrower than the prefix: a name is a deletion candidate
    only when it starts with '<patch file>.bak.' AND what follows is exactly 14
    ASCII digits, or 14 ASCII digits plus '.<N>' (this script's same-second
    collision suffix). Anything carrying the same prefix in a DIFFERENT name
    shape is not a file this script made and is KEPT — 'cordis.patch.yml.bak.mine',
    'cordis.patch.yml.bak.first' (this script's OWN permanent first-ever copy —
    immune by the same shape test),
    or the 'cordis.patch.yml.bak.before-my-edits' that this script's own uninstall
    hint invites the user to write with `ls -t <patch>.bak.[0-9]*`. Prefix alone
    would delete those silently, and a hand-kept user archive is precisely the
    data no retention policy may eat. Outside that prefix this function does not
    inspect, stat for deletion, or modify anything; its only filesystem
    operation is os.remove() of a name matching the shape above.

    THE SORT KEY, and why mtime alone is not enough: backups made inside the
    SAME second share one mtime, and there the tie must break on the collision
    suffix — as an INTEGER, not as text. Lexicographically '.bak.TS.10' sorts
    BEFORE '.bak.TS.2', so with 10+ collisions the text tie-break inverts
    creation order and the prune deletes the NEWEST backups, keeping stale
    ones; and the newest is exactly the file the uninstall hint (`ls -t … |
    head -n 1`) restores. A bare timestamp has no suffix and is the FIRST file
    made in its second, so it sorts as -1.

    This runs after os.replace() has put the new content in place, and a
    failure here is reported as a warning — the install already succeeded,
    leftover cruft must not turn it into a failed run.
    """
    d = os.path.dirname(target_path) or '.'
    prefix = os.path.basename(target_path) + '.bak.'
    entries = []
    try:
        for n in os.listdir(d):
            if not n.startswith(prefix):
                continue
            # Shape, not just prefix: a user's '<patch>.bak.<their own words>'
            # shares the prefix and must survive every prune forever.
            shape = BACKUP_SHAPE.match(n[len(prefix):])
            if not shape:
                continue
            try:
                mt = os.path.getmtime(os.path.join(d, n))
            except OSError:
                mt = 0
            # (mtime, same-second collision index, name): the integer suffix
            # keeps creation order readable past '.10', where text order flips.
            collide = shape.group(1)
            entries.append((mt, int(collide) if collide is not None else -1, n))
    except OSError as e:
        print('write_patch_row: WARNING: cannot list old backups in %s: %s' % (d, e))
        return
    entries.sort()
    for _, _, n in (entries[:-keep] if keep > 0 else entries):
        try:
            os.remove(os.path.join(d, n))
        except OSError as e:
            print('write_patch_row: WARNING: cannot remove old backup %s: %s' % (n, e))


# Form ①: a top-level target row `- id: preset-concerto`.
# Form ②: our patch row `- insert:` holding `    - id: preset-concerto` at
# column 4 (the depth render_patch_block_child emits).
# A quoted id — `- id: 'preset-concerto'` or `- id: "preset-concerto"` — is
# the same YAML scalar, and dsh-web-app's editor round-trip plausibly writes
# ids quoted, so both rows' patterns accept all three spellings. Quoted
# alternation rather than an optional quote class, so a mismatched
# `- id: 'preset-concerto"` cannot match.
# The trailing `\r?` keeps CRLF patch files upgradeable: lines come out of
# text.split('\n') with their '\r' still attached, and without it nothing here
# ever matches and the file never upgrades.
_ALTS = []
for _mi in PRESET_IDS:
    _ALTS.append(re.escape(_mi))
    _ALTS.append("'" + re.escape(_mi) + "'")
    _ALTS.append('"' + re.escape(_mi) + '"')
_TARGET_SCALAR = '(?:' + '|'.join(_ALTS) + ')'
RE_FORM1 = re.compile(r'^- id:[ \t]*' + _TARGET_SCALAR + r'[ \t]*\r?$')
RE_INSERT = re.compile(r'^- insert:[ \t]*\r?$')
RE_SUB_DASH = re.compile(r'^    - ')
RE_SUB_TARGET = re.compile(r'^    - id:[ \t]*' + _TARGET_SCALAR + r'[ \t]*\r?$')
# MANAGED overlay rows (ruling 3/7): marker comment + row + name line, cut as a
# unit on reinstall. The marker carries the expected id AND name — a row behind a
# marker whose name does not match the marker is loud REFUSED (T4-B2b: an id/name
# mismatch must never rewrite), an overlay row WITHOUT a marker is user content and
# is left alone (loud skip, reported in the final line).
RE_OVERLAY_MARKER = re.compile(r'^# OMO-INSTALLER:MANAGED native-team-disable id=([A-Za-z0-9_-]+) name=(\S+)')
RE_COMMENT = re.compile(r'^\s*#')


def _is_top_entry(ln):
    return ln.startswith('- ') or ln.rstrip('\r\n') == '-'


def _cuts_target_rows(text):
    """Return (new_text, dropped, swallowed_comments) with every
    preset-concerto row removed.

    The file is walked as a list of top-level entries: an entry runs from its
    column-0 `- ` line up to the next column-0 `- ` line or EOF, so user rows
    are copied out as they stand, comments included. Scope of that claim: per
    row. At file level the append step below can still add the one newline a
    file that ended without one was missing. One boundary is REFUSED rather
    than cut: an `- insert:` block whose only remaining content beside the
    target row is the user's own comments raises _InsertBlockCarriesUserContent
    — the cut cannot keep them (a comment-only `insert:` is not YAML anyone
    meant) and must not drop them silently (PR #12 review).

    `swallowed_comments` collects the comment lines dropped WITH a target row
    (inside its own subtree — e.g. an annotation the user wrote inside the
    installed block, PR #12 round 2): those are not YAML nodes either, so the
    caller warns about any the fresh block does not carry.
    """
    lines = text.split('\n')
    # MANAGED overlay pre-pass (ruling 3/7): cut `# OMO-INSTALLER:MANAGED …` +
    # its row + its name line as a unit. Marker/row id or name disagreement is a
    # loud REFUSE (never rewrite what the marker does not vouch for); overlay rows
    # WITHOUT a marker stay in the walk below as ordinary USER entries — untouched.
    ovy_kept = []
    oi = 0
    while oi < len(lines):
        om = RE_OVERLAY_MARKER.match(lines[oi].rstrip('\r\n'))
        if om and oi + 1 < len(lines) and lines[oi + 1].lstrip().startswith('- id:'):
            ov_id = lines[oi + 1].lstrip()[len('- id:'):].strip().strip('\'"')
            if ov_id != om.group(1):
                _fail('MANAGED overlay marker names id %s but the row behind it is id %s — '
                      'refusing to touch it; delete or fix the row by hand' % (om.group(1), ov_id))
            nm = re.match(r"^[ \t]*name:[ \t]*(\S+)[ \t]*\r?$", lines[oi + 2]) if oi + 2 < len(lines) else None
            ov_name = nm.group(1).strip('\'"') if nm else ''
            if ov_name != om.group(2).strip('\'"'):
                _fail('MANAGED overlay row %s carries name %s but its marker expects %s — '
                      'refusing to touch a row whose identity disagrees with its marker'
                      % (ov_id, ov_name, om.group(2)))
            oi += 3
            continue
        ovy_kept.append(lines[oi])
        oi += 1
    lines = ovy_kept
    starts = [i for i, ln in enumerate(lines) if _is_top_entry(ln)]
    bounds = starts + [len(lines)]
    spans = []
    if not starts or starts[0] > 0:
        spans.append((0, bounds[0], False))       # leading comments, keep as-is
    for k, s in enumerate(starts):
        spans.append((s, bounds[k + 1], True))

    kept = []
    dropped = 0
    swallowed = []
    for start, end, is_entry in spans:
        chunk = lines[start:end]
        if not is_entry:
            kept.extend(chunk)
            continue
        if RE_FORM1.match(chunk[0]):               # form ① — drop the whole row
            dropped += 1
            swallowed.extend(ln for ln in chunk[1:] if RE_COMMENT.match(ln))
            continue
        if RE_INSERT.match(chunk[0]) and any(RE_SUB_TARGET.match(ln) for ln in chunk[1:]):
            subs = []
            skip = False
            for ln in chunk[1:]:
                if RE_SUB_DASH.match(ln):
                    skip = bool(RE_SUB_TARGET.match(ln))
                elif skip and RE_COMMENT.match(ln):
                    # A comment line swallowed inside the target row's subtree
                    # (skip is latched from its `- id:` line to the next
                    # 4-column dash) — collect it for the caller's WARNING.
                    swallowed.append(ln)
                if not skip:
                    subs.append(ln)
            if any(RE_SUB_DASH.match(ln) for ln in subs):
                dropped += 1
                # Keep `- insert:` only while at least one other sub-entry
                # survives; an insert block with no entries left is noise, not
                # YAML. Non-dash lines (comments) ride along with the kept
                # block here — they are only at risk in the branch below.
                kept.append(chunk[0])
                kept.extend(subs)
            elif any(ln.strip() for ln in subs):
                # No sibling sub-entry survives, but the block carries the
                # user's OWN non-blank lines (comments). Dropping the block
                # would erase them silently (PR #12 review: measured rc=0 with
                # the comment gone, invisible to every self-check); keeping it
                # would emit a comment-only `insert:`. Refuse instead and let
                # the user move their text by hand — nothing is written yet.
                raise _InsertBlockCarriesUserContent(
                    '\n'.join(ln for ln in subs if ln.strip()))
            else:
                dropped += 1
            continue
        kept.extend(chunk)                          # user entry — untouched
    return '\n'.join(kept), dropped, swallowed


def _refs_target(entry):
    if not isinstance(entry, dict):
        return False
    if entry.get('id') in MANAGED_SET:
        return True
    ins = entry.get('insert')
    return isinstance(ins, list) and any(isinstance(x, dict) and x.get('id') in MANAGED_SET
                                          for x in ins)


def _target_entry(doc):
    for e in doc if isinstance(doc, list) else []:
        if not isinstance(e, dict):
            continue
        if e.get('id') == TARGET:
            return e
        ins = e.get('insert')
        if isinstance(ins, list):
            for x in ins:
                if isinstance(x, dict) and x.get('id') == TARGET:
                    return x
    return None


def _js_truthy(v):
    """JS truthiness — the coarsest reading of `group:` that is still honest.

    Python and JS diverge on exactly TWO families of value a YAML `group:` key
    can hold: containers `[]`/`{}` (truthy in JS, falsy in Python — hence the
    explicit container case) and YAML's `.nan`, which parses to float NaN and is
    TRUE in Python (`bool(float('nan'))`) while JS says `Boolean(NaN)` is
    false. Every scalar other than NaN agrees. The NaN case is not a behaviour
    defect: a truthy non-boolean `group` boots as a NON-group row on the live
    path anyway (see `_is_group_row` — the boot face checks `kind === "group"`,
    not the `group:` key), so reading `.nan` wide here can only ever add one
    conservative refusal, never a false allow. A `!!js <expr>` marker reaches
    this function as a dict and stays truthy, which is the same wide-and-safe
    side the mount path would see before any evaluation.
    """
    if v is None or v is False:
        return False
    if isinstance(v, (list, dict)):
        return True
    return bool(v)


def _provably_disabled(node):
    """Whether dsh can NEVER mount this row, judged from the YAML as written.

    Upstream's disabled test is `Boolean(options.disabled)` — any truthy value
    disables the row — and it walks OWNING PARENTS too, so a disabled ancestor
    group disables every child (cordis-plugin-loader/lib/index.js:334-341,
    :347-348; the Loader's own schema spells it out at
    dsh-app-boot/lib/index.js:2736-2738: "Boolean or !!js expression. The
    Loader coerces other truthy values as disabled"). A `!!js` expression is
    NOT provable without evaluating it, so it is not treated as disabled here —
    refusing is the safe side of that guess.

    This helper judges the `disabled:` KEY ONLY. The Loader's own disabled test
    carries one more step this helper deliberately does NOT copy: a row whose
    `options.group` is truthy short-circuits it (`if (this.options.group)
    return false`, cordis-plugin-loader/lib/index.js:335) and IGNORES its own
    `disabled`. That escape is applied by the CALLER, at the leaf — see the
    comment on the leaf test in _find_target_in_group_configs for why folding
    it in here would also disarm the whole-subtree prune.
    """
    v = node.get('disabled')
    if isinstance(v, dict) and '__jsExpr' in v:
        return False
    return _js_truthy(v)


def _is_group_row(node):
    """Whether dsh can mount this row's `config:` LIST as child DECLARATION rows.

    This is upstream's union, copied, NOT a narrower approximation of it —
    dsh-app-boot/lib/index.js:2100:
        (row.group === true || row.name === "cordis:group"
            || row.name === "@deepseek-ai/cordis-plugin-group")
            && Array.isArray(row.config)
    The three spellings are ALTERNATIVES: `group: true` is only one of three
    doors. A row that merely says `name: cordis:group`, one that carries
    `group: 'true'` (a STRING — YAML 1.1 quotes keep their type) or
    `group: yes` beside that name, and one that names the package
    `@deepseek-ai/cordis-plugin-group` with NO `group:` key at all, all mount
    their children. A guard narrower than this union lets the nested row
    through, the installer exits 0 with two live preset rows, and the next boot
    dies in dsh-agent-preset-registry with 'Duplicate agent preset: concerto'.

    The name door is the one the mount path itself uses: children are walked
    only when the row's plugin resolves to the group carrier — `cordis:group`
    is the builtin, `@deepseek-ai/cordis-plugin-group` the package that exports
    the very same Group (:3002-3023, `kind === "group"` at :3131-3134) — while
    `group:` "does not select the plugin implementation" (:2734). The union is
    kept anyway, and `_js_truthy` kept wide, because both are SUPERSETS of that
    mount test and this guard may never be narrower than the runtime. Stated
    honestly about the wide end: a truthy non-boolean `group` (e.g. `group:
    'yes'` under a plain plugin name) is NOT refused by a real boot —
    `validateMetadata`/`validateEntry` and their "group must be a literal
    boolean or null" rule (:2958) run on the diagnostic face and in
    `includePatches`, NOT on the live boot path (`prepareProfileEntries` →
    preflight), where mounting is decided by `kind === "group"`, i.e. by the
    row's PLUGIN, not by its `group:` key. Such a row boots — as a NON-group
    row, its `config:` never walked as declaration rows. So the wide guard is
    NOT "zero cost": it can refuse one install that would have booted. We
    take that cost on purpose — refusing once is cheaper than betting upstream
    never adds a `group:` type check to the boot face — but the cost is named
    here, not denied.
    """
    if not isinstance(node.get('config'), list):
        return False
    if node.get('group') is True:
        return True
    if node.get('name') in ('cordis:group', '@deepseek-ai/cordis-plugin-group'):
        return True
    return _js_truthy(node.get('group'))


def _group_reason(node):
    """Why `_is_group_row` accepted this row, spelled the way it is spelled."""
    if node.get('group') is True:
        return '`group: true`'
    name = node.get('name')
    if name in ('cordis:group', '@deepseek-ai/cordis-plugin-group'):
        return '`name: %s`' % name
    return '`group: %r` (truthy, not the boolean true)' % (node.get('group'),)


def _find_target_in_group_configs(node, path='document', inside=False, reason=''):
    """Path of the first preset-concerto row nested in a group row's config LIST.

    The text-level cut above and _refs_target/_target_entry only ever look at
    a top-level row's own `id:` and `insert:` — a `- id: preset-concerto`
    buried inside a user group row's `config:` list is INVISIBLE to all of
    them: the cut will not delete it, the hits==1 self-check will not count
    it, and the install would print success while leaving TWO presets whose
    config.id is 'concerto' in the profile. The next `dsh web` boot then dies
    upstream in dsh-agent-preset-registry/lib/index.js:503 with
    'Duplicate agent preset: concerto' — a profile installed broken, loudly
    only at the wrong time. Auto-deleting the nested row would mean rewriting
    the user's own group structure, so this installer refuses instead: this
    walk runs BEFORE the patch file or its backup is written (not even a .bak)
    and its caller exits non-zero.

    `inside` is a ROW-level flag, and that boundary is load-bearing: it marks a
    node the Loader mounts as a DECLARATION ROW — an element of a group's
    `config:` list, or a sub-item of an `insert:` that itself sits in such a
    list. It is deliberately NOT handed down into a row's own `config:`
    MAPPING: `config: { id: preset-concerto }` inside `- id: some-plugin` is
    that plugin's own config id, plain data the Loader never mounts as a row,
    and refusing it would block a perfectly legal install until the user
    renamed their plugin's config key. Groups are still found at any depth,
    because `_is_group_row` is a structural test on the row itself and does not
    depend on `inside`.

    A nested row the Loader can never mount is not a duplicate waiting to
    happen: `_provably_disabled` skips `disabled: true` (and any other truthy
    `disabled`) on the row itself and prunes whole subtrees under a provably
    disabled group, per the parent walk cited there. `disabled: !!js …` stays
    refused — unprovable here, and the wrong guess installs a broken profile.

    Returns `(path, reason)` — the reason being how the ENCLOSING group row is
    spelled, so the refusal can name it — or None.
    """
    if isinstance(node, list):
        for i, item in enumerate(node):
            hit = _find_target_in_group_configs(item, '%s[%d]' % (path, i),
                                                inside, reason)
            if hit:
                return hit
        return None
    if not isinstance(node, dict):
        return None
    # `and not _js_truthy(node.get('group'))` sits INSIDE the negated
    # provably-disabled test, at the leaf — and deliberately not in
    # _provably_disabled's body. WHY THE CLAUSE EXISTS AT ALL: the Loader's
    # disabled test short-circuits on `options.group` (cordis-plugin-loader/
    # lib/index.js:335, `if (this.options.group) return false`) — a row that
    # declares itself a group with a truthy `group:` IGNORES its own
    # `disabled`, so `disabled: true` on such a row buys nothing and it still
    # mounts. The old leaf skipped every `disabled: true` row and let exactly
    # that row through: rc=0, two `- id: preset-concerto` rows in the file,
    # `Duplicate agent preset: concerto` on the next boot. So the row escapes
    # the skip when it carries a truthy `group:`: it is not provably disabled
    # — it is provably LIVE, and the refusal must fire on it. WHY HERE AND NOT
    # IN THE HELPER: in the helper every truthy-`group:` row would become
    # 'not provably disabled', which also disarms the whole-subtree prune
    # below — name-disabled groups (`name: cordis:group, disabled: true`) and
    # even disabled truthy-`group:` groups would stop pruning, and the walk
    # would re-enter their children again everywhere: refusals where the rows
    # genuinely cannot mount. At the leaf the clause costs nothing —
    # _is_group_row already refuses truthy-`group:` rows with a nested target
    # whether disabled or not; this only stops `disabled: true` from granting
    # such a row a skip it has not earned.
    if (inside and node.get('id') == TARGET
            and not (_provably_disabled(node)
                    and not _js_truthy(node.get('group')))):
        return (path, reason)
    label = node.get('id')
    here = '%s#%s' % (path, label) if isinstance(label, str) else path
    if _provably_disabled(node) and _is_group_row(node):
        # PRUNE WHOLE SUBTREES, for real: a group row whose `disabled` is
        # provably truthy (the Loader honours it — the :335 `options.group`
        # short-circuit is about the ROW's own mount; the round-4 probe read
        # `group: true` + `disabled: true` as unmountable at boot too) mounts
        # nothing, so nothing below it can duplicate and this walk stops here.
        # Without this `return None` the generic `for key` loop below re-enters
        # the disabled row with inside=False, finds an INNER group row, and
        # treats its `config:` as declaration rows again — those rows cannot
        # mount, yet the install would be refused. That direction is safe but
        # over-eager; the prune makes the walk match what its docstring
        # claims. Pinned by T32's prune case; mutating this `return None`
        # away turns that case red.
        return None
    if _is_group_row(node):
        hit = _find_target_in_group_configs(node['config'], '%s.config' % here,
                                             True, _group_reason(node))
        if hit:
            return hit
    # key=str: legal YAML allows non-string mapping keys (`config: {1: a}`),
    # and a bare sorted() would die with a raw TypeError ('<' between str and
    # int) leaking out of the one-liner before any installer sentence (PR #12
    # review). The walk only needs a deterministic order, not a typed one.
    for key in sorted(node, key=str):
        # Sub-items of a NESTED `insert:` are rows as well; every other key of
        # a row holds data — including the row's own `config:` mapping, which
        # must never be read as a declaration row (see the `inside` note above).
        child_inside = inside and key == 'insert'
        hit = _find_target_in_group_configs(node[key], '%s.%s' % (here, key),
                                             child_inside, reason if child_inside else '')
        if hit:
            return hit
    return None


def _refuse_nested_group_target(text):
    """Loudly refuse an unrepresentable nested form — before the patch file and
    its backup are written (the directory this runs in may already exist).

    Top-level `- id: preset-concerto` rows and rows inside a top-level
    `- insert:` ARE safely expressible (the cut handles both) and are not
    touched here; only a target row sitting inside a GROUP row's `config:`
    LIST is refused, and only then — a group row per upstream's union in
    `_is_group_row`, which is wider than `group: true` alone.
    """
    try:
        doc = _load(text) if text.strip() else []
    except yaml.YAMLError:
        # Unparseable input is reported by the pre-parse below, in its own
        # words, at its own step; this guard stays out of its way.
        return
    for row in doc if isinstance(doc, list) else []:
        hit = _find_target_in_group_configs(row)
        if hit:
            where, reason = hit
            print('error: %s contains a `%s` declaration row nested INSIDE the '
                  '`config:` list of a %s row (%s). The installer cannot '
                  'safely replace it — the text-level cut would leave it in place, '
                  'and the profile would then carry two presets whose config.id is '
                  '\'concerto\', which makes dsh-agent-preset-registry throw '
                  '\'Duplicate agent preset: concerto\' on the next `dsh web` boot. '
                  'Delete that nested row from the patch file by hand and re-run '
                  'the installer.' % (patch_path, TARGET, reason, where),
                  file=sys.stderr)
            sys.exit(1)


def _str_keys(v):
    # YAML 1.1 allows non-string mapping keys (`config: {1: a}` is legal), and
    # json.dumps(sort_keys=True) dies comparing str with int — the same bare
    # TypeError class the group-walk's sorted(node) had (PR #12 review). The
    # dumps below exist for EQUALITY comparisons only, and both sides go
    # through this same coercion, so canonical order and equality survive.
    if isinstance(v, dict):
        return {str(k): _str_keys(x) for k, x in v.items()}
    if isinstance(v, list):
        return [_str_keys(x) for x in v]
    return v


def _dump(v):
    return json.dumps(_str_keys(v), sort_keys=True, ensure_ascii=False)


patch_path, block_path = sys.argv[1], sys.argv[2]

# A symlinked patch file (dotfiles layouts) must be operated on THROUGH the
# link: os.replace(tmp, link) would silently replace the LINK with a regular
# file and leave the real target byte-untouched — the install would report
# success while the file dsh actually reads never changes (PR #12 round 4,
# kimi; measured: rc=0, link gone, target unmodified). realpath resolves the
# whole chain (including symlinked parent dirs). The note is gated on a REAL
# link — realpath also absolutizes, and a merely-relative spelling must not
# print a false "is a symlink" (caught on review of this fix).
resolved_patch_path = os.path.realpath(patch_path)
if os.path.islink(patch_path) or resolved_patch_path != os.path.abspath(patch_path):
    print('write_patch_row: note: %s resolves to a symlinked location — '
          'operating on its target %s' % (patch_path, resolved_patch_path))
patch_path = resolved_patch_path

try:
    with open(block_path, 'rb') as f:
        block_text = f.read().decode('utf-8')
except OSError as e:
    _fail('cannot read block %s: %s' % (block_path, e))

# Missing patch file == empty document == empty initial content (no backup).
orig_bytes = b''
if os.path.exists(patch_path):
    try:
        with open(patch_path, 'rb') as f:
            orig_bytes = f.read()
    except OSError as e:
        _fail('cannot read %s: %s' % (patch_path, e))
orig_text = orig_bytes.decode('utf-8')

# Refuse the unrepresentable nested form FIRST — before the backup, before any
# byte OF THE PATCH FILE OR ITS BACKUP (and before the .tmp the rewrite stages
# through). The boundary is stated that way on purpose: the profiles/web
# directory this runs in is created by the shell BEFORE write_patch_row is
# called — `sh -x` shows mktemp -d, then mkdir -p, then this refusal — so the
# guard owns no directory, only the bytes below. See _refuse_nested_group_target
# for why a preset-concerto row inside a group row's config: list must never
# ride into the profile beside the freshly installed one.
_refuse_nested_group_target(orig_text)

# The cut may REFUSE (user comments riding inside the old row's `- insert:`
# block) — that lands before any byte of the patch file, its backup, or the
# staging .tmp exists, same boundary as the nested-group refusal above.
try:
    cut_text, dropped, swallowed_comments = _cuts_target_rows(orig_text)
except _InsertBlockCarriesUserContent as e:
    _fail('refusing to install over %s: the `- insert:` block holding the old '
          '%s row also carries your own comment line(s):\n%s\n'
          'Replacing the row would delete that text with it — comments are '
          'not YAML nodes, so no self-check could ever see the loss. Move or '
          'delete the comment by hand, delete the `- id: %s` sub-row, then '
          're-run. Nothing has been written.'
          % (patch_path, TARGET, e, TARGET))
new_text = cut_text
if new_text and not new_text.endswith('\n'):
    new_text += '\n'
new_text += block_text

try:
    orig_doc = _load(orig_text) if orig_text.strip() else []
    cut_doc = _load(cut_text) if cut_text.strip() else []
    block_doc = _load(block_text)
except yaml.YAMLError as e:
    _fail('cannot pre-parse the document: %s: %s' % (e.__class__.__name__, e))
if orig_doc is None:
    orig_doc = []
if cut_doc is None:
    cut_doc = []
if not isinstance(block_doc, list):
    _fail('%s must parse to a list' % block_path)
block_entry = _target_entry(block_doc)
if block_entry is None:
    _fail('%s contains no top-level %s entry' % (block_path, TARGET))
if not isinstance(cut_doc, list):
    cut_doc = []

if new_text == orig_text:
    # Idempotent re-run: the declared row is already in place byte-for-byte.
    # Writing anyway would stack a backup EQUAL TO the live file into
    # retention, and enough no-op runs would evict the only backup that still
    # holds the pre-install original (PR #12 review, measured: after four
    # no-op runs all three surviving backups equalled the installed state, so
    # the restore hint could only restore the file onto itself). No write, no
    # backup — retention still runs, to bound leftovers from installer
    # versions that backed up on refused/no-op runs.
    _prune_backups(patch_path, keep=3)
    print('write_patch_row: %s — already up to date (the %s row matches); '
          'nothing written, no backup taken' % (patch_path, TARGET))
    sys.exit(0)

# Rows the append must not disturb, counted on the CUT text — i.e. before the
# append, as the spec puts it. A pre-existing `- insert:` block that keeps a
# sibling of its own legitimately grows the user-row count, so comparing with
# the original file would false-fail there; the superset check below still
# catches a cut that ate a user row.
user_before = sum(1 for e in cut_doc if not _refs_target(e))
user_kept = sorted(_dump(e) for e in orig_doc if not _refs_target(e))

tmp_path = '%s.tmp.%d' % (patch_path, os.getpid())
bak_path = ''
try:
    d = os.path.dirname(patch_path)
    if d:
        os.makedirs(d, exist_ok=True)
    mode = 0o644
    if os.path.exists(patch_path):
        mode = os.stat(patch_path).st_mode
    with open(tmp_path, 'wb') as f:
        f.write(new_text.encode('utf-8'))
        f.flush()
        os.fsync(f.fileno())
    os.chmod(tmp_path, mode)

    # Self-check on what actually hit the disk, before it can become the file.
    with open(tmp_path, 'rb') as f:
        back = f.read().decode('utf-8')
    if back != new_text:
        _fail('read-back of %s differs from what was written' % tmp_path)
    doc = _load(back)
    if not isinstance(doc, list):
        _fail('patch file does not parse to a list')
    hits = sum(1 for e in doc if isinstance(e, dict) and _refs_target(e)
               and (e.get('id') == TARGET or (isinstance(e.get('insert'), list)
                   and any(isinstance(x, dict) and x.get('id') == TARGET for x in e['insert']))))
    if hits != 1:
        # The honest unmatched-shape hint is the BASE of this message, always,
        # and the CRLF advice is APPENDED to it for files that really carry CRLF
        # bytes. It used to be the other way round: on a CRLF file whose real
        # cause was an unmatched shape, the CRLF sentence REPLACED the honest
        # one, so the user ran dos2unix, re-ran, and got the same red with no
        # new information — `- id: preset-concerto  # note` fails the text-level
        # cut under LF just as hard as under CRLF.
        honest = ('%s contains a preset-concerto declaration shape this installer '
                  'recognises in prose but could not match at the text level '
                  '(e.g. `- id: %s` with a trailing comment, or sub-rows indented 6 '
                  'spaces instead of 4 under `- insert:`); delete that row by hand '
                  'and re-run.' % (patch_path, TARGET))
        # The BOM comes FIRST when the file starts with one: a UTF-8 BOM glues
        # invisible bytes onto the first line, so a first-line target row fails
        # the anchored cut for a reason the CRLF/trailing-comment hints cannot
        # name (PR #12 round 4, kimi — measured: BOM + first-line row got the
        # 6-space-indent advice).
        bom = ''
        if orig_bytes.startswith(b'\xef\xbb\xbf'):
            bom = ('%s starts with a UTF-8 BOM (EF BB BF) — the invisible bytes '
                   'glue themselves onto line 1 and defeat every anchored match. '
                   'Remove them (e.g. `sed -i \'1s/^\\xef\\xbb\\xbf//\' %s`) and '
                   're-run. ' % (patch_path, patch_path))
        crlf = ''
        if b'\r\n' in orig_bytes:
            crlf = ('If %s has CRLF line endings, convert it to LF first (e.g. '
                    'dos2unix) and re-run — but converting alone does NOT fix this '
                    'one: ' % patch_path)
        _fail('expected exactly 1 %s row after install, found %d (dropped %d '
              'pre-existing). %s%s%s' % (TARGET, hits, dropped, bom, crlf, honest))
    # Per-managed-id census (ruling 7): every managed id this run declares must sit
    # EXACTLY once in the installed file — the child preset row and the MANAGED
    # overlay rows included. A duplicate child preset dies at boot in
    # dsh-agent-preset-registry ('Duplicate agent preset'), so it dies HERE instead.
    census_ids = {}

    def _count_managed(node):
        if isinstance(node, dict):
            nid = node.get('id')
            if nid in MANAGED_SET:
                census_ids[nid] = census_ids.get(nid, 0) + 1
            ins = node.get('insert')
            if isinstance(ins, list):
                for x in ins:
                    _count_managed(x)

    for e in doc:
        _count_managed(e)
    bad_census = [pid for pid in MANAGED_IDS if census_ids.get(pid, 0) != 1]
    if bad_census:
        _fail('expected exactly 1 row per managed id %r after install, counts=%r'
              % (MANAGED_IDS, {p: census_ids.get(p, 0) for p in bad_census}))
    user_after = sum(1 for e in doc if not _refs_target(e))
    if user_after != user_before:
        _fail('the append disturbed user rows: %d before, %d after'
              % (user_before, user_after))
    after_kept = sorted(_dump(e) for e in doc if not _refs_target(e))
    lost = [d for d in user_kept if d not in after_kept]
    if lost:
        _fail('a pre-existing user row was cut: %s' % lost[0][:400])
    entry = _target_entry(doc)
    p_new = (entry or {}).get('config', {}).get('plugins')
    p_want = block_entry.get('config', {}).get('plugins')
    if not isinstance(p_new, list) or not isinstance(p_want, list):
        _fail('config.plugins is not a list (patch: %r)' % (p_new,))
    if len(p_new) != len(p_want):
        _fail('config.plugins length %d != block length %d' % (len(p_new), len(p_want)))
    for i, (got, want) in enumerate(zip(p_new, p_want)):
        if _dump(got) != _dump(want):
            _fail('config.plugins[%d] differs\n  patch:  %s\n  block: %s'
                 % (i, _dump(got)[:400], _dump(want)[:400]))
    # Comment lines the old target block carried AWAY: they were never YAML
    # nodes, so no check above could see them (PR #12 round 2 — an annotation
    # written INSIDE the installed block used to vanish silently on re-install,
    # rc=0). Not a refusal: the replaced block is installer-owned and upgrades
    # legitimately change OUR comments, so blocking would break upgrades — but
    # the dropped lines are named, so a user annotation is never lost silently.
    unseen_comments = [c for c in swallowed_comments if c.strip() not in block_text]
    if unseen_comments:
        print('write_patch_row: WARNING: the replaced %s block carried comment '
              'line(s) the new block does not have (yours, or ours removed by '
              'the upgrade). If any was YOURS, re-add it by hand:' % TARGET,
              file=sys.stderr)
        for c in unseen_comments:
            print('    %s' % c.strip(), file=sys.stderr)
    # Every check has passed — the new content is proven. Only NOW is the
    # original backed up, immediately before it is replaced: a backup written
    # earlier outlived every REFUSED install and stacked unpruned (PR #12
    # review, measured: five refused runs left five .bak files). The patch
    # file and its backup are read and written in binary mode, so a restored
    # .bak holds the exact bytes that were in the file before the rewrite.
    if os.path.exists(patch_path):
        bak_path = '%s.bak.%s' % (patch_path, time.strftime('%Y%m%d%H%M%S'))
        n = 1
        while os.path.exists(bak_path):
            bak_path = '%s.bak.%s.%d' % (patch_path, time.strftime('%Y%m%d%H%M%S'), n)
            n += 1
        try:
            with open(bak_path, 'wb') as f:
                f.write(orig_bytes)
        except OSError as e:
            _fail('cannot write backup %s: %s' % (bak_path, e))
        # The FIRST pre-install original also gets a permanent copy outside
        # the retention shape: '.first' never matches _prune_backups'
        # [0-9]{14} test, so it survives every prune — including the ones
        # refused runs run (PR #12 round 2: with keep=3 alone, four
        # content-changing reinstalls evicted the only backup that predates
        # the installer, and the restore hint could only restore the file
        # onto itself — measured). Written once, never overwritten: it holds
        # the state before the installer FIRST touched the file.
        first_path = '%s.bak.first' % patch_path
        if not os.path.exists(first_path):
            try:
                with open(first_path, 'wb') as f:
                    f.write(orig_bytes)
            except OSError as e:
                # The timestamped backup above exists; the safety copy must
                # not turn a proven install red.
                print('write_patch_row: WARNING: cannot write %s: %s'
                      % (first_path, e), file=sys.stderr)
    os.replace(tmp_path, patch_path)
except SystemExit:
    if os.path.exists(tmp_path):
        os.remove(tmp_path)
    raise
except (OSError, TypeError, KeyError, IndexError, ValueError, yaml.YAMLError) as e:
    if os.path.exists(tmp_path):
        os.remove(tmp_path)
    _fail('%s: %s' % (e.__class__.__name__, e))
finally:
    # Retention runs on EVERY outcome, refusal included: older installers had
    # already written their backup by the time a check refused, and nothing
    # ever pruned those. _prune_backups cannot turn a run red — it warns and
    # continues, and only ever touches the strict timestamp shape.
    _prune_backups(patch_path, keep=3)
if os.path.exists(tmp_path):
    os.remove(tmp_path)

print('write_patch_row: %s — 1 %s row (dropped %d old), %d user row(s) kept%s'
      % (patch_path, TARGET, dropped, user_after,
         ', backup %s' % bak_path if bak_path else ', no backup'))
PYROW
}

# stage_sources — download the two preset sources into <dir> and apply the
# EXPLORE_PROVIDER / EXPLORE_MODEL override. Args: <dir>.
#
# The override MUST run on the freshly downloaded, NOT YET INDENTED source
# text: the rewriter below matches `agentOptions:` / `provider:` / `model:` at
# the indentation the source files themselves use. render_patch_block_child shifts the
# whole composition 8 columns right, after which those rows no longer match —
# so rewrite first, render second. Both install faces download through this one
# function, which is also why the Python block exists exactly once.
stage_sources() { # <下载目标目录>
  [ "$#" -eq 1 ] || { echo "error: stage_sources <dir>" >&2; return 2; }
  mkdir -p "$1"
  if [ -n "${OMO_INSTALL_ARTIFACT:-}" ]; then
    # P7-T15 批12 (B2-11 semantic, ruling): the COMPLETE-PRODUCT artifact face must
    # not depend on an online preset fetch. Measured failure: the tag legs below point
    # at `${TAG}/patches/omo-dsh/omo-agents-current/preset/…`, and when the release tag
    # is not on the remote (a re-freeze moves it, or the machine is offline) the artifact
    # install dies with `curl: (22) … 404` before a single byte is written — the artifact
    # itself already ships both templates byte-for-byte:
    #   <top>/plugins/omo-agents/concerto/agent.cordis.child-preset.yml
    #   <top>/plugins/omo-agents/concerto/preset.yml
    # (verified with cmp against patches/omo-dsh/omo-agents/concerto/ in this checkout).
    # So the artifact face stages them out of the container — zero network beyond the
    # dsh/pnpm preflight, and no coupling between an installed artifact and a mutable tag.
    _af_art="${ARTIFACT_PATH:-${OMO_INSTALL_ARTIFACT}}"
    _af_a="$(tar tzf "$_af_art" 2>/dev/null | grep -E '/plugins/omo-agents/concerto/agent\.cordis\.child-preset\.yml$' | head -n 1)"
    _af_p="$(tar tzf "$_af_art" 2>/dev/null | grep -E '/plugins/omo-agents/concerto/preset\.yml$' | head -n 1)"
    if [ -z "$_af_a" ] || [ -z "$_af_p" ]; then
      echo "error: the artifact '${_af_art}' does not contain the preset templates (looked for */plugins/omo-agents/concerto/agent.cordis.child-preset.yml and */plugins/omo-agents/concerto/preset.yml) — an artifact-face install is self-contained by definition, so a container without them is refused rather than silently fetched from tag ${TAG}. Nothing has been written here." >&2
      exit 1
    fi
    tar -xzOf "$_af_art" "$_af_a" > "$1/agent.cordis.yml" || { echo "error: cannot read ${_af_a} out of ${_af_art}" >&2; exit 1; }
    tar -xzOf "$_af_art" "$_af_p" > "$1/preset.yml" || { echo "error: cannot read ${_af_p} out of ${_af_art}" >&2; exit 1; }
    echo "==> staged the preset sources OUT OF THE RELEASE ARTIFACT (self-contained, zero network): ${_af_a} + ${_af_p} (tag ${TAG} is NOT consulted on this face)"
    if [ -n "${EXPLORE_PROVIDER:-}${EXPLORE_MODEL:-}" ]; then
      echo "==> note (artifact face): EXPLORE_PROVIDER/EXPLORE_MODEL is applied to the container-staged template below; on this face the template carries 10 agentOptions rows, so the rewriter has teeth — the counters it prints are the proof, not this line"
    fi
  elif [ "${OMO_INSTALL_FROM_LOCAL:-}" = "1" ]; then
    # T11-B1 ruling 6 (dev-only): copy the preset sources from THIS checkout so
    # the fresh-install driver (B2) can verify changes that no tag carries yet.
    # Resolved from $0 — which means it only works from a checkout, never through
    # the curl one-liner ($0 there is the shell itself); refusing loudly is the
    # honest arm of that. Default (unset): the GitHub tag legs below, byte-zero
    # behaviour change.
    _local_root="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE:-$0}")" 2>/dev/null && pwd)" || _local_root=""
    _local_preset="${_local_root:-/nonexistent}/../patches/omo-dsh/omo-agents-current/preset"
    if [ ! -f "${_local_preset}/agent.cordis.yml" ] || [ ! -f "${_local_preset}/preset.yml" ]; then
      echo "error: OMO_INSTALL_FROM_LOCAL=1 but no checkout preset sources at ${_local_preset} — this flag needs a checkout (it cannot work through the curl one-liner). Unset it for the GitHub-tag install. Nothing has been written here." >&2
      exit 1
    fi
    cp "${_local_preset}/agent.cordis.yml" "$1/agent.cordis.yml"
    cp "${_local_preset}/preset.yml" "$1/preset.yml"
    echo "==> WARNING: OMO_INSTALL_FROM_LOCAL=1 — staged preset sources from the LOCAL checkout ($(CDPATH= cd -- "${_local_preset}" && pwd)), NOT from tag ${TAG}; dev-only, never for a real install"
  else
    curl -fsSL "${BASE}/patches/omo-dsh/omo-agents-current/preset/agent.cordis.yml" -o "$1/agent.cordis.yml"
    curl -fsSL "${BASE}/patches/omo-dsh/omo-agents-current/preset/preset.yml" -o "$1/preset.yml"
  fi

  if [ -n "${EXPLORE_PROVIDER:-}${EXPLORE_MODEL:-}" ]; then
    need python3
    EXPLORE_PROVIDER="${EXPLORE_PROVIDER:-}" EXPLORE_MODEL="${EXPLORE_MODEL:-}" python3 - "$1/agent.cordis.yml" <<'PY'
import os, sys, json
path = sys.argv[1]
lines = open(path).read().split('\n')
p = os.environ.get('EXPLORE_PROVIDER') or ''
m = os.environ.get('EXPLORE_MODEL') or ''
in_agent_options = False
for i, l in enumerate(lines):
    if l.strip() == 'agentOptions:':
        in_agent_options = True
        continue
    if in_agent_options:
        if l.strip().startswith('provider:') and p:
            # F3 — the quoted BOUNDARY, stated exactly, in the same words the
            # render site uses for its own json.dumps: json.dumps escapes the
            # double-quote, the backslash, and every C0 control below U+0020
            # (\n, \t, ...), so the value written here stays ONE double-quoted
            # YAML scalar against exactly those characters. It makes no promise
            # about the rest, and the rest differs from the render site by one
            # flag: this call runs with json.dumps' DEFAULT ensure_ascii=True,
            # so every non-ASCII character — U+0085 (NEL), U+2028, U+2029
            # included — is written as a \uXXXX escape and no raw line-break
            # byte ever reaches the file, where the render site passes them
            # through raw and catches the damage with its round-trip
            # self-check. Neither is what makes THIS line safe: the shell-side
            # identifier gate near the top of this script already rejects any
            # EXPLORE_PROVIDER / EXPLORE_MODEL not matching
            # ^[a-zA-Z0-9._-]+$, so no hostile character reaches this
            # json.dumps at all. The quoting is the belt; that gate is the
            # braces, and there is no round-trip self-check behind it here — so
            # nothing beyond what the gate proves is claimed.
            lines[i] = l.split(':')[0] + ': ' + json.dumps(p)
        if l.strip().startswith('model:') and m:
            lines[i] = l.split(':')[0] + ': ' + json.dumps(m)
        if l.strip() and not l.startswith(' '):
            in_agent_options = False
open(path, 'w').write('\n'.join(lines))
PY
    echo "==> explore route overridden (provider=${EXPLORE_PROVIDER:-<unchanged>} model=${EXPLORE_MODEL:-<unchanged>})"
  fi
}

# ---- install face -----------------------------------------------------------
# Why this is straight-line now (P4.5-T13): dsh 0.1.x file-discovered presets
# out of $DSH_HOME/.agent-presets/; dsh >= 0.2 dropped that directory scan
# completely — the Loader composes only what a profile DECLARES, i.e. the rows
# of $DSH_HOME/profiles/<profile>/cordis.patch.yml. On 0.2 a preset file sitting
# in .agent-presets/ is dead weight: no error, no preset, an installer that lied.
# Ruling D17 (commit 2323658) dropped 0.1.x, so the version gate above REFUSES
# dsh < 0.2 by name and the old two-face `case` — whose `filediscovery` arm
# could now only ever be reached by a version this installer rejects — was
# deleted with it. DSH_FACE has exactly one assignment ("declaration"); the
# declaration face renders the preset into a single `- insert:` row and installs
# it with write_patch_row: idempotent, and it copies each user entry of the
# patch file through as it stands — the only byte change the rewrite can make
# outside the new block is appending the newline a file that ended without one
# was missing.
# No package.json is written on purpose: dsh creates it on first boot
# (dsh-app-boot/lib/index.js:972-975), and :589 keeps that bootstrap from ever
# overwriting the cordis.patch.yml we just wrote.
# Dependency guards up front, BEFORE any directory or file is created:
# render_patch_block_child and write_patch_row both need python3 plus PyYAML,
# and without these lines a missing yaml module surfaces as a bare
# traceback after the target directory already exists.
need mktemp
need python3
if ! python3 -c 'import yaml' >/dev/null 2>&1; then
  echo "error: PyYAML required for the dsh >= 0.2 install path (pip install pyyaml)" >&2
  exit 1
fi
# agent-preset-registry precondition, asserted BEFORE anything is written.
# Basis: upstream dsh-agent-preset/lib/index.js:10 declares
# `static inject = ["agentPresets"]` — the plugin pulls the registry from
# the service scope, so a declared row only mounts while an
# agent-preset-registry service is in scope, and on 0.2.x that ships with
# @deepseek-ai/dsh-web-app. A profile that bundles no registry takes the
# row quietly and mounts nothing (the roster goes `broken`, nothing
# throws), so refuse here instead of shipping a silent no-op.
python3 - "${D}/profiles/web/package.json" <<'PYASSERT' || exit 1
import json
import sys

path = sys.argv[1]
WEB_APP = '@deepseek-ai/dsh-web-app'
try:
    with open(path, encoding='utf-8') as f:
        doc = json.load(f)
except FileNotFoundError:
    print('==> %s does not exist yet — on first boot dsh writes the web profile '
          'from its built-in template, whose bundles are @deepseek-ai/dsh-base + '
          '%s (the latter carries the agent-preset-registry row).' % (path, WEB_APP))
    sys.exit(0)
except (OSError, ValueError) as e:
    print('error: cannot read/parse %s to confirm agent-preset-registry will be in '
          'scope: %s: %s' % (path, e.__class__.__name__, e), file=sys.stderr)
    sys.exit(1)
dsh = doc.get('dsh') if isinstance(doc, dict) else None
profile = dsh.get('profile') if isinstance(dsh, dict) else None
bundles = profile.get('bundles') if isinstance(profile, dict) else None
if not isinstance(bundles, list) or WEB_APP not in bundles:
    # The message promises to name the ACTUAL bundles value, so a non-list
    # must be shown as its raw repr, not laundered into 'null' — the user
    # reading this needs to see the string they actually wrote, not a value
    # the file never carried.
    if isinstance(bundles, list):
        bundles_shown = json.dumps(bundles, ensure_ascii=False)
    else:
        bundles_shown = 'raw value %r — not a list' % (bundles,)
    print('error: %s does not bundle %s — this profile brings no '
          'agent-preset-registry, so the preset-concerto declaration row cannot '
          'mount (silent failure: roster broken, nothing throws). Re-run against a '
          'web profile that bundles %s, or install through the plugin line '
          'instead. (dsh.profile.bundles=%s)'
          % (path, WEB_APP, WEB_APP, bundles_shown), file=sys.stderr)
    sys.exit(1)
print('==> %s bundles %s — agent-preset-registry is in scope for the declared row'
      % (path, WEB_APP))
PYASSERT
if [ -n "${OMO_INSTALL_ARTIFACT:-}" ]; then
  echo "==> installing concerto preset (staged from the release artifact, not from tag ${TAG}) as a declared row of ${DECL_PATCH}"
else
  echo "==> installing concerto preset (tag ${TAG}) as a declared row of ${DECL_PATCH}"
fi
TMP_SRC="$(mktemp -d)"
# EXIT cleans up on the normal/error path; the signal trap must also EXIT —
# a handler that only deletes the staging dir lets the script run on past the
# interruption (measured under dash: SIGINT mid-run, script reached the last
# line; PR #12 review). 130 = 128 + SIGINT, the conventional signal exit.
trap 'rm -rf "${TMP_SRC:-}" 2>/dev/null || true' EXIT
trap 'rm -rf "${TMP_SRC:-}" 2>/dev/null; exit 130' INT TERM HUP
stage_sources "${TMP_SRC}"
# mkdir only AFTER the downloads succeeded, so a failed curl leaves no
# empty profiles/web/ behind.
mkdir -p "${D}/profiles/web"
# T12b-B1a 单形：child-preset 是唯一渲染形（render_patch_block 已删）。
# explore child preset row FIRST, concerto row second, plus the two MANAGED
# native-team overlay rows (ruling 3). The staged template is re-shaped at
# render time — no new yml carrier.
{
  render_patch_block_child "${TMP_SRC}/agent.cordis.yml" "${TMP_SRC}/preset.yml" > "${TMP_SRC}/block.yml"
  write_patch_row "${DECL_PATCH}" "${TMP_SRC}/block.yml" "preset-concerto,preset-omo-explore,agent-team,tool-agent-team"
  echo "==> declared preset-omo-explore + preset-concerto (child BEFORE concerto) + MANAGED native-team overlay (agent-team/tool-agent-team disabled:true) in ${DECL_PATCH}"
  echo "==> boundary (1+1, child-preset shape) — the record, spelled out (plan §4.7 R2-H-3/R3-H-1, F-10, F-11):"
  echo "    - NO restriction owner on the 1+1 line: Host global working_directory AND bundle-global delegation tools (subagent_codex/subagent_claude_code) stay VISIBLE to the conductor; write/edit are hidden by the explore child preset's tool-fs knobs (write:false edit:false)."
  echo "    - apply_patch ABSENT: child preset tool-fs config sets applyPatch:false EXPLICITLY (rc.2 F-10, default-false is not trusted). The post-boot tool-schema assertion of its absence is the fresh-install driver's (B2) leg."
  echo "    - native agent-team / tool-agent-team NOT adopted: MANAGED disabled:true overlay rows carry the boundary (D18/F-11); post-boot tool-catalog verification that team_task_* do not clash with the omo-team surface is the B2 driver's leg."
  echo "    - bundle composition: bundle OPEN = NOT SUPPORTED on this line (named warning right here); bundle CLOSED = delegation tools must be assert-absent (B2 driver assertion)."
}
echo "==> declared preset-concerto in ${DECL_PATCH}; previous content (if any) backed up to ${DECL_PATCH}.bak.<timestamp> (newest 3 kept); the FIRST pre-install original is also kept as ${DECL_PATCH}.bak.first (never pruned)"

if [ -n "${NO_PIAI:-}" ]; then
  echo "==> NO_PIAI=1 — skipping pi-ai settings; point agentOptions at your own second route"
else
  if grep -q '^llm-pi-ai:' "${SET}" 2>/dev/null; then
    echo "==> llm-pi-ai section already present in ${SET} — left untouched"
  else
    echo "==> adding llm-pi-ai section to ${SET}"
    # F4 (PR #1 review): the file may not end with a newline — a missing
    # leading one would glue the block onto the previous entry.
    last="$(tail -c 1 "${SET}" 2>/dev/null || true)"
    if [ -n "$last" ] && [ "$last" != "$(printf '\n')" ]; then
      printf '\n' >> "${SET}"
    fi
    printf 'llm-pi-ai:\n  providers:\n    deepseek:\n      apiKeyEnv: DEEPSEEK_API_KEY\n' >> "${SET}"
  fi
fi

echo "==> checking credential DEEPSEEK_API_KEY (key name only, value never printed)"
if grep -q '^DEEPSEEK_API_KEY' "${D}/.credentials.yaml" 2>/dev/null; then
  echo "    credential found"
else
  echo "    WARNING: DEEPSEEK_API_KEY not found in ${D}/.credentials.yaml — configure it before delegating"
fi

echo
echo "done. Restart the harness, open a NEW session, and pick 协奏模式 (Concerto Mode)."
echo "30s check: ask 'which delegation tools do you see?' -> the CONDUCTOR sees only call_omo_explore; explore children see none."
# Uninstall guidance (P4.5-T13: declaration face only — the filediscovery arm
# was deleted with the MINOR==1 leg; dsh < 0.2 is refused at the version gate,
# so there is no `.agent-presets/concerto` this installer writes anymore).
# Never rm -rf the patch file: it also carries the user's own rows.
# The restore glob is timestamp-shaped on purpose: '.bak.*' would also match
# the user's own '.bak.mine' archive, which no retention policy eats and
# which `ls -t` would happily hand back over the real backup.
echo "uninstall: edit ${DECL_PATCH} and delete ONLY the '- insert:' block whose row is '- id: preset-concerto' — do NOT delete the file, it holds your own rows too."
echo "           or restore the newest INSTALLER backup (timestamp-shaped names only, your own .bak.mine is never matched): cp \"\$(ls -t \"${DECL_PATCH}\".bak.[0-9]* 2>/dev/null | head -n 1)\" \"${DECL_PATCH}\"   (optionally remove the llm-pi-ai section from ${SET})"
echo "           or your TRUE pre-install original, if it exists (written once, never pruned, and the timestamp glob above never matches it): cp \"${DECL_PATCH}.bak.first\" \"${DECL_PATCH}\""
