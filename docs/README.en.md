# <img src="../icon.svg" alt="" width="30" height="30"> DSH Skydive

**Faster computer use for DeepSeek Harness.** Fill a form, save it and verify the result in one tool call. When the screen changes, Skydive can execute a validated step while the model generates the next one.

[中文](../README.md)　·　[Install](installation.md)　·　[Examples](usage.md)　·　[Benchmarks](../BENCHMARK.md)

> Read the manifest. Migrate only the bookmarks marked ready for this batch. Record the old and new URL IDs in the handover document and leave every other entry untouched.

[![One three-window trial. Read the manifest in Writer, update four Chrome bookmarks and save the report. All nine checks passed in 43.15 seconds.](assets/handover.en.svg)](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/office/extended.md)

The diagram follows one of four bookmarks. Each tick is a recorded input from this run. **8× is the playback speed.** [See all results, including failures](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/office/extended.md)

## Quick start

Install the [npm package](https://www.npmjs.com/package/dsh-skydive) in DSH Web with a model already configured. Tested on Apple silicon with DSH 0.3.0-rc.2 and Node.js 22.

```sh
dsh plugin --profile web add \
  dsh-skydive@0.2.0
```

Restart DSH Web, enable computer use on the plugins page and grant DSH Accessibility access on macOS. Open a fresh session and check the connection.

> Call status with cua_flow. Report the current transport and desktop lock state. Do not open an app or send input.

Once `caps.sessionLocked` is `false`, try an edit in a test window.

> In Chrome Bookmark Manager, rename the only “Project draft” bookmark to “Project docs”. Keep the URL. Preview first. After I confirm, save once in the background and verify the new title in the list.

**DSH Desktop** installs a local archive through its own plugin manager. Batch dialogs, table calculations and the cross-app benchmarks use source builds. [Versions and installation](installation.md#选择版本)

<details>
<summary>Build a local archive</summary>

```sh
git clone https://github.com/howtomakeaname/dsh-skydive.git
cd dsh-skydive
npm test
archive="$(npm pack --silent)"
printf '%s\n' "$PWD/$archive"
```

Select the printed path in Desktop. For Web, run `dsh plugin --profile web add "$PWD/$archive"` in the same shell. Remove the previous version before switching builds in the same profile.

</details>

## Where the time goes

**Batch known changes.** In the bookmark example, `apply` opens the menu, finds the field, edits it, checks the new value and saves within a single call. If the value does not match, it stops before saving. Source builds support up to six similar dialogs in one `items` batch. [Examples](usage.md)

**Stream dynamic tasks.** Give `task` the goal and boundaries. Skydive validates each complete command as it arrives, refreshes controls when the window changes and stops on the requested confirmation. [Tool reference](reference.md)

## Speed and accuracy

These independent experiments used the official `deepseek-flash` route in DSH with its built-in `cua_run_code` and development builds of `cua_flow`. Success was measured from application state or saved files.

| Task | Built-in | Skydive | End-to-end time on shared successes |
| --- | ---: | ---: | --- |
| [Forms, search and review](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/interaction/README.md) | 6/9 | 9/9 | Faster in 4/6 pairs, median **1.39 s faster** |
| [Two-window office work](../BENCHMARK.md#自然语言请求) | 3/6 | 6/6 | Faster in 1/3 pairs, median **2.22 s slower** |
| [Three-window handovers and audits](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/office/extended.md) | 1/4 | 3/4 | No shared successes to compare |

On the short tasks, the first visible change came **0.70 s earlier** and end-to-end time fell **27.9%**, using medians of within-pair differences and percentages. Longer tasks still showed repeated clicks, duplicate saves and confusion between similar names. The latest source build failed both handover-only reruns. Review targets before batch edits. [Methods, versions and reruns](../BENCHMARK.md)

## Controls

- **Execution.** Omitting the mode previews actions. Request `background` explicitly. System input requires `drive` and approval. Preview can expose window text to the model. Screenshots are opt-in. [Privacy](reference.md#模式与隐私)
- **Pointer and voice.** Background input usually leaves the physical mouse in place. DSH can draw a [virtual pointer](configuration.md#虚拟指针). The optional [local macOS voice panel](voice.md) waits for transcript confirmation.
- **Recovery.** Stop from DSH. Completed inputs are not rolled back. [Check the current state](reference.md#回执与恢复) before resuming.

[Contributing](https://github.com/howtomakeaname/dsh-skydive/blob/main/CONTRIBUTING.md)　·　[Configuration](configuration.md)　·　[Issues](https://github.com/howtomakeaname/dsh-skydive/issues)

## Acknowledgments

Thanks to ChatGPT’s **SkyDive** and [Freefall](https://github.com/walidboulanouar/freefall) for inspiring how DSH Skydive streams desktop actions.

## Usage restrictions

**DSH Skydive is for research and educational purposes only. Commercial use is prohibited.** Third-party projects and components remain subject to their respective licenses.
