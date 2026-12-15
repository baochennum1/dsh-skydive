import { readFileSync } from 'node:fs'
import { compile, workflowOptions } from './workflow.js'
import { grammar } from './commands.js'
import { Snapshot } from './snapshot.js'
import { createDriver } from './dsh.js'
import { metrics, report, validate } from './run.js'

export const name = 'dsh-skydive'
export const inject = ['tools', 'agents']

const string = description => ({ type: 'string', description })
const parameters = {
  type: 'object', required: ['op'], additionalProperties: false,
  properties: {
    op: { type: 'string', enum: ['status', 'apps', 'windows', 'observe', 'watch', 'act', 'apply', 'task', 'history', 'stop'] },
    app: string('Application selector for windows/observe/watch/act/task. DSH may launch it after approval.'),
    windowId: string('Explicit DSH window ID. Omit only with one visible window.'),
    query: string('Filter AX lines by literal terms separated by |, or search installed apps.'),
    frame: string('Prior frame for change detection or stale input rejection.'),
    mode: { type: 'string', enum: ['preview', 'guide', 'background', 'drive'],
      description: 'Preview by default. Background sends app input. Drive requests DSH system input where supported.' },
    ...workflowOptions,
    plan: string('Only for act. Omit for task. ' + grammar),
    goal: string('task only. Natural language goal, sent with the selected window to the configured DSH model.'),
    until: string('Use independent receipt text. Avoid text echoed in a field. Skip input if already present.'),
    timeoutMs: { type: 'integer', description: 'Per observation wait, 1..15000 ms.' },
    rounds: { type: 'integer', description: 'Planner bursts, 1..6. Multiple require until.' },
    reuseMs: { type: 'integer', description: 'Opt in to one recent AX frame for a single find/invoke. Requires matching frame and windowId, max 500 ms.' },
    screenOnly: { type: 'boolean', description: 'Screenshot without reading AX. For canvas observation, pointer input and frame change detection only.' },
    vision: { type: 'boolean', description: 'Include a DSH window screenshot. Off by default.' },
  },
}

function render(_, value) {
  const { image, ...result } = value
  const guidance = result.status === 'dispatched' || result.status === 'repeat-blocked'
    ? 'Check the current tree for the requested result. Do not repeat an input to verify it. Use watch for pending changes.'
    : undefined
  return [{ type: 'text', text: JSON.stringify({ guidance, ...result }) }, ...(image ? [image] : [])]
}

export function apply(ctx, config = {}) {
  const route = config.planner
  const voice = config.voice === true && process.platform === 'darwin'
  const schema = voice ? { ...parameters, properties: {
    ...parameters.properties, op: { ...parameters.properties.op, enum: [...parameters.properties.op.enum, 'voice'],
      description: 'Use voice only upon explicit user request for the local voice panel, with an exact app and windowId. Omit other options except mode (preview or background).' },
  } } : parameters
  if (route !== undefined && (!route || typeof route.provider !== 'string' || !route.provider ||
      typeof route.model !== 'string' || !route.model)) throw new Error('planner requires provider and model')
  const active = new Map()
  const handles = new WeakMap()
  const snapshots = new WeakMap()
  const guards = new WeakMap()
  ctx.on('agent/turn-stopping', ({ agent }) => { guards.delete(agent) })
  const history = new WeakMap()
  const shutdown = new AbortController()
  const cancel = agent => active.get(agent)?.controller.abort(new Error('Computer use stopped'))
  ctx.on('agent/disposed', ({ agent }) => cancel(agent))
  ctx.effect(() => async () => {
    shutdown.abort()
    await Promise.allSettled([...active.values()].map(v => v.promise))
  }, 'cua-flow.shutdown')
  ctx.inject(['skills'], scope => {
    scope.skills.register({ name: 'cua-flow', provider: name, source: 'runtime',
      description: 'Stream desktop actions, watch a window and verify a multi-step UI task with cua_flow.',
      content: readFileSync(new URL('../SKILL.md', import.meta.url), 'utf8') })
  })
  ctx.tools.register({
    name: 'cua_flow', parameters: schema, output: { schema: {}, render },
    description: 'Operate one window. For settings, forms or plain-text line edits use one apply with app, mode=background and structured labels (menu, path, fields, enable, disable, submit), or replacements alone for select-all, edit and save on Mac. If any value, label or result depends on reading the screen, start with task and describe the entire goal. Never guess labels or translate them. Prefer invoke over click. Combine known field edits and the final button. Only for fully known labels and values use ONE call {"op":"act","app":"…","mode":"background","plan":"fill Name = Sam\\ncheck Alerts\\nfind Apply","until":"visible success text"}. Include the final button. For all dynamic tasks use ONE call {"op":"task","app":"…","mode":"background","goal":"…","until":"visible success text","rounds":4}. Never combine goal and plan. Read the returned tree. Never repeat a completed action.',
    async execute(args, exec) {
      const { agent } = exec
      if (!agent || exec.host) throw new Error('A local DSH agent is required')
      const operation = args?.op
      args = compile(args)
      const panel = voice && operation === 'voice'
      if (!panel) validate(args)
      if (exec.parent && ctx.tools.get('run_code', agent)) {
        if (panel) throw new Error('Use the voice panel from the standard preset')
        const url = JSON.stringify(new URL('./ptc.js', import.meta.url).href)
        return { status: 'ptc', instruction: 'Initialize once in run_code, then call await flow(args). No input was dispatched.',
          code: 'var { connectFlow } = await import(' + url + '); var flow = connectFlow(() => tools)' }
      }
      if (args.op === 'history') return { runs: history.get(agent) ?? [] }
      if (args.op === 'stop') {
        const stopping = active.has(agent)
        cancel(agent)
        return { stopping }
      }
      if (active.has(agent)) throw new Error('Another desktop operation is running for this agent')
      const controller = new AbortController()
      const signal = AbortSignal.any([exec.signal, controller.signal, shutdown.signal, AbortSignal.timeout(120000)])
      const stats = metrics()
      const started = performance.now()
      const entry = { controller }
      active.set(agent, entry)
      let status = 'failed'
      try {
        const retained = handles.get(agent) ?? new Map()
        handles.set(agent, retained)
        const driver = createDriver(ctx, exec, route, retained)
        if (exec.toolStep) {
          driver.guard = guards.get(agent) ?? { key: null }
          guards.set(agent, driver.guard)
        }
        driver.snapshot = snapshots.get(agent) ?? new Snapshot()
        snapshots.set(agent, driver.snapshot)
        entry.promise = panel
          ? import('./voice/session.js').then(mod => mod.voiceSession(args, driver, signal, stats))
          : driver.execute(args, signal, stats)
        const result = await entry.promise
        status = result.status ?? 'ok'
        return result
      } catch (error) {
        snapshots.get(agent)?.clear()
        if (signal.aborted || /STALE_APP|APP_ACCESS|UNKNOWN_TOOL|NATIVE_|CONNECTION|SESSION_LOCKED/.test(error.message)) handles.delete(agent)
        if (signal.aborted) throw signal.reason
        throw new Error(`${error.message} (${stats.dispatched} acknowledged inputs. Inspect before retrying.)`)
      } finally {
        active.delete(agent)
        stats.totalMs = performance.now() - started
        const record = { op: operation, status: signal.aborted ? 'cancelled' : status, ...report(stats) }
        history.set(agent, [...(history.get(agent) ?? []).slice(-19), record])
      }
    },
  })
}
