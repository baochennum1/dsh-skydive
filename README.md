<h1 align="center">
  <img src="docs/assets/wordmark.svg" width="320" alt="DSH-SkyDive">
</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/dsh-skydive"><img src="docs/assets/npm.svg" alt="npm v0.3.0"></a>
  <a href="docs/installation.md"><img src="docs/assets/platform.svg" alt="macOS · Windows 11 x64 · DSH"></a>
</p>

<p align="center"><strong>DeepSeek Harness 的电脑操作加速插件</strong></p>

<p align="center">
  <a href="docs/usage.md"><img src="docs/assets/rename.zh.svg" width="536" alt="操作示意。SkyDive 在书签管理器里把项目草稿改成项目文档，保留原网址并保存。"></a>
</p>

<p align="center">
  <a href="docs/README.en.md">English</a> ·
  <a href="docs/installation.md">安装指南</a> ·
  <a href="docs/usage.md">操作示例</a> ·
  <a href="BENCHMARK.md">实测结果</a>
</p>

SkyDive 可以在**一次工具调用**里完成动画中的操作，从打开书签菜单、修改名称，到保存并核对结果。需要分步判断时，模型还在规划下一步，插件就能执行已经校验的指令。

## Windows 11 本地适配版

本分支通过 DSH 自带的 Windows UI Automation 接口读写控件。安装后可以让 DSH 当前模型在空白记事本里创作一句话，由 SkyDive 输入并回读核对。[试用真实模型](docs/windows.md#用当前模型操作记事本)

双击源码中的 `SkyDive-Windows.cmd` 可以运行离线自测。这个独立表单只检查电脑操作通道，不用来估算在线模型提速。

请从本分支打包安装。下方 npm 0.3.0 的安装命令对应上游版本。[Windows 安装、演示与限制](docs/windows.md)

## macOS 安装

在 DSH Desktop 的「插件」页，点「添加插件」旁的箭头，选择「安装第三方插件」。输入 `dsh-skydive`，安装并启用。

也可以用命令行安装 [npm 最新版](https://www.npmjs.com/package/dsh-skydive)。Desktop 和 Web 的插件配置相互独立，选你使用的一端即可。

**Desktop**　先启动一次应用，再按 ⌘Q 退出。

```sh
dsh plugin --profile desktop add dsh-skydive
```

**Web**

```sh
dsh plugin --profile web add dsh-skydive
```

重新打开 DSH，确认已启用 **SkyDive** 和 **自动电脑操作**，并在 macOS 中授予 DSH 辅助功能权限。[找不到 dsh 命令？](docs/installation.md#命令行安装)

## 试一试

在 Chrome 的书签管理器中准备一条名为「项目草稿」的测试书签。新建 DSH 会话，发送下面这句话。

> 用 SkyDive 把「项目草稿」改名为「项目文档」，保留原网址。如果有重名书签就停下来。先预览，等我确认后在后台保存一次，再核对列表。

## 更多用法

- **批量核对**　打开书签管理器，逐条核对这六个项目的网址。只列出与清单不符的项，不要修改。
- **跨窗口对账**　按订单号核对两份报表，把缺失记录和金额差异写进已打开的交接单，保留原始报表。
- **语音下达任务**　在 macOS 26 上启用[本地语音面板](docs/voice.md)，说出任务，确认转写后提交给 DSH。

## 快在哪里

DSH 通过 [`cua_flow`](docs/usage.md) 调用 SkyDive。

- **批量操作**　已知字段和值时，`apply` 把相关操作合在一次调用里，写入后会回读。值不符时，插件会在提交前停下。
- **流式执行**　需要根据界面决定下一步时，`task` 每收到一条完整指令就能校验并执行，界面变化后再读取窗口。

在同一台 Mac 上使用 `deepseek-flash` 录入两份 TodoMVC 清单，两边都做对了。每份清单都用了 10 次原生输入，主要差别在于模型需要调用多少次工具。

| TodoMVC | DSH 内置 CUA | DSH-SkyDive |
| --- | ---: | ---: |
| 两次任务的工具调用 | 17 次、20 次 | 4 次、5 次 |
| 整轮用时中位数 | 16.10 秒 | **6.07 秒** |

加上标签页整理、表格和幻灯片，内置 CUA 和 SkyDive 0.3.0 均通过 3/8。计入失败尝试后，SkyDive 整轮用时中位数更长。[查看完整对照和失败样本](BENCHMARK.md)

## 权限与隐私

默认只预览，后台执行需明确指定。系统键鼠输入还需单独授权。截图默认关闭，预览时窗口文字仍可能发送给模型。可随时在 DSH 中停止，已经执行的操作不会自动撤销。

[工具参考](docs/reference.md) · [虚拟指针与配置](docs/configuration.md) · [从源码安装](docs/installation.md#从源码安装) · [参与开发](https://github.com/howtomakeaname/dsh-skydive/blob/main/CONTRIBUTING.md) · [反馈问题](https://github.com/howtomakeaname/dsh-skydive/issues)

## 致谢

感谢 ChatGPT 的 **SkyDive** 和 [Freefall](https://github.com/walidboulanouar/freefall) 为本项目的流式电脑操作设计提供灵感。

## 使用限制

本项目仅供研究与学习，**不得用于商业用途**。第三方项目及组件遵循各自的许可条款。
