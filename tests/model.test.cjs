const test = require('node:test')
const assert = require('node:assert/strict')
const {run, scenarios, services, serviceKeys} = require('../src/model.js')

function rows(frame, store) {
  return frame.records.filter(row => row.store === store)
}

for (const kind of Object.keys(scenarios)) {
  test(kind + ' conserves inventory and keeps consistent snapshots', () => {
    const frames = run(kind)
    for (const frame of frames) {
      const {stats, node, sold, queued, deliveries, receipts, invariants} = frame
      assert.ok(services[node])
      const [available, held, charges, confirmed] = stats
      assert.ok([...stats, sold].every(n => n === 0 || n === 1))
      assert.equal(available + held + sold, 1)
      assert.ok(confirmed <= sold && sold <= charges && charges <= held + sold)
      assert.ok(queued <= confirmed && receipts <= deliveries && receipts <= confirmed)
      assert.equal(confirmed, rows(frame, 'orders').filter(row => row.value === 'confirmed').length)
      assert.equal(confirmed, rows(frame, 'outbox').length)
      assert.equal(queued, rows(frame, 'outbox').filter(row => row.value === 'pending').length)
      assert.equal(charges, rows(frame, 'payments').length)
      assert.equal(receipts, rows(frame, 'receipts').length)
      assert.ok(invariants.length && invariants.every(check => check.ok))
      assert.ok(!frame.tx || frame.tx.length <= 5)
    }
    const end = frames.at(-1)
    assert.deepEqual(end.stats, kind === 'tenant' ? [1, 0, 0, 0] : [0, 0, 1, 1])
    assert.equal(end.queued, 0)
    assert.equal(end.receipts, kind === 'tenant' ? 0 : 1)
    assert.deepEqual(run(kind), frames)
  })
}

test('inventory commits before the order and its outbox row', () => {
  const frames = run('checkout')
  const i = frames.findIndex(f => f.op === 'orders.confirm')
  const before = frames[i - 1]
  const after = frames[i]
  assert.equal(before.op, 'inventory.confirm')
  assert.equal(before.sold, 1)
  assert.equal(before.queued, 0)
  assert.deepEqual(before.stats, [0, 0, 1, 0])
  assert.equal(after.queued, 1)
  assert.deepEqual(after.stats, [0, 0, 1, 1])
  assert.equal(rows(before, 'orders')[0].value, 'pending')
  assert.equal(rows(after, 'orders')[0].value, 'confirmed')
  assert.equal(rows(after, 'outbox')[0].value, 'pending')
  assert.equal(after.tx[0], 'BEGIN')
  assert.equal(after.tx.at(-1), 'COMMIT')
})

test('lost payment reply is resolved by reading the existing charge', () => {
  const frames = run('timeout')
  const lost = frames[4]
  assert.equal(lost.action, 'Check payment')
  assert.equal(lost.op, 'payments.timeout')
  assert.deepEqual(lost.stats, [0, 1, 1, 0])
  assert.equal(rows(lost, 'orders')[0].value, 'pending')
  assert.equal(rows(lost, 'payments')[0].value, 'paid')
  assert.equal(frames[5].op, 'payments.lookup')
  assert.deepEqual(frames[5].records, lost.records)
  assert.deepEqual(rows(frames.at(-1), 'payments'), rows(lost, 'payments'))
})

test('the first reservation wins, independent of shopper identity', () => {
  for (const first of ['A', 'B']) {
    const frames = run('race', first)
    const winner = first === 'A' ? 'Market/1042' : 'Market/1043'
    const rejected = frames.find(f => f.op === 'inventory.reject')
    assert.equal(rejected.action, 'Continue with ' + first)
    assert.equal(rejected.tx.at(-1), 'ROLLBACK')
    assert.deepEqual(rejected.stats, [0, 1, 0, 0])
    const end = frames.at(-1)
    assert.deepEqual(rows(end, 'payments').map(r => r.key), [winner])
    assert.deepEqual(rows(end, 'holds').map(r => r.key), [winner])
    assert.equal(rows(end, 'orders').find(r => r.key !== winner).value, 'rejected')
  }
})

test('lost broker acknowledgment causes two deliveries but one receipt', () => {
  const frames = run('outage')
  const [offline, lost, issued, retry, duplicate] = frames.slice(-5)
  assert.equal(offline.action, 'Restart publisher')
  assert.equal(rows(offline, 'stream').length, 0)
  assert.equal(rows(lost, 'stream').length, 1)
  assert.equal(issued.action, 'Redeliver event')
  assert.equal(issued.queued, 1)
  assert.equal(issued.receipts, 1)
  assert.equal(retry.queued, 0)
  const messages = rows(retry, 'stream')
  assert.equal(messages.length, 2)
  assert.equal(messages[0].value, messages[1].value)
  assert.notEqual(messages[0].key, messages[1].key)
  assert.equal(duplicate.deliveries, 2)
  assert.equal(duplicate.receipts, 1)
  assert.deepEqual(rows(issued, 'receipts'), rows(duplicate, 'receipts'))
})

test('two shops share a reference but receive separate read outcomes', () => {
  const frames = run('tenant')
  const denied = frames.at(-2)
  assert.equal(denied.op, 'tenant.deny')
  assert.equal(denied.action, 'Read own order')
  assert.deepEqual(rows(denied, 'orders').map(r => [r.key, r.value]), [
    ['Market/1042', 'pending'], ['Books/1042', 'draft']
  ])
  assert.equal(frames.at(-1).tx.at(-1), 'RETURN draft')
  assert.deepEqual(denied.records, frames.at(-1).records)
})

test('mutating a snapshot leaves earlier frames and future runs unchanged', () => {
  const frames = run('checkout')
  frames[1].records[0].value = 'corrupted'
  assert.equal(frames[0].records[0].value, '1 available')
  assert.equal(run('checkout')[1].records[0].value, '1 available')
})

test('directory and input validation', () => {
  assert.equal(new Set(serviceKeys).size, 12)
  assert.throws(() => run('unknown'))
  assert.throws(() => run('race', 'C'))
})
