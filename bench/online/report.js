import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { suites } from './cases.js'

export function score(row, { correct, attempts, mistakes }) {
  const assigned = row.group === 'flow' ? 'cua_flow' : 'cua_run_code'
  const adherent = row.tools.length > 0 && row.tools.every(t => t === assigned)
  return { correct, attempts, mistakes, adherent,
    success: !row.interruption && correct === true && attempts === (row.requiredSaves ?? 1) &&
      mistakes === 0 && adherent && row.end === 'completed' }
}

function timing(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b)
  const n = sorted.length
  return { n, median: n ? (sorted[(n - 1) >> 1] + sorted[n >> 1]) / 2 : null,
    p90: sorted[Math.ceil(.9 * n) - 1] ?? null }
}

function counts(rows, key) {
  const entries = new Map()
  for (const row of rows) for (const value of row[key] ?? []) entries.set(value, (entries.get(value) ?? 0) + 1)
  return Object.fromEntries(entries)
}

export function summarize(rows) {
  const hasOps = rows.some(r => Array.isArray(r.ops))
  return Object.fromEntries(['builtin', 'flow'].map(group => {
    const data = rows.filter(r => r.group === group)
    const count = fn => data.filter(fn).length
    return [group, { trials: data.length, successes: count(r => r.success),
      verified: count(r => r.success && r.verified && r.claimed),
      falseDone: count(r => r.claimed && !r.correct), mistakes: count(r => r.mistakes),
      firstMs: timing(data.map(r => r.firstMs)), totalMs: timing(data.map(r => r.totalMs)),
      tools: timing(data.map(r => r.tools.length)), models: timing(data.map(r => r.models)),
      ...(hasOps ? { ops: counts(data, 'ops'), plans: timing(data.map(r => r.plans)) } : {}),
      ...(data.some(r => r.requiredSaves !== undefined) ? { disk: {
        correct: count(r => r.correct), completed: data.reduce((n, r) => n + r.completed, 0),
        required: data.reduce((n, r) => n + r.required, 0),
        sourceChanged: count(r => !r.sourceIntact), otherItemsChanged: count(r => !r.preserved),
      } } : {}),
      ...(data.some(r => r.interruption) ? { interruptions: count(r => r.interruption) } : {}),
      ...(data.some(r => r.workflows) ? { workflows: counts(data, 'workflows') } : {}),
      ...(data.some(r => Number.isInteger(r.pointerEvents)) ? {
        pointerEvents: data.reduce((n, r) => n + (r.pointerEvents ?? 0), 0),
      } : {}),
      ...(data.some(r => r.actionModes) ? { actionModes: counts(data, 'actionModes') } : {}) }]
  }))
}

// Treat the log as evidence to check, not an authoritative scorecard.
function checkTrial(row) {
  const id = [row.task, row.pair, row.group].join('/')
  const check = (valid, key) => assert.ok(valid, id + ': invalid ' + key)
  const count = value => Number.isSafeInteger(value) && value >= 0
  check(Array.isArray(row.tools) && row.tools.every(t => typeof t === 'string'), 'tools')
  check(Array.isArray(row.inputs) && row.inputs.every(t => typeof t === 'string'), 'inputs')
  check(count(row.totalMs), 'totalMs')
  check(row.inputs.length ? count(row.firstMs) && row.firstMs <= row.totalMs : row.firstMs === null, 'firstMs')
  if (row.firstReceiptMs != null) {
    check(count(row.firstReceiptMs) && row.firstMs !== null &&
      row.firstMs <= row.firstReceiptMs && row.firstReceiptMs <= row.totalMs, 'firstReceiptMs')
  }
  check(typeof row.correct === 'boolean' && typeof row.end === 'string', 'verdict')
  check(count(row.attempts) && count(row.mistakes), 'attempts or mistakes')
  if (row.evidence) check(row.evidence.correct === row.correct, 'evidence')
  if (row.requiredSaves !== undefined) {
    check(count(row.requiredSaves) && row.requiredSaves > 0, 'requiredSaves')
    check(count(row.completed) && count(row.required) && row.completed <= row.required, 'completion count')
    check(!row.correct || (row.sourceIntact && row.preserved && row.completed === row.required), 'disk verdict')
  }
  const computed = score(row, row)
  check(row.adherent === computed.adherent, 'tool adherence')
  check(row.success === computed.success && (!row.success || row.inputs.length > 0), 'success')
}

export function report(log) {
  const records = key => log.split('\n').filter(s => s.startsWith(key + ' ')).map(s => JSON.parse(s.slice(key.length)))
  const routes = records('ROUTE')
  assert.equal(routes.length, 1)
  const [route] = routes
  assert.ok(Number.isSafeInteger(route.repetitions) && route.repetitions > 0, 'Invalid repetitions')
  const tasks = route.tasks ?? suites[route.suite ?? 'stream']
  assert.ok(Array.isArray(tasks) && tasks.length > 0, 'Missing suite tasks')
  assert.ok(tasks.every(t => typeof t === 'string' && t.trim()) && new Set(tasks).size === tasks.length,
    'Invalid or duplicate tasks')
  const groups = route.groups ?? ['builtin', 'flow']
  assert.ok(Array.isArray(groups) && groups.length > 0 && groups.every(group => ['builtin', 'flow'].includes(group)),
    'Invalid run groups')
  assert.equal(new Set(groups).size, groups.length, 'Duplicate run groups')
  const rows = records('TRIAL')
  const paired = []
  const pairedCorrect = []
  assert.equal(rows.length, route.repetitions * tasks.length * groups.length, 'Incomplete run')
  rows.forEach(checkTrial)
  for (let i = 1; i <= route.repetitions; i++) {
    for (const task of tasks) {
      const pair = rows.filter(r => r.pair === i && r.task === task)
      assert.deepEqual(pair.map(r => r.group).sort(), [...groups].sort())
      if (pair.every(r => r.correct && !r.interruption)) pairedCorrect.push(...pair)
      if (groups.length === 2 && pair.every(r => r.success)) paired.push(...pair)
    }
  }
  return { route, all: summarize(rows), pairedSuccess: summarize(paired),
    ...(route.suite === 'office' && groups.length === 2 ? { pairedCorrect: summarize(pairedCorrect) } : {}),
    byTask: Object.fromEntries(tasks.map(t => [t, summarize(rows.filter(r => r.task === t))])), rows }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(report(readFileSync(0, 'utf8')), null, 2))
}
