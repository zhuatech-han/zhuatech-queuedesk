// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
import { withPreview } from './fixture.js'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('review', { recursive: true })
await withPreview(45319, async (browser, base) => {
  const p = await browser.newPage({
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    reducedMotion: 'reduce',
  })
  const errors = [],
    fonts = new Set(),
    metrics = []
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('request', (r) => {
    if (!r.url().startsWith(base + '/')) errors.push(r.url())
  })
  p.on('response', (r) => {
    if (r.url().endsWith('.woff2')) fonts.add(r.url() + ' ' + r.headers()['content-type'])
  })
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const shot = async (name, fullPage = false) => {
    await p.mouse.move(1, 1)
    await p.evaluate(() => document.fonts.ready)
    await p.screenshot({ path: 'review/' + name + '.png', fullPage })
  }
  const widths = [
    [1440, 900],
    [1366, 768],
    [390, 844],
    [360, 800],
    [320, 740],
    [420, 800],
    [421, 800],
    [720, 900],
    [721, 900],
    [1000, 800],
    [1001, 800],
    [1280, 720],
    [1920, 1080],
  ]
  p.setDefaultTimeout(5000)
  for (const page of ['desk', 'phone', 'screen']) {
    await p.goto(base + '/#' + page)
    await p.waitForSelector('body[data-view=' + page + ']')
    for (const [w, h] of widths) {
      await p.setViewportSize({ width: w, height: h })
      if (page === 'desk')
        await p.waitForSelector(w <= 720 ? '.mobile-record-list' : '.desktop-record-table')
      const check = await p.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        heights: [
          '.topbar',
          '.sidebar',
          '.current',
          'th',
          'tbody tr',
          '.filters .next-input',
          '[data-do=assist]',
        ].map((s) => document.querySelector(s)?.offsetHeight),
        sidebarWidth: document.querySelector('.sidebar').offsetWidth,
        selectSize:
          document.querySelector('#service') &&
          getComputedStyle(document.querySelector('#service')).fontSize,
        side: getComputedStyle(document.querySelector('.sidebar')).transform,
        brand: getComputedStyle(document.querySelector('.brand span')).display,
        button: getComputedStyle(document.querySelector('.primary') || document.body).backgroundColor,
      }))
      metrics.push({ page, w, h, ...check })
      assert.ok(check.width <= w, page + ' ' + w + ' overflow ' + check.width)
      assert.equal(check.sidebarWidth, 180)
      if (page === 'desk') {
        assert.equal(check.selectSize, '12px')
        assert.equal(check.heights[5], 32)
        assert.equal(check.heights[6], 32)
      }
      assert.equal(check.brand === 'none', w <= 420)
      assert.equal(check.side !== 'none', w <= 720)
      if ([1440, 1366, 390, 360].includes(w) || (page === 'screen' && w === 1920)) await shot(page + w)
      if (page === 'desk' && [1440, 1366, 390, 360].includes(w)) {
        await shot('list-full' + w, true)
        await p.locator('.current [data-do=missed]').click()
        await p.locator('.miss-confirm').waitFor()
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        await shot('missed' + w)
        await p.keyboard.press('Escape')
        await p.locator('#rows [data-do=detail]').first().click()
        await shot('detail' + w)
        await p.keyboard.press('Escape')
        await p.locator('[data-do=assist]').click()
        await shot('assist' + w)
        await p.keyboard.press('Escape')
      }
    }
  }
  await p.click('[data-do=full]')
  await p.waitForFunction(() => document.fullscreenElement !== null)
  await shot('fullscreen1920')
  await p.click('[data-do=full]')
  await p.waitForFunction(() => !document.fullscreenElement)
  assert.equal(fonts.size, 2)
  console.log(metrics[0], metrics[2], [...fonts], errors)
  assert.deepEqual(errors, [])
  writeFileSync(
    'review/measurements.json',
    JSON.stringify({ metrics, fonts: [...fonts], errors }, null, 2),
  )
})
