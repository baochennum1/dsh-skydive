import assert from 'node:assert/strict'
import test from 'node:test'
import { observationTimings } from '../bench/observation.js'

test('session diagnosis pairs nested reads and emits only predefined measurements', async () => {
  const events = []
  const event = (type, time, data) => events.push(JSON.stringify({ type, time, data }))
  function read(id, time, duration, maxElements, failed) {
    const d = { rootCallId: 'private-session', subCallId: id, name: 'cua',
      arguments: { method: 'getState', params: { appHandle: 'private-app', maxElements } } }
    event('tool/ptc-dispatch-start', time, d)
    event('tool/ptc-dispatch', time + duration, { ...d, isError: failed, content: [{ text: 'private data' }] })
  }
  read('a', 100, 3100, 1200, true)
  read('b', 3280, 100, 1200, false)
  read('c', 3385, 5200, 4000, false)
  const metrics = { observeMs: 8600, totalMs: 9000, extra: 'private', retries: 'private' }
  event('tool/result', 9100, { message: { content: [{ type: 'text', text: JSON.stringify({ metrics }) }] } })
  assert.deepEqual(await Array.fromAsync(observationTimings(events)), [
    { method: 'getState', program: 1, ms: 3100, expanded: false, failed: true },
    { method: 'getState', program: 1, ms: 100, gapMs: 80, expanded: false, failed: false },
    { method: 'getState', program: 1, ms: 5200, gapMs: 5, expanded: true, failed: false },
    { metrics: { observeMs: 8600, totalMs: 9000 } },
  ])
})

test('orphaned or unrecognized events produce no timings', async () => {
  const data = { rootCallId: 'one', subCallId: 'two', name: 'cua', arguments: { method: 'getState' } }
  const events = [
    { type: 'tool/ptc-dispatch-start', time: 0, data },
    { type: 'tool/ptc-dispatch', time: 4, data: { ...data, rootCallId: 'other' } },
    { type: 'tool/result', time: 5, data: { message: { content: [{ type: 'text', text: 'private' }] } } },
  ]
  assert.deepEqual(await Array.fromAsync(observationTimings(events.map(x => JSON.stringify(x)))), [])
})
