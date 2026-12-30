// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
import assert from 'node:assert/strict'
import { withPreview } from './fixture.js'
await withPreview(45322, async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const b = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const errors = []
  for (const page of [p, b]) {
    page.setDefaultTimeout(5000)
    page.on('pageerror', (e) => errors.push(String(e)))
  }
  const click = (op) =>
    p
      .locator('[data-do=' + op + ']')
      .first()
      .click()
  await p.goto(base + '/#desk')
  await b.goto(base + '/#phone')
  await click('settings')
  await click('rules')
  await p.selectOption('[name=timeout]', 'missed')
  await p.fill('[name=move]', '2')
  await p.fill('[name=expiry]', '10')
  await p.selectOption('[name=waitMode]', 'fixed')
  await p.fill('[name=fixed]', '6')
  await p.screenshot({ path: 'review/rules-desk.png' })
  await p.setViewportSize({ width: 360, height: 800 })
  await p.screenshot({ path: 'review/rules-mobile.png' })
  assert.ok(await p.locator('#task').evaluate((el) => el.scrollWidth <= el.clientWidth))
  await click('saveRules')
  await b.getByText('18 分钟').first().waitFor()
  await p.reload()
  await click('switch')
  await p.locator('[data-do=choose][data-id="02"]').click()
  await click('missed')
  await p.getByText('过号后移 2 位').waitFor()
  await click('confirmMiss')
  await p.getByText('B011 已重新排队').waitFor()
  const q = await (await p.request.get(base + '/state')).json()
  assert.deepEqual(
    q.tickets.filter((t) => t.service === 'B' && t.status === 'waiting').map((t) => t.code),
    ['B012', 'B013', 'B011'],
  )
  await click('settings')
  await click('rules')
  await p.selectOption('[name=automatic]', 'true')
  await p.selectOption('[name=waitMode]', 'hidden')
  await click('saveRules')
  await p.locator('.current [data-do=serve]').waitFor()
  assert.equal(await b.locator('.service-meta').getByText(/预计/).count(), 0)
  assert.deepEqual(errors, [])
  console.log('OK 规则保存、重新载入、过号后移、等待时间固定与隐藏、自动叫号')
})
