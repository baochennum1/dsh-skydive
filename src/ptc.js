// For DSH program presets. Always resolve bindings from the active run_code call.
import { connect } from './connection.js'
import { run, validate } from './run.js'
import { Snapshot } from './snapshot.js'

export function connectFlow(getTools, plan) {
  const handles = new Map()
  const snapshot = new Snapshot()
  const history = []
  let current
  const driver = {
    transport: 'ptc', snapshot,
    async call(method, params, signal) {
      signal.throwIfAborted()
      const result = await getTools().cua({ method, params })
      signal.throwIfAborted()
      return result
    },
    async connect({ op, app, windowId, query }, signal, stats) {
      const target = await connect({ op, app, windowId, query, retained: handles.get(app) }, (method, params) => {
        stats.calls++
        return driver.call(method, params, signal)
      })
      if (target.appHandle) handles.set(app, target.appHandle)
      return target
    },
    async approve(detail, signal) {
      const ask = getTools().ask_user_question
      if (!ask) return false
      const { answers } = await ask({ questions: [{ id: 'flow-review',
        question: 'Allow this desktop operation once? ' + JSON.stringify(detail),
        options: [{ label: 'Deny' }, { label: 'Allow once' }] }] })
      signal.throwIfAborted()
      const row = answers?.find(r => r.id === 'flow-review')
      return !row?.custom?.trim() && row?.selected?.length === 1 && row.selected[0] === 'Allow once'
    },
    plan: plan ?? (() => { throw new Error('For model planning use the standard preset or supply a chunk source') }),
  }
  return async function flow(args) {
    validate(args)
    if (args.op === 'history') return { runs: structuredClone(history) }
    if (args.op === 'stop') {
      current?.abort()
      return { stopping: !!current }
    }
    if (current) throw new Error('Another operation is running')
    current = new AbortController()
    try {
      const signal = AbortSignal.any([current.signal, AbortSignal.timeout(120000)])
      const result = await run(args, driver, signal)
      history.push({ op: args.op, status: result.status ?? 'ok', ...result.metrics })
      if (history.length > 20) history.shift()
      return result
    } catch (error) {
      snapshot.clear()
      if (current.signal.aborted || /STALE_APP|APP_ACCESS|UNKNOWN_TOOL|NATIVE_|CONNECTION/.test(error.message)) handles.clear()
      throw error
    } finally {
      current = undefined
    }
  }
}
