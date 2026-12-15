import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'

export const treeLimits = Object.freeze({ maxElements: 1200, maxDepth: 32 })
const secure = /AXSecureTextField|AXSecureInput|password(?:field| edit)|密码框/i
const actionable = /^\s*-?\s*\[([\w.:-]+)\]\s+/
const costly = /\b(send|submit|purchase|pay|buy|checkout|delete|remove|trash|erase|confirm|post|publish|transfer|allow|grant|install|subscribe|share|discard|sign in|password|token|secret)\b|发送|提交|支付|购买|删除|移除|确认|转账|授权|发布|分享|密码|密钥|安装|允许/iu

export function summarize(state, image) {
  const rows = state.tree.split('\n')
  const visible = rows.filter(row => !secure.test(row))
  const tree = visible.join('\n')
  const elements = new Map()
  for (const row of visible) {
    const id = actionable.exec(row)?.[1]
    if (id) elements.set(id, elements.has(id) ? null : row)
  }
  const bounds = state.windows?.find(w => w.windowId === state.windowId)?.bounds
  const material = [state.appHandle, state.windowId, state.focusedWindowId, bounds, state.truncated,
    state.hasUnreadableElements, tree, image?.attachment?.attachmentId ?? image?.attachmentId]
  const frame = createHash('sha256').update(JSON.stringify(material)).digest('hex').slice(0, 24)
  return { frame, tree, elements, image, at: performance.now(), time: Date.now(),
    snapshotId: state.snapshotId, focused: state.focusedWindowId,
    secureFocus: rows.some(row => secure.test(row) && /\bfocused\b/.test(row)),
    incomplete: Boolean(state.truncated || state.hasUnreadableElements) }
}

export function publicFrame(view, query, prior) {
  const result = { frame: view.frame, capturedAt: view.time, incomplete: view.incomplete }
  if (prior === view.frame) return { ...result, changed: false }
  if (prior) result.changed = true
  const text = query ? view.tree.split('\n').filter(row => contains(row, query)).join('\n') : view.tree
  if (text.length > 12000) result.incomplete = true
  result.tree = text.slice(0, 12000)
  if (view.image) result.image = view.image
  return result
}

export function contains(text, query) {
  return text.toLowerCase().includes(query.toLowerCase())
}

export function resolve(step, view, target, mode) {
  const { appHandle, windowId, caps } = target
  const scope = { appHandle, windowId }
  const drive = mode === 'drive'
  let row, id = step.id
  if (step.op === 'find') {
    const hits = [...view.elements].filter(([, label]) => label && contains(label, step.text))
    if (hits.length !== 1 || view.incomplete) throw new Error('Need one unambiguous match in a complete window tree')
    id = hits[0][0]
  }
  if (id !== undefined) {
    row = view.elements.get(id)
    if (!row || /\bdisabled\b/.test(row)) throw new Error('Missing, ambiguous or disabled element. Observe again.')
  }
  const element = { snapshotId: view.snapshotId, elementId: id }
  const point = { x: step.x, y: step.y, relative: true }
  let method, params
  switch (step.op) {
    case 'invoke': case 'find':
      method = 'invoke'
      params = element
      break
    case 'click':
      method = 'click'
      params = { ...(row ? element : point), ...(step.kind === 'double' && { clickCount: 2 }),
        ...(step.kind === 'right' && { mouseButton: 'right' }) }
      break
    case 'move':
      method = 'mouseMove'
      params = point
      break
    case 'drag':
      method = 'drag'
      params = { fromX: step.from.x, fromY: step.from.y, toX: step.to.x, toY: step.to.y, relative: true }
      break
    case 'scroll':
      method = 'scroll'
      params = { ...point, deltaLinesX: step.dx, deltaLinesY: step.dy }
      break
    case 'set': case 'select':
      method = step.op === 'set' ? 'setValue' : 'selectText'
      params = { ...element, [step.op === 'set' ? 'value' : 'text']: step.text }
      break
    case 'type': case 'key': case 'paste': {
      if (view.secureFocus) throw new Error('Secure input requires manual takeover')
      if (!caps.keyboard.includes('window')) {
        if (!caps.keyboard.includes('app') || view.focused !== windowId) {
          throw new Error('Target is not the focused window of the application')
        }
        delete scope.windowId
      }
      method = { type: 'typeText', key: 'pressKey', paste: 'paste' }[step.op]
      params = step.op === 'key' ? { key: step.key, modifiers: step.mods } : { text: step.text }
      break
    }
    default: throw new Error('Unsupported action')
  }
  if (!caps.methods.includes(method)) throw new Error('Unavailable operation: ' + method)
  const system = drive && ['pressKey', 'click', 'mouseMove', 'drag'].includes(method)
  if (system && !caps.systemInput) throw new Error('System input is disabled in DSH')
  const op = { method, params: { ...scope, ...params, ...(system && { useSystemInput: true }) } }
  const keyRisk = step.op === 'key' && (['return', 'enter', 'delete', 'forwarddelete', 'backspace', 'space'].includes(step.key) ||
    step.mods.some(m => ['control', 'command', 'win'].includes(m)) && !['a', 'c', 'f', 'l', 't', 'tab'].includes(step.key))
  const approval = system || keyRisk || costly.test(row?.split(" actions=")[0] ?? '') || costly.test(step.text ?? '') ||
    (!row && ['click', 'drag'].includes(step.op))
  return { op, approval, label: row?.slice(0, 240) ?? '' }
}

// One owner per window for the duration of a run. Only the host holds handles.
export class Surface {
  constructor(call, target, signal, metrics, vision) {
    Object.assign(this, { call, target, signal, metrics, vision })
  }

  async read() {
    const { appHandle, windowId } = this.target
    const start = performance.now()
    const state = this.target.first ?? await this.call('getState', { appHandle, windowId, ...treeLimits })
    delete this.target.first
    if (state.appHandle !== appHandle || state.windowId !== windowId || !state.snapshotId) {
      throw new Error('Unexpected observation target')
    }
    const image = this.vision ? await this.call('screenshot', { appHandle, windowId }) : undefined
    const next = summarize(state, image)
    this.metrics.reads++
    this.metrics.observeMs += performance.now() - start
    if (this.view?.frame === next.frame) this.metrics.unchanged++
    this.view = next
    this.dirty = false
    return next
  }

  async poll({ until, frame, timeout }) {
    const deadline = performance.now() + timeout
    let pause = 35
    for (;;) {
      const view = await this.read()
      if (until ? contains(view.tree, until) : view.frame !== frame) return true
      const left = deadline - performance.now()
      if (left <= 0) return false
      await delay(Math.min(left, pause), undefined, { signal: this.signal })
      pause = Math.min(pause * 1.6, 300)
    }
  }

  async verifyUnchanged() {
    const previous = this.view.frame
    if ((await this.read()).frame !== previous) throw new Error('Window changed. Observe before resuming.')
  }
}
