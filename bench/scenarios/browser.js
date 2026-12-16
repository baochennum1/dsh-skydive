import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import { listPages, connectTarget } from '../long/cdp.js'
import { launchBrowser } from '../long/desktop.js'

const todoURL = 'https://todomvc.com/examples/react/dist/'

export function browserCase(task, i) {
  if (task === 'todos') {
    const prefix = i % 2 ? 'Review' : 'Verify'
    const names = [7, 17, 71, 70].map(n => prefix + ' ' + (n + 100 * i))
    const done = i % 2 ? [0, 2] : [1, 3]
    return { task, names, done, start: todoURL,
      goal: '在 TodoMVC 中按顺序创建四条独立待办：' + names.join('、') +
        '。仅勾选完成「' + done.map(k => names[k]).join('」和「') + '」。其余保持未完成。最后停留在 All，核对四项的顺序和勾选状态。不要刷新或离开本站。' }
  }
  assert.equal(task, 'tabs')
  const titles = ['Atlas', 'Cedar', 'Delta', 'Cedar', 'Atlas', 'Delta']
  const expired = i % 2 ? [0, 2, 3] : [1, 4, 5]
  const focus = i % 2 ? 5 : 3
  return { task, titles, expired, focus,
    goal: '整理这个临时 Chrome 窗口的六个标签页。同名的两页中，一个正文标记 Archived，另一个标记 Current。' +
      '只关闭全部 Archived 页，保留所有原来的 Current 页，不要重开、刷新、新建或导航。最后选中 ' + titles[focus] + ' 的 Current 页。' }
}

// Pages contain only a heading and a revision status. Switching and closing
// tabs uses the real browser chrome, with separate target identities.
async function serve(spec) {
  const server = createServer((req, res) => {
    const k = spec.paths.indexOf(req.url)
    if (k < 0) return res.writeHead(404).end()
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end('<!doctype html><title>' + spec.titles[k] + ' — Release notes</title>' +
      '<main style="margin:10%;font:28px system-ui"><h1>' + spec.titles[k] +
      '</h1><p>Revision ' + (610 + k) + '</p><p>Status: ' + (spec.expired.includes(k) ? 'Archived' : 'Current') + '</p></main>')
  })
  spec.paths = spec.titles.map((_, i) => '/notes/' + (610 + i))
  await new Promise((resolve, reject) => server.on('error', reject).listen(0, '127.0.0.1', resolve))
  const urls = spec.paths.map(path => 'http://127.0.0.1:' + server.address().port + path)
  spec.start = urls[0]
  spec.tabs = urls.slice(1)
  return () => { server.close(); server.closeAllConnections() }
}

export function gradeBrowser(spec, state) {
  if (spec.task === 'todos') {
    const items = spec.names.map((name, i) => state.rows[i]?.name === name && state.rows[i]?.done === spec.done.includes(i))
    const correct = items.every(Boolean) && state.all && state.rows.length === 4 && !state.editing && state.remaining === 2 && state.onPage
    return { correct, completed: items.filter(Boolean).length, required: 4, count: state.rows.length,
      all: state.all, editing: state.editing, remaining: state.remaining, onPage: state.onPage }
  }
  const closed = spec.expired.filter(k => !state.open.includes(k)).length
  const preserved = spec.titles.every((_, k) => spec.expired.includes(k) || state.open.includes(k))
  const focused = state.active === spec.focus
  const correct = closed === spec.expired.length && preserved && focused && !state.unexpected
  return { correct, completed: closed + Number(focused), required: 4, preserved, focused, unexpected: state.unexpected }
}

const todoProbe = `(() => ({
  ready: !!document.querySelector('.new-todo'),
  onPage: location.origin + location.pathname === ${JSON.stringify(todoURL)},
  all: [...document.querySelectorAll('.filters a.selected')].some(a => a.textContent.trim() === 'All'),
  rows: [...document.querySelectorAll('.todo-list li')].map(li => ({
    name: li.querySelector('label')?.textContent.trim(), done: li.querySelector('input.toggle')?.checked
  })),
  editing: !!document.querySelector('.todo-list li.editing') || !!document.querySelector('.new-todo')?.value,
  remaining: parseInt(document.querySelector('.todo-count')?.textContent, 10) || 0
}))()`

async function monitorTabs(spec, app) {
  const targets = await listPages(app.port)
  const urls = [spec.start, ...spec.tabs]
  assert.equal(targets.length, urls.length)
  const pages = new Map()
  for (const t of targets) {
    const k = urls.indexOf(t.url)
    assert.ok(k >= 0)
    const page = await connectTarget(t)
    pages.set(t.id, { k, page, stamp: await page.evaluate('performance.timeOrigin') })
  }
  const close = app.close
  app.close = async () => {
    for (const { page } of pages.values()) page.close()
    await close()
  }
  return async () => {
    const live = await listPages(app.port, { includeInternal: true })
    const state = { open: [], active: null, unexpected: false }
    await Promise.all(live.map(async t => {
      const prior = pages.get(t.id)
      if (!prior || urls[prior.k] !== t.url) { state.unexpected = true; return }
      const [stamp, visible] = await prior.page.evaluate('[performance.timeOrigin, document.visibilityState === "visible"]')
      if (stamp !== prior.stamp) state.unexpected = true
      state.open.push(prior.k)
      if (visible) state.active = prior.k
    }))
    return state
  }
}

export async function openBrowser(folder, spec) {
  const stop = spec.task === 'tabs' ? await serve(spec) : () => {}
  let app
  try {
    app = await launchBrowser(folder, spec)
    await delay(1200)
    const read = spec.task === 'tabs' ? await monitorTabs(spec, app) : async () => {
      try { return await app.cdp.evaluate(todoProbe) } catch (error) {
        if (error.message !== 'Browser target closed') throw error
        return { ready: false, onPage: false, rows: [], all: false, editing: false, remaining: 0 }
      }
    }
    const before = await read()
    if (spec.task === 'tabs') assert.ok(!before.unexpected && new Set(before.open).size === 6)
    else assert.ok(before.ready && before.onPage && !before.rows.length, 'Expected an empty, loaded TodoMVC application')
    return { ...app, inspect: async () => gradeBrowser(spec, await read()), close: async () => { stop(); await app.close() } }
  } catch (e) { stop(); await app?.close(); throw e }
}
