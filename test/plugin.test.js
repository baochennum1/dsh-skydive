import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import { apply } from '../src/plugin.js'
import { fixture, output, finish } from './fixture.js'

function harness({ raw = false, planner } = {}) {
  const d = fixture(), listeners = {}, entries = new Map(), questions = [], requests = []
  const name = raw ? 'cua' : 'cua_run_code'
  entries.set(name, { name })
  const services = {
    llm: { stream(options) { requests.push(options); return planner(options) } },
    userQuestions: { async ask({ questions: [item] }) {
      questions.push(item)
      return { answers: [{ id: item.id, selected: [item.intent.approve] }] }
    } },
  }
  let shutdown
  const ctx = {
    on(event, fn) { listeners[event] = fn },
    inject(_, fn) { fn({ skills: { register: skill => { assert.ok(skill.content.includes('cua_flow')) } } }) },
    effect(fn) { shutdown = fn() },
    get: key => services[key],
    tools: {
      register(tool) { entries.set(tool.name, tool) },
      get: key => entries.get(key),
      async execute({ agent, toolStep, calls: [call], signal }) {
        assert.ok(agent)
        assert.equal(toolStep, step)
        assert.equal(call.name, name)
        const args = JSON.parse(call.arguments)
        const logs = [], content = []
        const cua = ({ method, params }) => d.call(method, params, signal)
        let value
        if (raw) {
          value = await cua(args)
          if (value.type === 'image') content.push(value)
        } else {
          const inspect = x => typeof x === 'string' ? logs.push(x + '\n') : content.push(x)
          await vm.runInNewContext('(async()=>{' + args.code + '})()', { tools: { cua }, inspect })
          value = { logs }
        }
        return { results: [{ result: { value, content, isError: false } }], additionalContexts: [] }
      },
    },
  }
  const step = { declares: tool => entries.get(tool.name) === tool }
  const agent = { session: { id: 'one' }, model: { current: () => ({ provider: 'dsh', model: 'tiny' }) } }
  const exec = { agent, signal: new AbortController().signal, toolStep: step }
  apply(ctx)
  const tool = entries.get('cua_flow')
  return { d, tool, entries, questions, requests, services, shutdown, listeners, agent,
    call: (args, overrides) => tool.execute(args, { ...exec, ...overrides }) }
}

for (const raw of [false, true]) {
  test((raw ? 'raw' : 'program') + ' transport preserves selection, arbitrary literal strings and image blocks', async () => {
    const { call, d, tool } = harness({ raw })
    const app = 'demo"\n);throw Error("oops"); //'
    const observed = await call({ op: 'observe', app, vision: true })
    const blocks = tool.output.render({}, observed)
    assert.equal(blocks[1].type, 'image')
    assert.ok(!blocks[0].text.includes('attachment'))
    assert.equal(d.calls.find(c => c.method === 'getApp').params.selector, app)
    const text = 'x"); await tools.cua({}); //'
    await call({ op: 'act', app, plan: 'type ' + text, mode: 'background', windowId: 'main' })
    assert.equal(d.calls.find(c => c.method === 'typeText').params.text, text)
    assert.equal(d.calls.filter(c => c.method === 'getApp').length, 1)
    const h = await call({ op: 'history' })
    assert.equal(h.runs.length, 2)
    assert.ok(!JSON.stringify(h).includes('demo'))
    assert.ok(!JSON.stringify(h).includes('tools.cua'))
  })
}

test('stream uses active DSH route and independent confirmation, scoped to one agent', async () => {
  const h = harness({ planner: async function* () { yield output('find Increment\n'); yield finish } })
  const task = { op: 'task', app: 'Fixture', goal: 'increment', until: 'Count 1', mode: 'background' }
  const result = await h.call(task)
  assert.equal(result.status, 'matched')
  assert.equal(h.questions.length, 1)
  assert.equal(h.requests[0].model, 'tiny')
  assert.equal(h.requests[0].sessionId, 'one')
  assert.equal(h.requests[0].messages[0].content.length, 1)
  assert.equal((await h.call({ op: 'history' }, { agent: {} })).runs.length, 0)
})

test('fail closed on absent tool, unavailable approval and remote target', async () => {
  const h = harness()
  const op = { op: 'act', app: 'Fixture', plan: 'click 100 200', mode: 'background' }
  delete h.services.userQuestions
  await assert.rejects(h.call(op), /denied/)
  await assert.rejects(h.call(op, { host: {} }), /local/)
  await assert.rejects(h.call(op, { toolStep: { declares: () => false } }), /Enable/)
  h.entries.delete('cua_run_code')
  await assert.rejects(h.call(op), /Enable/)
})

test('exclusive execution and cancellation from stop, disposal and plugin unload', async () => {
  for (const scope of ['stop', 'agent', 'shutdown']) {
    const h = harness()
    const busy = h.call({ op: 'act', app: 'Fixture', plan: 'wait 1800\ninvoke 1', mode: 'background' })
    const rejected = assert.rejects(busy, /abort|stopped/i)
    await assert.rejects(h.call({ op: 'status' }), /running/)
    if (scope === 'stop') assert.equal((await h.call({ op: 'stop' })).stopping, true)
    if (scope === 'agent') h.listeners['agent/disposed']({ agent: h.agent })
    if (scope === 'shutdown') await h.shutdown()
    await rejected
    assert.ok(!h.d.calls.some(c => c.method === 'invoke'))
  }
})

test('short handoff requires explicit opt-in and a matching frame, target and invocation', async () => {
  for (const override of [{}, { reuseMs: undefined }, { windowId: undefined }, { plan: 'type x' }, { frame: 'old' }]) {
    const h = harness()
    const { frame } = await h.call({ op: 'observe', app: 'Fixture' })
    const r = await h.call({ op: 'act', app: 'Fixture', frame, windowId: 'main',
      mode: 'background', plan: 'find Increment', reuseMs: 500, ...override })
    assert.equal(r.metrics.reused, Object.keys(override).length ? 0 : 1)
    if (override.frame) assert.equal(r.status, 'stale')
  }
})

test('a verified goal cancels the planner and rejects trailing input', async () => {
  let ended = false
  const h = harness({ planner: async function* () {
    try {
      yield output('find Increment\nfind Increment\n')
      assert.fail('no further model output needed')
    } finally { ended = true }
  } })
  const r = await h.call({ op: 'task', app: 'Fixture', mode: 'background', goal: 'increment once', until: 'Count 1' })
  assert.equal(r.metrics.dispatched, 1)
  assert.equal(r.status, 'matched')
  assert.equal(ended, true)
  assert.equal(h.requests[0].signal.aborted, true)
})
