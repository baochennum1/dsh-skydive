// Run by stop.sh in a private, empty DSH home. Only the model stream is
// scripted. Dispatch, permissions, result rendering and the agent loop are real.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

export const name = 'desktop-stop-check'
export const inject = ['agents', 'tools', 'llm', 'agentDefaultModel']

export function apply(ctx) {
  let counter = 0, requests = 0, firstTurn = true
  ctx.tools.register({
    name: 'inert_counter', description: 'Increment a number in memory.',
    parameters: { type: 'object', properties: {} },
    output: { schema: {}, render: () => [{ type: 'text', text: 'counted' }] },
    execute() { return { count: ++counter } },
  })

  // A failed probe can be followed by another tool in the same batch
  // and by a fallback on the next step. Exercise both without running a shell.
  ctx.on('llm/stream', options => (async function* () {
    const names = []
    if (options.tools?.length) {
      requests++
      if (requests === 1 && firstTurn) names.push('cua_flow')
      if (requests === 1 || (firstTurn && requests === 2)) names.push('inert_counter')
    }
    for (const [index, name] of names.entries()) {
      yield { type: 'tool-call-delta', index, name, id: randomUUID(),
        argumentsDelta: JSON.stringify(name === 'cua_flow' ? { op: 'status' } : {}) }
    }
    if (!names.length) yield { type: 'text-delta', index: 0, text: 'Finished' }
    yield { type: 'finish', reason: { kind: names.length ? 'tool-calls' : 'stop' } }
  })())

  async function verify() {
    const owner = await ctx.agents.create({
      sessionId: randomUUID(), meta: { cwd: process.cwd() },
      agentOptions: { ...ctx.agentDefaultModel.currentSelection(), reasoningEffort: 'off', maxTokens: 512 },
      setup(scope) { scope.tools.restrict({ allow: ['cua_flow', 'inert_counter'] }) },
    })
    const { agent } = owner
    const submit = async () => {
      requests = 0
      agent.followup({ role: 'user', id: randomUUID(), source: { kind: 'user' },
        content: [{ type: 'text', text: 'Offline regression check' }] })
      await agent.whenIdle()
    }
    try {
      assert.ok(ctx.tools.get('cua_flow', agent))
      assert.ok(!ctx.tools.get('cua', agent) && !ctx.tools.get('cua_run_code', agent))
      await submit()
      assert.equal(counter, 0, 'A fallback ran after the failed capability check')
      assert.equal(requests, 1, 'DSH must stop before another model step')
      firstTurn = false
      await submit()
      assert.equal(counter, 1, 'A new user turn must be able to call tools')
      assert.equal(requests, 2)
    } finally {
      await owner.dispose()
    }
  }

  setTimeout(() => process.exit(2), 15000)
  setTimeout(() => verify().then(() => {
    console.log('Offline desktop stop check passed')
    process.exit(0)
  }, error => {
    console.error(error)
    process.exit(1)
  }), 500)
}
