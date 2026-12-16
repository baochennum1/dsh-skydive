import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluateTable, parseTable } from '../src/table.js'
import { run } from '../src/run.js'
import { fixture } from './fixture.js'
import { officeCase } from '../bench/office/tasks.js'

const data = ['Sales', 'Sku | Edition | State | Price | Cost', 'A | 2 | open | 1.1 | 0.2', 'B | 1 | open | 2.70 | 1.1',
  'C | 4 | closed | 8 | 3', 'C | 2 | open | 10 | 2', 'A | 1 | open | 15 | 1', 'D | 1 | open | 0 | 2']
const query = { latest: ['Sku', 'Edition'], where: [['State', 'open']], subtract: ['Price', 'Cost', 'Margin'],
  above: ['Margin', '0'], sort: ['Margin', 'desc'] }

test('version wins before filtering, then decimal subtraction, filtering, ordering and totals', () => {
  const table = parseTable(data)
  const result = evaluateTable(table, query)
  assert.equal(result.sourceCount, 6)
  assert.equal(result.retained, 4)
  assert.equal(result.count, 2)
  assert.deepEqual(result.rows.map(row => row[0]), ['B', 'A'])
  assert.deepEqual(result.sums, { Edition: '3', Price: '3.8', Cost: '1.3', Margin: '2.5' })
  assert.deepEqual(table, parseTable(data))
  const negative = evaluateTable(table, { ...query, above: ['Margin', '-3'], sort: ['Margin', 'asc'] })
  assert.equal(negative.rows[0].at(-1), '-2')
  assert.equal(negative.sums.Margin, '0.5')
})

test('refuses malformed rows, tied newest versions, nonnumeric arithmetic and invalid columns', () => {
  const table = parseTable(data)
  assert.equal(parseTable([...data, 'no columns']), undefined)
  assert.equal(parseTable(['A / A', '1 / 2']), undefined)
  assert.throws(() => evaluateTable(parseTable([...data, data[2]]), query), /Ambiguous/)
  for (const extra of [{ eval: 'test' }, { latest: ['Sku', 'Revision'] }, { where: { State: 'open' } },
    { sort: ['Sku', 'asc'] }, { sort: ['Price', 'other'] }, { subtract: ['Price', 'State', 'Sum'] },
    { subtract: ['Price', 'Cost', 'Price'] }, { above: ['Cost', '0.9999999'] }]) {
    assert.throws(() => evaluateTable(table, { ...query, ...extra }))
  }
})

test('table computations use only live complete AX state and never allow actions or stale input', async () => {
  const d = fixture()
  const read = patch => run({ op: 'observe', app: 'Fixture', ...patch }, d, new AbortController().signal)
  d.tree = data.map((text, id) => '- [' + id + '] AXTextArea valueWritable=true = "' + text + '" selection=unavailable').join('\n')
  const first = await read()
  assert.deepEqual(first.columns, ['Sku', 'Edition', 'State', 'Price', 'Cost'])
  const computed = await read({ table: query, frame: first.frame })
  assert.equal(computed.table.count, 2)
  assert.equal(computed.tree, undefined)
  d.tree += '\nupdated'
  await assert.rejects(read({ table: query, frame: first.frame }), /changed/)
  for (const patch of [{ op: 'act', plan: 'key cmd+s' }, { query: 'A' }, { vision: true }]) {
    await assert.rejects(read({ ...patch, table: query }), /unfiltered/)
  }
  d.tree += '\n- [99] AXSecureTextField focused'
  await assert.rejects(read({ table: query }), /protected/)
  assert.equal(d.calls.some(c => d.caps.methods.includes(c.method)), false)
})

test('both office datasets independently reconcile against every generated ledger and release list', () => {
  for (let i = 0; i < 4; i++) {
    const spec = officeCase('ledger', i)
    const result = evaluateTable(parseTable(spec.source.original), {
      latest: ['ID', 'Rev'], where: [['Region', i % 2 ? 'West' : 'East'], ['Status', 'OK']],
      subtract: ['Gross', 'Refund', 'Net'], above: ['Net', '0'], sort: ['Net', 'desc'],
    })
    assert.deepEqual(['IDs: ' + result.rows.map(r => r[0]).join(', '), 'Count: ' + result.count,
      ...['Gross', 'Refund', 'Net'].map(field => field + ': ' + result.sums[field]),
      'Largest: ' + result.rows[0][0]], spec.destination.expected.slice(2, 8))
    const list = officeCase('rollout', i)
    const selected = evaluateTable(parseTable(list.source.original),
      { where: [['Wave', i % 2 ? 'Green' : 'Blue'], ['Status', 'READY']] })
    assert.equal(selected.count, 3)
    assert.ok(selected.rows.every(r => list.destination.expected.some(b => b.name === r[3] && b.url === r[4])))
  }
})
