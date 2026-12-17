// The harness may answer the isolated fixture's access and task questions.
// Action-level approval must always follow the host's normal review path.
export function trialApproval(q, apps, next, { goal, onApproval } = {}) {
  const subject = q.intent?.subject?.name
  const allow = () => {
    if (!q.intent?.approve) throw new Error('Missing approval option')
    onApproval?.()
    return { answers: [{ id: q.id, selected: [q.intent.approve] }] }
  }
  if (q.id === 'cua-app-access' && subject && [...apps.values()].includes(subject)) return allow()
  if (subject && apps.has(subject) && q.intent?.kind === 'approval' && q.id?.startsWith('cua-flow-')) {
    const detail = JSON.parse(q.detail)
    if (detail?.app === subject && detail.mode === 'background') {
      if (detail.step || detail.risk || q.id.startsWith('cua-flow-action-')) return next()
      // Earlier releases used a plain UUID for the goal question.
      if (/^cua-flow-(?:goal-)?[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(q.id) &&
          typeof detail.goal === 'string' && detail.goal.trim() &&
          (goal === undefined || goal === detail.goal)) return allow()
    }
  }
  throw new Error('Outside the assigned benchmark scope')
}
