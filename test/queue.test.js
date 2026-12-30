// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, change, view, active, dates, ready } from '../queue.js'
const act = (q, op, options = {}, owner = 'alice') =>
  change(
    q,
    {
      op,
      desk: '01',
      epoch: q.epoch,
      revision: q.revision ?? 0,
      calls: q.tickets.find((t) => t.id === options.id)?.calls,
      ...options,
    },
    owner,
  )
test('示例号票和窗口数量一致，接口不暴露设备标识', () => {
  const q = initial()
  assert.equal(q.tickets.filter((x) => x.status === 'waiting').length, 8)
  assert.equal(q.tickets.filter((x) => x.status === 'calling').length, 2)
  act(q, 'take', { service: 'A' })
  const data = view(q, 'alice')
  assert.ok(data.tickets.at(-1).mine)
  assert.ok(data.tickets.every((t) => !('owner' in t)))
  assert.equal(view(q, 'bob').tickets.at(-1).mine, false)
})
test('同一设备重复取号只产生一张有效票，叫号后不可取消', () => {
  const q = initial(false)
  for (let i = 0; i < 10; i++) act(q, 'take', { service: 'C' })
  assert.equal(q.tickets.length, 1)
  const { id } = q.tickets[0]
  assert.throws(() => act(q, 'cancel', { id }, 'bob'))
  act(q, 'next', { id })
  assert.throws(() => act(q, 'cancel', { id }))
  act(q, 'take', { service: 'B' })
  assert.equal(q.tickets.length, 1)
  act(q, 'done', { id })
  act(q, 'take', { service: 'C' })
  assert.equal(q.tickets[1].code, 'C002')
})
test('同队首不能分配给两个窗口，重呼不切换号票', () => {
  const q = initial(false)
  for (const service of ['B', 'A', 'B']) act(q, 'assist', { service })
  const [first, second] = q.tickets
  act(q, 'next', { id: first.id })
  assert.throws(() => act(q, 'next', { desk: '02', id: first.id }))
  assert.throws(() => act(q, 'next', { id: second.id }))
  act(q, 'next', { desk: '02', id: second.id })
  act(q, 'recall', { id: first.id })
  assert.equal(first.calls, 2)
  assert.equal(second.desk, '02')
  assert.throws(() => act(q, 'done', { id: second.id }))
  act(q, 'missed', { id: first.id })
  assert.ok(!active(first))
  assert.throws(() => act(q, 'recall', { id: first.id }))
})
test('暂停、取消、旧页面、非法业务和队列重置', () => {
  const q = initial(false)
  assert.throws(() => act(q, 'take', { service: 'Z' }))
  act(q, 'take', { service: 'C' })
  const { id } = q.tickets[0]
  act(q, 'pause')
  assert.throws(() => act(q, 'next', { id }))
  act(q, 'resume')
  act(q, 'cancel', { id })
  assert.throws(() => act(q, 'next', { id }))
  const fresh = act(q, 'empty')
  assert.throws(() => act(fresh, 'assist', { service: 'A', epoch: q.epoch }))
  assert.equal(fresh.tickets.length, 0)
})

test('重呼不延长等候，旧过号确认和旧清空确认失效', (ctx) => {
  ctx.mock.timers.enable({ apis: ['Date'], now: 1000000 })
  const q = initial(false)
  act(q, 'take', { service: 'A' })
  const { id } = q.tickets[0]
  ctx.mock.timers.tick(90000)
  act(q, 'next', { id })
  const { revision } = q
  ctx.mock.timers.tick(120000)
  act(q, 'recall', { id })
  const t = view(q, 'alice').tickets[0]
  assert.equal(t.firstCalled - t.at, 90000)
  assert.equal(t.called - t.at, 210000)
  assert.throws(() => act(q, 'missed', { id, calls: 1 }), /重呼/)
  for (const op of ['demo', 'empty']) assert.throws(() => act(q, op, { revision }), /已更新/)
  assert.equal(q.tickets[0].status, 'calling')
  q.log = []
  assert.equal(view(q, 'alice').tickets[0].firstCalled, t.firstCalled)
})
test('旧快照从记录找回首次叫号时间，日志不足时保持未知', () => {
  const q = initial()
  delete q.revision
  const t = q.tickets.find((t) => t.status === 'calling' && t.desk === '01')
  const first = t.called
  act(q, 'recall', { id: t.id })
  delete t.firstCalled
  const readFirst = () => view(q, 'alice').tickets.find((x) => x.id === t.id).firstCalled
  assert.equal(readFirst(), first)
  q.log = []
  assert.equal(readFirst(), undefined)
})

test('多日期排队支持七天，未到办理日不能提前叫号', (ctx) => {
  ctx.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-30T10:00:00+08:00') })
  const q = initial(false)
  assert.equal(dates().length, 7)
  assert.equal(dates().at(-1), '2027-01-05')
  assert.throws(() => act(q, 'take', { service: 'D', day: '2027-01-06' }))
  act(q, 'take', { service: 'D', day: dates()[1] })
  const id = q.tickets[0].id
  assert.throws(() => act(q, 'next', { id }))
  act(q, 'assist', { service: 'A' })
  assert.equal(ready(q).length, 1)
  act(q, 'next', { id: q.tickets[1].id })
  ctx.mock.timers.tick(86400000)
  act(q, 'next', { id, desk: '02' })
  act(q, 'serve', { id, desk: '02' })
  assert.ok(q.tickets[0].started)
})
test('业务队首不可跳号，点赞不泄露访客标识', () => {
  const q = initial(false)
  for (const service of ['A', 'D', 'D']) act(q, 'assist', { service })
  assert.throws(() => act(q, 'next', { service: 'D', id: q.tickets[2].id }))
  act(q, 'next', { service: 'D', id: q.tickets[1].id })
  assert.equal(q.tickets[0].status, 'waiting')
  for (let i = 0; i < 2; i++) act(q, 'like', { id: '0' })
  assert.deepEqual(view(q, 'bob').likes[0], { count: 1, mine: false })
  assert.ok(!JSON.stringify(view(q, 'bob')).includes('alice'))
})
