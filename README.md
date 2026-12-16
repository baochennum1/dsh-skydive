# <img src="icon.svg" alt="" width="30" height="30"> DSH Skydive

**DeepSeek Harness 的电脑操作加速插件。** Skydive 为 DSH 提供 `cua_flow` 工具。模型可以边生成指令边操作窗口，也可以用一次调用完成填表、保存和结果核对。

[English](docs/README.en.md) · [安装](docs/installation.md) · [操作示例](docs/usage.md) · [工具参考](docs/reference.md) · [实测](BENCHMARK.md)

[![跨应用测试中，每组各 6 次。从提交请求到首次输入的中位数由 DSH 内置工具的 5.11 秒降至 Skydive 开发版的 3.34 秒，缩短 34.7%。](docs/assets/first-input.zh.svg)](BENCHMARK.md)

在 Writer 和 Chrome 的[跨应用对照](#性能与准确率)中，Skydive 开发版的首动作等待时间中位数缩短了 **1.77 秒**，每轮工具调用次数中位数从 **34 次降至 17 次**。双方都严格通过的 3 对任务中，整轮耗时中位数缩短了 0.52 秒。

## 快速开始

已在搭载 Apple 芯片的 Mac 上验证，测试环境为 DSH 0.3.0-rc.2 和 Node.js 22。Skydive 复用 DSH 的模型、电脑操作服务和审批机制，无需单独启动服务。

### 安装到 DSH Web

```sh
dsh plugin --profile web add \
  dsh-skydive@0.2.0
```

重启 Web，进入「插件」启用「自动电脑操作」，确认 macOS 已授予 DSH 辅助功能权限。新建会话，发送一次只读请求。

> 用 cua_flow 调用 status，告诉我桌面有没有锁定、当前使用哪个操作通道。不要打开应用或输入内容。

返回的 `caps.sessionLocked` 应为 `false`，`transport` 表示当前调用通道。找不到 `dsh` 或 `cua_flow` 时，请看[安装与排查](docs/installation.md)。

### 选择版本

| 版本 | 支持的功能 |
| --- | --- |
| [npm 0.2.0](https://www.npmjs.com/package/dsh-skydive) | 流式执行、表单与开关、单条书签、逐行文档替换、可选语音输入 |
| [源码版](docs/installation.md#选择版本) | 另支持批量处理对话框、表格筛选与计算、整篇纯文本替换、查询虚拟指针状态 |

**DSH Desktop** 独立管理插件。请按下方步骤打包，再从桌面应用的插件管理器安装本地压缩包。Web 中的安装不会同步到 Desktop。

<details>
<summary>从源码打包并安装</summary>

使用 Node.js 22 或更高版本。在同一配置中切换版本前，先移除旧版插件。

```sh
git clone https://github.com/howtomakeaname/dsh-skydive.git
cd dsh-skydive
npm test
archive="$(npm pack --silent)"
printf '%s\n' "$PWD/$archive"
```

Desktop 用户选择上一步输出的文件。Web 用户在同一终端继续执行以下命令。

```sh
dsh plugin --profile web add "$PWD/$archive"
```

当前源码与 npm 发布包可能使用相同的版本号。报告问题时请附上 `git rev-parse --short HEAD` 的输出。

</details>

## 一次调用修改书签

在中文 Chrome 的书签管理器中打开一个测试文件夹。确保文件夹里只有一条名为「项目草稿」的书签，并且还没有「项目文档」。向 DSH 发送以下请求。

> 用 cua_flow 把「项目草稿」改名为「项目文档」，保留原网址。只改这一条，保存一次，回到列表核对新名称。先预览，等我确认。

确认窗口和修改内容后，回复「在后台执行」。如果菜单和字段名称已知，模型可以把这次编辑合并为下面的 `apply` 调用。日常使用只需发出自然语言请求。

```json
{
  "op": "apply",
  "app": "Google Chrome",
  "mode": "background",
  "menu": "项目草稿",
  "path": ["修改"],
  "fields": [["名称", "项目文档"]],
  "submit": "保存",
  "until": "项目文档"
}
```

Skydive 打开对应菜单，定位「名称」字段，填入新值并回读。值一致后才点击「保存」。`until` 用列表中新出现的标题核对结果。若还要验证网址，可以重新打开对话框，读出网址后取消。

窗口不唯一时，先让模型用 `windows` 确认目标，后续操作传入对应的 `windowId`。菜单和字段名称以实际界面为准。

## 如何减少等待

| 任务 | 工具操作 | 可以省去的等待 |
| --- | --- | --- |
| 已知字段、开关或菜单 | `apply` | 在一次调用中完成多步修改和回读，减少模型往返 |
| 已知点击、滚动和快捷键顺序 | `act` | 一次提交完整计划，按顺序执行 |
| 操作取决于下一屏 | `task` | 第一条完整指令通过校验后即可执行，模型同时生成后续步骤 |
| 等待加载完成或出现回执 | `observe`、`watch` | 先读取窗口，再按界面变化或目标文字等待，减少重复询问模型 |

### 批量核对网址

源码版可以把结构相同的对话框合并处理。例如一份 Writer 文档列出了需要核对的 Chrome 书签。可以把范围、操作方式和验收条件一起交给 DSH。

> 从 Writer 清单中找出标记为「待核对」的三条书签。用 cua_flow 在 Chrome 里批量读取网址，每次查看后都点取消。把实际网址和差异数写回清单，只保存一次。不要修改书签或其他行。

一次调用只针对一个窗口。模型先读 Writer，再用 `apply.items` 在 Chrome 批量读取，最后回到 Writer 写入并核对。每批最多 6 项。中断时先看 `completed`，再决定从哪里继续。[查看批量读取、表格计算和文档替换示例](docs/usage.md)

### 语音输入

可选的[本地语音面板](docs/voice.md)支持普通话和英语。选定窗口后，可以连续口述多条指令，逐条检查转写并确认。部分短句可以在本地解析，省去一次规划请求。该功能默认关闭，需要 macOS 26 和对应的 Apple 命令行开发工具。

## 性能与准确率

在同一台 Mac 上，使用 DSH 和 `deepseek-flash` 对比内置 `cua_run_code` 与 [Skydive 开发版](https://github.com/howtomakeaname/dsh-skydive/commit/14239f1)。Writer 双文档对账、书签迁移、网址审计各用两套数据，交替执行，共 12 个会话。模型自行决定操作步骤。

| 指标 | DSH 内置 | Skydive |
| --- | ---: | ---: |
| 首次输入中位数 | 5.11 秒 | 3.34 秒 |
| 外层工具调用次数中位数 | 34 次 | 17 次 |
| 全部尝试的耗时中位数 | 24.15 秒 | 16.07 秒 |
| 双方都通过的耗时中位数 | 20.70 秒 | 20.18 秒 |
| 保存内容正确 | 4/6 | 6/6 |
| 严格通过 | 3/6 | 6/6 |

验收直接读取保存后的 ODT 文档和 Chrome 书签文件。严格通过还要求使用指定工具、保存次数正确、无额外修改，并在预算内正常结束。

**提速幅度取决于任务。** 含失败和重试时，整轮耗时中位数降低了 33.4%。只看双方都通过的 3 对任务，降幅为 **2.5%**。Skydive 对账快了 15.8 秒，书签迁移慢了 2.2 秒，网址审计慢了 2.6 秒。

在这组自然语言请求中，模型没有主动合并多个书签对话框。另一次[提供批量用法的实验](BENCHMARK.md#提供批量用法后)中，两组各通过 3/3，整轮耗时中位数分别为 24.92 秒和 9.64 秒。两次实验的提示不同，结果分开统计。

[完整报告](BENCHMARK.md) · [逐次记录与失败样本](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/office/README.md) · [复现方法](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/README.md)

<details>
<summary>查看自己这次操作的耗时</summary>

在同一 DSH 会话中提问即可。

> 用 cua_flow 调用 history，按顺序列出最近几次操作的类型、状态、首次输入耗时和总耗时。检查时间主要花在读取窗口、等待规划还是等待审批。不要重复执行操作。

标准预设下，`history` 保留当前智能体最近 20 次调用记录，耗时单位为毫秒。若相邻几次 `act` 都在同一窗口修改已知字段，可以尝试合并成一次 `apply`。若主要耗时是审批，请先核对授权范围。

`firstInputMs` 从插件开始执行计时，没有派发输入时为空。上方对照从用户提交请求开始计时，包含首次调用工具前的模型等待。因此两个值不能直接比较。

</details>

## 权限与恢复

- **预览与执行**　省略 `mode` 时，执行类请求默认返回预览。后台执行需指定 `background`，系统键鼠输入需显式选择 `drive` 并通过 DSH 审批。
- **鼠标指针**　后台操作通常不会移动系统鼠标。DSH 可在目标窗口显示[虚拟指针](docs/configuration.md#虚拟指针)。快捷键和粘贴没有鼠标轨迹。
- **数据范围**　预览也可能读取窗口文字并交给模型。截图需要显式开启。语音音频留在本机，确认后的文字可能进入模型上下文。[模式与隐私](docs/reference.md#模式与隐私)
- **中断恢复**　优先使用 DSH 停止按钮。已完成的输入不会自动撤销。先重新读取界面，再继续尚未完成的步骤。[回执与恢复](docs/reference.md#回执与恢复)

## 开发与反馈

仓库没有第三方 npm 运行依赖。检出源码后运行 `npm test` 可离线校验执行逻辑、文档示例、基准记录和打包内容。真实桌面和在线模型测试单独运行。

[贡献指南](https://github.com/howtomakeaname/dsh-skydive/blob/main/CONTRIBUTING.md) · [高级配置](docs/configuration.md) · [报告问题](https://github.com/howtomakeaname/dsh-skydive/issues)

## 致谢

感谢 ChatGPT 的 **SkyDive** 和 [Freefall](https://github.com/walidboulanouar/freefall) 为本项目的流式电脑操作设计提供灵感。

## 使用限制

**DSH Skydive 仅供研究与学习，不得用于任何商业用途。** 第三方项目及组件遵循各自的许可条款。
