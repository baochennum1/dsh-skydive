// DSH runs the actual program worker, nested tool dispatch and planner bridge.
// Only the accessibility surface and model output are synthetic.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { fixture, output, finish } from '../test/fixture.js'

export const name = 'ptc-check'
export const inject = ['tools', 'agents', 'llm', 'agentDefaultModel', 'attachments']

export function apply(ctx) {
  const desktop = fixture()
  let image, reviewing
  const reviews = []
  ctx.on('user-questions/request', (request, next) => {
    if (!reviewing || request.agent !== reviewing) return next()
    const [q] = request.questions
    assert.equal(request.questions.length, 1)
    assert.equal(request.wait, undefined)
    assert.equal(q.intent.kind, 'approval')
    assert.equal(q.intent.remember, undefined)
    assert.equal(q.intent.subject.name, 'Fixture')
    assert.equal(q.options[0].label, q.intent.reject)
    assert.match(q.question, /删除/)
    assert.match(q.id, /^cua-flow-action-/)
    assert.ok(!reviews.includes(q.id))
    reviews.push(q.id)
    return { answers: [{ id: q.id, selected: [reviews.length === 1 ? q.intent.approve : q.intent.reject] }] }
  }, { global: true })
  ctx.tools.register({
    name: 'cua', description: 'In-memory approval fixture.',
    parameters: { type: 'object', properties: { method: { type: 'string' }, params: { type: 'object' } } },
    output: { schema: {}, render: ({ method }) => method === 'screenshot'
      ? [{ type: 'image', attachment: image }] : [{ type: 'text', text: 'ok' }] },
    async execute({ method, params }, exec) {
      if (method === 'screenshot') {
        // A single pixel admitted by the same image store as a DSH screenshot.
        const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
        image = await ctx.attachments.saveImage({ data: Buffer.from(pixel, 'base64'), mediaType: 'image/png' })
        return { attachment: image }
      }
      if (method === 'pressKey') {
        assert.equal(reviews.length, 1)
        assert.equal(params.key, 'delete')
        return desktop.call(method, params, exec.signal)
      }
      assert.ok(['getCapabilities', 'getApp', 'listWindows', 'getState'].includes(method))
      return desktop.call(method, params, exec.signal)
    },
  })
  const requests = []
  ctx.on('llm/stream', options => (async function* () {
    requests.push(options)
    yield output('find Incr')
    yield output('ement\ndone\n')
    yield finish
  })())

  async function verify() {
    const owner = await ctx.agents.create({
      sessionId: randomUUID(), meta: { cwd: process.cwd() },
      agentOptions: { ...ctx.agentDefaultModel.currentSelection(), reasoningEffort: 'off' },
    })
    const { agent } = owner
    try {
      const url = new URL('../src/ptc.js', import.meta.url).href
      const code = `var { connectFlow } = await import(${JSON.stringify(url)})
var flow = connectFlow(() => tools)
var input = {op:'task', app:'Fixture', mode:'preview', goal:'Increment the visible counter once'}
await flow(input)
var preview = await flow({...input,vision:true})
inspect(JSON.stringify({status:preview.status, stop:preview.stopReason,
  steps:preview.trace.map(row => row.op), inputs:preview.metrics.dispatched}))`
      const { results } = await ctx.tools.execute({ agent, signal: AbortSignal.timeout(12000),
        calls: [{ type: 'tool-call', id: randomUUID(), name: 'run_code',
          arguments: JSON.stringify({ code, description: 'Preview in-memory counter' }) }] })
      const result = results[0].result
      assert.equal(result.isError, false, result.error?.message)
      assert.deepEqual(JSON.parse(result.value.logs.join('')), {
        status: 'preview', stop: 'done', steps: ['find'], inputs: 0,
      })
      assert.equal(requests.length, 2)
      assert.deepEqual(requests[0].messages[0].content.map(b => b.type), ['text'])
      const blocks = requests[1].messages[0].content
      assert.deepEqual(blocks.map(b => b.type), ['text', 'image'])
      assert.equal(blocks[1].attachment.attachmentId, image.attachmentId)
      assert.equal(requests[0].model, agent.model.current().model)
      assert.equal(requests[0].signal.aborted, true)
      assert.equal(desktop.calls.filter(c => c.method === 'getState').length, 2)
      reviewing = agent
      const attempt = `try {
        await flow({op:'act',app:'Fixture',mode:'background',plan:'key delete\\nkey delete\\nfind Increment'})
        inspect('unexpected')
      } catch (error) { inspect(error.message) }`
      const run = await ctx.tools.execute({ agent, signal: AbortSignal.timeout(10000),
        calls: [{ type: 'tool-call', id: randomUUID(), name: 'run_code',
          arguments: JSON.stringify({ code: attempt, description: 'Verify per-action consent in memory' }) }] })
      assert.equal(run.results[0].result.isError, false, run.results[0].result.error?.message)
      assert.match(run.results[0].result.value.logs.join(''), /Approval denied/)
      assert.equal(reviews.length, 2)
      assert.deepEqual(desktop.calls.filter(c => desktop.caps.methods.includes(c.method)).map(c => c.method), ['pressKey'])
    } finally {
      await owner.dispose()
    }
  }

  setTimeout(() => process.exit(2), 18000)
  setTimeout(() => verify().then(() => {
    console.log('Offline program check passed')
    process.exit(0)
  }, error => {
    console.error(error)
    process.exit(1)
  }), 500)
}
