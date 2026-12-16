# DSH Skydive 交接

更新于 2026-12-16。仓库 [howtomakeaname/dsh-skydive](https://github.com/howtomakeaname/dsh-skydive) 的默认分支为 `main`。最近的功能和测试提交见 `git log`。

## 接手先看

目前重点是同一个 DSH 在线模型在真实复杂任务中的准确度、首动作、总耗时和肉眼可见的操作反馈。完整表格和判定方法见 [BENCHMARK.md](BENCHMARK.md)。报告中的不同版本请分开看。

- [开启静态指针后的自然请求](bench/office/natural-static-result.json) 使用 `14239f1` 插件，两轮共 12 次。插件严格通过 6/6，内置 3/6，独立落盘正确为 6/6 和 4/6。全部任务总耗时中位数降低 33.4%，双方都通过的 3 对仅降低 2.5%，其中 2 对插件更慢。对账已正确 12/12 项，菜单操作仍按步骤调用，未主动使用 `items`。
- [额外说明批量用法](bench/office/guided-static-result.json) 只跑了一轮，双方均严格通过 3/3，插件总耗时中位数降低 61.3%。分别成功批量更新、读取各 3 条书签。迁移最后答复未符合 DONE 格式，过程中额外发起一次无效的批量复核。指针准备事件与系统覆盖层已经确认，未截屏核对指针像素。报告中的 `pairedCorrect` 和 `pairedSuccess` 分别比较双方都落盘正确和双方都严格通过的任务。
- [直接执行的集成检查](bench/office/direct-checks.jsonl) 用 `npm run check:office` 复现，不发起模型请求。整篇替换、批量迁移、批量读取后写文档均已在真实应用落盘通过。首次审计发现多个窗口，检查脚本现在仅在无输入且标题唯一时选择目标。
- [复杂任务首轮](bench/office/baseline-result.json) 在 `08b79f8` 的插件上跑了 12 个真实会话。Writer 对账、Writer 到 Chrome 的选项迁移、Chrome 到 Writer 的审计，每个任务两套数据。严格通过内置 2/6、插件 4/6，独立落盘正确 3/6、4/6。只有书签迁移两对都成功，插件总耗时中位数低 36.1%，首动作慢约 90 毫秒。对账两边均失败，插件两次都错误报完成。
- [自然请求复测](bench/apps/natural-router-result.json) 是更简单的单应用任务，`08b79f8` 内置 3/6、插件 6/6。修复前 [574b823](bench/apps/natural-handoff-result.json) 两边均为 2/6。每组只有 6 次，结果仍会波动。
- `observe.table` 做精确筛选、计算和去重，`apply.items` 支持批量打开菜单、查阅后取消或更新并逐项核对。见 [README.md](README.md) 和 [批量测试](test/dialogs.test.js)。静态计划提交只接受精确按钮标题，规划器刷新时补读最后一次导航。整篇文档兼容修复 `e4890c2` 晚于上述在线配对。
- 之前独立测试只启用后台电脑操作，未加载 DSH 原生指针。现在 `bench:office` 默认加载静态虚拟指针，不移动用户鼠标。用 `FLOW_POINTER=animated` 显示轨迹，`FLOW_POINTER=off` 复现无动画基线。标准预设 `status.pointerOverlay` 可检查注册。在已有组件的 Desktop 不要重复加载。按键和粘贴没有指针轨迹，轮次结束会清除指针。
- [单独的指针试次](bench/office/pointer-interrupted.json) 已确认动画服务注册、进程启动和两组 15 / 14 次指针事件。插件第三项保存前系统锁屏，第三项未写入。此记录没有进入上述 12 次。新脚本在遇到锁屏时标记 `interruption`。尚未核实肉眼可见效果或动画额外延迟。
- 之前的 2048 长局仍是反例。10000 分目标内置约 741 秒达到，插件 900 秒最高 6608。详见下方历史记录。

- 按功能分层提交，遵循 Conventional Commits。保留适用的许可与署名要求。
- [README.md](README.md) 讲安装、指令和权限。[SKILL.md](SKILL.md) 是提供给 DSH 模型的操作说明。[BENCHMARK.md](BENCHMARK.md) 有测试口径、失败样本及完整表格。
- [dsh-skydive@0.2.0](https://www.npmjs.com/package/dsh-skydive/v/0.2.0) 已公开发布。发布时回查了 npm 的 `latest` 和 SHA-512，并按包名在独立 DSH Web 配置下载安装、验证入口。用户日常配置未修改。此次发布已完成，无需重发。本轮没有修改版本号；下一版再更新版本、README 和发布范围。
- 本机 `dist/` 的旧包被 Git 忽略。旧包 `dsh-cua-flow` 注册同名工具，同一配置避免并装。
- 交接时 `npm test` 有 135 项通过。新增测试覆盖字段回显误判、相似按钮、编号变化、错误保存、中断、长程守卫、方向键别名、聚焦报告和结果重算。

## 先前版本的实测结果

### 普通自然语言请求（真实应用）

新增 `FLOW_NATURAL=1` 配对组，两边只收到业务目标、临时进程选择器和相同的后台权限边界，不再附工具用法提示，也不给 `apply`、`act`、`observe`、`rounds`、`until` 参数。每类任务 2 次，交换先后，计时和严格判定同前。基线插件代码是 `0ff24ed`，结果存 [natural-result.json](bench/apps/natural-result.json)。

| 任务 | 内置首动作 P50 | 插件首动作 P50 | 内置总耗时 P50 | 插件总耗时 P50 | 内置严格通过 | 插件严格通过 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Writer 报告 | 5572 | 4681 | 9761 | 10361 | 0/2 | 0/2 |
| Chrome 外观 | 3328.5 | 2530.5 | 6234.5 | 7960 | 2/2 | 2/2 |
| Chrome 书签 | 3209.5 | — | 7284.5 | 2244 | 1/2 | 0/2 |
| 全样本 | 3689.5 | 2551.5 | 7284.5 | 7960 | 3/6 | 2/6 |

- 插件组书签两次都没有产生输入，首动作样本只有 4 个；全样本 P90 总耗时插件 11193 ms、内置 10299 ms。外层工具调用中位数 7.5 对 10 次，模型请求 10.5 对 11.5 次。插件实际 op 共 `windows` 5、`observe` 14、`act` 20、`task` 3；规划请求中位数 0、P90 为 2。误报均为 0，插件组 1 次多余操作。
- 首版候选在 `d98e84f` 上重跑 2 次（[natural-candidate-result.json](bench/apps/natural-candidate-result.json)）：内置 4/6、插件 1/6；插件首动作 1790.5 ms、总耗时 8676.5 ms，内置 3370.5、7543 ms；插件模型请求中位数 0.5、P90 5，外层调用中位数 11 次，规划请求没有稳定增加。
- 首版候选的失败样本推动了后续修复：规划器把多行文本写成多条原始 `paste` 行导致语法错误（已明确单行和 `paste-json` 示例）；大网页控件树截断使标签定位失败（已支持一次 4000 元素重读）；临时 AX 读取失败会打断已完成输入的任务（只读重试）；模型在 `observe` 后仍用数字编号逐步操作、任务完成后继续关窗复验直到预算耗尽（已加入工具结果引导，尚未证实足够）。修复后的一轮抽查仍有波动，**还没有最终代码的完整 2 轮自然请求结果**，需要重跑后再下结论。

### 长程浏览器任务（真实网站）

新增 `bench/long`：必应图片搜索「red fox」并打开图片详情；在 2048game.com 用方向键或页面控件把分数玩到至少 100。两边提示同样只给目标、选择器和权限边界；每次最多 180 秒、80 次外层调用、120 次模型请求。独立验收用只读 DevTools 连接核对页面 URL/详情态/已加载大图，以及 `localStorage.gameState.score`，不信任工具回执或模型自述。每类任务 2 次，结果见 [result.json](bench/long/result.json)。

| 任务 | 内置首动作 P50 | 插件首动作 P50 | 内置总耗时 P50 | 插件总耗时 P50 | 内置严格通过 | 插件严格通过 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 图片搜索 | 5201.5 | 2625 | 19945.5 | 17544.5 | 2/2 | 2/2 |
| 2048 | 3773 | 6964.5 | 88954 | 27804 | 2/2 | 2/2 |
| 全样本 | 4643 | 3174 | 36714.5 | 18203.5 | 4/4 | 4/4 |

插件组总耗时 P90 为 38982 ms，内置 124665 ms；外层工具调用中位数 9.5 对 22 次，模型请求 12 对 24 次。插件实际 op 为 `observe` 22、`act` 22、`task` 5、`watch` 4、`help` 1；规划请求中位数 1、P90 2。2048 两对插件总耗时 38.98 s 和 16.63 s，内置 53.24 s 和 124.67 s。误报和多余操作均为 0。样本只有 2 轮、单机、单一模型；图片只核对搜索与详情态，不核对图像语义；2048 用的是 DOM 棋盘（可由控件树读取）的站点，画布游戏和 `vision` 路径未验证。结果不能当作普遍提速证明。

### 2048 10000 分长局（内置组通过，插件组未达到）

用户要求把 2048 长局拉到 10000 分试测。新增可选的 `game2048long` 任务（`FLOW_ONLY=game2048long`，不在默认 `long` 套件中；默认套件仍是图片搜索和 100 分 2048）。目标为同一 2048game.com 页面单局至少 10000 分；goal 带简单策略提示（最大块保持在角落、以左/下为主、尽量不按上、一次观察约 12 步再观察）和只用方向键、不要滚动/拖拽/点击地址栏的边界。建议运行：`FLOW_ONLY=game2048long FLOW_GROUP=flow FLOW_TRIALS=1 FLOW_TIMEOUT=1800000 FLOW_TOOLS=1500 FLOW_MODELS=1500 npm run bench:long > long-10k.log`。

本轮先做了 5 次插件组探索（最长约 10.8 分钟；未纳入正式 `result.json`）：页面 `bestScore` 峰值约为 1924、4、420、3196、1536，均未达到 10000。随后用同一任务、同一预算（900 秒、1500 次工具/模型请求上限）跑了一轮双组配对，结果在 [bench/long/10k-result.json](bench/long/10k-result.json)：

| 组 | 通过 | 单局最高分 | 首动作 | 整轮耗时 | 工具/模型 | 读取 | 错误 | 结束 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 内置 `cua_run_code` | 1/1 | 10000 | 4050 ms | 741375 ms | 88 / 90 | 1848 | 9 | completed |
| 插件 `cua_flow` | 0/1 | 6608 | 6584 ms | 900004 ms | 358 / 360 | 2002 | 11 | aborted（到时） |

内置组自行写了一个程序：解析控件树棋盘、深度有限的搜索并在循环里发送方向键；中途 Game Over 重开后继续，最终单局达到 10000 分。插件组主要用 `observe`/`act` 的截图与方向键计划（189 次 `act`、169 次 `observe`），约 390 秒达到 6608 分后 Game Over，重开并在 900 秒到时仍未达标。6608 是目前插件组最好成绩；两边 `plans=0`。样本只有 1 轮，不能推广为内置组普遍更强；但这类需要持续策略计算的长局更适合程序化 `cua_run_code`。过程中还修了两个验收问题：`gameState` 在游戏结束时会清除，DOM 兜底里 `分数+增量` 曾把 2328 误读成 23288，现已只取第一个整数；判定取 `score` 与 `bestScore` 的较大值，避免已达标后重开漏判。

### 本轮修复的准确性问题

上一轮残留的字段回显误判已修复。原来只在静态计划恰好以 `find`/`invoke` 结尾时才把 `until` 视为提交回执；加了尾随 `done`/`wait`/`refresh`、使用 `task` 规划器，或 `replace-lines` + `cmd+s` 时，只看字段回显就能误报 `matched`。现在 `submits()` 识别人工计划或规划器任务中的编辑+提交，提交后的 `until` 必须出现在可编辑控件之外的独立文字；单独输入而不提交仍可用输入值确认。相关回归测试见 `test/controls.test.js`，修复前有 4 项专门失败。

### 历史结果与限制

[结构化 apply 组](bench/apps/workflow-result.json)、[常规 act/task 组](bench/apps/standard-result.json)、[合成窗口候选版](bench/online/candidate-result.json)、[单步合并开销](bench/combined-result.json)和[语音转写](bench/voice/result.jsonl)仍是上一轮基线，本轮改动后**尚未重跑**这些批次。[BENCHMARK.md](BENCHMARK.md) 保留了它们的口径与限制：结构化组首动作中位数 1777.5 → 1466.5 ms、整轮 4589 → 2631.5 ms，6/6 对 6/6；常规组整轮反而慢 10.3%；合成窗口候选版内置 23/24、插件 22/24，仍应在新版本重跑。无证据表明自然语言默认路已经有同样收益。

**验收方式** 真实应用全部使用临时进程和合成数据，互不混用；严格通过要求内容正确、一次保存/无多余切换、只用指定工具、正常结束。Writer 解包 ODT 比较五行；Chrome 书签独立读取配置；外观用独立观察核对三个开关和保留项。长程任务额外使用独立 DevTools 连接验证，详见 BENCHMARK。模型回答 DONE 和工具返回 `dispatched` 都不能单独证明成功。

**计时范围** 从提交用户消息到第一次原生输入、到 Agent 整轮结束。应用初始化、独立打分和人工审批等待不计时。保留失败与重试，未发生输入的任务没有首动作样本，仍进入总耗时和成功率。默认长程任务 180 秒超时；`game2048long` 聚焦运行建议 1800 秒、1500 次工具/模型。应用自然组仍为 75 秒/10 次工具/16 次模型。

## 代码入口与边界

| 入口 | 读代码时关注 |
| --- | --- |
| [plugin.js](src/plugin.js)、[dsh.js](src/dsh.js) | 包名 `dsh-skydive`，配置 ID 和技能名 `cua-flow`，工具名 `cua_flow`。参数、路由提示、每 Agent 互斥与取消、DSH 审批、模型流和传输选择。规划器提示要求完整标签、单行命令、`paste-json` 多行和 `replace-lines`；`observe` 结果带转向 `task` 的引导 |
| [workflow.js](src/workflow.js)、[commands.js](src/commands.js) | `apply` 编译菜单、路径、字段、开关和保存；`replacements` 现在可带独立 `until`。`task` 规划器语法包含 `fill`、`check`、`uncheck`、`find`、`menu`、`replace-lines`、`paste-json`；多行文本必须是一行 JSON 字符串。`key` 接受 `ArrowLeft` 等方向键名和 `press`/`pressKey` 别名，并允许裸 `Left`/`Right`/`Up`/`Down` |
| [run.js](src/run.js)、[stream.js](src/stream.js) | 规划任务默认 3 轮、最多 12 轮，`until` 可选；`refresh` 后在最多 500 ms 内等帧变化并进入下一轮，无变化返回 `no-progress`。规划任务不会在实际观察前因已可见的 `until` 短路；`submits()` 保护提交回执；只读错误重试由 `retryRead` 负责；`task.query` 同时过滤规划器观察 |
| [surface.js](src/surface.js)、[controls.js](src/controls.js)、[paragraphs.js](src/paragraphs.js) | AX 树、唯一控件定位、跨快照重新绑定、值回读。默认 1200 元素/32 层，遇到 `truncated` 用 4000 元素/48 层重读一次。原生 AX 只读错误（`NATIVE_ERROR`、`Accessibility read...failed`、`AXFocusedWindow`）最多重试 3 次；写操作从不自动重试 |
| [single.js](src/single.js)、[snapshot.js](src/snapshot.js)、[connection.js](src/connection.js) | 已有句柄和明确窗口时，单步后台 `find`/`invoke` 可合并为一次程序调用；`reuseMs` 仍需显式传同一帧和窗口、上限 500 ms、默认关闭。`connection.connect` 的合并首读也会重试临时 AX 错误 |
| [ptc.js](src/ptc.js) | 程序环境桥接和 `flow.frames`。默认保留宿主工具；[直连覆盖](profiles/direct-macos.yml)会改变原生预设可用工具 |
| [语音会话](src/voice/session.js)、[原生面板](src/voice/Panel.swift)、[本地转写](src/voice/Transcriber.swift) | 标准预设中由[语音覆盖配置](profiles/voice-macos.yml)启用。面板确认的文字走 `task`。现在没有独立回执也会传 `rounds:4`，最多 4 轮；首次调用由 [build.js](src/voice/build.js) 编译和本地签名 |
| [bench/long](bench/long) | 长程真实网页基准：`cdp.js` 只读 DevTools，`desktop.js` 隔离 Chrome，`tasks.js` 任务与独立判定（默认套件 `images`、`game2048`；可选 `game2048long` 10000 分），`host.js` DSH 宿主、守卫、进度日志和 `FLOW_GROUP`，`run.sh` 启动。默认结果在 `bench/long/result.json`，10000 分配对在 `bench/long/10k-result.json`；`report.js` 按 ROUTE 的 `tasks`/`groups` 校验聚焦运行 |

默认 `preview`，真实输入由 DSH 授权。保持窗口范围、风险审批、锁屏检查、取消和重复提交保护。不要为降低延迟跳过写后核对或盲目重试。后台键盘输入仍要求目标窗口是应用的焦点窗口；`activate` 需要前台授权，长程基准在观察者进程中把临时 Chrome 带到前台，普通插件调用不自动激活。当前防重只覆盖部分同轮、同帧按钮操作，不能保证任意动作只发生一次。

## 长程基准怎么用、注意什么

- 命令：`FLOW_TRIALS=2 npm run bench:long > long.log; node bench/online/report.js < long.log > bench/long/result.json`；抽查用 `FLOW_ONLY=images` 或 `FLOW_ONLY=game2048`。`FLOW_TIMEOUT`、`FLOW_TOOLS`、`FLOW_MODELS` 可调；`FLOW_GROUP=flow|builtin` 可只跑一臂。
- 10000 分长局：`FLOW_ONLY=game2048long FLOW_TRIALS=1 FLOW_TIMEOUT=900000 FLOW_TOOLS=1500 FLOW_MODELS=1500 npm run bench:long > long-10k.log`（双组配对；加 `FLOW_GROUP=flow` 只跑插件组）。不传 `FLOW_ONLY` 时默认套件不会包含它。本轮配对：内置 10000 分、741 秒通过；插件最高 6608 分、900 秒到时未通过。
- 需要 Chrome、网络、已授权辅助功能、解锁的桌面。长时间运行前建议 `caffeinate -d -i -m -u`；本轮曾在测试中遇到系统锁屏导致 `SESSION_LOCKED` / `An unlocked desktop is required`，无效试次不能算完整报告。
- 独立核对：图片要求当前 URL 是 bing.com 图片搜索、`q` 精确等于任务查询、`view=detailV2`、`mediaurl` 存在且页面有实际加载的大图；2048 要求主机名为 2048game.com 且 `max(score, bestScore)` 达到目标（短局 100，长局 10000）。`gameState` 在 Game Over 时会被站点清除，DOM 兜底只取第一个整数，别把 `分数+增量` 拼成更大的数。验证通过只读 CDP，不向被测 Agent 暴露。
- 守卫允许目标 Chrome 的只读方法和输入，`cua_flow` 必须用给定进程选择器且非 `drive`；其他应用、文件、外部命令和 DevTools 均被拦截。长程组允许截图/vision；自然应用组仍禁止截图。
- 当前没有多标签页/多窗口、验证码/登录、下载或图像语义检查，也不是任意网站的代表样本。

## 语音到哪一步了

macOS 26 和相应命令行开发工具，默认关闭。选择明确窗口后点击录音，显示可修改的草稿，确认后执行。单段最多 25 秒，单次面板最多 6 条独立指令、120 秒。可选播报状态。执行中需主动开启停止词监听，也可按 Esc 或用 DSH 停止。没有跨指令对话记忆、常驻录屏、全局快捷键或独立 MCP 服务。未在 Windows 验证。

本机旧语音接口报告可离线识别，实际因 Siri 和听写关闭而失败。现用已安装的 `SpeechTranscriber` 或 `DictationTranscriber`。启动、通信、取消和[合成语音转写](bench/voice/result.jsonl)分别测过。两句中文首段约 1.1 秒，「松树」有一次被识别成「松鼠」。保留人工核对。本轮只把无回执确认也改成多轮任务；**语音到真实应用的端到端链路、真人麦克风、噪声、播报回声、停说到停止派发延迟仍未验证**。这是下一轮独立工作。

## 复现

在仓库根目录运行。无额外 npm 运行依赖。交接时 `npm test` 有 135 项通过。先跑不消耗在线额度的检查。

```sh
git status --short --branch
npm test
npm pack --dry-run --cache .local/npm-cache
```

下列为可选本机基准。电脑操作需要解锁桌面、DSH 辅助功能权限和 Apple 命令行工具。语音脚本只使用合成文件。需要测试指定压缩包时给电脑操作脚本设置 `FLOW_PACKAGE` 为绝对路径，否则使用当前仓库。

```sh
export DSH_CLI="${DSH_CLI:-/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh}"
FLOW_SAMPLES=16 npm run bench:macos
npm run bench:voice
```

除 `check:office` 外，以下命令会使用本机 DSH 在线模型额度。脚本建立临时 `DSH_HOME`，由 DSH 读取已有凭证。无需复制或打印密钥。需要中文 Chrome 和 LibreOffice，测试中保持桌面解锁（建议 `caffeinate -d -i -m -u`），避免操作测试窗口和剪贴板。原始日志留在已忽略的 `.local/`，提交前只保留审核过的脱敏记录。

```sh
mkdir -p .local
npm run check:office
FLOW_WORKFLOW=1 FLOW_TRIALS=1 npm run bench:office > .local/office-guided.log 2>&1
node bench/online/report.js < .local/office-guided.log > .local/office-guided.json
FLOW_TRIALS=2 npm run bench:office > .local/office.log 2>&1
node bench/online/report.js < .local/office.log > .local/office.json
FLOW_TRIALS=2 FLOW_WORKFLOW=0 npm run bench:apps > .local/standard.log
FLOW_TRIALS=2 FLOW_WORKFLOW=1 npm run bench:apps > .local/workflow.log
FLOW_TRIALS=2 FLOW_NATURAL=1 npm run bench:apps > .local/natural.log
FLOW_TRIALS=2 npm run bench:long > .local/long.log
for group in standard workflow natural; do
  node bench/online/report.js < ".local/$group.log" > ".local/$group.json"
done
node bench/online/report.js < .local/long.log > .local/long.json
FLOW_ONLY=game2048long FLOW_GROUP=flow FLOW_TRIALS=1 FLOW_TIMEOUT=1800000 FLOW_TOOLS=1500 FLOW_MODELS=1500 npm run bench:long > .local/long-10k.log
FLOW_SUITE=release FLOW_TRIALS=4 npm run bench:online > .local/online.log
node bench/online/report.js < .local/online.log > .local/online.json
```

冒烟验证可先设 `FLOW_TRIALS=1`；长程可加 `FLOW_ONLY=images`、`FLOW_ONLY=game2048` 或 `FLOW_ONLY=game2048long`，也可加 `FLOW_GROUP=flow`。应用每轮 3 对，合成窗口 release 每轮 6 对，长程默认每轮 4 对。应用脚本的 `FLOW_START_PAIR` 从指定轮次重新跑，合并日志只保留一条 ROUTE 和每个任务每组每轮一条 TRIAL；缺失样本不要当作完整报告。

## 下一步建议，按优先顺序

1. **让模型在自然请求里用上批量入口。** 两套迁移、两套审计都没有自动使用 `items`。在成功识别首个对话框后提示可复用的真实标签，继续核对最终状态与字段，减少重复读取。避免猜测未知操作或绕过授权。复测时把 `FLOW_WORKFLOW=1` 的结果单列。
2. **扩展任务和样本。** 使用更多数据变体，与同一个版本的 `FLOW_POINTER=off`、`static` 交叉测量。当前没有量出指针额外开销。对照报告注明插件版本和提示条件，同时保留超限、误报、保存次数及共同通过子集。下一轮为整篇替换兼容修复补在线数据。
3. **10000 分长局已有内置通过、插件未通过的配对结果。** 内置 `cua_run_code` 用程序化棋盘解析和搜索，在 741 秒达到 10000 分（88 工具/90 模型）；插件 `cua_flow` 用满 900 秒，最高 6608 分（358 工具/360 模型，约 390 秒达到峰值后 Game Over 重开）。要继续让插件通过，需要把策略计算放进可复用的程序化路径，或让规划器具备真正的局面评估；只加提示或增加时长暂时不够。建议补多轮配对、加入分阶段目标、验证 Game Over/重开后的 `bestScore` 累计，并补图片查询和网站、真实下载/打开结果、画布版 2048 的 `vision` 路径、多标签/多窗口及内容级图像验收。长程宿主可继续补中途锁屏后的显式暂停/重试记录，不要用工具回执替代 DevTools 验证。
4. **补语音端到端测试。** 用合成输入先串起面板、DSH、临时应用和独立验收。真人输入由用户主动开启麦克风。分别测首段转写、确认至首动作、停止至最后一次派发，验证同音词更正和任务中断后不会继续提交。当前无回执多轮已打通到 `task`，但面板 UI 自动化、音频文件进入面板和停止时间线仍未实现。
