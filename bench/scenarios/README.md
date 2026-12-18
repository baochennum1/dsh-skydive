# 多标签、清单、电子表格与演示文稿

[返回基准测试](../README.md) · [浏览器逐次记录](browser-result.json) · [办公逐次记录](office-result.json)

## 2026 年 12 月 16 日的基线

2026 年 12 月 16 日在同一台 Mac 上测试 npm 版 `dsh-skydive@0.3.0`。4 类任务各用两份数据，每份分别交给 DSH 内置 CUA 和 DSH-SkyDive。两边都严格通过了 **3/8**。两边共同通过的只有两份清单，无法据此推断所有电脑操作的加速比例。

下表的时间是各任务两次运行的中位数，单位为秒。失败也计入时间，快速误报也可能让数字变小。初始条件是打开临时窗口后直接开始，未额外激活应用。

| 任务 | 内置通过 | 插件通过 | 内置首次提交 | 插件首次提交 | 内置整轮 | 插件整轮 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Chrome 同名标签整理 | 0/2 | 1/2 | 3.46 | 2.55 | 8.96 | 21.80 |
| TodoMVC 清单 | 2/2 | 2/2 | 4.26 | 1.98 | 16.10 | 6.07 |
| Calc 订单公式 | 0/2 | 0/2 | 3.88 | 4.50 | 35.86 | 39.52 |
| Impress 删页和重排 | 1/2 | 0/2 | 6.54 | 3.26 | 37.39 | 37.83 |
| 全部 8 对 | 3/8 | 3/8 | 4.35 | 2.55 | 22.86 | 30.35 |

- **清单操作有明确的批处理收益。** 两份任务的外层工具调用从 17、20 次降到 4、5 次。每次双方都执行了 10 个原生输入。两组整轮中位数相差 10.03 秒，按未取整数据计算缩短 62.3%。
- **同名页容易误关。** 内置两次都回答 DONE。第一份漏关一页，第二份没有保住所有应留页。插件第一份用了 32 次工具调用才成功，第二份虽已关闭三个归档页且选中了目标页，却丢失了应留页，也回答了 DONE。因此两组分别有 2 次和 1 次误报。
- **办公任务暴露了完成度差异。** 第一份订单的内置结果实际写对了四个公式，继续检查时用完调用额度。插件两份订单都没写对。第二份演示文稿只有内置完成。只看最终状态，内置正确 4/8，插件正确 3/8。
- **开始得早不保证按时交付。** 首次原生输入提交提前 1.81 秒，派发回执中位数由 4.41 秒降到 2.65 秒。所有尝试的整轮中位数却多了 7.49 秒。任务种类、失败和超限都会影响这个数字。

## 窗口焦点的影响

固定输入诊断发现，未聚焦时方向键已有派发回执，名称框仍停在 A1。先激活临时 Calc 窗口再执行相同操作，选区可以移动，四个公式通过落盘验收。固定输入只用于排查问题。

随后使用相同的 npm 包和两份办公数据，给两组都加上启动时的应用激活，Calc 额外确认工作表已获得焦点。实际模型仍只用后台输入。[8 次激活后对照](office-focused-result.json)单独统计。

| 任务 | 内置通过 | 插件通过 | 观察 |
| --- | ---: | ---: | --- |
| Calc | 1/2 | 2/2 | 第一份双方都正确，内置 24.78 秒，插件 27.78 秒。插件早 0.86 秒开始输入，却晚 3.00 秒结束。第二份内置超限 |
| Impress | 2/2 | 0/2 | 内置两次均完成，插件两次均用完调用额度 |

首批未额外激活，也未持续记录每个窗口的焦点，不能把首批所有失败都归因于这一项。两次独立采样也包含模型波动。复测会把测试应用带到前台，计时从准备完成后开始。

## 本地候选版复测

为了定位失败，先在 [8ae7406](https://github.com/howtomakeaname/dsh-cua-turbo/commit/8ae7406) 加入名称框地址核对。在没有预先激活的条件下，[两次订单复测](https://github.com/howtomakeaname/dsh-cua-turbo/blob/9f0b0644818210fe4ca40c258ec4ff5b546690a3/bench/scenarios/calc-selection-result.json)都未通过。回放时即使选区没有移动，名称框仍显示 A1。随后加入表格和目标单元格的焦点检查。插件不会自动切换应用。

[c1ac3d1](https://github.com/howtomakeaname/dsh-cua-turbo/commit/c1ac3d1) 另加了同名标签提示和原生菜单展开。候选包 SHA-256 为 `bafdd79baf4b2e83da876c03db70a4659d4d5aca0e25ebfb33ebffc62da2d78f`。这是本地构建，未发布。复用已看过的两份数据，只跑插件，不能视为新一轮随机对照。下表列出两次运行的完整耗时，包含失败。

| 场景 | 通过 | 第一份 | 第二份 |
| --- | ---: | ---: | ---: |
| [Chrome 同名标签](https://github.com/howtomakeaname/dsh-cua-turbo/blob/9f0b0644818210fe4ca40c258ec4ff5b546690a3/bench/scenarios/candidate-browser-result.json) | 2/2 | 12.79 秒 | 11.41 秒 |
| [TodoMVC 清单](https://github.com/howtomakeaname/dsh-cua-turbo/blob/9f0b0644818210fe4ca40c258ec4ff5b546690a3/bench/scenarios/candidate-browser-result.json) | 2/2 | 6.98 秒 | 8.61 秒 |
| [Calc，先激活](https://github.com/howtomakeaname/dsh-cua-turbo/blob/9f0b0644818210fe4ca40c258ec4ff5b546690a3/bench/scenarios/candidate-office-result.json) | 2/2 | 24.14 秒 | 26.32 秒 |
| [Impress，先激活](https://github.com/howtomakeaname/dsh-cua-turbo/blob/9f0b0644818210fe4ca40c258ec4ff5b546690a3/bench/scenarios/candidate-office-result.json) | 1/2 | 18.47 秒 | 120.01 秒，超时 |

本地候选版共通过 7/8，没有误报 DONE。浏览器与首批一样直接启动，办公使用预先激活组的设置。两份清单耗时中位数为 7.79 秒，较发布版的 6.07 秒增加 1.72 秒。由于样本小且分批运行，暂时不能判断变化是否稳定。这里不能用 7/8 与首批的 3/8 相减来估算准确率提升。

第一份演示文稿中，模型查询原生菜单后第一次未带展开参数，旧帧被拒绝。再次观察后成功调用菜单命令，文件验收通过。第二份出现多次工具错误，最后一次快捷键请求受限，此后直到超时都没有新的外层操作。原文件仍有 5 页，不能确定最后一段等待的具体原因。

## 如何验收

| 场景 | 模型要做的事 | 独立验收 |
| --- | --- | --- |
| Chrome | 对照六张同名发布说明的正文状态，关闭三个归档页，保留原页并选定指定项目 | 临时本地页面。核对最终 Chrome 目标 ID、URL、加载时间原点和可见页，检查是否存在多余页面。关闭数和选中页共 4 项，误关保留页会单独判失败 |
| [TodoMVC React](https://todomvc.com/examples/react/dist/) | 按序录入四个近似名称，勾选指定两项，回到 All | 真实公开示例站。核对 DOM 中每行文本、位置、勾选状态、余数、筛选器和残留输入 |
| LibreOffice Calc | 三行订单逐行写乘法公式，再用公式汇总，保存原工作簿 | 解开 ODS 的 content.xml。核对引用、缓存数值、源数据、额外非空格和工作表名称。支持同一行的乘法或 PRODUCT 以及加法或 SUM，未覆盖所有等价公式 |
| LibreOffice Impress | 删除内页并移动另一页，保存四页有序演示文稿 | 解开 ODP 的 content.xml，逐页检查页数、顺序、标题和正文编号。没有做版面像素对比 |

网页验收由独立的只读 DevTools 连接完成。模型无法接触验收连接或文件接口。验收读取的是最终状态，不能发现所有中间误操作或短暂打开又关闭的页面。办公文件只验收原路径上的保存结果。会话结束后额外等待 500 毫秒再验收，不计入模型耗时。

## 测试条件

- macOS 26.4.1，DSH 0.3.0-rc.2，Chrome 147.0.7727.56，LibreOffice 26.8.0.3。由已安装的 DSH headless 运行在线模型 `deepseek-official / deepseek-flash`，关闭推理，使用真实应用窗口。没有测 Desktop 聊天界面的渲染或人工授权等待。
- 每次新建隔离配置和会话。对照两边使用同一目标、数据、静态指针和限制。内置使用 `cua_run_code`，插件使用 `cua_flow`，模型自行选择步骤。每一对交替先后顺序。自动授权仅限临时进程的测试操作。
- 只允许后台输入，禁用系统输入和截图，限制快捷键与可写内容。两边都有工具请求被拒绝的样本。该条件会限制依赖图像、拖放或特定快捷键的任务表现。
- 每轮上限为 120 秒、36 次外层工具调用、60 次模型请求。触发停止的第 37 次工具请求也会记入日志。严格通过要求受测工具合规、有原生输入、最终状态正确、无锁屏中断且正常结束。模型声称 DONE 而目标状态不正确，单独计为误报。状态正确但超限不算严格通过。
- 从提交用户消息开始计时。`firstMs` 是首次向 CUA 提交输入的时间，`firstReceiptMs` 是首次收到已派发回执的时间，均无法证明画面已经变化。`totalMs` 到 DSH 本轮结束，含模型和工具，不含安装、启动、初始激活或事后验收。
- 逐次记录中的 `evidence` 来自验收器。`completed` 只表示通过的子项数，必须同时看 `preserved` 等条件。通用报告的 `attempts` 在这里表示是否提交过输入，`mistakes` 未逐步采集。子集很小，未做显著性推断。

## 复现

下方示例测试当前正式包。若要逐项对照上面的历史样本，请使用[当时的脚本和版本说明](https://github.com/howtomakeaname/dsh-cua-turbo/blob/9f0b0644818210fe4ca40c258ec4ff5b546690a3/bench/scenarios/README.md#复现)。不要合并两轮成绩。

需要本机有 DSH、可用的官方在线模型、macOS 辅助功能权限、Chrome、LibreOffice、Python 3 和 Node.js 22 以上版本。保持解锁并留出连续测试时间。期间会创建临时窗口，可能使用剪贴板，也会消耗模型额度。请勿操作测试窗口。调试日志可能包含窗口文字和本机路径，请仅保存在本地。

```sh
mkdir -p .local
npm pack dsh-cua-turbo@0.3.0 --registry=https://registry.npmjs.org --pack-destination .local
export FLOW_PACKAGE="$PWD/.local/dsh-cua-turbo-0.3.0.tgz"
FLOW_ONLY=tabs,todos FLOW_TRIALS=2 npm run bench:scenarios > .local/browser.log 2>&1
node bench/online/report.js < .local/browser.log > .local/browser.json
FLOW_ONLY=calc,slides FLOW_TRIALS=2 npm run bench:scenarios > .local/office-scenarios.log 2>&1
node bench/online/report.js < .local/office-scenarios.log > .local/office-scenarios.json
FLOW_ACTIVATE=1 FLOW_ONLY=calc,slides FLOW_TRIALS=2 npm run bench:scenarios > .local/focused.log 2>&1
node bench/online/report.js < .local/focused.log > .local/focused.json
```

取消 `FLOW_PACKAGE` 即使用当前源码。默认跑四类，每类两轮，可用 `FLOW_ONLY` 筛选。只测插件时指定 `FLOW_GROUPS=flow`，结果应单独保留。脚本要求完整的任务、轮次和工具组合，缺失样本时报告生成会报错。
