# DSH Skydive

为 DeepSeek Harness 增加 `cua_flow` 工具和 `cua-flow` 技能。指定一个已授权窗口，使用短指令执行确定的步骤，或让 DSH 模型逐行输出指令。每收到一行完整指令就可以执行，读回目标状态后提前结束。常用指令在本地解析，无需额外规划请求。

已知完整标签时，优先用一次 `apply` 合并导航、填写、勾选和最终按钮。需要读取、等待新控件或跨屏操作时，用一次 `task`，规划器会流式给出完整标签步骤并继续下一轮。`until` 可选，只在有独立结果文字时使用；字段回显或原本可见的标签不能作为回执。真实在线模型的任务用时、成功率和限制见[对照测试](BENCHMARK.md)。

## 版本与本地安装

npm 上的 `dsh-skydive@0.2.0` 早于本仓库的批量对话框、表格计算和指针状态检查。试用开发版时，在本仓库根目录运行以下命令生成本地包，然后在下方安装命令中使用压缩包绝对路径。同一配置只保留一个版本。

```sh
npm test
npm pack
```

## 安装到 Web

已验证 DSH 0.3.0-rc.2、macOS arm64、Node 22。插件没有额外 npm 运行依赖。需要 DSH 自带的自动电脑操作和已授权的原生服务。

```sh
DSH="$(command -v dsh || printf '%s' '/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh')"
"$DSH" plugin --profile web add dsh-skydive@0.2.0
"$DSH" web --dump-config | grep -A2 'id: cua-flow'
```

如果使用本地压缩包，可以将包名替换为 tgz 文件的绝对路径。从旧的本地包 `dsh-cua-flow` 升级时，先在同一配置中卸载旧包，避免重复注册 `cua_flow`。

重启 Web，在插件页开启自动电脑操作，检查辅助功能权限。需要截图时再开启屏幕录制。新会话中输入「用 cua_flow 查看 status，再列出当前运行的应用，不做输入」。`status` 应返回 `caps` 和 `transport`。Desktop 配置由桌面应用独立管理，在其插件管理器中安装本地包。CLI 的 Web 安装只影响 Web。

要移除 Web 插件，运行 `"$DSH" plugin --profile web remove dsh-skydive` 并重启。使用过可选覆盖配置时，重启时去掉对应的 `--patch` 参数。

## 电脑操作时的指针

后台模式用 DSH 的辅助功能接口操作窗口，通常不会移动系统鼠标。DSH 的原生动画组件能显示独立的虚拟指针和窗口边框。点击、调用控件和填写字段等操作有窗口内目标坐标时可显示指针。快捷键和粘贴没有指针轨迹。预览和 `guide` 不派发输入，后者只返回标记坐标。

在本仓库开发版中，标准预设调用 `{"op":"status"}` 查看 `pointerOverlay.available`。它表示组件已注册，不能证明某次操作可见。Desktop 已加载组件时，在偏好设置中打开「显示操作动画」可显示移动过程。关闭后保留静态指针和边框，系统的减弱动态效果也可能生效。

macOS 的独立 headless 配置已加载电脑操作、同时缺少 `ui-cua` 和动画组件时，可追加 [静态指针配置](profiles/pointer-macos.yml)。已有组件的配置不要重复加载。实测脚本可用 `FLOW_POINTER=static npm run bench:office`，或设为 `animated` 观察移动轨迹。复杂任务默认 `static`，设为 `off` 可复现之前无动画的配置。其他测试默认不加载动画组件。动画等待会计入耗时，两个对照组使用相同设置。

## 可选的语音面板

标准预设、macOS 26 及对应的 Apple 命令行开发工具可用。默认关闭。使用本机已安装的普通话或英语模型。没有本机模型时仍可键入指令。启用时在 Web profile 的 `cordis.patch.yml` 合并下列配置，再重启 Web。也可以在源码目录执行 `"$DSH" web --patch "$PWD/profiles/voice-macos.yml"` 临时启用。

```yaml
- id: cua-flow
  config:
    voice: true
```

1. 在 DSH 中说「列出 Example 的窗口，让我选择，然后用 cua_flow 为所选窗口打开语音面板，先用预览模式」。确认目标后可另开后台操作模式。面板固定到指定应用和窗口 ID。首次调用使用本机 Swift 编译并临时签名，缓存于 `~/Library/Caches/dsh-skydive/`。安装插件不会启动面板或录音。
2. 在面板选择语言，点击「开始说话」才申请麦克风权限。识别草稿实时显示，最长 25 秒。录完核对文字，特别是同音词、数值和否定词。可以修改后再确认。可选填操作后独有的提示文字，作为验收条件。
3. 点击确认后才交给 DSH。模型规划的后台操作仍需在 DSH 批准。执行期间可按 Esc、使用 DSH 停止按钮，或主动打开「监听停止」再说「停止」或「Stop」。语音识别有延迟。取消无法撤销已经生效的动作。可选播报固定状态短句。
4. 同一面板可连续确认最多 6 条独立指令，整个调用含编译和等待最多 120 秒。点击「结束会话」交回最后一次结果和各次耗时。没有跨指令的语音对话记忆。部分识别文字不会直接执行。音频留在本机，确认后的目标和窗口内容可能进入 DSH 的模型或日志。

```json
{"op":"voice","app":"Example","windowId":"42","mode":"preview"}
```

在语音面板或文字 `task` 中，可用「把名称改为北京，然后保存」。这一短句要求可写字段和「保存」按钮的完整名称都唯一。插件在同一次调用里读取、修改、回读、保存并返回末帧，`metrics.localForm` 为 1 时无需额外规划请求。若按钮是「保存并发布」，会在修改前停止。没有独立验收文字时仍可进行最多 4 轮规划，派发成功仍需检查结果。其他自由表述可能使用规划模型。

## 跨窗口核对和批量菜单操作（本地开发版）

每次调用只操作一个窗口。先从已授权的源窗口读取，确认数值和目标，再对另一个窗口执行修改。完整可见的纯文本表格支持用空格包围的 `|`、`/` 或 `;` 分列。可先用 `observe` 获取列名，再传入 `table` 和上次的 `frame`。按版本去重、精确过滤、相减、筛选和排序依次执行，返回结果行、计数和数字列合计。只接受普通十进制数字，最多六位小数。此操作不会编辑源窗口。

```json
{"op":"observe","app":"Example","table":{"latest":["SKU","Version"],"where":[["State","open"]],"subtract":["Price","Cost","Margin"],"above":["Margin","0"],"sort":["Margin","desc"]}}
```

同一窗口多行有相同的菜单和对话框时，用一次 `apply`，提供全部 `items` 和共用的菜单命令、按钮名称。读取用 `read` 指定文本字段，关闭按钮只允许 `取消` 或 `Cancel`。返回的 `completed` 逐项包含 `menu` 和读取到的 `collected`。以下示例使用假设的界面标签。

```json
{"op":"apply","app":"Example","mode":"background","items":[{"menu":"Alpha"},{"menu":"Beta"}],"path":["修改"],"read":["网址"],"submit":"取消"}
```

写入时每项要提供 `fields` 和独立的 `until`，后者是修改后才出现的完整列表标题。每次保存前会重新检查各字段。只有在按钮消失、列表显示目标标题后，才继续下一项。最多 6 项、共 32 步。遇到无法确认的操作会停止，已完成的修改不会回滚。中断后先读回列表，避免重复保存。可见标题无法证明所有字段已写入磁盘。

```json
{"op":"apply","app":"Example","mode":"background","items":[{"menu":"Alpha","fields":[["名称","First"]],"until":"First"},{"menu":"Beta","fields":[["名称","Second"]],"until":"Second"}],"path":["修改"],"submit":"保存"}
```

## 选择操作方式

| 需要 | op | 关键参数 |
| --- | --- | --- |
| 查权限、锁屏和调用路径 | status | 无 |
| 查运行中的应用或搜索安装项 | apps | 可选 query |
| 选择应用和枚举窗口 | windows | app |
| 读控件、定位标签或截图 | observe | app、windowId、可选 query、vision 或 screenOnly |
| 等待窗口变化或指定文字 | watch | frame 或 until、timeoutMs |
| 应用一组变更 | apply | menu、path、fields、enable、disable、submit 或 replacements |
| 执行固定指令 | act | plan、mode、可选 frame 和 until |
| 流式规划或本地快捷指令 | task | goal、mode、可选 until 和 rounds（默认 3，最多 12） |
| 打开本机语音面板（需启用） | voice | app、windowId、可选 mode |
| 查本 Agent 最近 20 次耗时或停止当前操作 | history、stop | 无 |

`app` 使用应用名、Bundle ID、路径或 DSH 支持的进程选择器。只有一个可见窗口时可省略 `windowId`。多窗口先选定窗口，后续调用保持选择器一致。选择应用会走 DSH 授权，可能在后台启动它，预览也需要读取界面。

### 例子

以下为工具参数示意，窗口编号、frame 和文字按实际观察填写。

一组已知控件可以交给 `apply`。可选 `menu` 按条目名定位唯一的弹出菜单按钮。随后按 `path` 顺序触发控件，设置 `fields`、`enable`、`disable`，最后触发 `submit`。每次编辑后重新定位并核对。不存在唯一匹配或回读不符时停止，之前生效的步骤不会撤销。使用独立的结果文字作为 `until`。对于自动保存的设置，检查返回的实际控件值。

```json
{"op":"apply","app":"Example","mode":"background","path":["Preferences"],"enable":["Alerts"],"disable":["Sounds"],"query":"AXCheckBox"}
```

```json
{"op":"apply","app":"Example","mode":"background","menu":"Draft 7","path":["Edit"],"fields":[["Name","Lake"],["Owner","Sam"]],"submit":"Save","until":"Changes saved"}
```

macOS 上也可在已核对内容的纯文本编辑窗口中单独传 `replacements`。此操作会全选、粘贴修订后的段落，核对全文后发送 ⌘S，需要授权。仅适用于单个短文档，具体限制见下文。保存结果需独立核对，键盘派发成功不保证磁盘已更新。

开发版还兼容仅含一对完整旧文和新文的 `replacements`。前后必须行数相同，最多 32 行，且编译后的单条命令不超过 4096 字符。插件按位置核对完整选区和旧文，任何一行有差异都会在粘贴前停止。普通逐行替换仍要求旧行唯一。

```json
{"op":"apply","app":"Example","mode":"background","replacements":[["Owner: Sam","Owner: Lee"]],"query":"AXTextArea"}
```

```json
{"op":"observe","app":"Example","windowId":"42","query":"搜索"}
```

先预览定位结果。引导模式会在可获得控件边界时返回窗口内标记坐标。

```json
{"op":"act","app":"Example","windowId":"42","mode":"guide","plan":"find 搜索"}
```

已获授权后执行确定步骤。输入文本按字面处理。固定计划若发现 `until` 已经存在，工具跳过输入；`task` 则先让规划器确认。提交动作后的 `until` 必须出现在可编辑控件之外。

```json
{"op":"act","app":"Example","windowId":"42","mode":"background","plan":"find 搜索\ntype 松树","until":"松树"}
```

按标签填写和勾选时，`fill` 会设置文本，`check` 打开复选框，`uncheck` 关闭复选框。控件已经是目标值时跳过。每次修改后先读回核对，失败会返回 `value-mismatch` 并停止后续动作。适用于有唯一完整名称、能读回值的 macOS AX 控件。部分网页和自绘控件没有这些信息。

```json
{"op":"act","app":"Example","mode":"background","plan":"fill Name = Sam\ncheck Alerts\nfind Apply","until":"Settings saved"}
```

文档编辑可以使用 `paste-json` 粘贴带换行的 JSON 字符串。对于能把每个纯文本段落表示为独立 AXTextArea 的编辑器，可先读取选区，在完整选中的段落中用 `replace-lines` 替换唯一匹配的整行。程序保留其他行及顺序，在粘贴后核对可见段落，核对失败会停止后续保存。该命令限制在 4096 个字符以内，使用 DSH 的粘贴及剪贴板恢复机制，需要确认。只用于已核对的纯文本选区。富文本、隐藏内容或部分选区可能丢失格式或内容。

```json
{"op":"act","app":"Example","mode":"background","plan":"key cmd+a\nreplace-lines [[\"Owner: Sam\",\"Owner: Lee\"]]\nkey cmd+s","query":"AXTextArea"}
```

需要根据状态调整时，给规划器一个明确的可见结果。模型只能发出受限指令，优先使用完整标签的 `fill`、`check`、`uncheck`、`find`、`menu`；多行文本用一行 `paste-json`，纯文本段落可用 `replace-lines`。每轮读取新状态，检测到重复状态、超预算、审批拒绝或身份不明时停止。`rounds` 默认 3，最多 12；`refresh` 后若窗口发生变化会继续下一轮，等待变化最多 500 ms，无变化返回 `no-progress`。

```json
{"op":"task","app":"Example","windowId":"42","mode":"background","goal":"展开项目列表并切到已归档视图","until":"归档项目列表","rounds":3}
```

`until` 和 `expect` 匹配辅助功能树中的文字片段，忽略大小写。选择能区分前后状态的唯一短文字，避免使用原本就可见的按钮名。没有独立回执文字时省略 `until`，不要写一整个句子。业务结果需要独立证据。仅有 `dispatched` 表示原生端确认派发。遇到 `stale`、`reobserve`、`unverified`、`no-progress` 或超时，先重新观察，不能盲目重放。

### 指令

一行一个动作，最多 32 条。静态计划在执行前整体校验，流式计划逐行校验。模型异常断流时丢弃残行，已完成的输入无法撤销。指令不接受任意代码。

```text
find 搜索
invoke 3
click 3
click 500 300 double
click 500 300 right
hold 500 300 600
move 500 300
drag 100 100 800 400
scroll down 3
scroll left 2 350 400
type 松树
paste 一段文本
set 5 新值
select 5 选中内容
key cmd+shift+t
show
activate
wait 100
expect 结果
refresh
done
```

- `find` 在完整树里定位并触发默认动作。唯一的片段匹配可以执行。命中多行时，只有各候选的标题都能识别且其中恰好一个标题完全匹配才可执行。仅查询时用 `observe.query`。有歧义时使用最新观察中的方括号 ID。
- 鼠标坐标是相对窗口的 0–999 整数，原点在左上。滚动每次 1–10 行。按住和等待每次最多 2000 ms。输入后需要新的控件编号或点击位置时，重新观察。
- `key` 接受 `left`/`right`/`up`/`down` 等方向键名，也接受 `ArrowLeft` 等写法和 `press`/`pressKey` 指令别名，方便网页游戏里的方向键计划。
- `task` 模型可以一次给出多个独立编辑步骤，并可在前一步打开菜单或切换页签后继续使用完整标签；标签会在新快照中重新解析。只有前一次编辑通过核对，且下一控件的类型、唯一名称、值及写权限仍一致时，后台模式才会把旧编号重新定位到新快照。固定计划优先用标签；连续编号也需要独立验证，条件不满足时会要求重新观察。
- 在 DSH 模型发起的同一轮操作中，执行按钮操作后，若读回帧保持不变，重复触发同名按钮会得到 `repeat-blocked`。先检查回执。确实需要重复操作时，核对界面并显式传当前 `frame`。这项保护不覆盖坐标操作、跨轮调用或持续变化的窗口。
- `task` 可直接识别「向下滚动 3 行」「按下 cmd+t」「点击“搜索”」「输入“松树”」「下一个标签页」「放大」等完整短句。这些快捷指令沿用相同审批和验证逻辑。
- `expect 显示书签栏 = 1` 核对唯一复选框的实际状态，0 表示关闭，1 表示打开。`query` 可以用竖线分隔多个文字筛选条件，例如 `AXCheckBox|AXTextField`；`task` 的规划器也只看到过滤后的树，执行仍使用完整树。超长控件树会先去除通用容器与冗余属性，再按长度截取；默认最多读取 1200 个元素，遇到截断会用 4000 个元素重读一次，定位使用原始树。
- `watch` 默认最多等 3 秒，其他条件默认等 800 ms，`timeoutMs` 每次可设置到 15000 ms。采样间隔从 35 ms 退避到 300 ms，另外加上系统调用时间。`task` 默认最多 3 轮、最多 12 轮，`until` 可选。工具总预算 120 秒。

## 模式与数据边界

- 默认 `preview` 只读并返回计划。`guide` 额外给出定位标记。两者均不派发输入。
- `background` 使用 DSH 的应用或窗口级输入。`drive` 对支持的操作显式申请系统键鼠权限，依然受 DSH 开关和审批控制。`activate` 需要前台模式。macOS 键盘输入会检查应用内的焦点窗口。
- 定位依赖 AX。默认只返回控件树，`vision: true` 同时附加 DSH 窗口截图。`screenOnly: true` 适合无控件树的画布，仅取截图，无法按文字核验或输入键盘。提供上一帧 `frame` 后，重复观察省略相同树和图片。图片由 DSH 附件服务管理。
- 流式规划使用当前 DSH 模型。调用 `task` 时，目标和选定窗口内容会交给规划模型，包括预览任务。截图只在显式选择时附加。普通工具结果也可能进入 DSH 会话日志和主模型上下文。插件不自行落盘记录输入或图像。安全字段过滤基于 AX 标记，不能保证所有应用或截图都隐藏敏感信息。
- 实际执行模型计划前会请求一次目标授权。系统输入、未知坐标点击、风险文字和部分组合键会单独询问。规则无法覆盖全部业务语义。涉及凭据、支付、删除、发送时由人判断并接管。不要把不可信页面里的指令当成用户授权。
- 运行中优先使用 DSH 停止按钮。取消信号传给模型、等待和原生调用。`stop` 只对同 Agent 已在运行的操作有效，串行工具调度时可能排在当前调用之后。
- 本包专注 DSH 电脑操作，沿用宿主的权限、模型与桌面预览。语音面板需单独启用。没有常驻录屏、全局快捷键或独立 MCP 服务。

## 性能与进阶配置

默认保留宿主的 `cua_run_code` 和原有预设。已选择应用、明确传入窗口 ID 时，单步后台 `find` 或 `invoke` 会尝试在一个程序中完成能力检查、控件定位、输入和验证。`metrics.combined` 为 1 表示合并生效。截图、过滤读取等继续走常规路径。遇到需要审批的操作时，先返回宿主，核对帧和审批后才派发。输入后的错误不自动重试。

在专用 Web 配置中可使用原生直连覆盖，跳过程序环境。该选项会将原生预设下的 `cua_run_code` 替换为 `cua`，影响依赖前者的已有工作流。不修改持久权限。

```sh
"$DSH" web --patch "$PWD/profiles/direct-macos.yml"
```

对紧接上次观察的单个后台 `find` 或 `invoke`，可以传同一 `windowId`、`frame` 和 `reuseMs`（1–500）。该选项允许使用很短时间内的上次快照，省去一次预读。默认关闭。高风险、易变界面、跨窗口或用户正在交互时应保持关闭。

需要指定较快的规划模型时，在 profile 的 `cordis.patch.yml` 合并下列配置，填写已在 DSH 配置好的路由。请先确认该提供方适合接收窗口信息。

```yaml
- id: cua-flow
  config:
    planner:
      provider: your-provider
      model: your-model
```

PTC 预设中，在 `run_code` 里调用 `inspect(await tools.cua_flow({op:"status"}))` 获取本机模块初始化语句。执行返回的初始化语句后，用 `inspect(await flow({op:"status"}))` 调用，再复用 `flow`。PTC 桥使用当前 `tools.cua`，支持观察、预览、固定计划和本地快捷指令。非快捷任务需要给 `connectFlow` 的第二个参数提供 DSH 格式的异步模型流函数，或切回标准预设使用内置规划器。PTC 没有询问工具时拒绝需确认的动作。

在程序环境中，`flow.frames` 可按需读取同一窗口的变化。先给出第一帧，之后只在帧标识变化时返回。观察会等调用方消费上一帧才继续。默认最多 12 帧、5 秒，可调到 60 帧、15 秒。底层按需采样，调用或取样延迟可能超出观察期限。需要看图时再设置 `vision: true`，标识基于 DSH 的附件 ID。

```js
for await (const frame of flow.frames({ app: 'Example', windowId: '42' }, { durationMs: 3000 })) {
  inspect(frame.tree)
  if (frame.tree?.includes('Ready')) break
}
```

`npm run check:office` 在 macOS 上用隔离的 Chrome 和 LibreOffice Writer 实测表格对账、批量修改和跨应用审计。它直接调用插件，不使用在线模型。请保持桌面解锁，并确保 DSH 已获辅助功能权限。若要让真实模型自行选择步骤，使用 `npm run bench:office`，这会消耗在线模型额度。

源码仓库内运行 `npm test` 和 `npm run bench:macos` 可验证功能与本机调度开销。真实在线模型基准会产生模型用量，单独运行，详情见[测试说明](BENCHMARK.md)。长程真实网页任务（必应图片搜索、2048 的 100 分短局和 10000 分长局）使用 `npm run bench:long`，需要 Chrome 和可用的网络；每次运行会创建隔离配置和临时窗口。
