// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
import assert from 'node:assert/strict'
import { withPreview } from './fixture.js'

await withPreview(45320, async (browser, base) => {
  const errors = []
  const page = async (path, width = 390) => {
    const p = await browser.newPage({ viewport: { width, height: 844 }, locale: 'zh-CN' })
    p.setDefaultTimeout(5000)
    p.on('pageerror', (e) => errors.push(String(e)))
    await p.goto(base + '/#' + path)
    await p.locator('body[data-view]').waitFor()
    return p
  }
  const desk = await page('desk', 1280)
  const phone = await page('phone')
  const board = await page('screen', 1366)
  const action = (p, op) =>
    p
      .locator('[data-do=' + op + ']')
      .first()
      .click()
  const has = (p, text) => p.getByText(text).first().waitFor()
  const api = desk.request
  const state = async () => (await api.get(base + '/state')).json()
  const change = async (op, fields = {}) => {
    const { epoch, revision } = await state()
    const res = await api.post(base + '/change', {
      headers: { Origin: base },
      data: { op, epoch, revision, ...fields },
    })
    assert.equal(res.status(), 200)
    return res.json()
  }

  await action(desk, 'missed')
  await phone.locator('[data-id=B]').click()
  await has(phone, '前方 2 位')
  await has(desk, '等候队列（9）')
  const checks = {}
  checks.missedUnrelated = await desk.locator('.miss-confirm').isVisible()
  await desk.keyboard.press('Escape')
  await action(phone, 'cancel')
  const refreshed = phone.waitForResponse((res) => res.url().endsWith('/state'))
  await change('assist', { service: 'C' })
  await has(desk, '等候队列（10）')
  await refreshed
  checks.cancelUnrelated = await phone.locator('#task').isVisible()
  await phone.keyboard.press('Escape')
  await action(desk, 'switch')
  await change('pause', { desk: '03' })
  await desk.locator('[data-do=choose][data-id="03"]').filter({ hasText: '已暂停' }).waitFor()
  checks.switchLive = (await desk.locator('[data-do=choose][data-id="03"]').innerText()).includes(
    '已暂停',
  )
  await desk.keyboard.press('Escape')
  await action(desk, 'settings')
  await action(desk, 'empty')
  await change('assist', { service: 'C' })
  await desk.locator('#task').waitFor({ state: 'hidden' })
  await change('empty')
  await has(phone, '暂无排队信息')
  await phone.click('.phone-nav [href="#phone"]')
  await phone.locator('[data-do=take]').first().waitFor()
  await change('assist', { service: 'B' })
  await phone.locator('.hall-service').filter({ hasText: 'VIP业务' }).getByText(/1/).first().waitFor()
  await phone.locator('[data-id=B]').click()
  await has(phone, '前方 1 位')
  for (const desk of ['01', '02', '03']) await change('pause', { desk })
  await has(board, '暂停叫号')
  await has(phone, '暂停叫号')
  checks.pause =
    (await board.locator('.billboard').innerText()).includes('暂停') &&
    (await phone.locator('main').innerText()).includes('暂停')
  await change('resume', { desk: '03' })
  await phone.click('[href="#phone/history"]')
  await has(phone, '已取消的排队')
  const [a, b] = (await state()).tickets
  await change('next', { desk: '03', id: a.id })
  await change('done', { desk: '03', id: a.id })
  await change('next', { desk: '03', id: b.id })
  await has(board, 'B002')
  await phone.locator('.call-link').waitFor()
  checks.history = (await phone.locator('main').innerText()).includes('请到 03 号窗口')
  console.log(checks)
  assert.ok(Object.values(checks).every(Boolean))
  await phone.click('.call-link')
  await has(phone, '请到 03 号窗口')
  await change('done', { desk: '03', id: b.id })
  await has(phone, '已完成')
  await phone.click('.phone-nav [href="#phone"]')
  await phone.locator('[data-id=C]').click()
  await action(phone, 'cancel')
  const id = (await state()).tickets.at(-1).id
  await change('next', { desk: '03', id })
  await phone.locator('#task').waitFor({ state: 'hidden' })
  await has(phone, '请到 03 号窗口')
  await action(desk, 'switch')
  await desk.locator('[data-do=choose][data-id="03"]').click()
  await action(desk, 'missed')
  await change('recall', { desk: '03', id })
  await desk.locator('.miss-confirm').waitFor({ state: 'hidden' })
  await has(desk, '2 次')
  // Submit a stale request while SSE is suppressed by the in-flight write.
  await action(desk, 'missed')
  await desk.route(
    '**/change',
    async (r) => {
      await change('recall', { desk: '03', id })
      await r.continue()
    },
    { times: 1 },
  )
  const conflict = desk.waitForResponse((r) => r.url().endsWith('/change') && r.status() === 409)
  await action(desk, 'confirmMiss')
  await conflict
  await has(desk, '3 次')
  await desk.locator('.miss-confirm').waitFor({ state: 'hidden' })
  assert.equal(await desk.locator('#task').isVisible(), false)
  assert.equal((await state()).tickets.at(-1).status, 'calling')
  await action(desk, 'missed')
  await action(desk, 'abortMiss')
  assert.equal(await desk.locator('.miss-confirm').count(), 0)
  await change('done', { desk: '03', id })
  await has(phone, '已完成')
  await phone.reload()
  await phone.locator('.hall-cta').click()
  await phone.locator('[data-id=A]').click()
  await has(phone, '下一位，请等候叫号')
  await change('pause', { desk: '03' })
  await has(phone, '暂停叫号 · 下一位')
  await phone.screenshot({ path: 'review/paused390.png' })
  await change('resume', { desk: '03' })
  await has(phone, '下一位，请等候叫号')
  const last = (await state()).tickets.at(-1)
  await phone.click('[href="#phone/history"]')
  await change('next', { desk: '03', id: last.id })
  await phone.locator('.call-link').waitFor()
  await phone.screenshot({ path: 'review/history-call390.png' })
  await phone.click('.hall-row[href="#phone/done"]')
  await phone.locator('.service-entry').nth(1).waitFor()
  assert.equal(await phone.locator('.service-entry').count(), 2)
  assert.deepEqual(errors, [])
  console.log(
    'OK 过号、取消、清空确认的有效性，切换窗口实时状态，全暂停与恢复，历史页叫号提醒，结束后直接取号',
  )
})
