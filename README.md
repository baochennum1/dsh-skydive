# <img src="icon.svg" alt="" width="28" height="28"> DSH Skydive

DeepSeek Harness 的流式电脑操作插件。用一句话指定窗口和任务，后台执行并核对结果。

[English](docs/README.en.md) · [安装](docs/installation.md) · [示例](docs/usage.md) · [工具参考](docs/reference.md) · [实测](BENCHMARK.md)

## 快速开始

以下命令适用于 DSH Web，已在 macOS arm64、DSH 0.3.0-rc.2 和 Node.js 22 上验证。

```sh
dsh plugin --profile web add \
  dsh-skydive@0.2.0
```

重启 Web，在「插件」里启用「自动电脑操作」，确认 DSH 已获得辅助功能权限。新建会话，先检查连接。

> 用 cua_flow 查看当前状态。告诉我桌面是否锁定、有哪些操作可用。不要打开应用或输入内容。

如果你用的是 Desktop，或终端找不到 `dsh`，请看[安装与排查](docs/installation.md)。Web 和 Desktop 分别管理插件。

## 试着改一条书签

在 Chrome 书签管理器里准备一条名为「项目草稿」的测试书签，打开它所在的文件夹，然后向 DSH 发送以下请求。

> 把「项目草稿」改名为「项目文档」，网址保持不变。只改这一条，保存后核对新名称。先给我看操作计划。

确认计划后，回复「用 cua_flow 在后台执行」。界面标签已知时，一次 `apply` 调用就能打开修改对话框、填写名称、保存并检查列表。如果需要先找控件，模型可以用 `task` 逐步探索，插件收到一条完整指令就能校验执行。

| 想做什么 | 适用操作 |
| --- | --- |
| 查看窗口、查找文字、等待界面变化 | `observe`、`watch` |
| 填表、切换设置、替换文档中的指定行 | `apply` |
| 执行已知的点击、滚动和快捷键序列 | `act` |
| 根据新出现的控件决定下一步 | `task` |

[npm 0.2.0](https://www.npmjs.com/package/dsh-skydive) 还支持可选的[本地语音输入](docs/voice.md)。批量处理书签、表格计算和指针状态检查需要[源码版](docs/installation.md#选择版本)。

## 窗口与权限

- 默认预览。执行时只操作已授权的窗口，中断后先检查已完成的步骤，避免重复保存。
- 后台操作通常不会移动系统鼠标。DSH 可显示[虚拟指针](docs/configuration.md#虚拟指针)，快捷键和粘贴没有鼠标轨迹。
- 窗口文字可能进入模型上下文。截图需要显式开启。详见[操作模式与隐私](docs/reference.md#模式与隐私)。

## 跨应用实测

在同一台 Mac 上用 DSH 和 `deepseek-flash` 对比内置工具和 Skydive 开发版。Writer 双文档对账、书签迁移和网址审计各测两轮，模型自行决定操作步骤。

| 指标 | DSH 内置 | Skydive |
| --- | ---: | ---: |
| 严格通过 | 3/6 | 6/6 |
| 保存内容正确 | 4/6 | 6/6 |
| 首动作中位数 | 5.11 秒 | 3.34 秒 |
| 全部尝试的耗时中位数 | 24.15 秒 | 16.07 秒 |
| 双方都通过的耗时中位数 | 20.70 秒 | 20.18 秒 |

双方都通过的 3 对任务里，Skydive 对账快约 16 秒，另外两项各慢约 2 秒。样本较小，全部尝试的耗时还包含失败和重试。[查看逐项结果、失败样本和复现方法](BENCHMARK.md)

## 参与开发

[贡献指南](https://github.com/howtomakeaname/dsh-skydive/blob/main/CONTRIBUTING.md) · [自动化测试](https://github.com/howtomakeaname/dsh-skydive/actions/workflows/ci.yml) · [报告问题](https://github.com/howtomakeaname/dsh-skydive/issues)
