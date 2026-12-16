// Mounted solely by the disposable Windows integration bench. No model, no
// persisted grants, no user profile and no general-purpose desktop access.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'

export const name = 'windows-bench'
export const inject = ['agents', 'tools', 'llm']
const goal = '在示例中把名称改为项目文档，文件夹改为开发资料，勾选固定到顶部，然后保存书签一次。'
const until = '书签已保存'
const commands = ['fill 名称 = 项目文档', 'fill 文件夹 = 开发资料', 'check 固定到顶部', 'find 保存书签']
const title = 'SkyDive · Windows 实机演示'

export function apply(ctx) {
  const work = realpathSync(process.cwd())
  assert.equal(dirname(work), realpathSync(tmpdir()))
  assert.match(work, /[\\/]skydive-bench\.[a-zA-Z0-9]+$/)
  assert.equal(realpathSync(process.env.DSH_HOME), join(work, 'home'))
  const app = realpathSync(join(work, 'SkyDiveDemo.exe'))
  assert.equal(dirname(app), work)
  const pairs = Number(process.env.FLOW_PAIRS)
  assert.ok(Number.isInteger(pairs) && pairs >= 0 && pairs <= 5)
  const check = pairs > 0
  const program = process.env.FLOW_PROGRAM === '1'
  let agent, id, run = 1, sent = 0
  let firstWasStreamed = false
  ctx.on('cua/operation-submit', e => {
    if (e.method === 'setValue') firstWasStreamed = true
  })
  const result = text => {
    const temp = join(work, 'progress')
    writeFileSync(temp, text)
    renameSync(temp, join(work, 'result-' + run))
  }
  // Only this isolated agent, generated executable and deterministic task
  // receive fixture answers, never the user's normal DSH session.
  ctx.on('user-questions/request', async (req, next) => {
    if (!agent || agent !== req.agent || req.questions.length !== 1) return next()
    const [q] = req.questions
    const reply = choice => ({ answers: [{ id: q.id, selected: [choice] }] })
    if (q.id === 'cua-first-use' && q.options[0]?.label === 'Got it') return reply('Got it')
    if (q.id === 'cua-app-access' && q.intent?.subject?.name === 'SkyDiveDemo') return reply('Allow for this session')
    if (q.id.startsWith('cua-flow-') && q.intent?.subject?.name === app) {
      const d = JSON.parse(q.detail)
      if (d.goal === goal && d.mode === 'background' && d.windowId === id) return reply('Allow once')
    }
    throw new Error('Unexpected question outside the demo: ' + q.id + ' ' + q.intent?.subject?.name)
  }, { global: true })

  ctx.on('llm/stream', (options) => {
    assert.equal(options.provider, 'skydive-fixture')
    assert.equal(options.model, 'offline')
    return chunks()
  })
  async function* chunks() {
    firstWasStreamed = false
    const start = performance.now()
    const times = check ? [5, 180, 270, 360] : [400, 1450, 2500, 3550]
    for (const [index, line] of commands.entries()) {
      await delay(Math.max(0, start + times[index] - performance.now()))
      if (index === 1) assert.ok(firstWasStreamed, 'Expected input before the second command')
      // Split a command across deltas, as a real streamed planner can.
      yield { type: 'text-delta', index: 0, text: line.slice(0, 3) }
      yield { type: 'text-delta', index: 0, text: line.slice(3) + '\r\n' }
    }
    yield { type: 'text-delta', index: 0, text: 'done\n' }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }
  const methods = new Set(['getCapabilities', 'getApp', 'listWindows', 'getState', 'setValue', 'invoke'])
  ctx.tools.guard(exec => {
    if (!agent || exec.agent !== agent) return 'Outside demo'
    const a = exec.arguments
    if (exec.name === 'cua_flow') {
      if (a.op === 'status' || a.op === 'history') return
      if (a.app === app && (!a.windowId || a.windowId === id) && !a.vision && !a.screenOnly && a.mode !== 'drive') return
    }
    if (exec.name === 'cua') {
      if (methods.has(a.method) && !a.params?.useSystemInput &&
          (a.method !== 'getApp' || a.params.selector === app) &&
          (!a.params?.windowId || a.params.windowId === id)) return
    }
    if (program && exec.name === 'cua_run_code' && !a.sandbox_permissions && typeof a.code === 'string' &&
        a.code.startsWith('inspect(JSON.stringify(') && !/\b(?:require|eval|fetch|import|globalThis|process)\s*[.(]/.test(a.code)) return
    return 'Outside demo: ' + exec.name
  })
  async function call(args) {
    const { results } = await ctx.tools.execute({ agent, signal: AbortSignal.timeout(30000),
      calls: [{ type: 'tool-call', name: 'cua_flow', id: randomUUID(), arguments: JSON.stringify(args) }] })
    const output = results[0].result
    if (output.isError) throw new Error(output.error.message)
    return output.value
  }
  async function trial(mode) {
    const target = { app, windowId: id }
    const form = { ...target, op: 'apply', fields: [['名称', '项目文档'], ['文件夹', '开发资料']],
      enable: ['固定到顶部'], submit: '保存书签', until }
    const before = await call({ ...target, op: 'observe' })
    if (process.env.FLOW_DEBUG === '1') console.log('BEFORE', before.tree)
    assert.ok(before.tree.includes('项目草稿') && before.tree.includes('待整理') && !before.tree.includes(until))
    const preview = await call({ ...form, mode: 'guide' })
    assert.equal(preview.status, 'guide')
    assert.equal(preview.metrics.dispatched, 0)
    assert.equal(preview.trace.length, 4)
    assert.ok(preview.trace.every(s => s.marker && s.marker.x >= 0 && s.marker.y >= 0))
    result('working')
    const request = mode === 'task' ? { ...target, op: 'task', goal, until } : form
    const reply = await call({ ...request, mode: 'background', timeoutMs: 2000 })
    if (process.env.FLOW_DEBUG === '1') console.log('AFTER', reply.tree)
    if (reply.status !== 'matched') {
      console.warn('STOP', reply.status, reply.trace, reply.metrics)
      const controls = view => view.tree?.split('\n').filter(s => /automationId="(Bookmark|Folder|Pinned|Receipt)"/.test(s))
      console.warn('At stop', controls(reply))
      await delay(300)
      console.warn('Read only', controls(await call({ ...target, op: 'observe' })))
    }
    assert.equal(reply.status, 'matched')
    assert.equal(reply.metrics.dispatched, 4)
    assert.ok(reply.tree.includes('"名称" = "项目文档"') && reply.tree.includes('"文件夹" = "开发资料"'))
    assert.ok(reply.tree.includes('"固定到顶部" = "1"'))
    assert.ok(reply.tree.includes('https://example.com/project') && reply.tree.includes(until))
    assert.equal(readFileSync(join(work, 'receipt-' + run), 'utf8'), 'ok')
    const m = reply.metrics
    sent += m.dispatched
    result(['ok', Math.round(m.firstInputMs), Math.round(m.totalMs), m.dispatched, m.reads].join('\t'))
    console.log('PASS', JSON.stringify({ mode, status: reply.status, ...m }))
  }
  async function main() {
    const owner = await ctx.agents.create({ sessionId: randomUUID(), meta: { cwd: resolve(work) } })
    agent = owner.agent
    try {
      const { caps, transport } = await call({ op: 'status' })
      console.log('STATUS', transport, caps.platform, 'sessionLocked', caps.sessionLocked)
      assert.equal(caps.platform, 'windows')
      assert.equal(caps.sessionLocked, false)
      assert.equal(transport, program ? 'cua_run_code' : 'cua')
      const { windows } = await call({ op: 'windows', app })
      const visible = windows.filter(w => w.isOnScreen)
      assert.equal(visible.length, 1)
      assert.equal(visible[0].title, title)
      id = visible[0].windowId
      while (!existsSync(join(work, 'stop'))) {
        const file = join(work, 'start-' + run)
        if (!existsSync(file)) { await delay(125); continue }
        const mode = readFileSync(file, 'utf8')
        if (!mode) { await delay(25); continue }
        assert.ok(['apply', 'task'].includes(mode))
        await trial(mode)
        if (check && run === pairs * 2) {
          const history = await call({ op: 'history' })
          assert.equal(history.runs.at(-1).dispatched, 4)
          assert.equal(sent, pairs * 8)
          assert.equal(mode, 'apply')
          break
        }
        run++
      }
    } finally {
      await owner.dispose()
    }
  }
  setTimeout(() => main().then(() => process.exit(0), e => {
    console.error(e)
    result('error\t' + e.message.replace(/[\t\r\n]/g, ' '))
    process.exit(1)
  }), 500)
}
