# <img src="../icon.svg" alt="" width="30" height="30"> DSH Skydive

**Speed up multi-step computer use in DeepSeek Harness.** Skydive adds the `cua_flow` tool to DSH. It can start executing commands while the model is still generating the next steps, or fill, submit and verify a form in one tool call.

[简体中文](../README.md) · [npm](https://www.npmjs.com/package/dsh-skydive) · [Benchmarks](../BENCHMARK.md) · [Issues](https://github.com/howtomakeaname/dsh-skydive/issues)

[![Median time to first input across six trials per tool fell from 5.11 seconds with DSH's built-in tool to 3.34 seconds with the development version of Skydive, a 34.7% reduction.](assets/first-input.en.svg)](../BENCHMARK.md)

In our [Writer and Chrome trials](../BENCHMARK.md), the development build cut median time to first input by **1.77 seconds**. Median top-level tool calls fell from **34 to 17**. On the three pairs where both tools passed, median end-to-end time fell by 0.52 seconds.

## Quick start

Tested with DSH 0.3.0-rc.2 and Node.js 22 on macOS with Apple silicon. Skydive uses DSH's model, computer control service and approval flow. No separate server is required.

### Install in DSH Web

```sh
dsh plugin --profile web add \
  dsh-skydive@0.2.0
```

If `dsh` is missing from your PATH, use `"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"` on macOS. Restart Web, enable Computer Use under Plugins and grant DSH Accessibility access. Start a new conversation and try a read-only check.

> Run status with cua_flow. Tell me whether the desktop is locked and which transport is available. Don't open apps or send input.

Check that `caps.sessionLocked` is `false`. The `transport` field identifies the active route.

### Choose a version

| Version | Features |
| --- | --- |
| [npm 0.2.0](https://www.npmjs.com/package/dsh-skydive) | Streaming plans, forms, toggles, individual bookmark edits, line replacements and optional voice input |
| [Source build](installation.md#选择版本) | Also supports repeated dialogs, table calculations, whole-document text replacement and pointer overlay status |

**DSH Desktop** manages plugins separately. Build the archive below and install it using the desktop plugin manager.

<details>
<summary>Build and install from source</summary>

Use Node.js 22 or later. Keep one version per profile. To switch versions in Web, remove the previous installation with `dsh plugin --profile web remove dsh-skydive`.

```sh
git clone https://github.com/howtomakeaname/dsh-skydive.git
cd dsh-skydive
npm test
archive="$(npm pack --silent)"
printf '%s\n' "$PWD/$archive"
```

For Desktop, select the file printed above. For Web, continue in the same terminal.

```sh
dsh plugin --profile web add "$PWD/$archive"
```

The checkout and published package may share a version number. Include `git rev-parse --short HEAD` when reporting a source build issue.

</details>

## Edit a bookmark in one call

Open a test folder in Chrome's bookmark manager. It should contain one bookmark named “Project draft” and none named “Project docs”. Ask DSH to preview the edit.

> Use cua_flow to rename “Project draft” to “Project docs”. Keep the URL unchanged, save once, and check the new name in the list. Show me the plan and wait for confirmation.

Once the window and plan look right, ask DSH to run it in the background. When the labels are known, the model can submit the entire edit as one `apply` call. The example below uses English labels. Check the actual labels in your version of Chrome.

```json
{
  "op": "apply",
  "app": "Google Chrome",
  "mode": "background",
  "menu": "Project draft",
  "path": ["Edit"],
  "fields": [["Name", "Project docs"]],
  "submit": "Save",
  "until": "Project docs"
}
```

Skydive reads the field back before saving. The `until` condition checks for the new title in the list. To verify the URL separately, reopen the dialog, read the URL and cancel. If several windows are visible, use `windows` to select one and pass its `windowId` on subsequent calls.

## Where the time goes

| Task | Operation | How it reduces waiting |
| --- | --- | --- |
| Edit known fields or toggles | `apply` | Bundle navigation, changes, submission and checks into a single tool call |
| Run a fixed sequence | `act` | Submit clicks, scrolls and shortcuts together |
| Adapt to a new screen | `task` | Validate and execute complete commands while the model generates later steps |
| Wait for a confirmation | `observe`, `watch` | Read once, then wait for a change or expected text without repeatedly asking the model |

### Cross-app example

On a source build, try this with a plain-text Writer checklist and a Chrome folder containing the corresponding bookmarks.

> Read the three entries marked “Review” in Writer. Use cua_flow to inspect their URLs in Chrome as a batch. Cancel each dialog without changing the bookmark. Return to Writer, fill in the actual URLs and the mismatch count, then save once. Leave all other rows alone.

Each call targets a single window. The model can read Writer, group up to six Chrome dialogs into one `apply.items` call, then return to Writer to update the document. After an interruption, inspect `completed` before resuming. See the [batch and table examples](usage.md).

### Voice input

The optional [voice panel](voice.md) transcribes Mandarin or English on the Mac. Review each transcript before confirming it. Some short requests can be parsed locally without a planning call. Voice is off by default and requires macOS 26 and Apple command line tools.

## Speed and accuracy

We compared DSH's built-in `cua_run_code` with [Skydive at 14239f1](https://github.com/howtomakeaname/dsh-skydive/commit/14239f1) on the same Mac using `deepseek-flash`. Each tool ran two datasets for each of three tasks, alternating order. The model chose its own steps.

| Metric | DSH built-in | Skydive |
| --- | ---: | ---: |
| Median time to first input | 5.11 s | 3.34 s |
| Median top-level tool calls | 34 | 17 |
| Median turn time, all attempts | 24.15 s | 16.07 s |
| Median turn time, both passed | 20.70 s | 20.18 s |
| Correct saved contents | 4/6 | 6/6 |
| Strict passes | 3/6 | 6/6 |

We checked saved ODT documents and Chrome bookmark files independently. A strict pass also required the assigned tool, the expected save count, no unrelated edits and a normal finish within budget.

Median turn time fell by 33.4% including failures and retries. On the three pairs where both passed, the reduction was **2.5%**. Skydive saved 15.8 seconds on reconciliation but took 2.2 seconds longer on migration and 2.6 seconds longer on URL auditing.

The model did not batch bookmark dialogs in these trials. In a [separate experiment with batching guidance](../BENCHMARK.md#提供批量用法后), both tools passed 3/3. Median turn time was 24.92 s for the built-in tool and 9.64 s for Skydive. The prompts differed between experiments, so the results are reported separately.

<details>
<summary>Inspect timings for your own task</summary>

Ask in the same DSH conversation.

> Run history with cua_flow. List the operation, status, time to first input and total duration for recent calls. Check how much time went to observation, planning and approvals. Don't repeat any actions.

The standard preset retains up to 20 recent calls for the current agent. Times are in milliseconds. If several consecutive `act` calls update known fields in one window, try combining them into a single `apply` call.

`firstInputMs` starts when the plugin runs and is null for calls without input. The benchmark clock starts when the user submits the request, so it includes the time the model spends before calling the tool.

</details>

## Permissions and recovery

- **Execution.** Omit `mode` to preview. Use `background` for an authorized window. System input requires `drive` and is subject to DSH approval.
- **Pointer.** Background input usually leaves your physical pointer in place. DSH can show a virtual pointer. Keyboard shortcuts and pastes do not produce a trail.
- **Privacy.** Even a preview can send window text to the model. Screenshots require opt-in. Voice audio stays on the Mac, but confirmed text can enter the model context.
- **Interruptions.** Use DSH's stop button. Inspect the window before resuming because previously dispatched actions may already have taken effect.

## Development

Run `npm test` with Node.js 22 or later. The offline suite checks execution, examples, benchmark records and package contents. Desktop runs and live-model benchmarks are separate.

Detailed guides in Chinese cover [configuration](configuration.md), [tool parameters](reference.md), [reproducing the benchmark](https://github.com/howtomakeaname/dsh-skydive/blob/main/bench/README.md) and [contributing](https://github.com/howtomakeaname/dsh-skydive/blob/main/CONTRIBUTING.md).

## Acknowledgments

Thanks to ChatGPT’s **SkyDive** and [Freefall](https://github.com/walidboulanouar/freefall) for inspiring how DSH Skydive streams desktop actions.

## Usage restrictions

**DSH Skydive is for research and educational purposes only. Commercial use is prohibited.** Third-party projects and components remain subject to their respective licenses.
