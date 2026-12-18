import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { trialApproval } from '../bench/approval.js'

const apps = new Map([['4242', 'Disposable']])
const intent = { kind: 'approval', approve: 'Allow once', subject: { name: '4242' } }
const detail = { mode: 'background', app: '4242', goal: 'Increment counter' }
const review = () => 'defer to host'

test('benchmark auto-replies only to the fixture access and scoped goal', () => {
  const access = { id: 'cua-app-access', intent: { ...intent, subject: { name: 'Disposable' } } }
  assert.equal(trialApproval(access, apps, review).answers[0].id, access.id)
  for (const prefix of ['cua-flow-goal-', 'cua-flow-']) {
    const q = { id: prefix + randomUUID(), intent, detail: JSON.stringify(detail) }
    assert.equal(trialApproval(q, apps, review, { goal: detail.goal }).answers[0].id, q.id)
    assert.throws(() => trialApproval(q, apps, review, { goal: 'Other' }))
    for (const change of [{ app: 'other' }, { mode: 'drive' }, { goal: '' }]) {
      assert.throws(() => trialApproval({ ...q, detail: JSON.stringify({ ...detail, ...change }) }, apps, review))
    }
  }
})

test('benchmark task permission never supplies the answer for a protected step', () => {
  let auto = 0
  const onApproval = () => auto++
  for (const prefix of ['cua-flow-action-', 'cua-flow-goal-', 'cua-flow-']) {
    const step = { ...detail, risk: 'destructive', step: { op: 'click' } }
    const q = { id: prefix + randomUUID(), intent, detail: JSON.stringify(step) }
    assert.equal(trialApproval(q, apps, review, { onApproval }), 'defer to host')
    assert.throws(() => trialApproval(q, new Map(), review))
  }
  assert.equal(auto, 0)
})
