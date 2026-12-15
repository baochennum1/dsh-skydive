import test from 'node:test'
import assert from 'node:assert/strict'
import { checkDocument, dataFor, request, verify } from '../bench/apps/tasks.js'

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
