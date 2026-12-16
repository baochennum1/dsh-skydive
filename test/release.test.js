import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { validate } from '../src/run.js'
import { validateVoice } from '../src/voice/session.js'
import { compile } from '../src/workflow.js'
import { name } from '../src/plugin.js'
import { report, score } from '../bench/online/report.js'

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')

test('package identity, DSH patch and install instructions agree', () => {
  const manifest = JSON.parse(read('package.json'))
  assert.equal(manifest.name, name)
  assert.ok(read(manifest.dsh.bundle.patch).includes('name: ' + name))
  assert.ok(read('README.md').includes(name + '@' + manifest.version))
  assert.ok(!manifest.files.includes('bench'))
  assert.equal(manifest.publishConfig.registry, 'https://registry.npmjs.org/')
})

test('published benchmark reports recompute from every recorded trial', () => {
  const files = ['online', 'apps', 'long', 'office'].flatMap(dir =>
    readdirSync(new URL('../bench/' + dir, import.meta.url)).filter(file => file.endsWith('.json')).map(file => dir + '/' + file))
  assert.ok(files.length)
  for (const file of files) {
    const data = JSON.parse(read('bench/' + file))
    for (const row of data.rows) {
      assert.equal(row.success, score(row, row).success)
      assert.equal(row.firstMs === null, row.inputs.length === 0)
      assert.ok(row.firstMs <= row.totalMs)
    }
    const log = ['ROUTE ' + JSON.stringify(data.route), ...data.rows.map(row => 'TRIAL ' + JSON.stringify(row))]
    assert.deepEqual(report(log.join('\n')), data)
  }
})

test('README examples remain valid tool arguments', () => {
  const examples = [...read('README.md').matchAll(/\x60\x60\x60json\n([^\n]+)\n/g)]
  assert.ok(examples.length >= 6)
  for (const [, body] of examples) {
    const args = JSON.parse(body)
    if (args.op === 'voice') validateVoice(args)
    else validate(compile(args))
  }
})
