import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { trial, suites, prompt } from './cases.js'
import { score } from './report.js'

export const name = 'online-bench'
export const inject = ['agents', 'tools', 'llm', 'agentDefaultModel']
const now = () => performance.now()
const inputs = new Set(['invoke', 'click', 'setValue', 'selectText', 'typeText'])
const allowed = new Set([...inputs, 'getCapabilities', 'getApp', 'listWindows', 'getState', 'listActions'])
const debug = process.env.FLOW_DEBUG === '1'

export function apply(ctx) {
  const work = dirname(realpathSync(process.env.DSH_HOME))
  assert.match(work, /^\/private\/tmp\/desk-trial\.\w+$/)
  assert.equal(realpathSync(process.cwd()), join(work, 'empty'))
  const app = join(work, 'FlowDesk.app')
  const file = join(work, 'state.json')
  const read = () => JSON.parse(readFileSync(file, 'utf8'))
  const route = ctx.agentDefaultModel.currentSelection()
  assert.equal(route.provider, 'deepseek-official')
  const suite = process.env.FLOW_SUITE ?? 'stream'
  assert.ok(Object.hasOwn(suites, suite))
  const repetitions = Number(process.env.FLOW_TRIALS ?? 3)
  assert.ok(Number.isInteger(repetitions) && repetitions >= 1 && repetitions <= 5)
  let current

  ctx.on('user-questions/request', async (req, next) => {
    if (!current || current.agent !== req.agent || req.questions.length !== 1) return next()
    const [q] = req.questions
    if ((q.id === 'cua-app-access' && q.intent?.subject?.name === 'FlowDesk') ||
        (q.id.startsWith('cua-flow-') && q.intent?.subject?.name === app && JSON.parse(q.detail).mode === 'background')) {
      return { answers: [{ id: q.id, selected: [q.intent.approve] }] }
    }
    throw new Error('Outside the test window')
  }, { global: true })

  ctx.tools.guard(exec => {
    if (!current || exec.agent !== current.agent) return 'Outside trial'
    const args = exec.arguments
    if (exec.name === 'cua') {
      if (!allowed.has(args.method) || args.params.useSystemInput ||
          (args.method === 'getApp' && args.params.selector !== app)) return 'Use only the provided test app and AX methods'
      return
    }
    if (exec.name === 'cua_flow' && current.row.group === 'flow' && args.app === app &&
        !args.vision && !args.screenOnly && args.mode !== 'drive') return
    if (exec.name === 'cua_run_code') {
      // The installed plugin can invoke its packaged executor through the program bridge.
      const url = JSON.stringify(new URL('../../src/single.js', import.meta.url).href)
      const prefix = '{const mod=await import(' + url + ').catch(()=>null);'
      if (current.row.group === 'flow' && current.row.tools.at(-1) === 'cua_flow' &&
          args.code?.startsWith(prefix) && !args.sandbox_permissions) return
      if (typeof args.code !== 'string' || args.sandbox_permissions ||
          /\b(import|require|process|eval|Function|fetch|WebSocket|globalThis)\b/.test(args.code)) return 'Only the CUA API is available'
      return
    }
    return 'Use only the assigned computer-use tool'
  })

  ctx.on('cua/operation-submit', e => {
    if (!current || e.sessionId !== current.agent.id) return
    const { row, start } = current
    if (inputs.has(e.method)) {
      row.firstMs ??= Math.round(now() - start)
      row.inputs.push(e.method)
    } else if (e.method === 'getState') row.reads++
  })
  ctx.on('llm/stream', (options, next) => {
    if (current && current.agent.session.id === options.sessionId) {
      const { row, agent } = current
      row.models++
      if (options.system?.startsWith('Operate only')) row.plans++
      if (row.models > 14) agent.cancel({ kind: 'hook', reason: 'model limit' })
    }
    return next()
  })
  ctx.on('session/event', (session, e) => {
    if (!current || session !== current.agent.session) return
    const { row, agent } = current
    if (e.type === 'tool/call') {
      row.tools.push(e.data.name)
      if (row.tools.length > 8) agent.cancel({ kind: 'hook', reason: 'tool limit' })
      if (debug) console.log('tool', e.data.name, e.data.arguments.slice(0, 650))
    }
    if (e.type === 'tool/result') {
      const m = e.data.message
      const text = m.content.filter(c => c.type === 'text').map(c => c.text).join(' ')
      if (!m.isError && row.inputs.length && text.includes(current.receipt)) row.verified = true
      if (m.isError) row.errors.push(e.data.error?.code ?? 'TOOL_ERROR')
      if (debug) console.log('result', text.slice(0, 950))
    }
    if (e.type === 'assistant/message') {
      const text = e.data.message.content.filter(c => c.type === 'text').map(c => c.text).join(' ')
      if (text) row.claimed = /^DONE[.。!]?$/i.test(text.trim())
    }
    if (e.type === 'turn/end') {
      row.end = e.data.reason.kind
      if (e.data.reason.error) row.errors.push(e.data.reason.error.code)
    }
  })

  async function run(group, spec, pair) {
    const nonce = randomUUID()
    writeFileSync(join(work, 'next'), JSON.stringify({ ...spec, nonce }))
    renameSync(join(work, 'next'), join(work, 'trial.json'))
    for (let i = 0; i < 100 && (!existsSync(file) || read().nonce !== nonce); i++) await delay(40)
    assert.equal(read().nonce, nonce)
    assert.equal(read().events, 0)
    const owner = await ctx.agents.create({ sessionId: randomUUID(), meta: { cwd: process.cwd() },
      agentOptions: { ...route, reasoningEffort: 'off', maxTokens: 2048 },
      setup(scope) { scope.tools.restrict({ allow: group === 'flow' ? ['cua_flow'] : [] }) },
    })
    const agent = owner.agent
    const row = { group, task: spec.task, pair, firstMs: null, totalMs: null, inputs: [], reads: 0,
      tools: [], models: 0, plans: 0, errors: [], end: 'missing', claimed: false, verified: false }
    const timer = setTimeout(() => agent.cancel({ kind: 'hook', reason: 'trial timeout' }), 60000)
    try {
      const tools = ctx.tools.getAll(agent).map(t => t.name)
      assert.ok(tools.includes('cua_run_code'), tools.join(','))
      const message = { role: 'user', id: randomUUID(), source: { kind: 'user' },
        content: [{ type: 'text', text: prompt(spec, app, group) }] }
      current = { agent, receipt: spec.until, start: now(), row }
      agent.followup(message)
      await agent.whenIdle()
      row.totalMs = Math.round(now() - current.start)
      await delay(75)
      const state = read()
      assert.equal(state.nonce, nonce)
      Object.assign(row, score(row, state))
      console.log('TRIAL ' + JSON.stringify(row))
      if (row.end === 'error' && !row.models) throw new Error('Model route unavailable')
    } finally {
      clearTimeout(timer)
      current = undefined
      await owner.dispose()
    }
  }

  async function main() {
    console.log('ROUTE ' + JSON.stringify({ ...route, reasoningEffort: 'off', repetitions, suite }))
    for (let i = 0; i < repetitions; i++) {
      for (const [j, task] of suites[suite].entries()) {
        const spec = trial(task, i, suite)
        const order = (i + j) % 2 ? ['flow', 'builtin'] : ['builtin', 'flow']
        for (const group of order) await run(group, spec, i + 1)
      }
    }
  }
  setTimeout(() => main().then(() => process.exit(0), e => { console.error(e); process.exit(1) }), 700)
}
