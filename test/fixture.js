// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

export async function withPreview(port, run) {
  mkdirSync('review', { recursive: true })
  const server = spawn(process.execPath, ['server.js', '--demo'], {
    env: { ...process.env, PUBLIC_ORIGIN: '', PORT: String(port) },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  let browser
  try {
    await Promise.race([
      once(server.stdout, 'data'),
      once(server, 'exit').then(() => {
        throw Error('test server exited')
      }),
    ])
    browser = await chromium.launch({ channel: process.env.CHANNEL || 'msedge' })
    await run(browser, 'http://127.0.0.1:' + port)
  } finally {
    await browser?.close()
    server.kill()
  }
}
