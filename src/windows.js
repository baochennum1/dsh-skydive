// DSH's Windows provider emits UI Automation control types and RuntimeIds.
// Translate only structured fields. Keep every native ID and snapshot unchanged.
const roles = new Map(Object.entries({
  Edit: 'TextField', Document: 'TextArea', Text: 'StaticText', DataGrid: 'Table',
  TabItem: 'RadioButton subrole=AXTabButton', Hyperlink: 'Link',
}))
const native = /^([ \t]*- \[(-?\d+(?:\/-?\d+)*)\] )([A-Za-z]+)((?: (?:disabled|focused|(?:selected|expanded|valueWritable|selectionWritable)=(?:true|false|unknown)))*)((?: "(?:[^"\\]|\\.)*")?)( = (?:"(?:[^"\\]|\\.)*"|unavailable))?(?= |$)(.*)$/u
const quoted = /"(?:[^"\\]|\\.)*"/gu
const secret = /password|passcode|passwd|密码|口令|密碼|パスワード/iu
const title = /^\s*- \[[\d/-]+\] AX(\w+)(?: [\w.-]+(?:=[\w.-]+)?)* ("(?:[^"\\]|\\.)*")(?= |$)/u

export function windowsTree(tree) {
  let redactedDepth = Infinity
  return tree.split(/\r?\n/).map(line => {
    const depth = line.search(/\S/)
    if (depth < 0) return ''
    if (depth > redactedDepth) {
      // A composite password box can put keyboard focus on its inner editor.
      // Retain only the focus signal, never a child ID, title or value.
      return native.exec(line)?.[4].includes(' focused') ? 'AXSecureTextField focused' : ''
    }
    redactedDepth = Infinity
    const parts = native.exec(line)
    if (!parts) return line
    const [, prefix, , type, flags, rawName, rawValue = '', tail] = parts
    // The provider may JSON-escape non-ASCII text. Canonicalize it once so
    // label lookups and literal receipts see the same text as the user.
    const name = rawName.replace(quoted, unescapeJson)
    let value = rawValue.replace(quoted, unescapeJson)
    const extra = tail.replace(quoted, unescapeJson)
    const edit = ['Edit', 'Document', 'ComboBox'].includes(type)
    // Password edits can be ordinary writable "Edit" nodes with no readable
    // value. Keep only a focus sentinel for the shared redaction logic.
    if (edit && (value === ' = unavailable' || secret.test(name) ||
        secret.test(/ automationId=("(?:[^"\\]|\\.)*")/u.exec(extra)?.[1] ?? '') ||
        (!value && type === 'Edit'))) {
      redactedDepth = depth
      return prefix + 'AXSecureTextField' + flags
    }
    if (type === 'CheckBox' && (value === ' = "true"' || value === ' = "false"')) {
      value = value === ' = "true"' ? ' = "1"' : ' = "0"'
    }
    let role = roles.get(type) ?? type
    if (type === 'Button' && flags.includes(' expanded=') && extra.includes('"ExpandCollapse"')) role = 'MenuButton'
    return prefix + 'AX' + role + flags + name + value + extra
  }).join('\n')
}

function unescapeJson(token) {
  try { return JSON.stringify(JSON.parse(token)) } catch { return token }
}

// An unnamed editor or a repeated label cannot be safely rebound by title.
// A replacement RuntimeId is a new target, even if it echoes the expected text.
const valueRow = /^\s*- \[[\d/-]+\] AX(\w+)(?: [\w.-]+(?:=[\w.-]+)?)*(?: ("(?:[^"\\]|\\.)*"))? = ("(?:[^"\\]|\\.)*")(?= |$)/u
export function windowsValueCheck(view, id, expected) {
  const before = valueRow.exec(view.elements.get(id))
  return next => {
    if (!before || next.secureFocus || next.incomplete) return false
    const after = valueRow.exec(next.elements.get(id))
    return !!after && after[1] === before[1] && after[2] === before[2] && JSON.parse(after[3]) === expected
  }
}

// Do not invoke a control on a partial name, an edit value, help text, or a
// pattern/automation ID. UIA may expose the same title on a button and its text.
export function windowsMatch(row, step) {
  const hit = title.exec(row)
  if (!hit) return false
  const [, role, label] = hit
  if (step.op === 'menu') {
    return role === 'MenuButton' && JSON.parse(label).toLowerCase().includes(step.text.toLowerCase())
  }
  return /^(Button|CheckBox|MenuButton|RadioButton|MenuItem|ListItem|TreeItem|Link)$/.test(role) &&
    JSON.parse(label).toLowerCase() === step.text.toLowerCase()
}

// A Windows UIA tree includes a lot of non-visible metadata. An automationId,
// a pattern, and the value echoed by an editor are not success receipts.
export function windowsContains(tree, expected, independent = false) {
  const term = expected.toLowerCase()
  let editorDepth = Infinity
  for (const row of tree.split('\n')) {
    const depth = row.search(/\S/)
    if (depth < 0 || depth > editorDepth) continue
    editorDepth = Infinity
    if (independent && /^\s*- \[[\d/-]+\] AX(TextField|TextArea|ComboBox)\b/.test(row)) {
      editorDepth = depth
      continue
    }
    const match = title.exec(row)
    if (match && JSON.parse(match[2]).toLowerCase().includes(term)) return true
    if (!independent) {
      const value = /^ = ("(?:[^"\\]|\\.)*")/u.exec(match ? row.slice(match[0].length) :
        row.replace(/^\s*- \[[\d/-]+\] AX\w+(?: [\w.-]+(?:=[\w.-]+)?)*/, ''))
      if (value && JSON.parse(value[1]).toLowerCase().includes(term)) return true
    }
  }
  return false
}

export function windowsStep(step) {
  if (step.changes) throw new Error('Windows requires a named writable field. Paragraph replacement is macOS-only.')
  if (step.op !== 'key') return step
  const mods = step.mods.map(m => m === 'command' ? 'control' : m === 'option' ? 'alt' : m)
  const key = step.key === 'return' ? 'enter' : step.key === 'forwarddelete' ? 'delete' : step.key
  if (new Set(mods).size !== mods.length || mods.includes('fn') || mods.includes('win') ||
      (mods.includes('alt') && key === 'tab') ||
      (mods.some(m => m === 'control' || m === 'alt') && ['escape', 'esc'].includes(key)) ||
      (mods.includes('control') && mods.includes('alt') && key === 'delete')) {
    throw new Error('Unsupported Windows shortcut for a single application window')
  }
  return { ...step, key, mods }
}
