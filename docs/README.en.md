<h1 align="center">
  <img src="assets/wordmark.svg" width="368" alt="DSH CUA Turbo">
</h1>

<p align="center">
  <a href="installation.md#从源码安装"><img src="assets/npm.svg" alt="src v0.3.0"></a>
  <a href="installation.md"><img src="assets/platform.svg" alt="macOS · DSH Desktop and Web"></a>
</p>

<p align="center"><strong>Faster computer use for DeepSeek Harness</strong></p>

<p align="center">
  <a href="usage.md"><img src="assets/rename.en.svg" width="536" alt="Illustration of DSH CUA Turbo changing Project draft to Project docs in a bookmark manager, keeping the URL and saving the change."></a>
</p>

<p align="center">
  <a href="../README.md">中文</a> ·
  <a href="installation.md">Installation</a> ·
  <a href="usage.md">Examples</a> ·
  <a href="../BENCHMARK.md">Benchmarks</a>
</p>

In the isolated example above, DSH CUA Turbo can open the menu, rename a bookmark, save it and check the list in **one tool call**. When the next step depends on the screen, the plugin can run a validated command while the model generates the next one.

## Install

The new package name is `dsh-cua-turbo`. It has not been published to npm yet. Build the archive from this checkout. If you have `dsh-skydive` or `dsh-cua-flow` installed, remove it from the target profile first. All three packages register the same `cua_flow` tool.

```sh
archive="$(npm pack --silent)"
```

**Desktop** — Launch the app once and quit with ⌘Q before installing from the terminal. You can also select the archive in the plugin manager.

```sh
dsh plugin --profile desktop add "$PWD/$archive"
```

**Web** uses a separate plugin profile.

```sh
dsh plugin --profile web add "$PWD/$archive"
```

Reopen DSH. Check that **DSH CUA Turbo** and **Computer Use** are enabled and that DSH has Accessibility access in macOS. [Can't find the dsh command?](installation.md#命令行安装)

## First check

Start a new DSH conversation and check the desktop connection.

> Call cua_flow with status exactly once. Report the transport and desktop state. Stop if unavailable. Do not open apps, send input, run shell commands or access files.

Check for `transport` and `caps.sessionLocked: false` before trying the [examples](usage.md).

**Keep your everyday browser profile out of tests.** Use a separate environment with disposable data, signed out and with sync turned off. Stop if the agent proposes scripts, switching data directories or editing application files. Older releases including `dsh-skydive@0.3.0` can leave other tools available when Computer Use fails.

## More ways to use DSH CUA Turbo

- **Check several records.** In the test window, compare these six entries with the URLs on my list. Report only mismatches and leave the bookmarks untouched.
- **Work across windows.** Match two reports by order ID. Write missing records and amount discrepancies into the open handover document. Leave both sources unchanged.
- **Speak a request.** On macOS 26, enable the optional [local voice panel](voice.md). Dictate a task and review the transcript before sending it to DSH.

## How it saves time

DSH calls DSH CUA Turbo through the [`cua_flow`](usage.md) tool.

- **Batch actions.** When you know the fields and values, `apply` can group the changes in one call. It reads each value back and stops before submission if a value differs.
- **Stream commands.** For tasks that depend on the current window, `task` checks each complete command as it arrives. It can act before the model finishes its response and read the window again when it changes.

These measurements come from the previous release, `dsh-skydive@0.3.0`. Both tools completed two TodoMVC lists correctly on the same Mac using `deepseek-flash`. Each run used 10 native inputs. The difference was how often the model had to call a tool.

| TodoMVC | DSH built-in CUA | DSH-SkyDive |
| --- | ---: | ---: |
| Tool calls per list | 17 and 20 | 4 and 5 |
| Median time | 16.10 s | **6.07 s** |

Across four task types, the built-in tool and npm 0.3.0 each passed 3 of 8 trials. Including failed attempts, SkyDive had a longer median runtime. [See every result, failure and candidate retest](../BENCHMARK.md)

## Permissions and privacy

Actions default to preview. Request background execution explicitly. Deletion, sending, payment and system input require separate approval for each protected step. Even a preview may send window text to the model. In the source build, a planning task can add a screenshot when controls omit visual details. For text only, set `vision: false` and omit `screenOnly`. Stopping a task in DSH leaves completed actions in place.

[Tool reference](reference.md) · [Pointer and configuration](configuration.md) · [Install from source](installation.md#从源码安装) · [Contributing](https://github.com/howtomakeaname/dsh-cua-turbo/blob/main/CONTRIBUTING.md) · [Issues](https://github.com/howtomakeaname/dsh-cua-turbo/issues)

## Acknowledgments

Thanks to ChatGPT’s **SkyDive** and [Freefall](https://github.com/walidboulanouar/freefall) for inspiring how DSH CUA Turbo streams desktop actions.

## Usage restrictions

For research and education only. **Commercial use is prohibited.** Third-party projects and components remain subject to their respective licenses.
