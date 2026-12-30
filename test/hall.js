// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
import { withPreview } from './fixture.js'
import assert from 'node:assert/strict'
await withPreview(45321, async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'zh-CN' })
  p.setDefaultTimeout(5000)
  const errors = []
  p.on('pageerror', (e) => errors.push(String(e)))
  const snap = (name) => p.screenshot({ path: 'review/' + name + '.png' })
  const go = async (route) => {
    await p.goto(base + '/#phone/' + route)
    await p.locator('.hall').waitFor()
    await p.waitForFunction((r) => location.hash === '#phone/' + r, route)
  }
  const count = async (s, n) => {
    await p.waitForFunction(([s, n]) => document.querySelectorAll(s).length === n, [s, n])
  }
  const item = (s) => p.locator(s).first()
  const see = (text) => p.getByText(text, { exact: false }).first().waitFor()
  const read = async () => (await p.request.get(base + '/state')).json()
  await go('examples')
  await count('.hall-row', 10)
  const before = (await read()).tickets.length
  for (const name of [
    'examples',
    'cover',
    'cover-status',
    'status',
    'group',
    'start',
    'fold',
    'dates',
    'shop',
    'combo',
    'rules',
    'news/0',
    'reviews/A',
    'progress',
    'history',
    'calls',
    'mine',
    'done',
    'cancelled',
    'contact',
    'distance',
    'simple',
  ]) {
    await go(name)
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    for (const width of [320, 390, 720, 721, 1366]) {
      await p.setViewportSize({ width, height: 844 })
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + width)
      assert.ok(
        await p
          .locator('.hall-cta')
          .evaluateAll((links) =>
            links.every(
              (el) => getComputedStyle(el).color === 'rgb(255, 255, 255)' && el.innerText.trim(),
            ),
          ),
      )
      if (width === 390) await snap(name.replace('/', '-') + '390')
    }
    await p.setViewportSize({ width: 390, height: 844 })
  }
  console.log('OK 22 张顾客页 × 5 个宽度')
  await go('cover')
  await item('.hall-cta').click()
  await count('[data-do=take]', 4)
  await go('cover-status')
  await item('.hall-cta').click()
  await count('.hall-service', 4)
  await count('[data-do=take]', 0)
  await go('group')
  await count('.hall-service', 2)
  await p.getByText('企业服务').click()
  await see('申报业务')
  assert.equal(await p.getByText('个人业务', { exact: true }).count(), 0)
  await go('fold')
  await count('.hall-service', 0)
  await p.getByText('综合业务').click()
  await count('.hall-service', 2)
  await p.getByText('企业服务').click()
  await count('.hall-service', 4)
  await snap('fold-open390')
  await go('intro/B')
  await see('取消自动跳转')
  await snap('intro390')
  await p.getByText('取消自动跳转').click()
  await count('#countDown', 0)
  await go('intro/D')
  await p.waitForURL('**/#phone/entry/D')
  assert.equal((await read()).tickets.length, before)
  await go('rules')
  assert.equal(await p.isDisabled('#proceed'), true)
  await p.locator('.terms').evaluate((el) => (el.scrollTop = el.scrollHeight))
  await p.check('#agree')
  await p.click('#proceed')
  await count('[data-do=take]', 4)
  await go('news/0')
  await p.click('[data-do=like]')
  await see('已赞')
  await p.reload()
  await see('已赞')
  await go('dates')
  await count('.hall-days button', 7)
  await p.locator('.hall-days button').nth(2).click()
  const later = (await read()).dates[2]
  await p.locator('[data-do=take][data-id=D]').click()
  await see(later)
  assert.equal((await read()).tickets.at(-1).day, later)
  await snap('dated-ticket390')
  await p.click('[data-do=cancel]')
  await p.click('[data-do=yes]')
  await see('已取消')
  await go('distance')
  await p.context().grantPermissions(['geolocation'], { origin: base })
  await p.context().setGeolocation({ latitude: 22, longitude: 115 })
  await p.click('[data-id=locate]')
  await see('超出排队范围')
  await p.context().setGeolocation({ latitude: 22.54, longitude: 114.05 })
  await p.click('[data-id=locate]')
  await p.locator('.hall-cta').waitFor()
  await p.click('.hall-cta')
  await count('[data-do=take]', 4)
  assert.deepEqual(errors, [])
  console.log('OK 分组、折叠、倒计时、须知、点赞、七日预约与取消、模拟距离内外')
})
