# 性能与准确率

[返回首页](README.md) · [复现方法](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/README.md) · [跨应用逐次记录](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/office/natural-static-result.json)

**加速最明显的是首动作。** 在这组跨应用测试中，从提交请求到首次输入的中位数缩短了 1.77 秒（34.7%），外层工具调用次数中位数减少一半。Skydive 严格通过 6/6，DSH 内置工具通过 3/6。双方都通过的 3 对任务中，整轮耗时中位数缩短了 0.52 秒（2.5%）。

## 哪些等待可以省下来

- **流式执行**　`task` 收到一条完整指令后就能校验执行，让界面操作和后续指令生成同时进行。[固定回放](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/README.md#单步执行开销)中，默认流式路径的首动作中位数为 126.9 毫秒，等待整段生成的内置程序为 407.9 毫秒。这个实验使用预设的指令到达时间。
- **合并操作**　`apply` 能在一次工具调用内完成读写、提交和核对，省去中间几轮向模型请求下一步的等待。模型也可能选择逐步调用，实际节省的时间取决于任务和调用方式。

下方在线对照记录了模型、网络和应用响应的综合耗时。模型自行选择工具用法，无法单独算出流式执行或合并操作各贡献了多少加速。

## 自然语言请求

每个任务使用两套数据，交换执行顺序，共 12 个会话。两组都只收到业务目标、进程、指定工具和相同的操作边界。模型自行决定如何读取和修改界面。

| 任务 | 独立验收方法 | 内置严格通过 | Skydive 严格通过 |
| --- | --- | ---: | ---: |
| Writer 双文档对账 | 取最新版本，筛选、排序和汇总，在另一份 ODT 中核对 6 个字段 | 1/2 | 2/2 |
| Writer → Chrome 迁移 | 按清单修改 3 条书签的名称和网址，核对其余 4 条及全表顺序 | 1/2 | 2/2 |
| Chrome → Writer 审计 | 读取 3 个网址后取消，写回实际编号、逐行差异和差异总数 | 1/2 | 2/2 |

| 全部尝试 | DSH 内置 `cua_run_code` | Skydive `cua_flow` |
| --- | ---: | ---: |
| 首次输入中位数 | 5.11 s | 3.34 s |
| 整轮耗时中位数 | 24.15 s | 16.07 s |
| 外层工具请求中位数 | 34 | 17 |
| 正确结果行或书签 | 16/26 | 26/26 |
| 落盘正确 | 4/6 | 6/6 |
| 严格通过 | 3/6 | 6/6 |

**落盘正确**要求核对保存后的 ODT 段落或 Chrome 书签文件，并确认来源和无关内容完整。**严格通过**还要求只用指定工具、保存次数正确且会话在预算内正常结束。内置组有一次迁移写对了文件，但超出了工具调用预算。

| 纳入的任务 | 对数 | 内置耗时中位数 | Skydive 耗时中位数 | 降幅 |
| --- | ---: | ---: | ---: | ---: |
| 全部尝试，含超限和失败 | 6 | 24.15 s | 16.07 s | 33.4% |
| 双方落盘正确 | 4 | 21.98 s | 16.17 s | 26.4% |
| 双方严格通过 | 3 | 20.70 s | 20.18 s | 2.5% |

降幅用未四舍五入的两组中位数计算。全部尝试包含失败、重试和提前结束。比较同一工作的完成速度时，优先看双方严格通过的任务，同时参考各组成功率。

## 提供批量用法后

[补充实验](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/office/guided-static-result.json) 给两组相同的界面标签和各自工具的合并调用方法，使用第一套数据各跑一次。两组都通过 3/3，整轮中位数为内置 24.92 s、Skydive 9.64 s。自然请求组没有主动使用 `apply.items`，这组成功批量修改和读取了书签。两组使用不同提示，结果单独统计。

## 环境与计时

- 2026-12-16，macOS arm64，Node.js 22，DSH 0.3.0-rc.2，官方 `deepseek-flash`，关闭推理，使用静态虚拟指针。两组使用隔离的真实应用和合成数据。
- 使用 [14239f1](https://github.com/howtomakeaname/dsh-skydive/commit/14239f1) 打包的开发版。npm 0.2.0 和后续的整篇替换修复均未参与本组测试。
- 从提交请求计时至首次原生输入和完整回复。模型、工具及相关等待计入耗时。应用启动、环境初始化、人工审批及独立评分不计时。每次最多 36 次外层调用、60 次模型请求、120 秒。
- [完整方法与失败样本](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/office/README.md) 包含早期对账错误、锁屏中断、逐任务用时和实际操作次数。

## 更多实验

[单应用任务](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/apps/README.md) · [合成窗口](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/online/README.md) · [长程浏览器](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/long/README.md) · [单步调度](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/README.md#单步执行开销) · [语音转写](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/voice/README.md)

不同任务的结论有差异。例如，在 [2048 长局](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/long/10k-result.json) 中，内置工具约 741 秒达到 10000 分，Skydive 在 900 秒内最高得到 6608 分。单步调度、语音转写和不调用模型的[真实窗口检查](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/office/direct-checks.jsonl)也各自单独计量。
