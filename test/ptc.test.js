import test from 'node:test'
import assert from 'node:assert/strict'
import { connectFlow } from '../src/ptc.js'
import { fixture, finish, output } from './fixture.js'

test('PTC resolves current bindings and retains only its own application selection', async () => {
  const d = fixture()
  const signal = new AbortController().signal
  let generation = 0
  const calls = []
  const flow = connectFlow(() => ({
    cua({ method, params }) {
      calls.push(generation)
      return d.call(method, params, signal)
    },
  }))
  const first = await flow({ op: 'observe', app: 'Fixture' })
  generation++
  const r = await flow({ op: 'act', app: 'Fixture', windowId: first.windowId, frame: first.frame,
    plan: 'find Increment', mode: 'background', until: 'Count 1', reuseMs: 500 })
  assert.equal(r.status, 'matched')
  assert.equal(r.metrics.reused, 1)
  assert.equal(d.calls.filter(c => c.method === 'getApp').length, 1)
  assert.equal(calls.at(-1), 1)
  await assert.rejects(flow({ op: 'act', app: 'Fixture', plan: 'invoke 2', mode: 'background' }), /denied/)
})

test('PTC custom stream respects participant confirmation', async () => {
  const d = fixture()
  const flow = connectFlow(() => ({
    cua: ({ method, params }) => d.call(method, params, new AbortController().signal),
    ask_user_question: async ({ questions: [q] }) => ({ answers: [{ id: q.id, selected: ['Allow once'] }] }),
  }), async function* () { yield output('find Increment\n'); yield finish })
  const r = await flow({ op: 'task', app: 'Fixture', goal: 'increment', mode: 'background', until: 'Count 1' })
  assert.equal(r.status, 'matched')
  assert.equal((await flow({ op: 'history' })).runs.length, 1)
})
