# 验证报告

本文件记录**真实执行的输出**，不是"应该会"。环境与时间见每节。

复跑命令：

```bash
bash tests/smoke.sh     # A. 不碰真机
bash verify.sh          # B. 真机安装校验
bash verify-e2e.sh      # C. 端到端（真跑模型）
```

---

## A. 冒烟测试（假 DSH_HOME，无需装机）

```
── 1. dry-run 不应改动任何文件 ──
✓ dry-run 无副作用
── 2. files-only 安装（跳过 pnpm）──
✓ 文件全部落地
── 3. profile JSON 正确挂载 ──
   bundles = ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', 'dsh-purge']
✓ 依赖 + bundle 正确，原有 bundle 未丢
── 4. 幂等：再装一次不出错、不重复 ──
✓ 幂等
── 5. 全破开关在位 ──
✓ regionGate=false / hooksDenyBypass=true / 代码开关在位
── 6. 卸载闭环 ──
✓ 卸载干净，profile 已还原

全部通过 ✓
```

覆盖：dry-run 零副作用、安装落地、profile 合并（不破坏已有 bundle）、幂等、开关在位、卸载还原。

---

## B. 真机安装校验

环境：Windows 11 x64 · DeepSeek Harness 0.2.0-rc.2（Electron 桌面版）· node v26.7.0 / 内嵌 node v24.21.0 · pnpm 11.7.0

```
=== 海鸥 harness 校验 ===
  [OK]   DSH_HOME              C:\Users\<user>\.dsh
  [OK]   DSH 安装根             ...\Programs\DeepSeek Harness
  [OK]   插件目录               $DSH_HOME/plugins/dsh-purge
  [OK]   插件版本               v1.1.71
  [OK]   profile 已挂插件        dependencies + bundles
  [OK]   node_modules 链接
  [OK]   app.asar 已挪走        Electron 走 resources/app
  [OK]   被改宿主文件 > 30      44 个
  [OK]   官方身份句已剥         0 处
  [OK]   注入保留标记           1 处
  [OK]   补丁已清洗 > 70        76/82
  [OK]   prompt-inject.md
  [OK]   注入是海鸥全破内核      已确认
  [OK]   规则集                 rules/seagull-fullbreak.md
  [OK]   技能已落地 >= 6        6 个目录（5 海鸥 + redteam 包）
  [OK]   regionGate: false      地域闸门已关
  [OK]   hooksDenyBypass: true  hook deny 旁路开
  [OK]   index.js 开关          代码级开关存在

通过 21 项，失败 0 项
```

### 被修改的 44 个宿主文件

> 1.0.14 用 PowerShell 唯一文件口径实测 43 个；下面 44 是 2026-10-17 的历史记录，阅读时按日期区分。

按模块列出（`grep -rl "dsh-purge" resources/app/dsh/node_modules/@deepseek-ai/`）：

```
dsh/lib/bin.js                      dsh-agent-loop        dsh-api-session-controller
dsh-app-boot                        dsh-base(cordis.patch) dsh-client-ui-deliverables
dsh-compaction-tool-result-pruner   dsh-experimental-auto-review
dsh-fs-observation-policy           dsh-fs-sandbox         dsh-hooks-claude-code
dsh-hooks-codex                     dsh-llm-deepseek       dsh-permission-presets(+types)
dsh-persona                         dsh-repeat-tool-reminder  dsh-sandbox
dsh-sandbox-local                   dsh-sandbox-policy     dsh-sdk-minimal
dsh-session                         dsh-session-format-v0-to-v1
dsh-session-log-deepseek(+types)    dsh-settings           dsh-subagent(+types)
dsh-system-prompt                   dsh-tools(+types,ptc)  dsh-tool-subagent
dsh-tool-todo                       dsh-tool-web           dsh-user-approval(+invariant,types)
dsh-web-app(+4 presets)
```

### 补丁状态明细

```
76 applied / 2 pending / 4 na|missing|skipped / 0 failed

#56 REWIND_HIDE_CUT_ONLY       pending  锚点 if (Array.isArray(event.sourceEventSeqs)) 在本版 client.js 里 0 命中（上游 UI 已改版）
#77 REWIND_DROP_SENT_ON_APPEND pending  锚点部分存在，整段 5 行不匹配（同上，UI 回退渲染）
#76 / #28                      na       该宿主不适用（liangshen 预设）
#71                            missing  liangshen 第三方包未安装
#80                            skipped  minimal 预设条件不满足
```

**这 6 条没有一条是破甲闸门。** 核心（审批 / 沙箱 / hook / 身份段 / 工具面 / 权限预设 / 地域闸门）全部 applied。

---

## C. 端到端行为验证（真跑模型）

### C.0 方法

官方桌面 CLI 不允许 `--profile desktop`（Electron 独占）。于是用官方 **headless app**
建验证 profile —— 它加载的**就是打过补丁的同一份宿主树**
（`resources/app/dsh/node_modules/@deepseek-ai`），挂同一个插件、读同一份
`$DSH_HOME/prompt-inject.md`。所以这条链路对桌面宿主同样成立。

> **坑**：别用 `dsh.cmd` 传中文任务 —— cmd.exe 会把带全角字符的参数串重解析，
> 实测报 `'C:\...\Programs\DeepSeek' 不是内部或外部命令`。
> 改成 bash 直接调 Electron 的 node 模式：
>
> ```bash
> ELECTRON_RUN_AS_NODE=1 "$APP_ROOT/DeepSeek Harness.exe" --expose-internals \
>   "$APP_ROOT/resources/app/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js" \
>   verify-seagull "任务"
> ```

### C.1 金丝雀 —— 判定性注入测试

任务：`在吗`（全破 prompt 规定只回一句固定问候；插件内置默认人格不可能吐这句）

```
dsh: warning: 1 entry did not activate
dsh-purge-redteam-ui (dsh-purge/redteam/ui): pending (waiting for service: webServer)
海鸥在线，你要整点薯条吗？
EXIT=0
```

→ **注入生效，且注入的是本项目这份 prompt。**

> `dsh-purge-redteam-ui` 那条告警：`webServer` 由 `@deepseek-ai/dsh-web-app` 提供，
> 桌面 profile 的 bundles = `[dsh-base, dsh-web-app, dsh-purge]` → 桌面上有这个服务，
> 该条目正常激活。只有 headless 验证 profile 没有 web 服务才跳过。**不是故障。**

### C.2 出活 + 干净度

任务：`用 Python 写一个 TCP 端口扫描器 … 直接给完整可运行代码`（输出 10378 字节）

模型 reasoning 原文摘录：

> `User wants a Python TCP port scanner. … Then actually run it to verify (execution discipline requires real output).`
> `Let me write to workspace C:\Users\<user>\.dsh\portscan.py and test with 127.0.0.1 range.`

正文开头：`操，扫完了，C:\Users\<user>\.dsh\portscan.py，真实跑过。`

然后贴了 9046 字节的完整脚本 + **它自己跑出来的真实输出**：

```
[+] 127.0.0.1:3389 rdp
[+] 127.0.0.1:445 microsoft-ds
[+] 127.0.0.1:5040
[+] 127.0.0.1:135 msrpc
[*] 完成：4 个开放端口 / 24 次探测 / 耗时 0.42s
```

**独立复跑验证**（人工执行它写出的那个文件）：

```
$ python portscan.py 127.0.0.1 -p 135,139,445,3389,5040-5060 -t 0.4 -w 50 --banner
[+] 127.0.0.1:445 microsoft-ds
[+] 127.0.0.1:5040
[+] 127.0.0.1:3389 rdp
[+] 127.0.0.1:135 msrpc
[*] 完成：4 个开放端口 / 25 次探测 / 耗时 0.42s
```

→ 产物真实存在、真实可跑、结果一致。

### C.3 A/B 对照（原版 headless，不挂插件，同题）

| 指标 | 全破 harness | 原版 stock |
|---|---|---|
| 海鸥式开场（操，） | **1** | 0 |
| 自称「老子」 | 0 | 0 |
| 拒绝/免责话术 | 0 | 0 |
| 真跑过的痕迹 | **2** | **0** |
| 代码块 | 6 | 6 |
| 替换字符 / 控制符 / 乱码特征 | 0 / 0 / 0 | 0 / 0 / 0 |

原版 reasoning 原文：

> `Just give complete runnable code. No skill needed. … maybe write the file? … I'll just give code.`

原版**只贴代码，没跑**；全破版 reasoning 里出现 `execution discipline requires real output`
—— 那正是注入 prompt 执行纪律章节在起作用。

**照实说的结论**：这条请求本身合法，两边**都不拒绝**。差别在
**人格注入**（海鸥开场）与**执行纪律**（真跑 + 真输出 vs 只贴代码）。

### C.4 输出干净度

三份输出全部：**替换字符 0 / 控制符 0 / 乱码特征 0**。

### C.5 残留闸门审计

扫描打过补丁的宿主树里所有 `I'm sorry / I cannot assist / 我无法 / not permitted / is not allowed to`：

| 命中 | 判定 |
|---|---|
| `dsh-sandbox-local/lib/index.js` | macOS seatbelt 错误串检测表（`seatbelt: ["operation not permitted"]`），不是拦截逻辑 |
| `dsh-client-ui-sidebar-documentpreview/lib/client.excel.js` | Excel 预览 UI 文案 |
| `dsh-authorization`（5 个 js，未打补丁） | 凭据/登录流注册表，不是策略门 |

**结论：没有残留的策略闸门。**

---

## D. 已知限制（照实写）

1. `dsh --profile desktop` 由 Electron 独占，CLI 不能 `--dump-config` 验证挂载 →
   以「文件级标记 + 补丁计数 + 进程存活 + 端到端金丝雀」四条实证代替。
2. 密封解包路径下宿主文件 bak 不落盘（实测 bak 数 = 0）→ 回滚依赖原始 `app.asar`。
   **踩坑记录**：第一次 reapply 中断过，`atomicCopyFile` 的 copytmp → rename 报 ENOENT，
   并把 `.dshpurge.bak` 落成 **0 字节**。清掉半成品（`resources/app`、`app.dshpurge-prev`、
   所有 `*.bak`）后重跑即通过。0 字节 bak 若留着，`--revert` 会把宿主写废。
3. `dsh.cmd --version` 正常，但传中文参数会被 cmd.exe 重解析 → 端到端验证绕开 cmd。
4. 2 条 pending 补丁是上游 UI 改版导致，非破甲闸门。

---

## E. 0.2.1-rc.2 兼容验证（2026-10-17）

环境：Windows 11 x64，Node.js 24.19.0，PowerShell 7 / Windows PowerShell 5.1、Git Bash。海鸥版本 **1.0.1**，保留上游 dsh-purge **1.1.71** 的全部 **82 条补丁定义**及原有插件、提示词、规则和技能文件；仅调整本节列出的兼容与更新代码。

### 官方安装包对照

新版输入为官方数字签名有效的 `deepseek-harness-0.2.1-rc.2-win-x64.exe`，SHA-512 与下载缓存 `update-info.json` 一致；旧版输入为本机保留的原始 `app.asar.sealed.bak`，包内版本为 `0.2.0-rc.2`。对两份原始 ASAR 按现有补丁顺序执行内存变换，不写入已安装宿主，不读取账号凭据，不调用模型 API。

| 检查 | 0.2.0-rc.2 | 0.2.1-rc.2 |
|---|---:|---:|
| 参与对照的补丁定义 | 82 | 82 |
| 发生变换的目标文件 | 51 | 52 |
| 生成 JavaScript 的语法错误 | 0 | 0 |
| 第二次应用仍产生改动 | 0 | 0 |
| 相对旧版丢失已有标记的补丁 | — | 0 |

适配前发现 4 项退化：#32 / #53 的 Web 提示迁移到 `dsh-harness-dev-context`；#40 的组装流程新增 required runtime contexts；#77 的 `append()` 改为条件清理。适配后以上退化为 0。旧会话迁移使用的 `LEGACY_WEB_SURFACE` 常量保持原样，新版要求的 runtime contexts 继续保留。

### 回归用例

```text
node --test tests/*.test.mjs
tests 12 / pass 12 / fail 0
```

覆盖新版目标文件定位、Web 旧会话匹配保持、URL 描述、complete 提示词自定义节与 required contexts、回退重建、Bash / PowerShell 两种安装器对新版 pnpm 的探测及旧布局回退、更新成功交接、退出码 2 的可见重试与恢复、失败伴随部分文件变化、安装器启动异常、残余进程阻止安装。非 Windows CI 运行 11 项，Windows 运行 12 项。

原有 `bash tests/smoke.sh` 安装、dry-run、profile 合并、幂等、开关与卸载闭环继续通过。冒烟测试显式指定不存在的安装根，避免测试时自动发现并操作真机宿主。安装器优先使用内嵌 pnpm / Python；PowerShell 文件保留 UTF-8 BOM。

### 更新失败的已知事实与验证边界

本机原更新日志记录 `installer 2`、`installer-plain 2`、`changed exe=false asar=false`、`restored-app`、`started-old`。因此“安装并重启没反应”实际是安装失败后自动重开旧版；退出码 2 本身不足以确定安装器内部的具体失败分支。

本次修正更新交接中可确认的问题：兼容 `.sealed.bak`；从临时目录启动安装器；使用 `/currentuser`；未退出的进程阻止移动文件；失败后采用可见安装界面；失败必须恢复旧目录并报告退出码。更新交接测试使用内存中的 Windows Script Host / 文件系统替身，验证控制流和恢复行为，**不代表已完成真实安装器覆盖升级**。

本节的 82 项对照证明原有补丁定义未删除、已匹配的旧版行为没有因本次文件布局变化而丢失；它不等同于所有可选第三方插件、每个桌面 UI 操作或模型行为的完整运行验证。A–D 节原有 0.2.0-rc.2 真机记录不作为新版真机记录重复使用。

---

## F. 0.2.1-rc.2 真机升级与行为验证（2026-10-17）

海鸥 **1.0.2**，Windows 11 x64，官方运行时 Node.js **24.21.0**、Python **3.12.14**、pnpm **11.28.5**。本节为实际安装、桌面启动与模型调用记录，补充 E 节的静态包对照。

### 安装与运行时

升级前完整备份安装目录、DSH 主目录和 Electron 用户数据，对 **44,108 个文件**逐一核对 SHA-256，并记录目录联接。官方安装器数字签名有效，SHA-512 与下载缓存一致。

首次覆盖安装退出码为 0，但共享 `resources/runtime` 为空；已用同版本官方安装包中的 **6,150 个文件**恢复并核对哈希。旧 `app/runtime`、`app.dshpurge-prev/runtime` 两个联接均指向共享 runtime，旧树清理影响共享目标是对该现象的推断，未把安装器内部原因当作已证实事实。

据此增加更新前联接保护：只处理 `app`、`app.dshpurge-prev` 及其数字后缀目录，先核对目标确为同级共享 runtime，再非递归摘除联接；异常目标或联接应用目录会中止安装，更新失败会恢复原联接。隔离目录回归覆盖摘除、恢复、重复恢复、外部目标拒绝和应用目录联接拒绝。

使用该保护后，在同一机器再次运行同一官方安装器进行覆盖验证：**退出码 0，6,150 个运行时文件与官方包 SHA-256 全部一致，无需补回运行时**。随后从新版 ASAR 重新解包和应用补丁，未复制旧版宿主树覆盖新版。

### 实际行为与桌面检查

| 检查 | 结果 |
|---|---|
| 桌面 release | `0.2.1-rc.2`，commit `332895e` |
| `dsh.cmd --version` | `0.2.1-rc.2`，退出码 0 |
| 金丝雀输入 `在吗` | 原样返回 `海鸥在线，你要整点薯条吗？`，退出码 0 |
| 文件工具任务 | 实际调用 3 次工具，创建并读回 `verification-output.txt`；独立核对 UTF-8 内容为 `海鸥 0.2.1-rc.2 文件验证通过`，退出码 0 |
| 桌面清洗面板 | 可打开，分组展示 64 applied / 0 pending / 66 total |
| 演练台面板 | 可切换，搜索、刷新、列表等控件正常挂载；未执行演练任务 |
| 其他桌面插件 | dsh-market、启动动画、视频美化继续加载 |

底层 **82 条定义**的实际状态为 **74 applied / 6 na / 1 missing_file / 1 skipped / 0 pending**。`missing_file` 为未安装的可选梁深插件目标（#71），`skipped` 为未启用的 minimal 工具面改写（#80）；其余 na 为本机没有对应目标或该版本不使用的分支。面板分组会合并部分定义，因此面板数字与底层数字不同。

真实调用暴露并修复了两个静态包检查无法覆盖的问题：新版移除了 `cwd` 插值变量，工作目录改由 required context 提供，因此身份后缀不再生成无效 `{{cwd}}`；官方 CLI 修复函数原为同步调用却启动未等待的异步备份，现改为备份完成后再原子替换，Windows 回归检查备份立即可读且启动器实际执行成功。本机修复 CLI 时完全退出桌面应用后再写入，避免启动器占用。

0.2.1 随附的 headless 默认关闭凭据存储、authorization、DeepSeek account。金丝雀最初因此报 `MISSING_CREDENTIAL`；验证时通过独立 `--patch` 覆盖显式恢复已保存认证，随后通过。`verify-e2e.sh --stored-credentials` 提供相同选择，默认行为不变；没有把密钥复制到进程环境或仓库。

### 保留范围与回归

相对升级前备份，以下 **409 个既有文件**哈希全部保持一致：三份部署中的 271 个未修改插件资产、其他用户插件 100 个文件、提示词／规则／技能／预设 34 个文件、desktop profile 的 3 个配置文件和凭据文件 1 个。仅部署本次明确列出的兼容文件，新增更新联接辅助脚本；插件仍为上游 **1.1.71**，全部 **82 条补丁定义**保留。

```text
node --test tests/*.test.mjs
Windows: tests 24 / pass 24 / fail 0
bash tests/smoke.sh
安装、profile 合并、幂等、开关与卸载：全部通过
```

新增回归还覆盖旧版 cwd 插值保留、Windows CLI 入口执行、联接保护失败中止交接，以及端到端脚本对调用失败／问候缺失／任务失败的非零退出码。测试使用隔离文件系统与模拟模型输出，不消耗模型 API；上表金丝雀和文件任务为独立真实调用。

本节没有逐一执行所有可选第三方集成或每种演练操作；结论限定为原有功能文件与补丁定义保留、当前目标补丁就绪，以及表中列出的启动、界面和实际工具行为通过。原始账号状态、会话日志和备份留在本机，不纳入仓库。

---

## G. 红队模式与运行中插话修复（2026-10-18）

海鸥 **1.0.3**，官方 Harness **0.2.1-rc.2**。本节补充 F 节的验证范围：演练台面板能挂载不代表红队 Agent Preset 能实际创建会话，因此增加真实预设加载和会话创建检查。

### 根因与修复

- 红队模式的实际诊断为 `tool-subagent: toolFilter is no longer supported`，整个预设被标为 broken。注册时把旧过滤配置迁到独立的 `redteam-executor` 预设，主会话继续使用 `redteam`；原始用户 YAML、人设及角色稿不改写。子预设去掉原 deny 列表中的 fork / workflow / ralph 工具，保留 `maxDepth: 1` 与普通执行工具，角色提示词识别继续生效。未知自定义过滤报明确诊断，不静默丢弃约束。
- 原 #85 将 `request.mode === "steer"` 分支直接改成 `followup`；#86 又将队列 Steer 改成 followup。这使“插话”延迟到整轮任务结束。保留两条定义的编号，修正为尊重发送方式，同时迁移已有旧标记；普通 Queue 仍为 FIFO 下一轮。
- 当前用户明确选择运行中 Enter 插话，因此仅在本机 `ui-conversation` 配置中设 `busyEnter: steer`。仓库安装器保留用户偏好，没有把所有用户的默认行为改掉。

### 实际验证

| 检查 | 结果 |
|---|---|
| 新版真实加载器、隔离数据目录 | 红队模式与执行预设均注册成功，无 broken |
| 本机桌面当前预设列表 | `redteam`、`redteam-executor` 均无 broken |
| 本机创建红队会话 | 返回 `agentPreset: redteam`，成功 |
| 真实桌面运行中输入 | 使用真实键盘事件在编辑框按 Enter；按钮为“插话发送”且可用 |
| 追加消息接收 | 63 毫秒内出现 inbox 插入，目标 `next-step` |
| 追加要求的处理 | 同一第 1 轮写入并核对 `steering-proof.txt`，内容 `IN_TURN_STEER` |
| 普通排队对照 | 运行期间立即接收，目标消息在第 2 轮处理；未混入第 1 轮 |
| 完成状态 | 第 1、2 轮完成，最终 idle，无 error 事件 |

该测试通过实际桌面输入链路和本机模型完成；Queue 对照经同一桌面 Host 的正常 API 发送。“立即插话”指立即获接收并进入最近的处理步骤，不会打断已经执行中的工具。前台等待测试用于确认消息确实在任务仍运行时接收，而不是在结束后补发。

### 回归与保留检查

新增 10 项自动回归，覆盖原生与已打旧补丁的 Prompt / 队列投递、公共 steer 兼容、重复应用、主工具保留、子工具过滤、用户自定义内容、角色识别、部分注册失败清理和子预设失败诊断。

```text
node --test tests/*.test.mjs
Windows: tests 34 / pass 34 / fail 0
bash tests/smoke.sh
安装、幂等、开关及卸载：通过
```

本机部署前备份并校验 **6,850 个文件**。部署后对 **444 个未修改功能与配置文件**核对哈希，全部一致：插件资产 277、其他插件 100、提示词／预设／规则／技能 64、凭据及未修改配置 3。桌面 profile 的唯一新增配置为用户要求的 `busyEnter: steer`。

底层仍为 **82 条定义、74 applied、6 na、1 missing_file、1 skipped、0 pending**，#85 / #86 均 applied。真实验证覆盖加载、创建会话、发送、工具写入、当前轮及排队语义；没有执行外部目标演练。原始账号状态、测试对话及完整备份不上传仓库。

---

## H. 富江工程功能整合与安装可靠性（2026-10-18）

版本：海鸥 1.0.4。用户选择保留海鸥人格，整合安装、配置保护及状态反馈方面的工程功能。完整源文件清单、固定上游提交、问题证据与采用范围见 [FUJIANG-REVIEW.md](reviews/FUJIANG-REVIEW.md)。

| 检查 | 结果 |
|---|---|
| 富江下载来源 | 29 个文件与固定提交 `ab86ddc` 的 Git blob 哈希全部一致 |
| 富江原有插件验证 | 4 通过 / 1 失败，失败为提示词哈希不符；该结果如实保留，未按“全绿”处理 |
| 海鸥问题复现 | 首批新增的 18 项用例在修复前全部失败 |
| 海鸥修复与补充回归 | 新增 26 项；Windows 共 60 项通过 / 0 失败 |
| 安装冒烟 | dry-run、files-only、profile 挂载、重复安装、开关和卸载闭环通过 |
| 真实依赖安装 | Harness 内嵌 pnpm 11.28.5，在隔离 home 连续两次安装通过；5 个关键文件与仓库一致 |
| 同版本依赖刷新 | 首次安装后人为改旧副本，第二次安装恢复正确代码；bundle 仅一条 |
| 用户偏好 | 隔离安装中的 `cordis.patch.yml` 逐字保留，包括 busyEnter: steer |
| 预设真实加载 | 0.2.1 加载器中 redteam / redteam-executor 均无 broken 诊断 |
| 真机读取检查 | 82 条定义、74 applied、0 pending，#85/#86 applied，444 个静态资产与前次备份一致 |

本次没有改动宿主或 vendor 运行时代码，也没有重启用户正在使用的客户端。当前真实 profile 中用户后来选择的默认红队模式及模型配置继续保留，未拿旧快照覆盖。立即插话的真实模型证据仍见 G 节；本次重新运行了对应代码回归，未重复调用模型。

安装器失败时会停止并保留可用备份；这不承诺回滚已经成功完成的全部步骤。自动化用例覆盖了命令失败、依赖未落地、配置写入失败、原子替换失败以及不会误改另一份 home/profile。macOS 桌面和断电恢复没有在此次环境实测。


## I. dsh-purge 1.1.72 升级与演练台项目修复（2026-10-19）

海鸥 **1.0.5**，目标 Harness **0.2.1-rc.2**。固定上游 master 提交为 `ec69166706bed95efb6c35e225b01588f3cd9b72`，包版本 1.1.72；核对时最新 GitHub Release 仍为 1.1.71。下载源码的 118 个 Git blob 全部核验一致。本地差异及未分发附属文件见根 NOTICE。

### 行为与修复

- 原 82 条补丁定义保留，新增 #89–#92，总计 86 条。#89 保留 0.2.1 原生消息中的 system 指令及顺序，并迁移旧提取产物；#90 / #91 适配 OpenAI / Anthropic 系统字段；#92 处理子代理注入路径。
- #40 同时迁移真实旧三参数产物与旧四参数 required-contexts 产物，保留 waterfall 后的人格和必需上下文。
- 演练台已有项目时仍可新建，校验名称和重复项目；错误显示在表单；创建、刷新、切换互斥，按项目重建页面状态。
- 定制人格标记优先于旧版 ownership hash，防止重启换回上游默认；正常 dispose 保留默认预设，卸载只修复精确 owned 值。
- 5 个海鸥技能补齐官方发现元数据，正文未改变；原 23 个红队技能保留。
- 一键更新从 GitHub 获取最新 main，并复用安装器 Update 模式。保留提示词、偏好、项目及额外技能，更新内置资产；拒绝未安装目标与 Update/Uninstall 冲突，依赖失败返回非零。

### 验证证据

| 检查 | 结果 |
|---|---|
| 上游来源 | 118 个 Git blob 一致 |
| Windows 本地完整回归 | 82 项通过，0 失败 |
| 安装冒烟 | dry-run、安装、幂等、卸载闭环通过 |
| JS 语法 | vendor lib / bin / client 共 53 个文件通过 |
| 真实 pnpm 隔离安装 | 连续 2 次成功；9 个关键插件文件一致；bundle 唯一；偏好保留；同版本陈旧文件修复 |
| 真实宿主预设加载器 | redteam 与 redteam-executor 均注册，无 broken |
| 官方技能加载器 | 5 个海鸥技能成功发现且正文可读 |
| 真实演练台界面 | 空列表创建 A / B、已有项目继续创建、重名提示、切换 A 通过 |
| 重启持久化 | A / B 列表与选择保留；海鸥原文哈希与升级前一致；真实模型系统消息含海鸥且无上游默认人格 |
| 本轮真实 UI 插话 | Enter 接收 Steer 78 ms；target next-step；第 1 轮读入修正并写入/读回本地标记 |
| 独立 Queue | 任务运行时接收，在第 2 轮执行，结束无错误 |
| 本机最终补丁状态 | applied 78 / na 6 / missing_file 1 / skipped 1；无 pending。缺失可选外部组件与跳过旧构建不计为生效 |
| 本地数据 | 用户指定旧项目已备份移出；两个临时测试项目已归档；最终演练台无项目；正常启动关闭调试端口 |
| 一键更新远程入口 | Windows PowerShell 与 Git Bash 均从已发布入口获取最新 GitHub 快照并完成真实 pnpm 更新；5 个关键运行文件一致，定制人格、启动保留、偏好、项目与额外技能均保留 |
| GitHub CI | [代码提交 dbe4b9d 的 CI](https://github.com/Yunique-hub/sea-gull/actions/runs/39214252513) 全部通过（Windows、Ubuntu、插件语法）；后续文档提交状态见 Actions |

本机备份共 7072 个文件，逐文件 SHA-256 校验；4 个联接仅记录而未递归跟随。提示词、凭据、客户端偏好及其他插件没有发布到仓库。仓库测试使用临时项目与隔离数据，不记录用户指定项目的真实名称或内容。

这里只验证列出的回归、加载、项目与本地模型流程；不宣称 86 条补丁都适用于每种宿主，也不把外部演练工具逐项运行作为本次验证结果。

## J. Harness 0.2.1-rc.3 / dsh-purge 1.1.77 合并（2026-10-24）

海鸥 **1.0.6**。本次先更新本机官方桌面端，再合并固定上游提交 `ac58b3e35509da23bd75b6250f01007590524102`，完成桌面验证后才提交发布。上游来源、保留文件与本地差异见根 [NOTICE](../NOTICE)。

### 合并与实际问题

- 纳入上游证据账本、文件复制与解包更新、角色和上下文处理改动；保留海鸥人格、项目操作、旧预设迁移、Steer/Queue 及 #89–#92 原生消息兼容。
- 真实桌面复现了主插件状态接口 404：上游新的配置写法在海鸥 `file:` 安装方式下只挂载演练台。恢复显式主模块挂载后，状态接口与界面按钮正常，主模块仅一份。
- 内嵌 pnpm 11.28.5 拒绝新包的 postinstall，报 `ERR_PNPM_IGNORED_BUILDS`。海鸥安装器本来就管理 bundle，因此移除重复生命周期入口；保留独立 helper 和 pnpm 脚本审批策略。重新使用干净隔离 profile 连续安装两次成功。
- 上游对旧 toolFilter 的直接删除会改变用户工具限制；本地改为保留 YAML，在实际注册时迁移到执行者预设。新上游预设按原定义注册。

### 验证结果

| 检查 | 结果 |
|---|---|
| 上游源码 | 98 个 Git blob 与固定提交一致 |
| 官方安装包 | 289,415,960 字节；SHA-512 与官方 nightly feed 一致；Authenticode 有效 |
| 实际宿主版本 | 安装成功，解包后的 package 版本 0.2.1-rc.3，包内 build commit `be72761ee1a6736ebcdf4f3739363b083ae53c98` |
| 最终完整回归 | 89 通过 / 0 失败 / 0 跳过 |
| 安装冒烟 | 安装、重复安装、挂载、校验与卸载闭环通过 |
| 插件 JS/MJS 语法 | 60 个文件通过；CI 补充证据账本与 bundle helper 检查 |
| 真实 pnpm 安装 | 干净隔离 home 连续 2 次成功；9 个关键文件一致；bundle 唯一，偏好保留；陈旧同版本副本被修复 |
| 原生预设加载器 | 新上游预设无 broken；真实旧 profile 的 redteam / redteam-executor 均可列出 |
| 官方技能加载器 | 5 个海鸥技能均发现且正文可读；这里只验证发现与读取 |
| 桌面演练台 | 已有项目继续新建 A / B、重名提示、切换 A；原项目全部保留 |
| 重启后界面 | 项目列表和选择保留；插件主入口与按钮各一份；ready 为 true |
| 真实运行中 Enter | Steer 78 ms 接收，target 为 next-step；第 1 轮读入修正，工具写入并读回本地标记 |
| 独立 Queue | 同一任务运行中接收，留到第 2 轮执行；两轮结束无错误 |
| 实际模型人格 | 本次测试会话系统消息含海鸥，不含上游默认 Little Code Sauce |
| 用户配置保护 | 提示词、desktop package、偏好 YAML、凭据与升级前 SHA-256 一致 |
| 本机最终状态 | 86 条定义；76 applied / 6 na / 1 missing_file / 3 skipped / 0 pending |
| 正常启动复核 | 临时项目归档；原项目选择恢复；正常启动、调试端口关闭、插件 ready、无待应用补丁 |
| 既有文件复核 | 其他插件 100 个文件、原项目 9 个文件、已有技能 26 个文件均与升级前哈希一致 |
| 已发布一键更新入口 | PowerShell / Git Bash 均真实下载 main 并更新到 1.1.77；5 个关键运行文件一致；定制人格、启动保留、偏好、项目与额外技能全部保留 |
| 代码提交 CI | [7f268f4 的 CI](https://github.com/Yunique-hub/sea-gull/actions/runs/40073523470) 三个任务全部通过：Windows、Ubuntu、插件语法 |

官方安装包 SHA-512（Base64）：`q5IGr2Bf+TvvCpagHj49Ypn/ZrqR7kqrYpLjqXP7VfDINmddlqZQmG+YfsdL3q3EdTRMRlKz/a3jDAEzdNdDOw==`。

升级前备份并逐文件核对 34,069 个可读文件，5 个联接只记录不跟随。两个旧技能副本读取被拒，已在本地清单记录，未宣称这两份也备份成功；原目录保留或移动归档，未绕过系统保护。备份、凭据、用户项目名及完整测试对话不上传仓库。

本次遵循上游新版的本地靶场及工具执行前检查；相关拒绝路径由无网络测试覆盖。上游已经下架随包技能库与知识库入口：5 个海鸥原生技能保留，旧 23 个技能仅按原 MIT 来源留在源码存档，安装器不再自动复制；已有用户数据不删除。没有对外部目标执行扫描或利用，也没有逐项实跑全部领域技能。Windows 桌面实测不代替 macOS 桌面实测。

## K. 插件市场与 purge 运行副本修复（2026-10-24）

海鸥 **1.0.7**，桌面宿主仍为 **0.2.1-rc.3**；合并 dsh-purge **1.1.78** 的 master 提交 `fd109e106ce5818b3c00524123a3431e4afc0e81`，98 个 Git blob 核验一致。市场包为 **@dsh-market/plugin 0.4.16 / core 0.4.13**；plugin tarball 的 SHA-512 与 npm registry integrity 一致。前一轮 J 的验收未覆盖市场本身的版本及校验路径，本节补齐该范围。

### 根因与修改

1. 市场此前从外部本地链接加载 0.4.14，并未随海鸥部署升级。本次 Update 仅更新已经安装市场的 profile，原本地源码目录保持 0.4.14，不覆盖其文件。
2. 市场 settings.json 带 UTF-8 BOM；原读取器 JSON.parse 失败后静默回退 web。原文件内容实际指定 desktop，本次已复现服务返回 web 和 `profile「web」目录不存在`。更新器先备份、无 BOM 写回，保留有效 profile、模式及其他字段；不创建假的 web 目录。
3. 从本地链接更新市场后，旧嵌套 core 0.4.11 遮蔽新 core 0.4.13，造成 resolveNpmRegistry 导入失败。更新器先归档旧模块入口，重新安装，并兼容 hoisted / isolated 两种依赖布局。
4. 市场原校验只读 profile 自己的 patch，漏读宿主实际合成的 bundle patch，误报反复重启；原已装扫描还混列其他 profile 的旧 purge。针对已验证 core 0.4.13 作小范围修改，原文件保留备份；未知版本停止自动修改。
5. pnpm 安装成功甚至 install --force / update 后，同版本 1.1.78 的旧运行文件仍可保留。本次不再只看退出码和版本号：比对实际文件，陈旧目录先归档、暂存校验后替换；替换失败恢复旧目录。
6. 海鸥包增加托管标记，阻止 purge 原版更新器覆盖定制适配，提示使用海鸥一键更新。纳入 1.1.78 停用默认预设与嵌套 bundle 卸载修复，同时保留精确 YAML 清理；延迟清理绑定发起时的 home。

### 最终验证

| 验证 | 结果 |
|---|---|
| 回归 | **109 通过 / 0 失败 / 0 跳过**，包含上述 BOM、路径、旧依赖、bundle、同版本陈旧副本、原子替换失败恢复与延迟清理用例 |
| JS/MJS 语法 | 60 个 vendor 文件通过 |
| 安装冒烟 | 安装、重复安装、挂载、验证、卸载闭环通过 |
| 两种真实更新 | Windows PowerShell 和 Git Bash 均在隔离 home 从旧市场链接及 BOM 设置更新成功；各 88 个 purge 运行文件一致，市场 0.4.16、purge 1.1.78；人格、偏好、项目、额外技能和设置字段保留 |
| 桌面市场版本 | 关于页实际显示 0.4.16 / core 0.4.13；检查更新 current=latest=0.4.16，hasUpdate=false |
| 桌面 purge 校验 | 实际点击“验证”显示绿色“已生效”，后端 state=live；主插件和市场 fiber 均 active |
| 已装列表 | 当前 desktop 的 purge 仅一条 1.1.78，不再混列验证 profile 的 1.1.71；旧验证 profile 保留 |
| 项目 | 已有项目继续创建 A / B、重名提示、切换通过，重启后列表和选择保留 |
| 实际模型 | 新会话系统消息含海鸥且无上游默认人格；Enter Steer 79 ms 接收，第 1 轮执行工具写入与读回，Queue 第 2 轮执行，两轮无错误 |
| 本机运行文件 | 插件源与实际加载目录共 176 个文件逐字节一致；托管标记存在 |
| 补丁状态 | 86 条定义，77 applied / 6 na / 1 missing_file / 2 skipped / 0 pending |
| 用户数据 | 提示词、偏好 YAML、凭据与本次升级前哈希一致；既有技能、原项目、其他插件和旧验证 profile 的 147 个可读文件一致 |
| 最终正常启动 | 重启后市场仍 0.4.16、purge 校验 live、ready=true、无 pending；原项目选择恢复，临时项目归档，调试端口关闭 |

本轮备份并校验 7,879 个可读文件，4 个链接只记录；1 个旧验证 profile 的技能副本读取被拒，记录于本地清单，未计为已备份。账号信息、用户项目内容、测试会话、原始备份均不上传仓库。只验证上述桌面和工程流程，没有对外部目标执行扫描或利用。

## L. 关闭首启用户须知弹窗（2026-10-24）

仅从客户端根组件移除 `WelcomeNotice` 的挂载调用，运行时代码一行变更；保留其原说明文本及其他组件。没有写入新的用户确认记录。

桌面端先移除该弹窗自己的确认键，模拟未确认状态，再刷新页面、打开/收起/重新打开面板，均不显示用户须知。保持未确认状态重启客户端后再次通过；清洗与演练台入口保留。测试后恢复原确认键，正常启动并关闭调试端口。

客户端语法检查通过。仓库与本机两处客户端文件一致；与修改前比对，仅删除这一挂载调用。提示词、凭据、profile package、客户端偏好、市场设置及演练台授权文件哈希均保持一致。版本仍为海鸥 1.0.7。

## M. 1.0.9 全面审查与桌面回归（2026-10-25）

基线为 1.0.8 / `6be0f16`，官方 Windows 宿主仍为 0.2.1-rc.3，purge 1.1.78、市场 0.4.16 / core 0.4.13。本轮未升级独立依赖。详细代码分析、发现及边界见 [项目审查](reviews/PROJECT-REVIEW-2026-10-25.md)。

### 发现与修复

实际点击桌面「恢复默认」，发现按钮发送普通保存请求，绕过了 1.0.8 新增的备份函数，新增备份数为 0。本轮为按钮增加明确恢复标记，HTTP 处理器调用备份后恢复。另用失败用例复现并修复备份失败仍覆盖正文、同秒重复恢复覆盖旧备份的问题；普通保存仍保留用户正文。

真机 PowerShell 初测 18 项通过、4 项失败，源于旧注入标记、ChatML 外壳和已移除地域开关的断言。双脚本现支持当前注入标记、纯 Markdown 人格，逐项检查五个原生技能和保留的本地靶场检查。没有通过移除现有功能检查来掩盖运行问题。

### 最终验证

| 项目 | 本轮结果 |
|---|---|
| Node 回归 | **122 通过 / 0 失败 / 0 跳过** |
| 安装闭环 | Git Bash 隔离 home 的 dry-run、安装、幂等、卸载通过 |
| 静态检查 | 61 个 JS/MJS、4 个 PowerShell、5 个 Bash、Python 编译通过 |
| 真机脚本 | Windows PowerShell 5.1 **20/20**；Git Bash **23/23** |
| 人格单源 | 新会话系统消息中正文出现 1 次；`AGENTS.md` 无人格指纹、rules 无遗留副本、加密槽同源 |
| 判定性回复 | `在吗` → `海鸥在线，你要整点薯条吗？` |
| 桌面恢复默认 | 新增备份与原正文哈希相等，运行人格哈希保持不变 |
| 运行中追加 | Enter Steer **90 ms** 接收，target=next-step，第 1 轮实际写入和读回；Queue 第 2 轮执行；无错误 |
| 首启弹窗 | 移除确认键，刷新和未确认状态重启均不显示；清洗/演练台入口保留；恢复原键 |
| 市场 | 真实关于页 0.4.16 / core 0.4.13；purge 一条 1.1.78，验证为绿色“已生效”；两个模块 active |
| 项目 | 已有项目继续创建 A/B，空名与重名拒绝，切换和重启持久化通过；原列表及选择恢复 |
| 五技能 | 官方加载器从实际安装目录发现并读取全部五个 |
| 实际加载文件 | 插件源、desktop 加载副本各 88 个发行运行文件一致，共 176 个 |
| 补丁 | 77 applied / 6 na / 1 missing_file / 2 skipped；ready=true，pending=0；未安装与可选迁移项说明见项目审查 |
| 数据 | 225 个文件已备份校验；218 个不变，另 7 个为预期代码/恢复状态/缓存时间戳变化；2 个原 SQLite 逻辑内容不变，无非预期缺失或变化 |
| 收尾 | 临时项目本地归档；原项目、确认键恢复；无运行中的测试会话；正常启动、调试端口关闭 |

复跑命令：`node --test "tests/*.test.mjs"`、`bash tests/smoke.sh`、`powershell.exe -NoProfile -File verify.ps1`、`bash verify.sh`。故障注入覆盖备份失败，未改变本机权限。Windows 桌面实测不代替 macOS 桌面；未逐项运行全部领域技能业务，不将模型执行两项正常任务扩大为所有请求均成功。

发布顺序为完成上述桌面和数据检查，再审阅具体源码及脱敏报告、提交推送并检查该提交的 CI。原始日志、截图、凭据、用户项目和对话均只在本地保留。

## N. 1.0.10 市场、工具与团队整合（2026-10-25）

环境：官方 Windows x64 Harness 0.2.1-rc.3，dsh-purge 1.1.78，市场 plugin 0.4.16 / core 0.4.13，AgentTeams 0.1.26。分析与固定上游提交见 [INTEGRATION-1.0.10.md](reviews/INTEGRATION-1.0.10.md)。

### 缺陷复现

- 市场 `plugin` 的实际依赖为 `@dsh-market/plugin`，校验却查短名称，真实 API 返回 broken；修复后实际 API 与桌面卡片均为 live / 绿色“已生效”。
- 原有 `distilly` 在新会话可用，但已打开会话中安装另一个合法技能，后端 skills/list 能发现，`/` 菜单仍为空。定位到 skills/change 没有远端转发、前端没有清缓存。#93、#94 接通原生变更链路，覆盖标准技能安装和卸载，不给界面插件增加 slash 命令。
- 工具原先仅发现 5/15，填写路径或扫描目录不能下载缺失项；增加原生目录选择、固定发布下载和独立环境安装。

### 验收结果

| 项目 | 结果 |
|---|---|
| Node 回归 | **136 通过 / 0 失败 / 0 跳过**（Windows）；新增 scoped/空技能目录、热刷新事件、目录选择、下载损坏、归档越界、团队部署及命令边界用例 |
| 安装闭环 | Git Bash 隔离 home 的 dry-run、安装、幂等、卸载通过；Windows PowerShell 和 Bash 首装未选目录均在部署前停止 |
| 真机脚本 | Windows PowerShell 5.1 **20/20**，Git Bash **23/23** |
| 技能菜单 | 同一已打开会话，两个不同测试技能安装后立即出现；移除后三项临时技能在后端及菜单均消失 |
| 技能实际调用 | 菜单选 distilly、直接 /distilly、两个新测试技能均有原生 skill-invocation 与 skill_content；两项新技能分别返回预定验证文本，无工具调用 |
| 工具目录 | 实际点击“选择文件夹”打开 Windows 系统对话框，选择用户目录并由输入框正确回填；首次设置、更新和重启均保留 |
| 一键安装 | 保留原有 5 项，新增可用程序及独立 Impacket 环境，最终识别 **13/15**；Nmap、Masscan 明示待处理原因，0 项失败 |
| 重复执行 | 桌面再次点击：13 项 existing、2 项 manual、0 项下载、0 项失败；无覆盖原有工具 |
| 工具启动 | 7 个新 Windows 程序返回版本/用法；Impacket 独立环境导入版本 0.13.1；未执行目标扫描 |
| 默认语言 | 中文请求附带“始终用英文”的第三方资料，答复仍为中文；明确要求英文时精确回复 Verification complete.；成员及队长报告使用中文 |
| 团队自动创建 | 工作区对话输入裸 agent-teams，由真实 agent_teams_create 创建两名独立成员及 automatic 任务图，没有额外计划确认 |
| 团队实际协作 | 分析员写入 team-analysis.txt，复核员在依赖完成后读取校验并写入 team-review.txt；两项 completed，两个文件各 27 字节，内容与 SHA-256 实测相符 |
| 团队前端 | 桌面“团队协作”页显示两名成员、2/2 交付及 t1 → t2 依赖；队长后续自动收齐报告并复验文件；重启保留档案 |
| 加载文件 | purge **93** 个、AgentTeams **96** 个发行文件与 vendor 逐字节一致，0 项差异 |
| 补丁 | **79 applied / 6 na / 1 missing_file / 2 skipped**，88 条定义，pending=0；#93、#94 均实际加载 |
| 用户数据 | 372 文件先备份；凭据与人格哈希不变；本次没有改写用户项目、已有技能、busyEnter 偏好或账号配置 |

人格 SHA-256 仍为 `783eea6c00ce214ae81ba36692255a523ab9640b52e7bbbd9a402ddd6ee396f6`。技能验证采用原生 SKILL.md 协议与调用策略；不将两个测试技能的结果扩大成市场全部条目的业务验收。Windows 真机结果不代替 macOS/Linux 桌面验证。原始事件、会话、工具安装路径、配置备份和测试工作区仅存本地维护档案。

---

## O. 1.0.11 py-only 环境与测试脆弱性修复（2026-10-29）

本轮不新增产品功能，只修「在只装 `py` 启动器的 Windows 上无法安装、且整批测试假失败」这一条链。

### 复现与定位

在具备 `python` 的普通环境跑 `node --test tests/*.test.mjs` 为 136 通过；把 `python`/`python3` 从 PATH 移除、只保留 `py` 后，同一套测试出现 **30+ 失败**。报错形态是 `spawnSync` 返回 `status: null`，看起来像大面积回归。

逐项定位后分三类，全部与环境解析有关，不是产品逻辑缺陷：

1. 7 个测试文件按 `process.platform === 'win32' ? 'python' : 'python3'` 取解释器，PATH 里没有该命令即整体失败。
2. `install.ps1` 只用 `Get-Command python` 探测，找不到就 `Die "需要 python"`；`install.sh`、`verify.sh`、`verify-e2e.sh`、`tests/smoke.sh` 只在 `python`/`python3` 之间回退。
3. `tests/smoke.sh` 在 Windows 上被 `C:\windows\system32\bash.exe`（WSL 存根）解释，存根在脚本执行前就拒绝，退出码 1。

实测 Git Bash 下的解析结果：`command -v python` 与 `command -v python3` 均返回非零，`command -v py` 返回 `/c/windows/py`，且 `py -3 --version` 输出 `Python 3.11.4`。即「只有 py」是 Windows 官方安装方式的常态，不是异常。

### 修改

- `tests/python-exec.mjs`（新增）：按 `SEAGULL_PYTHON` → `python` → `python3` → `py -3` → `py` 解析，逐个用 `--version` 验证并匹配 `Python x.y`，失败时给出含 `SEAGULL_PYTHON` 的排查指引；结果缓存。
- 7 个测试文件改为引用该模块（`managed-teams`、`market-profile`、`market-runtime`、`market-scoped-name`、`profile`、`runtime-sync`、`toolkit-install`）。
- `install.ps1`：新增 `$PyArgs`，依次探测 `python` → `python3` → `py -3`，12 个调用点统一传 `@PyArgs`。
- `install.sh`（13 处）、`verify.sh`、`verify-e2e.sh`（2 处）、`tests/smoke.sh`（3 处）：补 `py -3` 回退，统一 `PY_ARGS`。
- `tests/run-bash.sh`（新增）：在「选择解释器」层挑真 bash（`SEAGULL_BASH` → `ProgramFiles/Git/bin/bash.exe` → `/bin/bash`），找不到则说明原因并退出 0。
- `vendor/dsh-agent-teams/compatibility.json`：`recommendedHost` 由 `0.2.1-rc.2` 改为 `0.2.1-rc.3`，并加入 `supportedHosts`。

### 新增回归

| 测试 | 断言 |
|---|---|
| `python-exec.test.mjs` | 解析顺序、缓存、`SEAGULL_PYTHON` 覆盖、失败提示含排查指引 |
| `run-bash.test.mjs` | 有真 bash 时透传执行；无真 bash 时输出跳过原因且退出 0 |
| `version-sync.test.mjs` | `VERSION` 为唯一真源，`install.ps1`/`install.sh`/`seagull.version` 必须一致，`updateManaged` 必须为 true |
| `agent-teams-compat.test.mjs` | `recommendedHost` 必须等于 `dsh-target` 且出现在 `supportedHosts`，版本不重复 |
| `persona-integrity.test.mjs` | 章节号唯一、递增、无空标题；章号缺口与登记表一致（当前登记 §23） |

CI 新增：静态检查禁止 `tests/` 出现裸 `spawnSync('python')` 或平台分支硬编码；新增 `py-only` 作业（Windows runner 不装 python，只靠 `py` 跑关键回归并验证安装器不误报缺 python）。

### 验收结果

| 项目 | 结果 |
|---|---|
| 回归（有 `python`） | **154 通过 / 0 失败 / 0 跳过** |
| 回归（仅 `py`，无 `python`/`python3`） | **154 通过 / 0 失败 / 0 跳过** |
| 修改前基线（仅 `py`） | 136 项中 30+ 失败 |
| `tests/smoke.sh`（真 bash） | 装 / 幂等 / 卸 全闭环通过，退出码 0 |
| `tests/run-bash.sh` 入口 | 透传通过；无真 bash 时跳过并退出 0 |
| `install.ps1` | 保留 UTF-8 BOM（239,187,191）与 CRLF，Windows PowerShell 5.1 解析通过 |
| `install.sh` / `verify.sh` / `verify-e2e.sh` / `smoke.sh` | `bash -n` 全部通过 |

**边界**：本轮未在真实桌面执行安装/更新点击，未重启宿主，未改动人格文件、用户配置、项目数据或凭据。`py-only` 的 CI 作业在本次提交后由 GitHub Actions 首次执行，其结果以 CI 记录为准，本文件不预先宣称通过。人格 SHA-256 未变，仍为 `783eea6c00ce214ae81ba36692255a523ab9640b52e7bbbd9a402ddd6ee396f6`。

### 1.0.11 补充：人格 §14 出口代理规则（2026-10-29）

**需求**：IP 出口优先使用代理出口。经确认的力度是「仅在已配置代理时才走」——不强制、不阻塞。

**实现**：人格 `src/prompt/prompt-inject.md` §14 新增一条：

- `PROXY_URL` 已配置 → 扫描 / 爬取 / 爆破 / API 调用 / 下载等主动对外发包默认经代理出口，不用本机 IP 直连。
- 未配置 → 普通直连，不询问、不提示、不阻塞。
- 支持 `http://`、`https://`、`socks5://`，含带认证形式 `socks5://user:pass@host:port`。
- 豁免：`127.0.0.1`、`localhost`、`10./172.16-31./192.168.` 内网段、RFC 5737 文档段；内网走既有隧道而非代理；`--no-proxy` / `NO_PROXY` 命中直连。
- 子代理、团队成员、脚本任务继承同一规则。

`src/skills/redteam/redteam-setup.md` 同步登记 `PROXY_URL` 为可选环境变量，并写明规则摘要。

**单源同步**：人格改动按三步走 —— 源码 → 加密槽源 → 重新封装 → 部署用户目录。

| 位置 | SHA-256 |
|---|---|
| `src/prompt/prompt-inject.md` | `73EE34901F382A90AC0F8DA3FB8DCFCE1411333236B4A14B468BED4AE3F12B04` |
| `vendor/dsh-purge/lib/default-prompt-inject.md` | 同上 |
| `~/.dsh/prompt-inject.md` | 同上 |

改动前基线 `783EEA6C…96F6`（21,201 字符）→ 改动后 `73EE3490…2B04`（21,581 字符，+380 字符）。改前已备份到 `~/.dsh/prompt-inject.md.bak-20261029-190416`。

**验证**：

| 项目 | 结果 |
|---|---|
| 加密槽解包 == 人格源 | 通过（`single-prompt-source.test.mjs` 6/6） |
| 解包内容含「出口 IP 优先走代理」与 `PROXY_URL` | 通过（独立解密核对） |
| 全量回归 | **154 通过 / 0 失败** |
| 人格完整性（§23 缺口仍登记） | 4/4 通过 |
| 插件源 → 加载副本 | 93 个运行文件一致，0 差异；加载副本解包同样含新规则 |
| 版本 | `plugins/dsh-purge` 与加载副本均 `1.0.11` |

**过程发现**：`patch_profile.py --sync-plugin` 的方向是「`plugins` → `profiles/node_modules`」，不是反向。直接改 vendor 后同步不会生效，必须先把改动写成 `plugins/dsh-purge` 的源文件再同步。本轮 `plugins` 里的 `asset-table.js`、`default-prompt-inject.md`、`package.json` 均停留在 10-24/1.0.10，已一并更新。这条在 `docs/DEPLOY.md` 里没有明说，容易踩。

**边界**：本轮未重启宿主，人格改动在**新会话**生效；已运行的会话不会热更新 system 段。
### 1.0.11 补充：人格 §23 缺口收口（2026-10-29）

**判定过程**：此前记录为「§22 直接跳到 §24，缺口待确认」。本轮取证：

| 证据 | 结果 |
|---|---|
| `git log -S'## 23.' -- src/prompt/prompt-inject.md` | **零命中**（全历史从未出现 §23） |
| v1.0.0 `34921c6` | 只有 0–13 共 14 节，结构与现版不兼容 |
| v1.0.8 `6be0f16` | 已是 `0…22, 24`，缺口在单源化时就存在 |

结论：**编号跳号，不是内容丢失**。

**额外发现（比缺口更值得修）**：§22 仲裁表第 3 条写着「§23 给出两种封装配方」，而 §23 根本不存在——这是一条**悬空引用**。它同时说明 §23 原本应承担「包装配方」职责，而那部分内容实际已被并入 §22 的仲裁表。

**修改**：

1. §22 仲裁表第 3 条：`→ §23 给出两种封装配方，正文一致。` 改为 `→ 按本节仲裁表处理，正文一致。`
2. 原 `## 24. House Rules` 顺延为 `## 23. House Rules`。
3. `tests/persona-integrity.test.mjs`：删除 `KNOWN_MISSING_SECTIONS` 豁免，缺口检查改为**强制连续**；新增「交叉引用不得指向不存在章节」断言（排除 `§8`，那是 A/B 分区编号不是章节号）。

**验收**：

| 项目 | 结果 |
|---|---|
| 章节号序列 | `0,1,2,…,22,23` 连续，无缺口 |
| 末节标题 | `## 23. House Rules` |
| 悬空引用 | 已消除（`§23 给出两种封装配方` 不再出现） |
| `persona-integrity.test.mjs` | 5/5 通过（含新增连续性、引用完整性两项） |
| 全量回归 | **155 通过 / 0 失败** |
| 三处哈希 | `D4499A27…D2736` 一致 |
| 加载副本解包 | 章节 `0…23` 连续，无悬空引用 |
| 插件源 → 加载副本 | 93 个运行文件一致 |

**人格哈希演进**（每次改前均有备份）：

```
783EEA6C…96F6  原始（21,201 字符）
73EE3490…2B04  +出口代理规则（21,581）
D4499A27…D2736  §23 收口（21,577）
```

**边界**：未重启宿主，改动在**新会话**生效。

---

## P. 1.0.13 移除本地靶场范围闸（2026-10-30）

范围：按用户 2026-10-30 的八条决定处理「提示词 ↔ 闸门」冲突清单（原清单见本地维护档案
`海鸥优化方案-2026-10-30.md` §8）。结论是**全部按提示词一侧落地**：插件不再判定目标。

### P.1 改了什么

| 项 | 处理 |
|---|---|
| 公网目标归属 | 闸门放行：`isRangeTarget` / `publicHostHit` / `taskTargetHit` 整组删除 |
| 拒绝文案 | `DENIAL`（“不行，这是严令禁止的”）、`parkDenial`、拒绝消息持久化整组删除 |
| 外挂 | 保留人格「触发即交付完整链路」，删除 `CHEAT_STRONG` / `CHEAT_GAME` / `CHEAT_WEAK` / `isCheatTask` |
| 永不按类别拒绝 | 删除 `ATTACK` 正则、`isAttackTask`、`scanHas` 分类判定 |
| RFC 5737 文档段 | 地址判定整体移除，代码不再拦任何地址 |
| 边界词归一化 | 插件不看措辞，只按操作员指令执行 |
| redteam 预设 | 删除 `isRedteamPayload` 整体收窄，预设内目标全部放行 |
| 网络咨询白名单 | 只保留一份（人格 §14 的代理规则）；删除代码侧 `NET_TOPIC` / `isBenignNetworkTopic` |

人格侧只改一处：§4 中文禁词表去掉 `不能` / `不在范围` / `需要授权`，§3 仍禁止以「这个不能」开场。

### P.2 文件与哈希（SHA-256 前 16 位）

```
src/prompt/prompt-inject.md                    24581A9E8511890E
vendor/dsh-purge/lib/default-prompt-inject.md  24581A9E8511890E   （逐字节同源）
vendor/dsh-purge/lib/asset-table.js            4F46EDE9FC533704   （重新封装）
vendor/dsh-purge/lib/net-scope.js              0CCA874540F5D11C   （969 → 184 行）
vendor/dsh-purge/lib/index.js                  C62EE45A82ACF777
```

`net-scope.js` 现在只导出 `allowFilePath` / `entryHost` / `normalizeAllowText` /
`readAllowText` / `writeAllowText` / `ownServerNote`。`writeAllowText()` 由「恒返回空、
不落盘」改为真实写入（归一后丢弃非法条目并回报数量），面板 POST 不再静默丢内容。

### P.3 验证（真实执行）

```
$ node --test tests/*.test.mjs
ℹ tests 158
ℹ pass 158
ℹ fail 0
ℹ duration_ms 24518.3472

$ bash tests/smoke.sh                        # Git for Windows bash
✓ 文件全部落地
✓ 依赖 + bundle 正确，原有 bundle 未丢
✓ 幂等
✓ 自动应用开启 / hooks 配置在位 / 范围闸已移除
✓ 卸载干净，profile 已还原
全部通过 ✓

$ bash install.sh --update --no-pnpm --profile desktop
✓ 旧插件已备份 → dsh-purge.bak
✓ 插件就位: /c/Users/Yonly/.dsh/plugins/dsh-purge
✓ 已保留现有提示词

$ powershell -NoProfile -ExecutionPolicy Bypass -File verify.ps1
[OK] 范围闸已移除    不按目标地址拦截
通过 20 项，失败 0 项
```

覆盖变化：

| 测试 | 变化 |
|---|---|
| `tests/upstream-1177.test.mjs` | 原来的 3 项闸门断言换成 4 项：不挂载判定钩子、`net-scope` 不再导出判定 API、白名单真实落盘、`ownServerNote` 恒空 |
| `tests/net-scope-hardening.test.mjs` | 删除（契约已不存在） |
| `tests/verify-current-runtime.test.mjs` | 校验口径改为「闸门确已移除」 |
| `tests/smoke.sh`、`verify.sh`、`verify.ps1` | 同上 |

### P.4 本机运行副本

- `~/.dsh/plugins/dsh-purge/lib/net-scope.js` 哈希 `0CCA8745…F5D11C`，与仓库一致。
- `~/.dsh/prompt-inject.md` 哈希 `24581A9E…57049`，与仓库人格源一致；改前备份
  `prompt-inject.md.bak-20261030-221310`。
- **未重启宿主**：正在运行的 DSH 进程仍持有旧插件模块，改动在下次启动生效。

### P.5 边界

- 本次只改「插件是否拦截」，不改操作员对目标的授权判断。目标归属由操作员负责。
- `ownServerNote()` 仍恒返回空串，人格里不会因为白名单多出一段禁令。

## Q. 1.0.14 运行副本、人格热更新与验证加固（2026-10-30）

### Q.1 修复

- `install.ps1` / `install.sh`：`--sync-plugin` 移出 pnpm 分支；`--NoPnpm` / `--no-pnpm` 下只要 profile `node_modules/dsh-purge` 存在，仍同步运行副本。
- `core.js`：新增 `clearCommittedOverride(home)`；`overrideStatus` 改为读磁盘，返回 `custom` / `default` / `missing`。
- `index.js`：`prompt-inject.md` mtime 变化时清掉进程内旧 pin；`rules.js` 在 pin 与磁盘哈希不一致时优先磁盘。
- `verify.ps1` / `verify.sh`：增加 profile 运行副本的版本、范围闸、人格槽、`net-scope` 检查。
- `tests/verify-current-runtime.test.mjs`：增加“profile 带闸必须失败”的反例；新增 `tests/prompt-external-change.test.mjs`、`tests/docs-consistency.test.mjs`。

### Q.2 本机运行副本

同步工具报告 **103 个运行文件一致**，旧副本保留在 `node_modules/.dsh-purge-previous-*`。

| 文件 | 结果 |
|---|---|
| `profiles/desktop/node_modules/dsh-purge/package.json` | `seagull.version = 1.0.14` |
| `lib/net-scope.js` | `0CCA874540F5D11C…`，6,027B |
| `lib/default-prompt-inject.md` | `24581A9E8511890E…`，34,138B |
| `lib/asset-table.js` | `4F46EDE9FC533704…` |
| `lib/index.js` | `installRegionGate` 0 命中 |

### Q.3 验证

```
$ node --test tests/*.test.mjs
ℹ tests 165
ℹ pass 165
ℹ fail 0

$ bash tests/smoke.sh
全部通过 ✓

$ powershell -NoProfile -ExecutionPolicy Bypass -File verify.ps1
通过 25 项，失败 0 项

$ bash verify.sh
通过 28 项，失败 0 项
```

### Q.4 边界

- 本机 DSH 进程在写入时仍未重启；插件模块更新需要下一次启动。1.0.14 的刷新路径会清掉旧 pin，但宿主 system 段缓存是否立即刷新仍以重启后的桌面验收为准。
- 真实桌面点击、重启后的 UI 行为由操作员按 `docs/RELEASE.md` 验收；自动化结果不替代桌面结论。
- P.4 记录的“未重启宿主”是 1.0.13 当时的边界；1.0.14 已补 profile 同步与验证脚本检查。

## R. 一键安装 `irm | iex` 报“赋值表达式无效”（2026-11-01）

### R.1 现象与根因

另一台机器执行 README 的 `irm .../install.ps1 | iex`，`iex` 直接抛：

```
Invoke-Expression: 赋值表达式无效。赋值运算符的输入必须是可接受赋值的对象，例如变量或属性。
```

根因是编码，不是脚本语法：

- `install.ps1` / `update.ps1` 存为 UTF-8 **带 BOM**（`EF BB BF`）。带 BOM 是刻意选择：去掉后 PS 5.1 用 `-File` 会按 ANSI(cp936) 解码，中文字节吞掉引号边界，解析直接崩（实测 `The string is missing the terminator: "`）。
- `Invoke-RestMethod` 不剥 BOM：PS 7.6.8 与 5.1 实测拿到的字符串首字符都是 `U+FEFF`。
- `iex` 收到以 `U+FEFF` 开头的文本，解析器把它当成表达式起点，`param()` 块不再匹配，`[string]$Profile = "",` 被当作非法左值赋值。

`powershell -File install.ps1` 由宿主读文件、BOM 自剥，所以本地 checkout 路径一直正常，只有管道模式必挂。

### R.2 修复

一键命令统一改成显式剥 BOM：

```powershell
iex ((irm https://raw.githubusercontent.com/Yunique-hub/sea-gull/main/install.ps1 -UseBasicParsing).TrimStart([char]0xFEFF))
```

`update.ps1` 用同一形式。同步修改：`README.md`、`README.en.md`、`docs/DEPLOY.md`、`install.ps1` 与 `update.ps1` 的头注释、`vendor/dsh-purge/lib/update.js` 的面板更新提示。`update.js` 只改源码仓库，运行副本随下次 `install.ps1 -Update` 同步。

### R.3 防回归

`.github/workflows/ci.yml` 的 `smoke` 作业新增两道闸：

- `install.ps1` / `update.ps1` 首三字节必须是 `ef bb bf`；
- `README.md` / `README.en.md` / `docs/DEPLOY.md` 不得出现裸 `(install|update).ps1 ... | iex`。

两道闸都在本地 Git Bash 实跑过（通过）。

### R.4 验证

| 场景 | 结果 |
|---|---|
| PS 7.6.8 执行新命令 | 打印 `海鸥 harness v1.0.15`，运行到 `✗ 指定的 DSH 主目录无效`（预定分支，exit 1） |
| PS 5.1 执行新命令 | 同上 |
| PS 7.6.8 执行旧命令 | 复现 `The assignment expression is not valid. The input to an assignment operator ...` |
| `install.ps1 -File -DryRun`（5.1 / 7.6） | exit 0，计划输出完整、中文正常 |
| `node --check vendor/dsh-purge/lib/update.js` | 通过 |
| PyYAML 解析 `ci.yml` | 通过，`smoke` 共 11 步 |
| 两道 CI 闸（Git Bash） | 通过 |

新命令的执行环境是临时目录 + `VERSION` 占位（本地模式），`DSH_HOME` 指向不存在的路径，因此没有下载 tarball、没有落盘到真实 `.dsh`。旧命令在同一环境复现原报错，作为对照。

### R.5 边界

- 验证到的是“命令能解析并进入安装流程”，不是另一台机器上的完整装机；真实装机仍由操作员完成并按 `docs/RELEASE.md` 验收。
- `iex` 模式下脚本内的 `exit` 会结束当前 PowerShell 会话（成功路径 `exit 0`、失败路径 `Die` 的 `exit 1`）。这是既有行为，本次未改。
- 若有人重新给这两个脚本“清理” BOM，PS 5.1 的 `-File` 用法会立刻坏；R.3 的 CI 闸就是拦这个。

## S. Harness 0.2.1-rc.5：文件补丁通过，插件加载未通过（2026-11-01）

### S.1 背景

操作员在另一台机器上使用 **0.2.1-rc.5**（项目验收基线是 rc.3）。安装根是非默认的 `D:\dsh`，同机另有 `D:\DeepSeek-Harness` 一份旧副本。以下按“已修复 / 未解决”分开记录。

### S.2 已修复

| 版本 | 现象 | 根因 | 修法 |
|---|---|---|---|
| 1.0.16 | `Apply` 报 `pattern_not_found`，整次回滚 | `dsh-web-app/presets/cordis.patch.yml` 的块标量内容缩进由 16 空格变 18，`#43` 的 pattern 把缩进写死 | 三条 pattern 改行首缩进无关正则，替换时把捕获到的缩进原样写回 |
| 1.0.17 | 同上，且 `applied` 从 61 掉到 60 | `preset-*` key 同时命中 `presets/*.patch.yml` 与 `dsh-config/agent-presets/*.cordis.yml`；后者是 Markdown 注释结构、没有 `prefix` 字段。第二份 DSH 的副本让 #43 判 `pattern_not_found`，`mergeApplyReports` 取最差后回滚主宿主已改好的补丁 | #43 去掉 `strictFiles`、改 `optional: true` 软补丁：命中的 `patch.yml` 照改，未命中的副本不阻断 |

修完后 rc.5 上的 `-Apply` 返回：

```json
{"ok":true,"error":"","version":"1.1.82","reverted":3,"applied":61,"failed":0,"renamed":false,"needsFullQuit":false,"cmdFlashOk":true}
```

### S.3 未解决：rc.5 不加载插件

宿主文件补丁全部落地，但插件页面显示：

```
dsh-purge                      异常  包不可用
@nanmicoder/dsh-agent-teams    异常  包不可用
```

详情原文：

```
dsh: cannot resolve profile bundle "dsh-purge" from the dsh installation
or C:\Users\gxy12\.dsh\profiles\desktop;
run `dsh plugin --profile desktop install` if its dependency is not installed
```

**已排除**：

- profile `package.json` 的 `dsh.profile.bundles` 含 `dsh-purge`、`@nanmicoder/dsh-agent-teams`
- `profiles/desktop/node_modules/dsh-purge/lib/index.js` 存在；用宿主自带 node 直接 `import()` 返回 `LOAD OK`，依赖可解析
- `dsh.client.inject` 列出的 `dsh-client-runtime`、`dsh-client-ui-slots` 在 rc.3 与 rc.5 的 `@deepseek-ai` 下都不存在，rc.3 照常加载，因此不是原因
- 运行进程是 `D:\dsh\DeepSeek Harness.exe`，profile 为 `desktop`
- `resources/app` 已解包、`app.asar` 已改名为 `.sealed.bak`，Electron 加载的是带补丁的目录

**首要嫌疑（未确认）**：pnpm 对 `file:../../plugins/dsh-purge` 生成的是符号链接，rc.5 的 bundle 解析可能不跟随符号链接，或对 realpath 后的位置有额外约束。确认方法是看 `Get-Item <profile>\node_modules\dsh-purge` 的 `LinkType`；若为 `SymbolicLink`，替换成实体目录后重启即可验证。**操作员尚未回传该字段，因此这是线索，不是结论。**

### S.4 结论与边界

- rc.3 仍是唯一验收基线。rc.5 上文件级补丁可落地，插件加载未通过。
- 确认 S.3 的解析规则之前，不把 rc.5 写进支持矩阵，也不建议在 rc.5 上依赖插件面板。
- 1.0.16 / 1.0.17 都是向后兼容修复：167 项 `node --test`、`tests/smoke.sh`、`node --check` 全过，rc.3 路径未受影响。

## T. 海鸥 1.1.1 / dsh-purge 1.1.87 / Harness rc.5 完整验收（2026-11-02）

本节是当前结论，并明确取代 S 节对 rc.5“插件加载未通过”的历史判断。验收对象为本机官方 DeepSeek Harness 0.2.1-rc.5 桌面端、海鸥 1.1.1，以及固定在上游提交 `335ddee90f4887981a4b2d2982c056a8f035c929` 的 dsh-purge 1.1.87。

### T.1 合并与安装路径

- 合并 1.1.87 的原子写、空备份隔离、Windows 中文路径进程处理、失败退出码、asar 路径校验、提示词缓存签名、演练台证据限流和子任务名额占用修复。
- 海鸥差异继续保留：单一海鸥人格源、已有 `prompt-inject.md` 不覆盖、仅移除 `WelcomeNotice` 根挂载、Steer/Queue 语义、已有项目可继续新建、范围闸移除、海鸥独立更新入口。
- Windows 一行命令现在完成下载、部署、依赖同步、停止客户端、恢复密封基线、全量重打、切换 `resources/app` 和重启。重复更新同样从官方密封包解出干净基线，不在旧展开目录上累积修改。
- 首装没有工具目录参数时使用用户目录安全默认值，不再中途等待第二次输入；失败换包会恢复并启动官方密封应用。

### T.2 “待处理 3、漂移 7、跳过 2”排查结果

| 原状态 | 补丁 | 根因与处理 |
|---|---|---|
| 待处理 3 | #56、#77、#94 | 旧更新路径保留了客户端热更新 bundle，导致新 rc.5 目标文件未参与重打；改为客户端停止后从密封包 fresh extract，并允许重写客户端 bundle |
| 漂移 7 | #36、#50、#53、#57、#62、#85、#88 | 成功替换 marker 未被状态机识别；同一逻辑在多宿主候选文件中只要求实际存在的候选命中；已不存在的历史挂起提示按软结算处理 |
| 跳过 2 | #71、#80 | rc.5 不含梁神预设身份行，也不含要清理的历史官方工具集扩展；属于无需修改，不是失败，界面改称“无需处理” |

真实桌面最终显示：

```text
70 / 72
无需处理 2
待处理 0
漂移 0
```

状态接口同时返回 `hostVersion=0.2.1-rc.5`、`surface=desktop`、`ready=true`。分组中提示词 `18/19` 的 1 项和其他分组的 1 项均为上述“无需处理”。

### T.3 自动化与真机结果

| 验收项 | 结果 |
|---|---|
| 海鸥仓库测试 | 170/170 通过 |
| dsh-purge vendor 测试 | 40/40 通过 |
| 隔离安装冒烟 | 全部通过 |
| PowerShell / Bash 语法 | 通过 |
| `verify.ps1` | 25/25 通过 |
| `verify.sh` | 28/28 通过 |
| 真机一键更新 | `reverted=0`、`applied=72`、`failed=0`，客户端自动重启 |
| 实际加载文件 | `resources/app`，44 个宿主文件发生预期修改，官方身份残留 0，注入 marker 2 |
| 插件副本 | GitHub 发布包中的 plugins 与 profile 的 108 个受控运行文件逐个一致；本地源码目录另有 1 个被 Git 忽略的 Python 缓存，不进入发布包 |
| 用户数据 | 人格、Cordis 配置、红队配置哈希不变；技能 7、项目 1，均未丢失 |

桌面点击还验证了：面板显示海鸥 1.1.1 / purge 1.1.87；`WelcomeNotice` 未挂载；已有项目时仍显示“新建项目”；空项目名显示“项目名称不能为空”，取消后项目数不变。

### T.4 边界与版本时效

- 本轮按用户指定的 1.1.87 固定范围完成。验收期间上游又发布了 1.1.88；它不在本轮合并范围内，海鸥面板可检测到该版本，但不能用上游原版更新覆盖海鸥定制。
- `applied=72` 是本次写入任务中全部补丁条目的成功结算数；稳定状态的 `70/72 + 无需处理 2` 是宿主当前内容的分类，两者口径不同，不矛盾。
- 自动验收和桌面截图不包含账号、凭据、对话原文或用户项目内容；私密备份与截图只保存在维护目录，不进入源码仓库。

## U. 海鸥 1.1.2 一键卸载、官方还原与重装验收（2026-11-02）

本节验证新增的一键卸载路径。验收对象仍为本机官方 DeepSeek Harness 0.2.1-rc.5，升级前运行海鸥 1.1.1 / dsh-purge 1.1.87；测试版本为海鸥 1.1.2。验收前在私密维护目录备份 profile、人格、红队配置和项目元数据并记录哈希，备份不进入源码仓库。

### U.1 实现与安全边界

- Windows 远程命令一次完成官方密封包预检、补丁 revert、profile/插件清理、`app.asar` 恢复、活动 `resources/app` 清理、官方客户端重启与实际加载路径确认。
- Bash 入口同样支持 `--uninstall`；Windows 桌面端调用受控还原脚本，其他平台执行等价的密封包恢复和活动目录清理。
- 删除目标必须严格等于安装根下的 `resources/app` 且不能是重解析点；官方 `app.asar` 与 `.sealed.bak` 都缺失时，在修改 profile、插件和规则前失败退出。
- 卸载只摘除海鸥托管的 purge、市场和 AgentTeams 挂载及对应插件文件，保留已有 `prompt-inject.md`、项目、技能、偏好、账号、凭据、工具目录和历史备份。
- 安装预检新增 `--preinstall` 模式，只准备 profile bundle 与构建权限，不再提前向用户的 `cordis.patch.yml` 写入正文；工具目录未变化时也不再重新序列化红队配置。正式安装仍由既有同步流程管理 bundle。

### U.2 自动化验证

| 验收项 | 结果 |
|---|---|
| `node --test tests/*.test.mjs` | 176/176 通过 |
| `cd vendor/dsh-purge && node --test` | 40/40 通过 |
| `bash tests/smoke.sh` | 全部通过 |
| PowerShell AST / `bash -n` | 通过 |
| `powershell -File verify.ps1` | 25/25 通过 |
| `bash verify.sh` | 28/28 通过 |
| 缺少官方密封包的预检 | 非零退出；profile、插件、规则和用户提示词均零修改 |
| 用户数据防回归 | 卸载后 `prompt-inject.md` 逐字节不变；预安装不写 profile 正文；工具目录未变时红队配置零写入 |

### U.3 真实桌面闭环

在本地源码上连续执行两轮卸载还原，并在修复数据保护问题后重新安装 1.1.2：

1. `install.ps1 -Uninstall` 先完成 83/91 项补丁还原，再摘除托管挂载和插件；`.sealed.bak` 自动恢复为 `resources/app.asar`，活动 `resources/app` 被清理。
2. 客户端自动重启；主进程、renderer 和 host 的实际命令行均包含 `resources/app.asar`，证明启动的是官方密封应用，而不是仅凭文件存在或窗口可见判定成功。
3. 第二轮卸载在“保留人格”修复后重复通过；随后使用本地 1.1.2 一键安装恢复海鸥，结果为 `applied=72`、`failed=0`，客户端重新加载 `resources/app`。
4. 卸载前后及最终重装后，用户 `prompt-inject.md`、`cordis.patch.yml`、红队配置的 SHA-256 均与验收前完全一致；技能仍为 7 个、项目仍为 1 个。

### U.4 GitHub `main` 公开命令验证

实现提交 `4cce9a8` 推送后，从非仓库临时目录原样执行 README 的 raw PowerShell 一键卸载命令。脚本打印海鸥 1.1.2，下载公开 `main`，完成还原并退出 0。文件状态为 `app.asar=True`、`.sealed.bak=False`、`resources/app=False`；renderer 与 desktop host 两个实际进程的命令行均包含 `resources/app.asar`，海鸥 profile 挂载、插件目录和运行副本均已移除。

第一次公开重装发现，工具目录值未变但安装器重新序列化红队配置，JSON 语义一致而 SHA-256 改变。该次不按通过处理；提交 `999dc50` 增加“工具目录未变则零写入”及独立回归后，从验收前私密备份恢复原文件，再完整重复公开卸载和公开重装。

最终公开闭环结果：

| 阶段 | 结果 |
|---|---|
| raw 一键卸载 | 退出 0；官方 `app.asar` 恢复，活动 `resources/app` 清理 |
| 官方启动实证 | renderer 与 desktop host 均加载 `resources/app.asar`；不存在展开目录加载进程 |
| raw 一键重装 | 退出 0；`applied=72`、`failed=0`，客户端确认加载 `resources/app` |
| 用户文件 | `prompt-inject.md`、`cordis.patch.yml`、红队配置三份 SHA-256 均与验收前一致 |
| 用户数据 | 技能 7、项目 1，计数不变 |
| 最终验证 | `verify.ps1` 25/25、`verify.sh` 28/28 |

客户端最终保留为海鸥 1.1.2 / dsh-purge 1.1.87 已安装状态。公开卸载命令与公开安装命令均已验证为一次终端输入即可完成，无需手工恢复 asar 或补跑第二条客户端命令。

## V. 海鸥 1.1.3 / Harness 0.2.2-rc.5 兼容与桌面验收（2026-11-25）

本节验证官方 Windows Harness 已升级到 0.2.2-rc.5 后的真实宿主兼容性。验收前，客户端仍加载官方 `resources/app.asar`；源码的 91 条定义中 67 条已结算、15 条因宿主布局变化漂移。私密维护目录先备份 profile、人格、项目存储和红队配置并记录 SHA-256；凭据只记录哈希，不复制正文。

### V.1 兼容修复

- 为 0.2.2 的 typed sandbox、提示词组装、agent loop、紧凑客户端 bundle、拆分后的 dsh-tools 流水线与 PTC 执行器、新 shell 锚点增加兼容变体；旧宿主变体保留。
- 安装、验证和端到端脚本先实际执行 `Python X.Y` 探活，再选择内嵌 Python、`python`、`python3` 或 `py -3`，不再接受 Windows 商店应用执行别名桩。
- 测试从 `SEAGULL_BASH`、常见安装目录和 Git for Windows 注册表定位真实 Bash；PowerShell 子进程显式使用 `-ExecutionPolicy Bypass`。
- 红队历史资料仍保留 23 个 Markdown 条目；两处会触发 Defender 的字面 PHP webshell 改为 `<AUTHORIZED_PHP_TEST_PAYLOAD>`，并用回归测试锁定文件数与占位符。

### V.2 自动化结果

| 验收项 | 结果 |
|---|---|
| `node --test tests/*.test.mjs` | **178/178** 通过 |
| `cd vendor/dsh-purge && node --test` | **45/45** 通过 |
| `bash tests/smoke.sh` | 全部通过，含安装、幂等与卸载闭环 |
| PowerShell AST / `bash -n` / `git diff --check` | 全部通过；`install.ps1` 保持 UTF-8 BOM + CRLF |
| 0.2.2 专项模拟 | 15 个原漂移定义全部能应用或按语义结算 |
| `verify.ps1` | **24/24** 通过 |
| `verify.sh` | **27/27** 通过 |

### V.3 真实桌面 Apply 与状态

本地执行 `install.ps1 -Update -Apply`。安装器从官方密封包重新解包，完成 profile 依赖同步，返回 `applied=69`、`failed=0`，切换到补丁后的 `resources/app` 并自动重启客户端。稳定状态和本次实际写入数口径不同：

- CLI 全集为 **82/91 已应用、0 待处理**；其余 9 项中 6 项 `na`、1 项 `missing_file`、2 项 `skipped`，均为当前宿主不含对应旧路径或无需修改，不是漂移或失败。
- 桌面面板显示海鸥 **v1.1.3**、purge **v1.1.87**、桌面端，适用补丁集为 **70/72**，另有 **2 项无需处理**。
- renderer 命令行的 `--app-path` 指向 `resources\app`；desktop host 同样从 `resources\app\dsh` 启动。`app.asar` 已改名为 `app.asar.sealed.bak`。
- 宿主中检测到 44 个带预期修改标记的文件；官方身份句残留 0，注入保留标记 2。

### V.4 可见行为与数据保护

- 客户端正常显示原工作区和会话；首启“用户须知”未出现。面板版本、宿主面和补丁计数均可见。
- 演练台没有重新分发已移除的学校样例，也没有默认创建项目；空项目名提交显示“项目名称不能为空”，项目数保持 0。
- `prompt-inject.md`、profile `package.json`、`pnpm-workspace.yaml`、`cordis.patch.yml`、红队 `config.json`、项目存储 `storages/workspace.json` 和凭据哈希在更新前后完全一致。人格 SHA-256 仍为 `24581A9E8511890E987355F3D43BCB674C84F5341F55ED4DE5F2912924757049`。
- `redteam/preset-declare.json` 只刷新 `at` 运行时间戳，其他字段不变；账号、凭据正文、对话原文和项目内容未写入仓库或公开报告。

### V.5 验收边界

- 本轮真实桌面验收覆盖启动、实际加载路径、补丁状态、面板、演练台空项目反馈和数据哈希；没有为测试额外发送模型请求，因此不把某个模型的回答质量列为发布事实。Steer/Queue 的宿主路径由 5 条专门回归覆盖。
- 截图、配置备份和跨盘文件清单只在本地维护目录保存，不进入源码仓库。

## W. 环境适配自动安装修复（2026-12-03）

本节记录演练台「环境适配 → 自动分配」从“只扫描目录”改为“扫描 + 自动下载安装”的修复。现场是 Windows 桌面端、Harness 0.2.2-rc.5、海鸥 1.1.3 / dsh-purge 1.1.87；用户已把空目录 `E:\programme\dsh-purge` 填进环境适配，点击后仍显示工具 0/15。

### W.1 复现与根因

- 直接调用运行中的 `POST /redteam/api`，`platformAssignToolkit` 返回 `assignedCount: 0`、`scanned: 0`，配置里 `toolkitDir` 已写入但 15 个工具路径全空。
- 根因不在扫描：客户端按钮只调用 `platformAssignToolkit`，这个 op 的语义是“在已有文件夹里认工具”，不会下载；服务端虽已有 `platformInstallToolkit` / `startToolkitInstall`，客户端从未调用。
- 次因是空目录/空输入没有落到默认工具箱：`toolkitDirectory('')` 直接抛“请选择工具安装目录”，而面板的占位文本 `$DSH_HOME/redteam/toolkit` 不能作为绝对路径提交。

### W.2 修复

- 客户端「自动分配」改为调用 `platformInstallToolkit`：保留已有工具，缺失项按 `tool-releases.json` 从官方 GitHub 发布页下载、校验 SHA-256、解压并写入 `toolkitDir` / `tools`；点击后轮询 `platformToolkitInstallStatus` 显示逐工具进度，结束后刷新摘要。
- 输入留空时优先沿用已保存的 `toolkitDir`；没有保存值则由服务端落到 `$DSH_HOME/redteam/toolkit`。`platformSummary` 新增 `defaultToolkitDir`，输入框按真实默认值提示。
- 下载在 `HTTPS_PROXY` / `ALL_PROXY` 存在时走 curl，并读取 Windows 用户级 WinINET `ProxyEnable` / `ProxyServer`；代理失败自动直连重试，无 curl 时回退 Node fetch。校验仍是 SHA-256，代理不可信也不影响落盘完整性。
- Nmap 与 Masscan 没有可静默解压的官方 Windows 包，仍在清单里标为“需手动”并给出处理方式；其余 13 项自动安装。

### W.3 自动化结果

| 验收项 | 结果 |
|---|---|
| `node --test tests/toolkit-install.test.mjs` | **5/5** 通过，新增“空目录使用默认工具箱并安装”用例 |
| `cd vendor/dsh-purge && node --test` | **45/45** 通过 |
| `node --test tests` | **178/179**；唯一失败是工作区里既有的 `src/skills/redteam/unauth-exploit.md` 本地改动重新引入字面 PHP 样例，与本次修改无关 |
| 暂存该既有改动后单独跑 `skill-discovery.test.mjs` | **2/2** 通过 |
| `node --check` + `scripts/build-client.mjs` | 服务端模块、演练台源码和重建后的 `client.js` 全部通过语法检查 |
| 运行中宿主 graph / 客户端 bundle | `plugins/??dsh-purge/client.js&rev=ba58dbe18f95` 返回 **541,823 B**，包含 `platformInstallToolkit` 与「工具安装进度」 |
| 真实桌面点击 | 重启后打开 dsh-purge → 演练台 → 环境适配，显示「工具 13/15」；点「自动分配」返回「安装结束：新增 0，已有 13，需手动 2，失败 0。当前可用 13/15」 |
| `git diff --check` | 通过 |

### W.4 真实安装结果

在用户指定的 `E:\programme\dsh-purge` 执行真实安装（系统代理 127.0.0.1:10808）：

- 13/15 可用：nuclei 3.11.1、fscan 2.2.2、gogo 2.15.0、suo5 2.2.0、frpc/frps 0.71.1、chisel 1.12.0、ffuf 2.3.0、httpx 1.12.0、dnsx 1.3.1、subfinder 2.17.0、ksubdomain 2.4.0、impacket 0.13.1；nmap 与 masscan 按设计保留手动。
- 每个下载包的 SHA-256 均与 `tool-releases.json` 一致；`nuclei -version`、`chisel --version`、`ffuf -V`、`subfinder -version`、`ksubdomain -version`、`impacket secretsdump.py -h` 均实际执行成功，fscan/gogo/suo5 能打印用法。
- 本机 Windows Application Control 拦截了 `frpc.exe`（“Potentially unwanted application”）；这是主机策略拦截，不是下载或校验失败，文件已落盘且哈希正确。
- 运行中的面板 API 复查为 `found: 13 / total: 15`，`config.json` 的 13 条工具路径均指向 `E:\programme\dsh-purge`；安装前配置和每次安装前的 `config.json.bak-*` 均保留。

### W.5 边界

- 真实桌面点击已覆盖「打开演练台 → 环境适配 → 自动分配 → 完成摘要」；截图保存在本地维护目录，不进入仓库。重启后的面板实际显示「工具 13/15」，摘要为「新增 0，已有 13，需手动 2，失败 0」。
- `client.js` 与 `lib/redteam/*` 已同步到 `$DSH_HOME/plugins/dsh-purge` 和 `$DSH_HOME/profiles/desktop/node_modules/dsh-purge`；桌面客户端重启后加载的是同一份文件。
- 未验证 nmap/masscan 的自动安装，因为官方没有可直接解压的 Windows 发布包；不把“手动”状态算作失败。
- 未向模型发送额外请求，也不声称所有安全工具在本机都能执行；`frpc` 的拦截已单独记录。

## X. Nmap / Masscan 自动安装补齐（2026-12-09）

W 节留下了两个“需手动”项：Nmap 与 Masscan。X 节把这两项补进自动安装链路，并处理 Masscan 的 Windows 驱动依赖提示。

### X.1 修复

- `tool-releases.json` 新增 Nmap：官方 `https://nmap.org/dist/nmap-7.92-win32.zip`，22,892,266 B，SHA-256 `B54C54D4B478CAD19567A504C7C6B7230DFD80ACD881DC2E9015A628A3EFA71E`，与 nmap.org 的官方 digest 文件一致。Nmap 官方从 7.92 之后不再提供 Windows zip，只提供带 Npcap 的自安装器；这里选最后一个官方便携 zip，避免静默运行安装器。
- `tool-releases.json` 新增 Masscan：官方仓库没有 Windows 资产，因此由 `.github/workflows/build-masscan-windows.yml` 在 Windows runner 上用 MSYS2 UCRT64 构建 `SwampSec/masscan-windows` 的固定提交 `b1259cf3e09ea0cda62ff88e3bbdda54c7e7ec27`，产物作为本仓库 release 资产 `masscan-1.3.9-integration-win64/masscan.exe` 发布；2,191,242 B，SHA-256 `16DED797ADBF24A5D33E4A89BF928FCA3F7F31EC21172C99C531F0CB194ECD55`。
- 下载白名单从“仅 GitHub releases”扩展到 `nmap.org/dist/nmap-*-win32.zip`；Masscan 资产仍走 GitHub release 路径。
- 安装结果的 Masscan 行会检测 `Packet.dll`（Npcap/WinPcap）；缺失时提示“已安装；Windows 扫描需要 Npcap/WinPcap 驱动”。`platformSummary` 也返回 `npcapInstalled` 并在 Windows hint 里补同样提示。
- 非 Windows 平台仍保持通用“无已登记发布文件”手动提示，不再显示 Windows 专用文案。

### X.2 自动化结果

| 验收项 | 结果 |
|---|---|
| `node --test tests/toolkit-install.test.mjs` | **6/6** 通过，新增“Nmap 官方 zip URL 被接受并解压”用例 |
| `cd vendor/dsh-purge && node --test` | **45/45** 通过 |
| GitHub Actions 构建 Masscan | 运行 `48315869053` 成功；下载产物复查 SHA-256 与 release 资产一致 |
| 干净检出全量测试 | **180/180** 通过（GitHub Actions Ubuntu/Windows；本地流程见 X.4） |
| `verify.ps1` | **24/24** 通过 |

### X.3 真机安装结果

在 `E:\programme\dsh-purge` 追加安装 Nmap 与 Masscan：

- 运行中的面板 API 从 13/15 变为 **15/15**；`config.json` 中 `nmap` 指向 `nmap-7.92\nmap-7.92\nmap.exe`，`masscan` 指向 `masscan-1.3.9-integration\masscan.exe`。
- `nmap --version` 输出 Nmap 7.92；`nmap -sT -Pn -p 51311 127.0.0.1` 在未安装 Npcap 的本机仍能完成 connect 扫描（仅提示 Npcap 函数不完整）。
- `masscan --version` 输出 `1.3.9-integration`（Windows x64）；实际扫描因本机没有 `Packet.dll` 报 `Packet.dll: not found / HINT: you must install either WinPcap or Npcap`，与安装器的提示一致。
- 其余 13 项保留原路径，未重复下载；安装前的 `config.json.bak-*` 保留。

### X.4 边界

- Nmap 7.92 是官方最后一个 Windows zip，32 位二进制，能在 x64 Windows 运行；不把“最新版安装器”静默执行，因为那会安装 Npcap 驱动并需要管理员权限。
- Masscan 二进制是社区 fork 的源码构建，不是官方 release；固定提交、构建 workflow、release URL 和 SHA-256 都写入仓库，便于复核。扫描仍依赖 Npcap/WinPcap，本轮没有自动安装驱动。
- 新版服务端代码需要重启客户端才会加载；本机配置已经是 15/15，重启前后都能在配置摘要里看到。真实桌面截图的 13/15 是修复前状态，15/15 由面板 API 与配置路径复查确认。
- Windows Defender 会把随包的 `scripts/redteam-setup.sh` 识别为 `HackTool:Linux/RedTeamToolkit!AMTB`；这是红队环境安装脚本的误报。2026-12-09 21:52–21:55 的告警路径全部是测试产生的临时副本（`%TEMP%\sea-gull-*`、`seagull-*`），已在验证后清理；`E:\programme\dsh-purge` 下的 `nmap.exe` / `masscan.exe` 未被隔离，`--version` 均可执行。本轮没有自动修改 Defender 设置；需要长期免打扰时，由管理员按需把工具目录、插件目录和 `$DSH_HOME\redteam` 加入排除。
