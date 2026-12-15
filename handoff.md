# DSH Skydive 交接

更新于 2026-12-16。交接前的代码基线是本地 `main` 的 `288781d`，工作区干净，未配置 Git 远端。本文之后的提交以 `git log` 为准。

## 接手先看

用户希望在 DeepSeek Harness（DSH）中实现低延迟、流式的电脑操作，尤其想避免模型把一次修改拆成「读界面、改字段、保存、再读界面」四次调用。用户关心真实在线模型下的首动作、总耗时和任务准确率，也想用语音连续下指令、打断执行。

**建议先验证普通自然语言下的自动选路。** 目前最快的一批真实应用测试明确提示模型使用 `apply`。普通调用组反而更慢。还没有证据表明用户只说业务目标就能稳定获得相同收益。语音入口也会走这条执行路径。

- 用户要求按功能分层提交，遵循 Conventional Commits。代码、注释和发布文案使用中性表述，不写参考项目的仓库名或来源叙述。保留适用的许可与署名要求。
- [README.md](README.md) 讲安装、指令和权限。[SKILL.md](SKILL.md) 是提供给 DSH 模型的操作说明。[BENCHMARK.md](BENCHMARK.md) 有测试口径、失败样本及完整表格。
- [dsh-skydive@0.2.0](https://www.npmjs.com/package/dsh-skydive/v/0.2.0) 已公开发布。发布时回查了 npm 的 `latest` 和 SHA-512，并按包名在独立 DSH Web 配置下载安装、验证入口。用户日常配置未修改。此次发布已完成，无需重发。
- 本机 `dist/dsh-skydive-0.2.0.tgz` 已被 Git 忽略，其他机器可用 `npm pack dsh-skydive@0.2.0 --registry=https://registry.npmjs.org/` 取回。旧包 `dsh-cua-flow` 注册同名工具，同一配置避免并装。后续发版需更新版本及 README，并核对发布范围和授权。

## 已实测的结果

macOS arm64，DSH 0.3.0-rc.2，Node 22.22.3。两边均使用 DSH 官方 `deepseek-flash`，推理关闭，默认程序通道。以下每个箭头从内置 `cua_run_code` 指向插件 `cua_flow`，耗时为毫秒，展示各组中位数。

| 真实应用历史批次 | 首动作 | 整轮耗时 | 外层工具调用 | 严格通过 |
| --- | ---: | ---: | ---: | ---: |
| [明确提示 apply](bench/apps/workflow-result.json)，6 对 | 1777.5 → 1466.5 | 4589 → 2631.5 | 4.5 → 1.5 | 6/6 → 6/6 |
| [增加 apply 之前的常规调用](bench/apps/standard-result.json)，12 对 | 2031.5 → 1909.5 | 4286 → 4728.5 | 5 → 4 | 12/12 → 12/12 |

- 结构化组首动作快 17.5%，整轮快 42.7%。插件 3/6 次仅用一次外层调用，包括两次 Chrome 书签和一次设置。Writer 需要读出预算再计算，用了 2 和 3 次。Chrome 设置的首动作中位数反而从 1720.5 升到 2081.5 ms。常规组整轮慢 10.3%。两批代码和提示不同，均早于最后的语音改动。不能据此声称默认普遍提速或成功率更高。
- 两批记录的内部规划请求计数 `plans` 都是 0。它们测到了合并操作的收益，尚未覆盖真实应用中动态流式规划的表现。外层工具调用数、模型请求数、原生读写次数分别看 `tools`、`models`、`reads` 和 `inputs`。
- [早期合成窗口候选版](bench/online/candidate-result.json) 内置 23/24，插件 22/24。相似条目导致混写字段名和重复提交。后续加了语法检查、重放保护和回归测试，仍应在新版本重跑。保留历史失败记录。
- [单步合并测试](bench/combined-result.json) 在 `8a5af13` 上测得默认新读比内置慢 3.9 ms，显式复用慢 5.7 ms。[此前](bench/macos-result.json) 分别慢 24.3 和 23.7 ms。此处从工具调用计时，不含在线推理，仍有剩余开销。

**验收方式** 真实应用全部使用临时进程和合成数据。Writer 解包 ODT 比较五行内容、顺序与预算，未验证富文本样式。Chrome 书签独立检查配置文件中的唯一名称和网址。外观设置用独立观察会话核对三个开关及保留项。严格通过还要求没有额外提交或多余切换、只使用指定工具且正常结束。模型答复 DONE 和工具返回 `dispatched` 都不能单独证明成功。

**计时范围** 从提交用户消息到第一次原生输入请求、Agent 整轮结束。应用初始化、独立打分和人工审批等待不计时。保留失败与重试。未发生输入的任务没有首动作样本，仍进入总耗时及成功率。计时见 [measure.js](bench/online/measure.js)，打分见 [report.js](bench/online/report.js)。

## 代码入口与边界

| 入口 | 读代码时关注 |
| --- | --- |
| [plugin.js](src/plugin.js)、[dsh.js](src/dsh.js) | 包名 `dsh-skydive`，配置 ID 和技能名 `cua-flow`，工具名 `cua_flow`。参数、模型提示、每 Agent 互斥与取消、DSH 审批、模型流和传输选择 |
| [workflow.js](src/workflow.js)、[commands.js](src/commands.js) | `apply` 把菜单、路径、字段、开关和保存编译成一份 `act` 计划。文档用单独的 `replacements`。`task` 仅对明确短句和窄范围中文表单句式做本地解析 |
| [run.js](src/run.js)、[stream.js](src/stream.js) | 在窗口内执行、逐行消费模型流、按回执提前停止、重新观察和控制预算。多轮动态任务需 `until`，默认一轮，最多六轮 |
| [surface.js](src/surface.js)、[controls.js](src/controls.js)、[paragraphs.js](src/paragraphs.js) | AX 辅助功能树、唯一控件定位、跨快照重新绑定、值回读和短纯文本文档整行替换。编号会变化。保存前校验内容，保存后仍需独立验收 |
| [single.js](src/single.js)、[snapshot.js](src/snapshot.js)、[connection.js](src/connection.js) | 已有应用句柄和明确窗口时，单步后台 `find` 或 `invoke` 可合并为一次程序调用。`reuseMs` 需显式传入同一帧和窗口，上限 500 ms，默认关闭 |
| [ptc.js](src/ptc.js) | 程序环境桥接和 `flow.frames`。按需采样变化帧，有时间和帧数上限。默认保留宿主工具，[直连覆盖](profiles/direct-macos.yml) 会改变原生预设可用工具 |
| [语音会话](src/voice/session.js)、[原生面板](src/voice/Panel.swift)、[本地转写](src/voice/Transcriber.swift) | 标准预设中由 [语音覆盖配置](profiles/voice-macos.yml) 启用。面板确认的文字走 `task`。首次调用由 [build.js](src/voice/build.js) 编译和本地签名 |

默认 `preview`，真实输入由 DSH 授权。保持窗口范围、风险审批、锁屏检查、取消和重复提交保护。不要为降低延迟跳过写后核对或盲目重试。使用独立回执，避免把字段回显或原本就存在的文字算作成功。当前防重只覆盖部分同轮、同帧按钮操作，不能保证任意动作只发生一次。

## 语音到哪一步了

macOS 26 和相应命令行开发工具，默认关闭。选择明确窗口后点击录音，显示可修改的草稿，确认后执行。单段最多 25 秒，单次面板最多 6 条独立指令、120 秒。可选播报状态。执行中需主动开启停止词监听，也可按 Esc 或用 DSH 停止。没有跨指令对话记忆、常驻录屏、全局快捷键或独立 MCP 服务。未在 Windows 验证。

本机旧语音接口报告可离线识别，实际因 Siri 和听写关闭而失败。现用已安装的 `SpeechTranscriber` 或 `DictationTranscriber`。启动、通信、取消和 [合成语音转写](bench/voice/result.jsonl) 分别测过。两句中文首段约 1.1 秒，「松树」有一次被识别成「松鼠」。保留人工核对。真人麦克风、噪声、播报回声、发出停止指令到停止派发的延迟，以及语音到真实应用的完整链路仍待验证。

## 复现

在仓库根目录运行。无额外 npm 运行依赖。交接时 `npm test` 有 63 项通过。先跑不消耗在线额度的检查。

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

以下会使用本机 DSH 在线模型额度。脚本建立临时 `DSH_HOME`，由 DSH 读取已有凭证。无需复制或打印密钥。需要中文 Chrome 和 LibreOffice，测试中保持桌面解锁，避免操作测试窗口和剪贴板。测试授权规则仅用于隔离任务。原始日志留在已忽略的 `.local/`，提交前仅保留审核过的脱敏记录。

```sh
mkdir -p .local
FLOW_TRIALS=2 FLOW_WORKFLOW=0 npm run bench:apps > .local/standard.log
FLOW_TRIALS=2 FLOW_WORKFLOW=1 npm run bench:apps > .local/workflow.log
FLOW_SUITE=release FLOW_TRIALS=4 npm run bench:online > .local/online.log
for group in standard workflow online; do
  node bench/online/report.js < ".local/$group.log" > ".local/$group.json"
done
```

冒烟验证可先设 `FLOW_TRIALS=1`。应用每轮 3 对，合成窗口 release 每轮 6 对。上面的常规组用于同版对照，历史常规组跑过 4 轮。遇到 `SESSION_LOCKED` 等待用户解锁。应用脚本的 `FLOW_START_PAIR` 从指定轮次重新跑，合并日志只保留一条 ROUTE 和每个任务每组每轮一条 TRIAL，缺失样本不要当作完整报告。

## 下一步建议，按优先顺序

1. **补齐普通请求基线。** [tasks.js](bench/apps/tasks.js) 的两种分支都有工具使用提示，`FLOW_WORKFLOW=0` 仍提示 `act`。新增只给业务目标和相同权限边界的配对组，保留原组。在同一候选版本上记录实际 `op`、调用数、规划次数、首动作、总耗时 P50/P90、误报和独立验收。当前 `tools` 只记录工具名，`plans` 依赖提示词前缀，修改提示时一起检查计数。
2. **再改善默认选路。** 让标签和值明确的变更优先合并，依赖读取的任务在同一窗口内观察后继续。用相似按钮、字段回显、控件编号变化、错误保存和中断做回归。以严格成功率和误操作为前提，分别比较每类任务，保留慢例和失败样本。
3. **补语音端到端测试。** 用合成输入先串起面板、DSH、临时应用和独立验收。真人输入由用户主动开启麦克风。分别测首段转写、确认至首动作、停止至最后一次派发，验证同音词更正和任务中断后不会继续提交。
