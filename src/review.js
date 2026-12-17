// Inspect the resolved target, not a model's description of what it intends.
// Normalize common menu mnemonics, accessibility identifiers and invisible separators.
function normalize(text) {
  return text.normalize('NFKC').replace(/[\p{Cf}\uFE0F&]/gu, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ').replace(/\s+/gu, ' ')
}

const destructive = /\b(?:delete|del|remove|trash|erase|discard|purge|wipe|destroy|clear|empty|reset|overwrite|replace|uninstall|revoke|unsubscribe|deactivate|shred|move to (?:the )?(?:recycle )?bin|format (?:disk|drive)|cancel (?:subscription|account)|don['’]?t save)\b|🗑|⌫|⌦|删[除掉去]?|刪|移除|废纸篓|廢紙簍|垃圾[桶箱]|回收站|清[空除]|抹[掉除]|擦除|销毁|丢弃|舍弃|放弃更改|不保存|覆盖|替换|重置|格式化|恢复出厂|卸载|注销|撤销授权|撤回|解绑|解除绑定|取消订阅/iu
const sensitive = /\b(?:send|submit|purchase|pay|buy|checkout|confirm|post|publish|transfer|allow|grant|approve|authorize|install|subscribe|share|sign in|sign out|log out|password|token|secret|refund|withdraw|place order|invite)\b|发送|提交|付款|支付|购买|下单|确认|转账|退款|提现|授权|批准|同意|发布|分享|共享|邀请|密码|密钥|验证码|安装|允许|退出登录/iu
const affirmative = /^(?:yes|ok(?:ay)?|continue|proceed|accept|apply|agree|确定|继续|是|好的?|接受|应用)(?:\s*\([a-z]\))?[.！!]*$/iu

export function textRisk(text) {
  if (!text) return
  const value = normalize(text)
  if (destructive.test(value)) return 'destructive'
  if (sensitive.test(value)) return 'sensitive'
  if (affirmative.test(value.trim())) return 'confirmation'
}

function targetRisk(row, tree) {
  // Do not confuse an advertised list of available actions with a chosen
  // action. Keep titles and hints, including attributes after the list.
  const body = row.replace(/^\s*-?\s*\[[^\]]+\]\s+/, '')
    .replace(/"(?:[^"\\]|\\.)*"| actions=\[[^\]]*\]/g, token => token.startsWith('"') ? token : '')
  const title = /^AX\w+\b[^"]*("(?:[^"\\]|\\.)*")/.exec(body)?.[1]
  let name
  if (title) {
    try { name = JSON.parse(title) } catch { return 'unknown-target' }
  }
  const risk = textRisk(name) ?? textRisk(body)
  if (risk) return risk
  if (/^AX(?:Button|MenuItem|MenuButton|PopUpButton|Link)\b/.test(body) &&
      !/[\p{L}\p{N}]/u.test(name ?? '')) return 'unknown-target'
  if (/^AXButton\b/.test(body) && !/^(?:cancel|no|back|取消|否|返回)$/iu.test(name) &&
      /\bAX(?:Sheet|Dialog|Alert|ApplicationDialog|SystemDialog)\b/.test(tree) &&
      tree.split('\n').some(line => /\bAX(?:StaticText|Sheet|Dialog|Alert|Heading)\b/.test(line) &&
        textRisk(line) === 'destructive')) return 'destructive'
}

function keyRisk({ key, mods }) {
  if (['delete', 'forwarddelete', 'backspace'].includes(key)) return 'destructive'
  if (['return', 'enter', 'space'].includes(key)) return 'confirmation'
  if (!mods.length || (mods.length === 1 && mods[0] === 'shift')) {
    if (['up', 'down', 'left', 'right', 'home', 'end', 'pageup', 'pagedown', 'tab', 'esc', 'escape'].includes(key)) return
  }
  if (mods.length === 1 && ['command', 'control'].includes(mods[0]) &&
      ['a', 'c', 'f', 'l', 't', 'tab'].includes(key)) return
  if (key === 'tab' && mods.length === 2 && mods.includes('control') && mods.includes('shift')) return
  return 'shortcut'
}

export function actionRisk(step, row, system, tree) {
  if (step.op === 'key') {
    const risk = keyRisk(step)
    if (risk) return risk
  }
  if (row) {
    const risk = targetRisk(row, tree)
    if (risk) return risk
  } else if (['click', 'hold', 'drag'].includes(step.op)) return 'unknown-target'
  if (system || step.op === 'activate') return 'system-input'
  if (step.op === 'paste' && /[\r\n\t\u2028\u2029]/u.test(step.text)) return 'multiline'
  if (['set', 'type', 'paste'].includes(step.op) && !normalize(step.text).trim()) return 'destructive'
  return textRisk(step.text)
}
