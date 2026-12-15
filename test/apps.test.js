import test from 'node:test'
import assert from 'node:assert/strict'
import { checkDocument, dataFor, promptMode, request, verify } from '../bench/apps/tasks.js'

function withEnv(values, run) {
  const saved = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]))
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  try { return run() } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
}

test('Writer scoring checks the entire saved report and keeps input data outside the question', () => {
  const spec = dataFor('writer', 1)
  const xml = lines => lines.map(v => '<text:p text:style-name="Normal">'+v+'</text:p>').join('')
  assert.equal(checkDocument(xml(spec.expected), spec.expected), true)
  for (const lines of [spec.original, spec.expected.slice(0, -1), [...spec.expected, ''], spec.expected.toReversed()]) {
    assert.equal(checkDocument(xml(lines), spec.expected), false)
  }
  for (const group of ['builtin', 'flow']) {
    const prompt = request(spec, { name: 'LibreOffice', selector: '123' }, group)
    assert.ok(!prompt.includes(spec.expected[1]))
    assert.ok(!prompt.includes(spec.expected[4]))
  }
})

test('Chrome appearance check requires all three settings and the unchanged fourth', () => {
  const tree = ['显示“主页”按钮', '显示书签栏', '在书签栏中显示标签页分组', '在使用 ⌘Q 退出前，先显示警告']
    .map((label, i) => 'AXCheckBox "' + label + '" = "' + Number(i !== 2) + '"')
  const pass = rows => verify({ task: 'settings' }, {}, rows.join('\n'))
  assert.equal(pass(tree), true)
  for (const i of tree.keys()) assert.equal(pass(tree.toSpliced(i, 1)), false)
  assert.equal(pass(tree.map(row => row.replace('= "0"', '= "1"'))), false)
})

test('natural prompt group is opt-in and leaves the standard and workflow prompts intact', () => {
  const spec = dataFor('writer', 0)
  const app = { name: 'LibreOffice', selector: '123' }
  withEnv({ FLOW_NATURAL: undefined, FLOW_WORKFLOW: undefined }, () => {
    assert.equal(promptMode(), 'standard')
    assert.ok(request(spec, app, 'flow').includes('一次 act'))
    assert.ok(request(spec, app, 'builtin').includes('cua.getApp'))
    assert.ok(!request(spec, app, 'flow').includes('一次 apply'))
  })
  withEnv({ FLOW_NATURAL: undefined, FLOW_WORKFLOW: '1' }, () => {
    assert.equal(promptMode(), 'workflow')
    assert.ok(request(spec, app, 'flow').includes('一次 apply'))
    assert.ok(request(spec, app, 'builtin').includes('cua.getApp'))
  })
  withEnv({ FLOW_NATURAL: '1', FLOW_WORKFLOW: '0' }, () => {
    assert.equal(promptMode(), 'natural')
    for (const group of ['flow', 'builtin']) {
      assert.ok(!request(spec, app, group).includes('一次 act'))
      assert.ok(!request(spec, app, group).includes('一次 apply'))
    }
  })
  withEnv({ FLOW_NATURAL: '1', FLOW_WORKFLOW: '1' }, () => {
    assert.equal(promptMode(), 'natural', 'natural takes precedence over the workflow switch')
    assert.ok(!request(spec, app, 'flow').includes('apply'))
  })
})

test('natural prompts give both arms only the shared goal and boundary plus their allowed tool', () => {
  const app = { name: 'LibreOffice', selector: '123' }
  const hints = ['cua.getApp', 'pressKey', 'await ', 'mode=background', 'app=', 'replace-lines', 'replacements',
    'observe', 'apply', '一次 act', 'fill ', 'uncheck', 'rounds=', 'until', 'plan', 'query=', 'find ']
  withEnv({ FLOW_NATURAL: '1', FLOW_WORKFLOW: undefined }, () => {
    for (const [i, task] of ['writer', 'settings', 'bookmarks'].entries()) {
      const spec = dataFor(task, i)
      const flow = request(spec, app, 'flow')
      const builtin = request(spec, app, 'builtin')
      const normalized = text => text.replaceAll('cua_flow', '<tool>').replaceAll('cua_run_code', '<tool>')
      assert.equal(normalized(flow), normalized(builtin), task + ': arms differ beyond the allowed tool')
      for (const message of [flow, builtin]) {
        assert.ok(message.includes(spec.goal))
        assert.ok(message.includes(app.name) && message.includes(app.selector))
        assert.ok(message.includes('必须后台操作'))
        for (const hint of hints) assert.ok(!message.includes(hint), task + ': natural prompt contains hint ' + hint)
      }
      assert.ok(flow.includes('仅允许使用 cua_flow'))
      assert.ok(builtin.includes('仅允许使用 cua_run_code'))
      assert.ok(!flow.includes('cua_run_code'))
      assert.ok(!builtin.includes('cua_flow'))
      if (task === 'writer') {
        for (const message of [flow, builtin]) {
          assert.ok(!message.includes(spec.expected[1]))
          assert.ok(!message.includes(spec.expected[4]))
          assert.ok(!message.includes('Status: Reviewed'))
        }
      }
    }
  })
})
