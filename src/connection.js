// Standalone so the program transport can perform selection in a single host crossing.
// This function has no captures. Only validated JSON data crosses into the program.
export async function connect(request, call) {
  const { op, app, windowId, query } = request
  const caps = await call('getCapabilities', {})
  if (op === 'status') return { caps }
  if (caps.sessionLocked !== false) throw new Error('An unlocked desktop is required')
  if (op === 'apps') return { apps: query ? await call('findApps', { query }) : await call('listApps', {}) }
  const appHandle = request.retained ?? (await call('getApp', { selector: app })).appHandle
  if (!appHandle) throw new Error('Application access unavailable')
  let selected = windowId
  if (!selected || op === 'windows') {
    const windows = await call('listWindows', { appHandle })
    const visible = windows.filter(w => w.isOnScreen)
    if (op === 'windows' || visible.length !== 1) return { appHandle, windows }
    selected = visible[0].windowId
  }
  const target = { appHandle, windowId: selected, caps }
  if (request.read) {
    const start = Date.now()
    target.first = await call('getState', { appHandle, windowId: selected, ...request.read })
    target.readMs = Date.now() - start
  }
  return target
}
