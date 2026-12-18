// The program transport and the single-action worker serialize exceptions as
// text. Only recognize known capability/access failures, not selector errors.
export function stopReason(operation, error) {
  const message = error?.message ?? ''
  if (error?.code === 'CUA_MISSING') return 'CUA_MISSING'
  if (/An unlocked desktop is required|\bSESSION_LOCKED\b/.test(message)) return 'DESKTOP_LOCKED'
  if (/Approval denied or unavailable|\bAPP_ACCESS_(?:DENIED|REQUIRED|REVOKED)\b/.test(message)) return 'ACCESS_DENIED'
  if (operation === 'status' || /\b(?:CUA_CAPABILITY_CHECK_FAILED|UNKNOWN_TOOL|NATIVE_(?:CLOSED|DISPOSED|EOF|EXITED|CONNECT|STARTUP))\b/.test(message)) {
    return 'CHECK_FAILED'
  }
}

const guidance = {
  CUA_MISSING: '当前会话没有可用的电脑操作工具。请检查 DSH 的 Computer Use 和标准预设，在新会话中只检查 status。',
  DESKTOP_LOCKED: '无法确认桌面已解锁。请检查桌面状态。',
  ACCESS_DENIED: '操作未获授权。请勿重试或绕过授权。',
  CHECK_FAILED: '无法确认电脑操作可用。请检查 DSH 的 Computer Use 配置及系统权限。',
}

const stop = '电脑操作已停止，任务未确认完成。本轮禁止改用其他工具、终端或脚本，也不得直接读写应用数据。'

// concludeTurn only affects the next model step. Other calls in the same
// batch can still reach DSH's approval and dispatch pipeline.
export function turnBoundary(ctx) {
  const stopped = new WeakSet()
  const deny = exec => stopped.has(exec.agent) ? stop : undefined
  ctx.on('tools/pre-execute', (exec, next) => {
    const reason = deny(exec)
    return reason ? { kind: 'deny', reason } : next()
  })
  ctx.tools.guard?.(deny)
  ctx.on('agent/status', ({ agent, status }) => {
    if (status === 'idle') stopped.delete(agent) // cancelled turns can skip turn-stopping
  })
  return {
    clear: agent => stopped.delete(agent),
    block(exec, reason, metrics) {
      stopped.add(exec.agent)
      const message = guidance[reason] + stop
      if (!exec.concludeTurn) throw new Error(message)
      exec.concludeTurn()
      return { status: 'blocked', reason, guidance: message, metrics }
    },
  }
}
