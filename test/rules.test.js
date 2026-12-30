// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, change, view, ready, advance } from '../queue.js'
function setup(ctx, options) {
  ctx.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 })
  const q = initial(false)
  const act = (op, fields = {}) =>
    change(q, { epoch: q.epoch, desk: '01', ruleVersion: q.ruleVersion || 0, op, ...fields }, 'customer')
  act('rules', { rules: { ...view(q, 'customer').rules, timeout: 'missed', minutes: 1, ...options } })
  for (const service of ['A', 'B', 'A', 'A', 'A']) act('assist', { service })
  const [t] = q.tickets
  const tick = (n) => {
    ctx.mock.timers.tick(n * 1000)
    return advance(q)
  }
  return { q, t, act, tick }
}
test('重呼重新计时，过号后移两位并保留原号，到期取消', (ctx) => {
  const { q, t, act, tick } = setup(ctx, { move: 2, expiry: 2 })
  act('next', { id: t.id })
  assert.equal(tick(50), false)
  act('recall', { id: t.id })
  assert.equal(tick(59), false)
  assert.equal(tick(1), true)
  assert.equal(t.desk, null)
  assert.deepEqual(
    ready(q).map((x) => x.code),
    ['B001', 'A002', 'A003', 'A001', 'A004'],
  )
  assert.equal(tick(119), false)
  assert.ok(tick(1))
  assert.equal(t.status, 'cancelled')
  assert.equal(q.log[0].label, '过号超时取消')
  assert.equal(tick(1), false)
})
test('自动叫号只用空闲窗口，已开始办理不受超时影响', (ctx) => {
  const { q, t, act, tick } = setup(ctx, { automatic: true, timeout: 'cancelled' })
  act('pause', { desk: '02' })
  assert.ok(tick(1))
  assert.equal(q.tickets.filter((x) => x.status === 'calling').length, 2)
  act('serve', { id: t.id })
  assert.ok(tick(60))
  assert.equal(t.status, 'calling')
  assert.equal(q.tickets[1].status, 'cancelled')
  assert.equal(q.tickets[2].desk, '03')
  assert.equal(
    q.tickets.some((x) => x.desk === '02'),
    false,
  )
})
test('关闭后移时可留在已过号，旧规则提交与非法规则被拦截', (ctx) => {
  const { q, t, act, tick } = setup(ctx, { expiry: 1 })
  act('next', { id: t.id })
  assert.throws(() => act('missed', { id: t.id, ruleVersion: 0, calls: 1 }))
  assert.throws(() => act('rules', { rules: { ...q.rules, move: -1 } }))
  assert.ok(tick(60))
  assert.equal(t.status, 'missed')
  assert.ok(tick(60))
  assert.equal(t.status, 'cancelled')
})

test('过号重新入队再叫号仍按首次过号的期限取消', (ctx) => {
  const { q, t, act, tick } = setup(ctx, { expiry: 2, move: 1, automatic: true })
  q.tickets = [t]
  tick(1)
  tick(60)
  const deadline = t.expireAt
  assert.equal(t.status, 'calling')
  tick(60)
  assert.equal(t.expireAt, deadline)
  act('recall', { id: t.id })
  tick(60)
  assert.equal(t.status, 'cancelled')
  assert.equal(t.end, deadline)
})
