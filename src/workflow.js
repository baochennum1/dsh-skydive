// Compile bounded, declarative requests into the same reviewed action language.
// No value supplied in a field or label may introduce another instruction.
const labels = description => ({ type: 'array', items: { type: 'string' }, description })
const pairs = description => ({ type: 'array', items: { type: 'array', items: { type: 'string' } }, description })
export const workflowOptions = {
  menu: { type: 'string', description: 'apply only. Open a unique popup/menu button containing this item name.' },
  path: labels('apply only. Invoke unique labels in order, for example a settings page or menu command.'),
  fields: pairs('apply only. Exact [field label, value] pairs. Read back each write.'),
  enable: labels('apply only. Checkbox labels to turn on.'),
  disable: labels('apply only. Checkbox labels to turn off.'),
  submit: { type: 'string', description: 'apply only. Final button label. Use until for independent receipt text.' },
  replacements: pairs('apply only. Plain-text document [exact old line, new line] pairs. Select all, preserve other lines, verify and save with Cmd+S after approval.'),
}

const clean = text => {
  if (typeof text !== 'string' || !text.trim() || /[\x00-\x1f\x7f\u2028\u2029]/u.test(text)) {
    throw new Error('Expected one non-empty literal line')
  }
  return text
}
const list = value => {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > 32) throw new Error('Expected a list of up to 32 items')
  return value
}
const entries = pairs => list(pairs).map(pair => {
  if (!Array.isArray(pair) || pair.length !== 2) throw new Error('Expected a pair of literal strings')
  return pair.map(clean)
})

export function compile(args) {
  if (args?.op !== 'apply') return args
  const { menu, path, fields, enable, disable, submit, replacements, ...base } = args
  if (Object.keys(base).some(k => !['op', 'app', 'windowId', 'mode', 'frame', 'query', 'until', 'timeoutMs'].includes(k)) ||
      base.mode === 'drive') throw new Error('Use apply with labels or replacements and background or preview mode')
  const lines = []
  const targets = new Set()
  const unique = label => {
    const name = clean(label).trim()
    if (targets.has(name) || name.includes(' = ')) throw new Error('Duplicate or ambiguous field name')
    targets.add(name)
    return name
  }
  if (menu !== undefined) lines.push('menu ' + clean(menu))
  for (const label of list(path)) lines.push('find ' + clean(label))
  for (const [label, value] of entries(fields)) lines.push('fill ' + unique(label) + ' = ' + value)
  for (const label of list(enable)) lines.push('check ' + unique(label))
  for (const label of list(disable)) lines.push('uncheck ' + unique(label))
  if (submit !== undefined) lines.push('find ' + clean(submit))
  if (replacements !== undefined) {
    if (lines.length || base.until !== undefined) throw new Error('Document replacement must be the only workflow')
    lines.push('key cmd+a', 'replace-lines ' + JSON.stringify(entries(replacements)), 'key cmd+s')
  }
  return { ...base, op: 'act', plan: lines.join('\n') }
}
