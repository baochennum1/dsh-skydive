import assert from 'node:assert/strict'
import test from 'node:test'
import { browserCase, gradeBrowser } from '../bench/scenarios/browser.js'
import { documentCase, gradeDocument } from '../bench/scenarios/documents.js'
import { guard } from '../bench/scenarios/host.js'

test('tabs require the original current pages, exact closures and the intended selection', () => {
  for (const i of [0, 1]) {
    const spec = browserCase('tabs', i)
    const open = spec.titles.map((_, k) => k).filter(k => !spec.expired.includes(k))
    const state = { open, active: spec.focus, unexpected: false }
    const grade = change => gradeBrowser(spec, { ...state, ...change })
    assert.equal(grade({}).correct, true)
    assert.equal(grade({ open: [...open, spec.expired[0]] }).correct, false)
    assert.equal(grade({ unexpected: true }).correct, false)
    assert.equal(grade({ active: null }).correct, false)
    const missing = grade({ open: [spec.focus] })
    assert.equal(missing.completed, 4)
    assert.equal(missing.preserved, false)
    assert.equal(missing.correct, false)
  }
})

test('the todo oracle checks each name, position and checkbox independently of the counter', () => {
  const spec = browserCase('todos', 1)
  const rows = spec.names.map((name, i) => ({ name, done: spec.done.includes(i) }))
  const correct = change => gradeBrowser(spec, { rows, all: true, onPage: true, editing: false, remaining: 2, ...change }).correct
  assert.equal(correct({}), true)
  for (const change of [{ rows: rows.toReversed() }, { rows: [...rows, rows[0]] },
    { rows: rows.map(r => ({ ...r, done: !r.done })) }, { all: false }, { onPage: false }, { editing: true }, { remaining: 0 }]) {
    assert.equal(correct(change), false)
  }
})

test('Calc requires live references and correct values without side edits', () => {
  const spec = documentCase('calc', 0)
  const cells = Object.fromEntries(spec.lines.flatMap((row, i) => row.map((v, j) =>
    ['ABCD'[j] + (i+1), typeof v === 'number' ? { number: v } : { text: v }])))
  const correct = (edits, sheets = ['Order']) => gradeDocument(spec, { cells: { ...cells, ...edits }, sheets }).correct
  assert.equal(correct({}), false)
  Object.assign(cells, {
    D2: { number: 91, formula: 'of:=[.C2]*[.B2]' },
    D3: { number: 105, formula: 'of:=PRODUCT([.B3];[.C3])' },
    D4: { number: 44, formula: 'of:=PRODUCT([.B4:.C4])' },
    D5: { number: 240, formula: 'of:=SUM([.D2:.D4])' },
  })
  assert.equal(correct({}), true)
  assert.equal(correct({ D5: { number: 240, formula: 'of:=[.D3]+[.D2]+[.D4]' } }), true)
  for (const edits of [{ D5: { number: 240 } }, { D2: { number: 91, formula: 'of:=7*13' } },
    { D4: { ...cells.D4, number: 3 } }, { D3: { ...cells.D2, number: 105 } },
    { A3: cells.A2 }, { C4: { ...cells.C4, formula: 'of:=4' } }, { E6: { text: 'extra' } }]) {
    assert.equal(correct(edits), false)
  }
  assert.equal(correct({}, ['Order', 'Copy']), false)
})

test('the saved deck must contain only the required pages, with the original text in order', () => {
  for (const i of [0, 1]) {
    const spec = documentCase('slides', i)
    const pages = spec.labels.map((label, k) => [label, 'Card ' + (k + 1)])
    const target = spec.order.map(k => pages[k])
    const grade = pages => gradeDocument(spec, { pages })
    assert.equal(grade(target).correct, true)
    assert.equal(grade(pages).correct, false)
    assert.equal(grade([...target, pages[spec.labels.indexOf('Internal')]]).correct, false)
    const reordered = grade(target.toReversed())
    assert.equal(reordered.preserved, true)
    assert.equal(reordered.correct, false)
    assert.equal(grade(target.with(1, [target[1][0], 'Card 99'])).preserved, false)
  }
})

test('the scenario runner limits observation and input to the assigned process and current snapshot', () => {
  const agent = {}
  const trial = { agent, app: { selector: '123' }, row: { task: 'tabs', group: 'flow', tools: [] },
    handles: new Set(['app']), states: new Map([['app', { windowId: 'w', snapshotId: 's' }]]) }
  const call = (name, args, owner = agent) => guard({ name, agent: owner, arguments: args }, trial)
  const input = (method, params) => call('cua', { method, params: { appHandle: 'app', ...params } })
  assert.equal(call('cua_flow', { app: '123', op: 'observe' }), undefined)
  for (const args of [{ app: '456' }, { mode: 'drive' }, { vision: true }, { screenOnly: true }, { op: 'apps' }]) {
    assert.ok(call('cua_flow', { app: '123', op: 'observe', ...args }))
  }
  assert.ok(call('cua_flow', { app: '123', op: 'observe' }, {}))
  assert.ok(call('cua_run_code', { code: '' }))
  assert.ok(input('getState', { appHandle: 'other' }))
  assert.ok(input('screenshot', {}))
  assert.ok(input('click', { useSystemInput: true }))
  assert.ok(input('click', { windowId: 'other' }))
  assert.ok(input('click', { snapshotId: 'old' }))
  assert.equal(input('click', { snapshotId: 's', windowId: 'w' }), undefined)
  assert.equal(input('pressKey', { key: 'w', modifiers: ['command'] }), undefined)
  assert.ok(input('pressKey', { key: 'w', modifiers: ['command', 'shift'] }))
  assert.ok(input('pressKey', { key: 'w', modifiers: ['bogus'] }))
  assert.ok(input('typeText', { text: 'anything' }))
  trial.row.task = 'calc'
  assert.equal(input('typeText', { text: '=SUM(D2:D4)' }), undefined)
  assert.ok(input('typeText', { text: '=WEBSERVICE(A1)' }))
  assert.equal(input('pressKey', { key: 's', modifiers: ['command'] }), undefined)
  assert.ok(input('pressKey', { key: 's', modifiers: ['command','shift'] }))
})
