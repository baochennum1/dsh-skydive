import assert from 'node:assert/strict'
import test from 'node:test'
import { apply } from '../src/plugin.js'
import { connectFlow } from '../src/ptc.js'
import { fixture, finish, output } from './fixture.js'

const task = { op: 'task', app: 'Fixture', goal: 'Increment the counter once' }
function program(stream) {
  const d = fixture(), requests = [], events = {}, bindings = {}, disposers = []
  const agent = { model: { current: () => ({ provider: 'local', model: 'selected' }) }, session: { id: 'isolated' } }
  const controller = new AbortController()
  const exec = { agent, parent: { token: {} }, signal: controller.signal }
  const ctx = {
    on(event, fn) { events[event] = fn },
    inject() {},
    effect(setup) { disposers.push(setup()) },
    get(key) {
      if (key === 'llm') return { stream(options) { requests.push(options); return stream(options) } }
    },
    tools: {
      get: name => name === 'run_code' ? {} : undefined,
      register(entry) { bindings[entry.name] = entry },
    },
  }
  apply(ctx)
  const invoke = (args, params = exec) => bindings.cua_flow.execute(args, params)
  const tools = { cua: ({ method, params }) => d.call(method, params, exec.signal), cua_flow: invoke }
  return { d, tools, events, invoke, exec, controller, requests, flow: connectFlow(() => tools) }
}

test('Deep PTC previews use the selected host stream, including fragmented lines and a final tail', async () => {
  const p = program(async function* () {
    yield output('find In')
    yield output('crement\ndone')
    yield finish
  })
  const value = await p.flow(task)
  assert.equal(value.status, 'preview')
  assert.equal(value.stopReason, 'done')
  assert.equal(value.stepCount, 1)
  assert.deepEqual(value.trace.map(step => step.op), ['find'])
  assert.equal(value.metrics.dispatched, 0)
  assert.equal(p.requests.length, 1)
  assert.equal(p.requests[0].model, 'selected')
  assert.equal(p.requests[0].sessionId, 'isolated')
  assert.equal(p.requests[0].signal.aborted, true)
  assert.equal((await p.flow({ op: 'history' })).runs.length, 1)
})

test('empty plans explain zero steps even without the standard DSH output renderer', async () => {
  const p = program(async function* () { yield output('done\n'); yield finish })
  const value = await p.flow(task)
  assert.equal(value.stepCount, 0)
  assert.equal(value.metrics.dispatched, 0)
  assert.match(value.guidance, /zero planned steps/)
  assert.doesNotMatch(value.guidance, /Fixture|Increment/)
  assert.match((await p.invoke({ op: 'status' })).instruction, /stepCount/)
})

test('no live planning before approval and no wait for the rest of a verified plan', async () => {
  let continued = false
  const p = program(async function* () {
    yield output('find Increment\n')
    continued = true
    yield output('find Send\n')
    yield finish
  })
  const live = { ...task, mode: 'background', until: 'Count 1' }
  await assert.rejects(p.flow(live), /denied/)
  assert.equal(p.requests.length, 0)
  p.tools.ask_user_question = async () => ({ answers: [{ id: 'flow-review', selected: ['Allow once'] }] })
  assert.equal((await p.flow(live)).status, 'matched')
  assert.equal(continued, false)
  assert.equal(p.requests[0].signal.aborted, true)
  assert.equal(p.d.calls.filter(c => c.method === 'invoke').length, 1)
})

test('a DSH cancellation stops a pending planner without sending an input', async () => {
  const ready = Promise.withResolvers()
  const p = program(async function* ({ signal }) {
    ready.resolve()
    await new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }))
    yield output('find Increment\n')
  })
  const rejected = assert.rejects(p.flow(task), /abort/i)
  await ready.promise
  p.controller.abort()
  await rejected
  assert.equal(p.requests[0].signal.aborted, true)
  assert.ok(!p.d.calls.some(c => c.method === 'invoke'))
})

test('program continuations are bound to their parent and cannot outlive run_code', async () => {
  const p = program(async function* () { yield output('find Increment\n'); yield finish })
  const op = 'ptc_plan'
  const input = { op, plan: JSON.stringify({ goal: task.goal, previous: [],
    observation: { frame: 'a'.repeat(24), tree: 'Fixture' } }) }
  await assert.rejects(p.invoke(input, { ...p.exec, parent: undefined }), /inside/)
  await assert.rejects(p.invoke({ ...input, plan: '{"goal":"oops"}' }), /bounded/)
  await p.events['tools/execute']({ name: 'run_code', agent: p.exec.agent, token: p.exec.parent.token }, async () => {
    const { cursor } = await p.invoke(input)
    for (const params of [{ parent: { token: {} } }, { agent: {} }]) {
      await assert.rejects(p.invoke({ op, frame: cursor }, { ...p.exec, ...params }), /Expired/)
    }
    assert.ok(!p.requests[0].signal.aborted)
  })
  assert.ok(p.requests[0].signal.aborted)
})
