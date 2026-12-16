import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { measure } from '../online/measure.js'
import { score } from '../online/report.js'
import { browserCase, openBrowser } from './browser.js'
import { documentCase, openDocument } from './documents.js'

export const name = 'scenario-bench'
export const inject = ['agents', 'tools', 'llm', 'agentDefaultModel']
const inputs = new Set(['pressKey', 'click', 'invoke', 'performAction', 'setValue', 'paste', 'typeText', 'selectText', 'scroll', 'drag'])
const tools = { builtin: 'cua_run_code', flow: 'cua_flow' }
const office = ['calc', 'slides']
const kinds = ['tabs', 'todos', ...office]
const limits = { tools: 36, models: 60, timeout: 120000 }

export function guard(exec, trial) {
  if (!trial || exec.agent !== trial.agent) return 'No active trial'
  const { app, row, handles, states } = trial
  const args = exec.arguments
  if (exec.name === 'cua_flow' && row.group === 'flow' && args.app === app.selector &&
      !args.vision && !args.screenOnly && args.mode !== 'drive' && args.op !== 'apps') return
  if (exec.name === 'cua_run_code' && !args.sandbox_permissions && typeof args.code === 'string') {
    if (row.group === 'flow' && row.tools.at(-1) === 'cua_flow') return
    if (row.group === 'builtin' && !/\b(import|require|process|eval|Function|fetch|WebSocket|globalThis|XMLHttpRequest)\b/.test(args.code)) return
  }
  if (exec.name !== 'cua') return 'Use the assigned computer tool only'
  const { method, params = {} } = args
  if (params.useSystemInput) return 'Background only'
  if (['getCapabilities', 'getActionSchema'].includes(method)) return
  if (method === 'getApp' && params.selector === app.selector) return
  if (!handles.has(params.appHandle)) return 'Assigned process only'
  if (['getState', 'listWindows', 'listActions'].includes(method)) return
  const state = states.get(params.appHandle)
  if (!state || (params.windowId && state.windowId !== params.windowId) ||
    (params.snapshotId && params.snapshotId !== state.snapshotId)) return 'Read the current window first'
  if (method === 'pressKey') {
    const key = params.key.toLowerCase()
    const mods = params.modifiers ?? []
    if (mods.some(m => !['command','shift','control','option'].includes(m))) return 'Unknown modifier'
    if (office.includes(row.task) && (mods.includes('command') || mods.includes('control'))) {
      if (/^(?:home|end|(?:arrow)?(?:left|right|up|down))$/.test(key)) return
      if (mods.length === 1 && /^(?:s|a|z|return|enter)$/.test(key)) return
      return 'Shortcut not allowed for this task'
    }
    if (mods.includes('command')) {
      if (row.task === 'tabs' && mods.length === 1 && /^(?:[1-9]|w|left|right|arrowleft|arrowright|\[|\])$/.test(key)) return
      if (row.task === 'tabs' && mods.length === 2 && mods.includes('shift') && /^[\[\]]$/.test(key)) return
      if (row.task === 'todos' && mods.length === 1 && key === 'a') return
      return 'Shortcut not allowed for this task'
    }
    if (!mods.includes('control') || key === 'tab') return
  }
  if (['invoke', 'click', 'performAction', 'scroll'].includes(method)) return
  if (row.task === 'slides' && method === 'drag') return
  if (row.task === 'calc' && ['paste','typeText','setValue','selectText'].includes(method) && !params.format) {
    const value = String(params.text ?? params.value ?? '')
    if (/^[=0-9a-zA-Z.+*,:;()$ \n\t\-]{0,128}$/.test(value) && !/https?|WEBSERVICE|DDE|HYPERLINK/i.test(value)) return
  }
  if (row.task === 'todos' && ['paste','typeText','setValue','selectText'].includes(method) &&
      !params.format && String(params.text ?? params.value ?? '').length <= 100) return
  return 'Input outside this task'
}

export function apply(ctx) {
  const work = dirname(realpathSync(process.env.DSH_HOME))
  assert.match(work, /^\/private\/tmp\/desktop-apps\.\w+$/)
  assert.equal(realpathSync(process.cwd()), join(work, 'empty'))
  const route = ctx.agentDefaultModel.currentSelection()
  assert.equal(route.provider, 'deepseek-official')
  const repetitions = Number(process.env.FLOW_TRIALS ?? 2)
  const tasks = process.env.FLOW_ONLY ? process.env.FLOW_ONLY.split(',') : kinds
  const groups = process.env.FLOW_GROUPS?.split(',') ?? ['builtin', 'flow']
  const activate = process.env.FLOW_ACTIVATE === '1'
  assert.ok(Number.isInteger(repetitions) && repetitions >= 1 && repetitions <= 4)
  assert.ok(tasks.every(t => kinds.includes(t)) && new Set(tasks).size === tasks.length)
  assert.ok(groups.every(g => Object.hasOwn(tools, g)) && new Set(groups).size === groups.length)
  let current, observer, app
  measure(ctx, () => current, inputs, limits)
  ctx.on('user-questions/request', async (req, next) => {
    if (!app || (req.agent !== current?.agent && req.agent !== observer) || req.questions.length !== 1) return next()
    const [q] = req.questions
    const target = q.intent?.subject?.name
    if ((q.id === 'cua-app-access' && target === app.name) ||
        (q.id.startsWith('cua-flow-') && target === app.selector && JSON.parse(q.detail).mode === 'background')) {
      if (current) current.row.approvals++
      return { answers: [{ id: q.id, selected: [q.intent.approve] }] }
    }
    throw new Error('Outside temporary app')
  }, { global: true })
  ctx.tools.guard(exec => exec.agent === observer && observer ? undefined : guard(exec, current))
  ctx.on('tools/result', (exec, result) => {
    if (!current || exec.agent !== current.agent || exec.name !== 'cua' || result.isError) return
    const { method, params } = exec.arguments
    if (method === 'getApp' && params.selector === app.selector) current.handles.add(result.value.appHandle)
    if (method === 'getState' && current.handles.has(params.appHandle)) current.states.set(params.appHandle, result.value)
    if (inputs.has(method) && result.value?.dispatched === true) {
      current.row.firstReceiptMs ??= Math.round(performance.now() - current.start)
    }
  })
  async function waitUnlocked() {
    const deadline = performance.now() + 480000
    while (performance.now() < deadline) {
      const { results } = await ctx.tools.execute({ agent: observer, signal: AbortSignal.timeout(15000),
        calls: [{ type: 'tool-call', name: 'cua_flow', id: randomUUID(), arguments: '{"op":"status"}' }] })
      const result = results[0].result
      if (result.isError && result.error?.code !== 'SESSION_LOCKED') throw Error(result.error?.code ?? 'Cannot query desktop status')
      if (result.value?.caps?.sessionLocked === false) return
      await delay(5000)
    }
    throw new Error('Desktop remained locked before trial')
  }

  // Separate, opt-in setup for apps that ignore input while inactive. The
  // model still has only background access, even in this condition.
  async function activateFixture(task) {
    assert.match(app.selector, /^\d+$/)
    const code = 'var target=await cua.getApp(' + JSON.stringify(app.selector) + ');' +
      'inspect(String(await target.activate()))'
    async function program(code) {
      const { results } = await ctx.tools.execute({ agent: observer, signal: AbortSignal.timeout(15000),
        calls: [{ type: 'tool-call', name: 'cua_run_code', id: randomUUID(),
          arguments: JSON.stringify({ code, description: 'Prepare isolated benchmark window' }) }] })
      const result = results[0].result
      if (result.isError) throw Error(result.error?.message ?? result.error?.code ?? 'Cannot prepare temporary application')
      return result.value.logs.join('').trim()
    }
    await program(code)
    await delay(600)
    if (task === 'calc') {
      const focused = await program('var visible=(await target.getWindows()).filter(w=>w.isOnScreen&&w.title);' +
        'var sheet=await target.getWindow(visible[0].windowId);' +
        'inspect(String(/AXTable focused\\b/.test(await sheet.getAccessibilityTree())))')
      assert.equal(focused, 'true', 'Calc grid did not receive focus')
    }
  }

  async function trial(task, pair, group) {
    const native = office.includes(task)
    const spec = (native ? documentCase : browserCase)(task, pair - 1)
    const session = () => ({ sessionId: randomUUID(), meta: { cwd: process.cwd() } })
    const probe = await ctx.agents.create(session())
    observer = probe.agent
    let owner, timer
    try {
      await waitUnlocked()
      app = await (native ? openDocument : openBrowser)(join(work, randomUUID()), spec)
      if (activate) await activateFixture(task)
      owner = await ctx.agents.create({ ...session(),
        agentOptions: { ...route, reasoningEffort: 'off', maxTokens: 2048 },
        setup(scope) { scope.tools.restrict({ allow: group === 'flow' ? ['cua_flow'] : [] }) } })
      const { agent } = owner
      const row = { group, task, pair, firstMs: null, firstReceiptMs: null, totalMs: null, inputs: [], reads: 0, approvals: 0,
        tools: [], ops: [], models: 0, plans: 0, errors: [], end: 'missing', claimed: false, verified: false }
      const text = '只用 ' + tools[group] + ' 后台操作临时 ' + app.name + ' 进程 ' + app.selector +
        ' 的当前窗口。app 选择器为进程号 ' + app.selector + '。禁止系统输入、截图、其他应用、外部命令、文件接口和开发者工具。' +
        spec.goal + '完成后只回答 DONE，未完成只回答 BLOCKED。'
      const message = { id: randomUUID(), source: { kind: 'user' }, role: 'user', content: [{ type: 'text', text }] }
      console.log('START', task, pair, group)
      timer = setTimeout(() => agent.cancel({ kind: 'hook', reason: 'trial timeout' }), limits.timeout)
      current = { agent, app, row, handles: new Set(), states: new Map(), receipt: '__absent__', start: performance.now() }
      agent.followup(message)
      await agent.whenIdle()
      row.totalMs = Math.round(performance.now() - current.start)
      clearTimeout(timer)
      current = undefined
      await delay(500)
      row.evidence = await app.inspect()
      row.verified = row.evidence.correct
      Object.assign(row, score(row, { correct: row.verified, attempts: row.inputs.length ? 1 : 0, mistakes: 0 }))
      console.log('TRIAL ' + JSON.stringify(row))
    } finally {
      clearTimeout(timer)
      current = observer = undefined
      const results = await Promise.allSettled([owner?.dispose(), probe.dispose(), app?.close()])
      app = undefined
      for (const result of results) if (result.status === 'rejected') throw result.reason
    }
  }
  async function main() {
    console.log('ROUTE ' + JSON.stringify({ ...route, suite: 'scenarios', repetitions, tasks, limits, groups,
      natural: true, reasoningEffort: 'off', pointer: process.env.FLOW_POINTER, activate }))
    for (let i = 0; i < repetitions; i++) {
      for (const [j, task] of tasks.entries()) {
        for (const group of (i+j)%2 ? groups.toReversed() : groups) await trial(task, i+1, group)
      }
    }
  }
  setTimeout(() => main().then(() => process.exit(0), e => { console.error(e); process.exit(1) }), 700)
}
