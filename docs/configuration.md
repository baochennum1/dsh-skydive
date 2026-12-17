# 指针与高级配置

[首页](../README.md) · [安装](installation.md) · [操作示例](usage.md) · [工具参考](reference.md) · [语音](voice.md)

下方命令在源码根目录运行。`$DSH` 的设置见[安装指南](installation.md)。先确认当前使用的预设和配置，避免重复加载组件。

## 虚拟指针

后台模式用 DSH 的辅助功能接口操作窗口，通常不会移动系统鼠标。DSH 的原生动画组件能显示独立的虚拟指针和窗口边框。点击、调用控件和填写字段等操作有窗口内目标坐标时可显示指针。快捷键和粘贴没有指针轨迹。预览和 `guide` 不派发输入，后者只返回标记坐标。

从 0.3.0 起，标准预设可调用 `{"op":"status"}` 查看 `pointerOverlay.available`。它表示组件已注册，不能证明某次操作可见。Desktop 已加载组件时，在偏好设置中打开「显示操作动画」可显示移动过程。关闭后保留静态指针和边框，系统的减弱动态效果也可能生效。

macOS 的独立 headless 配置已加载电脑操作、同时缺少 `ui-cua` 和动画组件时，可追加 [静态指针配置](../profiles/pointer-macos.yml)。已有组件的配置不要重复加载。测试脚本默认值和计时口径见[运行基准测试](https://github.com/howtomakeaname/dsh-cua-turbo/blob/main/bench/README.md)。

## 调用通道

默认保留宿主的 `cua_run_code` 和原有预设。已选择应用、明确传入窗口 ID 时，单步后台 `find` 或 `invoke` 会尝试在一个程序中完成能力检查、控件定位、输入和验证。`metrics.combined` 为 1 表示合并生效。截图、过滤读取等继续走常规路径。遇到需要审批的操作时，先返回宿主，核对帧和审批后才派发。输入后的错误不自动重试。

在专用 Web 配置中可使用原生直连覆盖，跳过程序环境。该选项会将原生预设下的 `cua_run_code` 替换为 `cua`，影响依赖前者的已有工作流。不修改持久权限。

```sh
"$DSH" web --patch "$PWD/profiles/direct-macos.yml"
```

对紧接上次观察的单个后台 `find` 或 `invoke`，可以传同一 `windowId`、`frame` 和 `reuseMs`（1–500）。该选项允许使用很短时间内的上次快照，省去一次预读。默认关闭。高风险、易变界面、跨窗口或用户正在交互时应保持关闭。

## 规划模型

需要指定规划模型时，在 profile 的 `cordis.patch.yml` 合并下列配置，填写已在 DSH 配置好的路由。请先确认该提供方适合接收窗口信息。

```yaml
- id: cua-flow
  config:
    planner:
      provider: your-provider
      model: your-model
```

## 程序预设

在 PTC / Deep PTC 的 `run_code` 里调用 `inspect(await tools.cua_flow({op:"status"}))`，使用返回的本机模块初始化语句。持久化程序初始化一次即可。更新插件后，请在新会话里重新初始化桥接。

`dsh-cua-turbo` 的 `connectFlow(() => tools)` 可以直接用宿主模型规划文本和视觉任务。旧包 `dsh-skydive@0.3.0` 仍需要显式传入第二个参数提供模型流，或使用标准预设。

```js
const result = await flow({ op: 'task', app: 'Example', windowId: '42',
  mode: 'preview', vision: false, goal: 'Locate the Search button' })
inspect({ status: result.status, stopReason: result.stopReason,
  stepCount: result.stepCount, metrics: result.metrics })
```

将示例里的应用和窗口编号替换为已授权的测试目标。宿主使用前文配置的规划模型，未覆盖时沿用当前会话的模型。桥接按行拉取已校验的命令。模型会收到目标、当前窗口的文字观察和按需获取的截图，工具参数可能写入 DSH 会话记录。请勿上传整份会话。内部的 `ptc_plan` 只供桥接调用。

窗口读取与输入仍由程序当前的 `tools.cua` 处理。后台规划需要确认时先询问用户，缺少确认工具会拒绝。预览不会发出输入。终止当前程序会结束对应规划流。传入自定义的异步模型流函数仍然优先。图片规划需要当前模型支持图片，且 DSH 允许读取该窗口的截图。桥接只向宿主传递 DSH 附件编号。宿主校验同一 Agent、同一次 `run_code` 最新的截图，只采用 DSH 允许返回的图片块，使用后即清除引用。

从源码检查桥接时，可在装有 DSH Desktop 的 Mac 上运行 `bash bench/ptc.sh`。测试使用独立的临时配置和本机 DSH 程序环境，用内存控件和离线模型流验证一次预览，无需打开个人应用。

在程序环境中，`flow.frames` 可按需读取同一窗口的变化。先给出第一帧，之后只在帧标识变化时返回。观察会等调用方消费上一帧才继续。默认最多 12 帧、5 秒，可调到 60 帧、15 秒。底层按需采样，调用或取样延迟可能超出观察期限。需要看图时再设置 `vision: true`，标识基于 DSH 的附件 ID。

```js
for await (const frame of flow.frames({ app: 'Example', windowId: '42' }, { durationMs: 3000 })) {
  inspect(frame.tree)
  if (frame.tree?.includes('Ready')) break
}
```
