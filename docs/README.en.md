# <img src="../icon.svg" alt="" width="28" height="28"> DSH Skydive

Streaming computer use for DeepSeek Harness. Describe a task in an authorized window and let the model carry it out in the background, then check the result.

[简体中文](../README.md) · [npm](https://www.npmjs.com/package/dsh-skydive) · [Benchmarks](../BENCHMARK.md) · [Issues](https://github.com/howtomakeaname/dsh-skydive/issues)

## Install

Tested with DSH 0.3.0-rc.2, Node.js 22 and macOS on Apple silicon. Enable Computer Use in DSH and grant Accessibility access.

```sh
dsh plugin --profile web add \
  dsh-skydive@0.2.0
```

If `dsh` is missing from your PATH on macOS, use `"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"` instead. Restart DSH Web, start a new session and try this prompt.

> Use cua_flow to check status. Report whether the desktop is locked and which transport is available. Don't open apps or send input.

**Desktop users** can install the local archive through the desktop plugin manager. The Web and Desktop profiles are independent.

## Try a form edit

A single `apply` call can open a dialog, fill fields, submit once and check for a confirmation. Use the labels from your window in place of the example below.

```json
{
  "op": "apply",
  "app": "Projects",
  "mode": "background",
  "fields": [["Owner", "Mira"]],
  "submit": "Save",
  "until": "Changes saved"
}
```

Omit `mode` to preview. Specify `background` for an authorized window. Choose a receipt that appears only after success. Acknowledged input alone does not prove persistence. Inspect the current state before retrying after an interruption.

Use `observe` to inspect a window, `watch` to wait for a change and `act` for fixed steps. When the next action depends on the current screen, `task` can validate and run each complete instruction as the model streams it.

DSH controls permissions. Window text can enter the model context even in preview. Screenshots require explicit opt-in. Keyboard shortcuts and pastes do not produce a virtual pointer trail. The optional voice panel requires macOS 26 and Apple command line tools.

## Try the development version

The npm release predates batch dialogs, exact table calculations and native overlay status reporting. To try them, build from a checkout using Node.js 22 or later.

```sh
git clone https://github.com/howtomakeaname/dsh-skydive.git
cd dsh-skydive
npm test
archive="$(npm pack --silent)"
dsh plugin --profile web add "$PWD/$archive"
```

Keep one version per profile. Remove a prior Web install with `dsh plugin --profile web remove dsh-skydive` before switching versions.

## Desktop results

In six natural-language trials per tool, the development version passed 6/6 and DSH's built-in tool passed 3/6. On the three pairs where both passed, median turn time was 20.18 s for Skydive and 20.70 s for the built-in tool. Skydive was faster on reconciliation and slower on both other tasks. The sample is small.

[Results and limitations](../BENCHMARK.md) · [Examples](usage.md) · [Tool reference](reference.md) · [Voice](voice.md) · [Configuration](configuration.md) — detailed guides are in Chinese.
