// Offline timing analysis for one local DSH session. Never echo paths, tool
// arguments, session identifiers, text, attachments or raw errors.
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

const measures = ['connectMs', 'observeMs', 'axMs', 'axToolMs', 'axCalls', 'expandedCalls',
  'retries', 'retryMs', 'screenshotMs', 'summarizeMs', 'modelWaitMs', 'totalMs', 'dispatched']
const methods = new Set(['getCapabilities', 'getApp', 'listWindows', 'getState', 'screenshot'])

export async function* observationTimings(lines) {
  const pending = new Map()
  let program = 0, previousRoot, lastReadEnd
  for await (const line of lines) {
    if (!line.trim()) continue
    const { type, time, data } = JSON.parse(line)
    if (!data || !Number.isSafeInteger(time)) continue
    if (type === 'turn/start') lastReadEnd = undefined
    if (type === 'tool/ptc-dispatch-start' && data.name === 'cua') {
      const { method, params } = data.arguments ?? {}
      if (!methods.has(method) || !data.subCallId || !data.rootCallId) continue
      if (previousRoot !== data.rootCallId) {
        previousRoot = data.rootCallId
        program++
      }
      const row = { program, method }
      if (method === 'getState') {
        row.expanded = params?.maxElements === 4000
        if (lastReadEnd !== undefined && time >= lastReadEnd) row.gapMs = time - lastReadEnd
      }
      pending.set(data.subCallId, { row, time, root: previousRoot })
    } else if (type === 'tool/ptc-dispatch') {
      const start = pending.get(data.subCallId)
      if (!start || data.rootCallId !== start.root) continue
      pending.delete(data.subCallId)
      if (time < start.time) continue
      if (start.row.method === 'getState') lastReadEnd = time
      yield { ...start.row, ms: time - start.time, failed: data.isError === true }
    } else if (type === 'tool/result') {
      lastReadEnd = undefined
      const blocks = data.message?.content
      if (!Array.isArray(blocks)) continue
      for (const block of blocks) {
        if (block?.type !== 'text' || typeof block.text !== 'string' || !block.text.includes('"metrics"')) continue
        let m
        try { m = JSON.parse(block.text)?.metrics } catch { continue }
        if (!Number.isFinite(m?.observeMs) || !Number.isFinite(m?.totalMs)) continue
        yield { metrics: Object.fromEntries(measures.filter(k => Number.isFinite(m[k])).map(k => [k, m[k]])) }
      }
    }
  }
}

async function main(file) {
  if (!file) throw Error()
  // DSH writes concatenated frames. The Node 22 zstd stream can stop
  // after the first frame, so use the zstd CLI for compressed sessions.
  const child = /\.zstd?$/.test(file) ? spawn('zstd', ['-qdc', '--', file],
    { stdio: ['ignore', 'pipe', 'ignore'] }) : null
  const exit = child && once(child, 'close').catch(() => [1])
  const input = child?.stdout ?? createReadStream(file)
  let count = 0
  try {
    for await (const row of observationTimings(createInterface({ input, crlfDelay: Infinity }))) {
      console.log(JSON.stringify(row))
      count++
    }
    if (exit && (await exit)[0] !== 0) throw Error()
  } finally {
    input.destroy()
    if (child && child.exitCode === null) child.kill()
  }
  if (!count) console.error('No paired desktop reads or observation metrics found.')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2]).catch(() => {
    console.error('Cannot read session. Supply one complete local session.v4.jsonl.zstd or JSONL file.')
    process.exitCode = 1
  })
}
