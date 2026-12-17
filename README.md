<h1 align="center">
  <img src="docs/assets/wordmark.svg" width="368" alt="DSH CUA Turbo">
</h1>

<p align="center">
  <a href="docs/installation.md#从源码安装"><img src="docs/assets/npm.svg" alt="src v0.3.0"></a>
  <a href="docs/installation.md"><img src="docs/assets/platform.svg" alt="macOS · DSH Desktop 和 Web"></a>
</p>

<p align="center"><strong>DeepSeek Harness 的电脑操作加速插件</strong></p>

<p align="center">
  <a href="docs/usage.md"><img src="docs/assets/rename.zh.svg" width="536" alt="操作示意。DSH CUA Turbo 在书签管理器里把项目草稿改成项目文档，保留原网址并保存。"></a>
</p>

<p align="center">
  <a href="docs/README.en.md">English</a> ·
  <a href="docs/installation.md">安装指南</a> ·
  <a href="docs/usage.md">操作示例</a> ·
  <a href="BENCHMARK.md">实测结果</a>
</p>

动画演示的是隔离测试环境中的操作流程。DSH CUA Turbo 可以在**一次工具调用**里打开菜单、修改名称、保存并核对结果。需要分步判断时，模型还在规划下一步，插件就能执行已经校验的指令。

## 安装

`dsh-cua-turbo` 是插件的新包名，尚未发布到 npm。当前从这个版本的源码目录打包。已安装 `dsh-skydive` 的用户请先看[迁移说明](docs/installation.md#从源码安装)，同一配置只保留一个版本。

```sh
archive="$(npm pack --silent)"
```

**Desktop**　先打开一次应用，再按 ⌘Q 退出。也可直接在插件管理器中选择上一步生成的压缩包。

```sh
dsh plugin --profile desktop add "$PWD/$archive"
```

**Web**　使用独立的插件配置。

```sh
dsh plugin --profile web add "$PWD/$archive"
```

重新打开 DSH，确认已启用 **DSH CUA Turbo** 和 **自动电脑操作**，并在 macOS 中授予 DSH 辅助功能权限。[找不到 dsh 命令？](docs/installation.md#命令行安装)

## 首次使用

新建 DSH 会话，先确认电脑操作可用。

> 只调用一次 cua_flow 的 status。告诉我当前通道和桌面状态。不可用就停止。不要打开应用、执行输入、调用终端或读写文件。

确认返回 `caps.sessionLocked: false` 和 `transport` 后，再用[操作示例](docs/usage.md)检查测试窗口。

**请勿用日常浏览器配置试跑。** 仅用独立、未登录、未开启同步的测试环境和可丢弃的数据。若 DSH 提议改用脚本、切换配置目录或直接操作应用文件，请停止任务。旧包（包括 `dsh-skydive@0.3.0`）在电脑操作不可用时可能继续调用其他工具。

## 更多用法

- **批量核对**　在测试窗口中逐条核对这六个项目的网址。只列出与清单不符的项，不要修改。
- **跨窗口对账**　按订单号核对两份报表，把缺失记录和金额差异写进已打开的交接单，保留原始报表。
- **语音下达任务**　在 macOS 26 上启用[本地语音面板](docs/voice.md)，说出任务，确认转写后提交给 DSH。

## 快在哪里

DSH 通过 [`cua_flow`](docs/usage.md) 调用 DSH CUA Turbo。

- **批量操作**　已知字段和值时，`apply` 把相关操作合在一次调用里，写入后会回读。值不符时，插件会在提交前停下。
- **流式执行**　需要根据界面决定下一步时，`task` 每收到一条完整指令就能校验并执行，界面变化后再读取窗口。

以下数据来自改名前的 `dsh-skydive@0.3.0`。在同一台 Mac 上使用 `deepseek-flash` 录入两份 TodoMVC 清单，两边都做对了。每份清单都用了 10 次原生输入，主要差别在于模型需要调用多少次工具。

| TodoMVC | DSH 内置 CUA | DSH-SkyDive |
| --- | ---: | ---: |
| 两次任务的工具调用 | 17 次、20 次 | 4 次、5 次 |
| 整轮用时中位数 | 16.10 秒 | **6.07 秒** |

加上标签页整理、表格和幻灯片，内置 CUA 和 SkyDive 0.3.0 均通过 3/8。计入失败尝试后，SkyDive 整轮用时中位数更长。[查看完整对照和失败样本](BENCHMARK.md)

## 权限与隐私

默认只预览，后台执行需明确指定。删除、发送、付款等高风险操作及系统键鼠输入需逐步确认。预览时也可能向模型发送窗口文字。源码版的 `task` 会在控件信息不足时补充目标窗口截图。只允许文字时请传 `vision: false`，并省略 `screenOnly`。可随时在 DSH 中停止，已经执行的操作不会自动撤销。

[工具参考](docs/reference.md) · [虚拟指针与配置](docs/configuration.md) · [从源码安装](docs/installation.md#从源码安装) · [参与开发](https://github.com/howtomakeaname/dsh-cua-turbo/blob/main/CONTRIBUTING.md) · [反馈问题](https://github.com/howtomakeaname/dsh-cua-turbo/issues)

## 致谢

感谢 ChatGPT 的 **SkyDive** 和 [Freefall](https://github.com/walidboulanouar/freefall) 为本项目的流式电脑操作设计提供灵感。

## 使用限制

本项目仅供研究与学习，**不得用于商业用途**。第三方项目及组件遵循各自的许可条款。
