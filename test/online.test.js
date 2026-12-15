import assert from 'node:assert/strict'
import test from 'node:test'
import { score, summarize, report } from '../bench/online/report.js'
import { prompt, trial } from '../bench/online/cases.js'

test('receipts and claims cannot override the fixture, extra submissions or cross-tool calls', () => {
  const row = { group: 'flow', tools: ['cua_flow'], end: 'completed', claimed: true, verified: true }
  const state = { correct: true, attempts: 1, mistakes: 0 }
  assert.equal(score(row, state).success, true)
  for (const change of [{ correct: false }, { attempts: 2 }, { mistakes: 1 }]) {
    assert.equal(score(row, { ...state, ...change }).success, false)
  }
  assert.equal(score({ ...row, tools: ['cua_run_code'] }, state).success, false)
  const spec = trial('route', 1)
  for (const group of ['flow', 'builtin']) assert.ok(!prompt(spec, 'test', group).includes(spec.reference))
})

test('missing first input is excluded from latency, retained in success denominator', () => {
  const rows = [null, 100, 180].map(firstMs => ({ group: 'flow', firstMs, totalMs: 200, models: 3,
    tools: ['cua_flow'], claimed: true, success: !!firstMs, correct: !!firstMs }))
  const stats = summarize(rows).flow
  assert.deepEqual(stats.firstMs, { n: 2, median: 140, p90: 180 })
  assert.equal(stats.trials, 3)
  assert.equal(stats.successes, 2)
  assert.equal(stats.falseDone, 1)
  assert.throws(() => report('ROUTE {"repetitions":1}'), /Incomplete/)
})

test('both arms see the same request, without the current review code or the protected toggle state', () => {
  for (const task of ['form', 'prefs', 'keep', 'review']) {
    const spec = trial(task, 1, 'mixed')
    for (const group of ['builtin', 'flow']) {
      const message = prompt(spec, 'test', group)
      assert.ok(message.includes(spec.goal))
      assert.ok(message.includes(spec.until))
      assert.ok(!message.includes(spec.reference))
      assert.ok(!message.includes('alternate'))
    }
  }
})

test('the release suite retains all pairs, including incomplete attempts', () => {
  const lines = ['ROUTE {"suite":"release","repetitions":1}']
  for (const task of ['form', 'prefs', 'lookup', 'route', 'keep', 'review']) {
    for (const group of ['builtin', 'flow']) {
      lines.push('TRIAL ' + JSON.stringify({ group, task, pair: 1, tools: [], success: task !== 'keep' || group === 'flow' }))
    }
  }
  const data = report(lines.join('\n'))
  assert.equal(data.all.flow.trials, 6)
  assert.equal(data.all.builtin.successes, 5)
  assert.equal(data.pairedSuccess.flow.trials, 5)
})
