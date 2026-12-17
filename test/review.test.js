import assert from 'node:assert/strict'
import test from 'node:test'
import { run } from '../src/run.js'
import { compile } from '../src/workflow.js'
import { fixture, finish, output } from './fixture.js'

const execute = (d, options, signal = AbortSignal.timeout(3000)) =>
  run(compile({ op: 'act', app: 'Test', mode: 'background', ...options }), d, signal)
const inputs = d => d.calls.filter(c => d.caps.methods.includes(c.method))

test('classify resolved controls, menu mnemonics, icons and shortcuts before any input', async () => {
  for (const [row, plan, risk] of [
    ['AXButton "移到废纸篓"', 'invoke 4', 'destructive'],
    ['AXMenuItem "清空回收站(E)"', 'find 回收站', 'destructive'],
    ['AXButton "永久刪除"', 'click 4', 'destructive'],
    ['AXButton "Ｄｅ\u200blete"', 'invoke 4', 'destructive'],
    ['AXMenuItem "&Delete…"', 'invoke 4', 'destructive'],
    ['AXButton "🗑️"', 'invoke 4', 'destructive'],
    ['AXButton actions=["Press"]', 'click 4', 'unknown-target'],
    ['AXButton "..." actions=["Press"] help="deleteAccount"', 'click 4', 'destructive'],
    ['AXButton "确定"', 'invoke 4', 'confirmation'],
    ['AXButton "YES"', 'find YES', 'confirmation'],
    ['AXButton "确认付款"', 'invoke 4', 'sensitive'],
    ['AXButton "Grant access"', 'click 4', 'sensitive'],
    ['AXButton "发布"', 'invoke 4', 'sensitive'],
    ['AXButton "Save"', 'key cmd+shift+delete', 'destructive'],
    ['', 'key shift+forwarddelete', 'destructive'],
    ['', 'key backspace', 'destructive'],
    ['', 'key ctrl+shift+a', 'shortcut'],
    ['', 'key d', 'shortcut'],
    ['', 'click 120 200', 'unknown-target'],
    ['', 'paste-json "abc\\u2028"', 'multiline'],
  ]) {
    const d = fixture()
    if (row) d.tree += '\n- [4] ' + row
    const preview = await execute(d, { mode: 'preview', plan })
    assert.equal(preview.trace[0].approval, true, plan + row)
    assert.equal(preview.trace[0].risk, risk, plan + row)
    assert.equal(d.approvals.length, 0)
    let review
    d.approve = async question => { review = question; return false }
    await assert.rejects(execute(d, { plan: plan + '\nfind Increment' }), /denied/)
    assert.equal(review?.risk, risk)
    assert.equal(inputs(d).length, 0)
  }
})

test('ordinary navigation, cancellation and unrelated destructive controls do not prompt', async () => {
  for (const plan of ['find Cancel', 'invoke 1', 'key right', 'key cmd+f', 'key ctrl+shift+tab']) {
    const d = fixture()
    d.tree += '\n- [4] AXButton "Cancel" actions=["Press","Delete"]\n- [5] AXButton "Delete"'
    await execute(d, { plan })
    assert.deepEqual(d.approvals, [])
    assert.equal(inputs(d).length, 1)
  }
})

test('a planning grant is never consent to delete and a denial closes the stream', async () => {
  const d = fixture()
  d.tree += '\n- [4] AXButton "删除项目"'
  let closed = false
  d.plan = async function* () {
    try { yield output('find 删除项目\nfind Increment\n'); yield finish }
    finally { closed = true }
  }
  d.approve = async q => { d.approvals.push(q); return !!q.goal }
  await assert.rejects(execute(d, { op: 'task', goal: 'Review old items' }), /denied/)
  assert.equal(closed, true)
  assert.equal(d.approvals.length, 2)
  assert.equal(d.approvals[1].risk, 'destructive')
  assert.deepEqual(inputs(d), [])
})

test('shortcut tasks and compiled submits require real consent to the exact current target', async () => {
  for (const args of [{ op: 'task', goal: '点击“清空”' }, { op: 'apply', submit: '清空' }]) {
    const d = fixture()
    d.tree += '\n- [4] AXButton "清空"'
    d.approve = async () => 'yes'
    await assert.rejects(execute(d, args), /denied/)
    d.approve = async () => { d.tree += '\nselection changed'; return true }
    await assert.rejects(execute(d, args), /changed/)
    assert.deepEqual(inputs(d), [])
  }
})

test('each action requires fresh consent and denial prevents the next input', async () => {
  const d = fixture(), pending = Promise.withResolvers(), asked = Promise.withResolvers()
  d.approve = async q => {
    d.approvals.push(q)
    if (d.approvals.length === 1) return true
    asked.resolve()
    return pending.promise
  }
  const run = execute(d, { plan: 'key delete\nkey enter\nfind Increment' })
  await asked.promise
  assert.deepEqual(inputs(d).map(c => c.params.key), ['delete'])
  pending.resolve(false)
  await assert.rejects(run, /denied/)
  assert.equal(inputs(d).length, 1)
})

test('a destructive sheet with an innocuous action label still pauses, Cancel stays available', async () => {
  const d = fixture()
  d.tree = '- AXSheet\n  - AXStaticText "These files will be moved to Trash"\n  - [1] AXButton "Go"\n  - [2] AXButton "Cancel"'
  d.approve = async () => false
  await assert.rejects(execute(d, { plan: 'find Go' }), /denied/)
  await execute(d, { plan: 'find Cancel' })
  assert.deepEqual(inputs(d).map(c => c.params.elementId), ['2'])
})

test('an unavailable reviewer stops before input, even for an explicit destructive plan', async () => {
  const d = fixture()
  delete d.approve
  await assert.rejects(execute(d, { plan: 'key cmd+delete' }), /Approval denied or unavailable/)
  assert.deepEqual(inputs(d), [])
})
