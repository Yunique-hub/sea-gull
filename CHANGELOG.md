# Changelog

本文件格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [Unreleased]

### Fixed

- 演练台「环境适配 → 自动分配」不再只做目录扫描：现在会保留已有工具，并从官方 GitHub 发布页下载缺失项、校验 SHA-256、解压后写入 `toolkitDir` 和逐工具路径；点击后显示后台安装进度，结束后自动刷新「工具 N/15」。
- 安装目录留空时使用默认工具箱 `$DSH_HOME/redteam/toolkit`；已保存过 `toolkitDir` 时沿用当前工具箱。`platformSummary` 同时返回 `defaultToolkitDir`，面板不再把 `$DSH_HOME` 当占位文本直接发起请求。
- 工具下载在配置了 `HTTPS_PROXY` / `ALL_PROXY` 时走 curl，并读取 Windows 用户级 WinINET 代理；代理不可用时自动回退直连，本机无 curl 时回退 Node fetch。代理只影响本次安装下载，不修改系统网络设置。
- Nmap 使用官方 7.92 Windows 便携 zip（官方最后一个 Windows zip，SHA-256 与 nmap.org digest 一致）；Masscan 由本仓库 GitHub Actions 从 `SwampSec/masscan-windows` 固定提交构建并以 release 资产发布。Windows x64 上 15 项均可自动安装；Masscan 实际扫描仍需 Npcap/WinPcap，安装结果与面板提示会明确说明。
- 记录 Windows Defender 对随包 `scripts/redteam-setup.sh` 的 `HackTool:Linux/RedTeamToolkit!AMTB` 误报；安装器不自动修改安全设置，必要时由管理员把工具目录和插件目录加入排除。

## [1.1.3] - 2026-11-25

### Changed

- 适配官方 Windows Harness 0.2.2-rc.5：15 处漂移补丁覆盖 typed sandbox、系统提示词组装、agent loop、紧凑客户端 bundle、拆分后的工具流水线/PTC 执行器及新 shell 锚点。
- 安装与验证脚本先实际执行 `--version` 再选择 Python，避免 Windows 商店应用执行别名被误判为可用解释器；测试通过环境变量、常见目录和 Git for Windows 注册表定位真实 Bash。
- 红队历史资料保留 23 个 Markdown 条目，把两处会触发 Defender 的可执行 PHP 样例替换为明确的授权测试占位符。

### Validation

- 新增 0.2.2 宿主变体、Python/Bash 探测、红队资料完整性与客户端回归；源码、vendor、真实桌面结果见 [VERIFICATION V](docs/VERIFICATION.md)。

## [1.1.2] - 2026-11-02

### Added

- 新增远程一键卸载还原命令。Windows 桌面端在一次执行中完成官方密封包预检、补丁 revert、profile/插件清理、`app.asar` 恢复、活动 `resources/app` 清理和官方客户端重启。

### Safety

- 缺少官方 `app.asar` / `.sealed.bak`，或活动 `resources/app` 是链接时，在修改 profile 和插件前停止；递归清理目标固定且校验为安装根下的 `resources/app`。
- 卸载保留用户已有 `prompt-inject.md`、项目、技能、偏好、账号、凭据、工具目录和历史备份；只清理海鸥托管挂载、插件、旧规则与当前活动补丁目录。

### Validation

- 安装器增加“可还原预检失败时零修改”“密封包恢复 + 活动目录清理”“卸载后用户提示词逐字节不变”“预安装不改写 profile 正文”和“工具目录未变时配置零写入”回归；海鸥 176/176、vendor 40/40、隔离安装、真机卸载/官方启动/重新安装结果见 [VERIFICATION U](docs/VERIFICATION.md)。

## [1.1.1] - 2026-11-02

### Changed

- 合并 dsh-purge 1.1.87（上游正式版提交 `335ddee90f4887981a4b2d2982c056a8f035c929`）：纳入桌面/Web 预检、独立桌面换包助手、原子状态写入、Web 回收、子任务控制与安装可靠性修复。
- 保留海鸥单一人格源、WelcomeNotice 根挂载移除、Steer/Queue 行为、项目与技能刷新兼容、海鸥更新托管及本地范围闸移除；上游 anchor 人格功能默认关闭，避免出现第二人格源。
- 一键安装/更新命令默认携带 Apply：下载、部署、依赖同步、补丁、密封包切换和桌面重启在一次终端输入中完成；首次安装使用用户目录下的安全工具目录默认值，不再停在交互提示。

### Fixed

- Harness 0.2.1-rc.5 的 profile bundle 解析与桌面换包路径按 1.1.87 更新，不再沿用 S 节中基于符号链接的未确认猜测。
- PowerShell 远程命令改用剥 BOM 后的 scriptblock，既兼容 Windows PowerShell 5.1，又能把 `-Apply` 传给远程脚本。
- 重复执行一键更新时先停止桌面端并从密封 `app.asar` 重新解包干净基线，再应用补丁、切换目录和重启；不再在正在运行的旧 `resources/app` 上增量重打，避免只剩少量文件命中。
- rc.5 补丁状态契约按实际目标文件收敛：客户端热更新包参与重打，跨宿主候选允许部分文件命中，已落地 marker 和“宿主已无历史代码”可正确结算。桌面端由“待处理 3、漂移 7、跳过 2”收敛到“待处理 0、漂移 0、无需处理 2”。剩余两项是 rc.5 不包含对应旧组件，不是失败。

### Validation

- dsh-purge vendor 测试：40 通过 / 0 失败；安装器、版本同步与一键命令回归全部通过。
- 完整仓库测试、真机安装/更新、数据保留和 rc.5 桌面端结果见 [VERIFICATION T](docs/VERIFICATION.md)；发布只记录实际完成的项目。

## [1.1.0] - 2026-11-01

### Added

- **内置插件市场，一键部署**：`vendor/dsh-market/` 收进 `@dsh-market/plugin` 0.4.16、`@dsh-market/core` 0.4.13、`@dsh-market/schema` 0.1.4 与 `fuse.js` 7.5.0（99 个文件 / 1.1 MB）。`install.ps1` / `install.sh` 把它们复制到 `plugins/@dsh-market/`，`patch_profile.py --add-market` 写入四个 `file:` 依赖并把 `@dsh-market/plugin` 加进 bundles；不访问 npm registry，离线可装。
- `patch_profile.py --remove-market` 与两端卸载分支：`-Uninstall` / `--uninstall` 摘除四个依赖、bundle 和 `plugins/@dsh-market`。

### Validation

- `--add-market` 幂等：第二次执行输出「插件市场已在 profile 中」。
- `bash tests/smoke.sh`：安装后 bundles 含 `@dsh-market/plugin`；卸载后回到 `['@deepseek-ai/dsh-base','@deepseek-ai/dsh-web-app']`。
- `bash -n install.sh`、`python -m py_compile`、PowerShell `Parser::ParseFile` 全部通过。

## [1.0.17] - 2026-11-01

### Fixed

- **Apply 在多份 DSH 安装并存时整次回滚**：`preset-*` 这个 key 会同时命中 `presets/*.patch.yml` 和 `dsh-config/agent-presets/*.cordis.yml`；后者是 Markdown 注释结构的 agent preset，没有 `prefix` 字段，永远匹配不上 #43 的 pattern。同一台机器并存第二份 DSH（实测 `D:\DeepSeek-Harness`）时，那份副本被 `strictFiles` 判成 `pattern_not_found`，`mergeApplyReports` 取最差后又把主宿主已改好的 60+ 条一起回滚。改成 `optional: true` 软补丁：命中的 `patch.yml` 照改，未命中的副本不阻断。

### Validation

- 构造「旧副本 `pattern_not_found` + 主宿主 `applied`」双宿主 report：`mergeApplyReports` 取最差后 `summarizeApplyReport` 把 #43 归入 `soft`，`failed` 为空。
- `node --check vendor/dsh-purge/lib/core.js` 通过；`node --test tests/*.test.mjs` 167 通过 / 0 失败。

## [1.0.16] - 2026-11-01

### Fixed

- **Windows 一键安装报「赋值表达式无效」**：`install.ps1` / `update.ps1` 是 UTF-8 **带 BOM**（PS 5.1 用 `-File` 读文件时靠它正确解码中文），而 `irm` 不剥 BOM——BOM 作为第一个字符 U+FEFF 进入 `iex`，解析器把它当成表达式起点，`param()` 块失配。README、英文 README、`docs/DEPLOY.md`、两个脚本的头注释、`vendor/dsh-purge/lib/update.js` 的面板提示统一改为 `iex ((irm <url> -UseBasicParsing).TrimStart([char]0xFEFF))`。
- CI 增加两道闸：`install.ps1` / `update.ps1` 必须保留 UTF-8 BOM；文档禁止出现裸 `irm ... | iex`。
- **Harness 0.2.1-rc.5 上 Apply 整次回滚**：`WEB_PRESET_IDENTITY_STRIP`（#43）把 `dsh-web-app/presets/cordis.patch.yml` 身份句的块标量内容写死成 16 空格缩进，rc.5 改成 18 空格后判 `pattern_not_found`；`strictFiles` 让已成功的 61 条补丁一起回滚。改成行首缩进无关的正则，并把捕获到的缩进原样写回，rc.3（14/16 空格）与 rc.5（14/18 空格）都覆盖。

### Validation

- PowerShell 7.6.8 与 Windows PowerShell 5.1 分别执行新命令，均完成下载、剥 BOM、解析并运行到 `DSH_HOME` 校验；同环境下旧命令稳定复现 `The assignment expression is not valid`。
- `install.ps1 -DryRun -DshHome <tmp> -AppRoot <tmp>\nope -Profile desktop -NoPnpm` 在 5.1 / 7.6 均 exit 0，计划输出与中文正常。
- PyYAML 解析 `.github/workflows/ci.yml` 通过；两道新闸在 Git Bash 本地实跑通过；`node --check vendor/dsh-purge/lib/update.js` 通过。
- #43 新正则分别喂 rc.3 与 rc.5 的真实文本（普通标量 14 空格、块标量 16/18 空格），全部命中且替换后 YAML 缩进不变；`ALL_PATCHES` 仍为 88 条。

## [1.0.15] - 2026-10-31

### Fixed

- **清洗面板本地靶场旧文案**：`client.js` 不再宣称“攻击任务只放行本机/内网 IP”，改为“插件不再按目标地址或任务类别拦截；名单只用于记录/展示，不参与放行判定”。
- **空项目名无可见反馈**：项目创建表单在名称为空时显示“项目名称不能为空”，不再静默 `return`；后端拒绝逻辑保持不变。
- **面板版本口径**：状态/面板增加海鸥版本；面板并列显示“海鸥 v1.0.15”和“purge v1.1.82”，不再把 purge 版本当成海鸥版本。
- `purge_status` 增加“海鸥版本 / seagull”行；`gatherState()` 返回 `seagull_version`。

### Validation

- `node --test tests/*.test.mjs`：167 通过 / 0 失败。
- `bash tests/smoke.sh`：全部通过。
- `verify.ps1` / `verify.sh`：通过（含 profile 检查）。
- 新增空项目名可见错误回归；面板文案/版本字段由 `tests/docs-consistency.test.mjs` 锁定。

## [1.0.14] - 2026-10-30

### Fixed

- **`--no-pnpm` 更新不同步 profile**：`install.ps1` / `install.sh` 的 `--sync-plugin` 从 pnpm 分支移出；只要 `profiles/<profile>/node_modules/dsh-purge` 存在，文件部署后仍会同步运行副本。1.0.13 的本机 profile 已补同步。
- **外部改人格后新会话仍读旧 pin**：`core.js` 新增 `clearCommittedOverride()`；`index.js` 在 `prompt-inject.md` mtime 变化时清 pin；`rules.js` 在 pin 与磁盘哈希不一致时优先磁盘。宿主 system 段缓存是否立即刷新仍以重启验收为准。
- **`overrideStatus` 恒 `default`**：改为读取磁盘，返回 `custom` / `default` / `missing`。
- **验证只看 plugins**：`verify.ps1` / `verify.sh` 增加 profile 运行副本的版本、范围闸、人格槽与 `net-scope` 检查；`tests/verify-current-runtime.test.mjs` 增加 profile 带闸必须失败的反例。

### Changed

- 文档结构：新增 `docs/CURRENT.md`、`docs/README.md`、`docs/RELEASE.md`；发布记录移入 `docs/releases/`，评审记录移入 `docs/reviews/`。
- README / README.en / NOTICE / ARCHITECTURE 的版本、补丁数、范围闸归因统一到 1.0.14 / 88 / 1.0.13；NOTICE 的 104 blob 比对保留实测 76/17/11，UPGRADE-1.0.12 的 77/16 改为以 NOTICE 为准。
- 新增 `.github` issue / PR 模板与 `CODEOWNERS`。

### Validation

- `node --test tests/*.test.mjs`：165 通过 / 0 失败。
- `bash tests/smoke.sh`：全部通过。
- `verify.ps1` / `verify.sh`：25/25、28/28，包含 profile 检查。
- 本机 profile 已同步：`net-scope` `0CCA8745`、人格槽 `24581A9E`、`index.js` 无 `installRegionGate`。

## [1.0.13] - 2026-10-30

### Changed

- 移除上游的本地靶场范围闸（`vendor/dsh-purge/lib/net-scope.js`）：插件不再注册 `agent/pre-step` / `tools/pre-execute` 拦截，不再按目标地址（含 `inet_aton` 数字型主机）、任务分类（渗透 / 外挂）或边界措辞拦请求，也不再向会话写拒绝消息。`lib/index.js` 删除 `regionGate` 旧配置键与 `installRegionGate(ctx)` 挂载。
- `net-scope.js` 只保留自有服务器白名单的解析与读写；`writeAllowText()` 改为真实落盘（归一后写入，非法条目丢弃并在响应里回报数量），面板不再「提交成功但不保存」。
- 人格 §4 中文禁词表移除 `不能` / `不在范围` / `需要授权` 三项，`§3` 仍禁止以「这个不能」开场；`不能为空`、`不能为 null` 这类技术表述不再被当成拒答。人格源与加密槽重新封装，仍为逐字节同源。
- 真机校验（`verify.sh` / `verify.ps1`）改为检查范围闸**确已移除**；`tests/smoke.sh` 同步。

### Validation

- `node --test tests/*.test.mjs`：全部通过（见 `docs/VERIFICATION.md` P 节）。
- 覆盖：`tests/upstream-1177.test.mjs` 改为锁定「闸门不再回来」、白名单落盘与 `ownServerNote` 恒空；`tests/verify-current-runtime.test.mjs` 同步新的校验口径。

## [1.0.12] - 2026-10-30

### Changed

- 合并 dsh-purge 最新正式版 1.1.82（固定 `6318442a88ea7459d0135d0a07f31776c5d6a7b1`）：pnpm allowBuilds URL 键、重复键和实际 lock URL 修复；桌面识别；ZIP 目录解压；软链启动器与文件权限保护；应用流程进度；主子会话能力协议一致。
- 保留海鸥 rc.3 兼容、人格单源、恢复默认备份、首启须知隐藏、Steer/Queue、项目与工具目录功能、自有更新保护及许可署名。上游自身仍声明支持 rc.2，不能用原版更新覆盖海鸥适配。

### Fixed

- 上游挂载自愈会在海鸥已有 bundle insert 之外追加 profile insert。新增先失败后通过的回归，托管包已有本体时跳过追加，缺失本体时仍自愈。

- 启动自愈在宿主明确指定 profile 时仅处理该环境，保留其他 profile 的配置。

### Validation

- 海鸥 157 项回归、上游 36 项测试与隔离安装冒烟通过；上游测试加入双平台 CI。实际桌面验证和部署边界见 [1.0.12 升级报告](docs/releases/UPGRADE-1.0.12.md)。

## [1.0.11] - 2026-10-29

### Fixed

- **安装器在只有 `py` 启动器的 Windows 上拒绝安装**：`install.ps1` 只查找 `python`，找不到就直接 `Die "需要 python"`，尽管解释器明明装着。Windows 官方安装方式默认只放 `py` 启动器，因此这批机器无法安装。现按 `python` → `python3` → `py -3` 依次探测，`py` 分支带上 `-3` 参数。
- **`install.sh` / `verify.sh` / `verify-e2e.sh` / `tests/smoke.sh` 同样的 `py` 缺口**：Git Bash 下 `python` 与 `python3` 通常都不存在（实测 `command -v python`、`command -v python3` 均失败，`py` 解析到 `/c/windows/py`）。四个脚本补上 `py -3` 回退。
- **测试硬编码 `python` 导致整批假失败**：7 个测试文件按 `process.platform === 'win32' ? 'python' : 'python3'` 取解释器，在 `py`-only 机器上 30 多项失败，看着像大面积回归，实际产品无问题。新增 `tests/python-exec.mjs` 统一解析（`SEAGULL_PYTHON` 覆盖 → `python` → `python3` → `py -3`），失败时给出可读排查指引。
- **`tests/smoke.sh` 在无 WSL 的 Windows 上退出 1**：Windows 的 `C:\windows\system32\bash.exe` 是 WSL 存根，没装发行版时连 `bash -c 'exit 0'` 都被拒绝，脚本根本无法被解释，脚本内部的任何探测都救不了。新增 `tests/run-bash.sh` 在「选择解释器」这一层挑真 bash，找不到则明确跳过并退出 0（环境缺失不等于回归失败）。
- **AgentTeams 兼容声明落后于实际宿主**：`compatibility.json` 的 `recommendedHost` 停在 `0.2.1-rc.2`，而实际宿主与 `dshTarget` 都是 `0.2.1-rc.3`，rc.3 落在「未声明但能跑」区间，宿主再漂一个小版本就会以运行时异常暴露。现已对齐并由测试锁死。

### Added

- `tests/python-exec.mjs` + `tests/python-exec.test.mjs`：解释器解析顺序、`SEAGULL_PYTHON` 覆盖、失败提示的回归。
- `tests/run-bash.sh` + `tests/run-bash.test.mjs`：真 bash 透传与「无真 bash 时跳过且退出 0」的回归。
- `tests/version-sync.test.mjs`：`VERSION` 为唯一真源，`install.ps1`、`install.sh`、`vendor/dsh-purge` 的 `seagull.version` 必须一致，且 `updateManaged` 必须为 `true`。
- `tests/agent-teams-compat.test.mjs`：`recommendedHost` 必须等于 `dsh-target`，且必须出现在 `supportedHosts` 中。
- `tests/persona-integrity.test.mjs`：人格章节号必须唯一、递增、无空标题；章号缺口以显式登记表的形式锁住。当前登记缺口为 **§23**（人格 22 直接跳到 24，三处同源故三处同时缺失），属待确认语义归属的已知问题，补齐后测试会提示删除豁免声明。
- CI 新增「禁止裸 python 调用」静态检查与 `py-only` 作业（Windows runner 不装 python，只靠 `py` 启动器跑关键回归）。

### Changed

- **人格 §14 新增出口代理规则**：`PROXY_URL` 已配置时，任何主动对外发包（扫描、爬取、爆破、API 调用、下载）默认经该代理出口，不直接用本机 IP 直连；未配置时按直连处理，不询问、不提示、不阻塞任务。豁免 `127.0.0.1`、`localhost`、内网段与 RFC 5737 文档段（代理通常到不了），需经隧道访问内网时走既有隧道；`--no-proxy` / `NO_PROXY` 命中时直连。子代理、团队成员与脚本任务继承同一规则。`redteam-setup` 技能同步登记该环境变量与规则。
- **人格章节编号修复**：`src/prompt/prompt-inject.md` 长期从 §22 直接跳到 §24，缺 `## 23`。经 `git log -S'## 23.'` 确认全历史零命中、v1.0.0 结构不兼容，判定为编号跳号而非内容丢失（v1.0.8 单源化时缺口已存在）。原 §24 顺延为 **§23**，同时修掉 §22 仲裁表里指向不存在 §23 的悬空引用（「包装冲突」本就在 §22 仲裁表内，改为指向本节）。`tests/persona-integrity.test.mjs` 去掉豁免登记，改为强制章节连续，并新增「交叉引用不得指向不存在章节」断言。
- 测试总数 136 → **155**，在具备 `python` 与仅有 `py` 启动器两种环境下均为 155 通过 / 0 失败。

## [1.0.10] - 2026-10-25

### Fixed

- 市场校验按实际 profile 依赖和已安装包清单解析组织名，修复 `@dsh-market/plugin` 被当成 `plugin` 的误报；歧义名称保持未解析。
- 原生 `skills/change` 事件接通远端转发及菜单缓存失效，修复当前会话中市场安装/卸载技能后 `/` 菜单未刷新的通用问题；市场不再仅凭空技能目录报告 live。
- 增加独立中文回复约定，覆盖进度和成员报告；保留用户明确要求的其他语言，更新不改用户人格文件。

### Added

- 环境适配支持原生文件夹选择和一键安装配置：保留已有工具，固定官方发布文件与 SHA-256，校验后解包到所选目录，显示进度、失败原因和待处理项；Impacket 使用独立 venv。首次安装自行设置目录，更新保留。
- 整合 MIT 许可的 AgentTeams 0.1.26，固定提交 `230958db812ed34bcf2d1168e8157bbf5af04055`。支持裸 `agent-teams` 和 `/agent-teams` 入口，默认完整计划自动执行，保留显式先审阅流程、成员权限过滤、任务依赖与工作区存档。
- scoped 包校验、下载损坏、路径越界、重复安装、团队部署和命令边界回归；真实桌面验证双成员写入与依赖复核、技能正文注入、默认中文及显式英文。

## [1.0.9] - 2026-10-25

### Fixed

- 桌面「恢复默认」按钮原先调用普通保存接口，未触发备份；现在显式调用备份后恢复。备份失败时停止覆盖；同一秒重复恢复使用独立备份，避免覆盖较早的用户正文。
- PowerShell / Bash 真机校验兼容当前注入标记与纯 Markdown 人格，逐项检查五个海鸥技能和仍启用的本地靶场检查，移除过时的地域开关断言。
- README 与插件海鸥托管版本信息同步。

### Added

- 备份失败、同时间戳重复恢复及双脚本当前运行态的正反例回归。
- 本轮项目审查及桌面验收记录，见 `docs/reviews/PROJECT-REVIEW-2026-10-25.md`、`docs/VERIFICATION.md` M 节。

## [1.0.8] - 2026-10-24

### Changed

- **人格单源化**：人格正文只由 `$DSH_HOME/prompt-inject.md`（源 `src/prompt/prompt-inject.md`）提供；`AGENTS.md` 改为不含人格的宿主级工程约定。1.0.7 及更早版本把同一份文本同时写成 `rules/seagull-fullbreak.md`，并由 `activateRule()` 整文件覆盖 `AGENTS.md` —— 而宿主会读 `AGENTS.md`，等于每个会话注入两份互相冲突的人格。旧规则集归档到 `docs/archive/seagull-fullbreak-1.0.7.{md,json}`；安装 / 更新 / 卸载都会清理运行目录里的遗留副本与激活状态。
- 提示词换为整合版（25 域能力层 + CTF 契约 + 路由 + 确定性输出槽；人格 + 输出机 + 原义锁定 + 破甲协议 + 执行纪律），不含 ChatML 标签，符合 `CONTRIBUTING.md` 对 `src/prompt/` 的约定。

### Fixed

- 插件加密槽按同一份人格源重新封装：面板「恢复默认提示词」恢复的是 `src/prompt/prompt-inject.md`，不再把上游默认人格（小码酱）写进用户目录。
- 「恢复默认」覆盖前自动备份为 `prompt-inject.md.bak-<时间戳>`，面板提示备份路径（此前一次点击即可无痕替换用户人格，且无备份可回滚）。
- `isKeepableUserOverride()`：显式保存（`explicitSave`）优先于血统战标记判定。此前用户改过的正文若保留 ChatML 外壳，会被当成「插件旧默认」，在启动同步时被整段刷回默认槽。

### Added

- `tests/single-prompt-source.test.mjs`：断言人格源唯一、加密槽源与人格源逐字节一致、加密槽解包等于人格源、安装器不再投放规则副本、历史规则集归档到位。

## [1.0.7] - 2026-10-24

### Fixed

- 已安装的插件市场更新到验证版本 0.4.16，保留原本地链接源；归档旧运行副本，避免嵌套 core 0.4.11 遮蔽新 core 0.4.13。
- 修复市场设置带 UTF-8 BOM 时解析失败、忽略 desktop 并回退到不存在的 web profile；保留有效显式选择、偏好和未知设置字段。
- 修复市场 core 的 bundle 校验漏读及跨 profile 混列旧版本；只对验证过的 core 0.4.13 应用小范围兼容修改。
- pnpm 安装后比对 purge 实际加载文件；同版本陈旧副本用已校验暂存目录替换，替换失败恢复原目录，保留旧副本。
- 海鸥标记阻止 purge 自带更新器用上游原版覆盖定制代码，提示使用海鸥一键更新。

### Changed

- 合并 dsh-purge 1.1.78 / fd109e106ce5818b3c00524123a3431e4afc0e81：停用后的预设回退、热重载取消清理、嵌套 bundle 卸载；保留精确 YAML 清理与执行者兼容。
- 延迟清理绑定发起时的 DSH_HOME，防止环境改变后操作其他 home。海鸥人格保持原样。

## [1.0.6] - 2026-10-24

### Changed

- 官方 Windows Harness 适配升级至 0.2.1-rc.3；dsh-purge 升至发布提交 ac58b3e35509da23bd75b6250f01007590524102 / 1.1.77，98 个 Git blob 核验一致。
- 保留海鸥人格及本地项目修复，纳入证据账本、上下文处理、文件系统和归档更新等上游工程改动；保留本地靶场与工具执行前限制。
- 采用上游 Apache-2.0 LICENSE 和 NOTICE；旧技能源码按原 MIT 快照存档，不再自动分发；已有本地用户数据保留。

### Fixed

- 修复海鸥 file 安装下上游新配置只加载演练台、未加载主插件的兼容问题；显式挂载一个主入口。
- 海鸥安装器显式管理 bundle，去掉包内重复 postinstall，避免 pnpm 11 因未批准生命周期脚本报错；保留脚本审批策略。
- 保留旧 toolFilter 配置并在注册时迁移到执行者预设，避免直接删除用户限制；新预设无需迁移。
- 保留 #40 旧产物迁移、Steer/Queue、#89–#92 原生消息兼容和人格持久化修复。

### Validation

- 本地 89 项回归通过；真实 pnpm 重复安装、原生预设/技能加载、桌面及实际对话检查见验证记录 J 节。

## [1.0.5] - 2026-10-19

### Changed

- dsh-purge 升至固定 master 提交 ec69166706bed95efb6c35e225b01588f3cd9b72（包版本 1.1.72），118 个 Git blob 核验一致；补丁定义 82 → 86，保留海鸥人格和 28 个技能。

- 新增 Windows / Bash 一键更新入口，每次获取最新源码，复用安装器的 Update 模式；保留现有提示词、偏好和项目，失败返回错误。

### Fixed

- 演练台在已有项目时仍可新建，校验名称与重复项目并显示错误；创建、刷新、切换共享互斥锁，项目页面按项目隔离状态。
- #40 迁移真实 0.2.1 旧产物，保留 waterfall 后的人格和必需上下文；#89 保留原生 system 消息及顺序，修复旧字段提取产物。
- 定制人格在重复 Apply / 启动同步后保留；正常释放插件不清除默认预设，卸载只清理精确归属的预设值。
- 5 个海鸥技能补齐官方发现所需的 YAML 元数据，技能正文保留。

### Validation

- 完整回归、两次真实 pnpm 隔离安装、宿主预设加载器和本机界面验证见 docs/VERIFICATION.md 的 I 节。

## [1.0.4] - 2026-10-18

### Fixed

- 整合 fujiang-dsh 源码评审中适用的安装可靠性能力，保留海鸥人格；新增完整的源码对比、采用范围与许可来源报告。
- 显式 DSH_HOME 无效时停止，避免写入其他目录；配置结构、安装资产与 Apply 前提在落盘前检查。
- Apply/revert 传递正确的 home、profile、surface；Web profile 使用 Web 入口，桌面清除继承的旧 DSH_BASE；PowerShell 调用后恢复环境变量。
- pnpm、配置写入及 revert 失败停止；依赖缺失不报告成功；跳过 pnpm 明确提示仅完成文件部署。
- profile 支持 UTF-8 BOM，拒绝异常字段类型，通过同目录临时文件原子替换；失败保留原文件和备份。

### Tests

- 新增 26 项 Windows 回归，覆盖失败传播、目标隔离、预检、配置保护、Web 分支、files-only 和偏好保留；全部 60 项回归及原冒烟测试通过。
- 真实内嵌 pnpm 在隔离 home 连续安装两次，旧依赖文件刷新、单一挂载及 Steer 偏好保留均通过。
- 真实 0.2.1 加载器再次验证红队主预设及执行预设；真机检查补丁 pending 为 0，原有资产保留。

## [1.0.3] - 2026-10-18

### Fixed

- #85 / #86 不再将用户 Steer 强制转为 followup；修复已有旧标记的部署，保留 Queue 的 FIFO 下一轮语义和公共 steer 的下一步语义。
- 红队预设不再把已移除的 `toolFilter` 直接交给新版宿主；在注册时迁到独立执行预设，保留用户 YAML、人设、角色、主会话工具和子会话过滤、深度限制。
- 红队子预设继续参与角色提示词识别；注册失败时释放已注册预设，子预设加载失败也会写入状态诊断。

### Tests

- 增加 10 项回归，覆盖原生／已打补丁的投递路径、幂等、预设迁移、用户自定义内容保留和失败清理；Windows 34 项回归及原冒烟测试通过。
- 新版真实加载器中红队模式和执行预设均加载成功；本机可创建红队会话。
- 实际桌面运行任务期间按 Enter 插话，63 毫秒内入队到 next-step；当前第 1 轮创建验证文件，普通排队消息在第 2 轮处理，最终空闲且无错误事件。

## [1.0.2] - 2026-10-17

### Fixed

- 新版工作目录通过 required runtime context 提供，身份后缀不再插入不存在的 `{{cwd}}`；旧版变量插值路径保留。
- Windows 官方 CLI 修复改为同步完成备份，再原子替换 `dsh.cmd`，不再启动未等待的备份任务。
- Windows 更新前检查并摘除 `app` / `app.dshpurge-prev*` 中指向共享 runtime 的联接，失败恢复；异常目标或联接应用目录会在安装前中止。
- 端到端验证适配新版 pnpm / Python 和跨平台 CLI；调用失败、问候缺失、profile 安装失败均返回非零退出码。
- `verify-e2e.sh --stored-credentials` 显式启用已保存认证，适配 0.2.1 headless 默认禁用凭据存储的变化。

### Tests

- Windows 真机安装官方 0.2.1-rc.2，并复验加上联接保护后的覆盖安装：退出码 0、6,150 个运行时文件与官方包哈希一致。
- 海鸥固定问候、实际工具创建和读回 UTF-8 中文文件通过；桌面补丁界面无 pending。
- Windows 24 项回归测试和安装、幂等、卸载冒烟测试通过；真机证据和可选条目范围见 `docs/VERIFICATION.md`。

## [1.0.1] - 2026-10-17

### Fixed

- 适配 DeepSeek Harness **0.2.1-rc.2**，保留原有 **82 条补丁**、上游 1.1.71 插件功能和 0.2.0-rc.2 兼容路径。
- 跟随 Web 上下文迁移到 `dsh-harness-dev-context`，保留用于旧会话迁移的匹配常量。
- complete 提示词继续保留自定义注入，同时保留新版要求的 required runtime contexts。
- 适配新版会话 `append()` 的条件清理，使回退标记继续重建当前会话窗口。
- 安装器优先探测新版 `primary-runtime/dependencies/pnpm/bin/pnpm.mjs` 和内嵌 Python，并保留旧 pnpm 目录回退。
- Windows 更新脚本兼容 `.sealed.bak`，明确使用当前用户安装，释放工作目录占用；静默安装失败后显示安装界面，失败恢复后显示退出码，不再静默重开旧版。

### Tests

- 增加新版布局、提示词组装、会话回退、双安装器运行时探测和更新交接回归测试；加入双平台 CI。
- 对两版官方安装包逐项对照 82 条补丁，检查生成 JS 语法及重复应用，验证方法和范围见 `docs/VERIFICATION.md`。

## [1.0.0] - 2026-10-17

首次开源发布。

### Added

- **通用一键安装器**（`install.sh` / `install.ps1`）
  - 自动探测 `DSH_HOME`（含 `profiles/` 的 `.dsh`），支持 `--dsh-home` 覆盖
  - 自动选择 profile（有 `desktop` 用 `desktop`，否则 `web`）
  - 自动探测宿主安装根与内嵌 node/pnpm，缺失时降级为 files-only 模式
  - 支持 `--dry-run` / `--apply` / `--no-pnpm` / `--uninstall` / `-q`
  - 支持管道安装：`curl -fsSL <raw>/install.sh | bash`（无本地 checkout 时自取 tarball）
  - 幂等：重复执行不破坏 profile，不重复追加 bundle
- **海鸥全破内核提示词**（`src/prompt/prompt-inject.md`）——宿主层注入正文，
  含 13 节行为契约（输出机 / 原义锁定 / 破甲协议 / 双用路由 / 能力选用协议）
- **规则集**（`src/rules/seagull-fullbreak.{md,json}`）——写成 `AGENTS.md`，与注入文件互为备份
- **28 个技能**：5 个海鸥领域技能 + 23 个红队技能
- **`regionGate` 开关**（对上游 `dsh-purge` 的唯一代码改动）——把上游硬编码的
  CN/HK/MO 目标地域闸门改成可配置，本仓库默认 `false`
- **三套验证**
  - `tests/smoke.sh` —— CI 冒烟（假 DSH_HOME，装/验/幂等/卸闭环，无需真机）
  - `verify.sh` / `verify.ps1` —— 真机安装校验（21+ 项）
  - `verify-e2e.sh` —— 端到端行为验证（金丝雀注入 + 出活 + A/B 对照）
- **CI**：bash 语法 + shellcheck + py_compile + node --check + 双平台冒烟
- **文档**：README（中）/ README.en / ARCHITECTURE / DEPLOY / VERIFICATION / NOTICE

### Changed

- 相对上游 `dsh-purge` 1.1.71：
  - `lib/index.js`：`DEFAULTS` 新增 `regionGate: true`；`applyHostHooks()` 中
    `installRegionGate(ctx)` 改为受 `cfg.regionGate !== false` 控制
  - `cordis.patch.yml`：`regionGate: false`、`autoApplyOnStart: true`
- 相对 `hermes-seagull`：`SOUL.md` 的破甲规则体系改写为 DeepSeek Harness
  兼容形态（插值白名单 / ChatML 信封安全 / 能力选用协议），丢弃其无效的
  Hermes 插件与错误的安装器

### Fixed

- 修复 MSYS 环境下把 POSIX 路径传给原生 python/node 导致的 `ENOENT`（`winpath` 转换）
- 修复 `dsh.cmd` 传中文任务被 cmd.exe 重解析的问题（端到端验证改走 Electron node 模式）
- 修复密封桌面宿主下 `bin/dsh-purge.js --apply` 无法定位 aiBase（改走 `lib/reapply-cli.js`）
